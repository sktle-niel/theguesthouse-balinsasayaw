import { toISO, fromISO, addDays } from "../lib/dates.js?v=20261207.14";
import { initCustomSelects } from "./customSelects.js?v=20261207.14";

export function initFormControls(today, todayISO) {
  var $ = function (selector) { return document.querySelector(selector); };
  initCustomSelects(["#qb-property", "#f-room"]);

  /* ---------- Custom date picker (desktop pointer only) ----------
     Replaces only the dated native calendar popup for mouse users; the
     native <input type="date"> stays the control for keyboard and touch
     and remains the single source of truth (we set .value + fire change). */
  (function customDates() {
    var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches) return;
    var WD = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    var MON = ["January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"];
    var ARROW_L = "M13 5l-5 5 5 5", ARROW_R = "M8 5l5 5-5 5";
    var open = null;

    function svg(d) {
      return '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + d + '"/></svg>';
    }
    function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
    function minOf(i) { return i.min ? fromISO(i.min) : null; }
    function maxOf(i) { return i.max ? fromISO(i.max) : null; }
    function disabled(d) {
      var mn = minOf(open.input), mx = maxOf(open.input);
      return (mn && d < mn) || (mx && d > mx);
    }

    function close(focus) {
      if (!open) return;
      var o = open; open = null;
      o.panel.remove();
      o.input.removeAttribute("aria-expanded");
      document.removeEventListener("pointerdown", onDocDown, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      if (focus) o.input.focus();
    }
    function place() {
      if (!open) return;
      var r = open.input.getBoundingClientRect(), p = open.panel;
      p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - p.offsetWidth - 8)) + "px";
      var below = window.innerHeight - r.bottom;
      p.style.top = (below < p.offsetHeight + 12 && r.top > p.offsetHeight + 12
        ? r.top - p.offsetHeight - 6 : r.bottom + 6) + "px";
    }
    function onDocDown(e) {
      if (open && !open.panel.contains(e.target) && e.target !== open.input) close(false);
    }
    function pick(d) {
      if (!open || disabled(d)) return;
      var inp = open.input;
      inp.value = toISO(d);
      inp.dispatchEvent(new Event("change", { bubbles: true }));
      close(true);
    }
    function moveActive(days) {
      if (!open) return;
      open.active = addDays(open.active, days);
      if (open.active.getMonth() !== open.view.getMonth() || open.active.getFullYear() !== open.view.getFullYear()) {
        open.view = startOfMonth(open.active);
      }
      build();
    }
    function setMonth(delta) {
      if (!open) return;
      open.view = new Date(open.view.getFullYear(), open.view.getMonth() + delta, 1);
      build();
    }
    function build() {
      var p = open.panel, view = open.view;
      p.innerHTML = "";
      var head = document.createElement("div");
      head.className = "cd-head";
      head.innerHTML = '<span class="cd-title">' + MON[view.getMonth()] + " " + view.getFullYear() + "</span>" +
        '<span class="cd-nav"><button type="button" data-mv="-1" aria-label="Previous month">' + svg(ARROW_L) +
        '</button><button type="button" data-mv="1" aria-label="Next month">' + svg(ARROW_R) + "</button></span>";
      p.appendChild(head);

      var grid = document.createElement("div");
      grid.className = "cd-grid";
      WD.forEach(function (w) { var c = document.createElement("div"); c.className = "cd-dow"; c.textContent = w; grid.appendChild(c); });
      var first = startOfMonth(view);
      var start = addDays(first, -first.getDay());
      var selISO = open.input.value, activeISO = toISO(open.active);
      for (var i = 0; i < 42; i++) {
        var d = addDays(start, i);
        var b = document.createElement("button");
        b.type = "button"; b.className = "cd-day"; b.textContent = d.getDate();
        if (d.getMonth() !== view.getMonth()) b.classList.add("is-out");
        if (disabled(d)) b.disabled = true;
        if (toISO(d) === todayISO) b.classList.add("is-today");
        if (selISO && toISO(d) === selISO) b.classList.add("is-selected");
        if (toISO(d) === activeISO) b.classList.add("is-active");
        (function (dd) { b.addEventListener("click", function () { pick(dd); }); })(d);
        grid.appendChild(b);
      }
      p.appendChild(grid);

      var foot = document.createElement("div");
      foot.className = "cd-foot";
      foot.innerHTML = '<button type="button" data-act="clear">Clear</button><button type="button" data-act="today">Today</button>';
      p.appendChild(foot);

      head.querySelectorAll("[data-mv]").forEach(function (btn) {
        btn.addEventListener("click", function () { setMonth(+btn.getAttribute("data-mv")); });
      });
      foot.querySelector('[data-act="clear"]').addEventListener("click", function () {
        open.input.value = ""; open.input.dispatchEvent(new Event("change", { bubbles: true })); close(true);
      });
      foot.querySelector('[data-act="today"]').addEventListener("click", function () {
        if (disabled(today)) return; pick(today);
      });
      place();
    }
    function openFor(input) {
      close(false);
      var panel = document.createElement("div");
      panel.className = "cd-panel";
      panel.setAttribute("aria-hidden", "true");
      panel.addEventListener("mousedown", function (e) { e.preventDefault(); });
      (document.querySelector("dialog[open]") || document.body).appendChild(panel);
      var val = fromISO(input.value), mn = minOf(input);
      var active = val || (mn && mn > today ? mn : today);
      open = { input: input, panel: panel, view: startOfMonth(active), active: active };
      input.setAttribute("aria-expanded", "true");
      build();
      document.addEventListener("pointerdown", onDocDown, true);
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
    }
    function enhance(input) {
      input.addEventListener("mousedown", function (e) {
        if (!fine.matches) return;
        e.preventDefault();
        if (open && open.input === input) close(true); else { input.focus(); openFor(input); }
      });
      input.addEventListener("keydown", function (e) {
        if (!(open && open.input === input)) return;
        if (e.key === "ArrowLeft") { e.preventDefault(); moveActive(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); moveActive(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); moveActive(-7); }
        else if (e.key === "ArrowDown") { e.preventDefault(); moveActive(7); }
        else if (e.key === "PageUp") { e.preventDefault(); setMonth(-1); }
        else if (e.key === "PageDown") { e.preventDefault(); setMonth(1); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(open.active); }
        else if (e.key === "Escape") { e.preventDefault(); close(true); }
      });
      input.addEventListener("blur", function () {
        setTimeout(function () { if (open && open.input === input && document.activeElement !== input) close(false); }, 0);
      });
    }
    ["#qb-in", "#qb-out", "#f-in", "#f-out"].forEach(function (s) { var el = $(s); if (el) enhance(el); });
    if (fine.addEventListener) fine.addEventListener("change", function () { if (!fine.matches) close(false); });
  })();

}
