/* The library screens of the Products (PIM) pages (ClickUp z8uq9mq1td, PIM-B): one list screen and one editor screen for each library of
   pim-lib-schema.js (ingredients, health topics, research, FAQs, distributor education, marketing resources, certifications).
   Each is {list(ctx), edit(ctx, id)} in NOPim.screens["lib_<key>"], the same contract as pim-screens.js. The record open is the address
   hash (#<id> or #new). Every call goes through NOPim.api (api.list, api.rec); every value is set as text, never as markup.
   NOPim.libForm.make({fields, keys, rec, onChange}) is the form both this file and pim-lib-links.js use. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, api = pim.api, libs = pim.libs, el = F.el;
  var screens = pim.screens = pim.screens || {};
  var STATUS_CHOICES = [["", "All statuses"]].concat(api.STATUS.map(function (s) { return [s, api.STATUS_WORDS[s]]; }));

  function back(href, words) {
    var p = el("p"), a = el("a", "back");
    a.setAttribute("href", href); a.appendChild(document.createTextNode(words)); p.appendChild(a);
    return p;
  }
  function failed(mount, words, retry) {
    var box = el("div", "fin-row"), b = el("button", "no-btn no-btn-ghost", "Try again");
    box.appendChild(el("p", "field-err", words)); b.setAttribute("type", "button"); b.addEventListener("click", retry); box.appendChild(b);
    mount.textContent = ""; mount.appendChild(box);
  }
  function scopeChip(v) {
    var words = libs.wordsOf(libs.EVIDENCE_SCOPES, v);
    return el("span", "chip " + (v === "finished_product" ? "chip-ok" : v ? "chip-warn" : "chip-neutral"), words || "No scope");
  }

  /* ---------------- the form of a set of fields ---------------- */
  /* fields: defs; keys: the ones drawn (default all); rec: the record. Returns {rows, ctl, set(rec), values(keys), validate(keys) -> first bad key or "",
     errors(map) -> first key shown}. Values: relationOne and media stay {id, label} here; pim-api.js turns them into ids on the way out. */
  function make(o) {
    var by = {}, ctl = {}, rows = {};
    o.fields.forEach(function (f) { by[f.key] = f; });
    (o.keys || o.fields.map(function (f) { return f.key; })).forEach(function (k) {
      var f = by[k];
      if (!f) return;
      ctl[k] = pim.controls.make(f, { onChange: function () { if (o.onChange) o.onChange(k); } });
      rows[k] = kit.fieldRow(f.label, ctl[k], { help: f.help, required: f.required });
      /* read-only here (derived or set elsewhere): dimmed like a locked SKU */
      if (f.ro) { ctl[k].setReadOnly(true); rows[k].el.classList.add("pim-locked"); }
    });
    function start(f, rec) {
      var v = rec ? rec[f.key] : undefined;
      if (v === undefined || v === null) return pim.fields.emptyOf(f);
      return v;
    }
    function set(rec) { Object.keys(ctl).forEach(function (k) { ctl[k].set(start(by[k], rec)); }); }
    function values(keys) {
      var out = {};
      (keys || Object.keys(ctl)).forEach(function (k) {
        if (!ctl[k]) return;
        var v = ctl[k].get();
        out[k] = typeof v === "string" ? v.trim() : v;
      });
      return out;
    }
    function validate(keys) {
      var first = "";
      (keys || Object.keys(ctl)).forEach(function (k) { if (rows[k] && rows[k].validate() && !first) first = k; });
      if (first && ctl[first].focus) ctl[first].focus();
      return first;
    }
    function errors(map) {
      var first = "";
      Object.keys(map || {}).forEach(function (k) { if (rows[k]) { rows[k].error(String(map[k])); if (!first) first = k; } });
      if (first && ctl[first].focus) ctl[first].focus();
      return first;
    }
    set(o.rec || {});
    return { rows: rows, ctl: ctl, set: set, values: values, validate: validate, errors: errors };
  }
  pim.libForm = { make: make };

  /* ---------------- list cells ---------------- */
  function yearOf(r) { return r.year || (r.published_on ? String(r.published_on).slice(0, 4) : ""); }
  var CELLS = {
    name: function (r, td) { td.appendChild(titleBox(r.name || r.title, r.sub_label)); },
    title: function (r, td) { td.appendChild(titleBox(r.title || r.name, r.authors ? r.authors : "")); },
    question: function (r, td) { td.appendChild(titleBox(r.question, "")); },
    slug: function (r, td) { td.textContent = r.slug || "—"; },
    group: function (r, td) { td.textContent = libs.wordsOf(libs.TOPIC_GROUPS, r.group) || "—"; },
    scope: function (r, td) { td.appendChild(scopeChip(r.evidence_scope)); },
    study_type: function (r, td) { td.textContent = libs.wordsOf(libs.STUDY_TYPES, r.study_type) || "—"; },
    year: function (r, td) { td.textContent = yearOf(r) || "—"; },
    category: function (r, td) { td.textContent = libs.wordsOf(libs.FAQ_CATEGORIES, r.category) || "—"; },
    kind: function (r, td) { td.textContent = libs.wordsOf(libs.DIST_KINDS, r.kind) || "—"; },
    type: function (r, td) { td.textContent = libs.wordsOf(libs.MARKETING_TYPES, r.type) || "—"; },
    issuer: function (r, td) { td.textContent = r.issuer || "—"; },
    applies: function (r, td) { td.textContent = libs.wordsOf(libs.CERT_APPLIES, r.applies_to) || "—"; },
    status: function (r, td) { td.appendChild(kit.statusChip(r.status)); },
    order: function (r, td) { td.textContent = r.sort_order == null ? "—" : String(r.sort_order); }
  };
  var HEADS = { name: "Name", title: "Title", question: "Question", slug: "Slug", group: "Group", scope: "Evidence scope", study_type: "Study type", year: "Year", category: "Category",
    kind: "Kind", type: "Type", issuer: "Issuer", applies: "Applies to", status: "Status", order: "Order" };
  function titleBox(main, subtitle) {
    var box = el("div", "");
    box.appendChild(el("strong", "", main || "Untitled"));
    if (subtitle) box.appendChild(el("span", "small", subtitle));
    return box;
  }

  /* ---------------- list ---------------- */
  function listScreen(lib) {
    return function (ctx) {
      var note = el("p", "field-err"), l;
      note.hidden = true; note.setAttribute("role", "alert");
      function move(row, dir) {
        note.hidden = true;
        if (l.search.value.trim()) { note.textContent = "Clear the search to change the order."; note.hidden = false; return; }
        var rows = l.rows(), i = rows.indexOf(row), j = i + dir;
        if (j < 0 || j >= rows.length) return;
        var a = rows[i], b = rows[j], ao = a.sort_order, bo = b.sort_order;
        if (ao == null || bo == null || ao === bo) { ao = i + 1; bo = j + 1; }
        Promise.all([api.rec.save(lib.key, a.id, { sort_order: bo }), api.rec.save(lib.key, b.id, { sort_order: ao })]).then(function (res) {
          var bad = res.filter(function (x) { return !x.ok; })[0];
          if (bad) { if (F.left(bad)) return; note.textContent = bad.message || "The order could not be changed."; note.hidden = false; return; }
          kit.announce((a.name || a.title || a.question) + " moved " + (dir < 0 ? "up" : "down"));
          l.reload();
        });
      }
      var columns = lib.columns.map(function (c) { return { label: HEADS[c], cell: CELLS[c] }; });
      if (lib.order) {
        columns.push({ label: "Move", cell: function (r, td) {
          var box = el("div", "pim-move"), name = r.name || r.title || r.question || "item";
          [["Move up", -1, "Up"], ["Move down", 1, "Down"]].forEach(function (x) {
            var b = kit.btn(x[2], "pim-move-btn", x[0] + ": " + name);
            b.addEventListener("click", function () { move(r, x[1]); });
            box.appendChild(b);
          });
          td.appendChild(box);
        } });
      }
      columns.push({ label: "", cell: function (r, td) { td.appendChild(pim.lists.openButton(r.name || r.title || r.question, function () { ctx.go(pim.libs.hrefOf(lib) + "#" + r.id); })); } });
      var filters = [{ key: "status", label: "Status", choices: STATUS_CHOICES }].concat(lib.filters || []);
      resolveFilters(filters).then(function (done) { build(done); });
      function build(filters) {
      l = pim.lists.make({ title: lib.title, sub: lib.sub, search: "Search " + lib.title.toLowerCase(), newLabel: "New " + lib.one, empty: "Nothing in this library yet.",
        onNew: function () { ctx.go(pim.libs.hrefOf(lib) + "#new"); }, filters: filters, columns: columns,
        load: function (p) { return api.list(lib.key, p); } });
      l.el.insertBefore(note, l.el.children[2] || null);
      ctx.mount.appendChild(l.el); l.reload();
      }
    };
  }
  /* A filter with load: "<kind>" gets its choices from that library (or "years": from the years of the studies). */
  function resolveFilters(filters) {
    return Promise.all(filters.map(function (f) {
      if (!f.load) return Promise.resolve(f);
      var first = "All " + f.label.toLowerCase().replace(/y$/, "ie") + "s";
      if (f.load === "years") {
        return api.list("research", {}).then(function (res) {
          var ys = {}; (res.ok ? res.data.rows : []).forEach(function (r) { var y = yearOf(r); if (y) ys[y] = true; });
          return Object.assign({}, f, { choices: [["", first]].concat(Object.keys(ys).sort().reverse().map(function (y) { return [y, y]; })) });
        });
      }
      return api.list(f.load, {}).then(function (res) {
        return Object.assign({}, f, { choices: [["", first]].concat(res.ok ? res.data.rows.map(function (r) { return [String(r.id), r.name || r.title || r.label]; }) : []) });
      });
    }));
  }
  libs.hrefOf = function (lib) { return "/dashboard/command-center/product-information/libraries/" + lib.path + "/"; };

  /* ---------------- assign one library record to many families ---------------- */
  var ASSIGN_FIELD = { ingredients: "ingredient_ids", topics: "topic_ids", research: "research_ids", faqs: "faq_ids", marketing: "resource_ids", certifications: "certification_ids" };
  function assignDialog(lib, rec) {
    return pim.editor.bulkDialog({ ids: [], fixed: { field: ASSIGN_FIELD[lib.key], values: [{ id: rec.id, label: rec.name || rec.title || rec.question }], what: rec.name || rec.title || rec.question }, pickFamilies: true });
  }

  /* ---------------- the editor ---------------- */
  function editScreen(lib) {
    return function (ctx, id) {
      var isNew = id === "new", mount = ctx.mount, list = libs.hrefOf(lib);
      function draw(rec) {
        mount.textContent = "";
        var view = el("div", "view pim-editor"), head = el("div", "head-row pim-head"), tbox = el("div", ""), h1 = el("h1", "pim-title"), sub = el("p", "view-sub"),
          hacts = el("div", "pim-head-acts"), save = el("button", "no-btn no-btn-primary", isNew ? "Create " + lib.one : "Save changes"),
          msg = el("p", "field-err pim-msg"), ok = el("p", "hint pim-ok"), bar = null, slugTouched = !isNew, dirty = false, saving = false, cards = [], scopeNote = null;
        save.setAttribute("type", "button"); msg.hidden = true; msg.setAttribute("role", "alert"); ok.hidden = true; ok.setAttribute("role", "status");
        var titleKey = lib.byKey.name ? "name" : lib.byKey.title ? "title" : "question";

        function touched(k) {
          dirty = true; ctx.onDirty(true); msg.hidden = true;
          if (k === titleKey) h1.textContent = form.ctl[titleKey].get().trim() || (isNew ? "New " + lib.one : "Untitled");
          if (k === "kind" || k === "evidence_scope") paintKind();
        }
        var form = make({ fields: lib.fields, rec: rec, onChange: touched });
        h1.textContent = rec[titleKey] || (isNew ? "New " + lib.one : "Untitled " + lib.one);
        sub.textContent = isNew ? "Not saved yet." : "";
        tbox.appendChild(h1); tbox.appendChild(sub); head.appendChild(tbox);
        if (!isNew && ASSIGN_FIELD[lib.key]) {
          var asg = el("button", "no-btn no-btn-ghost", "Assign to products"); asg.setAttribute("type", "button");
          asg.addEventListener("click", function () { assignDialog(lib, rec); }); hacts.appendChild(asg);
        }
        hacts.appendChild(save); head.appendChild(hacts);

        /* the editorial bar: the one status flow of every record; any staff user may move it on (ONE-STAFF) */
        if (!isNew && lib.status) {
          bar = kit.editorialBar({ onTransition: function (to) {
            if (dirty) { bar.error("Save your changes before changing the status."); return; }
            bar.busy(true);
            api.rec.setStatus(lib.key, rec.id, to).then(function (res) {
              bar.busy(false);
              if (!res.ok) { if (F.left(res)) return; bar.error(res.message || "The status could not be changed."); return; }
              rec.status = res.data.status; rec.meta = res.data.meta; bar.render(rec);
            });
          } });
          bar.render(rec);
        }

        /* one card for each group of fields */
        lib.groups.forEach(function (g) {
          var card = el("section", "dash-card pim-panel" + (g.scope ? " pim-scope" : ""));
          card.appendChild(el("h2", "", g.title));
          if (g.intro) card.appendChild(el("p", "hint", g.intro));
          if (g.scope) { scopeNote = el("p", "pim-scope-note"); scopeNote.setAttribute("role", "status"); card.appendChild(scopeNote); }
          g.keys.forEach(function (k) { if (form.rows[k]) card.appendChild(form.rows[k].el); });
          cards.push({ g: g, el: card });
        });
        function kindNow() { return form.ctl.kind ? form.ctl.kind.get() : ""; }
        function visibleKeys() {
          var out = [];
          cards.forEach(function (c) { if (!c.g.kinds || c.g.kinds.indexOf(kindNow()) >= 0) out = out.concat(c.g.keys.filter(function (k) { return form.rows[k]; })); });
          return out;
        }
        function paintKind() {
          cards.forEach(function (c) { c.el.hidden = !!(c.g.kinds && c.g.kinds.indexOf(kindNow()) < 0); });
          if (scopeNote) { var v = form.ctl.evidence_scope.get(); scopeNote.textContent = v ? libs.SCOPE_NOTE[v] : "Choose what the research studied. It is shown on every record."; }
        }
        if (isNew && form.ctl.slug && form.ctl[titleKey]) {
          form.ctl[titleKey].input.addEventListener("input", function () { if (!slugTouched) form.ctl.slug.set(pim.controls.slugify(form.ctl[titleKey].get())); });
          form.ctl.slug.input.addEventListener("input", function () { slugTouched = true; });
        }

        view.appendChild(back(list, "Back to " + lib.title.toLowerCase())); view.appendChild(head); view.appendChild(msg); view.appendChild(ok);
        if (bar) view.appendChild(bar.el);
        cards.forEach(function (c) { view.appendChild(c.el); });
        mount.appendChild(view);
        paintKind();
        if (lib.key === "research" && !isNew) linkedProducts(view, rec);
        if (lib.key === "marketing" && !isNew && !pim.api.usingFake()) restrictedFiles(view, rec);

        save.addEventListener("click", function () {
          if (saving) return;
          msg.hidden = true; ok.hidden = true;
          var keys = visibleKeys();
          if (form.validate(keys)) { msg.textContent = "Some fields need attention."; msg.hidden = false; return; }
          saving = true; save.disabled = true;
          var body = form.values(keys);
          (isNew ? api.rec.create(lib.key, body) : api.rec.save(lib.key, rec.id, body)).then(function (res) {
            saving = false; save.disabled = false;
            if (!res.ok) {
              if (F.left(res)) return;
              var mapped = form.errors(res.fields);
              msg.textContent = res.message || (mapped ? "Check the highlighted fields." : "That could not be saved. Try again."); msg.hidden = false; return;
            }
            dirty = false; ctx.onDirty(false);
            if (isNew) { ctx.go(list + "#" + res.data.id, true); return; }
            rec = res.data; form.set(rec); if (bar) bar.render(rec);
            h1.textContent = rec[titleKey] || h1.textContent; ok.textContent = "Saved."; ok.hidden = false; kit.announce("Saved");
          });
        });
      }
      if (isNew) { draw({ status: "draft" }); return; }
      mount.appendChild(el("p", "dash-copy", "Loading the " + lib.one + "…"));
      (function fetchOne() {
        api.rec.get(lib.key, id).then(function (res) {
          if (!res.ok) {
            if (F.left(res)) return;
            failed(mount, res.status === 404 ? "That " + lib.one + " does not exist." : "The " + lib.one + " could not be loaded.", function () { mount.textContent = ""; mount.appendChild(el("p", "dash-copy", "Loading…")); fetchOne(); });
            return;
          }
          draw(res.data);
        });
      })();
    };
  }

  /* A distributor-only marketing file (contract S v2.2): uploaded to the resource's own route, kept in the private store, never in the media
     library and never shown by address. The answer says only whether a restricted file is held. */
  function restrictedFiles(view, rec) {
    var card = el("section", "dash-card pim-panel"), msg = el("p", "field-err"), ok = el("p", "hint");
    card.appendChild(el("h2", "", "Restricted files"));
    card.appendChild(el("p", "hint", "A distributor-only file is kept in the private store. Only signed-in staff and distributors can open it. Use a PDF, JPEG, PNG or WebP file."));
    msg.hidden = true; msg.setAttribute("role", "alert"); ok.hidden = true; ok.setAttribute("role", "status");
    [["file", "File", "file_restricted"], ["preview", "Preview file", "preview_restricted"]].forEach(function (x) {
      var row = el("div", "field pim-field"), id = kit.nextId("pim-rf"), lab = el("label", "", x[1]), input = el("input"), state = el("p", "small"), go = el("button", "no-btn no-btn-ghost", "Upload restricted " + x[0]);
      lab.setAttribute("for", id); input.setAttribute("id", id); input.setAttribute("type", "file"); input.setAttribute("accept", "image/*,application/pdf"); go.setAttribute("type", "button");
      function paint() { state.textContent = rec[x[2]] ? "A restricted " + x[0] + " is stored." : "No restricted " + x[0] + " yet."; }
      go.addEventListener("click", function () {
        msg.hidden = true; ok.hidden = true;
        var f = input.files && input.files[0];
        if (!f) { msg.textContent = "Choose a file first."; msg.hidden = false; return; }
        go.disabled = true;
        api.rec.uploadResourceFile(rec.id, x[0], f).then(function (res) {
          go.disabled = false;
          if (!res.ok) { if (F.left(res)) return; msg.textContent = res.message || "That file could not be uploaded."; msg.hidden = false; return; }
          Object.keys(res.data).forEach(function (k) { rec[k] = res.data[k]; });
          input.value = ""; paint(); ok.textContent = "Uploaded."; ok.hidden = false; kit.announce("Uploaded");
        });
      });
      row.appendChild(lab); row.appendChild(input); row.appendChild(go); row.appendChild(state); card.appendChild(row); paint();
    });
    card.appendChild(msg); card.appendChild(ok); view.appendChild(card);
  }

  /* The products a study is linked to (read only): the links themselves are edited on the Product links page. */
  function linkedProducts(view, rec) {
    var card = el("section", "dash-card pim-panel"), box = el("div", "");
    card.appendChild(el("h2", "", "Linked products")); card.appendChild(box); view.appendChild(card);
    api.list("productResearch", { research: rec.id }).then(function (res) {
      if (!res.ok) { box.appendChild(el("p", "dash-copy", "The links could not be loaded.")); return; }
      if (!res.data.rows.length) { box.appendChild(el("p", "dash-copy", "Not linked to a product yet. Link it from the Product links page.")); return; }
      var ul = el("ul", "pim-links");
      res.data.rows.forEach(function (r) {
        var li = el("li", ""), a = el("a", "", r.product_name || r.family_name || "Family");
        a.setAttribute("href", "/dashboard/command-center/product-information/libraries/links/#family:" + r.family_id);
        li.appendChild(a); li.appendChild(kit.statusChip(r.status)); ul.appendChild(li);
      });
      box.appendChild(ul);
    });
  }

  libs.LIBS.forEach(function (lib) { screens["lib_" + lib.key] = { list: listScreen(lib), edit: editScreen(lib) }; });
})();
