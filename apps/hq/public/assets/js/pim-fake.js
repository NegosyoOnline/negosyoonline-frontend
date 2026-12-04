/* DEVELOPMENT ONLY. The fake-data adapter of the Products (PIM) editor (ClickUp z8uq9mq1ta, PIM-A).
   It answers the routes of pim-api.js from memory, in the shape of NOHq.call's result, so the editor can be built and
   looked at before the staff API exists. Nothing here is saved anywhere: a reload starts again from the samples.
   All sample content is marked "DEV SAMPLE" and holds no health claim. It is used only when the page config says
   pimFake (HQ_PIM_FAKE=1 on a build that is not production); a production build answers "Page not found" for this file.
   The order URL rule is the ruled one (PIC-ORDER-DOMAIN): https, the one host (NOPim.api.ORDER_HOST), no ref= or cart=. */
(function () {
  var SAMPLE = " (DEV SAMPLE)";
  var seq = 100;
  var NOW = "2026-12-04T09:00:00+08:00";
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function id(prefix) { seq += 1; return prefix + "_" + seq; }
  function reply(status, data, err) {
    return Promise.resolve({ ok: status >= 200 && status < 300, status: status, code: err ? err.code : "", message: err ? err.message : "",
      fields: err && err.fields ? err.fields : {}, data: status >= 200 && status < 300 ? data || {} : {} });
  }
  function refuse(status, code, message, fields) { return reply(status, null, { code: code, message: message, fields: fields }); }

  function meta(who) { return { created_at: NOW, created_by: who || "sample.staff", updated_at: NOW, updated_by: who || "sample.staff", reviewed_at: null, reviewed_by: "", published_at: null, published_by: "" }; }
  function lib(prefix, rows) { return rows.map(function (r, i) { return Object.assign({ id: prefix + "_" + (i + 1) }, r); }); }
  var INHERITABLE = ["tagline", "short_description", "videos", "overview", "highlights", "supporting_image", "featured_video", "quick_facts", "health_intro", "benefits",
    "topic_links", "ingredient_ids", "full_list", "nutrition_serving", "nutrition_servings", "nutrition_rows", "dietary", "usage_steps", "usage_recommended", "usage_storage",
    "precautions", "quality", "certification_ids", "research_summary", "research_links", "faq_ids", "distributor_item_ids", "marketing_resource_ids", "customer_questions",
    "talking_points", "related_ids"];

  var db = null;
  function build() {
    db = {
      categories: lib("cat", [
        { name: "Nutrition drinks" + SAMPLE, slug: "nutrition-drinks", icon: "cup", banner: null, description: "DEV SAMPLE placeholder text. Not a product claim.", order: 1 },
        { name: "Daily supplements" + SAMPLE, slug: "daily-supplements", icon: "leaf", banner: null, description: "DEV SAMPLE placeholder text. Not a product claim.", order: 2 }
      ]),
      ingredients: lib("ing", [{ name: "Barley grass powder" + SAMPLE, sub: "Ingredient" }, { name: "Stevia leaf extract" + SAMPLE, sub: "Ingredient" }, { name: "Sample botanical blend" + SAMPLE, sub: "Ingredient" }]),
      topics: lib("top", [{ name: "Everyday nutrition" + SAMPLE, sub: "Topic" }, { name: "Digestive wellness" + SAMPLE, sub: "Topic" }, { name: "Healthy lifestyle" + SAMPLE, sub: "Topic" }]),
      research: lib("res", [{ title: "Sample study on a plant ingredient" + SAMPLE, sub: "Study, 2020" }, { title: "Sample review of dietary fibre" + SAMPLE, sub: "Review, 2018" }]),
      faqs: lib("faq", [{ question: "How do I prepare a sachet?" + SAMPLE, sub: "FAQ" }, { question: "Where should I store it?" + SAMPLE, sub: "FAQ" }]),
      distributor: lib("dis", [{ title: "Sample customer Q&A" + SAMPLE, kind: "qa" }, { title: "Sample presentation guide" + SAMPLE, kind: "guide" }, { title: "Sample claims guideline" + SAMPLE, kind: "claims" }]),
      marketing: lib("mkt", [{ title: "Sample product flyer" + SAMPLE, sub: "PDF" }, { title: "Sample social post set" + SAMPLE, sub: "Images" }]),
      certifications: lib("crt", [{ name: "Sample certification" + SAMPLE, sub: "Certification" }]),
      media: lib("med", [{ name: "Sample canister photo" + SAMPLE, sub: "Image" }, { name: "Sample box photo" + SAMPLE, sub: "Image" }, { name: "Sample category banner" + SAMPLE, sub: "Image" }, { name: "Sample leaf icon photo" + SAMPLE, sub: "Image" }]),
      families: [], variants: []
    };
    var barley = Object.assign({ id: "fam_1", name: "Barley with stevia" + SAMPLE, slug: "barley-with-stevia", category_id: "cat_1", status: "published", meta: meta() }, {
      tagline: "DEV SAMPLE tagline, not a claim", short_description: "DEV SAMPLE short description. Placeholder text for the editor.",
      videos: [], overview: [{ type: "p", text: "DEV SAMPLE overview paragraph. Placeholder text, not verified product information." }, { type: "list", items: ["Sample point one", "Sample point two"] }],
      highlights: [{ text: "Sample highlight one" + SAMPLE, icon: "leaf", enabled: true }, { text: "Sample highlight two" + SAMPLE, icon: "sparkle", enabled: true }], supporting_image: null, featured_video: "",
      quick_facts: [{ label: "Form", value: "Powder sachet", icon: "cup", enabled: true }, { label: "Sample fact", value: "DEV SAMPLE", icon: "info", enabled: true }],
      health_intro: "DEV SAMPLE introduction.", benefits: [], topic_links: [{ topic: { id: "top_1", label: "Everyday nutrition" + SAMPLE }, summary: "DEV SAMPLE product-specific summary. Not reviewed.", talking_points: "", featured: true, enabled: true }],
      ingredient_ids: [{ id: "ing_1", label: "Barley grass powder" + SAMPLE }, { id: "ing_2", label: "Stevia leaf extract" + SAMPLE }], full_list: "DEV SAMPLE ingredient list.",
      nutrition_serving: "1 sachet (3 g)", nutrition_servings: "", nutrition_rows: [{ label: "Sample nutrient", amount: "0", unit: "g", dv: "", enabled: true }], dietary: [],
      usage_steps: [{ title: "Mix", text: "DEV SAMPLE: stir one sachet into a glass of water.", enabled: true }], usage_recommended: "", usage_storage: "DEV SAMPLE: keep in a cool, dry place.",
      precautions: [{ text: "DEV SAMPLE precaution text.", enabled: true }], quality: [{ type: "p", text: "DEV SAMPLE quality statement." }], certification_ids: [], research_summary: "",
      research_links: [], faq_ids: [{ id: "faq_1", label: "How do I prepare a sachet?" + SAMPLE }], distributor_item_ids: [], marketing_resource_ids: [], customer_questions: [], talking_points: [], related_ids: [] });
    var herbal = Object.assign({ id: "fam_2", name: "Sample herbal capsule" + SAMPLE, slug: "sample-herbal-capsule", category_id: "cat_2", status: "draft", meta: meta() }, empty());
    herbal.tagline = "DEV SAMPLE sparse product"; herbal.short_description = "DEV SAMPLE: a product with few sections, to see nothing empty is drawn.";
    db.families = [barley, herbal];
    db.variants = [
      variant("var_1", "fam_1", "Barley with stevia, 10 sachets" + SAMPLE, "barley-stevia-10", "10 sachets", "Box of 10", "10", "SMP-010", "published", true, 1),
      variant("var_2", "fam_1", "Barley with stevia, 30 sachets" + SAMPLE, "barley-stevia-30", "30 sachets", "Box of 30", "30", "SMP-030", "draft", false, 2),
      variant("var_3", "fam_1", "Barley with stevia, 200 g canister" + SAMPLE, "barley-stevia-200g", "200 g canister", "Canister, 200 g", "", "SMP-200", "draft", false, 3),
      variant("var_4", "fam_2", "Sample herbal capsule, 60 capsules" + SAMPLE, "sample-herbal-60", "60 capsules", "Bottle of 60", "60", "SMP-060", "draft", false, 4)
    ];
    db.variants[1].overrides = { nutrition_serving: "1 sachet (3 g), 30-pack label", usage_storage: { "$hidden": true } };
    db.variants[2].overrides = { nutrition_rows: [{ label: "Sample canister nutrient", amount: "1", unit: "g", dv: "", enabled: true }] };
  }
  function empty() {
    var out = {};
    INHERITABLE.forEach(function (k) {
      out[k] = /_ids$|^videos$|highlights|quick_facts|benefits|topic_links|nutrition_rows|dietary|usage_steps|precautions|research_links|customer_questions|talking_points|overview|quality/.test(k) ? [] : "";
    });
    out.supporting_image = null;
    return out;
  }
  function variant(vid, fam, name, slug, label, packaging, servings, sku, status, featured, order) {
    return { id: vid, family_id: fam, name: name, slug: slug, variant_label: label, packaging: packaging, servings: servings, sku: sku, status: status, featured: featured,
      display_order: order, order_url: "", primary_image: null, gallery: [], seo_title: "", seo_description: "", keywords: "", overrides: {}, related_ids: [], meta: meta(), is_sample: true };
  }

  function famOf(fid) { return db.families.filter(function (f) { return f.id === fid; })[0]; }
  function catOf(cid) { return db.categories.filter(function (c) { return c.id === cid; })[0]; }
  function find(list, rid) { return list.filter(function (x) { return x.id === rid; })[0]; }

  /* A variant as the staff route answers it: its own fields, the overrides map, the family's values, and what each field resolves to. */
  function resolved(v) {
    var fam = famOf(v.family_id) || {}, out = clone(v), fields = {}, inherited = {};
    INHERITABLE.forEach(function (k) {
      var o = v.overrides || {};
      inherited[k] = clone(fam[k]);
      if (Object.prototype.hasOwnProperty.call(o, k)) fields[k] = o[k] && o[k]["$hidden"] === true ? { value: null, source: "hidden" } : { value: clone(o[k]), source: "variant" };
      else fields[k] = { value: clone(fam[k]), source: "family" };
    });
    out.fields = fields; out.inherited = inherited; out.family_name = fam.name; out.category_id = fam.category_id;
    out.category_name = (catOf(fam.category_id) || {}).name || "";
    return out;
  }
  function row(kind, x) {
    if (kind === "categories") return { id: x.id, name: x.name, slug: x.slug, icon: x.icon, order: x.order, family_count: db.families.filter(function (f) { return f.category_id === x.id; }).length };
    if (kind === "families") return { id: x.id, name: x.name, slug: x.slug, category_id: x.category_id, category_name: (catOf(x.category_id) || {}).name || "", status: x.status,
      variant_count: db.variants.filter(function (v) { return v.family_id === x.id; }).length, updated_at: x.meta.updated_at };
    if (kind === "variants") { var f = famOf(x.family_id) || {}; return { id: x.id, name: x.name, slug: x.slug, family_id: x.family_id, family_name: f.name, category_id: f.category_id,
      category_name: (catOf(f.category_id) || {}).name || "", sku: x.sku, packaging: x.packaging, variant_label: x.variant_label, status: x.status, featured: x.featured, updated_at: x.meta.updated_at }; }
    return x;
  }
  function parse(path) {
    var q = {}, i = path.indexOf("?"), p = i < 0 ? path : path.slice(0, i);
    if (i >= 0) path.slice(i + 1).split("&").forEach(function (kv) { var a = kv.split("="); q[decodeURIComponent(a[0])] = decodeURIComponent(a[1] || ""); });
    return { parts: p.replace(/\/+$/, "").split("/"), q: q };
  }
  function label(x) { return String(x.name || x.title || x.question || x.id).toLowerCase(); }

  function validate(kind, body, selfId) {
    var fields = {}, list = db[kind === "category" ? "categories" : kind === "family" ? "families" : "variants"];
    if (body.name !== undefined && !String(body.name).trim()) fields.name = "Enter a name.";
    if (body.slug !== undefined) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(body.slug))) fields.slug = "Use lower case letters, numbers and hyphens.";
      else if (list.some(function (x) { return x.slug === body.slug && x.id !== selfId; })) fields.slug = "That slug is already used.";
    }
    if (kind === "variant" && body.order_url) {
      var m = /^https:\/\/([^\s/?#:]+)(?::\d+)?([^\s]*)$/i.exec(String(body.order_url)), host = window.NOPim.api.ORDER_HOST;
      if (!m) fields.order_url = "The order link must be a secure (https) address.";
      else if (m[1].toLowerCase() !== host) fields.order_url = "That host is not allowed for order links. Use " + host + ".";
      else if (/[?&](ref|cart)=/i.test(m[2])) fields.order_url = "Referral (ref) and cart parameters are not allowed.";
    }
    return Object.keys(fields).length ? fields : null;
  }
  function stamp(rec) { rec.meta.updated_at = NOW; rec.meta.updated_by = "sample.staff"; }

  function call(method, path, body) {
    if (!db) build();
    var u = parse(path), parts = u.parts, q = u.q;
    if (parts[0] === "me") return reply(200, { email: "sample.staff@example.com", expires_at: "2026-12-04T23:00:00+08:00" });
    if (parts[0] !== "pim") return refuse(404, "not_found", "No such route.");
    var seg = parts[1], rid = parts[2], act = parts[3];
    body = body || {};
    var libs = { categories: "categories", families: "families", variants: "variants", ingredients: "ingredients", topics: "topics", research: "research", faqs: "faqs",
      "distributor-items": "distributor", "marketing-resources": "marketing", certifications: "certifications", media: "media" };
    if (seg === "bulk-assign") {
      var tl = db[body.target === "family" ? "families" : "variants"], add = body.add || [];
      (body.ids || []).forEach(function (rid2) {
        var rec = find(tl, rid2); if (!rec) return;
        var tgt = body.target === "variant" ? (rec.overrides = rec.overrides || {}) : rec;
        var cur = body.target === "variant" && !(body.field in tgt) ? clone((famOf(rec.family_id) || {})[body.field] || []) : (tgt[body.field] || []);
        add.forEach(function (a) { if (!cur.some(function (c) { return c.id === a.id; })) cur.push(a); });
        tgt[body.field] = cur; stamp(rec);
      });
      return reply(200, { updated: (body.ids || []).length });
    }
    var kind = libs[seg];
    if (!kind) return refuse(404, "not_found", "No such route.");
    var single = { categories: "category", families: "family", variants: "variant" }[kind];
    if (!rid) {
      if (method === "GET") {
        var rows = db[kind].filter(function (x) {
          if (q.q && label(x).indexOf(q.q.toLowerCase()) < 0 && String(x.slug || "").indexOf(q.q.toLowerCase()) < 0) return false;
          if (q.status && x.status !== q.status) return false;
          var fam = kind === "variants" ? famOf(x.family_id) : x;
          if (q.category && (fam || {}).category_id !== q.category) return false;
          if (q.family && x.family_id !== q.family) return false;
          return true;
        }).map(function (x) { return row(kind, x); });
        if (kind === "categories") rows.sort(function (a, b) { return a.order - b.order; });
        return reply(200, { rows: rows, next: null });
      }
      if (method === "POST" && single) {
        var bad = validate(single, body, null);
        if (!body.name || !body.slug) { bad = bad || {}; if (!body.name) bad.name = "Enter a name."; if (!body.slug) bad.slug = "Enter a slug."; }
        if (bad) return refuse(422, "validation_error", "Check the highlighted fields.", bad);
        var rec = single === "category" ? Object.assign({ id: id("cat"), icon: "leaf", banner: null, description: "", order: db.categories.length + 1 }, body)
          : single === "family" ? Object.assign({ id: id("fam"), category_id: "", status: "draft", meta: meta() }, empty(), body)
          : Object.assign(variant(id("var"), body.family_id, "", "", "", "", "", "", "draft", false, db.variants.length + 1), body);
        db[kind].push(rec);
        return reply(201, single === "variant" ? resolved(rec) : clone(rec));
      }
      return refuse(405, "method_not_allowed", "Not allowed.");
    }
    if (!single) return refuse(404, "not_found", "No such route.");
    var cur2 = find(db[kind], rid);
    if (!cur2) return refuse(404, "not_found", "That record does not exist.");
    var out = function (r) { if (single === "variant") return resolved(r); var c = clone(r); if (single === "family") c.category_name = (catOf(r.category_id) || {}).name || ""; return c; };
    if (!act) {
      if (method === "GET") return reply(200, out(cur2));
      if (method === "PATCH") {
        var bad2 = validate(single, body, rid);
        if (bad2) return refuse(422, "validation_error", "Check the highlighted fields.", bad2);
        Object.keys(body).forEach(function (k) { if (k !== "id" && k !== "meta" && k !== "status" && k !== "fields" && k !== "inherited") cur2[k] = clone(body[k]); });
        if (!cur2.meta) cur2.meta = meta();
        stamp(cur2);
        return reply(200, out(cur2));
      }
    }
    if (act === "status" && method === "POST") {
      var allowed = { draft: ["pending_review"], pending_review: ["approved", "draft"], approved: ["published", "draft"], published: ["archived", "draft"], archived: ["draft"] }[cur2.status] || [];
      if (allowed.indexOf(body.status) < 0) return refuse(409, "bad_transition", "That status change is not allowed.");
      cur2.status = body.status; stamp(cur2);
      if (body.status === "approved") { cur2.meta.reviewed_at = NOW; cur2.meta.reviewed_by = "sample.staff"; }
      if (body.status === "published") { cur2.meta.published_at = NOW; cur2.meta.published_by = "sample.staff"; }
      return reply(200, out(cur2));
    }
    if (act === "duplicate" && single === "variant" && method === "POST") {
      var copy = clone(cur2); copy.id = id("var"); copy.name = "Copy of " + cur2.name; copy.slug = cur2.slug + "-copy-" + seq; copy.status = "draft"; copy.sku = ""; copy.meta = meta();
      db.variants.push(copy); return reply(201, resolved(copy));
    }
    if (act === "new-variant" && single === "family" && method === "POST") {
      var nv = variant(id("var"), rid, body.name || "", body.slug || "", body.variant_label || "", body.packaging || "", "", body.sku || "", "draft", false, db.variants.length + 1);
      var bad3 = validate("variant", nv, null);
      if (!nv.name || !nv.slug) { bad3 = bad3 || {}; if (!nv.name) bad3.name = "Enter a name."; if (!nv.slug) bad3.slug = "Enter a slug."; }
      if (bad3) return refuse(422, "validation_error", "Check the highlighted fields.", bad3);
      db.variants.push(nv); return reply(201, resolved(nv));
    }
    return refuse(404, "not_found", "No such route.");
  }

  window.NOPimFake = { call: call, reset: function () { db = null; seq = 100; }, inheritable: INHERITABLE };
})();
