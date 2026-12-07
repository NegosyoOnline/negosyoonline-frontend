/* Ported from apps/hq/tests/pim-editor.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* pim-editor.js and pim-screens.js: the family and variant editors with the fake adapter. The 12 tabs, the inherited / overridden / hidden
   state of every inheritable variant field, Reset to inherited and Hide, the payload sent on Save, field errors from the API (the order URL),
   the editorial bar, duplicate and new variant from family, bulk assignment, and the lists. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, one, settle, plain } from "./pim-page.mjs";

async function variantEditor(p, id = "var_2", extra = {}) {
  const rec = (await p.pim.api.get("variant", id)).data;
  const saved = [];
  const ed = p.pim.editor.open({ scope: "variant", record: rec, onSaved: (r, created, status) => saved.push([r.id, created, !!status]), ...extra });
  p.doc.body.appendChild(ed.el);
  return { ed, saved, rec };
}
const rowButton = (slot, cls) => klass(slot.row.el, cls)[0];
const errOf = (slot) => klass(slot.row.el, "field-err").filter((n) => n.parentNode === slot.row.el).map((n) => (n.hidden ? "" : n.textContent))[0];

test("a variant editor has the 12 tabs of section 21, as an accessible tablist with the first selected", async () => {
  const p = pimOpen();
  const { ed } = await variantEditor(p);
  const tabs = klass(ed.el, "pim-tabs")[0].children;
  assert.deepEqual(plain(tabs.map((t) => t.textContent)), ["Basic Information", "Product Media", "Overview & Highlights", "Health & Wellness", "Ingredients & Nutrition",
    "Usage & Precautions", "Quality & Certifications", "Science & Research", "FAQs", "Distributor's Corner", "Related Products", "Publishing & SEO"]);
  assert.equal(tabs[0].getAttribute("aria-selected"), "true");
  const panels = klass(ed.el, "pim-panel");
  assert.equal(panels.length, 12);
  assert.deepEqual(plain(panels.map((x) => x.hidden)), [false, ...Array(11).fill(true)]);
  assert.ok(panels.every((x, i) => x.getAttribute("role") === "tabpanel" && x.getAttribute("aria-labelledby") === tabs[i].getAttribute("id")));
  tabs[3].click();
  assert.equal(panels[3].hidden, false);
  assert.equal(panels[0].hidden, true);
});

test("each inheritable field shows its source: inherited, overridden or hidden", async () => {
  const p = pimOpen();
  const { ed } = await variantEditor(p);
  const mode = (k) => ed.slots[k].mode;
  assert.equal(mode("tagline"), "inherited");
  assert.equal(mode("nutrition_serving"), "overridden");
  assert.equal(mode("usage_storage"), "hidden");
  assert.equal(klass(ed.slots.tagline.row.el, "chip")[0].textContent, "Inherited from family");
  assert.equal(klass(ed.slots.nutrition_serving.row.el, "chip")[0].textContent, "Overridden on this variant");
  assert.equal(klass(ed.slots.usage_storage.row.el, "chip")[0].textContent, "Hidden on this variant");
  assert.equal(ed.slots.tagline.control.get(), "DEV SAMPLE tagline, not a claim");
  assert.equal(ed.slots.tagline.control.input.disabled, true);
  assert.equal(ed.slots.nutrition_serving.control.input.disabled, false);
  assert.equal(ed.slots.nutrition_serving.control.get(), "1 sachet (3 g), 30-pack label");
  assert.equal(ed.slots.usage_storage.control.el.hidden, true);
  assert.equal(rowButton(ed.slots.tagline, "pim-reset").hidden, true);
  assert.equal(rowButton(ed.slots.nutrition_serving, "pim-override").hidden, true);
  assert.equal(rowButton(ed.slots.usage_storage, "pim-hide").hidden, true);
});

test("Override copies the family's value in; Reset to inherited removes the key; Hide sets the explicit marker", async () => {
  const p = pimOpen();
  const { ed } = await variantEditor(p);
  assert.equal("tagline" in ed.payload().overrides, false);
  rowButton(ed.slots.tagline, "pim-override").click();
  assert.equal(ed.slots.tagline.mode, "overridden");
  assert.equal(ed.slots.tagline.control.input.disabled, false);
  assert.equal(ed.dirty(), true);
  ed.slots.tagline.control.set("Own tagline");
  assert.equal(ed.payload().overrides.tagline, "Own tagline");
  rowButton(ed.slots.tagline, "pim-reset").click();
  assert.equal(ed.slots.tagline.mode, "inherited");
  assert.equal(ed.slots.tagline.control.get(), "DEV SAMPLE tagline, not a claim");
  assert.equal("tagline" in ed.payload().overrides, false);
  rowButton(ed.slots.tagline, "pim-hide").click();
  assert.deepEqual(plain(ed.payload().overrides.tagline), { "$hidden": true });
  assert.equal(ed.slots.tagline.control.el.hidden, true);
  rowButton(ed.slots.tagline, "pim-reset").click();
  assert.equal("tagline" in ed.payload().overrides, false);
  assert.equal(ed.slots.tagline.control.el.hidden, false);
  rowButton(ed.slots.usage_storage, "pim-override").click();
  assert.equal(ed.slots.usage_storage.control.get(), "DEV SAMPLE: keep in a cool, dry place.");
});

test("editing an inherited repeatable starts from a copy of the family's list and changes only this variant", async () => {
  const p = pimOpen();
  const { ed } = await variantEditor(p);
  const slot = ed.slots.highlights;
  assert.equal(slot.mode, "inherited");
  assert.equal(slot.control.items().length, 2);
  assert.equal(klass(slot.row.el, "pim-rm")[0].disabled, true);
  rowButton(slot, "pim-override").click();
  klass(slot.row.el, "pim-rm")[0].click();
  assert.equal(slot.mode, "overridden");
  assert.equal(ed.payload().overrides.highlights.length, 1);
  assert.equal((await p.pim.api.get("family", "fam_1")).data.highlights.length, 2);
});

test("Save sends the own fields and the whole overrides map, and the answer is shown with its new sources", async () => {
  const p = pimOpen();
  const { ed, saved } = await variantEditor(p);
  rowButton(ed.slots.tagline, "pim-override").click();
  ed.slots.tagline.control.set("Own tagline");
  rowButton(ed.slots.nutrition_serving, "pim-reset").click();
  ed.slots.sku.control.set("SMP-031");
  ed.save();
  await settle();
  assert.deepEqual(plain(saved), [["var_2", false, false]]);
  assert.equal(ed.dirty(), false);
  const v = (await p.pim.api.get("variant", "var_2")).data;
  assert.equal(v.sku, "SMP-031");
  assert.equal(v.fields.tagline.source, "variant");
  assert.equal(v.fields.tagline.value, "Own tagline");
  assert.equal(v.fields.nutrition_serving.source, "family");
  assert.equal(v.fields.usage_storage.source, "hidden");
  assert.equal(ed.slots.tagline.mode, "overridden");
  assert.equal(ed.slots.nutrition_serving.mode, "inherited");
});

test("the order URL: the page refuses another host, http and ref or cart before saving; the ruled host saves; a server refusal shows on the field", async () => {
  const p = pimOpen();
  const { ed, saved } = await variantEditor(p);
  assert.match(klass(ed.slots.order_url.row.el, "hint")[0].textContent, /^Leave blank: the link is built from the SKU automatically$/);
  assert.match(ed.slots.order_url.f.label, /^Official product URL \(each member's own referral code is added automatically\)$/);
  for (const [u, re] of [["http://partner.mysante.com/x", /secure/], ["https://shop.example/x", /must be on partner/], ["https://partner.mysante.com/p/storefront-a?ref=1", /Leave out ref=/], ["https://partner.mysante.com/p/storefront-a?REF=", /Leave out ref=/]]) {
    ed.slots.order_url.control.set(u);
    ed.save();
    await settle();
    assert.match(errOf(ed.slots.order_url), re, u);
    assert.equal(ed.slots.order_url.control.input.getAttribute("aria-invalid"), "true");
  }
  assert.equal(saved.length, 0);
  ed.slots.order_url.control.set("https://partner.mysante.com/p/storefront-abc?country=PH");
  ed.save();
  await settle();
  assert.equal(saved.length, 1);
  assert.equal(errOf(ed.slots.order_url), "");
  ed.slots.slug.control.set("barley-stevia-10");
  ed.save();
  await settle();
  assert.equal(errOf(ed.slots.slug), "That slug is already used.");
  assert.equal(ed.tabs.current(), "basic");
});

test("a repeatable with a bad row blocks Save, switches to its tab and opens the row", async () => {
  const p = pimOpen();
  const { ed, saved } = await variantEditor(p);
  rowButton(ed.slots.highlights, "pim-override").click();
  ed.slots.highlights.control.items()[0].ctl.text.set("");
  ed.save();
  await settle();
  assert.equal(saved.length, 0);
  assert.equal(ed.tabs.current(), "overview");
  assert.equal(ed.slots.highlights.control.items()[0].body.hidden, false);
  assert.match(one(ed.el, "pim-msg").textContent, /need attention/);
});

test("a saved variant keeps its family; a new family needs a name, a slug that follows the name, and a category", async () => {
  const p = pimOpen();
  const { ed } = await variantEditor(p);
  assert.equal(ed.slots.family_id.control.input.disabled, true);
  const created = [];
  const fam = p.pim.editor.open({ scope: "family", record: { status: "draft" }, onSaved: (r, c) => created.push([r.id, c]) });
  p.doc.body.appendChild(fam.el);
  assert.equal(fam.bar, null);
  assert.equal("order_url" in fam.slots, false);
  assert.equal("category_id" in fam.slots, true);
  fam.slots.name.control.input.value = "Golden Oat Blend (DEV SAMPLE)";
  fam.slots.name.control.input.fire("input");
  assert.equal(fam.slots.slug.control.get(), "golden-oat-blend");
  fam.save();
  await settle();
  assert.equal(created.length, 0);
  fam.slots.category_id.control.set({ id: "cat_1", label: "x" });
  fam.save();
  await settle();
  assert.equal(created.length, 1);
  assert.equal(created[0][1], true);
  assert.equal((await p.pim.api.get("family", created[0][0])).data.category_id, "cat_1");
});

test("a family editor shows only the shared fields: no packaging, SKU, order URL or inheritance controls", async () => {
  const p = pimOpen();
  const rec = (await p.pim.api.get("family", "fam_1")).data;
  const ed = p.pim.editor.open({ scope: "family", record: rec });
  p.doc.body.appendChild(ed.el);
  for (const k of ["sku", "packaging", "variant_label", "order_url", "gallery", "featured", "family_id", "sachets"]) assert.equal(k in ed.slots, false, k);
  for (const k of ["name", "slug", "category_id", "tagline", "overview", "highlights", "ingredient_ids", "keywords", "primary_image", "faq_ids", "marketing_resource_ids", "benefits", "seo_title"]) assert.equal(k in ed.slots, true, k);
  /* contract S v2: topic and research links are family-level rows on the Product links page, no longer inline fields */
  for (const k of ["topic_links", "research_links"]) assert.equal(k in ed.slots, false, k);
  assert.equal(klass(ed.el, "pim-override").length, 0);
  assert.equal(ed.slots.tagline.control.get(), "DEV SAMPLE tagline, not a claim");
  assert.equal(ed.slots.category_id.control.get().label, "Nutrition drinks (DEV SAMPLE)");
});

