/* Product Information Center catalog (ClickUp z8uq9mq1uj): the Sort dropdown (house pk-select) submits the search form, and a submit
   shows the loading state (the grid dims, aria-busy). No autofocus; nothing else runs on load. */
(function () {
  "use strict";
  var form = document.getElementById("pic-form");
  if (!form) return;
  function busy() {
    var page = document.querySelector(".pic-page");
    if (page) { page.setAttribute("aria-busy", "true"); page.classList.add("is-loading"); }
  }
  form.addEventListener("submit", busy);
  var sort = document.querySelector("[data-pic-sort]");
  if (sort) {
    sort.addEventListener("change", function () {
      if (typeof form.requestSubmit === "function") form.requestSubmit(); else { busy(); form.submit(); }
    });
  }
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    var page = document.querySelector(".pic-page");
    if (page) { page.removeAttribute("aria-busy"); page.classList.remove("is-loading"); }
  });
})();
