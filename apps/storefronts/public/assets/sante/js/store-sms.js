/* The store owner's Store SMS page in the Santé Dashboard (ClickUp z8uq9mpued, S4 of the sales menus; Partnership > Store SMS). The page is a small shell around two
   screens ported from apps/dash: Bulk SMS (store-sms-bulk.js, from inbox-bulk.js) and Schedule SMS (store-sms-schedule.js, from inbox-schedule.js). The shell does what the
   dash Inbox's SMS Marketing page did around them (inbox.js: the tabs, the panes, the probe of GET inquiries/sms/bulk/status/, the helpers the screens ask of it: h, add,
   clear, btn, busy, icon, combo, newKey, say, gone), asking window.NOOwner (owner-dash.js) instead of the dash's helper object, so every call goes to this storefront's own
   proxy /dashboard/store/api/ and never to Django. Texts and the SMS Gateway: the sender is set up on the dash (SMS Settings), so the page links there (ui.gateway, from the
   page's data-gateway). Only the two screens are here: the text conversations, "Send New SMS" and the SMS on/off card stay where they are. The house dropdown is the dash's
   combo(); focus is the light blue (--link), never gold. Plain ES5. Every word that came from the API reaches the page through textContent only. */
(function () {
  var D = window.NOOwner;
  var BULK = window.NOStoreSmsBulk; /* store-sms-bulk.js loads before this file */
  var SCHED = window.NOStoreSmsSchedule; /* store-sms-schedule.js loads before this file too */
  var SITE = "me"; /* the store's own site: the shim drops it from every path */
  var PATH = "/dashboard/partnership/store-sms/";
  var TABS = [["bulk", "Bulk SMS"], ["schedule", "Schedule SMS"]];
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

  function normTab(tab) { return tab === "schedule" ? "schedule" : "bulk"; }
  function tabPath(tab) { return PATH + (tab === "schedule" ? "?tab=schedule" : ""); }
  /* The dash's SMS Settings address from the page (https only); "" when the page has none. */
  function gatewayOf() {
    var v = byId("view-inbox"), u = v ? v.getAttribute("data-gateway") : "";
    return typeof u === "string" && /^https:\/\/[A-Za-z0-9.-]{3,253}(:[0-9]{1,5})?\/[A-Za-z0-9\/_-]*$/.test(u) ? u : "";
  }
  function stateBox(title, text, err) {
    var box = h("div", "ib-state" + (err ? " ib-err" : "")); if (err) box.setAttribute("role", "alert");
    var tile = h("span", err ? "ib-tile ib-tile-err" : "icon-tile ib-tile"); tile.setAttribute("aria-hidden", "true"); tile.appendChild(icon(err ? ICON.warn : ICON.sms));
    add(box, tile, h("h2", "", title), h("p", "", text));
    return box;
  }
  function gatewayLink() {
    var g = gatewayOf(); if (!g) return null;
    var a = h("a", "no-btn no-btn-ghost", "SMS Gateway settings"); a.setAttribute("href", g); a.setAttribute("id", "ss-gateway"); a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener");
    return a;
  }
  function stopScreens() {
    if (!S) return;
    if (S.bulkTab) { S.bulkTab.stop(); S.bulkTab = null; }
    if (S.schedTab) { S.schedTab.stop(); S.schedTab = null; }
  }
  function ui(host) {
    return { D: D, h: h, add: add, clear: clear, btn: btn, busy: busy, icon: icon, combo: combo, newKey: newKey, site: SITE, say: say, gateway: gatewayOf(), schedulePath: tabPath("schedule"),
      gone: function () { if (S) { stopScreens(); S.off = true; draw(); } } };
  }
  function mount() {
    if (!S || S.off) return;
    stopScreens();
    var bp = byId("ib-bulkpane"), sp = byId("ib-schedpane");
    if (bp) bp.hidden = S.tab !== "bulk"; if (sp) sp.hidden = S.tab !== "schedule";
    if (S.tab === "bulk" && BULK && bp) S.bulkTab = BULK.screen(bp, ui(bp));
    if (S.tab === "schedule" && SCHED && sp) S.schedTab = SCHED.screen(sp, ui(sp));
  }
  function setTab(tab, push) {
    if (!S || S.off) return;
    var next = normTab(tab);
    if (next === S.tab && S.bulkTab || next === S.tab && S.schedTab) return;
    S.tab = next;
    if (push) { try { history.replaceState(null, "", tabPath(next)); } catch (e) { /* the address stays */ } }
    paintTabs(); mount(); say(next === "schedule" ? "Schedule SMS." : "Bulk SMS.");
  }
  function paintTabs() {
    var tabs = S && S.btns ? S.btns : [];
    tabs.forEach(function (b) {
      var on = b.getAttribute("data-ch") === S.tab;
      b.classList.toggle("is-on", on); b.setAttribute("aria-selected", on ? "true" : "false"); b.setAttribute("tabindex", on ? "0" : "-1");
    });
  }
  function tabBar() {
    var bar = h("div", "set-tabs ib-tabs"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Store SMS");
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
    S.btns = btns;
    return bar;
  }
  function pane(label, cls, id) { var p = h("section", "ib-pane " + cls); p.setAttribute("aria-label", label); p.setAttribute("id", id); return p; }
  function draw() {
    var root = byId("ib-root"); if (!root || !S) return;
    stopScreens(); clear(root);
    var wrap = h("div", "ib-wrap ss-wrap"); wrap.setAttribute("id", "ib-wrap"); root.appendChild(wrap);
    if (S.state === "loading") { wrap.appendChild(h("p", "sms-boot", "Loading…")); return; }
    if (S.off) {
      var one = h("section", "ib-pane"); one.appendChild(stateBox("Store SMS is not available yet", "It is not open for this store right now. Nothing is wrong with your account.", false));
      var gl = gatewayLink(); if (gl) { var ac = h("div", "ib-actions"); ac.appendChild(gl); one.appendChild(ac); }
      wrap.appendChild(one); return;
    }
    if (S.state === "down") {
      var bad = h("section", "ib-pane"); bad.appendChild(stateBox("We could not open Store SMS", "Please check your connection and try again.", true));
      var ac2 = h("div", "ib-actions"), again = btn("Try again", "primary", function () { load(); }); ac2.appendChild(again); bad.appendChild(ac2); wrap.appendChild(bad); return;
    }
    var th = h("div", "ib-tabs-host"); th.setAttribute("id", "ib-tabs-host");
    var row = h("div", "ib-toprow"); row.appendChild(tabBar()); th.appendChild(row);
    var g = gatewayLink();
    if (g) { var gw = h("p", "ss-gw", "Texts go out from your own phone. Set it up in "); gw.appendChild(g); th.appendChild(gw); g.className = "ss-gw-link"; g.textContent = "SMS Gateway settings"; gw.appendChild(document.createTextNode(".")); }
    add(wrap, th, pane("Bulk SMS", "ib-bulkpane", "ib-bulkpane"), pane("Schedule SMS", "ib-bulkpane ib-schedpane", "ib-schedpane"));
    paintTabs(); mount();
  }
  /* The probe: GET .../inquiries/sms/bulk/status/ answers available:true, or the page says it is not open (a 404: the switch is off). */
  function load() {
    var st = S; st.state = "loading"; draw();
    BULK.probe(D, SITE).then(function (r) {
      if (S !== st) return;
      st.state = r ? "ready" : "off"; st.off = !r; draw();
      say(r ? "Store SMS loaded." : "Store SMS is not available.");
    }, function () { if (S !== st) return; st.state = "down"; draw(); });
  }
  function show(tab) {
    if (!BULK || !SCHED) return;
    S = { tab: normTab(tab), state: "loading", off: false, bulkTab: null, schedTab: null };
    load();
  }
  function hide() { stopScreens(); S = null; var root = byId("ib-root"); if (root) clear(root); say(""); }

  window.NOStoreSms = { show: show, hide: hide, setTab: function (t) { setTab(t, false); }, util: { normTab: normTab, tabPath: tabPath } };
})();
