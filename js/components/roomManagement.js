import { DEFAULT_ROOMS, GENERAL_PROMO_SCOPES, PROPERTIES, peso, validPromotion, validRoomId } from "../lib/catalog.js?v=20261210.38";
import { todayInPalawanISO } from "../lib/dates.js?v=20261207.18";
import { photoTypes, preparePhoto, photoPayload } from "../lib/catalogImages.js?v=20261209.39";
import { watchSelectedFile } from "./filePicker.js?v=20261211.14";
import { initAdminModalPickers } from "./adminModalPickers.js?v=20261211.10";
import { initPromotionFields } from "./adminPromotionFields.js?v=20261211.20";
import { formatPromoDates } from "../lib/roomPricing.js?v=20261210.38";
import { setSkeletonLoading, trackSkeletonImage } from "../lib/skeleton.js?v=20261210.2";
import { createElement as node } from "../lib/dom.js?v=20261210.1";

const dayMs = 86_400_000;

// Catalog photo paths are page-relative; resolve them from the site root because the
// dashboard runs at nested paths such as /admin/rooms.
function defaultRoomImage(id) {
  const image = DEFAULT_ROOMS.find((room) => room.id === id)?.image;
  return image ? new URL(image, window.location.origin + "/").href : undefined;
}
// Room promos and general discounts: end after the start date and on or after today (matches the API).
const roomPromoRules = { minimumNights: 2, currentEnd: true };
const roomTrashDate = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });

function trashDeadline(room) {
  return room.deletedAt ? Date.parse(room.restoreUntil) : NaN;
}

function promoState(room, promotion, today) {
  if (promotion.end < today) return "Ended";
  if (!room.enabled || room.deletedAt) return "Hidden";
  return promotion.start > today ? "Scheduled" : "Active";
}

