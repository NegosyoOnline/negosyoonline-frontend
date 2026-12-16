/* One control for each field type of pim-fields.js (ClickUp z8uq9mq1ta, PIM-A): NOPim.controls.make(field, cfg) -> {el, input, get, set,
   setReadOnly, validate, focus} (the control shape described in pim-kit.js). cfg.onChange() is called after the person changes it.
   The house dropdown (NOFin.combo) is used for every choice list; the native select stays the source of truth, hidden. Text is set as
   a property only. Load after pim-kit.js and pim-fields.js. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, el = F.el;
  var SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

  function slugify(text) {
    return String(text || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s*\(dev sample\)\s*/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }

  function lengthMsg(f, v) { return f.max && String(v).length > f.max ? "Use " + f.max + " characters or fewer." : ""; }

  function textual(f, cfg) {
    var multi = f.type === "textarea", n = el(multi ? "textarea" : "input", multi ? "textarea" : "input");
    if (!multi) n.setAttribute("type", f.type === "number" ? "number" : f.type === "url" ? "url" : f.type === "date" ? "date" : "text");
    if (f.type === "number") n.setAttribute("inputmode", "numeric");
    if (f.type === "url") { n.setAttribute("inputmode", "url"); n.setAttribute("placeholder", "Paste the full address"); }
    n.setAttribute("autocomplete", "off"); n.setAttribute("spellcheck", f.type === "text" || multi ? "true" : "false");
    n.addEventListener("input", function () { n.removeAttribute("aria-invalid"); if (cfg.onChange) cfg.onChange(); });
    return { el: n, input: n,
      get: function () {
        var v = n.value;
        if (f.type === "number") return v === "" || v === null ? null : Number(v);
        return String(v);
      },
      set: function (v) { n.value = v === null || v === undefined ? "" : String(v); },
      setReadOnly: function (b) { n.disabled = !!b; },
      validate: function () {
        var v = String(n.value || "").trim();
        if (f.required && !v) return "Required.";
        if (f.orderUrl) { var bad = pim.api.checkOrderUrl(v); if (bad) return bad; }
        else if (f.type === "url" && !pim.isHttps(v)) return "The address must be a secure (https) address.";
        if (f.type === "slug" && v && !SLUG.test(v)) return "Use lower case letters, numbers and hyphens.";
        if (f.code && v && !/^[A-Za-z0-9]{3,64}$/.test(v)) return "Use 3 to 64 letters and digits.";
        if (f.type === "number" && v && !isFinite(Number(v))) return "Enter a number.";
        return lengthMsg(f, v);
      },
      focus: function () { n.focus(); } };
  }

  function bool(f, cfg) {
    var wrap = el("label", "pim-check"), cb = el("input"), t = el("span", "", f.checkLabel || "Yes");
    cb.setAttribute("type", "checkbox");
    cb.addEventListener("change", function () { if (cfg.onChange) cfg.onChange(); });
    wrap.appendChild(cb); wrap.appendChild(t);
    return { el: wrap, input: cb, get: function () { return !!cb.checked; }, set: function (v) { cb.checked = !!v; },
      setReadOnly: function (b) { cb.disabled = !!b; }, validate: function () { return ""; }, focus: function () { cb.focus(); } };
  }

  /* The house dropdown. options: [[value, words], ...], the first being the empty choice. */
  function select(f, cfg, choices) {
    var wrap = el("div", "pim-select"), sel = el("select"), combo, id = kit.nextId("pim-sel");
    sel.setAttribute("id", id);
    choices.forEach(function (c) { var o = el("option", "", c[1]); o.setAttribute("value", c[0]); sel.appendChild(o); });
    wrap.appendChild(sel);
    combo = F.combo(sel, f.label, choices, "", function () { if (cfg.onChange) cfg.onChange(); });
    return { el: wrap, input: combo.input, get: function () { return sel.value; },
      set: function (v) { sel.value = v || ""; combo.sync(); },
      setReadOnly: function (b) { combo.input.disabled = !!b; sel.disabled = !!b; },
      validate: function () { return f.required && !sel.value ? "Choose one." : ""; }, focus: function () { combo.input.focus(); } };
  }

  /* A short list of tokens to tick: get() is the list of ticked values (strings), in the order of the options. */
  function multi(f, cfg) {
    var box = el("div", "pim-multi"), boxes = [];
    box.setAttribute("role", "group"); box.setAttribute("aria-label", f.label);
    (f.options || []).forEach(function (o) {
      var lab = el("label", "pim-check"), cb = el("input");
      cb.setAttribute("type", "checkbox"); cb.addEventListener("change", function () { if (cfg.onChange) cfg.onChange(); });
      lab.appendChild(cb); lab.appendChild(el("span", "", o[1])); box.appendChild(lab); boxes.push([o[0], cb]);
    });
    return { el: box, get: function () { return boxes.filter(function (b) { return b[1].checked; }).map(function (b) { return b[0]; }); },
      set: function (v) { var on = Array.isArray(v) ? v : []; boxes.forEach(function (b) { b[1].checked = on.indexOf(b[0]) >= 0; }); },
      setReadOnly: function (r) { boxes.forEach(function (b) { b[1].disabled = !!r; }); }, validate: function () { return ""; }, focus: function () { if (boxes[0]) boxes[0][1].focus(); } };
  }

  function iconSelect(f, cfg) {
    var choices = [["", "No icon"]].concat(pim.api.ICONS.map(function (t) { return [t, t.replace(/-/g, " ")]; }));
    return select(f, cfg, choices);
  }

  /* Long text: a list of blocks {type: "p"|"h"|"list", text | items}. The editor holds each as a type and a text (a list: one line per item). */
  function blocks(f, cfg) {
    var rep = kit.repeatable({ label: f.label, itemLabel: "Block", enable: false, max: 40, summaryKey: "text", control: make, onChange: function () { if (cfg.onChange) cfg.onChange(); },
      item: [{ key: "type", label: "Block type", type: "select", options: "blocks", required: true }, { key: "text", label: "Text (a list: one item per line)", type: "textarea", max: 4000 }] });
    var typeChoices = [["p", "Paragraph"], ["h", "Heading"], ["list", "List"]];
    function toEditor(list) {
      return (Array.isArray(list) ? list : []).map(function (b) { return { type: b.type || "p", text: b.type === "list" ? (b.items || []).join("\n") : b.text || "" }; });
    }
    function fromEditor(list) {
      return list.map(function (b) {
        if (b.type === "list") return { type: "list", items: String(b.text).split("\n").map(function (x) { return x.trim(); }).filter(Boolean) };
        return { type: b.type, text: String(b.text).trim() };
      }).filter(function (b) { return b.type === "list" ? b.items.length : b.text; });
    }
    /* the block type dropdown needs its own choices */
    var inner = rep;
    function make(field, c) { return field.options === "blocks" ? select(field, c, typeChoices) : make2(field, c); }
    var out = { el: inner.el, get: function () { return fromEditor(inner.get()); }, set: function (v) { inner.set(toEditor(v)); },
      setReadOnly: inner.setReadOnly, validate: inner.validate, focus: inner.focus, rep: inner };
    return out;
  }

  function relation(f, cfg, multi) {
    return kit.picker({ kind: f.kind, multi: multi, label: f.label, required: f.required, placeholder: "Search " + (f.kind === "variants" ? "products" : f.kind) + "…",
      search: function (q) { return pim.api.search(f.kind, q); }, onChange: function () { if (cfg.onChange) cfg.onChange(); } });
  }

  function repeat(f, cfg) {
    return kit.repeatable({ label: f.label, itemLabel: f.itemLabel, enable: f.noEnable ? false : undefined, item: f.item, max: f.max, summaryKey: f.summaryKey, control: make2,
      onChange: function () { if (cfg.onChange) cfg.onChange(); } });
  }

  function make2(f, cfg) {
    cfg = cfg || {};
    if (f.type === "bool") return bool(f, cfg);
    if (f.type === "multi") return multi(f, cfg);
    if (f.type === "select") return f.options === "icons" ? iconSelect(f, cfg) : select(f, cfg, f.options);
    if (f.type === "media") return kit.mediaPicker({ kind: f.mediaKind, noun: f.mediaNoun || ({ document: "document", video: "video", image: "image" }[f.mediaKind]), label: f.label, required: f.required, search: function (q) { return pim.api.search("media", q, f.mediaKind ? { kind: f.mediaKind } : undefined); }, onChange: function () { if (cfg.onChange) cfg.onChange(); } });
    if (f.type === "relation") return relation(f, cfg, true);
    if (f.type === "relationOne") return relation(f, cfg, false);
    if (f.type === "repeat") return repeat(f, cfg);
    if (f.type === "blocks") return blocks(f, cfg);
    return textual(f, cfg);
  }
  function make(f, cfg) { return make2(f, cfg); }

  /* A select with the values given as plain choices (the family and category dropdowns are pickers, so this is for fixed lists). */
  pim.controls = { make: make, select: select, slugify: slugify };
})();
