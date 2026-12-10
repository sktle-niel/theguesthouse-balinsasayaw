import { DEFAULT_ROOMS, GENERAL_PROMO_SCOPES, PROPERTIES, validPromotion } from "./catalog.js?v=20261209.32";
import { todayInPalawanISO } from "./dates.js?v=20261207.18";

const trashWindow = 30 * 86_400_000;
export const previewCatalogChangeKey = "tgb-preview-catalog-change";
let database;

function publishPreviewChange() {
  try { localStorage.setItem(previewCatalogChangeKey, crypto.randomUUID()); } catch { /* Refresh still works without storage events. */ }
}

function openCatalog() {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open("balinsasayaw-preview-rooms", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("rooms", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Room preview storage is unavailable."));
  });
  return database;
}

function defaults(room) {
  return { ...room, enabled: true, revision: 0, promotion: null, deletedAt: null, restoreUntil: null };
}

function inRoomTrash(room, now) {
  return room.deletedAt && !room.purgedAt && Date.parse(room.restoreUntil) > now;
}

function previewCatalog(records, now) {
  const rooms = new Map(DEFAULT_ROOMS.map((room) => [room.id, defaults(room)]));
  const general = new Map(GENERAL_PROMO_SCOPES.map((scope) => [scope, { scope, revision: 0, promotion: null }]));
  const featured = new Map(PROPERTIES.map(({ id }) => [id, { property: id, revision: 0, source: null }]));
  for (const record of records) {
    if (record.id.startsWith("featured:")) featured.set(record.property, record);
    else if (general.has(record.scope)) general.set(record.scope, record);
    else rooms.set(record.id, record);
  }
  return { changed: records.length > 0,
    rooms: [...rooms.values()].filter((room) => !room.deletedAt || inRoomTrash(room, now)),
    generalPromotions: [...general.values()], featured: [...featured.values()] };
}

function featureOptions(rooms, general, today = todayInPalawanISO()) {
  const current = (promo) => validPromotion(promo) && promo.end >= today;
  const options = [];
  for (const { id: property } of PROPERTIES) {
    const available = rooms.filter((room) => room.property === property && room.enabled && !room.deletedAt);
    if (!available.length) continue;
    for (const { scope, promotion } of general) {
      if ((scope === "all" || scope === property) && current(promotion)) {
        options.push({ property, source: "general:" + scope, title: scope === "all" ? "Both properties" : "Property-wide discount",
          promotion, roomId: null, signature: [promotion.start, promotion.end, promotion.percent, ""].join(":") });
      }
    }
    for (const room of available) {
      const { promotion } = room;
      if (current(promotion)) options.push({ property, source: "room:" + room.id, title: room.name,
        promotion, roomId: room.id, signature: [promotion.start, promotion.end, promotion.percent, room.nightlyRate].join(":") });
    }
  }
  return options;
}

function publishedFeature(setting, options) {
  if (!(setting.posterBlob instanceof Blob)) return undefined;
  return options.find(({ property, source, signature }) =>
    property === setting.property && source === setting.source && signature === setting.signature);
}

async function readPreviewRooms({ emptyTrash = false } = {}) {
  const db = await openCatalog();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("rooms", "readwrite");
    const store = transaction.objectStore("rooms");
    const request = store.getAll();
    let now;
    let deleted = 0;
    request.onsuccess = () => {
      now = Date.now();
      for (const room of request.result) {
        if (room.deletedAt && !room.purgedAt && (emptyTrash || !inRoomTrash(room, now))) {
          if (inRoomTrash(room, now)) deleted++;
          room.purgedAt = new Date(now).toISOString();
          room.revision++;
          delete room.description;
          room.promotion = null;
          delete room.photoBlob;
          store.put(room);
        }
      }
    };
    transaction.oncomplete = () => {
      if (emptyTrash) {
        if (deleted) publishPreviewChange();
        resolve({ deleted });
      } else {
        resolve(previewCatalog(request.result, now));
      }
    };
    transaction.onerror = transaction.onabort = () => reject(new Error("Room preview storage is unavailable."));
  });
}

export async function previewCustomerCatalog() {
  const { changed, rooms, generalPromotions, featured } = await readPreviewRooms();
  if (!changed) return null;
  const options = featureOptions(rooms, generalPromotions);
  const featuredPromotions = featured.flatMap((setting) => {
    const offer = publishedFeature(setting, options);
    if (!offer) return [];
    const { property, roomId, promotion } = offer;
    return [{ property, roomId, promotion, revision: setting.revision, posterBlob: setting.posterBlob }];
  });
  return { managed: true, featuredPromotions, rooms: rooms.filter((room) => room.enabled && !room.deletedAt).map((room) => ({
    ...room, generalPromotions: generalPromotions.filter(({ scope }) => scope === "all" || scope === room.property)
      .map(({ promotion }) => promotion).filter(Boolean),
  })) };
}

