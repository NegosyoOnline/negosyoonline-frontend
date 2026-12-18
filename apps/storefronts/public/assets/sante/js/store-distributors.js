/* Store-owner port (ClickUp z8uq9mpu7e, S2): the Legacy Distributor tab of Store Contacts, from apps/dash distributors.js through the owner shim (window.NOOwner).
   Mounted by js/pack-partnership.js as window.NOStoreDistributors, into the Legacy Distributor item of the Partnership menu (after Media Library; only for the account capabilities.legacy_distributor allows, ClickUp z8uq9mq99c); the calls go to /dashboard/store/api/members/distributors/... (the shim drops the site). The sample CSV is the
   page's data-dist-sample address (any element carrying it). Original header follows.
/* LEGACY-SUBSCRIBERS-ONE-PAGE (Coach Ed, 2026-12-07): the page is "Legacy Subscribers", ONE list and one table with a Rank column. Affiliate is a value of Rank (the list's `ranks` ends with
   {code: "affiliate", label: "Affiliate"}; an affiliate row arrives as rank "affiliate", rank_label "Affiliate"); the Add and Edit forms have no Type box, the Rank box carries it, and the POST / PATCH send
   rank "affiliate" for an affiliate. A claimed row keeps its kind (its Rank box offers only its own side). A claimed affiliate row whose claimant already was a member or distributor says so (`already_member`).
   An overseas mobile (+CC...) is shown and kept as typed. (Formerly: Distributors | Legacy Affiliates pills and a Type box.)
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
  var STATES = [["all", "All", "invited"], ["claimed", "Claimed", "claimed"], ["unclaimed", "Not yet claimed", "unclaimed", "Not yet"]];
  var RANKS = [["director", "Director"], ["senior_director", "Senior Director"], ["executive_director", "Executive Director"], ["gold_ed", "Gold ED"], ["platinum_ed", "Platinum ED"], ["diamond_ed", "Diamond ED"], ["affiliate", "Affiliate"]]; /* fallback; the API's `ranks` wins */
  var ICONS = { search: "M11 4a7 7 0 1 0 .01 0zM20 20l-3.5-3.5", plus: "M12 5v14M5 12h14", ban: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5.6 5.6l12.8 12.8", back: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5", up: "M12 16V4M7 9l5-5 5 5M4 20h16", edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" };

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
    var q = "?state=" + encodeURIComponent(s.state || "all") + "&page=" + (s.page || 1) + (s.q ? "&q=" + encodeURIComponent(s.q) : "");
    return "/sites/" + site + "/members/distributors/" + q;
  }
  /* A sponsor or diamond cell: "username - Name" when the list knows the name, else the username, else "-". */
  function person(username, name) {
    var u = typeof username === "string" ? username.trim() : "", n = typeof name === "string" ? name.trim() : "";
    return u ? (n ? u + " - " + n : u) : "-";
  }
  /* The mobile card (LEGACY-CARD, Coach Ed 2026-12-18): "+63 917 000 0002", "+966 50 123 4567"; anything that is not +digits is shown as it came. */
  function spacedMobile(m) {
    var t = typeof m === "string" ? m.trim() : "";
    if (!/^\+\d{6,15}$/.test(t)) return t;
    var sp = splitPlus(t), rest = sp ? sp.rest : t.slice(1), head = sp ? "+" + countryOf(sp.iso)[2] : "+" + t.slice(1, 3), n = rest.length;
    if (!sp) return head + " " + rest.slice(1);
    var parts = n >= 9 ? [rest.slice(0, n - 7), rest.slice(n - 7, n - 4), rest.slice(n - 4)] : n === 8 ? [rest.slice(0, 4), rest.slice(4)] : [rest];
    return head + " " + parts.join(" ");
  }
  /* Sponsor / Diamond line: [[label, value]...]; the same person once as "Sponsor and Diamond", one alone as itself, none as nothing */
  function sdParts(r) {
    var su = typeof r.sponsor_username === "string" ? r.sponsor_username.trim() : "", du = typeof r.diamond_username === "string" ? r.diamond_username.trim() : "";
    var sp = person(r.sponsor_username, r.sponsor_name), di = person(r.diamond_username, r.diamond_name);
    if (su && du && (su.toLowerCase() === du.toLowerCase())) return [["Sponsor and Diamond", sp]];
    var out = [];
    if (su) out.push(["Sponsor", sp]);
    if (du) out.push(["Diamond", di]);
    return out;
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

  function combo(select, label, onPick, closed) {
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
      if (closed) return closed(select.value); /* a short text for the closed box (the country shows "PH +63"); the list keeps the full names */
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
      var width = closed ? Math.max(r.width, Math.min(300, window.innerWidth - 16)) : r.width; /* the country list is wider than its short closed box */
      panel.style.left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) + "px"; panel.style.width = width + "px";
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
  /* Main Group (H69-FIX-1, Coach Ed 2026-12-16: follow Add/edit contacts): Affiliate, Member, Distributor, in the contacts order; it is sent as the API's `type`. Rank belongs to a Distributor only, so it shows only then. */
  var GROUPS = [["affiliate", "Affiliate"], ["member", "Member"], ["distributor", "Distributor"]];
  function ladder(list) { return list.filter(function (x) { return x[0] !== "affiliate"; }); } /* Affiliate moved out of Rank into Main Group */
  function kindOf(r) { return r && (r.rank === "affiliate" || r.membership_type === "affiliate") ? "affiliate" : (r && r.membership_type === GROUPS[1][0] ? GROUPS[1][0] : "distributor"); }
  function kindLabel(k) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][0] === k) return GROUPS[i][1]; return "Distributor"; }
  function isAff(r) { return !!r && r.rank === "affiliate"; }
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

  /* The Mobile number box of Add and Edit (LEGACY-CONTACT, ClickUp z8uq9mw4py): a country dropdown (the house combo, searchable) before the number. Philippines +63 is the default and keeps the +63 box's behaviour of
     phone-box.js (9XX XXX XXXX as typed, ten digits, a pasted +63 / 63 / 0 dropped; sent as 0 + the ten digits). Another country takes the national number (a leading 0 dropped) and is sent as E.164, +<code><number>.
     The list is the one of the contact editor and the sign-in page: [iso, name, dial, min, max] (tests/store-distributors-mobile.test.ts holds it to src/views/sante/countries.ts). */
  var COUNTRIES = [
    ["PH", "Philippines", "63", 10, 10], ["US", "United States", "1", 10, 10], ["CA", "Canada", "1", 10, 10], ["GB", "United Kingdom", "44", 9, 10],
    ["AE", "United Arab Emirates", "971", 8, 9], ["SA", "Saudi Arabia", "966", 9, 9], ["QA", "Qatar", "974", 8, 8], ["KW", "Kuwait", "965", 8, 8],
    ["BH", "Bahrain", "973", 8, 8], ["OM", "Oman", "968", 8, 8], ["SG", "Singapore", "65", 8, 8], ["HK", "Hong Kong", "852", 8, 8],
    ["MO", "Macau", "853", 8, 8], ["TW", "Taiwan", "886", 9, 9], ["JP", "Japan", "81", 9, 10], ["KR", "South Korea", "82", 9, 10],
    ["CN", "China", "86", 11, 11], ["IN", "India", "91", 10, 10], ["AU", "Australia", "61", 9, 9], ["NZ", "New Zealand", "64", 8, 10],
    ["MY", "Malaysia", "60", 9, 10], ["ID", "Indonesia", "62", 9, 12], ["TH", "Thailand", "66", 9, 9], ["VN", "Vietnam", "84", 9, 10],
    ["BN", "Brunei", "673", 7, 7], ["IT", "Italy", "39", 9, 10], ["ES", "Spain", "34", 9, 9], ["DE", "Germany", "49", 10, 11],
    ["FR", "France", "33", 9, 9], ["IE", "Ireland", "353", 9, 9], ["NL", "Netherlands", "31", 9, 9], ["CH", "Switzerland", "41", 9, 9],
    ["SE", "Sweden", "46", 7, 10], ["NO", "Norway", "47", 8, 8], ["IL", "Israel", "972", 8, 9], ["JO", "Jordan", "962", 8, 9],
    ["CY", "Cyprus", "357", 8, 8], ["MX", "Mexico", "52", 10, 10], ["BR", "Brazil", "55", 10, 11]
  ];
  var MOBILE_ERR = "Enter a valid mobile number.";
  function countryOf(iso) { for (var i = 0; i < COUNTRIES.length; i++) if (COUNTRIES[i][0] === iso) return COUNTRIES[i]; return COUNTRIES[0]; }
  function onlyDigits(v) { return String(v == null ? "" : v).replace(/\D/g, ""); }
  /* the national number: no country code, no leading 0 */
  function nationalOf(iso, raw) {
    var c = countryOf(iso), d = onlyDigits(raw);
    if (c[0] === "PH") { if (window.NOPhone) return window.NOPhone.digits(raw); /* phone-box.js: the +63 box's own rule */ if (d.slice(0, 3) === "639") d = d.slice(2); else if (d.charAt(0) === "0") d = d.slice(1); return d.slice(0, 10); }
    if (d.indexOf(c[2]) === 0 && d.length > c[4]) d = d.slice(c[2].length);
    if (d.charAt(0) === "0") d = d.slice(1);
    return d.slice(0, c[4]);
  }
  function shownMobile(iso, raw) { var d = nationalOf(iso, raw); return iso === "PH" ? [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(" ") : d; }
  /* "+CC..." as the listed country it belongs to and the rest; null when no listed country matches */
  function splitPlus(raw) {
    if (String(raw || "").trim().charAt(0) !== "+") return null;
    var d = onlyDigits(raw), hit = null;
    COUNTRIES.forEach(function (c) { if (d.indexOf(c[2]) === 0 && (!hit || c[2].length > hit[2].length)) hit = c; });
    return hit ? { iso: hit[0], rest: d.slice(hit[2].length) } : null;
  }
  /* An overseas number (+CC...) is kept in E.164 form; a Philippine one is 0 + the ten digits. */
  function mobileBody(iso, raw) {
    var t = String(raw || "").trim();
    if (t.charAt(0) === "+") {
      var sp = splitPlus(t);
      if (sp && sp.iso === "PH") { var ph = nationalOf("PH", sp.rest); return ph ? "0" + ph : ""; }
      return onlyDigits(t) ? "+" + onlyDigits(t) : "";
    }
    var n = nationalOf(iso, t);
    return n ? (iso === "PH" ? "0" + n : "+" + countryOf(iso)[2] + n) : "";
  }
  /* the line to show for an overseas number that cannot be right; "" for a Philippine one (the server judges those, as before) and for an empty Philippine box */
  function mobileProblem(iso, raw) {
    var b = mobileBody(iso, raw);
    if (!b) return iso === "PH" ? "" : MOBILE_ERR;
    if (b.charAt(0) !== "+") return "";
    var sp = splitPlus(b), d = onlyDigits(b);
    if (sp) { var n = nationalOf(sp.iso, sp.rest).length; return n < countryOf(sp.iso)[3] ? MOBILE_ERR : ""; }
    return d.length < 8 || d.length > 15 ? MOBILE_ERR : "";
  }
  /* The labelled Mobile number field with its country dropdown: f is the labelled() result whose input is the number box; the country select (id <pre>-country) sits in a row before it.
     raw is the stored number: an overseas one opens on its country with the national part. Returns { iso(), body(), problem() }. */
  function mobileField(f, pre, raw) {
    var input = f.input, host = h("div", "ds-phone-cc"), row = h("div", "ds-phone"), sel = selectOf(pre + "-country", COUNTRIES.map(function (c) { return [c[0], c[1] + " (+" + c[2] + ")"]; }), "PH");
    f.wrap.insertBefore(row, input); add(host, sel); add(row, host, input);
    var cc = combo(sel, "Country", function () { paint(); input.value = shownMobile(sel.value, input.value); }, function (v) { return v + " +" + countryOf(v)[2]; });
    function paint() { input.setAttribute("placeholder", sel.value === "PH" ? "9XX XXX XXXX" : new Array(countryOf(sel.value)[4] + 1).join("X")); }
    var moved = splitPlus(raw), t = String(raw || "").trim();
    if (moved) sel.value = moved.iso;
    input.value = moved ? shownMobile(moved.iso, moved.rest) : (t.charAt(0) === "+" ? t : shownMobile("PH", t)); /* a number of no listed country stays as written */
    cc.sync(); paint();
    input.addEventListener("input", function () {
      var typed = input.value, plus = splitPlus(typed);
      if (plus) { sel.value = plus.iso; cc.sync(); paint(); typed = plus.rest; }
      else if (typed.trim().charAt(0) === "+") return;
      var next = shownMobile(sel.value, typed);
      if (next === input.value) return;
      var at = input.selectionStart == null ? input.value.length : input.selectionStart, after = onlyDigits(input.value.slice(at)).length;
      input.value = next;
      if (document.activeElement !== input || !input.setSelectionRange) return;
      var pos = next.length;
      while (pos > 0 && after > 0) { pos--; if (/\d/.test(next.charAt(pos))) after--; }
      input.setSelectionRange(pos, pos);
    });
    return { iso: function () { return sel.value; }, body: function () { return mobileBody(sel.value, input.value); }, problem: function () { return mobileProblem(sel.value, input.value); } };
  }
  function addDialog(opener) {
    if (!S || !S.site) return;
    var site = S.site, list = rankList(S.data), view = openDialog("Add subscriber", opener), body = view.body;
    var form = h("form", "ds-form"); form.setAttribute("novalidate", "novalidate");
    add(body, h("p", "ds-dlg-lead", "Add one person to your list. Their username and mobile number are what they type to claim their account."));
    var f = {
      username: labelled("ds-add-username", "Username", textBox("ds-add-username", { max: 80 })),
      mobile: labelled("ds-add-mobile", "Mobile number", textBox("ds-add-mobile", { type: "tel", mode: "tel", max: 20 })),
      first_name: labelled("ds-add-first", "First name", textBox("ds-add-first", { max: 60 })),
      last_name: labelled("ds-add-last", "Last name", textBox("ds-add-last", { max: 60 })),
      email: labelled("ds-add-email", "Email address", textBox("ds-add-email", { type: "email", mode: "email", max: 254, ph: "name@example.com" }), "Optional. It fills in their email when they claim their account.")
    };
    var mob = mobileField(f.mobile, "ds-add", ""); /* the country dropdown (Philippines +63 first); the backend takes a Philippine or an overseas (+CC) number for every type */
    var kindSel = selectOf("ds-add-kind", GROUPS, "distributor"), kindBox = labelled("ds-add-kind-in", "Main group", h("div", "ds-rank"));
    kindBox.input.appendChild(kindSel);
    var rankSel = selectOf("ds-add-rank", [["", "No rank"]].concat(ladder(list)), "");
    var rankBox = labelled("ds-add-rank-in", "Rank", h("div", "ds-rank"));
    rankBox.input.appendChild(rankSel);
    function paintRank() { rankBox.wrap.hidden = kindSel.value !== "distributor"; } /* Rank only for a Distributor */
    f.sponsor_username = labelled("ds-add-sponsor", "Sponsor username", textBox("ds-add-sponsor", { max: 80 }), "Optional. The username of the person who sponsored them.");
    f.diamond_username = labelled("ds-add-diamond", "Diamond username", textBox("ds-add-diamond", { max: 80 }), "Optional. The username of their assigned Diamond.");
    var general = h("p", "ds-ferr"); general.setAttribute("role", "alert");
    var save = h("button", "no-btn no-btn-primary", "Add subscriber"), cancel = h("button", "no-btn no-btn-ghost", "Cancel");
    save.setAttribute("type", "submit"); cancel.setAttribute("type", "button");
    cancel.addEventListener("click", function () { closeDialog(true); });
    add(form, f.username.wrap, f.mobile.wrap, f.email.wrap, add(h("div", "ds-two"), f.first_name.wrap, f.last_name.wrap), kindBox.wrap, rankBox.wrap, f.sponsor_username.wrap, f.diamond_username.wrap, general, add(h("div", "ds-dlg-actions"), save, cancel));
    add(body, form);
    combo(kindSel, "Main group", paintRank);
    combo(rankSel, "Rank", null);
    paintRank();
    var mine = token;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (save.disabled) return;
      var payload = { username: f.username.input.value.trim(), mobile: mob.body(), first_name: f.first_name.input.value.trim(), last_name: f.last_name.input.value.trim(), email: f.email.input.value.trim(),
        type: kindSel.value, rank: kindSel.value === "distributor" ? rankSel.value : "", sponsor_username: f.sponsor_username.input.value.trim(), diamond_username: f.diamond_username.input.value.trim() };
      Object.keys(f).forEach(function (k) { showErr(f[k], ""); }); showErr(kindBox, ""); showErr(rankBox, ""); general.textContent = "";
      var bad = mob.problem();
      if (bad) { showErr(f.mobile, bad); f.mobile.input.focus(); say("Please check the highlighted boxes"); return; }
      save.disabled = true; save.textContent = "Adding…";
      D.call("POST", "/sites/" + site + "/members/distributors/", payload, true).then(function (res) {
        if (mine !== token || res.status === 401 || !DLG) return;
        save.disabled = false; save.textContent = "Add subscriber";
        if (res.ok) { closeDialog(true); flash("Added"); say("Subscriber added"); if (S) { S.page = 1; read(); } return; }
        var fields = res.data && res.data.fields || {}, shown = false, first = null;
        Object.keys(fields).forEach(function (k) {
          if (f[k] && typeof fields[k] === "string") { showErr(f[k], fields[k]); shown = true; first = first || f[k]; }
          else if (k === "rank" && typeof fields[k] === "string") { showErr(rankBox, fields[k]); shown = true; }
          else if (k === "type" && typeof fields[k] === "string") { showErr(kindBox, fields[k]); shown = true; }
        });
        if (!shown) general.textContent = msgOf(res, "We could not add this subscriber. Please try again.");
        else if (first) first.input.focus();
        say(shown ? "Please check the highlighted boxes" : "The subscriber was not added");
      });
    });
    f.username.input.focus();
  }

  function uploadDialog(opener) {
    if (!S || !S.site) return;
    var site = S.site, view = openDialog("Upload list", opener), body = view.body, text = "", mine = token;
    add(body, h("p", "ds-dlg-lead", "Upload a CSV file with one subscriber on each line: username, mobile, first name, last name, type (leave it blank), rank, sponsor username and diamond username. Rank is Director, Senior Director, Executive Director, Gold ED, Platinum ED, Diamond ED or Affiliate; an affiliate takes sponsor and diamond like everyone else (an overseas mobile starts with + and the country code). Example: affiliate1,09171234567,Ana,Cruz,,Affiliate,sponsor1,diamond1. The first line is a header row. Up to 1 MB. A username already in your list is updated, not doubled; a mobile already used by someone else is refused. Someone who has already claimed is left as they are."));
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
    S = { site: null, state: "all", q: "", page: 1, data: null, status: "loading", req: 0, timer: null };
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
  function unavailable() { plain("Legacy Subscribers is not available yet", "It shows for Santé stores once the member accounts are on. There is nothing to set up here for now."); }
  function failed(m) { plain("We could not load the legacy subscribers", m || "Please check your connection and try again.", true); }

  /* ---------- the card ---------- */

  /* Legacy Subscribers (was Legacy Distributor) wears the My Team layout (HEADER-FILTER-UNIFORM, Coach Ed, 2026-12-06): no inner card. The title and one-line description are the card head of the Partnership frame;
     Add subscriber and Upload list sit in that head like New group / Upload CSV / Add contact; the search and the All | Claimed | Not yet claimed pills are one filter row under it. */
  var headActs = null;
  function dropHeadActs() { if (headActs && headActs.parentNode) headActs.parentNode.removeChild(headActs); headActs = null; }
  function headBtn(label, kind, iconName, fn) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost"));
    b.setAttribute("type", "button"); b.setAttribute("aria-label", label); b.setAttribute("title", label);
    add(b, icon(iconName, 16), h("span", "ct-bl", label)); /* the label sits in its own span so a phone can show the icon alone */
    b.addEventListener("click", function () { fn(b); });
    return b;
  }
  /* Add and Upload sit in the card head. */
  function fillActs(acts) {
    clear(acts);
    add(acts, headBtn("Upload list", "ghost", "up", function (b) { uploadDialog(b); }), headBtn("Add subscriber", "primary", "plus", function (b) { addDialog(b); }));
  }
  function card() {
    dropHeadActs();
    var jr = h("div", "jr-root ds-jr"), c = h("section", "jr-card jr-pr-card"), main = h("div", "jr-pr-main");
    c.setAttribute("aria-label", "Legacy Subscribers");
    var search = h("label", "ct-qpill ct-search"), lab = D.el("span", { "class": "ds-sr" }, "Search members\u2026");
    var inp = D.el("input", { id: "ds-q", type: "search", "class": "ct-qinput", placeholder: "Search members\u2026", autocomplete: "off", maxlength: "120" });
    inp.addEventListener("input", function () {
      if (!S) return;
      if (S.timer) clearTimeout(S.timer);
      S.timer = setTimeout(function () { if (!S) return; S.timer = null; var v = inp.value.trim(); if (v !== S.q) { S.q = v; S.page = 1; read(); } }, 300);
    });
    add(search, icon("search", 16), lab, inp);
    var seg = h("div", "ct-seg"); seg.setAttribute("id", "ds-chips"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Filter subscribers");
    var bar = h("div", "ct-bar ct-bar-fixed"); add(bar, search, seg);
    var body = h("div", "ds-body"); body.setAttribute("id", "ds-body");
    var acts = h("div", "ct-acts ct-acts-head"); acts.setAttribute("id", "ds-actions");
    fillActs(acts);
    var rt = root(), card = rt && rt.closest ? rt.closest(".phq-card") : null, head = card && card.querySelector ? card.querySelector(".fn-head") : null;
    if (head) { head.appendChild(acts); headActs = acts; } else add(main, acts);
    add(main, bar, body); add(c, main); add(jr, c);
    drawChips(); drawBody();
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
      drawChips(); drawBody(); say("Subscribers updated");
    });
  }
  function drawChips() {
    var box = byId("ds-chips"); if (!box || !S) return;
    var c = S.data && S.data.counts || null; /* the whole-site counts ride in the pills: All (Invited), Claimed, Not yet claimed */
    clear(box);
    STATES.forEach(function (st) {
      var on = S.state === st[0], b = h("button", "ct-seg-b" + (on ? " is-on" : ""));
      b.setAttribute("type", "button"); b.setAttribute("aria-pressed", String(on));
      var nm = h("span", "ct-chip-name", st[1]); if (st[3]) nm.setAttribute("data-short", st[3]); /* the phone shows the short word (CSS) */
      add(b, nm);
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
  var CLAIMED_NOTE = "The member confirms the new number or email at their next sign-in. Saving signs them out and holds account changes for 24 hours.";
  function editDialog(r, list, opener, done) {
    if (!S || !S.site || typeof r.invite_id !== "string") return;
    var site = S.site, view = openDialog("Edit subscriber", opener), body = view.body, mine = token, nm = splitName(r.name), claimed = !!r.claimed_at, kind0 = kindOf(r);
    var form = h("form", "ds-form"); form.setAttribute("novalidate", "novalidate");
    add(body, h("p", "ds-dlg-lead", "Change the details of " + (r.username || "this subscriber") + (r.name ? " (" + r.name + ")" : "") + "."));
    var f = {
      username: labelled("ds-edit-username", "Username", textBox("ds-edit-username", { max: 80 }), claimed ? "Changing it also changes their referral links; their old links stop working." : ""),
      mobile: labelled("ds-edit-mobile", "Mobile number", textBox("ds-edit-mobile", { type: "tel", mode: "tel", max: 20 })),
      first_name: labelled("ds-edit-first", "First name", textBox("ds-edit-first", { max: 60 })),
      last_name: labelled("ds-edit-last", "Last name", textBox("ds-edit-last", { max: 60 }))
    };
    /* Email address (LEGACY-EMAIL-FIELD): right after Mobile number. A claimed row shows it too (LEGACY-CONTACT, ClickUp z8uq9mw4py): the owner's change is held until the member confirms it at their next sign-in */
    f.email = labelled("ds-edit-email", "Email address", textBox("ds-edit-email", { type: "email", mode: "email", max: 254, ph: "name@example.com" }), claimed ? "" : "Optional. It fills in their email when they claim their account. Clear it to remove it.");
    var start = {
      username: typeof r.username === "string" ? r.username : "", first_name: nm[0], last_name: nm[1], rank: kind0 === "distributor" && typeof r.rank === "string" && r.rank !== "affiliate" ? r.rank : "",
      sponsor_username: typeof r.sponsor_username === "string" ? r.sponsor_username : "", diamond_username: typeof r.diamond_username === "string" ? r.diamond_username : ""
    };
    var fullMobile = typeof r.mobile === "string" ? r.mobile : "";
    start.email = typeof r.email === "string" ? r.email : "";
    f.email.input.value = start.email;
    f.username.input.value = start.username; f.first_name.input.value = start.first_name; f.last_name.input.value = start.last_name;
    var mob = mobileField(f.mobile, "ds-edit", fullMobile); /* an overseas number opens on its country with the national part; Philippines keeps the +63 box's behaviour */
    var startMobile = mob.body();
    /* Main group sits above Rank. An unclaimed row can change it; a claimed row keeps its type (the API refuses a change), so it shows locked and sends no `type`. Rank shows only while the group is Distributor. */
    var kindSel = null, kindBox = labelled("ds-edit-kind-in", "Main group", h("div", "ds-rank"));
    if (claimed) { var locked = h("span", "chip chip-neutral", kindLabel(kind0)); locked.setAttribute("data-locked", "main"); kindBox.input.appendChild(locked); }
    else { kindSel = selectOf("ds-edit-kind", GROUPS, kind0); kindBox.input.appendChild(kindSel); }
    function kindNow() { return kindSel ? kindSel.value : kind0; }
    var rankSel = selectOf("ds-edit-rank", [["", "No rank"]].concat(ladder(list)), start.rank), rankBox = labelled("ds-edit-rank-in", "Rank", h("div", "ds-rank"));
    rankBox.input.appendChild(rankSel);
    function paintRank() { rankBox.wrap.hidden = kindNow() !== "distributor"; }
    f.rank = rankBox;
    f.sponsor_username = labelled("ds-edit-sponsor", "Sponsor username", textBox("ds-edit-sponsor", { max: 80 }), "Optional. The username of the person who sponsored them.");
    f.diamond_username = labelled("ds-edit-diamond", "Diamond username", textBox("ds-edit-diamond", { max: 80 }), "Optional. The username of their assigned Diamond.");
    f.sponsor_username.input.value = start.sponsor_username; f.diamond_username.input.value = start.diamond_username;
    var general = h("p", "ds-ferr"); general.setAttribute("role", "alert");
    var save = h("button", "no-btn no-btn-primary", "Save changes"), cancel = h("button", "no-btn no-btn-ghost", "Cancel");
    save.setAttribute("type", "submit"); cancel.setAttribute("type", "button");
    cancel.addEventListener("click", function () { closeDialog(true); });
    add(form, f.username.wrap, add(h("div", "ds-two"), f.first_name.wrap, f.last_name.wrap), f.mobile.wrap, f.email.wrap, claimed ? h("p", "ds-fhint ds-contact-note", CLAIMED_NOTE) : null, kindBox.wrap, rankBox.wrap, f.sponsor_username.wrap, f.diamond_username.wrap, general, add(h("div", "ds-dlg-actions"), save, cancel));
    add(body, form);
    if (kindSel) combo(kindSel, "Main group", paintRank);
    combo(rankSel, "Rank", null);
    paintRank();
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (save.disabled) return;
      var payload = {}, n = 0;
      ["username", "first_name", "last_name", "sponsor_username", "diamond_username"].forEach(function (k) { var v = f[k].input.value.trim(); if (v !== start[k]) { payload[k] = v; n++; } });
      if (("first_name" in payload) !== ("last_name" in payload)) { payload.first_name = f.first_name.input.value.trim(); payload.last_name = f.last_name.input.value.trim(); n = Object.keys(payload).length; } /* the backend treats the names as a pair: a part not sent counts as empty */
      if (kindSel && kindSel.value !== kind0) { payload.type = kindSel.value; n++; } /* an unclaimed row only: a claimed row never sends `type` */
      /* the rank goes only for a Distributor; leaving Affiliate sends the rank too (blank clears), as the API would otherwise keep rank "affiliate" against the new type */
      if ((kindNow() === "distributor" && rankSel.value !== start.rank) || (!claimed && kind0 === "affiliate" && kindNow() !== "affiliate")) { payload.rank = kindNow() === "distributor" ? rankSel.value : ""; n++; }
      var em = f.email.input.value.trim(); if (em !== start.email) { payload.email = em; n++; } /* "" clears it */
      var m = mob.body(); if (m !== startMobile) { payload.mobile = m; n++; } /* an unchanged number is not sent */
      Object.keys(f).forEach(function (k) { showErr(f[k], ""); }); showErr(kindBox, ""); showErr(rankBox, ""); general.textContent = "";
      if (claimed && payload.email === "") { showErr(f.email, "A claimed row keeps its email."); f.email.input.focus(); say("Please check the highlighted boxes"); return; } /* the server refuses it too; a claimed row cannot lose its email */
      var bad = "mobile" in payload ? mob.problem() : "";
      if (bad) { showErr(f.mobile, bad); f.mobile.input.focus(); say("Please check the highlighted boxes"); return; }
      if (!n) { closeDialog(true); return; } /* nothing changed: nothing to send */
      save.disabled = true; save.textContent = "Saving…";
      D.call("POST", "/sites/" + site + "/members/distributors/" + encodeURIComponent(r.invite_id) + "/edit/", payload, true).then(function (res) {
        if (mine !== token || res.status === 401 || !DLG) return;
        save.disabled = false; save.textContent = "Save changes";
        if (res.ok && res.data && typeof res.data === "object") { var held = claimed && res.data.contact_pending === true; closeDialog(true); done(res.data, typeof payload.username !== "undefined"); flash(held ? "Saved. The member confirms the change at their next sign-in." : "Subscriber saved"); say(held ? "Subscriber saved, change pending confirmation" : "Subscriber saved"); return; }
        if (res.status === 404) { closeDialog(false); flash("That subscriber is no longer on your list", "error"); if (S) read(); return; }
        var fields = res.data && res.data.fields || {}, shown = false, first = null;
        Object.keys(fields).forEach(function (k) {
          var m2 = fieldMsg(fields[k]);
          if (k === "type" && m2) { showErr(kindBox, m2); shown = true; }
          else if (f[k] && m2) { showErr(f[k], m2); shown = true; first = first || f[k]; }
        });
        if (!shown) general.textContent = msgOf(res, "We could not save this subscriber. Please try again.");
        else if (first && first.input.focus) first.input.focus();
        say(shown ? "Please check the highlighted boxes" : "The subscriber was not saved");
      });
    });
    /* nothing is selected on open: focus goes to the first box with the caret at the end, the text unselected */
    f.username.input.focus();
    try { var L = f.username.input.value.length; f.username.input.setSelectionRange(L, L); } catch { /* not a text box here */ }
  }
  /* OWNER-REMOVE-ANSWERS: the store owner sets a person (person_id) inactive instead of deleting them, and can reactivate. */
  function confirmActive(r, opener) {
    if (!S || !S.site) return;
    var off = !r.is_inactive, name = r.name || r.username, site = S.site, mine = token;
    var view = openDialog(off ? "Set " + name + " as inactive?" : "Reactivate " + name + "?", opener), go = h("button", "no-btn no-btn-primary", off ? "Set inactive" : "Reactivate"), cancel = h("button", "no-btn no-btn-ghost", "Cancel");
    go.setAttribute("type", "button"); cancel.setAttribute("type", "button");
    cancel.addEventListener("click", function () { closeDialog(true); });
    go.addEventListener("click", function () {
      go.disabled = true;
      D.call("POST", "/sites/" + site + "/members/" + encodeURIComponent(r.person_id) + (off ? "/inactive/" : "/reactivate/"), {}, true).then(function (res) {
        if (mine !== token || !S || res.status === 401) return;
        closeDialog(false);
        if (res.ok) flash(name + (off ? " is now inactive." : " was reactivated.")); else flash(msgOf(res, "Something went wrong. Please try again."), "error");
        read();
      });
    });
    add(view.body, h("p", "ds-dlg-lead", off ? "They can no longer sign in to the dashboard. Their referral link keeps crediting them. You can reactivate them anytime." : "They can sign in to the dashboard again."), add(h("div", "ds-dlg-actions"), go, cancel));
    cancel.focus();
  }
  function row(r, list) {
    var tr = h("tr"), name = typeof r.name === "string" ? r.name.trim() : "", user = typeof r.username === "string" ? r.username : "", claimed = !!r.claimed_at, aff = isAff(r);
    var who = h("div", "ds-who"), av = h("span", "ds-av ds-av-" + tone(user), initials(name || user)); av.setAttribute("aria-hidden", "true");
    var id = h("span", "ds-id");
    add(id, h("span", "ds-name" + (name ? "" : " is-blank"), name || "No name"), h("span", "ds-user", user), r.person_id && r.is_inactive ? h("span", "chip chip-warn", "Inactive") : null); /* the name in bold on top, the username muted below */
    add(who, av, id);
    var st = h("span", "ds-statuscell");
    var pend = r.contact_pending === true ? h("span", "chip chip-warn ds-pending", "Pending confirmation") : null;
    if (pend && typeof r.hold_until === "string" && r.hold_until) pend.setAttribute("title", "Account changes are held until " + day(r.hold_until));
    add(st, claimed ? h("span", "chip chip-ok", "Claimed") : h("span", "chip chip-neutral", "Not yet claimed"), pend, claimed ? h("span", "ds-when-inline", day(r.claimed_at)) : null, aff && r.already_member ? h("span", "ds-none", "Already a member") : null); /* on a desktop the date sits under the chip; the phone card has its own "Claimed on" line */
    var when = claimed ? h("span", "", day(r.claimed_at)) : h("span", "ds-none", "–");
    var lab = rankLabel(r, list) || "Distributor"; /* no rank is a plain Distributor; an affiliate row says Affiliate */
    var sp = person(r.sponsor_username, r.sponsor_name), di = person(r.diamond_username, r.diamond_name);
    var sd = h("div", "ds-sd");
    add(sd, add(h("div", "ds-sd-line" + (sp === "-" ? " ds-none" : "")), D.el("span", { "class": "ds-sr" }, "Sponsor: "), document.createTextNode(sp)), add(h("div", "ds-sd-line" + (di === "-" ? " ds-none" : "")), D.el("span", { "class": "ds-sr" }, "Diamond: "), document.createTextNode(di)));
    var act = null;
    if (typeof r.invite_id === "string" && r.invite_id) {
      act = h("button", "ds-rank-btn ds-edit-btn ds-edit-ic"); /* the pencil icon, named by its aria-label (Coach Ed, 2026-12-07) */ act.setAttribute("type", "button"); act.setAttribute("aria-label", "Edit " + user);
      add(act, icon("edit", 18));
      act.addEventListener("click", function () {
        editDialog(r, list, act, function (nr, renamed) {
          Object.keys(nr).forEach(function (k) { r[k] = nr[k]; });
          if (renamed && S) { read(); return; } /* a new username changes other rows' sponsor and Diamond */
          var fresh = row(r, list); if (tr.parentNode) { tr.parentNode.insertBefore(fresh, tr); tr.parentNode.removeChild(tr); }
          var nb = fresh.querySelector ? fresh.querySelector(".ds-edit-btn") : null; if (nb && nb.focus) nb.focus();
        });
      });
    }
    if (r.person_id && r.can_deactivate === true) {
      var who_ = name || user, toggle = h("button", "ds-rank-btn ds-edit-ic"); toggle.setAttribute("type", "button");
      toggle.setAttribute("aria-label", r.is_inactive ? "Reactivate " + who_ : "Set " + who_ + " as inactive");
      toggle.setAttribute("title", r.is_inactive ? "Reactivate" : "Set inactive"); add(toggle, icon(r.is_inactive ? "back" : "ban", 18));
      toggle.addEventListener("click", function () { confirmActive(r, toggle); });
      act = act ? add(h("span", ""), act, toggle) : toggle;
    }
    /* the phone card (CSS shows it and hides the other cells below 641px): avatar, name, @username . mobile, pills, Sponsor / Diamond; the buttons stay the one set in the Action cell */
    var card = h("div", "ds-m"), mav = h("span", "ds-av ds-av-" + tone(user), initials(name || user)), mtx = h("div", "ds-m-tx");
    mav.setAttribute("aria-hidden", "true");
    var line2 = h("div", "ds-m-sub"), mob = spacedMobile(r.mobile);
    add(line2, document.createTextNode("@" + user + (mob ? " \u00b7 " + mob : "")));
    var pills = h("div", "ds-m-pills"), when_ = claimed ? day(r.claimed_at).replace(/,\s*\d{4}$/, "") : "";
    add(pills, h("span", "ds-pill " + (claimed ? "ds-pill-info" : "ds-pill-neutral"), claimed ? "Claimed" + (when_ ? " " + when_ : "") : "Not yet claimed"));
    if (r.contact_pending === true) { var mp = h("span", "ds-pill ds-pill-warn ds-pending", "Pending confirmation"); if (typeof r.hold_until === "string" && r.hold_until) mp.setAttribute("title", "Account changes are held until " + day(r.hold_until)); add(pills, mp); }
    if (r.person_id && r.is_inactive) add(pills, h("span", "ds-pill ds-pill-warn", "Inactive"));
    add(pills, h("span", "ds-pill ds-pill-violet", lab));
    if (aff && r.already_member) add(pills, h("span", "ds-m-note", "Already a member"));
    var sdl = h("div", "ds-m-sd");
    sdParts(r).forEach(function (x, i) { if (i) sdl.appendChild(document.createTextNode(" \u00b7 ")); sdl.appendChild(document.createTextNode(x[0] + " ")); sdl.appendChild(h("strong", "", x[1])); });
    add(mtx, h("div", "ds-m-name" + (name ? "" : " is-blank"), name || "No name"), line2, pills, sdl.firstChild ? sdl : null);
    add(card, mav, mtx);
    [["ds-c-card", "", card], ["ds-c-who", "", who], ["ds-c-rank", "Rank", h("span", "chip chip-neutral", lab)]].concat([["ds-c-sd", "Sponsor / Diamond", sd], ["ds-c-mobile", "Mobile", h("span", "ds-mobile", typeof r.mobile === "string" ? r.mobile : "")],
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
      add(box, h("p", "ds-state", "We could not load the legacy subscribers."), h("p", "ds-hint", s.err || "Please check your connection and try again."), b); return;
    }
    var rows = d && Array.isArray(d.distributors) ? d.distributors.filter(function (r) { return r && typeof r === "object"; }) : [];
    box.setAttribute("aria-busy", s.status === "loading" ? "true" : "false");
    if (!rows.length) {
      var any = d && d.counts && num(d.counts.invited) > 0;
      add(box, h("p", "ds-empty", any ? "No one matches this search or filter." : "No subscribers have been invited yet.")); return;
    }
    var t = h("table", "ds-table"), hd = h("thead"), tr = h("tr"), tbd = h("tbody");
    ["Subscriber", "Rank", "Sponsor / Diamond", "Mobile", "Status", "Action"].forEach(function (x) { var th = h("th", x === "Action" ? "ds-th-act" : "", x); th.setAttribute("scope", "col"); add(tr, th); });
    var list = rankList(d); rows.forEach(function (r) { add(tbd, row(r, list)); });
    add(t, add(hd, tr), tbd); add(box, add(h("div", "ds-scroll"), t));
    var page = num(d.page) || 1, foot = h("div", "ds-foot");
    add(foot, h("span", "ds-count", "Showing " + count(rows.length) + (rows.length === 1 ? " subscriber" : " subscribers")));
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
