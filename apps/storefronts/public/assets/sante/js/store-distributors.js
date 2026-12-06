/* Store-owner port (ClickUp z8uq9mpu7e, S2): the Legacy Distributor tab of Store Contacts, from apps/dash distributors.js through the owner shim (window.NOOwner).
   Mounted by js/pack-partnership.js as window.NOStoreDistributors, into the Legacy Distributor item of the Partnership menu (after Media Library; only for the account capabilities.legacy_distributor allows, ClickUp z8uq9mq99c); the calls go to /dashboard/store/api/members/distributors/... (the shim drops the site). The sample CSV is the
   page's data-dist-sample address (any element carrying it). Original header follows.
/* LEGACY-AFFILIATES-AND-AFFILIATE-SHOP (Coach Ed, 2026-12-07; AFFILIATES-BATCH-1-ANSWERS): the same screen has two pills above the filter row, "Distributors" and "Legacy Affiliates" (the list API's
   ?type=distributor|affiliate and its `tabs` totals). An affiliate is not a member: no rank (the Rank column, the Rank box and the Rank in Edit are hidden), and "Add affiliate" and Upload list work on the same
   POSTs with type "affiliate". A claimed affiliate row whose claimant already was a member or distributor says so (`already_member`). An overseas mobile (+CC...) is shown and kept as typed.
   Legacy Distributor (ClickUp z8uq9mn1t8, parent z8uq9mn1qg; rank subtask z8uq9mn6nz). A legacy TWC list: people on it claim a login without buying the pack. It is NOT the official
   distributor list. It is a module mounted into a panel of the Contacts page (the "Legacy Distributor" tab, /contacts/?tab=legacy; here its own menu item); it has no page, route, view or sidebar link of its own.
   window.NOStoreDistributors = { mount(panelEl, ctx), unmount(), available(ctx) }.
   ctx: { site, D } (D is window.NODash; both optional). The site comes from ctx.site when given; otherwise it is read the way the other dash pages do (GET /sites/ then D.siteFromQuery, i.e. ?site= or the first site).
   mount(panelEl, ctx) draws into panelEl and is safe to call again (it unmounts first). unmount() removes everything it drew and every listener and timer; safe to call at any time.
   available(ctx) -> Promise<boolean>: true only when GET /sites/{id}/members/distributors/ answers 200 (a 404 means not a Santé site, or the members switch is off).
   Reads GET /sites/{id}/members/distributors/?state=all|claimed|unclaimed&q=&page= (apps/members/api_distributors.py): this site only, 20 a page, in username order. The counts (All = Invited,
   Claimed, Not yet claimed) sit in the filter tabs, "All (N)", and are for the whole site; the filter and the search only change the rows. The mobile arrives already masked. No export. The Rank column shows the rank (rank_label, "-" if none); its chip opens the Rank dialog, which posts
   .../members/distributors/<invite_id>/rank/ (OWNER-RANK-EDIT, z8uq9mq7x3, Coach Ed 2026-12-05). "Add distributor" (POST .../members/distributors/ with username, mobile, first_name,
   last_name, type, rank, sponsor_username, diamond_username; the 400's field errors show under their boxes) and "Upload list" (one POST .../members/distributors/import/ {text}; the result shows counts
   and the refused lines, "Line N: reason"; sample file linked from the page) still take a rank: it is the imported starting rank. Sponsor and Diamond show "username - Name" when the
   list knows the name, else the username, else "-" (tracking only). API strings reach the page through textContent or D.el only. Plain ES5. NODistributors.util holds the pure helpers
   (tests/distributors.test.mjs). */
