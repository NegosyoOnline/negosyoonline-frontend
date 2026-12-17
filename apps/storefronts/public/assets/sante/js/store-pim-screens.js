/* The three screens of the Products (PIM) pages (ClickUp z8uq9mq1ta, PIM-A): Categories, Families and Variants (the product list and the product editor).
   Each is {list(ctx), edit(ctx, id)} and draws into ctx.mount. ctx: {mount, go(url), onDirty(fn)}. pim-app.js owns the address and the shell. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, api = pim.api, el = F.el;
  var screens = pim.screens = {};
  var STATUS_CHOICES = [["", "All statuses"]].concat(api.STATUS.map(function (s) { return [s, api.STATUS_WORDS[s]]; }));

  function back(href, words) {
    var p = el("p"), a = el("a", "back");
    a.setAttribute("href", href);
    a.appendChild(document.createTextNode(words));
    p.appendChild(a);
    return p;
  }
  function loadingNote(words) { return el("p", "dash-copy", words); }
  function failed(mount, words, retry) {
    var box = el("div", "fin-row"), b = el("button", "no-btn no-btn-ghost", "Try again");
    box.appendChild(el("p", "field-err", words)); b.setAttribute("type", "button"); b.addEventListener("click", retry); box.appendChild(b);
    mount.textContent = ""; mount.appendChild(box);
  }
  function nameCell(td, r, subtitle) {
    var box = el("div", "");
    box.appendChild(el("strong", "", r.name));
    if (subtitle) box.appendChild(el("span", "small", subtitle));
    td.appendChild(box);
  }
  function categoryChoices() {
    return api.list("categories", {}).then(function (res) { return [["", "All categories"]].concat(res.ok ? res.data.rows.map(function (c) { return [c.id, c.name]; }) : []); });
  }

  /* ---------------- categories ---------------- */
  screens.categories = {
    list: function (ctx) {
      var l = pim.lists.make({ title: "Categories", sub: "The groups members browse products by.", search: "Search categories", newLabel: "New category", empty: "No categories yet.",
        onNew: function () { ctx.go("/dashboard/command-center/product-information/categories/#new"); },
        load: function (p) { return api.list("categories", { q: p.q }); },
        columns: [
          { label: "Name", cell: function (r, td) { nameCell(td, r, r.slug); } },
          { label: "Families", cell: function (r, td) { td.textContent = r.family_count == null ? "—" : String(r.family_count); } },
          { label: "Order", cell: function (r, td) { td.textContent = String(r.order == null ? "" : r.order); } },
          { label: "Status", cell: function (r, td) { td.appendChild(kit.statusChip(r.status)); } },
          { label: "", cell: function (r, td) { td.appendChild(pim.lists.openButton(r.name, function () { ctx.go("/dashboard/command-center/product-information/categories/#" + r.id); })); } }
        ] });
      ctx.mount.appendChild(l.el); l.reload();
    },
    edit: function (ctx, id) {
      var isNew = id === "new", mount = ctx.mount;
      function draw(rec) {
        mount.textContent = "";
        var view = el("div", "view pim-editor"), head = el("div", "head-row pim-head"), h1 = el("h1", "pim-title", rec.name || (isNew ? "New category" : "Category")), save = el("button", "no-btn no-btn-primary", isNew ? "Create category" : "Save changes");
        var card = el("section", "dash-card pim-panel"), msg = el("p", "field-err"), ok = el("p", "hint"), ctl = {}, rows = {}, slugTouched = !isNew, dirty = false;
        msg.hidden = true; ok.hidden = true; msg.setAttribute("role", "alert"); ok.setAttribute("role", "status"); save.setAttribute("type", "button");
        var defs = [
          ["name", { key: "name", label: "Name", type: "text", required: true, max: 120 }],
          ["slug", { key: "slug", label: "Slug", type: "slug", required: true, max: 80, help: "Lower case letters, numbers and hyphens." }],
          ["icon", { key: "icon", label: "Icon", type: "select", options: "icons" }],
          ["tab", { key: "tab", label: "Tab", type: "select", required: true, options: [["sante", "Santé products"], ["partner", "Partner brands"]], help: "Where members find this category: under Santé products or under Partner brands." }],
          ["banner", { key: "banner", label: "Banner image", type: "media" }],
          ["description", { key: "description", label: "Description", type: "textarea", max: 600 }],
          ["order", { key: "order", label: "Display order", type: "number" }]
        ];
        defs.forEach(function (d) {
          var c = pim.controls.make(d[1], { onChange: function () { dirty = true; ctx.onDirty(true); } });
          c.set(d[0] === "tab" ? rec.tab || "sante" : rec[d[0]]); ctl[d[0]] = c; rows[d[0]] = kit.fieldRow(d[1].label, c, { help: d[1].help, required: d[1].required }); card.appendChild(rows[d[0]].el);
        });
        if (isNew) {
          ctl.name.input.addEventListener("input", function () { if (!slugTouched) ctl.slug.set(pim.controls.slugify(ctl.name.get())); });
          ctl.slug.input.addEventListener("input", function () { slugTouched = true; });
        }
        ctl.name.input.addEventListener("input", function () { h1.textContent = ctl.name.get() || "Category"; });
        head.appendChild(h1); var acts = el("div", "pim-head-acts"); acts.appendChild(save); head.appendChild(acts);
        view.appendChild(back("/dashboard/command-center/product-information/categories/", "Back to categories")); view.appendChild(head); view.appendChild(msg); view.appendChild(ok);
        /* contract S v2.1: a category is an editorial row; members read only published ones */
        if (!isNew) {
          var bar = kit.editorialBar({ onTransition: function (to) {
            if (dirty) { bar.error("Save your changes before changing the status."); return; }
            bar.busy(true);
            api.setStatus("category", id, to).then(function (res) {
              bar.busy(false);
              if (!res.ok) { if (F.left(res)) return; bar.error(res.message || "The status could not be changed."); return; }
              rec.status = res.data.status; rec.meta = res.data.meta; rec.has_unpublished_changes = res.data.has_unpublished_changes; bar.render(rec);
            });
          } });
          bar.render(rec); view.appendChild(bar.el);
        }
        view.appendChild(card);
        mount.appendChild(view);
        save.addEventListener("click", function () {
          var bad = false;
          Object.keys(rows).forEach(function (k) { if (rows[k].validate()) bad = true; });
          msg.hidden = true; ok.hidden = true;
          if (bad) { msg.textContent = "Some fields need attention."; msg.hidden = false; return; }
          var body = { name: ctl.name.get().trim(), slug: ctl.slug.get().trim(), icon: ctl.icon.get(), tab: ctl.tab.get(), banner: ctl.banner.get(), description: ctl.description.get().trim(), order: ctl.order.get() };
          save.disabled = true;
          (isNew ? api.create("category", body) : api.save("category", id, body)).then(function (res) {
            save.disabled = false;
            if (!res.ok) {
              if (F.left(res)) return;
              Object.keys(res.fields || {}).forEach(function (k) { if (rows[k]) rows[k].error(String(res.fields[k])); });
              msg.textContent = res.message || "That could not be saved. Try again."; msg.hidden = false; return;
            }
            dirty = false; ctx.onDirty(false);
            if (isNew) ctx.go("/dashboard/command-center/product-information/categories/#" + res.data.id, true);
            else { rec.meta = res.data.meta; rec.status = res.data.status; rec.has_unpublished_changes = res.data.has_unpublished_changes; if (bar) bar.render(rec); ok.textContent = "Saved."; ok.hidden = false; kit.announce("Saved"); }
          });
        });
      }
      if (isNew) { draw({ icon: "leaf", order: "" }); return; }
      mount.appendChild(loadingNote("Loading the category…"));
      (function fetch1() {
        api.get("category", id).then(function (res) {
          if (!res.ok) { if (F.left(res)) return; failed(mount, res.status === 404 ? "That category does not exist." : "The category could not be loaded.", function () { mount.textContent = ""; mount.appendChild(loadingNote("Loading the category…")); fetch1(); }); return; }
          draw(res.data);
        });
      })();
    }
  };

  /* ---------------- shared: open an editor for a family or a variant ---------------- */
  function editRecord(ctx, scope, id, extras) {
    var mount = ctx.mount, base = scope === "family" ? "/dashboard/command-center/product-information/families/" : "/dashboard/command-center/product-information/";
    mount.textContent = ""; mount.appendChild(loadingNote("Loading the " + scope + "…"));
    function fetchOne() {
      api.get(scope, id).then(function (res) {
        if (!res.ok) {
          if (F.left(res)) return;
          failed(mount, res.status === 404 ? "That " + scope + " does not exist." : "The " + scope + " could not be loaded.", function () { mount.textContent = ""; mount.appendChild(loadingNote("Loading the " + scope + "…")); fetchOne(); });
          return;
        }
        draw(res.data);
      });
    }
    function draw(rec) {
      mount.textContent = "";
      var ed = pim.editor.open({ scope: scope, record: rec, onDirty: ctx.onDirty, onSaved: function (saved, created) {
        if (created) ctx.go(base + "#" + saved.id, true);
      } });
      mount.appendChild(back(base, scope === "family" ? "Back to families" : "Back to products"));
      mount.appendChild(ed.el);
      if (extras) extras(ed, rec);
      /* PIM-B: the product-topic and product-research link editors have their own page; the tabs point to it */
      if (pim.linkHooks) pim.linkHooks(ed, scope, rec);
    }
    fetchOne();
  }
  function newRecord(ctx, scope, extra) {
    var mount = ctx.mount, base = scope === "family" ? "/dashboard/command-center/product-information/families/" : "/dashboard/command-center/product-information/";
    mount.textContent = "";
    var ed = pim.editor.open({ scope: scope, record: Object.assign({ status: "draft" }, extra || {}), onDirty: ctx.onDirty, onSaved: function (saved) { ctx.go(base + "#" + saved.id, true); } });
    mount.appendChild(back(base, scope === "family" ? "Back to families" : "Back to products")); mount.appendChild(ed.el);
  }

  /* ---------------- families ---------------- */
  screens.families = {
    list: function (ctx) {
      var mount = ctx.mount, ids = [];
      Promise.all([categoryChoices(), api.list("ingredients", {})]).then(function (got) {
        var cats = got[0], ings = [["", "All ingredients"]].concat(got[1].ok ? got[1].data.rows.map(function (i) { return [String(i.id), i.name]; }) : []);
        var l = pim.lists.make({ title: "Families", sub: "A family holds what its packagings share. Its variants inherit it.", search: "Search families", newLabel: "New family", empty: "No families yet.",
          onNew: function () { ctx.go("/dashboard/command-center/product-information/families/#new"); },
          filters: [{ key: "category", label: "Category", choices: cats }, { key: "ingredient", label: "Ingredient", choices: ings }, { key: "status", label: "Status", choices: STATUS_CHOICES }],
          bulk: { label: "Assign shared items", run: function (sel) { ids = sel; pim.editor.bulkDialog({ ids: ids, onDone: function () { l.reload(); } }); } },
          load: function (p) { return api.list("families", { q: p.q, category: p.category, ingredient: p.ingredient, status: p.status }); },
          columns: [
            { label: "Family", cell: function (r, td) { nameCell(td, r, r.slug); } },
            { label: "Category", cell: function (r, td) { td.textContent = r.category_name || "—"; } },
            { label: "Variants", cell: function (r, td) { td.textContent = r.variant_count == null ? "—" : String(r.variant_count); } },
            { label: "Status", cell: function (r, td) { td.appendChild(kit.statusChip(r.status)); } },
            { label: "Updated", cell: function (r, td) { td.textContent = F.dayOf(r.updated_at) || "—"; } },
            { label: "", cell: function (r, td) { td.appendChild(pim.lists.openButton(r.name, function () { ctx.go("/dashboard/command-center/product-information/families/#" + r.id); })); } }
          ] });
        mount.appendChild(l.el); l.reload();
      });
    },
    edit: function (ctx, id) {
      if (id === "new") { newRecord(ctx, "family"); return; }
      editRecord(ctx, "family", id, function (ed, rec) {
        var nv = el("button", "no-btn no-btn-ghost", "New variant from this family");
        nv.setAttribute("type", "button");
        nv.addEventListener("click", function () {
          pim.editor.newVariantDialog({ familyId: rec.id, onCreated: function (v) { ctx.go("/dashboard/command-center/product-information/#" + v.id); } });
        });
        ed.header.insertBefore(nv, ed.header.firstChild);
        var card = el("section", "dash-card pim-variants"), h = el("h2", "", "Variants in this family"), box = el("div", "");
        card.appendChild(h); card.appendChild(box);
        ed.panel("basic").appendChild(card);
        api.list("variants", { family: rec.id }).then(function (res) {
          if (!res.ok) { box.appendChild(el("p", "dash-copy", "The variants could not be loaded.")); return; }
          if (!res.data.rows.length) { box.appendChild(el("p", "dash-copy", "No variants yet. Use New variant from this family.")); return; }
          var ul = el("ul", "pim-links");
          res.data.rows.forEach(function (v) {
            var li = el("li", ""), a = el("a", "", v.name);
            a.setAttribute("href", "/dashboard/command-center/product-information/#" + v.id);
            li.appendChild(a); li.appendChild(kit.statusChip(v.status)); ul.appendChild(li);
          });
          box.appendChild(ul);
        });
      });
    }
  };

  /* ---------------- variants (products) ---------------- */
  screens.variants = {
    list: function (ctx) {
      var mount = ctx.mount;
      categoryChoices().then(function (cats) {
        var l = pim.lists.make({ title: "Products", sub: "Every packaging variant. Open one to edit it; it inherits from its family.", search: "Search products", newLabel: "New variant", empty: "No products yet.",
          onNew: function () { pim.editor.newVariantDialog({ onCreated: function (v) { ctx.go("/dashboard/command-center/product-information/#" + v.id); } }); },
          filters: [{ key: "category", label: "Category", choices: cats }, { key: "status", label: "Status", choices: STATUS_CHOICES }],
          load: function (p) { return api.list("variants", { q: p.q, category: p.category, status: p.status }); },
          columns: [
            { label: "Product", cell: function (r, td) { nameCell(td, r, r.sku ? "SKU " + r.sku : ""); } },
            { label: "Family", cell: function (r, td) { td.textContent = r.family_name || "—"; } },
            { label: "Packaging", cell: function (r, td) { td.textContent = r.packaging || r.variant_label || "—"; } },
            { label: "Status", cell: function (r, td) { var b = el("div", "fin-row"); b.appendChild(kit.statusChip(r.status)); if (r.featured) b.appendChild(el("span", "chip chip-info", "Featured")); td.appendChild(b); } },
            { label: "", cell: function (r, td) { td.appendChild(pim.lists.openButton(r.name, function () { ctx.go("/dashboard/command-center/product-information/#" + r.id); })); } }
          ] });
        mount.appendChild(l.el); l.reload();
      });
    },
    edit: function (ctx, id) {
      if (id === "new") { pim.editor.newVariantDialog({ onCreated: function (v) { ctx.go("/dashboard/command-center/product-information/#" + v.id, true); } }); screens.variants.list(ctx); return; }
      editRecord(ctx, "variant", id, function (ed, rec) {
        var dup = el("button", "no-btn no-btn-ghost", "Duplicate variant"), note = el("p", "field-err"); note.hidden = true; note.setAttribute("role", "alert");
        dup.setAttribute("type", "button");
        dup.addEventListener("click", function () {
          if (ed.dirty()) { note.textContent = "Save your changes before duplicating."; note.hidden = false; return; }
          /* BE-2 needs the copy's own SKU (an unlinked catalog product) and slug: ask for them */
          if (!api.usingFake()) { pim.editor.newVariantDialog({ duplicateOf: rec.id, infoOnly: !!rec.info_only, onCreated: function (v) { ctx.go("/dashboard/command-center/product-information/#" + v.id); } }); return; }
          note.hidden = true; dup.disabled = true;
          api.duplicateVariant(rec.id).then(function (res) {
            dup.disabled = false;
            if (!res.ok) { note.textContent = res.message || "The variant could not be duplicated."; note.hidden = false; return; }
            ctx.go("/dashboard/command-center/product-information/#" + res.data.id);
          });
        });
        ed.header.insertBefore(dup, ed.header.firstChild);
        /* PIM-C: the Preview Product Page of the saved draft; unsaved changes are asked about before leaving, as for any other page */
        var prev = el("button", "no-btn no-btn-ghost", "Preview");
        prev.setAttribute("type", "button");
        prev.addEventListener("click", function () { ctx.go("/dashboard/command-center/product-information/preview/#" + rec.id); });
        ed.header.insertBefore(prev, ed.header.firstChild);
        ed.el.insertBefore(note, ed.el.children[2] || null);
        /* PIC display groups: the group this variant is a member of, when the answer names one (read-only; the group's own editor changes it) */
        if (rec.group && rec.group.id) {
          var gp = el("p", "dash-copy pim-groupline"), ga = el("a", "", rec.group.title || "Display group");
          ga.setAttribute("href", "/dashboard/command-center/product-information/groups/#" + rec.group.id);
          gp.appendChild(document.createTextNode("In display group: ")); gp.appendChild(ga);
          ed.panel("basic").insertBefore(gp, ed.panel("basic").firstChild);
        }
      });
    }
  };
})();
