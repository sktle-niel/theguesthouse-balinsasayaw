import { PROPERTIES, validPromotion } from "../lib/catalog.js?v=20261209.32";
import { preparePhoto, photoPayload } from "../lib/catalogImages.js?v=20261209.39";
import { formatPromoDates } from "../lib/roomPricing.js?v=20261210.3";
import { featuredPosterUrl } from "../lib/featuredPromos.js?v=20261209.39";
import { listPreviewFeatures, savePreviewFeature } from "../lib/previewRoomCatalog.js?v=20261210.1";
import { initCustomSelects } from "./customSelects.js?v=20261210.11";

export function initFeaturedPromoAdmin({ request, apiBase, isPreview, notify, onExpired }) {
  const list = document.querySelector("#featured-promo-list");
  const error = document.querySelector("#featured-promo-error");
  const status = document.querySelector("#featured-promo-status");
  const template = document.querySelector("#featured-promo-template");
  const photoUrls = new Set();
  const forms = new Map();
  let active = false;
  let busy = false;
  let generation = 0;
  let load;

  function clear() {
    for (const url of photoUrls) URL.revokeObjectURL(url);
    photoUrls.clear();
    for (const { dropdown } of forms.values()) dropdown?.destroy();
    forms.clear();
    list.replaceChildren();
  }

  function report(issue, target = error) {
    if (issue.status === 401) return onExpired();
    target.textContent = issue.status === 429 ? "Too many updates. Wait a minute and try again." : issue.message;
  }

  function updateActions(form, selection) {
    form.elements.promo.disabled = busy || form.elements.promo.options.length < 2;
    forms.get(form)?.dropdown?.refresh();
    form.elements.poster.disabled = busy || !form.elements.promo.value;
    form.elements.publish.disabled = busy || !form.elements.promo.value;
    form.elements.unpublish.disabled = busy;
    form.elements.unpublish.hidden = !selection.source;
  }

  async function save(form, selection, option) {
    if (busy || !active) return;
    const stamp = generation;
    const preview = isPreview();
    const target = form.querySelector(".featured-form-error");
    target.textContent = "";
    busy = true;
    for (const [form, { selection }] of forms) updateActions(form, selection);
    try {
      const file = option ? form.elements.poster.files[0] : null;
      const photo = file ? await preparePhoto(file) : undefined;
      if (stamp !== generation || !active) return;
      const data = { source: option?.source ?? null, signature: option?.signature ?? null, revision: selection.revision };
      const property = selection.property;
      if (preview) await savePreviewFeature(property, data, photo);
      else {
        const poster = photo ? await photoPayload(photo) : photo;
        if (stamp !== generation || !active) return;
        const saved = await request("/api/admin/featured-promos/" + property, {
          method: "PATCH", body: { ...data, ...(poster !== undefined && { poster }) },
        });
        if (saved.property !== property) throw new Error("Could not verify the saved promotion. Refresh before retrying.");
      }
      if (stamp === generation && active) {
        notify(option ? "Featured promo saved." : "Featured promo removed.");
        await refresh();
      }
    } catch (issue) {
      if (stamp === generation && active) report(issue, target);
    } finally {
      if (stamp === generation && active) {
        busy = false;
        for (const [form, { selection }] of forms) updateActions(form, selection);
      }
    }
  }

  function renderProperty(property, selection, options) {
    const form = template.content.firstElementChild.cloneNode(true);
    form.dataset.property = property.id;
    form.querySelector("h2").textContent = property.shortName;
    form.querySelector(".featured-selection-status").textContent = selection.current ? "Featured on the home page" :
      selection.source ? "Promo changed or ended. Select a promo to publish again." : "No featured promo";
    const picker = form.elements.promo;
    picker.id = `featured-promo-${property.id}`;
    if (!options.length) picker.options[0].textContent = "No current or upcoming promos";
    for (const { source, title, promotion } of options) {
      picker.add(new Option(`${title} · ${promotion.percent}% off · ${formatPromoDates(promotion)}`, source));
    }
    if (options.some(({ source }) => source === selection.source)) picker.value = selection.source;
    const poster = form.querySelector(".featured-poster");
    const url = featuredPosterUrl(selection, apiBase);
    if (url.startsWith("blob:")) photoUrls.add(url);
    if (url) poster.src = url;
    const sync = () => {
      const showPoster = !!url && picker.value === selection.source;
      poster.hidden = !showPoster;
      form.elements.poster.required = !showPoster;
      updateActions(form, selection);
    };
    picker.addEventListener("change", () => {
      form.elements.poster.value = "";
      sync();
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const offer = options.find(({ source }) => source === picker.value);
      if (offer) void save(form, selection, offer);
    });
    form.elements.unpublish.addEventListener("click", () => void save(form, selection, null));
    list.append(form);
    const [dropdown] = initCustomSelects([`#${picker.id}`], { floating: true });
    if (dropdown) picker.required = false;
    forms.set(form, { selection, dropdown });
    sync();
  }

  async function refresh() {
    load?.abort();
    const controller = new AbortController();
    load = controller;
    error.textContent = "";
    status.textContent = "Loading featured promos…";
    try {
      const data = isPreview() ? await listPreviewFeatures() : await request("/api/admin/featured-promos", { signal: controller.signal });
      if (controller.signal.aborted || !active) return;
      if (!Array.isArray(data?.options) || !Array.isArray(data.selections) ||
          !PROPERTIES.every(({ id }) => data.selections.some((row) => row?.property === id && Number.isSafeInteger(row.revision)))) {
        throw new Error("Could not read the featured promo settings.");
      }
      clear();
      for (const property of PROPERTIES) {
        const selection = data.selections.find((row) => row.property === property.id);
        const options = data.options.filter((row) => row?.property === property.id && typeof row.source === "string" &&
          typeof row.title === "string" && typeof row.signature === "string" && validPromotion(row.promotion));
        renderProperty(property, selection, options);
      }
    } catch (issue) {
      if (!controller.signal.aborted && active) report(issue);
    } finally {
      if (!controller.signal.aborted && active) status.textContent = "";
    }
  }

  return {
    open() { active = true; return refresh(); },
    close() {
      active = busy = false;
      generation++;
      load?.abort();
      clear();
    },
  };
}
