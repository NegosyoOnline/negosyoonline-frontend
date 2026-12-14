/* The installable app's page script, on the member dashboard only (ClickUp z8uq9mte70): registers the dashboard worker, shows "New version, tap to reload"
   when a new worker is waiting, and runs the install prompt (the "Install app" menu item and the dismissible card; iPhone steps; the Facebook and Messenger
   in-app-browser note). It reads every address from data attributes of the page, so no host name is written here. The page markup holds the prompt only while
   INSTALL_PROMPT_ENABLED is on (src/lib/pwa.ts); with it off this script just registers the worker and watches for updates. */
(function () {
  "use strict";
  var root = document.querySelector("[data-pwa-root]");
  if (!root) return;

  var KEY = "sante-pwa-card-dismissed";
  var nav = window.navigator || {};

  /* ---- the worker and its update notice ---- */
  var notice = document.querySelector("[data-pwa-update]");
  var reloadBtn = document.querySelector("[data-pwa-reload]");

  function showUpdate(waiting) {
    if (!notice || !reloadBtn) return;
    notice.hidden = false;
    reloadBtn.addEventListener("click", function () {
      var reloaded = false;
      nav.serviceWorker.addEventListener("controllerchange", function () {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });
      waiting.postMessage({ type: "SKIP_WAITING" });
    });
  }

  function watch(registration) {
    if (registration.waiting && nav.serviceWorker.controller) showUpdate(registration.waiting);
    registration.addEventListener("updatefound", function () {
      var worker = registration.installing;
      if (!worker) return;
      worker.addEventListener("statechange", function () {
        if (worker.state === "installed" && nav.serviceWorker.controller) showUpdate(worker);
      });
    });
  }

  if (nav.serviceWorker) {
    nav.serviceWorker.register(root.getAttribute("data-pwa-worker"), { scope: root.getAttribute("data-pwa-scope") }).then(watch, function () {});
  }

  /* ---- the install prompt ---- */
  var card = document.querySelector("[data-pwa-card]");
  var item = document.querySelector("[data-pwa-install-item]");
  var cardInstall = document.querySelector("[data-pwa-install-card]");
  var dismiss = document.querySelector("[data-pwa-dismiss]");
  if (!card && !item) return;

  function standalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || nav.standalone === true;
  }
  if (standalone()) return; // installed: nothing to offer

  function remembered() {
    try { return window.localStorage.getItem(KEY) === "1"; } catch (e) { return false; }
  }
  function remember() {
    try { window.localStorage.setItem(KEY, "1"); } catch (e) { /* private mode: the card just returns next visit */ }
  }

  var ua = String(nav.userAgent || "");
  var inApp = /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram/i.test(ua);
  var ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints || 0) > 1);
  var deferred = null;

  function text(which) {
    var el = document.querySelector("[data-pwa-text-" + which + "]");
    if (el) el.hidden = false;
  }
  function showCard(which) {
    if (!card || remembered()) return;
    text(which);
    card.hidden = false;
  }
  function hideAll() {
    if (card) card.hidden = true;
    if (item) item.hidden = true;
    if (cardInstall) cardInstall.hidden = true;
  }

  if (inApp) {
    showCard("inapp"); // install does not work inside these browsers: say where to open the page
  } else if (ios) {
    showCard("ios");
  }

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferred = event;
    if (item) item.hidden = false;
    if (cardInstall && card && !remembered()) {
      cardInstall.hidden = false;
      showCard("android");
    }
  });

  function install() {
    if (!deferred) return;
    var prompt = deferred;
    deferred = null;
    prompt.prompt();
    if (prompt.userChoice && prompt.userChoice.then) prompt.userChoice.then(hideAll, hideAll);
  }
  if (item) item.addEventListener("click", install);
  if (cardInstall) cardInstall.addEventListener("click", install);

  if (dismiss) dismiss.addEventListener("click", function () {
    remember();
    if (card) card.hidden = true;
  });

  window.addEventListener("appinstalled", hideAll);
})();
