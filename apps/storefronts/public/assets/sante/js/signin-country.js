/* The sign-in mobile box's country picker (SIGNIN-COUNTRY-DROPDOWN). The "+63" slot of the box IS the house dropdown (pack-select.js enhances
   select[data-pk-select]); this script follows its native <select>: the closed label ("PH +63", drawn over the dropdown's text field), the
   wider list that stays on screen, the placeholder and the length bound change
   with the country, and the typed number is cleaned to digits (the Philippines keep phone-box.js's 9XX XXX XXXX grouping). The server
   joins +dial and the digits into the E.164 number, so the page works without this script too. */
(function () {
  "use strict";
  var sel = document.querySelector("select[name=country]");
  var input = document.getElementById("contact");
  if (!sel || !input) return;
  var code = null, wrap = null;
  function opt() { return sel.options[sel.selectedIndex]; }
  function digits(raw, max) { return (raw || "").replace(/\D/g, "").slice(0, max); }
  function clean() {
    var o = opt(), max = parseInt(o.getAttribute("data-max"), 10) || 15, min = parseInt(o.getAttribute("data-min"), 10) || 0;
    var d = digits(input.value, 15);
    if (sel.value === "PH" && window.NOPhone) d = window.NOPhone.digits(input.value);
    else {
      var dial = o.getAttribute("data-dial");
      if (d.indexOf(dial) === 0 && d.length > max) d = d.slice(dial.length);
      if (d.charAt(0) === "0") d = d.slice(1);
      d = d.slice(0, max);
    }
    input.value = sel.value === "PH" && window.NOPhone ? window.NOPhone.format(d) : d;
    input.setCustomValidity(d && d.length < min ? "Enter a complete mobile number." : "");
  }
  function apply() {
    var o = opt();
    if (code) code.textContent = sel.value + " +" + o.getAttribute("data-dial");
    input.placeholder = o.getAttribute("data-ph") || "";
    input.maxLength = (parseInt(o.getAttribute("data-max"), 10) || 15) + 2;
    clean();
  }
  /* The list opens under the narrow slot but is wider than it; keep it fully on screen (pack-select sets its left/width from the slot). */
  function fit() {
    var panel = wrap && wrap.querySelector(".pk-select-panel");
    if (!panel || !wrap.classList.contains("is-open")) return;
    var vw = document.documentElement.clientWidth, w = Math.min(340, vw - 16), left = panel.getBoundingClientRect().left;
    panel.style.width = w + "px";
    panel.style.left = Math.max(8, Math.min(left, vw - w - 8)) + "px";
  }
  /* Opening the list empties its search box (caret at the start), so the first letter typed filters the list; pack-select's own close() puts the closed label
     back, and picking a country re-syncs it, so closing without a pick keeps the selection. */
  var wasOpen = false;
  function blankOnOpen() {
    var open = !!wrap && wrap.classList.contains("is-open");
    if (open && !wasOpen) {
      var field = wrap.querySelector(".pk-select-input");
      if (field) { field.value = ""; try { field.setSelectionRange(0, 0); } catch (e) { /* not selectable */ } }
    }
    wasOpen = open;
  }
  function setup() {
    if (window.PKSelect) window.PKSelect.init(document);
    wrap = sel.closest(".pk-select");
    var box = wrap && wrap.querySelector(".pk-select-box");
    if (box) {
      code = document.createElement("span");
      code.className = "sc-cc-code";
      code.setAttribute("aria-hidden", "true");
      box.insertBefore(code, box.firstChild);
      new MutationObserver(function () { blankOnOpen(); fit(); }).observe(wrap, { attributes: true, attributeFilter: ["class"] });
      window.addEventListener("resize", function () { setTimeout(fit, 0); });
    }
    apply();
  }
  sel.addEventListener("change", apply);
  input.addEventListener("input", clean);
  apply();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup); else setup();
})();
