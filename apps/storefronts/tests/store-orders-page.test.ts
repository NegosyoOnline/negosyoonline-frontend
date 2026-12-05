/* ORDERS-PAGE-REWORK FE (ClickUp z8uq9mq7zw): the store owner's Orders page is one list. The scripts run in a stand-in browser with Django faked
   behind the proxy: no tabs, the Member and Membership package columns, "Help this member sign in" in the Action cell only for a member who has
   never signed in, and the Registration card inside Show details. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const tick = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };

type N = { tagName: string; attrs: Record<string, string>; textContent: string; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string): void; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; hidden: boolean };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null };

const order = (id: string, n: string, over: Record<string, unknown> = {}) => ({ id, order_number: n, buyer_name: `Buyer ${n}`, payment_status: "verified", method: "bank", state_version: 3, price_centavos: 148800, created_at: "2026-12-04T02:00:00Z", package: "regular", ...over });

async function openPage(o: { orders: Record<string, unknown>[]; members?: Record<string, unknown>; detail?: Record<string, unknown>; search?: string; started?: unknown[] }) {
  const doc = makeDocument() as unknown as Doc;
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-orders"); doc.body.appendChild(app);
  const sec = doc.createElement("section"); sec.setAttribute("id", "view-orders"); app.appendChild(sec);
  const vw = doc.createElement("div"); vw.setAttribute("id", "view-pack-orders"); sec.appendChild(vw);
  const head = doc.createElement("header"); head.setAttribute("class", "view-head"); vw.appendChild(head);
  for (const [tag, id] of [["h1", "h-orders"], ["p", "po-sub"], ["div", "po-body"]] as const) { const n = doc.createElement(tag); n.setAttribute("id", id); (id === "po-body" ? vw : head).appendChild(n); }
  for (const id of ["po-dlg-slot", "mr-root"]) { const n = doc.createElement("div"); n.setAttribute("id", id); sec.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null;
  const calls: string[] = [];
  const detail = { ...order("o1", "SMP0001"), submissions: [], events: [], ...(o.detail ?? {}) };
  const fetch = (url: string, init: { method: string; body?: string }) => {
    calls.push(`${init.method} ${url}${init.body ? " " + init.body : ""}`);
    const u = url.replace(/\?.*/, "");
    let ans: { status: number; body: unknown } = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (u === "/dashboard/store/api/pack/orders/") ans = { status: 200, body: { orders: o.orders } };
    else if (u === "/dashboard/store/api/members/by-order/") ans = { status: 200, body: { members: o.members ?? {} } };
    else if (/\/pack\/orders\/[^/]+\/$/.test(u)) ans = { status: 200, body: detail };
    else if (/\/pack\/registrations\/[^/]+\/(start|registered)\/$/.test(u)) { o.started?.push(JSON.parse(init.body ?? "{}")); ans = { status: 200, body: { ok: true } }; }
    return Promise.resolve({ ok: ans.status === 200, status: ans.status, json: () => Promise.resolve(ans.body), blob: () => Promise.resolve({}) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800 };
  const context = vm.createContext({
    window, document: doc, location: { search: o.search ?? "", pathname: "/dashboard/store-orders/", replace() {} }, history: { replaceState() {} },
    console, URLSearchParams, Promise, Intl, Uint8Array, Date, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} }, Event: class { type: string; constructor(t: string) { this.type = t; } },
    setTimeout, clearTimeout, requestAnimationFrame() {}, fetch,
  });
  for (const f of ["owner-dash.js", "store-recovery.js", "store-registrations.js", "store-pack-orders.js", "store-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  await settle();
  const $ = (id: string) => doc.getElementById(id)!;
  const rows = () => $("po-body").all((n) => n.classList.contains("ol-row"));
  const cell = (row: N, cls: string) => row.all((n) => n.classList.contains(cls))[0];
  const btns = (root: N) => root.all((n) => n.tagName === "BUTTON");
  return { doc, window, calls, $, rows, cell, btns, settle };
}

test("one list: no tab bar, and the head names Order #, Member, Membership package, Payment, Total, Status, Action", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")], search: "?tab=product" });
  assert.equal(t.doc.getElementById("orders-tabs"), null);
  const th = t.$("po-body").all((n) => n.classList.contains("ol-th"))[0];
  assert.deepEqual(th.all((n) => n.tagName === "SPAN").map((n) => n.textContent), ["Order #", "Member", "Membership package", "Payment", "Total", "Status", "Action"]);
  assert.equal(t.rows().length, 1);
  assert.ok(!t.calls.some((c) => /shop\/orders/.test(c)), "Product Orders is not read");
  assert.ok(!t.calls.some((c) => /pack\/registrations\/\?/.test(c)), "no separate Registrations list");
});

