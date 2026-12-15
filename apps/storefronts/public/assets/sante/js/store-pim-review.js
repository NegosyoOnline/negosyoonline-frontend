/* The review queue of the Products (PIM) pages (ClickUp z8uq9mq1tg, PIM-C; spec 24): every record that waits in "Pending review", across all
   the PIM types, with a type filter and a search, each opening its own editor. Items that hold health claims, research interpretations,
   precautions or distributor communication are marked "Needs careful review", because those must be read before they are published.
   ONE-STAFF: any staff user may review and publish; there is no reviewer role and no queue per person.
   NOPim.screens.review is {list(ctx), edit(ctx)}; NOPim.review.describe(type, row, detail) -> {title, sub, href, reasons} is exported for the tests.
   The queue itself is NOPim.api.pending (CONTRACT: one GET per type with status=pending_review, merged there). */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, api = pim.api, el = F.el;
  var screens = pim.screens = pim.screens || {};

  /* what makes a record "Needs careful review": by its type; a product or family also by what it holds (see reasonsOf) */
  var BY_TYPE = {
    productTopics: ["health claims"], productResearch: ["research interpretation"], topics: ["health claims"],
    research: ["research interpretation"], distributor: ["distributor communication"]
  };
  function typeWords(type) { return (api.REVIEW_TYPES.filter(function (t) { return t.key === type; })[0] || { label: type }).label; }
  function labelOf(ref) { return ref && (ref.label || ref.name || ref.id) || ""; }
  function usable(list) { return Array.isArray(list) && list.some(function (x) { return x && x.enabled !== false && (x.text || x.title); }); }

  /* The reasons a product or a family needs careful reading: it has benefits (health claims) or precautions. detail is the full record
     (a variant answers its fields as {value, source}); null when it could not be read, which is flagged rather than passed. */
  function holds(type, detail) {
    var out = [];
    if (!detail) return ["could not be checked, open it to read"];
    function value(k) { return type === "variants" && detail.fields && detail.fields[k] ? detail.fields[k].value : detail[k]; }
    if (usable(value("benefits"))) out.push("health claims");
    if (usable(value("precautions"))) out.push("precautions");
    return out;
  }
  function describe(type, row, detail) {
    var title = row.name || row.title || row.question || labelOf(row.topic) || labelOf(row.research) || row.id, sub = typeWords(type), href, reasons = (BY_TYPE[type] || []).slice();
    if (type === "productTopics") title = labelOf(row.topic) + (row.product_name ? " on " + row.product_name : "");
    if (type === "productResearch") title = labelOf(row.research) + (row.product_name ? " on " + row.product_name : "");
    if (type === "variants") href = "/dashboard/command-center/product-information/#" + row.id;
    else if (type === "families") href = "/dashboard/command-center/product-information/families/#" + row.id;
    else if (type === "groups") href = "/dashboard/command-center/product-information/groups/#" + row.id;
    else if (type === "categories") href = "/dashboard/command-center/product-information/categories/#" + row.id;
    else if (type === "productTopics" || type === "productResearch") href = "/dashboard/command-center/product-information/libraries/links/#family:" + row.family_id;
    else href = "/dashboard/command-center/product-information/libraries/" + (pim.libs && pim.libs.BY_KEY[type] ? pim.libs.BY_KEY[type].path : type) + "/#" + row.id;
    if (type === "variants" || type === "families") reasons = holds(type, detail);
    return { type: type, id: row.id, title: String(title), sub: sub, href: href, reasons: reasons, updated_at: row.updated_at || (row.meta && row.meta.updated_at) || "", row: row };
  }

  /* All the waiting records as {ok, data: {rows: [described], next: null}, failed: [type words]}. Products and families are read in full once, to see
     whether they hold benefits or precautions; one that cannot be read is flagged, never passed as plain. */
  function load(params) {
    return api.pending(params.type ? [params.type] : [], params.q).then(function (res) {
      if (!res.ok) { var bad = res.left || { ok: false, status: 0, code: "", message: "", fields: {}, data: {} }; bad.failed = res.failed; return bad; }
      return Promise.all(res.rows.map(function (x) {
        if (x.type !== "variants" && x.type !== "families") return describe(x.type, x.row, null);
        return api.get(x.type === "variants" ? "variant" : "family", x.row.id).then(function (d) { return describe(x.type, x.row, d.ok ? d.data : null); });
      })).then(function (rows) {
        rows.sort(function (a, b) { return String(a.updated_at).localeCompare(String(b.updated_at)); });
        return { ok: true, status: 200, data: { rows: rows, next: null }, failed: res.failed };
      });
    });
  }

  function flagCell(r, td) {
    if (!r.reasons.length) { td.textContent = "—"; return; }
    var box = el("div", "pim-flag");
    box.appendChild(el("span", "chip chip-warn", "Needs careful review"));
    box.appendChild(el("span", "small", r.reasons.join(", ")));
    td.appendChild(box);
  }

  screens.review = {
    edit: function (ctx) { screens.review.list(ctx); },
    list: function (ctx) {
      var note = el("p", "field-err"), l;
      note.hidden = true; note.setAttribute("role", "alert");
      l = pim.lists.make({ title: "Review queue", sub: "Everything waiting for review, oldest first. Read the items marked Needs careful review before you approve them.",
        search: "Search the queue", empty: "Nothing is waiting for review.",
        filters: [{ key: "type", label: "Type", choices: [["", "All types"]].concat(api.REVIEW_TYPES.map(function (t) { return [t.key, t.label]; })) }],
        load: function (p) {
          return load(p).then(function (res) {
            note.textContent = res.failed && res.failed.length ? "Some types could not be loaded, so they are missing here: " + res.failed.join(", ") + "." : "";
            note.hidden = !note.textContent;
            return res;
          });
        },
        columns: [
          { label: "Item", cell: function (r, td) { var b = el("div", ""); b.appendChild(el("strong", "", r.title)); b.appendChild(el("span", "small", r.sub)); td.appendChild(b); } },
          { label: "Review", cell: flagCell },
          { label: "Waiting since", cell: function (r, td) { td.textContent = F.dayOf(r.updated_at) || "—"; } },
          { label: "", cell: function (r, td) { td.appendChild(pim.lists.openButton(r.title, function () { ctx.go(r.href); })); } }
        ] });
      ctx.mount.appendChild(note); ctx.mount.appendChild(l.el); l.reload();
    }
  };
  pim.review = { describe: describe, load: load, BY_TYPE: BY_TYPE };
})();
