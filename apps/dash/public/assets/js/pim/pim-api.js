/* Products (PIM) API client (ClickUp z8uq9mq1ta, PIM-A). The ONE place that knows the staff routes and the shapes
   of what they send and answer; every other pim-*.js file calls window.NOPim.api and nothing else.

   BILLING's staff contract (ClickUp z8uq9mn1r6, "section S" of the PIC contract) is not written yet. Every route
   path and every body or answer shape that is a guess is marked "CONTRACT:" and the paths are all in ROUTES, so
   fixing them when the contract lands is a one-file change. Field names follow the member read contract
   (variant_label, packaging, quick_facts, a_blocks, icon tokens ...). Known so far, followed here:
     - one global Sante catalog, edited by HQ staff through the staff API (the same hq cookie as every other page);
     - a variant is a CatalogProduct (1:1);
     - a variant's overrides are a JSON map; each inheritable field resolves to {value, source}, source being
       "family", "variant" or "hidden"; reset to inherited = remove the key; hidden = an explicit marker;
     - repeatables are ordered JSON lists on the parent (reorder = send the whole list);
     - statuses: draft, pending_review, approved, published, archived; back to draft only from pending_review and approved;
     - every list takes q= for search; any HQ staff user may draft, review and publish (ONE-STAFF): no reviewer role.
   Every call resolves {ok, status, code, message, fields, data} exactly as NOHq.call does.

   The fake-data adapter (pim-fake.js) is a development aid. It is used only when the page config says
   pimFake (HQ_PIM_FAKE=1 on a build that is not production, see src/lib/hq-env.mjs); a production build answers
   "Page not found" for that file. This file loads it by itself, so a page only waits for NOPim.api.ready(). */
