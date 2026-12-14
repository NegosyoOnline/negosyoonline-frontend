/* The one contact editor (CONTACT-PANEL-EDIT, ClickUp z8uq9mtbwh; Coach Ed, 2026-12-13): the sheet the Contacts page and the SMS "Contact" panel both
   open. This file and css/contact-editor.css are byte for byte the same in the dash and the storefront (tests/contact-editor.test.ts holds them).

   window.NOContactEditor.open(options) draws the sheet and returns close(). Options:
     D          the page's call/el helper (window.NODash)
     base       "/sites/{site}/contacts/"
     site       the site id (used for the rank route)
     contactId  the contact to update; null or absent adds one ("Save as contact")
     prefill    { first_name, last_name, mobile } for a new contact
     displayName  the conversation's name: it fills First and Last of a new contact that has no first_name
     groups     the groups list when the caller has it; read from base + "groups/" otherwise
     opener     the button that opened the sheet: focus returns to it, and the sheet is mounted beside its page
     uplineOnly true for the store owner's "Update upline" action: the sheet is Sponsor and Diamond and nothing else
     rank       true where the owner sets a distributor's rank (the Santé store owner); rankNow is the rank the list shows
     onSaved    (contact, message) after a save; the contact is the API's answer, with rank and rank_label when the rank was saved
     onGone     the contact is no longer there
   Only what the API returns is shown: a distributor's answer has no main_group, so the sheet is name, mobile and groups. */
