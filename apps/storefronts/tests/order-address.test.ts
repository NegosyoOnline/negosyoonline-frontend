/* The Add shipping details form (ClickUp z8uq9mq7zw, ORDERS-ADD-SHIPPING-DETAILS / -WHO): order-address.js builds the buyer's address fields, hands the picker to pack-address.js
   (window.NOAddressPicker, ADDRESS-SHOPEE-PICKER), and its checks leave Province / City / Barangay / ZIP to the picker. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
import { OWNER_SCRIPTS, OWNER_STYLES, storeOrdersContent } from "../src/views/sante/owner.ts";
import { SALES_SCRIPTS, SALES_STYLES, salesContent } from "../src/views/sante/sales.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
type N = { getAttribute(k: string): string | null; all(t?: (n: unknown) => boolean): N[]; value: string; fire(t: string): void; classList: { contains(c: string): boolean } };
type Built = { node: N; check(): Record<string, string>; pickerOk(): boolean; hasPicker: boolean; body(): Record<string, string> };

function load(picker: { init(root: N): unknown } | null, withData = true) {
  const doc = makeDocument() as unknown as { createElement(t: string): N; querySelector: (s: string) => N | null };
  const src = doc.createElement("div");
  if (withData) for (const [k, v] of [["data-ph-provinces", "/p.json"], ["data-ph-cities", "/c.json"], ["data-ph-barangays", "/b.json"], ["data-zip-url", "/checkout/zip/"]]) (src as unknown as { setAttribute(k: string, v: string): void }).setAttribute(k, v);
  doc.querySelector = (s: string) => (s === "[data-ph-provinces]" && withData ? src : null);
  const window: Record<string, unknown> = {}; if (picker) window.NOAddressPicker = picker;
  const context = vm.createContext({ window, document: doc, setTimeout, clearTimeout, console });
  vm.runInContext(readFileSync(path.join(PUBLIC, "js", "order-address.js"), "utf8"), context, { filename: "order-address.js" });
  const OA = window.NOOrderAddress as { build(o: unknown): Built };
  return { OA, window };
}
const fill = (b: Built, vals: Record<string, string>) => { for (const [k, v] of Object.entries(vals)) { const i = b.node.all((n) => (n as N).getAttribute("id") === `x-${k}`)[0]; i.value = v; i.fire("input"); } };

test("with the picker: the form is handed to NOAddressPicker.init with the data files and the checkout ZIP route; the three place inputs are the fallback inside the picker's mount points", () => {
  let seen: N | null = null, ok = true;
  const { OA } = load({ init(root) { seen = root; return { check: () => ok }; } });
  const b = OA.build({ v: {}, errs: {}, idFor: (k: string) => `x-${k}` });
  assert.ok(seen && seen === b.node);
  assert.equal(b.node.getAttribute("data-ph-provinces"), "/p.json");
  assert.equal(b.node.getAttribute("data-zip-url"), "/checkout/zip/");
  for (const a of ["data-pp-pick-mount", "data-pp-pick-fallback", "data-pp-zip-field", "data-pp-zip-hint", "data-pp-pick-errors"]) assert.ok(b.node.all((n) => (n as { hasAttribute(k: string): boolean }).hasAttribute(a)).length === 1, a);
  assert.ok(b.hasPicker);
  assert.deepEqual(Object.keys(b.check()).sort(), ["landmark", "line", "receiver_mobile", "receiver_name"], "province, city, barangay and ZIP are the picker's to check");
  fill(b, { receiver_name: " Ana ", receiver_mobile: "917 555 0705", line: "12 Mabini", landmark: "Gate", province: "RIZAL", city: "ANTIPOLO", barangay: "SAN ROQUE", zip: "1870" });
  assert.equal(JSON.stringify(b.check()), "{}");
  assert.equal(b.pickerOk(), true);
  ok = false; assert.equal(b.pickerOk(), false, "an incomplete place or ZIP blocks the save (the picker shows its error or the ZIP pop-up)");
  assert.deepEqual({ ...b.body() }, { receiver_name: "Ana", receiver_mobile: "09175550705", line: "12 Mabini", province: "RIZAL", city: "ANTIPOLO", barangay: "SAN ROQUE", landmark: "Gate", zip: "1870" });
});

test("without the picker script or the data files: the three text inputs and a typed 4-digit ZIP stand in, all required", () => {
  for (const [p, d] of [[null, true], [{ init: () => ({ check: () => true }) }, false]] as const) {
    const { OA } = load(p as never, d);
    const b = OA.build({ v: {}, errs: {}, idFor: (k: string) => `x-${k}` });
    assert.equal(b.hasPicker, false);
    assert.deepEqual(Object.keys(b.check()).sort(), ["barangay", "city", "landmark", "line", "province", "receiver_mobile", "receiver_name", "zip"].sort());
    fill(b, { zip: "18A" }); assert.equal(b.check().zip, "Enter the 4-digit ZIP code.");
  }
});

test("the owner's Orders and the member's Sales load the picker: its sheet and script, the data files and the checkout ZIP route on the frame", () => {
  for (const [styles, scripts, frame] of [[OWNER_STYLES, OWNER_SCRIPTS, String(storeOrdersContent())], [SALES_STYLES, SALES_SCRIPTS, String(salesContent())]] as const) {
    assert.ok(styles.includes("css/pack-picker.css"));
    assert.ok(scripts.indexOf("js/pack-address.js") >= 0 && scripts.indexOf("js/pack-address.js") < scripts.indexOf("js/order-address.js"));
    assert.match(frame, /data-ph-provinces="\/assets\/sante\/data\/provinces\.json\?v=[0-9a-f]{8}"/);
    assert.match(frame, /data-zip-url="\/checkout\/zip\/"/);
    assert.doesNotMatch(frame, /data-pp-address/, "the frame is not a picker root: pack-address.js must not start on it");
  }
  assert.ok(OWNER_SCRIPTS.indexOf("js/order-address.js") < OWNER_SCRIPTS.indexOf("js/store-pack-orders.js"));
  assert.ok(SALES_SCRIPTS.indexOf("js/order-address.js") < SALES_SCRIPTS.indexOf("js/member-sales.js"));
});

test("the Orders / Sales forms keep the ZIP row hidden for a found (authoritative), idle or pending ZIP: .po-field{display:grid} must not beat the picker's hide rule; a city suggestion shows", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-orders.css"), "utf8");
  for (const st of ["authoritative", "idle", "pending"]) assert.ok(css.includes(`.sms-app .po-field.pp-pick-zip[data-zip-state="${st}"]`), st);
  const rule = css.split("\n").find((l) => l.includes('.pp-pick-zip[data-zip-state="authoritative"]')) ?? "";
  assert.match(rule, /\{display:none\}/);
  assert.ok(!rule.includes('data-zip-state="missing"') && !/data-zip-state="suggested"\]\s*,/.test(rule.replace(/\.pp-zip-note-mode\[data-zip-state="suggested"\]/, "")), "missing and a plain suggestion still show");
});

test("prefill puts the detail's address_prefill into the typed values: the receiver, the local mobile and the place for the picker, never over what is typed", () => {
  const { OA } = load({ init: () => ({ check: () => true }) });
  const api = OA as unknown as { prefill(v: Record<string, string>, pre: unknown): Record<string, string> };
  const pre = { receiver_name: "Ana Reyes", receiver_mobile: "+639175550705", line: "1 Rizal St", province: "RIZAL", city: "ANTIPOLO", barangay: "SAN ROQUE", landmark: "Gate", zip: "1870", extra: "x", n: 5 };
  const v = api.prefill({}, pre);
  assert.deepEqual({ ...v }, { receiver_name: "Ana Reyes", receiver_mobile: "917 555 0705", line: "1 Rizal St", province: "RIZAL", city: "ANTIPOLO", barangay: "SAN ROQUE", landmark: "Gate", zip: "1870" });
  assert.equal(api.prefill({}, { receiver_mobile: "09175550705" }).receiver_mobile, "917 555 0705");
  assert.equal(api.prefill({ receiver_name: "Typed" }, pre).receiver_name, "Typed");
  assert.deepEqual({ ...api.prefill({}, {}) }, {});
  assert.deepEqual({ ...api.prefill({}, null) }, {});
  const b = OA.build({ v, errs: {}, idFor: (k: string) => `x-${k}` });
  const val = (k: string) => b.node.all((n) => (n as N).getAttribute("id") === `x-${k}`)[0].value;
  assert.equal(val("receiver_name"), "Ana Reyes");
  assert.equal(val("receiver_mobile"), "917 555 0705");
  assert.equal(val("province"), "RIZAL");
  assert.equal(val("barangay"), "SAN ROQUE");
  assert.deepEqual({ ...b.body() }, { receiver_name: "Ana Reyes", receiver_mobile: "09175550705", line: "1 Rizal St", province: "RIZAL", city: "ANTIPOLO", barangay: "SAN ROQUE", landmark: "Gate", zip: "1870" });
});

test("both callers seed the opening form from the detail's address_prefill", () => {
  for (const f of ["store-pack-orders.js", "member-sales.js"]) assert.match(readFileSync(path.join(PUBLIC, "js", f), "utf8"), /OA\(\)\.prefill\(st\.v, .*address_prefill\)/, f);
});
