/* The field schema of the Products (PIM) editor (ClickUp z8uq9mq1ta, PIM-A; spec sections 19, 21, 22): which fields a
   family and a variant have, in which of the 12 tabs, of which type, and whether a variant inherits them from its family.
   One list drives both editors, so a field added here appears in both. Names follow the member read contract.
   Field: {key, label, tab, type, where, inherit, ...}
     where:   "both" (a family and a variant have it), "family" or "variant" (only that record has it)
     inherit: a variant takes the family's value unless it overrides or hides it (spec 19.3); only for where "both"
     type:    text | textarea | url | number | bool | select | slug | media | blocks | repeat | relation | relationOne | multi | date
   repeat fields have item: [field, ...] (the shape of one row) and max; relation fields have kind (a NOPim.api picker kind). */
(function () {
  var pim = window.NOPim = window.NOPim || {};

  var TABS = [
    { id: "basic", label: "Basic Information" },
    { id: "media", label: "Product Media" },
    { id: "overview", label: "Overview & Highlights" },
    { id: "health", label: "Health & Wellness" },
    { id: "ingredients", label: "Ingredients & Nutrition" },
    { id: "usage", label: "Usage & Precautions" },
    { id: "quality", label: "Quality & Certifications" },
    { id: "research", label: "Science & Research" },
    { id: "faqs", label: "FAQs" },
    { id: "distributor", label: "Distributor's Corner" },
    { id: "related", label: "Related Products" },
    { id: "publishing", label: "Publishing & SEO" }
  ];

  function t(key, label, tab, extra) { return Object.assign({ key: key, label: label, tab: tab, type: "text", where: "both", inherit: false }, extra || {}); }
  function inh(key, label, tab, type, extra) { return t(key, label, tab, Object.assign({ type: type, inherit: true }, extra || {})); }

  var FIELDS = [
    /* 1. Basic Information (21.1) */
    t("name", "Name", "basic", { required: true, max: 120 }),
    t("slug", "Slug", "basic", { type: "slug", required: true, max: 80, help: "Lower case letters, numbers and hyphens. It is the product's address, so keep it stable." }),
    t("category_id", "Category", "basic", { type: "relationOne", kind: "categories", where: "family", required: true }),
    t("family_id", "Family", "basic", { type: "relationOne", kind: "families", where: "variant", required: true, help: "The family this packaging belongs to. Different formulations are separate families." }),
    t("variant_label", "Variant name", "basic", { where: "variant", max: 80, help: "For example 30 sachets." }),
    t("packaging", "Packaging size", "basic", { where: "variant", max: 80 }),
    t("sku", "SKU", "basic", { where: "variant", max: 60, help: "The existing catalog identifier, when there is one." }),
    /* PIC-EDITOR-INFO-ONLY (z8uq9mv5n5): an info-only variant (no catalog product) has its own photo and may point its shop link at another Santé code; shown only on one (infoOnly) */
    t("image", "Product photo", "basic", { type: "media", mediaKind: "image", where: "variant", infoOnly: true, help: "The photo of an info-only product: it has no catalog product to take one from." }),
    t("shop_sku", "Santé shop code (link override)", "basic", { where: "variant", infoOnly: true, max: 64, code: true, help: "Only when the shop page has another code than this SKU: 3 to 64 letters and digits. Leave blank to use the SKU." }),
    inh("tagline", "Tagline", "basic", "text", { max: 160 }),
    inh("short_description", "Short description", "basic", "textarea", { max: 400 }),
    t("order_url", "Official product URL (each member's own referral code is added automatically)", "basic", { type: "url", orderUrl: true, where: "variant", max: 400, help: pim.api ? pim.api.ORDER_HINT : "" }),
    t("display_order", "Display order", "basic", { type: "number", where: "variant" }),
    t("featured", "Featured", "basic", { type: "bool", where: "variant" }),
    t("is_new", "Marked as new", "basic", { type: "bool", where: "variant" }),
    t("sachets", "Sachets", "basic", { type: "number", where: "variant", help: "Sachets in the pack, 0 to 1000." }),
    t("servings", "Servings", "basic", { type: "number", where: "variant", help: "Servings in the pack, 0 to 1000." }),
    /* 2. Product Media (21.2) */
    inh("primary_image", "Primary image", "media", "media", { mediaKind: "image", help: "The first image members see, and the one on the product card. It is put first in the gallery." }),
    t("gallery", "Gallery", "media", { type: "repeat", where: "variant", inherit: true, max: 12, itemLabel: "Item",
      item: [t("image", "Image or video", "media", { type: "media" }), t("alt", "Alt text", "media", { required: true, max: 120 }),
        t("kind", "Type", "media", { type: "select", options: [["photo", "Photo"], ["video", "Video"]] }),
        t("caption", "Media Library caption", "media", { type: "textarea", max: 1000, help: "Shown on this item's card in the product's Media Library, with a Copy caption button." }), t("new", "Marked as new", "media", { type: "bool" })],
      help: "Drag to reorder, or use the arrows. Every image needs alt text. A video item uses a Bunny Stream video." }),
    inh("videos", "Education videos", "media", "repeat", { max: 10, itemLabel: "Video",
      item: [t("video", "Video", "media", { type: "media", mediaKind: "video", required: true }), t("title", "Title", "media", { required: true, max: 120 }), t("description", "Description", "media", { type: "textarea", max: 500 }),
        t("poster", "Poster image", "media", { type: "media", mediaKind: "image" }), t("transcript", "Transcript", "media", { type: "textarea", max: 5000 }),
        t("caption", "Media Library caption", "media", { type: "textarea", max: 1000, help: "Shown on this video's card in the product's Media Library, with a Copy caption button." }), t("new", "Marked as new", "media", { type: "bool" })],
      help: "Pick a video from the media library (add it there with Add a video)." }),
    /* 3. Overview & Highlights (21.3) */
    inh("overview", "Overview", "overview", "blocks", { bundle: "about", help: "Long text as paragraphs, headings and lists. Plain text only." }),
    inh("highlights", "Highlights", "overview", "repeat", { max: 5, itemLabel: "Highlight",
      item: [t("text", "Highlight", "overview", { required: true, max: 120 }), t("icon", "Icon", "overview", { type: "select", options: "icons" })] }),
    inh("advantages", "Advantages (Why it stands out)", "overview", "repeat", { max: 12, itemLabel: "Advantage",
      item: [t("text", "Advantage", "overview", { required: true, max: 300 })],
      help: "Shown in the product Overview. Leave empty to hide the block." }),
    inh("supporting_image", "Supporting image", "overview", "media", { bundle: "about" }),
    inh("featured_video", "Featured video", "overview", "media", { mediaKind: "video", help: "Pick a video from the media library (add it there with Add a video). It shows on the product page on its own; you don't need to add it under Education videos." }),
    inh("quick_facts", "Product at a glance", "overview", "repeat", { max: 8, itemLabel: "Quick fact",
      item: [t("label", "Label", "overview", { required: true, max: 40 }), t("value", "Value", "overview", { required: true, max: 80 }), t("icon", "Icon", "overview", { type: "select", options: "icons" })] }),
    /* 4. Health & Wellness (21.4): the topic lives in the Health & Wellness Library and its reviewed link to a family on the Product links page (contract S v2: family level only) */
    inh("health_intro", "Health section introduction", "health", "textarea", { max: 2000 }),
    inh("benefits", "Benefits", "health", "repeat", { max: 12, itemLabel: "Benefit",
      item: [t("title", "Title", "health", { required: true, max: 120 }), t("text", "Text", "health", { type: "textarea", max: 500 }), t("icon", "Icon", "health", { type: "select", options: "icons" })] }),
    /* 5. Ingredients & Nutrition */
    t("ingredient_ids", "Ingredients", "ingredients", { type: "relation", kind: "ingredients", where: "family", help: "A variant can hide this whole section on the Publishing tab." }),
    inh("full_list", "Complete ingredient list", "ingredients", "textarea", { max: 1200 }),
    inh("nutrition_serving", "Serving size", "ingredients", "text", { bundle: "nutrition", max: 60 }),
    inh("nutrition_servings", "Servings per pack", "ingredients", "text", { bundle: "nutrition", max: 40 }),
    inh("nutrition_image", "Nutrition label image", "ingredients", "media", { bundle: "nutrition" }),
    inh("nutrition_facts_image", "Nutrition facts image", "ingredients", "media", { mediaKind: "image", help: "A photo of the product's actual nutrition facts label. It shows beside the ingredient details on the Nutrition Facts tab. Leave empty to keep the page as it is." }),
    inh("nutrition_rows", "Nutrition facts rows", "ingredients", "repeat", { bundle: "nutrition", max: 30, itemLabel: "Row",
      item: [t("label", "Nutrient", "ingredients", { required: true, max: 60 }), t("amount", "Amount", "ingredients", { max: 20 }), t("unit", "Unit", "ingredients", { max: 12 }), t("dv", "% daily value", "ingredients", { max: 12 })] }),
    inh("dietary", "Dietary notes", "ingredients", "repeat", { max: 8, itemLabel: "Note", item: [t("text", "Note", "ingredients", { required: true, max: 80 })] }),
    /* 6. Usage & Precautions */
    inh("usage_steps", "Usage steps", "usage", "repeat", { bundle: "usage", max: 10, itemLabel: "Step",
      item: [t("title", "Title", "usage", { max: 120 }), t("text", "Instruction", "usage", { type: "textarea", required: true, max: 1000 }), t("image", "Step image", "usage", { type: "media" }), t("video", "Step video", "usage", { type: "media", mediaKind: "video", help: "Pick a video from the media library (add it there with Add a video)." })] }),
    inh("usage_recommended", "Recommended use", "usage", "textarea", { bundle: "usage", max: 400 }),
    inh("usage_storage", "Storage", "usage", "textarea", { bundle: "usage", max: 400 }),
    inh("precautions", "Precautions", "usage", "repeat", { bundle: "usage", max: 10, itemLabel: "Precaution", item: [t("text", "Precaution", "usage", { type: "textarea", required: true, max: 400 })] }),
    /* 7. Quality & Certifications */
    inh("quality", "Quality", "quality", "blocks"),
    t("certification_ids", "Certifications", "quality", { type: "relation", kind: "certifications", ro: ["variant"], help: "Set on the family. A variant can hide the section on its Publishing tab." }),
    /* 8. Science & Research: the study itself is a shared publication; the links to a family are on the Product links page */
    inh("research_summary", "Research summary", "research", "textarea", { max: 600 }),
    /* 9. FAQs: BE-2 holds a FAQ on one family; it is written on the FAQ's own page (or with Assign to products) */
    t("faq_ids", "FAQs", "faqs", { type: "relation", kind: "faqs", ro: ["family", "variant"], help: "What this family shows. Add or edit a FAQ in the FAQs library (it names its family), or use Assign to products." }),
    /* 10. Distributor's Corner */
    t("distributor_item_ids", "Questions, guides and claims", "distributor", { type: "relation", kind: "distributor", ro: ["family", "variant"], help: "What this family holds. Add or edit an item in the Distributor education library (it names its family)." }),
    t("marketing_resource_ids", "Marketing resources", "distributor", { type: "relation", kind: "marketing", ro: ["variant"], help: "Set on the family." }),
    inh("customer_questions", "Customer questions", "distributor", "repeat", { max: 30, itemLabel: "Question",
      item: [t("question", "Question", "distributor", { required: true, max: 300 }), t("answer", "Approved answer", "distributor", { type: "textarea", required: true, max: 2000 })] }),
    inh("talking_points", "Talking points", "distributor", "repeat", { max: 30, itemLabel: "Point", item: [t("text", "Point", "distributor", { type: "textarea", required: true, max: 500 })] }),
    /* 11. Related Products */
    inh("related_ids", "Related products", "related", "relation", { kind: "variants" }),
    /* 12. Publishing & SEO (status itself is the editorial bar above every tab) */
    inh("seo_title", "SEO title", "publishing", "text", { bundle: "seo", max: 70 }),
    inh("seo_description", "SEO description", "publishing", "textarea", { bundle: "seo", max: 200 }),
    t("hidden_sections", "Sections hidden on this variant", "publishing", { type: "multi", where: "variant", options: [["ingredients", "Ingredients"], ["certifications", "Certifications"], ["health", "Health and wellness"], ["faqs", "FAQs"], ["research", "Science and research"]], help: "A variant can only hide these sections; what they hold is set on the family and by the library links." }),
    t("keywords", "Search keywords", "publishing", { where: "family", max: 200, help: "Words members may search for, separated by commas." })
  ];

  var BY_KEY = {};
  FIELDS.forEach(function (f) { BY_KEY[f.key] = f; });

  /* The fields one editor shows: scope "family" or "variant". */
  function forScope(scope) {
    return FIELDS.filter(function (f) { return f.where === "both" || f.where === scope; });
  }
  /* The tabs that have a field in this scope. */
  function tabsFor(scope) {
    var fields = forScope(scope);
    return TABS.filter(function (tab) { return fields.some(function (f) { return f.tab === tab.id; }); });
  }
  /* The keys a variant may inherit. */
  function inheritable() { return FIELDS.filter(function (f) { return f.inherit; }).map(function (f) { return f.key; }); }

  /* An empty value of each type. */
  function emptyOf(f) {
    if (f.type === "repeat" || f.type === "relation" || f.type === "blocks" || f.type === "multi") return [];
    if (f.type === "bool") return false;
    if (f.type === "media" || f.type === "relationOne") return null;
    return "";
  }
  function isEmpty(f, v) {
    if (v === null || v === undefined) return true;
    if (Array.isArray(v)) return v.length === 0;
    if (typeof v === "string") return v.trim() === "";
    return false;
  }

  pim.fields = { TABS: TABS, FIELDS: FIELDS, BY_KEY: BY_KEY, forScope: forScope, tabsFor: tabsFor, inheritable: inheritable, emptyOf: emptyOf, isEmpty: isEmpty };
})();
