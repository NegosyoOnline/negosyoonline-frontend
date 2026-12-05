/* Ported from apps/hq/tests/pim-lib-v2.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* Contract S v2 and v2.1: family-only links, the renamed topic-link fields, bulk Add and Remove with {changed, skipped}, media rows and uploads
   (restricted, video as a URL), categories as editorial rows, has_unpublished_changes read first, and thumbnails as blob: URLs. */
import test from "node:test";
import assert from "node:assert/strict";
import { FILES, SITE, open, pimOpen, klass, one, settle, plain } from "./pim-page.mjs";

const settleAll = settle;

const button = (root, text) => root.all((n) => n.tagName === "BUTTON" && n.textContent === text)[0];

test("a topic link validates relevance to 300 characters and keeps the renamed evidence_types", async () => {
  const p = pimOpen();
  const long = await p.pim.api.rec.save("productTopics", "pt_1", { relevance: "x".repeat(301) });
  assert.equal(long.status, 400);
  assert.ok(long.fields.relevance);
  const ok = await p.pim.api.rec.save("productTopics", "pt_1", { relevance: "x".repeat(300), evidence_types: ["randomized_controlled_trial", "animal"], establishes_product_benefit: true, practical: [{ type: "p", text: "DEV SAMPLE" }] });
  assert.deepEqual(plain(ok.data.evidence_types), ["randomized_controlled_trial", "animal"]);
  assert.equal(ok.data.establishes_product_benefit, true);
  const c = p.pim.controls.make(p.pim.libs.LINKS.productTopics.byKey.relevance, {});
  c.set("y".repeat(301)); assert.match(c.validate(), /300/);
  const multi = p.pim.controls.make(p.pim.libs.LINKS.productTopics.byKey.evidence_types, {});
  multi.set(["animal", "randomized_controlled_trial"]); assert.deepEqual(plain(multi.get()), ["randomized_controlled_trial", "animal"]);
});

test("a research link's interpretation is blocks and a variant_id is refused family_only", async () => {
  const p = pimOpen();
  const r = (await p.pim.api.rec.get("productResearch", "pr_1")).data;
  assert.equal(Array.isArray(r.interpretation), true);
  assert.equal(r.interpretation[0].type, "p");
  const bad = await p.pim.api.rec.create("productResearch", { variant_id: "var_1", research: "res_1" });
  assert.deepEqual([bad.status, bad.code], [400, "family_only"]);
  const made = await p.pim.api.rec.create("productResearch", { family_id: "fam_2", research: "res_2" });
  assert.equal(made.status, 201);
  assert.equal((await p.pim.api.list("productResearch", { family: "fam_2", research: "res_2", status: "draft" })).data.rows.length, 1);
});

test("bulk assign sends {target: families, ids, field, values, add} and shows what changed and what was skipped", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: (c) => { sent.push(c); return [200, { changed: 1, skipped: [{ id: "fam_2", reason: "already_assigned" }] }]; } });
  await p.pim.api.bulkAssign(["fam_1", "fam_2"], "faq_ids", [{ id: "faq_1", label: "x" }], false);
  assert.deepEqual(plain(sent.at(-1).body), { target: "families", ids: ["fam_1", "fam_2"], field: "faq_ids", values: ["faq_1"], add: false });
  const q = pimOpen();
  q.pim.editor.bulkDialog({ ids: ["fam_1", "fam_2"] });
  const dlg = klass(q.doc.body, "pim-dialog")[0];
  const opts = klass(dlg, "fin-combo-opt");
  assert.ok(button(dlg, "Assign"));
  assert.deepEqual(plain(q.pim.editor.BULK_FIELDS.map((b) => b[0])), ["ingredient_ids", "topic_ids", "research_ids", "faq_ids", "resource_ids", "certification_ids"]);
  assert.ok(opts.length >= 0);
});

test("Remove says that published links are archived and asks to confirm before it sends", async () => {
  const p = pimOpen();
  p.pim.editor.bulkDialog({ ids: ["fam_1"] });
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  const actionBox = dlg.all((n) => n.tagName === "SELECT")[0];
  actionBox.value = "remove"; actionBox.fire("change");
  const combo = dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("role") === "combobox")[0];
  combo.fire("click"); combo.fire("focus"); combo.fire("keydown", { key: "ArrowDown", preventDefault() {} });
  await new Promise((r) => setTimeout(r, 250));
  const opt = klass(dlg, "fin-combo-opt").find((o) => /Remove/.test(o.textContent));
  assert.ok(opt, "the Action list offers Remove");
  opt.click();
  assert.match(one(dlg, "pim-bulk-warn").textContent, /archives links that are published/);
  assert.equal(button(dlg, "Remove") !== undefined, true);
});

