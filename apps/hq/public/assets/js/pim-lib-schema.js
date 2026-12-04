/* The field schema of the PIM libraries and of the product links (ClickUp z8uq9mq1td, PIM-B; spec sections 13, 14, 15, 16, 22, 23, 25).
   The same field definitions as pim-fields.js (type text | textarea | url | date | number | bool | select | slug | media | blocks | repeat |
   relation | relationOne), so pim-controls.js draws every one. Nothing here talks to the backend: pim-api.js owns the routes.
   Library: {key (the NOPim.api.ROUTES name), title, one, path, sub, groups: [{title, intro, keys, kinds}], fields, columns, status (editorial
   workflow), order (sort_order), filters}. Long text is the blocks format, never HTML. Every address field is https only. */
(function () {
  var pim = window.NOPim = window.NOPim || {};

  function t(key, label, extra) { return Object.assign({ key: key, label: label, type: "text" }, extra || {}); }
  function choice(first, pairs) { return [["", first]].concat(pairs); }

  /* spec 14.1 and 14.3 */
  var STUDY_TYPES = [["systematic_review", "Systematic review"], ["meta_analysis", "Meta-analysis"], ["randomized_controlled_trial", "Randomized controlled trial"], ["human_clinical", "Other human clinical"],
    ["observational", "Observational"], ["animal", "Animal"], ["laboratory", "Laboratory"], ["narrative_review", "Narrative review"], ["other", "Other"]];
  var EVIDENCE_SCOPES = [["finished_product", "Finished product"], ["ingredient", "Ingredient"], ["nutrient", "Nutrient"], ["plant_source", "Plant source"],
    ["different_formulation", "Different formulation"], ["general", "General topic"]];
  var SCOPE_NOTE = {
    finished_product: "This research studied the finished product.",
    ingredient: "This research studied an ingredient. It is not clinical proof for the finished product.",
    nutrient: "This research studied a nutrient. It is not clinical proof for the finished product.",
    plant_source: "This research studied the plant source. It is not clinical proof for the finished product.",
    different_formulation: "This research studied a different formulation. It is not interchangeable with this product.",
    general: "This research is about a general topic, not this product."
  };
  /* spec 15 */
  var FAQ_CATEGORIES = [["general", "General"], ["ingredients", "Ingredients"], ["usage", "Usage"], ["health", "Health and Wellness"], ["safety", "Safety and Precautions"], ["ordering", "Ordering"], ["membership", "Membership"]];
  /* spec 10.1 */
  var TOPIC_GROUPS = [["immune", "Immune"], ["antioxidant", "Antioxidant"], ["kidney", "Kidney"], ["blood_sugar", "Blood Sugar"], ["cardiovascular", "Cardiovascular"], ["gut", "Gut & Digestive"],
    ["liver", "Liver"], ["inflammation", "Inflammation and Oxidative Stress"], ["energy", "Energy and Nutrition"], ["weight", "Weight Management"], ["skin", "Skin"], ["bone", "Bone"]];
  /* spec 16.4 */
  var MARKETING_TYPES = [["image", "Image"], ["lifestyle", "Lifestyle photo"], ["social", "Social creative"], ["brochure", "Brochure"], ["video", "Video"], ["presentation", "Presentation"],
    ["pdf", "PDF"], ["caption", "Approved caption"], ["info_sheet", "Information sheet"]];
  var DIST_KINDS = [["qa", "Customer Q&A"], ["guide", "Presentation guide"], ["claims", "Claims & guidelines"]];
  /* spec 13: a certification is product-specific, or the company's or a facility's; never assumed for every product */
  var CERT_APPLIES = [["product", "A specific product"], ["facility", "A facility"], ["company", "The company"]];
  var MEDIA_KINDS = [["image", "Image"], ["video", "Video"], ["document", "Document"]];

  var text = function (key, label, max, extra) { return t(key, label, Object.assign({ max: max }, extra || {})); };
  var lines = function (key, label, itemLabel, max) { return t(key, label, { type: "repeat", itemLabel: itemLabel, max: max || 12, item: [t("text", itemLabel, { type: "textarea", required: true, max: 400 })] }); };
  var precautions = function (label) { return t("precautions", label, { type: "repeat", itemLabel: "Precaution", max: 10, item: [t("text", "Precaution", { type: "textarea", required: true, max: 400 })] }); };
  var order = function () { return t("sort_order", "Display order", { type: "number", help: "Smaller numbers come first. Use Move up and Move down on the list to reorder." }); };
  var slug = function () { return t("slug", "Slug", { type: "slug", required: true, max: 80, help: "Lower case letters, numbers and hyphens." }); };

  var LIBS = [
    { key: "ingredients", title: "Ingredients", one: "ingredient", path: "ingredients", status: true, order: true,
      sub: "Written once, reused by every product that contains it. Only verified ingredients, never an assumption.",
      groups: [
        { title: "Ingredient", keys: ["name", "slug", "image", "short_description", "description", "role"] },
        { title: "Precautions", keys: ["precautions"] },
        { title: "Publishing", keys: ["sort_order"] }
      ],
      fields: [text("name", "Name", 120, { required: true }), slug(), t("image", "Image", { type: "media" }), t("short_description", "Short description", { type: "textarea", max: 300 }),
        t("description", "Detailed description", { type: "blocks", help: "Long text as paragraphs, headings and lists. Plain text only." }),
        text("role", "Verified role in the product", 200, { help: "Only what is verified from official sources." }),
        precautions("Precautions"), order()],
      columns: ["name", "slug", "status", "order"],
      filters: [{ key: "family", label: "Family", load: "families" }] },
    { key: "topics", title: "Health & Wellness topics", one: "topic", path: "topics", status: true, order: true,
      sub: "A topic holds general education only. What it means for one product is written on that product's own link.",
      groups: [
        { title: "Topic", keys: ["name", "slug", "icon", "image", "short_description"] },
        { title: "General education", keys: ["intro", "why_it_matters"] },
        { title: "Concepts, references and related topics", keys: ["nutritional_concepts", "reference_ids", "precautions", "related_topic_ids"] },
        { title: "Publishing", keys: ["sort_order"] }
      ],
      fields: [text("name", "Topic name", 120, { required: true }), slug(),
        t("icon", "Icon", { type: "select", options: "icons" }), t("image", "Image", { type: "media" }),
        t("short_description", "Short description", { type: "textarea", max: 300, help: "Simple educational wording. It must not imply that a product diagnoses, treats, cures or prevents anything." }),
        t("intro", "General introduction", { type: "textarea", max: 5000, help: "Simple language. Plain text." }), t("why_it_matters", "Why it matters", { type: "textarea", max: 5000 }),
        t("nutritional_concepts", "Nutritional concepts", { type: "repeat", itemLabel: "Concept", max: 30, item: [text("name", "Concept", 120, { required: true }), t("note", "Note", { type: "textarea", max: 500 })] }),
        t("reference_ids", "General references", { type: "relation", kind: "research", help: "Changing these sends the linked studies back to draft." }), precautions("General precautions"),
        t("related_topic_ids", "Related topics", { type: "relation", kind: "topics" }), order()],
      columns: ["name", "status", "order"], filters: [{ key: "family", label: "Family", load: "families" }] },
    { key: "research", title: "Science & Research", one: "study", path: "research", status: true, order: true,
      sub: "Each study is written once. Which product it is linked to, and what it means for that product, is kept on the link, apart from the summary here.",
      groups: [
        { title: "Evidence scope", intro: "What was actually studied. Ingredient research is not clinical proof of the finished product.", keys: ["evidence_scope", "subject", "population", "formulation_studied"], scope: true },
        { title: "Publication", keys: ["title", "authors", "published_on", "journal", "study_type", "doi", "doi_url", "pubmed_id", "pubmed_url", "url", "document"] },
        { title: "Study summary", intro: "About the study itself. A product's own interpretation is not written here.", keys: ["summary", "findings", "limitations"] },
        { title: "Links in the library", keys: ["ingredient_ids", "topic_ids", "last_reviewed", "sort_order"] }
      ],
      fields: [t("evidence_scope", "Evidence scope", { type: "select", required: true, options: choice("Choose the scope", EVIDENCE_SCOPES) }),
        text("subject", "Subject studied", 200), text("population", "Population or sample", 300), text("formulation_studied", "Ingredient or formulation studied", 200),
        text("title", "Title", 300, { required: true }), text("authors", "Authors", 300), t("published_on", "Publication date", { type: "date" }), text("journal", "Journal", 200),
        t("study_type", "Study type", { type: "select", required: true, options: choice("Choose the type", STUDY_TYPES) }),
        text("doi", "DOI", 120, { help: "The identifier only, for example 10.1000/xyz123." }),
        t("doi_url", "DOI address", { type: "url", ro: true, help: "Made from the DOI." }),
        text("pubmed_id", "PubMed ID", 20), t("pubmed_url", "PubMed address", { type: "url", ro: true, help: "Made from the PubMed ID." }), t("url", "Original study address", { type: "url", max: 400 }),
        t("document", "Authorized document", { type: "media", mediaKind: "document", help: "Only a document the library is authorized to hold." }),
        t("summary", "Plain-language summary", { type: "textarea", max: 5000 }), t("findings", "Main findings", { type: "textarea", max: 5000 }), t("limitations", "Limitations", { type: "textarea", max: 5000 }),
        t("ingredient_ids", "Linked ingredients", { type: "relation", kind: "ingredients" }), t("topic_ids", "Linked topics", { type: "relation", kind: "topics" }),
        t("last_reviewed", "Last reviewed", { type: "date", ro: true, help: "Set when a reviewer approves the study." }), order()],
      columns: ["title", "scope", "study_type", "year", "status", "order"],
      filters: [{ key: "scope", label: "Evidence scope", choices: [["", "All scopes"]].concat(EVIDENCE_SCOPES) }, { key: "study_type", label: "Study type", choices: [["", "All types"]].concat(STUDY_TYPES) },
        { key: "topic", label: "Topic", load: "topics" }, { key: "ingredient", label: "Ingredient", load: "ingredients" }, { key: "year", label: "Year", load: "years" }, { key: "family", label: "Family", load: "families" }] },
    { key: "faqs", title: "FAQs", one: "FAQ", path: "faqs", status: true, order: true,
      sub: "A question and its approved answer, assigned to the products it applies to.",
      groups: [
        { title: "Question", keys: ["question", "answer", "category"] },
        { title: "Product and order", keys: ["family_id", "sort_order"] }
      ],
      fields: [text("question", "Question", 240, { required: true }), t("answer", "Answer", { type: "blocks", help: "Long text as paragraphs, headings and lists. Plain text only." }),
        t("category", "Category", { type: "select", options: choice("No category", FAQ_CATEGORIES) }),
        t("family_id", "Product family", { type: "relationOne", kind: "families", required: true, help: "The family this question and answer belong to. To show it on more families, use Assign to products." }), order()],
      columns: ["question", "category", "status", "order"],
      filters: [{ key: "category", label: "Category", choices: [["", "All categories"]].concat(FAQ_CATEGORIES) }] },
    { key: "distributor", title: "Distributor education", one: "item", path: "distributor", status: true, order: true,
      sub: "Customer Q&A, presentation guides and claims & guidelines for distributors. Internal notes are never shown to customers.",
      groups: [
        { title: "Item", keys: ["kind", "family_id"] },
        { title: "Customer Q&A", keys: ["question", "response", "explanation", "topic", "source", "internal_notes"], kinds: ["qa"] },
        { title: "Presentation guide", keys: ["title", "blocks"], kinds: ["guide"] },
        { title: "Claims & guidelines", keys: ["approved", "recommended", "needs_context", "avoid", "disclaimers"], kinds: ["claims"] },
        { title: "Order", keys: ["sort_order"] }
      ],
      fields: [t("kind", "Kind", { type: "select", required: true, options: choice("Choose the kind", DIST_KINDS), help: "The kind cannot be changed after the item is created." }),
        t("family_id", "Product family", { type: "relationOne", kind: "families", required: true }), text("title", "Guide title", 200),
        text("question", "Customer question", 500, { required: true }), t("response", "Approved response", { type: "textarea", required: true, max: 3000, help: "The wording a distributor may use with a customer." }),
        t("explanation", "Explanation for the distributor", { type: "textarea", max: 3000 }), text("topic", "Related topic", 120), text("source", "Source", 300),
        t("internal_notes", "Internal notes", { type: "textarea", max: 3000, help: "Never shown to customers." }),
        t("blocks", "Guide text", { type: "blocks" }),
        lines("approved", "Approved claims", "Claim"), lines("recommended", "Recommended communication", "Statement"), lines("needs_context", "Statements that need context", "Statement"),
        lines("avoid", "Claims to avoid", "Claim"), lines("disclaimers", "Medical disclaimers", "Disclaimer"), order()],
      columns: ["title", "kind", "status", "order"], filters: [{ key: "kind", label: "Kind", choices: [["", "All kinds"]].concat(DIST_KINDS) }] },
    { key: "marketing", title: "Marketing resources", one: "resource", path: "marketing", status: true, order: true,
      sub: "Files from the media library that distributors may use. The file itself is chosen from the media library.",
      groups: [
        { title: "Resource", keys: ["title", "type", "member_visible", "file", "thumb", "description", "copy_text", "family_ids"] },
        { title: "Order", keys: ["sort_order"] }
      ],
      fields: [text("title", "Title", 160, { required: true }), t("type", "Type", { type: "select", options: choice("Choose the type", MARKETING_TYPES) }),
        t("member_visible", "Visible to members", { type: "bool", checkLabel: "Members can see this resource (a public file). Leave off for a distributor-only file and upload it as a restricted file below." }),
        t("file", "Media library file", { type: "media", help: "A public file from the media library. A distributor-only file is uploaded as a restricted file after the resource is saved." }), t("thumb", "Thumbnail", { type: "media" }), t("description", "Description", { type: "textarea", max: 400 }),
        t("copy_text", "Approved caption to copy", { type: "textarea", max: 5000 }), t("family_ids", "Product families", { type: "relation", kind: "families" }), order()],
      columns: ["title", "type", "status", "order"],
      filters: [{ key: "type", label: "Type", choices: [["", "All types"]].concat(MARKETING_TYPES) }, { key: "family", label: "Family", load: "families" }] },
    { key: "certifications", title: "Certifications", one: "certification", path: "certifications", status: true, order: true,
      sub: "A certification applies only where it is assigned. Say whether it is for a product, a facility or the company.",
      groups: [
        { title: "Certification", keys: ["name", "logo", "issuer", "certificate_number", "applies_to", "family_ids"] },
        { title: "Dates and proof", keys: ["issued_on", "expires_on", "verify_url", "document"] },
        { title: "Order", keys: ["sort_order"] }
      ],
      fields: [text("name", "Name", 160, { required: true }), t("logo", "Logo", { type: "media" }), text("issuer", "Issuer", 160), text("certificate_number", "Certificate number", 80),
        t("applies_to", "Applies to", { type: "select", required: true, options: choice("Choose one", CERT_APPLIES) }), t("family_ids", "Product families", { type: "relation", kind: "families", help: "The families this certification applies to." }),
        t("issued_on", "Issue date", { type: "date" }), t("expires_on", "Expiry date", { type: "date" }), t("verify_url", "Verification address", { type: "url", max: 400 }),
        t("document", "Supporting document", { type: "media", mediaKind: "document" }), order()],
      columns: ["name", "issuer", "applies", "status", "order"],
      filters: [{ key: "scope", label: "Applies to", choices: [["", "All"]].concat(CERT_APPLIES) }, { key: "family", label: "Family", load: "families" }] }
  ];

  /* The section 22 product-topic link and the section 23 product-research link: the product's own reviewed words, apart from the library record. */
  var LINKS = {
    productTopics: { key: "productTopics", one: "topic link", libKey: "topics", ref: "topic", refLabel: "Topic",
      fields: [t("relevance", "Product-specific relevance", { type: "textarea", required: true, max: 300, help: "What this topic means for this product only, in 300 characters or fewer. Reviewed before it is published." }),
        t("ingredient_ids", "Ingredients", { type: "relation", kind: "ingredients" }),
        t("nutrients", "Nutrients", { type: "repeat", itemLabel: "Nutrient", max: 12, item: [text("name", "Nutrient", 80, { required: true }), text("note", "Note", 200)] }),
        t("research_says", "What the research says", { type: "repeat", itemLabel: "Statement", max: 10, summaryKey: "text",
          item: [t("text", "Statement", { type: "textarea", required: true, max: 400 }), t("scope", "What was studied", { type: "select", required: true, options: choice("Choose the scope", EVIDENCE_SCOPES) })] }),
        t("reference_ids", "References", { type: "relation", kind: "research" }),
        t("evidence_types", "Evidence types", { type: "multi", options: STUDY_TYPES, help: "The kinds of evidence behind this link." }),
        t("limitations", "Evidence limitations", { type: "textarea", max: 800 }),
        t("establishes_product_benefit", "Establishes a benefit of the finished product", { type: "bool", checkLabel: "This evidence establishes a benefit for the finished product" }),
        t("practical", "Practical wellness education", { type: "blocks", help: "General education only. No individual medical advice or treatment." }),
        t("approved_responses", "Approved responses", { type: "repeat", itemLabel: "Response", max: 10, summaryKey: "question",
          item: [text("question", "Customer question", 240, { required: true }), t("response", "Approved response", { type: "textarea", required: true, max: 600 })] }),
        t("claims_to_avoid", "Claims to avoid", { type: "repeat", itemLabel: "Claim", max: 10, item: [t("text", "Claim to avoid", { type: "textarea", required: true, max: 400 })] }),
        precautions("Product precautions"),
        t("featured", "Featured", { type: "bool" }), order()] },
    productResearch: { key: "productResearch", one: "research link", libKey: "research", ref: "research", refLabel: "Study",
      fields: [t("interpretation", "Relevance to this product", { type: "blocks", help: "This product's own reviewed interpretation. It is kept apart from the study summary." }),
        t("evidence_scope", "Evidence scope for this product", { type: "select", required: true, options: choice("Choose the scope", EVIDENCE_SCOPES) }),
        t("limitations", "Limitations for this product", { type: "textarea", max: 800 }),
        t("featured", "Featured", { type: "bool" }), order()] }
  };

  /* BE-2 keeps no "show" switch on the rows of a library or link (nutrients, concepts, responses ...): a row is there or it is removed */
  LIBS.concat(Object.keys(LINKS).map(function (k) { return LINKS[k]; })).forEach(function (l) { l.fields.forEach(function (f) { if (f.type === "repeat") f.noEnable = true; }); });

  var BY_KEY = {};
  LIBS.forEach(function (l) {
    l.byKey = {}; l.fields.forEach(function (f) { l.byKey[f.key] = f; });
    BY_KEY[l.key] = l;
  });
  Object.keys(LINKS).forEach(function (k) { LINKS[k].byKey = {}; LINKS[k].fields.forEach(function (f) { LINKS[k].byKey[f.key] = f; }); });

  /* The address keys of a library or link: every one is checked as https only by its control. */
  function urlKeys(lib) { return lib.fields.filter(function (f) { return f.type === "url"; }).map(function (f) { return f.key; }); }

  pim.libs = { LIBS: LIBS, BY_KEY: BY_KEY, LINKS: LINKS, STUDY_TYPES: STUDY_TYPES, EVIDENCE_SCOPES: EVIDENCE_SCOPES, SCOPE_NOTE: SCOPE_NOTE, FAQ_CATEGORIES: FAQ_CATEGORIES,
    TOPIC_GROUPS: TOPIC_GROUPS, MARKETING_TYPES: MARKETING_TYPES, DIST_KINDS: DIST_KINDS, CERT_APPLIES: CERT_APPLIES, MEDIA_KINDS: MEDIA_KINDS, urlKeys: urlKeys,
    wordsOf: function (list, v) { var m = list.filter(function (p) { return p[0] === v; })[0]; return m ? m[1] : ""; } };
})();