(function () {
  var H = window.NOHq;
  var pim = window.NOPim = window.NOPim || {};

  /* BE-2's mount is /staff/v1/pim/ on the HQ API host. H.call prepends the staff API base (config.js staffApi, which ends in /staff/v1),
     so this is the part after it. The one constant. */
  var BASE = "pim/";
  /* Routes. {id} is replaced by the record's id. The lines marked CONTRACT: are still guesses; the rest are per contract S. */
  var ROUTES = {
    categories: BASE + "categories/",
    category: BASE + "categories/{id}/",
    /* per contract S v2.1: categories are editorial rows (status, publish); members read only published ones */
    categoryStatus: BASE + "categories/{id}/status/",
    families: BASE + "families/",
    family: BASE + "families/{id}/",
    familyStatus: BASE + "families/{id}/status/",
    familyNewVariant: BASE + "families/{id}/new-variant/",
    /* PIC display groups (SANTE contract v1, z8uq9mqc44): one storefront page for several variants, chosen by option groups. Same workflow as a family. */
    groups: BASE + "groups/",
    group: BASE + "groups/{id}/",
    groupStatus: BASE + "groups/{id}/status/",
    variants: BASE + "variants/",
    variant: BASE + "variants/{id}/",
    variantStatus: BASE + "variants/{id}/status/",
    variantDuplicate: BASE + "variants/{id}/duplicate/",
    /* per contract S: GET the member detail shape of the current draft (PIM-C builds the page) */
    variantPreview: BASE + "variants/{id}/preview/",
    bulkAssign: BASE + "bulk-assign/",
    /* the shared libraries (per contract S); a list answers rows with ids, {id} reads, POST creates, PATCH saves, {id}/status/ moves the status */
    ingredients: BASE + "ingredients/",
    topics: BASE + "topics/",
    research: BASE + "research/",
    faqs: BASE + "faqs/",
    distributor: BASE + "distributor-items/",
    marketing: BASE + "marketing-resources/",
    certifications: BASE + "certifications/",
    media: BASE + "media/",
    /* per contract S v2.1: staff GET media/{id}/file/ streams the bytes of every media row (image or PDF), fetched through the API and shown as a blob: URL.
       Used for every row; a public row's own `url` is on the Blob origin, which the CSP (img-src 'self' blob:) does not allow. */
    mediaFile: BASE + "media/{id}/file/",
    /* per contract S v2: the product-topic relationship, FAMILY level only. Filter ?family&topic&status; create {family_id, topic}
       (a variant_id is refused 400 family_only). */
    productTopics: BASE + "product-topics/",
    /* per contract S v2: the product-research link, FAMILY level only. Filter ?family&research&status; create {family_id, research}. */
    productResearch: BASE + "product-research/"
  };
  /* The picker kinds a relationship field may name. "variants", "families" and "categories" read the product lists. */
  var LIBRARIES = ["ingredients", "topics", "research", "faqs", "distributor", "marketing", "certifications", "media", "variants", "families", "categories"];

  /* per contract S: the five editorial statuses, and what each may go to. The backend decides; this only draws the buttons. */
  var STATUS = ["draft", "pending_review", "approved", "published", "archived"];
  var STATUS_WORDS = { draft: "Draft", pending_review: "Pending review", approved: "Approved", published: "Published", archived: "Archived" };
  var STATUS_CHIP = { draft: "chip-neutral", pending_review: "chip-warn", approved: "chip-info", published: "chip-ok", archived: "chip-neutral" };
  /* Per contract S: back to draft only from pending_review or approved; publish only from approved; published goes on only to archived, and archived is the end. */
  var NEXT = { draft: ["pending_review"], pending_review: ["approved", "draft"], approved: ["published", "draft"], published: ["archived"], archived: [] };
  /* per contract S: the explicit "hidden" marker in a variant's overrides map; reset to inherited = PATCH overrides {key: null}. */
  var HIDDEN = { "$hidden": true };
  /* The fixed icon tokens of the member contract. */
  var ICONS = ["leaf", "sparkle", "cup", "heart", "info", "shield", "drop", "kidney", "pulse", "gut", "microscope", "chat", "board", "image", "shield-check"];

  /* The URL of one record of a collection route: <collection>/<id>/ (and an optional action after it). */
  function item(name, id, action) { return ROUTES[name] + encodeURIComponent(String(id == null ? "" : id)) + "/" + (action ? action + "/" : ""); }
  function route(name, id) { return ROUTES[name].replace("{id}", encodeURIComponent(String(id == null ? "" : id))); }
  function query(params) {
    var out = [];
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (v === undefined || v === null || v === "") return;
      out.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
    });
    return out.length ? "?" + out.join("&") : "";
  }
  function isHidden(v) { return !!v && typeof v === "object" && !Array.isArray(v) && v["$hidden"] === true; }
  function fake() { return !!(H.cfg && H.cfg.pimFake === true && window.NOPimFake); }

  var loading = null;
  /* Resolves once the transport is chosen (true: the fake adapter). In development with pimFake it loads pim-fake.js first. */
  function ready() {
    if (!H.cfg || H.cfg.pimFake !== true || window.NOPimFake) return Promise.resolve(fake());
    if (!loading) {
      loading = new Promise(function (done) {
        var s = document.createElement("script");
        s.setAttribute("src", "/assets/js/pim-fake.js");
        s.addEventListener("load", function () { done(true); });
        s.addEventListener("error", function () { done(false); });
        document.body.appendChild(s);
      });
    }
    return loading.then(fake);
  }

  /* Per contract S, relationships are WRITTEN as plain ids and READ expanded as [{id, label}]. The one place that turns a value
     from a control (a picker's {id, label}, a media pick's {id, name}) into the id it is saved as. It walks any body, so repeatable
     rows (topic_links.topic, gallery.image) and the overrides map are covered; the hidden marker has no id and is left alone. */
  function isRef(v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    var keys = Object.keys(v);
    return keys.indexOf("id") >= 0 && keys.every(function (k) { return k === "id" || k === "label" || k === "name"; });
  }
  function toWire(v) {
    if (isRef(v)) return String(v.id);
    if (Array.isArray(v)) return v.map(toWire);
    if (v && typeof v === "object") { var out = {}; Object.keys(v).forEach(function (k) { out[k] = toWire(v[k]); }); return out; }
    return v;
  }

  /* The real API is spoken through pim-wire.js (the screens' flat shape <-> BE-2's); the fake adapter already speaks the screens' shape. */
  function send(method, path, body) {
    return ready().then(function (useFake) {
      if (useFake) return window.NOPimFake.call(method, path, body === undefined ? body : toWire(body));
      return pim.wire.write(path, method, body).then(function (wire) { return H.call(method, path, wire); }).then(function (res) {
        if (!res.ok) { res.fields = pim.wire.fields(path, res.fields); return res; }
        return pim.wire.read(path, method, res.data).then(function (data) { res.data = data; return res; });
      });
    });
  }

  /* per contract S: lists answer {rows: [...], next: cursor|null}; query q, status, category, family, cursor. */
  function list(name, params) {
    return send("GET", route(name) + query(params)).then(function (res) {
      if (res.ok) res.data = { rows: Array.isArray(res.data.rows) ? res.data.rows : [], next: res.data.next || null };
      return res;
    });
  }

  /* A picker's search: [{id, label, sub, thumb}] from any library. Anything the answer lacks is left out. */
  function search(kind, q, extra) {
    if (LIBRARIES.indexOf(kind) < 0) return Promise.resolve([]);
    return list(kind, Object.assign({ q: q || "" }, extra || {})).then(function (res) {
      if (!res.ok) return [];
      return res.data.rows.map(function (r) {
        return { id: String(r.id), label: String(r.name || r.title || r.question || r.label || r.id),
          sub: String(r.sub || r.kind || r.packaging || ""), thumb: r.thumb || "" };
      });
    });
  }

  /* What a variant's inheritable field would be if its override were removed.
     Per contract S: the variant answer has `overrides` (the map) and `fields` {key: {value, source}}. `inherited` {key: value}
     (the family's own value for every inheritable key) is read when present; otherwise the family's value is the
     value of a field whose source is "family". */
  function inheritedOf(variant, key) {
    var inh = variant && variant.inherited;
    if (inh && Object.prototype.hasOwnProperty.call(inh, key)) return { known: true, value: inh[key] };
    var f = variant && variant.fields && variant.fields[key];
    if (f && f.source === "family") return { known: true, value: f.value };
    return { known: false, value: undefined };
  }

  /* "Draft differs from the published copy". per contract S v2.1 every editorial row carries has_unpublished_changes and it is read first; if it is missing, the
     copy differs when meta.updated_at is later than meta.published_at. This is the one place that decides. An archived record has no copy to differ from. */
  function differs(rec) {
    if (!rec || rec.status === "archived" || rec.status === "draft" && !(rec.meta && rec.meta.published_at)) return false;
    if (typeof rec.has_unpublished_changes === "boolean") return rec.has_unpublished_changes;
    var m = rec.meta || {}, u = Date.parse(m.updated_at), p = Date.parse(m.published_at);
    return !!m.published_at && !isNaN(u) && !isNaN(p) && u > p;
  }

  /* The review queue's types: the records that have an editorial status. key = the ROUTES name. */
  var REVIEW_TYPES = [
    { key: "categories", label: "Category" }, { key: "variants", label: "Product" }, { key: "families", label: "Product family" }, { key: "groups", label: "Display group" },
    { key: "productTopics", label: "Health topic link" }, { key: "productResearch", label: "Research link" },
    { key: "topics", label: "Health topic" }, { key: "research", label: "Study" }, { key: "ingredients", label: "Ingredient" }, { key: "faqs", label: "FAQ" },
    { key: "distributor", label: "Distributor item" }, { key: "marketing", label: "Marketing resource" }, { key: "certifications", label: "Certification" }
  ];
  /* CONTRACT: the review queue is one GET per type with status=pending_review (q passed on), merged here. A type that fails is named in `failed`;
     the rest still show. A cursor is followed to the end (the queue is short). Answers {ok, rows: [{type, row}], failed: [label]}. */
  function pending(types, q) {
    var all = REVIEW_TYPES.filter(function (t) { return !types || !types.length || types.indexOf(t.key) >= 0; });
    function one(t) {
      var rows = [];
      function page(cursor) {
        return list(t.key, { status: "pending_review", q: q, cursor: cursor }).then(function (res) {
          if (!res.ok) return res;
          res.data.rows.forEach(function (r) { rows.push({ type: t.key, row: r }); });
          return res.data.next ? page(res.data.next) : res;
        });
      }
      return page("").then(function (res) { return { t: t, res: res, rows: rows }; });
    }
    return Promise.all(all.map(one)).then(function (parts) {
      var out = { ok: true, rows: [], failed: [], left: null };
      parts.forEach(function (p) {
        if (!p.res.ok) { out.failed.push(p.t.label); if (!out.left) out.left = p.res; return; }
        out.rows = out.rows.concat(p.rows);
      });
      out.ok = out.failed.length < all.length;
      return out;
    });
  }

  var PLURAL = { category: "categories", family: "families", variant: "variants", group: "groups" };

  pim.api = {
    ROUTES: ROUTES, STATUS: STATUS, STATUS_WORDS: STATUS_WORDS, STATUS_CHIP: STATUS_CHIP, NEXT: NEXT, HIDDEN: HIDDEN, ICONS: ICONS, LIBRARIES: LIBRARIES,
    BASE: BASE, route: route, item: item, toWire: toWire, query: query, isHidden: isHidden, inheritedOf: inheritedOf, ready: ready, usingFake: fake,

    list: list,
    search: search,
    differs: differs, REVIEW_TYPES: REVIEW_TYPES, pending: pending,
    /* per contract S: GET variants/{id}/preview/ -> the member detail shape (section 2) from the current draft; staff only. */
    preview: function (id) { return send("GET", route("variantPreview", id)); },
    /* Any collection route by its ROUTES name (the libraries, product-topics, product-research). */
    rec: {
      get: function (name, id) { return send("GET", item(name, id)); },
      create: function (name, body) { return send("POST", ROUTES[name], body); },
      save: function (name, id, body) { return send("PATCH", item(name, id), body); },
      /* per contract S: POST {status} to {id}/status/ -> the record */
      setStatus: function (name, id, to) { return send("POST", item(name, id, "status"), { status: to }); },
      /* per contract S v2: multipart {file, name, alt, restricted?} for an image or a PDF; the answer is the media row. */
      /* per contract S v2: a video is a URL row: POST JSON {kind: "video", url (https), name, alt}. There is no video file upload. */
      addVideo: function (body) { return send("POST", ROUTES.media, Object.assign({ kind: "video" }, body)).then(function (res) { if (res.ok && pim.wire && !fake()) pim.wire.loadMedia(true); return res; }); },
      /* per contract S v2.1: GET media/{id}/file/ -> {ok, blob}; the bytes only, never a URL. Nothing is stored or shown but a blob: URL made from it. */
      file: function (id) {
        return ready().then(function (useFake) {
          if (useFake) return window.NOPimFake.file(id);
          return H.fileGet(route("mediaFile", id));
        });
      },
      upload: function (form) {
        return ready().then(function (useFake) {
          if (useFake) return window.NOPimFake.call("UPLOAD", ROUTES.media, form);
          return H.upload(ROUTES.media, form).then(function (res) { if (res.ok && pim.wire) pim.wire.loadMedia(true); return res; });
        });
      },
      /* per contract S v2.2: a restricted marketing file goes to the resource's own route (multipart file + kind file|preview) and is never put in the media library. */
      uploadResourceFile: function (id, kind, file) {
        var form = new FormData();
        form.append("file", file); form.append("kind", kind);
        return ready().then(function (useFake) {
          if (useFake) return Promise.resolve({ ok: false, status: 0, code: "", message: "The development sample data cannot store a restricted file.", fields: {}, data: {} });
          return H.upload(item("marketing", id, "file"), form).then(function (res) { return res.ok && pim.wire ? pim.wire.read(item("marketing", id), "GET", res.data).then(function (d) { res.data = d; return res; }) : res; });
        });
      }
    },
    /* kind: "category" | "family" | "variant" | "group" */
    get: function (kind, id) { return send("GET", route(kind, id)); },
    create: function (kind, body) { return send("POST", route(PLURAL[kind]), body); },
    save: function (kind, id, body) { return send("PATCH", route(kind, id), body); },
    /* per contract S: POST {status: "<to>"} to {id}/status/; the answer is the record. */
    setStatus: function (kind, id, to) { return send("POST", route(kind + "Status", id), { status: to }); },
    /* CONTRACT: a copy of a variant as a new draft with a new slug; the answer is the new variant (route is per contract S, the body is empty). */
    duplicateVariant: function (id, body) { return send("POST", route("variantDuplicate", id), body || {}); },
    /* per contract S: a new draft variant under a family; body {name, slug, variant_label, packaging, sku}. sku must be an unlinked existing catalog code: the API's refusal is shown. */
    newVariantFromFamily: function (familyId, body) { return send("POST", route("familyNewVariant", familyId), body || {}); },
    /* per contract S v2: {target: "families", ids: [family ids], field: topic_ids | research_ids | ingredient_ids | faq_ids | resource_ids | certification_ids,
       values: [ids], add: true | false}. add=true creates the missing links (topic and research links as DRAFT rows that need review); add=false removes
       unpublished links and ARCHIVES published ones. The answer is {changed, skipped: [{id, reason}]}. */
    bulkAssign: function (ids, field, values, add) { return send("POST", route("bulkAssign"), { target: "families", ids: ids, field: field, values: values, add: add !== false }); },
    /* per contract S: who is signed in (the one call every HQ page makes first). */
    me: function () { return send("GET", "me/"); }
  };

  /* The official order URL (ruling PIC-ORDER-DOMAIN, Coach Ed, 2026-12-04): https, the one host below, and no ref= or cart=
     parameter (no referral links yet). The backend validates too and its refusal is shown as it comes; this is the light check
     on the page. The host is named here and nowhere else (the fake adapter reads ORDER_HOST from this file). "" is allowed. */
  var ORDER_HOST = "partner.mysante.com";
  /* Ruling SANTE-REF-PER-MEMBER (Coach Ed, 2026-12-04): each member has their own Santé referral code and the order button adds ref=<their code>,
     so this is the product's BASE address, with no ref at all. */
  var ORDER_HINT = "Use https://" + ORDER_HOST + "/p/storefront-<code in lower case>?country=PH (country=PH is allowed). If a product has no code, the global link https://" + ORDER_HOST + "/?country=PH is used. Leave out ref= and cart=: each member's own referral code is added automatically.";
  var REF_REFUSED = "Leave out ref=. Each member's own referral code is added automatically.";
  function checkOrderUrl(v) {
    var s = String(v || "").trim(), m;
    if (!s) return "";
    m = /^https:\/\/([^\s/?#:]+)(?::\d+)?([^\s]*)$/i.exec(s);
    if (!m) return "The order link must be a secure (https) address.";
    if (m[1].toLowerCase() !== ORDER_HOST) return "The order link must be on " + ORDER_HOST + ".";
    var query = (m[2].split("#")[0].split("?")[1] || "").split("&").map(function (p) { var k = p.split("=")[0], d; try { d = decodeURIComponent(k); } catch (e) { d = k; } return d.trim().toLowerCase(); });
    if (query.indexOf("ref") >= 0) return REF_REFUSED;
    if (query.indexOf("cart") >= 0) return "The product link may not carry a cart parameter.";
    return "";
  }
  /* The ruled order address of a catalog code ("" = the global link); the fake adapter uses this, so the host is named only here. */
  function orderUrl(code) { return "https://" + ORDER_HOST + (code ? "/p/storefront-" + String(code).toLowerCase() : "/") + "?country=PH"; }
  pim.api.orderUrl = orderUrl;
  pim.api.ORDER_HOST = ORDER_HOST; pim.api.ORDER_HINT = ORDER_HINT; pim.api.checkOrderUrl = checkOrderUrl;
  pim.isHttps = function (v) {
    var s = String(v || "").trim();
    if (!s) return true;
    return /^https:\/\/[^\s/?#]+[^\s]*$/i.test(s);
  };
})();
