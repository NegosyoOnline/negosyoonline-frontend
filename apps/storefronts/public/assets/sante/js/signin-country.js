/* The sign-in mobile box's country picker (SIGNIN-COUNTRY-DROPDOWN). The dropdown itself is the house one (pack-select.js enhances
   select[data-pk-select]); this script only follows its native <select>: the +dial label, the placeholder and the length bound change
   with the country, and the typed number is cleaned to digits (the Philippines keep phone-box.js's 9XX XXX XXXX grouping). The server
   joins +dial and the digits into the E.164 number, so the page works without this script too. */
(function () {
  "use strict";
  var sel = document.querySelector("select[name=country]");
  var input = document.getElementById("contact");
  var prefix = document.querySelector("[data-cc-prefix]");
  if (!sel || !input) return;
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
    if (prefix) prefix.textContent = "+" + o.getAttribute("data-dial");
    input.placeholder = o.getAttribute("data-ph") || "";
    input.maxLength = (parseInt(o.getAttribute("data-max"), 10) || 15) + 2;
    clean();
  }
  sel.addEventListener("change", apply);
  input.addEventListener("input", clean);
  apply();
})();
