/* This storefront's own file (ClickUp z8uq9mwzz3, TWC-HOME-FIX-2): the behaviour of the "Install TWC and the Santé app on your phone" notice (a tablet or computer). No library, no inline script.
   - Each open item has its own "I already did this" button: it posts to that item's confirm path (this site's own /dashboard/twc-home/confirm/ or /dashboard/sante-app/confirm/; the server adds
     the member session). On success that item is removed; when none is left the notice goes away. On failure a short line shows and the item stays.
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
  var err = root.querySelector("[data-install-notice-error]");
  var items = Array.prototype.slice.call(root.querySelectorAll("[data-install-item]"));
  if (close) close.addEventListener("click", dismiss);

  function fail(button, a) {
    if (a && a.status === 401 && a.json && a.json.redirect) { window.location.assign(a.json.redirect); return; }
    if (err) { err.textContent = root.getAttribute("data-error") || ""; err.hidden = false; }
    button.disabled = false;
  }
  function remove(item) {
    if (item.parentNode) item.parentNode.removeChild(item);
    items = items.filter(function (i) { return i !== item; });
    if (items.length === 0) { hide(); if (root.parentNode) root.parentNode.removeChild(root); }
    else if (dlg && dlg.focus) dlg.focus({ preventScroll: true });
  }
  items.forEach(function (item) {
    var button = item.querySelector("[data-install-done]");
    if (!button) return;
    button.addEventListener("click", function () {
      if (button.disabled) return;
      button.disabled = true;
      if (err) err.hidden = true;
      var body = new FormData();
      body.append("confirm", "1");
      fetch(item.getAttribute("data-confirm-path"), { method: "POST", body: body, credentials: "same-origin", headers: { Accept: "application/json" } })
        .then(function (r) {
          return r.json().then(function (j) { return { status: r.status, json: j }; }, function () { return { status: r.status, json: {} }; });
        })
        .then(function (a) {
          if (a.status === 200 && a.json && a.json.ok === true) { remove(item); return; }
          fail(button, a);
        })
        .catch(function () { fail(button, null); });
    });
  });

  root.hidden = false;
  document.body.classList.add("in-open");
  document.addEventListener("keydown", onKey, true);
  dlg.focus({ preventScroll: true });
})();
