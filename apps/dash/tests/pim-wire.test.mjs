/* Ported from apps/hq/tests/pim-wire.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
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

/* ---- S v3 ---- */
const BE3 = { id: 3, label: "F", status: "draft", slug: "f", name: "F", category: { id: 1, label: "Cat" }, category_id: 1, variant_count: 4,
  certifications: [{ id: 5, label: "Cert" }], resources: [{ id: 6, label: "Res" }], faqs: [{ id: 8, label: "Q" }], distributor_items: [{ id: 9, label: "D" }],
  content: { benefits: [{ title: "B", text: "t", icon: "leaf", enabled: true }], seo: { title: "S", description: "SD" }, primary_image: "pic/a.png",
    talking_points: [{ text: "tp", enabled: true }], customer_questions: [{ question: "q?", response: "r", enabled: true }],
    videos: [{ key: "video/x1", title: "V", description: "", poster_key: "", transcript: "", enabled: true }], usage: { steps: [{ title: "s", text: "t", image_key: "", video_key: "video/x1", enabled: true }] } } };

test("S v3: a family reads benefits, SEO, talking points, customer questions, videos and its relations; counts come through", async () => {
  const p = pimOpen({ fake: false, answers: () => [200, BE3] });
  const rec = (await p.pim.api.get("family", "3")).data;
  assert.equal(rec.benefits[0].title, "B");
  assert.equal(rec.seo_title, "S"); assert.equal(rec.seo_description, "SD");
  assert.equal(rec.talking_points[0].text, "tp");
  assert.deepEqual(plain(rec.customer_questions), [{ question: "q?", answer: "r", enabled: true }]);
  assert.equal(rec.videos[0].video.key, "video/x1");
  assert.equal(rec.usage_steps[0].video.key, "video/x1");
  assert.equal(rec.primary_image.key, "pic/a.png");
  assert.deepEqual(plain(rec.certification_ids), [{ id: "5", label: "Cert" }]);
  assert.deepEqual(plain(rec.faq_ids), [{ id: "8", label: "Q" }]);
  assert.equal(rec.variant_count, 4);
});

test("S v3: a family writes content sections and its certification and resource links, never its FAQs or distributor items", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: (c) => { if (c.method !== "GET") sent.push(c); return [200, BE3]; } });
  await p.pim.api.save("family", "3", { seo_title: "S2", seo_description: "", customer_questions: [{ question: "q?", answer: "a" }], certification_ids: [{ id: "5", label: "x" }], marketing_resource_ids: [{ id: "6", label: "y" }], faq_ids: [{ id: "8", label: "z" }], distributor_item_ids: [], primary_image: { id: "1", key: "pic/b.png", name: "b" } });
  await settle();
  const b = plain(sent[0].body);
  assert.deepEqual(b.content.seo, { title: "S2", description: "" });
  assert.deepEqual(b.content.customer_questions, [{ question: "q?", response: "a", enabled: true }]);
  assert.equal(b.content.primary_image, "pic/b.png");
  assert.deepEqual(b.certifications, [5]); assert.deepEqual(b.resources, [6]);
  assert.equal("faqs" in b, false); assert.equal("distributor_items" in b, false);
});

test("S v3: a variant reads its family's links, sachets and servings; a research row reads and writes the full date", async () => {
  const p = pimOpen({ fake: false, answers: (c) => [200, /families/.test(c.url) ? BE3 : { id: 2, family_id: 3, family: { id: 3, label: "F" }, product: { name: "P" }, label: "P", sachets: 10, servings: 30, category: { id: 1, label: "Cat" }, overrides: {}, fields: {}, inherited: {} }] });
  const v = (await p.pim.api.get("variant", "2")).data;
  assert.equal(v.sachets, 10); assert.equal(v.category_name, "Cat");
  assert.deepEqual(plain(v.faq_ids), [{ id: "8", label: "Q" }]);
  const sent = [];
  const q = pimOpen({ fake: false, answers: (c) => { if (c.method !== "GET") sent.push(c); return [200, { id: 1, title: "T", published_on: "2024-05-06", doi_url: "https://doi.org/x", last_reviewed: "2026-12-04T01:02:03+00:00" }]; } });
  const r = (await q.pim.api.rec.get("research", "1")).data;
  assert.equal(r.published_on, "2024-05-06"); assert.equal(r.last_reviewed, "2026-12-04");
  await q.pim.api.rec.save("research", "1", { published_on: "2024-05-07", population: "adults", doi_url: "x", last_reviewed: "y", sort_order: 2 });
  await settle();
  assert.deepEqual(plain(sent[0].body), { published_on: "2024-05-07", population: "adults", order: 2 });
});

