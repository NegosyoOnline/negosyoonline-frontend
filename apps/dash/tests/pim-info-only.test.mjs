/* PIC-EDITOR-INFO-ONLY (ClickUp z8uq9mv5n5): the editor fields of an info-only PIC product (a variant with no catalog product): a category's `tab`, a variant's own
   `sku`, `image_key` and `shop_sku` (an override), and the new-variant dialog's info_only switch. The backend is the PIM API of apps/education (feat/pic-partner-brands-be:
   staff_kinds.py: tab on categories; info_only, sku, image_key and overrides.shop_sku on variants; product is null). A catalog-linked variant is edited as before. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, settle, plain, klass } from "./pim-page.mjs";

const FAMILY = { id: 3, label: "F", status: "draft", slug: "f", name: "F", category: { id: 1, label: "Cat" }, category_id: 1 };
const INFO = { id: 9, label: "Nutri-del", status: "draft", slug: "nutri-del", family_id: 3, family: { id: 3, label: "F" }, category: { id: 1, label: "Cat" }, category_name: "Cat",
  info_only: true, product: null, sku: "NUTR01", image_key: "pic/nutri.png", overrides: { shop_sku: "NUTR99" }, fields: {}, inherited: {} };
const LINKED = { id: 2, label: "P", status: "draft", slug: "p", family_id: 3, family: { id: 3, label: "F" }, category: { id: 1, label: "Cat" }, category_name: "Cat",
  info_only: false, product: { id: "prd_1", code: "SPHN01009", name: "P" }, sku: "SPHN01009", overrides: {}, fields: {}, inherited: {} };
const MEDIA = { rows: [{ id: 5, key: "pic/nutri.png", name: "Nutri photo", alt: "", kind: "image" }], next: null };
const reply = (rec, sent) => (c) => {
  if (c.method === "POST" || c.method === "PATCH") sent.push(c);
  if (/\/pim\/media\/?(\?|$)/.test(c.url) && c.method === "GET") return [200, MEDIA];
  if (/\/pim\/families\//.test(c.url)) return [200, FAMILY];
  if (/\/pim\/categories\//.test(c.url)) return [200, { id: 1, label: "Cat", status: "draft", slug: "cat", name: "Cat", icon: "leaf", order: 1, tab: "partner" }];
  return [200, rec];
};
const slotsOf = async (rec) => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: reply(rec, sent) });
  const got = (await p.pim.api.get("variant", String(rec.id))).data;
  const ed = p.pim.editor.open({ scope: "variant", record: got });
  p.doc.body.appendChild(ed.el);
  return { p, ed, sent, got };
};

/* ---- the wire ---- */
test("an info-only variant is read with its own sku, photo and shop code (from overrides); a catalog-linked one has no photo or shop code", async () => {
  const { got } = await slotsOf(INFO);
  assert.equal(got.info_only, true);
  assert.equal(got.sku, "NUTR01");
  assert.equal(got.image.key, "pic/nutri.png");
  assert.equal(got.image.name, "Nutri photo");
  assert.equal(got.shop_sku, "NUTR99");
  assert.equal(got.name, "Nutri-del");
  const linked = (await slotsOf(LINKED)).got;
  assert.equal(linked.info_only, false);
  assert.equal(linked.shop_sku, "");
  assert.equal("image" in linked, false);
});

test("an info-only variant saves sku, image_key and the shop code as overrides.shop_sku; an empty shop code resets the override", async () => {
  const { p, sent } = await slotsOf(INFO);
  await p.pim.api.save("variant", "9", { slug: "nutri-del", sku: "NUTR02", image: { id: "5", key: "pic/nutri.png" }, shop_sku: "NUTR98", overrides: {} });
  const body = plain(sent[0].body);
  assert.equal(body.sku, "NUTR02");
  assert.equal(body.image_key, "pic/nutri.png");
  assert.deepEqual(body.overrides, { shop_sku: "NUTR98" });
  assert.equal("shop_sku" in body, false);
  assert.equal("name" in body, false);
  await p.pim.api.save("variant", "9", { slug: "nutri-del", shop_sku: "  ", overrides: {} });
  assert.deepEqual(plain(sent[1].body).overrides, { shop_sku: null });
});

test("a save that does not name the new fields sends none of them (a catalog-linked variant is written as before)", async () => {
  const { p, sent } = await slotsOf(LINKED);
  await p.pim.api.save("variant", "2", { slug: "p", sku: "SPHN01009", overrides: { nutrition_serving: "2 scoops" } });
  const body = plain(sent[0].body);
  assert.equal("image_key" in body, false);
  assert.equal("info_only" in body, false);
  assert.equal("shop_sku" in (body.overrides || {}), false);
});