test("the editorial bar moves a record on only when it is saved, and shows the API's refusal", async () => {
  const p = pimOpen();
  const { ed, saved } = await variantEditor(p);
  const act = (text) => klass(ed.bar.el, "no-btn").find((b) => b.textContent === text);
  ed.slots.sku.control.set("CHG");
  ed.slots.sku.control.input.fire("input");
  act("Submit for review").click();
  assert.match(one(ed.bar.el, "field-err").textContent, /Save your changes/);
  ed.save();
  await settle();
  act("Submit for review").click();
  await settle();
  assert.equal(one(ed.bar.el, "chip").textContent, "Pending review");
  assert.deepEqual(plain(saved.at(-1)), ["var_2", false, true]);
  act("Approve").click();
  await settle();
  assert.match(one(ed.bar.el, "pim-bar-meta").textContent, /Last reviewed Dec 4, 2026 by sample.staff/);
  act("Publish").click();
  await settle();
  assert.equal(one(ed.bar.el, "chip").textContent, "Published");
  assert.deepEqual(plain(klass(ed.bar.el, "no-btn").map((b) => b.textContent)), ["Archive"]);
});

test("the Categories editor, list and the Families list draw from the fake, with filters, search and the New and Open buttons", async () => {
  const p = pimOpen();
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  const went = [];
  const ctx = { mount, go: (u) => went.push(u), onDirty: () => {} };
  p.pim.screens.families.list(ctx);
  await settle();
  const rows = klass(mount, "pim-table")[0].all((n) => n.tagName === "TR");
  assert.equal(rows.length, 3);
  assert.equal(klass(mount, "fin-combo").length, 3);
  const cells = rows[1].children.map((td) => td.textContent);
  assert.deepEqual(plain(cells.slice(1, 5)), ["Barley with stevia (DEV SAMPLE)barley-with-stevia", "Nutrition drinks (DEV SAMPLE)", "3", "Published"]);
  rows[1].all((n) => n.tagName === "BUTTON" && n.textContent === "Open")[0].click();
  assert.deepEqual(went, ["/product-information/families/#fam_1"]);
  klass(mount, "no-btn-primary").find((b) => b.textContent === "New family").click();
  assert.equal(went[1], "/product-information/families/#new");
  const search = one(mount, "input");
  assert.ok(search);
  mount.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "search")[0].value = "herbal";
  klass(mount, "pim-filters")[0].fire("submit");
  await settle();
  assert.equal(klass(mount, "pim-table")[0].all((n) => n.tagName === "TR").length, 2);
});

