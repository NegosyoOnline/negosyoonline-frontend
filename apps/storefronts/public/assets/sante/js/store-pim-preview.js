/* Preview Product Page of the Products (PIM) pages (ClickUp z8uq9mq1tg, PIM-C; spec 24 and 25): a read-only mock of the member product page,
   drawn from GET variants/{id}/preview/ (the member detail shape, contract section 2) of the CURRENT DRAFT. It is at /products/preview/#<variant id>
   and opens from the Preview button in the variant editor. It is staff only and has no public link: nothing here can be shared or opened by a member.
   Desktop or Phone: the phone view is a 390 px frame inside the page. The frame answers to its own width (container queries), not the window's.
   Every value is a text node or a property, never markup; long text is blocks [{type: p|h|list}]. The order button is a label that shows the
   address and goes nowhere. A section with nothing in it is not drawn, and neither is its tab.
   NOPim.screens.preview is {list(ctx), edit(ctx, id)}; NOPim.preview.render(data) -> element is exported for the tests.
   The Santé member look is approximated with classes (green primary, white cards) in pim.css; the dash files are not used. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, api = pim.api, el = F.el;
  var screens = pim.screens = pim.screens || {};

  var TILES = { qa: "Customer Q&A", guide: "Presentation Guide", research: "Research Library", marketing: "Marketing Resources", claims: "Claims & Guidelines" };
  var SCOPE_WORDS = { finished_product: "Finished product", ingredient: "Ingredient", nutrient: "Nutrient", plant_source: "Plant source", different_formulation: "Different formulation", general: "General topic" };
  var count = 0;

  function has(v) { return Array.isArray(v) ? v.length > 0 : !!v; }
  function text(tag, cls, t) { return el(tag, cls, t == null ? "" : String(t)); }
  /* long text: paragraphs, headings and lists, all as text nodes */
  function blocks(list, cls) {
    var box = el("div", "pv-blocks" + (cls ? " " + cls : ""));
    (Array.isArray(list) ? list : []).forEach(function (b) {
      if (!b) return;
      if (b.type === "h") box.appendChild(text("h4", "pv-h4", b.text));
      else if (b.type === "list") { var ul = el("ul", "pv-list"); (b.items || []).forEach(function (i) { ul.appendChild(text("li", "", i)); }); box.appendChild(ul); }
      else box.appendChild(text("p", "pv-p", b.text));
    });
    return box;
  }
  function glyph(token) { var g = text("span", "pv-ico pv-ico-" + String(token || "info").replace(/[^a-z-]/g, ""), String(token || "info").charAt(0).toUpperCase()); g.setAttribute("aria-hidden", "true"); return g; }
  function card(cls) { return el("section", "pv-card" + (cls ? " " + cls : "")); }
  function image(img, cls) {
    var box = el("div", "pv-img " + (cls || ""));
    /* CSP img-src is 'self' blob:, so an image is fetched through the API by its media id (contract S v2.2: every staff preview image carries id + key), never from img.url */
    if (img && img.id && pim.thumbs) { var tb = el("span", "pim-thumb pim-thumb-lg"); box.appendChild(tb); pim.thumbs.page.into(tb, { id: String(img.id), alt: img.alt }); }
    else { box.classList.add("pv-img-empty"); box.appendChild(text("span", "", img && img.alt ? img.alt : "No image yet")); }
    return box;
  }
  function fakeLink(words) { var s = text("span", "pv-fakelink", words); return s; }

  /* ---------------- hero ---------------- */
  function gallery(d) {
    var box = el("div", "pv-gallery"), stage = el("div", "pv-stage"), thumbs = el("div", "pv-thumbs"), list = Array.isArray(d.gallery) ? d.gallery : [], btns = [];
    function show(i) {
      stage.textContent = ""; stage.appendChild(image(list[i], "pv-main"));
      btns.forEach(function (b, k) { b.setAttribute("aria-pressed", String(k === i)); });
    }
    if (!list.length) { stage.appendChild(image(null, "pv-main")); box.appendChild(stage); return box; }
    list.forEach(function (g, i) {
      var b = el("button", "pv-thumb"); b.setAttribute("type", "button"); b.setAttribute("aria-label", "Show photo " + (i + 1) + (g.alt ? ": " + g.alt : ""));
      b.appendChild(image(g, "pv-thumb-img")); b.addEventListener("click", function () { show(i); });
      btns.push(b); thumbs.appendChild(b);
    });
    box.appendChild(stage); if (list.length > 1) box.appendChild(thumbs);
    show(0);
    return box;
  }
  function hero(d) {
    var root = el("div", "pv-hero"), info = el("div", "pv-info"), glance = el("aside", "pv-glance"), g = el("div", "pv-glance-body");
    info.appendChild(text("p", "pv-eyebrow", d.category && d.category.name));
    info.appendChild(text("h2", "pv-name", d.name));
    var sub = [d.packaging, d.variant_label].filter(Boolean).join(" · ");
    if (sub) info.appendChild(text("p", "pv-sub", sub));
    if (d.is_sample) info.appendChild(text("p", "pv-sample", "Development sample: not verified"));
    if (d.tagline) info.appendChild(text("p", "pv-tagline", d.tagline));
    if (d.short_description) info.appendChild(text("p", "pv-p", d.short_description));
    if (has(d.highlights)) { var ul = el("ul", "pv-checks"); d.highlights.forEach(function (h) { ul.appendChild(text("li", "", h)); }); info.appendChild(ul); }
    /* the order control: a label, never a link; it shows where it would go */
    var ord = d.order || {}, wrap = el("div", "pv-order");
    wrap.appendChild(text("p", "pv-order-btn" + (ord.enabled ? "" : " is-off"), ord.enabled ? "Order on Santé Official Website" : "Ordering link coming soon"));
    /* SANTE-REF-PER-MEMBER: the real button adds the member's own code; the preview shows the base address plus an example */
    wrap.appendChild(text("p", "pv-order-url", ord.url ? "Goes to: " + ord.url + (ord.url.indexOf("?") >= 0 ? "&" : "?") + "ref=EXAMPLE" : "No ordering link"));
    wrap.appendChild(text("p", "pv-order-note", "Not a link in this preview."));
    if (ord.url) wrap.appendChild(text("p", "pv-order-note", "Example: each member's own referral code is added here."));
    if (ord.note) wrap.appendChild(text("p", "pv-note", ord.note));
    info.appendChild(wrap);
    glance.appendChild(text("h3", "pv-glance-h", "Product at a Glance"));
    (Array.isArray(d.quick_facts) ? d.quick_facts : []).forEach(function (q) {
      var row = el("div", "pv-fact"); row.appendChild(glyph(q.icon)); row.appendChild(text("span", "pv-fact-l", q.label)); row.appendChild(text("span", "pv-fact-v", q.value)); g.appendChild(row);
    });
    if (!g.children.length) g.appendChild(text("p", "pv-note", "No facts yet."));
    glance.appendChild(g);
    root.appendChild(gallery(d)); root.appendChild(info); root.appendChild(glance);
    return root;
  }

  /* ---------------- sections ---------------- */
  function about(d) {
    var c = card("pv-about"), body = el("div", "pv-about-text");
    body.appendChild(text("h3", "pv-h3", "About the Product")); body.appendChild(blocks(d.about.blocks));
    c.appendChild(body); if (d.about.image) c.appendChild(image(d.about.image, "pv-about-img"));
    return c;
  }
  function health(d, full) {
    var c = card("pv-health"), grid = el("div", "pv-topics"), h = d.health;
    c.appendChild(text("h3", "pv-h3", "Health & Wellness Benefits"));
    c.appendChild(text("p", "pv-p", h.intro || "Explore the nutritional properties of this product and its relevance to different areas of health and wellness."));
    (h.topics || []).slice(0, full ? 99 : 6).forEach(function (t) {
      var tc = el("article", "pv-topic");
      tc.appendChild(glyph(t.icon)); var b = el("div", "pv-topic-body");
      b.appendChild(text("h4", "pv-h4", t.name));
      if (t.summary) b.appendChild(text("p", "pv-p", t.summary));
      if (t.reviewed === false) b.appendChild(text("p", "pv-draftflag", "Not reviewed yet"));
      b.appendChild(fakeLink("Learn More")); tc.appendChild(b); grid.appendChild(tc);
    });
    if (grid.children.length) c.appendChild(grid);
    if (!full && (h.topics || []).length > 6) c.appendChild(fakeLink("View All Health Topics"));
    return c;
  }
  function publication(p) {
    var c = el("article", "pv-pub");
    c.appendChild(text("h4", "pv-h4", p.title));
    var meta = [p.authors, p.journal, p.year].filter(Boolean).join(" · ");
    if (meta) c.appendChild(text("p", "pv-note", meta));
    var chips = el("div", "pv-chips");
    if (p.scope) chips.appendChild(text("span", "pv-chip", SCOPE_WORDS[p.scope] || p.scope));
    if (p.study_type) chips.appendChild(text("span", "pv-chip", String(p.study_type).replace(/_/g, " ")));
    if (chips.children.length) c.appendChild(chips);
    if (p.scope && p.scope !== "finished_product" && pim.libs && pim.libs.SCOPE_NOTE[p.scope]) c.appendChild(text("p", "pv-scope", pim.libs.SCOPE_NOTE[p.scope]));
    [["Summary", p.summary], ["Main findings", p.findings], ["Limitations", p.limitations]].forEach(function (x) {
      if (x[1]) { c.appendChild(text("p", "pv-lab", x[0])); c.appendChild(text("p", "pv-p", x[1])); }
    });
    if (p.product_relevance) {
      c.appendChild(text("p", "pv-lab", "What it means for this product"));
      c.appendChild(blocks(p.product_relevance.interpretation));
      if (p.product_relevance.limitations) c.appendChild(text("p", "pv-note", p.product_relevance.limitations));
    }
    return c;
  }
  function scienceHighlight(d) {
    var c = card("pv-science"); c.appendChild(text("h3", "pv-h3", "Science & Research Highlights"));
    c.appendChild(text("p", "pv-p", d.research.summary || "Explore published research, nutritional science and available evidence related to this product and its ingredients."));
    if (d.research.count) c.appendChild(text("p", "pv-note", d.research.count + (d.research.count === 1 ? " reviewed reference" : " reviewed references")));
    c.appendChild(fakeLink("View Research & References"));
    return c;
  }
  function distributor(d) {
    var c = card("pv-corner"), grid = el("div", "pv-tiles");
    c.appendChild(text("h3", "pv-h3", "Distributor's Corner"));
    c.appendChild(text("p", "pv-p", "Tools and resources to help you present, explain and promote this product with confidence."));
    d.distributor.tiles.forEach(function (t) { grid.appendChild(text("span", "pv-tile", TILES[t] || t)); });
    c.appendChild(grid);
    return c;
  }
  function related(d) {
    var c = card("pv-related"), row = el("div", "pv-rel-row");
    c.appendChild(text("h3", "pv-h3", "Related Products"));
    d.related.forEach(function (r) {
      var x = el("article", "pv-rel"); x.appendChild(image(r.image, "pv-rel-img"));
      var b = el("div", ""); b.appendChild(text("h4", "pv-h4", r.name)); b.appendChild(text("p", "pv-note", [r.packaging, r.variant_label].filter(Boolean).join(" · "))); b.appendChild(fakeLink("View Product"));
      x.appendChild(b); row.appendChild(x);
    });
    c.appendChild(row);
    return c;
  }
  function ingredients(d) {
    var i = d.ingredients, c = card("pv-ingredients"), n = i.nutrition;
    c.appendChild(text("h3", "pv-h3", "Ingredients & Nutrition"));
    (i.cards || []).forEach(function (k) {
      var x = el("article", "pv-sub-card"); x.appendChild(text("h4", "pv-h4", k.name)); if (k.role) x.appendChild(text("p", "pv-note", k.role)); if (k.short) x.appendChild(text("p", "pv-p", k.short));
      c.appendChild(x);
    });
    if (i.full_list) { c.appendChild(text("p", "pv-lab", "Complete ingredient list")); c.appendChild(text("p", "pv-p", i.full_list)); }
    if (n) {
      c.appendChild(text("p", "pv-lab", "Nutrition" + (n.serving_size ? ", per " + n.serving_size : "")));
      var ul = el("ul", "pv-list");
      (n.rows || []).forEach(function (r) { ul.appendChild(text("li", "", [r.label, [r.amount, r.unit].filter(Boolean).join(" "), r.dv ? r.dv + " DV" : ""].filter(Boolean).join(": "))); });
      c.appendChild(ul);
    }
    if (has(i.dietary)) c.appendChild(text("p", "pv-note", i.dietary.join(", ")));
    return c;
  }
  function usage(d) {
    var u = d.usage, c = card("pv-usage");
    c.appendChild(text("h3", "pv-h3", "How to Use"));
    (u.steps || []).forEach(function (s) { var x = el("article", "pv-step"); x.appendChild(text("span", "pv-step-n", s.n)); var b = el("div", ""); if (s.title) b.appendChild(text("h4", "pv-h4", s.title)); b.appendChild(text("p", "pv-p", s.text)); x.appendChild(b); c.appendChild(x); });
    if (u.recommended) { c.appendChild(text("p", "pv-lab", "Recommended use")); c.appendChild(text("p", "pv-p", u.recommended)); }
    if (u.storage) { c.appendChild(text("p", "pv-lab", "Storage")); c.appendChild(text("p", "pv-p", u.storage)); }
    if (has(u.precautions)) { c.appendChild(text("p", "pv-lab", "Precautions")); var ul = el("ul", "pv-list"); u.precautions.forEach(function (p) { ul.appendChild(text("li", "", p)); }); c.appendChild(ul); }
    return c;
  }
  function quality(d) {
    var c = card("pv-quality"); c.appendChild(text("h3", "pv-h3", "Product Quality")); c.appendChild(blocks(d.quality.blocks));
    (d.quality.certifications || []).forEach(function (x) { c.appendChild(text("p", "pv-note", [x.name, x.issuer, x.number].filter(Boolean).join(" · "))); });
    return c;
  }
  function science(d) {
    var c = card("pv-science-full"); c.appendChild(text("h3", "pv-h3", "Science & Research"));
    if (d.research.summary) c.appendChild(text("p", "pv-p", d.research.summary));
    (d.research.publications || []).forEach(function (p) { c.appendChild(publication(p)); });
    return c;
  }
  function faqs(d) {
    var c = card("pv-faqs"); c.appendChild(text("h3", "pv-h3", "FAQs"));
    d.faqs.forEach(function (f) { var x = el("article", "pv-sub-card"); x.appendChild(text("h4", "pv-h4", f.q)); x.appendChild(blocks(f.a_blocks)); c.appendChild(x); });
    return c;
  }

  /* the tabs and what each holds; a tab with nothing to show is not drawn */
  function sectionsOf(d) {
    var overview = [], out = [];
    if (d.about && has(d.about.blocks)) overview.push(about(d));
    if (d.health && (has(d.health.topics) || d.health.intro)) overview.push(health(d, false));
    var pair = [];
    if (d.research && (d.research.count || d.research.summary || has(d.research.publications))) pair.push(scienceHighlight(d));
    if (d.distributor && has(d.distributor.tiles)) pair.push(distributor(d));
    if (pair.length) { var row = el("div", "pv-pair"); pair.forEach(function (n) { row.appendChild(n); }); overview.push(row); }
    if (overview.length) out.push({ id: "overview", label: "Overview", nodes: overview });
    if (d.health && has(d.health.topics)) out.push({ id: "health", label: "Health & Wellness Benefits", nodes: [health(d, true)] });
    if (d.ingredients && (has(d.ingredients.cards) || d.ingredients.full_list || d.ingredients.nutrition)) out.push({ id: "ingredients", label: "Ingredients & Nutrition", nodes: [ingredients(d)] });
    if (d.usage && (has(d.usage.steps) || d.usage.recommended || d.usage.storage || has(d.usage.precautions))) out.push({ id: "usage", label: "How to Use", nodes: [usage(d)] });
    if (d.quality && (has(d.quality.blocks) || has(d.quality.certifications))) out.push({ id: "quality", label: "Product Quality", nodes: [quality(d)] });
    if (d.research && has(d.research.publications)) out.push({ id: "science", label: "Science & Research", nodes: [science(d)] });
    if (has(d.faqs)) out.push({ id: "faqs", label: "FAQs", nodes: [faqs(d)] });
    if (d.distributor && has(d.distributor.tiles)) out.push({ id: "distributor", label: "Distributor's Corner", nodes: [distributor(d)] });
    return out;
  }

  /* The whole member page as a mock. */
  function render(d) {
    var root = el("div", "pv"), crumbs = el("ol", "pv-crumbs"), nav = el("nav", "pv-crumb-nav"), secs = sectionsOf(d), name;
    count += 1; name = "pv-tabs-" + count;
    ["Products", d.category && d.category.name, d.name].forEach(function (c) { if (c) crumbs.appendChild(text("li", "", c)); });
    nav.setAttribute("aria-label", "Breadcrumb"); nav.appendChild(crumbs);
    root.appendChild(nav); root.appendChild(hero(d));
    if (secs.length) {
      var panels = {}, t = kit.tabs({ tabs: secs, label: "Product information", name: name, onSelect: function (id) { Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== id; }); } });
      t.list.classList.add("pv-tabs");
      root.appendChild(t.list);
      secs.forEach(function (s) {
        var p = el("div", "pv-panel"); p.setAttribute("role", "tabpanel"); p.setAttribute("id", t.panelId(s.id)); p.setAttribute("aria-labelledby", t.tabId(s.id));
        s.nodes.forEach(function (n) { p.appendChild(n); }); panels[s.id] = p; root.appendChild(p);
      });
      t.select(secs[0].id);
    } else root.appendChild(text("p", "pv-note", "This product has no content to show yet."));
    if (has(d.related)) root.appendChild(related(d));
    return root;
  }

  /* ---------------- the screen ---------------- */
  screens.preview = {
    list: function (ctx) {
      var v = el("div", "view"), h = el("h1", "", "Preview Product Page");
      v.appendChild(h); v.appendChild(el("p", "dash-copy", "Open a product and choose Preview to see its draft as members would."));
      var a = el("a", "no-btn no-btn-primary", "Go to products"); a.setAttribute("href", "/dashboard/command-center/product-information/"); v.appendChild(a); ctx.mount.appendChild(v);
    },
    edit: function (ctx, id) {
      var mount = ctx.mount, view = el("div", "view pim-preview"), bk = el("p"), a = el("a", "back"), body = el("div", "");
      a.setAttribute("href", "/dashboard/command-center/product-information/#" + id); a.appendChild(document.createTextNode("Back to the product editor")); bk.appendChild(a);
      var head = el("div", "head-row pim-head"), tb = el("div", ""), h1 = el("h1", "pim-title", "Preview Product Page"), sub = el("p", "view-sub", "Loading…"), acts = el("div", "pim-head-acts");
      var banner = el("p", "pv-banner"); banner.setAttribute("role", "note");
      banner.appendChild(text("strong", "", "Preview, not public, draft content."));
      banner.appendChild(document.createTextNode(" This is the current draft as a member would see it once published. Members cannot see it and it has no public link."));
      var desk = el("button", "no-btn no-btn-primary pim-mini", "Desktop"), phone = el("button", "no-btn no-btn-ghost pim-mini", "Phone"), group = el("div", "pv-modes");
      group.setAttribute("role", "group"); group.setAttribute("aria-label", "Preview size");
      [desk, phone].forEach(function (b) { b.setAttribute("type", "button"); group.appendChild(b); });
      var frame = el("div", "pv-frame pv-frame-desktop");
      function mode(m) {
        var ph = m === "phone";
        frame.setAttribute("class", "pv-frame " + (ph ? "pv-frame-phone" : "pv-frame-desktop"));
        desk.setAttribute("aria-pressed", String(!ph)); phone.setAttribute("aria-pressed", String(ph));
        desk.setAttribute("class", "no-btn pim-mini " + (ph ? "no-btn-ghost" : "no-btn-primary")); phone.setAttribute("class", "no-btn pim-mini " + (ph ? "no-btn-primary" : "no-btn-ghost"));
        kit.announce(ph ? "Phone view, 390 pixels wide" : "Desktop view");
      }
      desk.addEventListener("click", function () { mode("desktop"); }); phone.addEventListener("click", function () { mode("phone"); });
      tb.appendChild(h1); tb.appendChild(sub); head.appendChild(tb); acts.appendChild(group); head.appendChild(acts);
      view.appendChild(bk); view.appendChild(head); view.appendChild(banner); view.appendChild(body); mount.appendChild(view);
      mode("desktop");
      function go() {
        body.textContent = ""; body.appendChild(el("p", "dash-copy", "Loading the preview…"));
        api.preview(id).then(function (res) {
          body.textContent = "";
          if (!res.ok) {
            if (F.left(res)) return;
            var box = el("div", "fin-row"), b = el("button", "no-btn no-btn-ghost", "Try again");
            b.setAttribute("type", "button"); b.addEventListener("click", go);
            sub.textContent = "";
            box.appendChild(el("p", "field-err", res.status === 404 ? "That product does not exist." : (res.message || "The preview could not be loaded."))); box.appendChild(b); body.appendChild(box); return;
          }
          sub.textContent = res.data.name || "";
          frame.textContent = ""; frame.appendChild(render(res.data)); body.appendChild(frame);
        });
      }
      go();
    }
  };
  pim.preview = { render: render, blocks: blocks, sectionsOf: sectionsOf };
})();
