/* The installable app's page script, on the member dashboard only (ClickUp z8uq9mte70): registers the dashboard worker, shows "New version, tap to reload"
   when a new worker is waiting, and runs the "Install app" menu item. The old dismissible home card is gone (the TWC Home Screen popup, ClickUp z8uq9mwzz3,
   replaced it). It reads every address from data attributes of the page, so no host name is written here. The page markup holds the item only while
   INSTALL_PROMPT_ENABLED is on (src/lib/pwa.ts); with it off this script just registers the worker and watches for updates. */
(function () {
  "use strict";
  var root = document.querySelector("[data-pwa-root]");
  if (!root) return;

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

  /* ---- the "Install app" menu item (Android and desktop Chrome) ---- */
  var item = document.querySelector("[data-pwa-install-item]");
  if (!item) return;

  function standalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || nav.standalone === true;
  }
  if (standalone()) return; // installed: nothing to offer

  var deferred = null;

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferred = event;
    item.hidden = false;
  });

  function hideAll() { item.hidden = true; }
  item.addEventListener("click", function () {
    if (!deferred) return;
    var prompt = deferred;
    deferred = null;
    prompt.prompt();
    if (prompt.userChoice && prompt.userChoice.then) prompt.userChoice.then(hideAll, hideAll);
  });

  window.addEventListener("appinstalled", hideAll);
})();
