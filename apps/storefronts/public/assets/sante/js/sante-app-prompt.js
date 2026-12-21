/* This storefront's own file (ClickUp z8uq9mwyub, SANTE-APP-INSTALL-PROMPT): the behaviour of the "Get the Santé Mobile App" popup. No library, no inline script.
   - Install: a plain link; it marks nothing and does not close the popup.
   - "I already have the app": posts to this site's own /dashboard/sante-app/confirm/ (the server adds the member session); on success the popup is removed for good,
     on failure a short line shows and the popup stays.
   - The X and Esc: hide it for this signed-in visit only. The page carries data-session, a value that is new at every sign-in (an HMAC of the session, never the token);
     the X stores it in this browser, and the popup stays hidden while the stored value equals the page's. A new sign-in is a new value, so it shows again.
   - Focus stays inside while it is open (Tab and Shift+Tab wrap); nothing is focused on open except the dialog itself; the page behind does not scroll. */
(function () {
  "use strict";
  var KEY = "no-sante-app-dismissed";
  var root = document.querySelector("[data-app-prompt]");
  if (!root) return;
  var dlg = root.querySelector("[data-app-prompt-dialog]");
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
    document.body.classList.remove("ap-open");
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

  var close = root.querySelector("[data-app-prompt-close]");
  var have = root.querySelector("[data-app-prompt-have]");
  var err = root.querySelector("[data-app-prompt-error]");
  if (close) close.addEventListener("click", dismiss);

  function fail(message) {
    if (err) { err.textContent = message || root.getAttribute("data-error") || ""; err.hidden = false; }
    if (have) have.disabled = false;
  }
  if (have) have.addEventListener("click", function () {
    if (have.disabled) return;
    have.disabled = true;
    if (err) err.hidden = true;
    var body = new FormData();
    body.append("confirm", "1");
    fetch(root.getAttribute("data-confirm-path"), { method: "POST", body: body, credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (r) {
        return r.json().then(function (j) { return { status: r.status, json: j }; }, function () { return { status: r.status, json: {} }; });
      })
      .then(function (a) {
        if (a.status === 200 && a.json && a.json.ok === true) { hide(); root.parentNode.removeChild(root); return; }
        if (a.status === 401 && a.json && a.json.redirect) { window.location.assign(a.json.redirect); return; }
        fail("");
      })
      .catch(function () { fail(""); });
  });

  root.hidden = false;
  document.body.classList.add("ap-open");
  document.addEventListener("keydown", onKey, true);
  dlg.focus({ preventScroll: true });
})();
