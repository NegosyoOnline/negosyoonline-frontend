/* This storefront's own file (ClickUp z8uq9mwzz3, TWC-HOME-SCREEN-PROMPT): the behaviour of the "Add TWC to your Home Screen" popup. No library, no inline script.
   - Opened from the Home Screen (standalone display mode): the member has already added it, so the page confirms silently (same post as the button) and shows no popup.
   - The iPhone / Android choice switches the two video panels (the other video is paused); the device default comes from the page (data-device).
   - "I already added it": posts to this site's own /dashboard/twc-home/confirm/ (the server adds the member session); on success the popup is removed for good (and the page
     reloads when the Santé app popup is due next, data-next), on failure a short line shows and the popup stays.
   - The X and Esc: hide it for this signed-in visit only. The page carries data-session, a value that is new at every sign-in (an HMAC of the session, never the token);
     the X stores it in this browser, and the popup stays hidden while the stored value equals the page's. A new sign-in is a new value, so it shows again.
   - Focus stays inside while it is open (Tab and Shift+Tab wrap); nothing is focused on open except the dialog itself; the page behind does not scroll. */
(function () {
  "use strict";
  var KEY = "no-twc-home-dismissed";
  var root = document.querySelector("[data-twc-home]");
  if (!root) return;
  var dlg = root.querySelector("[data-twc-home-dialog]");
  var session = root.getAttribute("data-session") || "";
  var memory = "";
  var nav = window.navigator || {};

  function post(onOk, onFail) {
    var body = new FormData();
    body.append("confirm", "1");
    fetch(root.getAttribute("data-confirm-path"), { method: "POST", body: body, credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (r) {
        return r.json().then(function (j) { return { status: r.status, json: j }; }, function () { return { status: r.status, json: {} }; });
      })
      .then(function (a) {
        if (a.status === 200 && a.json && a.json.ok === true) { onOk(); return; }
        onFail(a);
      })
      .catch(function () { onFail(null); });
  }
  function done() {
    root.hidden = true;
    if (root.parentNode) root.parentNode.removeChild(root);
    if (root.getAttribute("data-next") !== null && window.location && window.location.reload) window.location.reload();
  }

  function standalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || nav.standalone === true;
  }
  if (standalone()) { post(done, function () { if (root.parentNode) root.parentNode.removeChild(root); }); return; }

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
    document.body.classList.remove("th-open");
    root.hidden = true;
  }
  function dismiss() { write(session); hide(); }

  function focusables() {
    var all = dlg.querySelectorAll("a[href], button:not([disabled]), video[controls]");
    return Array.prototype.filter.call(all, function (n) {
      return !n.hidden && n.getAttribute("hidden") === null && !(n.closest && n.closest("[hidden]"));
    });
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

  /* ---- the iPhone / Android choice ---- */
  var tabs = Array.prototype.slice.call(root.querySelectorAll("[data-twc-home-tab]"));
  var panels = Array.prototype.slice.call(root.querySelectorAll("[data-twc-home-panel]"));
  function choose(which, focus) {
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-twc-home-tab") === which;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.setAttribute("tabindex", on ? "0" : "-1");
      if (on && focus) t.focus();
    });
    panels.forEach(function (p) {
      var on = p.getAttribute("data-twc-home-panel") === which;
      p.hidden = !on;
      if (!on) {
        var v = p.querySelector("video");
        if (v && v.pause) v.pause();
      }
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { choose(t.getAttribute("data-twc-home-tab"), false); });
    t.addEventListener("keydown", function (ev) {
      var to = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? i + 1 : ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? i - 1 : -1;
      if (to < 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      choose(tabs[(to + tabs.length) % tabs.length].getAttribute("data-twc-home-tab"), true);
    });
  });
  var start = root.getAttribute("data-device");
  if (start && tabs.length) choose(start, false);

  var close = root.querySelector("[data-twc-home-close]");
  var have = root.querySelector("[data-twc-home-have]");
  var err = root.querySelector("[data-twc-home-error]");
  if (close) close.addEventListener("click", dismiss);

  function fail(a) {
    if (a && a.status === 401 && a.json && a.json.redirect) { window.location.assign(a.json.redirect); return; }
    if (err) { err.textContent = root.getAttribute("data-error") || ""; err.hidden = false; }
    if (have) have.disabled = false;
  }
  if (have) have.addEventListener("click", function () {
    if (have.disabled) return;
    have.disabled = true;
    if (err) err.hidden = true;
    post(function () { document.removeEventListener("keydown", onKey, true); document.body.classList.remove("th-open"); done(); }, fail);
  });

  root.hidden = false;
  document.body.classList.add("th-open");
  document.addEventListener("keydown", onKey, true);
  dlg.focus({ preventScroll: true });
})();
