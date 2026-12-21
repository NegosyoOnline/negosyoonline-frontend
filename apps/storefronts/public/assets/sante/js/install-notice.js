/* This storefront's own file (ClickUp z8uq9mwzz3, TWC-HOME-FIX-2, TWC-HOME-FIX-3): the behaviour of the "Install TWC and the Santé app on your phone" notice (a tablet or computer). No library, no inline script.
   - It has no confirm button: the steps are cleared only by confirming on the phone (the API flags then stop the notice being drawn).
   - The X and Esc: hide it for this signed-in visit only. The page carries data-session, a value that is new at every sign-in (an HMAC of the session, never the token); the X stores it in this
     browser, and the notice stays hidden while the stored value equals the page's. A new sign-in is a new value, so it shows again.
   - Focus stays inside while it is open (Tab and Shift+Tab wrap); nothing is focused on open except the dialog itself; the page behind does not scroll. */
(function () {
  "use strict";
  var KEY = "no-install-notice-dismissed";
  var root = document.querySelector("[data-install-notice]");
  if (!root) return;
  var dlg = root.querySelector("[data-install-notice-dialog]");
  var session = root.getAttribute("data-session") || "";
  var memory = "";

  function read() {
    try { return window.localStorage.getItem(KEY) || ""; } catch (e) { /* storage blocked: fall through */ }
    try { return window.sessionStorage.getItem(KEY) || ""; } catch (e2) { return memory; }
  }
  function write(v) {
    memory = v;
    try { window.localStorage.setItem(KEY, v); return; } catch (e) { /* try the next */ }
    try { window.sessionStorage.setItem(KEY, v); } catch (e2) { /* kept in memory for this page only */ }
  }

  function hide() {
    document.removeEventListener("keydown", onKey, true);
    document.body.classList.remove("in-open");
    root.hidden = true;
  }
  function dismiss() { write(session); hide(); }

  function focusables() {
    var all = dlg.querySelectorAll("a[href], button:not([disabled])");
    return Array.prototype.filter.call(all, function (n) { return !n.hidden && n.getAttribute("hidden") === null; });
  }
  function onKey(ev) {
    if (ev.key === "Escape" || ev.key === "Esc") { ev.preventDefault(); dismiss(); return; }
    if (ev.key !== "Tab") return;
    var f = focusables();
    if (f.length === 0) { ev.preventDefault(); dlg.focus(); return; }
    var first = f[0], last = f[f.length - 1], at = document.activeElement;
    if (!dlg.contains(at)) { ev.preventDefault(); first.focus(); }
    else if (ev.shiftKey && (at === first || at === dlg)) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && at === last) { ev.preventDefault(); first.focus(); }
  }

  if (session && read() === session) { root.parentNode.removeChild(root); return; }

  var close = root.querySelector("[data-install-notice-close]");
  if (close) close.addEventListener("click", dismiss);

  root.hidden = false;
  document.body.classList.add("in-open");
  document.addEventListener("keydown", onKey, true);
  dlg.focus({ preventScroll: true });
})();
