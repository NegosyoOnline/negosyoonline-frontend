/* The screens of the combined Inbox (ClickUp z8uq9n1kk7): the member site's store owner only; this file is loaded only for that view. A screen replaces the
   list and thread inside the Inbox card, with "Back to Inbox" above it; the list itself is store-inbox.js, started through the hub. A screen registers itself in
   window.NOInboxScreenList as {channel, look, show(root, extra), hide()}: `look` is the sheet class it wears ("so-sms" or "so-email").
   Which screens a store has is the server's channel answers, never the address: a closed or unknown ?screen= opens the list. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var list = window.NOInboxScreenList = window.NOInboxScreenList || {};
  var S = null; /* {open: [channels], broadcast, showList, key, back} */

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function app() { return byId("pp-dash-store-inbox"); }
  function svg(paths) {
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    ["viewBox:0 0 24 24", "fill:none", "stroke:currentColor", "stroke-width:2", "stroke-linecap:round", "stroke-linejoin:round", "aria-hidden:true", "focusable:false"].forEach(function (kv) {
      var i = kv.indexOf(":"); s.setAttribute(kv.slice(0, i), kv.slice(i + 1));
    });
    String(paths).split("|").forEach(function (d) { var p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.appendChild(p); });
    return s;
  }
  var BACK_ICON = "M15 6l-6 6 6 6";

  /* ---- the three header buttons (#cb-tools, in the card head). Each menu lists its open channels in the order SMS, Messenger, Email; with one, the button opens it. ---- */
  var HEAD = [
    ["broadcast", "Broadcast", "M4 10v4h3l8 4V6L7 10z|M18 9.5a4 4 0 0 1 0 5|M8 14v5h3", ["sms-bulk", "msg-bulk", "email-bulk"]],
    ["schedule", "Schedule", "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z|M16 3v4M8 3v4M3 10h18", ["sms-schedule", "msg-schedule", "email-schedule"]],
    ["settings", "Settings", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z|M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z", ["sms-settings", "messenger-settings", "email-settings"]]
  ];
  var CHANNELS = { sms: ["SMS", "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z|M11 18h2"],
    messenger: ["Messenger", "M12 3c-5 0-9 3.6-9 8.3 0 2.6 1.2 4.8 3.2 6.4V21l3-1.7c.9.2 1.8.3 2.8.3 5 0 9-3.6 9-8.3S17 3 12 3z|M7 14l3.5-4.5 3 3L17 9"],
    email: ["Email", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z|M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.9 7.9"] };
  var menu = null; /* the open header menu: {wrap, button, panel} */

  function inside(node, box) { while (node) { if (node === box) return true; node = node.parentNode; } return false; }
  function popupOpen() { return !!menu || !!(document.querySelector && document.querySelector(".ss-overlay, .cb-ov, .ib-bk-dlg")); }
  function place() {
    if (!menu || !menu.button.getBoundingClientRect) return;
    var r = menu.button.getBoundingClientRect(), p = menu.panel, width = Math.max(200, r.width);
    var d = document.documentElement, limit = (d && d.clientWidth) || window.innerWidth; /* clientWidth leaves out a classic scrollbar */
    var head = byId("cb-tools").parentNode; if (head && head.getBoundingClientRect) limit = Math.min(limit, head.getBoundingClientRect().right);
    p.style.width = width + "px"; p.style.left = Math.max(8, Math.min(r.left + r.width / 2 - width / 2, limit - width - 8)) + "px";
    var up = window.innerHeight - r.bottom < p.offsetHeight + (window.innerWidth <= 900 ? 80 : 8); /* phone: clear of the bottom bar */
    p.style.top = (up ? r.top - p.offsetHeight - 6 : r.bottom + 6) + "px"; p.style.bottom = "auto";
  }
  function outside(e) { if (menu && !inside(e && e.target, menu.wrap)) closeMenu(false); }
  function closeMenu(back) {
    var m = menu; if (!m) return;
    menu = null;
    m.wrap.removeChild(m.panel); m.wrap.classList.remove("is-open"); m.button.setAttribute("aria-expanded", "false");
    if (document.removeEventListener) { document.removeEventListener("click", outside); document.removeEventListener("scroll", place, true); }
    if (window.removeEventListener) window.removeEventListener("resize", place);
    if (back && m.button.focus) m.button.focus();
  }
  function openMenu(def, wrap, b, keys) {
    var panel = h("div", "ib-combo-panel"); panel.setAttribute("role", "menu"); panel.setAttribute("aria-label", def[1]);
    var items = keys.map(function (key) {
      var channel = list[key].channel, o = h("button", "ib-combo-opt"); o.setAttribute("type", "button"); o.setAttribute("role", "menuitem"); o.setAttribute("data-ch", channel);
      o.appendChild(svg(CHANNELS[channel][1])); o.appendChild(document.createTextNode(CHANNELS[channel][0]));
      o.addEventListener("click", function () { closeMenu(false); open(key); });
      panel.appendChild(o); return o;
    });
    wrap.appendChild(panel); wrap.classList.add("is-open"); b.setAttribute("aria-expanded", "true");
    menu = { wrap: wrap, button: b, panel: panel };
    if (b.ibTipShut) b.ibTipShut();
    place();
    if (document.addEventListener) { document.addEventListener("click", outside); document.addEventListener("scroll", place, true); }
    if (window.addEventListener) window.addEventListener("resize", place);
    if (items[0]) items[0].focus();
  }
  function headKeys(e) {
    if (!menu) return;
    if (e.key === "Escape") { e.preventDefault(); closeMenu(true); return; }
    if (e.key === "Tab") { closeMenu(true); return; } /* the browser then moves on from the icon */
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    var items = Array.prototype.slice.call(menu.panel.children), i = items.indexOf(document.activeElement), n = items.length;
    items[(i + (e.key === "ArrowDown" ? 1 : n - 1) + n) % n].focus();
  }
  function drawTools() {
    closeMenu(false);
    var host = byId("cb-tools"); if (!host) return;
    while (host.firstChild) host.removeChild(host.firstChild);
    if (!S) return;
    HEAD.forEach(function (def) {
      var keys = def[3].filter(allowed);
      if (!keys.length) return;
      var wrap = h("span", "ib-combo cb-menu cb-hmenu"), b = h("button", "cb-hbtn");
      b.setAttribute("type", "button"); b.setAttribute("id", "cb-h-" + def[0]); b.setAttribute("aria-label", def[1]);
      b.appendChild(svg(def[2]));
      if (def[3].indexOf(S.key) >= 0) b.setAttribute("aria-current", "true");
      if (keys.length > 1) { b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false"); }
      b.addEventListener("click", function () {
        if (keys.length === 1) { open(keys[0]); return; }
        if (menu && menu.button === b) closeMenu(false); else { closeMenu(false); openMenu(def, wrap, b, keys); }
      });
      wrap.addEventListener("keydown", headKeys);
      wrap.appendChild(b); host.appendChild(wrap);
      if (window.NOStoreInbox && window.NOStoreInbox.tip) window.NOStoreInbox.tip(b, wrap, { quiet: popupOpen });
    });
    headRoom();
  }
  /* The room the card head takes above the screen, for the phone's full-height conversation (css/pack-store-inbox-all.css). */
  function headRoom() {
    var root = byId("ib-root"), tools = byId("cb-tools"), a = app();
    var head = tools ? tools.parentNode : null;
    if (!root || !head || !a || !a.style || !a.style.setProperty || !root.getBoundingClientRect || !head.getBoundingClientRect) return;
    a.style.setProperty("--cb-headh", Math.round(root.getBoundingClientRect().top - head.getBoundingClientRect().top) + "px");
  }

  function allowed(key) {
    var s = list[key];
    if (!s || !S || S.open.indexOf(s.channel) < 0) return false;
    return s.needs ? S[s.needs] === true : true;
  }
  /* The address: ?screen= while a screen shows; the list keeps the other parameters (?tab=). replaceState only. */
  function address(key) {
    try {
      var q = new URLSearchParams(location.search || "");
      if (key) q.set("screen", key); else q.delete("screen");
      var s = q.toString();
      history.replaceState(history.state, "", location.pathname + (s ? "?" + s : ""));
    } catch (e) { /* the address stays */ }
  }
  function leave() {
    var s = S && S.key ? list[S.key] : null;
    if (!s) return;
    s.hide(); S.key = "";
    var a = app(); if (a && a.classList) { a.classList.remove(s.look); a.classList.add("so-inbox"); }
    if (S.back && S.back.parentNode) S.back.parentNode.removeChild(S.back);
    S.back = null;
    var root = byId("ib-root"); if (root) while (root.firstChild) root.removeChild(root.firstChild);
  }
  function enter(key, extra) {
    var s = list[key], root = byId("ib-root");
    if (!root) return;
    if (window.NOStoreInbox) window.NOStoreInbox.hide();
    var a = app();
    if (a && a.classList) { a.classList.remove("so-inbox"); a.classList.remove("ib-fixed"); a.classList.remove("ib-thread"); a.classList.add(s.look); }
    var back = h("button", "cb-back"); back.setAttribute("type", "button"); back.appendChild(svg(BACK_ICON)); back.appendChild(document.createTextNode("Back to Inbox"));
    back.addEventListener("click", function () { close(); });
    root.parentNode.insertBefore(back, root);
    S.back = back; S.key = key;
    address(key);
    s.show(root, extra);
    changed();
  }
  function changed() { drawTools(); if (S && S.changed) S.changed(S.key); }
  function open(key, extra) {
    if (!allowed(key)) return false;
    leave();
    enter(key, extra);
    focusOn(S && S.back); /* what was pressed is gone or redrawn: the keyboard goes on from the screen's top */
    return true;
  }
  function close() {
    if (!S) return;
    var was = S.key;
    leave(); address("");
    S.showList();
    changed();
    returnFocus(was);
    if (S.returned) S.returned(was);
  }
  function focusOn(node) { if (node && node.focus) node.focus(); }
  /* Back to Inbox: the header icon that leads to the screen, else the channel button (the list draws it later), else the card's heading. */
  function returnFocus(key) {
    var icon = null;
    HEAD.forEach(function (def) { if (def[3].indexOf(key) >= 0) icon = byId("cb-h-" + def[0]); });
    var title = byId("h-inbox");
    if (!icon && !byId("ib-b-channel") && title) title.setAttribute("tabindex", "-1");
    focusOn(icon || byId("ib-b-channel") || title);
  }
  /* The hub calls this once, after it knows the open channels. A Facebook return (js/store-inbox-ticket.js) opens Messenger settings whatever the address says. */
  function start(o) {
    S = { open: o.open, broadcast: o.broadcast === true, showList: o.showList, changed: o.changed, returned: o.returned, key: "", back: null };
    var ret = window.NOMessengerReturn ? window.NOMessengerReturn.take() : null;
    if (ret && list["messenger-settings"]) {
      /* settings answer for themselves (404 = not open), so the return is shown even where the channel answer says no */
      if (S.open.indexOf("messenger") < 0) S.open = S.open.concat(["messenger"]);
      enter("messenger-settings", ret); return;
    }
    var want = "";
    try { want = new URLSearchParams(location.search || "").get("screen") || ""; } catch (e) { want = ""; }
    if (want && allowed(want)) { enter(want); return; }
    if (want) address("");
    S.showList(); changed();
  }
  function stop() { leave(); S = null; drawTools(); }

  /* ---- the server's hourly read limit (429), for the SMS and Email screens. Their files serve every store; this one only the combined page, which the server
     marks: without it they behave as they always did. One keeper per screen: what is shown stays, the server's words are said once, and each read that was
     refused waits a minute. */
  var LIMITED = 60000;
  function combined() { var a = app(); return !!a && a.getAttribute("data-combined") === "1"; }
  function keeper() {
    var waits = {}, said = false, hushed = 0;
    function words(res) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : "Please try again."; }
    function clearWait(name) { if (waits[name]) clearTimeout(waits[name]); delete waits[name]; }
    return {
      WAIT: LIMITED, words: words,
      hit: function (res) { return !!res && res.status === 429 && combined(); },
      /* `pressed`: the owner asked for this read (Show more, Refresh), so a refusal is always said. The page's own read right after an answered action says
         nothing, and does not count as said. */
      say: function (res, pressed) { if (!pressed && (said || Date.now() < hushed)) return; if (D.toast) D.toast("That did not work", words(res), "error"); said = true; },
      /* something the owner did was just answered as done: a limited read that follows says nothing, so it does not read as "it failed" */
      hush: function () { hushed = Date.now() + LIMITED; },
      /* the answered row in its place in the rows shown; a new one goes before the first row `before` picks, else last */
      put: function (items, row, before) {
        var out = items.slice(), at = -1, i;
        for (i = 0; i < out.length; i++) if (out[i].id === row.id) at = i;
        if (at >= 0) { out[at] = row; return out; }
        for (i = 0; i < out.length && !(before && before(out[i])); i++);
        out.splice(i, 0, row);
        return out;
      },
      later: function (name, fn) { clearWait(name); waits[name] = setTimeout(function () { delete waits[name]; fn(); }, LIMITED); },
      ok: function (name) { clearWait(name); for (var k in waits) return; said = false; },
      stop: function () { for (var k in waits) clearWait(k); }
    };
  }

  window.NOInboxLimit = { keeper: function () { return combined() ? keeper() : null; } };
  window.NOInboxScreens = { start: start, stop: stop, open: open, close: close, allowed: allowed, current: function () { return S ? S.key : ""; } };
})();