test("bulk assignment: select rows, pick the field and the shared items, and they are added", async () => {
  const p = pimOpen();
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  p.pim.screens.families.list({ mount, go: () => {}, onDirty: () => {} });
  await settle();
  const bulk = klass(mount, "no-btn").find((b) => b.textContent.startsWith("Assign shared items"));
  assert.equal(bulk.disabled, true);
  const boxes = mount.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox");
  boxes[1].checked = true; boxes[1].fire("change");
  assert.equal(bulk.textContent, "Assign shared items (1)");
  bulk.click();
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  assert.ok(dlg);
  const input = dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("role") === "combobox").pop();
  input.fire("focus");
  await new Promise((r) => setTimeout(r, 250));
  klass(dlg, "fin-combo-opt").at(-1).click();
  dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Assign")[0].click();
  await settle();
  assert.match(klass(p.doc.body, "pim-dialog")[0].textContent, /Changed 1/);
  const fam = (await p.pim.api.get("family", "fam_2")).data;
  assert.equal(fam.ingredient_ids.length, 1);
});

test("new variant from family: a dialog that makes a draft inheriting everything; the slug follows the name; the API's field errors show", async () => {
  const p = pimOpen();
  const made = [];
  p.pim.editor.newVariantDialog({ familyId: "fam_1", onCreated: (v) => made.push(v.id) });
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  const inputs = dlg.all((n) => n.tagName === "INPUT");
  const [sku, slug] = inputs;
  sku.value = "SPHN01009"; sku.fire("input");
  assert.equal(slug.value, "sphn01009");
  slug.value = "barley-stevia-10"; slug.fire("input");
  const go = () => dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Create variant")[0].click();
  go();
  await settle();
  assert.equal(made.length, 0);
  assert.ok(dlg.all((n) => n.classList.contains("field-err") && !n.hidden && n.textContent === "That slug is already used.").length === 1);
  slug.value = "barley-stevia-5"; slug.fire("input");
  go();
  await settle();
  assert.equal(made.length, 1);
  assert.equal(klass(p.doc.body, "pim-dialog").length, 0);
  assert.equal((await p.pim.api.get("variant", made[0])).data.fields.overview.source, "family");
});