export function initRoomManagement({ request, apiBase, onExpired, notify }) {
  const byId = (id) => document.getElementById(id);
  const panel = byId("rooms-panel");
  const list = byId("room-catalog-list");
  const skeleton = byId("room-catalog-loading");
  const status = byId("room-manager-status");
  const error = byId("room-manager-error");
  const tabs = [...panel.querySelectorAll("[data-room-property]")];
  const add = byId("room-add");
  const generalButton = byId("room-general-promo");
  const generalDialog = byId("room-general-dialog");
  const generalForm = byId("room-general-form");
  const generalFields = generalForm.elements;
  const generalError = byId("room-general-error");
  const removeGeneral = byId("room-general-remove");
  const toolbarActions = byId("room-manager-actions");
  const trash = byId("room-trash-toggle");
  const trashBack = byId("room-trash-back");
  const trashActions = byId("room-trash-actions");
  const trashNote = byId("room-trash-note");
  const emptyTrash = byId("empty-room-trash");
  const emptyTrashDialog = byId("empty-room-trash-dialog");
  const emptyTrashForm = byId("empty-room-trash-form");
  const emptyTrashError = byId("empty-room-trash-error");
  const emptyTrashCancel = byId("empty-room-trash-cancel");
  const emptyTrashConfirm = byId("empty-room-trash-confirm");
  const editor = byId("room-editor");
  const form = byId("room-editor-form");
  const fields = form.elements;
  const refreshPhotoPicker = watchSelectedFile(fields.photo);
  const addPromo = byId("room-add-promo");
  const addPromoFields = byId("room-add-promo-fields");
  const editorError = byId("room-editor-error");
  const photoPreview = byId("room-editor-photo");
  const promoDialog = byId("room-promo-dialog");
  const promoForm = byId("room-promo-form");
  const promoFields = promoForm.elements;
  const promoError = byId("room-promo-error");
  const removePromo = byId("room-promo-remove");
  const removeDialog = byId("room-remove-dialog");
  const roomIcons = byId("room-card-icons").content;
  const terminateDialog = byId("discount-terminate-dialog");
  let editorPhoto;
  let rooms = [];
  let catalogReady = false;
  let generalPromotions = [];
  let property = PROPERTIES[0].id;
  let inTrash = false;
  let active = false;
  let busy = false;
  let load;
  let generation = 0;
  let editing;
  let creatingId;
  let removing;
  let promoting;
  let pendingTermination;
  let countdownTimer;

  const editorPickers = initAdminModalPickers(editor);
  const promoPickers = initAdminModalPickers(promoDialog);
  const generalPickers = initAdminModalPickers(generalDialog);
  const editorPromotion = initPromotionFields(fields, editorPickers, editorError, roomPromoRules);
  const roomPromotion = initPromotionFields(promoFields, promoPickers, promoError, roomPromoRules);
  const generalPromotion = initPromotionFields(generalFields, generalPickers, generalError, roomPromoRules);

  function report(issue, destination = error) {
    if (issue.status === 401) onExpired();
    else destination.textContent = issue.status === 429 ? "Too many updates. Wait a minute and try again." : issue.message;
  }

  function roomImage(room) {
    if (room.photo) {
      const expected = `/api/room-images/${room.id}?v=${room.revision}`;
      return room.enabled && !room.deletedAt && room.photo === expected ? new URL(expected, apiBase).href : null;
    }
    return defaultRoomImage(room.id);
  }

  function cardButton(icon, label, action, dialog) {
    const control = node("button", "icon-button room-card-action");
    control.type = "button";
    control.title = label;
    control.disabled = busy;
    control.setAttribute("aria-label", label);
    if (dialog) {
      control.setAttribute("aria-haspopup", "dialog");
      control.setAttribute("aria-controls", dialog.id);
    }
    control.append(roomIcons.querySelector(`[data-icon="${icon}"]`).cloneNode(true));
    control.addEventListener("click", action);
    return control;
  }

  function card(room, today) {
    const article = node("article", "room-manager-card");
    article.classList.toggle("is-disabled", !room.enabled && !room.deletedAt);
    const image = roomImage(room);
    if (image) {
      const photo = node("img");
      photo.src = image;
      photo.alt = room.name;
      photo.loading = "lazy";
      trackSkeletonImage(photo);
      article.append(photo);
    }
    const body = node("div", "room-manager-card-body");
    body.append(node("h2", "", room.name));
    if (room.description) body.append(node("p", "room-card-detail", room.description));
    body.append(node("p", "room-card-rate", `${peso(room.nightlyRate)} / night`));
    const capacity = node("p", "room-card-detail", `Up to ${room.capacity} guests · `);
    capacity.append(node("strong", room.enabled ? "room-state-enabled" : "room-state-disabled", room.enabled ? "Enabled" : "Disabled"));
    body.append(capacity);
    const hasPromotion = validPromotion(room.promotion);
    const promo = node("p", "room-card-detail room-card-promo");
    if (hasPromotion) {
      const state = promoState(room, room.promotion, today);
      promo.classList.toggle("is-active", state === "Active");
      promo.append(node("strong", "", state), ` · ${room.promotion.percent}% off · ${formatPromoDates(room.promotion)}`);
      promo.title = promo.textContent;
    }
    body.append(promo);
    const actions = node("div", "room-card-actions");
    if (room.deletedAt) {
      const deadline = node("time", "room-trash-countdown");
      deadline.dateTime = new Date(trashDeadline(room)).toISOString();
      deadline.title = `Restore by ${roomTrashDate.format(new Date(deadline.dateTime))} (Palawan)`;
      body.append(deadline);
      actions.append(cardButton("restore", "Restore room", () => changeRoom(room, "restore")));
    } else {
      const visibility = room.enabled ? "disable" : "enable";
      actions.append(cardButton("edit", "Edit room", (event) => openEditor(room, event.currentTarget), editor),
        cardButton("promo", "Room promo", (event) => openPromo(room, event.currentTarget), promoDialog),
        cardButton(visibility, room.enabled ? "Disable room" : "Enable room", () => changeRoom(room, visibility)));
      if (hasPromotion && room.promotion.end >= today) {
        actions.append(cardButton("terminate", "Terminate discount", () => terminateRoomDiscount(room), terminateDialog));
      }
      const removeButton = cardButton("trash", `Move ${room.name} to Room Trash`, () => {
        removing = room;
        byId("room-remove-name").textContent = room.name;
        removeDialog.returnValue = "";
        removeDialog.showModal();
      }, removeDialog);
      removeButton.classList.add("room-card-remove");
      article.append(removeButton);
    }
    body.append(actions);
    article.append(body);
    return article;
  }

  function updateEmptyTrashButton(now = Date.now()) {
    emptyTrash.disabled = busy || !rooms.some((room) => trashDeadline(room) > now);
  }

  function updateTrashCountdowns(now = Date.now()) {
    clearTimeout(countdownTimer);
    if (!active || !inTrash || document.hidden) return;
    let nextUpdate = Infinity;
    for (const countdown of list.querySelectorAll(".room-trash-countdown")) {
      const deadline = Date.parse(countdown.dateTime);
      const days = Math.ceil((deadline - now) / dayMs);
      if (deadline <= now) {
        render(now);
        return;
      }
      countdown.textContent = days === 1 ? "1 day left" : `${days} days left`;
      nextUpdate = Math.min(nextUpdate, deadline - (days - 1) * dayMs);
    }
    // Rooms in the other property tab also affect whether Empty Trash is available.
    for (const room of rooms) {
      const deadline = trashDeadline(room);
      if (deadline > now) nextUpdate = Math.min(nextUpdate, deadline);
    }
    updateEmptyTrashButton(now);
    if (Number.isFinite(nextUpdate)) countdownTimer = setTimeout(updateTrashCountdowns, nextUpdate - now);
  }

  function render(now = Date.now()) {
    const shown = rooms.filter((room) => room.property === property && (inTrash ? trashDeadline(room) > now : !room.deletedAt));
    const today = todayInPalawanISO();
    list.replaceChildren(...shown.map((room) => card(room, today)));
    if (catalogReady && !shown.length) list.append(node("p", "admin-section-note", inTrash ? "No rooms in Trash for this property." : "No rooms for this property."));
    toolbarActions.hidden = inTrash;
    trashBack.hidden = !inTrash;
    trashActions.hidden = trashNote.hidden = !inTrash;
    updateEmptyTrashButton(now);
    updateTrashCountdowns(now);
    add.disabled = busy;
    generalButton.disabled = busy || generalPromotions.length !== GENERAL_PROMO_SCOPES.length;
    for (const tab of tabs) {
      const selected = tab.dataset.roomProperty === property;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) list.setAttribute("aria-labelledby", tab.id);
    }
  }

  async function refresh() {
    load?.abort();
    const controller = new AbortController();
    load = controller;
    status.textContent = "Loading rooms…";
    setSkeletonLoading(list, skeleton, true, catalogReady);
    error.textContent = "";
    try {
      const catalog = await request("/api/admin/rooms", { signal: controller.signal });
      if (controller.signal.aborted) return;
      const items = catalog.rooms;
      if (!Array.isArray(items) || !items.every((room) => room && validRoomId(room.id, room.property) && typeof room.name === "string" && Number.isSafeInteger(room.revision))) {
        throw new Error("Could not verify the room catalog. Refresh to try again.");
      }
      rooms = items;
      const promos = catalog.generalPromotions;
      generalPromotions = Array.isArray(promos) && GENERAL_PROMO_SCOPES.every((scope) => promos.some((promo) =>
        promo?.scope === scope && Number.isSafeInteger(promo.revision) && (promo.promotion === null || validPromotion(promo.promotion)))) ? promos : [];
      catalogReady = true;
      render();
      return true;
    } catch (issue) {
      if (controller.signal.aborted) return;
      report(issue);
      return false;
    } finally {
      if (load === controller && active) {
        setSkeletonLoading(list, skeleton, false);
        status.textContent = "";
      }
    }
  }

  function showEditorPhoto(url, ownsUrl = false) {
    if (editorPhoto) URL.revokeObjectURL(editorPhoto);
    editorPhoto = ownsUrl ? url : null;
    photoPreview.hidden = !url;
    if (url) photoPreview.src = url;
    else photoPreview.removeAttribute("src");
    trackSkeletonImage(photoPreview);
  }

  function updateAddPromoFields() {
    addPromoFields.hidden = addPromoFields.disabled = !fields.add_promo.checked || Boolean(editing);
    if (addPromoFields.disabled) editorPickers.close();
  }

  async function openEditor(room, trigger) {
    if (!active || busy || editor.open) return;
    editing = room;
    creatingId = room?.id ?? `${property}-${crypto.randomUUID()}`;
    const id = creatingId;
    const stamp = generation;
    form.reset();
    refreshPhotoPicker();
    editorPromotion.fill(null);
    editorPickers.refresh();
    editorError.textContent = "";
    byId("room-editor-title").textContent = room ? "Edit room" : "Add room";
    fields.room_name.value = room?.name ?? "";
    fields.description.value = room?.description ?? "";
    fields.capacity.value = String(room?.capacity ?? 2);
    fields.price.value = room?.nightlyRate ?? "";
    addPromo.hidden = Boolean(room);
    updateAddPromoFields();
    showEditorPhoto(null);
    trigger.focus({ preventScroll: true });
    editor.showModal();
    if (room?.photo) {
      try {
        const photo = await request(`/api/admin/rooms/${encodeURIComponent(room.id)}/photo`, { binary: true });
        if (generation === stamp && editor.open && creatingId === id && !fields.photo.files.length) {
          showEditorPhoto(URL.createObjectURL(photo), true);
        }
      } catch (issue) {
        if (generation === stamp && editor.open && creatingId === id) report(issue, editorError);
      }
    } else if (room) showEditorPhoto(defaultRoomImage(id));
  }

  function openPromo(room, trigger) {
    if (!active || busy || promoDialog.open) return;
    promoting = room;
    promoForm.reset();
    promoError.textContent = "";
    byId("room-promo-name").textContent = room.name;
    byId("room-promo-visibility").hidden = room.enabled;
    roomPromotion.fill(room.promotion);
    promoPickers.refresh();
    removePromo.hidden = !room.promotion;
    trigger.focus({ preventScroll: true });
    promoDialog.showModal();
  }

  async function save(id, data, photo) {
    const stamp = generation;
    const editingRoom = Object.hasOwn(data, "revision");
    const upload = photo ? await photoPayload(photo) : null;
    if (generation !== stamp) return;
    const result = await request(editingRoom ? `/api/admin/rooms/${encodeURIComponent(id)}` : "/api/admin/rooms", {
      method: editingRoom ? "PATCH" : "POST", body: { ...data, ...(upload && { photo: upload }) },
    });
    if (result.id !== id) throw new Error("Could not verify the room update. Refresh the list before retrying.");
  }

  function setBusy(pending) {
    busy = pending;
    if (pending) {
      for (const picker of [editorPickers, promoPickers, generalPickers]) picker.close();
    }
    add.disabled = pending;
    updateEmptyTrashButton();
    emptyTrashConfirm.disabled = emptyTrashCancel.disabled = pending;
    generalFields.scope.disabled = pending;
    generalButton.disabled = pending || generalPromotions.length !== GENERAL_PROMO_SCOPES.length;
    for (const control of panel.querySelectorAll(".room-card-action, .room-editor button")) {
      if (!control.closest(".modal-date-calendar, .cs-panel")) control.disabled = pending;
    }
  }

  async function commitChange(persist, { message, modal, destination = error, undo }) {
    if (busy || !active) return;
    const stamp = generation;
    setBusy(true);
    destination.textContent = "";
    try {
      await persist(stamp);
      if (generation === stamp) {
        modal?.close();
        notify(message, undo);
        await refresh();
      }
    } catch (issue) {
      if (generation === stamp) report(issue, destination);
    } finally {
      if (generation === stamp) setBusy(false);
    }
  }

  function commitRoom(id, body, { photoFile, ...feedback }) {
    return commitChange(async (stamp) => {
      const photo = photoFile ? await preparePhoto(photoFile) : null;
      if (generation === stamp) await save(id, body, photo);
    }, feedback);
  }

  function changeRoom(room, action) {
    const message = { enable: "Room enabled.", disable: "Room disabled.", trash: "Room moved to Trash.", restore: "Room restored." }[action];
    // Moving to Trash bumps the revision by one, so Undo restores that exact version. If the room
    // changed again in the meantime, the server answers 409 and the owner can restore it from Trash.
    const undo = action === "trash"
      ? { label: "Undo", run: () => changeRoom({ ...room, revision: room.revision + 1 }, "restore") }
      : undefined;
    return commitRoom(room.id, { revision: room.revision, action }, { message, undo });
  }

  function saveEditor(event) {
    event.preventDefault();
    if (busy || !form.reportValidity()) return;
    const name = fields.room_name.value.trim();
    if (!name) { editorError.textContent = "Enter a room name."; return; }
    const hasPromo = !editing && fields.add_promo.checked;
    const promotion = hasPromo ? editorPromotion.read() : null;
    if (hasPromo && !promotion) return;
    const body = { name, description: fields.description.value.trim(), capacity: Number(fields.capacity.value),
      nightlyRateMinor: Math.round(Number(fields.price.value) * 100),
      ...(editing ? { revision: editing.revision } : { id: creatingId, property, promotion }) };
    return commitRoom(creatingId, body, {
      photoFile: fields.photo.files[0], modal: editor, destination: editorError,
      message: editing ? "Room updated." : "Room added as disabled.",
    });
  }

  function changePromo(room, promotion, modal) {
    if (!room) return;
    const feedback = {
      Active: "Promo activated.", Scheduled: "Promo scheduled.",
      Hidden: "Promo configured. Enable the room to show it to guests.",
      Ended: "The promo period has ended.",
    };
    const message = promotion ? feedback[promoState(room, promotion, todayInPalawanISO())] : "Discount terminated.";
    return commitRoom(room.id, { revision: room.revision, promotion }, {
      modal, destination: modal ? promoError : error, message,
    });
  }

  function confirmTermination(target, apply) {
    if (busy || !active || terminateDialog.open) return;
    byId("discount-terminate-target").textContent = target;
    pendingTermination = apply;
    terminateDialog.returnValue = "";
    terminateDialog.showModal();
  }

  function terminateRoomDiscount(room, modal) {
    if (room?.promotion) confirmTermination(room.name, () => changePromo(room, null, modal));
  }

  function selectedGeneralDiscount() {
    return generalPromotions.find(({ scope }) => scope === generalFields.scope.value);
  }

  function openGeneralScope() {
    const config = selectedGeneralDiscount();
    generalError.textContent = "";
    generalPromotion.fill(config?.promotion);
    generalPickers.refresh();
    removeGeneral.hidden = !config?.promotion;
  }

  function changeGeneralDiscount(config, promotion) {
    if (!config) return;
    const { scope, revision } = config;
    const data = { promotion, revision };
    return commitChange(async () => {
      const result = await request(`/api/admin/rooms/general-promotions/${scope}`, { method: "PATCH", body: data });
      if (result.scope !== scope) throw new Error("Could not verify the general discount update. Refresh before retrying.");
    }, { modal: generalDialog, destination: generalError, message: promotion ? "General discount saved." : "General discount terminated." });
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => { property = tab.dataset.roomProperty; render(); });
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1) : tabs.find((item) => item !== tab);
      next.click();
      next.focus();
    });
  }
  function showTrash(value) {
    inTrash = value;
    render();
    (inTrash ? trashBack : trash).focus({ preventScroll: true });
  }

  trash.addEventListener("click", () => showTrash(true));
  trashBack.addEventListener("click", () => showTrash(false));
  document.addEventListener("visibilitychange", () => updateTrashCountdowns());
  emptyTrash.addEventListener("click", () => {
    emptyTrashError.textContent = "";
    emptyTrashDialog.showModal();
  });
  emptyTrashCancel.addEventListener("click", () => emptyTrashDialog.close());
  emptyTrashDialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  emptyTrashForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await commitChange(async () => {
      const result = await request("/api/admin/rooms/trash/empty", { method: "POST", body: { confirm: true } });
      if (!Number.isSafeInteger(result?.deleted) || result.deleted < 0) {
        throw new Error("Could not verify that Room Trash was emptied. Refresh to check.");
      }
    }, { message: "Room Trash emptied.", modal: emptyTrashDialog, destination: emptyTrashError });
    if (active && inTrash && !emptyTrashDialog.open && emptyTrash.disabled) trashBack.focus({ preventScroll: true });
  });
  add.addEventListener("click", (event) => openEditor(null, event.currentTarget));
  fields.add_promo.addEventListener("change", updateAddPromoFields);
  form.addEventListener("submit", saveEditor);
  promoForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busy || !promoForm.reportValidity()) return;
    const promotion = roomPromotion.read();
    if (promotion) changePromo(promoting, promotion, promoDialog);
  });
  removePromo.addEventListener("click", () => terminateRoomDiscount(promoting, promoDialog));
  byId("room-promo-close").addEventListener("click", () => promoDialog.close());
  promoDialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  generalButton.addEventListener("click", () => {
    generalForm.reset();
    openGeneralScope();
    generalButton.focus({ preventScroll: true });
    generalDialog.showModal();
    byId("room-general-scope-trigger").focus({ preventScroll: true });
  });
  generalFields.scope.addEventListener("change", openGeneralScope);
  generalForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busy || !generalForm.reportValidity()) return;
    const promotion = generalPromotion.read();
    if (promotion) changeGeneralDiscount(selectedGeneralDiscount(), promotion);
  });
  removeGeneral.addEventListener("click", () => {
    const config = selectedGeneralDiscount();
    if (!config?.promotion) return;
    const scopeName = generalFields.scope.selectedOptions[0].textContent;
    confirmTermination(scopeName, () => changeGeneralDiscount(config, null));
  });
  byId("room-general-close").addEventListener("click", () => generalDialog.close());
  generalDialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  fields.photo.addEventListener("change", () => {
    const file = fields.photo.files[0];
    if (file && photoTypes.includes(file.type)) showEditorPhoto(URL.createObjectURL(file), true);
  });
  byId("room-editor-close").addEventListener("click", () => editor.close());
  editor.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
  editor.addEventListener("close", () => { if (!editor.open) showEditorPhoto(null); });
  removeDialog.addEventListener("close", () => {
    if (removing && active && removeDialog.returnValue === "remove") changeRoom(removing, "trash");
    removing = null;
  });
  terminateDialog.addEventListener("close", () => {
    const terminate = pendingTermination;
    pendingTermination = null;
    if (active && terminateDialog.returnValue === "terminate") terminate?.();
  });

  return {
    open() { active = true; return refresh(); },
    close() {
      if (!active) return;
      active = false;
      generation++;
      load?.abort();
      setSkeletonLoading(list, skeleton, false);
      status.textContent = "";
      clearTimeout(countdownTimer);
      setBusy(false);
      removing = null;
      pendingTermination = null;
      editing = null;
      promoting = null;
      creatingId = null;
      if (editor.open) editor.close();
      if (promoDialog.open) promoDialog.close();
      if (generalDialog.open) generalDialog.close();
      if (removeDialog.open) removeDialog.close();
      if (emptyTrashDialog.open) emptyTrashDialog.close();
      if (terminateDialog.open) terminateDialog.close();
      list.replaceChildren();
      rooms = [];
      catalogReady = false;
      generalPromotions = [];
    },
  };
}
