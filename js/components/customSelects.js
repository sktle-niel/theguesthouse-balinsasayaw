// Pointer users get a styled menu while keyboard and touch keep the native select.
export function initCustomSelects(selectors) {
  var $ = function (selector) { return document.querySelector(selector); };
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
    var anchor = open.select.closest(".qb-property, .results-property") || open.select;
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
    panel.className = "cs-panel" + ((sel.id === "qb-property" || sel.id === "results-property") ? " cs-panel-quickbook" : "");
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
  selectors.forEach(function (s) { var el = $(s); if (el) enhance(el); });
  if (fine.addEventListener) fine.addEventListener("change", function () { if (!fine.matches) close(false); });
}
