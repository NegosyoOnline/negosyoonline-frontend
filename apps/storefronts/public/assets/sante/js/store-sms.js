/* EMAIL-MARKETING-DECISIONS (ClickUp z8uq9mrxen, Coach Ed 2026-12-11): the Inbox tab moved out to Partnership > Inbox (SMS tab); the tabs here are Bulk (the default), Schedule and Setting, and
   an old Inbox address (?tab=inbox, #inbox) goes to the Inbox page (see store-sms-boot.js). The paragraph below is the page's history.
   The store owner's SMS Marketing page in the Santé Dashboard (ClickUp z8uq9mpued S4, PARTNER-UI-UPDATE-1-FIX-1 F5 and FIX-2 G4; Partnership > SMS Marketing). The same tabs, layout and functions
   as the dash's SMS Marketing (apps/dash inbox.js): Inbox (the text conversations: list, thread, reply, Send New SMS, close and reopen, read and unread, store-inbox.js with store-sms-text.js,
   from inbox.js and inbox-sms.js), Bulk SMS (store-sms-bulk.js, from inbox-bulk.js), Schedule SMS (store-sms-schedule.js, from inbox-schedule.js) and Settings. This file is the shell the dash
   Inbox's SMS Marketing page was around them (inbox.js: the tabs, the panes, the probe of GET inquiries/sms/bulk/status/, the helpers the screens ask of it: h, add, clear, btn, busy, icon,
   combo, newKey, say, gone), asking window.NOOwner (owner-dash.js) instead of the dash's helper object, so every call goes to this storefront's own proxy /dashboard/store/api/ and never to Django.
   Settings: the store's text switch (inquiries/channels read and PATCH), the "Your store's phone" card (pair, rotate and disable the gateway phone, FIX-2 F6) and the steps to set up the
   NegosyoOnline SMS Gateway Android app, with its download address as one constant (GATEWAY_APP_URL). The house dropdown is the dash's combo(); focus is the light blue (--link), never gold.
   Plain ES5. Every word that came from the API reaches the page through textContent only. */
