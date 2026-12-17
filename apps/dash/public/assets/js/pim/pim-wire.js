/* The wire adapter between the Products (PIM) editor and BE-2, the real staff API (/staff/v1/pim/, PIC contract S v2.2 as built).
   The screens and the field schema speak one flat shape (the one pim-fake.js also speaks): an id, a name or title, `meta`, flat field keys.
   BE-2 answers a different shape (label, flat audit fields, a family's long text in `content`, a variant's `overrides`/`fields` by section,
   media as keys, ids as numbers). This file is the one place that converts, both ways, and only for the real API: the fake adapter is
   not touched, so the tests that use it do not change.
     NOPim.wire.read(path, method, data) -> Promise<data>      an answer, made flat for the screens
     NOPim.wire.write(path, method, body) -> Promise<body>     a body from the screens, made into what BE-2 accepts
     NOPim.wire.fields(path, fields) -> fields                 BE-2 field errors named as the screens name them
   Sections that BE-2 holds as one object (about, nutrition, usage) are one override on a variant: the screens show their parts
   (overview and supporting image; serving, servings, rows and label image; steps, recommended, storage and precautions) as
   overridden, inherited or hidden together. Nothing here is stored; the media list is cached for the life of the page. */
(function () {
  var pim = window.NOPim = window.NOPim || {};
  var H = window.NOHq;

  /* ---------------- small helpers ---------------- */
  function isObj(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function num(v) { var raw = isObj(v) ? v.id : v, n = Number(raw); return isFinite(n) && String(raw).trim() !== "" ? n : raw; }
  function nums(list) { return arr(list).map(num); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function empty(v) {
    if (v === null || v === undefined || v === "") return true;
    if (Array.isArray(v)) return v.length === 0;
    if (isObj(v)) return Object.keys(v).every(function (k) { return empty(v[k]); });
    return false;
  }
  function ref(r) { return r ? { id: String(r.id), label: String(r.label || r.name || r.id) } : null; }
  function refs(list) { return arr(list).map(ref); }
  function texts(list) { return arr(list).map(function (s) { return { text: String(s) }; }); }
  function untext(list) { return arr(list).map(function (r) { return String(isObj(r) ? r.text : r).trim(); }).filter(Boolean); }

  /* ---------------- the media library, by id and by key ---------------- */
  var media = null, mediaLoading = null;
  function loadMedia(force) {
    if (media && !force) return Promise.resolve(media);
    if (mediaLoading && !force) return mediaLoading;
    var next = { byKey: {}, byId: {} };
    function page(cursor) {
      return H.call("GET", pim.api.ROUTES.media + (cursor ? "?cursor=" + encodeURIComponent(cursor) : "")).then(function (res) {
        if (!res.ok) return;
        arr(res.data.rows).forEach(function (r) { next.byKey[r.key] = r; next.byId[String(r.id)] = r; });
        if (res.data.next) return page(res.data.next);
      });
    }
    mediaLoading = page("").then(function () { media = next; mediaLoading = null; return media; }, function () { mediaLoading = null; return next; });
    return mediaLoading;
  }
  function mediaRef(row) { return row ? { id: String(row.id), key: row.key, name: row.name, alt: row.alt || "", kind: row.kind } : null; }
  /* A key as the screens hold it: {id, key, name}. An unknown key is shown by its key, so it is never lost on a save. */
  function fromKey(key) {
    if (!key) return null;
    var row = media && media.byKey[key];
    return row ? mediaRef(row) : { id: "", key: key, name: key, alt: "", kind: "" };
  }
  /* A media value of the screens as the key BE-2 stores; needs the media list loaded. */
  function toKey(v) {
    if (!v) return "";
    if (typeof v === "string") return v;
    if (v.key) return String(v.key);
    var row = media && media.byId[String(v.id)];
    return row ? row.key : "";
  }

  /* ---------------- video values (ruling BUNNY-ONLY-VIDEO, Coach Ed 2026-11-21) ----------------
     Every video is a Bunny Stream video; there is no YouTube, Vimeo or free address. Until BE-3's validation names what a video
     value is on the wire (a media row key today), the one pair below is the only code that turns a video value of the screens into it
     and back. vIn(wire) -> the screens' media value; vOut(screens' value) -> wire. */
  function vIn(wire) { return fromKey(wire); }
  function vOut(value) { return toKey(value); }

  /* ---------------- variants by slug (a family's "related" is a list of slugs) ---------------- */
  var variants = null;
  function loadVariants() {
    if (variants) return Promise.resolve(variants);
    var next = { bySlug: {}, byId: {} };
    function page(cursor) {
      return H.call("GET", pim.api.ROUTES.variants + (cursor ? "?cursor=" + encodeURIComponent(cursor) : "")).then(function (res) {
        if (!res.ok) return;
        arr(res.data.rows).forEach(function (r) { next.bySlug[r.slug] = r; next.byId[String(r.id)] = r; });
        if (res.data.next) return page(res.data.next);
      });
    }
    return page("").then(function () { variants = next; return variants; });
  }

  /* ---------------- the sections of a family and the overrides of a variant ---------------- */
  /* BE-2 key -> the screens' field keys it holds, and how a value goes each way. */
  var SECTIONS = {
    tagline: { keys: ["tagline"], top: true, to: function (v) { return { tagline: v || "" }; }, from: function (o) { return o.tagline || ""; } },
    short_description: { keys: ["short_description"], top: true, to: function (v) { return { short_description: v || "" }; }, from: function (o) { return o.short_description || ""; } },
    about: { keys: ["overview", "supporting_image"],
      to: function (v) { v = v || {}; return { overview: arr(v.blocks), supporting_image: fromKey(v.image_key) }; },
      from: function (o) { var out = { blocks: arr(o.overview) }; out.image_key = toKey(o.supporting_image); return out; } },
    highlights: { keys: ["highlights"], to: function (v) { return { highlights: arr(v) }; }, from: function (o) { return arr(o.highlights).map(function (r) { return { text: r.text, icon: r.icon || "", enabled: r.enabled !== false }; }); } },
    advantages: { keys: ["advantages"], to: function (v) { return { advantages: arr(v) }; }, from: function (o) { return arr(o.advantages).map(function (r) { return { text: r.text, enabled: r.enabled !== false }; }); } },
    quick_facts: { keys: ["quick_facts"], to: function (v) { return { quick_facts: arr(v) }; }, from: function (o) { return arr(o.quick_facts).map(function (r) { return { label: r.label, value: r.value, icon: r.icon || "", enabled: r.enabled !== false }; }); } },
    nutrition: { keys: ["nutrition_serving", "nutrition_servings", "nutrition_rows", "nutrition_image"],
      to: function (v) { v = v || {}; return { nutrition_serving: v.serving_size || "", nutrition_servings: v.servings || "", nutrition_rows: arr(v.rows), nutrition_image: fromKey(v.label_image_key) }; },
      from: function (o) {
        return { serving_size: o.nutrition_serving || "", servings: o.nutrition_servings || "", label_image_key: toKey(o.nutrition_image),
          rows: arr(o.nutrition_rows).map(function (r) { return { label: r.label, amount: r.amount || "", unit: r.unit || "", dv: r.dv || "", enabled: r.enabled !== false }; }) };
      } },
    dietary: { keys: ["dietary"], to: function (v) { return { dietary: texts(v) }; }, from: function (o) { return untext(o.dietary); } },
    full_list: { keys: ["full_list"], to: function (v) { return { full_list: v || "" }; }, from: function (o) { return o.full_list || ""; } },
    usage: { keys: ["usage_steps", "usage_recommended", "usage_storage", "precautions"],
      to: function (v) {
        v = v || {};
        return { usage_steps: arr(v.steps).map(function (s) { return { title: s.title || "", text: s.text || "", image: fromKey(s.image_key), video: vIn(s.video_key), enabled: s.enabled !== false }; }),
          usage_recommended: v.recommended || "", usage_storage: v.storage || "", precautions: texts(v.precautions) };
      },
      from: function (o) {
        return { steps: arr(o.usage_steps).map(function (s) { var r = { title: s.title || "", text: s.text || "", image_key: toKey(s.image), enabled: s.enabled !== false }; if (s.video) r.video_key = vOut(s.video); return r; }),
          recommended: o.usage_recommended || "", storage: o.usage_storage || "", precautions: untext(o.precautions) };
      } },
    quality: { keys: ["quality"], to: function (v) { return { quality: arr((v || {}).blocks) }; }, from: function (o) { return { blocks: arr(o.quality) }; } },
    health_intro: { keys: ["health_intro"], to: function (v) { return { health_intro: v || "" }; }, from: function (o) { return o.health_intro || ""; } },
    research_summary: { keys: ["research_summary"], to: function (v) { return { research_summary: v || "" }; }, from: function (o) { return o.research_summary || ""; } },
    related: { keys: ["related_ids"],
      to: function (v) { return { related_ids: arr(v).map(function (slug) { var r = variants && variants.bySlug[slug]; return { id: r ? String(r.id) : "", label: r ? r.label : slug, slug: slug }; }) }; },
      from: function (o) { return arr(o.related_ids).map(function (r) { var x = variants && variants.byId[String(r.id)]; return x ? x.slug : r.slug || ""; }).filter(Boolean); } },
    gallery: { keys: ["gallery"],
      to: function (v) { return { gallery: arr(v).map(function (g) { return { image: fromKey(g.key), alt: g.alt || "", kind: g.kind === "video" ? "video" : "photo", caption: g.caption || "", new: g.new === true }; }) }; },
      from: function (o) { return arr(o.gallery).map(function (g) { var r = { key: toKey(g.image), alt: g.alt || "", kind: g.kind === "video" || (g.image && g.image.kind === "video") ? "video" : "photo" }; if (g.caption) r.caption = g.caption; if (g.new === true) r.new = true; return r; }).filter(function (g) { return g.key; }); } },
    benefits: { keys: ["benefits"], to: function (v) { return { benefits: arr(v) }; },
      from: function (o) { return arr(o.benefits).map(function (b) { return { title: b.title, text: b.text || "", icon: b.icon || "", enabled: b.enabled !== false }; }); } },
    videos: { keys: ["videos"],
      to: function (v) { return { videos: arr(v).map(function (x) { return { video: vIn(x.key), title: x.title || "", description: x.description || "", poster: fromKey(x.poster_key), transcript: x.transcript || "", caption: x.caption || "", new: x.new === true, enabled: x.enabled !== false }; }) }; },
      from: function (o) { return arr(o.videos).map(function (x) { var r = { key: vOut(x.video), title: x.title || "", description: x.description || "", poster_key: toKey(x.poster), transcript: x.transcript || "", enabled: x.enabled !== false }; if (x.caption) r.caption = x.caption; if (x.new === true) r.new = true; return r; }).filter(function (x) { return x.key; }); } },
    featured_video: { keys: ["featured_video"], to: function (v) { return { featured_video: vIn(v) }; }, from: function (o) { return vOut(o.featured_video); } },
    nutrition_facts_image: { keys: ["nutrition_facts_image"], to: function (v) { return { nutrition_facts_image: fromKey(v) }; }, from: function (o) { return toKey(o.nutrition_facts_image); } },
    primary_image: { keys: ["primary_image"], to: function (v) { return { primary_image: fromKey(v) }; }, from: function (o) { return toKey(o.primary_image); } },
    seo: { keys: ["seo_title", "seo_description"], to: function (v) { v = v || {}; return { seo_title: v.title || "", seo_description: v.description || "" }; },
      from: function (o) { return { title: o.seo_title || "", description: o.seo_description || "" }; } },
    talking_points: { keys: ["talking_points"], to: function (v) { return { talking_points: arr(v) }; }, from: function (o) { return arr(o.talking_points).map(function (p) { return { text: p.text, enabled: p.enabled !== false }; }); } },
    customer_questions: { keys: ["customer_questions"],
      to: function (v) { return { customer_questions: arr(v).map(function (q) { return { question: q.question || "", answer: q.response || "", enabled: q.enabled !== false }; }) }; },
      from: function (o) { return arr(o.customer_questions).map(function (q) { return { question: q.question, response: q.answer || "", enabled: q.enabled !== false }; }); } }
  };
  var CONTENT_KEYS = Object.keys(SECTIONS).filter(function (k) { return !SECTIONS[k].top && k !== "gallery"; });
  /* the sections a variant may only hide, and the screens' key for them */
  var HIDE_ONLY = ["ingredients", "certifications", "health", "faqs", "research"];
  var FE_KEY_TO_SECTION = {};
  Object.keys(SECTIONS).forEach(function (k) { SECTIONS[k].keys.forEach(function (fe) { FE_KEY_TO_SECTION[fe] = k; }); });
  var HIDDEN = "$hidden";
  function isHidden(v) { return isObj(v) && v[HIDDEN] === true; }

  function sectionToFe(be, value, into) {
    var part = SECTIONS[be].to(value);
    Object.keys(part).forEach(function (k) { into[k] = part[k]; });
    return into;
  }

  /* ---------------- rows, kind by kind ---------------- */
  function metaOf(r) {
    return { created_at: r.created_at || null, created_by: r.created_by || "", updated_at: r.updated_at || null, updated_by: r.updated_by || "",
      reviewed_at: r.reviewed_at || null, reviewed_by: r.reviewed_by || "", published_at: r.published_at || null, published_by: r.published_by || "" };
  }
  function copy(from, keys, into) { keys.forEach(function (k) { if (has(from, k)) into[k] = from[k]; }); return into; }

  /* Per kind: the keys that are the same in both shapes, the renamed ones (screens -> BE-2), media keys, lists of texts, relations (a list
     of {id,label}), one-record relations ({id,label} + id) and anything that needs code. */
  var KINDS = {
    categories: { same: ["slug", "name", "icon", "description", "order", "family_count", "tab"], media: { banner: "banner_key" } },
    families: { same: ["slug", "name", "tagline", "short_description", "order", "variant_count"], rel: { ingredient_ids: "ingredients", certification_ids: "certifications", marketing_resource_ids: "resources", faq_ids: "faqs", distributor_item_ids: "distributor_items" }, relWrite: ["ingredient_ids", "certification_ids", "marketing_resource_ids"], rel1: { category_id: "category" } },
    variants: { same: ["slug", "name", "variant_label", "packaging", "order_url", "featured", "is_new", "sku", "sachets", "servings"], renamed: { display_order: "order" }, media: { image: "image_key" }, rel1: { family_id: "family" } },
    ingredients: { same: ["slug", "name", "role"], renamed: { short_description: "short", description: "detail_blocks", sort_order: "order" }, media: { image: "image_key" }, texts: { precautions: "precautions" } },
    topics: { same: ["slug", "name", "icon", "short_description", "intro", "why_it_matters", "nutritional_concepts"], renamed: { sort_order: "order" }, media: { image: "image_key" }, texts: { precautions: "general_precautions" }, rel: { related_topic_ids: "related_topics", reference_ids: "reference_ids" } },
    research: { same: ["title", "authors", "year", "published_on", "population", "formulation_studied", "doi_url", "pubmed_url", "reviewer", "last_reviewed", "journal", "doi", "pubmed_id", "url", "study_type", "subject", "summary", "findings", "limitations"], renamed: { evidence_scope: "scope", sort_order: "order" },
      media: { document: "document_key" }, rel: { ingredient_ids: "ingredients", topic_ids: "topics", family_ids: "families" }, relWrite: ["ingredient_ids", "topic_ids"] },
    faqs: { same: ["question", "category"], renamed: { answer: "answer_blocks", sort_order: "order" }, rel1: { family_id: "family" } },
    "distributor-items": { same: ["kind"], renamed: { sort_order: "order" }, rel1: { family_id: "family" } },
    "marketing-resources": { same: ["title", "type", "description", "copy_text", "member_visible", "size_bytes"], renamed: { sort_order: "order" }, media: { file: "file_key", thumb: "thumb_key", preview: "preview_key" }, rel: { family_ids: "families" } },
    certifications: { same: ["name", "issuer", "verify_url"], renamed: { certificate_number: "number", applies_to: "scope", issued_on: "issued", expires_on: "expires", sort_order: "order" },
      media: { logo: "logo_key", document: "document_key" }, rel: { family_ids: "families" } },
    "product-topics": { same: ["relevance", "nutrients", "research_says", "practical", "evidence_types", "limitations", "establishes_product_benefit", "featured", "sort_order"],
      rel: { ingredient_ids: "ingredient_ids", reference_ids: "reference_ids" }, rel1: { family_id: "family", topic_id: "topic" }, rows: ["approved_responses"], texts: { claims_to_avoid: "claims_to_avoid", precautions: "precautions" } },
    "product-research": { same: ["interpretation", "evidence_scope", "limitations", "featured", "sort_order"], rel1: { family_id: "family", research_id: "research" } }
  };
  /* The keys whose BE-2 value is [{text}] already (product topics send claims and precautions as [{text}] and read them the same) */
  var TEXT_ROWS = { "product-topics": true };
  /* The name a row is shown by. */
  var NAMES = { variants: function (r) { return (r.product && r.product.name) || r.label; }, research: function (r) { return r.title || r.label; },
    faqs: function (r) { return r.question || r.label; }, "marketing-resources": function (r) { return r.title || r.label; } };

  function rowIn(seg, r, full) {
    var spec = KINDS[seg] || {}, o = { id: r.id, status: r.status, is_sample: !!r.is_sample, has_unpublished_changes: !!r.has_unpublished_changes, live: !!r.live, updated_at: r.updated_at, label: r.label, meta: metaOf(r) };
    copy(r, spec.same || [], o);
    o.name = (NAMES[seg] || function (x) { return x.name || x.label; })(r);
    Object.keys(spec.renamed || {}).forEach(function (fe) { if (has(r, spec.renamed[fe])) o[fe] = r[spec.renamed[fe]]; });
    Object.keys(spec.media || {}).forEach(function (fe) { if (has(r, spec.media[fe])) o[fe] = fromKey(r[spec.media[fe]]); });
    Object.keys(spec.texts || {}).forEach(function (fe) { var v = r[spec.texts[fe]]; if (v !== undefined) o[fe] = TEXT_ROWS[seg] ? arr(v) : texts(v); });
    Object.keys(spec.rel || {}).forEach(function (fe) { if (has(r, spec.rel[fe])) o[fe] = refs(r[spec.rel[fe]]); });
    Object.keys(spec.rel1 || {}).forEach(function (fe) {
      var be = spec.rel1[fe];
      if (isObj(r[be])) { o[fe] = r[be].id; o[be] = ref(r[be]); o[be.replace(/_id$/, "") + "_name"] = r[be].label; }
      else if (has(r, be + "_id")) o[fe] = r[be + "_id"];
    });
    /* a library form draws a one-record relation from {id, label} */
    if ((seg === "faqs" || seg === "distributor-items") && isObj(r.family)) o.family_id = ref(r.family);
    /* PIC display groups: the group a variant belongs to, when the answer names one ({id, title}); read-only, shown as a link */
    if (seg === "variants" && full) o.group = isObj(r.group) ? { id: idStr(r.group.id), title: r.group.title || r.group.label || "" } : null;
    if (seg === "variants") { o.info_only = !!r.info_only; }
    if (seg === "variants") { o.category_name = r.category_name || (r.category && r.category.label) || ""; o.family_name = r.family && r.family.label; o.product_name = o.name; o.product = r.product; }
    if (seg === "families") { o.category_name = r.category && r.category.label; if (has(r, "keywords")) o.keywords = arr(r.keywords).join(", "); }
    if (seg === "product-topics" || seg === "product-research") { o.product_name = r.family && r.family.label; }
    (spec.rows || []).forEach(function (k) { if (has(r, k)) o[k] = arr(r[k]); });
    if (seg === "distributor-items" && full) dataIn(o, r);
    if (seg === "research" && r.last_reviewed) o.last_reviewed = String(r.last_reviewed).slice(0, 10);
    if (seg === "marketing-resources") { o.file_restricted = !!r.file_restricted; o.preview_restricted = !!r.preview_restricted; }
    if (seg === "families" && r.content) { Object.keys(r.content).forEach(function (be) { if (SECTIONS[be]) sectionToFe(be, r.content[be], o); }); o.content = undefined; delete o.content; }
    if (seg === "variants" && full) variantIn(o, r);
    if (seg === "media") return r;
    return o;
  }

  /* distributor items: the data of a kind is flat on the screens */
  function dataIn(o, r) {
    var d = r.data || {};
    if (r.kind === "qa") copy(d, ["question", "response", "explanation", "topic", "source", "internal_notes"], o);
    else if (r.kind === "guide") { o.title = d.title || ""; o.blocks = arr(d.blocks); }
    else if (r.kind === "claims") ["approved", "recommended", "needs_context", "avoid", "disclaimers"].forEach(function (k) { o[k] = texts(d[k]); });
    o.title = o.title || (r.kind === "qa" ? d.question : "") || r.label;
  }

  function variantIn(o, r) {
    var ov = {}, fields = {}, inh = {};
    Object.keys(r.overrides || {}).forEach(function (be) {
      var v = r.overrides[be];
      if (!SECTIONS[be]) return;
      if (isHidden(v)) SECTIONS[be].keys.forEach(function (fe) { ov[fe] = { "$hidden": true }; });
      else sectionToFe(be, v, ov);
    });
    var hiddenSections = [];
    Object.keys(r.overrides || {}).forEach(function (be) { if (HIDE_ONLY.indexOf(be) >= 0 && isHidden(r.overrides[be])) hiddenSections.push(be); });
    Object.keys(r.fields || {}).forEach(function (be) {
      var f = r.fields[be];
      if (!SECTIONS[be] || !f) return;
      var part = SECTIONS[be].to(f.value);
      SECTIONS[be].keys.forEach(function (fe) { fields[fe] = { value: part[fe], source: f.source }; });
    });
    Object.keys(r.inherited || {}).forEach(function (be) { if (SECTIONS[be]) sectionToFe(be, r.inherited[be], inh); });
    o.overrides = ov; o.fields = fields; o.inherited = inh; o.hidden_sections = hiddenSections;
    /* PIC-EDITOR-INFO-ONLY: the shop code is an override that is not a section: it is a plain field of the info-only variant */
    o.shop_sku = typeof (r.overrides || {}).shop_sku === "string" ? r.overrides.shop_sku : "";
  }

  /* ---------------- display groups (SANTE contract v1, kind `groups`) ----------------
     The contract shape is already the screens' shape; this only makes ids strings (so the screens compare them), adds `meta`, and turns the screens'
     empty values into what the API takes. sku, name and variant_label of an item are read-only echoes and are never sent. */
  function idStr(v) { return v === null || v === undefined || v === "" ? "" : String(isObj(v) ? v.id : v); }
  function groupRow(r) {
    return { id: idStr(r.id), slug: r.slug || "", title: r.title || "", name: r.title || "", status: r.status, item_count: r.item_count == null ? 0 : r.item_count,
      category_id: idStr(r.category_id), category_name: r.category_name || (isObj(r.category) ? r.category.label : "") || "", updated_at: r.updated_at,
      has_unpublished_changes: !!r.has_unpublished_changes, meta: metaOf(r) };
  }
  function groupRec(r) {
    var o = groupRow(r);
    o.description = r.description || ""; o.order = r.order == null ? "" : r.order;
    o.option_groups = arr(r.option_groups).map(function (g) { return { key: g.key || "", label: g.label || "", values: arr(g.values).map(function (v) { return { key: v.key || "", label: v.label || "" }; }) }; });
    o.items = arr(r.items).map(function (it) { return { variant_id: idStr(it.variant_id), sku: it.sku || "", name: it.name || "", variant_label: it.variant_label || "", options: Object.assign({}, it.options || {}), order: it.order == null ? null : it.order }; });
    o.default_variant_id = idStr(r.default_variant_id);
    return o;
  }
  function groupsIn(p, method, data) {
    if (p.id === undefined && method === "GET") return { rows: arr(data.rows).map(groupRow), next: data.next || null };
    return groupRec(data);
  }
  function groupOut(body) {
    var out = {};
    copy(body, ["slug", "title", "description"], out);
    if (has(body, "category_id")) out.category_id = body.category_id === "" || body.category_id === null ? null : num(body.category_id);
    if (has(body, "order") && body.order !== "" && body.order !== null) out.order = Number(body.order);
    if (has(body, "option_groups")) out.option_groups = arr(body.option_groups).map(function (g) { return { key: g.key, label: g.label, values: arr(g.values).map(function (v) { return { key: v.key, label: v.label }; }) }; });
    if (has(body, "items")) out.items = arr(body.items).map(function (it, i) { return { variant_id: num(it.variant_id), options: Object.assign({}, it.options || {}), order: it.order == null ? i + 1 : it.order }; });
    if (has(body, "default_variant_id")) out.default_variant_id = body.default_variant_id === "" || body.default_variant_id === null ? null : num(body.default_variant_id);
    return out;
  }

  /* ---------------- reading ---------------- */
  var NEEDS_MEDIA = { categories: 1, families: 1, variants: 1, ingredients: 1, topics: 1, research: 1, "marketing-resources": 1, certifications: 1 };
  function parse(path) {
    var clean = String(path).split("?")[0].replace(/^pim\//, "").replace(/\/+$/, "").split("/");
    return { seg: clean[0], id: clean[1], action: clean[2] };
  }
  function read(path, method, data) {
    var p = parse(path);
    if (p.seg === "me" || p.seg === "bulk-assign") return Promise.resolve(data);
    if (p.seg === "media") return Promise.resolve(p.action === "file" ? data : data);
    if (p.seg === "groups") return Promise.resolve(groupsIn(p, method, data));
    if (p.id === undefined) {
      /* a list: {rows, next}; a create (POST) answers one row */
      if (method === "GET") return Promise.resolve({ rows: arr(data.rows).map(function (r) { return rowIn(p.seg, r, false); }), next: data.next || null });
    }
    if (p.action === "preview") return Promise.resolve(data);
    if (p.action === "file") return loadMedia(true).then(function () { return rowIn(p.seg, data, true); });
    var need = NEEDS_MEDIA[p.seg] ? loadMedia(false) : Promise.resolve(null);
    var more = p.seg === "families" || p.seg === "variants" ? loadVariants() : Promise.resolve(null);
    return Promise.all([need, more]).then(function () {
      var row = rowIn(p.seg, data, true);
      if (p.seg !== "variants" || !data.family_id) return row;
      /* a variant shows what its family holds (certifications, resources, FAQs, distributor items): read-only here */
      return H.call("GET", "pim/families/" + encodeURIComponent(String(data.family_id)) + "/").then(function (res) {
        if (res.ok) {
          var f = res.data;
          row.certification_ids = refs(f.certifications); row.marketing_resource_ids = refs(f.resources); row.faq_ids = refs(f.faqs); row.distributor_item_ids = refs(f.distributor_items);
        }
        return row;
      });
    });
  }

  /* ---------------- writing ---------------- */
  /* A section's screens' values -> BE-2's, from the body's values; a missing part keeps `base` (the inherited or current one). */
  function buildSection(be, values, base) {
    var merged = {};
    SECTIONS[be].keys.forEach(function (fe) { merged[fe] = has(values, fe) ? values[fe] : base ? base[fe] : undefined; });
    return SECTIONS[be].from(merged);
  }

  /* read-only on the wire: answered, never sent back */
  var READ_ONLY = ["doi_url", "pubmed_url", "reviewer", "last_reviewed", "variant_count", "family_count"];
  function writeBody(seg, body, creating) {
    var spec = KINDS[seg] || {}, out = {};
    var skip = { id: 1, name: seg === "variants" && creating, meta: 1, status: 1 };
    copy(body, (spec.same || []).filter(function (k) { return !(skip[k]) && READ_ONLY.indexOf(k) < 0; }), out);
    Object.keys(spec.renamed || {}).forEach(function (fe) { if (has(body, fe)) out[spec.renamed[fe]] = body[fe]; });
    Object.keys(spec.media || {}).forEach(function (fe) { if (has(body, fe)) out[spec.media[fe]] = toKey(body[fe]); });
    Object.keys(spec.texts || {}).forEach(function (fe) { if (has(body, fe)) out[spec.texts[fe]] = TEXT_ROWS[seg] ? arr(body[fe]) : untext(body[fe]); });
    Object.keys(spec.rel || {}).forEach(function (fe) { if (has(body, fe) && (!spec.relWrite || spec.relWrite.indexOf(fe) >= 0)) out[spec.rel[fe]] = nums(body[fe]); });
    Object.keys(spec.rel1 || {}).forEach(function (fe) {
      if (!has(body, fe)) return;
      var be = spec.rel1[fe], v = body[fe];
      if (be === "family" || be === "topic" || be === "research" || be === "category") { if (v !== "" && v !== null && v !== undefined) out[be] = num(v); }
    });
    (spec.rows || []).forEach(function (k) { if (has(body, k)) out[k] = arr(body[k]); });
    /* a variant is created without a name (its catalog product has one) and a saved one sends it; a link has no names of its own */
    if (seg === "research") {
      if (has(body, "year")) out.year = body.year === null || body.year === "" ? null : Number(body.year);
    }
    if (seg === "families") {
      if (has(body, "keywords")) out.keywords = String(body.keywords || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
      var content = {};
      CONTENT_KEYS.forEach(function (be) {
        if (!SECTIONS[be].keys.some(function (fe) { return has(body, fe); })) return;
        if (be === "related") return;
        var v = buildSection(be, body, null);
        content[be] = empty(v) ? null : v;
      });
      if (has(body, "related_ids")) { var rel = SECTIONS.related.from(body); content.related = rel.length ? rel : null; }
      if (Object.keys(content).length) out.content = content;
      if (has(body, "tagline")) out.tagline = body.tagline || "";
    }
    if (seg === "distributor-items") {
      if (has(body, "family_id") && body.family_id) out.family = num(body.family_id);
      var kind = body.kind, d = {};
      if (kind === "qa") copy(body, ["question", "response", "explanation", "source", "internal_notes"], d), d.topic = isObj(body.topic) ? body.topic.label || "" : body.topic || "";
      else if (kind === "guide") { d.title = body.title || ""; d.blocks = arr(body.blocks); }
      else if (kind === "claims") ["approved", "recommended", "needs_context", "avoid", "disclaimers"].forEach(function (k) { d[k] = untext(body[k]); });
      if (kind) out.data = d;
      if (!creating) delete out.kind;
    }
    /* a new link names its family and its topic or study: a plain id or a picked {id, label} */
    if ((seg === "product-topics" || seg === "product-research") && creating) {
      ["topic", "research"].forEach(function (k) { if (has(body, k) && body[k]) out[k] = num(body[k]); });
    }
    /* an empty display order is left out, so BE-2 keeps or sets its own */
    ["order", "sort_order"].forEach(function (k) { if (has(out, k) && (out[k] === null || out[k] === "")) delete out[k]; });
    if (seg === "marketing-resources") { delete out.size_bytes; }
    if (seg === "variants" && body.family_id !== undefined && !creating) delete out.family;
    return out;
  }

  /* A variant save: its own fields, then the overrides, which need what the variant holds now. */
  function variantWrite(id, body) {
    return variantWriteBase(id, body).then(function (out) {
      /* an info-only variant's shop code is overrides.shop_sku; blank resets it (null) */
      if (has(body, "shop_sku")) out.overrides = Object.assign({}, out.overrides, { shop_sku: String(body.shop_sku || "").trim() || null });
      return out;
    });
  }
  function variantWriteBase(id, body) {
    var out = writeBody("variants", body, !id);
    delete out.family;
    var ov = body.overrides, hidden = body.hidden_sections;
    if (!isObj(ov) && !Array.isArray(hidden)) return Promise.resolve(out);
    var current = id ? H.call("GET", pim.api.ROUTES.variant.replace("{id}", encodeURIComponent(String(id)))) : Promise.resolve({ ok: true, data: {} });
    return Promise.all([current, loadMedia(false), loadVariants()]).then(function (got) {
      var cur = got[0].ok ? got[0].data : {}, curOv = cur.overrides || {}, inh = {};
      Object.keys(cur.inherited || {}).forEach(function (be) { if (SECTIONS[be]) sectionToFe(be, cur.inherited[be], inh); });
      var patch = {};
      /* one BE-2 key may hold several of the screens' fields: group what the body says by BE-2 key */
      var groups = {};
      Object.keys(ov || {}).forEach(function (fe) { var be = FE_KEY_TO_SECTION[fe]; if (be) { groups[be] = groups[be] || {}; groups[be][fe] = ov[fe]; } });
      Object.keys(groups).forEach(function (be) {
        var g = groups[be], set = {}, anySet = false, anyHidden = false;
        Object.keys(g).forEach(function (fe) {
          if (g[fe] === null) return;
          if (isHidden(g[fe])) { anyHidden = true; return; }
          set[fe] = g[fe]; anySet = true;
        });
        if (anySet) patch[be] = buildSection(be, set, inh);
        else if (anyHidden) patch[be] = { "$hidden": true };
        else if (has(curOv, be)) patch[be] = null;
      });
      if (Array.isArray(hidden)) {
        HIDE_ONLY.forEach(function (be) {
          if (hidden.indexOf(be) >= 0) patch[be] = { "$hidden": true };
          else if (has(curOv, be) && isHidden(curOv[be])) patch[be] = null;
        });
      }
      if (Object.keys(patch).length) out.overrides = patch;
      return out;
    });
  }

  function write(path, method, body) {
    var p = parse(path);
    if (p.seg === "bulk-assign") return Promise.resolve(Object.assign({}, body, { ids: nums(body.ids), values: nums(body.values) }));
    if (p.seg === "media" || body === undefined || body === null) return Promise.resolve(body);
    if (p.action === "status") return Promise.resolve(body);
    if (p.seg === "groups") return Promise.resolve(groupOut(body));
    if (p.action === "new-variant") { var nb = Object.assign({}, body); delete nb.name; return Promise.resolve(nb); }
    if (p.action === "duplicate") return Promise.resolve(body);
    var creating = method === "POST" && p.id === undefined;
    if (p.seg === "variants") return variantWrite(creating ? "" : p.id, body);
    var needMedia = NEEDS_MEDIA[p.seg] ? loadMedia(false) : Promise.resolve(null), needVariants = p.seg === "families" ? loadVariants() : Promise.resolve(null);
    return Promise.all([needMedia, needVariants]).then(function () { return writeBody(p.seg, body, creating); });
  }

  /* ---------------- field errors, named as the screens name them ---------------- */
  var ERR_RENAME = { category: "category_id", family: "family_id", scope: "evidence_scope", order: "sort_order", short: "short_description", detail_blocks: "description",
    answer_blocks: "answer", image_key: "image", banner_key: "banner", document_key: "document", logo_key: "logo", file_key: "file", thumb_key: "thumb", preview_key: "preview",
    number: "certificate_number", issued: "issued_on", expires: "expires_on", general_precautions: "precautions", intro: "intro", ingredients: "ingredient_ids", topics: "topic_ids", families: "family_ids" };
  function fields(path, map) {
    var p = parse(path), out = {};
    if (p.seg === "groups") return Object.assign({}, map);
    Object.keys(map || {}).forEach(function (k) {
      var key = k, m = /^(content|overrides)\.([a-z_]+)/.exec(k);
      if (m) { var sec = SECTIONS[m[2]]; key = sec ? sec.keys[0] : m[2]; }
      else if (p.seg === "variants" && key === "order") key = "display_order";
      else if (ERR_RENAME[key]) key = ERR_RENAME[key];
      out[key] = map[k];
    });
    return out;
  }

  pim.wire = { read: read, write: write, fields: fields, loadMedia: loadMedia, mediaRef: mediaRef, fromKey: fromKey, toKey: toKey, SECTIONS: SECTIONS, HIDE_ONLY: HIDE_ONLY };
})();
