/* J&T area check on the store owner's Orders page (ClickUp z8uq9mrxxn): before the J&T file is made the page asks Django which Ready-to-ship orders have an address
   J&T will not recognise, and lists them in a notice above the buttons. The download is never blocked; with nothing unmatched the page shows no notice.
   The scripts run in a stand-in browser with Django faked behind the proxy. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
import { planOf } from "../src/lib/member-owner.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const tick = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 60; i++) await tick(); };

type N = { textContent: string; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string, e?: object): void; appendChild(n: N): N; setAttribute(k: string, v: string): void; tagName: string };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null };
type Check = { status: number; body: unknown };

async function openPage(check: Check, shipping = false) {
  const doc = makeDocument() as unknown as Doc;
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-orders"); doc.body.appendChild(app);
  const sec = doc.createElement("section"); sec.setAttribute("id", "view-orders"); app.appendChild(sec);
  const vw = doc.createElement("div"); vw.setAttribute("id", "view-pack-orders"); sec.appendChild(vw);
  const head = doc.createElement("header"); head.setAttribute("class", "view-head"); vw.appendChild(head);
  for (const [tag, id] of [["h1", "h-orders"], ["p", "po-sub"], ["div", "po-body"]] as const) { const n = doc.createElement(tag); n.setAttribute("id", id); (id === "po-body" ? vw : head).appendChild(n); }
  const slot = doc.createElement("div"); slot.setAttribute("id", "po-dlg-slot"); sec.appendChild(slot);
  doc.querySelectorAll = () => []; doc.querySelector = () => null;
  const make = doc.createElement.bind(doc); doc.createElement = (t: string) => { const n = make(t) as N & { click?: () => void }; n.click = () => {}; return n; }; // the stand-in has no click() for the download link
  const calls: string[] = [];
  const toasts: string[][] = [];
  const reply = (status: number, body: unknown, type = "application/json") => Promise.resolve({
    ok: status >= 200 && status < 300, status, headers: { get: (k: string) => (k.toLowerCase() === "content-type" ? type : null) },
    json: () => Promise.resolve(body), blob: () => Promise.resolve({}),
  });
  const fetch = (url: string, init: { method: string }) => {
    const u = url.replace(/\?.*/, "");
    calls.push(`${init.method} ${u}`);
    if (u === "/dashboard/store/api/pack/orders/") return reply(200, { orders: [{ id: "o1", order_number: "SMP0001", buyer_name: "B", payment_status: "verified", method: "bank", state_version: 3, ...(shipping ? { shipping_enabled: true } : {}), price_centavos: 148800, created_at: "2026-12-04T02:00:00Z" }] });
    if (u === "/dashboard/store/api/pack/payment-problems/") return reply(200, { count: 0, cards: [] });
    if (u === "/dashboard/store/api/jnt-export-check/") return reply(check.status, check.body);
    if (u === "/dashboard/store/api/jnt-export/") return reply(200, {}, "application/vnd.ms-excel");
    return reply(404, { error: { code: "not_found", message: "Not found." } });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, NOToast: (...a: string[]) => { toasts.push(a); } };
  const context = vm.createContext({
    window, document: doc, location: { search: "", pathname: "/dashboard/store-orders/", replace() {} }, history: { replaceState() {} },
    console, URLSearchParams, Promise, Intl, Uint8Array, Date, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} }, Event: class { type: string; constructor(t: string) { this.type = t; } },
    setTimeout, clearTimeout, requestAnimationFrame() {}, fetch,
  });
  for (const f of ["owner-dash.js", "store-registrations.js", "order-address.js", "order-contact.js", "store-payment-problems.js", "store-pack-orders.js", "store-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  await settle();
  const body = () => doc.getElementById("po-body")!;
  const notice = () => body().all((n) => n.classList.contains("jnt-notice"))[0];
  const download = async () => { body().all((n) => n.tagName === "BUTTON" && n.textContent === "Download J&T file")[0].fire("click"); await settle(); };
  const tile = (label: string) => body().all((n) => n.tagName === "BUTTON" && n.classList.contains("ol-tile") && n.textContent.includes(label))[0];
  const click = async (label: string) => { tile(label).fire("click"); await settle(); };
  return { calls, toasts, notice, download, click };
}

test("the check is on the owner proxy's allow-list: one POST, JSON", () => {
  assert.equal(planOf("POST", ["jnt-export-check"], {}, {})?.path, "jnt-export-check");
  assert.equal(planOf("POST", ["jnt-export-check"], {}, {})?.file, undefined);
  for (const m of ["GET", "DELETE"]) assert.equal(planOf(m, ["jnt-export-check"], {}, {}), null);
  assert.equal(planOf("POST", ["jnt-export-check", "x"], {}, {}), null);
});

test("unmatched orders are listed in a notice above the buttons, and the file still downloads", async () => {
  const t = await openPage({ status: 200, body: { count: 3, unmatched: [
    { order_number: "SMP0007", province: "Narnia", city: "X", barangay: "Y", reason: "province_not_found" },
    { order_number: "SO0012", province: "Rizal", city: "Atlantis", barangay: "Z", reason: "city_not_found" },
    { order_number: "SMP0009", province: "Rizal", city: "Antipolo City", barangay: "Nowhere", reason: "barangay_not_found" },
  ] } });
  assert.ok(t.notice(), "the notice is already there when the page opens, before any download");
  assert.deepEqual(t.calls.filter((c) => c.includes("jnt-")), ["POST /dashboard/store/api/jnt-export-check/"], "checked on open, nothing downloaded yet");
  await t.download();
  const note = t.notice();
  assert.ok(note, "the notice");
  assert.ok(note.classList.contains("po-banner") && note.classList.contains("is-warn"), "the house notice style");
  assert.match(note.textContent, /J&T will not recognise these 3 orders' addresses/);
  assert.match(note.textContent, /SMP0007 · province: Narnia/);
  assert.match(note.textContent, /SO0012 · city: Atlantis/);
  assert.match(note.textContent, /SMP0009 · barangay: Nowhere/);
  assert.deepEqual(t.calls.filter((c) => c.includes("jnt-")), ["POST /dashboard/store/api/jnt-export-check/", "POST /dashboard/store/api/jnt-export-check/", "POST /dashboard/store/api/jnt-export/"], "re-checked on click, then the file");
  assert.ok(t.toasts.some((x) => x[0] === "J&T file downloaded"), "the download was not blocked");
});

test("nothing unmatched: no notice, and the page is as before", async () => {
  const t = await openPage({ status: 200, body: { count: 2, unmatched: [] } });
  assert.equal(t.notice(), undefined, "nothing on first render");
  await t.download();
  assert.equal(t.notice(), undefined);
  assert.ok(t.toasts.some((x) => x[0] === "J&T file downloaded"));
});

test("a failed check never blocks the download and shows no notice", async () => {
  const t = await openPage({ status: 500, body: {} });
  assert.equal(t.notice(), undefined);
  await t.download();
  assert.equal(t.notice(), undefined);
  assert.ok(t.toasts.some((x) => x[0] === "J&T file downloaded"));
});

test("the Shipped card hides the notice, and every other filter brings it back without a new check (ClickUp z8uq9mt6n0)", async () => {
  const t = await openPage({ status: 200, body: { count: 1, unmatched: [{ order_number: "SMP0007", province: "Narnia", city: "X", barangay: "Y", reason: "province_not_found" }] } }, true);
  assert.ok(t.notice(), "shown with no filter");
  await t.click("Shipped");
  assert.equal(t.notice(), undefined, "hidden while Shipped is the active filter");
  await t.click("Shipped");
  assert.ok(t.notice(), "back when the Shipped filter is cleared");
  await t.click("Ready to ship");
  assert.ok(t.notice(), "shown on Ready to ship");
  await t.click("Shipped");
  assert.equal(t.notice(), undefined, "hidden again on Shipped");
  await t.click("Under review");
  assert.match(t.notice().textContent, /SMP0007 · province: Narnia/, "shown on Under review");
  assert.equal(t.calls.filter((c) => c.includes("jnt-export-check")).length, 1, "kept, not fetched again");
});
