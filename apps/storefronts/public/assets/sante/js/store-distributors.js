/* Store-owner port (ClickUp z8uq9mpu7e, S2): the Legacy Distributor tab of Store Contacts, from apps/dash distributors.js through the owner shim (window.NOOwner).
   Mounted by js/pack-partnership.js as window.NOStoreDistributors, into the Legacy Distributor item of the Partnership menu (after Media Library; only for the account capabilities.legacy_distributor allows, ClickUp z8uq9mq99c); the calls go to /dashboard/store/api/members/distributors/... (the shim drops the site). The sample CSV is the
   page's data-dist-sample address (any element carrying it). Original header follows.
/* Legacy Distributor (ClickUp z8uq9mn1t8, parent z8uq9mn1qg; rank subtask z8uq9mn6nz). A legacy TWC list: people on it claim a login without buying the pack. It is NOT the official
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
    var q = "?state=" + encodeURIComponent(s.state || "all") + "&page=" + (s.page || 1) + (s.q ? "&q=" + encodeURIComponent(s.q) : "");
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
  /* One row's Rank cell: the rank chip ("-" when there is none) as a button that opens the Rank dialog (OWNER-RANK-EDIT, z8uq9mq7x3; Coach Ed, 2026-12-05).
     The owner changes the rank of a claimed or an unclaimed row; the chip and the label in the row follow the answer at once. */
  function rankCell(r, list, onEdit, onEditRow) {
    var td = h("td", "ds-c-rank"), lab = rankLabel(r, list), who = typeof r.username === "string" ? r.username : "";
    td.setAttribute("data-label", "Rank");
    var chip = lab ? h("span", "chip chip-neutral", lab) : h("span", "ds-none", "-");
    if (typeof r.invite_id !== "string" || !r.invite_id) { add(td, chip); return td; }
    var b = h("button", "ds-rank-btn"); b.setAttribute("type", "button"); b.setAttribute("aria-label", "Change rank of " + who + (lab ? ", now " + lab : ""));
    add(b, chip, h("span", "ds-rank-edit", "Change"));
    b.addEventListener("click", function () { onEdit(b); });
    add(td, b);
    /* LEGACY-DIST-EDIT (z8uq9mqbt3): an UNCLAIMED row also has an Edit action beside Change (name and mobile); a claimed row never does */
    if (onEditRow && !r.claimed_at) {
      var eb = h("button", "ds-rank-btn ds-edit-btn"); eb.setAttribute("type", "button"); eb.setAttribute("aria-label", "Edit " + who);
      add(eb, h("span", "ds-rank-edit", "Edit"));
      eb.addEventListener("click", function () { onEditRow(eb); });
      add(td, eb);
    }
    return td;
  }
  /* The Rank dialog: the house dropdown over the site's ranks in ladder order (+ "No rank"), Save posts members/distributors/<invite_id>/rank/ {rank}. */
  function rankDialog(r, list, opener, done) {
    if (!S || !S.site || typeof r.invite_id !== "string") return;
    var site = S.site, view = openDialog("Rank", opener), body = view.body, mine = token;
    var form = h("form", "ds-form"); form.setAttribute("novalidate", "novalidate");
    add(body, h("p", "ds-dlg-lead", "Change the rank of " + (r.username || "this distributor") + (r.name ? " (" + r.name + ")" : "") + "."));
    var sel = selectOf("ds-rank-sel", [["", "No rank"]].concat(list), typeof r.rank === "string" ? r.rank : "");
    var box = labelled("ds-rank-sel-in", "Rank", h("div", "ds-rank")); box.input.appendChild(sel);
    var general = h("p", "ds-ferr"); general.setAttribute("role", "alert");
    var save = h("button", "no-btn no-btn-primary", "Save rank"), cancel = h("button", "no-btn no-btn-ghost", "Cancel");
    save.setAttribute("type", "submit"); cancel.setAttribute("type", "button");
    cancel.addEventListener("click", function () { closeDialog(true); });
    add(form, box.wrap, general, add(h("div", "ds-dlg-actions"), save, cancel)); add(body, form);
    combo(sel, "Rank", null);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (save.disabled) return;
      showErr(box, ""); general.textContent = "";
      save.disabled = true; save.textContent = "Saving…";
      D.call("POST", "/sites/" + site + "/members/distributors/" + encodeURIComponent(r.invite_id) + "/rank/", { rank: sel.value }, true).then(function (res) {
        if (mine !== token || res.status === 401 || !DLG) return;
        save.disabled = false; save.textContent = "Save rank";
        if (res.ok && res.data && typeof res.data === "object") { closeDialog(true); done(res.data); flash("Rank saved"); say("Rank saved"); return; }
        if (res.status === 404) { closeDialog(false); flash("That distributor is no longer on your list", "error"); if (S) read(); return; }
        var fm = res.data && res.data.fields && res.data.fields.rank;
        if (typeof fm === "string" && fm) { showErr(box, fm); say("Please check the rank"); } else general.textContent = msgOf(res, "We could not save the rank. Please try again.");
      });
    });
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
  function addDialog(opener) {
    if (!S || !S.site) return;
    var site = S.site, list = rankList(S.data), view = openDialog("Add distributor", opener), body = view.body;
    var form = h("form", "ds-form"); form.setAttribute("novalidate", "novalidate");
    add(body, h("p", "ds-dlg-lead", "Add one person to your list. Their username and mobile number are what they type to claim their account."));
    var f = {
      username: labelled("ds-add-username", "Username", textBox("ds-add-username", { max: 80 })),
      mobile: labelled("ds-add-mobile", "Mobile number", textBox("ds-add-mobile", { type: "tel", mode: "tel", max: 20, ph: "9XX XXX XXXX" })),
      first_name: labelled("ds-add-first", "First name", textBox("ds-add-first", { max: 60 })),
      last_name: labelled("ds-add-last", "Last name", textBox("ds-add-last", { max: 60 }))
    };
    phoneBox(f.mobile.input);
    var typeSel = selectOf("ds-add-type", [["distributor", "Distributor"], ["member", "Member"]], "distributor");
    var rankSel = selectOf("ds-add-rank", [["", "No rank"]].concat(list), "");
    var typeBox = labelled("ds-add-type-in", "Type", h("div", "ds-rank")), rankBox = labelled("ds-add-rank-in", "Rank", h("div", "ds-rank"));
    typeBox.input.appendChild(typeSel); rankBox.input.appendChild(rankSel);
    f.sponsor_username = labelled("ds-add-sponsor", "Sponsor username", textBox("ds-add-sponsor", { max: 80 }), "Optional. The username of the person who sponsored them.");
    f.diamond_username = labelled("ds-add-diamond", "Diamond username", textBox("ds-add-diamond", { max: 80 }), "Optional. The username of their assigned Diamond.");
    var general = h("p", "ds-ferr"); general.setAttribute("role", "alert");
    var save = h("button", "no-btn no-btn-primary", "Add distributor"), cancel = h("button", "no-btn no-btn-ghost", "Cancel");
    save.setAttribute("type", "submit"); cancel.setAttribute("type", "button");
    cancel.addEventListener("click", function () { closeDialog(true); });
    add(form, f.username.wrap, f.mobile.wrap, add(h("div", "ds-two"), f.first_name.wrap, f.last_name.wrap), add(h("div", "ds-two"), typeBox.wrap, rankBox.wrap), f.sponsor_username.wrap, f.diamond_username.wrap, general, add(h("div", "ds-dlg-actions"), save, cancel));
    add(body, form);
    combo(typeSel, "Type", null); combo(rankSel, "Rank", null);
    var mine = token;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (save.disabled) return;
      var payload = { username: f.username.input.value.trim(), mobile: window.NOPhone ? window.NOPhone.body(f.mobile.input.value) : f.mobile.input.value.trim(), first_name: f.first_name.input.value.trim(), last_name: f.last_name.input.value.trim(),
        type: typeSel.value, rank: rankSel.value, sponsor_username: f.sponsor_username.input.value.trim(), diamond_username: f.diamond_username.input.value.trim() };
      Object.keys(f).forEach(function (k) { showErr(f[k], ""); }); general.textContent = "";
      save.disabled = true; save.textContent = "Adding…";
      D.call("POST", "/sites/" + site + "/members/distributors/", payload, true).then(function (res) {
        if (mine !== token || res.status === 401 || !DLG) return;
        save.disabled = false; save.textContent = "Add distributor";
        if (res.ok) { closeDialog(true); flash("Added"); say("Distributor added"); if (S) { S.page = 1; read(); } return; }
        var fields = res.data && res.data.fields || {}, shown = false, first = null;
        Object.keys(fields).forEach(function (k) {
          var key = k === "type" ? null : k;
          if (key && f[key] && typeof fields[k] === "string") { showErr(f[key], fields[k]); shown = true; first = first || f[key]; }
          else if (k === "type" && typeof fields[k] === "string") { showErr(typeBox, fields[k]); shown = true; }
          else if (k === "rank" && typeof fields[k] === "string") { showErr(rankBox, fields[k]); shown = true; }
        });
        if (!shown) general.textContent = msgOf(res, "We could not add this distributor. Please try again.");
        else if (first) first.input.focus();
        say(shown ? "Please check the highlighted boxes" : "The distributor was not added");
      });
    });
    f.username.input.focus();
  }

  function uploadDialog(opener) {
    if (!S || !S.site) return;
    var site = S.site, view = openDialog("Upload list", opener), body = view.body, text = "", mine = token;
    add(body, h("p", "ds-dlg-lead", "Upload a CSV file with one distributor on each line: username, mobile, first name, last name, type (Member or Distributor), rank, sponsor username and diamond username. The first line is a header row. Up to 1 MB. A username already in your list is updated, not doubled; a mobile already used by someone else is refused. Someone who has already claimed is left as they are."));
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
    add(acts, headBtn("Upload list", "ghost", "up", function (b) { uploadDialog(b); }), headBtn("Add distributor", "primary", "plus", function (b) { addDialog(b); }));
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
      drawChips(); drawBody(); say("Distributors updated");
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
  /* The Edit dialog of an unclaimed row (LEGACY-DIST-EDIT, z8uq9mqbt3; Coach Ed 2026-12-07): the Add form's First name, Last name and Mobile number. The list never has the full number, so Mobile starts
     empty with the masked one as a hint; it is sent only when typed, so an empty box changes the name alone. Save posts members/distributors/<invite_id>/edit/ and the row is replaced by the answer. */
  function splitName(name) {
    var t = String(name || "").trim().replace(/\s+/g, " "), i = t.indexOf(" ");
    return i < 0 ? [t, ""] : [t.slice(0, i), t.slice(i + 1)];
  }
  function fieldMsg(v) { return typeof v === "string" ? v : (Array.isArray(v) && typeof v[0] === "string" ? v[0] : ""); }
  function editDialog(r, opener, done) {
    if (!S || !S.site || typeof r.invite_id !== "string") return;
    var site = S.site, view = openDialog("Edit distributor", opener), body = view.body, mine = token, nm = splitName(r.name);
    var form = h("form", "ds-form"); form.setAttribute("novalidate", "novalidate");
    add(body, h("p", "ds-dlg-lead", "Change the name or mobile number of " + (r.username || "this distributor") + ". Their username, rank, sponsor and Diamond stay as they are."));
    var masked = typeof r.mobile_masked === "string" ? r.mobile_masked : "";
    var f = {
      mobile: labelled("ds-edit-mobile", "Mobile number", textBox("ds-edit-mobile", { type: "tel", mode: "tel", max: 20, ph: "9XX XXX XXXX" }), (masked ? "Now " + masked + ". " : "") + "Leave empty to keep it."),
      first_name: labelled("ds-edit-first", "First name", textBox("ds-edit-first", { max: 60 })),
      last_name: labelled("ds-edit-last", "Last name", textBox("ds-edit-last", { max: 60 }))
    };
    f.first_name.input.value = nm[0]; f.last_name.input.value = nm[1];
    phoneBox(f.mobile.input);
    var general = h("p", "ds-ferr"); general.setAttribute("role", "alert");
    var save = h("button", "no-btn no-btn-primary", "Save changes"), cancel = h("button", "no-btn no-btn-ghost", "Cancel");
    save.setAttribute("type", "submit"); cancel.setAttribute("type", "button");
    cancel.addEventListener("click", function () { closeDialog(true); });
    add(form, f.mobile.wrap, add(h("div", "ds-two"), f.first_name.wrap, f.last_name.wrap), general, add(h("div", "ds-dlg-actions"), save, cancel));
    add(body, form);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (save.disabled) return;
      var typed = window.NOPhone ? window.NOPhone.body(f.mobile.input.value) : f.mobile.input.value.trim();
      var payload = { first_name: f.first_name.input.value.trim(), last_name: f.last_name.input.value.trim() };
      if (typed) payload.mobile = typed;
      Object.keys(f).forEach(function (k) { showErr(f[k], ""); }); general.textContent = "";
      save.disabled = true; save.textContent = "Saving…";
      D.call("POST", "/sites/" + site + "/members/distributors/" + encodeURIComponent(r.invite_id) + "/edit/", payload, true).then(function (res) {
        if (mine !== token || res.status === 401 || !DLG) return;
        save.disabled = false; save.textContent = "Save changes";
        if (res.ok && res.data && typeof res.data === "object") { closeDialog(true); done(res.data); flash("Distributor saved"); say("Distributor saved"); return; }
        if (res.status === 404) { closeDialog(false); flash("That distributor is no longer on your list", "error"); if (S) read(); return; }
        var fields = res.data && res.data.fields || {}, shown = false, first = null;
        Object.keys(fields).forEach(function (k) {
          var m = fieldMsg(fields[k]);
          if (f[k] && m) { showErr(f[k], m); shown = true; first = first || f[k]; }
        });
        if (!shown) general.textContent = msgOf(res, "We could not save this distributor. Please try again.");
        else if (first) first.input.focus();
        say(shown ? "Please check the highlighted boxes" : "The distributor was not saved");
      });
    });
    /* nothing is selected on open: focus goes to the first box with the caret at the end, the text unselected */
    f.first_name.input.focus();
    try { var L = f.first_name.input.value.length; f.first_name.input.setSelectionRange(L, L); } catch (x) { /* not a text box here */ }
  }
  function row(r, list) {
    var tr = h("tr"), name = typeof r.name === "string" ? r.name.trim() : "", user = typeof r.username === "string" ? r.username : "", claimed = !!r.claimed_at;
    var who = h("div", "ds-who"), av = h("span", "ds-av ds-av-" + tone(user), initials(name || user)); av.setAttribute("aria-hidden", "true");
    var id = h("span", "ds-id");
    add(id, h("span", "ds-user", user), h("span", "ds-name" + (name ? "" : " is-blank"), name || "No name"));
    add(who, av, id);
    var st = h("span", "ds-statuscell");
    add(st, claimed ? h("span", "chip chip-ok", "Claimed") : h("span", "chip chip-neutral", "Not yet claimed"), claimed ? h("span", "ds-when-inline", day(r.claimed_at)) : null); /* on a desktop the date sits under the chip; the phone card has its own "Claimed on" line */
    var type = h("span", "chip chip-neutral", r.membership_type === "member" ? "Member" : "Distributor"); /* the claimed Member's type; an unclaimed invite is a Distributor (Coach Ed, 2026-12-01) */
    var when = claimed ? h("span", "", day(r.claimed_at)) : h("span", "ds-none", "–");
    var rankTd = rankCell(r, list, function (opener) {
      rankDialog(r, list, opener, function (nr) {
        if (typeof nr.rank !== "undefined") r.rank = nr.rank;
        if (typeof nr.rank_label !== "undefined") r.rank_label = nr.rank_label;
        var fresh = row(r, list); if (tr.parentNode) { tr.parentNode.insertBefore(fresh, tr); tr.parentNode.removeChild(tr); }
        var nb = fresh.querySelector ? fresh.querySelector(".ds-rank-btn") : null; if (nb && nb.focus) nb.focus();
      });
    }, function (opener) {
      editDialog(r, opener, function (nr) {
        Object.keys(nr).forEach(function (k) { r[k] = nr[k]; });
        var fresh = row(r, list); if (tr.parentNode) { tr.parentNode.insertBefore(fresh, tr); tr.parentNode.removeChild(tr); }
        var nb = fresh.querySelector ? fresh.querySelector(".ds-edit-btn") : null; if (nb && nb.focus) nb.focus();
      });
    });
    var sp = person(r.sponsor_username, r.sponsor_name), di = person(r.diamond_username, r.diamond_name);
    var LABELS = { "ds-c-who": "", "ds-c-type": "", "ds-c-sponsor": "Sponsor", "ds-c-diamond": "Diamond", "ds-c-mobile": "Mobile", "ds-c-state": "Status", "ds-c-when": "Claimed on" };
    [["ds-c-who", who], ["ds-c-type", type], ["ds-c-rank", rankTd], ["ds-c-sponsor", h("span", sp === "-" ? "ds-none" : "", sp)], ["ds-c-diamond", h("span", di === "-" ? "ds-none" : "", di)], ["ds-c-mobile", h("span", "ds-mobile", typeof r.mobile_masked === "string" ? r.mobile_masked : "")], ["ds-c-state", st], ["ds-c-when", when]].forEach(function (x) {
      if (x[0] === "ds-c-rank") { add(tr, x[1]); return; }
      var td = h("td", x[0]); td.setAttribute("data-label", LABELS[x[0]]);
      add(tr, add(td, x[1]));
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
      add(box, h("p", "ds-empty", any ? "No one matches this search or filter." : "No distributors have been invited yet.")); return;
    }
    var t = h("table", "ds-table"), hd = h("thead"), tr = h("tr"), tbd = h("tbody");
    ["Distributor", "Type", "Rank", "Sponsor", "Diamond", "Mobile", "Status"].forEach(function (x) { var th = h("th", "", x); th.setAttribute("scope", "col"); add(tr, th); });
    var list = rankList(d); rows.forEach(function (r) { add(tbd, row(r, list)); });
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
