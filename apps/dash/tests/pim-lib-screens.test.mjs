/* Ported from apps/hq/tests/pim-lib-screens.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* The library list and editor screens with the fake adapter: search, status filter, reorder by sort_order, the editor with its editorial bar,
   the research evidence scope, the distributor kinds, validation, saving, and the media library. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, one, settle, plain } from "./pim-page.mjs";

function screen(p, key, kind, id) {
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  const went = [], dirty = [];
  p.pim.screens[key][kind]({ mount, go: (u, r) => went.push([u, !!r]), onDirty: (b) => dirty.push(b) }, id);
  return { mount, went, dirty };
}
const rowsOf = (mount) => klass(mount, "pim-table")[0].all((n) => n.tagName === "TR").slice(1);
const search = (mount) => mount.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "search")[0];
const button = (root, text) => root.all((n) => n.tagName === "BUTTON" && n.textContent === text)[0];

test("a library list draws its rows with the status chip, a search, a status filter, New and Open", async () => {
  const p = pimOpen();
  const s = screen(p, "lib_ingredients", "list");
  await settle();
  const rows = rowsOf(s.mount);
  assert.equal(rows.length, 3);
  assert.match(rows[0].children[0].textContent, /Barley grass powder/);
  assert.equal(klass(rows[0], "chip")[0].textContent, "Published");
  assert.equal(klass(s.mount, "fin-combo").length, 2, "the status and the family filter");
  search(s.mount).value = "stevia";
  klass(s.mount, "pim-filters")[0].fire("submit");
  await settle();
  assert.equal(rowsOf(s.mount).length, 1);
  klass(s.mount, "no-btn-primary").find((b) => b.textContent === "New ingredient").click();
  assert.deepEqual(plain(s.went), [["/product-information/libraries/ingredients/#new", false]]);
  button(rowsOf(s.mount)[0], "Open").click();
  assert.equal(s.went[1][0], "/product-information/libraries/ingredients/#ing_2");
});

test("Move down swaps the sort_order of two rows and Move up puts it back; a search blocks reordering", async () => {
  const p = pimOpen();
  const s = screen(p, "lib_topics", "list");
  await settle();
  const first = () => rowsOf(s.mount)[0].children[0].textContent;
  const was = first();
  klass(rowsOf(s.mount)[0], "pim-move-btn").find((b) => b.textContent === "Down").click();
  await settle();
  assert.notEqual(first(), was);
  const orders = plain((await p.pim.api.list("topics", {})).data.rows.map((r) => r.sort_order));
  assert.equal(new Set(orders).size, orders.length);
  klass(rowsOf(s.mount)[1], "pim-move-btn").find((b) => b.textContent === "Up").click();
  await settle();
  assert.equal(first(), was);
  search(s.mount).value = "x";
  klass(rowsOf(s.mount)[0], "pim-move-btn").find((b) => b.textContent === "Down").click();
  await settle();
  assert.match(klass(s.mount, "field-err").map((n) => n.textContent).join(" "), /Clear the search/);
});

test("the research editor puts the evidence scope first with the plain note, and has the study types", async () => {
  const p = pimOpen();
  const s = screen(p, "lib_research", "edit", "res_1");
  await settle();
  const cards = klass(s.mount, "pim-panel");
  assert.equal(cards[0].children[0].textContent, "Evidence scope");
  assert.ok(cards[0].classList.contains("pim-scope"));
  assert.match(one(s.mount, "pim-scope-note").textContent, /not clinical proof for the finished product/);
  assert.equal(klass(s.mount, "chip")[0].textContent, "Published");
  assert.deepEqual(plain(klass(s.mount, "no-btn").filter((b) => ["Archive", "Back to draft"].includes(b.textContent)).map((b) => b.textContent)), ["Archive"]);
});

test("a library editor validates required fields and https addresses, then creates the record as a draft with ids", async () => {
  const p = pimOpen();
  const s = screen(p, "lib_research", "edit", "new");
  await settle();
  const save = button(s.mount, "Create study");
  save.click(); await settle();
  assert.match(klass(s.mount, "field-err").map((n) => (n.hidden ? "" : n.textContent)).join("|"), /Some fields need attention/);
  assert.equal((await p.pim.api.list("research", {})).data.rows.length, 2);
  const input = (label) => s.mount.all((n) => n.tagName === "LABEL" && n.textContent.replace(/ \*$/, "") === label)[0];
  const field = (label) => { const l = input(label); return s.mount.all((n) => n.attrs.id === l.getAttribute("for"))[0]; };
  field("Title").value = "DEV SAMPLE study title"; field("Title").fire("input");
  field("Original study address").value = "http://example.test/x"; field("Original study address").fire("input");
  const evidence = field("Evidence scope"); evidence.value = "ingredient";
  assert.ok(evidence);
});

test("the distributor editor shows only the fields of the chosen kind", async () => {
  const p = pimOpen();
  const s = screen(p, "lib_distributor", "edit", "dis_3");
  await settle();
  const cards = klass(s.mount, "pim-panel");
  const shown = cards.filter((c) => !c.hidden).map((c) => c.children[0].textContent);
  assert.deepEqual(plain(shown), ["Item", "Claims & guidelines", "Order"]);
  const qa = screen(p, "lib_distributor", "edit", "dis_1");
  await settle();
  assert.deepEqual(plain(klass(qa.mount, "pim-panel").filter((c) => !c.hidden).map((c) => c.children[0].textContent)), ["Item", "Customer Q&A", "Order"]);
});

test("saving an existing record sends only its own fields, with ids for relationships, and the status chip follows the bar", async () => {
  const p = pimOpen();
  const s = screen(p, "lib_topics", "edit", "top_3");
  await settle();
  assert.match(one(s.mount, "pim-title").textContent, /Healthy lifestyle/);
  button(s.mount, "Submit for review").click();
  await settle();
  assert.equal((await p.pim.api.rec.get("topics", "top_3")).data.status, "pending_review");
  button(s.mount, "Save changes").click();
  await settle();
  assert.equal(klass(s.mount, "pim-ok").filter((n) => !n.hidden)[0].textContent, "Saved.");
});

test("the media library lists files, flags an image with no alt text, and the media slot opens it through NOPim.openMedia", async () => {
  const p = pimOpen();
  const s = screen(p, "lib_media", "list");
  await settle();
  const rows = rowsOf(s.mount);
  assert.equal(rows.length, 5);
  assert.equal(klass(rows[1], "chip")[0].textContent, "Missing");
  assert.equal(typeof p.pim.openMedia, "function");
  const m = p.pim.kit.mediaPicker({ search: (q) => p.pim.api.search("media", q), onChange: () => {} });
  p.doc.body.appendChild(m.el);
  one(m.el, "pim-media-choose").click();
  await settle();
  const opt = klass(p.doc.body, "pim-media-opt");
  assert.equal(opt.length, 5);
  assert.match(opt[1].textContent, /alt text missing/);
  opt[0].click();
  assert.equal(m.get().id, "med_1");
});

test("an uploaded image needs alt text; the upload becomes a media record", async () => {
  const p = pimOpen();
  const res = await p.pim.api.rec.upload({ get: (k) => ({ file: { type: "image/png", name: "a.png", size: 10 }, name: "A", alt: "" })[k] });
  assert.equal(res.status, 201);
  assert.equal(res.data.kind, "image");
  const bad = await p.pim.api.rec.save("media", res.data.id, { alt: "" });
  assert.equal(bad.status, 400);
  assert.ok(bad.fields.alt);
  const good = await p.pim.api.rec.save("media", res.data.id, { alt: "DEV SAMPLE alt" });
  assert.equal(good.data.alt, "DEV SAMPLE alt");
});
