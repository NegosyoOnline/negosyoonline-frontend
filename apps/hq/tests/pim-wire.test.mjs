/* pim-wire.js: the screens' flat shape <-> BE-2's (staff API as built, PIC contract S v2.2). */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, settle, plain } from "./pim-page.mjs";

const BE_FAMILY = { id: 3, label: "F", status: "draft", slug: "f", name: "F", tagline: "t", short_description: "", order: 1, category: { id: 1, label: "Cat" }, category_id: 1,
  ingredients: [{ id: 7, label: "Ing" }], keywords: ["a", "b"], created_at: "2026-12-04T01:00:00+00:00", created_by: "ed", updated_at: "2026-12-04T02:00:00+00:00",
  content: { about: { blocks: [{ type: "p", text: "hi" }] }, nutrition: { serving_size: "1 scoop", servings: "10", rows: [{ label: "Fibre", amount: "1", unit: "g", dv: "", enabled: true }] }, dietary: ["Vegan"], usage: { precautions: ["Ask first"] } } };

test("a family is read flat: content sections become the screens' fields, relations {id, label}, meta nested", async () => {
  const p = pimOpen({ fake: false, answers: () => [200, BE_FAMILY] });
  const rec = (await p.pim.api.get("family", "3")).data;
  assert.equal(rec.name, "F");
  assert.equal(rec.category_name, "Cat");
  assert.deepEqual(plain(rec.ingredient_ids), [{ id: "7", label: "Ing" }]);
  assert.deepEqual(plain(rec.overview), [{ type: "p", text: "hi" }]);
  assert.equal(rec.nutrition_serving, "1 scoop");
  assert.deepEqual(plain(rec.dietary), [{ text: "Vegan" }]);
  assert.deepEqual(plain(rec.precautions), [{ text: "Ask first" }]);
  assert.equal(rec.keywords, "a, b");
  assert.equal(rec.meta.created_by, "ed");
});

test("a family is written with ids and content sections; an empty section is removed with null", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: (c) => { if (c.method !== "GET") sent.push(c); return [200, BE_FAMILY]; } });
  await p.pim.api.save("family", "3", { name: "F", category_id: { id: "1", label: "Cat" }, ingredient_ids: [{ id: "7", label: "Ing" }], overview: [], dietary: [{ text: "Vegan" }], keywords: "a, b" });
  await settle();
  const b = plain(sent[0].body);
  assert.equal(b.category, 1);
  assert.deepEqual(b.ingredients, [7]);
  assert.deepEqual(b.keywords, ["a", "b"]);
  assert.equal(b.content.about, null);
  assert.deepEqual(b.content.dietary, ["Vegan"]);
});

test("a variant's override of one part of a bundled section is an override of the whole section, with the family's other parts", async () => {
  const sent = [];
  const cur = { id: 2, overrides: {}, fields: {}, inherited: { nutrition: { serving_size: "fam", servings: "5", rows: [] } } };
  const p = pimOpen({ fake: false, answers: (c) => { if (c.method !== "GET") sent.push(c); return [200, cur]; } });
  await p.pim.api.save("variant", "2", { overrides: { nutrition_serving: "2 scoops" }, hidden_sections: ["faqs"] });
  await settle();
  const o = plain(sent[0].body.overrides);
  assert.equal(o.nutrition.serving_size, "2 scoops");
  assert.equal(o.nutrition.servings, "5");
  assert.deepEqual(o.faqs, { "$hidden": true });
});

test("BE-2 field errors are named as the screens name them; new-variant never sends a name", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: (c) => { sent.push(c); return [400, { error: { code: "invalid_request", message: "No.", fields: { "content.about": ["Bad"], category: ["Pick"] } } }]; } });
  const res = await p.pim.api.save("family", "3", { name: "F" });
  assert.deepEqual(Object.keys(plain(res.fields)).sort(), ["category_id", "overview"]);
  await p.pim.api.newVariantFromFamily("3", { name: "x", slug: "s", sku: "SPHN01009" });
  assert.deepEqual(plain(sent.at(-1).body), { slug: "s", sku: "SPHN01009" });
});
