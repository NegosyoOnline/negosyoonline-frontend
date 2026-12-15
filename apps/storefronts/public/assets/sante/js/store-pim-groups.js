/* The Display groups screens of the Products (PIM) pages (ClickUp z8uq9mqc4e, parent z8uq9mqc44; API contract v1, kind `groups`).
   A display group puts several variants on ONE storefront page: the member chooses options (for example Flavor and Pack Size) and lands on the
   matching variant. This file holds the list, the editor, and the checks the editor makes before it saves (the API checks again and its answer is shown).

   NOPim.screens.groups is {list(ctx), edit(ctx, id)}, drawn like the other screens.
   NOPim.groups.open({record, onDirty, onSaved(rec, created), categories}) -> {el, payload(), validate(), save(), addVariant(row), items(), optionGroups(), ...}  the editor
   NOPim.groups.check(rec) -> {fields, rows, ok}  the checks alone (no screen): fields {title, slug, option_groups, items, default_variant_id} each a sentence,
     rows {<member index>: sentence}. The same words are used for what the API answers, keyed by field.
   Shape of a record (the contract's): {id, slug, title, description, category_id, order, status, meta, option_groups: [{key, label, values: [{key, label}]}],
     items: [{variant_id, sku, name, variant_label, options: {<option key>: <value key>}, order}], default_variant_id}. sku, name and variant_label are echoes.
   Everything is drawn as text (textContent), never as markup. Load after pim-screens.js. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, api = pim.api, el = F.el;
  var screens = pim.screens = pim.screens || {};
  var SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/, KEY = /^[a-z0-9]+([-_][a-z0-9]+)*$/;
  var STATUS_CHOICES = [["", "All statuses"]].concat(api.STATUS.map(function (s) { return [s, api.STATUS_WORDS[s]]; }));

  function text(v) { return v === null || v === undefined ? "" : String(v).trim(); }
  function same(a, b) { return text(a) !== "" && text(a) === text(b); }
  function blankRecord() { return { status: "draft", title: "", slug: "", description: "", category_id: "", order: "", option_groups: [], items: [], default_variant_id: "" }; }

  /* ---------------- the checks (mirror the contract's validation; the API has the last word) ---------------- */
  function comboOf(groups, options) { return groups.map(function (g) { return g.key + "=" + text((options || {})[g.key]); }).join("|"); }
  function check(rec) {
    var fields = {}, rows = {}, groups = rec.option_groups || [], items = rec.items || [], msg = "", seenKeys = {}, seenCombo = {}, seenVariant = {};
    if (!text(rec.title)) fields.title = "Enter a title.";
    else if (text(rec.title).length > 160) fields.title = "Use 160 characters or fewer.";
    if (!text(rec.slug)) fields.slug = "Enter a slug.";
    else if (!SLUG.test(text(rec.slug))) fields.slug = "Use lower case letters, numbers and hyphens.";
    groups.forEach(function (g, i) {
      var n = "Option group " + (i + 1), seenVals = {};
      if (msg) return;
      if (!text(g.key)) msg = n + " needs a key.";
      else if (!KEY.test(text(g.key))) msg = n + ": the key uses lower case letters, numbers, hyphens or underscores.";
      else if (seenKeys[text(g.key)]) msg = "Two option groups use the key " + text(g.key) + ".";
      else if (!text(g.label)) msg = n + " needs a label.";
      else if (!(g.values || []).length) msg = n + " (" + text(g.label) + ") needs at least one value.";
      seenKeys[text(g.key)] = true;
      (g.values || []).forEach(function (v, j) {
        if (msg) return;
        if (!text(v.key)) msg = n + " (" + text(g.label) + "), value " + (j + 1) + " needs a key.";
        else if (!KEY.test(text(v.key))) msg = n + " (" + text(g.label) + "): the value key " + text(v.key) + " uses lower case letters, numbers, hyphens or underscores.";
        else if (seenVals[text(v.key)]) msg = n + " (" + text(g.label) + ") has the value key " + text(v.key) + " twice.";
        else if (!text(v.label)) msg = n + " (" + text(g.label) + "), value " + (j + 1) + " needs a label.";
        seenVals[text(v.key)] = true;
      });
    });
    if (msg) fields.option_groups = msg;
    items.forEach(function (it, i) {
      var m = "";
      if (!text(it.variant_id)) m = "Choose a product.";
      else if (seenVariant[text(it.variant_id)] !== undefined) m = "This product is already a member (row " + (seenVariant[text(it.variant_id)] + 1) + ").";
      seenVariant[text(it.variant_id)] = seenVariant[text(it.variant_id)] === undefined ? i : seenVariant[text(it.variant_id)];
      groups.forEach(function (g) {
        if (m) return;
        var v = text((it.options || {})[g.key]);
        if (!v) m = "Choose a value for " + (text(g.label) || g.key) + ".";
        else if (!(g.values || []).some(function (x) { return text(x.key) === v; })) m = v + " is not a value of " + (text(g.label) || g.key) + ".";
      });
      if (!m) {
        var k = comboOf(groups, it.options);
        if (seenCombo[k] !== undefined) m = "Same combination as row " + (seenCombo[k] + 1) + ". Each combination can have only one product.";
        else seenCombo[k] = i;
      }
      if (m) rows[i] = m;
    });
    var firstRow = Object.keys(rows)[0];
    if (firstRow !== undefined) fields.items = "Row " + (Number(firstRow) + 1) + ": " + rows[firstRow];
    if (text(rec.default_variant_id) && !items.some(function (it) { return same(it.variant_id, rec.default_variant_id); })) fields.default_variant_id = "The default product must be one of the members.";
    return { fields: fields, rows: rows, ok: !Object.keys(fields).length };
  }

  /* ---------------- the editor ---------------- */
  function ln(label, cls) { var s = el("span", cls || "small", label); return s; }
  function plainInput(label, value, onInput, max) {
    var n = el("input", "input"), id = kit.nextId("pim-grp");
    n.setAttribute("type", "text"); n.setAttribute("id", id); n.setAttribute("aria-label", label); n.setAttribute("autocomplete", "off"); n.setAttribute("spellcheck", "false");
    if (max) n.setAttribute("maxlength", String(max));
    n.value = value || "";
    n.addEventListener("input", function () { n.removeAttribute("aria-invalid"); onInput(n.value); });
    return n;
  }
  function card(title, help) {
    var c = el("section", "dash-card pim-panel pim-grp-card");
    c.appendChild(el("h2", "", title));
    if (help) c.appendChild(el("p", "hint", help));
    return c;
  }
  function errLine() { var e = el("p", "field-err"); e.hidden = true; e.setAttribute("role", "alert"); return e; }
  function say(node, msg) { node.textContent = msg || ""; node.hidden = !msg; }
  function move(list, i, d) { var j = i + d; if (j < 0 || j >= list.length) return false; var x = list.splice(i, 1)[0]; list.splice(j, 0, x); return true; }

  function open(o) {
    var rec = kit.clone(o.record) || blankRecord(), isNew = !rec.id, root = el("div", "view pim-editor pim-grp"), st, dirty = false, saving = false, known = {}, categories = o.categories || [["", "No category"]];
    var head = el("div", "head-row pim-head"), h1 = el("h1", "pim-title", rec.title || "New display group"), save = el("button", "no-btn no-btn-primary", isNew ? "Create group" : "Save changes"), acts = el("div", "pim-head-acts");
    var msg = errLine(), ok = el("p", "hint"), bar = null, ctl = {}, rows = {}, slugTouched = !isNew;
    var optBox = el("div", "pim-grp-opts"), optErr = errLine(), itemBox = el("div", "pim-grp-items"), itemErr = errLine(), defBox = el("div", ""), defErr = errLine(), defCtl = null, picker;
    ok.hidden = true; ok.setAttribute("role", "status"); save.setAttribute("type", "button");

    function setDirty(b) { dirty = b; if (o.onDirty) o.onDirty(b); }
    function touch() { setDirty(true); ok.hidden = true; }
    function fromRecord(r) {
      var items = (kit.clone(r.items) || []).map(function (it, i) { it.options = it.options || {}; it.pos = i; return it; });
      items.sort(function (a, b) { return (a.order == null ? 1e9 : a.order) - (b.order == null ? 1e9 : b.order) || a.pos - b.pos; });
      return { option_groups: kit.clone(r.option_groups) || [], items: items, default_variant_id: text(r.default_variant_id) };
    }
    st = fromRecord(rec);
    st.items.forEach(function (it) { known[text(it.variant_id)] = { name: it.name, sku: it.sku, variant_label: it.variant_label }; });

    /* ---- details card ---- */
    var details = card("Details");
    [
      ["title", { key: "title", label: "Title", type: "text", required: true, max: 160, help: "The name members see on the product page." }],
      ["slug", { key: "slug", label: "Slug", type: "slug", required: true, max: 80, help: "Lower case letters, numbers and hyphens. It is the group's address." }],
      ["description", { key: "description", label: "Description", type: "textarea", max: 600, help: "Shown on the product page in place of a single product's name. Leave empty to use the chosen product's own description." }],
      ["category_id", { key: "category_id", label: "Category", type: "select", options: categories }],
      ["order", { key: "order", label: "Display order", type: "number" }]
    ].forEach(function (d) {
      var c = pim.controls.make(d[1], { onChange: touch });
      c.set(rec[d[0]]); ctl[d[0]] = c;
      rows[d[0]] = kit.fieldRow(d[1].label, c, { help: d[1].help, required: d[1].required });
      details.appendChild(rows[d[0]].el);
    });
    if (isNew) {
      ctl.title.input.addEventListener("input", function () { if (!slugTouched) ctl.slug.set(pim.controls.slugify(ctl.title.get())); });
      ctl.slug.input.addEventListener("input", function () { slugTouched = true; });
    }
    ctl.title.input.addEventListener("input", function () { h1.textContent = ctl.title.get() || "New display group"; });

    /* ---- option groups ---- */
    function renameKey(groupKey, from, to) {
      /* a renamed option key or value key follows into every member, so nothing is lost */
      st.items.forEach(function (it) {
        if (groupKey === null) { if (from in it.options) { it.options[to] = it.options[from]; delete it.options[from]; } } else if (it.options[groupKey] === from) it.options[groupKey] = to;
      });
    }
    function renderOptions() {
      optBox.textContent = "";
      st.option_groups.forEach(function (g, gi) {
        var li = el("div", "pim-item pim-grp-opt"), top = el("div", "pim-grp-line"), keyIn, labIn, a = el("div", "pim-item-acts");
        var up = kit.btn("Up", "", "Move option group " + (gi + 1) + " up"), down = kit.btn("Down", "", "Move option group " + (gi + 1) + " down"), rm = kit.btn("Remove", "", "Remove option group " + (gi + 1));
        var oldKey = g.key;
        labIn = plainInput("Option group " + (gi + 1) + " label", g.label, function (v) { g.label = v; touch(); }, 60);
        keyIn = plainInput("Option group " + (gi + 1) + " key", g.key, function (v) { g.key = v; touch(); }, 40);
        keyIn.addEventListener("change", function () { if (text(oldKey) && text(g.key) && oldKey !== g.key) renameKey(null, oldKey, g.key); oldKey = g.key; renderItems(); renderDefault(); });
        labIn.addEventListener("change", function () { renderItems(); });
        up.disabled = gi === 0; down.disabled = gi === st.option_groups.length - 1;
        up.addEventListener("click", function () { if (move(st.option_groups, gi, -1)) { touch(); renderOptions(); renderItems(); } });
        down.addEventListener("click", function () { if (move(st.option_groups, gi, 1)) { touch(); renderOptions(); renderItems(); } });
        rm.addEventListener("click", function () { st.items.forEach(function (it) { delete it.options[g.key]; }); st.option_groups.splice(gi, 1); touch(); renderOptions(); renderItems(); });
        top.appendChild(el("strong", "", "Option " + (gi + 1)));
        a.appendChild(up); a.appendChild(down); a.appendChild(rm); top.appendChild(a);
        li.appendChild(top);
        var f1 = el("div", "pim-grp-pair"), l1 = el("label", "small", "Label (members see it)"), l2 = el("label", "small", "Key (a short code, not shown)");
        l1.appendChild(labIn); l2.appendChild(keyIn); f1.appendChild(l1); f1.appendChild(l2); li.appendChild(f1);
        li.appendChild(el("p", "small pim-grp-vh", "Values, in the order members see them"));
        var vl = el("ul", "pim-links pim-grp-vals");
        g.values.forEach(function (v, vi) {
          var vli = el("li", "pim-grp-val"), oldV = v.key;
          var vl1 = plainInput("Option group " + (gi + 1) + ", value " + (vi + 1) + " label", v.label, function (x) { v.label = x; touch(); }, 80), vk = plainInput("Option group " + (gi + 1) + ", value " + (vi + 1) + " key", v.key, function (x) { v.key = x; touch(); }, 40);
          var vu = kit.btn("Up", "", "Move option " + (gi + 1) + " value " + (vi + 1) + " up"), vd = kit.btn("Down", "", "Move option " + (gi + 1) + " value " + (vi + 1) + " down"), vr = kit.btn("Remove", "", "Remove option " + (gi + 1) + " value " + (vi + 1));
          vk.addEventListener("change", function () { if (text(oldV) && text(v.key) && oldV !== v.key) renameKey(g.key, oldV, v.key); oldV = v.key; renderItems(); });
          vl1.addEventListener("change", function () { renderItems(); });
          vu.disabled = vi === 0; vd.disabled = vi === g.values.length - 1;
          vu.addEventListener("click", function () { if (move(g.values, vi, -1)) { touch(); renderOptions(); renderItems(); } });
          vd.addEventListener("click", function () { if (move(g.values, vi, 1)) { touch(); renderOptions(); renderItems(); } });
          vr.addEventListener("click", function () { st.items.forEach(function (it) { if (it.options[g.key] === v.key) it.options[g.key] = ""; }); g.values.splice(vi, 1); touch(); renderOptions(); renderItems(); });
          var cl = el("label", "small", "Label"), ck = el("label", "small", "Key"); cl.appendChild(vl1); ck.appendChild(vk); vli.appendChild(cl); vli.appendChild(ck); vli.appendChild(vu); vli.appendChild(vd); vli.appendChild(vr); vl.appendChild(vli);
        });
        li.appendChild(vl);
        var addV = kit.btn("Add value", "pim-grp-addv");
        addV.addEventListener("click", function () { g.values.push({ key: "", label: "" }); touch(); renderOptions(); });
        li.appendChild(addV);
        optBox.appendChild(li);
      });
      if (!st.option_groups.length) optBox.appendChild(el("p", "small", "No option groups yet. A group with none shows its one product and no choices."));
    }

    /* ---- members ---- */
    function labelOf(it) { var k = known[text(it.variant_id)] || {}; return { name: it.name || k.name || ("Product " + it.variant_id), sku: it.sku || k.sku || "", variant: it.variant_label || k.variant_label || "" }; }
    function renderItems(rowErrors) {
      itemBox.textContent = "";
      var table = el("table", "rtable pim-table"), thead = el("thead"), tbody = el("tbody"), hr = el("tr"), wrap = el("div", "sub-scroll");
      ["Order", "Product"].concat(st.option_groups.map(function (g) { return text(g.label) || text(g.key) || "Option"; })).concat([""]).forEach(function (t) { hr.appendChild(el("th", "", t)); });
      thead.appendChild(hr); table.appendChild(thead); table.appendChild(tbody); wrap.appendChild(table);
      var errs = rowErrors || {};
      st.items.forEach(function (it, i) {
        var tr = el("tr"), lab = labelOf(it), c0 = el("td"), c1 = el("td"), cEnd = el("td");
        c0.setAttribute("data-label", "Order"); c1.setAttribute("data-label", "Product"); cEnd.setAttribute("data-label", "");
        var up = kit.btn("Up", "", "Move " + lab.name + " up"), down = kit.btn("Down", "", "Move " + lab.name + " down"), rm = kit.btn("Remove", "", "Remove " + lab.name);
        up.disabled = i === 0; down.disabled = i === st.items.length - 1;
        up.addEventListener("click", function () { if (move(st.items, i, -1)) { touch(); renderItems(); renderDefault(); } });
        down.addEventListener("click", function () { if (move(st.items, i, 1)) { touch(); renderItems(); renderDefault(); } });
        rm.addEventListener("click", function () { st.items.splice(i, 1); if (!st.items.some(function (x) { return same(x.variant_id, st.default_variant_id); })) st.default_variant_id = ""; touch(); renderItems(); renderDefault(); });
        c0.appendChild(el("span", "", String(i + 1))); c0.appendChild(up); c0.appendChild(down);
        var box = el("div", ""); box.appendChild(el("strong", "", lab.name));
        box.appendChild(el("span", "small", [lab.sku ? "SKU " + lab.sku : "", lab.variant].filter(Boolean).join(" · ")));
        c1.appendChild(box);
        tr.appendChild(c0); tr.appendChild(c1);
        st.option_groups.forEach(function (g) {
          var td = el("td"), choices = [["", "Choose…"]].concat((g.values || []).filter(function (v) { return text(v.key); }).map(function (v) { return [v.key, text(v.label) || v.key]; }));
          td.setAttribute("data-label", text(g.label) || g.key);
          var c = pim.controls.select({ label: (text(g.label) || g.key) + " for " + lab.name }, { onChange: function () { it.options[g.key] = c.get(); touch(); say(itemErr, ""); tr.classList.remove("pim-grp-bad"); } }, choices);
          c.set(it.options[g.key] || "");
          td.appendChild(c.el); tr.appendChild(td);
        });
        cEnd.appendChild(rm); tr.appendChild(cEnd);
        if (errs[i]) { tr.classList.add("pim-grp-bad"); }
        tbody.appendChild(tr);
        if (errs[i]) { var er = el("tr", "pim-grp-errrow"), td2 = el("td"); td2.setAttribute("colspan", String(st.option_groups.length + 3)); td2.appendChild(el("span", "field-err", "Row " + (i + 1) + ": " + errs[i])); er.appendChild(td2); tbody.appendChild(er); }
      });
      if (!st.items.length) itemBox.appendChild(el("p", "small", "No products in this group yet. Search below to add one."));
      else itemBox.appendChild(wrap);
    }
    function renderDefault() {
      defBox.textContent = "";
      var choices = [["", "The first live product (automatic)"]].concat(st.items.filter(function (it) { return text(it.variant_id); }).map(function (it) {
        var l = labelOf(it); return [text(it.variant_id), l.name + (l.sku ? " (" + l.sku + ")" : "")];
      }));
      defCtl = pim.controls.select({ label: "Default product" }, { onChange: function () { st.default_variant_id = defCtl.get(); touch(); say(defErr, ""); } }, choices);
      defCtl.set(st.default_variant_id);
      st.default_variant_id = defCtl.get();
      defBox.appendChild(defCtl.el);
    }
    function addVariant(row) {
      var vid = text(row.id);
      if (st.items.some(function (it) { return same(it.variant_id, vid); })) { kit.announce("That product is already in the group"); return false; }
      known[vid] = { name: row.name || row.label, sku: row.sku || "", variant_label: row.variant_label || "" };
      st.items.push({ variant_id: vid, sku: row.sku || "", name: row.name || row.label || "", variant_label: row.variant_label || "", options: {}, order: st.items.length + 1 });
      touch(); renderItems(); renderDefault(); say(itemErr, "");
      return true;
    }

    /* ---- assemble ---- */
    var optCard = card("Options", "What members choose between, for example Flavor and Pack Size. Each option has values; every product below takes one value of each option.");
    var addOpt = kit.btn("Add option group", "pim-grp-addo");
    addOpt.addEventListener("click", function () { st.option_groups.push({ key: "", label: "", values: [{ key: "", label: "" }] }); touch(); renderOptions(); renderItems(); });
    optCard.appendChild(optBox); optCard.appendChild(addOpt); optCard.appendChild(optErr);

    var itemCard = card("Products in this group", "Each product takes one value of every option. A combination with no product is shown to members as not available.");
    itemCard.appendChild(itemBox);
    picker = kit.picker({ multi: false, label: "Add a product", placeholder: "Search products to add…", required: false,
      search: function (q) {
        return api.list("variants", { q: q }).then(function (res) {
          if (!res.ok) return [];
          return res.data.rows.filter(function (r) { return !st.items.some(function (it) { return same(it.variant_id, r.id); }); }).map(function (r) {
            known[text(r.id)] = { name: r.name, sku: r.sku || "", variant_label: r.variant_label || "" };
            return { id: String(r.id), label: String(r.name), sub: [r.sku ? "SKU " + r.sku : "", r.variant_label].filter(Boolean).join(" · "), row: r };
          });
        });
      },
      onChange: function (v) {
        if (!v) return;
        var r = known[text(v.id)] || {};
        addVariant({ id: v.id, name: v.label, sku: r.sku, variant_label: r.variant_label });
        picker.set(null);
      } });
    itemCard.appendChild(kit.fieldRow("Add a product", picker, { help: "Search by name or SKU. A product can be in only one group." }).el);
    itemCard.appendChild(itemErr);
    var defCard = card("Default product", "The product members land on first. If you leave it automatic, the first live product in the order above is used.");
    defCard.appendChild(defBox); defCard.appendChild(defErr);

    head.appendChild(h1); acts.appendChild(save); head.appendChild(acts);
    var back = el("p"), a = el("a", "back", "Back to display groups");
    a.setAttribute("href", "/dashboard/command-center/product-information/groups/"); back.appendChild(a);
    root.appendChild(back); root.appendChild(head); root.appendChild(msg); root.appendChild(ok);
    if (!isNew) {
      bar = kit.editorialBar({ onTransition: function (to) {
        if (dirty) { bar.error("Save your changes before changing the status."); return; }
        bar.busy(true);
        api.setStatus("group", rec.id, to).then(function (res) {
          bar.busy(false);
          if (!res.ok) { if (F.left(res)) return; bar.error(res.message || "The status could not be changed."); return; }
          rec.status = res.data.status; rec.meta = res.data.meta; rec.has_unpublished_changes = res.data.has_unpublished_changes; bar.render(rec);
          if (o.onStatus) o.onStatus(res.data);
        });
      } });
      bar.render(rec); root.appendChild(bar.el);
    }
    root.appendChild(details); root.appendChild(optCard); root.appendChild(itemCard); root.appendChild(defCard);
    renderOptions(); renderItems(); renderDefault();

    function payload() {
      return { title: ctl.title.get().trim(), slug: ctl.slug.get().trim(), description: ctl.description.get().trim(), category_id: ctl.category_id.get(), order: ctl.order.get() === null ? "" : ctl.order.get(),
        option_groups: st.option_groups.map(function (g) { return { key: text(g.key), label: text(g.label), values: g.values.map(function (v) { return { key: text(v.key), label: text(v.label) }; }) }; }),
        items: st.items.map(function (it, i) { return { variant_id: text(it.variant_id), options: Object.assign({}, it.options), order: i + 1 }; }),
        default_variant_id: text(st.default_variant_id) };
    }
    /* what the checks found, drawn; true when everything is fine */
    function validate() {
      var res = check(payload());
      Object.keys(rows).forEach(function (k) { rows[k].error(res.fields[k] || ""); });
      say(optErr, res.fields.option_groups); say(itemErr, res.fields.items); say(defErr, res.fields.default_variant_id);
      renderItems(res.rows);
      return res;
    }
    /* an API answer keyed by field: the field it names, or the part of the form it belongs to */
    function showServer(fields, general) {
      var left = [];
      Object.keys(fields || {}).forEach(function (k) {
        var top = String(k).split(/[.[]/)[0], m = String(fields[k]);
        if (rows[top]) rows[top].error(m);
        else if (top === "option_groups") say(optErr, m);
        else if (top === "items") say(itemErr, m);
        else if (top === "default_variant_id") say(defErr, m);
        else left.push(m);
      });
      msg.textContent = left.length ? left.join(" ") : (general || "That could not be saved. Try again."); msg.hidden = false;
    }
    function doSave() {
      if (saving) return Promise.resolve(null);
      say(msg, ""); ok.hidden = true;
      var res = validate();
      if (!res.ok) { say(msg, "Some fields need attention."); return Promise.resolve(null); }
      saving = true; save.disabled = true;
      var body = payload();
      return (isNew ? api.create("group", body) : api.save("group", rec.id, body)).then(function (r) {
        saving = false; save.disabled = false;
        if (!r.ok) { if (F.left(r)) return null; showServer(r.fields, r.message); return null; }
        setDirty(false);
        var created = isNew;
        rec = kit.clone(r.data);
        if (!created) {
          st = fromRecord(rec); st.items.forEach(function (it) { known[text(it.variant_id)] = { name: it.name, sku: it.sku, variant_label: it.variant_label }; });
          renderOptions(); renderItems(); renderDefault();
          if (bar) bar.render(rec);
          ok.textContent = "Saved."; ok.hidden = false; kit.announce("Saved");
        }
        if (o.onSaved) o.onSaved(rec, created);
        return rec;
      });
    }
    save.addEventListener("click", doSave);
    return { el: root, ctl: ctl, rows: rows, bar: bar, save: doSave, payload: payload, validate: validate, addVariant: addVariant,
      dirty: function () { return dirty; }, saveButton: save, picker: picker, errors: { options: optErr, items: itemErr, def: defErr, general: msg }, defaultControl: function () { return defCtl; },
      items: function () { return st.items; }, optionGroups: function () { return st.option_groups; } };
  }

  /* ---------------- the screens ---------------- */
  function categoryChoices(first) {
    return api.list("categories", {}).then(function (res) { return [[first[0], first[1]]].concat(res.ok ? res.data.rows.map(function (c) { return [String(c.id), c.name]; }) : []); });
  }
  function failed(mount, words, retry) {
    var box = el("div", "fin-row"), b = el("button", "no-btn no-btn-ghost", "Try again");
    box.appendChild(el("p", "field-err", words)); b.setAttribute("type", "button"); b.addEventListener("click", retry); box.appendChild(b);
    mount.textContent = ""; mount.appendChild(box);
  }

  screens.groups = {
    list: function (ctx) {
      var mount = ctx.mount;
      categoryChoices(["", "All categories"]).then(function (cats) {
        var l = pim.lists.make({ title: "Display groups", sub: "A group puts several variants on one product page. Members choose options such as flavor and pack size.", search: "Search display groups", newLabel: "New group",
          empty: "No display groups yet.",
          onNew: function () { ctx.go("/dashboard/command-center/product-information/groups/#new"); },
          filters: [{ key: "category", label: "Category", choices: cats }, { key: "status", label: "Status", choices: STATUS_CHOICES }],
          load: function (p) { return api.list("groups", { q: p.q, category: p.category, status: p.status }); },
          columns: [
            { label: "Group", cell: function (r, td) { var b = el("div", ""); b.appendChild(el("strong", "", r.title)); b.appendChild(el("span", "small", r.slug)); td.appendChild(b); } },
            { label: "Category", cell: function (r, td) { td.textContent = r.category_name || "—"; } },
            { label: "Products", cell: function (r, td) { td.textContent = r.item_count == null ? "—" : String(r.item_count); } },
            { label: "Status", cell: function (r, td) { td.appendChild(kit.statusChip(r.status)); } },
            { label: "Updated", cell: function (r, td) { td.textContent = F.dayOf(r.updated_at) || "—"; } },
            { label: "", cell: function (r, td) { td.appendChild(pim.lists.openButton(r.title, function () { ctx.go("/dashboard/command-center/product-information/groups/#" + r.id); })); } }
          ] });
        mount.appendChild(l.el); l.reload();
      });
    },
    edit: function (ctx, id) {
      var mount = ctx.mount, isNew = id === "new";
      function draw(rec, cats) {
        mount.textContent = "";
        var ed = open({ record: rec, categories: cats, onDirty: ctx.onDirty, onSaved: function (saved, created) { if (created) ctx.go("/dashboard/command-center/product-information/groups/#" + saved.id, true); } });
        mount.appendChild(ed.el);
      }
      function fetchOne() {
        mount.textContent = ""; mount.appendChild(el("p", "dash-copy", "Loading the group…"));
        Promise.all([categoryChoices(["", "No category"]), isNew ? Promise.resolve({ ok: true, data: blankRecord() }) : api.get("group", id)]).then(function (got) {
          var res = got[1];
          if (!res.ok) { if (F.left(res)) return; failed(mount, res.status === 404 ? "That group does not exist." : "The group could not be loaded.", fetchOne); return; }
          draw(res.data, got[0]);
        });
      }
      fetchOne();
    }
  };
  pim.groups = { check: check, open: open, comboOf: comboOf };
})();
