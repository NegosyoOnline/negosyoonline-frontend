/* The TWC team site's menu button (ClickUp z8uq9mte7t): this storefront's own file. Opens and closes the menu on a phone. */
(function () {
  "use strict";
  var button = document.querySelector("[data-twc-nav-toggle]");
  var nav = document.getElementById("twcNav");
  if (!button || !nav) return;
  button.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    button.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && nav.classList.contains("open")) {
      nav.classList.remove("open");
      button.setAttribute("aria-expanded", "false");
      button.focus();
    }
  });
})();
