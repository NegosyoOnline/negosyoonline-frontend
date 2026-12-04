/* The store owner's Store SMS page in the Santé Dashboard (ClickUp z8uq9mpued, S4 of the sales menus; Partnership > Store SMS). The page is a small shell around two
   screens ported from apps/dash: Bulk SMS (store-sms-bulk.js, from inbox-bulk.js) and Schedule SMS (store-sms-schedule.js, from inbox-schedule.js). The shell does what the
   dash Inbox's SMS Marketing page did around them (inbox.js: the tabs, the panes, the probe of GET inquiries/sms/bulk/status/, the helpers the screens ask of it: h, add,
   clear, btn, busy, icon, combo, newKey, say, gone), asking window.NOOwner (owner-dash.js) instead of the dash's helper object, so every call goes to this storefront's own
   proxy /dashboard/store/api/ and never to Django. Texts and the SMS Gateway: the sender is set up on the dash (SMS Settings); this page links nowhere. Only the two screens are here: the text conversations, "Send New SMS" and the SMS on/off card stay where they are. The house dropdown is the dash's
   combo(); focus is the light blue (--link), never gold. Plain ES5. Every word that came from the API reaches the page through textContent only. */
(function () {
  var D = window.NOOwner;
  var BULK = window.NOStoreSmsBulk; /* store-sms-bulk.js loads before this file */
  var SCHED = window.NOStoreSmsSchedule; /* store-sms-schedule.js loads before this file too */
  var SITE = "me"; /* the store's own site: the shim drops it from every path */
  var PATH = "/dashboard/partnership/store-sms/";
  var TABS = [["inbox", "Inbox"], ["bulk", "Bulk SMS"], ["schedule", "Schedule SMS"], ["settings", "Settings"]];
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
  function normTab(tab) { return tab === "bulk" || tab === "schedule" || tab === "settings" ? tab : "inbox"; }
  function tabPath(tab) { var t = normTab(tab); return PATH + (t === "inbox" ? "" : "?tab=" + t); }
  function labelOf(t) { for (var i = 0; i < TABS.length; i++) if (TABS[i][0] === t) return TABS[i][1]; return ""; }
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
    if (window.NOStoreInbox) window.NOStoreInbox.hide();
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
    if (S.tab === "inbox") { if (window.NOStoreInbox) window.NOStoreInbox.show("sms", ""); if (hh) hh.textContent = "SMS Marketing"; return; }
    if (S.tab === "settings") { drawSettings(root); return; }
    /* Bulk SMS and Schedule SMS ask the bulk probe first (GET inquiries/sms/bulk/status/: a 404 is "not open") */
    if (S.probe === undefined) { wrapIn(root).appendChild(h("p", "sms-boot", "Loading…")); probe(); return; }
    if (S.probe === "down") { failed(root, labelOf(S.tab), function () { S.probe = undefined; draw(); }); return; }
    if (S.probe === false) { unavailable(root, labelOf(S.tab)); return; }
    var w = wrapIn(root);
    if (S.tab === "bulk") { var bp = pane("Bulk SMS", "ib-bulkpane", "ib-bulkpane"); w.appendChild(bp); if (BULK) S.bulkTab = BULK.screen(bp, ui(bp)); }
    else { var sp = pane("Schedule SMS", "ib-bulkpane ib-schedpane", "ib-schedpane"); w.appendChild(sp); if (SCHED) S.schedTab = SCHED.screen(sp, ui(sp)); }
  }
  function probe() {
    var st = S;
    BULK.probe(D, SITE).then(function (r) { if (S !== st) return; st.probe = !!r; draw(); }, function () { if (S !== st) return; st.probe = "down"; draw(); });
  }

  /* Settings: the store's text switch (GET inquiries/channels: sms_available, sms_enabled; PATCH it -> inquiries/channels/update). 404 or sms_available false: not open for this store. */
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function drawSettings(root) {
    var st = S, w = wrapIn(root); w.appendChild(h("p", "sms-boot", "Loading…"));
    D.call("GET", "/sites/" + SITE + "/inquiries/channels/", null, true).then(function (res) {
      if (S !== st || st.tab !== "settings") return;
      clear(root);
      if (res.status === 404) { unavailable(root, "SMS Marketing"); return; }
      if (!res.ok || !res.data || typeof res.data !== "object") { failed(root, "Settings", function () { draw(); }); return; }
      if (res.data.sms_available !== true) { unavailable(root, "SMS Marketing"); return; }
      settingsCard(root, res.data.sms_enabled === true);
    });
  }
  function settingsCard(root, on) {
    var w = wrapIn(root), card = h("section", "ib-pane ss-settings"); card.setAttribute("aria-label", "Settings");
    var head = h("div", "ib-pane-head"); head.appendChild(h("h2", "ib-h", "Text messages (SMS)")); card.appendChild(head);
    var body = h("div", "ss-set-body"), copy = h("div", "ss-set-copy");
    var msg = h("p", "ss-set-msg"); msg.setAttribute("role", "status");
    var sw = h("button", "ss-switch"); sw.setAttribute("type", "button"); sw.setAttribute("role", "switch"); sw.setAttribute("id", "ss-sms-switch"); sw.setAttribute("aria-labelledby", "ss-sms-label");
    var label = h("span", "ss-set-label", "Text messages"); label.setAttribute("id", "ss-sms-label");
    var state = h("span", "ss-set-state");
    sw.appendChild(h("span", "ss-knob"));
    function paint() { sw.setAttribute("aria-checked", on ? "true" : "false"); sw.classList.toggle("is-on", on); state.textContent = on ? "On" : "Off"; }
    add(copy, label, h("p", "ss-set-text", "When this is on, your store can send and receive texts. When it is off, no text goes out and customer replies are not received."), msg);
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
  }
  function show(tab) {
    if (!BULK || !SCHED) return;
    S = { tab: normTab(tab), probe: undefined, bulkTab: null, schedTab: null, btns: [] };
    draw();
  }
  function hide() { stopScreens(); S = null; var root = byId("ib-root"); if (root) clear(root); var th = byId("ss-tabs"); if (th) clear(th); say(""); }

  window.NOStoreSms = { show: show, hide: hide, setTab: function (t) { setTab(t, false); }, util: { normTab: normTab, tabPath: tabPath } };
})();