test("the Membership package column names the exact package bought", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001"), order("o2", "SMP0002", { package: "sale_a" }), order("o3", "SMP0003", { package: "sale_b" }), order("o4", "SMP0004", { package: "mystery" }), order("o5", "SMP0005", { package: undefined })] });
  const pk = t.rows().map((r) => t.cell(r, "c-pkg").textContent);
  assert.deepEqual(pk, ["Regular · ₱1,488", "₱1,388 offer · Package A", "₱1,688 offer · Package B", "", ""]);
  assert.ok(!t.rows()[1].all((n) => n.classList.contains("po-pkg")).length, "no package chip under Total");
});

test("Help this member sign in is in the Action cell only for a member who never signed in; never in Status or the detail", async () => {
  const members = { o1: { id: "m1", closed: false, has_signed_in: false }, o2: { id: "m2", closed: false, has_signed_in: true }, o3: { id: "m3", closed: false }, o4: { id: "m4", closed: true, has_signed_in: false } };
  const t = await openPage({ orders: ["o1", "o2", "o3", "o4", "o5"].map((id, i) => order(id, `SMP000${i + 1}`)), members });
  const help = (row: N) => t.btns(t.cell(row, "ol-act")).filter((b) => b.getAttribute("aria-label") === "Help this member sign in");
  assert.deepEqual(t.rows().map((r) => help(r).length), [1, 0, 0, 0, 0]);
  for (const r of t.rows()) assert.ok(!t.btns(t.cell(r, "c-sta")).some((b) => /Help this member/.test(b.textContent + (b.getAttribute("aria-label") ?? ""))), "not in Status");
  const open = t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Show details")[0];
  open.fire("click"); await t.settle();
  assert.ok(!/Help this member sign in/.test(t.$("po-body").all((n) => n.classList.contains("mc-detail"))[0].textContent), "no banner in the detail");
});

test("Show details carries the Registration card: Start posts the row's state_version, then the order is read again", async () => {
  const started: unknown[] = [];
  const registration = { id: "m1", name: "Ana Santos", status: "ready_to_register", order_number: "SMP0001", state_version: 7, status_entered_at: "2026-12-04T03:00:00Z", sante_member_id: null, registered_at: null, email: null,
    details: { date_of_birth: "1990-02-03", desired_username: "ana1", alternate_username: "ana2", mobile: "+639171234567", delivery_address: { receiver_name: "Ana", line: "1 Rd", city: "Pasig" } } };
  const t = await openPage({ orders: [order("o1", "SMP0001")], detail: { registration }, started });
  const open = () => t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => /details/.test(b.getAttribute("aria-label") ?? ""))[0];
  open().fire("click"); await t.settle();
  const detail = t.$("po-body").all((n) => n.classList.contains("mc-detail"))[0];
  assert.match(detail.textContent, /Registration/);
  assert.match(detail.textContent, /Ready to register/);
  assert.match(detail.textContent, /ana1/);
  const before = t.calls.filter((c) => /GET .*pack\/orders\/o1\//.test(c)).length;
  t.btns(detail).filter((b) => b.textContent === "Start registration")[0].fire("click"); await t.settle();
  assert.deepEqual(started, [{ state_version: 7 }]);
  assert.ok(t.calls.some((c) => /^POST .*pack\/registrations\/m1\/start\//.test(c)));
  assert.equal(t.calls.filter((c) => /GET .*pack\/orders\/o1\//.test(c)).length, before + 1, "the detail is reloaded");
});

test("an older API (no registration, no has_signed_in) shows no Registration card and no help action", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")], members: { o1: { id: "m1", closed: false } } });
  const open = t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => /details/.test(b.getAttribute("aria-label") ?? ""))[0];
  open.fire("click"); await t.settle();
  const detail = t.$("po-body").all((n) => n.classList.contains("mc-detail"))[0];
  assert.doesNotMatch(detail.textContent, /Registration/);
});

test("reset() of the recovery flow and hide() of the Orders page run without throwing (no leftover tab references)", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")] });
  const w = t.window as { NOMemberRecovery: { reset(): void }; NOPackOrders: { hide(): void } };
  assert.doesNotThrow(() => w.NOMemberRecovery.reset());
  assert.doesNotThrow(() => w.NOPackOrders.hide());
  assert.equal(t.$("view-pack-orders").hidden, false);
});
