/* The member Prospects "All funnels" filter (ClickUp z8uq9mymqj): always the house dropdown, also on an account with no prospects yet, and read-only. pack-partnership.js runs over a small stand-in document. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";

const JS = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "pack-partnership.js"), "utf8");

/* eslint-disable @typescript-eslint/no-explicit-any */
function load(funnels: string[] | null) {
  const doc = makeDocument() as any;
  const create = doc.createElement;
  doc.createElement = (tag: string) => Object.defineProperty(create(tag), "className", { set(v: string) { this.setAttribute("class", v); } }); // mk() sets className
  const root = doc.createElement("div"), fsel = doc.createElement("div"), select = doc.createElement("select");
  select.setAttribute("id", "phq-funnel"); select.value = "";
  for (const [v, t] of [["", "All funnels"], ["pack_page", "Membership Pack page"], ["upgrade_sale", "Upgrade Sale"]]) {
    const o = doc.createElement("option"); o.setAttribute("value", v); o.textContent = t; select.appendChild(o);
  }
  root.appendChild(fsel); fsel.appendChild(select);
  const rows = (funnels ?? []).map((f) => { const r = doc.createElement("tr"); r.setAttribute("data-funnel", f); return r; });
  const body = funnels === null ? null : { querySelectorAll: () => rows };
  root.querySelector = (s: string) => (s === "[data-phq-funnel='prospects']" ? select : s === "[data-phq-body='prospects']" ? body : null);
  root.querySelectorAll = () => [];
  doc.querySelector = (s: string) => (s === ".phq" ? root : null);
  doc.createElement = ((make) => (tag: string) => Object.assign(make(tag), { getBoundingClientRect: () => ({ top: 100, bottom: 144, left: 0, width: 210 }), click() { (this as any).fire("click"); } }))(doc.createElement);
  vm.runInNewContext(JS, { document: doc, window: { innerHeight: 800, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) }, location: { hash: "", search: "" }, Event: class { type: string; constructor(t: string) { this.type = t; } }, console });
  select.dispatchEvent = (e: { type: string }) => select.fire(e.type);
  const byClass = (c: string) => fsel.all((n: any) => n.classList.contains(c));
  return { rows, select, fsel, input: byClass("ib-combo-input")[0], wrap: byClass("ib-combo")[0], box: byClass("ib-combo-box")[0], options: () => byClass("ib-combo-opt"), open: () => byClass("ib-combo")[0].classList.contains("is-open") };
}

for (const [what, funnels] of [["no prospects yet (no table)", null], ["prospects", ["pack_page", "upgrade_sale"]]] as const) {
  test(`the funnel is the house dropdown with ${what}: the native select is hidden behind a read-only box showing All funnels`, () => {
    const d = load(funnels as string[] | null);
    assert.ok(d.input, "combo built");
    assert.ok(d.select.classList.contains("ib-combo-native"));
    assert.equal(d.select.getAttribute("tabindex"), "-1");
    assert.equal(d.input.readOnly, true);
    assert.equal(d.input.getAttribute("inputmode"), "none");
    assert.equal(d.input.value, "All funnels");
    assert.equal(d.input.listeners.input, undefined); // no typing filter
    d.input.fire("keydown", { key: "u" });
    assert.equal(d.input.value, "All funnels");
    d.box.fire("click");
    assert.equal(d.open(), true);
    assert.deepEqual(d.options().map((o: any) => o.textContent), ["All funnels", "Membership Pack page", "Upgrade Sale"]);
  });
}

test("the read-only funnel by keyboard: Enter, Space and arrows open it, arrows move, Enter or Space picks, Escape and Tab close; the rows filter as before", () => {
  const d = load(["pack_page", "upgrade_sale"]);
  const key = (k: string) => d.input.fire("keydown", { key: k, stopPropagation() {} });
  for (const k of ["Enter", " ", "ArrowDown", "ArrowUp"]) {
    assert.equal(key(k).prevented, true, k);
    assert.equal(d.open(), true, k);
    assert.equal(key("Escape").prevented, true);
    assert.equal(d.open(), false);
  }
  key(" "); key("Tab");
  assert.equal(d.open(), false);
  key("Enter"); key("ArrowDown"); key("ArrowDown"); key(" ");
  assert.equal(d.select.value, "pack_page");
  assert.equal(d.input.value, "Membership Pack page");
  assert.deepEqual(d.rows.map((r: any) => r.hidden), [false, true]);
  key("Enter"); key("ArrowUp"); key("Enter");
  assert.equal(d.select.value, "upgrade_sale");
  assert.deepEqual(d.rows.map((r: any) => r.hidden), [true, false]);
  key("Enter"); key("ArrowDown"); key("Enter");
  assert.equal(d.select.value, "");
  assert.deepEqual(d.rows.map((r: any) => r.hidden), [false, false]);
});

test("TWC dark mode: member-twc.css gives the Partnership screens a dark navy tint, light ink and a light blue --link, readable on the funnel box, the chips and the selected row", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "member-twc.css"), "utf8");
  const block = css.match(/html\[data-theme="dark"\] body\.twc-brand \.phq \.sms-app \{([^}]*)\}/)?.[1] ?? "";
  const token = (name: string) => block.match(new RegExp(`${name}: (#[0-9a-f]{6});`))?.[1] ?? "";
  const lum = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const tint = token("--sante-green-tint");
  assert.ok(ratio("#e6ede9", tint) >= 4.5, "box and chip text (--text in dark) on the tint");
  assert.ok(ratio(token("--sante-green-ink"), tint) >= 4.5);
  assert.equal(token("--sante-highlight-bg"), tint);
  assert.ok(ratio(token("--link"), "#17201b") >= 4.5, "--link on the dark card");
  const on = css.match(/\.ct-seg-b\.is-on \{ background: (#[0-9a-f]{6}); color: #fff; \}/)?.[1] ?? "";
  assert.ok(ratio("#ffffff", on) >= 4.5, "the selected chip");
  const badge = css.match(/html\[data-theme="dark"\] body\.twc-brand \.phq \.sec-count \{ color: (#[0-9a-f]{6}); \}/)?.[1] ?? "";
  for (const bg of ["#22302a", "#17201b"]) assert.ok(ratio(badge, bg) >= 4.5, "the menu count badges, resting and on the open item");
});
