/* Santé usernames are lowercase only (Coach Ed 2026-12-15, ClickUp z8uq9m92fv): the Preferred and Secondary username fields lowercase what is typed or pasted,
   keeping the caret where it was, and lowercase again when the form is sent. Covers every form on the page through one listener on the document. */
(function () {
  "use strict";
  function isUser(el) { return !!el && el.tagName === "INPUT" && (el.name === "desired_username" || el.name === "alternate_username"); }
  function lower(el) {
    var v = el.value, l = v.toLowerCase();
    if (v === l) return;
    var a = null, b = null;
    try { a = el.selectionStart; b = el.selectionEnd; } catch (e) { /* a type with no caret */ }
    el.value = l;
    if (a !== null && l.length === v.length) { try { el.setSelectionRange(a, b); } catch (e) { /* ignore */ } }
  }
  document.addEventListener("input", function (e) { if (isUser(e.target)) lower(e.target); }, true);
  document.addEventListener("submit", function (e) {
    var f = e.target && e.target.elements;
    if (!f) return;
    ["desired_username", "alternate_username"].forEach(function (n) { if (isUser(f[n])) lower(f[n]); });
  }, true);
})();
