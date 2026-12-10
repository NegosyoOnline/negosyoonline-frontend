/* The store owner's Inbox page in the Santé Dashboard (ClickUp z8uq9mrxen, EMAIL-MARKETING-DECISIONS, Coach Ed 2026-12-11; Partnership > Inbox): ONE inbox with a tab per platform, SMS | Email,
   with room for a third (Messenger comes later). Each tab is the Inbox screen of store-inbox.js in that platform's mode ("sms": texts only, "email": emails only), with its select and close many
   and its instant hide. A tab shows only while its platform is open for the store: SMS when GET inquiries/channels/ says sms_available, Email when GET inquiries/email/status/ says available
   (a 404 or anything else leaves the tab out). The tab is the address's ?tab= (sms or email); anything else is the first tab there is. The website chat and the Facebook comments of the old
   Store Inbox stay in store-inbox.js and store-inbox-comments.js but are not reachable from this page. It asks window.NOOwner (owner-dash.js), so every call goes to this storefront's
   own proxy and never to Django. Plain ES5. Every word that came from the API reaches the page through textContent only. */
(function () {
  var D = window.NOOwner;
  var SITE = "me"; /* the store's own site: the shim drops it from every path */
  var PATH = "/dashboard/partnership/store-inbox/";
  /* The platforms, in tab order: [key, label]. A third (Messenger) is added here when it exists. */
  var PLATFORMS = [["sms", "SMS"], ["email", "Email"]];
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

  function drawTabs() {
    var host = byId("ss-tabs"); if (!host) return;
    clear(host);
    var list = S.open;
    if (list.length < 2) return; /* one platform: no tab strip, the screen is the page */
    var bar = h("div", "set-tabs ib-tabs"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Inbox");
    var btns = [];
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
      btns.push(b); bar.appendChild(b);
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
  function drawAll() {
    if (!S) return;
    var root = byId("ib-root"); if (!root) return;
    if (window.NOStoreInbox) window.NOStoreInbox.hide();
    drawTabs();
    if (window.NOStoreInbox) window.NOStoreInbox.show(S.tab, "");
  }
  function none() {
    var root = byId("ib-root"); if (!root) return;
    clear(root);
    var box = h("div", "ib-state"), tile = h("span", "icon-tile ib-tile"); tile.setAttribute("aria-hidden", "true");
    box.appendChild(tile); box.appendChild(h("h2", "", "The Inbox is not available yet")); box.appendChild(h("p", "", "It is not open for this store right now. Nothing is wrong with your account."));
    var one = h("section", "ib-pane"); one.appendChild(box); var w = h("div", "ib-wrap ss-wrap"); w.appendChild(one); root.appendChild(w);
  }
  function show(tab) {
    S = { tab: tab, open: null };
    var st = S;
    Promise.all([D.call("GET", "/sites/" + SITE + "/inquiries/channels/", null, true), D.call("GET", "/sites/" + SITE + "/inquiries/email/status/", null, true)]).then(function (r) {
      if (S !== st) return;
      if (r[0].status === 401 || r[1].status === 401) return;
      var avail = {
        sms: !!(r[0].ok && r[0].data && r[0].data.sms_available === true),
        email: !!(r[1].ok && r[1].data && r[1].data.available === true)
      };
      st.open = openList(avail);
      if (!st.open.length) { none(); return; }
      st.tab = normTab(st.tab, st.open);
      drawAll();
    }, function () { if (S === st) none(); });
  }
  function hide() { if (window.NOStoreInbox) window.NOStoreInbox.hide(); S = null; var th = byId("ss-tabs"); if (th) clear(th); }

  window.NOStoreInboxHub = { show: show, hide: hide, setTab: function (t) { setTab(t, false); }, util: { normTab: normTab, tabPath: tabPath, openList: openList, PLATFORMS: PLATFORMS } };
})();
