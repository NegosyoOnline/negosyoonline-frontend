/* The TWC team home's pillar tabs (ClickUp z8uq9mte7t): this storefront's own file. Without it every pillar is shown one under the other;
   with it the buttons switch between them. Arrow keys, Home and End move between the tabs. */
(function () {
  "use strict";
  var root = document.querySelector("[data-twc-tabs]");
  if (!root) return;
  var tabs = Array.prototype.slice.call(root.querySelectorAll("[role=tab]"));
  var panels = Array.prototype.slice.call(root.querySelectorAll("[role=tabpanel]"));
  if (!tabs.length || tabs.length !== panels.length) return;
  function show(index, focus) {
    tabs.forEach(function (tab, i) {
      var on = i === index;
      tab.classList.toggle("active", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      panels[i].classList.toggle("active", on);
    });
    if (focus) tabs[index].focus();
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { show(i, false); });
    tab.addEventListener("keydown", function (event) {
      var next = -1;
      if (event.key === "ArrowRight") next = (i + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = (i + tabs.length - 1) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      if (next >= 0) { event.preventDefault(); show(next, true); }
    });
  });
  root.classList.add("on");
  show(0, false);
})();