(function () {
  "use strict";
  var DOWN = "We could not reach your contacts. Please try again.";
  var current = null, uid = 0;

  function str(v) { return typeof v === "string" ? v : ""; }
  function msgOf(res) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : DOWN; }
  function codeOf(res) { var d = res && res.data; return d ? str(d.error) || str(d.code) : ""; }
  function fieldOf(res, name) {
    var f = res && res.data && res.data.fields, v = f && f[name];
    if (Array.isArray(v)) v = v[0];
    return str(v);
  }
  function listOf(res) { var d = res && res.data; return Array.isArray(d) ? d : (d && Array.isArray(d.results) ? d.results : []); }
  /* The mobile box's countries (CONTACT-UPDATE-FIXES-2): the sign-in page's list, [iso, name, dial, min, max]; the storefront test holds it to
     src/views/sante/countries.ts. The Philippines is the default and groups as 9XX XXX XXXX. */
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
  function countryOf(iso) { return COUNTRIES.filter(function (c) { return c[0] === iso; })[0] || COUNTRIES[0]; }
  function onlyDigits(raw) { return str(raw).replace(/\D/g, ""); }
  /* the national number: no country code, no leading 0 */
  function national(iso, raw) {
    var c = countryOf(iso), d = onlyDigits(raw);
    if (c[0] === "PH") { if (d.slice(0, 3) === "639") d = d.slice(2); else if (d.charAt(0) === "0") d = d.slice(1); return d.slice(0, 10); }
    if (d.indexOf(c[2]) === 0 && d.length > c[4]) d = d.slice(c[2].length);
    if (d.charAt(0) === "0") d = d.slice(1);
    return d.slice(0, c[4]);
  }
  function shownMobile(iso, raw) {
    var d = national(iso, raw);
    return iso === "PH" ? [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(" ") : d;
  }
  /* "+CC..." as the country it belongs to and the rest (country codes are prefix-free); null when no listed country matches */
  function splitPlus(raw) {
    if (str(raw).trim().charAt(0) !== "+") return null;
    var d = onlyDigits(raw), hit = COUNTRIES.filter(function (c) { return d.indexOf(c[2]) === 0; })[0];
    return hit ? { iso: hit[0], rest: d.slice(hit[2].length) } : null;
  }
  /* what the API takes: "0" + ten digits in the Philippines (as before), +CC and the digits elsewhere, "" when there are none */
  function mobileBody(iso, raw) {
    if (str(raw).trim().charAt(0) === "+") return onlyDigits(raw) ? "+" + onlyDigits(raw) : "";
    var d = national(iso, raw);
    return d ? (iso === "PH" ? "0" + d : "+" + countryOf(iso)[2] + d) : "";
  }
  function mobileKey(iso, raw) { return mobileBody(iso, raw).replace(/^0/, "+63"); }
  function idsKey(list) { return list.map(String).sort().join("\u0001"); }
  function isMain(m) { return !!(m && typeof m === "object" && (Array.isArray(m.kinds) || m.kind || m.kind_label)); }
  /* Prospect, Affiliate, Member, Distributor (CONTACT-UPDATE-FIXES-1); an option the server marks disabled is shown and cannot be picked */
  var KIND_ORDER = ["prospect", "affiliate", "member", "distributor"];
  function kindOptions(mg) {
    function at(o) { var i = KIND_ORDER.indexOf(o[0]); return i < 0 ? KIND_ORDER.length : i; }
    return (mg.kinds || []).map(function (k) { return [str(k.code), str(k.label), k.disabled === true, str(k.disabled_note)]; }).filter(function (o) { return o[0]; }).sort(function (a, b) { return at(a) - at(b); });
  }
  /* Ranks in ladder order: every choice but Member and Distributor. */
  function ladderRanks(mg) {
    var out = [];
    (mg.choices || []).forEach(function (g) { (g.options || []).forEach(function (o) { if (o.code !== "member" && o.code !== "distributor") out.push([String(o.code), String(o.label)]); }); });
    return out;
  }
  function uplineLine(name, user) { return user ? (name ? name + " " : "") + "(@" + user + ")" : "None"; }
  function candidateText(r) { return (r.name ? r.name + " " : "") + "@" + r.username + (r.rank_label ? " - " + r.rank_label : ""); }

  /* A conversation's name as First and Last: the last word is Last. "Customer" and a phone number (masked or not) are not names. */
  function namesFrom(display) {
    var words = str(display).trim().split(/\s+/), all = words.join(" ");
    if (all.toLowerCase() === "customer" || /^(?=.*\d)[\d\s+().*•·xX-]+$/.test(all)) return ["", ""];
    var last = words.length > 1 ? words.pop() : "";
    return [words.join(" "), last];
  }
  function newContact(o) {
    var c = Object.assign({}, o.prefill);
    if (str(c.first_name).trim()) return c;
    var names = namesFrom(o.displayName);
    if (names[0]) { c.first_name = names[0]; c.last_name = names[1] || c.last_name; }
    return c;
  }

  function maker(D) { return function (tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }; }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

  /* ---------- house dropdown: a text box with its own list, never a native select ----------
     c = { id, label, options() -> [[value, text]], value() -> current value ("" for none), pick(value), placeholder, onType(q) } */
  function comboBox(D, c) {
    var h = maker(D);
    var wrap = h("div", "ce-combo"), box = h("div", "ce-combo-box"), panel = h("div", "ce-combo-panel"), rows = [], active = -1, typed = "";
    var input = D.el("input", { id: c.id, "class": "ce-combo-input", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": c.id + "-list" });
    if (c.label) input.setAttribute("aria-label", c.label);
    if (c.placeholder) input.setAttribute("placeholder", c.placeholder);
    panel.setAttribute("id", c.id + "-list"); panel.setAttribute("role", "listbox"); panel.hidden = true;
    add(box, input, h("span", "ce-caret")); add(wrap, box, panel);
    function chosen() {
      var v = c.value(), hit = c.options().filter(function (op) { return op[0] === v; })[0];
      if (c.closed) return c.closed(v);
      return hit && v !== "" ? hit[1] : "";
    }
    function isOpen() { return !panel.hidden; }
    function mark(i) {
      active = i;
      rows.forEach(function (r, k) { r.node.classList.toggle("is-active", k === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].node.id); else input.removeAttribute("aria-activedescendant");
    }
    function draw() {
      clear(panel); rows = [];
      var count = 0;
      c.options().forEach(function (op) {
        if (typed && !c.onType && op[1].toLowerCase().indexOf(typed) < 0) return;
        var on = op[0] === c.value();
        var row = h("div", "ce-opt" + (on ? " is-selected" : ""), op[1]);
        row.setAttribute("id", c.id + "-opt-" + count++); row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(on));
        if (op[2]) {
          row.classList.add("is-disabled"); row.setAttribute("aria-disabled", "true");
          if (op[3]) row.appendChild(h("span", "ce-opt-note", op[3]));
          panel.appendChild(row); return;
        }
        function choose() { c.pick(op[0]); shut(); input.focus(); }
        row.addEventListener("click", choose);
        rows.push({ node: row, choose: choose }); panel.appendChild(row);
      });
      if (!rows.length) panel.appendChild(h("div", "ce-opt is-none", "No matches"));
      mark(-1);
    }
    function place() {
      if (!box.getBoundingClientRect || !panel.style) return;
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 200 && r.top > below;
      var width = c.wide ? Math.min(c.wide, window.innerWidth - 16) : r.width;
      panel.style.left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) + "px"; panel.style.width = width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(280, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onScroll(e) { if (!panel.contains || !panel.contains(e.target)) shut(); }
    function onDoc(e) { if (!wrap.contains || !wrap.contains(e.target)) shut(); }
    function show() {
      if (isOpen()) return;
      panel.hidden = false; wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true");
      if (c.search) { input.value = ""; input.setAttribute("placeholder", "Search"); }
      draw(); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      panel.hidden = true; wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); typed = ""; input.value = chosen(); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    box.addEventListener("click", function () { show(); input.focus(); });
    input.addEventListener("input", function () {
      typed = input.value.trim().toLowerCase(); show(); draw();
      if (c.onType) c.onType(input.value.trim());
    });
    input.addEventListener("keydown", function (e) {
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && input.value !== "" && input.value === chosen()) input.value = "";
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (e.key === "Enter") { e.preventDefault(); if (isOpen() && active >= 0) rows[active].choose(); else show(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { show(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, len = rows.length;
      if (len) mark(active < 0 ? (d > 0 ? 0 : len - 1) : (active + d + len) % len);
    });
    input.value = chosen();
    var api = { wrap: wrap, input: input, shut: shut, sync: function () { input.value = chosen(); }, redraw: function () { if (isOpen()) draw(); } };
    return api;
  }

  /* The mobile box: the country picker and the number input, shared by the editor and the Contacts "+ Add contact" popup (CONTACT-UPDATE-FIXES-2).
     input may already sit in the page; raw is the stored number. body() is what the API takes; error(changed) is the line to show, "" when fine. */
  function mobileBox(D, input, raw) {
    var h = maker(D), id = input.getAttribute("id").replace(/mobile$/, "country");
    var moved = splitPlus(raw), iso = moved ? moved.iso : "PH";
    /* a number of no listed country stays as written, with its "+" */
    input.value = moved ? shownMobile(iso, moved.rest) : (str(raw).trim().charAt(0) === "+" ? str(raw).trim() : shownMobile(iso, raw));
    input.classList.add("ce-input");
    var control = h("div", "ce-phone");
    function placeholder() { input.setAttribute("placeholder", iso === "PH" ? "9XX XXX XXXX" : new Array(countryOf(iso)[4] + 1).join("X")); }
    var cc = comboBox(D, {
      id: id, label: "Country", search: true, wide: 340,
      options: function () { return COUNTRIES.map(function (k) { return [k[0], k[1] + " (+" + k[2] + ")"]; }); },
      value: function () { return iso; },
      closed: function (v) { return v + " +" + countryOf(v)[2]; },
      pick: function (v) { iso = v; cc.sync(); placeholder(); input.value = shownMobile(iso, input.value); }
    });
    cc.wrap.classList.add("ce-cc");
    if (input.parentNode) input.parentNode.insertBefore(control, input);
    add(control, cc.wrap, input);
    placeholder();
    input.addEventListener("input", function () {
      var typed = input.value, plus = splitPlus(typed);
      if (plus) { iso = plus.iso; cc.sync(); placeholder(); typed = plus.rest; }
      else if (typed.trim().charAt(0) === "+") return;
      var next = shownMobile(iso, typed);
      if (next === input.value) return;
      var at = input.selectionStart == null ? input.value.length : input.selectionStart, after = onlyDigits(input.value.slice(at)).length;
      input.value = next;
      if (document.activeElement !== input || !input.setSelectionRange) return;
      var pos = next.length;
      while (pos > 0 && after > 0) { pos--; if (/\d/.test(next.charAt(pos))) after--; }
      input.setSelectionRange(pos, pos);
    });
    function body() { return mobileBody(iso, input.value); }
    return {
      control: control, country: cc, body: body,
      key: function () { return mobileKey(iso, input.value); },
      error: function (changed) {
        if (!body()) return "Enter a mobile number.";
        if (changed && iso !== "PH" && input.value.trim().charAt(0) !== "+" && national(iso, input.value).length < countryOf(iso)[3]) return "Enter a complete mobile number.";
        return "";
      }
    };
  }

  function open(o) {
    if (current) current(false);
    var D = o.D, opener = o.opener || null, closed = false, combos = [], n = ++uid;
    var creating = o.contactId == null || o.contactId === "";

    var h = maker(D);
    function btn(label, kind) { var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost"), label); b.setAttribute("type", "button"); return b; }
    function busy(b, on) { if (on) { b.setAttribute("aria-busy", "true"); b.disabled = true; } else { b.removeAttribute("aria-busy"); b.disabled = false; } }

    /* ---------- the sheet ---------- */
    var host = (opener && opener.closest && opener.closest(".sms-app")) || (document.querySelector && document.querySelector(".sms-app")) || document.body;
    var overlay = h("div", "ce-overlay"), sheet = h("div", "ce-sheet"), titleId = "ce-title-" + n;
    var head = h("div", "ce-head"), heading = h("h2", "ce-title", o.uplineOnly ? "Update upline" : (creating ? "Save as contact" : "Update contact")), body = h("div", "ce-body"), foot = h("div", "ce-foot");
    var live = h("p", "ce-formerr"); live.setAttribute("role", "alert"); live.hidden = true;
    heading.setAttribute("id", titleId);
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", titleId); sheet.setAttribute("tabindex", "-1");
    /* A4 fix 4 (POPUP-CLOSE-X): no Cancel button; an X at the top right closes it the way Cancel did, and Save sits centred in the foot */
    var x = h("button", "ce-x", "\u00d7"), save = btn(o.uplineOnly ? "Save upline" : "Save contact", "primary");
    x.setAttribute("type", "button"); x.setAttribute("aria-label", "Close");
    x.addEventListener("click", function () { close(true); });
    save.disabled = true;
    add(head, heading, x); add(foot, save); add(sheet, head, body, live, foot); add(overlay, sheet);

    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      if (e.key !== "Tab" || !sheet.querySelectorAll) return;
      var items = Array.prototype.filter.call(sheet.querySelectorAll("input, button"), function (x) { return !x.disabled && !x.hidden; });
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1], now = document.activeElement;
      if (e.shiftKey && (now === first || items.indexOf(now) === -1)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (now === last || items.indexOf(now) === -1)) { e.preventDefault(); first.focus(); }
    }
    function close(returnFocus) {
      if (closed) return;
      closed = true; current = null;
      combos.forEach(function (c) { c.shut(); });
      document.removeEventListener("keydown", onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (returnFocus && opener && opener.focus) opener.focus();
    }
    current = close;
    host.appendChild(overlay);
    document.addEventListener("keydown", onKey);
    if (sheet.focus) sheet.focus(); /* the sheet, never a field: no keyboard pops up on a phone */

    function formError(text) { live.textContent = text; live.hidden = !text; }

    function combo(c) { var api = comboBox(D, c); combos.push(api); return api; }

    /* ---------- fields ---------- */
    var fields = {}; /* API field name -> { err, input } for inline errors */
    function errorLine(id) { var p = h("p", "ce-error"); p.setAttribute("id", id); p.setAttribute("role", "alert"); p.hidden = true; return p; }
    function showErr(entry, text) {
      entry.err.textContent = text; entry.err.hidden = !text;
      if (!entry.input) return;
      if (text) entry.input.setAttribute("aria-invalid", "true"); else entry.input.removeAttribute("aria-invalid");
    }
    /* name: the API field; control: the node drawn under the label; input: what takes the focus and aria-invalid */
    function field(name, label, control, input, hint, required) {
      var box = h("div", "ce-field"), lab = h("label", "ce-label", label), err = errorLine("ce-" + n + "-" + name + "-err");
      if (input) { lab.setAttribute("for", input.getAttribute("id")); input.setAttribute("aria-describedby", err.getAttribute("id")); }
      if (required) { var star = h("span", "ce-req", " *"); star.setAttribute("aria-hidden", "true"); lab.appendChild(star); if (input) input.setAttribute("aria-required", "true"); }
      add(box, lab, control, hint ? h("p", "ce-hint", hint) : null, err);
      fields[name] = { err: err, input: input };
      return box;
    }
    function textInput(name, value, extra) {
      var a = { id: "ce-" + n + "-" + name, "class": "ce-input", type: "text", autocomplete: "off" };
      for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) a[k] = extra[k];
      var i = D.el("input", a); i.value = value || "";
      return i;
    }
    function section(title) { var s = h("section", "ce-section"); if (title) s.appendChild(h("h3", "ce-h3", title)); return s; }

    function fail(name, text) {
      var f = fields[name];
      if (!f) return false;
      showErr(f, text);
      return true;
    }
    function answered(res) {
      var shown = false;
      ["first_name", "last_name", "mobile", "username", "main_group", "groups", "sponsor_username", "diamond_username"].forEach(function (name) {
        var t = fieldOf(res, name) || (name === "username" ? fieldOf(res, "referral_username") : "");
        if (t && fail(name, t)) shown = true;
      });
      if (codeOf(res) === "auto_group") { fail("groups", msgOf(res)); return; }
      if (codeOf(res) === "already_exists") { fail("mobile", "That number is already a contact."); shown = true; }
      if (!shown) formError(msgOf(res));
      var bad = sheet.querySelector && sheet.querySelector('[aria-invalid="true"]');
      if (bad && bad.focus) bad.focus();
    }
    function done(data, message) { close(true); if (o.onSaved) o.onSaved(data, message); }
    /* ---------- "Update upline": Sponsor and Diamond (OWNER-TRANSFER-SPONSOR-DIAMOND; its own sheet, CONTACT-UPDATE-FIXES-1) ---------- */
    function uplineForm(c) {
      var mg = isMain(c.main_group) ? c.main_group : null;
      var owner = mg && typeof mg.invite_id === "string" && mg.invite_id ? { invite_id: mg.invite_id } : (mg && mg.member_id ? { member_id: mg.member_id } : null);
      clear(body);
      if (!owner) { formError("This contact has no upline to set."); return; }
      /* the server searches the store's people as the owner types */
      var upline = [], up = mg.upline && typeof mg.upline === "object" ? mg.upline : {}, usec = section("");
      var name = (str(c.first_name) + " " + str(c.last_name)).trim();
      if (name) usec.appendChild(h("p", "ce-hint", name));
      ["sponsor", "diamond"].forEach(function (k) {
        var Cap = k === "sponsor" ? "Sponsor" : "Diamond";
        var row = { kind: k, orig: str(up[k + "_username"]), value: str(up[k + "_username"]), name: str(up[k + "_name"]), found: [] };
        var seq = 0, timer = null, dd, labels = {};
        if (row.orig) labels[row.orig] = uplineLine(row.name, row.orig);
        function options() {
          var out = [["", "No " + k]], seen = { "": 1 };
          function opt(v) { if (v && !seen[v]) { seen[v] = 1; out.push([v, labels[v]]); } }
          opt(row.value); opt(row.orig);
          row.found.forEach(opt);
          return out;
        }
        dd = combo({
          id: "ce-" + n + "-" + k + "_username", placeholder: "No " + k, options: options,
          value: function () { return row.value; },
          pick: function (v) { row.value = v; dd.sync(); },
          onType: function (q) {
            var mine = ++seq;
            if (timer) clearTimeout(timer);
            if (!q) { row.found = []; dd.redraw(); return; }
            timer = setTimeout(function () {
              if (closed) return;
              var b = { field: k, q: q }; for (var key in owner) b[key] = owner[key];
              D.call("POST", o.base + "upline/candidates/", b, true).then(function (res) {
                if (closed || mine !== seq || res.status === 401) return;
                row.found = [];
                (res.ok ? listOf(res) : []).forEach(function (r) { if (r && str(r.username)) { labels[r.username] = candidateText(r); row.found.push(r.username); } });
                dd.redraw();
              });
            }, 250);
          }
        });
        add(usec, field(k + "_username", Cap, dd.wrap, dd.input, "Now: " + uplineLine(row.name, row.orig)));
        upline.push(row);
      });
      body.appendChild(usec);

      save.disabled = false;
      save.addEventListener("click", function () {
        formError(""); for (var key in fields) showErr(fields[key], "");
        var sent = {};
        upline.forEach(function (r) { if (r.value !== r.orig) sent[r.kind + "_username"] = r.value; });
        if (!Object.keys(sent).length) { close(true); return; }
        busy(save, true);
        D.call("PATCH", o.base + encodeURIComponent(o.contactId) + "/", sent, true).then(function (res) {
          if (closed || res.status === 401) return;
          busy(save, false);
          if (res.ok) { done(res.data || {}, "Upline saved."); return; }
          if (res.status === 404) { close(false); if (o.onGone) o.onGone(); return; }
          answered(res);
        });
      });
    }

    /* ---------- the form ---------- */
    function form(c, groups) {
      var mg = isMain(c.main_group) ? c.main_group : null;
      var mobile = textInput("mobile", "", { inputmode: "tel" }), mb = mobileBox(D, mobile, c.mobile);
      combos.push(mb.country);
      var orig = { first_name: str(c.first_name).trim(), last_name: str(c.last_name).trim(), mobile: mb.key() };
      var have = (Array.isArray(c.groups) ? c.groups : []).map(function (g) { return g && typeof g === "object" ? g.id : g; }).filter(function (id) { return id != null; });
      var origGroups = idsKey(have);

      var first = textInput("first_name", orig.first_name), last = textInput("last_name", orig.last_name);
      var who = section("");
      var names = h("div", "ce-two");
      add(names, field("first_name", "First name", first, first, null, true), field("last_name", "Last name", last, last));
      add(who, names, field("mobile", "Mobile number", mb.control, mobile, "One contact per number.", true));

      /* username, main group, rank */
      var account = null, username = null, origUser = mg ? str(mg.username) : "", kind = mg ? str(mg.kind) : "";
      /* no Affiliate, Member or Distributor type reads Prospect */
      if (mg && !kind && (mg.kinds || []).some(function (k) { return k.code === "prospect"; })) kind = "prospect";
      var origKind = kind;
      var rank = null, origRank = "", rankValue = "", rankBox = null;
      if (mg) {
        account = section("Account");
        if ((typeof mg.member_id === "string" && mg.member_id) || (typeof mg.invite_id === "string" && mg.invite_id)) {
          username = textInput("username", origUser, { maxlength: "80", autocapitalize: "none", spellcheck: "false" });
          add(account, field("username", "Username", username, username, "Their referral link uses this username. Changing it stops old links."));
        }
        var pending = mg.pending_claim === true, mainLabel = pending ? "Main group (Legacy list)" : "Main group";
        if (mg.editable === true && kindOptions(mg).length) {
          var kc = combo({ id: "ce-" + n + "-main_group", options: function () { return kindOptions(mg); }, value: function () { return kind; }, pick: function (v) { kind = v; kc.sync(); paintRank(); } });
          add(account, field("main_group", mainLabel, kc.wrap, kc.input, pending && str(mg.note) ? mg.note : null));
        } else {
          var locked = h("span", "ce-chip ce-locked", str(mg.kind_label) || str(mg.group) || str(mg.choice_label) || "Member");
          locked.setAttribute("data-locked", "main");
          add(account, field("main_group", "Main group", locked, null, str(mg.note) || null));
        }
        var ranks = o.rank && typeof mg.invite_id === "string" && mg.invite_id ? ladderRanks(mg) : [];
        if (ranks.length) {
          var known = function (v) { return ranks.some(function (r) { return r[0] === v; }); };
          origRank = rankValue = known(mg.rank) ? mg.rank : (known(o.rankNow) ? o.rankNow : (known(mg.choice) ? mg.choice : ""));
          rank = combo({ id: "ce-" + n + "-rank", options: function () { return [["", "No rank"]].concat(ranks); }, value: function () { return rankValue; }, pick: function (v) { rankValue = v; rank.sync(); } });
          rank.input.setAttribute("placeholder", "No rank");
          rankBox = field("rank", "Rank", rank.wrap, rank.input);
          add(account, rankBox);
          paintRank();
        }
      }
      function paintRank() { if (rankBox) rankBox.hidden = kind !== "distributor"; }

      /* groups: the house dropdown adds, each chosen group is a removable chip. A built-in group is the main group: kept, never listed. */
      var list = (groups || []).filter(function (g) { return g && g.id != null; });
      var builtinIds = list.filter(function (g) { return g.builtin === true; }).map(function (g) { return String(g.id); });
      var kept = have.filter(function (id) { return builtinIds.indexOf(String(id)) >= 0; });
      var picked = have.filter(function (id) { return builtinIds.indexOf(String(id)) < 0; });
      var choosable = list.filter(function (g) { return g.builtin !== true; });
      function nameById(id) {
        var all = list.concat(Array.isArray(c.groups) ? c.groups : []), hit = all.filter(function (g) { return g && String(g.id) === String(id); })[0];
        return hit ? String(hit.name) : String(id);
      }
      var chips = h("div", "ce-chips");
      var adder = combo({
        id: "ce-" + n + "-groups", placeholder: "Add a group",
        options: function () { return choosable.filter(function (g) { return !picked.some(function (p) { return String(p) === String(g.id); }); }).map(function (g) { return [String(g.id), String(g.name)]; }); },
        value: function () { return ""; },
        pick: function (v) {
          var g = choosable.filter(function (x) { return String(x.id) === v; })[0];
          if (g) { picked.push(g.id); paintChips(); }
        }
      });
      function paintChips() {
        clear(chips);
        picked.forEach(function (id) {
          var chip = h("span", "ce-chip", nameById(id)), x = h("button", "ce-chip-x", "×");
          x.setAttribute("type", "button"); x.setAttribute("aria-label", "Remove " + nameById(id));
          x.addEventListener("click", function (e) {
            if (e && e.stopPropagation) e.stopPropagation();
            picked = picked.filter(function (p) { return String(p) !== String(id); }); paintChips(); adder.input.focus();
          });
          chip.appendChild(x); chips.appendChild(chip);
        });
        chips.hidden = !picked.length;
      }
      paintChips();
      var gbox = h("div", "ce-groups");
      add(gbox, chips, adder.wrap);
      var gsec = section("");
      add(gsec, field("groups", "Groups", gbox, adder.input, choosable.length ? null : "No groups yet. Add one with New group."));

      clear(body);
      add(body, who, account, gsec);

      function changes() {
        var now = { first_name: first.value.trim(), last_name: last.value.trim(), mobile: mb.body() };
        var groupsNow = picked.concat(kept);
        var out = {};
        if (creating) {
          out = { first_name: now.first_name, last_name: now.last_name, mobile: now.mobile, groups: groupsNow };
          if (kind && kind !== origKind) out.main_group = kind;
          if (username && username.value.trim() !== origUser) out.username = username.value.trim();
          return out;
        }
        if (now.first_name !== orig.first_name) out.first_name = now.first_name;
        if (now.last_name !== orig.last_name) out.last_name = now.last_name;
        if (mb.key() !== orig.mobile) out.mobile = now.mobile;
        if (idsKey(groupsNow) !== origGroups) out.groups = groupsNow;
        if (kind && kind !== origKind) out.main_group = kind;
        if (username && username.value.trim() !== origUser) out.username = username.value.trim();
        return out;
      }
      function rankChanged() { return !!(rank && kind === "distributor" && rankValue !== origRank); }
      function saveRank(data, message) {
        D.call("POST", "/sites/" + o.site + "/members/distributors/" + encodeURIComponent(mg.invite_id) + "/rank/", { rank: rankValue }, true).then(function (res) {
          if (closed || res.status === 401) return;
          busy(save, false);
          if (res.ok && res.data) {
            data.rank = str(res.data.rank); data.rank_label = str(res.data.rank_label);
            done(data, message); return;
          }
          var text = res.status === 404 ? "That distributor is no longer on your list." : (fieldOf(res, "rank") || msgOf(res));
          fail("rank", text);
          if (o.onSaved) o.onSaved(data, message); /* the rest is already saved */
        });
      }

      save.disabled = false;
      save.addEventListener("click", function () {
        formError(""); for (var name in fields) showErr(fields[name], "");
        var sent = changes(), ok = true;
        if (!first.value.trim()) { fail("first_name", "Enter a first name"); ok = false; }
        var bad = mb.error(creating || mb.key() !== orig.mobile);
        if (bad) { fail("mobile", bad); ok = false; }
        if (username && origUser && !username.value.trim()) { fail("username", "Enter a username."); ok = false; }
        if (!ok) { (!first.value.trim() ? first : (bad ? mobile : username)).focus(); return; }
        var patch = Object.keys(sent).length > 0, ranked = rankChanged(), message = creating ? "Contact added." : "Contact saved.";
        if (!patch && !ranked) { close(true); return; }
        busy(save, true);
        if (!patch) { saveRank({ id: o.contactId }, message); return; }
        var path = creating ? o.base : o.base + encodeURIComponent(o.contactId) + "/";
        D.call(creating ? "POST" : "PATCH", path, sent, true).then(function (res) {
          if (closed || res.status === 401) return;
          if (res.ok) {
            var data = res.data || {};
            if (!ranked) { busy(save, false); done(data, message); return; }
            /* what is saved is the new starting point, so a second try sends only the rank */
            orig = { first_name: first.value.trim(), last_name: last.value.trim(), mobile: mb.key() };
            origGroups = idsKey(picked.concat(kept)); origKind = kind;
            if (username) origUser = username.value.trim();
            if (creating) { creating = false; o.contactId = data.id; } /* a second try must not add the contact again */
            saveRank(data, message);
            return;
          }
          busy(save, false);
          if (res.status === 404 && !creating) { close(false); if (o.onGone) o.onGone(); return; }
          answered(res);
        });
      });
    }

    /* ---------- reads ---------- */
    body.appendChild(h("p", "ce-hint", "Loading..."));
    function loadGroups() {
      if (o.uplineOnly) return Promise.resolve([]);
      if (Array.isArray(o.groups)) return Promise.resolve(o.groups);
      /* groups are optional: when they cannot be read the sheet still opens */
      return D.call("GET", o.base + "groups/", null, true).then(function (res) { return res.ok ? listOf(res) : []; });
    }
    function loadContact() {
      if (creating) return Promise.resolve({ ok: true, data: newContact(o) });
      return D.call("GET", o.base + encodeURIComponent(o.contactId) + "/", null, true);
    }
    Promise.all([loadContact(), loadGroups()]).then(function (got) {
      if (closed) return;
      var res = got[0];
      if (res.status === 401) return;
      if (res.status === 404) { close(false); if (o.onGone) o.onGone(); return; }
      if (!res.ok) { clear(body); formError(msgOf(res)); return; }
      if (o.uplineOnly) uplineForm(res.data || {}); else form(res.data || {}, got[1]);
    });

    return close;
  }

  window.NOContactEditor = { open: open, countries: COUNTRIES, mobileBox: mobileBox };
})();
