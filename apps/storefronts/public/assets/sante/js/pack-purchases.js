/* This storefront's own file: My Purchases (/dashboard/purchases/), ClickUp z8uq9mwhfr, ruling MYPURCHASES-ORDER-CARDS (Coach Ed, 2026-12-20). Plain ES5, no inline script. It does four things:
   1. No ring or border after a mouse click: a pointer press marks <html class="mp-pointer"> and a key press clears it, so the keyboard focus ring (:focus-visible) shows for the keyboard only, even when a script moves the focus back (the receipt dialog).
   2. View Details is an accordion: only one card's details are open at a time; opening one closes the others. The summary's aria-expanded follows the state. A link to #order-<id> (where Xendit sends the buyer back) opens that card's details and scrolls to it.
   3. Continue to payment / Pay again (an unpaid shop or sale order): POST the order's pay address through the page's own proxy and go to Xendit's own address.
   4. An order awaiting payment is read every 3 seconds (20 reads at most) through its own proxy, and the page reloads when its payment state changes. A sale order (data-mp-status-post) is read by POST, the only method the sale proxies take; a Shop order by GET. The server decides the state; this page only asks for it. */
(function () {
  "use strict";
  var root = document.documentElement;

  /* 1. keyboard-only focus ring */
  function pointer() { root.classList.add("mp-pointer"); }
  function keyboard() { root.classList.remove("mp-pointer"); }
  document.addEventListener("pointerdown", pointer, true);
  document.addEventListener("mousedown", pointer, true);
  document.addEventListener("touchstart", pointer, true);
  document.addEventListener("keydown", keyboard, true);

  /* 2. one View Details open at a time */
  function sum(fold) { return fold.querySelector(".mp-fold-sum"); }
  function sync(fold) { var s = sum(fold); if (s) s.setAttribute("aria-expanded", fold.open ? "true" : "false"); }
  function all() { return Array.prototype.slice.call(document.querySelectorAll(".mp-fold")); }
  function closeOthers(fold) { all().forEach(function (o) { if (o !== fold && o.open) { o.open = false; sync(o); } }); }
  document.addEventListener("toggle", function (e) {
    var fold = e.target;
    if (!fold || !fold.classList || !fold.classList.contains("mp-fold")) return;
    sync(fold);
    if (fold.open) closeOthers(fold);
  }, true);
  all().forEach(sync);

  function openFromHash() {
    var id = "";
    try { id = decodeURIComponent(String(window.location.hash || "").slice(1)); } catch (e) { id = ""; }
    if (!/^order-/.test(id)) return;
    var card = document.getElementById(id);
    if (!card) return;
    var fold = card.querySelector(".mp-fold");
    if (fold) { closeOthers(fold); fold.open = true; sync(fold); }
    if (card.scrollIntoView) card.scrollIntoView({ block: "center" });
  }
  openFromHash();
  window.addEventListener("hashchange", openFromHash);

  /* 3. Continue to payment / Pay again */
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest("[data-mp-pay]") : null;
    if (!btn) return;
    e.preventDefault();
    var card = btn.closest(".mp-event"), err = card ? card.querySelector("[data-mp-pay-err]") : null, x = new XMLHttpRequest();
    btn.disabled = true; if (err) err.hidden = true;
    x.open("POST", btn.getAttribute("data-mp-pay"), true);
    x.setRequestHeader("Accept", "application/json"); x.setRequestHeader("Content-Type", "application/json");
    x.onload = function () {
      var b = {}; try { b = JSON.parse(x.responseText); } catch (er) { /* ignore */ }
      if (x.status === 401) { window.location.replace("/"); return; }
      if (x.status === 200 && typeof b.invoice_url === "string" && /^https:\/\//.test(b.invoice_url)) { window.location.assign(b.invoice_url); return; }
      btn.disabled = false;
      if (err) { err.textContent = (b.error && b.error.message) || "We could not open the payment page. Please try again in a moment."; err.hidden = false; }
    };
    x.onerror = function () { btn.disabled = false; if (err) { err.textContent = "We could not reach the server. Please try again."; err.hidden = false; } };
    x.send("{}");
  });

  /* 4. the refresh while an order awaits payment */
  function watch(card) {
    var url = card.getAttribute("data-mp-status-path"), was = card.getAttribute("data-mp-status"), post = !!card.getAttribute("data-mp-status-post"), tries = 0;
    if (!url) return;
    function again() { setTimeout(poll, 3000); }
    function poll() {
      tries += 1;
      var x = new XMLHttpRequest();
      x.open(post ? "POST" : "GET", url, true);
      x.setRequestHeader("Accept", "application/json");
      if (post) x.setRequestHeader("Content-Type", "application/json");
      x.onload = function () {
        var b = {}; try { b = JSON.parse(x.responseText); } catch (er) { /* ignore */ }
        if (x.status === 401) { window.location.replace("/"); return; }
        if (b && typeof b.payment_state === "string" && b.payment_state !== was) { window.location.reload(); return; }
        if (tries < 20) again();
      };
      x.onerror = function () { if (tries < 20) again(); };
      x.send(post ? "{}" : null);
    }
    again();
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-mp-poll]"), watch);
})();
