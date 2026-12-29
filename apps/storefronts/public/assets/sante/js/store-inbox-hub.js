/* The store owner's Inbox page in the Santé Dashboard (ClickUp z8uq9mrxen, EMAIL-MARKETING-DECISIONS, Coach Ed 2026-12-11; Partnership > Inbox): ONE inbox with a tab per platform, SMS | Email | Messenger.
   Each tab is the Inbox screen of store-inbox.js in that platform's mode ("sms": texts only, "email": emails only, "messenger": Facebook Messenger only), with its instant hide; SMS and Email also have
   select and close many. A tab shows only while its platform is open for the store: SMS when GET inquiries/channels/ says sms_available, Email when GET inquiries/email/status/ says available
   (a 404 or anything else leaves the tab out), Messenger when GET inquiries/channels/ says messenger_available (the server says it only when the all-stores switch is on). The tab is the address's ?tab= (sms, email or messenger); anything else is the first tab there is.
   The strip is drawn for two or more platforms, and also when Messenger is the only one. Where the Messenger tab is open the card's subtitle names it; elsewhere the page's own words stay. The website chat and the Facebook comments of the old
   Store Inbox stay in store-inbox.js and store-inbox-comments.js but are not reachable from this page. It asks window.NOOwner (owner-dash.js), so every call goes to this storefront's
   own proxy and never to Django. Plain ES5. Every word that came from the API reaches the page through textContent only. */
