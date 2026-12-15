/* The shared kit of the Products (PIM) editor (ClickUp z8uq9mq1ta, PIM-A). PIM-B (libraries) and PIM-C (workflow, preview) use
   it too, so it knows nothing about families or variants. Load order: hq.js, finance-common.js, pim-api.js, pim-kit.js.
   Everything is on window.NOPim.kit. Every value is set with textContent or a property, never as markup.

   A CONTROL is {el, get(), set(v), setReadOnly(bool), validate() -> "" or a message, focus()}. pim-controls.js makes one per field type.

   kit.repeatable({label, itemLabel, item: [field, ...], max, min, summaryKey, enable, control, value, onChange}) -> control
       The repeatable-field editor (spec 21.5): add, remove, duplicate, drag-and-drop AND keyboard reorder (Alt+Up / Alt+Down on the
       handle, or the Up / Down buttons), expand / collapse, per-field validation, an enable toggle per row (item.enabled, default true).
       get() is the whole ordered list; onChange(list) fires after every change, so a page saves the whole list.
       item is a list of field defs {key, label, type, required, max, ...}; control(field, cfg) builds one (kit.controls.make).
   kit.picker({kind, multi, search, value, onChange, placeholder, label, debounce}) -> control
       A searchable relationship picker (an accessible combobox). search(q) resolves [{id, label, sub}]. value: [{id, label}] (multi)
       or {id, label} | null. A chip per choice, removable. Never creates a record; libraries are edited in their own pages.
   kit.mediaPicker({value, onChange, search, label}) -> control
       The media slot: shows the chosen library asset {id, name, alt} and opens a library dialog. A page that has an uploader may set
       window.NOPim.openMedia(done, current) to replace the dialog; the default only picks from the library.
   kit.statusChip(status) -> span.chip ; kit.editorialBar({kind, onTransition}) -> {el, slot, render(record), busy(bool)}
       The editorial bar: the status chip, who and when, and one button per allowed next status. bar.slot is an empty element for
       PIM-C's own actions (a pointer to the review queue while pending); the staff app adds no reviewer role: any staff user may move a record on.
       Archive asks for confirmation first, and "Draft differs from the published copy" is shown when NOPim.api.differs(record) says so.
   kit.tabs({tabs: [{id, label}], onSelect, name}) -> {list, select(id), current(), panelId(id), tabId(id)}
       Accessible tabs (roving tabindex, Left / Right / Home / End). The caller makes the panels with role="tabpanel" and panelId(id).
   kit.dialog({title, build(body, foot, d), onClose}) -> {close, body, foot}    A modal with a focus trap; Escape and X close it.
   kit.fieldRow(label, control, {help, required}) -> {el, error(msg), validate()}   Label, help, the control and its error line.
   kit.announce(text)   A polite live-region message (a move, a removal). */
