/* SANTE-USERNAME-LOWERCASE (ClickUp z8uq9m92fv): pack-username-lc.js lowercases the Santé username fields as typed (caret kept) and on submit, and the
   three forms that carry those fields load it. The scripts run in a small stand-in browser. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

const JS = path.join(import.meta.dirname, "..", "public", "assets", "sante", "js");
type Handler = (e: Record<string, unknown>) => void;

function field(name: string, value: string) {
  const f = { tagName: "INPUT", name, value, selectionStart: value.length, selectionEnd: value.length, ranges: [] as number[][],
    setSelectionRange(a: number, b: number) { f.ranges.push([a, b]); } };
  return f;
}
function run() {
  const on: Record<string, Handler> = {};
  const document = { addEventListener: (t: string, h: Handler) => { on[t] = h; } };
  vm.runInNewContext(readFileSync(path.join(JS, "pack-username-lc.js"), "utf8"), { document });
  return on;
}

test("typing or pasting capitals gives lowercase, keeps the caret, and leaves other fields alone", () => {
  const on = run(), u = field("desired_username", "ESaron11"), other = field("first_name", "Ana");
  u.selectionStart = u.selectionEnd = 3;
  on.input({ target: u }); assert.equal(u.value, "esaron11"); assert.deepEqual(u.ranges, [[3, 3]]);
  on.input({ target: other }); assert.equal(other.value, "Ana");
  const alt = field("alternate_username", "EmmanuelSaron11"); on.input({ target: alt }); assert.equal(alt.value, "emmanuelsaron11");
});

test("the submit lowercases both fields once more", () => {
  const on = run(), u1 = field("desired_username", "ESaron11"), u2 = field("alternate_username", "EmmanuelSaron11");
  on.submit({ target: { elements: { desired_username: u1, alternate_username: u2 } } });
  assert.deepEqual([u1.value, u2.value], ["esaron11", "emmanuelsaron11"]);
});

test("the details gate checks the lowercased value, so uppercase typing is never rejected for its case", () => {
  const src = readFileSync(path.join(JS, "pack-details-gate.js"), "utf8");
  assert.match(src, /\^\[a-z0-9\]\+\$/); assert.doesNotMatch(src, /a-zA-Z0-9/);
  assert.match(src, /toLowerCase\(\)/);
});

test("the owner entry form lowercases as typed and on save, and says lowercase in its hint", () => {
  const src = readFileSync(path.join(JS, "store-pack-orders.js"), "utf8");
  assert.match(src, /8 to 20 lowercase letters or numbers\./);
  assert.match(src, /desired_username: an\(st\.u1\), alternate_username: an\(st\.u2\)/);
});

test("the shared helper keeps a-z and 0-9 only: symbols, spaces, punctuation and accents go as typed or pasted, and the caret follows", () => {
  const on = run(), u = field("desired_username", "Radfadfasf23123!!!!!"), alt = field("alternate_username", "E Saron.11");
  on.input({ target: u }); on.input({ target: alt });
  assert.equal(u.value, "radfadfasf23123"); assert.equal(alt.value, "esaron11");
  const acc = field("desired_username", "Ángel!x"); acc.selectionStart = acc.selectionEnd = 6; on.input({ target: acc });
  assert.equal(acc.value, "ngelx"); assert.deepEqual(acc.ranges, [[4, 4]]);
  const sub = field("alternate_username", "Ana Cruz-9"); on.submit({ target: { elements: { alternate_username: sub } } });
  assert.equal(sub.value, "anacruz9");
});

test("the Mark as Registered radios are styled explicitly: navy filled when checked, and no focus, hover or active halo or ring", () => {
  const css = readFileSync(path.join(JS, "..", "css", "pack-store-orders.css"), "utf8");
  assert.match(css, /\.sms-app \.rg-radio input\{[^}]*appearance:none[^}]*border:2px solid var\(--link\)/);
  assert.match(css, /\.sms-app \.rg-radio input:checked\{background:radial-gradient\(circle,#fff 0 3px,var\(--link\) 4px\)\}/);
  assert.match(css, /\.sms-app \.rg-radio input:focus-visible,\.sms-app \.rg-radio input:active\{outline:none;box-shadow:none/);
  assert.doesNotMatch(css, /\.rg-radio input:focus-visible\{[^}]*(outline: ?2px|box-shadow: ?0)/);
  assert.match(css, /\.sms-app \.rg-radio\{[^}]*min-height:40px/);
});

test("the Mark as Registered popup spacing: every visible gap is 20px (rows of 40px carry 10px, so the margins beside them are 10px)", () => {
  const css = readFileSync(path.join(JS, "..", "css", "pack-store-orders.css"), "utf8");
  assert.match(css, /\.sms-app \.rg-form\{display:grid;gap:0;/);
  assert.match(css, /\.sms-app \.rg-rule-head\{margin:0 0 20px\}/);
  assert.match(css, /\.sms-app \.rg-radio-title\{margin:0 0 10px;/);
  assert.match(css, /\.sms-app \.rg-radios\{margin-bottom:10px\}/);
  assert.match(css, /\.sms-app \.rg-form > \.rg-hint,\.sms-app \.rg-form > \.rg-err\{margin-top:20px\}/);
  assert.match(css, /\.sms-app \.rg-radios \+ \.rg-hint,[^{]*\{margin-top:0\}/);
  assert.match(css, /\.sms-app \.rg-actions-c\{justify-content:center;margin-top:20px\}/);
  assert.match(css, /\.sms-app \.rg-other\{display:grid;gap:6px\}/);
});
