/* The My Purchases receipt modal (ClickUp z8uq9mpxgr, ruling SANTE-MY-PURCHASES-TWC-UI): the shell markup, the JSON block, and the script run
   against a small fake page (no browser): open from [data-mp-receipt], the card's text, Esc / X / backdrop close, the Tab trap, focus return,
   Print, the missing-order message, and the file rules (textContent only, no reorder). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { RECEIPT_SCRIPTS, RECEIPT_STYLES, receiptModal, receiptsData, type ReceiptData } from "../src/views/sante/pack-receipt.ts";
import { asset } from "../src/lib/assets.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const SCRIPT = readFileSync(path.join(PUBLIC, "js", "pack-receipt.js"), "utf8");
const SHEET = readFileSync(path.join(PUBLIC, "css", "pack-receipt.css"), "utf8");

/* ---- a small fake DOM: only what the script uses ---- */
/* eslint-disable @typescript-eslint/no-explicit-any */
class Node_ {
  doc: Doc; tag: string; attrs: Record<string, string> = {}; kids: Node_[] = []; parent: Node_ | null = null; own = ""; hidden = false;
  listeners: Record<string, ((e: any) => void)[]> = {};
  constructor(tag: string, doc: Doc) { this.tag = tag; this.doc = doc; }
  setAttribute(k: string, v: string) { this.attrs[k] = String(v); }
  getAttribute(k: string) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k: string) { return k in this.attrs; }
  appendChild(n: Node_) { n.parent = this; this.kids.push(n); return n; }
  removeChild(n: Node_) { this.kids = this.kids.filter((k) => k !== n); n.parent = null; return n; }
  get firstChild() { return this.kids[0] ?? null; }
  get children() { return this.kids; }
  set textContent(v: string) { this.own = String(v); this.kids = []; }
  get textContent(): string { return this.own + this.kids.map((k) => k.textContent).join(""); }
  get classList() {
    const set = (v: string[]) => this.setAttribute("class", v.join(" "));
    const cur = () => (this.attrs.class ?? "").split(" ").filter(Boolean);
    return { add: (c: string) => set([...new Set([...cur(), c])]), remove: (c: string) => set(cur().filter((x) => x !== c)), contains: (c: string) => cur().includes(c) };
  }
  contains(n: Node_ | null): boolean { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
  focus() { this.doc.activeElement = this; }
  addEventListener(t: string, f: (e: any) => void) { (this.listeners[t] ??= []).push(f); }
  matches(sel: string): boolean { return sel.split(",").some((s) => { const m = /^\[([a-z-]+)(?:="([^"]*)")?\]$/.exec(s.trim()); return !!m && this.hasAttribute(m[1]); }); }
  closest(sel: string): Node_ | null { return this.matches(sel) ? this : this.parent ? this.parent.closest(sel) : null; }
  walk(): Node_[] { return [this, ...this.kids.flatMap((k) => k.walk())]; }
  querySelectorAll(sel: string) { return this.walk().filter((n) => n !== this && n.matches(sel)); }
  byClass(c: string) { return this.walk().filter((n) => (n.attrs.class ?? "").split(" ").includes(c)); }
}
class Doc {
  activeElement: Node_ | null = null; body: Node_; ids: Record<string, Node_> = {}; listeners: Record<string, ((e: any) => void)[]> = {};
  constructor() { this.body = new Node_("body", this); }
  createElement(t: string) { return new Node_(t, this); }
  getElementById(id: string) { return this.ids[id] ?? null; }
  addEventListener(t: string, f: (e: any) => void) { (this.listeners[t] ??= []).push(f); }
  fire(t: string, e: any) { for (const f of this.listeners[t] ?? []) f(e); }
}

const ORDER: ReceiptData = {
  number: "SP-1001", placed_at: "2026-12-04T06:00:00Z", payment_status: "verified", payment_status_label: "Paid · confirmed", payment_method: "Bank transfer",
  items: [{ name: "Santé Barley 10's with Stevia", qty: 2, unit_price: "744.00", line_total: "1,488.00" }, { name: "Coffee <b>x</b>", qty: 1, unit_price: 250, line_total: 250 }],
  subtotal: "1,738.00", shipping: "FREE", discount: "-100.00", total: "1,638.00",
  shipping_name: "Juan Dela Cruz", shipping_address: "12 Rizal St, Brgy 1, Quezon City", shipping_phone: "09171234567", courier: "J&T", tracking: "JT123",
};
const PENDING: ReceiptData = { number: "SP-1002", payment_status: "pending", payment_status_label: "Awaiting payment", total: 500 };

function page(data: unknown = { "SP-1001": ORDER, "SP-1002": PENDING }) {
  const doc = new Doc();
  const mk = (id: string, tag = "div") => { const n = doc.createElement(tag); doc.ids[id] = n; return n; };
  const root = mk("mp-rcm"); root.hidden = true;
  const dialog = mk("mp-rcm-dialog"); root.appendChild(dialog);
  const x = mk("mp-rcm-x", "button"); x.setAttribute("data-mp-rcm-close", ""); dialog.appendChild(x);
  const body = mk("mp-rcm-body"); dialog.appendChild(body);
  const backdrop = doc.createElement("div"); backdrop.setAttribute("data-mp-rcm-close", ""); root.appendChild(backdrop);
  const json = mk("mp-receipts", "script"); json.textContent = typeof data === "string" ? data : JSON.stringify(data);
  const button = doc.createElement("button"); button.setAttribute("data-mp-receipt", "SP-1001");
  const button2 = doc.createElement("button"); button2.setAttribute("data-mp-receipt", "SP-1002");
  let printed = 0;
  const window = { print: () => { printed++; } };
  vm.runInNewContext(SCRIPT, { document: doc, window, Intl, Number, String, Object, JSON, Date, isFinite, isNaN }, { filename: "pack-receipt.js" });
  const click = (target: Node_) => { let prevented = false; doc.fire("click", { target, preventDefault: () => { prevented = true; } }); return prevented; };
  const key = (k: string, extra: Record<string, unknown> = {}) => { let prevented = false; doc.fire("keydown", { key: k, shiftKey: false, preventDefault: () => { prevented = true; }, ...extra }); return prevented; };
  return { doc, root, dialog, x, body, backdrop, button, button2, click, key, printed: () => printed };
}
const text = (p: ReturnType<typeof page>) => p.body.textContent;

test("the shell is hidden, labelled, has the X and the body, and no script of its own", () => {
  const m = receiptModal();
  assert.match(m, /<div class="mp-rcm" id="mp-rcm" hidden>/);
  assert.match(m, /role="dialog" aria-modal="true" aria-labelledby="mp-rcm-title"/);
  assert.match(m, /id="mp-rcm-x"[^>]*aria-label="Close receipt"/);
  assert.match(m, /id="mp-rcm-body"/);
  assert.doesNotMatch(m, /autofocus|<script|onclick/i);
});

test("the JSON block escapes anything that could end the tag", () => {
  const block = receiptsData({ A: { number: "A", total: "1</script><script>alert(1)</script>" } }).value;
  assert.match(block, /^<script type="application\/json" id="mp-receipts">/);
  assert.equal(block.split("</script>").length, 2);
  assert.doesNotMatch(block, /<script>alert/);
  const inner = block.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
  assert.equal(JSON.parse(inner).A.total, "1</script><script>alert(1)</script>");
});

test("the page links its two files with hashes", () => {
  for (const f of [...RECEIPT_STYLES, ...RECEIPT_SCRIPTS]) assert.match(asset(f), /^\/assets\/sante\/(css|js)\/pack-receipt\.(css|js)\?v=[0-9a-f]{8}$/);
});

test("nothing opens on load, and a click on a [data-mp-receipt] button opens that order's receipt", () => {
  const p = page();
  assert.equal(p.root.hidden, true);
  assert.equal(p.doc.activeElement, null);
  assert.equal(p.click(p.button), true);
  assert.equal(p.root.hidden, false);
  assert.match(p.doc.body.attrs.class, /mp-rcm-open/);
  const t = text(p);
  for (const s of ["Santé", "ACKNOWLEDGMENT RECEIPT", "Order No.", "SP-1001", "Received from", "Juan Dela Cruz", "Date placed", "4 December 2026 · 2:00 PM", "Payment method", "Bank transfer", "Paid · confirmed", "PAID",
    "Santé Barley 10's with Stevia", "Qty 2 × ₱744.00", "₱1,488.00", "Coffee <b>x</b>", "Qty 1 × ₱250.00", "Subtotal", "₱1,738.00", "Shipping", "FREE", "Discount", "−₱100.00", "Total paid", "₱1,638.00",
    "Ship to", "12 Rizal St, Brgy 1, Quezon City", "09171234567", "J&T · JT123", "not a BIR-registered Official Receipt"]) assert.ok(t.includes(s), s);
  assert.equal(p.doc.activeElement, p.x, "focus goes to the X, never to the page behind");
});

test("a pending order shows an amber pill, no PAID stamp and the label Total", () => {
  const p = page();
  p.click(p.button2);
  const t = text(p);
  assert.ok(t.includes("Awaiting payment") && t.includes("Total") && !t.includes("PAID") && !t.includes("Total paid") && t.includes("₱500.00"));
  assert.equal(p.body.byClass("mp-pill-warn").length, 1);
  assert.equal(p.body.byClass("mp-rc-stamp").length, 0);
  assert.equal(p.body.byClass("mp-rc-ship").length, 0);
});

test("values are text, not markup: a product named with tags stays one text node", () => {
  const p = page();
  p.click(p.button);
  const names = p.body.walk().filter((n) => n.own === "Coffee <b>x</b>");
  assert.equal(names.length, 1);
  assert.equal(p.body.walk().some((n) => n.tag === "b" && n.own === "x"), false);
});

test("Esc, the X and the backdrop close it and focus returns to the button", () => {
  for (const close of [(p: ReturnType<typeof page>) => p.key("Escape"), (p: ReturnType<typeof page>) => p.click(p.x), (p: ReturnType<typeof page>) => p.click(p.backdrop)]) {
    const p = page();
    p.button.focus();
    p.click(p.button);
    close(p);
    assert.equal(p.root.hidden, true);
    assert.doesNotMatch(p.doc.body.attrs.class, /mp-rcm-open/);
    assert.equal(p.doc.activeElement, p.button);
  }
  const p = page();
  assert.equal(p.key("Escape"), false, "Esc with the modal closed does nothing");
});

test("Tab and Shift+Tab stay between the X and Print", () => {
  const p = page();
  p.click(p.button);
  const print = p.body.querySelectorAll("[data-mp-rcm-print]")[0];
  assert.ok(print);
  assert.equal(p.doc.activeElement, p.x);
  assert.equal(p.key("Tab"), true);
  assert.equal(p.doc.activeElement, print);
  p.key("Tab");
  assert.equal(p.doc.activeElement, p.x, "Tab from the last control wraps to the first");
  p.key("Tab", { shiftKey: true });
  assert.equal(p.doc.activeElement, print, "Shift+Tab from the first wraps to the last");
  p.doc.activeElement = p.button; // focus outside the dialog is pulled back in
  p.key("Tab");
  assert.equal(p.doc.activeElement, p.x);
});

test("Print calls window.print and nothing else", () => {
  const p = page();
  p.click(p.button);
  p.click(p.body.querySelectorAll("[data-mp-rcm-print]")[0]);
  assert.equal(p.printed(), 1);
  assert.equal(p.root.hidden, false);
});

test("an order the page does not carry, or a broken JSON block, shows the message, not a card", () => {
  const odd = (data: unknown) => { const p = page(data); const b = p.button; b.setAttribute("data-mp-receipt", "SP-9"); p.click(b); return p; };
  for (const data of [{ "SP-1001": ORDER }, "not json", "[]", "null"]) {
    const p = odd(data);
    assert.equal(p.root.hidden, false);
    assert.match(text(p), /couldn’t load this receipt/);
    assert.equal(p.body.byClass("mp-receipt").length, 0);
  }
  const p = odd({ constructor: { number: "x" } });
  assert.match(text(p), /couldn’t load/, "an inherited property name is not an order");
});

test("a second open replaces the first card", () => {
  const p = page();
  p.click(p.button);
  p.click(p.x);
  p.click(p.button2);
  assert.equal(p.body.byClass("mp-receipt").length, 1);
  assert.ok(text(p).includes("SP-1002") && !text(p).includes("SP-1001"));
});

test("the script and sheet follow the house rules", () => {
  const code = SCRIPT.replace(/\/\*[\s\S]*?\*\//g, "");
  const css = SHEET.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|autofocus|fetch\(|XMLHttpRequest/);
  assert.doesNotMatch(code, /reorder|buy again|add to cart/i);
  assert.doesNotMatch(css, /#6C8CFF|gold|reorder|autofocus/i);
  assert.match(css, /@media \(max-width: 640px\)/);
  assert.match(css, /@media print/);
  assert.match(css, /\.mp-rcm-x:focus:not\(:focus-visible\) \{ outline: none; \}/);
  assert.match(css, /\.mp-rcm-x:focus-visible, \.mp-rc-print:focus-visible \{ outline: 2px solid #fff/);
  for (const m of css.matchAll(/outline[^;}]*/g)) assert.doesNotMatch(m[0], /blue|#(?:00|[0-9a-f]{2})[0-9a-f]{2}ff\b/i);
});
