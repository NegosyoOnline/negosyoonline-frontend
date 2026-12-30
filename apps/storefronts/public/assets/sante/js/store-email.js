/* The store owner's Email Marketing page in the Santé Dashboard (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU; Partnership > Email Marketing). The same shape as SMS Marketing: the tabs Bulk
   (the default), Schedule and Setting above one screen. Bulk and Schedule are store-email-bulk.js and store-email-schedule.js; the Inbox (read, reply, new email) is the Inbox page's. This file
   is the shell around them: the tabs, the probe of GET inquiries/email/status/ (a 404 or available false is "not available yet", and the menu item stays hidden), the sender (read from
   GET inquiries/email/settings/, shown as the From line, and when the backend says ready false or email_not_set_up the send buttons are off with a link to Setting), and the Setting tab:
   the sender name and address (POST inquiries/email/settings/update/ {from_address, from_name, bcc_sender}; the address is also the receiving address, so one read-only line says replies arrive in the
   Inbox and there is no separate incoming field), and the "Send me a copy (BCC)" switch, off by default.
   It asks window.NOOwner (owner-dash.js), so every call goes to this storefront's own proxy /dashboard/store/api/ and never to Django. The house dropdown is the one of store-inbox.js
   (window.NOStoreInbox.combo, from products.js combo()); focus is the light blue (--link), never gold. Plain ES5. Every word that came from the API reaches the page through textContent only. */
