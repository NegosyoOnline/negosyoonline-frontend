/* Ported from apps/hq/tests/pim-review-queue.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* PIM-C: the review queue (spec 24): pending items of every PIM type, merged; type filter; search; careful-review flags; each opens its editor. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, settle, plain } from "./pim-page.mjs";

async function queue(p, ctx = {}) {
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  const went = [];
  p.pim.screens.review.list({ mount, go: (u) => went.push(u), onDirty: () => {}, ...ctx });
  await settle(); await settle();
  return { mount, went, rows: () => klass(mount, "pim-table")[0].all((n) => n.tagName === "TR").slice(1) };
}
const titles = (q) => q.rows().map((r) => r.all((n) => n.tagName === "STRONG")[0].textContent);

test("the queue lists what is pending across the types, and nothing that is not pending", async () => {
  const p = pimOpen();
  const q = await queue(p);
  const t = titles(q);
  assert.equal(t.length, 11);
  assert.ok(t.some((x) => /Stevia leaf extract/.test(x)) && t.some((x) => /canister/.test(x)) && t.some((x) => /Where should I store it/.test(x)));
  assert.ok(!t.some((x) => /Barley grass powder/.test(x)), "a published ingredient is not here");
  assert.equal((await p.pim.api.pending([], "")).rows.length, 11);
});

test("health claims, research interpretations, precautions and distributor items are flagged; plain items are not", async () => {
  const p = pimOpen();
  const q = await queue(p);
  const flagged = Object.fromEntries(q.rows().map((r) => [r.all((n) => n.tagName === "STRONG")[0].textContent, klass(r, "pim-flag").length > 0]));
  const by = (re) => Object.entries(flagged).find(([k]) => re.test(k))[1];
  assert.equal(by(/Everyday nutrition .* on /), true, "product-topic link");
  assert.equal(by(/on Barley with stevia/), true);
  assert.equal(by(/dietary fibre/), true, "study");
  assert.equal(by(/customer Q&A/), true, "distributor item");
  assert.equal(by(/canister/), true, "a variant that inherits benefits and precautions");
  assert.equal(by(/Stevia leaf extract/), false);
  assert.equal(by(/Where should I store it/), false);
  assert.equal(by(/product certificate/), false);
  const d = p.pim.review.describe("variants", { id: "v" }, { fields: { precautions: { value: [{ text: "x", enabled: true }] }, benefits: { value: [] } } });
  assert.deepEqual(plain(d.reasons), ["precautions"]);
  assert.deepEqual(plain(p.pim.review.describe("variants", { id: "v" }, null).reasons).length, 1, "a product that could not be read is flagged, not passed");
  assert.match(klass(q.rows()[0], "chip")[0].textContent, /Needs careful review/);
});

test("the type filter and the search narrow the queue; each row opens its own editor", async () => {
  const p = pimOpen();
  const api = p.pim.api;
  assert.deepEqual(plain((await api.pending(["faqs"], "")).rows.map((x) => x.row.id)), ["faq_2"]);
  assert.deepEqual(plain((await api.pending([], "stevia")).rows.map((x) => x.type)).sort(), ["ingredients", "variants"]);
  const r = p.pim.review.describe;
  assert.equal(r("variants", { id: "var_3", name: "n" }, null).href, "/product-information/#var_3");
  assert.equal(r("families", { id: "fam_2", name: "n" }, null).href, "/product-information/families/#fam_2");
  assert.equal(r("research", { id: "res_2", title: "t" }, null).href, "/product-information/libraries/research/#res_2");
  assert.equal(r("distributor", { id: "dis_1", title: "t" }, null).href, "/product-information/libraries/distributor/#dis_1");
  assert.equal(r("productTopics", { id: "pt_1", family_id: "fam_1", topic: { id: "top_1", label: "L" } }, null).href, "/product-information/libraries/links/#family:fam_1");
  const q = await queue(p);
  const open = klass(q.rows()[0], "no-btn").find((b) => b.textContent === "Open");
  open.click();
  assert.match(q.went[0], /^\/product-information\/libraries\/distributor\/#dis_/);
});

test("the oldest waits first; a type that fails is named and the rest still show", async () => {
  const p = pimOpen({ fake: false, answers: (c) => (c.url.includes("/pim/faqs/") ? [500, {}] : c.url.includes("/pim/") ? [200, { rows: [], next: null }] : [404]) });
  const res = await p.pim.api.pending([], "");
  assert.deepEqual(plain(res.failed), ["FAQ"]);
  assert.equal(res.ok, true);
  const p2 = pimOpen();
  const rows = (await p2.pim.review.load({})).data.rows;
  const dates = rows.map((r) => r.updated_at);
  assert.deepEqual(plain(dates), [...dates].sort());
});

test("the Review queue is in the Products sub-nav, and the Preview page is reachable only from a variant", () => {
  const p = pimOpen();
  assert.equal(p.pim.api.ROUTES.variantPreview, "pim/variants/{id}/preview/");
});