test("a new info-only variant sends info_only with its sku; a new catalog variant does not", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: reply(INFO, sent) });
  await p.pim.api.newVariantFromFamily("3", { slug: "nutri-del", sku: "NUTR01", info_only: true });
  assert.deepEqual(plain(sent[0].body), { slug: "nutri-del", sku: "NUTR01", info_only: true });
  await p.pim.api.newVariantFromFamily("3", { slug: "x", sku: "SPHN01009" });
  assert.equal("info_only" in plain(sent[1].body), false);
});

test("a category reads and writes its tab", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: reply(INFO, sent) });
  assert.equal((await p.pim.api.get("category", "1")).data.tab, "partner");
  await p.pim.api.save("category", "1", { name: "Cat", slug: "cat", tab: "sante" });
  assert.equal(plain(sent[0].body).tab, "sante");
});

test("a server error on shop_sku or image_key is shown on those fields", async () => {
  const p = pimOpen({ fake: false, answers: () => [400, { error: { code: "invalid_request", message: "No.", fields: { "overrides.shop_sku": ["Use 3 to 64 upper-case letters and digits."], image_key: ["Bad"] } } }] });
  const res = await p.pim.api.save("variant", "9", { slug: "s", overrides: {} });
  assert.deepEqual(Object.keys(plain(res.fields)).sort(), ["image", "shop_sku"]);
});

/* ---- the variant editor ---- */
test("an info-only variant editor shows the photo and the shop code, an editable SKU and no name; the SKU follows the API's 3 to 64 letters and digits", async () => {
  const { ed } = await slotsOf(INFO);
  assert.ok(ed.slots.image && ed.slots.shop_sku, "the photo and the shop code are on the editor");
  assert.equal(ed.slots.shop_sku.control.get(), "NUTR99");
  assert.equal(ed.slots.image.control.get().key, "pic/nutri.png");
  assert.equal(ed.slots.sku.control.input.disabled, false);
  assert.equal(ed.el.all((n) => n.classList.contains("pim-lock-note")).length, 0);
  assert.equal(ed.slots.name, undefined, "an info-only variant is named by its family");
  ed.slots.sku.control.set("ab");
  assert.match(ed.slots.sku.row.validate(), /3 to 64/);
  ed.slots.sku.control.set("nutr01");
  assert.equal(ed.slots.sku.row.validate(), "");
  ed.slots.sku.control.set("");
  assert.equal(ed.slots.sku.row.validate(), "", "a blank SKU is allowed: the shop link then comes from the shop code");
});

test("the payload of an info-only variant carries sku, photo and shop code; a catalog-linked variant has neither field and its SKU stays locked", async () => {
  const { ed } = await slotsOf(INFO);
  ed.slots.shop_sku.control.set("NUTR55");
  const body = plain(ed.payload());
  assert.equal(body.sku, "NUTR01");
  assert.equal(body.shop_sku, "NUTR55");
  assert.equal(body.image.key, "pic/nutri.png");
  const linked = (await slotsOf(LINKED)).ed;
  assert.equal(linked.slots.image, undefined);
  assert.equal(linked.slots.shop_sku, undefined);
  assert.ok(linked.slots.name, "a catalog-linked variant keeps its name");
  assert.equal(linked.slots.sku.control.input.disabled, true);
  assert.match(linked.el.all((n) => n.classList.contains("pim-lock-note"))[0].textContent, /cannot be changed/);
  const lb = plain(linked.payload());
  assert.equal("image" in lb, false);
  assert.equal("shop_sku" in lb, false);
});

test("the shop code must be 3 to 64 letters and digits", async () => {
  const { ed } = await slotsOf(INFO);
  ed.slots.shop_sku.control.set("a b");
  assert.match(ed.slots.shop_sku.row.validate(), /3 to 64/);
  ed.slots.shop_sku.control.set("nutr99");
  assert.equal(ed.slots.shop_sku.row.validate(), "");
  ed.slots.shop_sku.control.set("");
  assert.equal(ed.slots.shop_sku.row.validate(), "");
});

