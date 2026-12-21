/* This storefront's own file (ClickUp z8uq9mwzz3, TWC-HOME-SCREEN-PROMPT; TWC-HOME-FIX-2): the behaviour of the "Add TWC to your Home Screen" popup (a phone only). No library, no inline script.
   - Opened from the Home Screen (standalone display mode): the member has already added it, so the page confirms silently (same post as the button) and shows no popup.
   - One video, no iPhone / Android choice. Android (TWC-HOME-FIX-4): the main button is ALWAYS "Install app". With the browser's install offer (beforeinstallprompt, as the old install card did)
     a tap runs the browser's install; an accepted answer or the appinstalled event confirms by itself (same post as the button) and closes the popup. With no offer (not fired yet,
     another browser, plain http) a tap shows the menu steps inside the popup. "I already added it" is a small link under it and still confirms. iPhone has no web install API: "I already added it" only.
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

  /* Android: the browser says the app was installed (our button or its own menu): confirm and close. */
  var saving = false;
  function autoConfirm() {
    if (saving) return;
    saving = true;
    post(done, function (a) { saving = false; if (!root.hidden) fail(a); });
  }
  window.addEventListener("appinstalled", autoConfirm);

  function read() {
    try { return window.localStorage.getItem(KEY) || ""; } catch (e) { /* storage blocked: fall through */ }
    try { return window.sessionStorage.getItem(KEY) || ""; } catch (e2) { return memory; }
  }
  function write(v) {
    memory = v;
    try { window.localStorage.setItem(KEY, v); return; } catch (e) { /* try the next */ }
    try { window.sessionStorage.setItem(KEY, v); } catch (e2) { /* kept in memory for this page only */ }
  }

  /* Bunny's embed player lays itself out at least 200px wide, so in a narrower frame it would be cut off at the right: draw the player at 200px (9:16) and scale it down to the frame. */
  var MIN_PLAYER = 200;
  function fit() {
    var frame = root.querySelector("[data-twc-home-video]");
    var box = frame && frame.parentNode;
    if (!frame || !frame.style || !box || !box.clientWidth) return;
    var w = box.clientWidth;
    if (w >= MIN_PLAYER) { frame.style.width = ""; frame.style.height = ""; frame.style.transform = ""; return; }
    frame.style.width = MIN_PLAYER + "px";
    frame.style.height = (MIN_PLAYER * 16 / 9) + "px";
    frame.style.transformOrigin = "0 0";
    frame.style.transform = "scale(" + (w / MIN_PLAYER) + ")";
  }
  function stopVideo() {
    stopPlayer();
    var frame = root.querySelector("[data-twc-home-video]");
    if (frame && frame.parentNode) frame.parentNode.removeChild(frame); // the embedded player stops with it
  }
  function hide() {
    stopVideo();
    document.removeEventListener("keydown", onKey, true);
    document.body.classList.remove("th-open");
    root.hidden = true;
  }
  function dismiss() { write(session); hide(); }

  function focusables() {
    var all = dlg.querySelectorAll("a[href], button:not([disabled])");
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

  var close = root.querySelector("[data-twc-home-close]");
  var have = root.querySelector("[data-twc-home-have]");
  var install = root.querySelector("[data-twc-home-install]");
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

  /* ---- Android "Install app" ---- */
  var deferred = null;
  var steps = root.querySelector("[data-twc-home-steps]");
  if (install) {
    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      deferred = event;
    });
    install.addEventListener("click", function () {
      if (!deferred) { if (steps) steps.hidden = false; return; } // no browser install offer: say where the menu item is
      var prompt = deferred;
      deferred = null;
      prompt.prompt();
      if (prompt.userChoice && prompt.userChoice.then) prompt.userChoice.then(function (r) { if (r && r.outcome === "accepted") autoConfirm(); }, function () {});
    });
  }

  /* ---- the how-to video: our own <video> + the self-hosted hls.js (TWC-HOME-FIX-8). Only a play button in the middle and a bar with play/pause, mute and full screen. If hls.js is not supported
     (no MediaSource / ManagedMediaSource) or the stream fails, the Bunny embed (data-fallback) takes its place, as before. ---- */
  var player = root.querySelector("[data-twc-home-player]");
  var hlsInstance = null;
  var media = null;
  function stopPlayer() {
    if (media && media.pause) { try { media.pause(); } catch (e) { /* already gone */ } }
    if (hlsInstance) { try { hlsInstance.destroy(); } catch (e2) { /* already gone */ } hlsInstance = null; }
  }
  function showEmbed() {
    var box = player && player.parentNode;
    var src = player ? player.getAttribute("data-fallback") : "";
    stopPlayer();
    if (!box || !src) return;
    box.removeChild(player);
    var f = document.createElement("iframe");
    f.className = "th-video";
    f.setAttribute("loading", "lazy");
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    f.setAttribute("src", src);
    f.setAttribute("allow", "accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen;");
    f.setAttribute("allowfullscreen", "true");
    f.setAttribute("title", "How to add TWC to your Home Screen");
    f.setAttribute("data-twc-home-video", "");
    box.appendChild(f);
    player = null;
    fit();
  }
  function startPlayer() {
    media = player.querySelector("video");
    var big = player.querySelector("[data-twc-home-bigplay]");
    var pp = player.querySelector("[data-twc-home-pp]");
    var mute = player.querySelector("[data-twc-home-mute]");
    var full = player.querySelector("[data-twc-home-full]");
    if (!media || !media.addEventListener) { showEmbed(); return; }
    function state() {
      var playing = !media.paused && !media.ended;
      player.setAttribute("data-state", playing ? "playing" : "paused");
      if (pp) pp.setAttribute("aria-label", pp.getAttribute(playing ? "data-pause" : "data-play"));
      if (mute) {
        mute.setAttribute("aria-label", mute.getAttribute(media.muted ? "data-unmute" : "data-mute"));
        mute.setAttribute("data-muted", media.muted ? "1" : "0");
      }
    }
    function toggle() {
      if (media.paused || media.ended) { var r = media.play(); if (r && r.catch) r.catch(function () { /* the browser refused: the button stays */ }); }
      else media.pause();
    }
    ["play", "pause", "ended", "volumechange"].forEach(function (n) { media.addEventListener(n, state); });
    media.addEventListener("click", toggle);
    if (big) big.addEventListener("click", toggle);
    if (pp) pp.addEventListener("click", toggle);
    if (mute) mute.addEventListener("click", function () { media.muted = !media.muted; state(); });
    if (full) full.addEventListener("click", function () {
      if (media.webkitEnterFullscreen) { media.webkitEnterFullscreen(); return; } // iPhone: the system player
      var el = player.requestFullscreen ? player : media;
      if (el.requestFullscreen) { var r = el.requestFullscreen(); if (r && r.catch) r.catch(function () {}); }
    });
    state();
    var script = document.createElement("script");
    script.src = player.getAttribute("data-hls");
    script.async = true;
    script.onerror = showEmbed;
    script.onload = function () {
      var Hls = window.Hls;
      if (!player || !Hls || !Hls.isSupported || !Hls.isSupported()) { showEmbed(); return; }
      if (window.ManagedMediaSource) media.disableRemotePlayback = true;
      hlsInstance = new Hls({ enableWorker: false });
      hlsInstance.on(Hls.Events.ERROR, function (ev, data) { if (data && data.fatal) showEmbed(); });
      hlsInstance.loadSource(player.getAttribute("data-src"));
      hlsInstance.attachMedia(media);
    };
    document.head.appendChild(script);
  }

  root.hidden = false;
  document.body.classList.add("th-open");
  if (player) startPlayer();
  fit();
  window.addEventListener("resize", fit);
  document.addEventListener("keydown", onKey, true);
  dlg.focus({ preventScroll: true });
})();