(function () {
  var D = window.NOOwner;
  var token = 0, S = null, rootEl = null;
  var STATES = [["all", "All", "invited"], ["claimed", "Claimed", "claimed"], ["unclaimed", "Not yet claimed", "unclaimed"]];
  var RANKS = [["director", "Director"], ["senior_director", "Senior Director"], ["executive_director", "Executive Director"], ["gold_ed", "Gold ED"], ["platinum_ed", "Platinum ED"], ["diamond_ed", "Diamond ED"]]; /* fallback; the API's `ranks` wins */
  var KINDS = [["distributor", "Distributors"], ["affiliate", "Legacy Affiliates"]];
  var TYPE_OPTIONS = [["distributor", "Distributor"], ["member", "Member"], ["affiliate", "Affiliate"]];
  var ICONS = { search: "M11 4a7 7 0 1 0 .01 0zM20 20l-3.5-3.5", plus: "M12 5v14M5 12h14", up: "M12 16V4M7 9l5-5 5 5M4 20h16" };

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function root() { return rootEl; }
  /* the page prints the sample file's own address (with its version) */
  function sampleHref() { var r = document.querySelector("[data-dist-sample]"); return (r && r.getAttribute("data-dist-sample")) || ""; }
  function say(text) { var l = byId("ds-live"); if (l) l.textContent = text; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }

  /* ---------- pure helpers ---------- */

  function num(v) { return typeof v === "number" && isFinite(v) && v >= 0 ? Math.floor(v) : 0; }
  function count(v) { return String(num(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function day(iso) {
    var d = new Date(iso), o = {};
    if (!iso || isNaN(d.getTime())) return "";
    try { new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric" }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; }); } catch (e) { return ""; }
    return String(o.month || "").replace(/\.$/, "") + " " + o.day + ", " + o.year;
  }
  function initials(name) {
    var w = String(name || "").trim().split(/\s+/).filter(Boolean);
    return w.length ? (w[0].charAt(0) + (w.length > 1 ? w[1].charAt(0) : "")).toUpperCase() : "?";
  }
  function tone(name) { var n = 0, t = String(name || ""); for (var i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 5; return n; }
  function dsPath(site, s) {
    var q = "?state=" + encodeURIComponent(s.state || "all") + "&page=" + (s.page || 1) + (s.q ? "&q=" + encodeURIComponent(s.q) : "") + (s.type === "affiliate" ? "&type=affiliate" : "");
    return "/sites/" + site + "/members/distributors/" + q;
  }
  /* A sponsor or diamond cell: "username - Name" when the list knows the name, else the username, else "-". */
  function person(username, name) {
    var u = typeof username === "string" ? username.trim() : "", n = typeof name === "string" ? name.trim() : "";
    return u ? (n ? u + " - " + n : u) : "-";
  }
  function icon(name, size) {
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
    if (size) { svg.setAttribute("width", String(size)); svg.setAttribute("height", String(size)); } else svg.setAttribute("class", "ds-ic"); /* a sized icon (the filter row and the head buttons) is 16px, as in My Team */
    p.setAttribute("d", ICONS[name] || ""); svg.appendChild(p);
    return svg;
  }

  /* ---------- the Rank dropdown: the house dropdown (products.js combo, scoped to this view) ---------- */

  function combo(select, label, onPick) {
    var wrap = h("div", "ds-combo"), box = h("div", "ds-combo-box"), panel = h("div", "ds-combo-panel"), rows = [], active = -1;
    var input = D.el("input", { "class": "ds-combo-input", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-label": label, "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": select.id + "-list" });
    panel.setAttribute("id", select.id + "-list"); panel.setAttribute("role", "listbox");
    select.parentNode.insertBefore(wrap, select);
    select.classList.add("ds-combo-native"); select.setAttribute("tabindex", "-1"); select.setAttribute("aria-hidden", "true");
    add(wrap, select); add(box, input, h("span", "ds-combo-caret")); add(wrap, box, panel);
    function opts() { return Array.prototype.slice.call(select.children); }
    function chosen() {
      /* the empty option ("No rank") is only a placeholder: the box stays empty and shows that text greyed, so there is nothing to delete before choosing */
      var all = opts(), t = "";
      for (var i = 0; i < all.length; i++) if (all[i].value === select.value) { t = all[i].value === "" ? "" : all[i].textContent; break; }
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
        if (q && op.textContent.toLowerCase().indexOf(q) < 0) return;
        var on = op.value === select.value;
        var row = h("div", "ds-combo-opt" + (on ? " is-selected" : ""), op.textContent);
        row.setAttribute("id", select.id + "-opt-" + rows.length); row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(on));
        row.addEventListener("click", function () { select.value = op.value; input.value = chosen(); shut(); input.focus(); if (onPick) onPick(op.value); });
        rows.push(row); panel.appendChild(row);
      });
      if (!rows.length) panel.appendChild(h("div", "ds-combo-opt is-disabled", "No matches"));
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
    var openedAt = 0;
    function onScroll(e) { if (Date.now() - openedAt < 400) return; /* focusing the box can scroll a dialog; that must not close the list */ if (!panel.contains || !panel.contains(e.target)) shut(); }
    function onDoc(e) { if (!wrap.contains || !wrap.contains(e.target)) shut(); }
    function show() {
      if (isOpen() || select.disabled) return;
      wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true"); openedAt = Date.now();
      draw(""); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.value = chosen(); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    box.addEventListener("click", function () { show(); input.focus(); });
    input.addEventListener("input", function () { show(); draw(input.value.trim().toLowerCase()); });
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
    if (select.firstChild && select.firstChild.value === "") input.setAttribute("placeholder", select.firstChild.textContent);
    input.value = chosen();
    return { sync: function () { input.value = chosen(); }, busy: function (on) { select.disabled = !!on; wrap.classList.toggle("is-busy", !!on); input.disabled = !!on; input.setAttribute("aria-busy", String(!!on)); } };
  }
  function rankList(d) {
    var list = d && Array.isArray(d.ranks) ? d.ranks.filter(function (x) { return x && typeof x.code === "string" && typeof x.label === "string"; }).map(function (x) { return [x.code, x.label]; }) : [];
    return list.length ? list : RANKS;
  }
  function rankLabel(r, list) {
    if (typeof r.rank_label === "string" && r.rank_label) return r.rank_label;
    for (var i = 0; i < list.length; i++) if (list[i][0] === r.rank) return list[i][1];
    return "";
  }
  /* ---------- Add one / Upload a list: dialogs (a bottom sheet on phones) ---------- */

  var DLG = null;
  /* A confirmation is the shared Santé toast (js/sante-toast.js), a card at the top right. */
  function flash(text, kind) { if (text && window.NOToast) window.NOToast(text, "", kind); }
  function lock(on) { var de = document.documentElement; if (de && de.classList) de.classList[on ? "add" : "remove"]("ds-lock"); }
  function closeDialog(refocus) {
    var d = DLG; if (!d) return;
    DLG = null; document.removeEventListener("keydown", d.key, true);
    if (d.back.parentNode) d.back.parentNode.removeChild(d.back);
    lock(false);
    if (refocus !== false && d.opener && d.opener.focus) d.opener.focus();
  }
  function openDialog(title, opener) {
    closeDialog(false);
    var back = h("div", "ds-dlg-back"), dlg = h("div", "ds-dlg"), head = h("div", "ds-dlg-head"), t = h("h2", "ds-dlg-title", title), x = h("button", "ds-dlg-x", "×"), body = h("div", "ds-dlg-body");
    t.setAttribute("id", "ds-dlg-title"); dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "ds-dlg-title");
    x.setAttribute("type", "button"); x.setAttribute("aria-label", "Close");
    x.addEventListener("click", function () { closeDialog(true); });
    back.addEventListener("mousedown", function (e) { if (e.target === back) closeDialog(true); });
    add(head, t, x); add(dlg, head, body); add(back, dlg); add(root(), back);
    lock(true);
    function key(e) {
      if (e.key === "Escape") { if (dlg.querySelector && dlg.querySelector(".ds-combo.is-open")) return; e.preventDefault(); closeDialog(true); return; }
      if (e.key !== "Tab" || !dlg.querySelectorAll) return;
      var f = Array.prototype.filter.call(dlg.querySelectorAll("button, input, a[href], textarea"), function (n) { return !n.disabled && n.getAttribute("tabindex") !== "-1" && !n.hidden; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", key, true);
    DLG = { back: back, opener: opener, key: key };
    return { body: body, dlg: dlg };
  }
  function labelled(id, text, input, hint) {
    var wrap = h("div", "ds-fld"), lab = D.el("label", { "for": id, "class": "ds-lab" }, text), err = h("p", "ds-ferr");
    err.setAttribute("id", id + "-err"); err.setAttribute("role", "alert");
    add(wrap, lab, input, hint ? h("p", "ds-fhint", hint) : null, err);
    return { wrap: wrap, input: input, err: err };
  }
  function showErr(f, text) {
    f.err.textContent = text || "";
    if (text) { f.input.setAttribute("aria-invalid", "true"); f.input.setAttribute("aria-describedby", f.err.id); } else { f.input.removeAttribute("aria-invalid"); f.input.removeAttribute("aria-describedby"); }
  }
  function textBox(id, opts) {
    var a = { id: id, type: opts.type || "text", "class": "ds-input", autocomplete: "off", maxlength: String(opts.max || 80) };
    if (opts.mode) a.inputmode = opts.mode;
    if (opts.ph) a.placeholder = opts.ph;
    return D.el("input", a);
  }
  function selectOf(id, options, value) {
    var sel = D.el("select", { id: id, "class": "ds-combo-select" });
    options.forEach(function (o) { sel.appendChild(D.el("option", { value: o[0] }, o[1])); });
    sel.value = value; return sel;
  }

  /* The house +63 mobile box of Add shipping details around the Mobile number input (phone-box.js: 9XX XXX XXXX as typed, ten digits, a pasted +63 / 63 / 0 dropped; sent as 0 + the ten digits). Without that script the plain input stays. */
  function phoneBox(input) {
    if (!window.NOPhone || !input.parentNode) return;
    var box = h("div", "po-phone");
    input.parentNode.insertBefore(box, input);
    add(box, h("span", "po-phone-prefix", "+63"), input);
    window.NOPhone.bind(input);
  }
  /* An overseas number (+CC..., not +63) is kept as typed in E.164 form; a Philippine one goes through the +63 box as before. */
  function overseas(v) { var t = String(v || "").trim(); return t.charAt(0) === "+" && !/^\+\s*63/.test(t); }
  function mobileBody(raw) { return overseas(raw) ? "+" + String(raw).replace(/\D/g, "") : (window.NOPhone ? window.NOPhone.body(raw) : String(raw || "").trim()); }
  /* The Add dialog's words follow the chosen Type: Distributor, Member or Affiliate. */
  function kindWord(t) { return t === "affiliate" ? "affiliate" : t === "member" ? "member" : "distributor"; }
  function addDialog(opener) {
    if (!S || !S.site) return;
    var site = S.site, list = rankList(S.data), affTab = S.type === "affiliate", view = openDialog(affTab ? "Add affiliate" : "Add distributor", opener), body = view.body;
    var form = h("form", "ds-form"); form.setAttribute("novalidate", "novalidate");
    add(body, h("p", "ds-dlg-lead", "Add one person to your list. Their username and mobile number are what they type to claim their account."));
    var f = {
      username: labelled("ds-add-username", "Username", textBox("ds-add-username", { max: 80 })),
      mobile: labelled("ds-add-mobile", "Mobile number", textBox("ds-add-mobile", { type: "tel", mode: "tel", max: 20, ph: "09XX XXX XXXX or +CC number" }), "Philippine: 09... Overseas: + and the country code, kept as typed."),
      first_name: labelled("ds-add-first", "First name", textBox("ds-add-first", { max: 60 })),
      last_name: labelled("ds-add-last", "Last name", textBox("ds-add-last", { max: 60 }))
    };
    /* no +63 box here: the backend takes a Philippine or an overseas (+CC) number for every type, so the box stays plain and mobileBody() reads it */
    var typeSel = selectOf("ds-add-type", TYPE_OPTIONS, affTab ? "affiliate" : "distributor");
    var rankSel = selectOf("ds-add-rank", [["", "No rank"]].concat(list), "");
    var typeBox = labelled("ds-add-type-in", "Type", h("div", "ds-rank")), rankBox = labelled("ds-add-rank-in", "Rank", h("div", "ds-rank"));
    typeBox.input.appendChild(typeSel); rankBox.input.appendChild(rankSel);
    f.sponsor_username = labelled("ds-add-sponsor", "Sponsor username", textBox("ds-add-sponsor", { max: 80 }), "Optional. The username of the person who sponsored them.");
    f.diamond_username = labelled("ds-add-diamond", "Diamond username", textBox("ds-add-diamond", { max: 80 }), "Optional. The username of their assigned Diamond.");
    var general = h("p", "ds-ferr"); general.setAttribute("role", "alert");
    var save = h("button", "no-btn no-btn-primary", "Add " + kindWord(affTab ? "affiliate" : "distributor")), cancel = h("button", "no-btn no-btn-ghost", "Cancel");
    save.setAttribute("type", "submit"); cancel.setAttribute("type", "button");
    cancel.addEventListener("click", function () { closeDialog(true); });
    add(form, f.username.wrap, f.mobile.wrap, add(h("div", "ds-two"), f.first_name.wrap, f.last_name.wrap), add(h("div", "ds-two"), typeBox.wrap, rankBox.wrap), f.sponsor_username.wrap, f.diamond_username.wrap, general, add(h("div", "ds-dlg-actions"), save, cancel));
    add(body, form);
    var ttl = byId("ds-dlg-title");
    function rankOn() {
      rankBox.wrap.hidden = typeSel.value === "affiliate"; /* an affiliate has no rank */
      save.textContent = "Add " + kindWord(typeSel.value); if (ttl) ttl.textContent = "Add " + kindWord(typeSel.value);
    }
    combo(typeSel, "Type", rankOn); combo(rankSel, "Rank", null); rankOn();
    var mine = token;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (save.disabled) return;
      var payload = { username: f.username.input.value.trim(), mobile: mobileBody(f.mobile.input.value), first_name: f.first_name.input.value.trim(), last_name: f.last_name.input.value.trim(),
        type: typeSel.value, rank: typeSel.value === "affiliate" ? "" : rankSel.value, sponsor_username: f.sponsor_username.input.value.trim(), diamond_username: f.diamond_username.input.value.trim() };
      Object.keys(f).forEach(function (k) { showErr(f[k], ""); }); general.textContent = "";
      save.disabled = true; save.textContent = "Adding…";
      D.call("POST", "/sites/" + site + "/members/distributors/", payload, true).then(function (res) {
        if (mine !== token || res.status === 401 || !DLG) return;
        save.disabled = false; save.textContent = "Add " + kindWord(typeSel.value);
        if (res.ok) { closeDialog(true); flash("Added"); say(kindWord(typeSel.value).charAt(0).toUpperCase() + kindWord(typeSel.value).slice(1) + " added"); if (S) { S.page = 1; read(); } return; }
        var fields = res.data && res.data.fields || {}, shown = false, first = null;
        Object.keys(fields).forEach(function (k) {
          var key = k === "type" ? null : k;
          if (key && f[key] && typeof fields[k] === "string") { showErr(f[key], fields[k]); shown = true; first = first || f[key]; }
          else if (k === "type" && typeof fields[k] === "string") { showErr(typeBox, fields[k]); shown = true; }
          else if (k === "rank" && typeof fields[k] === "string") { showErr(rankBox, fields[k]); shown = true; }
        });
        if (!shown) general.textContent = msgOf(res, "We could not add this " + kindWord(typeSel.value) + ". Please try again.");
        else if (first) first.input.focus();
        say(shown ? "Please check the highlighted boxes" : "The " + kindWord(typeSel.value) + " was not added");
      });
    });
    f.username.input.focus();
  }

  function uploadDialog(opener) {
    if (!S || !S.site) return;
    var site = S.site, view = openDialog("Upload list", opener), body = view.body, text = "", mine = token;
    add(body, h("p", "ds-dlg-lead", "Upload a CSV file with one distributor on each line: username, mobile, first name, last name, type (Member, Distributor or Affiliate; an affiliate has no rank; an overseas mobile starts with + and the country code), rank, sponsor username and diamond username. The first line is a header row. Up to 1 MB. A username already in your list is updated, not doubled; a mobile already used by someone else is refused. Someone who has already claimed is left as they are."));
    var file = D.el("input", { id: "ds-file", "class": "ds-sr", type: "file", accept: ".csv,text/csv,text/plain" });
    var pick = h("div", "ds-filepick"), pickBtn = h("label", "no-btn no-btn-ghost ds-filebtn", "Choose file"), pickName = h("span", "ds-meta ds-filename", "No file chosen");
    pickBtn.setAttribute("for", "ds-file");
    var sample = D.el("a", { "class": "ds-sample", href: sampleHref(), download: "distributors-sample.csv" }, "Download sample CSV");
    var ferr = h("p", "ds-ferr"); ferr.setAttribute("role", "alert");
    add(pick, file, pickBtn, pickName); add(body, pick, add(h("p", "ds-sample-row"), sample), ferr);
    var out = h("div", "ds-result"); out.setAttribute("aria-live", "polite");
    var go = h("button", "no-btn no-btn-primary", "Upload"), close = h("button", "no-btn no-btn-ghost", "Cancel");
    go.setAttribute("type", "button"); close.setAttribute("type", "button"); go.disabled = true;
    close.addEventListener("click", function () { closeDialog(true); });
    add(body, out, add(h("div", "ds-dlg-actions"), go, close));
    file.addEventListener("change", function () {
      ferr.textContent = ""; clear(out); text = ""; go.disabled = true;
      var fl = file.files && file.files[0];
      pickName.textContent = fl && fl.name ? String(fl.name) : "No file chosen";
      if (!fl) return;
      if (fl.size > 1048576) { ferr.textContent = "That file is over 1 MB."; return; }
      var rd = typeof fl.text === "function" ? fl.text() : new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result)); }; r.onerror = no; r.readAsText(fl); });
      rd.then(function (t) { text = String(t); go.disabled = !text.trim(); if (!text.trim()) ferr.textContent = "That file is empty."; }, function () { ferr.textContent = "We could not read that file."; });
    });
    go.addEventListener("click", function () {
      if (go.disabled || !text) return;
      go.disabled = true; go.textContent = "Uploading…"; ferr.textContent = "";
      D.call("POST", "/sites/" + site + "/members/distributors/import/", { text: text }, true).then(function (res) {
        if (mine !== token || res.status === 401 || !DLG) return;
        go.textContent = "Upload";
        if (!res.ok) { go.disabled = false; ferr.textContent = msgOf(res, "We could not upload the file. Please try again."); return; }
        showResult(out, res.data || {}); go.hidden = true; close.textContent = "Done"; close.focus();
        say("List uploaded"); if (S) { S.page = 1; read(); }
      });
    });
  }
  function showResult(out, d) {
    clear(out);
    var c = d.counts || {}, facts = h("dl", "ds-facts"), refused = Array.isArray(d.refused) ? d.refused : [];
    [["New", c.new], ["Updated", c.updated], ["Unchanged", c.unchanged], ["Refused", c.refused]].forEach(function (p) {
      add(facts, add(h("div", "ds-fact"), h("dt", "", p[0]), h("dd", "", count(p[1]))));
    });
    add(out, h("h3", "ds-dlg-h3", "Upload result"), facts);
    if (refused.length) {
      add(out, h("p", "ds-meta", "These lines were not added:"));
      var ul = h("ul", "ds-refused");
      refused.slice(0, 200).forEach(function (r) { add(ul, h("li", "", "Line " + String(r && r.line) + ": " + String(r && r.reason == null ? "" : r && r.reason))); });
      add(out, ul);
      if (num(c.refused) > refused.length) add(out, h("p", "ds-meta", "And " + count(num(c.refused) - refused.length) + " more."));
    }
  }

  /* ---------- load ---------- */

  function siteOf(ctx, then) {
    if (ctx && typeof ctx.site === "string" && ctx.site) { then(ctx.site, null); return; }
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (res.status === 401) return;
      if (!res.ok) { then(null, res); return; }
      var sites = D.sitesOf(res);
      then(sites.length ? D.siteFromQuery(sites.map(function (s) { return s.id; })) : null, null);
    });
  }
  function start(ctx) {
    var mine = ++token, r = clear(root()); dropHeadActs();
    S = { site: null, type: "distributor", state: "all", q: "", page: 1, data: null, status: "loading", req: 0, timer: null };
    r.setAttribute("aria-busy", "true");
    add(r, h("p", "ds-meta", "Loading…"));
    siteOf(ctx, function (site, bad) {
      if (mine !== token || !S) return;
      if (bad) { failed(msgOf(bad, "")); return; }
      S.site = site;
      if (!S.site) { unavailable(); return; }
      var r2 = clear(root()); r2.removeAttribute("aria-busy");
      add(r2, card()); read();
    });
  }
  function mount(panelEl, ctx) {
    unmount();
    if (!panelEl) return;
    rootEl = h("div", "ds-root"); rootEl.setAttribute("id", "ds-root");
    var live = h("div", "bl-sr"); live.setAttribute("id", "ds-live"); live.setAttribute("aria-live", "polite");
    add(panelEl, rootEl, live);
    start(ctx);
  }
  function unmount() {
    closeDialog(false); token++; dropHeadActs();
    if (S && S.timer) clearTimeout(S.timer);
    S = null;
    var live = byId("ds-live");
    [rootEl, live].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    rootEl = null;
  }
  /* true only when the list answers 200 for this site (404: not a Santé site, or the members switch is off). */
  function available(ctx) {
    return new Promise(function (resolve) {
      siteOf(ctx, function (site) {
        if (!site) { resolve(false); return; }
        D.call("GET", dsPath(site, { state: "all", page: 1, q: "" }), null, true).then(function (r) { resolve(!!r.ok); }, function () { resolve(false); });
      });
    });
  }

  function plain(title, text, retry) {
    var r = root(); if (!r) return; dropHeadActs(); clear(r); r.removeAttribute("aria-busy");
    var c = h("section", "ds-card ds-note-card"), t = h("h2", "ds-h2", title);
    add(c, t, text ? h("p", "ds-lead", text) : null);
    if (retry) { var b = h("button", "no-btn no-btn-ghost", "Try again"); b.setAttribute("type", "button"); b.addEventListener("click", function () { start(); }); add(c, b); }
    add(r, c); say(title);
  }
  function unavailable() { plain("Legacy Distributor is not available yet", "It shows for Santé stores once the member accounts are on. There is nothing to set up here for now."); }
  function failed(m) { plain("We could not load the legacy distributors", m || "Please check your connection and try again.", true); }

  /* ---------- the card ---------- */

  /* Legacy Distributor wears the My Team layout (HEADER-FILTER-UNIFORM, Coach Ed, 2026-12-06): no inner card. The title and one-line description are the card head of the Partnership frame;
     Add distributor and Upload list sit in that head like New group / Upload CSV / Add contact; the search and the All | Claimed | Not yet claimed pills are one filter row under it. */
  var headActs = null;
  function dropHeadActs() { if (headActs && headActs.parentNode) headActs.parentNode.removeChild(headActs); headActs = null; }
  function headBtn(label, kind, iconName, fn) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost"));
    b.setAttribute("type", "button"); b.setAttribute("aria-label", label); b.setAttribute("title", label);
    add(b, icon(iconName, 16), h("span", "ct-bl", label)); /* the label sits in its own span so a phone can show the icon alone */
    b.addEventListener("click", function () { fn(b); });
    return b;
  }
  /* Add and Upload sit in the card head; the Add button follows the tab ("Add distributor" / "Add affiliate"). */
  function fillActs(acts) {
    clear(acts);
    var aff = S && S.type === "affiliate";
    add(acts, headBtn("Upload list", "ghost", "up", function (b) { uploadDialog(b); }), aff ? headBtn("Add affiliate", "primary", "plus", function (b) { addDialog(b); }) : headBtn("Add distributor", "primary", "plus", function (b) { addDialog(b); }));
  }
  function drawKinds() {
    var box = byId("ds-kinds"); if (!box || !S) return;
    var t = S.data && S.data.tabs || null;
    clear(box);
    KINDS.forEach(function (k) {
      var on = S.type === k[0], b = h("button", "ct-seg-b" + (on ? " is-on" : ""));
      b.setAttribute("type", "button"); b.setAttribute("aria-pressed", String(on));
      add(b, h("span", "ct-chip-name", k[1]));
      if (t) add(b, h("span", "ct-chip-n tnum", count(t[k[0]])));
      b.addEventListener("click", function () {
        if (!S || S.type === k[0]) return;
        S.type = k[0]; S.state = "all"; S.page = 1; S.data = null; S.q = ""; var qi = byId("ds-q"); if (qi) qi.value = "";
        fillActs(byId("ds-actions")); drawKinds(); drawChips(); read();
      });
      add(box, b);
    });
  }
  function card() {
    dropHeadActs();
    var jr = h("div", "jr-root ds-jr"), c = h("section", "jr-card jr-pr-card"), main = h("div", "jr-pr-main");
    c.setAttribute("aria-label", "Legacy Distributor");
    var search = h("label", "ct-qpill ct-search"), lab = D.el("span", { "class": "ds-sr" }, "Search members\u2026");
    var inp = D.el("input", { id: "ds-q", type: "search", "class": "ct-qinput", placeholder: "Search members\u2026", autocomplete: "off", maxlength: "120" });
    inp.addEventListener("input", function () {
      if (!S) return;
      if (S.timer) clearTimeout(S.timer);
      S.timer = setTimeout(function () { if (!S) return; S.timer = null; var v = inp.value.trim(); if (v !== S.q) { S.q = v; S.page = 1; read(); } }, 300);
    });
    add(search, icon("search", 16), lab, inp);
    var seg = h("div", "ct-seg"); seg.setAttribute("id", "ds-chips"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Filter distributors");
    var bar = h("div", "ct-bar ct-bar-fixed"); add(bar, search, seg);
    var body = h("div", "ds-body"); body.setAttribute("id", "ds-body");
    var acts = h("div", "ct-acts ct-acts-head"); acts.setAttribute("id", "ds-actions");
    fillActs(acts);
    var rt = root(), card = rt && rt.closest ? rt.closest(".phq-card") : null, head = card && card.querySelector ? card.querySelector(".fn-head") : null;
    if (head) { head.appendChild(acts); headActs = acts; } else add(main, acts);
    var kinds = h("div", "ct-seg ds-kinds"); kinds.setAttribute("id", "ds-kinds"); kinds.setAttribute("role", "group"); kinds.setAttribute("aria-label", "Distributors or legacy affiliates");
    add(main, kinds, bar, body); add(c, main); add(jr, c);
    drawKinds(); drawChips(); drawBody();
    return jr;
  }
  function read() {
    var mine = token, s = S, req = ++s.req;
    s.status = "loading"; drawBody();
    D.call("GET", dsPath(s.site, s), null, true).then(function (res) {
      if (mine !== token || !S || req !== s.req || res.status === 401) return;
      if (res.status === 404) { unavailable(); return; }
      if (!res.ok) { s.status = "error"; s.err = msgOf(res, ""); drawBody(); return; }
      s.data = res.data || {}; s.status = "ok";
      if (typeof s.data.page === "number" && s.data.page !== s.page) s.page = s.data.page;
      drawKinds(); drawChips(); drawBody(); say("Distributors updated");
    });
  }
  function drawChips() {
    var box = byId("ds-chips"); if (!box || !S) return;
    var c = S.data && S.data.counts || null; /* the whole-site counts ride in the pills: All (Invited), Claimed, Not yet claimed */
    clear(box);
    STATES.forEach(function (st) {
      var on = S.state === st[0], b = h("button", "ct-seg-b" + (on ? " is-on" : ""));
      b.setAttribute("type", "button"); b.setAttribute("aria-pressed", String(on));
      add(b, h("span", "ct-chip-name", st[1]));
      if (c) add(b, h("span", "ct-chip-n tnum", count(c[st[2]])));
      b.addEventListener("click", function () { if (!S || S.state === st[0]) return; S.state = st[0]; S.page = 1; drawChips(); read(); });
      add(box, b);
    });
  }
  /* The Edit drawer of a row (LEGACY-DIST-TABLE-REWORK, z8uq9mqbt3; Coach Ed 2026-12-06): the Add form's fields, prefilled from the row, on every row. Save posts members/distributors/<invite_id>/edit/ with only the
     changed fields; the row follows the 200. A changed username cascades to other rows' sponsor and Diamond, so the list is read again. On a CLAIMED row the username stays editable (it also changes the
     referral links) and the mobile number is read-only (the member changes it in their own Account; LEGACY-DIST-CLAIMED-FIELDS). */
  function splitName(name) {
    var t = String(name || "").trim().replace(/\s+/g, " "), i = t.indexOf(" ");
    return i < 0 ? [t, ""] : [t.slice(0, i), t.slice(i + 1)];
  }
  function fieldMsg(v) { return typeof v === "string" ? v : (Array.isArray(v) && typeof v[0] === "string" ? v[0] : ""); }
  function editDialog(r, list, opener, aff, done) {
    if (!S || !S.site || typeof r.invite_id !== "string") return;
    var site = S.site, view = openDialog(aff ? "Edit affiliate" : "Edit distributor", opener), body = view.body, mine = token, nm = splitName(r.name), claimed = !!r.claimed_at;
    var form = h("form", "ds-form"); form.setAttribute("novalidate", "novalidate");
    add(body, h("p", "ds-dlg-lead", "Change the details of " + (r.username || "this distributor") + (r.name ? " (" + r.name + ")" : "") + "."));
    var f = {
      username: labelled("ds-edit-username", "Username", textBox("ds-edit-username", { max: 80 }), claimed ? "Changing it also changes their referral links; their old links stop working." : ""),
      mobile: labelled("ds-edit-mobile", "Mobile number", textBox("ds-edit-mobile", { type: "tel", mode: "tel", max: 20, ph: "9XX XXX XXXX" }), claimed ? "The member changes this number in their own Account." : ""),
      first_name: labelled("ds-edit-first", "First name", textBox("ds-edit-first", { max: 60 })),
      last_name: labelled("ds-edit-last", "Last name", textBox("ds-edit-last", { max: 60 }))
    };
    var start = {
      username: typeof r.username === "string" ? r.username : "", first_name: nm[0], last_name: nm[1], rank: typeof r.rank === "string" ? r.rank : "",
      sponsor_username: typeof r.sponsor_username === "string" ? r.sponsor_username : "", diamond_username: typeof r.diamond_username === "string" ? r.diamond_username : ""
    };
    var fullMobile = typeof r.mobile === "string" ? r.mobile : "";
    f.username.input.value = start.username; f.first_name.input.value = start.first_name; f.last_name.input.value = start.last_name; f.mobile.input.value = fullMobile;
    var abroad = overseas(fullMobile); /* an overseas number has no +63 box: it stays a plain box, as typed with its country code */
    if (!abroad) phoneBox(f.mobile.input); /* binds the +63 box and formats the prefilled number */
    var startMobile = mobileBody(fullMobile);
    if (claimed) f.mobile.input.disabled = true;
    var rankSel = selectOf("ds-edit-rank", [["", "Distributor"]].concat(list), start.rank), rankBox = labelled("ds-edit-rank-in", "Rank", h("div", "ds-rank"));
    rankBox.input.appendChild(rankSel);
    f.rank = rankBox;
    /* Type: an unclaimed row can still change kind; a claimed row keeps the type it has. An affiliate has no rank. */
    var curType = aff ? "affiliate" : TYPE_OPTIONS.filter(function (o) { return o[0] === r.membership_type; }).length ? r.membership_type : "distributor";
    var typeSel = null, typeBox = null;
    if (!claimed) {
      typeSel = selectOf("ds-edit-type", TYPE_OPTIONS, curType);
      typeBox = labelled("ds-edit-type-in", "Type", h("div", "ds-rank")); typeBox.input.appendChild(typeSel); f.type = typeBox;
    }
    function rankOn() { rankBox.wrap.hidden = typeSel ? typeSel.value === "affiliate" : aff; }
    f.sponsor_username = labelled("ds-edit-sponsor", "Sponsor username", textBox("ds-edit-sponsor", { max: 80 }), "Optional. The username of the person who sponsored them.");
    f.diamond_username = labelled("ds-edit-diamond", "Diamond username", textBox("ds-edit-diamond", { max: 80 }), "Optional. The username of their assigned Diamond.");
    f.sponsor_username.input.value = start.sponsor_username; f.diamond_username.input.value = start.diamond_username;
    var general = h("p", "ds-ferr"); general.setAttribute("role", "alert");
    var save = h("button", "no-btn no-btn-primary", "Save changes"), cancel = h("button", "no-btn no-btn-ghost", "Cancel");
    save.setAttribute("type", "submit"); cancel.setAttribute("type", "button");
    cancel.addEventListener("click", function () { closeDialog(true); });
    add(form, f.username.wrap, add(h("div", "ds-two"), f.first_name.wrap, f.last_name.wrap), f.mobile.wrap, typeBox ? typeBox.wrap : null, rankBox.wrap, f.sponsor_username.wrap, f.diamond_username.wrap, general, add(h("div", "ds-dlg-actions"), save, cancel));
    add(body, form);
    if (typeSel) combo(typeSel, "Type", rankOn);
    combo(rankSel, "Rank", null); rankOn();
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (save.disabled) return;
      var payload = {}, n = 0;
      ["username", "first_name", "last_name", "sponsor_username", "diamond_username"].forEach(function (k) { var v = f[k].input.value.trim(); if (v !== start[k]) { payload[k] = v; n++; } });
      if (("first_name" in payload) !== ("last_name" in payload)) { payload.first_name = f.first_name.input.value.trim(); payload.last_name = f.last_name.input.value.trim(); n = Object.keys(payload).length; } /* the backend treats the names as a pair: a part not sent counts as empty */
      var nowAff = typeSel ? typeSel.value === "affiliate" : aff;
      if (typeSel && typeSel.value !== (curType)) { payload.type = typeSel.value; n++; }
      if (nowAff) { if (start.rank) { payload.rank = ""; n++; } } /* an affiliate has no rank: a leftover one is cleared */
      else if (rankSel.value !== start.rank) { payload.rank = rankSel.value; n++; }
      if (!claimed) { var m = mobileBody(f.mobile.input.value); if (m !== startMobile) { payload.mobile = m; n++; } }
      Object.keys(f).forEach(function (k) { showErr(f[k], ""); }); general.textContent = "";
      if (!n) { closeDialog(true); return; } /* nothing changed: nothing to send */
      save.disabled = true; save.textContent = "Saving…";
      D.call("POST", "/sites/" + site + "/members/distributors/" + encodeURIComponent(r.invite_id) + "/edit/", payload, true).then(function (res) {
        if (mine !== token || res.status === 401 || !DLG) return;
        save.disabled = false; save.textContent = "Save changes";
        if (res.ok && res.data && typeof res.data === "object") { closeDialog(true); done(res.data, typeof payload.username !== "undefined"); flash("Distributor saved"); say("Distributor saved"); return; }
        if (res.status === 404) { closeDialog(false); flash("That distributor is no longer on your list", "error"); if (S) read(); return; }
        var fields = res.data && res.data.fields || {}, shown = false, first = null;
        Object.keys(fields).forEach(function (k) {
          var m2 = fieldMsg(fields[k]);
          if (f[k] && m2) { showErr(f[k], m2); shown = true; first = first || f[k]; }
        });
        if (!shown) general.textContent = msgOf(res, "We could not save this distributor. Please try again.");
        else if (first && first.input.focus) first.input.focus();
        say(shown ? "Please check the highlighted boxes" : "The distributor was not saved");
      });
    });
    /* nothing is selected on open: focus goes to the first box with the caret at the end, the text unselected */
    f.username.input.focus();
    try { var L = f.username.input.value.length; f.username.input.setSelectionRange(L, L); } catch { /* not a text box here */ }
  }
  function row(r, list, aff) {
    var tr = h("tr"), name = typeof r.name === "string" ? r.name.trim() : "", user = typeof r.username === "string" ? r.username : "", claimed = !!r.claimed_at;
    var who = h("div", "ds-who"), av = h("span", "ds-av ds-av-" + tone(user), initials(name || user)); av.setAttribute("aria-hidden", "true");
    var id = h("span", "ds-id");
    add(id, h("span", "ds-name" + (name ? "" : " is-blank"), name || "No name"), h("span", "ds-user", user)); /* the name in bold on top, the username muted below */
    add(who, av, id);
    var st = h("span", "ds-statuscell");
    add(st, claimed ? h("span", "chip chip-ok", "Claimed") : h("span", "chip chip-neutral", "Not yet claimed"), claimed ? h("span", "ds-when-inline", day(r.claimed_at)) : null, aff && r.already_member ? h("span", "ds-none", "Already a member") : null); /* on a desktop the date sits under the chip; the phone card has its own "Claimed on" line */
    var when = claimed ? h("span", "", day(r.claimed_at)) : h("span", "ds-none", "–");
    var lab = aff ? "" : rankLabel(r, list) || "Distributor"; /* no rank is a plain Distributor; an affiliate has none */
    var sp = person(r.sponsor_username, r.sponsor_name), di = person(r.diamond_username, r.diamond_name);
    var sd = h("div", "ds-sd");
    add(sd, add(h("div", "ds-sd-line" + (sp === "-" ? " ds-none" : "")), D.el("span", { "class": "ds-sr" }, "Sponsor: "), document.createTextNode(sp)), add(h("div", "ds-sd-line" + (di === "-" ? " ds-none" : "")), D.el("span", { "class": "ds-sr" }, "Diamond: "), document.createTextNode(di)));
    var act = null;
    if (typeof r.invite_id === "string" && r.invite_id) {
      act = h("button", "ds-rank-btn ds-edit-btn"); act.setAttribute("type", "button"); act.setAttribute("aria-label", "Edit " + user);
      add(act, h("span", "ds-rank-edit", "Edit"));
      act.addEventListener("click", function () {
        editDialog(r, list, act, aff, function (nr, renamed) {
          Object.keys(nr).forEach(function (k) { r[k] = nr[k]; });
          if (renamed && S) { read(); return; } /* a new username changes other rows' sponsor and Diamond */
          var fresh = row(r, list, aff); if (tr.parentNode) { tr.parentNode.insertBefore(fresh, tr); tr.parentNode.removeChild(tr); }
          var nb = fresh.querySelector ? fresh.querySelector(".ds-edit-btn") : null; if (nb && nb.focus) nb.focus();
        });
      });
    }
    [["ds-c-who", "", who]].concat(aff ? [] : [["ds-c-rank", "Rank", h("span", "chip chip-neutral", lab)]]).concat([["ds-c-sd", "Sponsor / Diamond", sd], ["ds-c-mobile", "Mobile", h("span", "ds-mobile", typeof r.mobile === "string" ? r.mobile : "")],
      ["ds-c-state", "Status", st], ["ds-c-when", "Claimed on", when], ["ds-c-act", "", act]]).forEach(function (x) {
      var td = h("td", x[0]); td.setAttribute("data-label", x[1]);
      add(tr, add(td, x[2]));
    });
    return tr;
  }
  function drawBody() {
    var box = byId("ds-body"); if (!box || !S) return;
    var s = S, d = s.data; clear(box);
    if (s.status === "loading" && !d) { add(box, h("p", "ds-meta", "Loading…")); return; }
    if (s.status === "error") {
      var b = h("button", "no-btn no-btn-ghost", "Try again"); b.setAttribute("type", "button"); b.addEventListener("click", function () { read(); });
      add(box, h("p", "ds-state", "We could not load the legacy distributors."), h("p", "ds-hint", s.err || "Please check your connection and try again."), b); return;
    }
    var rows = d && Array.isArray(d.distributors) ? d.distributors.filter(function (r) { return r && typeof r === "object"; }) : [];
    box.setAttribute("aria-busy", s.status === "loading" ? "true" : "false");
    if (!rows.length) {
      var any = d && d.counts && num(d.counts.invited) > 0;
      add(box, h("p", "ds-empty", any ? "No one matches this search or filter." : s.type === "affiliate" ? "No affiliates have been invited yet." : "No distributors have been invited yet.")); return;
    }
    var t = h("table", "ds-table"), hd = h("thead"), tr = h("tr"), tbd = h("tbody");
    (s.type === "affiliate" ? ["Affiliate", "Sponsor / Diamond", "Mobile", "Status", "Action"] : ["Distributor", "Rank", "Sponsor / Diamond", "Mobile", "Status", "Action"]).forEach(function (x) { var th = h("th", "", x); th.setAttribute("scope", "col"); add(tr, th); });
    var list = rankList(d); rows.forEach(function (r) { add(tbd, row(r, list, s.type === "affiliate")); });
    add(t, add(hd, tr), tbd); add(box, add(h("div", "ds-scroll"), t));
    var page = num(d.page) || 1, foot = h("div", "ds-foot");
    add(foot, h("span", "ds-count", "Showing " + count(rows.length) + (rows.length === 1 ? " distributor" : " distributors")));
    if (page > 1 || d.has_more) {
      var nav = h("div", "ds-pager"), prev = h("button", "no-btn no-btn-ghost", "Previous"), next = h("button", "no-btn no-btn-ghost", "Next");
      prev.setAttribute("type", "button"); next.setAttribute("type", "button");
      prev.disabled = page <= 1; next.disabled = !d.has_more;
      prev.addEventListener("click", function () { if (s.page > 1) { s.page -= 1; read(); } });
      next.addEventListener("click", function () { if (d.has_more) { s.page += 1; read(); } });
      add(nav, prev, h("span", "ds-page", "Page " + count(page)), next); add(foot, nav);
    }
    add(box, foot);
  }

  window.NOStoreDistributors = { mount: mount, unmount: unmount, available: available, util: { person: person, rankList: rankList, initials: initials, dsPath: dsPath, count: count, day: day } };
})();
