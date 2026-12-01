/* Mockup only: makes the static screens clickable (house dropdowns, block editor, character counters). Not part of the app. */
(function () {
  document.querySelectorAll("select[data-combo]").forEach(function (s) { window.MockCombo(s, s.getAttribute("data-label") || "Choose", { blankEmpty: false }); });
  document.querySelectorAll("[data-count-for]").forEach(function (c) {
    var f = document.getElementById(c.getAttribute("data-count-for")), max = f.getAttribute("maxlength");
    function up() { c.textContent = f.value.length + " / " + max; }
    f.addEventListener("input", up); up();
  });
  var list = document.querySelector("[data-blocks]");
  if (!list) return;
  function wire(b) {
    b.querySelector("[data-up]").addEventListener("click", function () { var p = b.previousElementSibling; if (p) list.insertBefore(b, p); });
    b.querySelector("[data-down]").addEventListener("click", function () { var n = b.nextElementSibling; if (n) list.insertBefore(n, b); });
    b.querySelector("[data-del]").addEventListener("click", function () { b.remove(); });
  }
  list.querySelectorAll(".pe-block").forEach(wire);
  document.querySelectorAll("[data-add]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var t = document.getElementById("tpl-" + btn.getAttribute("data-add")), li = t.content.firstElementChild.cloneNode(true);
      list.appendChild(li); wire(li); var f = li.querySelector("input,textarea"); if (f) f.focus();
    });
  });
})();
/* Mockup only: the theme button in the top bar (dash.js does this in the app): show the icon for the theme you would switch to, and switch on click. */
(function () {
  function icons() {
    var dark = document.documentElement.dataset.theme !== "light";
    document.querySelectorAll("[data-theme-toggle] [data-ico]").forEach(function (i) { i.hidden = i.getAttribute("data-ico") !== (dark ? "sun" : "moon"); });
  }
  document.querySelectorAll("[data-theme-toggle]").forEach(function (b) { b.addEventListener("click", function () { window.NODashTheme.set(document.documentElement.dataset.theme === "light" ? "dark" : "light"); icons(); }); });
  icons();
})();
