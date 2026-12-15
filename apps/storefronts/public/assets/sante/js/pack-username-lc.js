/* Santé usernames are a-z and 0-9 only (Coach Ed 2026-12-15, ClickUp z8uq9m92fv): the Preferred and Secondary username fields lowercase the letters and drop every other
   character (symbols, spaces, punctuation, accents) as it is typed or pasted, keeping the caret where it was, and filter again when the form is sent.
   Covers every form on the page through one listener on the document. */
(function () {
  "use strict";
  function isUser(el) { return !!el && el.tagName === "INPUT" && (el.name === "desired_username" || el.name === "alternate_username"); }
  function clean(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ""); }
  function fix(el) {
    var v = el.value, n = clean(v);
    if (v === n) return;
    var a = null, b = null;
    try { a = el.selectionStart; b = el.selectionEnd; } catch (e) { /* a type with no caret */ }
    el.value = n;
    if (a !== null) { try { el.setSelectionRange(clean(v.slice(0, a)).length, clean(v.slice(0, b)).length); } catch (e) { /* ignore */ } }
  }
  document.addEventListener("input", function (e) { if (isUser(e.target)) fix(e.target); }, true);
  document.addEventListener("submit", function (e) {
    var f = e.target && e.target.elements;
    if (!f) return;
    ["desired_username", "alternate_username"].forEach(function (n) { if (isUser(f[n])) fix(f[n]); });
  }, true);
})();