/* ---- the new variant dialog ---- */
test("the new variant dialog can make an info-only variant: a switch, a SKU that may be blank, info_only sent", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: reply(INFO, sent) });
  const made = [];
  p.pim.editor.newVariantDialog({ familyId: "3", onCreated: (v) => made.push(v.id) });
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  const go = () => dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Create variant")[0].click();
  const [sku, slug] = dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "text");
  const sw = dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox")[0];
  assert.ok(sw, "the info-only switch");
  slug.value = "nutri-del"; slug.fire("input");
  go(); await settle();
  assert.equal(sent.length, 0, "a catalog variant needs its SKU");
  sw.checked = true; sw.fire("change");
  go(); await settle();
  assert.equal(made.length, 1);
  assert.deepEqual(plain(sent[0].body), { slug: "nutri-del", variant_label: "", packaging: "", sku: "", info_only: true });
  void sku;
});

test("a catalog variant made from the dialog is sent as before (no info_only)", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: reply(LINKED, sent) });
  p.pim.editor.newVariantDialog({ familyId: "3", onCreated: () => {} });
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  const [sku, slug] = dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "text");
  sku.value = "SPHN01009"; sku.fire("input");
  slug.value = "p"; slug.fire("input");
  dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Create variant")[0].click();
  await settle();
  assert.deepEqual(plain(sent[0].body), { slug: "p", variant_label: "", packaging: "", sku: "SPHN01009" });
});

/* ---- the category editor ---- */
test("the category editor has a Tab choice in the house dropdown (never a native select), saved with the category", async () => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: reply(INFO, sent) });
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  p.pim.screens.categories.edit({ mount, go: () => {}, onDirty: () => {} }, "1");
  await settle();
  assert.equal(klass(mount, "fin-combo").length >= 2, true, "the Icon and the Tab are house dropdowns");
  const labels = mount.all((n) => n.tagName === "LABEL").map((n) => n.textContent);
  assert.ok(labels.includes("Tab *"));
  const sel = mount.all((n) => n.tagName === "SELECT").find((s) => s.all((o) => o.tagName === "OPTION").some((o) => o.textContent === "Partner brands"));
  assert.ok(sel, "the Tab select has Santé products and Partner brands");
  assert.deepEqual(plain(sel.all((o) => o.tagName === "OPTION").map((o) => o.textContent)), ["Santé products", "Partner brands"]);
  assert.equal(sel.value, "partner");
  sel.value = "sante";
  mount.all((n) => n.tagName === "BUTTON" && n.textContent === "Save changes")[0].click();
  await settle();
  assert.equal(plain(sent[0].body).tab, "sante");
});

/* ---- the Duplicate dialog ---- */
const dupDialog = (info) => {
  const sent = [];
  const p = pimOpen({ fake: false, answers: reply(info ? INFO : LINKED, sent) });
  p.pim.editor.newVariantDialog({ duplicateOf: info ? "9" : "2", infoOnly: info, onCreated: () => {} });
  const dlg = klass(p.doc.body, "pim-dialog")[0];
  const [sku, slug] = dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "text");
  const go = () => dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Create variant")[0].click();
  const text = dlg.all((n) => n.classList.contains("hint")).map((n) => n.textContent).join(" ");
  return { p, dlg, sku, slug, go, sent, text };
};

test("duplicating an info-only variant: the SKU is optional, 3 to 64 letters and digits, and there is no catalog-SKU hint", async () => {
  const { dlg, sku, slug, go, sent, text } = dupDialog(true);
  assert.doesNotMatch(text, /catalog product that has this SKU/);
  assert.match(text, /info-only/i);
  assert.equal(dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox").length, 0, "no switch: the copy is info-only already");
  assert.equal(dlg.all((n) => n.tagName === "LABEL").some((l) => l.textContent === "SKU"), true, "no required star");
  slug.value = "nutri-del-2"; slug.fire("input");
  sku.value = "ab"; sku.fire("input");
  go(); await settle();
  assert.equal(sent.length, 0);
  assert.ok(dlg.all((n) => n.classList.contains("field-err") && !n.hidden && /3 to 64/.test(n.textContent)).length === 1);
  sku.value = ""; sku.fire("input");
  go(); await settle();
  assert.equal(plain(sent[0].body).sku, "");
  assert.match(sent[0].url, /variants\/9\/duplicate/);
});

test("duplicating a catalog-linked variant keeps its required SKU and the catalog-SKU hint", async () => {
  const { dlg, slug, go, sent, text } = dupDialog(false);
  assert.match(text, /catalog product that has this SKU/);
  assert.equal(dlg.all((n) => n.tagName === "LABEL").some((l) => l.textContent === "SKU *"), true);
  slug.value = "p-2"; slug.fire("input");
  go(); await settle();
  assert.equal(sent.length, 0, "a blank SKU is refused");
});
