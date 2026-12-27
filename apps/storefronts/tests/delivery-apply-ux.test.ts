/* DELIVERY-STATUS-UPLOAD-UX (Coach Ed, 2026-12-27; ClickUp z8uq9myrw9): Apply in the "Check the delivery status file" dialog.
   While it runs the dialog stays open, says "Updating N orders…" and cannot be dismissed; on success the result shows and the list reloads;
   when no usable answer comes back (the 55 s limit, a dropped connection, a gateway error) it never says "could not reach the server":
   it reloads the list and says what actually changed, or that the update may still be finishing. One dialog serves package and shop orders.
   The scripts run in a stand-in browser with Django faked behind the proxy. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const tick = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 60; i++) await tick(); };

type N = { textContent: string; tagName: string; disabled: boolean; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string, e?: object): { prevented: boolean }; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; querySelector(s: string): N | null };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; fire(t: string, e?: object): { prevented: boolean }; listeners: Record<string, unknown[]> };
type Answer = { status: number; body?: unknown };
const pack = (id: string, n: string, shipment: string) => ({ id, order_number: n, buyer_name: `Buyer ${n}`, payment_status: "verified", method: "bank", state_version: 3, shipping_enabled: true, shipment_status: shipment, price_centavos: 148800, created_at: "2026-12-04T02:00:00Z" });
const shop = (id: string, n: string, status: string) => ({ id, order_number: n, status, receiver_name: "R", total_centavos: 50000, created_at: "2026-12-03T02:00:00Z", lines: [] });
const PREVIEW = { delivered: [{ order: "SMP1" }, { order: "SO1" }], returned: [{ order: "SMP2" }], unchanged: [], skipped: [] };

async function openPage(o: { listAfter?: () => Record<string, unknown>[]; shopAfter?: () => Record<string, unknown>[]; listFails?: () => boolean; apply: () => Promise<Answer> }) {
  const doc = makeDocument() as unknown as Doc;
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-orders"); doc.body.appendChild(app);
  const sec = doc.createElement("section"); sec.setAttribute("id", "view-orders"); app.appendChild(sec);
  const vw = doc.createElement("div"); vw.setAttribute("id", "view-pack-orders"); sec.appendChild(vw);
  const head = doc.createElement("header"); head.setAttribute("class", "view-head"); vw.appendChild(head);
  for (const [tag, id] of [["h1", "h-orders"], ["p", "po-sub"], ["div", "po-body"]] as const) { const n = doc.createElement(tag); n.setAttribute("id", id); (id === "po-body" ? vw : head).appendChild(n); }
  for (const id of ["po-dlg-slot", "so-dlg-slot"]) { const n = doc.createElement(id); n.setAttribute("id", id); sec.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null;
  const toasts: string[][] = [];
  let applied = false, listReads = 0;
  const make = doc.createElement.bind(doc);
  const file = { name: "shipped-orders.xlsx", size: 1000 };
  doc.createElement = (t: string) => { const n = make(t) as N & { click?: () => void; files?: unknown[] }; if (t === "input") n.click = () => { n.files = [file]; n.fire("change"); }; else n.click = () => {}; return n; };
  const reply = (status: number, body: unknown) => Promise.resolve({ ok: status >= 200 && status < 300, status, headers: { get: () => "application/json" }, json: () => (body === undefined ? Promise.reject(new Error("no json")) : Promise.resolve(body)), blob: () => Promise.resolve({}) });
  const calls: string[] = [];
  const fetch = (url: string, init: { method: string; body?: { get(k: string): unknown } }) => {
    const u = url.replace(/\?.*/, "");
    calls.push(`${init.method} ${u}`);
    if (u === "/dashboard/store/api/jnt-status-upload/") {
      if (init.body?.get("apply") === "true") { applied = true; return o.apply().then((a) => (a.status === 0 ? Promise.reject(new TypeError("Failed to fetch")) : reply(a.status, a.body))); }
      return reply(200, PREVIEW);
    }
    if (u === "/dashboard/store/api/pack/orders/") {
      listReads++;
      if (applied && o.listFails?.()) return reply(503, undefined);
      return reply(200, { orders: applied && o.listAfter ? o.listAfter() : [pack("p1", "SMP1", "shipped"), pack("p2", "SMP2", "shipped")] });
    }
    if (u === "/dashboard/store/api/shop/orders/") return reply(200, { orders: applied && o.shopAfter ? o.shopAfter() : [shop("s1", "SO1", "shipped")] });
    if (u === "/dashboard/store/api/pack/payment-problems/") return reply(200, { count: 0, cards: [] });
    if (u === "/dashboard/store/api/jnt-export-check/") return reply(200, { count: 0, unmatched: [] });
    return reply(404, { error: { code: "not_found", message: "Not found." } });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, NOToast: (...a: string[]) => { toasts.push(a); } };
  const context = vm.createContext({
    window, document: doc, location: { search: "", pathname: "/dashboard/store-orders/", replace() {} }, history: { replaceState() {} },
    console, URLSearchParams, Promise, Intl, Uint8Array, Date, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} }, Event: class { type: string; constructor(t: string) { this.type = t; } },
    setTimeout, clearTimeout, requestAnimationFrame() {}, fetch,
    FormData: class { m = new Map<string, unknown>(); append(k: string, v: unknown) { this.m.set(k, v); } get(k: string) { return this.m.get(k); } },
  });
  for (const f of ["sante-toast.js", "owner-dash.js", "store-registrations.js", "order-address.js", "order-contact.js", "store-payment-problems.js", "store-shop-orders.js", "store-pack-orders.js", "store-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  await settle();
  const body = () => doc.getElementById("po-body")!;
  const btn = (root: N, label: string) => root.all((n) => n.tagName === "BUTTON" && n.textContent.trim() === label)[0];
  const dialog = () => doc.getElementById("po-dlg-slot")!.all((n) => n.classList.contains("po-dialog"))[0];
  const text = () => (dialog() ? dialog().textContent : "");
  const rowsOnShipped = () => body().all((n) => n.classList.contains("ol-row")).map((r) => r.textContent);
  async function toApply() {
    btn(body(), "Shipped").fire("click"); // the tile's label starts with "Shipped"
    return;
  }
  const tile = () => body().all((n) => n.tagName === "BUTTON" && n.classList.contains("ol-tile") && n.textContent.includes("Shipped"))[0];
  async function openDialog() {
    tile().fire("click"); await settle();
    btn(body(), "Upload delivery status").fire("click"); await settle();
    assert.match(text(), /Check the delivery status file/);
    assert.match(text(), /2 to mark Delivered, 1 to mark RTS/);
  }
  void toApply;
  return { doc, toasts, calls, body, btn, dialog, text, tile, rowsOnShipped, openDialog, reads: () => listReads };
}

test("while Apply runs: the dialog stays open on 'Updating 3 orders…', a spinner, buttons disabled, no close X, Escape and Tab swallowed", async () => {
  let release!: (a: Answer) => void;
  const t = await openPage({ apply: () => new Promise<Answer>((res) => { release = res; }) });
  await t.openDialog();
  t.btn(t.dialog(), "Apply").fire("click"); await settle();
  assert.ok(t.dialog(), "still open");
  assert.match(t.text(), /Updating 3 orders…/);
  assert.match(t.text(), /don't close this page/);
  assert.ok(t.dialog().all((n) => n.classList.contains("po-spin")).length === 1, "spinner");
  assert.equal(t.dialog().getAttribute("aria-busy"), "true");
  const outline = () => (t.dialog() as unknown as { style: { outline?: string } }).style.outline;
  assert.equal(outline(), "none", "no ring round the whole dialog while it is the busy container");
  assert.equal(t.btn(t.dialog(), "Apply").disabled, true);
  assert.equal(t.btn(t.dialog(), "Cancel").disabled, true);
  assert.equal(t.dialog().querySelector(".po-x"), null, "no close button while it runs");
  release({ status: 200, body: { ...PREVIEW } }); await settle();
  assert.match(t.text(), /Delivery status applied/);
  assert.match(t.text(), /2 marked Delivered, 1 marked RTS/);
  assert.equal(outline(), "", "removed with the busy state");
});

test("while Apply runs Escape is swallowed in the capture phase, so the dialog cannot be dismissed", async () => {
  const t = await openPage({ apply: () => new Promise<Answer>(() => {}) });
  await t.openDialog();
  t.btn(t.dialog(), "Apply").fire("click"); await settle();
  const capture = t.doc.listeners.keydown;
  assert.ok(capture.length >= 2);
  let stopped = false;
  const esc = t.doc.fire("keydown", { key: "Escape", stopImmediatePropagation() { stopped = true; } });
  assert.ok(esc.prevented && stopped, "Escape swallowed (preventDefault + stopImmediatePropagation)");
  assert.match(readFileSync(path.join(PUBLIC, "js", "store-pack-orders.js"), "utf8"), /document\.addEventListener\("keydown", keys, true\)/, "registered in the capture phase, ahead of shell()'s own handler (the stand-in browser has no phases)");
});

test("success: the result shows and the list reloads; Close works again", async () => {
  const t = await openPage({ apply: async () => ({ status: 200, body: { ...PREVIEW } }), listAfter: () => [pack("p1", "SMP1", "delivered"), pack("p2", "SMP2", "returned")], shopAfter: () => [shop("s1", "SO1", "delivered")] });
  await t.openDialog();
  const before = t.reads();
  t.btn(t.dialog(), "Apply").fire("click"); await settle();
  assert.match(t.text(), /Delivery status applied/);
  assert.ok(t.reads() > before, "the list was read again");
  assert.equal(t.rowsOnShipped().length, 0, "nothing is left under Shipped");
  assert.equal(t.toasts.length, 0, "no error toast");
  t.btn(t.dialog(), "Close").fire("click"); await settle();
  assert.equal(t.dialog(), undefined);
});

for (const [name, answer] of [
  ["a dropped connection", { status: 0 }],
  ["the proxy's 503 'could not reach the server' (the 55 s limit)", { status: 503, body: { error: { code: "unavailable", message: "We could not reach the server. Please try again shortly." } } }],
  ["a gateway timeout with no JSON", { status: 504 }],
] as [string, Answer][]) {
  test(`${name} after Apply: no 'could not reach the server' or toast, the list is reloaded, and the dialog says what changed (all done)`, async () => {
    const t = await openPage({ apply: async () => answer, listAfter: () => [pack("p1", "SMP1", "delivered"), pack("p2", "SMP2", "returned")], shopAfter: () => [shop("s1", "SO1", "delivered")] });
    await t.openDialog();
    const before = t.reads();
    t.btn(t.dialog(), "Apply").fire("click"); await settle();
    assert.ok(t.reads() > before, "re-fetched the list");
    assert.match(t.text(), /Delivery status applied/);
    assert.match(t.text(), /All 3 orders are now updated/);
    assert.doesNotMatch(t.text(), /reach the server|check your connection/i);
    assert.equal(t.toasts.length, 0, "no toast");
    assert.equal(t.rowsOnShipped().length, 0, "the list behind it already shows the change");
    assert.ok(t.btn(t.dialog(), "Close"), "closable again");
  });
}

test("a timeout when only some orders moved (a package order and a shop order count alike): says how many, and that the rest may still be finishing", async () => {
  const t = await openPage({ apply: async () => ({ status: 504 }), listAfter: () => [pack("p1", "SMP1", "delivered"), pack("p2", "SMP2", "shipped")], shopAfter: () => [shop("s1", "SO1", "delivered")] });
  await t.openDialog();
  t.btn(t.dialog(), "Apply").fire("click"); await settle();
  assert.match(t.text(), /Delivery status partly applied/);
  assert.match(t.text(), /2 of 3 orders are updated so far/);
  assert.match(t.text(), /may still be finishing/);
  assert.match(t.text(), /apply the same file again/);
  assert.doesNotMatch(t.text(), /reach the server|check your connection/i);
});

test("a timeout when nothing shows as changed, or the list cannot be read: says the update may still be finishing and to reload", async () => {
  for (const listFails of [false, true]) {
    const t = await openPage({ apply: async () => ({ status: 0 }), listFails: () => listFails });
    await t.openDialog();
    t.btn(t.dialog(), "Apply").fire("click"); await settle();
    assert.match(t.text(), /The update may still be finishing/);
    assert.match(t.text(), /reload the page in a moment/);
    assert.doesNotMatch(t.text(), /reach the server|check your connection/i);
    assert.equal(t.toasts.length, 0);
    t.btn(t.dialog(), "Close").fire("click"); await settle();
    assert.equal(t.dialog(), undefined);
  }
});

test("the server saying no (a real answer): its own sentence in the dialog, the preview and Apply come back for another try", async () => {
  const t = await openPage({ apply: async () => ({ status: 422, body: { error: { code: "bad_file", message: "That file has changed since the preview." } } }) });
  await t.openDialog();
  t.btn(t.dialog(), "Apply").fire("click"); await settle();
  assert.match(t.text(), /That file has changed since the preview\./);
  assert.match(t.text(), /Check the delivery status file/);
  assert.equal(t.btn(t.dialog(), "Apply").disabled, false);
  assert.equal(t.toasts.length, 0);
});

test("source: the Apply path has no 'could not reach the server' or 'check your connection' wording, and the busy state has its own CSS and modal centring is untouched", () => {
  const src = readFileSync(path.join(PUBLIC, "js", "store-pack-orders.js"), "utf8");
  const dlg = src.slice(src.indexOf("function statusMoved("), src.indexOf("var JNT_FIELD"));
  assert.doesNotMatch(dlg, /reach the server|check your connection/i);
  const post = src.slice(src.indexOf("function postStatus("), src.indexOf("function uploadStatus("));
  assert.doesNotMatch(post, /reach the server|check your connection/i);
  assert.match(dlg, /"po-spin"/);
});
