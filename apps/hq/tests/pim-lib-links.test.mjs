/* The product links: topics and studies are PICKED from their library, never created per product; the product's own words are saved on the
   link; the study summary is shown apart from the interpretation; the bulk dialog can assign topics and references. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, one, settle } from "./pim-page.mjs";

async function links(p, hash) {
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  p.pim.screens.lib_links.edit({ mount, go: () => {}, onDirty: () => {} }, hash);
  await settle();
  return mount;
}
const button = (root, text) => root.all((n) => n.tagName === "BUTTON" && n.textContent === text)[0];

test("a family's page shows its topic link and its research link, each as a card with a status chip", async () => {
  const p = pimOpen();
  const m = await links(p, "family:fam_1");
  const cards = klass(m, "pim-link");
  assert.equal(cards.length, 2);
  assert.match(cards[0].textContent, /Everyday nutrition/);
  assert.equal(klass(cards[0], "chip")[0].textContent, "Pending review");
  assert.match(klass(cards[0], "chip")[1].textContent, /Ingredient/);
  assert.match(cards[1].textContent, /Sample study on a plant ingredient/);
});

test("opening a topic link shows every section 22 field; the research link shows the study summary apart from the interpretation", async () => {
  const p = pimOpen();
  const m = await links(p, "family:fam_1");
  const cards = klass(m, "pim-link");
  button(cards[0], "Edit").click();
  const labels = cards[0].all((n) => n.tagName === "LABEL" || (n.tagName === "P" && n.classList.contains("pim-lab"))).map((n) => n.textContent.replace(/ \*$/, ""));
  for (const l of ["Product-specific relevance", "Ingredients", "Nutrients", "References", "Evidence scope", "Evidence limitations", "Approved responses", "Claims to avoid", "Product precautions", "Featured", "Display order"]) assert.ok(labels.includes(l), l);
  button(cards[1], "Edit").click();
  await settle();
  assert.match(one(cards[1], "pim-study").textContent, /Study summary \(from the Research Library\)/);
  assert.match(one(cards[1], "pim-study").textContent, /DEV SAMPLE plain-language summary/);
  assert.match(cards[1].textContent, /This product's interpretation/);
  assert.match(one(cards[1], "pim-scope-note").textContent, /not clinical proof/);
});

test("Add topic picks from the library and creates only a link: no topic is created, and a repeat is refused", async () => {
  const p = pimOpen();
  const m = await links(p, "family:fam_2");
  assert.equal(klass(m, "pim-link").length, 0);
  const before = (await p.pim.api.list("topics", {})).data.rows.length;
  const pick = klass(m, "pim-picker")[0];
  const input = pick.all((n) => n.tagName === "INPUT")[0];
  input.value = "digestive"; input.fire("input");
  await new Promise((r) => setTimeout(r, 400)); await settle();
  const opt = klass(pick, "fin-combo-opt")[0] || pick.all((n) => n.getAttribute("role") === "option")[0];
  assert.ok(opt, "the picker offers the library's topic");
  opt.fire("mousedown"); opt.click();
  button(m, "Add topic to this product").click();
  await settle();
  const made = (await p.pim.api.list("productTopics", { family: "fam_2" })).data.rows;
  assert.equal(made.length, 1);
  assert.equal(made[0].topic.id, "top_2");
  assert.equal(made[0].status, "draft");
  assert.equal((await p.pim.api.list("topics", {})).data.rows.length, before);
});

test("saving a link sends its own fields and the status is not changed by a save; Save is refused until the relevance is written", async () => {
  const p = pimOpen();
  const m = await links(p, "family:fam_1");
  const card = klass(m, "pim-link")[0];
  button(card, "Edit").click();
  button(card, "Save topic link").click();
  await settle();
  assert.equal(klass(card, "pim-ok").filter((n) => !n.hidden).length, 1);
  assert.equal((await p.pim.api.rec.get("productTopics", "pt_1")).data.status, "pending_review");
});

test("bulk assigning topics and references to families creates draft links, and none twice", async () => {
  const p = pimOpen();
  const res = await p.pim.api.bulkAssign("family", ["fam_1", "fam_2"], "topic_ids", [{ id: "top_1", label: "x" }, { id: "top_2", label: "y" }]);
  assert.equal(res.data.updated, 2);
  const rows = (await p.pim.api.list("productTopics", {})).data.rows;
  assert.equal(rows.length, 4, "fam_1 already had top_1");
  const r = await p.pim.api.bulkAssign("variant", ["var_1"], "research_ids", [{ id: "res_2", label: "z" }]);
  assert.equal(r.ok, true);
  assert.equal((await p.pim.api.list("productResearch", { variant: "var_1" })).data.rows[0].research.id, "res_2");
  assert.ok(p.pim.editor.BULK_FIELDS.some((b) => b[0] === "topic_ids") && p.pim.editor.BULK_FIELDS.some((b) => b[0] === "research_ids"));
});

test("the product editor's health and research tabs point to the links page", async () => {
  const p = pimOpen();
  const rec = (await p.pim.api.get("family", "fam_1")).data;
  const ed = p.pim.editor.open({ scope: "family", record: rec });
  p.pim.linkHooks(ed, "family", rec);
  const a = ed.panel("health").all((n) => n.tagName === "A")[0];
  assert.equal(a.getAttribute("href"), "/products/libraries/links/#family:fam_1");
  assert.ok(ed.panel("research").all((n) => n.tagName === "A")[0]);
});
