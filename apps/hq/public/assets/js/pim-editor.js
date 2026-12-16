/* The record editor of the Products (PIM) pages (ClickUp z8uq9mq1ta, PIM-A): one tabbed editor for a family and for a variant, driven by
   the field list in pim-fields.js, with the editorial bar, Save, and (for a variant) the inheritance state of every inheritable field.

   NOPim.editor.open({scope: "family" | "variant", record, onSaved(rec, created), onDirty(bool)}) -> {el, panel(tabId), dirty()}
   NOPim.editor.newVariantDialog({familyId, familyLabel, onCreated(rec)})   the "new variant from family" dialog (spec 25)
   NOPim.editor.bulkDialog({ids, onDone(answer)})                            bulk assignment of shared items to FAMILIES, Add or Remove (spec 25, contract S v2)

   Inheritance (spec 19.3, the contract): a variant field is inherited, overridden or hidden.
     inherited : read-only, shows the family's value;  Override copies that value in to edit;  Hide
     overridden: editable, in the variant's `overrides` map;  Reset to inherited removes the key;  Hide
     hidden    : the explicit marker NOPim.api.HIDDEN in `overrides`; Reset to inherited removes it;  Override
   Save sends the variant's own fields and the whole `overrides` map. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, api = pim.api, fields = pim.fields, el = F.el;

  /* top-level relationOne fields read their label from <name>_name: category_id -> category_name */
  function labelKey(key) { return key.replace(/_id$/, "") + "_name"; }

  function open(o) {
    var scope = o.scope, rec = kit.clone(o.record) || {}, isNew = !rec.id, infoOnly = scope === "variant" && !!rec.info_only, list = fields.forScope(scope).filter(function (f) { return !(f.key === "name" && scope === "variant" && (isNew || infoOnly)) && (!f.infoOnly || infoOnly); }).map(function (f) { return f.key === "sku" && infoOnly ? Object.assign({}, f, { code: true, help: "The code of this info-only product: 3 to 64 letters and digits. It may be blank when the shop code below is set." }) : f; }), slots = {}, tabs, panels = {}, dirty = false, saving = false;
    var root = el("div", "pim-editor view"), slugTouched = !isNew, bar = null;
    var noun = scope === "family" ? "family" : "variant";

    function setDirty(b) { dirty = b; if (o.onDirty) o.onDirty(b); }
    function touched() { setDirty(true); msg.hidden = true; }

    /* ---- header ---- */
    var head = el("div", "head-row pim-head"), titleBox = el("div", ""), h1 = el("h1", "pim-title"), sub = el("p", "view-sub"), hacts = el("div", "pim-head-acts"), saveBtn = el("button", "no-btn no-btn-primary", isNew ? "Create " + noun : "Save changes");
    saveBtn.setAttribute("type", "button");
    titleBox.appendChild(h1); titleBox.appendChild(sub); head.appendChild(titleBox); hacts.appendChild(saveBtn); head.appendChild(hacts);
    var msg = el("p", "field-err pim-msg"), okMsg = el("p", "hint pim-ok");
    msg.hidden = true; msg.setAttribute("role", "alert"); okMsg.hidden = true; okMsg.setAttribute("role", "status");
    function paintHead() {
      var nm = slots.name ? slots.name.control.get() : rec.name;
      h1.textContent = nm || (isNew ? "New " + noun : "Untitled " + noun);
      sub.textContent = isNew ? "Not saved yet." : (scope === "variant" ? (rec.family_name ? "Variant of " + rec.family_name : "") : (rec.category_name || ""));
    }

    /* ---- editorial bar ---- */
    if (!isNew) {
      bar = kit.editorialBar({ onTransition: function (to) {
        if (dirty) { bar.error("Save your changes before changing the status."); return; }
        bar.busy(true);
        api.setStatus(scope, rec.id, to).then(function (res) {
          bar.busy(false);
          if (!res.ok) { bar.error(res.message || "The status could not be changed."); return; }
          rec.status = res.data.status; rec.meta = res.data.meta; bar.render(rec);
          if (o.onSaved) o.onSaved(rec, false, true);
        });
      } });
      bar.render(rec);
    }

    /* ---- tabs and panels ---- */
    var tabList = fields.tabsFor(scope);
    tabs = kit.tabs({ tabs: tabList, label: "Sections of the " + noun, name: "pim-" + scope, onSelect: function (id) {
      Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== id; });
    } });
    tabList.forEach(function (t) {
      var p = el("section", "dash-card pim-panel");
      p.setAttribute("role", "tabpanel"); p.setAttribute("id", tabs.panelId(t.id)); p.setAttribute("aria-labelledby", tabs.tabId(t.id));
      p.appendChild(el("h2", "", t.label));
      panels[t.id] = p;
    });

    /* ---- one slot per field ---- */
    function modeOf(f) {
      var ov = rec.overrides || {};
      if (!Object.prototype.hasOwnProperty.call(ov, f.key)) return "inherited";
      return api.isHidden(ov[f.key]) ? "hidden" : "overridden";
    }
    function plain(f, slot) {
      var control = pim.controls.make(f, { onChange: touched });
      slot.control = control;
      /* shown from the family (or the library) and edited elsewhere */
      if (f.ro && f.ro.indexOf(scope) >= 0) control.setReadOnly(true);
      slot.row = kit.fieldRow(f.label, control, { help: f.help, required: f.required });
      return slot.row.el;
    }
    list.forEach(function (f) {
      var slot = { f: f }, node;
      slots[f.key] = slot;
      if (scope === "variant" && f.inherit) node = inheritable(f, slot); else node = plain(f, slot);
      panels[f.tab].appendChild(node);
      /* the first value */
      if (!(scope === "variant" && f.inherit)) slot.control.set(startValue(f));
    });

    function startValue(f) {
      var v = rec[f.key];
      if (f.type === "relationOne") {
        var id = rec[f.key];
        return id ? { id: String(id), label: String(rec[labelKey(f.key)] || id) } : null;
      }
      return v === undefined ? fields.emptyOf(f) : v;
    }

    function inheritable(f, slot) {
      var control = pim.controls.make(f, { onChange: function () { slot.mode = "overridden"; touched(); } }), row = kit.fieldRow(f.label, control, { help: f.help, required: false });
      var headBox = el("div", "pim-inh-head"), chip = el("span", "chip"), actions = el("div", "pim-inh-acts"), note = el("p", "small pim-inh-note"),
        bOver = kit.btn("Override", "pim-override"), bReset = kit.btn("Reset to inherited", "pim-reset"), bHide = kit.btn("Hide", "pim-hide");
      slot.control = control; slot.row = row; slot.mode = modeOf(f);
      headBox.appendChild(row.label); headBox.appendChild(chip); actions.appendChild(bOver); actions.appendChild(bReset); actions.appendChild(bHide); headBox.appendChild(actions);
      row.el.insertBefore(headBox, row.el.firstChild);
      row.el.insertBefore(note, control.el);
      slot.chip = chip; slot.note = note;
      function inheritedValue() { return api.inheritedOf(rec, f.key); }
      function paint() {
        var m = slot.mode, inh = inheritedValue();
        chip.setAttribute("class", "chip " + (m === "inherited" ? "chip-info" : m === "overridden" ? "chip-warn" : "chip-neutral"));
        chip.textContent = m === "inherited" ? "Inherited from family" : m === "overridden" ? "Overridden on this variant" : "Hidden on this variant";
        slot.row.error("");
        control.el.hidden = m === "hidden";
        control.setReadOnly(m !== "overridden");
        bOver.hidden = m === "overridden"; bReset.hidden = m === "inherited"; bHide.hidden = m === "hidden";
        note.hidden = m === "overridden";
        note.textContent = m === "hidden" ? "This section is hidden on this variant: members will not see it, whatever the family says."
          : (inh.known ? "" : "The family's value is shown after you save.");
        note.hidden = !note.textContent;
        bOver.setAttribute("aria-label", "Override " + f.label); bReset.setAttribute("aria-label", "Reset " + f.label + " to inherited"); bHide.setAttribute("aria-label", "Hide " + f.label);
      }
      /* BE-2 keeps some sections as one object (overview + supporting image, the nutrition facts, the usage section): they are
         overridden, reset or hidden together, so a change of mode on one part is made on all its parts. */
      function setMode(m, fromBundle) {
        if (f.bundle && !fromBundle) list.forEach(function (o2) { if (o2 !== f && o2.bundle === f.bundle && slots[o2.key] && slots[o2.key].setMode) slots[o2.key].setMode(m, true); });
        var inh = inheritedValue();
        if (m === "inherited") control.set(kit.clone(inh.value !== undefined ? inh.value : fields.emptyOf(f)));
        if (m === "overridden" && slot.mode === "hidden") control.set(kit.clone(inh.value !== undefined ? inh.value : fields.emptyOf(f)));
        slot.mode = m; paint(); touched();
      }
      bOver.addEventListener("click", function () { setMode("overridden"); if (control.focus) control.focus(); });
      bReset.addEventListener("click", function () { setMode("inherited"); bOver.focus(); kit.announce(f.label + " reset to inherited"); });
      bHide.addEventListener("click", function () { setMode("hidden"); bReset.focus(); kit.announce(f.label + " hidden"); });
      slot.paint = paint;
      slot.setMode = setMode;
      /* the first value: an override's own value, else the family's */
      var ov = rec.overrides || {}, inh0 = inheritedValue();
      control.set(slot.mode === "overridden" ? kit.clone(ov[f.key]) : kit.clone(inh0.value !== undefined ? inh0.value : fields.emptyOf(f)));
      paint();
      return row.el;
    }

    /* the variant's category comes from its family */
    if (scope === "variant" && panels.basic) {
      var ro = el("p", "dash-copy pim-derived"), strong = el("strong", "", "Category: ");
      ro.appendChild(strong); ro.appendChild(document.createTextNode(rec.category_name ? rec.category_name + " (set on the family)" : "set on the family"));
      panels.basic.insertBefore(ro, panels.basic.children[1] || null);
    }
    /* a saved variant's name is its catalog product's, edited here (the slug stays: it is the product's address) */
    /* a saved variant stays in its family */
    if (scope === "variant" && !isNew && slots.family_id) slots.family_id.control.setReadOnly(true);
    /* BE-2: the SKU links the catalog product and cannot change (409 sku_locked) */
    if (scope === "variant" && !isNew && !infoOnly && slots.sku) {
      slots.sku.control.setReadOnly(true);
      slots.sku.row.el.classList.add("pim-locked");
      slots.sku.row.el.appendChild(el("p", "hint pim-lock-note", "Locked: the SKU links this variant to its catalog product and cannot be changed."));
    }

    /* the slug follows the name until the person edits the slug */
    if (isNew && slots.name && slots.slug) {
      slots.name.control.input.addEventListener("input", function () { if (!slugTouched) slots.slug.control.set(pim.controls.slugify(slots.name.control.get())); paintHead(); });
      slots.slug.control.input.addEventListener("input", function () { slugTouched = true; });
    } else if (slots.name) slots.name.control.input.addEventListener("input", paintHead);

    /* ---- collect, validate, save ---- */
    function payload() {
      var body = {}, ov = {};
      list.forEach(function (f) {
        var s = slots[f.key];
        if (scope === "variant" && f.inherit) {
          if (s.mode === "overridden") ov[f.key] = s.control.get();
          else if (s.mode === "hidden") ov[f.key] = kit.clone(api.HIDDEN);
          /* per contract S: reset to inherited is a null for a key the variant had; a key it never had is simply not sent */
          else if (rec.overrides && Object.prototype.hasOwnProperty.call(rec.overrides, f.key)) ov[f.key] = null;
        } else {
          var v = s.control.get();
          body[f.key] = f.type === "relationOne" ? (v ? v.id : "") : (typeof v === "string" ? v.trim() : v);
        }
      });
      if (scope === "variant") body.overrides = ov;
      return body;
    }
    function validate() {
      var first = null;
      list.forEach(function (f) {
        var s = slots[f.key];
        if (scope === "variant" && f.inherit && s.mode !== "overridden") return;
        var m = s.row.validate();
        if (m && !first) first = f;
      });
      if (first) { tabs.select(first.tab); slots[first.key].control.focus && slots[first.key].control.focus(); }
      return !first;
    }
    function applyServerErrors(fieldsMap) {
      var first = null;
      Object.keys(fieldsMap || {}).forEach(function (k) {
        var s = slots[k]; if (!s) return;
        s.row.error(String(fieldsMap[k])); if (!first) first = k;
      });
      if (first) { tabs.select(slots[first].f.tab); if (slots[first].control.focus) slots[first].control.focus(); }
      return !!first;
    }
    function load(next) {
      rec = kit.clone(next);
      list.forEach(function (f) {
        var s = slots[f.key];
        if (scope === "variant" && f.inherit) { s.mode = modeOf(f); var ov = rec.overrides || {}, inh = api.inheritedOf(rec, f.key);
          s.control.set(s.mode === "overridden" ? kit.clone(ov[f.key]) : kit.clone(inh.value !== undefined ? inh.value : fields.emptyOf(f))); s.paint(); }
        else s.control.set(startValue(f));
      });
      paintHead();
      if (bar) bar.render(rec);
      setDirty(false);
    }
    saveBtn.addEventListener("click", function () {
      if (saving) return;
      msg.hidden = true; okMsg.hidden = true;
      if (!validate()) { msg.textContent = "Some fields need attention. They are marked on their tabs."; msg.hidden = false; return; }
      saving = true; saveBtn.disabled = true;
      var call = isNew ? api.create(scope, payload()) : api.save(scope, rec.id, payload());
      call.then(function (res) {
        saving = false; saveBtn.disabled = false;
        if (!res.ok) {
          if (F.left(res)) return;
          var mapped = applyServerErrors(res.fields);
          msg.textContent = res.message || (mapped ? "Check the highlighted fields." : "That could not be saved. Try again.");
          msg.hidden = false; return;
        }
        var created = isNew;
        if (!created) { load(res.data); okMsg.textContent = "Saved."; okMsg.hidden = false; kit.announce("Saved"); }
        else setDirty(false);
        if (o.onSaved) o.onSaved(res.data, created);
      });
    });

    paintHead();
    root.appendChild(head); root.appendChild(msg); root.appendChild(okMsg);
    if (bar) root.appendChild(bar.el);
    root.appendChild(tabs.list);
    tabList.forEach(function (t) { root.appendChild(panels[t.id]); });
    tabs.select(tabList[0].id);
    return { el: root, panel: function (id) { return panels[id]; }, dirty: function () { return dirty; }, bar: bar, tabs: tabs, header: hacts, slots: slots, payload: payload,
      record: function () { return rec; }, save: function () { saveBtn.click(); } };
  }

  /* ---- new variant from a family ---- */
  function newVariantDialog(o) {
    var form = {}, famCtl = null, errAll = el("p", "field-err"), rows = {}, skuField = null, skuHint = null, infoCtl = null;
    var HINT_CATALOG = "The product name comes from the catalog product that has this SKU. Enter the SKU of an existing catalog product that has no variant yet.";
    function setInfo(on) { skuField.required = !on; skuField.code = on; rows.sku.label.textContent = "SKU" + (on ? "" : " *"); rows.sku.error(""); skuHint.textContent = on ? HINT_INFO : HINT_CATALOG; }
    var HINT_INFO = "An info-only product is not in the selling catalog: it has no price, stock or order. It takes its name from the family. Its photo and shop code are set in the editor after you create it.";
    errAll.hidden = true; errAll.setAttribute("role", "alert");
    var d = kit.dialog({ title: o.duplicateOf ? "Duplicate variant" : "New variant from family", build: function (body, foot, dlg) {
      body.appendChild(el("p", "dash-copy", o.duplicateOf ? "The copy is a new draft in the same family with the same overrides. Give it its own SKU and slug." : "The new variant is a draft and inherits everything from its family. Add only what differs."));
      if (!o.familyId && !o.duplicateOf) {
        famCtl = pim.controls.make(fields.BY_KEY.family_id, {});
        rows.family = kit.fieldRow("Family", famCtl, { required: true }); body.appendChild(rows.family.el);
      }
      skuHint = el("p", "hint", HINT_CATALOG); body.appendChild(skuHint);
      [["sku", "SKU", true], ["slug", "Slug", true], ["variant_label", "Variant name", false], ["packaging", "Packaging size", false]].forEach(function (x) {
        var f = Object.assign({}, fields.BY_KEY[x[0]], { required: x[2] }), c = pim.controls.make(f, {});
        if (x[0] === "sku") skuField = f;
        form[x[0]] = c; rows[x[0]] = kit.fieldRow(x[1], c, { required: x[2] }); body.appendChild(rows[x[0]].el);
      });
      if (!o.duplicateOf) {
        infoCtl = pim.controls.make({ key: "info_only", label: "Info-only product", type: "bool", checkLabel: "Info-only product: not in the selling catalog (a partner brand, for example)" }, { onChange: function () {
          setInfo(infoCtl.get());
        } });
        body.appendChild(kit.fieldRow("Info-only product", infoCtl, {}).el);
      }
      /* the copy of an info-only variant is info-only (the backend carries it over): its SKU is optional and 3 to 64 letters and digits, as for a new info-only variant */
      if (o.duplicateOf && o.infoOnly) setInfo(true);
      var touchedSlug = false;
      form.sku.input.addEventListener("input", function () { if (!touchedSlug) form.slug.set(pim.controls.slugify(form.sku.get())); });
      form.slug.input.addEventListener("input", function () { touchedSlug = true; });
      body.appendChild(errAll);
      var go = el("button", "no-btn no-btn-primary", "Create variant"), cancel = kit.btn("Cancel", "");
      go.setAttribute("type", "button");
      cancel.addEventListener("click", function () { dlg.close(true); });
      go.addEventListener("click", function () {
        var bad = false, famId = o.duplicateOf || o.familyId || (famCtl.get() && famCtl.get().id);
        Object.keys(rows).forEach(function (k) { if (rows[k].validate()) bad = true; });
        if (!famId) { bad = true; }
        if (bad) return;
        go.disabled = true; errAll.hidden = true;
        (o.duplicateOf ? api.duplicateVariant(o.duplicateOf, { slug: form.slug.get().trim(), sku: form.sku.get().trim(), variant_label: form.variant_label.get().trim(), packaging: form.packaging.get().trim() }) : api.newVariantFromFamily(famId, Object.assign({ slug: form.slug.get().trim(), variant_label: form.variant_label.get().trim(), packaging: form.packaging.get().trim(), sku: form.sku.get().trim() }, infoCtl && infoCtl.get() ? { info_only: true } : {}))).then(function (res) {
          go.disabled = false;
          if (!res.ok) {
            Object.keys(res.fields || {}).forEach(function (k) { if (rows[k]) rows[k].error(String(res.fields[k])); });
            errAll.textContent = res.message || "The variant could not be created."; errAll.hidden = false; return;
          }
          dlg.close(false); if (o.onCreated) o.onCreated(res.data);
        });
      });
      foot.appendChild(cancel); foot.appendChild(go);
    } });
    return d;
  }

  /* ---- bulk assignment (contract S v2: families only; Add or Remove) ---- */
  var BULK_FIELDS = [["ingredient_ids", "Ingredients", "ingredients"], ["topic_ids", "Health topics (draft links)", "topics"], ["research_ids", "Research references (draft links)", "research"],
    ["faq_ids", "FAQs", "faqs"], ["resource_ids", "Marketing resources", "marketing"], ["certification_ids", "Certifications", "certifications"]];
  /* BE-2 skip reasons, in words */
  var SKIP_WORDS = { family_archived: "skipped, the family is archived", no_change: "nothing to change (already added, or not there to remove)" };
  /* o: {ids: [family ids], onDone(answer)}; or {fixed: {field, values: [{id, label}], what}, pickFamilies: true} to assign one library record to chosen families. */
  function bulkDialog(o) {
    var errAll = el("p", "field-err"), pickerCtl = null, famCtl = null, fieldKey = o.fixed ? o.fixed.field : BULK_FIELDS[0][0], holder = el("div", ""), action = "add", confirming = false,
      result = el("div", ""), warn = el("p", "dash-copy pim-bulk-warn"), sel;
    errAll.hidden = true; errAll.setAttribute("role", "alert"); warn.hidden = true; warn.setAttribute("role", "status"); result.setAttribute("aria-live", "polite");
    function mountPicker() {
      var def = BULK_FIELDS.filter(function (b) { return b[0] === fieldKey; })[0];
      if (o.fixed) return;
      holder.textContent = "";
      pickerCtl = pim.controls.make({ key: def[0], label: def[1], type: "relation", kind: def[2] }, {});
      holder.appendChild(kit.fieldRow("Items", pickerCtl, {}).el);
    }
    function choose(label, id, choices, first, fn) {
      var w = el("div", ""), f = el("div", "field"), lab = el("label", "", label), s2 = el("select");
      s2.setAttribute("id", kit.nextId(id)); lab.setAttribute("for", s2.id);
      choices.forEach(function (b) { var op = el("option", "", b[1]); op.setAttribute("value", b[0]); s2.appendChild(op); });
      w.appendChild(s2); f.appendChild(lab); f.appendChild(w);
      var combo = F.combo(s2, label, choices, "", fn); s2.value = first; combo.sync();
      return f;
    }
    var title = o.fixed ? "Assign " + o.fixed.what + " to families" : "Assign shared items to " + o.ids.length + (o.ids.length === 1 ? " family" : " families");
    return kit.dialog({ title: title, build: function (body, foot, dlg) {
      body.appendChild(el("p", "dash-copy", "Shared items belong to families, and every variant of a family follows. Add creates the missing links; health topic and research links start as drafts that need review."));
      body.appendChild(choose("Action", "pim-bulk-act", [["add", "Add"], ["remove", "Remove"]], "add", function (v) { action = v; confirming = false; paint(); }));
      if (!o.fixed) body.appendChild(choose("What to assign", "pim-bulk", BULK_FIELDS.map(function (b) { return [b[0], b[1]]; }), fieldKey, function (v) { fieldKey = v; mountPicker(); }));
      if (o.pickFamilies) { famCtl = pim.controls.make({ key: "families", label: "Families", type: "relation", kind: "families" }, {}); holder.appendChild(kit.fieldRow("Families", famCtl, {}).el); }
      body.appendChild(holder); mountPicker(); body.appendChild(warn); body.appendChild(errAll); body.appendChild(result);
      var go = el("button", "no-btn no-btn-primary", "Assign"), cancel = kit.btn("Close", "");
      go.setAttribute("type", "button");
      function paint() {
        go.textContent = action === "add" ? "Assign" : confirming ? "Yes, remove" : "Remove";
        warn.hidden = action !== "remove";
        warn.textContent = confirming ? "Please confirm." : "Remove deletes links that are not published and archives links that are published.";
      }
      paint();
      cancel.addEventListener("click", function () { dlg.close(true); });
      go.addEventListener("click", function () {
        var values = o.fixed ? o.fixed.values : pickerCtl.get(), ids = o.pickFamilies ? famCtl.get().map(function (x) { return x.id; }) : o.ids;
        errAll.hidden = true; result.textContent = "";
        if (!ids.length || !values.length) { errAll.textContent = !values.length ? "Choose at least one item." : "Choose at least one family."; errAll.hidden = false; return; }
        if (action === "remove" && !confirming) { confirming = true; paint(); return; }
        go.disabled = true;
        api.bulkAssign(ids, fieldKey, values, action === "add").then(function (res) {
          go.disabled = false; confirming = false; paint();
          if (!res.ok) { if (F.left(res)) return; errAll.textContent = res.message || "That could not be done."; errAll.hidden = false; return; }
          var sk = Array.isArray(res.data.skipped) ? res.data.skipped : [];
          result.appendChild(el("p", "hint", "Changed " + (res.data.changed || 0) + (sk.length ? ", skipped " + sk.length + ":" : ".")));
          if (sk.length) { var ul = el("ul", "pim-links"); sk.forEach(function (x) { ul.appendChild(el("li", "", "Family " + String(x.id) + ": " + (SKIP_WORDS[x.reason] || String(x.reason || "skipped").replace(/_/g, " ")))); }); result.appendChild(ul); }
          kit.announce("Changed " + (res.data.changed || 0));
          if (o.onDone) o.onDone(res.data);
        });
      });
      foot.appendChild(cancel); foot.appendChild(go);
    } });
  }

  pim.editor = { open: open, newVariantDialog: newVariantDialog, bulkDialog: bulkDialog, BULK_FIELDS: BULK_FIELDS };
})();
