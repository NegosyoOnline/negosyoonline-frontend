/* Store Contacts in the Santé Dashboard (ClickUp z8uq9mpu7e, S2 of the sales menus): the store's own saved contacts and groups, kept for SMS and Bulk SMS.
   Ported from apps/dash contacts.js (the dash's own Contacts page, which now only shows the Moved card on a Santé site): list, one contact, groups
   (the four built-in groups first), the main group, and the two-step CSV upload, in the Santé Dashboard look. Since PARTNER-UI-UPDATE-1-FIX-2 (G3) the screen is the
   store owner's My Team in the TWC Inc dashboard My Team layout (source: /Users/edgeronilla/Dev/twcinc/app/partnership/templates/partnership/partials/_section_team.html,
   app/static/dashboard/subscriber/js/partnership.js team table, css/partnership.css .tbl-toolbar / .chipseg / .tbl / .tbl-foot): a row of filter chips (All, My referrals, the
   membership types, the owner's own groups) with the search at the right, one table, a foot with the count; New group, Upload CSV and Add contact are buttons
   over the table, and Edit and Delete are the row's icon buttons. The data calls are unchanged. It reaches Django only through the owner shim
   (owner-dash.js, window.NOOwner) and the proxy /dashboard/store/api/contacts/...; the dash's paths are kept and the shim drops the site. The list shows
   masked mobiles; the full mobile is fetched only when the owner opens one contact (that read is audited). Nothing is stored in the browser; an uploaded
   file is read into memory, sent as text and dropped. Every API string reaches the page through textContent or D.el only. The Legacy Distributor screen is no longer a tab here: it is its own item of the Partnership menu (js/pack-partnership.js mounts store-distributors.js). Not ported: the nav probe and the hook the dash New SMS screen used. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var run = 0, S = null, closeDialog = null, searchTimer = null, req = 0;
  var PAGE = 10, headTools = null, MIN_Q = 2, MAX_FILE = 1048576, SHOW_REFUSED = 50;
  var DOWN = "We could not reach your contacts. Please try again.";

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function say(text) { var l = byId("ct-live"); if (l) l.textContent = text; }
  function base() { return "/sites/" + S.site + "/contacts/"; }
  function btn(label, kind, fn) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost") + (kind === "danger" ? " ct-danger" : ""), label);
    b.setAttribute("type", "button");
    if (fn) b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function busy(b, on) { if (!b) return; if (on) { b.setAttribute("aria-busy", "true"); b.disabled = true; } else { b.removeAttribute("aria-busy"); b.disabled = false; } }

  /* ---------- pure helpers ---------- */

  function nameOf(c) {
    var n = [c && c.first_name, c && c.last_name].map(function (x) { return typeof x === "string" ? x.trim() : ""; }).filter(Boolean).join(" ");
    return n || "No name";
  }
  /* "short" is one character: no request (the API wants 2). */
  function queryMode(raw) {
    var q = String(raw == null ? "" : raw).trim();
    if (!q) return { mode: "all", q: "" };
    return q.length < MIN_Q ? { mode: "short", q: q } : { mode: "search", q: q };
  }
  var REFS = "my-referrals"; /* the sidebar filter's id: never a group id, and never sent as one */
  function listPath(site, o) {
    o = o || {};
    var p = [];
    if (o.referrals) p.push("referrals=1"); /* My referrals: only the contacts the owner referred as members (CONTRACT partner-ui-fix1-be, F4) */
    else if (o.group) p.push("group=" + encodeURIComponent(o.group));
    if (o.kind) p.push("kind=" + encodeURIComponent(o.kind)); /* CONTACTS-FILTER-BAR-2: Member | Distributor and one Rank, ANDed with the group and the search */
    if (o.rank) p.push("rank=" + encodeURIComponent(o.rank));
    if (o.q) p.push("q=" + encodeURIComponent(o.q));
    if (o.cursor) p.push("cursor=" + encodeURIComponent(o.cursor));
    if (o.limit) p.push("limit=" + o.limit); /* 10 to a page, like the Prospects list (PARTNER-UI-UPDATE-1-FIX-3 H6) */
    return "/sites/" + site + "/contacts/" + (p.length ? "?" + p.join("&") : "");
  }
  function groupsOf(c) { return c && Array.isArray(c.groups) ? c.groups.filter(function (g) { return g && typeof g === "object" && g.id != null; }) : []; }
  function groupIds(c) { return groupsOf(c).map(function (g) { return g.id; }); }
  function fieldMessage(res, name) {
    var f = res && res.data && res.data.fields;
    return f && typeof f[name] === "string" ? f[name] : "";
  }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function codeOf(res) { return res && res.data && res.data.code; }
  /* The save body for a contact: names trimmed, the mobile as "0" + the ten digits of the +63 box (the API judges it; as typed when phone-box.js is not on the page), groups as ids. */
  function mobileBody(raw) { return window.NOPhone ? window.NOPhone.body(raw) : String(raw || "").trim(); }
  /* The same number: the stored +63 form and the box's 0 + ten digits compare by their ten digits. */
  function sameMobile(a, b) { return window.NOPhone ? window.NOPhone.digits(a) === window.NOPhone.digits(b) : a === b; }
  function contactBody(v) {
    var b = { first_name: String(v.first || "").trim(), last_name: String(v.last || "").trim(), mobile: mobileBody(v.mobile), groups: (v.groups || []).slice() };
    return b;
  }
  /* The API wants a first name on create and on every edit (Coach Ed, 2026-11-25). Contacts imported earlier without a name may still exist,
     and they need a name when next edited. */
  /* The edit body: only what changed. A blank first name that was blank before is never sent (the API refuses a blank one). */
  function changedBody(c, v) {
    var full = contactBody(v), was = { first_name: String(c.first_name || "").trim(), last_name: String(c.last_name || "").trim(), mobile: String(c.mobile || "").trim() }, out = {};
    ["first_name", "last_name", "mobile"].forEach(function (k) { if (k === "mobile" ? !sameMobile(full[k], was[k]) : full[k] !== was[k]) out[k] = full[k]; });
    var a = groupIds(c).map(String).sort().join("\u0001"), b = full.groups.map(String).sort().join("\u0001");
    if (a !== b) out.groups = full.groups;
    return out;
  }
  function firstError(v) { return !String(v.first || "").trim() ? "Enter a first name" : ""; }
  function mobileError(v) { return mobileBody(v.mobile) ? "" : "Enter a mobile number."; }
  function contactError(v) { return firstError(v) || mobileError(v); }
  function groupNameError(v) { var n = String(v || "").trim(); return n ? (n.length > 60 ? "Use 60 characters or fewer." : "") : "Enter a group name."; }
  function fileError(f) {
    if (!f) return "Choose a file.";
    if (f.size > MAX_FILE) return "The file is over 1 MB.";
    return "";
  }
  function uploadBody(text, group, expectedNew) {
    var b = { text: text };
    if (group) b.group = group;
    if (expectedNew !== undefined) b.expected_new = expectedNew;
    return b;
  }
  function num(v) { return typeof v === "number" && isFinite(v) ? v : 0; }
  function checkSummary(d) {
    d = d || {};
    return { news: num(d["new"]), already: num(d.already), refused: Array.isArray(d.refused) ? d.refused.filter(function (r) { return r && typeof r === "object"; }) : [] };
  }
  function saveLabel(c, gname) {
    if (!gname) return c.news ? "Add " + countText(c.news) : "Nothing new to add";
    if (c.news && c.already) return "Add " + whole(c.news) + " new, put " + whole(c.already) + " in " + gname;
    if (c.already) return "Add " + whole(c.already) + " to " + gname;
    return c.news ? "Add " + countText(c.news) : "Nothing new to add";
  }
  function groupNameOf(id) { var g = (S && S.groups || []).filter(function (x) { return String(x.id) === String(id); })[0]; return g ? String(g.name) : ""; }
  function countText(n) { return n + (n === 1 ? " contact" : " contacts"); }
  function whole(n) { try { return Number(n).toLocaleString("en-PH"); } catch (e) { return String(n); } }
  /* ---- AUTO-GROUPS (z8uq9mn889): the groups carry builtin: true for the four that fill themselves from the store's Santé members. The key is
     absent while the backend switch is off; then every group is an ordinary one. ---- */
  function builtin(g) { return !!(g && g.builtin === true); }
  function builtinKnown(list) { return (list || []).some(function (g) { return g && typeof g.builtin === "boolean"; }); }
  /* built-ins first (in the order the API sends: the funnel), then the owner's own */
  function ordered(list) {
    var a = [], b = [];
    (list || []).forEach(function (g) { (builtin(g) ? a : b).push(g); });
    return a.concat(b);
  }
  /* The error code of a failed call: the API sends {error: "auto_group", message} (a string) and the flat client keeps it; the object form is read too. */
  function autoCode(res) {
    var d = res && res.data;
    if (!d) return "";
    return typeof d.error === "string" ? d.error : (typeof d.code === "string" ? d.code : "");
  }
  function statusOn(res) { return !!(res && res.ok && res.data && res.data.contacts === true); }

  /* ---------- the house dropdown (products.js combo, scoped to this view) ---------- */

  function combo(select, label, onPick, onType) {
    var wrap = h("div", "ct-combo"), box = h("div", "ct-combo-box"), panel = h("div", "ct-combo-panel"), rows = [], active = -1;
    var input = D.el("input", { "class": "ct-combo-input", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-label": label, "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": select.id + "-list" });
    panel.setAttribute("id", select.id + "-list"); panel.setAttribute("role", "listbox");
    select.parentNode.insertBefore(wrap, select);
    select.classList.add("ct-combo-native"); select.setAttribute("tabindex", "-1"); select.setAttribute("aria-hidden", "true");
    add(wrap, select); add(box, input, h("span", "ct-combo-caret")); add(wrap, box, panel);
    function opts() { return Array.prototype.slice.call(select.children); }
    function chosen() {
      /* the empty option is only a placeholder: the box stays empty and shows that text greyed (Coach Ed, 2026-11-24 round 9) */
      var all = opts(), t = "";
      for (var i = 0; i < all.length; i++) if (all[i].value === select.value && !(all[i].getAttribute && all[i].getAttribute("data-heading"))) { t = all[i].value === "" ? "" : all[i].textContent; break; }
      return t;
    }
    function isOpen() { return wrap.classList.contains("is-open"); }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].id); else input.removeAttribute("aria-activedescendant");
    }
    function draw(q) {
      clear(panel); rows = [];
      opts().forEach(function (op) {
        if (op.getAttribute && op.getAttribute("data-heading")) {
          /* a group heading inside the list (MAIN-GROUP-IN-EDIT): not selectable, not a row, hidden while searching */
          if (!q) { var hd = h("div", "ct-combo-head", op.textContent); hd.setAttribute("role", "presentation"); panel.appendChild(hd); }
          return;
        }
        if (q && !onType && op.textContent.toLowerCase().indexOf(q) < 0) return; /* a searching dropdown (onType) is filtered by the server */
        var on = op.value === select.value;
        var row = h("div", "ct-combo-opt" + (on ? " is-selected" : ""), op.textContent);
        row.setAttribute("id", select.id + "-opt-" + rows.length); row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(on));
        row.addEventListener("click", function () { select.value = op.value; input.value = chosen(); shut(); input.focus(); if (onPick) onPick(op.value); });
        rows.push(row); panel.appendChild(row);
      });
      if (!rows.length) panel.appendChild(h("div", "ct-combo-opt is-disabled", "No matches"));
      mark(-1);
    }
    function place() {
      if (!box.getBoundingClientRect) return;
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 160 && r.top > below;
      panel.style.left = r.left + "px"; panel.style.width = r.width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(320, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onScroll(e) { if (!panel.contains || !panel.contains(e.target)) place(); } /* fixed panel: it follows its box when the page moves (focusing the box can scroll a phone page) */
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
    input.addEventListener("input", function () { show(); draw(input.value.trim().toLowerCase()); if (onType) onType(input.value.trim()); });
    input.addEventListener("keydown", function (e) {
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && input.value !== "" && input.value === chosen()) input.value = "";
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (e.key === "Enter") { e.preventDefault(); if (active >= 0) rows[active].fire ? rows[active].fire("click") : rows[active].click(); else show(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { show(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, n = rows.length;
      if (n) mark(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    });
    if (select.firstChild && select.firstChild.value === "" && !(select.firstChild.getAttribute && select.firstChild.getAttribute("data-heading"))) input.setAttribute("placeholder", select.firstChild.textContent);
    input.value = chosen();
    return { sync: function () { input.value = chosen(); }, redraw: function () { if (isOpen()) draw(input.value.trim().toLowerCase()); } };
  }
  /* A labelled house dropdown. options: [[value, text], ...]. onType(q) makes it a searching one: the owner's typing is sent on, the list is the server's. */
  function dropdown(id, label, options, value, onChange, onType) {
    var wrap = h("div", "ct-field ct-tool");
    var lab = D.el("label", { "for": id, "class": "ct-sr" }, label);
    var sel = D.el("select", { id: id, "class": "ct-input" });
    options.forEach(function (o) {
      var heading = o[0] === null, op = D.el("option", heading ? { value: "", "data-heading": "1" } : { value: o[0] }, o[1]);
      if (heading) op.disabled = true; else if (o[0] === value) op.selected = true;
      sel.appendChild(op);
    });
    sel.value = value;
    add(wrap, lab, sel);
    var c = combo(sel, label, onChange, onType);
    return { wrap: wrap, sel: sel, sync: c.sync, redraw: c.redraw };
  }
  function groupOptions(first, list) {
    var o = [["", first]];
    (list || S.groups || []).forEach(function (g) { if (builtin(g)) return; /* a built-in group takes nobody by hand */ o.push([String(g.id), String(g.name)]); });
    return o;
  }

  /* ---------- dialogs ---------- */

  function dialog(id, opener, fill, cls) {
    if (closeDialog) closeDialog(false);
    var slot = byId("ct-dialog-slot"), overlay = h("div", "ct-overlay" + (cls ? " " + cls : "")), dlg = h("div", "ct-dialog");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "ct-h-" + id);
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      if (e.key !== "Tab") return;
      var items = Array.prototype.filter.call(dlg.querySelectorAll("input, button, textarea"), function (n) { return !n.disabled && n.getAttribute("tabindex") !== "-1"; });
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1], now = document.activeElement;
      if (e.shiftKey && (now === first || items.indexOf(now) === -1)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (now === last || items.indexOf(now) === -1)) { e.preventDefault(); first.focus(); }
    }
    function close(returnFocus) {
      if (closeDialog !== close) return;
      closeDialog = null; document.removeEventListener("keydown", onKey); clear(slot);
      if (returnFocus && opener && opener.focus) opener.focus();
    }
    closeDialog = close;
    fill(dlg, close);
    add(slot, add(overlay, dlg));
    document.addEventListener("keydown", onKey);
    return close;
  }
  function title(text, id) { var t = h("h2", "ct-h2", text); t.setAttribute("id", "ct-h-" + id); return t; }
  function errBox() { var e = h("p", "ct-error"); e.setAttribute("role", "alert"); e.hidden = true; return e; }
  function showErr(box, text) { box.textContent = text; box.hidden = !text; }
  function field(labelText, input, hint, required) {
    var f = h("div", "ct-field"), lab = h("label", "ct-label", labelText);
    if (required) { var star = h("span", "ct-req", " *"); star.setAttribute("aria-hidden", "true"); lab.appendChild(star); input.setAttribute("aria-required", "true"); }
    lab.setAttribute("for", input.getAttribute("id"));
    add(f, lab, input);
    var err = errBox(); err.setAttribute("id", input.getAttribute("id") + "-err"); input.setAttribute("aria-describedby", err.getAttribute("id"));
    if (hint) add(f, h("p", "ct-meta", hint));
    add(f, err);
    f.err = err;
    return f;
  }
  function textInput(id, value, extra) {
    var a = { id: id, "class": "ct-input", type: "text", autocomplete: "off" };
    for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) a[k] = extra[k];
    var i = D.el("input", a); i.value = value || "";
    return i;
  }
  /* The house +63 mobile box of Add shipping details around the Contact number input (phone-box.js: 9XX XXX XXXX as typed, ten digits, a pasted +63 / 63 / 0 dropped). Without that script the plain input stays. */
  function phoneBox(input) {
    if (!window.NOPhone || !input.parentNode) return;
    var box = h("div", "po-phone");
    input.parentNode.insertBefore(box, input);
    add(box, h("span", "po-phone-prefix", "+63"), input);
    input.setAttribute("placeholder", "9XX XXX XXXX");
    window.NOPhone.bind(input);
  }
  function bad(f, text, input) { showErr(f.err, text); if (text) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid"); }

  /* Confirm a delete. */
  function confirmDialog(opener, id, titleText, body, label, run_) {
    dialog(id, opener, function (dlg, close) {
      var err = errBox(), go = btn(label, "danger", null), cancel = btn("Cancel", "ghost", function () { close(true); });
      go.addEventListener("click", function () {
        showErr(err, ""); busy(go, true);
        run_(function (msg) { busy(go, false); showErr(err, msg); }, close);
      });
      add(dlg, title(titleText, id), h("p", "ct-lead", body), err, add(h("div", "ct-actions"), go, cancel));
      cancel.focus();
    });
  }

  /* ---------- the page ---------- */

  function show() {
    var mine = ++run, root = clear(byId("ct-root"));
    S = { site: null, tab: "list", status: null, groups: [], q: "", group: "", kind: "", rank: "", cursor: "", page: 0, cursors: [""], rows: [], next: null, total: 0, rowNodes: {} };
    root.setAttribute("aria-busy", "true");
    add(root, h("p", "ct-meta", "Loading your contacts…"));
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== run || res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!res.ok) { failedPanel(); return; }
      if (!sites.length) { unavailable(); return; }
      S.site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      D.call("GET", base() + "status/", null, true).then(function (st) {
        if (mine !== run || !S || st.status === 401) return;
        if (st.status === 404 || (st.ok && st.data && st.data.contacts === false)) { unavailable(); return; }
        if (!st.ok) { failedPanel(); return; }
        S.status = st.data || {};
        S.tab = startTab();
        loadGroups(mine, function () { render(); });
      });
    });
  }
  function hide() {
    dropHeadSearch();
    run++; S = null; say("");
    if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; }
    if (closeDialog) closeDialog(false);
    var r = byId("ct-root"); if (r) clear(r);
  }
  function failedPanel() {
    dropHeadSearch();
    var root = clear(byId("ct-root")); root.removeAttribute("aria-busy");
    var s = h("section", "ct-card"); s.setAttribute("role", "alert");
    add(s, h("h2", "ct-h2", "We couldn’t load your contacts"), h("p", "ct-lead", "Check your connection and try again. Nothing was changed."), btn("Try again", "ghost", show));
    root.appendChild(s);
  }
  function unavailable() {
    dropHeadSearch();
    var root = clear(byId("ct-root")); root.removeAttribute("aria-busy");
    add(root, add(h("section", "ct-card"), h("h2", "ct-h2", "Contacts are not available"), h("p", "ct-lead", "They are not open for your store right now.")));
  }
  /* The Add contact popup: first name (required), last name, mobile and ONE optional group
     from the house dropdown. o: { site, groups (array; read from GET groups/ when missing), opener, done(row) }. Saves with POST /sites/{id}/contacts/
     { first_name, last_name, mobile, groups:[id] } and hands the saved row to done(). It draws into #ct-dialog-slot. */
  function addDialog(o) {
    var site = o.site, path = "/sites/" + site + "/contacts/";
    function open(groups) {
      dialog("contact", o.opener, function (dlg, close) {
        var first = textInput("ct-first", ""), last = textInput("ct-last", ""), mobile = textInput("ct-mobile", "", { inputmode: "tel" });
        var fFirst = field("First name", first, null, true), fLast = field("Last name", last), fMobile = field("Contact number", mobile, "A Philippine mobile number. One contact per number.", true); phoneBox(mobile);
        var gd = dropdown("ct-agroup", "Group", groupOptions("No group", groups), "", null);
        var fGroup = h("div", "ct-field"), gl = h("span", "ct-label", "Group"); gl.setAttribute("aria-hidden", "true");
        add(fGroup, gl, gd.wrap); gd.wrap.style.margin = "0";
        var err = errBox(), save = btn("Add contact", "primary", null), cancel = btn("Cancel", "ghost", function () { close(true); });
        save.addEventListener("click", function () {
          showErr(err, ""); [[first, fFirst], [last, fLast], [mobile, fMobile]].forEach(function (p) { bad(p[1], "", p[0]); });
          var gid = gd.sel.value, g = groups.filter(function (x) { return String(x.id) === gid; })[0];
          var v = { first: first.value, last: last.value, mobile: mobile.value, groups: gid ? [g ? g.id : gid] : [] };
          var fe = firstError(v), me = mobileError(v);
          if (fe) bad(fFirst, fe, first);
          if (me) bad(fMobile, me, mobile);
          if (fe || me) { (fe ? first : mobile).focus(); return; }
          busy(save, true);
          D.call("POST", path, contactBody(v), true).then(function (res) {
            if (res.status === 401) return;
            busy(save, false);
            if (res.ok) { close(true); if (o.done) o.done(res.data || {}); return; }
            var shown = false;
            [["first_name", first, fFirst], ["last_name", last, fLast], ["mobile", mobile, fMobile]].forEach(function (p) { var t = fieldMessage(res, p[0]); if (t) { bad(p[2], t, p[1]); shown = true; } });
            var gm = fieldMessage(res, "groups"); if (gm) { showErr(err, gm); shown = true; }
            if (autoCode(res) === "auto_group") { showErr(err, msgOf(res, DOWN)); return; }
            if (codeOf(res) === "already_exists") { bad(fMobile, "That number is already a contact.", mobile); mobile.focus(); return; }
            if (!shown) showErr(err, msgOf(res, DOWN));
          });
        });
        add(dlg, title("Add contact", "contact"), fFirst, fLast, fMobile, fGroup, err, add(h("div", "ct-actions"), save, cancel));
        first.focus();
      });
    }
    if (Array.isArray(o.groups)) { open(o.groups); return; }
    /* groups are optional: when they cannot be read the popup still opens, with no groups to pick */
    D.call("GET", path + "groups/", null, true).then(function (res) {
      if (res.status === 401) return;
      open(res.ok ? (Array.isArray(res.data) ? res.data : (res.data && Array.isArray(res.data.results) ? res.data.results : [])) : []);
    });
  }
  function loadGroups(mine, then) {
    D.call("GET", base() + "groups/", null, true).then(function (res) {
      if (mine !== run || !S || res.status === 401) return;
      if (res.status === 404) { unavailable(); return; }
      if (res.ok) S.groups = Array.isArray(res.data) ? res.data : (res.data && Array.isArray(res.data.results) ? res.data.results : []);
      if (then) then();
    });
  }
  function refreshStatus() {
    var mine = run;
    D.call("GET", base() + "status/", null, true).then(function (res) { if (mine === run && S && res.ok) { S.status = res.data || S.status; paintHead(); paintSeg(); } });
  }

  function startTab() {
    var t = ""; try { t = new URLSearchParams(location.search).get("tab") || ""; } catch (e) { t = ""; }
    return t === "upload" ? t : "list";
  }
  function keepTabInUrl(t) {
    try {
      var hs = window.history; if (!hs || typeof hs.replaceState !== "function") return;
      var q = new URLSearchParams(location.search || ""); if (t === "list") q.delete("tab"); else q.set("tab", t);
      var qs = q.toString();
      hs.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + (location.hash || ""));
    } catch (e) { /* the address bar is a convenience only */ }
  }
  var SAMPLE = (function () { var r = document.getElementById("view-contacts"); return (r && r.getAttribute("data-sample")) || ""; })(); /* the page prints the sample file's own address (with its version) */
  /* The page is the My Team list; Upload CSV opens in its place with a Back button (S.tab). */
  function backBar() {
    var bar = h("div", "ct-back-bar");
    var a = h("button", "ct-back-link", "\u2190 Back to Contacts"); a.setAttribute("type", "button"); a.addEventListener("click", function () { switchTab("list"); }); /* text-only link (Coach Ed, 2026-12-05) */
    add(bar, a);
    return bar;
  }
  function render() {
    var root = clear(byId("ct-root")); root.removeAttribute("aria-busy");
    var panel = h("div", "ct-panel"); panel.setAttribute("id", "ct-panel");
    dropHeadSearch();
    if (S.tab !== "list") add(root, backBar(), panel);
    else { /* the Prospects card: one white card, the pills, the table and its foot inside */
      var jr = h("div", "jr-root ct-jr"), card = h("section", "jr-card jr-pr-card"), main = h("div", "jr-pr-main");
      add(main, panel); add(card, main); add(jr, card); add(root, jr);
    }
    if (S.tab === "list") listPanel(panel);
    else uploadPanel(panel);
  }
  /* "N contacts saved" (or "N of M" when the server sends a max): a small muted line at the foot of the groups column. */
  function savedText() {
    if (!S || !S.status) return "";
    var c = num(S.status.count), m = num(S.status.max);
    return m ? whole(c) + " of " + whole(m) + " contacts saved" : whole(c) + " contacts saved";
  }
  function savedNode() { var n = h("span", "ct-saved", savedText()); n.setAttribute("id", "ct-saved"); return n; }
  function paintHead() { var n = byId("ct-saved"); if (n) n.textContent = savedText(); }
  function switchTab(t) {
    if (!S || S.tab === t) return;
    S.tab = t; S.upload = null; keepTabInUrl(t); render();
  }

  /* ----- the contacts app: groups | A-Z list | detail ----- */

  /* The A-Z section for one contact: the first letter of the first name (else the last name), accents dropped; no name or a non-letter is "#". */
  function letterOf(c) {
    var s = String((c && c.first_name) || "").trim() || String((c && c.last_name) || "").trim();
    if (!s) return "#";
    var ch = s.charAt(0);
    try { ch = ch.normalize("NFD").charAt(0); } catch (e) { /* keep ch */ }
    ch = ch.toUpperCase();
    return ch >= "A" && ch <= "Z" ? ch : "#";
  }
  function sortKey(c) { return (String((c && c.first_name) || "").trim() + " " + String((c && c.last_name) || "").trim()).trim().toLowerCase(); }
  /* [[letter, [contacts...]], ...]: A-Z, "#" last; inside a letter by first then last name, case-insensitive. */
  function sections(rows) {
    var by = {};
    (rows || []).forEach(function (c) { var l = letterOf(c); (by[l] = by[l] || []).push(c); });
    return Object.keys(by).sort(function (a, b) { return a === "#" ? 1 : b === "#" ? -1 : a < b ? -1 : a > b ? 1 : 0; }).map(function (l) {
      by[l].sort(function (a, b) { var x = sortKey(a), y = sortKey(b); return x < y ? -1 : x > y ? 1 : 0; });
      return [l, by[l]];
    });
  }
  function initials(c) {
    var a = String((c && c.first_name) || "").trim().charAt(0), b = String((c && c.last_name) || "").trim().charAt(0);
    return (a + b).toUpperCase() || "#";
  }
  function initials(c) {
    var a = String((c && c.first_name) || "").trim().charAt(0), b = String((c && c.last_name) || "").trim().charAt(0);
    return (a + b).toUpperCase() || "#";
  }
  /* the avatar colours of the Partnership tables (partnership.ts): each clears 4.5:1 against white */
  var AV = ["#3949AB", "#00695C", "#8E24AA", "#B35400", "#C2185B", "#546E7A"];
  function avColor(name) { var n = 0; for (var i = 0; i < name.length; i++) n = (n * 31 + name.charCodeAt(i)) >>> 0; return AV[n % AV.length]; }
  function resetPaging() { S.cursor = ""; S.page = 0; S.cursors = [""]; S.rows = []; S.next = null; }
  function tone(name) { var n = 0, t = String(name || ""); for (var i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 5; return n; }
  function dropHeadSearch() { if (headTools && headTools.parentNode) headTools.parentNode.removeChild(headTools); headTools = null; }
  var NS = "http://www.w3.org/2000/svg";
  function icon(paths, size) {
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("width", String(size || 16)); svg.setAttribute("height", String(size || 16));
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2"); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
    paths.split("|").forEach(function (d) { var p = document.createElementNS(NS, "path"); p.setAttribute("d", d); svg.appendChild(p); });
    return svg;
  }
  var IC = { search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M21 21l-4.3-4.3", edit: "M4 20h4L19 9l-4-4L4 16z|M13.5 6.5l4 4", trash: "M4 7h16|M10 11v6|M14 11v6|M6 7l1 13h10l1-13|M9 7V4h6v3", plus: "M12 5v14|M5 12h14", crown: "M3 8l4 4 5-7 5 7 4-4-2 11H5z", up: "M12 16V4|M7 9l5-5 5 5|M4 20h16", users: "M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z|M22 20v-2a4 4 0 0 0-3-3.9|M16 3.1a4 4 0 0 1 0 7.8" };
  function withIcon(b, paths) {
    var t = b.textContent || ""; b.setAttribute("aria-label", t); b.setAttribute("title", t);
    clear(b); b.appendChild(icon(paths, 16)); b.appendChild(h("span", "ct-bl", t)); return b; /* the label sits in its own span so a phone can show the icon alone */
  }

  /* My Team in the TWC Inc layout: the filter chips and the search, the action buttons, the table, its foot. */
  function listPanel(panel) {
    var app = h("div", "ct-team"); app.setAttribute("id", "ct-app");
    /* MY-TEAM-LAYOUT-REDO (Coach Ed, 2026-12-04): the four actions sit in the green card head (right), like the Media Library head; the search is the first pill of one filter row. */
    var search = h("label", "ct-qpill ct-search"), lab = D.el("span", { "class": "ct-sr" }, "Find a contact by name or number");
    var q = D.el("input", { id: "ct-q", type: "search", "class": "ct-qinput", autocomplete: "off", placeholder: "Search members\u2026", maxlength: "120" });
    q.value = S.q;
    add(search, icon(IC.search, 16), lab, q);
    var rt = byId("ct-root"), card = rt && rt.closest ? rt.closest(".phq-card") : null, head = card && card.querySelector ? card.querySelector(".fn-head") : null;
    var acts = h("div", "ct-acts");
    acts.setAttribute("id", "ct-actions");
    var addG = withIcon(btn("New group", "ghost", function (b) { groupDialog(b); }), IC.plus); addG.classList.add("ct-addgroup"); addG.setAttribute("id", "ct-newgroup");
    var plus = withIcon(btn("Add contact", "primary", function (b) { openForm(null, b); }), IC.plus); plus.classList.add("ct-plus"); plus.setAttribute("id", "ct-plus");
    var upload = withIcon(btn("Upload CSV", "ghost", function () { switchTab("upload"); }), IC.up); upload.setAttribute("id", "ct-upload");
    add(acts, addG);
    add(acts, upload, plus);
    var seg = h("div", "ct-seg"); seg.setAttribute("id", "ct-side"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Filter Contacts");
    var rankBox = h("div", "ct-fsel ct-fsel-rank"), groupBox = h("div", "ct-fsel ct-fsel-group"), tools = h("div", "ct-gtools");
    rankBox.setAttribute("id", "ct-rankbox"); groupBox.setAttribute("id", "ct-groupbox"); tools.setAttribute("id", "ct-grouptools"); tools.hidden = true;
    var results = h("div", "jr-scroll ct-results"); results.setAttribute("id", "ct-results"); results.setAttribute("aria-label", "Contacts");
    var foot = h("div", "jr-pr-foot ct-foot"); foot.setAttribute("id", "ct-foot");
    var bar = h("div", "ct-bar"); add(bar, search, seg, rankBox, groupBox, tools); /* ONE filter row: search, All | Member | Distributor, Rank, My Group */
    if (head) { acts.classList.add("ct-acts-head"); head.appendChild(acts); headTools = acts; add(app, bar, results, foot); }
    else add(app, acts, bar, results, foot);
    add(panel, app);
    q.addEventListener("input", function () {
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { searchTimer = null; if (!S) return; S.q = q.value; resetPaging(); loadList(); }, 350);
    });
    q.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (searchTimer) clearTimeout(searchTimer); S.q = q.value; resetPaging(); loadList(); } });
    paintSide();
    loadList();
  }

  /* The filter bar (CONTACTS-FILTER-BAR-2, Coach Ed, 2026-12-04): a segmented control All | Member | Distributor, a Rank dropdown and a My Group
     dropdown (My referrals first, then the owner's own groups), all house dropdowns (never native). The three combine with AND, together with the search. */
  var RANKS = [["member", "Member"], ["distributor", "Distributor"], ["director", "Director"], ["senior_director", "Senior Director"], ["executive_director", "Executive Director"], ["gold_ed", "Gold ED"], ["platinum_ed", "Platinum ED"], ["diamond_ed", "Diamond ED"]];
  function kindCounts() {
    var all = S.status ? num(S.status.count) : 0, m = null, d = null, a = null;
    /* each counter is one set of built-in groups and never overlaps another (MY-TEAM-AFFILIATE-FILTER): Members, Affiliates, and every other built-in group is a Distributor */
    (S.groups || []).forEach(function (g) { if (!builtin(g)) return; var n = num(g.count); if (String(g.name) === "Members") m = (m || 0) + n; else if (String(g.name) === "Affiliates") a = (a || 0) + n; else d = (d || 0) + n; });
    return { "": all, affiliate: a, member: m, distributor: d };
  }
  function paintSeg() {
    var box = byId("ct-side"); if (!box || !S) return;
    clear(box);
    var counts = kindCounts();
    [["", "All"], ["affiliate", "Affiliates"], ["member", "Members"], ["distributor", "Distributors"]].forEach(function (k) {
      var on = S.kind === k[0], b = h("button", "ct-seg-b" + (on ? " is-on" : ""));
      b.setAttribute("type", "button"); b.setAttribute("data-kind", k[0] || "all"); b.setAttribute("aria-pressed", on ? "true" : "false");
      add(b, h("span", "ct-chip-name", k[1]));
      if (counts[k[0]] !== null && counts[k[0]] !== undefined) add(b, h("span", "ct-chip-n tnum", whole(counts[k[0]])));
      b.addEventListener("click", function () { if (S.kind !== k[0]) { S.kind = k[0]; resetPaging(); paintSeg(); loadList(); } });
      box.appendChild(b);
    });
  }
  function paintSide() {
    var rb = byId("ct-rankbox"), gbx = byId("ct-groupbox"); if (!rb || !gbx || !S) return;
    paintSeg();
    clear(rb); clear(gbx);
    rb.appendChild(icon(IC.crown, 16)); gbx.appendChild(icon(IC.users, 16));
    /* DIST-OWN-PHONE-LOCAL-OK-RANKS-DIRECTOR-UP (Coach Ed, 2026-12-08): the Member / Distributor split is already the All | Member | Distributor filter, so this list starts at Director and runs up to Diamond ED */
    var ro = [["all", "All ranks"]].concat(RANKS.slice(2));
    if (S.rank && !ro.some(function (o) { return o[0] === S.rank; })) S.rank = ""; /* a stale member / distributor rank falls back to All ranks */
    add(rb, dropdown("ct-rank", "Rank", ro, S.rank || "all", function (v) { S.rank = v === "all" ? "" : v; resetPaging(); loadList(); }).wrap);
    var go = [["all", "All groups"], [REFS, "My referrals"]];
    S.groups.forEach(function (g) { if (!builtin(g)) go.push([String(g.id), String(g.name)]); });
    if (S.group && !go.some(function (o) { return o[0] === S.group; })) S.group = "";
    add(gbx, dropdown("ct-mygroup", "My Group", go, S.group || "all", function (v) { S.group = v === "all" ? "" : v; resetPaging(); paintGroupTools(); loadList(); }).wrap);
    paintGroupTools();
  }
  /* Rename / Delete for a chosen own group sit next to the My Group dropdown */
  function paintGroupTools() {
    var box = byId("ct-grouptools"); if (!box || !S) return;
    clear(box);
    var cur = currentGroup();
    if (cur && !builtin(cur)) {
      var ren = btn("Rename", "ghost", function (b) { renameDialog(cur, b); }), del = btn("Delete group", "ghost", function (b) { deleteGroup(cur, b); });
      ren.setAttribute("aria-label", "Rename " + cur.name); del.setAttribute("aria-label", "Delete " + cur.name);
      add(box, ren, del);
    }
    box.hidden = !box.firstChild;
  }
  function filtered() { return !!(S.q.trim() || S.group || S.kind || S.rank); }

  function currentGroup() { return S.group && S.group !== REFS ? S.groups.filter(function (g) { return String(g.id) === S.group; })[0] || null : null; }

  function loadList() {
    var box = byId("ct-results"); if (!box || !S) return;
    var qm = queryMode(S.q), mine = run, my = ++req;
    var cursor = S.cursors[S.page] || "";
    if (qm.mode === "short") { resetPaging(); drawResults({ hint: "Type at least " + MIN_Q + " characters to search." }); return; }
    box.setAttribute("aria-busy", "true");
    D.call("GET", listPath(S.site, { group: S.group === REFS ? "" : S.group, referrals: S.group === REFS, kind: S.kind, rank: S.rank, q: qm.q, cursor: cursor, limit: PAGE }), null, true).then(function (res) {
      if (mine !== run || !S || my !== req || res.status === 401) return;
      box.removeAttribute("aria-busy");
      if (res.status === 404) { unavailable(); return; }
      if (!res.ok) { drawResults({ error: msgOf(res, DOWN) }); return; }
      var d = res.data || {};
      S.rows = Array.isArray(d.results) ? d.results : [];
      S.next = d.next ? String(d.next) : null; S.total = num(d.count);
      if (S.next) S.cursors[S.page + 1] = S.next;
      drawResults({});
    });
  }
  /* The membership type of a row: the built-in group the contact is in (Members, Distributors, Executive Directors, Diamond EDs ...); a contact in none is a plain contact. */
  function isBuiltinRef(g) {
    if (builtin(g)) return true;
    var all = (S && S.groups) || [];
    for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(g.id)) return builtin(all[i]);
    return false;
  }
  /* RANKS-CHIP-ACTUAL-RANK (Coach Ed, 2026-12-04): the chip shows the person's actual Sant\u00e9 rank (the row's rank_label, or its rank code); with none, their type (Member / Distributor). */
  function rankOf(c, type) {
    var label = typeof c.rank_label === "string" && c.rank_label ? c.rank_label : "";
    if (!label && typeof c.rank === "string" && c.rank) RANKS.forEach(function (r) { if (r[0] === c.rank) label = r[1]; });
    if (label) return { label: label, known: true };
    var t = type === "Members" ? "Member" : type === "Affiliates" ? "Affiliate" : type ? "Distributor" : "";
    return { label: t, known: false };
  }
  function typeOf(c) { var g = groupsOf(c).filter(isBuiltinRef)[0]; return g ? String(g.name) : ""; }
  function drawResults(o) {
    var box = byId("ct-results"), foot = byId("ct-foot"); if (!box || !S) return;
    clear(box); clear(foot); S.rowNodes = {};
    if (o.hint) { add(box, h("p", "ct-note", o.hint)); return; }
    if (o.error) { var e = h("p", "ct-note ct-error", o.error); e.setAttribute("role", "alert"); add(box, e, btn("Try again", "ghost", function () { loadList(); })); return; }
    var rows = S.rows || [];
    if (!rows.length) {
      add(box, h("p", "phq-empty ct-empty", filtered() ? "No contacts match." : "No team members yet. Add a contact, or upload a CSV file."));
      add(foot, h("span", "ct-count", "Showing 0 contacts"), savedNode());
      say("No contacts");
      return;
    }
    var table = h("table", "jr-table jr-pr-table ct-tbl"), head = h("thead", ""), hr = h("tr", ""), body = h("tbody", "");
    ["Member", "Mobile", "Ranks", "Groups", "Action"].forEach(function (t, i) { var th = h("th", i === 4 ? "jr-pr-th-act ct-th-act" : "", t); th.setAttribute("scope", "col"); hr.appendChild(th); });
    add(head, hr);
    rows.forEach(function (c) { body.appendChild(rowOf(c)); });
    add(table, head, body);
    add(box, table);
    var total = num(S.total), pages = Math.max(1, Math.ceil(total / PAGE)), page = S.page + 1;
    var left = h("span", "ct-foot-l");
    add(left, h("span", "jr-pr-count", whole(total) + (total === 1 ? " contact" : " contacts") + (filtered() ? " match" : "")));
    add(foot, left);
    if (pages > 1) {
      var nav = h("div", "jr-pr-pager"), prev = btn("Previous", "ghost", function () { if (S.page > 0) { S.page -= 1; loadList(); } }), next = btn("Next", "ghost", function () { if (S.next) { S.page += 1; loadList(); } });
      prev.disabled = S.page <= 0; next.disabled = !S.next;
      add(nav, prev, h("span", "jr-pr-page", "Page " + whole(page) + " of " + whole(pages)), next); add(foot, nav);
    }
    say(countText(total));
  }
  function rowOf(c) {
    var tr = h("tr", ""), name = nameOf(c), type = typeOf(c);
    tr.setAttribute("data-phq-row", ""); tr.setAttribute("data-id", String(c.id));
    var who = h("td", "jr-pr-c-who"), box = h("div", "jr-pr-who"), av = h("span", "jr-pr-av jr-pr-av-" + tone(name), initials(c));
    av.setAttribute("aria-hidden", "true");
    var tx = h("span", "jr-pr-id"), nm = h("span", "jr-pr-name" + (name === "No name" ? " is-blank" : ""), name);
    add(tx, nm);
    add(box, av, tx); add(who, box);
    var mt = h("td", "jr-pr-c-stage"); mt.setAttribute("data-label", "Ranks");
    var rk = rankOf(c, type);
    add(mt, h("span", "chip " + (rk.known || (type && type !== "Members") ? "chip-ok" : "chip-neutral"), rk.label || "Contact"));
    var gt = h("td", ""); gt.setAttribute("data-label", "Groups");
    var own = groupsOf(c).filter(function (g) { return !isBuiltinRef(g); });
    if (own.length) { var chips = h("span", "ct-chips-row"); own.forEach(function (g) { chips.appendChild(h("span", "chip chip-neutral ct-chip", String(g.name))); }); add(gt, chips); } else { gt.className = "ct-none"; add(gt, h("span", "jr-pr-none", "\u2014")); }
    /* MY-TEAM-CONTACTS-COLUMNS: the full mobile as stored (the masked one only if the list is an older answer) */
    var st = h("td", "ct-c-mob tnum"); st.setAttribute("data-label", "Mobile");
    var mob = typeof c.mobile === "string" && c.mobile ? c.mobile : (typeof c.mobile_masked === "string" ? c.mobile_masked : "");
    if (mob) add(st, h("span", "tnum", mob)); else { st.className = "ct-none"; add(st, h("span", "jr-pr-none", "\u2014")); }
    var ac = h("td", "jr-pr-c-act"), box2 = h("div", "jr-acts");
    /* a row the server marks read_only (not a contact: its id has no detail, update or delete) gets no Edit or Delete, only an empty Action cell */
    if (c.read_only === true) { add(tr, who, st, mt, gt, ac); S.rowNodes[c.id] = tr; return tr; }
    var edit = h("button", "jr-act"), del = h("button", "jr-act ct-danger");
    edit.setAttribute("type", "button"); edit.setAttribute("aria-label", "Edit " + name); edit.setAttribute("title", "Edit"); edit.appendChild(icon(IC.edit, 20));
    del.setAttribute("type", "button"); del.setAttribute("aria-label", "Delete " + name); del.setAttribute("title", "Delete"); del.appendChild(icon(IC.trash, 20));
    edit.addEventListener("click", function () { startEdit(c, edit); });
    del.addEventListener("click", function () { confirmDelete(c, del); });
    function slot(btn_) { return add(h("span", "jr-act-slot"), btn_); }
    add(box2, slot(edit), slot(del)); add(ac, box2);
    add(tr, who, st, mt, gt, ac); /* MY-TEAM-MOBILE-RIGHT-OF-NAME (Coach Ed, 2026-12-04): Member, Mobile, Ranks, Groups, Action; a phone card follows the same order */
    S.rowNodes[c.id] = tr;
    return tr;
  }

  /* Main group (MAIN-GROUP-IN-EDIT, z8uq9mn888): which of the four built-in groups a Legacy person is in. The detail read carries main_group
     ({editable, choice, choice_label, group, choices | note}) or null; it is changed in the Edit contact sheet. */
  function isMain(m) { return !!(m && typeof m === "object" && typeof m.choice === "string"); }
  /* "Members", "Distributors · Director", "Executive Directors · Gold ED", "Diamond EDs" */
  function mainLine(m) {
    var group = String(m.group || ""), label = String(m.choice_label || "");
    return label && group && label !== "Member" && label !== "Diamond ED" ? group + " \u00b7 " + label : (group || label);
  }
  /* the eight choices as dropdown options, each group's heading before its options */
  function mainOptions(m) {
    var out = [];
    (m.choices || []).forEach(function (g) {
      out.push([null, String(g.group)]);
      (g.options || []).forEach(function (o) { out.push([String(o.code), String(o.label)]); });
    });
    return out;
  }
  /* Rank and Username in the Edit contact sheet (OWNER-RANK-EDIT and REFLINK-IS-USERNAME, z8uq9mq7x3; Coach Ed, 2026-12-05). main_group carries invite_id (a Legacy
     invite: the Rank control shows), member_id (a member account: the Username field shows) and the member's username. Each saves on its own button, and the
     list row follows in place. Ranks come in ladder order from main_group.choices (every choice but Member and Distributor). */
  function ladderRanks(mg) {
    var out = [];
    (mg.choices || []).forEach(function (g) { (g.options || []).forEach(function (o) { if (o.code !== "member" && o.code !== "distributor") out.push([String(o.code), String(o.label)]); }); });
    return out;
  }
  function rankInPlace(id, rank, label) {
    if (!S) return;
    (S.rows || []).forEach(function (r) {
      if (String(r.id) !== String(id)) return;
      r.rank = rank; r.rank_label = label;
      var old = S.rowNodes[r.id]; if (old && old.parentNode) { var up = rowOf(r); old.parentNode.insertBefore(up, old); old.parentNode.removeChild(old); }
    });
  }
  function rankEditor(c, mg, mainDd) {
    var ranks = ladderRanks(mg); if (!ranks.length) return null;
    var now = typeof c.rank === "string" && ranks.some(function (o) { return o[0] === c.rank; }) ? c.rank : (ranks.some(function (o) { return o[0] === mg.choice; }) ? mg.choice : "");
    var dd = dropdown("ct-rank-edit", "Rank", [["", "No rank"]].concat(ranks), now, null);
    var box = h("div", "ct-main-edit"), err = errBox(), ok = h("p", "ct-meta ct-main-note"); ok.setAttribute("role", "status");
    var save = btn("Save rank", "ghost", function () {
      showErr(err, ""); ok.textContent = "";
      busy(save, true);
      var mine = run, v = dd.sel.value;
      D.call("POST", "/sites/" + S.site + "/members/distributors/" + encodeURIComponent(mg.invite_id) + "/rank/", { rank: v }, true).then(function (res) {
        if (res.status === 401 || mine !== run || !S) return;
        busy(save, false);
        if (res.ok && res.data && typeof res.data === "object") {
          var rank = typeof res.data.rank === "string" ? res.data.rank : "", label = typeof res.data.rank_label === "string" ? res.data.rank_label : "";
          dd.sel.value = rank; dd.sync();
          if (mainDd && mg.choice !== "member") { mg.choice = rank || "distributor"; mainDd.sel.value = mg.choice; mainDd.sync(); } /* the main group follows the rank: the answer is the invite's new rank */
          c.rank = rank; c.rank_label = label;
          rankInPlace(c.id, rank, label);
          ok.textContent = "Rank saved."; say("Rank saved");
          return;
        }
        if (res.status === 404) { showErr(err, "That distributor is no longer on your list."); return; }
        showErr(err, fieldMessage(res, "rank") || msgOf(res, DOWN));
      });
    });
    add(box, h("span", "ct-label", "Rank"), dd.wrap, add(h("div", "ct-actions"), save), ok, err);
    return box;
  }
  function usernameEditor(c, mg) {
    var input = textInput("ct-username", typeof mg.username === "string" ? mg.username : "", { maxlength: "80", autocapitalize: "none", spellcheck: "false" });
    var f = field("Username", input, "Their referral link uses this username."), ok = h("p", "ct-meta ct-main-note"); ok.setAttribute("role", "status");
    var save = btn("Save username", "ghost", function () {
      bad(f, "", input); ok.textContent = "";
      var v = input.value.trim(), was = typeof mg.username === "string" ? mg.username : "";
      if (!v) { bad(f, "Enter a username.", input); input.focus(); return; }
      busy(save, true);
      var mine = run;
      D.call("POST", "/sites/" + S.site + "/members/" + encodeURIComponent(mg.member_id) + "/username/", { username: v }, true).then(function (res) {
        if (res.status === 401 || mine !== run || !S) return;
        busy(save, false);
        if (res.ok && res.data && typeof res.data.username === "string") {
          mg.username = res.data.username; input.value = res.data.username;
          ok.textContent = "Username saved." + (was && was.toLowerCase() !== res.data.username.toLowerCase() ? " Links with your old username will stop working." : ""); say("Username saved");
          return;
        }
        if (res.status === 404) { bad(f, "That member is no longer available.", input); return; }
        bad(f, fieldMessage(res, "referral_username") || fieldMessage(res, "username") || msgOf(res, DOWN), input);
      });
    });
    var box = h("div", "ct-main-edit"); add(box, f, add(h("div", "ct-actions"), save), ok);
    return box;
  }
  /* Sponsor and Diamond in the Edit contact sheet (OWNER-TRANSFER-SPONSOR-DIAMOND, z8uq9mtbrq; Coach Ed, 2026-12-13). Only for a member or Legacy person (main_group carries
     member_id or invite_id): each row shows who it is now and a house dropdown that searches the store's people as the owner types (POST contacts/upline/candidates/),
     with its own Save (POST contacts/upline/ {field, username}); "No sponsor" / "No diamond" clears it. One optional reason (200) is sent with either save. */
  var NONE = "__none";
  function uplineLine(name, user) {
    if (!user) return "None";
    return (name ? name + " " : "") + "(@" + user + ")";
  }
  function uplineOwner(mg) {
    return typeof mg.invite_id === "string" && mg.invite_id ? { invite_id: mg.invite_id } : { member_id: mg.member_id };
  }
  function candidateText(r) { return (r.name ? r.name + " " : "") + "@" + r.username + (r.rank_label ? " - " + r.rank_label : ""); }
  function uplineRow(c, mg, kind, reason, onSaved) {
    var Cap = kind === "sponsor" ? "Sponsor" : "Diamond", id = "ct-" + kind, userKey = kind + "_username", nameKey = kind + "_name";
    var up = mg.upline;
    var cur = { user: typeof up[userKey] === "string" ? up[userKey] : "", name: typeof up[nameKey] === "string" ? up[nameKey] : "" };
    var info = h("p", "ct-meta ct-upline-now"), seq = 0, timer = null, dd;
    function fill(list) {
      /* the options: No sponsor, the one now picked, then the server's matches */
      var sel = dd.sel, keep = sel.value, keepText = "", i;
      for (i = 0; i < sel.children.length; i++) if (sel.children[i].value === keep) keepText = sel.children[i].textContent;
      clear(sel);
      var seen = {};
      function opt(v, t) { if (seen[v]) return; seen[v] = 1; sel.appendChild(D.el("option", { value: v }, t)); }
      opt(NONE, "No " + kind);
      if (keep && keep !== NONE) opt(keep, keepText);
      list.forEach(function (r) { if (r && typeof r.username === "string" && r.username) opt(r.username, candidateText(r)); });
      sel.value = keep || NONE;
    }
    function search(q) {
      var mine = ++seq;
      if (timer) clearTimeout(timer);
      if (!q) { fill([]); dd.redraw(); return; }
      timer = setTimeout(function () {
        var body = uplineOwner(mg); body.field = kind; body.q = q;
        D.call("POST", "/sites/" + S.site + "/contacts/upline/candidates/", body, true).then(function (res) {
          if (mine !== seq || !S || res.status === 401) return;
          fill(res.ok && res.data && Array.isArray(res.data.results) ? res.data.results : []);
          dd.redraw();
        });
      }, 250);
    }
    var startVal = cur.user || NONE;
    dd = dropdown(id, Cap, [[NONE, "No " + kind]].concat(cur.user ? [[cur.user, uplineLine(cur.name, cur.user)]] : []), startVal, null, search);
    var err = errBox(), ok = h("p", "ct-meta ct-main-note"); ok.setAttribute("role", "status");
    function paint() { info.textContent = "Now: " + uplineLine(cur.name, cur.user); }
    paint();
    var save = btn("Save " + kind, "ghost", function () {
      showErr(err, ""); ok.textContent = "";
      var v = dd.sel.value === NONE ? "" : dd.sel.value;
      if (v === cur.user) { showErr(err, "Nothing was changed."); return; }
      var body = uplineOwner(mg); body.field = kind; body.username = v;
      var why = reason.value.trim(); if (why) body.reason = why;
      busy(save, true);
      var mine = run;
      D.call("POST", "/sites/" + S.site + "/contacts/upline/", body, true).then(function (res) {
        if (res.status === 401 || mine !== run || !S) return;
        busy(save, false);
        if (res.ok && res.data && typeof res.data === "object") {
          onSaved(res.data);
          ok.textContent = Cap + " changed."; say(Cap + " changed");
          return;
        }
        if (res.status === 404) { showErr(err, "That person is no longer available."); return; }
        showErr(err, fieldMessage(res, "username") || msgOf(res, DOWN)); /* the owner client keeps the API's message (400 invalid_request, field username) */
      });
    });
    function set(user, name) {
      cur.user = typeof user === "string" ? user : ""; cur.name = typeof name === "string" ? name : "";
      fill(cur.user ? [{ username: cur.user, name: cur.name }] : []);
      dd.sel.value = cur.user || NONE;
      for (var i = 0; i < dd.sel.children.length; i++) if (dd.sel.children[i].value === cur.user && cur.user) dd.sel.children[i].textContent = uplineLine(cur.name, cur.user);
      dd.sync(); paint();
    }
    var box = h("div", "ct-main-edit");
    add(box, h("span", "ct-label", Cap), info, dd.wrap, add(h("div", "ct-actions"), save), ok, err);
    return { box: box, set: set };
  }
  function uplineEditor(c, mg) {
    if (!mg || !((typeof mg.invite_id === "string" && mg.invite_id) || (typeof mg.member_id === "string" && mg.member_id))) return null;
    if (!mg.upline || typeof mg.upline !== "object") mg.upline = {};
    var reason = textInput("ct-upline-reason", "", { maxlength: "200", autocapitalize: "sentences" });
    var fr = field("Reason (optional)", reason, "Kept with the change in your records.");
    var rows = {};
    function saved(d) {
      mg.upline = { sponsor_username: d.sponsor_username || "", sponsor_name: d.sponsor_name || "", diamond_username: d.diamond_username || "", diamond_name: d.diamond_name || "" };
      rows.sponsor.set(mg.upline.sponsor_username, mg.upline.sponsor_name);
      rows.diamond.set(mg.upline.diamond_username, mg.upline.diamond_name);
      reason.value = "";
      resetPaging(); loadList(); /* the list row follows */
    }
    var s = rows.sponsor = uplineRow(c, mg, "sponsor", reason, saved), d = rows.diamond = uplineRow(c, mg, "diamond", reason, saved);
    var box = h("div", "ct-upline"); add(box, s.box, d.box, fr);
    return box;
  }
  /* The full mobile comes only from the detail read, and only when the owner opens this one contact to edit it. */
  function startEdit(c, opener) {
    var mine = run;
    opener.disabled = true;
    D.call("GET", base() + encodeURIComponent(c.id) + "/", null, true).then(function (res) {
      opener.disabled = false;
      if (mine !== run || !S || res.status === 401) return;
      if (res.status === 404) { say("That contact is no longer available."); resetPaging(); loadList(); return; }
      if (!res.ok) { say(msgOf(res, DOWN)); return; }
      editDialog(res.data || c, opener);
    });
  }
  /* Edit contact: a sheet over the table (the full mobile is in it, so it is read only now). */
  function editDialog(c, opener) {
    dialog("edit", opener, function (dlg, close) { editForm(dlg, close, c); });
  }
  function editForm(box, close, c) {
    var first = textInput("ct-first", c.first_name), last = textInput("ct-last", c.last_name), mobile = textInput("ct-mobile", c.mobile, { inputmode: "tel" });
    var fFirst = field("First name", first, null, true), fLast = field("Last name", last), fMobile = field("Contact number", mobile, "A Philippine mobile number. One contact per number."); phoneBox(mobile);
    var mg = c.main_group && typeof c.main_group === "object" && isMain(c.main_group) ? c.main_group : null, mainBox = null, mainDd = null;
    if (mg && mg.editable === true && Array.isArray(mg.choices)) {
      /* An unclaimed Legacy row (pending_claim true): the edit only sets the Legacy row, so say so. Absent keys = the plain field. */
      var pending = mg.pending_claim === true, mainLabel = pending ? "Main group (Legacy list)" : "Main group";
      mainDd = dropdown("ct-main", mainLabel, mainOptions(mg), mg.choice, null);
      mainBox = h("div", "ct-main-edit"); add(mainBox, h("span", "ct-label", mainLabel), mainDd.wrap);
      if (pending && typeof mg.note === "string" && mg.note) add(mainBox, h("p", "ct-meta ct-main-note", mg.note));
    } else if (mg) {
      var lc = h("span", "chip chip-neutral ct-chip", String(mg.group || mg.choice_label || "Members")); lc.setAttribute("data-locked", "main");
      mainBox = h("div", "ct-main-edit ct-locked"); add(mainBox, h("span", "ct-label", "Main group"), lc);
      if (mg.note) add(mainBox, h("p", "ct-meta ct-main-note", String(mg.note)));
    }
    var rankBox = mg && typeof mg.invite_id === "string" && mg.invite_id ? rankEditor(c, mg, mainDd) : null;
    var userBox = mg && typeof mg.member_id === "string" && mg.member_id ? usernameEditor(c, mg) : null;
    var uplineBox = uplineEditor(c, mg);
    var fs = h("fieldset", "ct-checks"), lg = h("legend", "ct-label", "Groups"), have = groupIds(c).map(String), boxes = [], locked = [];
    add(fs, lg);
    if (!S.groups.length) add(fs, h("p", "ct-meta", "No groups yet. Add one with New group."));
    S.groups.forEach(function (g, i) {
      if (builtin(g)) {
        /* a built-in group is the main group, shown once below; no checkbox, and the save body keeps it, so nothing is taken out by hand */
        if (have.indexOf(String(g.id)) >= 0) locked.push(g.id);
        return;
      }
      var id = "ct-g-" + i, row = h("div", "ct-check"), cb = D.el("input", { type: "checkbox", id: id, value: String(g.id) });
      cb.checked = have.indexOf(String(g.id)) >= 0; boxes.push(cb);
      var lab = h("label", "ct-label", String(g.name)); lab.setAttribute("for", id);
      add(row, cb, lab); fs.appendChild(row);
    });
    var gerr = errBox(), err = errBox();
    var save = btn("Save contact", "primary", null), cancel = btn("Cancel", "ghost", function () { close(true); });
    save.addEventListener("click", function () {
      showErr(err, ""); showErr(gerr, ""); [[first, fFirst], [last, fLast], [mobile, fMobile]].forEach(function (p) { bad(p[1], "", p[0]); });
      var v = { first: first.value, last: last.value, mobile: mobile.value, groups: boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }) };
      var fe = firstError(v), me = mobileError(v);
      if (fe) bad(fFirst, fe, first);
      if (me) bad(fMobile, me, mobile);
      if (fe || me) { (fe ? first : mobile).focus(); return; }
      v.groups = v.groups.map(function (id) { var g = S.groups.filter(function (x) { return String(x.id) === id; })[0]; return g ? g.id : id; }).concat(locked);
      var body = changedBody(c, v);
      if (mainDd && mainDd.sel.value && mainDd.sel.value !== mg.choice) body.main_group = mainDd.sel.value;
      if (!Object.keys(body).length) { close(true); return; }
      busy(save, true);
      var mine = run;
      D.call("PATCH", base() + encodeURIComponent(c.id) + "/", body, true).then(function (res) {
        if (res.status === 401 || mine !== run || !S) return;
        busy(save, false);
        if (res.ok) { close(false); refreshAfterChange("Contact saved."); return; }
        if (res.status === 404) { close(false); say("That contact is no longer available."); refreshAfterChange(""); return; }
        var shown = false;
        [["first_name", first, fFirst], ["last_name", last, fLast], ["mobile", mobile, fMobile]].forEach(function (p) { var t = fieldMessage(res, p[0]); if (t) { bad(p[2], t, p[1]); shown = true; } });
        var gm = fieldMessage(res, "groups"); if (gm) { showErr(gerr, gm); shown = true; }
        if (autoCode(res) === "auto_group") { showErr(gerr, msgOf(res, DOWN)); return; }
        if (codeOf(res) === "already_exists") { bad(fMobile, "That number is already a contact.", mobile); mobile.focus(); return; }
        if (!shown) showErr(err, msgOf(res, DOWN));
      });
    });
    add(box, title("Edit contact", "edit"), fFirst, fLast, fMobile, mainBox, rankBox, userBox, uplineBox, fs, gerr, err, add(h("div", "ct-actions"), save, cancel));
  }

  /* ----- add a contact (+) ----- */

  function openForm(c, opener) {
    addDialog({ site: S.site, groups: S.groups, opener: opener, done: function () { refreshAfterChange("Contact added."); } });
  }
  function confirmDelete(c, opener) {
    confirmDialog(opener, "del", "Delete this contact?", nameOf(c) + " will be removed from your contacts and every group. This cannot be undone.", "Delete contact", function (fail, close) {
      var mine = run;
      D.call("DELETE", base() + encodeURIComponent(c.id) + "/", null, true).then(function (res) {
        if (res.status === 401 || mine !== run || !S) return;
        if (res.ok || res.status === 404) { close(false); refreshAfterChange("Contact deleted."); return; }
        fail(msgOf(res, DOWN));
      });
    });
  }
  function refreshAfterChange(message) {
    if (!S) return;
    if (message) say(message);
    refreshStatus();
    var mine = run;
    resetPaging();
    loadGroups(mine, function () { if (S.tab === "list") { paintSide(); loadList(); } });
  }

  /* ----- groups (left column) ----- */

  function groupDialog(opener) {
    dialog("group", opener, function (dlg, close) {
      var input = textInput("ct-gname", "", { maxlength: "60" }), f = field("Group name", input);
      var err = errBox(), save = btn("Add group", "primary", null), cancel = btn("Cancel", "ghost", function () { close(true); });
      save.addEventListener("click", function () {
        showErr(err, ""); bad(f, "", input);
        var m = groupNameError(input.value);
        if (m) { bad(f, m, input); input.focus(); return; }
        busy(save, true);
        var mine = run;
        D.call("POST", base() + "groups/", { name: String(input.value).trim() }, true).then(function (res) {
          if (res.status === 401 || mine !== run || !S) return;
          busy(save, false);
          if (res.ok) { close(true); say("Group added."); loadGroups(mine, function () { paintSide(); }); return; }
          showErr(err, codeOf(res) === "already_exists" ? "A group with that name already exists." : (fieldMessage(res, "name") || msgOf(res, DOWN)));
        });
      });
      add(dlg, title("New group", "group"), f, err, add(h("div", "ct-actions"), save, cancel));
      input.focus();
    });
  }
  function renameDialog(g, opener) {
    dialog("rename", opener, function (dlg, close) {
      var input = textInput("ct-rename", g.name, { maxlength: "60" }), f = field("Group name", input);
      var err = errBox(), save = btn("Save name", "primary", null), cancel = btn("Cancel", "ghost", function () { close(true); });
      save.addEventListener("click", function () {
        showErr(err, ""); bad(f, "", input);
        var m = groupNameError(input.value);
        if (m) { bad(f, m, input); input.focus(); return; }
        busy(save, true);
        var mine = run;
        D.call("PATCH", base() + "groups/" + encodeURIComponent(g.id) + "/", { name: String(input.value).trim() }, true).then(function (res) {
          if (res.status === 401 || mine !== run || !S) return;
          busy(save, false);
          if (res.ok) { close(true); say("Group renamed."); loadGroups(mine, function () { paintSide(); loadList(); }); return; }
          if (res.status === 404) { close(false); loadGroups(mine, function () { paintSide(); }); return; }
          showErr(err, codeOf(res) === "already_exists" ? "A group with that name already exists." : (fieldMessage(res, "name") || msgOf(res, DOWN)));
        });
      });
      add(dlg, title("Rename group", "rename"), f, err, add(h("div", "ct-actions"), save, cancel));
      input.focus();
    });
  }
  function deleteGroup(g, opener) {
    if (builtin(g)) return;
    confirmDialog(opener, "delgroup", "Delete this group?", "The group “" + g.name + "” will be removed. Its contacts stay in your contacts.", "Delete group", function (fail, close) {
      var mine = run;
      D.call("DELETE", base() + "groups/" + encodeURIComponent(g.id) + "/", null, true).then(function (res) {
        if (res.status === 401 || mine !== run || !S) return;
        if (res.ok || res.status === 404) {
          close(false); if (S.group === String(g.id)) { S.group = ""; resetPaging(); }
          say("Group deleted."); loadGroups(mine, function () { paintSide(); loadList(); }); return;
        }
        fail(msgOf(res, DOWN));
      });
    });
  }

  /* ----- CSV upload: check, then save ----- */

  function uploadPanel(panel) {
    var U = S.upload = { text: "", group: "", checked: null, run: 0 };
    var form = h("form", "ct-card"); form.setAttribute("novalidate", "novalidate"); form.setAttribute("aria-label", "Upload contacts");
    add(form, h("h2", "ct-h2", "Upload a CSV file"), h("p", "ct-lead", "Choose a file or paste your list. Each line is first name, last name, mobile number; the first name is required. A header row is fine. Up to 1 MB. Nothing is saved until you check it and confirm."));
    /* The native picker is hidden; its label is a dash secondary button, and the chosen name sits beside it. */
    var file = D.el("input", { id: "ct-file", "class": "ct-sr ct-file", type: "file", accept: ".csv,text/csv,text/plain" });
    var fFile = field("CSV file", file); /* field() puts the input in its box; it moves into the picker below, directly before its label */
    var pick = h("div", "ct-filepick"), pickBtn = h("label", "no-btn no-btn-ghost ct-filebtn", "Choose file"), pickName = h("span", "ct-meta ct-filename", "No file chosen");
    pickBtn.setAttribute("for", "ct-file");
    var sample = D.el("a", { "class": "ct-sample", href: SAMPLE, download: "contacts-sample.csv" }, "Download sample CSV");
    add(pick, file, pickBtn, pickName, sample);
    fFile.insertBefore(pick, fFile.err);
    var area = D.el("textarea", { id: "ct-paste", "class": "ct-input ct-area", rows: "6", spellcheck: "false", placeholder: "Maria,Santos,0917 123 4567" });
    var fPaste = field("Or paste the lines here", area);
    var grp = dropdown("ct-ugroup", "Add them to this group", groupOptions("No group"), "", function (v) { U.group = v; drop(); });
    var gLab = h("p", "ct-label", "Add them to this group");
    var err = errBox(), check = btn("Check", "primary", null);
    var out = h("div", "ct-check-out"); out.setAttribute("aria-live", "polite");
    function drop() { U.checked = null; clear(out); }
    file.addEventListener("change", function () {
      showErr(fFile.err, ""); drop();
      var f = file.files && file.files[0], m = f ? fileError(f) : "";
      pickName.textContent = f && f.name ? String(f.name) : "No file chosen";
      if (m) { showErr(fFile.err, m); return; }
      if (!f) return;
      var rd = typeof f.text === "function" ? f.text() : new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = no; r.readAsText(f); });
      rd.then(function (t) { area.value = t; }, function () { showErr(fFile.err, "We could not read that file."); });
    });
    area.addEventListener("input", function () { drop(); });
    form.addEventListener("submit", function (e) { e.preventDefault(); });
    check.addEventListener("click", function () {
      showErr(err, ""); showErr(fPaste.err, "");
      var text = String(area.value || "");
      if (!text.trim()) { showErr(fPaste.err, "Choose a file or paste some lines first."); area.focus(); return; }
      if (text.length > MAX_FILE) { showErr(fPaste.err, "That is over 1 MB."); return; }
      drop(); busy(check, true);
      var mine = run, group = grp.sel.value;
      D.call("POST", base() + "upload/check/", uploadBody(text, group), true).then(function (res) {
        if (res.status === 401 || mine !== run || !S || S.upload !== U) return;
        busy(check, false);
        if (res.status === 404) { showErr(err, "That group is no longer available."); return; }
        if (!res.ok) { showErr(err, msgOf(res, DOWN)); return; }
        U.text = text; U.group = group; U.checked = checkSummary(res.data);
        drawCheck(out, U, err);
      });
    });
    add(form, fFile, fPaste, add(h("div", "ct-field"), gLab, grp.wrap), err, add(h("div", "ct-actions"), check));
    add(panel, form, out);
  }
  function drawCheck(out, U, err) {
    clear(out);
    var c = U.checked, card = h("section", "ct-card");
    var facts = h("dl", "ct-facts");
    [["New contacts", c.news], ["Already in contacts", c.already], ["Refused lines", c.refused.length]].forEach(function (p) {
      add(facts, add(h("div", "ct-fact"), h("dt", "", p[0]), h("dd", "", whole(p[1]))));
    });
    add(card, h("h2", "ct-h2", "Check result"), facts);
    if (c.refused.length) {
      add(card, h("p", "ct-meta", "These lines will not be added:"));
      var ul = h("ul", "ct-list ct-refused");
      c.refused.slice(0, SHOW_REFUSED).forEach(function (r) {
        var li = h("li", "ct-row"), main = h("div", "ct-row-main");
        add(main, h("span", "ct-name ct-mono", "Line " + String(r.line)), h("span", "ct-meta", String(r.reason == null ? "" : r.reason)));
        add(li, main); ul.appendChild(li);
      });
      add(card, ul);
      if (c.refused.length > SHOW_REFUSED) add(card, h("p", "ct-meta", "And " + whole(c.refused.length - SHOW_REFUSED) + " more."));
    }
    var gname = U.group ? groupNameOf(U.group) : "", can = c.news > 0 || (!!U.group && c.already > 0);
    var save = btn(saveLabel(c, gname), "primary", null);
    save.disabled = !can;
    var e2 = errBox();
    save.addEventListener("click", function () {
      showErr(e2, ""); busy(save, true);
      var mine = run;
      D.call("POST", base() + "upload/save/", uploadBody(U.text, U.group, c.news), true).then(function (res) {
        if (res.status === 401 || mine !== run || !S || S.upload !== U) return;
        if (res.ok) { var d = res.data || {}; doneCard(out, num(d.added != null ? d.added : d.created != null ? d.created : c.news), U.group ? num(d.existing) : 0, gname); say("Contacts added."); refreshStatus(); loadGroups(mine, null); return; }
        busy(save, false);
        if (codeOf(res) === "changed") { U.checked = null; clear(out); showErr(err, "The file or your list changed since it was checked. Check it again."); return; }
        showErr(e2, msgOf(res, DOWN));
      });
    });
    add(card, e2, add(h("div", "ct-actions"), save));
    out.appendChild(card);
  }
  function doneCard(out, n, m, gname) {
    clear(out);
    var card = h("section", "ct-card"), lead = n ? whole(n) + (n === 1 ? " contact was" : " contacts were") + " saved." : "";
    if (m) lead += (lead ? " " : "") + whole(m) + (m === 1 ? " existing contact was" : " existing contacts were") + " put in " + (gname || "the group") + ".";
    add(out, add(card, h("h2", "ct-h2", "Contacts added"), h("p", "ct-lead", lead || "0 contacts were saved."),
      btn("See your contacts", "primary", function () { switchTab("list"); })));
  }

  window.NOStoreContacts = { show: show, hide: hide,
    util: { nameOf: nameOf, queryMode: queryMode, listPath: listPath, groupsOf: groupsOf, groupIds: groupIds, fieldMessage: fieldMessage, contactBody: contactBody,
      changedBody: changedBody, mainLine: mainLine, builtin: builtin, builtinKnown: builtinKnown, ordered: ordered, autoCode: autoCode, letterOf: letterOf, sections: sections, contactError: contactError, firstError: firstError, mobileError: mobileError, groupNameError: groupNameError, fileError: fileError, uploadBody: uploadBody, checkSummary: checkSummary, countText: countText, saveLabel: saveLabel, statusOn: statusOn } };
})();