(function () {
  var D = window.NOOwner;
  var BULK = window.NOStoreSmsBulk; /* store-sms-bulk.js loads before this file */
  var SCHED = window.NOStoreSmsSchedule; /* store-sms-schedule.js loads before this file too */
  var SITE = "me"; /* the store's own site: the shim drops it from every path */
  var PATH = "/dashboard/partnership/store-sms/";
  var INBOX_PATH = "/dashboard/partnership/store-inbox/?tab=sms"; /* the texts moved out to the owner's Inbox (EMAIL-MARKETING-DECISIONS, 2026-12-11): the old Inbox tab address goes there */
  var TABS = [["bulk", "Bulk"], ["schedule", "Schedule"], ["settings", "Setting"]];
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
  var ICON = {
    sms: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2M9 7h6M9 10h4",
    warn: "M12 3l10 18H2zM12 10v5M12 18h.01"
  };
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
    try {
      var bytes = new Uint8Array(18);
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i++) out += (bytes[i] + 256).toString(16).slice(1);
    } catch (e) {
      out += Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    }
    return out.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  }
  /* The house dropdown, ported from products.js combo() (the pr-combo; payments.js has the original pm-combo): the same box, panel below
     it (above when there is no room), typing filters, textContent only. The native select stays in the page, hidden, as the source of
     truth. With o.blankEmpty the empty option is not typed into the box: the box stays empty and shows that option's text as its grey
     placeholder, so nothing is selected when it opens (the "Pause for" field). Without it the box shows the chosen option ("All
     channels"). select.ibSync() redraws the box after the code sets select.value; select.ibFocus() puts the cursor in the box.
     o.remote(q) (INBOX-FIX-8, the New SMS picker): typing asks the page for new options instead of filtering the ones there; the page
     rewrites the select and calls select.ibRedraw(); o.emptyText(q) is the words of an empty list; an option's data-tag shows as a small
     tag on its row. Focus is the light blue (--link), never gold. */
  function combo(select, label, o) {
    o = o || {};
    var wrap = h("div", "ib-combo"), box = h("div", "ib-combo-box"), panel = h("div", "ib-combo-panel"), rows = [], active = -1, lastQ = "";
    var input = D.el("input", { "class": "ib-combo-input", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-label": label, "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": select.id + "-list" });
    if (o.describedby) input.setAttribute("aria-describedby", o.describedby);
    panel.setAttribute("id", select.id + "-list"); panel.setAttribute("role", "listbox");
    select.parentNode.insertBefore(wrap, select);
    select.classList.add("ib-combo-native"); select.setAttribute("tabindex", "-1"); select.setAttribute("aria-hidden", "true");
    wrap.appendChild(select); box.appendChild(input); box.appendChild(h("span", "ib-combo-caret")); wrap.appendChild(box); wrap.appendChild(panel);
    function opts() { return Array.prototype.slice.call(select.children); }
    function chosen() {
      var all = opts(), t = all.length ? all[0].textContent : "";
      for (var i = 0; i < all.length; i++) if (all[i].value === select.value) { t = all[i].textContent; if (o.blankEmpty && all[i].value === "") t = ""; break; }
      if (o.blankEmpty && all.length && all[0].value === "" && !all.some(function (x) { return x.value === select.value; })) t = "";
      return t;
    }
    function isOpen() { return wrap.classList.contains("is-open"); }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].id); else input.removeAttribute("aria-activedescendant");
    }
    function announce() { if (typeof Event === "function" && select.dispatchEvent) select.dispatchEvent(new Event("change", { bubbles: true })); }
    function draw(q) {
      clear(panel); rows = []; lastQ = q;
      opts().forEach(function (op) {
        if (o.blankEmpty && op.value === "") return; /* the placeholder is not a choice */
        if (q && !o.remote && op.textContent.toLowerCase().indexOf(q) < 0) return;
        var on = op.value === select.value && !(o.blankEmpty && op.value === "");
        var row = h("div", "ib-combo-opt" + (on ? " is-selected" : ""), op.textContent), tag = op.getAttribute ? op.getAttribute("data-tag") : "";
        if (tag) row.appendChild(h("span", "ib-combo-tag", tag));
        row.setAttribute("id", select.id + "-opt-" + rows.length); row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(on));
        row.addEventListener("click", function () { select.value = op.value; input.value = chosen(); announce(); shut(); picked(); });
        rows.push(row); panel.appendChild(row);
      });
      if (!rows.length) panel.appendChild(h("div", "ib-combo-opt is-disabled", o.remote && o.emptyText ? o.emptyText(q) : "No matches"));
      mark(-1);
    }
    /* Fixed, so the page's scrolling cannot clip it; opens upward only when there is no room below. */
    function place() {
      if (!box.getBoundingClientRect) return;
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 160 && r.top > below;
      panel.style.left = r.left + "px"; panel.style.width = r.width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(320, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onScroll(e) { if (!panel.contains || !panel.contains(e.target)) shut(); }
    function onDoc(e) { if (!wrap.contains || !wrap.contains(e.target)) shut(); }
    function show() {
      if (isOpen()) return;
      wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true");
      draw(""); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.value = chosen(); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    box.addEventListener("click", function () { show(); input.focus(); });
    select.addEventListener("focus", function () { input.focus(); });
    select.addEventListener("change", function () { input.value = chosen(); });
    /* the placeholder follows the select's blank option (it changes with the state: "Choose who gets it", then "Add a group or contact") */
    function ph() { if (o.blankEmpty && select.firstChild && select.firstChild.value === "") input.setAttribute("placeholder", select.firstChild.textContent); }
    select.ibSync = function () { ph(); input.value = chosen(); };
    select.ibRedraw = function () { ph(); if (isOpen()) { draw(lastQ); place(); } else input.value = chosen(); };
    select.ibFocus = function () { input.focus(); };
    /* The text is never highlighted: focus puts the caret at the end. The first printable key typed while the box still shows the chosen label
       starts a fresh query (the label is cleared before the key lands), so it never appends to "Website chat". */
    function caretEnd() { var n = input.value.length; if (input.setSelectionRange) { try { input.setSelectionRange(n, n); } catch (e) { /* not selectable */ } } }
    function picked() { input.focus(); caretEnd(); } /* after a pick the focus stays on the combo that was used */
    input.addEventListener("focus", caretEnd);
    input.addEventListener("input", function () { show(); var q = input.value.trim().toLowerCase(); draw(q); if (o.remote) o.remote(input.value.trim()); });
    input.addEventListener("keydown", function (e) {
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && input.value !== "" && input.value === chosen()) input.value = "";
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (e.key === "Enter") { e.preventDefault(); if (active >= 0) { if (rows[active].fire) rows[active].fire("click"); else rows[active].click(); } else show(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { show(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, n = rows.length;
      if (n) mark(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    });
    if (o.blankEmpty && select.firstChild && select.firstChild.value === "") input.setAttribute("placeholder", select.firstChild.textContent);
    input.value = chosen();
  }

  /* ---------- the page ---------- */

  /* SMS Marketing (PARTNER-UI-UPDATE-1-FIX-1 F5): Inbox (texts only, store-inbox.js in "sms" mode), Bulk SMS, Schedule SMS, Settings (the store's text on/off switch). */
  function normTab(tab) { return tab === "schedule" || tab === "settings" ? tab : "bulk"; }
  function tabPath(tab) { var t = normTab(tab); return PATH + (t === "bulk" ? "" : "?tab=" + t); }
  /* An old Inbox address (?tab=inbox or #inbox) is the Inbox page with its SMS tab. */
  function goesToInbox(tab, hash) { return tab === "inbox" || hash === "#inbox"; }
  /* the words for a screen in the "is not available yet" and live-region lines (the tab itself says only Bulk, Schedule, Setting) */
  var NAMES = { bulk: "Bulk SMS", schedule: "Schedule SMS", settings: "SMS Setting" };
  function labelOf(t) { return Object.prototype.hasOwnProperty.call(NAMES, t) ? NAMES[t] : ""; }
  function stateBox(title, text, err) {
    var box = h("div", "ib-state" + (err ? " ib-err" : "")); if (err) box.setAttribute("role", "alert");
    var tile = h("span", err ? "ib-tile ib-tile-err" : "icon-tile ib-tile"); tile.setAttribute("aria-hidden", "true"); tile.appendChild(icon(err ? ICON.warn : ICON.sms));
    add(box, tile, h("h2", "", title), h("p", "", text));
    return box;
  }
  function stopScreens() {
    if (!S) return;
    if (S.bulkTab) { S.bulkTab.stop(); S.bulkTab = null; }
    if (S.schedTab) { S.schedTab.stop(); S.schedTab = null; }
    if (S.lim) S.lim.stop();
  }
  /* The combined page's read limit (null for every other store): the server's words with Try again, and `again` by itself a minute later. */
  function limitKeeper() { return window.NOInboxLimit ? window.NOInboxLimit.keeper() : null; }
  function limitedBox(root, words, again) {
    var one = h("section", "ib-pane"), box = h("div", "ib-state ib-err"); box.setAttribute("role", "alert");
    add(box, h("p", "", words));
    var ac = h("div", "ib-actions"); ac.appendChild(btn("Try again", "primary", again)); add(one, box, ac); wrapIn(root).appendChild(one);
  }
  function ui(host) {
    return { D: D, h: h, add: add, clear: clear, btn: btn, busy: busy, icon: icon, combo: combo, newKey: newKey, site: SITE, say: say, schedulePath: tabPath("schedule"),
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
  /* The tabs sit above the screen, in #ss-tabs, so the Inbox (which draws all of #ib-root) never has to know them. */
  function drawTabs() {
    var host = byId("ss-tabs"); if (!host) return;
    clear(host);
    var bar = h("div", "set-tabs ib-tabs"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "SMS Marketing");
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
    var hh = byId("h-inbox"); if (hh) hh.textContent = "SMS Marketing";
    if (S.tab === "settings") { drawSettings(root); return; }
    /* Bulk SMS and Schedule SMS ask the bulk probe first (GET inquiries/sms/bulk/status/: a 404 is "not open") */
    if (S.probe === undefined) { wrapIn(root).appendChild(h("p", "sms-boot", "Loading…")); probe(); return; }
    if (S.probe === "limited") { var st = S, again = function () { if (S !== st || st.probe !== "limited") return; st.probe = undefined; draw(); }; limitedBox(root, st.why, again); if (st.lim) st.lim.later("screen", again); return; }
    if (S.probe === "down") { failed(root, labelOf(S.tab), function () { S.probe = undefined; draw(); }); return; }
    if (S.probe === false) { unavailable(root, labelOf(S.tab)); return; }
    var w = wrapIn(root);
    if (S.tab === "bulk") { var bp = pane("Bulk SMS", "ib-bulkpane", "ib-bulkpane"); w.appendChild(bp); if (BULK) S.bulkTab = BULK.screen(bp, ui(bp)); }
    else { var sp = pane("Schedule SMS", "ib-bulkpane ib-schedpane", "ib-schedpane"); w.appendChild(sp); if (SCHED) S.schedTab = SCHED.screen(sp, ui(sp)); }
  }
  function probe() {
    var st = S;
    BULK.probe(D, SITE, st.lim && st.lim.hit).then(function (r) {
      if (S !== st) return;
      if (r && r.limited) { st.probe = "limited"; st.why = st.lim.words(r.limited); } else st.probe = !!r;
      draw();
    }, function () { if (S !== st) return; st.probe = "down"; draw(); });
  }

  /* Settings: the store's text switch (GET inquiries/channels: sms_available, sms_enabled; PATCH it -> inquiries/channels/update). 404 or sms_available false: not open for this store. */
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function drawSettings(root) {
    var st = S, w = wrapIn(root); w.appendChild(h("p", "sms-boot", "Loading…"));
    D.call("GET", "/sites/" + SITE + "/inquiries/channels/", null, true).then(function (res) {
      if (S !== st || st.tab !== "settings") return;
      clear(root);
      if (res.status === 404) { unavailable(root, "SMS Marketing"); return; }
      if (st.lim && st.lim.hit(res)) {
        var again = function () { if (S === st && st.tab === "settings") draw(); };
        limitedBox(root, st.lim.words(res), again); st.lim.later("screen", again); return;
      }
      if (!res.ok || !res.data || typeof res.data !== "object") { failed(root, "Settings", function () { draw(); }); return; }
      if (res.data.sms_available !== true) { unavailable(root, "SMS Marketing"); return; }
      settingsCard(root, res.data.sms_enabled === true);
    });
  }
  /* A card of the Settings tab: the dash's card (head with a chip, then the body). */
  function sCard(label, chip) {
    var card = h("section", "ss-card"); card.setAttribute("aria-label", label);
    var head = h("div", "ss-head"); head.appendChild(h("h2", "ss-h2", label));
    var c = null;
    if (chip) { c = h("span", "chip chip-" + chip[0], chip[1]); head.appendChild(c); }
    card.appendChild(head);
    return { card: card, chip: c };
  }
  function settingsCard(root, on) {
    var w = wrapIn(root), t = sCard("Text messages (SMS)", on ? ["ok", "On"] : ["neutral", "Off"]), card = t.card;
    var body = h("div", "ss-set-body"), copy = h("div", "ss-set-copy");
    var msg = h("p", "ss-set-msg"); msg.setAttribute("role", "status");
    var sw = h("button", "ss-switch"); sw.setAttribute("type", "button"); sw.setAttribute("role", "switch"); sw.setAttribute("id", "ss-sms-switch"); sw.setAttribute("aria-labelledby", "ss-sms-label");
    var label = h("span", "ss-set-label", "Text messages"); label.setAttribute("id", "ss-sms-label");
    var state = h("span", "ss-set-state");
    sw.appendChild(h("span", "ss-knob"));
    function paint() { sw.setAttribute("aria-checked", on ? "true" : "false"); sw.classList.toggle("is-on", on); state.textContent = on ? "On" : "Off"; if (t.chip) { t.chip.className = "chip chip-" + (on ? "ok" : "neutral"); t.chip.textContent = on ? "On" : "Off"; } }
    add(copy, label, h("p", "ss-set-text", "When this is on, your store can send and receive texts. When it is off, no text goes out and customer replies are not received. For orders and member service only. No promotions."), msg);
    var ctl = h("div", "ss-set-ctl"); add(ctl, state, sw); add(body, copy, ctl); card.appendChild(body); w.appendChild(card);
    sw.addEventListener("click", function () {
      if (sw.disabled) return;
      var want = !on; sw.disabled = true; msg.textContent = "";
      D.call("PATCH", "/sites/" + SITE + "/inquiries/channels/", { sms_enabled: want }).then(function (res) {
        sw.disabled = false;
        if (res.ok && res.data && typeof res.data === "object") { on = res.data.sms_enabled === true; paint(); say(on ? "Text messages are on." : "Text messages are off."); return; }
        if (res.status === 404) { if (S) { clear(root); unavailable(root, "SMS Marketing"); } return; } /* the text switch or its tables are off: nothing to set */
        msg.textContent = res.status === 422 ? msgOf(res, "That setting could not be saved.") : res.status === 429 ? "Too many changes. Please wait a while, then try again." : res.status === 0 ? msgOf(res, "We could not reach the server. Please try again.") : msgOf(res, "That setting could not be saved. Please try again.");
      });
    });
    paint();
    w.appendChild(phoneCard());
    w.appendChild(appCard());
  }
  /* "Your store's phone" (FIX-2 F6, CONTRACT partner-ui-fix1-be): a port of the dash's sms-gateway-settings.js. GET sms-gateway/ -> {server_address, device | null, step_up: {channels,
     email_masked, mobile_masked}}; Pair my phone -> register/ (the token comes back once); Rotate token -> step-up/ {channel, purpose: "sms_line_rotate"} then rotate/ {step_up_code};
     Disable phone -> disable/. The token is held in memory only while its screen is open, never stored, never in an address. 404 is "not available"; billing_only a plain note. */
  var GW_STATES = {
    no_phone: ["neutral", "No phone", "No phone is paired yet."],
    waiting: ["info", "Waiting for phone", "Enter the token in the Android app. This turns to Connected after its first check-in."],
    connected: ["ok", "Connected", ""],
    offline: ["warn", "Offline", ""],
    disabled: ["neutral", "Disabled", "This phone is switched off. Pair a new phone to use the line again."]
  };
  var GW_REFUSED = { phone_exists: "Your store already has a phone.", phone_disabled: "This phone is switched off. Pair a new phone instead.", no_phone: "No phone is paired yet.", rate_limited: "Too many tries. Wait a little and try again.",
    billing_only: "Your store's phone is not open while billing is the only thing available.", step_up_required: "Enter the 6-digit code we sent you.", step_up_channel_unavailable: "That way of sending the code is not available. Choose another." };
  function gwState(device) { var c = device && device.connection; if (c && Object.prototype.hasOwnProperty.call(GW_STATES, c)) return c; return device && device.enabled === false ? "disabled" : "no_phone"; }
  function gwText(res, fallback) { var c = res && res.data && res.data.code; if (c && Object.prototype.hasOwnProperty.call(GW_REFUSED, c)) return GW_REFUSED[c]; return res && res.status === 429 ? GW_REFUSED.rate_limited : fallback; }
  function gwAgo(iso) {
    var t = iso ? new Date(iso).getTime() : NaN; if (isNaN(t)) return "";
    var sec = Math.max(0, Math.round((Date.now() - t) / 1000)), m = Math.floor(sec / 60), hr = Math.floor(m / 60);
    return sec < 60 ? "just now" : m < 60 ? m + (m === 1 ? " minute ago" : " minutes ago") : hr < 48 ? hr + (hr === 1 ? " hour ago" : " hours ago") : Math.floor(hr / 24) + " days ago";
  }
  function gwAddress(d) { var a = d && typeof d.server_address === "string" ? d.server_address.trim() : ""; return /^https?:\/\/[^\s]+$/.test(a) ? a : ""; }
  var gwToken = "";
  function gwDialog(titleText, fill) {
    var slot = byId("ss-dialog") || (function () { var n = h("div"); n.setAttribute("id", "ss-dialog"); (byId("view-inbox") || document.body).appendChild(n); return n; })();
    clear(slot);
    var overlay = h("div", "ss-overlay"), dlg = h("div", "ss-dialog"), t = h("h2", "ss-h2", titleText);
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-label", titleText);
    function close() { gwToken = ""; clear(slot); if (document.removeEventListener) document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape" && !dlg.getAttribute("data-modal")) { e.preventDefault(); close(); } }
    dlg.appendChild(t); fill(dlg, close); overlay.appendChild(dlg); slot.appendChild(overlay);
    if (document.addEventListener) document.addEventListener("keydown", onKey);
    var first = dlg.querySelector ? dlg.querySelector("button, input") : null; if (first && first.focus) first.focus();
    return close;
  }
  function gwErr() { var e = h("p", "ss-error"); e.setAttribute("role", "alert"); e.hidden = true; return e; }
  function gwShow(e, text) { e.textContent = text; e.hidden = !text; }
  function gwCopy(text, b) {
    function ok() { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 2500); }
    if (typeof navigator !== "undefined" && navigator.clipboard) navigator.clipboard.writeText(text).then(ok, function () {});
  }
  function gwTokenScreen(data, again) {
    gwToken = typeof data.token === "string" ? data.token : "";
    var address = gwAddress(data);
    gwDialog("Your phone’s token", function (dlg, close) {
      dlg.setAttribute("data-modal", "1");
      dlg.appendChild(h("p", "ss-lead", "Shown once. We keep only a one-way hash. If you lose it, rotate the token."));
      var lab = h("label", "ss-label", "Token"); lab.setAttribute("for", "ss-token");
      var input = D.el("input", { id: "ss-token", "class": "ss-input ss-mono", type: "text", readonly: "readonly", autocomplete: "off", spellcheck: "false" }); input.value = gwToken;
      var copy = btn("Copy", "ghost", function (b) { gwCopy(gwToken, b); });
      add(dlg, lab, input, copy);
      var ol = h("ol", "ss-list"), li = h("li", "", "Enter the server address: ");
      if (address) { li.appendChild(h("strong", "ss-mono", address)); li.appendChild(btn("Copy", "ghost", function (b) { gwCopy(address, b); })); } else li.appendChild(h("strong", "", "Server address is not set. Do not enter a token yet."));
      add(ol, h("li", "", "Open the NegosyoOnline SMS Gateway app. On the Sign in screen type the server address and the token."), li, h("li", "", "Tap Log in. It moves on when it says Connected."), h("li", "", "Switch Gateway on."), h("li", "", "Come back here. The status turns Connected within a minute."));
      dlg.appendChild(ol);
      dlg.appendChild(btn("Done", "primary", function () { input.value = ""; close(); again(); }));
      say("Your phone’s token is on screen. It is shown once.");
    });
  }
  function gwPair(again) {
    gwDialog("Pair my phone?", function (dlg, close) {
      var err = gwErr(), go = btn("Pair phone", "primary", null);
      dlg.appendChild(h("p", "ss-lead", "This makes a token for your store’s Android phone. It is shown once."));
      go.addEventListener("click", function () {
        gwShow(err, ""); busy(go, true);
        D.call("POST", "/sites/" + SITE + "/sms-gateway/register/", {}).then(function (res) {
          busy(go, false);
          if (res.ok && res.data && typeof res.data.token === "string") { close(); gwTokenScreen(res.data, again); return; }
          if (res.status === 404) { close(); again(); return; }
          gwShow(err, gwText(res, "We could not pair the phone. Please try again."));
        });
      });
      add(dlg, err, go, btn("Cancel", "ghost", close));
    });
  }
  function gwDisable(again) {
    gwDialog("Disable this phone?", function (dlg, close) {
      var err = gwErr(), go = btn("Disable phone", "primary", null);
      dlg.appendChild(h("p", "ss-lead", "Your store’s texts are refused until you pair a new phone."));
      go.addEventListener("click", function () {
        gwShow(err, ""); busy(go, true);
        D.call("POST", "/sites/" + SITE + "/sms-gateway/disable/", {}).then(function (res) {
          busy(go, false);
          if (res.ok || res.status === 404) { close(); again(); return; }
          gwShow(err, gwText(res, "We could not disable the phone. Please try again."));
        });
      });
      add(dlg, err, go, btn("Cancel", "ghost", close));
    });
  }
  function gwRotate(step, again) {
    gwDialog("Rotate the token?", function (dlg, close) {
      var channels = step && Array.isArray(step.channels) ? step.channels.filter(function (c) { return c === "email" || c === "mobile"; }) : [];
      var err = gwErr(), sent = false;
      if (!channels.length) { dlg.appendChild(h("p", "ss-lead", "Rotating the token needs a verified email or mobile number for a code. It is not available for this account yet.")); add(dlg, btn("Close", "ghost", close)); return; }
      var channel = channels[0], group = h("div", "ss-radios"); group.setAttribute("role", "radiogroup"); group.setAttribute("aria-label", "Send the code to");
      channels.forEach(function (c, i) {
        var row = h("label", "ss-radio"), r = D.el("input", { type: "radio", name: "ss-channel", value: c }); if (i === 0) r.setAttribute("checked", "checked");
        r.addEventListener("change", function () { channel = c; });
        add(row, r, h("span", "", c === "mobile" ? (step.mobile_masked || "your mobile") : (step.email_masked || "your email"))); group.appendChild(row);
      });
      var lab = h("p", "ss-label", "Send the code to");
      var code = D.el("input", { id: "ss-code", "class": "ss-input", type: "text", inputmode: "numeric", maxlength: "6", autocomplete: "one-time-code" }), clab = h("label", "ss-label", "6-digit code"); clab.setAttribute("for", "ss-code");
      var send = btn("Send code", "ghost", null), go = btn("Rotate token", "primary", null);
      send.addEventListener("click", function () {
        gwShow(err, ""); busy(send, true);
        D.call("POST", "/sites/" + SITE + "/sms-gateway/step-up/", { channel: channel, purpose: "sms_line_rotate" }).then(function (res) {
          busy(send, false);
          if (res.ok) { sent = true; gwShow(err, ""); say("Code sent."); code.focus(); return; }
          gwShow(err, gwText(res, "We could not send the code. Please try again."));
        });
      });
      go.addEventListener("click", function () {
        var v = String(code.value).trim();
        if (!/^\d{6}$/.test(v)) { gwShow(err, "Enter the 6-digit code."); return; }
        gwShow(err, ""); busy(go, true);
        D.call("POST", "/sites/" + SITE + "/sms-gateway/rotate/", { step_up_code: v }).then(function (res) {
          busy(go, false);
          if (res.ok && res.data && typeof res.data.token === "string") { close(); gwTokenScreen(res.data, again); return; }
          gwShow(err, gwText(res, "We could not rotate the token. Please try again."));
        });
      });
      add(dlg, h("p", "ss-lead", "The old token stops working. Switch the gateway off in the app, then enter the new token."), lab, group, send, clab, code, err, go, btn("Cancel", "ghost", close));
    });
  }
  function phoneCard() {
    var t = sCard("Your store’s phone", ["neutral", "Loading"]), card = t.card, body = h("div", "ss-phone-body");
    var mine = S, shown = false;
    card.appendChild(body);
    function setChip(c, text) { if (t.chip) { t.chip.className = "chip chip-" + c; t.chip.textContent = text; } }
    function load(pressed) {
      /* on the combined page a phone already shown stays until the new read answers */
      if (!(mine.lim && shown)) { clear(body); setChip("neutral", "Loading"); body.appendChild(h("p", "ss-meta", "Loading your store’s phone…")); }
      D.call("GET", "/sites/" + SITE + "/sms-gateway/", null, true).then(function (res) {
        if (mine.lim && mine.lim.hit(res)) {
          mine.lim.later("phone", function () { if (S === mine && mine.tab === "settings") load(pressed); });
          if (shown) { busy(pressed, false); mine.lim.say(res); return; }
          clear(body); body.appendChild(h("p", "ss-meta", mine.lim.words(res))); body.appendChild(btn("Try again", "ghost", load)); return;
        }
        if (mine.lim) mine.lim.ok("phone");
        shown = false;
        clear(body);
        if (res.status === 404) { setChip("neutral", "Not available"); body.appendChild(h("p", "ss-meta", "Your store’s phone is not open for your store right now. Nothing is wrong with your account.")); return; }
        if (res.status === 403 || !res.ok || !res.data || typeof res.data !== "object") {
          setChip("neutral", "Not available");
          body.appendChild(h("p", "ss-meta", res.status === 403 ? GW_REFUSED.billing_only : "We could not load your store’s phone. Nothing was changed."));
          if (res.status !== 403) body.appendChild(btn("Try again", "ghost", load));
          return;
        }
        shown = true;
        var d = res.data, device = d.device && typeof d.device === "object" ? d.device : null, key = gwState(device), st = GW_STATES[key], when = device ? gwAgo(device.last_poll_at) : "";
        setChip(st[0], st[1]);
        body.appendChild(h("p", "ss-lead", "Your store’s texts go out from your own Android phone and SIM, through your own carrier. Install the NegosyoOnline SMS Gateway app (the steps are below), pair it here, and keep it on and online."));
        if (key === "connected") body.appendChild(h("p", "ss-meta", "Last check-in " + (when || "just now") + "."));
        else if (key === "offline") body.appendChild(h("p", "ss-meta", (when ? "Last check-in " + when + ". " : "") + "Your store’s texts are refused until your phone is back."));
        else if (st[2]) body.appendChild(h("p", "ss-meta", st[2]));
        var dl = h("dl", "ss-facts"), addr = gwAddress(d);
        function fact(l, v) { if (v) dl.appendChild(add(h("div", "ss-fact"), h("dt", "", l), h("dd", "", v))); }
        fact("Server address", addr);
        if (device && key !== "no_phone" && key !== "disabled") { fact("App version", typeof device.app_version === "string" ? device.app_version : ""); if (typeof device.battery === "number") fact("Battery", device.battery + "%" + (device.charging === true ? ", charging" : "")); }
        if (dl.firstChild) body.appendChild(dl);
        if (!addr) body.appendChild(h("p", "ss-meta", "Server address is not set. Do not enter a token yet."));
        var acts = h("div", "ss-actions");
        if (key === "no_phone" || key === "disabled") { var pair = btn("Pair my phone", "primary", function () { gwPair(load); }); pair.setAttribute("id", "ss-pair"); acts.appendChild(pair); }
        else { var rot = btn("Rotate token", "ghost", function () { gwRotate(d.step_up, load); }); rot.setAttribute("id", "ss-rotate"); var dis = btn("Disable phone", "ghost", function () { gwDisable(load); }); dis.setAttribute("id", "ss-disable"); add(acts, rot, dis); }
        acts.appendChild(btn("Refresh", "ghost", function (b) { busy(b, true); load(b); }));
        body.appendChild(acts);
      });
    }
    load();
    return card;
  }
  /* The download address of the Android app (Coach Ed, GATEWAY-APP-LIVE, 2026-12-05): the file on the public store. It is the only place the address is written.
     Only an https:// address becomes the Download button; anything else would show "Download link coming soon." */
  var GATEWAY_APP_URL = "https://qwas8x6ypjvemymt.public.blob.vercel-storage.com/negosyoonline-sms-gateway-0.2.0.apk";
  var SETUP_BEFORE = [
    "An Android phone, Android 8.0 or later, that stays with the store.",
    "One SIM, on a plan with texts to all networks, and no SIM PIN, so it works by itself after a restart.",
    "Keep the phone switched on, online and on its charger."
  ];
  var SETUP_STEPS = [
    ["Download the app", "Download the NegosyoOnline SMS Gateway app on the phone.", "download"],
    ["Install it", "Open the downloaded file and tap Install. If Android asks you to allow installs from this source, allow it for this one app."],
    ["Open the app and sign in", "The first screen is Sign in. Type the Server address (it starts with https:// and has nothing after it) and the Token. Tap Show the token while typing if you want to check it. You get both when you pair your phone on this page (Your store’s phone, above)."],
    ["Tap Log in", "The app saves them, then checks the connection, and moves on only when it says Connected. If it says Token refused, type the token again with no spaces or line breaks."],
    ["Turn the gateway on", "On the Gateway screen, switch Gateway on. When the phone asks, allow the permission to send text messages and the permission to show notifications."],
    ["Let it run in the background", "In the phone’s settings, set the app’s battery use to Unrestricted, and keep the phone on its charger."],
    ["Check that it works", "The Gateway screen should say the gateway is running, the last contact with the server is recent, both permissions are allowed and the phone is charging. Last problem keeps the last problem even after it is fixed: compare its time with Last contact."]
  ];
  function downloadLine() {
    var url = typeof GATEWAY_APP_URL === "string" && /^https:\/\/[^\s]+$/.test(GATEWAY_APP_URL) ? GATEWAY_APP_URL : "";
    if (!url) { var p = h("p", "ss-download ss-soon", "Download link coming soon."); p.setAttribute("id", "ss-download"); return p; }
    var a = h("a", "no-btn no-btn-primary", "Download the app"); a.setAttribute("href", url); a.setAttribute("rel", "noopener noreferrer"); a.setAttribute("id", "ss-download");
    return a;
  }
  function appCard() {
    var t = sCard("Set up the SMS Gateway app"), card = t.card;
    card.setAttribute("id", "ss-app");
    card.appendChild(h("p", "ss-lead", "Follow these steps once, on the phone your store will use to send and receive texts."));
    card.appendChild(h("h3", "ss-h3", "Before you start"));
    var ul = h("ul", "ss-list"); SETUP_BEFORE.forEach(function (x) { ul.appendChild(h("li", "", x)); }); card.appendChild(ul);
    card.appendChild(h("h3", "ss-h3", "Steps"));
    var ol = h("ol", "ss-steps");
    SETUP_STEPS.forEach(function (st) {
      var li = h("li", "ss-step"); li.appendChild(h("strong", "", st[0])); li.appendChild(h("span", "", st[1]));
      if (st[2] === "download") li.appendChild(downloadLine());
      ol.appendChild(li);
    });
    card.appendChild(ol);
    card.appendChild(h("p", "ss-meta", "To sign out or change the server, switch Gateway off in the app first; signing out forgets the token on that phone. The token is shown once, so keep it until the app says Connected."));
    return card;
  }
  function show(tab) {
    if (!BULK || !SCHED) return;
    S = { tab: normTab(tab), probe: undefined, bulkTab: null, schedTab: null, btns: [], lim: limitKeeper() };
    draw();
  }
  function hide() { stopScreens(); S = null; var root = byId("ib-root"); if (root) clear(root); var th = byId("ss-tabs"); if (th) clear(th); say(""); }

  window.NOStoreSms = { show: show, hide: hide, setTab: function (t) { setTab(t, false); }, util: { normTab: normTab, tabPath: tabPath, goesToInbox: goesToInbox, inboxPath: function () { return INBOX_PATH; }, appUrl: function () { return GATEWAY_APP_URL; } } };
})();