export async function listPreviewCatalog() {
  return readPreviewRooms();
}

export async function emptyPreviewRoomTrash() {
  return readPreviewRooms({ emptyTrash: true });
}

export async function listPreviewFeatures() {
  const { rooms, generalPromotions, featured } = await readPreviewRooms();
  const options = featureOptions(rooms, generalPromotions);
  return { options, selections: featured.map((setting) => {
    const current = Boolean(publishedFeature(setting, options));
    return { ...setting, current, posterBlob: current ? setting.posterBlob : null };
  }) };
}

export async function savePreviewFeature(property, { source, signature, revision }, poster) {
  const db = await openCatalog();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("rooms", "readwrite");
    const store = transaction.objectStore("rooms");
    const request = store.getAll();
    let issue;
    request.onsuccess = () => {
      const { rooms, generalPromotions, featured } = previewCatalog(request.result, Date.now());
      const current = featured.find((setting) => setting.property === property);
      if (!current || current.revision !== revision) {
        issue = "This featured promo changed. Refresh and try again.";
        return;
      }
      const offer = featureOptions(rooms, generalPromotions).find((option) => option.property === property && option.source === source);
      if (source && !offer) {
        issue = "This promo is unavailable. Refresh and select a current or upcoming promo.";
        return;
      }
      if (offer && offer.signature !== signature) {
        issue = "The promo dates or price changed. Refresh and select it again.";
        return;
      }
      const keepPoster = poster === undefined && offer && current.posterBlob instanceof Blob &&
        current.source === source && current.signature === offer.signature;
      if (offer && !keepPoster && !(poster instanceof Blob)) {
        issue = "Upload a poster to feature this promo.";
        return;
      }
      store.put({ id: "featured:" + property, property, source, signature: offer?.signature,
        posterBlob: keepPoster ? current.posterBlob : poster, revision: revision + 1 });
    };
    transaction.oncomplete = () => {
      if (issue) return reject(new Error(issue));
      publishPreviewChange();
      resolve();
    };
    transaction.onerror = transaction.onabort = () => reject(new Error("Could not save the featured promo."));
  });
}

export async function savePreviewGeneralPromotion(scope, { promotion, revision }) {
  const db = await openCatalog();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("rooms", "readwrite");
    const store = transaction.objectStore("rooms");
    const id = `general:${scope}`;
    const current = store.get(id);
    let stale = false;
    current.onsuccess = () => {
      if ((current.result?.revision ?? 0) !== revision) stale = true;
      else store.put({ id, scope, promotion, revision: revision + 1 });
    };
    transaction.oncomplete = () => {
      if (stale) return reject(new Error("This general discount changed. Refresh and try again."));
      publishPreviewChange();
      resolve();
    };
    transaction.onerror = transaction.onabort = () => reject(new Error("Could not save the general discount in preview storage."));
  });
}

export async function savePreviewRoom(id, body, photo) {
  const db = await openCatalog();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("rooms", "readwrite");
    const store = transaction.objectStore("rooms");
    const request = store.get(id);
    let issue;
    request.onsuccess = () => {
      const seeded = DEFAULT_ROOMS.find((room) => room.id === id);
      const saved = request.result ?? (seeded ? defaults(seeded) : null);
      const creating = !Object.hasOwn(body, "revision");
      if (creating ? saved : !saved || saved.revision !== body.revision) {
        issue = "The room changed. Refresh the list and try again.";
        return;
      }
      const room = saved ?? { id, property: body.property, enabled: false, deletedAt: null, restoreUntil: null, revision: -1 };
      const now = Date.now();
      if (body.action === "restore") {
        if (!inRoomTrash(room, now)) {
          issue = "This room is outside its 30-day Trash period.";
          return;
        }
        room.deletedAt = room.restoreUntil = null;
      } else if (room.deletedAt) {
        issue = "Restore the room before changing it.";
        return;
      } else if (body.action === "trash") {
        room.deletedAt = new Date(now).toISOString();
        room.restoreUntil = new Date(now + trashWindow).toISOString();
      } else if (body.action) {
        room.enabled = body.action === "enable";
      } else if (!Object.hasOwn(body, "name")) {
        room.promotion = body.promotion;
      } else {
        const { name, description, capacity, nightlyRateMinor } = body;
        Object.assign(room, { name, description, capacity, nightlyRate: nightlyRateMinor / 100 });
        if (Object.hasOwn(body, "promotion")) room.promotion = body.promotion;
        if (photo) room.photoBlob = photo;
      }
      room.revision++;
      store.put(room);
    };
    transaction.oncomplete = () => {
      if (issue) return reject(new Error(issue));
      publishPreviewChange();
      resolve();
    };
    transaction.onerror = transaction.onabort = () => reject(new Error("Could not save the room in preview storage."));
  });
}
