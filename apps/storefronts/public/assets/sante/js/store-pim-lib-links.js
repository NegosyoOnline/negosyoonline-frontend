/* The product links of the Products (PIM) pages (ClickUp z8uq9mq1td, PIM-B; spec 20, 22, 23, 25): for one family or variant, its reviewed
   health-topic relationships and its research links. A topic or a study is written once in its library and PICKED here, never re-created:
   what is written on a link is only this product's own words (relevance, evidence scope, limitations, approved responses, claims to avoid,
   precautions), each link with its own review status. For research the study summary (read only, from the library) is shown apart from the
   product's interpretation (editable here).
   NOPim.screens.lib_links is {list(ctx), edit(ctx, id)}; the hash is "family:<id>" or "variant:<id>".
   NOPim.linkHooks(ed, scope, rec) adds a pointer to this page on the health and research tabs of the product editor. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, api = pim.api, libs = pim.libs, el = F.el;
  var screens = pim.screens = pim.screens || {};
  var HREF = "/dashboard/command-center/product-information/libraries/links/";
  var STATUS_CHOICES = [["", "All statuses"]].concat(api.STATUS.map(function (s) { return [s, api.STATUS_WORDS[s]]; }));

  /* Contract S v2: links belong to a FAMILY. "family:<id>" is the address; a variant address is not offered. */
  function parse(hash) {
    var m = /^family:(.+)$/.exec(hash || "");
    return m ? { scope: "family", id: m[1] } : null;
  }
  function labelOf(ref) { return ref && (ref.label || ref.name || ref.id) || ""; }

  /* ---------------- one link: its summary card and its editor ---------------- */
  function linkCard(def, scope, rec, link, onChange) {
    var card = el("li", "pim-link"), head = el("div", "pim-link-head"), title = el("strong", "", labelOf(link[def.ref])), chipBox = el("span", "pim-link-chips"),
      toggle = kit.btn("Edit", "pim-link-toggle"), body = el("div", "pim-link-body"), built = false;
    body.hidden = true;
    toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", "Edit " + def.one + ": " + labelOf(link[def.ref]));
    function chips() {
      chipBox.textContent = "";
      chipBox.appendChild(kit.statusChip(link.status));
      if (link.evidence_scope) chipBox.appendChild(el("span", "chip " + (link.evidence_scope === "finished_product" ? "chip-ok" : "chip-warn"), libs.wordsOf(libs.EVIDENCE_SCOPES, link.evidence_scope)));
      (link.evidence_types || []).forEach(function (tk) { chipBox.appendChild(el("span", "chip chip-neutral", libs.wordsOf(libs.STUDY_TYPES, tk) || tk)); });
      if (link.establishes_product_benefit) chipBox.appendChild(el("span", "chip chip-info", "Benefit established"));
      if (link.featured) chipBox.appendChild(el("span", "chip chip-info", "Featured"));
    }
    head.appendChild(title); head.appendChild(chipBox); head.appendChild(toggle);
    card.appendChild(head); card.appendChild(body); chips();

    function build() {
      var dirty = false, saving = false, bar, msg = el("p", "field-err pim-msg"), ok = el("p", "hint pim-ok"), saveBtn = el("button", "no-btn no-btn-primary", "Save " + def.one);
      msg.hidden = true; msg.setAttribute("role", "alert"); ok.hidden = true; ok.setAttribute("role", "status"); saveBtn.setAttribute("type", "button");
      var form = pim.libForm.make({ fields: def.fields, rec: link, onChange: function () { dirty = true; msg.hidden = true; if (pim.linkDirty) pim.linkDirty(def.key + ":" + link.id, true); } });

      if (def.key === "productResearch") studySummary(body, link[def.ref]);
      bar = kit.editorialBar({ onTransition: function (to) {
        if (dirty) { bar.error("Save your changes before changing the status."); return; }
        bar.busy(true);
        api.rec.setStatus(def.key, link.id, to).then(function (res) {
          bar.busy(false);
          if (!res.ok) { if (F.left(res)) return; bar.error(res.message || "The status could not be changed."); return; }
          link.status = res.data.status; link.meta = res.data.meta; bar.render(link); chips();
        });
      } });
      bar.render(link); body.appendChild(bar.el);
      var fieldBox = el("div", "pim-link-fields");
      if (def.key === "productResearch") fieldBox.appendChild(el("h3", "pim-link-h", "This product's interpretation"));
      def.fields.forEach(function (f) { fieldBox.appendChild(form.rows[f.key].el); });
      body.appendChild(fieldBox); body.appendChild(msg); body.appendChild(ok);
      var foot = el("div", "pim-link-foot"); foot.appendChild(saveBtn); body.appendChild(foot);
      saveBtn.addEventListener("click", function () {
        if (saving) return;
        msg.hidden = true; ok.hidden = true;
        if (form.validate()) { msg.textContent = "Some fields need attention."; msg.hidden = false; return; }
        saving = true; saveBtn.disabled = true;
        api.rec.save(def.key, link.id, form.values()).then(function (res) {
          saving = false; saveBtn.disabled = false;
          if (!res.ok) {
            if (F.left(res)) return;
            var mapped = form.errors(res.fields);
            msg.textContent = res.message || (mapped ? "Check the highlighted fields." : "That could not be saved. Try again."); msg.hidden = false; return;
          }
          dirty = false; if (pim.linkDirty) pim.linkDirty(def.key + ":" + link.id, false);
          Object.keys(res.data).forEach(function (k) { link[k] = res.data[k]; });
          form.set(link); bar.render(link); chips(); ok.textContent = "Saved."; ok.hidden = false; kit.announce("Saved");
          if (onChange) onChange();
        });
      });
    }
    toggle.addEventListener("click", function () {
      var open = body.hidden;
      if (open && !built) { build(); built = true; }
      body.hidden = !open; toggle.textContent = open ? "Close" : "Edit"; toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    return card;
  }

  /* The study as the library holds it, read only and apart from the product's interpretation (spec 23). */
  function studySummary(into, ref) {
    var box = el("section", "pim-study"), h = el("h3", "pim-link-h", "Study summary (from the Research Library)"), inner = el("div", "");
    box.appendChild(h); box.appendChild(inner); into.appendChild(box);
    if (!ref) return;
    inner.appendChild(el("p", "dash-copy", "Loading the study…"));
    api.rec.get("research", ref.id).then(function (res) {
      inner.textContent = "";
      if (!res.ok) { inner.appendChild(el("p", "dash-copy", "The study could not be loaded.")); return; }
      var s = res.data, line = el("p", "dash-copy");
      line.appendChild(el("strong", "", s.title || ref.label));
      inner.appendChild(line);
      var row = el("div", "fin-row");
      row.appendChild(el("span", "chip " + (s.evidence_scope === "finished_product" ? "chip-ok" : "chip-warn"), libs.wordsOf(libs.EVIDENCE_SCOPES, s.evidence_scope) || "No scope"));
      if (s.study_type) row.appendChild(el("span", "chip chip-neutral", libs.wordsOf(libs.STUDY_TYPES, s.study_type)));
      inner.appendChild(row);
      if (s.evidence_scope) inner.appendChild(el("p", "pim-scope-note", libs.SCOPE_NOTE[s.evidence_scope]));
      [["Summary", s.summary], ["Main findings", s.findings], ["Limitations", s.limitations]].forEach(function (x) {
        if (!x[1]) return;
        inner.appendChild(el("p", "small", x[0]));
        inner.appendChild(el("p", "dash-copy", x[1]));
      });
      var a = el("a", "", "Edit this study in the library");
      a.setAttribute("href", "/dashboard/command-center/product-information/libraries/research/#" + ref.id);
      inner.appendChild(a);
    });
  }

  /* ---------------- a section: the links of one kind on one record ---------------- */
  function section(def, scope, rec, o) {
    var root = el("section", "dash-card pim-panel"), h = el("h2", "", o.title), listBox = el("ul", "pim-links pim-link-list"), msg = el("p", "field-err"), box = el("div", ""),
      add = el("div", "pim-link-add"), found = [], picker, addBtn = el("button", "no-btn no-btn-primary", o.addLabel);
    msg.hidden = true; msg.setAttribute("role", "alert"); addBtn.setAttribute("type", "button");
    root.appendChild(h); root.appendChild(el("p", "hint", o.intro));
    picker = pim.controls.make({ key: def.ref, label: def.refLabel, type: "relationOne", kind: def.libKey }, {});
    var row = kit.fieldRow("Pick from the library", picker, { help: o.pickHelp });
    add.appendChild(row.el); add.appendChild(addBtn);
    root.appendChild(add); root.appendChild(msg); root.appendChild(box); box.appendChild(listBox);
    var empty = el("p", "dash-copy", o.empty);
    box.appendChild(empty);

    function load() {
      var q = {}; q[scope] = rec.id;
      api.list(def.key, q).then(function (res) {
        listBox.textContent = ""; found = [];
        if (!res.ok) { if (F.left(res)) return; empty.hidden = false; empty.textContent = "The links could not be loaded."; return; }
        found = res.data.rows;
        empty.hidden = found.length > 0; empty.textContent = o.empty;
        found.forEach(function (link) { listBox.appendChild(linkCard(def, scope, rec, link, null)); });
      });
    }
    addBtn.addEventListener("click", function () {
      msg.hidden = true; row.error("");
      var v = picker.get();
      if (!v) { row.error("Pick one from the library first."); return; }
      if (found.some(function (x) { return x[def.ref] && String(x[def.ref].id) === String(v.id); })) { row.error("Already linked to this " + scope + "."); return; }
      var body = { family_id: rec.id }; body[def.ref] = v;
      addBtn.disabled = true;
      api.rec.create(def.key, body).then(function (res) {
        addBtn.disabled = false;
        if (!res.ok) { if (F.left(res)) return; msg.textContent = res.message || "That could not be added."; msg.hidden = false; return; }
        picker.set(null); kit.announce("Added as a draft"); load();
      });
    });
    load();
    return root;
  }

  /* ---------------- the screen ---------------- */
  var links = {
    list: function (ctx) {
      var mount = ctx.mount;
      var l = pim.lists.make({ title: "Product links", sub: "Open a family to link topics from the Health & Wellness library and studies from the Research Library, and to write what they mean for that family's products.",
        search: "Search families", empty: "No families yet.",
        filters: [{ key: "status", label: "Status", choices: STATUS_CHOICES }],
        bulk: { label: "Assign shared items", run: function (sel) { pim.editor.bulkDialog({ ids: sel, onDone: function () { l.reload(); } }); } },
        load: function (p) { return api.list("families", { q: p.q, status: p.status }); },
        columns: [
          { label: "Family", cell: function (r, td) { var b = el("div", ""); b.appendChild(el("strong", "", r.name)); if (r.slug) b.appendChild(el("span", "small", r.slug)); td.appendChild(b); } },
          { label: "Category", cell: function (r, td) { td.textContent = r.category_name || "—"; } },
          { label: "Status", cell: function (r, td) { td.appendChild(kit.statusChip(r.status)); } },
          { label: "", cell: function (r, td) { td.appendChild(pim.lists.openButton(r.name, function () { ctx.go(HREF + "#family:" + r.id); })); } }
        ] });
      mount.appendChild(l.el); l.reload();
    },
    edit: function (ctx, hash) {
      var p = parse(hash), mount = ctx.mount;
      if (!p) { links.list(ctx); return; }
      /* The page is "unsaved" while ANY link is: the set holds the links with unsaved changes, so saving one never clears another's flag. */
      var unsaved = {};
      pim.linkDirty = function (linkId, on) {
        if (on) unsaved[linkId] = true; else delete unsaved[linkId];
        ctx.onDirty(Object.keys(unsaved).length > 0);
      };
      mount.appendChild(el("p", "dash-copy", "Loading…"));
      function go() {
        api.get(p.scope, p.id).then(function (res) {
          if (!res.ok) {
            if (F.left(res)) return;
            var box = el("div", "fin-row"), b = el("button", "no-btn no-btn-ghost", "Try again");
            box.appendChild(el("p", "field-err", res.status === 404 ? "That " + p.scope + " does not exist." : "The " + p.scope + " could not be loaded.")); b.setAttribute("type", "button");
            b.addEventListener("click", function () { mount.textContent = ""; go(); }); box.appendChild(b); mount.textContent = ""; mount.appendChild(box); return;
          }
          draw(res.data);
        });
      }
      function draw(rec) {
        mount.textContent = "";
        var view = el("div", "view pim-editor"), bk = el("p"), a = el("a", "back"), head = el("div", "head-row pim-head"), tb = el("div", ""), h1 = el("h1", "pim-title", rec.name || "Product links"),
          sub = el("p", "view-sub", "Family" + (rec.category_name ? " in " + rec.category_name : "") + ". These links apply to every variant of it.");
        a.setAttribute("href", HREF); a.appendChild(document.createTextNode("Back to product links")); bk.appendChild(a);
        var edit = el("a", "no-btn no-btn-ghost", "Open the family editor");
        edit.setAttribute("href", "/dashboard/command-center/product-information/families/#" + rec.id);
        var acts = el("div", "pim-head-acts"); acts.appendChild(edit);
        tb.appendChild(h1); tb.appendChild(sub); head.appendChild(tb); head.appendChild(acts);
        view.appendChild(bk); view.appendChild(head);
        view.appendChild(section(libs.LINKS.productTopics, p.scope, rec, { title: "Health & Wellness topics", addLabel: "Add topic to this product",
          intro: "A topic is written once in the Health & Wellness library. Pick it here, then write what it means for this product. Each link is reviewed before it is published.",
          pickHelp: "Search the library. A topic is never created here.", empty: "No topics linked to this product yet." }));
        view.appendChild(section(libs.LINKS.productResearch, p.scope, rec, { title: "Research links", addLabel: "Add study to this product",
          intro: "A study is written once in the Research Library. Pick it here, then write what it means for this product. The study summary stays separate from this interpretation.",
          pickHelp: "Search the library. A study is never created here.", empty: "No studies linked to this product yet." }));
        mount.appendChild(view);
      }
      go();
    }
  };
  screens.lib_links = links;

  /* The product editor's health and research tabs point to the links page of the (variant's) family. */
  pim.linkHooks = function (ed, scope, rec) {
    var fid = scope === "family" ? rec && rec.id : rec && rec.family_id;
    if (!fid) return;
    [["health", "Health topics are linked, written and reviewed on the Product links page, for the family."], ["research", "Studies, and what they mean for the family's products, are edited on the Product links page."]].forEach(function (x) {
      var panel = ed.panel(x[0]);
      if (!panel) return;
      var p = el("p", "dash-copy pim-derived"), a = el("a", "", "Open product links");
      a.setAttribute("href", HREF + "#family:" + fid);
      p.appendChild(document.createTextNode(x[1] + " ")); p.appendChild(a);
      panel.insertBefore(p, panel.children[1] || null);
    });
  };
})();
