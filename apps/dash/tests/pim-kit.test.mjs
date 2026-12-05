/* Ported from apps/hq/tests/pim-kit.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* pim-kit.js: the repeatable-field editor (add, remove, duplicate, button, keyboard and drag reorder, expand and collapse, validation,
   enable toggle, read-only), the relationship picker, the status chip and editorial bar, and the accessible tabs. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, one, settle, plain } from "./pim-page.mjs";

const ITEM = [{ key: "text", label: "Highlight", type: "text", required: true, max: 20 }, { key: "icon", label: "Icon", type: "text" }];

function rep(p, extra = {}) {
  const seen = [];
  const ctl = p.pim.kit.repeatable({ itemLabel: "Highlight", item: ITEM, control: p.pim.controls.make, value: [{ text: "A" }, { text: "B" }, { text: "C" }], onChange: (l) => seen.push(plain(l)), ...extra });
  p.doc.body.appendChild(ctl.el);
  return { ctl, seen, order: () => plain(ctl.get().map((x) => x.text)) };
}
const btn = (ctl, cls, n) => klass(ctl.el, cls)[n];

test("a repeatable gives back the whole ordered list, each row enabled unless switched off", () => {
  const { ctl } = rep(pimOpen());
  assert.deepEqual(plain(ctl.get()), [{ text: "A", icon: "", enabled: true }, { text: "B", icon: "", enabled: true }, { text: "C", icon: "", enabled: true }]);
});

test("rows move with the Up and Down buttons; the first Up and the last Down are off", () => {
  const { ctl, order, seen } = rep(pimOpen());
  assert.equal(btn(ctl, "pim-up", 0).disabled, true);
  assert.equal(btn(ctl, "pim-down", 2).disabled, true);
  btn(ctl, "pim-down", 0).click();
  assert.deepEqual(order(), ["B", "A", "C"]);
  btn(ctl, "pim-up", 2).click();
  assert.deepEqual(order(), ["B", "C", "A"]);
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[1].map((x) => x.text), ["B", "C", "A"]);
});

test("Alt and the arrow keys on the handle move a row; the arrows alone do not", () => {
  const p = pimOpen();
  const { ctl, order } = rep(p);
  const handle = klass(ctl.el, "pim-handle");
  assert.ok(handle[0].getAttribute("aria-label").includes("Alt"));
  handle[1].fire("keydown", { key: "ArrowDown" });
  assert.deepEqual(order(), ["A", "B", "C"]);
  const e = handle[1].fire("keydown", { key: "ArrowDown", altKey: true });
  assert.equal(e.prevented, true);
  assert.deepEqual(order(), ["A", "C", "B"]);
  klass(ctl.el, "pim-handle")[1].fire("keydown", { key: "ArrowUp", altKey: true });
  assert.deepEqual(order(), ["C", "A", "B"]);
});

test("drag and drop reorders: a row dropped on the lower half of another goes after it", () => {
  const { ctl, order } = rep(pimOpen());
  const li = klass(ctl.el, "pim-item");
  li[0].fire("dragstart");
  assert.equal(li[0].classList.contains("is-dragging"), true);
  const over = li[2].fire("dragover", { clientY: 300 });
  assert.equal(over.prevented, true);
  assert.equal(li[2].classList.contains("drop-after"), true);
  li[2].fire("drop", { clientY: 300 });
  li[0].fire("dragend");
  assert.deepEqual(order(), ["B", "C", "A"]);
  const li2 = klass(ctl.el, "pim-item");
  li2[2].fire("dragstart");
  li2[0].fire("drop", { clientY: 100 });
  assert.deepEqual(order(), ["A", "B", "C"]);
});

test("duplicate puts a copy after the row, remove takes one out; max and min are held", () => {
  const { ctl, order } = rep(pimOpen(), { max: 4, min: 1 });
  btn(ctl, "pim-dup", 0).click();
  assert.deepEqual(order(), ["A", "A", "B", "C"]);
  assert.equal(btn(ctl, "pim-dup", 0).disabled, true);
  assert.equal(klass(ctl.el, "pim-rep-add")[0].disabled, true);
  btn(ctl, "pim-rm", 1).click();
  assert.deepEqual(order(), ["A", "B", "C"]);
  const one1 = rep(pimOpen(), { value: [{ text: "Only" }], min: 1 });
  assert.equal(btn(one1.ctl, "pim-rm", 0).disabled, true);
});

test("Add opens a new empty row, which is expanded; the count shows against the max", () => {
  const { ctl, seen } = rep(pimOpen(), { max: 5 });
  klass(ctl.el, "pim-rep-add")[0].click();
  assert.equal(ctl.items().length, 4);
  const last = ctl.items()[3];
  assert.equal(last.body.hidden, false);
  assert.equal(last.toggle.textContent, "Highlight 4");
  assert.equal(one(ctl.el, "pim-rep-count").textContent, "4 of 5");
  assert.equal(seen.length, 1);
});

test("rows expand and collapse, with aria-expanded kept", () => {
  const { ctl } = rep(pimOpen());
  const it = ctl.items()[0];
  assert.equal(it.body.hidden, true);
  assert.equal(it.toggle.getAttribute("aria-expanded"), "false");
  it.toggle.click();
  assert.equal(it.body.hidden, false);
  assert.equal(it.toggle.getAttribute("aria-expanded"), "true");
  it.toggle.click();
  assert.equal(it.body.hidden, true);
  ctl.expandAll(true);
  assert.ok(ctl.items().every((x) => !x.body.hidden));
});

test("the enable toggle sets enabled in the list and tells the page", () => {
  const { ctl, seen } = rep(pimOpen());
  const cb = klass(ctl.el, "pim-enable")[1].children[0];
  cb.checked = false;
  cb.fire("change");
  assert.equal(ctl.get()[1].enabled, false);
  assert.equal(ctl.get()[0].enabled, true);
  assert.equal(seen.length, 1);
  assert.equal(klass(ctl.el, "pim-item")[1].classList.contains("is-off"), true);
  const none = rep(pimOpen(), { enable: false });
  assert.equal("enabled" in none.ctl.get()[0], false);
});

test("validation: a required field and a length limit, each shown on its row, and the row opens", () => {
  const { ctl } = rep(pimOpen(), { value: [{ text: "" }, { text: "x".repeat(21) }, { text: "ok" }] });
  const message = ctl.validate();
  assert.equal(message, "Check the highlighted highlight fields.");
  const errs = klass(ctl.el, "field-err").filter((n) => !n.hidden).map((n) => n.textContent);
  assert.deepEqual(errs, ["Required.", "Use 20 characters or fewer."]);
  assert.equal(ctl.items()[0].body.hidden, false);
  assert.equal(ctl.items()[2].body.hidden, true);
  assert.equal(ctl.items()[0].ctl.text.input.getAttribute("aria-invalid"), "true");
  const good = rep(pimOpen());
  assert.equal(good.ctl.validate(), "");
});

test("read-only (an inherited field) turns every change off but still lets a row be opened", () => {
  const { ctl } = rep(pimOpen());
  ctl.setReadOnly(true);
  assert.equal(klass(ctl.el, "pim-rm")[0].disabled, true);
  assert.equal(klass(ctl.el, "pim-up")[1].disabled, true);
  assert.equal(klass(ctl.el, "pim-rep-add")[0].hidden, true);
  assert.equal(klass(ctl.el, "pim-handle")[0].disabled, true);
  assert.equal(ctl.items()[0].ctl.text.input.disabled, true);
  ctl.items()[0].toggle.click();
  assert.equal(ctl.items()[0].body.hidden, false);
  ctl.setReadOnly(false);
  assert.equal(klass(ctl.el, "pim-rep-add")[0].hidden, false);
});

test("the picker searches, picks, shows a chip, and removes it again", async () => {
  const p = pimOpen();
  const seen = [];
  const pick = p.pim.kit.picker({ kind: "ingredients", multi: true, debounce: 0, search: (q) => p.pim.api.search("ingredients", q), onChange: (v) => seen.push(plain(v)) });
  p.doc.body.appendChild(pick.el);
  pick.input.fire("focus");
  await settle();
  const panel = one(pick.el, "fin-combo-panel");
  const opts = klass(panel, "fin-combo-opt");
  assert.equal(opts.length, 3);
  assert.equal(pick.input.getAttribute("aria-expanded"), "true");
  opts[1].click();
  assert.deepEqual(plain(pick.get()), [{ id: "ing_2", label: "Stevia leaf extract (DEV SAMPLE)" }]);
  assert.equal(klass(pick.el, "pim-chip").length, 1);
  assert.equal(klass(panel, "fin-combo-opt")[1].classList.contains("is-selected"), true);
  pick.input.value = "barley";
  pick.input.fire("input");
  await settle();
  assert.equal(klass(panel, "fin-combo-opt").length, 1);
  pick.input.fire("keydown", { key: "ArrowDown" });
  pick.input.fire("keydown", { key: "Enter" });
  assert.equal(pick.get().length, 2);
  klass(pick.el, "pim-chip-x")[0].click();
  assert.deepEqual(plain(pick.get()).map((x) => x.id), ["ing_1"]);
  assert.equal(seen.length, 3);
});

test("a single-choice picker replaces its choice, Escape closes the list, read-only hides the search", async () => {
  const p = pimOpen();
  const pick = p.pim.kit.picker({ kind: "categories", multi: false, debounce: 0, search: (q) => p.pim.api.search("categories", q) });
  p.doc.body.appendChild(pick.el);
  pick.input.fire("focus");
  await settle();
  klass(pick.el, "fin-combo-opt")[0].click();
  pick.input.fire("focus");
  await settle();
  klass(pick.el, "fin-combo-opt")[1].click();
  assert.equal(pick.get().id, "cat_2");
  pick.input.fire("focus");
  await settle();
  const e = pick.input.fire("keydown", { key: "Escape" });
  assert.equal(e.prevented, true);
  assert.equal(pick.input.getAttribute("aria-expanded"), "false");
  pick.setReadOnly(true);
  assert.equal(one(pick.el, "fin-combo").hidden, true);
  assert.equal(klass(pick.el, "pim-chip-x")[0].disabled, true);
});

test("the status chip and the editorial bar: dates, who, and one button per allowed next status; no reviewer role", () => {
  const p = pimOpen();
  const moves = [];
  const bar = p.pim.kit.editorialBar({ onTransition: (to) => moves.push(to) });
  p.doc.body.appendChild(bar.el);
  bar.render({ status: "draft", meta: { created_at: "2026-12-04T09:00:00+08:00", created_by: "sample.staff", updated_at: "2026-12-04T09:00:00+08:00", updated_by: "sample.staff" } });
  assert.equal(one(bar.el, "chip").textContent, "Draft");
  assert.equal(one(bar.el, "pim-bar-meta").textContent, "Created Dec 4, 2026 by sample.staff · Updated Dec 4, 2026 by sample.staff");
  const actions = () => klass(one(bar.el, "pim-bar-actions"), "no-btn").map((b) => b.textContent);
  assert.deepEqual(plain(actions()), ["Submit for review"]);
  klass(bar.el, "no-btn")[0].click();
  assert.deepEqual(moves, ["pending_review"]);
  bar.render({ status: "published", meta: {} });
  assert.deepEqual(plain(actions()), ["Archive"]);
  assert.equal(one(bar.el, "chip").classList.contains("chip-ok"), true);
  bar.render({ status: "pending_review", meta: {} });
  assert.deepEqual(plain(actions()), ["Approve", "Back to draft"]);
  assert.equal(one(bar.el, "pim-bar-slot").children.length, 1, "PIM-C: a pointer to the review queue while pending");
  bar.render({ status: "approved", meta: {} });
  assert.equal(one(bar.el, "pim-bar-slot").children.length, 0);
  assert.equal(p.pim.kit.statusChip("approved").classList.contains("chip-info"), true);
});

test("tabs: roving tabindex, Left and Right wrap, Home and End jump, aria-selected follows", () => {
  const p = pimOpen();
  const chosen = [];
  const t = p.pim.kit.tabs({ tabs: [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }], onSelect: (id) => chosen.push(id), name: "t" });
  p.doc.body.appendChild(t.list);
  t.select("a");
  const [a, b, c] = t.list.children;
  assert.equal(t.list.getAttribute("role"), "tablist");
  assert.deepEqual([a, b, c].map((x) => x.getAttribute("tabindex")), ["0", "-1", "-1"]);
  a.fire("keydown", { key: "ArrowRight" });
  assert.equal(b.getAttribute("aria-selected"), "true");
  assert.equal(p.doc.activeElement, b);
  b.fire("keydown", { key: "End" });
  assert.equal(t.current(), "c");
  c.fire("keydown", { key: "ArrowRight" });
  assert.equal(t.current(), "a");
  a.fire("keydown", { key: "ArrowLeft" });
  assert.equal(t.current(), "c");
  c.fire("keydown", { key: "Home" });
  assert.equal(t.current(), "a");
  assert.equal(b.getAttribute("aria-controls"), "t-panel-b");
  assert.equal(chosen.length, 6);
});

test("the dialog traps Tab, closes on Escape and gives the focus back", () => {
  const p = pimOpen();
  const opener = p.doc.createElement("button");
  p.doc.body.appendChild(opener);
  opener.focus();
  let closed = 0;
  const d = p.pim.kit.dialog({ title: "Hello", onClose: () => closed++, build: (body, foot) => { const b = p.doc.createElement("button"); body.appendChild(b); foot.appendChild(p.doc.createElement("button")); } });
  assert.equal(p.doc.body.classList.contains("modal-open"), true);
  const dlg = one(d.el, "modal-box");
  assert.equal(dlg.getAttribute("role"), "dialog");
  assert.equal(dlg.getAttribute("aria-modal"), "true");
  const buttons = klass(d.el, "modal-box")[0].all((n) => n.tagName === "BUTTON");
  p.doc.activeElement = buttons[buttons.length - 1];
  const e = p.doc.fire("keydown", { key: "Tab" });
  assert.equal(e.prevented, true);
  assert.equal(p.doc.activeElement, buttons[0]);
  p.doc.fire("keydown", { key: "Escape" });
  assert.equal(closed, 1);
  assert.equal(p.doc.body.classList.contains("modal-open"), false);
  assert.equal(p.doc.activeElement, opener);
});

test("the media slot picks from the library dialog, or from a page's own uploader when one is set", async () => {
  const p = pimOpen();
  const seen = [];
  const m = p.pim.kit.mediaPicker({ search: (q) => p.pim.api.search("media", q), onChange: (v) => seen.push(plain(v)) });
  p.doc.body.appendChild(m.el);
  assert.equal(one(m.el, "pim-media-name").textContent, "No image chosen");
  one(m.el, "pim-media-choose").click();
  await settle();
  const opt = klass(p.doc.body, "pim-media-opt");
  assert.equal(opt.length, 5);
  opt[0].click();
  assert.deepEqual(plain(m.get()), { id: "med_1", key: "media/med_1/sample-canister-photo-dev-sample-", kind: "image", name: "Sample canister photo (DEV SAMPLE)" });
  assert.equal(one(m.el, "pim-media-name").textContent, "Sample canister photo (DEV SAMPLE)");
  p.pim.openMedia = (done) => done({ id: "up_1", name: "Uploaded" });
  one(m.el, "pim-media-choose").click();
  assert.equal(m.get().id, "up_1");
  m.set(null);
  assert.equal(m.get(), null);
  assert.equal(seen.length, 2);
});
