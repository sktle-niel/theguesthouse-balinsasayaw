import { toISO, fromISO, addDays } from "../lib/dates.js?v=20261207.13";

export function initFormControls(today, todayISO) {
  var $ = function (selector) { return document.querySelector(selector); };
  /* ---------- Custom select popup (desktop pointer only) ----------
     Native closed control keeps its styling; this replaces only the
     dated native option list for mouse users. Keyboard and touch users
     keep the fully accessible native <select>. */
  (function customSelects() {
    var fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (!fine.matches) return;
    var open = null;

    function close(focusSel) {
      if (!open) return;
      var o = open; open = null;
      o.panel.remove();
      o.select.removeAttribute("aria-expanded");
      document.removeEventListener("pointerdown", onDocDown, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      if (focusSel) o.select.focus();
    }
    function place() {
      if (!open) return;
      var anchor = open.select.closest(".qb-property") || open.select;
      var r = anchor.getBoundingClientRect(), p = open.panel;
      p.style.width = r.width + "px";
      p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - p.offsetWidth - 8)) + "px";
      var below = window.innerHeight - r.bottom;
      p.style.top = (below < p.offsetHeight + 12 && r.top > p.offsetHeight + 12
        ? r.top - p.offsetHeight - 6 : r.bottom + 6) + "px";
    }
    function onDocDown(e) {
      if (open && !open.panel.contains(e.target) && e.target !== open.select) close(false);
    }
    function setActive(i) {
      if (!open) return;
      open.opts.forEach(function (el, j) { el.classList.toggle("is-active", j === i); });
      open.active = i;
      if (open.opts[i]) open.opts[i].scrollIntoView({ block: "nearest" });
    }
    function move(d) {
      if (!open) return;
      var n = open.opts.length, i = open.active;
      for (var k = 0; k < n; k++) { i = (i + d + n) % n; if (!open.opts[i].classList.contains("is-disabled")) { setActive(i); return; } }
    }
    function commit(i) {
      if (!open) return;
      var el = open.opts[i], sel = open.select;
      if (!el || el.classList.contains("is-disabled")) return;
      if (sel.value !== el.getAttribute("data-value")) {
        sel.value = el.getAttribute("data-value");
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      }
      close(true);
    }
    function openFor(sel) {
      close(false);
      var panel = document.createElement("ul");
      panel.className = "cs-panel" + (sel.id === "qb-property" ? " cs-panel-quickbook" : "");
      panel.setAttribute("aria-hidden", "true");
      panel.addEventListener("mousedown", function (e) { e.preventDefault(); }); // keep focus on select
      var opts = [], selIdx = 0;
      Array.prototype.forEach.call(sel.options, function (o) {
        var li = document.createElement("li");
        li.className = "cs-opt";
        if (o.disabled) li.classList.add("is-disabled");
        if (o.selected) { li.classList.add("is-selected"); selIdx = opts.length; }
        li.setAttribute("data-value", o.value);
        li.textContent = o.textContent;
        li.addEventListener("click", function () { commit(opts.indexOf(li)); });
        li.addEventListener("mousemove", function () { setActive(opts.indexOf(li)); });
        panel.appendChild(li);
        opts.push(li);
      });
      (document.querySelector("dialog[open]") || document.body).appendChild(panel);
      sel.setAttribute("aria-expanded", "true");
      open = { select: sel, panel: panel, opts: opts, active: selIdx };
      place(); setActive(selIdx);
      document.addEventListener("pointerdown", onDocDown, true);
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
    }
    function enhance(sel) {
      sel.addEventListener("mousedown", function (e) {
        if (!fine.matches) return;
        e.preventDefault();
        if (open && open.select === sel) close(true); else { sel.focus(); openFor(sel); }
      });
      sel.addEventListener("keydown", function (e) {
        if (!(open && open.select === sel)) return;
        if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
        else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
        else if (e.key === "Home") { e.preventDefault(); setActive(0); }
        else if (e.key === "End") { e.preventDefault(); setActive(open.opts.length - 1); }
        else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); commit(open.active); }
        else if (e.key === "Escape") { e.preventDefault(); close(true); }
      });
      sel.addEventListener("blur", function () {
        setTimeout(function () { if (open && open.select === sel && document.activeElement !== sel) close(false); }, 0);
      });
    }
    ["#qb-property", "#f-room"].forEach(function (s) { var el = $(s); if (el) enhance(el); });
    if (fine.addEventListener) fine.addEventListener("change", function () { if (!fine.matches) close(false); });
  })();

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
