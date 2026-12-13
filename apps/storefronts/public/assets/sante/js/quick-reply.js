/* Quick reply templates (QUICK-REPLY-TEMPLATES, ClickUp z8uq9mtbu8), "just like in Pancake": the signed-in user's own private templates (shortcut and
   message) beside an SMS text box. One module, three pages: the dash (inbox-sms.js, inbox.js), the Santé store owner and the distributor
   (apps/storefronts public/assets/sante/js/quick-reply.js is the same file). The pages pass their own `call` (window.NODash or window.NOOwner), so this
   file never knows where the request goes. Routes: GET/POST <path>, PATCH/DELETE <path><id>/, with path "/sites/<id>/inquiries/sms/templates/".
   The icon stays hidden until the list answers, so a member, an affiliate, or a feature that is off (403 or 404) sees nothing.
   #{FIRST_NAME} is filled here from the chosen recipient's first name. Nothing is ever sent from here. Every word reaches the page through
   textContent only. No autofocus and no focus rings. Plain ES5. */
(function () {
  var TTL = 30000, VAR = "#{FIRST_NAME}", MAX = 160;
  var cache = {}, latest = {}, open = null;

  /* ---------- pure helpers ---------- */

  /* The first word of the recipient's name; "" for a number (no letters), a mask, or a stand-in word the pages use for an unnamed person. */
  function firstNameOf(name) {
    var t = String(name || "").trim();
    if (!t || !/[A-Za-zÀ-ɏ]/.test(t) || /[*•]/.test(t) || /^\+?\d/.test(t)) return "";
    var first = t.split(/\s+/)[0];
    return /^(member|contact|customer|unknown)$/i.test(first) ? "" : first;
  }
  /* The template with the placeholder filled; with no name it goes, with one space beside it, so no gap or " ," is left. */
  function fill(message, first) {
    var s = String(message || "");
    if (first) return s.split(VAR).join(first);
    var at = s.indexOf(VAR);
    while (at >= 0) {
      var from = at, to = at + VAR.length;
      if (s.charAt(from - 1) === " ") from--;
      else if (s.charAt(to) === " ") to++;
      else if (from === 0 && s.charAt(to) === "," ) { to++; if (s.charAt(to) === " ") to++; }
      s = s.slice(0, from) + s.slice(to);
      at = s.indexOf(VAR);
    }
    return s;
  }
  /* The "/word" the caret is in, at the start of the text or after a space: { start, end, query }, or null. */
  function slashAt(value, caret) {
    var before = String(value || "").slice(0, typeof caret === "number" ? caret : String(value || "").length);
    var m = /(^|\s)\/([A-Za-z0-9_-]{0,30})$/.exec(before);
    return m ? { start: before.length - m[2].length - 1, end: before.length, query: m[2] } : null;
  }
  /* The templates whose shortcut (and, with `words`, message) holds q; those starting with q come first. */
  function filterList(list, q, words) {
    var t = String(q || "").trim().toLowerCase(), head = [], rest = [];
    (Array.isArray(list) ? list : []).forEach(function (r) {
      var s = String(r.shortcut || "").toLowerCase();
      if (!t || s.indexOf(t) === 0) head.push(r);
      else if (s.indexOf(t) > 0 || (words && String(r.message || "").toLowerCase().indexOf(t) >= 0)) rest.push(r);
    });
    return head.concat(rest);
  }
  /* The words of a refused save: the server's field (shortcut or message) with its message, else its plain message. */
  function errorOf(res) {
    var d = (res && res.data) || {}, f = d.fields || {}, k = f.shortcut ? "shortcut" : f.message ? "message" : "";
    var text = k ? (Array.isArray(f[k]) ? f[k][0] : f[k]) : d.message;
    return { field: k, text: typeof text === "string" && text ? text : "That could not be saved. Please try again." };
  }
  /* `text` put over value[start..end]: { value, caret }. */
  function spliced(value, start, end, text) {
    var v = String(value || "");
    return { value: v.slice(0, start) + text + v.slice(end), caret: start + text.length };
  }

  /* ---------- page pieces ---------- */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.setAttribute("class", cls);
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function on(n, type, fn) { n.addEventListener(type, fn); return n; }
  function button(label, cls, fn) {
    var b = el("button", cls, label); b.setAttribute("type", "button");
    if (fn) on(b, "click", fn);
    return b;
  }
  function svg(d) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "2");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    p.setAttribute("d", d); s.appendChild(p);
    return s;
  }
  var BOLT = "M13 2L4 14h6l-1 8 9-12h-6z", PENCIL = "M4 20h4L19 9l-4-4L4 16zM14 6l4 4";

  /* ---------- the templates ---------- */

  /* cb(list, max) or cb(null) when the list cannot be read. A good answer is kept for TTL, so a redrawn reply box does not ask again. */
  function load(o, cb) {
    var c = cache[o.path];
    if (c && Date.now() - c.at < TTL) { cb(c.list, c.max); return; }
    o.call("GET", o.path, null, true).then(function (res) {
      if (!res.ok || !res.data || !Array.isArray(res.data.templates)) { cb(null); return; }
      cache[o.path] = { at: Date.now(), list: res.data.templates, max: res.data.max };
      cb(res.data.templates, res.data.max);
    });
  }
  function listOf(o) { return cache[o.path] ? cache[o.path].list : []; }
  function sorted(list) {
    return list.slice().sort(function (a, b) { var x = String(a.shortcut).toLowerCase(), y = String(b.shortcut).toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; });
  }
  function store(o, list) { cache[o.path] = { at: Date.now(), list: sorted(list), max: cache[o.path] ? cache[o.path].max : undefined }; }

  /* ---------- putting a template into the text box ---------- */

  /* The box and owner of the newest drawing with the same id: a thread that redrew while the popup was open gets the text in the box on screen. */
  function now(o) { return latest[o.id] || o; }
  function put(o, start, end, tpl) {
    var t = now(o), ta = t.ta;
    var text = fill(tpl.message, firstNameOf(t.firstName ? t.firstName() : ""));
    var v = ta.value || "";
    var s = typeof start === "number" ? start : typeof ta.selectionStart === "number" ? ta.selectionStart : v.length;
    var e = typeof end === "number" ? end : typeof ta.selectionEnd === "number" ? ta.selectionEnd : s;
    var r = spliced(v, s, e, text);
    ta.value = r.value;
    if (ta.setSelectionRange) { try { ta.setSelectionRange(r.caret, r.caret); } catch (x) { /* not selectable */ } }
    if (t.onChange) t.onChange();
    if (ta.focus) ta.focus();
  }

  /* ---------- the "/" suggestions ---------- */

  function suggestions(o) {
    var box = null, rows = [], found = [], at = null, active = 0;
    function shut() {
      if (box && box.parentNode) box.parentNode.removeChild(box);
      box = null; rows = []; found = []; at = null;
    }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); r.setAttribute("aria-selected", String(n === i)); });
    }
    function pick(i) {
      var tpl = found[i], where = at;
      shut();
      if (tpl && where) put(o, where.start, where.end, tpl);
    }
    function refresh() {
      var ta = o.ta;
      at = slashAt(ta.value, typeof ta.selectionStart === "number" ? ta.selectionStart : null);
      var list = at ? filterList(listOf(o), at.query, false) : [];
      if (!list.length || !ta.parentNode) { shut(); return; }
      found = list.slice(0, 6);
      if (!box) { box = el("div", "nq-sug"); box.setAttribute("role", "listbox"); box.setAttribute("aria-label", "Quick replies"); ta.parentNode.insertBefore(box, ta); }
      clear(box); rows = [];
      found.forEach(function (t, i) {
        var row = el("div", "nq-opt"); row.setAttribute("role", "option");
        row.appendChild(el("strong", "nq-short", "/" + t.shortcut)); row.appendChild(el("span", "nq-msg", t.message));
        on(row, "mousedown", function (e) { e.preventDefault(); }); /* the text box keeps the focus */
        on(row, "click", function () { pick(i); });
        rows.push(row); box.appendChild(row);
      });
      mark(0);
    }
    /* Registered before the page's own Enter-to-send: what the list takes is flagged (e.ibTaken) so the page leaves it alone. */
    function key(e) {
      if (!box || e.isComposing || e.keyCode === 229) return;
      var k = e.key;
      if (k === "ArrowDown" || k === "ArrowUp") mark((active + (k === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
      else if (k === "Enter" && !e.shiftKey || k === "Tab" && !e.shiftKey) pick(active);
      else if (k === "Escape") { shut(); if (e.stopPropagation) e.stopPropagation(); }
      else return;
      e.preventDefault(); e.ibTaken = true;
    }
    return { refresh: refresh, key: key, shut: shut };
  }

  /* ---------- the popup ---------- */

  function shutPopup() {
    if (!open) return;
    var p = open; open = null;
    if (p.node.parentNode) p.node.parentNode.removeChild(p.node);
    if (document.removeEventListener) document.removeEventListener("keydown", p.key, true);
  }

  function popup(o) {
    shutPopup();
    var mode = "list", editing = null, q = "", confirming = null, busy = false, err = "";
    var node = el("div", "nq-ov"), card = el("div", "nq-card"), head = el("div", "nq-head"), body = el("div", "nq-body");
    card.setAttribute("role", "dialog"); card.setAttribute("aria-modal", "true"); card.setAttribute("aria-label", "Your quick replies");
    var pencil = button("", "nq-ib nq-pencil", function () { mode = mode === "list" ? "manage" : "list"; editing = null; confirming = null; err = ""; draw(); });
    pencil.appendChild(svg(PENCIL));
    var x = button("", "nq-ib nq-x", shutPopup); x.setAttribute("aria-label", "Close"); x.appendChild(svg("M6 6l12 12M18 6L6 18"));
    head.appendChild(el("h2", "nq-title", "Your quick replies")); head.appendChild(pencil); head.appendChild(x);
    card.appendChild(head); card.appendChild(body); node.appendChild(card);
    on(node, "click", function (e) { if (e.target === node) shutPopup(); });

    function done() { busy = false; if (open && open.node === node) draw(); }
    function remove(t) {
      if (busy) return;
      busy = true; err = "";
      o.call("DELETE", o.path + encodeURIComponent(t.id) + "/", null, true).then(function (res) {
        if (res.ok || res.status === 404) { store(o, listOf(o).filter(function (r) { return r.id !== t.id; })); confirming = null; } else err = errorOf(res).text;
        done();
      });
    }
    function rowNode(t) {
      var row = el("div", "nq-row");
      if (mode === "list") {
        var b = button("", "nq-pick", function () { shutPopup(); put(o, null, null, t); });
        b.appendChild(el("span", "nq-short", t.shortcut)); b.appendChild(el("span", "nq-msg", t.message));
        row.appendChild(b);
        return row;
      }
      var text = el("div", "nq-pick"); text.appendChild(el("span", "nq-short", t.shortcut)); text.appendChild(el("span", "nq-msg", t.message));
      row.appendChild(text);
      var acts = el("div", "nq-acts");
      if (confirming === t.id) {
        acts.appendChild(el("span", "nq-ask", "Delete?"));
        acts.appendChild(button("Delete", "no-btn no-btn-primary nq-yes", function () { remove(t); }));
        acts.appendChild(button("Keep", "no-btn no-btn-ghost nq-no", function () { confirming = null; draw(); }));
      } else {
        acts.appendChild(button("Edit", "no-btn no-btn-ghost nq-edit", function () { editing = t; mode = "form"; err = ""; draw(); }));
        acts.appendChild(button("Delete", "no-btn no-btn-ghost nq-del", function () { confirming = t.id; err = ""; draw(); }));
      }
      row.appendChild(acts);
      return row;
    }
    function form() {
      var t = editing;
      var f = el("div", "nq-form");
      var sl = el("label", "pm-label", "Shortcut"); sl.setAttribute("for", "nq-short");
      var sc = el("input", "pm-input nq-input"); sc.setAttribute("id", "nq-short"); sc.setAttribute("maxlength", "30"); sc.setAttribute("autocomplete", "off"); sc.value = t ? t.shortcut : "";
      var ml = el("label", "pm-label", "Message"); ml.setAttribute("for", "nq-text");
      var ta = el("textarea", "pm-input nq-input"); ta.setAttribute("id", "nq-text"); ta.setAttribute("rows", "4"); ta.setAttribute("maxlength", String(MAX)); ta.value = t ? t.message : "";
      var count = el("span", "nq-count"), se = el("p", "field-err"), me = el("p", "field-err"), top = el("p", "field-err");
      [se, me, top].forEach(function (p) { p.setAttribute("role", "alert"); p.hidden = true; });
      var save = button("Save", "no-btn no-btn-primary nq-save", function () { submit(); });
      var cancel = button("Cancel", "no-btn no-btn-ghost", function () { mode = "manage"; editing = null; draw(); });
      function sync() { count.textContent = ta.value.length + " / " + MAX; save.disabled = busy || !sc.value.trim() || !ta.value.trim(); }
      function fail(e) { var p = e.field === "shortcut" ? se : e.field === "message" ? me : top; p.textContent = e.text; p.hidden = false; }
      function submit() {
        if (busy || save.disabled) return;
        busy = true; sync(); [se, me, top].forEach(function (p) { p.hidden = true; });
        var payload = { shortcut: sc.value.trim(), message: ta.value };
        o.call(t ? "PATCH" : "POST", t ? o.path + encodeURIComponent(t.id) + "/" : o.path, payload, true).then(function (res) {
          busy = false;
          if (!res.ok) { sync(); fail(errorOf(res)); return; }
          var saved = res.data && res.data.id ? res.data : { id: t ? t.id : "", shortcut: payload.shortcut, message: payload.message };
          store(o, listOf(o).filter(function (r) { return !t || r.id !== t.id; }).concat([saved]));
          mode = "manage"; editing = null;
          if (open && open.node === node) draw();
        });
      }
      on(sc, "input", sync); on(ta, "input", sync);
      [sl, sc, se, ml, ta, me, count, top].forEach(function (n) { f.appendChild(n); });
      var row = el("div", "nq-foot"); row.appendChild(save); row.appendChild(cancel); f.appendChild(row);
      f.appendChild(el("p", "nq-hint", "Type " + VAR + " to put the person's first name in."));
      sync();
      return f;
    }
    function table(holder) {
      clear(holder);
      var all = listOf(o), shown = filterList(all, q, true);
      if (!all.length) { holder.appendChild(el("p", "nq-empty", mode === "list" ? "You have no quick replies yet. Press the pencil to add one." : "You have no quick replies yet.")); return; }
      if (!shown.length) { holder.appendChild(el("p", "nq-empty", "No quick replies match.")); return; }
      var hd = el("div", "nq-thead"); hd.appendChild(el("span", "nq-short", "Shortcut")); hd.appendChild(el("span", "nq-msg", "Message")); holder.appendChild(hd);
      shown.forEach(function (t) { holder.appendChild(rowNode(t)); });
    }
    function draw() {
      pencil.setAttribute("aria-label", mode === "list" ? "Edit quick replies" : "Done editing");
      pencil.setAttribute("aria-pressed", String(mode !== "list"));
      pencil.classList.toggle("is-on", mode !== "list");
      clear(body);
      if (mode === "form") { body.appendChild(form()); return; }
      var search = el("input", "pm-input nq-input nq-search"); search.setAttribute("type", "search"); search.setAttribute("aria-label", "Search quick replies"); search.setAttribute("placeholder", "Search"); search.setAttribute("autocomplete", "off"); search.value = q;
      var holder = el("div", "nq-list");
      on(search, "input", function () { q = search.value; table(holder); });
      body.appendChild(search); body.appendChild(holder);
      if (err) { var p = el("p", "field-err", err); p.setAttribute("role", "alert"); body.appendChild(p); }
      if (mode === "manage") {
        var add = button("Add quick reply", "no-btn no-btn-primary nq-add", function () { editing = null; mode = "form"; err = ""; draw(); });
        var max = cache[o.path] && cache[o.path].max;
        if (max && listOf(o).length >= max) { add.disabled = true; body.appendChild(el("p", "nq-hint", "You have reached the limit of " + max + ".")); }
        body.appendChild(add);
      }
      table(holder);
    }
    function key(e) { if (e.key === "Escape") { if (e.preventDefault) e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); shutPopup(); } }
    open = { node: node, key: key };
    (document.getElementById("view-inbox") || document.body).appendChild(node);
    if (document.addEventListener) document.addEventListener("keydown", key, true);
    draw();
  }

  /* ---------- the icon beside a text box ---------- */

  /* o: { ta, foot, path, call(method, path, body), firstName() -> the recipient's name (or ""), onChange() }. Call it before the page adds its own
     keydown handler to `ta`. Call it once `foot` holds its counter and Send: the icon goes directly left of Send
     (the last child) and shows once the list answers. */
  function attach(o) {
    if (!o || !o.ta || !o.foot || !o.call) return;
    o.id = o.ta.getAttribute("id") || "nq";
    latest[o.id] = o;
    var btn = button("", "nq-btn", function () { load(o, function () { popup(o); }); });
    btn.setAttribute("aria-label", "Quick replies"); btn.setAttribute("title", "Quick replies"); btn.appendChild(svg(BOLT));
    btn.hidden = true;
    o.foot.insertBefore(btn, o.foot.childNodes[o.foot.childNodes.length - 1] || null);
    var sug = suggestions(o);
    on(o.ta, "keydown", sug.key);
    on(o.ta, "input", function () { if (!btn.hidden) sug.refresh(); });
    on(o.ta, "blur", sug.shut);
    load(o, function (list) { if (list) btn.hidden = false; });
  }

  window.NOQuickReply = { attach: attach, close: shutPopup,
    util: { firstNameOf: firstNameOf, fill: fill, slashAt: slashAt, filterList: filterList, errorOf: errorOf, spliced: spliced } };
})();
