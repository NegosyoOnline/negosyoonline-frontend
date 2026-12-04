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
     - statuses: draft, pending_review, approved, published, archived; back to draft from the three before published/archived;
     - every list takes q= for search; any HQ staff user may draft, review and publish (ONE-STAFF): no reviewer role.
   Every call resolves {ok, status, code, message, fields, data} exactly as NOHq.call does.

   The fake-data adapter (pim-fake.js) is a development aid. It is used only when the page config says
   pimFake (HQ_PIM_FAKE=1 on a build that is not production, see src/lib/hq-env.mjs); a production build answers
   "Page not found" for that file. This file loads it by itself, so a page only waits for NOPim.api.ready(). */
(function () {
  var H = window.NOHq;
  var pim = window.NOPim = window.NOPim || {};

  /* CONTRACT: every path below is a guess. {id} is replaced by the record's id. */
  var ROUTES = {
    categories: "pim/categories/",
    category: "pim/categories/{id}/",
    families: "pim/families/",
    family: "pim/families/{id}/",
    familyStatus: "pim/families/{id}/status/",
    familyNewVariant: "pim/families/{id}/new-variant/",
    variants: "pim/variants/",
    variant: "pim/variants/{id}/",
    variantStatus: "pim/variants/{id}/status/",
    variantDuplicate: "pim/variants/{id}/duplicate/",
    bulkAssign: "pim/bulk-assign/",
    /* the shared libraries a picker searches (rows with ids); PIM-B edits them */
    ingredients: "pim/ingredients/",
    topics: "pim/topics/",
    research: "pim/research/",
    faqs: "pim/faqs/",
    distributor: "pim/distributor-items/",
    marketing: "pim/marketing-resources/",
    certifications: "pim/certifications/",
    media: "pim/media/"
  };
  /* The picker kinds a relationship field may name. "variants", "families" and "categories" read the product lists. */
  var LIBRARIES = ["ingredients", "topics", "research", "faqs", "distributor", "marketing", "certifications", "media", "variants", "families", "categories"];

  /* CONTRACT: the five editorial statuses, and what each may go to. The backend decides; this only draws the buttons. */
  var STATUS = ["draft", "pending_review", "approved", "published", "archived"];
  var STATUS_WORDS = { draft: "Draft", pending_review: "Pending review", approved: "Approved", published: "Published", archived: "Archived" };
  var STATUS_CHIP = { draft: "chip-neutral", pending_review: "chip-warn", approved: "chip-info", published: "chip-ok", archived: "chip-neutral" };
  var NEXT = { draft: ["pending_review"], pending_review: ["approved", "draft"], approved: ["published", "draft"], published: ["archived", "draft"], archived: ["draft"] };
  /* CONTRACT: the explicit "hidden" marker in a variant's overrides map. */
  var HIDDEN = { "$hidden": true };
  /* The fixed icon tokens of the member contract. */
  var ICONS = ["leaf", "sparkle", "cup", "heart", "info", "shield", "drop", "kidney", "pulse", "gut", "microscope", "chat", "board", "image", "shield-check"];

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

  function send(method, path, body) {
    return ready().then(function (useFake) {
      return useFake ? window.NOPimFake.call(method, path, body) : H.call(method, path, body);
    });
  }

  /* CONTRACT: lists answer {rows: [...], next: cursor|null}. */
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
     CONTRACT: the variant answer has `overrides` (the map) and `fields` {key: {value, source}}. `inherited` {key: value}
     (the family's own value for every inheritable key) is read when present; otherwise the family's value is the
     value of a field whose source is "family". */
  function inheritedOf(variant, key) {
    var inh = variant && variant.inherited;
    if (inh && Object.prototype.hasOwnProperty.call(inh, key)) return { known: true, value: inh[key] };
    var f = variant && variant.fields && variant.fields[key];
    if (f && f.source === "family") return { known: true, value: f.value };
    return { known: false, value: undefined };
  }

  var PLURAL = { category: "categories", family: "families", variant: "variants" };

  pim.api = {
    ROUTES: ROUTES, STATUS: STATUS, STATUS_WORDS: STATUS_WORDS, STATUS_CHIP: STATUS_CHIP, NEXT: NEXT, HIDDEN: HIDDEN, ICONS: ICONS, LIBRARIES: LIBRARIES,
    route: route, query: query, isHidden: isHidden, inheritedOf: inheritedOf, ready: ready, usingFake: fake,

    list: list,
    search: search,
    /* kind: "category" | "family" | "variant" */
    get: function (kind, id) { return send("GET", route(kind, id)); },
    create: function (kind, body) { return send("POST", route(PLURAL[kind]), body); },
    save: function (kind, id, body) { return send("PATCH", route(kind, id), body); },
    /* CONTRACT: POST {status: "<to>"}; the answer is the record. */
    setStatus: function (kind, id, to) { return send("POST", route(kind + "Status", id), { status: to }); },
    /* CONTRACT: a copy of a variant as a new draft with a new slug; the answer is the new variant. */
    duplicateVariant: function (id) { return send("POST", route("variantDuplicate", id), {}); },
    /* CONTRACT: a new draft variant under a family that inherits every field; body {name, slug, variant_label, packaging, sku}. */
    newVariantFromFamily: function (familyId, body) { return send("POST", route("familyNewVariant", familyId), body || {}); },
    /* CONTRACT: add shared items to many records at once: {target: "family"|"variant", ids: [..], field: "<key>", add: [ids]}. */
    bulkAssign: function (target, ids, field, add) { return send("POST", route("bulkAssign"), { target: target, ids: ids, field: field, add: add }); },
    /* CONTRACT: who is signed in (the one call every HQ page makes first). */
    me: function () { return send("GET", "me/"); }
  };

  /* The official order URL (ruling PIC-ORDER-DOMAIN, Coach Ed, 2026-12-04): https, the one host below, and no ref= or cart=
     parameter (no referral links yet). The backend validates too and its refusal is shown as it comes; this is the light check
     on the page. The host is named here and nowhere else (the fake adapter reads ORDER_HOST from this file). "" is allowed. */
  var ORDER_HOST = "partner.mysante.com";
  var ORDER_HINT = "Use https://" + ORDER_HOST + "/p/storefront-<code in lower case>?country=PH. If a product has no code, the global link https://" + ORDER_HOST + "/?country=PH is used. No ref= or cart= parameters.";
  function checkOrderUrl(v) {
    var s = String(v || "").trim(), m;
    if (!s) return "";
    m = /^https:\/\/([^\s/?#:]+)(?::\d+)?([^\s]*)$/i.exec(s);
    if (!m) return "The order link must be a secure (https) address.";
    if (m[1].toLowerCase() !== ORDER_HOST) return "The order link must be on " + ORDER_HOST + ".";
    if (/[?&](ref|cart)=/i.test(m[2])) return "The order link may not carry a ref or cart parameter.";
    return "";
  }
  pim.api.ORDER_HOST = ORDER_HOST; pim.api.ORDER_HINT = ORDER_HINT; pim.api.checkOrderUrl = checkOrderUrl;
  pim.isHttps = function (v) {
    var s = String(v || "").trim();
    if (!s) return true;
    return /^https:\/\/[^\s/?#]+[^\s]*$/i.test(s);
  };
})();