(function () {
  var F = window.NOFin, pim = window.NOPim = window.NOPim || {};
  var el = F.el, uid = 0;
  function nextId(p) { uid += 1; return (p || "pim") + "-" + uid; }
  function attrs(n, map) { Object.keys(map).forEach(function (k) { n.setAttribute(k, map[k]); }); return n; }
  function btn(text, cls, label) {
    var b = el("button", "no-btn no-btn-ghost pim-mini" + (cls ? " " + cls : ""), text);
    b.setAttribute("type", "button");
    if (label) b.setAttribute("aria-label", label);
    return b;
  }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  /* ---- live region ---- */
  var live = null;
  function announce(text) {
    if (!live) {
      live = el("div", "sr-only");
      attrs(live, { "aria-live": "polite", "aria-atomic": "true", role: "status" });
      document.body.appendChild(live);
    }
    live.textContent = "";
    live.textContent = text;
  }

  /* ---- field row ---- */
  function fieldRow(label, control, o) {
    o = o || {};
    var row = el("div", "field pim-field"), id = nextId("pim-f"), err = el("p", "field-err"), text = label + (o.required ? " *" : "");
    var lab = control.input ? el("label", "", text) : el("p", "pim-lab", text);
    err.setAttribute("id", id + "-err"); err.hidden = true; err.setAttribute("role", "alert");
    var target = control.input || control.el;
    if (control.input) { lab.setAttribute("for", id); control.input.setAttribute("id", id); control.input.setAttribute("aria-describedby", id + "-err"); }
    else { lab.setAttribute("id", id + "-lab"); row.setAttribute("role", "group"); row.setAttribute("aria-labelledby", id + "-lab"); }
    row.appendChild(lab);
    if (o.help) row.appendChild(el("p", "hint", o.help));
    row.appendChild(control.el);
    row.appendChild(err);
    function error(msg) {
      err.textContent = msg || ""; err.hidden = !msg;
      if (target && target.setAttribute) { if (msg) target.setAttribute("aria-invalid", "true"); else target.removeAttribute("aria-invalid"); }
    }
    return { el: row, error: error, validate: function () { var m = control.validate ? control.validate() : ""; error(m); return m; }, label: lab };
  }

  /* ---- status chip and editorial bar ---- */
  function statusChip(status) {
    var api = pim.api;
    return el("span", "chip " + (api.STATUS_CHIP[status] || "chip-neutral"), api.STATUS_WORDS[status] || "");
  }
  var ACTION_WORDS = { pending_review: "Submit for review", approved: "Approve", published: "Publish", archived: "Archive", draft: "Back to draft" };
  /* Archive takes a record off the member pages and cannot go back, so it asks first. */
  function confirmArchive(go) {
    dialog({ title: "Archive this record?", build: function (body, foot, d) {
      body.appendChild(el("p", "dash-copy", "Archiving takes it off the member pages. An archived record cannot be moved on again."));
      var keep = btn("Keep it", ""), yes = el("button", "no-btn no-btn-primary pim-mini", "Archive");
      yes.setAttribute("type", "button");
      keep.addEventListener("click", function () { d.close(true); });
      yes.addEventListener("click", function () { d.close(false); go(); });
      foot.appendChild(keep); foot.appendChild(yes);
    } });
  }
  function editorialBar(o) {
    var api = pim.api, root = el("section", "pim-bar dash-card"), top = el("div", "pim-bar-top"), chipBox = el("span", "pim-bar-chip"), meta = el("p", "small pim-bar-meta"),
      actions = el("div", "pim-bar-actions"), slot = el("div", "pim-bar-slot"), err = el("p", "field-err"), working = false, last = null;
    root.setAttribute("aria-label", "Editorial status");
    err.hidden = true; err.setAttribute("role", "alert");
    top.appendChild(chipBox); top.appendChild(actions); top.appendChild(slot);
    var differs = el("p", "small pim-bar-differs");
    differs.hidden = true; differs.setAttribute("role", "status");
    root.appendChild(top); root.appendChild(meta); root.appendChild(differs); root.appendChild(err);
    function line(word, at, by) { return at ? word + " " + F.dayOf(at) + (by ? " by " + by : "") : ""; }
    function render(rec) {
      last = rec;
      var m = (rec && rec.meta) || {}, parts;
      chipBox.textContent = ""; chipBox.appendChild(statusChip(rec && rec.status));
      parts = [line("Created", m.created_at, m.created_by), line("Updated", m.updated_at, m.updated_by), line("Last reviewed", m.reviewed_at, m.reviewed_by), line("Published", m.published_at, m.published_by)].filter(Boolean);
      meta.textContent = parts.join(" · ");
      /* PIM-C: say when the draft is not what members see; the one test is NOPim.api.differs */
      differs.textContent = api.differs(rec) ? "Draft differs from the published copy" : ""; differs.hidden = !differs.textContent;
      /* the slot holds PIM-C's own actions: a pointer back to the review queue while the record waits there */
      slot.textContent = "";
      if (rec && rec.status === "pending_review") {
        var q = el("a", "no-btn no-btn-ghost pim-mini", "Review queue");
        q.setAttribute("href", "/dashboard/command-center/product-information/review/"); slot.appendChild(q);
      }
      actions.textContent = "";
      ((rec && api.NEXT[rec.status]) || []).forEach(function (to) {
        var b = el("button", "no-btn " + (to === "draft" || to === "archived" ? "no-btn-ghost" : "no-btn-primary") + " pim-mini", ACTION_WORDS[to]);
        b.setAttribute("type", "button"); b.disabled = working;
        b.addEventListener("click", function () {
          if (working || !o.onTransition) return;
          if (to === "archived") confirmArchive(function () { o.onTransition(to); }); else o.onTransition(to);
        });
        actions.appendChild(b);
      });
      err.hidden = true;
    }
    return { el: root, slot: slot, render: render, error: function (m) { err.textContent = m || ""; err.hidden = !m; },
      busy: function (b) { working = !!b; if (last) render(last); } };
  }

  /* ---- dialog ---- */
  var openDialogs = [];
  function dialog(o) {
    var overlay = el("div", "modal"), box = el("div", "modal-box pim-dialog"), head = el("div", "modal-head"), h = el("h2", "", o.title), x = el("button", "icon-btn modal-x", "×"),
      body = el("div", "pim-dialog-body"), foot = el("div", "pim-dialog-foot"), opener = document.activeElement, closed = false, hid = nextId("pim-dlg");
    attrs(box, { role: "dialog", "aria-modal": "true", "aria-labelledby": hid }); h.setAttribute("id", hid);
    x.setAttribute("type", "button"); x.setAttribute("aria-label", "Close");
    head.appendChild(h); head.appendChild(x); box.appendChild(head); box.appendChild(body); box.appendChild(foot); overlay.appendChild(box);
    var slot = document.getElementById("pim-dlg-slot"); (slot || document.body).appendChild(overlay);
    document.body.classList.add("modal-open");
    function focusables() { return Array.from(box.querySelectorAll("input, textarea, button, select")).filter(function (n) { return !n.disabled && !n.hidden; }); }
    function onKey(e) {
      if (openDialogs[openDialogs.length - 1] !== d) return;
      if (e.key === "Escape") { close(true); return; }
      if (e.key !== "Tab") return;
      var f = focusables(), first = f[0], lastOne = f[f.length - 1], at = document.activeElement;
      if (!f.length) { e.preventDefault(); return; }
      if (!F.inside(box, at)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && at === first) { e.preventDefault(); lastOne.focus(); }
      else if (!e.shiftKey && at === lastOne) { e.preventDefault(); first.focus(); }
    }
    function close(refocus) {
      if (closed) return;
      closed = true;
      openDialogs = openDialogs.filter(function (z) { return z !== d; });
      overlay.remove();
      document.removeEventListener("keydown", onKey);
      if (!openDialogs.length) document.body.classList.remove("modal-open");
      if (refocus && opener && opener.focus) opener.focus();
      if (o.onClose) o.onClose();
    }
    var d = { close: close, body: body, foot: foot, el: overlay, focusFirst: function () { var f = focusables(); if (f.length > 1) f[1].focus(); else if (f[0]) f[0].focus(); } };
    x.addEventListener("click", function () { close(true); });
    openDialogs.push(d);
    document.addEventListener("keydown", onKey);
    if (o.build) o.build(body, foot, d);
    d.focusFirst();
    return d;
  }

  /* ---- tabs ---- */
  function tabs(o) {
    var list = el("div", "set-tabs pim-tabs"), btns = {}, cur = null, name = o.name || nextId("pim-tabs");
    attrs(list, { role: "tablist", "aria-label": o.label || "Sections" });
    function tabId(id) { return name + "-tab-" + id; }
    function panelId(id) { return name + "-panel-" + id; }
    o.tabs.forEach(function (t) {
      var b = el("button", "", t.label);
      attrs(b, { type: "button", role: "tab", id: tabId(t.id), "aria-controls": panelId(t.id), "aria-selected": "false", tabindex: "-1" });
      b.addEventListener("click", function () { select(t.id, true); });
      b.addEventListener("keydown", function (e) {
        var ids = o.tabs.map(function (x) { return x.id; }), i = ids.indexOf(t.id), n = i;
        if (e.key === "ArrowRight") n = (i + 1) % ids.length;
        else if (e.key === "ArrowLeft") n = (i - 1 + ids.length) % ids.length;
        else if (e.key === "Home") n = 0;
        else if (e.key === "End") n = ids.length - 1;
        else return;
        e.preventDefault();
        select(ids[n], true);
      });
      btns[t.id] = b; list.appendChild(b);
    });
    function select(id, focus) {
      if (!btns[id]) return;
      cur = id;
      Object.keys(btns).forEach(function (k) {
        btns[k].setAttribute("aria-selected", String(k === id));
        btns[k].setAttribute("tabindex", k === id ? "0" : "-1");
      });
      if (focus) btns[id].focus();
      if (o.onSelect) o.onSelect(id);
    }
    return { list: list, select: select, current: function () { return cur; }, panelId: panelId, tabId: tabId, buttons: btns };
  }

  /* ---- searchable relationship picker ---- */
  function picker(o) {
    var multi = o.multi !== false, root = el("div", "pim-picker"), chips = el("ul", "pim-chips"), wrap = el("div", "fin-combo"), box = el("div", "fin-combo-box"),
      input = el("input", "fin-combo-input"), panel = el("div", "fin-combo-panel"), id = nextId("pim-pick"), value = multi ? [] : null, rows = [], found = [], active = -1,
      token = 0, timer = null, readOnly = false, note = el("p", "small pim-picker-note");
    attrs(input, { type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": id + "-list",
      placeholder: o.placeholder || "Search…", "aria-label": o.label || "Search" });
    attrs(panel, { id: id + "-list", role: "listbox" });
    note.hidden = true;
    box.appendChild(input); box.appendChild(el("span", "fin-combo-caret")); wrap.appendChild(box); wrap.appendChild(panel);
    root.appendChild(chips); root.appendChild(wrap); root.appendChild(note);
    function list() { return multi ? value : (value ? [value] : []); }
    function emit() { if (o.onChange) o.onChange(clone(value)); }
    function paintChips() {
      chips.textContent = "";
      list().forEach(function (v) {
        var li = el("li", "pim-chip"), rm = el("button", "pim-chip-x", "×");
        li.appendChild(el("span", "", v.label));
        attrs(rm, { type: "button", "aria-label": "Remove " + v.label });
        rm.disabled = readOnly;
        rm.addEventListener("click", function () {
          if (multi) value = value.filter(function (x) { return x.id !== v.id; }); else value = null;
          paintChips(); announce(v.label + " removed"); emit(); input.focus();
        });
        li.appendChild(rm); chips.appendChild(li);
      });
    }
    function isOpen() { return wrap.classList.contains("is-open"); }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].getAttribute("id")); else input.removeAttribute("aria-activedescendant");
    }
    function place() {
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 180 && r.top > below;
      panel.style.left = r.left + "px"; panel.style.width = r.width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(320, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onDoc(e) { if (!F.inside(wrap, e.target)) shut(); }
    function onScroll(e) { if (!F.inside(panel, e.target)) shut(); }
    function open() {
      if (isOpen() || readOnly) return;
      wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true"); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    function draw() {
      panel.textContent = ""; rows = [];
      var chosen = list().map(function (v) { return v.id; });
      found.forEach(function (f, n) {
        var picked = chosen.indexOf(f.id) >= 0, r = el("div", "fin-combo-opt" + (picked ? " is-selected" : ""));
        attrs(r, { id: id + "-opt-" + n, role: "option", "aria-selected": String(picked) });
        r.appendChild(el("span", "", f.label));
        if (f.sub) r.appendChild(el("span", "small pim-opt-sub", " " + f.sub));
        r.addEventListener("click", function () { pick(f); });
        rows.push(r); panel.appendChild(r);
      });
      if (!rows.length) panel.appendChild(el("div", "fin-combo-opt is-disabled", "No matches"));
      mark(-1);
    }
    function run() {
      var mine = ++token;
      Promise.resolve(o.search(input.value.trim())).then(function (r) {
        if (mine !== token) return;
        found = Array.isArray(r) ? r : [];
        open(); draw();
      });
    }
    function pick(f) {
      var item = { id: f.id, label: f.label };
      if (multi) { if (!value.some(function (x) { return x.id === f.id; })) value = value.concat([item]); } else value = item;
      paintChips(); announce(f.label + " added");
      input.value = ""; if (multi) draw(); else shut();
      emit();
    }
    input.addEventListener("focus", function () { if (!readOnly) run(); });
    box.addEventListener("click", function () { if (!readOnly) { input.focus(); if (!isOpen()) run(); } });
    input.addEventListener("input", function () {
      if (timer) clearTimeout(timer);
      var wait = o.debounce === undefined ? 200 : o.debounce;
      if (wait) timer = setTimeout(run, wait); else run();
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (e.key === "Enter") { e.preventDefault(); if (active >= 0 && found[active]) pick(found[active]); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { run(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, n = rows.length;
      if (n && found.length) mark(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    });
    paintChips();
    return { el: root, input: input,
      get: function () { return clone(value); },
      set: function (v) { value = multi ? (Array.isArray(v) ? clone(v) : []) : (v && v.id ? clone(v) : null); paintChips(); },
      setReadOnly: function (b) { readOnly = !!b; input.disabled = readOnly; wrap.hidden = readOnly; paintChips(); },
      validate: function () { return o.required && !list().length ? "Choose one." : ""; },
      focus: function () { input.focus(); }, search: run };
  }

  /* ---- media slot ---- */
  function mediaPicker(o) {
    var root = el("div", "pim-media"), preview = el("div", "pim-media-box"), name = el("span", "pim-media-name"), choose = btn("Choose from library", ""), clear = btn("Remove", ""),
      alt = null, value = null, readOnly = false;
    choose.classList.add("pim-media-choose");
    var thumb = el("span", "pim-thumb");
    function paint() {
      name.textContent = value ? value.name || value.id : "No " + (o.noun || "image") + " chosen";
      /* PIM-B: the image itself, through the API, as a blob: URL (NOPim.thumbs) */
      if (pim.thumbs) pim.thumbs.page.into(thumb, value);
      preview.classList.toggle("is-empty", !value);
      clear.hidden = !value || readOnly; choose.hidden = readOnly;
      choose.textContent = value ? "Change" : "Choose from library";
    }
    function mediaValue(v) { var r = { id: v.id, name: v.name || v.label || v.id || v.key }; if (v.key) r.key = v.key; if (v.kind) r.kind = v.kind; return r; }
    function done(v) { value = v ? mediaValue(v) : null; paint(); if (o.onChange) o.onChange(clone(value)); }
    function library(current) {
      var q = el("input", "input"), results = el("div", "pim-media-results"), token = 0;
      attrs(q, { type: "search", placeholder: "Search the media library", "aria-label": "Search the media library" });
      function run() {
        var mine = ++token;
        Promise.resolve(o.search(q.value.trim())).then(function (found) {
          if (mine !== token) return;
          results.textContent = "";
          (found || []).forEach(function (f) {
            var b = el("button", "pim-media-opt" + (current && current.id === f.id ? " is-selected" : ""));
            b.setAttribute("type", "button");
            b.appendChild(el("strong", "", f.label)); if (f.sub) b.appendChild(el("span", "small", f.sub));
            b.addEventListener("click", function () { d.close(true); done({ id: f.id, name: f.label }); });
            results.appendChild(b);
          });
          if (!results.children.length) results.appendChild(el("p", "dash-copy", "Nothing in the library matches."));
        });
      }
      var d = dialog({ title: "Media library", build: function (body, foot) {
        body.appendChild(q); body.appendChild(results);
        var cancel = btn("Cancel", ""); cancel.addEventListener("click", function () { d.close(true); }); foot.appendChild(cancel);
      } });
      q.addEventListener("input", run); run(); q.focus();
    }
    choose.addEventListener("click", function () {
      if (typeof pim.openMedia === "function") pim.openMedia(done, clone(value), o.kind); else library(value);
    });
    clear.addEventListener("click", function () { done(null); choose.focus(); });
    preview.appendChild(thumb); preview.appendChild(name);
    root.appendChild(preview);
    var actions = el("div", "pim-media-actions"); actions.appendChild(choose); actions.appendChild(clear); root.appendChild(actions);
    paint();
    return { el: root, input: choose, get: function () { return clone(value); },
      /* a media value keeps its key, so a key with no library row yet is not lost on a save */
      set: function (v) { value = v && (v.id || v.key) ? mediaValue(v) : null; paint(); },
      setReadOnly: function (b) { readOnly = !!b; paint(); },
      validate: function () { return o.required && !value ? "Choose " + (o.noun === "image" || !o.noun ? "an image" : "a " + o.noun) + "." : ""; }, focus: function () { choose.focus(); } };
  }

  /* ---- repeatable-field editor ---- */
  function repeatable(o) {
    var root = el("div", "pim-rep"), listEl = el("ul", "pim-rep-list"), foot = el("div", "pim-rep-foot"), add = btn("Add " + (o.itemLabel || "item").toLowerCase(), "pim-rep-add"),
      count = el("span", "small pim-rep-count"), items = [], readOnly = false, drag = null, empty = el("p", "small pim-rep-empty", "Nothing added yet.");
    var enable = o.enable !== false, max = o.max || 50, min = o.min || 0;
    listEl.setAttribute("role", "list");
    foot.appendChild(add); foot.appendChild(count);
    root.appendChild(listEl); root.appendChild(empty); root.appendChild(foot);

    function emit() { if (o.onChange) o.onChange(get()); }
    function summaryOf(it, n) {
      var keys = o.summaryKey ? [o.summaryKey] : o.item.map(function (f) { return f.key; }), s = "", i;
      for (i = 0; i < keys.length && !s; i++) {
        var c = it.ctl[keys[i]], v = c ? c.get() : "";
        if (v && typeof v === "object") v = v.label || v.name || "";
        if (typeof v === "string" && v.trim()) s = v.trim();
      }
      return s ? (s.length > 60 ? s.slice(0, 57) + "…" : s) : (o.itemLabel || "Item") + " " + (n + 1);
    }
    function refresh() {
      items.forEach(function (it, n) {
        it.toggle.textContent = summaryOf(it, n);
        it.handle.setAttribute("aria-label", "Move " + (o.itemLabel || "item").toLowerCase() + " " + (n + 1) + " of " + items.length + ". Press Alt and the up or down arrow, or drag.");
        it.up.disabled = readOnly || n === 0; it.down.disabled = readOnly || n === items.length - 1;
        it.up.setAttribute("aria-label", "Move " + (n + 1) + " up"); it.down.setAttribute("aria-label", "Move " + (n + 1) + " down");
        it.dup.setAttribute("aria-label", "Duplicate " + (n + 1)); it.rm.setAttribute("aria-label", "Remove " + (n + 1));
        it.dup.disabled = readOnly || items.length >= max; it.rm.disabled = readOnly || items.length <= min;
        it.li.setAttribute("aria-label", (o.itemLabel || "Item") + " " + (n + 1));
      });
      add.hidden = readOnly; add.disabled = items.length >= max;
      count.textContent = items.length + (max < 50 ? " of " + max : "");
      empty.hidden = items.length > 0;
    }
    function get() {
      return items.map(function (it) {
        var out = {};
        o.item.forEach(function (f) { out[f.key] = it.ctl[f.key].get(); });
        if (enable) out.enabled = it.enabled;
        return out;
      });
    }
    function build(val, expanded) {
      val = val || {};
      var it = { ctl: {}, rows: {}, enabled: val.enabled !== false, expanded: !!expanded }, li = el("li", "pim-item"), head = el("div", "pim-item-head"), body = el("div", "pim-item-body");
      it.li = li; it.body = body;
      it.handle = el("button", "pim-handle", "⠿"); attrs(it.handle, { type: "button" });
      it.toggle = el("button", "pim-item-toggle"); attrs(it.toggle, { type: "button", "aria-expanded": String(it.expanded) });
      var tid = nextId("pim-item"); body.setAttribute("id", tid); it.toggle.setAttribute("aria-controls", tid);
      it.up = btn("Up", "pim-up"); it.down = btn("Down", "pim-down"); it.dup = btn("Duplicate", "pim-dup"); it.rm = btn("Remove", "pim-rm");
      head.appendChild(it.handle); head.appendChild(it.toggle);
      if (enable) {
        var sw = el("label", "pim-enable"), cb = el("input"), sp = el("span", "", "Show");
        attrs(cb, { type: "checkbox" }); cb.checked = it.enabled; it.cb = cb;
        cb.addEventListener("change", function () { it.enabled = cb.checked; li.classList.toggle("is-off", !it.enabled); refresh(); emit(); });
        sw.appendChild(cb); sw.appendChild(sp); head.appendChild(sw);
      }
      var acts = el("div", "pim-item-acts"); [it.up, it.down, it.dup, it.rm].forEach(function (b) { acts.appendChild(b); }); head.appendChild(acts);
      li.appendChild(head); li.appendChild(body);
      li.classList.toggle("is-off", !it.enabled);
      o.item.forEach(function (f) {
        var c = o.control(f, { onChange: function () { refresh(); emit(); } });
        c.set(val[f.key] !== undefined ? val[f.key] : pim.fields ? pim.fields.emptyOf(f) : "");
        it.ctl[f.key] = c;
        it.rows[f.key] = fieldRow(f.label, c, { required: f.required });
        body.appendChild(it.rows[f.key].el);
      });
      function setOpen(b) { it.expanded = b; body.hidden = !b; it.toggle.setAttribute("aria-expanded", String(b)); li.classList.toggle("is-open", b); }
      setOpen(it.expanded);
      it.setOpen = setOpen;
      it.toggle.addEventListener("click", function () { setOpen(!it.expanded); });
      it.up.addEventListener("click", function () { move(it, -1); it.up.disabled ? it.down.focus() : it.up.focus(); });
      it.down.addEventListener("click", function () { move(it, 1); it.down.disabled ? it.up.focus() : it.down.focus(); });
      it.dup.addEventListener("click", function () { duplicate(it); });
      it.rm.addEventListener("click", function () { remove(it); });
      it.handle.addEventListener("keydown", function (e) {
        if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault(); move(it, e.key === "ArrowUp" ? -1 : 1); it.handle.focus();
      });
      /* drag and drop by the handle */
      it.handle.addEventListener("mousedown", function () { if (!readOnly) li.setAttribute("draggable", "true"); });
      it.handle.addEventListener("mouseup", function () { li.removeAttribute("draggable"); });
      li.addEventListener("dragstart", function (e) {
        drag = it; li.classList.add("is-dragging");
        if (e.dataTransfer) { e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "pim-item"); } catch (x) { /* some browsers refuse */ } }
      });
      li.addEventListener("dragover", function (e) {
        if (!drag || drag === it) return;
        e.preventDefault();
        var r = li.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
        items.forEach(function (z) { z.li.classList.remove("drop-before", "drop-after"); });
        li.classList.add(after ? "drop-after" : "drop-before");
      });
      li.addEventListener("drop", function (e) {
        if (!drag || drag === it) return;
        e.preventDefault();
        var r = li.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2, from = items.indexOf(drag), to = items.indexOf(it);
        if (after && to < from) to += 1; else if (!after && to > from) to -= 1;
        place(drag, to);
      });
      li.addEventListener("dragend", function () {
        li.classList.remove("is-dragging"); li.removeAttribute("draggable"); drag = null;
        items.forEach(function (z) { z.li.classList.remove("drop-before", "drop-after"); });
      });
      return it;
    }
    function place(it, to) {
      var from = items.indexOf(it);
      if (to < 0 || to >= items.length || to === from) return;
      items.splice(from, 1); items.splice(to, 0, it);
      items.forEach(function (z) { listEl.appendChild(z.li); });
      refresh(); announce((o.itemLabel || "Item") + " moved to position " + (to + 1) + " of " + items.length); emit();
    }
    function move(it, d) { place(it, items.indexOf(it) + d); }
    function addItem(val, expanded, at) {
      var it = build(val, expanded);
      if (at === undefined || at >= items.length) { items.push(it); listEl.appendChild(it.li); }
      else { listEl.insertBefore(it.li, items[at].li); items.splice(at, 0, it); }
      if (readOnly) setRO(it, true);
      return it;
    }
    function duplicate(it) {
      if (items.length >= max) return;
      var val = {}; o.item.forEach(function (f) { val[f.key] = clone(it.ctl[f.key].get()); }); val.enabled = it.enabled;
      var n = addItem(val, true, items.indexOf(it) + 1);
      refresh(); announce((o.itemLabel || "Item") + " duplicated"); emit(); n.toggle.focus();
    }
    function remove(it) {
      var i = items.indexOf(it);
      if (items.length <= min) return;
      items.splice(i, 1); it.li.remove(); refresh();
      announce((o.itemLabel || "Item") + " removed"); emit();
      var next = items[i] || items[i - 1];
      (next ? next.toggle : add).focus();
    }
    function setRO(it, b) {
      Object.keys(it.ctl).forEach(function (k) { it.ctl[k].setReadOnly(b); });
      if (it.cb) it.cb.disabled = b;
      it.handle.disabled = b;
    }
    function setRead(b) { readOnly = !!b; items.forEach(function (it) { setRO(it, readOnly); }); refresh(); }
    function set(list) {
      items = []; listEl.textContent = "";
      (Array.isArray(list) ? list : []).forEach(function (v) { addItem(v, false); });
      setRead(readOnly);
    }
    add.addEventListener("click", function () {
      if (items.length >= max) return;
      var it = addItem({}, true); refresh(); emit(); announce((o.itemLabel || "Item") + " added");
      var first = o.item[0] && it.ctl[o.item[0].key]; if (first && first.focus) first.focus();
    });
    /* "" when every field of every row is valid; else the first message. The row with the error opens. */
    function validate() {
      var first = "";
      items.forEach(function (it) {
        o.item.forEach(function (f) {
          var m = it.rows[f.key].validate();
          if (m && !first) first = m;
          if (m) it.setOpen(true);
        });
      });
      return first ? "Check the highlighted " + (o.itemLabel || "item").toLowerCase() + " fields." : "";
    }
    set(o.value);
    refresh();
    return { el: root, items: function () { return items; }, get: get, set: set, setReadOnly: setRead, validate: validate, move: move, duplicate: duplicate, remove: remove,
      expandAll: function (b) { items.forEach(function (it) { it.setOpen(b); }); }, focus: function () { (items[0] ? items[0].toggle : add).focus(); } };
  }

  pim.kit = { el: el, btn: btn, nextId: nextId, clone: clone, announce: announce, fieldRow: fieldRow, statusChip: statusChip, editorialBar: editorialBar, ACTION_WORDS: ACTION_WORDS,
    dialog: dialog, tabs: tabs, picker: picker, mediaPicker: mediaPicker, repeatable: repeatable };
})();
