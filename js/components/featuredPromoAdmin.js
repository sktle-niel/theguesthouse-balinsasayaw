import { PROPERTIES, validPromotion } from "../lib/catalog.js?v=20261210.38";
import { preparePhoto, photoPayload } from "../lib/catalogImages.js?v=20261209.39";
import { watchSelectedFile } from "./filePicker.js?v=20261211.14";
import { formatPromoDates } from "../lib/roomPricing.js?v=20261210.38";
import { featuredPosterUrl } from "../lib/featuredPromos.js?v=20261210.38";
import { initCustomSelects } from "./customSelects.js?v=20261211.10";
import { setSkeletonLoading, trackSkeletonImage } from "../lib/skeleton.js?v=20261210.2";

export function initFeaturedPromoAdmin({ request, apiBase, notify, onExpired }) {
  const list = document.querySelector("#featured-promo-list");
  const skeleton = document.querySelector("#featured-promo-loading");
  const error = document.querySelector("#featured-promo-error");
  const status = document.querySelector("#featured-promo-status");
  const template = document.querySelector("#featured-promo-template");
  const forms = new Map();
  let active = false;
  let busy = false;
  let generation = 0;
  let load;

  function clear() {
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
      const poster = photo ? await photoPayload(photo) : undefined;
      if (stamp !== generation || !active) return;
      const saved = await request("/api/admin/featured-promos/" + property, {
        method: "PATCH", body: { ...data, ...(poster !== undefined && { poster }) },
      });
      if (saved.property !== property) throw new Error("Could not verify the saved promotion. Refresh before retrying.");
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
    const refreshPosterPicker = watchSelectedFile(form.elements.poster);
    picker.id = `featured-promo-${property.id}`;
    if (!options.length) picker.options[0].textContent = "No current or upcoming promos";
    for (const { source, title, promotion } of options) {
      picker.add(new Option(`${title} · ${promotion.percent}% off · ${formatPromoDates(promotion)}`, source));
    }
    if (options.some(({ source }) => source === selection.source)) picker.value = selection.source;
    const poster = form.querySelector(".featured-poster");
    const url = featuredPosterUrl(selection, apiBase);
    if (url) {
      poster.src = url;
      trackSkeletonImage(poster);
    }
    const sync = () => {
      const showPoster = !!url && picker.value === selection.source;
      poster.hidden = !showPoster;
      form.elements.poster.required = !showPoster;
      updateActions(form, selection);
    };
    picker.addEventListener("change", () => {
      form.elements.poster.value = "";
      refreshPosterPicker();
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
    setSkeletonLoading(list, skeleton, true, list.childElementCount > 0);
    try {
      const data = await request("/api/admin/featured-promos", { signal: controller.signal });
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
      return true;
    } catch (issue) {
      if (controller.signal.aborted || !active) return;
      report(issue);
      return false;
    } finally {
      if (load === controller && active) {
        setSkeletonLoading(list, skeleton, false);
        status.textContent = "";
      }
    }
  }

  return {
    open() { active = true; return refresh(); },
    close() {
      active = busy = false;
      generation++;
      load?.abort();
      setSkeletonLoading(list, skeleton, false);
      status.textContent = "";
      clear();
    },
  };
}
