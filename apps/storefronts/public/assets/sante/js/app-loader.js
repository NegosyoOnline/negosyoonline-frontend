/* The installed app's loading screen (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN): the TWC primary logo (without its tagline) centred on the launch colour, shown only inside the installed app
   (standalone display mode, never in a browser tab), only on the first page load of an app session, only if that page is still loading after 300 ms (a fast load
   never sees it), and removed as soon as the page is interactive (DOMContentLoaded). Loaded async from the head by pwaHead; the icon address and colour come from
   the script tag's data attributes, so no host or brand is written here. */
(function () {
  "use strict";
  var nav = window.navigator || {};
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || nav.standalone === true;
  if (!standalone || document.readyState !== "loading") return;
  var KEY = "app-loader-shown";
  try { if (window.sessionStorage.getItem(KEY) === "1") return; window.sessionStorage.setItem(KEY, "1"); } catch (e) { /* no storage: it just shows on every slow load */ }
  var tag = document.currentScript;
  var overlay = null;
  /* Ask for the logo now, not at 300 ms, so it is already on its way (or in the worker's cache) when the overlay is built. */
  var icon = document.createElement("img");
  icon.alt = "";
  icon.width = 320;
  icon.height = 224;
  try { icon.fetchPriority = "high"; } catch (e) { /* not supported: default priority */ }
  icon.src = (tag && tag.getAttribute("data-icon")) || "";
  icon.style.cssText = "width:60vw;max-width:320px;height:auto";
  var timer = window.setTimeout(function () {
    var host = document.body || document.documentElement;
    overlay = document.createElement("div");
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.cssText = "position:fixed;top:0;right:0;bottom:0;left:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;pointer-events:none;transition:opacity .2s ease;background:" + ((tag && tag.getAttribute("data-color")) || "#fff");
    overlay.appendChild(icon);
    host.appendChild(overlay);
  }, 300);
  document.addEventListener("DOMContentLoaded", function () {
    window.clearTimeout(timer);
    if (!overlay) return;
    var gone = overlay;
    overlay = null;
    gone.style.opacity = "0";
    window.setTimeout(function () { if (gone.parentNode) gone.parentNode.removeChild(gone); }, 220);
  });
})();