(function () {
  var D = window.NOOwner;
  var BULK = window.NOStoreEmailBulk, SCHED = window.NOStoreEmailSchedule;
  var SITE = "me"; /* the store's own site: the shim drops it from every path */
  var PATH = "/dashboard/partnership/store-email/";
  var TABS = [["bulk", "Bulk"], ["schedule", "Schedule"], ["settings", "Setting"]];
  var ADDRESS = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}$/;
  var S = null;

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function say(text) { var l = byId("ib-live"); if (l) l.textContent = text; }
  function icon(d, cls) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ["viewBox:0 0 24 24", "fill:none", "stroke:currentColor", "stroke-width:2", "stroke-linecap:round", "stroke-linejoin:round", "aria-hidden:true", "focusable:false"].forEach(function (kv) {
      var i = kv.indexOf(":"); s.setAttribute(kv.slice(0, i), kv.slice(i + 1));
    });
    if (cls) s.setAttribute("class", cls);
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); s.appendChild(p);
    return s;
  }
  var ICON = { mail: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 7l9 6 9-6", warn: "M12 3l10 18H2zM12 10v5M12 18h.01" };
  function btn(label, kind, fn, iconPath) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost"));
    b.setAttribute("type", "button");
    if (iconPath) b.appendChild(icon(iconPath));
    b.appendChild(document.createTextNode(label));
    if (fn) b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function busy(b, on) { if (!b) return; if (on) { b.setAttribute("aria-busy", "true"); b.disabled = true; } else { b.removeAttribute("aria-busy"); b.disabled = false; } }
  /* An idempotency key the API accepts: letters, digits, "_" and "-", 8 to 64 of them. */
  function newKey() {
    var out = "r";
    try { var bytes = new Uint8Array(18); window.crypto.getRandomValues(bytes); for (var i = 0; i < bytes.length; i++) out += (bytes[i] + 256).toString(16).slice(1); }
    catch (e) { out += Date.now().toString(36) + Math.random().toString(36).slice(2, 12); }
    return out.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  }
  function combo(select, label, o) { var c = window.NOStoreInbox && window.NOStoreInbox.combo; if (c) c(select, label, o); }

  function normTab(tab) { return tab === "schedule" || tab === "settings" ? tab : "bulk"; }
  function tabPath(tab) { var t = normTab(tab); return PATH + (t === "bulk" ? "" : "?tab=" + t); }
  /* the words for a screen in the "is not available yet" and live-region lines (the tab itself says only Bulk, Schedule, Setting) */
  var NAMES = { bulk: "Bulk email", schedule: "Schedule email", settings: "Email setting" };
  function labelOf(t) { return Object.prototype.hasOwnProperty.call(NAMES, t) ? NAMES[t] : ""; }
  function stateBox(title, text, err) {
    var box = h("div", "ib-state" + (err ? " ib-err" : "")); if (err) box.setAttribute("role", "alert");
    var tile = h("span", err ? "ib-tile ib-tile-err" : "icon-tile ib-tile"); tile.setAttribute("aria-hidden", "true"); tile.appendChild(icon(err ? ICON.warn : ICON.mail));
    add(box, tile, h("h2", "", title), h("p", "", text));
    return box;
  }
  function stopScreens() {
    if (!S) return;
    if (S.bulkTab) { S.bulkTab.stop(); S.bulkTab = null; }
    if (S.schedTab) { S.schedTab.stop(); S.schedTab = null; }
    if (S.lim) S.lim.stop();
  }
  /* The sender, from the settings read: { name, address, ready }. ready is false when the backend says ready false (settings read) or reply_ready false (inbox email status), true when it says true or the address is there,
     null when nothing is known (nothing is blocked then: the server refuses with email_not_set_up if it must). */
  function senderOf(settings, status) {
    var s = settings && typeof settings === "object" ? settings : {}, name = typeof s.from_name === "string" ? s.from_name.trim() : "", address = typeof s.from_address === "string" ? s.from_address.trim() : "";
    var ready = s.ready === false || (status && status.reply_ready === false) ? false : s.ready === true || (status && status.reply_ready === true) ? true : null;
    return { name: name, address: address, ready: ready };
  }
  function ui() {
    return { D: D, h: h, add: add, clear: clear, btn: btn, busy: busy, icon: icon, combo: combo, newKey: newKey, site: SITE, say: say, settingsPath: tabPath("settings"),
      sender: function () { return S ? S.sender : null; },
      blocked: function () { if (S) { S.sender = { name: S.sender ? S.sender.name : "", address: S.sender ? S.sender.address : "", ready: false }; } },
      gone: function () { if (S) { stopScreens(); S.probe = false; draw(); } } };
  }
  function setTab(tab, push) {
    if (!S) return;
    var next = normTab(tab);
    if (next === S.tab) return;
    S.tab = next;
    if (push) { try { history.replaceState(null, "", tabPath(next)); } catch (e) { /* the address stays */ } }
    draw(); say(labelOf(next) + ".");
  }
  function paintTabs() {
    (S && S.btns ? S.btns : []).forEach(function (b) {
      var on = b.getAttribute("data-ch") === S.tab;
      b.classList.toggle("is-on", on); b.setAttribute("aria-selected", on ? "true" : "false"); b.setAttribute("tabindex", on ? "0" : "-1");
    });
  }
  function drawTabs() {
    var host = byId("ss-tabs"); if (!host) return;
    clear(host);
    var bar = h("div", "set-tabs ib-tabs"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Email Marketing");
    var btns = [];
    TABS.forEach(function (t) {
      var b = h("button", "ib-tab", t[1]); b.setAttribute("type", "button"); b.setAttribute("role", "tab"); b.setAttribute("data-ch", t[0]); b.setAttribute("id", "ib-tab-" + t[0]);
      b.addEventListener("click", function () { setTab(t[0], true); });
      b.addEventListener("keydown", function (e) {
        var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, i = btns.indexOf(b);
        if (e.key === "Home") d = -i; else if (e.key === "End") d = btns.length - 1 - i;
        if (!d) return;
        e.preventDefault();
        var to = btns[(i + d + btns.length) % btns.length]; if (to) { to.focus(); setTab(to.getAttribute("data-ch"), true); }
      });
      btns.push(b); bar.appendChild(b);
    });
    S.btns = btns; host.appendChild(bar); paintTabs();
  }
  function pane(label, cls, id) { var p = h("section", "ib-pane " + cls); p.setAttribute("aria-label", label); p.setAttribute("id", id); return p; }
  function wrapIn(root) { var w = h("div", "ib-wrap ss-wrap"); w.setAttribute("id", "ib-wrap"); root.appendChild(w); return w; }
  function unavailable(root, what) {
    var one = h("section", "ib-pane"); one.appendChild(stateBox(what + " is not available yet", "It is not open for this store right now. Nothing is wrong with your account.", false));
    wrapIn(root).appendChild(one);
  }
  function failed(root, what, again) {
    var bad = h("section", "ib-pane"); bad.appendChild(stateBox("We could not open " + what, "Please check your connection and try again.", true));
    var ac = h("div", "ib-actions"); ac.appendChild(btn("Try again", "primary", again)); bad.appendChild(ac); wrapIn(root).appendChild(bad);
  }
  function draw() {
    var root = byId("ib-root"); if (!root || !S) return;
    stopScreens(); clear(root); drawTabs();
    var hh = byId("h-inbox"); if (hh) hh.textContent = "Email Marketing";
    /* every tab asks the status and the settings first (GET inquiries/email/status/ and .../settings/): a 404 or available false is "not open" */
    if (S.probe === undefined) { wrapIn(root).appendChild(h("p", "sms-boot", "Loading…")); probe(); return; }
    if (S.probe === "limited") { limitedBox(root); return; }
    if (S.probe === "down") { failed(root, labelOf(S.tab), function () { S.probe = undefined; draw(); }); return; }
    if (S.probe === false) { unavailable(root, "Email Marketing"); return; }
    if (S.tab === "settings") { settingsCard(root); return; }
    var w = wrapIn(root);
    if (S.tab === "bulk") { var bp = pane("Bulk email", "ib-bulkpane", "ib-bulkpane"); w.appendChild(bp); if (BULK) S.bulkTab = BULK.screen(bp, ui()); }
    else { var sp = pane("Schedule email", "ib-bulkpane ib-schedpane", "ib-schedpane"); w.appendChild(sp); if (SCHED) S.schedTab = SCHED.screen(sp, ui()); }
  }
  /* The combined page's read limit: the server's words with Try again, never an empty form, and asked again a minute later. */
  function limitedBox(root) {
    var st = S, one = h("section", "ib-pane"), box = h("div", "ib-state ib-err"); box.setAttribute("role", "alert");
    function again() { if (S !== st || st.probe !== "limited") return; st.probe = undefined; draw(); }
    add(box, h("p", "", st.why));
    var ac = h("div", "ib-actions"); ac.appendChild(btn("Try again", "primary", again)); add(one, box, ac); wrapIn(root).appendChild(one);
    st.lim.later("screen", again);
  }
  function probe() {
    var st = S;
    Promise.all([D.call("GET", "/sites/" + SITE + "/inquiries/email/status/", null, true), D.call("GET", "/sites/" + SITE + "/inquiries/email/settings/", null, true)]).then(function (r) {
      if (S !== st) return;
      var a = r[0], b = r[1];
      if (a.status === 401 || b.status === 401) return;
      if (a.status === 404) { st.probe = false; draw(); return; }
      var full = st.lim && (st.lim.hit(a) ? a : st.lim.hit(b) ? b : null);
      if (full) { st.probe = "limited"; st.why = st.lim.words(full); draw(); return; }
      if (!a.ok || !a.data || typeof a.data !== "object") { st.probe = "down"; draw(); return; }
      if (a.data.available !== true) { st.probe = false; draw(); return; }
      st.status = a.data; st.settings = b.ok && b.data && typeof b.data === "object" ? b.data : null;
      st.sender = senderOf(st.settings, st.status);
      st.probe = true; draw();
    }, function () { if (S !== st) return; st.probe = "down"; draw(); });
  }

  /* Setting: the sender name and address, the read-only incoming address, the BCC copy switch. */
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function sCard(label) {
    var card = h("section", "ss-card"); card.setAttribute("aria-label", label);
    var head = h("div", "ss-head"); head.appendChild(h("h2", "ss-h2", label));
    card.appendChild(head);
    return card;
  }
  function settingsCard(root) {
    var st = S, w = wrapIn(root), card = sCard("Email sender"), cur = st.settings || {};
    var name = typeof cur.from_name === "string" ? cur.from_name : "", address = typeof cur.from_address === "string" ? cur.from_address : "", bcc = cur.bcc_sender === true;
    var body = h("div", "ss-set-body ib-em-set");
    function field(label, node, id, hint) {
      var f = h("div", "pm-field"), l = h("label", "pm-label", label); l.setAttribute("for", id); add(f, l, node);
      if (hint) f.appendChild(h("p", "ss-set-text", hint));
      return f;
    }
    var nameIn = D.el("input", { "class": "pm-input ib-input", id: "ib-em-fname", type: "text", autocomplete: "off", maxlength: "80" }); nameIn.value = name;
    var addrIn = D.el("input", { "class": "pm-input ib-input", id: "ib-em-faddr", type: "email", autocomplete: "off", spellcheck: "false", maxlength: "254" }); addrIn.value = address;
    add(body, field("Sender name", nameIn, "ib-em-fname", "The name your members see, for example your store's name."), field("Sender address", addrIn, "ib-em-faddr", "For example support@inbox.yourstore.com. The server checks it when you save."));
    /* EMAIL-SENDER-SUBDOMAIN: the sender address is also the receiving address, so there is no separate incoming field, only this one read-only line */
    var inc = h("p", "ss-set-text ib-em-incoming", "Replies and new emails to this address arrive in your Inbox."); inc.setAttribute("id", "ib-em-inbound");
    body.appendChild(inc);
    /* the BCC switch: the same switch the SMS Setting tab has, off by default */
    var row = h("div", "ss-set-body ib-em-bccrow"), copy = h("div", "ss-set-copy"), ctl = h("div", "ss-set-ctl");
    var label = h("span", "ss-set-label", "Send me a copy (BCC)"); label.setAttribute("id", "ib-em-bcc-label");
    var sw = h("button", "ss-switch"); sw.setAttribute("type", "button"); sw.setAttribute("role", "switch"); sw.setAttribute("id", "ib-em-bcc"); sw.setAttribute("aria-labelledby", "ib-em-bcc-label"); sw.appendChild(h("span", "ss-knob"));
    var state = h("span", "ss-set-state");
    function paint() { sw.setAttribute("aria-checked", bcc ? "true" : "false"); sw.classList.toggle("is-on", bcc); state.textContent = bcc ? "On" : "Off"; }
    sw.addEventListener("click", function () { bcc = !bcc; paint(); changed(); });
    add(copy, label, h("p", "ss-set-text", "When this is on, every email you send gets a copy to your sender address. It is off by default."));
    add(ctl, state, sw); add(row, copy, ctl); body.appendChild(row);
    var msg = h("p", "ss-set-msg field-err", ""); msg.setAttribute("role", "alert"); msg.hidden = true;
    var save = btn("Save", "primary", function (b) { go(b); }); save.setAttribute("id", "ib-em-save");
    body.appendChild(msg); body.appendChild(add(h("div", "ss-actions"), save));
    card.appendChild(body); w.appendChild(card); paint();
    function problem() {
      if (!addrIn.value.trim()) return "Enter the sender address.";
      if (!ADDRESS.test(addrIn.value.trim())) return "Enter a valid email address.";
      if (!nameIn.value.trim()) return "Enter the sender name.";
      return "";
    }
    function show(t) { msg.textContent = t; msg.hidden = !t; }
    function changed() { show(""); }
    nameIn.addEventListener("input", changed); addrIn.addEventListener("input", changed);
    function go(b) {
      var p = problem(); if (p) { show(p); return; }
      show(""); busy(b, true);
      D.call("POST", "/sites/" + SITE + "/inquiries/email/settings/update/", { from_address: addrIn.value.trim(), from_name: nameIn.value.trim(), bcc_sender: bcc }).then(function (res) {
        busy(b, false);
        if (S !== st || res.status === 401) return;
        if (res.status === 404) { st.probe = false; draw(); return; }
        if (res.ok && res.data && typeof res.data === "object") {
          st.settings = res.data; st.sender = senderOf(res.data, st.status);
          if (st.sender.ready === null && st.sender.address) st.sender.ready = true;
          if (D.toast) D.toast("Your email settings were saved.", "", "success");
          say("Email settings saved."); return;
        }
        var f = res.data && res.data.fields, first = f ? f[Object.keys(f)[0]] : null; if (Array.isArray(first)) first = first[0];
        show(typeof first === "string" && first ? first : res.status === 429 ? "Too many changes. Please wait a while, then try again." : res.status === 0 ? msgOf(res, "We could not reach the server. Please try again.") : msgOf(res, "That could not be saved. Please try again."));
      });
    }
  }
  function show(tab) {
    if (!BULK || !SCHED) return;
    S = { tab: normTab(tab), probe: undefined, bulkTab: null, schedTab: null, btns: [], status: null, settings: null, sender: null,
      lim: window.NOInboxLimit ? window.NOInboxLimit.keeper() : null };
    draw();
  }
  function hide() { stopScreens(); S = null; var root = byId("ib-root"); if (root) clear(root); var th = byId("ss-tabs"); if (th) clear(th); say(""); }

  window.NOStoreEmail = { show: show, hide: hide, setTab: function (t) { setTab(t, false); }, util: { normTab: normTab, tabPath: tabPath, senderOf: senderOf } };
})();
