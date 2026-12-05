/* Ported from apps/hq/tests/pim-review-workflow.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* PIM-C: the editorial workflow: the moves contract S allows (and no more), the archive confirmation, "Draft differs from the published copy",
   the API's refusal shown as it comes, and the per-link unsaved guard of the product links page. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, one, settle, plain } from "./pim-page.mjs";

const labels = (bar) => plain(klass(one(bar.el, "pim-bar-actions"), "no-btn").map((b) => b.textContent));

test("NEXT is exactly contract S: back to draft only from pending_review and approved; publish only from approved; archived is the end", () => {
  const { NEXT } = pimOpen().pim.api;
  assert.deepEqual(plain(NEXT), { draft: ["pending_review"], pending_review: ["approved", "draft"], approved: ["published", "draft"], published: ["archived"], archived: [] });
  for (const from of ["draft", "pending_review", "published", "archived"]) assert.equal(NEXT[from].includes("published"), false, from + " cannot publish");
  assert.equal(NEXT.published.includes("draft"), false);
  assert.equal(NEXT.archived.includes("draft"), false);
});

test("the bar offers the ruled labels for each status and nothing for archived", () => {
  const p = pimOpen();
  const bar = p.pim.kit.editorialBar({ onTransition: () => {} });
  const at = (status) => { bar.render({ status, meta: {} }); return labels(bar); };
  assert.deepEqual(at("draft"), ["Submit for review"]);
  assert.deepEqual(at("pending_review"), ["Approve", "Back to draft"]);
  assert.deepEqual(at("approved"), ["Publish", "Back to draft"]);
  assert.deepEqual(at("published"), ["Archive"]);
  assert.deepEqual(at("archived"), []);
});

test("Archive asks first; Keep it moves nothing, Archive moves it", () => {
  const p = pimOpen();
  const moves = [];
  const bar = p.pim.kit.editorialBar({ onTransition: (to) => moves.push(to) });
  p.doc.body.appendChild(bar.el);
  bar.render({ status: "published", meta: {} });
  klass(bar.el, "no-btn")[0].click();
  assert.deepEqual(moves, []);
  const dlg = one(p.doc.body, "modal");
  assert.ok(dlg, "a confirmation is open");
  assert.match(dlg.textContent, /Archive this record\?/);
  dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Keep it")[0].click();
  assert.deepEqual(moves, []);
  klass(bar.el, "no-btn")[0].click();
  one(p.doc.body, "modal").all((n) => n.tagName === "BUTTON" && n.textContent === "Archive")[0].click();
  assert.deepEqual(moves, ["archived"]);
  bar.render({ status: "draft", meta: {} });
  klass(bar.el, "no-btn")[0].click();
  assert.deepEqual(moves, ["archived", "pending_review"], "other moves do not ask");
});

test("differs: the boolean decides when present, else updated later than published; never for archived or a never-published draft", () => {
  const { differs } = pimOpen().pim.api;
  assert.equal(differs({ status: "published", has_unpublished_changes: true, meta: {} }), true);
  assert.equal(differs({ status: "published", has_unpublished_changes: false, meta: { published_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-04T00:00:00Z" } }), false);
  assert.equal(differs({ status: "published", meta: { published_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-04T00:00:00Z" } }), true);
  assert.equal(differs({ status: "published", meta: { published_at: "2026-12-04T00:00:00Z", updated_at: "2026-12-04T00:00:00Z" } }), false);
  assert.equal(differs({ status: "draft", meta: { updated_at: "2026-12-04T00:00:00Z" } }), false);
  assert.equal(differs({ status: "archived", has_unpublished_changes: true, meta: {} }), false);
});

test("the bar says 'Draft differs from the published copy' only when it does", async () => {
  const p = pimOpen();
  const bar = p.pim.kit.editorialBar({ onTransition: () => {} });
  const note = () => one(bar.el, "pim-bar-differs");
  bar.render({ status: "published", meta: { published_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-02T00:00:00Z" } });
  assert.equal(note().hidden, false);
  assert.equal(note().textContent, "Draft differs from the published copy");
  bar.render({ status: "published", meta: { published_at: "2026-12-02T00:00:00Z", updated_at: "2026-12-02T00:00:00Z" } });
  assert.equal(note().hidden, true);
  const v1 = (await p.pim.api.get("variant", "var_1")).data;
  bar.render(v1);
  assert.equal(note().hidden, false, "the sample published product has an unpublished edit");
});

test("the fake refuses what contract S refuses, and the editor shows the API's own message", async () => {
  const p = pimOpen();
  const api = p.pim.api;
  const bad = await api.setStatus("variant", "var_1", "draft");
  assert.equal(bad.status, 409);
  assert.equal(bad.code, "invalid_transition");
  assert.equal((await api.setStatus("variant", "var_2", "published")).status, 409);
  assert.equal((await api.rec.setStatus("topics", "top_1", "draft")).status, 409, "published -> draft refused for libraries too");
  const rec = (await api.get("variant", "var_2")).data;
  const ed = p.pim.editor.open({ scope: "variant", record: rec });
  p.doc.body.appendChild(ed.el);
  await api.setStatus("variant", "var_2", "pending_review");
  ed.bar.render(Object.assign({}, rec, { status: "published" }));
  klass(ed.bar.el, "no-btn").find((b) => b.textContent === "Archive").click();
  one(p.doc.body, "modal").all((n) => n.tagName === "BUTTON" && n.textContent === "Archive")[0].click();
  await settle();
  assert.match(one(ed.bar.el, "field-err").textContent, /That status change is not allowed\./);
  assert.equal(one(ed.bar.el, "field-err").hidden, false);
});

test("a full walk through the flow for a library record, with who and when", async () => {
  const p = pimOpen();
  const s = p.pim.api.rec;
  for (const to of ["pending_review", "approved", "published"]) assert.equal((await s.setStatus("ingredients", "ing_3", to)).data.status, to);
  const r = (await s.get("ingredients", "ing_3")).data;
  assert.equal(r.meta.reviewed_by, "sample.staff");
  assert.equal(r.meta.published_by, "sample.staff");
  assert.equal(p.pim.api.differs(r), false);
  await s.save("ingredients", "ing_3", { name: "Renamed sample" });
  assert.equal(p.pim.api.differs((await s.get("ingredients", "ing_3")).data), true);
});

test("product links: saving one link does not clear the unsaved flag of another", async () => {
  const p = pimOpen();
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  const flags = [];
  p.pim.screens.lib_links.edit({ mount, go: () => {}, onDirty: (b) => flags.push(b) }, "family:fam_1");
  await settle();
  const cards = klass(mount, "pim-link");
  const btn = (root, text) => root.all((n) => n.tagName === "BUTTON" && n.textContent === text)[0];
  btn(cards[0], "Edit").click(); btn(cards[1], "Edit").click();
  await settle();
  const touch = (card) => { const ta = card.all((n) => n.tagName === "TEXTAREA")[0]; ta.value += "x"; ta.fire("input"); };
  touch(cards[0]); touch(cards[1]);
  assert.equal(flags.at(-1), true);
  btn(cards[0], "Save topic link").click();
  await settle();
  assert.equal(flags.at(-1), true, "the research link is still unsaved");
  btn(cards[1], "Save research link").click();
  await settle();
  assert.equal(flags.at(-1), false, "now nothing is unsaved");
});
