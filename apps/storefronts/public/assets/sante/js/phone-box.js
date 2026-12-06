/* This storefront's own file (MOBILE-INPUTS, ClickUp z8uq9mqb9a): pack-phone.js, the TWCinc copy, stays byte for byte; this one adds window.NOPhone for forms a script builds.
   The approved +63 mobile box (as the delivery address and checkout): the local part after a fixed +63 prefix, digits only, at most ten,
   shown 9XX XXX XXXX as the buyer types or pastes. A pasted +63 / 63 prefix or a leading 0 is dropped and the caret stays in place. The
   server reads the number and stores E.164. Bind any input[data-pp-phone] on a server-drawn page; a script that builds its own form calls
   window.NOPhone.bind(input) (the same behaviour as NOAddressPicker.bindPhone of pack-address.js; tests/phone-input.test.ts holds the two together).
   NOPhone.digits(raw) is the ten local digits, NOPhone.body(raw) the "0" + ten digits the API takes ("" when there are none). */
(function () {
  "use strict";
  function digits(raw) {
    var d = (raw || "").replace(/\D/g, "");
    if (d.slice(0, 3) === "639") d = d.slice(2);
    else if (d.charAt(0) === "0") d = d.slice(1);
    return d.slice(0, 10);
  }
  function format(raw) {
    var d = digits(raw);
    return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)].filter(Boolean).join(" ");
  }
  function bind(input) {
    if (!input) return;
    input.addEventListener("input", function () {
      var caret = input.selectionStart == null ? input.value.length : input.selectionStart;
      var before = digits(input.value.slice(0, caret)).length;
      var formatted = format(input.value);
      if (formatted === input.value) return;
      input.value = formatted;
      var pos = 0, seen = 0;
      while (pos < formatted.length && seen < before) {
        if (/\d/.test(formatted.charAt(pos))) seen++;
        pos++;
      }
      if (document.activeElement === input) input.setSelectionRange(pos, pos);
    });
    if (input.value) input.value = format(input.value);
  }
  window.NOPhone = { bind: bind, digits: digits, format: format, body: function (raw) { var d = digits(raw); return d ? "0" + d : ""; } };
  document.querySelectorAll("input[data-pp-phone]").forEach(bind);
})();