(function () {
  var D = window.NOOwner;
  var SITE = "me"; /* the store's own site: the shim drops it from every path */
  var PATH = "/dashboard/partnership/store-inbox/";
  /* The platforms, in tab order: [key, label]. */
  var PLATFORMS = [["sms", "SMS"], ["email", "Email"], ["messenger", "Messenger"]];
  var S = null;

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function say(text) { var l = byId("ib-live"); if (l) l.textContent = text; }

  function normTab(tab, open) {
    var ok = open || PLATFORMS.map(function (p) { return p[0]; });
    return ok.indexOf(tab) >= 0 ? tab : ok[0] || "";
  }
  function tabPath(tab) { return PATH + (tab ? "?tab=" + tab : ""); }
  function labelOf(t) { for (var i = 0; i < PLATFORMS.length; i++) if (PLATFORMS[i][0] === t) return PLATFORMS[i][1]; return ""; }
  function openList(avail) { return PLATFORMS.filter(function (p) { return avail && avail[p[0]] === true; }).map(function (p) { return p[0]; }); }

  /* The unread bubble of each tab (EMAIL-MARKETING-LOCAL-FEEDBACK-1, Coach Ed 2026-12-11): the same .sec-count bubble as the menu, the open conversations of that platform that are unread. The counts are
     pack-partnership.js's (window.NOPartnerUnread), the one source of the menu bubble too, so the two always agree; it announces each change as "no-unread". No bubble at 0; 99+ above 99. */
  function countOf(key) { var p = window.NOPartnerUnread; var c = p && p.get ? p.get() : null; var n = c ? c[key] : 0; return typeof n === "number" && isFinite(n) && n > 0 ? Math.floor(n) : 0; }
  function paintTab(b) {
    var key = b.getAttribute("data-ch"), n = countOf(key), c = b.querySelector ? b.querySelector(".sec-count") : null;
    if (n <= 0) { if (c && c.parentNode) c.parentNode.removeChild(c); b.removeAttribute("aria-label"); return; }
    if (!c) { c = h("span", "sec-count tnum ib-tabn"); c.setAttribute("aria-hidden", "true"); b.appendChild(c); }
    c.textContent = n > 99 ? "99+" : String(n);
    b.setAttribute("aria-label", labelOf(key) + ", " + n + " unread");
  }
  var BTNS = []; /* the tab buttons on the page now */
  function paintTabs() { BTNS.forEach(paintTab); }
  if (document.addEventListener) document.addEventListener("no-unread", paintTabs);

  function drawTabs() {
    var host = byId("ss-tabs"); if (!host) return;
    clear(host); BTNS = [];
    var list = S.open;
    if (list.length < 2 && list[0] !== "messenger") return; /* SMS or Email alone: no tab strip, the screen is the page */
    var bar = h("div", "set-tabs ib-tabs"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Inbox");
    var btns = []; BTNS = btns;
    list.forEach(function (key) {
      var b = h("button", "ib-tab", labelOf(key)); b.setAttribute("type", "button"); b.setAttribute("role", "tab"); b.setAttribute("data-ch", key); b.setAttribute("id", "ib-tab-" + key);
      b.setAttribute("aria-selected", key === S.tab ? "true" : "false"); b.setAttribute("tabindex", key === S.tab ? "0" : "-1"); b.classList.toggle("is-on", key === S.tab);
      b.addEventListener("click", function () { setTab(key, true); });
      b.addEventListener("keydown", function (e) {
        var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, i = btns.indexOf(b);
        if (e.key === "Home") d = -i; else if (e.key === "End") d = btns.length - 1 - i;
        if (!d) return;
        e.preventDefault();
        var to = btns[(i + d + btns.length) % btns.length]; if (to) { to.focus(); setTab(to.getAttribute("data-ch"), true); }
      });
      btns.push(b); bar.appendChild(b); paintTab(b);
    });
    host.appendChild(bar);
  }
  function setTab(tab, push) {
    if (!S || !S.open) return;
    var next = normTab(tab, S.open);
    if (next === S.tab) return;
    S.tab = next;
    if (push) { try { history.replaceState(null, "", tabPath(next)); } catch (e) { /* the address stays */ } }
    drawAll(); say(labelOf(next) + ".");
  }
  /* The combined Inbox (ClickUp z8uq9n1kk7): the server marks the page; the tab row is not drawn and js/store-inbox-screens.js takes over. */
  function combined() { var a = byId("pp-dash-store-inbox"); return !!a && a.getAttribute("data-combined") === "1" && !!window.NOInboxScreens; }
  function drawAll() {
    if (!S) return;
    var root = byId("ib-root"); if (!root) return;
    if (window.NOStoreInbox) window.NOStoreInbox.hide();
    drawTabs();
    if (window.NOStoreInbox) window.NOStoreInbox.show(S.tab, "");
  }
  /* The combined list: every open channel on All, one button to cycle them. ?tab=sms|email|messenger opens that channel (old links); anything else All. */
  var CYCLE = ["sms", "messenger", "email"];
  function listTab(tab, open) { return open.length < 2 ? open[0] : open.indexOf(tab) >= 0 ? tab : "all"; }
  function address(tab) {
    try {
      var q = new URLSearchParams(location.search || "");
      if (tab === "all") q.delete("tab"); else q.set("tab", tab);
      var s = q.toString();
      history.replaceState(null, "", PATH + (s ? "?" + s : ""));
    } catch (e) { /* the address stays */ }
  }
  function startCombined(st, channels) {
    var open = CYCLE.filter(function (k) { return st.open.indexOf(k) >= 0; });
    /* an old SMS Marketing address ending in #inbox is redirected to a screen and keeps the fragment: it means the SMS list */
    if (window.location.hash === "#inbox" && open.indexOf("sms") >= 0) {
      st.wanted = "sms";
      try { history.replaceState(null, "", PATH + "?tab=sms"); } catch (e) { /* the address stays */ }
    }
    var wanted = st.wanted, list = { channels: open, onChannel: function (next) { if (S !== st) return; st.tab = next; address(next); window.NOStoreInbox.setMode(next); } };
    st.tab = listTab(wanted, open);
    if (open.length > 1 && wanted && st.tab !== wanted) address(st.tab);
    window.NOInboxScreens.start({
      open: st.open, broadcast: !!(channels.ok && channels.data && channels.data.messenger_broadcast_available === true),
      showList: function () {
        if (S !== st || !window.NOStoreInbox) return;
        if (!st.open.length) { none(); return; }
        window.NOStoreInbox.show(st.tab, "", list);
      }
    });
  }
  function none() {
    var root = byId("ib-root"); if (!root) return;
    clear(root);
    var box = h("div", "ib-state"), tile = h("span", "icon-tile ib-tile"); tile.setAttribute("aria-hidden", "true");
    box.appendChild(tile); box.appendChild(h("h2", "", "The Inbox is not available yet")); box.appendChild(h("p", "", "It is not open for this store right now. Nothing is wrong with your account."));
    var one = h("section", "ib-pane"); one.appendChild(box); var w = h("div", "ib-wrap ss-wrap"); w.appendChild(one); root.appendChild(w);
  }
  /* The server's hourly read limit answered one of the first two reads of the combined page: its words and a Try again, never "not open"; asked again later. */
  function busyBox(res) {
    var root = byId("ib-root"); if (!root) return;
    clear(root);
    var st = S, box = h("div", "ib-state ib-err"), again = h("button", "no-btn no-btn-primary", "Try again"); box.setAttribute("role", "alert"); again.setAttribute("type", "button");
    function retry() { if (S === st) show(st.wanted); }
    again.addEventListener("click", retry);
    box.appendChild(h("h2", "", "We couldn't load your conversations"));
    box.appendChild(h("p", "", res.data && res.data.message ? res.data.message : "Please try again."));
    box.appendChild(again);
    var one = h("section", "ib-pane"), w = h("div", "ib-wrap ss-wrap"); one.appendChild(box); w.appendChild(one); root.appendChild(w);
    setTimeout(retry, 60000);
  }
  /* The card's subtitle as the page drew it speaks of texts and emails only. It is changed just where the Messenger tab is open. */
  function subtitle(open) {
    if (open.indexOf("messenger") < 0) return;
    var p = document.querySelector(".phq-store .card-sub");
    if (p) p.textContent = open.length > 1 ? "Texts, emails and Messenger messages, in one place" : "Messenger messages from your customers, in one place";
  }
  function show(tab) {
    S = { tab: tab, wanted: tab, open: null };
    var st = S;
    Promise.all([D.call("GET", "/sites/" + SITE + "/inquiries/channels/", null, true), D.call("GET", "/sites/" + SITE + "/inquiries/email/status/", null, true)]).then(function (r) {
      if (S !== st) return;
      if (r[0].status === 401 || r[1].status === 401) return;
      var full = r[0].status === 429 ? r[0] : r[1].status === 429 ? r[1] : null;
      if (full && combined()) { busyBox(full); return; }
      var avail = {
        sms: !!(r[0].ok && r[0].data && r[0].data.sms_available === true),
        email: !!(r[1].ok && r[1].data && r[1].data.available === true),
        messenger: !!(r[0].ok && r[0].data && r[0].data.messenger_available === true)
      };
      /* only now is the Messenger count read and added to the menu bubble: a store without the tab makes no request for it */
      if (avail.messenger && window.NOPartnerUnread && window.NOPartnerUnread.enable) window.NOPartnerUnread.enable("messenger");
      st.open = openList(avail);
      subtitle(st.open);
      /* a pending Facebook return is still read on the combined page: Messenger settings answer for themselves */
      if (!st.open.length && !(combined() && window.NOMessengerReturn && window.NOMessengerReturn.pending())) { none(); return; }
      st.tab = normTab(st.tab, st.open);
      if (combined()) { startCombined(st, r[0]); return; }
      drawAll();
    }, function () { if (S === st) none(); });
  }
  function hide() { if (window.NOInboxScreens) window.NOInboxScreens.stop(); if (window.NOStoreInbox) window.NOStoreInbox.hide(); S = null; var th = byId("ss-tabs"); if (th) clear(th); }

  window.NOStoreInboxHub = { show: show, hide: hide, setTab: function (t) { setTab(t, false); }, util: { countOf: countOf, normTab: normTab, tabPath: tabPath, openList: openList, PLATFORMS: PLATFORMS } };
})();
