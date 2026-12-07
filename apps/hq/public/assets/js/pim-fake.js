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
  function libRows(prefix, rows) {
    return rows.map(function (r, i) { return Object.assign({ id: prefix + "_" + (i + 1), status: i === 0 ? "published" : "draft", sort_order: i + 1, meta: meta(), is_sample: true }, r); });
  }
  var INHERITABLE = ["tagline", "short_description", "videos", "overview", "highlights", "advantages", "supporting_image", "featured_video", "quick_facts", "health_intro", "benefits",
    "ingredient_ids", "full_list", "nutrition_serving", "nutrition_servings", "nutrition_facts_image", "nutrition_rows", "dietary", "usage_steps", "usage_recommended", "usage_storage",
    "precautions", "quality", "certification_ids", "research_summary", "faq_ids", "distributor_item_ids", "marketing_resource_ids", "customer_questions",
    "talking_points", "related_ids"];

  /* contract S: back to draft only from pending_review and approved; publish only from approved; archived is the end */
  var MOVES = { draft: ["pending_review"], pending_review: ["approved", "draft"], approved: ["published", "draft"], published: ["archived"], archived: [] };
  var clock = 0;
  /* a later time on every change, so "draft differs from the published copy" can be seen */
  function tick() { clock += 1; return new Date(Date.parse(NOW) + clock * 60000).toISOString(); }

  var db = null;
  function build() {
    db = {
      categories: lib("cat", [
        { name: "Nutrition drinks" + SAMPLE, slug: "nutrition-drinks", icon: "cup", banner: null, description: "DEV SAMPLE placeholder text. Not a product claim.", order: 1 },
        { name: "Daily supplements" + SAMPLE, slug: "daily-supplements", icon: "leaf", banner: null, description: "DEV SAMPLE placeholder text. Not a product claim.", order: 2 }
      ]),
      ingredients: libRows("ing", [
        { name: "Barley grass powder" + SAMPLE, slug: "barley-grass-powder", sub: "Ingredient", short_description: "DEV SAMPLE ingredient description.", role: "DEV SAMPLE role" },
        { name: "Stevia leaf extract" + SAMPLE, slug: "stevia-leaf-extract", sub: "Ingredient", short_description: "DEV SAMPLE ingredient description.", role: "DEV SAMPLE role" },
        { name: "Sample botanical blend" + SAMPLE, slug: "sample-botanical-blend", sub: "Ingredient", short_description: "DEV SAMPLE ingredient description.", role: "" }]),
      topics: libRows("top", [
        { name: "Everyday nutrition" + SAMPLE, slug: "everyday-nutrition", sub: "Topic", group: "energy", icon: "leaf", short_description: "DEV SAMPLE topic description." },
        { name: "Digestive wellness" + SAMPLE, slug: "digestive-wellness", sub: "Topic", group: "gut", icon: "gut", short_description: "DEV SAMPLE topic description." },
        { name: "Healthy lifestyle" + SAMPLE, slug: "healthy-lifestyle", sub: "Topic", group: "", icon: "heart", short_description: "DEV SAMPLE topic description." }]),
      research: libRows("res", [
        { title: "Sample study on a plant ingredient" + SAMPLE, sub: "Study, 2020", authors: "DEV SAMPLE authors", published_on: "2020-01-01", journal: "DEV SAMPLE Journal", study_type: "laboratory", evidence_scope: "ingredient",
          doi: "10.0000/dev-sample-1", subject: "DEV SAMPLE subject", summary: "DEV SAMPLE plain-language summary. Not a real study.", findings: "DEV SAMPLE findings.", limitations: "DEV SAMPLE limitations." },
        { title: "Sample review of dietary fibre" + SAMPLE, sub: "Review, 2018", authors: "DEV SAMPLE authors", published_on: "2018-01-01", journal: "DEV SAMPLE Journal", study_type: "narrative_review", evidence_scope: "general",
          doi: "10.0000/dev-sample-2", subject: "DEV SAMPLE subject", summary: "DEV SAMPLE plain-language summary. Not a real study.", findings: "", limitations: "" }]),
      faqs: libRows("faq", [
        { question: "How do I prepare a sachet?" + SAMPLE, sub: "FAQ", category: "usage", answer: [{ type: "p", text: "DEV SAMPLE answer." }] },
        { question: "Where should I store it?" + SAMPLE, sub: "FAQ", category: "general", answer: [{ type: "p", text: "DEV SAMPLE answer." }] }]),
      distributor: libRows("dis", [
        { title: "Sample customer Q&A" + SAMPLE, kind: "qa", question: "DEV SAMPLE question?", response: "DEV SAMPLE approved response.", explanation: "", source: "", internal_notes: "DEV SAMPLE internal note." },
        { title: "Sample presentation guide" + SAMPLE, kind: "guide", sections: [{ title: "DEV SAMPLE section", blocks: [{ type: "p", text: "DEV SAMPLE text." }], enabled: true }] },
        { title: "Sample claims guideline" + SAMPLE, kind: "claims", approved: [{ text: "DEV SAMPLE approved statement.", enabled: true }], recommended: [], needs_context: [], avoid: [{ text: "DEV SAMPLE statement to avoid.", enabled: true }], disclaimers: [] }]),
      marketing: libRows("mkt", [
        { title: "Sample product flyer" + SAMPLE, sub: "PDF", type: "pdf", description: "DEV SAMPLE description.", copy_text: "" },
        { title: "Sample social post set" + SAMPLE, sub: "Images", type: "social", description: "DEV SAMPLE description.", copy_text: "DEV SAMPLE caption." }]),
      certifications: libRows("crt", [
        { name: "Sample certification" + SAMPLE, sub: "Certification", issuer: "DEV SAMPLE issuer", certificate_number: "DEV-000", applies_to: "facility", applies_note: "DEV SAMPLE facility", issued_on: "2025-01-01", expires_on: "2027-01-01" },
        { name: "Sample product certificate" + SAMPLE, sub: "Certification", issuer: "DEV SAMPLE issuer", certificate_number: "DEV-001", applies_to: "product", applies_note: "", issued_on: "", expires_on: "" }]),
      media: lib("med", [
        { name: "Sample canister photo" + SAMPLE, sub: "Image", kind: "image", alt: "DEV SAMPLE canister", size: 245760 }, { name: "Sample box photo" + SAMPLE, sub: "Image", kind: "image", alt: "", size: 184320 },
        { name: "Sample category banner" + SAMPLE, sub: "Image", kind: "image", alt: "DEV SAMPLE banner", size: 512000 }, { name: "Sample leaf icon photo" + SAMPLE, sub: "Image", kind: "image", alt: "DEV SAMPLE leaf", size: 61440 },
        { name: "Sample flyer file" + SAMPLE, sub: "Document", kind: "document", alt: "", size: 1310720 }]),
      productTopics: [], productResearch: [],
      families: [], variants: [], groups: []
    };
    var barley = Object.assign({ id: "fam_1", name: "Barley with stevia" + SAMPLE, slug: "barley-with-stevia", category_id: "cat_1", status: "published", meta: meta() }, {
      tagline: "DEV SAMPLE tagline, not a claim", short_description: "DEV SAMPLE short description. Placeholder text for the editor.",
      videos: [], overview: [{ type: "p", text: "DEV SAMPLE overview paragraph. Placeholder text, not verified product information." }, { type: "list", items: ["Sample point one", "Sample point two"] }],
      highlights: [{ text: "Sample highlight one" + SAMPLE, icon: "leaf", enabled: true }, { text: "Sample highlight two" + SAMPLE, icon: "sparkle", enabled: true }], supporting_image: null, featured_video: "",
      quick_facts: [{ label: "Form", value: "Powder sachet", icon: "cup", enabled: true }, { label: "Sample fact", value: "DEV SAMPLE", icon: "info", enabled: true }],
      health_intro: "DEV SAMPLE introduction.", benefits: [{ title: "Sample benefit one" + SAMPLE, text: "DEV SAMPLE placeholder wording. Not a claim.", enabled: true }],
      ingredient_ids: [{ id: "ing_1", label: "Barley grass powder" + SAMPLE }, { id: "ing_2", label: "Stevia leaf extract" + SAMPLE }], full_list: "DEV SAMPLE ingredient list.",
      nutrition_serving: "1 sachet (3 g)", nutrition_servings: "", nutrition_rows: [{ label: "Sample nutrient", amount: "0", unit: "g", dv: "", enabled: true }], dietary: [],
      usage_steps: [{ title: "Mix", text: "DEV SAMPLE: stir one sachet into a glass of water.", enabled: true }], usage_recommended: "", usage_storage: "DEV SAMPLE: keep in a cool, dry place.",
      precautions: [{ text: "DEV SAMPLE precaution text.", enabled: true }], quality: [{ type: "p", text: "DEV SAMPLE quality statement." }], certification_ids: [], research_summary: "",
      faq_ids: [{ id: "faq_1", label: "How do I prepare a sachet?" + SAMPLE }], distributor_item_ids: [{ id: "dis_1", label: "Sample customer Q&A" + SAMPLE }, { id: "dis_2", label: "Sample presentation guide" + SAMPLE }], marketing_resource_ids: [], customer_questions: [], talking_points: [], related_ids: [] });
    var herbal = Object.assign({ id: "fam_2", name: "Sample herbal capsule" + SAMPLE, slug: "sample-herbal-capsule", category_id: "cat_2", status: "draft", meta: meta() }, empty());
    herbal.tagline = "DEV SAMPLE sparse product"; herbal.short_description = "DEV SAMPLE: a product with few sections, to see nothing empty is drawn.";
    db.families = [barley, herbal];
    db.variants = [
      variant("var_1", "fam_1", "Barley with stevia, 10 sachets" + SAMPLE, "barley-stevia-10", "10 sachets", "Box of 10", "10", "SMP-010", "published", true, 1),
      variant("var_2", "fam_1", "Barley with stevia, 30 sachets" + SAMPLE, "barley-stevia-30", "30 sachets", "Box of 30", "30", "SMP-030", "draft", false, 2),
      variant("var_3", "fam_1", "Barley with stevia, 200 g canister" + SAMPLE, "barley-stevia-200g", "200 g canister", "Canister, 200 g", "", "SMP-200", "draft", false, 3),
      variant("var_4", "fam_2", "Sample herbal capsule, 60 capsules" + SAMPLE, "sample-herbal-60", "60 capsules", "Bottle of 60", "60", "SMP-060", "draft", false, 4)
    ];
    db.categories.forEach(function (c, i) { c.status = i === 0 ? "published" : "draft"; c.meta = meta(); c.has_unpublished_changes = false; });
    db.media.forEach(function (m) { m.key = "media/" + m.id + "/" + String(m.name).toLowerCase().replace(/[^a-z0-9]+/g, "-"); m.url = null; });
    db.productTopics = [Object.assign({ id: "pt_1", family_id: "fam_1", topic: ref("top_1"), relevance: "DEV SAMPLE product-specific relevance. Not reviewed.", ingredient_ids: [ref("ing_1")],
      nutrients: [{ name: "Sample nutrient", note: "DEV SAMPLE note", enabled: true }], reference_ids: [ref("res_1")], evidence_types: ["laboratory", "randomized_controlled_trial", "other"], limitations: "DEV SAMPLE limitation: ingredient research only.", establishes_product_benefit: false,
      research_says: [{ text: "DEV SAMPLE statement of what the research says.", scope: "ingredient", enabled: true }], practical: [{ type: "p", text: "DEV SAMPLE practical wellness education." }],
      approved_responses: [{ question: "DEV SAMPLE question?", response: "DEV SAMPLE approved response.", enabled: true }], claims_to_avoid: [{ text: "DEV SAMPLE claim to avoid.", enabled: true }],
      precautions: [{ text: "DEV SAMPLE precaution.", enabled: true }], featured: true, sort_order: 1, status: "draft", meta: meta() })];
    db.productResearch = [{ id: "pr_1", family_id: "fam_1", research: ref("res_1"), interpretation: [{ type: "p", text: "DEV SAMPLE interpretation for this product. Not reviewed." }], evidence_scope: "ingredient", limitations: "DEV SAMPLE limitation.",
      featured: false, sort_order: 1, status: "draft", meta: meta() }];
    /* DEV SAMPLE display group: one option group (pack) over two variants of the barley family */
    db.groups = [{ id: "grp_1", slug: "sample-barley-packs", title: "Sample barley packs" + SAMPLE, description: "DEV SAMPLE group description.", category_id: "cat_1", order: 1, status: "draft", meta: meta(),
      has_unpublished_changes: false, default_variant_id: "var_1",
      option_groups: [{ key: "pack", label: "Pack", values: [{ key: "10", label: "10 sachets" }, { key: "30", label: "30 sachets" }] }],
      items: [{ variant_id: "var_1", options: { pack: "10" }, order: 1 }, { variant_id: "var_2", options: { pack: "30" }, order: 2 }] }];
    seedReview();
    db.variants[1].overrides = { nutrition_serving: "1 sachet (3 g), 30-pack label", usage_storage: { "$hidden": true } };
    db.variants[2].overrides = { nutrition_rows: [{ label: "Sample canister nutrient", amount: "1", unit: "g", dv: "", enabled: true }] };
  }
  /* DEV SAMPLE editorial states: published rows get who and when; some rows wait in the review queue; one published product has an edit not yet published. */
  function seedReview() {
    var PUB = "2026-12-03T10:00:00+08:00", REV = "2026-12-03T09:30:00+08:00";
    ["categories", "ingredients", "topics", "research", "faqs", "distributor", "marketing", "certifications", "productTopics", "productResearch", "families", "variants"].forEach(function (k) {
      db[k].forEach(function (r) {
        if (r.status !== "published") return;
        r.meta = r.meta || meta();
        r.meta.reviewed_at = REV; r.meta.reviewed_by = "sample.staff"; r.meta.published_at = PUB; r.meta.published_by = "sample.staff"; r.meta.updated_at = PUB;
      });
    });
    [["ingredients", "ing_2"], ["topics", "top_2"], ["research", "res_2"], ["faqs", "faq_2"], ["distributor", "dis_1"], ["distributor", "dis_3"], ["marketing", "mkt_2"],
      ["certifications", "crt_2"], ["productTopics", "pt_1"], ["productResearch", "pr_1"], ["variants", "var_3"]].forEach(function (x) {
      var r = find(db[x[0]], x[1]); if (r) r.status = "pending_review";
    });
    /* a published product edited after it was published */
    db.variants[0].meta.updated_at = "2026-12-04T08:00:00+08:00";
    db.variants[0].order_url = window.NOPim.api.orderUrl("SMP-010");
  }
  function empty() {
    var out = {};
    INHERITABLE.forEach(function (k) {
      out[k] = /_ids$|^videos$|highlights|advantages|quick_facts|benefits|nutrition_rows|dietary|usage_steps|precautions|customer_questions|talking_points|overview|quality/.test(k) ? [] : "";
    });
    out.supporting_image = null;
    out.nutrition_facts_image = null;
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
  /* GET variants/{id}/preview/: the member detail shape (contract section 2) built from the CURRENT DRAFT, resolved through the family. DEV SAMPLE only.
     A section with nothing in it is null or [], as the member API sends it. */
  function previewOf(v) {
    var r = resolved(v), fam = famOf(v.family_id) || {}, cat = catOf(fam.category_id) || {};
    function val(k) { return r.fields[k] ? r.fields[k].value : undefined; }
    function on(list) { return (Array.isArray(list) ? list : []).filter(function (x) { return x.enabled !== false; }); }
    function slugOf(x) { return String(x.slug || x.id); }
    function lab(x) { return x && x.label ? x.label : ""; }
    /* S v2.2: every staff preview image carries the media row's id + key; the url is null or on the Blob origin and is never used */
    function mediaImg(i, alt) { var m = db.media[i] || {}; return { id: m.id, key: m.key, url: null, alt: alt, kind: "image" }; }
    var steps = on(val("usage_steps")).map(function (s, i) { return { n: i + 1, title: s.title, text: s.text, image: null }; });
    var topics = db.productTopics.filter(function (t) { return t.family_id === v.family_id; }).map(function (t) {
      var top = find(db.topics, t.topic.id) || {};
      return { slug: slugOf(top), name: lab(t.topic), icon: top.icon || "leaf", summary: t.relevance || "", reviewed: t.status === "published" };
    });
    var cards = (val("ingredient_ids") || []).map(function (ri) {
      var ing = find(db.ingredients, ri.id) || {};
      return { slug: slugOf(ing), name: lab(ri), image: mediaImg(3, "DEV SAMPLE ingredient photo"), short: ing.short_description || "", detail_blocks: [], role: ing.role || "", precautions: [] };
    });
    var rows = on(val("nutrition_rows"));
    var tiles = [], dist = (val("distributor_item_ids") || []).map(function (d) { return find(db.distributor, d.id) || {}; });
    dist.forEach(function (d) { if (d.kind && tiles.indexOf(d.kind) < 0) tiles.push(d.kind); });
    var related = (v.related_ids && v.related_ids.length ? v.related_ids.map(function (x) { return find(db.variants, x.id || x); }) : db.variants.filter(function (o) { return o.family_id === v.family_id && o.id !== v.id; })).filter(Boolean);
    var url = v.order_url || window.NOPim.api.orderUrl("");
    var about = val("overview");
    return {
      slug: v.slug, name: v.name, variant_label: v.variant_label, packaging: v.packaging, tagline: val("tagline") || "", short_description: val("short_description") || "", is_sample: true,
      category: { slug: slugOf(cat), name: cat.name || "" },
      gallery: (v.gallery && v.gallery.length ? v.gallery : (v.primary_image ? [v.primary_image] : [])).map(function (g) { return { id: g.id, key: g.key, url: null, alt: g.name || "DEV SAMPLE photo", kind: "image" }; }).concat(v.id === "var_1" ? [mediaImg(0, "DEV SAMPLE canister photo"), mediaImg(1, "DEV SAMPLE box photo")] : []),
      highlights: on(val("highlights")).map(function (h) { return h.text; }).slice(0, 5),
      advantages: on(val("advantages")).map(function (h) { return h.text; }).slice(0, 12),
      quick_facts: on(val("quick_facts")).map(function (q) { return { label: q.label, value: q.value, icon: q.icon || "info" }; }),
      order: { url: url, enabled: true, note: "Orders are processed through the official Santé website." },
      about: about && about.length ? { blocks: clone(about), image: null } : null,
      health: topics.length || val("health_intro") ? { intro: val("health_intro") || "", topics: topics } : null,
      ingredients: cards.length || val("full_list") ? { cards: cards, full_list: val("full_list") || "", nutrition: rows.length ? { serving_size: val("nutrition_serving") || "", servings: val("nutrition_servings") || v.servings || "", rows: clone(rows), label_image: null } : null, dietary: val("dietary") || [] } : null,
      usage: steps.length || val("usage_recommended") || val("usage_storage") || on(val("precautions")).length ? { steps: steps, recommended: val("usage_recommended") || "", storage: val("usage_storage") || "", precautions: on(val("precautions")).map(function (p) { return p.text; }) } : null,
      quality: (val("quality") || []).length ? { blocks: clone(val("quality")), certifications: [] } : null,
      research: db.productResearch.some(function (x) { return x.family_id === v.family_id; }) ? { summary: val("research_summary") || "", count: 1, publications: db.productResearch.filter(function (x) { return x.family_id === v.family_id; }).map(function (x) {
        var st = find(db.research, x.research.id) || {};
        return { id: st.id, title: st.title || lab(x.research), year: Number(String(st.published_on || "").slice(0, 4)) || null, authors: st.authors || "", journal: st.journal || "", study_type: st.study_type || "", scope: st.evidence_scope || x.evidence_scope || "general", subject: st.subject || "", topics: [], summary: st.summary || "", findings: st.findings || "", limitations: st.limitations || "", links: {},
          product_relevance: x.interpretation && x.interpretation.length ? { interpretation: clone(x.interpretation), evidence_scope: x.evidence_scope || "", limitations: x.limitations || "" } : null };
      }) } : null,
      faqs: (val("faq_ids") || []).map(function (f) { var q = find(db.faqs, f.id) || {}; return { q: q.question || lab(f), a_blocks: clone(q.answer || []), category: q.category || "general" }; }),
      preview: true,
      distributor: tiles.length ? { tiles: tiles.map(function (t) { return { qa: "qa", guide: "guide", claims: "claims" }[t] || t; }) } : null,
      downloads: [],
      related: related.map(function (o) { return { slug: o.slug, name: o.name, variant_label: o.variant_label, packaging: o.packaging, image: null }; }),
      store_articles: []
    };
  }
  function row(kind, x) {
    if (kind === "categories") return { id: x.id, name: x.name, slug: x.slug, icon: x.icon, order: x.order, status: x.status, updated_at: x.meta && x.meta.updated_at, has_unpublished_changes: !!x.has_unpublished_changes, family_count: db.families.filter(function (f) { return f.category_id === x.id; }).length };
    if (kind === "families") return { id: x.id, name: x.name, slug: x.slug, category_id: x.category_id, category_name: (catOf(x.category_id) || {}).name || "", status: x.status,
      variant_count: db.variants.filter(function (v) { return v.family_id === x.id; }).length, updated_at: x.meta.updated_at };
    if (kind === "variants") { var f = famOf(x.family_id) || {}; return { id: x.id, name: x.name, slug: x.slug, family_id: x.family_id, family_name: f.name, category_id: f.category_id,
      category_name: (catOf(f.category_id) || {}).name || "", sku: x.sku, packaging: x.packaging, variant_label: x.variant_label, status: x.status, featured: x.featured, updated_at: x.meta.updated_at }; }
    return x;
  }
  /* ---- display groups (SANTE contract v1, kind `groups`): the checks the real API makes, keyed by field ---- */
  function groupOf(vid) { return db.groups.filter(function (g) { return g.items.some(function (it) { return it.variant_id === vid; }); })[0]; }
  function groupOut(g) {
    var c = clone(g);
    c.category_name = (catOf(g.category_id) || {}).name || "";
    c.items = g.items.map(function (it, i) { var v = find(db.variants, it.variant_id) || {}; return { variant_id: it.variant_id, sku: v.sku || "", name: v.name || "", variant_label: v.variant_label || "", options: clone(it.options), order: it.order == null ? i + 1 : it.order }; });
    return c;
  }
  function groupRow(g) { return { id: g.id, slug: g.slug, title: g.title, status: g.status, item_count: g.items.length, category_id: g.category_id, category_name: (catOf(g.category_id) || {}).name || "", updated_at: g.meta.updated_at, has_unpublished_changes: !!g.has_unpublished_changes }; }
  function checkGroup(m, selfId) {
    var f = {}, og = m.option_groups || [], seen = {}, first = "", keys = {};
    if (!String(m.title || "").trim()) f.title = "Enter a title.";
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(m.slug || ""))) f.slug = "Use lower case letters, numbers and hyphens.";
    else if (db.groups.some(function (g) { return g.slug === m.slug && g.id !== selfId; })) f.slug = "That slug is already used.";
    og.forEach(function (g) { if (!g.key || keys[g.key] || !String(g.label || "").trim() || !(g.values || []).length) first = first || "Each option group needs a unique key, a label and at least one value."; keys[g.key] = true; });
    if (first) f.option_groups = first;
    var members = {};
    (m.items || []).forEach(function (it, i) {
      var v = find(db.variants, it.variant_id), msg = "";
      if (!v) msg = "That product does not exist.";
      else if (members[it.variant_id]) msg = "That product is listed twice.";
      else { var other = groupOf(it.variant_id); if (other && other.id !== selfId) msg = "That product is already in the group " + other.title + "."; }
      og.forEach(function (g) {
        var val = (it.options || {})[g.key];
        if (!msg && !val) msg = "A value is missing for " + g.label + ".";
        else if (!msg && !(g.values || []).some(function (x) { return x.key === val; })) msg = "That is not a value of " + g.label + ".";
      });
      if (!msg) { var k = og.map(function (g) { return g.key + "=" + it.options[g.key]; }).join("|"); if (seen[k]) msg = "That combination is used by another product."; seen[k] = true; }
      members[it.variant_id] = true;
      if (msg && !f.items) f.items = "Row " + (i + 1) + ": " + msg;
    });
    if (m.default_variant_id && !members[m.default_variant_id]) f.default_variant_id = "The default product must be one of the members.";
    return Object.keys(f).length ? f : null;
  }
  function groupCall(method, rid, act, q, body) {
    if (!rid) {
      if (method === "GET") {
        var rows = db.groups.filter(function (g) {
          if (q.q && g.title.toLowerCase().indexOf(q.q.toLowerCase()) < 0 && g.slug.indexOf(q.q.toLowerCase()) < 0) return false;
          if (q.status && g.status !== q.status) return false;
          if (q.category && g.category_id !== q.category) return false;
          return true;
        }).map(groupRow);
        return reply(200, { rows: rows, next: null });
      }
      if (method === "POST") {
        var bad = checkGroup(body, null);
        if (bad) return refuse(422, "validation_error", "Check the highlighted fields.", bad);
        var g = Object.assign({ id: id("grp"), description: "", category_id: "", order: db.groups.length + 1, option_groups: [], items: [], default_variant_id: "", status: "draft", meta: meta(), has_unpublished_changes: false }, clone(body));
        if (g.order === "" || g.order === null) g.order = db.groups.length + 1;
        db.groups.push(g); return reply(201, groupOut(g));
      }
      return refuse(405, "method_not_allowed", "Not allowed.");
    }
    var cur = find(db.groups, rid);
    if (!cur) return refuse(404, "not_found", "That record does not exist.");
    if (!act && method === "GET") return reply(200, groupOut(cur));
    if (!act && method === "PATCH") {
      var merged = Object.assign({}, cur, clone(body)), bad2 = checkGroup(merged, rid);
      if (bad2) return refuse(422, "validation_error", "Check the highlighted fields.", bad2);
      ["slug", "title", "description", "category_id", "order", "option_groups", "items", "default_variant_id"].forEach(function (k) { if (k in body) cur[k] = clone(body[k]); });
      stamp(cur); return reply(200, groupOut(cur));
    }
    if (act === "status" && method === "POST") {
      if ((MOVES[cur.status] || []).indexOf(body.status) < 0) return refuse(409, "invalid_transition", "That status change is not allowed.");
      cur.status = body.status; stamp(cur);
      if (body.status === "approved") { cur.meta.reviewed_at = cur.meta.updated_at; cur.meta.reviewed_by = "sample.staff"; }
      if (body.status === "published") { cur.meta.published_at = cur.meta.updated_at; cur.meta.published_by = "sample.staff"; }
      return reply(200, groupOut(cur));
    }
    return refuse(404, "not_found", "No such route.");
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
      else if (/[?&]ref(=|&|$)/i.test(m[2])) fields.order_url = "Leave out ref=. Each member's own referral code is added automatically.";
      else if (/[?&]cart(=|&|$)/i.test(m[2].replace(/([?&])cart=premium(?=&|#|$)/g, "$1"))) fields.order_url = "The product link may not carry a cart parameter other than cart=premium.";
    }
    return Object.keys(fields).length ? fields : null;
  }
  function stamp(rec) { rec.meta.updated_at = tick(); rec.meta.updated_by = "sample.staff"; if (rec.meta.published_at && rec.status !== "archived") rec.has_unpublished_changes = true; }

  /* ---- relationships: written as ids, read as {id, label} (contract S) ---- */
  var LIBKEYS = ["ingredients", "topics", "research", "faqs", "distributor", "marketing", "certifications", "media", "families", "variants", "categories"];
  function labelOf(rid) {
    var out = String(rid);
    LIBKEYS.forEach(function (k) { (db[k] || []).forEach(function (x) { if (x.id === rid) out = x.name || x.title || x.question || rid; }); });
    return out;
  }
  function ref(rid) { if (!db) build(); return { id: rid, label: labelOf(rid) }; }
  /* a value of one field as it is stored: ids become {id, label}; nested is true inside a repeatable row or the overrides map */
  function expandField(f, v, nested) {
    if (v === null || v === undefined) return v === undefined ? v : null;
    if (!f) return v;
    if (f.type === "relation" && Array.isArray(v)) return v.map(function (x) { return typeof x === "string" ? ref(x) : x; });
    if (f.type === "relationOne") return typeof v === "string" ? (v && nested ? ref(v) : (nested ? null : v)) : v;
    if (f.type === "media") return typeof v === "string" ? { id: v, name: labelOf(v) } : v;
    if (f.type === "repeat" && Array.isArray(v)) return v.map(function (row) {
      var out = {}; Object.keys(row).forEach(function (k) { var sub = (f.item || []).filter(function (i) { return i.key === k; })[0]; out[k] = expandField(sub, row[k], true); });
      return out;
    });
    return v;
  }
  function expandBody(defs, body) {
    var by = {}; defs.forEach(function (d) { by[d.key] = d; });
    var out = {}; Object.keys(body).forEach(function (k) { out[k] = expandField(by[k], clone(body[k]), true); });
    return out;
  }

  /* ---- the libraries, the product links and the media library ---- */
  var LIBSEG = { ingredients: "ingredients", topics: "topics", research: "research", faqs: "faqs", "distributor-items": "distributor", "marketing-resources": "marketing",
    certifications: "certifications", media: "media", "product-topics": "productTopics", "product-research": "productResearch" };
  var PREFIX = { ingredients: "ing", topics: "top", research: "res", faqs: "faq", distributor: "dis", marketing: "mkt", certifications: "crt", media: "med", productTopics: "pt", productResearch: "pr" };
  function defsOf(kind) {
    if (pim().libs.LINKS[kind]) return pim().libs.LINKS[kind].fields.concat([{ key: pim().libs.LINKS[kind].ref, type: "relationOne", nested: true }]);
    if (kind === "media") return [];
    return pim().libs.BY_KEY[kind].fields;
  }
  function pim() { return window.NOPim; }
  function blank(v) { return v === null || v === undefined || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length); }
  function checkLib(kind, merged, selfId) {
    var fields = {}, defs = defsOf(kind), have = {};
    if (kind === "media") return null;
    defs.forEach(function (f) {
      var v = merged[f.key];
      if (f.required && blank(v)) fields[f.key] = "Required.";
      if (f.max && typeof v === "string" && v.length > f.max) fields[f.key] = "Use " + f.max + " characters or fewer.";
      if (f.type === "url" && v && !/^https:\/\/[^\s/?#]+[^\s]*$/i.test(String(v))) fields[f.key] = "The address must be a secure (https) address.";
      if (f.type === "slug" && v) {
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(v))) fields[f.key] = "Use lower case letters, numbers and hyphens.";
        else if (db[kind].some(function (x) { return x.slug === v && x.id !== selfId; })) fields[f.key] = "That slug is already used.";
      }
    });
    if (kind === "distributor") {
      ["question", "response"].forEach(function (k) { if (merged.kind !== "qa") delete fields[k]; });
    }
    have = Object.keys(fields);
    return have.length ? fields : null;
  }
  function libCall(kind, method, rid, act, q, body) {
    var list = db[kind], links = kind === "productTopics" || kind === "productResearch";
    function out(x) { var c = clone(x); if (links) { c.product_name = (famOf(x.family_id) || {}).name; } return c; }
    if (!rid) {
      if (method === "UPLOAD") {
        var file = body.get("file"), type = (file && file.type) || "", kindOf = /^image\//.test(type) ? "image" : type === "application/pdf" ? "document" : "";
        if (!kindOf) return refuse(400, "validation_error", "Only an image or a PDF can be uploaded.", { file: "Only an image or a PDF can be uploaded." });
        var nm = String(body.get("name") || (file && file.name) || "File"), restricted = String(body.get("restricted")) === "true";
        var m = { id: id("med"), key: "media/new/" + nm.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: nm, alt: String(body.get("alt") || ""), kind: kindOf, size: (file && file.size) || 0, url: null, restricted: restricted, sub: kindOf, meta: meta() };
        list.push(m); return reply(201, clone(m));
      }
      if (method === "POST" && kind === "media") {
        if (body.kind !== "video") return refuse(400, "validation_error", "Send a file as a form upload, or a video as {kind: video, url}.", {});
        var vf = {};
        if (!/^https:\/\/iframe\.mediadelivery\.net\/(?:embed|play)\/\d+\/[0-9a-f-]+$/i.test(String(body.url || ""))) vf.url = "Use a Bunny Stream embed link: https://iframe.mediadelivery.net/embed/<library>/<video>.";
        if (!String(body.name || "").trim()) vf.name = "Required.";
        if (Object.keys(vf).length) return refuse(400, "validation_error", "Check the highlighted fields.", vf);
        var vm = { id: id("med"), key: "media/video/" + id("v"), name: String(body.name), alt: String(body.alt || ""), kind: "video", size: 0, url: String(body.url).replace("/play/", "/embed/"), sub: "video", meta: meta() };
        list.push(vm); return reply(201, clone(vm));
      }
      if (method === "GET") {
        var rows = list.filter(function (x) {
          var lab = label(x);
          if (q.q && lab.indexOf(q.q.toLowerCase()) < 0 && String(x.slug || "").indexOf(q.q.toLowerCase()) < 0) return false;
          if (q.status && x.status !== q.status) return false;
          if (q.kind && x.kind !== q.kind) return false;
          if (q.type && x.type !== q.type) return false;
          if (q.category && x.category !== q.category) return false;
          if (q.scope && x.evidence_scope !== q.scope) return false;
          if (q.study_type && x.study_type !== q.study_type) return false;
          if (q.family && x.family_id !== q.family) return false;
          if (q.topic && !(x.topic && x.topic.id === q.topic)) return false;
          if (q.research && !(x.research && x.research.id === q.research)) return false;
          return true;
        });
        rows.sort(function (a, b) { return (a.sort_order == null ? 1e9 : a.sort_order) - (b.sort_order == null ? 1e9 : b.sort_order); });
        return reply(200, { rows: rows.map(out), next: null });
      }
      if (method === "POST") {
        var rec;
        if (links) {
          var d = pim().libs.LINKS[kind], refId = body[d.ref];
          if (body.variant_id) return refuse(400, "family_only", "Links belong to a family, not to a variant.");
          if (!refId || !body.family_id) return refuse(400, "validation_error", "Pick the family and the " + d.refLabel.toLowerCase() + ".", {});
          if (list.some(function (x) { return x[d.ref] && x[d.ref].id === refId && x.family_id === body.family_id; })) return refuse(409, "already_linked", "That is already linked.");
          rec = { id: id(PREFIX[kind]), status: "draft", sort_order: list.length + 1, meta: meta(), featured: false };
          rec.family_id = body.family_id;
          rec[d.ref] = ref(refId);
        } else {
          var merged = Object.assign({}, body), bad = checkLib(kind, merged, null);
          if (bad) return refuse(400, "validation_error", "Check the highlighted fields.", bad);
          rec = Object.assign({ id: id(PREFIX[kind]), status: "draft", sort_order: list.length + 1, meta: meta() }, expandBody(defsOf(kind), body));
        }
        list.push(rec); return reply(201, out(rec));
      }
      return refuse(405, "method_not_allowed", "Not allowed.");
    }
    var cur = find(list, rid);
    if (!cur) return refuse(404, "not_found", "That record does not exist.");
    if (!act && method === "GET") return reply(200, out(cur));
    if (!act && method === "PATCH") {
      var merged2 = Object.assign({}, cur, body), bad2 = checkLib(kind, merged2, rid);
      if (bad2) return refuse(400, "validation_error", "Check the highlighted fields.", bad2);
      if (kind === "media" && cur.kind === "image" && body.alt !== undefined && !String(body.alt).trim()) return refuse(400, "validation_error", "Alt text is required for an image.", { alt: "Alt text is required for an image." });
      Object.assign(cur, expandBody(defsOf(kind), body)); if (!cur.meta) cur.meta = meta(); stamp(cur);
      return reply(200, out(cur));
    }
    if (act === "status" && method === "POST") {
      var allowed = MOVES[cur.status] || [];
      if (allowed.indexOf(body.status) < 0) return refuse(409, "invalid_transition", "That status change is not allowed.");
      cur.status = body.status; stamp(cur);
      if (body.status === "approved") { cur.meta.reviewed_at = cur.meta.updated_at; cur.meta.reviewed_by = "sample.staff"; }
      if (body.status === "published") { cur.meta.published_at = cur.meta.updated_at; cur.meta.published_by = "sample.staff"; }
      return reply(200, out(cur));
    }
    return refuse(404, "not_found", "No such route.");
  }

  function call(method, path, body) {
    if (!db) build();
    var u = parse(path), parts = u.parts, q = u.q;
    if (parts[0] === "me") return reply(200, { email: "sample.staff@example.com", expires_at: "2026-12-04T23:00:00+08:00" });
    if (parts[0] !== "pim") return refuse(404, "not_found", "No such route.");
    var seg = parts[1], rid = parts[2], act = parts[3];
    body = method === "UPLOAD" ? body : (body || {});
    if (seg === "groups") return groupCall(method, rid, act, q, body);
    if (LIBSEG[seg]) return libCall(LIBSEG[seg], method, rid, act, q, body);
    var libs = { categories: "categories", families: "families", variants: "variants", ingredients: "ingredients", topics: "topics", research: "research", faqs: "faqs",
      "distributor-items": "distributor", "marketing-resources": "marketing", certifications: "certifications", media: "media" };
    if (seg === "bulk-assign") {
      var vals = Array.isArray(body.values) ? body.values.map(String) : [], on = body.add !== false, changed = 0, skipped = [];
      var FIELD = { ingredient_ids: "ingredient_ids", faq_ids: "faq_ids", resource_ids: "marketing_resource_ids", certification_ids: "certification_ids" };
      if (body.target !== "families") return refuse(400, "family_only", "Assign to families only.", {});
      if (!vals.length) return refuse(400, "validation_error", "Choose at least one item.", { values: "Choose at least one item." });
      if (!(body.field === "topic_ids" || body.field === "research_ids" || FIELD[body.field])) return refuse(400, "validation_error", "That field cannot be assigned in bulk.", { field: "That field cannot be assigned in bulk." });
      (body.ids || []).forEach(function (fid) {
        var fam = famOf(fid), did = 0;
        if (!fam) { skipped.push({ id: fid, reason: "not_found" }); return; }
        if (body.field === "topic_ids" || body.field === "research_ids") {
          var lk = body.field === "topic_ids" ? "productTopics" : "productResearch", rk = body.field === "topic_ids" ? "topic" : "research";
          vals.forEach(function (v) {
            var hit = db[lk].filter(function (x) { return x.family_id === fid && x[rk] && x[rk].id === v; })[0];
            if (on && !hit) { var r0 = { id: id(PREFIX[lk]), family_id: fid, status: "draft", sort_order: db[lk].length + 1, featured: false, meta: meta() }; r0[rk] = ref(v); db[lk].push(r0); did++; }
            if (!on && hit) { if (hit.status === "published") { hit.status = "archived"; stamp(hit); } else db[lk].splice(db[lk].indexOf(hit), 1); did++; }
          });
        } else {
          var key = FIELD[body.field], cur = fam[key] || [];
          vals.forEach(function (v) {
            var at = cur.map(function (c) { return c.id; }).indexOf(v);
            if (on && at < 0) { cur.push(ref(v)); did++; } else if (!on && at >= 0) { cur.splice(at, 1); did++; }
          });
          fam[key] = cur; if (did) stamp(fam);
        }
        if (did) changed += did; else skipped.push({ id: fid, reason: on ? "already_assigned" : "not_assigned" });
      });
      return reply(200, { changed: changed, skipped: skipped });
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
        var rec = single === "category" ? Object.assign({ id: id("cat"), icon: "leaf", banner: null, description: "", order: db.categories.length + 1, status: "draft", meta: meta(), has_unpublished_changes: false }, body)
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
    var out = function (r) { if (single === "variant") { var rv = resolved(r), gg = groupOf(r.id); rv.group = gg ? { id: gg.id, title: gg.title } : null; return rv; } var c = clone(r); if (single === "family") c.category_name = (catOf(r.category_id) || {}).name || ""; return c; };
    if (!act) {
      if (method === "GET") return reply(200, out(cur2));
      if (method === "PATCH") {
        var bad2 = validate(single, body, rid);
        if (bad2) return refuse(422, "validation_error", "Check the highlighted fields.", bad2);
        Object.keys(body).forEach(function (k) {
          if (k === "id" || k === "meta" || k === "status" || k === "fields" || k === "inherited") return;
          var def = window.NOPim.fields.BY_KEY[k];
          if (k === "overrides" && single === "variant") {
            cur2.overrides = cur2.overrides || {};
            Object.keys(body.overrides || {}).forEach(function (ok) {
              var v = body.overrides[ok];
              if (v === null) delete cur2.overrides[ok];
              else if (v && v["$hidden"] === true) cur2.overrides[ok] = clone(v);
              else cur2.overrides[ok] = expandField(window.NOPim.fields.BY_KEY[ok], clone(v), false);
            });
          } else cur2[k] = expandField(def, clone(body[k]), false);
        });
        if (!cur2.meta) cur2.meta = meta();
        stamp(cur2);
        return reply(200, out(cur2));
      }
    }
    if (act === "status" && method === "POST") {
      var allowed = MOVES[cur2.status] || [];
      if (allowed.indexOf(body.status) < 0) return refuse(409, "invalid_transition", "That status change is not allowed.");
      cur2.status = body.status; stamp(cur2);
      if (body.status === "approved") { cur2.meta.reviewed_at = cur2.meta.updated_at; cur2.meta.reviewed_by = "sample.staff"; }
      if (body.status === "published") { cur2.meta.published_at = cur2.meta.updated_at; cur2.meta.published_by = "sample.staff"; }
      return reply(200, out(cur2));
    }
    if (act === "preview" && single === "variant" && method === "GET") return reply(200, previewOf(cur2));
    if (act === "duplicate" && single === "variant" && method === "POST") {
      var copy = clone(cur2); copy.id = id("var"); copy.name = "Copy of " + cur2.name; copy.slug = cur2.slug + "-copy-" + seq; copy.status = "draft"; copy.sku = ""; copy.meta = meta();
      db.variants.push(copy); return reply(201, resolved(copy));
    }
    if (act === "new-variant" && single === "family" && method === "POST") {
      var nv = variant(id("var"), rid, body.name || ("Catalog product " + (body.sku || "")), body.slug || "", body.variant_label || "", body.packaging || "", "", body.sku || "", "draft", false, db.variants.length + 1);
      var bad3 = validate("variant", nv, null);
      if (!nv.slug) { bad3 = bad3 || {}; bad3.slug = "Enter a slug."; }
      if (bad3) return refuse(422, "validation_error", "Check the highlighted fields.", bad3);
      db.variants.push(nv); return reply(201, resolved(nv));
    }
    return refuse(404, "not_found", "No such route.");
  }

  /* the bytes of a media row: a small drawn placeholder for an image, nothing for a document or a video */
  function fileOf(mid) {
    if (!db) build();
    var m = find(db.media, mid);
    if (!m) return Promise.resolve({ ok: false, status: 404, blob: null });
    if (m.kind !== "image" || typeof Blob === "undefined") return Promise.resolve({ ok: true, status: 200, blob: typeof Blob === "undefined" ? { type: m.kind === "image" ? "image/svg+xml" : "application/pdf" } : new Blob(["%PDF"], { type: "application/pdf" }) });
    var svg = '<svg xmlns="http:' + '/' + '/www.w3.org/2000/svg" width="160" height="120" viewBox="0 0 160 120"><rect width="160" height="120" fill="#cfd8f5"/><text x="80" y="64" font-size="14" text-anchor="middle" fill="#173DB8">DEV SAMPLE</text></svg>';
    return Promise.resolve({ ok: true, status: 200, blob: new Blob([svg], { type: "image/svg+xml" }) });
  }
  window.NOPimFake = { file: fileOf, call: call, reset: function () { db = null; seq = 100; }, inheritable: INHERITABLE };
})();