test("a saved variant's SKU is disabled and says why", async () => {
  const p = pimOpen();
  const rec = (await p.pim.api.get("variant", "var_1")).data;
  const ed = p.pim.editor.open({ scope: "variant", record: rec });
  p.doc.body.appendChild(ed.el);
  assert.equal(ed.slots.sku.control.input.disabled, true);
  assert.match(ed.el.all((n) => n.classList.contains("pim-lock-note"))[0].textContent, /cannot be changed/);
});

test("BE-4's ref refusal on a variant's order_url comes through on that field, as the backend words it", async () => {
  const msg = "Leave out ref=. Each member's own referral code is added automatically.";
  const p = pimOpen({ fake: false, answers: () => [400, { error: { code: "invalid_request", message: msg, fields: { order_url: [msg] }, field: "order_url" } }] });
  const res = await p.pim.api.save("variant", "2", { order_url: "https://partner.mysante.com/p/storefront-a?ref=x" });
  assert.equal(res.ok, false);
  assert.equal(res.code, "invalid_request");
  assert.equal(String(plain(res.fields).order_url), msg);
});

test("a saved variant sends its name to the variant PATCH, a new one does not, and the server's name error is shown on name", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: (c) => { if (c.method !== "GET") sent.push(c); return c.method === "PATCH" && sent.length === 1 ? [400, { error: { code: "invalid_request", message: "Use 1 to 120 characters.", fields: { name: ["Use 1 to 120 characters."] } } }] : [200, { id: 2, family_id: 3, family: { id: 3, label: "F" }, product: { name: "P" }, label: "P", overrides: {}, fields: {}, inherited: {} }]; } });
  const bad = await p.pim.api.save("variant", "2", { name: "", slug: "s" });
  assert.equal(plain(sent[0].body).name, "");
  assert.deepEqual(Object.keys(plain(bad.fields)), ["name"]);
  await p.pim.api.save("variant", "2", { name: "New", slug: "s" });
  assert.equal(plain(sent[1].body).name, "New");
  await p.pim.api.save("variant", undefined, { name: "Ignored", slug: "s", sku: "X-1", family_id: { id: "3", label: "F" } });
  assert.equal("name" in plain(sent[2].body), false);
});

test("VM round 5: a video row carries the Media Library caption and new flag both ways; blank ones are not sent", async () => {
  const sent = [];
  const fam = { ...BE_FAMILY, content: { ...BE_FAMILY.content, videos: [{ key: "video/x1", title: "V", description: "", poster_key: "", transcript: "", caption: "Watch", new: true, enabled: true }, { key: "video/x2", title: "W", enabled: true }] } };
  const p = pimOpen({ fake: false, answers: (c) => { if (c.method !== "GET") sent.push(c); return [200, fam]; } });
  const rec = (await p.pim.api.get("family", "3")).data;
  assert.equal(rec.videos[0].caption, "Watch"); assert.equal(rec.videos[0].new, true);
  assert.equal(rec.videos[1].caption, ""); assert.equal(rec.videos[1].new, false);
  await p.pim.api.save("family", "3", { name: "F", category_id: { id: "1", label: "Cat" }, videos: rec.videos });
  await settle();
  const v = plain(sent[0].body).content.videos;
  assert.equal(v[0].caption, "Watch"); assert.equal(v[0].new, true);
  assert.equal("caption" in v[1], false); assert.equal("new" in v[1], false);
});
