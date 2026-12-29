/* The store owner's Store Inbox page (ClickUp z8uq9mpu7f, S3 of the sales menus): opens the Inbox screen of store-inbox.js. No inline script is allowed, so the page's
   own element is the signal. The phone part is the one sms-boot.js has (DASH-MOBILE-INTUITIVE): a field that takes the focus must end up above the fixed bottom bar and
   above the keyboard; the reply box with its Send button sits below the field. Plain ES5. */
(function () {
  var inbox = document.getElementById("view-inbox");
  /* The Inbox page is the platform tabs SMS | Email (store-inbox-hub.js, ClickUp z8uq9mrxen); the tab is the address's ?tab=. Without the hub script the old Store Inbox screen opens. */
  if (inbox && window.NOStoreInboxHub) {
    var tab = "";
    try { tab = new URLSearchParams(location.search).get("tab") || ""; } catch (e) { tab = ""; }
    window.NOStoreInboxHub.show(tab);
  } else if (inbox && window.NOStoreInbox) window.NOStoreInbox.show("inbox", "");

  var app = document.getElementById("pp-dash-store-inbox") || document.querySelector(".sms-app");
  if (!app) return;
  var timer = 0;
  function reveal(el) {
    if (!el || !el.getBoundingClientRect) return;
    var vv = window.visualViewport, bar = document.querySelector("nav.mbn");
    var bottom = vv ? vv.offsetTop + vv.height : window.innerHeight, top = vv ? vv.offsetTop : 0;
    var br = bar ? bar.getBoundingClientRect() : null;
    if (br && br.height > 0 && br.top > top && br.top < bottom) bottom = br.top;
    var box = (el.closest && el.closest(".ib-reply")) || el, r = box.getBoundingClientRect();
    if (r.height > bottom - top - 16) { box = el; r = el.getBoundingClientRect(); }
    var d = 0;
    if (r.bottom > bottom - 8) d = r.bottom - bottom + 8;
    else if (r.top < top + 8) d = r.top - top - 8;
    if (d) window.scrollBy(0, d);
  }
  function later(el) { clearTimeout(timer); timer = setTimeout(function () { reveal(el); }, 280); }
  app.addEventListener("focusin", function (ev) {
    var t = ev.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== "file" && t.type !== "checkbox" && t.type !== "radio") later(t);
  });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", function () {
    var a = document.activeElement;
    if (a && app.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)) later(a);
  });
})();
