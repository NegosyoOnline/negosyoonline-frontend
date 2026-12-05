/* Ported from apps/hq/tests/pim-lib-api.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* PIM-B and contract S: relationships are written as plain ids, a reset is a null, a field error lands on its field, and the library
   routes are all in the one ROUTES map. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, settle, plain } from "./pim-page.mjs";

test("every library route, the links and the preview are in ROUTES under the one BASE constant", () => {
  const { pim } = pimOpen();
  const R = pim.api.ROUTES;
  assert.equal(pim.api.BASE, "pim/");
  for (const name of ["ingredients", "topics", "research", "faqs", "distributor", "marketing", "certifications", "media", "productTopics", "productResearch", "variantPreview"]) {
    assert.ok(R[name].startsWith(pim.api.BASE), name);
  }
  assert.equal(pim.api.route("variantPreview", "var_1"), "pim/variants/var_1/preview/");
  assert.equal(pim.api.item("productTopics", "pt_1", "status"), "pim/product-topics/pt_1/status/");
});

test("toWire turns pickers' {id, label} and a media pick's {id, name} into ids, in lists, in repeatable rows and in the overrides; the hidden marker stays", () => {
  const { pim } = pimOpen();
  const w = pim.api.toWire;
  assert.deepEqual(plain(w([{ id: "ing_1", label: "x" }, { id: "ing_2", label: "y" }])), ["ing_1", "ing_2"]);
  assert.deepEqual(plain(w({ topic_links: [{ topic: { id: "top_1", label: "T" }, summary: "s", featured: true }], primary_image: { id: "med_1", name: "m" }, hidden: { "$hidden": true }, plain: "text", none: null })),
    { topic_links: [{ topic: "top_1", summary: "s", featured: true }], primary_image: "med_1", hidden: { "$hidden": true }, plain: "text", none: null });
  assert.deepEqual(plain(w({ gallery: [{ image: { id: "med_2", name: "n" }, alt: "a", caption: "" }] })), { gallery: [{ image: "med_2", alt: "a", caption: "" }] });
});

test("a save goes out with ids, and an override reset goes out as null for a key the variant had", async () => {
  const sent = [];
  const rec = { id: "var_2", family_id: "fam_1", status: "draft", name: "n", slug: "n", fields: {}, inherited: {}, overrides: { nutrition_serving: "x", usage_storage: { "$hidden": true } }, meta: {} };
  const p = pimOpen({ fake: false, answers: (c) => { if (c.method !== "GET") sent.push(c); return [200, rec]; } });
  const ed = p.pim.editor.open({ scope: "variant", record: rec, onSaved: () => {} });
  p.doc.body.appendChild(ed.el);
  const slot = ed.slots.nutrition_serving;
  klass(slot.row.el, "pim-reset")[0].click();
  const body = ed.payload();
  assert.equal(body.overrides.nutrition_serving, null);
  assert.deepEqual(plain(body.overrides.usage_storage), { "$hidden": true });
  assert.equal("tagline" in body.overrides, false, "a key the variant never had is not sent");
  /* BE-2: the variant's own overrides are read first; a reset of a key it holds is a null in the overrides patch */
  sent.length = 0;
  const q = pimOpen({ fake: false, answers: (c) => { if (c.method !== "GET") sent.push(c); return [200, { id: 2, overrides: { tagline: "x" }, fields: {}, inherited: {} }]; } });
  await q.pim.api.save("variant", "2", { variant_label: "v", overrides: { tagline: null } });
  await settle();
  assert.deepEqual(plain(sent[0].body), { variant_label: "v", overrides: { tagline: null } });
});

test("a refusal {code, message, field} puts its message on that field", async () => {
  const p = pimOpen({ fake: false, answers: () => [400, { error: { code: "validation_error", message: "That slug is already used.", field: "slug" } }] });
  const res = await p.pim.api.rec.create("ingredients", { name: "x" });
  assert.equal(res.ok, false);
  assert.equal(res.code, "validation_error");
  assert.deepEqual(plain(res.fields), { slug: "That slug is already used." });
  assert.equal(res.message, "That slug is already used.");
});

test("the fake keeps the contract: an invalid status change is 409 invalid_transition; libraries list with q, status and sort_order", async () => {
  const { pim } = pimOpen();
  const bad = await pim.api.rec.setStatus("ingredients", "ing_2", "published");
  assert.equal(bad.status, 409);
  assert.equal(bad.code, "invalid_transition");
  const all = (await pim.api.list("ingredients", {})).data.rows;
  assert.deepEqual(plain(all.map((r) => r.sort_order)), [1, 2, 3]);
  assert.equal((await pim.api.list("ingredients", { q: "stevia" })).data.rows.length, 1);
  assert.equal((await pim.api.list("ingredients", { status: "published" })).data.rows.length, 1);
});