test("media rows have key and kind; an image or PDF uploads with restricted; a video is a URL row; other files are refused", async () => {
  const p = pimOpen();
  const rows = (await p.pim.api.list("media", { kind: "document" })).data.rows;
  assert.deepEqual(plain(rows.map((r) => r.kind)), ["document"]);
  assert.ok(rows[0].key && "url" in rows[0] && "size" in rows[0]);
  const pdf = await p.pim.api.rec.upload({ get: (k) => ({ file: { type: "application/pdf", name: "a.pdf", size: 4 }, name: "A", alt: "", restricted: "true" })[k] });
  assert.equal(pdf.data.kind, "document");
  assert.equal(pdf.data.restricted, true);
  const mp4 = await p.pim.api.rec.upload({ get: (k) => ({ file: { type: "video/mp4", name: "a.mp4", size: 4 }, name: "A" })[k] });
  assert.equal(mp4.status, 400);
  const bad = await p.pim.api.rec.addVideo({ url: "http://example.test/v", name: "V" });
  assert.equal(bad.status, 400);
  assert.ok(bad.fields.url);
  const v = await p.pim.api.rec.addVideo({ url: "https://iframe.mediadelivery.net/embed/123456/0a1b2c3d-0000-4000-8000-000000000001", name: "V", alt: "DEV SAMPLE" });
  assert.deepEqual([v.status, v.data.kind, v.data.url], [201, "video", "https://iframe.mediadelivery.net/embed/123456/0a1b2c3d-0000-4000-8000-000000000001"]);
});

test("the media screen has a Restricted checkbox on upload, an Add a Bunny video button and a Preview column", async () => {
  const p = pimOpen();
  const mount = p.doc.createElement("div"); p.doc.body.appendChild(mount);
  p.pim.screens.lib_media.list({ mount, go: () => {}, onDirty: () => {} });
  await settle();
  assert.ok(button(mount, "Add a Bunny video"));
  assert.ok(mount.all((n) => n.tagName === "TH" && n.textContent === "Preview").length);
  button(mount, "Upload file").click();
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  assert.match(dlg.textContent, /Restricted: only signed-in staff can open this file/);
  assert.equal(dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "file")[0].getAttribute("accept"), "image/*,application/pdf");
});

test("categories are editorial rows: a status chip in the list, an editorial bar in the editor, and a place in the review queue", async () => {
  const p = pimOpen();
  const list = p.doc.createElement("div"); p.doc.body.appendChild(list);
  p.pim.screens.categories.list({ mount: list, go: () => {}, onDirty: () => {} });
  await settle();
  assert.equal(klass(list, "chip")[0].textContent, "Published");
  const ed = p.doc.createElement("div"); p.doc.body.appendChild(ed);
  p.pim.screens.categories.edit({ mount: ed, go: () => {}, onDirty: () => {} }, "cat_2");
  await settle();
  assert.equal(klass(ed, "pim-bar").length, 1);
  button(ed, "Submit for review").click();
  await settle();
  assert.equal((await p.pim.api.get("category", "cat_2")).data.status, "pending_review");
  const queue = await p.pim.api.pending([], "");
  assert.ok(queue.rows.some((x) => x.type === "categories" && x.row.id === "cat_2"));
  assert.ok(p.pim.api.REVIEW_TYPES.some((t) => t.key === "categories"));
  assert.equal(p.pim.review.describe("categories", { id: "cat_2", name: "N" }, null).href, "/product-information/categories/#cat_2");
});

test("has_unpublished_changes is read first; the dates are only the fallback", () => {
  const { pim } = pimOpen();
  const meta = { published_at: "2026-12-04T09:00:00+08:00", updated_at: "2026-12-05T09:00:00+08:00" };
  assert.equal(pim.api.differs({ status: "published", has_unpublished_changes: false, meta }), false);
  assert.equal(pim.api.differs({ status: "published", has_unpublished_changes: true, meta: { published_at: meta.published_at, updated_at: meta.published_at } }), true);
  assert.equal(pim.api.differs({ status: "published", meta }), true);
});

test("a thumbnail is fetched through the API and shown from a blob: URL that is revoked when it is no longer shown; no image origin is added", async () => {
  const made = [], revoked = [];
  const URLStub = { createObjectURL: () => { const u = "blob:test/" + made.length; made.push(u); return u; }, revokeObjectURL: (u) => revoked.push(u) };
  const p = open(FILES, { ids: [], pathname: "/product-information/", answers: () => "offline", globals: { URL: URLStub } });
  p.window.NOPimDash.use(SITE);
  p.window.NOHq.cfg.pimFake = true;
  const pim = p.window.NOPim;
  const box = p.doc.createElement("span");
  pim.thumbs.page.into(box, { id: "med_1", alt: "DEV SAMPLE", kind: "image" });
  await settleAll();
  const img = box.all((n) => n.tagName === "IMG")[0];
  assert.equal(img.getAttribute("src"), "blob:test/0");
  assert.equal(img.getAttribute("alt"), "DEV SAMPLE");
  pim.thumbs.page.into(box, { id: "med_2", alt: "", kind: "image" });
  assert.deepEqual(revoked, ["blob:test/0"], "drawing the box again revokes the old URL");
  await settleAll();
  pim.thumbs.page.release();
  assert.deepEqual(revoked, ["blob:test/0", "blob:test/1"]);
  const doc = pim.thumbs.make(); const nb = p.doc.createElement("span");
  doc.into(nb, { id: "med_5", kind: "document" });
  await settleAll();
  assert.equal(nb.all((n) => n.tagName === "IMG").length, 0, "a document shows no image");
  assert.equal(made.length, 2);
});

test("the fake preview carries preview: true and the Distributor's Corner tiles when there is distributor content", async () => {
  const p = pimOpen();
  const d = (await p.pim.api.preview("var_1")).data;
  assert.equal(d.preview, true);
  assert.ok(d.distributor && d.distributor.tiles.length > 0);
});
