/* Distributor SMS Marketing pages (ClickUp z8uq9mn1rd): opens the screen the page carries. /dashboard/sms/ (data-tab "", "bulk" or "schedule")
   opens the SMS Marketing screen of sms-inbox.js; /dashboard/contacts/ opens the Contacts screen of sms-contacts.js. No inline script is allowed,
   so the choice is read from the page's own attributes. Plain ES5. */
(function () {
  var inbox = document.getElementById("view-inbox");
  if (inbox && window.NOInbox) window.NOInbox.show("sms", inbox.getAttribute("data-tab") || "");
  var contacts = document.getElementById("view-contacts");
  if (contacts && window.NOContacts) window.NOContacts.show();

  /* Phone, keyboard up (DASH-MOBILE-INTUITIVE): a field that takes the focus must end up above the fixed bottom bar and above the keyboard. The browser
     only scrolls the field into the visible area, which still lets the fixed bar cover it, and the thread's reply box with its Send button sits below
     the field. After the focus, and when the visible area changes (the keyboard opening), the page scrolls just enough to clear both. */
  var app = document.querySelector(".sms-app");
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
