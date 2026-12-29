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
  var BACK_ICON = "M19 12H5|M12 19l-7-7 7-7";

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
  function changed() { if (S && S.changed) S.changed(S.key); }
  function open(key, extra) {
    if (!allowed(key)) return false;
    leave();
    enter(key, extra);
    return true;
  }
  function close() {
    if (!S) return;
    var was = S.key;
    leave(); address("");
    S.showList();
    changed();
    if (S.returned) S.returned(was);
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
  function stop() { leave(); S = null; }
  if (document.addEventListener) document.addEventListener("no-messenger-return", function () {
    if (!S || !list["messenger-settings"]) return;
    var ret = window.NOMessengerReturn ? window.NOMessengerReturn.take() : null;
    if (!ret) return;
    leave(); enter("messenger-settings", ret);
  });

  window.NOInboxScreens = { start: start, stop: stop, open: open, close: close, allowed: allowed, current: function () { return S ? S.key : ""; } };
})();
