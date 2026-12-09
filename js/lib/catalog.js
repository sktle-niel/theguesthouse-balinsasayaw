import { fromISO } from "./dates.js?v=20261207.18";

export const PROPERTIES = [
  { id: "guesthouse", name: "The Guesthouse by Balinsasayaw", shortName: "The Guesthouse", address: "PEO Road, Bancao-Bancao, Puerto Princesa City", email: "theguesthouse.balinsasayaw2026@gmail.com", image: "assets/img/rooftop-sunset.jpg", imageAlt: "The Guesthouse rooftop dining deck at dusk", summary: "A relaxed city stay with HAPAG dining, a rooftop and a garden courtyard on site.", breakfastIncluded: true },
  { id: "kerusso", name: "Kerusso Haven by Balinsasayaw", shortName: "Kerusso Haven", address: "Balinsasayaw Seaside, Bancao-Bancao, Puerto Princesa City", email: "kerussohaven@gmail.com", image: "assets/img/kerusso/building.jpg", imageAlt: "Kerusso Haven building surrounded by plants", summary: "A quieter setting near the mangroves, with rooms and a cottage by the garden.", breakfastIncluded: null }
];

export const DEFAULT_ROOMS = [
  { id: "guesthouse-standard", property: "guesthouse", name: "Standard Room", capacity: 2, nightlyRate: 1500, image: "assets/img/twin-room.jpg", description: "A simple, comfortable room for two." },
  { id: "guesthouse-deluxe-double", property: "guesthouse", name: "Deluxe Double", capacity: 2, nightlyRate: 2000, image: "assets/img/double-room.jpg", description: "A double bed and space to settle in." },
  { id: "guesthouse-deluxe-triple", property: "guesthouse", name: "Deluxe Triple", capacity: 3, nightlyRate: 2300, image: "assets/img/courtyard.jpg", imageAlt: "The Guesthouse courtyard; exact room photo to follow", description: "For up to three guests. Room photo to follow." },
  { id: "guesthouse-deluxe-quadruple", property: "guesthouse", name: "Deluxe Quadruple", capacity: 4, nightlyRate: 2500, image: "assets/img/rooftop-sunset.jpg", imageAlt: "The Guesthouse rooftop; exact room photo to follow", description: "For up to four guests. Room photo to follow." },
  { id: "kerusso-deluxe-double", property: "kerusso", name: "Deluxe Double", capacity: 2, nightlyRate: 2300, image: "assets/img/kerusso/deluxe-double.jpg", description: "A light-filled double room with rattan accents." },
  { id: "kerusso-attic", property: "kerusso", name: "Attic Room", capacity: 2, nightlyRate: 2200, image: "assets/img/kerusso/attic.jpg", description: "A cozy room beneath the pitched roof." },
  { id: "kerusso-cottage", property: "kerusso", name: "Cottage by the Mangrove", capacity: 2, nightlyRate: 2300, image: "assets/img/kerusso/cottage.jpg", description: "A private cottage by the mangrove garden." },
  { id: "kerusso-family", property: "kerusso", name: "Family Room", capacity: 4, nightlyRate: 2600, image: "assets/img/kerusso/family-twin.jpg", description: "A stay for up to four guests." }
];
export const ROOMS = DEFAULT_ROOMS.map((room) => ({ ...room }));

export const LEGACY_GUESTHOUSE_ROOMS = ["Twin Room", "Double Room", "Queen Room"];
export const GENERAL_PROMO_SCOPES = ["all", "guesthouse", "kerusso"];
export const peso = (amount) => "₱" + Number(amount).toLocaleString("en-PH", { maximumFractionDigits: 2 });
export const roomById = (id) => ROOMS.find((room) => room.id === id);
export const propertyById = (id) => PROPERTIES.find((property) => property.id === id);
export const validRoomId = (id, property) => typeof id === "string" &&
  /^(guesthouse|kerusso)-[a-z0-9][a-z0-9-]{0,64}$/.test(id) && id.startsWith(`${property}-`);

const photoUrls = new Set();

function validRoom(room) {
  return room && propertyById(room.property) && validRoomId(room.id, room.property) &&
    typeof room.name === "string" && room.name.trim() && Number.isFinite(room.nightlyRate) && room.nightlyRate > 0 &&
    Number.isSafeInteger(room.capacity) && room.capacity > 0 && room.capacity <= 4;
}

export function validPromotion(promotion) {
  return promotion && Number.isInteger(promotion.percent) && promotion.percent > 0 && promotion.percent < 100 &&
    typeof promotion.start === "string" && typeof promotion.end === "string" &&
    fromISO(promotion.start) && fromISO(promotion.end) && promotion.end >= promotion.start;
}

function buildRoom(serverRoom, apiBase) {
  const original = DEFAULT_ROOMS.find(({ id }) => id === serverRoom.id);
  const property = propertyById(serverRoom.property);
  let photo;
  if (serverRoom.photoBlob instanceof Blob && ["localhost", "127.0.0.1"].includes(window.location.hostname)) {
    photo = URL.createObjectURL(serverRoom.photoBlob);
    photoUrls.add(photo);
  } else if (Number.isSafeInteger(serverRoom.revision) &&
      serverRoom.photo === `/api/room-images/${serverRoom.id}?v=${serverRoom.revision}`) {
    photo = new URL(serverRoom.photo, apiBase).href;
  }
  return {
    id: serverRoom.id, property: serverRoom.property, name: serverRoom.name,
    capacity: serverRoom.capacity, nightlyRate: serverRoom.nightlyRate, revision: serverRoom.revision,
    description: serverRoom.description ?? original?.description ?? "",
    image: photo ?? original?.image ?? property.image,
    imageAlt: photo ? `${serverRoom.name} at ${property.shortName}` : original?.imageAlt ?? (original ? undefined : property.imageAlt),
    promotion: validPromotion(serverRoom.promotion) ? serverRoom.promotion : null,
    generalPromotions: Array.isArray(serverRoom.generalPromotions) ? serverRoom.generalPromotions.slice(0, 2).filter(validPromotion) : [],
    pricingRevision: typeof serverRoom.pricingRevision === "string" && /^\d{1,10}:\d{1,10}$/.test(serverRoom.pricingRevision)
      ? serverRoom.pricingRevision : undefined,
  };
}

export function applyServerCatalog(catalog, apiBase = window.location.origin) {
  if (!catalog || !Array.isArray(catalog.rooms) || !catalog.rooms.every(validRoom) ||
      new Set(catalog.rooms.map(({ id }) => id)).size !== catalog.rooms.length) return false;
  PROPERTIES.forEach((property) => {
    const serverProperty = catalog.properties && catalog.properties[property.id];
    if (serverProperty && [true, false, null].includes(serverProperty.breakfastIncluded)) {
      property.breakfastIncluded = serverProperty.breakfastIncluded;
    }
  });
  for (const url of photoUrls) URL.revokeObjectURL(url);
  photoUrls.clear();
  const records = catalog.managed === true ? catalog.rooms : DEFAULT_ROOMS.map((room) =>
    catalog.rooms.find(({ id }) => id === room.id) ?? room);
  ROOMS.splice(0, ROOMS.length, ...records.filter(({ enabled }) => enabled !== false).map((room) => buildRoom(room, apiBase)));
  return true;
}

export function bookingBlocksRoom(booking, room) {
  return booking.room === room.id ||
    (room.property === "guesthouse" && LEGACY_GUESTHOUSE_ROOMS.includes(booking.room));
}