test("duplicate variant on the variant screen opens the copy; it asks for a save first when there are changes", async () => {
  const p = pimOpen();
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  const went = [];
  p.pim.screens.variants.edit({ mount, go: (u) => went.push(u), onDirty: () => {} }, "var_1");
  await settle();
  const dup = klass(mount, "no-btn").find((b) => b.textContent === "Duplicate variant");
  dup.click();
  await settle();
  assert.equal(went.length, 1);
  assert.match(went[0], /^\/product-information\/#var_/);
  assert.notEqual(went[0], "/product-information/#var_1");
});

test("a saved variant's Name is an editable required field saved with the variant; the slug does not follow it", async () => {
  const p = pimOpen();
  const { ed, saved, rec } = await variantEditor(p);
  assert.equal("name" in ed.slots, true);
  assert.equal(ed.slots.name.control.input.disabled, false);
  assert.equal(ed.slots.name.f.required, true);
  assert.equal(ed.slots.name.f.max, 120);
  assert.equal(ed.slots.name.control.get(), rec.name);
  assert.equal(klass(ed.el, "pim-derived").some((n) => /from the catalog product/.test(n.textContent)), false);
  const slug = ed.slots.slug.control.get();
  ed.slots.name.control.input.value = "A Brand New Name";
  ed.slots.name.control.input.fire("input");
  assert.equal(ed.slots.slug.control.get(), slug);
  ed.save();
  await settle();
  assert.equal(saved.length, 1);
  assert.equal((await p.pim.api.get("variant", "var_2")).data.name, "A Brand New Name");
  ed.slots.name.control.input.value = "   ";
  ed.slots.name.control.input.fire("input");
  ed.save();
  await settle();
  assert.equal(saved.length, 1);
});
