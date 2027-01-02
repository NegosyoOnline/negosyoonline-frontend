/* ORDERS-PAGE-REWORK FE (ClickUp z8uq9mq7zw): the store owner's Orders page is one list. The scripts run in a stand-in browser with Django faked
   behind the proxy: no tabs, the Member and Membership package columns, the buyer's contact with its Update action (and no "Help this member sign in" anywhere),
   and the Registration card inside Show details. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
import { OWNER_SCRIPTS, OWNER_STYLES } from "../src/views/sante/owner.ts";
import { SALES_SCRIPTS, SALES_STYLES } from "../src/views/sante/sales.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const tick = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };

type N = { parentNode: N | null; value: string; tagName: string; attrs: Record<string, string>; textContent: string; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string, e?: object): void; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; hidden: boolean };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null };

const order = (id: string, n: string, over: Record<string, unknown> = {}) => ({ id, order_number: n, buyer_name: `Buyer ${n}`, payment_status: "verified", method: "bank", state_version: 3, price_centavos: 148800, created_at: "2026-12-04T02:00:00Z", package: "regular", ...over });

async function openPage(o: { shop?: Record<string, unknown>[]; shopDetail?: Record<string, Record<string, unknown>>; orders: Record<string, unknown>[]; onb?: { status: number; body: unknown }; contact?: { status: number; body: unknown }; members?: Record<string, unknown>; toReg?: string[]; detail?: Record<string, unknown>; search?: string; started?: unknown[]; decision?: { status: number; body: unknown }; address?: { status: number; body: unknown }; regAnswer?: { status: number; body: unknown }; entry?: { status: number; body: unknown }; navigator?: unknown; timers?: { setTimeout: (fn: () => void, ms?: number) => unknown } }) {
  const doc = makeDocument() as unknown as Doc;
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-orders"); doc.body.appendChild(app);
  const sec = doc.createElement("section"); sec.setAttribute("id", "view-orders"); app.appendChild(sec);
  const vw = doc.createElement("div"); vw.setAttribute("id", "view-pack-orders"); sec.appendChild(vw);
  const head = doc.createElement("header"); head.setAttribute("class", "view-head"); vw.appendChild(head);
  for (const [tag, id] of [["h1", "h-orders"], ["p", "po-sub"], ["div", "po-body"]] as const) { const n = doc.createElement(tag); n.setAttribute("id", id); (id === "po-body" ? vw : head).appendChild(n); }
  for (const id of ["po-dlg-slot", "so-dlg-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); sec.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null;
  const calls: string[] = [];
  const detail = { ...order("o1", "SMP0001"), submissions: [], events: [], ...(o.detail ?? {}) };
  const fetch = (url: string, init: { method: string; body?: string }) => {
    calls.push(`${init.method} ${url}${init.body ? " " + init.body : ""}`);
    const u = url.replace(/\?.*/, "");
    let ans: { status: number; body: unknown } = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (u === "/dashboard/store/api/shop/orders/") ans = o.shop ? { status: 200, body: { orders: o.shop } } : { status: 404, body: {} };
    else if (/\/dashboard\/store\/api\/shop\/orders\/[^/]+\/$/.test(u)) ans = { status: 200, body: (o.shopDetail ?? {})[u.split("/").slice(-2)[0]] ?? {} };
    else if (init.method === "POST" && /\/shop\/orders\/[^/]+\/(confirm-receipt|cancel|ship|deliver|return|shipment\/correct)\/$/.test(u)) ans = { status: 200, body: { ok: true } };
    else if (u === "/dashboard/store/api/pack/orders/") ans = { status: 200, body: { orders: o.orders } };
    else if (u === "/dashboard/store/api/pack/registrations/") ans = { status: 200, body: { registrations: (o.toReg ?? []).map((n) => ({ id: "m-" + n, order_number: n, status: "ready_to_register" })) } };
    else if (init.method === "POST" && /\/pack\/orders\/[^/]+\/onboarding-link\/$/.test(u)) ans = o.onb ?? { status: 200, body: { sent: true, sent_to: "ana@example.test" } };
    else if (init.method === "POST" && /\/pack\/orders\/[^/]+\/contact\/$/.test(u)) ans = o.contact ?? { status: 200, body: { email: "new@example.test", mobile: "09171234567", saved_message: "Saved. The new email is on file." } };
    else if (init.method === "POST" && /\/pack\/orders\/[^/]+\/address\/$/.test(u)) ans = o.address ?? { status: 200, body: { ok: true } };
    else if (init.method === "POST" && /\/pack\/orders\/[^/]+\/registration-entry\/$/.test(u)) ans = o.entry ?? { status: 200, body: { ok: true } };
    else if (init.method === "POST" && /\/pack\/orders\/[^/]+\/(approve|reject)\/$/.test(u)) ans = o.decision ?? { status: 200, body: { ok: true } };
    else if (/\/pack\/orders\/[^/]+\/proofs\/[^/]+\/$/.test(u)) ans = { status: 200, body: {} };
    else if (/\/pack\/orders\/[^/]+\/$/.test(u)) ans = { status: 200, body: detail };
    else if (/\/pack\/registrations\/[^/]+\/(start|registered)\/$/.test(u)) { o.started?.push(JSON.parse(init.body ?? "{}")); ans = o.regAnswer ?? { status: 200, body: { ok: true } }; }
    return Promise.resolve({ ok: ans.status >= 200 && ans.status < 300, status: ans.status, json: () => Promise.resolve(ans.body), blob: () => Promise.resolve({}) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800 };
  const context = vm.createContext({
    window, document: doc, location: { search: o.search ?? "", pathname: "/dashboard/store-orders/", replace() {} }, history: { replaceState() {} },
    console, URLSearchParams, Promise, Intl, Uint8Array, Date, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} }, Event: class { type: string; constructor(t: string) { this.type = t; } },
    setTimeout: o.timers?.setTimeout ?? setTimeout, clearTimeout, requestAnimationFrame() {}, fetch, navigator: o.navigator,
  });
  for (const f of ["sante-toast.js", "owner-dash.js", "store-registrations.js", "order-address.js", "contact-editor.js", "order-contact.js", ...(o.shop ? ["store-shop-orders.js"] : []), "store-pack-orders.js", "store-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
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
  assert.deepEqual(th.all((n) => n.tagName === "SPAN").map((n) => n.textContent), ["Order #", "Member", "Item", "Payment", "Total", "Status", "Action"]);
  assert.ok(th.all((n) => n.tagName === "SPAN" && n.textContent === "Action")[0].classList.contains("c"), "the Action header is centred");
  assert.equal(t.rows().length, 1);
  assert.ok(!t.calls.some((c) => /shop\/orders/.test(c)), "Product Orders is not read");
  assert.ok(!t.calls.some((c) => /pack\/registrations/.test(c)), "no Registrations list read: the orders list says which orders need attention");
});

test("the Item column holds a short code with no price, the full name on hover", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001"), order("o2", "SMP0002", { package: "sale_a" }), order("o3", "SMP0003", { package: "sale_b" }), order("o4", "SMP0004", { package: "mystery" }), order("o5", "SMP0005", { package: undefined })] });
  const pk = t.rows().map((r) => t.cell(r, "c-pkg").textContent);
  assert.deepEqual(pk, ["SMP · Regular", "SMP · Offer · Option A", "SMP · Offer · Option B", "", ""]);
  assert.equal(t.cell(t.rows()[2], "c-pkg").getAttribute("title"), "Santé Membership Package, Upgrade Sale Package B");
  assert.ok(!t.$("po-body").textContent.includes("Santé Membership Package"), "no package chip under the order number");
  assert.ok(!t.rows()[1].all((n) => n.classList.contains("po-pkg")).length, "no package chip under Total");
});

test("a canister order is told by the row's `contents`, in the Item column and in Show details", async () => {
  const item = "Santé Membership Package · 1 Canister with Stevia (200g) + FREE Shaker";
  const canister = { contents: "canister_shaker", item };
  const t = await openPage({ orders: [order("o1", "SMP0001", canister), order("o2", "SMP0002", { contents: "boxes", item: "Santé Membership Package · 2 Boxes With Stevia, 20 Sachets" }), order("o3", "SMP0003", { item })], detail: canister });
  assert.deepEqual(t.rows().map((r) => t.cell(r, "c-pkg").textContent), ["SMP · Canister + Shaker", "SMP · Regular", "SMP · Regular"]);
  assert.equal(t.cell(t.rows()[0], "c-pkg").getAttribute("title"), "Santé Membership Package, 1 Canister + FREE Shaker");
  t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Show details")[0].fire("click"); await t.settle();
  assert.ok(t.$("po-body").textContent.includes(item), "the packer reads the item line");
});

test("Help this member sign in is gone: not in a row, not in Show details, not in the script or the page's files", async () => {
  const members = { o1: { id: "m1", closed: false, has_signed_in: false } };
  const t = await openPage({ orders: ["o1", "o2"].map((id, i) => order(id, `SMP000${i + 1}`)), members });
  for (const r of t.rows()) assert.ok(!/Help this member/.test(r.textContent), "no help in the row");
  t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Show details")[0].fire("click"); await t.settle();
  assert.ok(!/Help this member|sign in/i.test(t.$("po-body").textContent), "no help in Show details");
  assert.equal(t.doc.getElementById("mr-root"), null);
  assert.equal((t.window as { NOMemberRecovery?: unknown }).NOMemberRecovery, undefined);
  for (const f of ["js/store-pack-orders.js", "js/store-boot.js", "css/pack-store-orders.css"]) assert.doesNotMatch(readFileSync(path.join(PUBLIC, f), "utf8"), /Help this member|NOMemberRecovery|member-recovery|\.mr-/, f);
  assert.equal(existsSync(path.join(PUBLIC, "js/store-recovery.js")), false);
});

const labelsOf = (t: Awaited<ReturnType<typeof openPage>>, i: number) => t.btns(t.cell(t.rows()[i], "ol-act")).map((b) => b.textContent || b.getAttribute("aria-label"));

test("the status cards are the existing ones (3 without shipping, 5 with it), filter the table, click again clears, the selected one is marked", async () => {
  const mix = [order("a", "SMP1", { payment_status: "pending_review" }), order("b", "SMP2", { payment_status: "rejected" }), order("c", "SMP3", { needs_attention: true }), order("d", "SMP4", { payment_status: "pending_review" })];
  const t = await openPage({ orders: mix });
  const tiles = () => t.$("po-body").all((n) => n.classList.contains("ol-tile"));
  assert.deepEqual(tiles().map((n) => n.all((x) => x.classList.contains("l"))[0].textContent), ["Under review", "Needs attention", "Verified", "Rejected / RTS"]);
  assert.deepEqual(tiles().map((n) => n.all((x) => x.classList.contains("n"))[0].textContent), ["2", "1", "1", "1"]);
  tiles()[0].fire("click"); await t.settle();
  assert.deepEqual(t.rows().map((r) => t.cell(r, "ol-no").textContent), ["SMP1", "SMP4"]);
  assert.equal(tiles()[0].getAttribute("aria-pressed"), "true");
  assert.ok(tiles()[0].classList.contains("active"));
  // the search combines with the card
  const q = t.$("po-q"); q.value = "SMP4"; q.fire("input"); q.fire("keydown", { key: "Enter" }); await t.settle();
  assert.deepEqual(t.rows().map((r) => t.cell(r, "ol-no").textContent), ["SMP4"]);
  tiles()[0].fire("click"); await t.settle(); // again: the filter clears, the search stays
  assert.equal(tiles()[0].getAttribute("aria-pressed"), "false");
  assert.deepEqual(t.rows().map((r) => t.cell(r, "ol-no").textContent), ["SMP4"]);
  const five = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped" })] });
  assert.deepEqual(five.$("po-body").all((n) => n.classList.contains("ol-tile")).map((n) => n.all((x) => x.classList.contains("l"))[0].textContent), ["Under review", "Needs attention", "Ready to ship", "Shipped", "Delivered", "Rejected / RTS"]);
});

test("cards are filters: Needs attention can overlap Ready to ship, Rejected / RTS holds rejected payments and returned orders, and the counts equal the rows", async () => {
  const ship = { shipping_enabled: true };
  const rows = [
    order("a", "SMP1", { ...ship, shipment_status: "not_shipped", needs_attention: true }), // ready to ship AND needs attention
    order("b", "SMP2", { ...ship, shipment_status: "shipped" }),
    order("c", "SMP3", { ...ship, shipment_status: "returned" }),
    order("d", "SMP4", { payment_status: "rejected" }),
    order("e", "SMP5", { ...ship, shipment_status: "delivered", needs_attention: true }),
    order("f", "SMP6", { payment_status: "pending_review" }),
  ];
  const t = await openPage({ orders: rows });
  const tiles = () => t.$("po-body").all((n) => n.classList.contains("ol-tile"));
  const lab = (n: N) => n.all((x) => x.classList.contains("l"))[0].textContent;
  const num = (n: N) => n.all((x) => x.classList.contains("n"))[0].textContent;
  assert.deepEqual(tiles().map((n) => [lab(n), num(n)]), [["Under review", "1"], ["Needs attention", "2"], ["Ready to ship", "1"], ["Shipped", "1"], ["Delivered", "1"], ["Rejected / RTS", "2"]]);
  const expect: Record<string, string[]> = { "Under review": ["SMP6"], "Needs attention": ["SMP1", "SMP5"], "Ready to ship": ["SMP1"], Shipped: ["SMP2"], Delivered: ["SMP5"], "Rejected / RTS": ["SMP3", "SMP4"] };
  for (let i = 0; i < 6; i++) {
    const name = lab(tiles()[i]);
    tiles()[i].fire("click"); await t.settle();
    const shown = t.rows().map((r) => t.cell(r, "ol-no").textContent).sort();
    assert.deepEqual(shown, expect[name], name);
    assert.equal(String(shown.length), num(tiles()[i]), `${name}: the count equals the rows`);
    tiles()[i].fire("click"); await t.settle(); // again clears
    assert.equal(t.rows().length, 6);
  }
});

test("Mark returned to sender lives in the Shipment card of Show details (shipped, not delivered), confirms first, then posts one return with the row's state_version", async () => {
  const ship = { shipping_enabled: true };
  const shipment = { courier: "lbc", courier_label: "LBC", tracking_number: "T1", shipped_on: "2026-12-04", recorded_by: "Ana" };
  const t = await openPage({ orders: [order("o1", "SMP1", { ...ship, shipment_status: "shipped", courier: "LBC", tracking_number: "T1" })], detail: { ...ship, shipment_status: "shipped", shipment } });
  assert.ok(!labelsOf(t, 0).some((l) => /returned/i.test(String(l))), "no returned icon in Action");
  t.btns(t.cell(t.rows()[0], "ol-act")).filter((x) => x.getAttribute("aria-label") === "Show details")[0].fire("click"); await t.settle();
  const b = t.btns(t.$("po-body").all((n) => n.classList.contains("mc-detail"))[0]).filter((x) => x.textContent === "Mark returned to sender")[0];
  assert.ok(b, "the button is in the Shipment card");
  b.fire("click"); await t.settle();
  assert.ok(!t.calls.some((c) => /\/return\//.test(c)), "nothing is sent before the confirm");
  const go = t.$("po-dlg-slot").all((n) => n.tagName === "BUTTON" && n.textContent === "Mark returned to sender")[0];
  go.fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => /^POST .*pack\/orders\/o1\/return\/ \{"state_version":3\}$/.test(c)), t.calls.join("\n"));
});

const slotsOf = (t: Awaited<ReturnType<typeof openPage>>, i: number) => {
  const act = t.cell(t.rows()[i], "ol-act") as unknown as { children: N[] };
  return act.children.map((n) => ({ tag: n.tagName, l: n.getAttribute("aria-label"), cls: n.getAttribute("class") ?? "", tip: n.getAttribute("data-tip"), off: n.getAttribute("aria-disabled") === "true" && (n as unknown as { disabled: boolean }).disabled === true }));
};

test("Action is exactly two slots on every row: the current-stage icon (or an empty placeholder), then Show details", async () => {
  const ship = { shipping_enabled: true, can_book: true };
  const rows = [
    order("a", "SMP1", { payment_status: "pending_review" }),                                  // 0 Review payment
    order("b", "SMP2", { payment_status: "rejected" }),                                        // 1 Review payment (Approve still possible)
    order("c", "SMP3", { ...ship, shipment_status: "not_shipped", needs_attention: true, can_book: false, registration_pending: true }), // 2 Needs attention
    order("d", "SMP4", { ...ship, shipment_status: "not_shipped" }),                           // 3 Book to courier
    order("e", "SMP5", { ...ship, shipment_status: "shipped" }),                               // 4 Mark delivered
    order("f", "SMP6", { ...ship, shipment_status: "shipped", needs_attention: true, registration_pending: true }), // 5 shipped and not registered: Needs attention (NEEDS-ATTENTION-DEF)
    order("g", "SMP7", { ...ship, shipment_status: "delivered" }),                             // 6 empty
    order("h", "SMP8", { ...ship, shipment_status: "returned" }),                              // 7 empty
    order("i", "SMP9"),                                                                        // 8 verified, no shipping: empty
    order("j", "SMP10", { ...ship, shipment_status: "delivered", needs_attention: true }),     // 9 delivered: empty
  ];
  const t = await openPage({ orders: rows });
  assert.equal(t.rows().length, 10);
  for (let i = 0; i < 10; i++) { const s = slotsOf(t, i); assert.equal(s.length, 2, `row ${i}: two slots`); assert.equal(s[1].l, "Show details"); }
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => slotsOf(t, i)[0].l), ["Review payment", "Review payment", "Needs attention", "Book to courier", "Mark delivered", "Needs attention"]);
  for (const i of [6, 7, 8, 9]) { const s = slotsOf(t, i)[0]; assert.equal(s.tag, "SPAN"); assert.match(s.cls, /ol-ph/); }
  // the four icons are distinct shapes: the delivered icon is not the truck
  const d = (i: number) => t.cell(t.rows()[i], "ol-act").all((n) => n.tagName === "PATH")[0].getAttribute("d");
  assert.equal(new Set([0, 2, 3, 4].map(d)).size, 4);
  // no inline Approve / Reject… anywhere in the rows
  for (let i = 0; i < 10; i++) assert.ok(!t.btns(t.rows()[i]).some((b) => /^(Approve|Reject)/.test(b.textContent)), "no inline Approve / Reject");
});

test("a verified, unshipped order that cannot be booked shows Needs attention, not a greyed truck; a greyed truck stays only for another non-bookable state", async () => {
  const base = { shipping_enabled: true, shipment_status: "not_shipped" };
  const t = await openPage({ orders: [
    order("a", "SMP1", { ...base, needs_attention: true, can_book: false, registration_pending: true }),
    order("b", "SMP2", { ...base, needs_attention: false, can_book: false }),
  ] });
  assert.equal(slotsOf(t, 0)[0].l, "Needs attention");
  const g = slotsOf(t, 1)[0];
  assert.deepEqual([g.l, g.off, g.tip], ["Book to courier: Not ready to book yet", true, "Not ready to book yet"]);
  t.btns(t.cell(t.rows()[1], "ol-act")).filter((b) => /^Book to courier/.test(b.getAttribute("aria-label") ?? ""))[0].fire("click"); await t.settle();
  assert.equal(t.$("po-dlg-slot").all((n) => n.tagName === "BUTTON").length, 0, "a greyed truck opens nothing");
});

const slotBtn = (t: Awaited<ReturnType<typeof openPage>>, i: number, label: string) => t.btns(t.cell(t.rows()[i], "ol-act")).filter((b) => b.getAttribute("aria-label") === label)[0];
const dlgBtns = (t: Awaited<ReturnType<typeof openPage>>) => t.btns(t.$("po-dlg-slot"));
const dlgText = (t: Awaited<ReturnType<typeof openPage>>) => t.$("po-dlg-slot").textContent;

test("Review payment opens a pop-up with the payment details; Approve posts the existing route with the row's state_version", async () => {
  const sub = { id: "s1", seq: 1, account_kind: "bank", account_provider_name: "BDO", account_name: "Sante Store", account_number_last4: "1234", reference_number: "REF-77", amount_sent_centavos: 148800, sender_bank: "BPI", sender_name: "Ana Santos", sender_account_number: "9", transferred_at: "2026-12-04T02:00:00Z", submitted_at: "2026-12-04T03:00:00Z", content_type: "image/png", decisions: [] };
  const t = await openPage({ orders: [order("a", "SMP1", { payment_status: "pending_review" })], detail: { payment_status: "pending_review", submissions: [sub], buyer_name: "Buyer SMP1" } });
  assert.equal(dlgBtns(t).length, 0);
  slotBtn(t, 0, "Review payment").fire("click"); await t.settle();
  const txt = dlgText(t);
  for (const w of ["SMP1", "Buyer SMP1", "₱1,488.00", "Bank transfer", "REF-77", "BPI", "Ana Santos", "BDO"]) assert.ok(txt.includes(w), w);
  assert.ok(t.$("po-dlg-slot").all((n) => n.tagName === "IMG").length === 1, "the proof image is shown from the proof route");
  assert.ok(t.calls.some((c) => /\/pack\/orders\/a\/proofs\/s1\//.test(c)), "the proof is read through the authenticated proof route");
  assert.deepEqual(dlgBtns(t).map((b) => b.textContent).filter((x) => /^(Approve|Reject…|Close)$/.test(x)), ["Reject…", "Approve"], "no Close button: the card has the X");
  assert.equal(dlgBtns(t).filter((b) => b.getAttribute("aria-label") === "Close").length, 1, "the X at the top right");
  assert.ok(!t.calls.some((c) => /approve/.test(c)), "nothing is decided by opening it");
  dlgBtns(t).filter((b) => b.textContent === "Approve")[0].fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => /^POST .*pack\/orders\/a\/approve\/ \{"state_version":3\}$/.test(c)), t.calls.join("\n"));
  assert.equal(dlgBtns(t).length, 0, "the pop-up closes after the decision");
});

test("Reject… in the Review payment pop-up runs the existing reason picker and posts the reason with the state_version", async () => {
  const t = await openPage({ orders: [order("a", "SMP1", { payment_status: "pending_review" })], detail: { payment_status: "pending_review", submissions: [] } });
  slotBtn(t, 0, "Review payment").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Reject…")[0].fire("click"); await t.settle();
  assert.match(dlgText(t), /Reason for rejection/);
  const radio = t.$("po-dlg-slot").all((n) => n.tagName === "INPUT" && n.getAttribute("value") === "proof_unreadable")[0];
  radio.fire("change"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Confirm Reject")[0].fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => /^POST .*pack\/orders\/a\/reject\/ \{"reason_code":"proof_unreadable","state_version":3\}$/.test(c)), t.calls.join("\n"));
});

const STALE_TEXT = "This order changed. Reload it and try again.";
const rejectFlow = async (decision: { status: number; body: unknown }) => {
  const t = await openPage({ orders: [order("a", "SMP1", { payment_status: "pending_review" })], detail: { payment_status: "pending_review", submissions: [] }, decision });
  slotBtn(t, 0, "Review payment").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Reject…")[0].fire("click"); await t.settle();
  t.$("po-dlg-slot").all((n) => n.tagName === "INPUT" && n.getAttribute("value") === "proof_unreadable")[0].fire("change"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Confirm Reject")[0].fire("click"); await t.settle();
  return t;
};
const listCalls = (t: Awaited<ReturnType<typeof openPage>>) => t.calls.filter((c) => /^GET .*pack\/orders\/\?/.test(c)).length;

test("Confirm Reject with a non-stale 409 (wrong_status) shows the server's own message inside the dialog, not the stale text, and reloads the list", async () => {
  const t = await rejectFlow({ status: 409, body: { error: { code: "wrong_status", message: "This payment cannot be changed now." } } });
  assert.match(dlgText(t), /This payment cannot be changed now\./);
  assert.ok(!dlgText(t).includes(STALE_TEXT), "not the stale text");
  assert.ok(listCalls(t) >= 2, "the list is reloaded");
  const confirm = dlgBtns(t).filter((b) => b.textContent === "Confirm Reject")[0];
  assert.ok(confirm && confirm.getAttribute("aria-busy") !== "true", "the button is not stuck busy");
});

test("Confirm Reject with a stale 409 still says the order changed", async () => {
  const t = await rejectFlow({ status: 409, body: { error: { code: "stale", message: "Reload." } } });
  assert.ok(t.$("po-dlg-slot").textContent.length >= 0);
  assert.ok(t.doc.body.textContent.includes(STALE_TEXT) || dlgText(t).includes(STALE_TEXT), "the stale text shows");
  assert.ok(!dlgText(t).includes("Reload."), "the server message is not used for a stale conflict");
});

test("Approve with a non-stale 409 shows the server's message in the error toast, not the stale text", async () => {
  const t = await openPage({ orders: [order("a", "SMP1", { payment_status: "pending_review" })], detail: { payment_status: "pending_review", submissions: [] }, decision: { status: 409, body: { error: { code: "wrong_status", message: "This payment cannot be changed now." } } } });
  slotBtn(t, 0, "Review payment").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Approve")[0].fire("click"); await t.settle();
  const all = t.doc.body.textContent;
  assert.ok(all.includes("This payment cannot be changed now."), all);
  assert.ok(!all.includes(STALE_TEXT), "not the stale text");
  assert.ok(listCalls(t) >= 2, "the list is reloaded");
});

test("a rejected payment still offers Approve (no Reject…) in the pop-up", async () => {
  const t = await openPage({ orders: [order("b", "SMP2", { payment_status: "rejected" })], detail: { payment_status: "rejected", submissions: [] } });
  slotBtn(t, 0, "Review payment").fire("click"); await t.settle();
  assert.deepEqual(dlgBtns(t).map((b) => b.textContent).filter((x) => /^(Approve|Reject…)$/.test(x)), ["Approve"]);
});

test("Needs attention with a registration pending mounts the Registration card from Show details (Start posts the state_version)", async () => {
  const started: unknown[] = [];
  const registration = { id: "m1", name: "Ana Santos", status: "ready_to_register", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: { desired_username: "ana1" } };
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, missing_address: false, can_book: false })], detail: { registration }, started });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  assert.match(dlgText(t), /Registration/);
  assert.match(dlgText(t), /ana1/);
  assert.doesNotMatch(dlgText(t), /hasn't given a delivery address/);
  dlgBtns(t).filter((b) => b.textContent === "Start registration")[0].fire("click"); await t.settle();
  assert.deepEqual(started, [{ state_version: 7 }]);
});

test("the Registration card says Email not verified / Mobile not verified only when the API says false; Start stays", async () => {
  const base = { id: "m1", name: "Ana Santos", status: "ready_to_register", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: { desired_username: "ana1" } };
  const seen: string[] = [];
  for (const extra of [{ email_verified: false, mobile_verified: false }, { email_verified: false, mobile_verified: true }, { email_verified: true, mobile_verified: true }, {}]) {
    const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, missing_address: false, can_book: false })], detail: { registration: { ...base, ...extra } } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    const txt = dlgText(t);
    seen.push([/Email not verified/.test(txt) ? "E" : "", /Mobile not verified/.test(txt) ? "M" : ""].join(""));
    assert.ok(dlgBtns(t).some((b) => b.textContent === "Start registration"), "Start stays allowed");
  }
  assert.deepEqual(seen, ["EM", "E", "", ""]);
});

test("Start registration with a non-stale 409 toasts the server's message, not the stale text, and reads the order again; a stale 409 keeps the stale text", async () => {
  const registration = { id: "m1", name: "Ana Santos", status: "ready_to_register", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: { desired_username: "ana1" } };
  const ord = order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, missing_address: false, can_book: false });
  for (const [code, message, stale] of [["registration_pending", "That registration cannot be started now.", false], ["stale", "Reload.", true]] as const) {
    const t = await openPage({ orders: [ord], detail: { registration }, regAnswer: { status: 409, body: { error: { code, message } } } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    dlgBtns(t).filter((b) => b.textContent === "Start registration")[0].fire("click"); await t.settle();
    const all = t.doc.body.textContent;
    if (stale) { assert.ok(!all.includes("That registration cannot be started now."), all); assert.ok(/changed/.test(all), all); }
    else { assert.ok(all.includes(message), all); assert.ok(!/This registration changed/.test(all), all); }
  }
});

test("Needs attention with a missing address shows the buyer's contact and the note, and Add shipping details", async () => {
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: false, missing_address: true, can_book: false })], detail: { buyer_name: "Buyer SMP1", mobile_masked: "0917***4567", contact_mobile: "+639170000000", member_contact: { name: "Ana", email: "ana@example.test", mobile: "+639175550705", email_state: "pending", mobile_state: "verified", has_signed_in: false } } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  const txt = dlgText(t);
  for (const w of ["The buyer hasn't given a delivery address yet.", "Ana", "+639175550705", "ana@example.test"]) assert.ok(txt.includes(w), w);
  assert.doesNotMatch(txt, /Registration/);
  assert.ok(!txt.includes("0917***4567"), "the full mobile, not the masked one");
  assert.deepEqual(dlgBtns(t).map((b) => b.textContent).filter(Boolean), ["Update", "Add shipping details"], "no Close button");
  assert.equal(dlgBtns(t).filter((b) => b.getAttribute("aria-label") === "Close").length, 1, "the X at the top right");
  const row = t.$("po-dlg-slot").all((n) => n.classList.contains("po-pair"))[0];
  assert.deepEqual(row.all((n) => n.tagName === "BUTTON").map((b) => b.textContent), ["Update", "Add shipping details"], "both on one line");
});

const ATTN = () => order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: false, missing_address: true, can_book: false });
const EMAIL_DETAIL = { buyer_name: "Buyer SMP1", mobile_masked: "0917***4567", contact_mobile: "+639170000000", member_contact: { name: "Ana", email: "ana@example.test", mobile: "+639175550705", email_state: "pending", mobile_state: "verified", has_signed_in: false } };
const dlgInput = (t: Awaited<ReturnType<typeof openPage>>, name: string) => t.$("po-dlg-slot").all((n) => n.getAttribute("name") === name)[0];

test("Needs attention: the contact shows Name, Mobile and the full Email with an Update that posts new_email and new_mobile, shows the saved message and reads the order again", async () => {
  const t = await openPage({ orders: [ATTN()], detail: EMAIL_DETAIL });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  const txt = dlgText(t);
  for (const w of ["Name", "Mobile", "Email", "ana@example.test", "+639175550705"]) assert.ok(txt.includes(w), w);
  assert.ok(!/Help this member|sign in/i.test(txt));
  assert.ok(!txt.includes("+639170000000"), "the mobile is the member's on file, not the one typed on the order");
  assert.equal((txt.match(/\(not yet verified\)/g) ?? []).length, 1, "only the pending email carries the note");
  dlgBtns(t).filter((b) => b.textContent === "Update")[0].fire("click"); await t.settle();
  assert.match(dlgText(t), /New email/); assert.match(dlgText(t), /New mobile/);
  assert.equal(t.doc.getElementById("ct-dlg-new_mobile-a-country")!.value, "PH +63", "the Philippines is the default country");
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  assert.match(dlgText(t), /Nothing to change\. Enter a new email or mobile\./, "one of the two is required");
  assert.ok(!t.calls.some((c) => /contact\//.test(c)));
  const em = dlgInput(t, "new_email"), mo = dlgInput(t, "new_mobile");
  em.value = "bad"; em.fire("input"); mo.value = "123"; mo.fire("input");
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  assert.match(dlgText(t), /valid email/); assert.match(dlgText(t), /10-digit mobile/);
  const em2 = dlgInput(t, "new_email"), mo2 = dlgInput(t, "new_mobile");
  em2.value = "  new@example.test "; em2.fire("input"); mo2.value = "917 123 4567"; mo2.fire("input");
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  const post = t.calls.filter((c) => /^POST .*pack\/orders\/a\/contact\/ /.test(c));
  assert.equal(post.length, 1, t.calls.join("\n"));
  assert.deepEqual(JSON.parse(post[0].replace(/^POST \S+ /, "")), { new_email: "new@example.test", new_mobile: "09171234567" }, "no state_version: the contract takes only the two fields");
  assert.ok(t.doc.body.textContent.includes("Saved. The new email is on file."), "the API's saved_message is shown");
  assert.ok(t.calls.filter((c) => /^GET .*pack\/orders\/a\/$/.test(c)).length >= 2, "the order detail is read again");
  assert.ok(!dlgBtns(t).some((b) => b.textContent === "Continue"), "the form closes");
});

test("Update: API 422 and 409 field messages show under the fields; a 409 member_closed shows its message; no member means no Update", async () => {
  const t = await openPage({ orders: [ATTN()], detail: EMAIL_DETAIL, contact: { status: 422, body: { error: { code: "invalid", message: "Check the fields.", fields: { new_email: ["That email is already used by another member."], new_mobile: ["That mobile is already used."] } } } } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Update")[0].fire("click"); await t.settle();
  const em = dlgInput(t, "new_email"); em.value = "x@example.test"; em.fire("input");
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  assert.match(dlgText(t), /already used by another member/); assert.match(dlgText(t), /That mobile is already used/);
  assert.ok(dlgBtns(t).some((b) => b.textContent === "Continue"), "the form stays open");
  const c = await openPage({ orders: [ATTN()], detail: EMAIL_DETAIL, contact: { status: 409, body: { error: { code: "member_closed", message: "This member's account is closed." } } } });
  slotBtn(c, 0, "Needs attention").fire("click"); await c.settle();
  dlgBtns(c).filter((b) => b.textContent === "Update")[0].fire("click"); await c.settle();
  const m = dlgInput(c, "new_mobile"); m.value = "9171234567"; m.fire("input");
  dlgBtns(c).filter((b) => b.textContent === "Continue")[0].fire("click"); await c.settle();
  assert.match(c.doc.body.textContent, /This member's account is closed\./);
  const n = await openPage({ orders: [ATTN()], detail: { buyer_name: "Buyer SMP1", mobile_masked: "0917***4567", contact_mobile: "+639170000000", member_contact: null } });
  slotBtn(n, 0, "Needs attention").fire("click"); await n.settle();
  assert.ok(!dlgBtns(n).some((b) => b.textContent === "Update"), "an order with no member has no Update");
});

test("Update contact: either field may be empty (empty keeps the current value and is not sent); both empty makes no request; 422 nothing_to_change and 429 have friendly texts", async () => {
  const run = async (fill: Record<string, string>, extra: Record<string, unknown> = {}) => {
    const t = await openPage({ orders: [ATTN()], detail: EMAIL_DETAIL, ...extra });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    dlgBtns(t).filter((b) => b.textContent === "Update")[0].fire("click"); await t.settle();
    assert.match(dlgText(t), /Leave a field empty to keep the current one\./);
    for (const [k, val] of Object.entries(fill)) { const i = dlgInput(t, k); i.value = val; i.fire("input"); }
    dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
    return { t, posts: t.calls.filter((c: string) => /^POST .*pack\/orders\/a\/contact\/ /.test(c)).map((c: string) => JSON.parse(c.replace(/^POST \S+ /, ""))) };
  };
  const a = await run({ new_email: "only@example.test" });
  assert.deepEqual(a.posts, [{ new_email: "only@example.test" }], "email only: the mobile is not sent");
  assert.ok(!/valid email|10-digit/.test(a.t.doc.body.textContent));
  const b = await run({ new_mobile: "917 123 4567" });
  assert.deepEqual(b.posts, [{ new_mobile: "09171234567" }], "mobile only: the email is not sent");
  const c = await run({});
  assert.equal(c.posts.length, 0, "both empty: no request");
  assert.match(dlgText(c.t), /Nothing to change\. Enter a new email or mobile\./);
  const p = await run({ new_mobile: "9171" });
  assert.equal(p.posts.length, 0); assert.match(dlgText(p.t), /10-digit/, "partial mobile digits are still an error");
  const n = await run({ new_email: "x@example.test" }, { contact: { status: 422, body: { error: { code: "nothing_to_change", message: "Nothing changed." } } } });
  assert.match(dlgText(n.t), /Nothing to change\. Enter a new email or mobile\./);
  const l = await run({ new_email: "x@example.test" }, { contact: { status: 429, body: { error: { code: "rate_limited", message: "Too many attempts. Please wait and try again." } } } });
  assert.match(l.t.doc.body.textContent, /You've reached today's limit for contact updates\. Try again tomorrow\./);
  assert.ok(!/Too many attempts/.test(l.t.doc.body.textContent));
});

test("Show details: the Buyer card shows the full Email with Update (same form)", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")], detail: { ...EMAIL_DETAIL } });
  t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Show details")[0].fire("click"); await t.settle();
  const det = t.$("po-body").all((n) => n.classList.contains("mc-detail"))[0];
  assert.ok(det.textContent.includes("ana@example.test"));
  const up = det.all((n) => n.tagName === "BUTTON" && n.textContent === "Update")[0];
  assert.ok(up, "Update is in Show details");
  up.fire("click"); await t.settle();
  assert.ok(t.$("po-dlg-slot").all((n) => n.getAttribute("name") === "new_email").length === 1, "Update opens its own pop-up");
});

test("Needs attention with both shows both sections", async () => {
  const registration = { id: "m1", name: "Ana Santos", status: "ready_to_register", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: {} };
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, missing_address: true, can_book: false })], detail: { registration } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  assert.match(dlgText(t), /Registration/);
  assert.match(dlgText(t), /The buyer hasn't given a delivery address yet\./);
});

test("Mark delivered (shipped) uses the existing deliver flow: it posts the delivery with the state_version", async () => {
  const shipment = { courier: "lbc", courier_label: "LBC", tracking_number: "T1", shipped_on: "2026-12-04", recorded_by: "Ana" };
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "shipped", courier: "LBC" })], detail: { shipping_enabled: true, shipment_status: "shipped", shipment } });
  slotBtn(t, 0, "Mark delivered").fire("click"); await t.settle();
  assert.match(dlgText(t), /Mark order SMP1 delivered/);
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Confirm delivered")[0].fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => /^POST .*pack\/orders\/a\/delivery\/ \{"delivered_on":"[0-9-]+","state_version":3\}$/.test(c)), t.calls.join("\n"));
});

test("the table lists 10 orders a page with a pager; a card filter or a search goes back to page 1", async () => {
  const many = Array.from({ length: 23 }, (_, i) => order(`o${i + 1}`, `SMP${String(i + 1).padStart(2, "0")}`, i % 2 ? { payment_status: "pending_review" } : {}));
  const t = await openPage({ orders: many });
  const nos = () => t.rows().map((r) => t.cell(r, "ol-no").textContent);
  const pg = () => t.$("po-body").all((n) => n.classList.contains("ol-pg"))[0];
  const pbtn = (label: string) => t.$("po-body").all((n) => n.classList.contains("ol-pager"))[0].all((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  const off = (b: N) => (b as unknown as { disabled: boolean }).disabled;
  assert.equal(t.rows().length, 10);
  assert.equal(pg().textContent, "Page 1 of 3");
  assert.ok(off(pbtn("Previous")) && !off(pbtn("Next")));
  assert.match(t.$("po-body").textContent, /23 under current filters/, "the count covers every order");
  pbtn("Next").fire("click"); await t.settle(); pbtn("Next").fire("click"); await t.settle();
  assert.equal(pg().textContent, "Page 3 of 3");
  assert.equal(t.rows().length, 3);
  assert.ok(off(pbtn("Next")));
  // a card filter resets to page 1
  const tiles = t.$("po-body").all((n) => n.classList.contains("ol-tile"));
  assert.equal(tiles[0].all((n) => n.classList.contains("n"))[0].textContent, "11", "the card counts are over all orders");
  tiles[0].fire("click"); await t.settle();
  assert.equal(pg().textContent, "Page 1 of 2");
  assert.equal(t.rows().length, 10);
  pbtn("Next").fire("click"); await t.settle();
  assert.equal(t.rows().length, 1);
  // a search resets to page 1 too
  const q = t.$("po-q"); q.value = "SMP0"; q.fire("input"); q.fire("keydown", { key: "Enter" }); await t.settle();
  assert.ok(!t.$("po-body").all((n) => n.classList.contains("ol-pager")).length || /Page 1 of/.test(pg().textContent));
  assert.ok(nos().every((n) => n.startsWith("SMP0")));
  // fewer than 11 orders: no pager
  const few = await openPage({ orders: many.slice(0, 10) });
  assert.equal(few.$("po-body").all((n) => n.classList.contains("ol-pager")).length, 0);
});

test("CSS: the Action header and icons are centred, the pager exists, and the stage icons are styled", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-orders.css"), "utf8");
  assert.match(css, /\.ol-th \.c\{text-align:center/);
  assert.match(css, /@media \(min-width:900px\)\{\s*\.sms-app \.ol-act\{display:grid;grid-template-columns:44px 44px;gap:8px;justify-content:center\}/);
  assert.doesNotMatch(css, /\.ol-act\{[^}]*justify-content:end/);
  for (const c of [".ol-ib.pay", ".ol-ib.attn", ".ol-ib.deliver", ".ol-ph", ".ol-pager", ".po-dialog.po-wide"]) assert.ok(css.includes(c), c);
});

test("Show details opens one order at a time; the open order's wrapper is marked", async () => {
  const t = await openPage({ orders: [order("a", "SMP1"), order("b", "SMP2")] });
  const open = t.btns(t.cell(t.rows()[0], "ol-act")).filter((x) => x.getAttribute("aria-label") === "Show details")[0];
  assert.ok(!t.rows()[0].parentNode!.classList.contains("is-open"));
  open.fire("click"); await t.settle();
  const wrap = t.rows()[0].parentNode!;
  assert.ok(wrap.classList.contains("is-open") && wrap.all((n) => n.classList.contains("mc-detail")).length === 1, "row and detail share one wrapper");
  assert.ok(!t.rows()[1].parentNode!.classList.contains("is-open"));
  t.btns(t.cell(t.rows()[1], "ol-act")).filter((x) => x.getAttribute("aria-label") === "Show details")[0].fire("click"); await t.settle();
  assert.ok(!t.rows()[0].parentNode!.classList.contains("is-open"), "the first one closed");
  assert.ok(t.rows()[1].parentNode!.classList.contains("is-open"));
  assert.equal(t.$("po-body").all((n) => n.classList.contains("mc-detail")).length, 1);
});

test("there is no Payment review queue; an Under review order is a row of the table with the Review payment icon in Action", async () => {
  const t = await openPage({ orders: [order("a", "SMP1", { payment_status: "pending_review" })] });
  assert.doesNotMatch(t.$("po-body").textContent, /Payment review queue|newest proof first/);
  assert.equal(t.$("po-body").all((n) => n.classList.contains("mc-ticket")).length, 0);
  assert.equal(t.rows().length, 1);
  assert.deepEqual(labelsOf(t, 0), ["Review payment", "Show details"]);
});

test("owner Action: Review payment and an icon-only Book to courier; there is no Register member icon, and the Registration card is in Show details", async () => {
  const registration = { id: "m1", name: "Ana Santos", status: "ready_to_register", order_number: "SMP3", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: { desired_username: "ana1" } };
  const t = await openPage({
    orders: [order("a", "SMP1", { payment_status: "pending_review" }), order("b", "SMP2", { payment_status: "rejected" }), order("c", "SMP3", { shipping_enabled: true, shipment_status: "not_shipped", can_book: true })],
    detail: { registration },
  });
  assert.deepEqual(labelsOf(t, 0), ["Review payment", "Show details"]);
  assert.deepEqual(labelsOf(t, 1), ["Review payment", "Show details"]);
  assert.deepEqual(labelsOf(t, 2), ["Book to courier", "Show details"]);
  for (const i of [0, 1, 2]) assert.ok(!t.btns(t.cell(t.rows()[i], "ol-act")).some((b) => /Register member/.test(b.getAttribute("aria-label") ?? "")), "no Register member icon");
  const ib = t.btns(t.cell(t.rows()[2], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Book to courier")[0];
  assert.equal(ib.textContent, "", "Book to courier is icon-only");
  assert.equal(ib.getAttribute("data-tip"), "Book to courier");
  slotBtn(t, 0, "Review payment").fire("click"); await t.settle();
  t.btns(t.$("po-dlg-slot")).filter((b) => b.textContent === "Approve")[0].fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => /^POST .*pack\/orders\/a\/approve\//.test(c)), "Approve reuses the existing route");
  t.btns(t.cell(t.rows()[2], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Show details")[0].fire("click"); await t.settle();
  assert.match(t.rows()[2].parentNode!.textContent, /Registration/);
});

test("Show details carries the Registration card: Start posts the row's state_version and the card switches in place (no reload)", async () => {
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
  assert.equal(t.calls.filter((c) => /GET .*pack\/orders\/o1\//.test(c)).length, before, "no reload: the button switches in place");
});

test("an older API (no registration, no has_signed_in) shows no Registration card and no help action", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")], members: { o1: { id: "m1", closed: false } } });
  const open = t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => /details/.test(b.getAttribute("aria-label") ?? ""))[0];
  open.fire("click"); await t.settle();
  const detail = t.$("po-body").all((n) => n.classList.contains("mc-detail"))[0];
  assert.doesNotMatch(detail.textContent, /Registration/);
});

test("hide() of the Orders page runs without throwing (no leftover tab references)", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")] });
  const w = t.window as { NOPackOrders: { hide(): void } };
  assert.doesNotThrow(() => w.NOPackOrders.hide());
  assert.equal(t.$("view-pack-orders").hidden, false);
});

test("a long Member value wraps inside its column: the cell is the shared c-cus, which has min-width:0 and wraps unbroken text from 900px up", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001", { buyer_name: "rosa.dist.very.long.unbroken.address@example.test" })] });
  const c = t.cell(t.rows()[0], "c-cus");
  assert.ok(c, "the Member cell carries c-cus");
  assert.equal(c.textContent, "rosa.dist.very.long.unbroken.address@example.test");
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-orders.css"), "utf8");
  assert.match(css, /@media \(min-width:900px\)\{\s*\.sms-app \.ol-row \.c-cus\{min-width:0;overflow-wrap:anywhere;word-break:break-word\}/);
});

/* ---- Add shipping details (owner) ---- */
const addrOrder = (over: Record<string, unknown> = {}) => order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: false, missing_address: true, can_book: false, ...over });
const byIdIn = (t: Awaited<ReturnType<typeof openPage>>, root: N, id: string) => root.all((n) => n.getAttribute("id") === id)[0];
const GOOD: Record<string, string> = { receiver_name: "Ana Santos", receiver_mobile: "917 555 0705", province: "Rizal", city: "Antipolo", barangay: "San Roque", zip: "1870", line: "12 Mabini St, Unit 3B", landmark: "Near the barangay hall" };
async function fillAddr(t: Awaited<ReturnType<typeof openPage>>, where: string, vals: Record<string, string>) {
  for (const [k, v] of Object.entries(vals)) { const i = t.doc.body.all((n) => n.getAttribute("id") === `ad-dlg-${k}-a`)[0]; i.value = v; i.fire("input"); }
}

test("Add shipping details: only for a verified, unshipped order with no address; the pop-up form posts the body (09XXXXXXXXX mobile, zip) and stays open", async () => {
  for (const over of [{ payment_status: "pending_review" }, { shipment_status: "shipped" }, { shipment_status: "delivered" }, { shipment_status: "returned" }, { missing_address: false }]) {
    const n = await openPage({ orders: [addrOrder({ needs_attention: true, ...over })] });
    if (over.missing_address === false) continue;
    const b = slotBtn(n, 0, "Needs attention"); if (b) { b.fire("click"); await n.settle(); assert.ok(!dlgBtns(n).some((x) => x.textContent === "Add shipping details"), JSON.stringify(over)); }
  }
  const t = await openPage({ orders: [addrOrder()], detail: { buyer_name: "Buyer SMP1" } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Add shipping details")[0].fire("click"); await t.settle();
  assert.match(dlgText(t), /Receiver Mobile \*/); assert.match(dlgText(t), /\+63/);
  await fillAddr(t, "a", GOOD);
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  const post = t.calls.filter((c) => c.startsWith("POST") && /address\/ /.test(c));
  assert.equal(post.length, 1);
  assert.deepEqual(JSON.parse(post[0].replace(/^POST \S+ /, "")), { receiver_name: "Ana Santos", receiver_mobile: "09175550705", line: "12 Mabini St, Unit 3B", province: "Rizal", city: "Antipolo", barangay: "San Roque", landmark: "Near the barangay hall", zip: "1870", state_version: 3 });
  assert.ok(!dlgText(t).includes("Receiver"), "the pop-up closes after the save");
});

test("Add shipping details: client checks (required, mobile 10 digits starting 9, ZIP 4 digits) block the post and mark the fields", async () => {
  const t = await openPage({ orders: [addrOrder()] });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Add shipping details")[0].fire("click"); await t.settle();
  await fillAddr(t, "a", { ...GOOD, receiver_name: "", receiver_mobile: "817 555 0705", zip: "18A" });
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  assert.ok(!t.calls.some((c) => /address\//.test(c) && c.startsWith("POST")));
  const txt = dlgText(t);
  for (const w of ["Enter the receiver name.", "10-digit mobile number, starting with 9", "4-digit ZIP code"]) assert.ok(txt.includes(w), w);
});

test("Add shipping details from Show details (Delivery card): 422 maps field errors, a stale 409 says the order changed, another 409 shows the server's message", async () => {
  for (const [ans, want, notWant] of [
    [{ status: 422, body: { error: { code: "invalid", message: "Check.", fields: { zip: "That ZIP code does not match the city." } } } }, "That ZIP code does not match the city.", "This order changed"],
    [{ status: 409, body: { error: { code: "stale", message: "Old." } } }, "This order changed", "Shipping details added"],
    [{ status: 409, body: { error: { code: "address_on_file", message: "This order already has an address." } } }, "This order already has an address.", "This order changed"],
  ] as const) {
    const t = await openPage({ orders: [addrOrder()], address: ans });
    slotBtn(t, 0, "Show details").fire("click"); await t.settle();
    t.doc.body.all((n) => n.getAttribute("id") === "ad-open-d-a")[0].fire("click"); await t.settle();
    await fillAddr(t, "d", GOOD);
    t.doc.body.all((n) => n.tagName === "BUTTON" && n.textContent === "Continue")[0].fire("click"); await t.settle();
    assert.ok(t.doc.body.textContent.includes(want), want);
    assert.ok(!t.doc.body.textContent.includes(notWant), notWant);
  }
});

test("Shipped date and Delivered date are the house date picker (PK Date): a data-pk-date input with max today (and min the shipped date), enhanced by PKDate.init, never left as a native control", async () => {
  const shipment = { courier: "lbc", courier_label: "LBC", tracking_number: "T1", shipped_on: "2026-12-04", recorded_by: "Ana" };
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "shipped", courier: "LBC" }), order("b", "SMP2", { shipping_enabled: true, shipment_status: "not_shipped", can_book: true })], detail: { shipping_enabled: true, shipment_status: "shipped", shipment } });
  const inited: unknown[] = []; (t.window as { PKDate?: unknown }).PKDate = { init: (r: unknown) => inited.push(r) };
  slotBtn(t, 0, "Mark delivered").fire("click"); await t.settle();
  const dd = t.$("po-dlg-slot").all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "date");
  assert.equal(dd.length, 1);
  assert.equal(dd[0].getAttribute("data-pk-date"), "");
  assert.equal(dd[0].getAttribute("min"), "2026-12-04");
  assert.match(dd[0].getAttribute("max") ?? "", /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(inited.length >= 1, "PKDate.init ran on the pop-up");
  assert.match(dlgText(t), /Delivered date/);
  assert.ok(!dlgBtns(t).some((b) => b.textContent === "Cancel"), "no Cancel button");
  dlgBtns(t).filter((b) => b.getAttribute("aria-label") === "Close")[0].fire("click"); await t.settle();
  inited.length = 0;
  slotBtn(t, 1, "Book to courier").fire("click"); await t.settle();
  const sd = t.$("po-dlg-slot").all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "date");
  assert.equal(sd.length, 1);
  assert.equal(sd[0].getAttribute("data-pk-date"), "");
  assert.match(sd[0].getAttribute("max") ?? "", /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(sd[0].getAttribute("min"), null);
  assert.ok(inited.length >= 1);
  assert.match(dlgText(t), /Shipped date/);
});

test("the Orders pages load the house date picker and the contact form: pack-select.js and .css on the owner page, order-contact.js on owner and Sales; the CSS styles the date box", () => {
  assert.ok(OWNER_SCRIPTS.includes("js/pack-select.js") && OWNER_SCRIPTS.includes("js/order-contact.js"));
  assert.ok(OWNER_STYLES.includes("css/pack-select.css"));
  assert.ok(OWNER_SCRIPTS.indexOf("js/pack-select.js") < OWNER_SCRIPTS.indexOf("js/store-pack-orders.js"));
  assert.ok(OWNER_SCRIPTS.indexOf("js/order-contact.js") < OWNER_SCRIPTS.indexOf("js/store-pack-orders.js"));
  assert.ok(SALES_SCRIPTS.includes("js/order-contact.js") && SALES_SCRIPTS.indexOf("js/order-contact.js") < SALES_SCRIPTS.indexOf("js/member-sales.js"));
  /* ORDER-CONTACT-COUNTRY (z8uq9n2dy1): the country picker is contact-editor.js's, so both pages load it, before the form, with its sheet ahead of the Orders sheet */
  for (const list of [OWNER_SCRIPTS, SALES_SCRIPTS]) assert.ok(list.includes("js/contact-editor.js") && list.indexOf("js/contact-editor.js") < list.indexOf("js/order-contact.js"));
  for (const list of [OWNER_STYLES, SALES_STYLES]) assert.ok(list.includes("css/contact-editor.css") && list.indexOf("css/contact-editor.css") < list.indexOf("css/pack-store-orders.css"));
  const css = readFileSync(path.join(PUBLIC, "css/pack-store-orders.css"), "utf8");
  assert.match(css, /\.po-dialog \.pk-date-box\{/);
  assert.match(css, /\.po-dialog \.pk-date-label\{display:none\}/);
  const pack = readFileSync(path.join(PUBLIC, "js/store-pack-orders.js"), "utf8");
  assert.doesNotMatch(pack, /type: "date" \}\)/, "no bare native date input");
});

test("Update: a 429 shows a readable message, and a 404 the generic one", async () => {
  for (const [status, re] of [[429, /today.s limit for contact updates/], [404, /not found/]] as const) {
    const t = await openPage({ orders: [ATTN()], detail: EMAIL_DETAIL, contact: { status, body: status === 404 ? { error: { code: "not_found", message: "" } } : { error: { code: "rate_limited" } } } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    dlgBtns(t).filter((b) => b.textContent === "Update")[0].fire("click"); await t.settle();
    const em = dlgInput(t, "new_email"); em.value = "x@example.test"; em.fire("input");
    dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
    assert.match(t.doc.body.textContent, re, String(status)); /* a toast (TOAST-MATCH-DASH) */
  }
});

test("on a phone the Orders pop-ups sit above the fixed bottom navigation (.mbn is z-index 110; the overlay is 130 up to 1024px) and the overlay covers the member bar on desktop too", () => {
  const bar = readFileSync(path.join(PUBLIC, "css/pack-member-bar.css"), "utf8");
  assert.match(bar, /\.mbn \{[^}]*z-index: 110/);
  const css = readFileSync(path.join(PUBLIC, "css/pack-store-orders.css"), "utf8");
  assert.match(css, /\.sms-app \.po-overlay\{position:fixed;inset:0;z-index:130;/);
  assert.match(css, /@media \(max-width:1024px\)\{\.sms-app \.po-overlay\{z-index:130\}/);
});

/* ORDERS-LOCAL-FEEDBACK-6: every pop-up closes with the X at the top right; no Close, Cancel or Back; one primary CTA; Update and Add shipping details are their own pop-ups */
const xOf = (t: Awaited<ReturnType<typeof openPage>>) => dlgBtns(t).filter((b) => b.getAttribute("aria-label") === "Close");
const labels = (t: Awaited<ReturnType<typeof openPage>>) => dlgBtns(t).map((b) => b.textContent).filter(Boolean);

test("Book to courier and Mark delivered: the X at the top right, no Cancel or Back, one Continue and then one confirm button; Esc and the X close", async () => {
  const shipment = { courier: "lbc", courier_label: "LBC", tracking_number: "T1", shipped_on: "2026-12-04", recorded_by: "Ana" };
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "shipped", courier: "LBC" }), order("b", "SMP2", { shipping_enabled: true, shipment_status: "not_shipped", can_book: true })], detail: { shipping_enabled: true, shipment_status: "shipped", shipment } });
  slotBtn(t, 1, "Book to courier").fire("click"); await t.settle();
  assert.equal(xOf(t).length, 1); assert.deepEqual(labels(t), ["Continue"]);
  xOf(t)[0].fire("click"); await t.settle();
  assert.equal(dlgBtns(t).length, 0, "the X closes it");
  slotBtn(t, 0, "Mark delivered").fire("click"); await t.settle();
  assert.equal(xOf(t).length, 1); assert.deepEqual(labels(t), ["Continue"]);
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  assert.deepEqual(labels(t), ["Confirm delivered"], "the confirm step has one button, no Back");
  (t.doc as unknown as { fire(t: string, e?: object): void }).fire("keydown", { key: "Escape", preventDefault() {} }); await t.settle();
  assert.equal(dlgBtns(t).length, 0, "Esc closes it");
});

test("Reject…: the X, no Cancel or Back", async () => {
  const t = await openPage({ orders: [order("a", "SMP1", { payment_status: "pending_review" })], detail: { payment_status: "pending_review", submissions: [] } });
  slotBtn(t, 0, "Review payment").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Reject…")[0].fire("click"); await t.settle();
  assert.equal(xOf(t).length, 1); assert.deepEqual(labels(t).filter((x) => x !== "Rejected"), ["Continue"]);
});

test("Update and Add shipping details close the Needs attention pop-up and open their own: X, no Cancel, one Continue; success closes it, toasts and reads the order again", async () => {
  const t = await openPage({ orders: [ATTN()], detail: EMAIL_DETAIL });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Update")[0].fire("click"); await t.settle();
  assert.doesNotMatch(dlgText(t), /Needs attention, order/, "the first pop-up is closed");
  assert.match(dlgText(t), /Update contact, order SMP1/);
  assert.equal(xOf(t).length, 1); assert.deepEqual(labels(t), ["Continue"]);
  const em = dlgInput(t, "new_email"); em.value = "new@example.test"; em.fire("input");
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  assert.equal(dlgBtns(t).length, 0, "closed after the save");
  assert.ok(t.doc.body.textContent.includes("Saved. The new email is on file."), "toast");
  const a = await openPage({ orders: [addrOrder()], detail: { buyer_name: "Buyer SMP1" } });
  slotBtn(a, 0, "Needs attention").fire("click"); await a.settle();
  dlgBtns(a).filter((b) => b.textContent === "Add shipping details")[0].fire("click"); await a.settle();
  assert.match(dlgText(a), /Add shipping details, order SMP1/); assert.doesNotMatch(dlgText(a), /Needs attention, order/);
  assert.equal(xOf(a).length, 1); assert.deepEqual(labels(a), ["Continue"]);
});

test("the buyer contact Update is gone once the order is shipped or later, in Show details and in Needs attention; the API flag decides when it is sent; a 409 refusal is an error toast", async () => {
  const MC = EMAIL_DETAIL.member_contact;
  for (const [over, det] of [[{ shipment_status: "shipped" }, {}], [{ shipment_status: "delivered" }, {}], [{ shipment_status: "returned" }, {}], [{}, { contact_update_allowed: false }], [{}, { member_contact: { ...MC, can_update: false } }]] as const) {
    const t = await openPage({ orders: [order("o1", "SMP1", { shipping_enabled: true, ...over })], detail: { ...EMAIL_DETAIL, ...det } });
    slotBtn(t, 0, "Show details").fire("click"); await t.settle();
    assert.ok(t.$("po-body").textContent.includes("ana@example.test"), JSON.stringify([over, det]));
    assert.ok(!t.$("po-body").all((n) => n.tagName === "BUTTON" && n.textContent === "Update").length, JSON.stringify([over, det]));
  }
  const flagged = await openPage({ orders: [order("o1", "SMP1", { shipping_enabled: true, shipment_status: "shipped" })], detail: { ...EMAIL_DETAIL, contact_update_allowed: true, member_contact: { ...MC, can_update: true } } });
  slotBtn(flagged, 0, "Show details").fire("click"); await flagged.settle();
  assert.ok(flagged.$("po-body").all((n) => n.tagName === "BUTTON" && n.textContent === "Update").length === 1, "contact_update_allowed and member_contact.can_update win over the status");
  const t = await openPage({ orders: [ATTN()], detail: EMAIL_DETAIL, contact: { status: 409, body: { error: { code: "order_shipped", message: "This order has shipped, so the buyer's details can no longer be updated." } } } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Update")[0].fire("click"); await t.settle();
  const em = dlgInput(t, "new_email"); em.value = "x@example.test"; em.fire("input");
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  assert.match(t.doc.body.textContent, /This order has shipped, so the buyer's details can no longer be updated\./);
});

test("the pop-up CSS puts a 44px X at the top right and two equal buttons on one line, one per row only under 360px", () => {
  const css = readFileSync(path.join(PUBLIC, "css/pack-store-orders.css"), "utf8");
  assert.match(css, /\.po-dialog \.po-x\{position:absolute;top:8px;right:8px;width:44px;height:44px/);
  assert.match(css, /\.po-actions\.po-pair \.no-btn[^}]*flex:1 1 calc\(50% - 6px\)/);
  assert.match(css, /@media \(max-width:359px\)\{[^}]*po-pair[^}]*flex-basis:100%/);
});

test("Mark registered opens its own pop-up (X, no Cancel, one Continue) on the same row as Update and Add shipping details; Continue posts the chosen username only, closes, and reads the order again", async () => {
  const registration = { id: "m1", name: "Ana Santos", status: "in_registration", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: { desired_username: "ana1" } };
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, missing_address: true, can_book: false })], detail: { registration, buyer_name: "Buyer SMP1", member_contact: EMAIL_DETAIL.member_contact } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  const row = t.$("po-dlg-slot").all((n) => n.classList.contains("po-pair"))[0];
  assert.deepEqual(row.all((n) => n.tagName === "BUTTON").map((b) => b.textContent), ["Mark registered", "Update", "Add shipping details"], "one wrapping row, no inline form");
  assert.ok(!dlgText(t).includes("Santé member ID"), "no inline form");
  dlgBtns(t).filter((b) => b.textContent === "Mark registered")[0].fire("click"); await t.settle();
  assert.doesNotMatch(dlgText(t), /Needs attention, order/, "the first pop-up is closed");
  assert.match(dlgText(t), /SMP1 - Mark as Registered/); assert.doesNotMatch(dlgText(t), /Mark registered, order/);
  assert.equal(t.$("po-dlg-slot").all((n) => n.tagName === "HR" && n.classList.contains("rg-rule-head")).length, 1, "a divider under the header");
  assert.equal(t.$("po-dlg-slot").all((n) => n.classList.contains("rg-actions-c")).length, 1, "Continue is centred");
  assert.equal(t.$("po-dlg-slot").all((n) => n.classList.contains("mc-mpp")).length, 0, "no package badge in the header"); assert.doesNotMatch(dlgText(t), /Membership Package/); assert.doesNotMatch(dlgText(t), /Santé member ID/); assert.equal(t.$("po-dlg-slot").all((n) => n.getAttribute("id") === "rg-sid").length, 0, "no member ID input");
  assert.equal(xOf(t).length, 1); assert.deepEqual(labels(t), ["Continue"]);
  dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => /\/registrations\/m1\/registered\/ .*"assigned_username":"desired"/.test(c) && !/sante_member_id/.test(c)), t.calls.join("\n"));
  assert.equal(dlgBtns(t).length, 0, "closed after the save");
});

test("the Registration card shows the Diamond line, or No Diamond on record when the API sent none (ORDER-REG-SHOW-DIAMOND)", async () => {
  const base = { id: "m1", name: "Ana Santos", status: "in_registration", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: { desired_username: "ana1" } };
  const open = async (extra: Record<string, unknown>) => {
    const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, can_book: false })], detail: { registration: { ...base, ...extra }, buyer_name: "Buyer SMP1" } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    return dlgText(t);
  };
  const full = await open({ diamond_username: "TopDiamond", diamond_name: "Top Diamond", sponsor_username: "spons1", sponsor_name: "Spon Sor" });
  assert.match(full, /Diamond: TopDiamond - Top Diamond/); assert.doesNotMatch(full, /Sponsor:/); assert.doesNotMatch(full, /No Diamond on record/);
  const nameless = await open({ diamond_username: "ghost", diamond_name: null, sponsor_username: "spons1", sponsor_name: "Spon Sor" });
  assert.match(nameless, /Diamond: ghost(?! -)/);
  const none = await open({ diamond_username: null, diamond_name: null, sponsor_username: null, sponsor_name: null });
  assert.match(none, /No Diamond on record/); assert.doesNotMatch(none, /Sponsor:/);
  const older = await open({});
  assert.match(older, /No Diamond on record/);
});

test("the Registration card follows the Santé form order with Copy buttons, a divider, then Distributor username, Diamond, Source, Delivery address, Receiver; no Full name row (REG-POPUP-MATCH-SANTE-FORM)", async () => {
  const details = { desired_username: "ana1", alternate_username: "ana2", mobile: "+63 995 568 7166", temp_password: "09955687166", date_of_birth: "1982-11-23", delivery_address: { line: "1 Rizal St", city: "Manila", receiver_name: "Ana R" } };
  const base = { id: "m1", name: "Ana Santos", status: "in_registration", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details, first_name: "Ana", last_name: "dela Cruz" };
  const written: string[] = [];
  const open = async (extra: Record<string, unknown>) => {
    const t = await openPage({ navigator: { clipboard: { writeText: (x: string) => { written.push(x); return Promise.resolve(); } } }, orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, can_book: false })], detail: { registration: { ...base, ...extra }, buyer_name: "Buyer SMP1" } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    return t;
  };
  const t = await open({ sponsor_username: "Distro", sponsor_name: "Dis Tro", diamond_username: "TopDiamond", diamond_name: "Top Diamond", buyer_email: "ana@example.test", source: { kind: "funnel_link", label: "Funnel (link of Distro - Dis Tro), Membership Pack page", funnel: "Membership Pack page" } });
  const full = dlgText(t), at = (x: string) => full.indexOf(x);
  const order_ = ["First Name", "Last Name", "Email Address", "Phone Number", "Desired Username", "Second choice", "Password", "Date of Birth", "Distributor username", "Diamond: TopDiamond", "Source", "Delivery address", "Receiver"].map(at);
  assert.ok(order_.every((n, i) => n >= 0 && (i === 0 || n > order_[i - 1])), full);
  assert.doesNotMatch(full, /Full name/); assert.equal(full.split("First Name").length, 2); assert.doesNotMatch(full, /First name|Last name/);
  assert.match(full, /First Name\s*Ana/); assert.match(full, /Last Name\s*dela Cruz/); assert.match(full, /Phone Number\s*09955687166/); assert.doesNotMatch(full, /\+63/);
  assert.match(full, /Password\s*09955687166/); assert.match(full, /November\s*Copy\s*23\s*Copy\s*1982/); assert.match(full, /Receiver\s*Ana R/);
  const copies = t.$("po-dlg-slot").all((n) => n.tagName === "BUTTON" && /^Copy /.test(n.getAttribute("aria-label") || "")).map((b) => b.getAttribute("aria-label"));
  assert.deepEqual(copies, ["Copy First Name", "Copy Last Name", "Copy Email Address", "Copy Phone Number", "Copy Desired Username", "Copy Second choice", "Copy Password", "Copy Date of Birth Month", "Copy Date of Birth Day", "Copy Date of Birth Year"]);
  assert.equal(t.$("po-dlg-slot").all((n) => n.tagName === "HR").length, 1, "one divider, before Distributor username");
  assert.ok(at("Date of Birth") < at("Distributor username"));
  assert.ok(dlgBtns(t).some((b) => b.textContent === "Mark registered"));
  /* Copy writes the value and shows Copied */
  const pwBtn = t.$("po-dlg-slot").all((n) => n.getAttribute("aria-label") === "Copy Password")[0];
  pwBtn.fire("click"); await t.settle();
  assert.deepEqual(written, ["09955687166"]); assert.equal(pwBtn.textContent, "Copied");
});

test("the Registration card shows Not given / Not available / Erased style when values are missing, with no Copy button on them; with no details the personal block and divider are not drawn", async () => {
  const mk = async (reg: Record<string, unknown>) => {
    const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, can_book: false })], detail: { registration: { id: "m1", name: "Ana", status: "in_registration", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, ...reg }, buyer_name: "Buyer SMP1" } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    return t;
  };
  const t = await mk({ details: { desired_username: "ana1", mobile: "09171234567" }, first_name: "", last_name: "", buyer_email: null });
  assert.match(dlgText(t), /First Name\s*Not given/); assert.match(dlgText(t), /Last Name\s*Not given/); assert.match(dlgText(t), /Password\s*Not available/);
  assert.match(dlgText(t), /Phone Number\s*09171234567/); assert.match(dlgText(t), /Date of Birth\s*Erased or not given/);
  assert.deepEqual(t.$("po-dlg-slot").all((n) => n.tagName === "BUTTON" && /^Copy /.test(n.getAttribute("aria-label") || "")).map((b) => b.getAttribute("aria-label")), ["Copy Phone Number", "Copy Desired Username"]);
  const none = await mk({});
  assert.doesNotMatch(dlgText(none), /First Name|Password|Date of Birth/); assert.equal(none.$("po-dlg-slot").all((n) => n.tagName === "HR").length, 0);
});

test("a registered row keeps First Name and Last Name (copyable) above the divider and shows no Email Address, Phone, usernames, Password or Date of Birth", async () => {
  const registration = { id: "m1", name: "Ana Santos", status: "registered", order_number: "SMP1", state_version: 9, sante_member_id: "SANTE-9", registered_at: "2026-12-01T02:00:00Z", email: null, first_name: "Ana", last_name: "Santos", buyer_email: "ana@example.test", sponsor_username: "Distro", sponsor_name: "Dis Tro" };
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, can_book: false })], detail: { registration, buyer_name: "Buyer SMP1" } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  const txt = dlgText(t);
  assert.match(txt, /First Name\s*Ana/); assert.match(txt, /Last Name\s*Santos/); assert.match(txt, /Santé member ID\s*SANTE-9/);
  assert.doesNotMatch(txt, /Full name|Email Address|Not given|Phone Number|Password|Date of Birth|Desired Username|Second choice/);
  assert.ok(txt.indexOf("Last Name") < txt.indexOf("Distributor username"));
  assert.deepEqual(t.$("po-dlg-slot").all((n) => n.tagName === "BUTTON" && /^Copy /.test(n.getAttribute("aria-label") || "")).map((b) => b.getAttribute("aria-label")), ["Copy First Name", "Copy Last Name"]);
});

test("the Phone Number row shows the PH 09 format for every Philippine form and copies the same value; an overseas number stays digits only", async () => {
  for (const [mobile, shown] of [["+639175550324", "09175550324"], ["639175550324", "09175550324"], ["9175550324", "09175550324"], ["09175550324", "09175550324"], ["+1 415 555 0100", "14155550100"]]) {
    const written: string[] = [];
    const t = await openPage({ navigator: { clipboard: { writeText: (x: string) => { written.push(x); return Promise.resolve(); } } }, orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, can_book: false })], detail: { registration: { id: "m1", name: "Ana", status: "in_registration", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, first_name: "Ana", last_name: "Cruz", details: { desired_username: "ana1", mobile, temp_password: "pw1" } }, buyer_name: "Buyer SMP1" } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    assert.match(dlgText(t), new RegExp("Phone Number\\s*" + shown + "(?!\\d)"), mobile); assert.doesNotMatch(dlgText(t), /\+/);
    const btn = t.$("po-dlg-slot").all((n) => n.getAttribute("aria-label") === "Copy Phone Number")[0];
    btn.fire("click"); await t.settle(); assert.deepEqual(written, [shown], mobile);
  }
});

type Pg = Awaited<ReturnType<typeof openPage>>;
async function startPage(extra: Record<string, unknown>, started: unknown[] = []) {
  const timers: { fn: () => void; ms?: number }[] = [];
  const opened: unknown[][] = [];
  const registration = { id: "m1", name: "Ana Santos", status: "ready_to_register", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: { desired_username: "ana1" }, ...extra };
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, can_book: false })], detail: { registration, buyer_name: "Buyer SMP1" }, started, regAnswer: { status: 200, body: { status: "in_registration", state_version: 8 } }, timers: { setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; } } });
  (t.window as Record<string, unknown>).open = (...a: unknown[]) => { opened.push(a); return null; };
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  return { t: t as Pg, timers, opened, started };
}

test("Start registration opens the Diamond's partner page in a new tab from the click itself, encoded, then starts; ~5s later the button becomes Mark registered in place (ORDER-REG-NAMES-AND-START-LINK)", async () => {
  const { t, timers, opened, started } = await startPage({ diamond_username: "Top Dia/mond", diamond_name: "Top", first_name: "Ana", last_name: "Santos" });
  assert.match(dlgText(t), /Distributor username/);
  const start = dlgBtns(t).filter((b) => b.textContent === "Start registration")[0];
  start.fire("click"); /* no await: the tab is opened synchronously inside the click handler */
  assert.deepEqual(opened, [["https://partner.mysante.com/Top%20Dia%2Fmond", "_blank", "noopener"]]);
  await t.settle();
  assert.deepEqual(started, [{ state_version: 7 }]);
  assert.ok(!dlgBtns(t).some((b) => b.textContent === "Mark registered"), "not before the 5s");
  const sw = timers.filter((x) => x.ms === 5000); assert.equal(sw.length, 1);
  sw[0].fn();
  assert.ok(dlgBtns(t).some((b) => b.textContent === "Mark registered"), "switched in place");
  assert.ok(!dlgBtns(t).some((b) => b.textContent === "Start registration"));
  assert.equal(t.calls.filter((c) => /GET .*pack\/orders\/a\//.test(c)).length, 1, "no reload for the switch");
});

test("Start registration with no Diamond on record opens the partner home page and keeps the No Diamond note", async () => {
  const { t, opened } = await startPage({ diamond_username: null, diamond_name: null });
  assert.match(dlgText(t), /No Diamond on record/);
  dlgBtns(t).filter((b) => b.textContent === "Start registration")[0].fire("click"); await t.settle();
  assert.deepEqual(opened, [["https://partner.mysante.com/", "_blank", "noopener"]]);
  assert.match(dlgText(t), /No Diamond on record/);
});

test("the X shows no ring for a mouse or tap (:focus) and a thin house-green outline for the keyboard only (:focus-visible), never blue or gold", () => {
  const css = readFileSync(path.join(PUBLIC, "css/pack-store-orders.css"), "utf8");
  assert.match(css, /\.po-dialog \.po-x:focus\{outline:none;box-shadow:none\}/);
  assert.match(css, /\.po-dialog \.po-x:focus-visible\{outline:2px solid var\(--pk-focus,#03572d\)/);
});

test("ORDERS pop-ups cover the member bar at every width, fit the viewport, and keep the head (title and X) at the top while the body scrolls", () => {
  const css = readFileSync(path.join(PUBLIC, "css/pack-store-orders.css"), "utf8");
  assert.doesNotMatch(css, /\.po-overlay\{[^}]*z-index:80/);
  assert.match(css, /\.sms-app \.po-dialog\{box-sizing:border-box;max-height:calc\(100vh - 32px\);max-height:calc\(100dvh - 32px - env\(safe-area-inset-bottom,0px\)\);overflow-y:auto/);
  assert.match(css, /\.po-dialog \.po-dhead\{position:sticky;top:-24px;/);
  const sales = readFileSync(path.join(PUBLIC, "js/member-sales.js"), "utf8"), owner = readFileSync(path.join(PUBLIC, "js/store-pack-orders.js"), "utf8");
  assert.match(sales, /"po-dhead"/); assert.equal((owner.match(/"po-dhead"/g) ?? []).length, 2, "the shell and the reject dialog draw the sticky head");
  const bar = readFileSync(path.join(PUBLIC, "css/pack-member-bar.css"), "utf8");
  assert.doesNotMatch(bar, /\.pdn\{[^}]*z-index:\s*1[3-9]\d/);
});

test("the pop-up head class is not the table header class, and no display:none or table rule can reach it", () => {
  const css = readFileSync(path.join(PUBLIC, "css/pack-store-orders.css"), "utf8");
  assert.notEqual("po-dhead", "po-head");
  assert.match(css, /\.po-head\b/, "the table header class still exists");
  for (const rule of css.match(/[^{}]+\{[^}]*\}/g) ?? []) {
    const sel = rule.slice(0, rule.indexOf("{"));
    if (/po-dhead/.test(sel)) { assert.doesNotMatch(rule, /display\s*:\s*none/, sel); assert.doesNotMatch(rule, /text-transform|grid-template-columns/, sel); }
    assert.ok(!(/(^|[\s,>+~])\.po-head\b/.test(sel) && /po-dhead/.test(sel)), "one rule must not mix them: " + sel);
  }
  for (const f of ["js/store-pack-orders.js", "js/member-sales.js"]) assert.doesNotMatch(readFileSync(path.join(PUBLIC, f), "utf8"), /"po-head"/, f);
});

// ORDERS rev 8 (Coach Ed, 2026-12-06): the one Santé green, and the house mobile box on Update contact.
test("sante-tokens.css defines the five green tokens and the highlight pair, light and dark, and every Santé document links it first", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../public/assets/sante/css/sante-tokens.css", import.meta.url), "utf8");
  for (const t of ["--sante-green:", "--sante-green-hover:", "--sante-green-dark:", "--sante-green-tint:", "--sante-green-ink:", "--sante-highlight-bg:", "--sante-highlight-ink:"]) {
    assert.ok(css.indexOf(t) > -1 && css.lastIndexOf(t) > css.indexOf(t), `${t} in light and dark`);
  }
  assert.match(css, /--sante-green: #0AA14A/);
  for (const f of ["member.ts", "portal.ts", "pack-page.ts", "home.ts"]) {
    const src = readFileSync(new URL(`../src/views/sante/${f}`, import.meta.url), "utf8");
    assert.ok(src.includes('asset("css/sante-tokens.css")'), f);
  }
});
test("Orders buttons and the table header read the Santé tokens, never their own green", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../public/assets/sante/css/pack-store-orders.css", import.meta.url), "utf8");
  assert.match(css, /--primary: var\(--sante-green\); --primary-hover: var\(--sante-green-hover\)/);
  assert.match(css, /\.ol-th\{background:var\(--sante-highlight-bg\)/);
  assert.match(css, /\.ol-hero\{[^}]*background:var\(--sante-green-dark\)/);
  assert.ok(!/#217900|#93f814|#1c6600|#2A50D0/i.test(css), "no off-brand green or blue left");
});
test("Update contact without the picker (NOContactEditor missing, and Payment problems) is the SHIPPED house +63 mobile box (pack-address.js bindPhone): typed and pasted values group 3-3-4, ten digits at most, +63 dropped, and 0 + 10 digits is submitted", async () => {
  const { readFileSync } = await import("node:fs");
  const vm = await import("node:vm");
  const { makeDocument } = await import("./dom.mjs");
  const PUB = new URL("../public/assets/sante/js/", import.meta.url);
  type FormNode = { value: string; fire(t: string): void; getAttribute(k: string): string | null; all(f: (n: FormNode) => boolean): FormNode[] };
  type ContactForm = { node: FormNode; check(): Record<string, string>; body(): Record<string, string> };
  const doc = makeDocument() as unknown;
  const window: { NOAddressPicker?: { bindPhone?: unknown }; NOOrderContact?: { build(o: { v: Record<string, string>; errs: Record<string, string>; idFor(k: string): string }): ContactForm } } = {};
  const context = vm.createContext({ window, document: doc, console, setTimeout, clearTimeout });
  for (const f of ["pack-address.js", "order-contact.js"]) vm.runInContext(readFileSync(new URL(f, PUB), "utf8"), context, { filename: f });
  assert.equal(typeof window.NOAddressPicker?.bindPhone, "function");
  const v: Record<string, string> = {};
  const form = window.NOOrderContact!.build({ v, errs: {}, idFor: (k: string) => `c-${k}` });
  const mobile = form.node.all((n) => n.getAttribute("id") === "c-new_mobile")[0];
  const type = (raw: string) => { mobile.value = raw; mobile.fire("input"); return mobile.value; };
  assert.equal(type("9991111111111111111111111"), "999 111 1111", "typed or pasted past ten digits is cut at ten");
  assert.equal(v.new_mobile, "999 111 1111", "the value the form reads is the grouped one");
  assert.equal(type("+639912313123"), "991 231 3123", "a pasted +63 is dropped");
  assert.equal(type("0991 231 3123"), "991 231 3123", "a leading 0 is dropped");
  assert.equal(type("99123"), "991 23");
  type("+639912313123");
  assert.deepEqual({ ...form.check() }, {});
  assert.equal(form.body().new_mobile, "09912313123", "the API gets 0 + the ten digits");
  type("9991");
  assert.match(form.check().new_mobile, /10-digit/);
  assert.ok(SALES_SCRIPTS.indexOf("js/pack-address.js") < SALES_SCRIPTS.indexOf("js/order-contact.js"));
  assert.ok(OWNER_SCRIPTS.indexOf("js/pack-address.js") < OWNER_SCRIPTS.indexOf("js/order-contact.js"));
});
test("sante-overrides.css restyles the verbatim TWCinc sheets' greens and loads after them, before pack-focus.css", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../public/assets/sante/css/sante-overrides.css", import.meta.url), "utf8");
  for (const sel of [".sc-card .btn", ".sc-card .otp-box:focus", ".sc-card .otp-resend-btn", ".bg-\\[\\#157a38\\]", ".text-\\[\\#157a38\\]"]) assert.ok(css.includes(sel), sel);
  assert.ok(!/#[0-9a-fA-F]{6}\b/.test(css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\\#[0-9a-fA-F]{6}/g, "")), "only tokens, no hex colour");
  for (const [f, after] of [["member.ts", "pack-dashboard.css"], ["portal.ts", "pack-dashboard.css"], ["pack-page.ts", "pack-footer.min.css"]]) {
    const src = readFileSync(new URL(`../src/views/sante/${f}`, import.meta.url), "utf8");
    const o = src.indexOf('asset("css/sante-overrides.css")');
    assert.ok(o > src.indexOf(`asset("css/${after}")`) && o < src.indexOf('asset("css/pack-focus.css")'), f);
    assert.ok(o > src.indexOf('asset("css/pack-landing.min.css")'), f);
  }
});

/* Email onboarding link (ClickUp z8uq9mqc4b): the Delivery card of Show details. */
const MC = { name: "Ana", email: "ana@example.test", mobile: "+639175550705", email_state: "pending", mobile_state: "pending", has_signed_in: false, can_update: true };
const ONB = (over: Record<string, unknown> = {}) => ({ onboarding_link: { available: true, reason: "", message: "" }, member_contact: MC, delivery_address: {}, ...over });
const openDetails = async (t: Awaited<ReturnType<typeof openPage>>) => { t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => /details/.test(b.getAttribute("aria-label") ?? ""))[0].fire("click"); await t.settle(); };
const onbBtn = (t: Awaited<ReturnType<typeof openPage>>) => t.btns(t.$("po-body")).filter((b) => b.textContent === "Email onboarding link")[0];

test("Email onboarding link: shown in the Delivery card when the API says available; confirm names the email, then one POST and a toast with the address", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")], detail: ONB() });
  await openDetails(t);
  assert.ok(onbBtn(t), "the button is there");
  assert.equal(t.calls.filter((c) => /onboarding-link/.test(c)).length, 0, "nothing is sent by showing it");
  onbBtn(t).fire("click"); await t.settle();
  assert.match(dlgText(t), /Send the onboarding link to ana@example\.test\?/);
  assert.ok(!dlgBtns(t).some((b) => b.textContent === "Cancel"), "X only, no Cancel");
  assert.equal(t.calls.filter((c) => /onboarding-link/.test(c)).length, 0, "the confirm step sends nothing");
  dlgBtns(t).filter((b) => b.textContent === "Send link")[0].fire("click"); await t.settle();
  assert.deepEqual(t.calls.filter((c) => /onboarding-link/.test(c)), ["POST /dashboard/store/api/pack/orders/o1/onboarding-link/ {}"]);
  assert.match(t.doc.body.textContent, /Onboarding link sent to ana@example\.test/);
  assert.equal(dlgText(t), "", "the pop-up closed");
});

test("Email onboarding link: also shown when an address is on file but registration details are open, and next to Add shipping details", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")], detail: ONB({ delivery_address: { receiver_name: "Ana", line: "1 Rd", city: "Pasig" } }) });
  await openDetails(t);
  assert.ok(onbBtn(t));
});

test("Email onboarding link: hidden when onboarding is complete, the order is not paid, or an older API says nothing", async () => {
  for (const detail of [ONB({ onboarding_link: { available: false, reason: "complete", message: "This buyer has already finished onboarding." } }), ONB({ onboarding_link: { available: false, reason: "not_paid", message: "x" } }), { member_contact: MC }]) {
    const t = await openPage({ orders: [order("o1", "SMP0001")], detail });
    await openDetails(t);
    assert.equal(onbBtn(t), undefined);
  }
});

test("Email onboarding link: a confirmed mobile shows the API's sentence, not a button", async () => {
  const message = "This buyer's mobile number is already confirmed, so the emailed link does not apply. The buyer can sign in on the store with an SMS code to continue.";
  const t = await openPage({ orders: [order("o1", "SMP0001")], detail: ONB({ onboarding_link: { available: false, reason: "mobile_confirmed", message } }) });
  await openDetails(t);
  assert.equal(onbBtn(t), undefined);
  assert.ok(t.$("po-body").textContent.includes("sign in on the store with an SMS code"));
});

test("Email onboarding link: a 429 shows the API's sentence and sends nothing twice", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")], detail: ONB(), onb: { status: 429, body: { error: { code: "rate_limited", message: "The onboarding link was already sent 3 times in the last hour. Please wait before sending it again." } } } });
  await openDetails(t);
  onbBtn(t).fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Send link")[0].fire("click"); await t.settle();
  assert.match(t.doc.body.textContent, /already sent 3 times in the last hour/);
  assert.doesNotMatch(t.doc.body.textContent, /Onboarding link sent to/);
});

/* ONE-ORDERS-LIST (ClickUp z8uq9mqquh, Coach Ed 2026-12-08): the Affiliate Shop's product orders are rows of the one table. */
const LINES = [{ name: "Barley Green", quantity: 2 }];
const shopOrder = (id: string, n: string, over: Record<string, unknown> = {}) => ({ lines: LINES, tracking_no: "", courier_label: "", shipped_on: null, delivered_on: null, id, order_number: n, receiver_name: `Receiver ${n}`, status: "confirmed", payment_status: "verified", payment_method: "bank", buyer_kind: "member", ship_mode: "home", total_centavos: 250000, created_at: "2026-12-06T02:00:00Z", state_version: 2, ...over });
const shopDetail = (id: string, n: string, over: Record<string, unknown> = {}) => ({ ...shopOrder(id, n), lines: [{ code: "p1", name: "Barley Green", quantity: 2, srp_centavos: 100000, line_charged_centavos: 200000 }, { code: "p2", name: "Moringa", quantity: 1, srp_centavos: 50000, line_charged_centavos: 50000 }], events: [], proof: null, ...over });
const lab = (n: N) => n.all((x) => x.classList.contains("l"))[0].textContent;
const num = (n: N) => n.all((x) => x.classList.contains("n"))[0].textContent;

test("shop orders and package orders are one table: merged by date, counted by the same cards, no separate shop section", async () => {
  const shop = [shopOrder("s1", "SHP1", { lines: [{ name: "Barley Green", quantity: 2 }, { name: "Moringa", quantity: 1 }] }), shopOrder("s2", "SHP2", { status: "placed", payment_status: "pending_review", created_at: "2026-12-05T02:00:00Z" }), shopOrder("s3", "SHP3", { status: "placed", payment_method: "xendit", created_at: "2026-12-03T02:00:00Z" }),
    shopOrder("s4", "SHP4", { status: "shipped", tracking_no: "TRK777", courier_label: "LBC", shipped_on: "2026-12-07" }), shopOrder("s5", "SHP5", { status: "delivered", delivered_on: new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10) /* a Manila calendar date, as the server sends */ }), shopOrder("s6", "SHP6", { status: "returned" }), shopOrder("s7", "SHP7", { status: "cancelled", payment_status: "cancelled" })];
  const t = await openPage({ orders: [order("o1", "SMP0001", { created_at: "2026-12-07T02:00:00Z" }), order("o2", "SMP0002", { payment_status: "pending_review", created_at: "2026-12-02T02:00:00Z" })], shop, shopDetail: { s1: shopDetail("s1", "SHP1") } });
  assert.equal(t.doc.getElementById("view-shop-orders"), null);
  assert.equal(t.doc.getElementById("so-settings-body"), null);
  const nos = () => t.rows().map((r) => t.cell(r, "ol-no").textContent);
  assert.deepEqual(nos(), ["SMP0001", "SHP1", "SHP4", "SHP5", "SHP6", "SHP7", "SHP2", "SHP3", "SMP0002"]);
  const tiles = () => t.$("po-body").all((n) => n.classList.contains("ol-tile"));
  /* status mapping: transfer + Xendit placed -> Under review; confirmed -> Ready to ship; shipped; delivered; returned + cancelled -> Rejected / RTS */
  assert.deepEqual(tiles().map((n) => [lab(n), num(n)]), [["Under review", "3"], ["Needs attention", "0"], ["Ready to ship", "1"], ["Shipped", "1"], ["Delivered", "1"], ["Rejected / RTS", "2"]]);
  const expect: Record<string, string[]> = { "Under review": ["SHP2", "SHP3", "SMP0002"], "Ready to ship": ["SHP1"], Shipped: ["SHP4"], Delivered: ["SHP5"], "Rejected / RTS": ["SHP6", "SHP7"] };
  for (let i = 0; i < 6; i++) {
    const name = lab(tiles()[i]); if (!expect[name]) continue;
    tiles()[i].fire("click"); await t.settle();
    assert.deepEqual(nos().sort(), expect[name], name);
    tiles()[i].fire("click"); await t.settle();
  }
  assert.equal(nos().length, 9);
  /* the Item column: the product names from the list row itself (no read of each order); the Payment column says bank or Xendit */
  const row = (no: string) => t.rows().filter((r) => t.cell(r, "ol-no").textContent === no)[0];
  assert.equal(t.cell(row("SHP1"), "c-pkg").textContent, "Barley Green × 2 + 1 more");
  assert.equal(t.cell(row("SHP1"), "c-pkg").getAttribute("title"), "Barley Green × 2, Moringa × 1");
  assert.equal(t.cell(row("SHP2"), "c-pkg").textContent, "Barley Green × 2");
  assert.ok(!t.calls.some((c) => /\/shop\/orders\/[^/?]+\/$/.test(c.replace(/^GET /, ""))), "no detail read per row");
  assert.equal(t.cell(row("SHP1"), "c-pay").textContent, "Bank transfer");
  assert.equal(t.cell(row("SHP3"), "c-pay").textContent, "Card / GCash / Maya");
  assert.equal(t.cell(row("SHP1"), "c-tot").textContent, "₱2,500.00");
  /* search covers both kinds: order number, receiver and the product name */
  const q = t.$("po-q");
  for (const [text, want] of [["SHP2", ["SHP2"]], ["receiver shp4", ["SHP4"]], ["moringa", ["SHP1"]], ["SMP0002", ["SMP0002"]], ["TRK777", ["SHP4"]]] as const) { q.value = text; q.fire("input"); q.fire("keydown", { key: "Enter" }); await t.settle(); assert.deepEqual(nos(), want, text); }
  /* hero: orders and Needs action count both kinds (the transfer order SHP2 and the package order SMP0002 are the two payments to review) */
  const stat = (label: string) => t.$("po-body").all((n) => n.classList.contains("ol-stat")).filter((n) => n.all((x) => x.tagName === "B")[0].textContent === label)[0].all((x) => x.tagName === "STRONG")[0].textContent;
  assert.equal(stat("Needs action"), "2");
  assert.equal(stat("Delivered"), "1", "the delivery day comes from the list row");
  assert.match(t.cell(row("SHP4"), "c-sta").textContent, /LBC · 7 Dec/);
});

test("a shop row keeps its own actions: Review payment opens the details with Confirm payment received and Cancel order, and Add shipment posts ship", async () => {
  const shop = [shopOrder("s2", "SHP2", { status: "placed", payment_status: "pending_review" }), shopOrder("s1", "SHP1", { created_at: "2026-12-05T02:00:00Z" })];
  const t = await openPage({ orders: [], shop, shopDetail: { s2: shopDetail("s2", "SHP2", { status: "placed" }), s1: shopDetail("s1", "SHP1") } });
  const slot1 = (no: string) => t.btns(t.cell(t.rows().filter((r) => t.cell(r, "ol-no").textContent === no)[0], "ol-act"))[0];
  assert.equal(slot1("SHP2").getAttribute("aria-label"), "Review payment");
  assert.equal(slot1("SHP1").getAttribute("aria-label"), "Add shipment");
  slot1("SHP2").fire("click"); await t.settle();
  const text = () => t.$("po-body").textContent;
  assert.match(text(), /Confirm payment received/);
  assert.match(text(), /Cancel order/);
  const confirm = t.btns(t.$("po-body")).filter((b) => b.textContent === "Confirm payment received")[0];
  confirm.fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => c.startsWith("POST /dashboard/store/api/shop/orders/s2/confirm-receipt/") && c.includes('"state_version":2')), "confirm-receipt carries the order's state_version");
  assert.ok(t.calls.filter((c) => c === "GET /dashboard/store/api/shop/orders/?filter=all").length >= 2, "the list reloads after the action");
});

test("no shop orders (an empty or a switched-off shop) leaves the package orders and the empty state as before", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001")], shop: [] });
  assert.equal(t.rows().length, 1);
  const none = await openPage({ orders: [] });
  assert.equal(none.$("po-body").textContent.includes("No orders yet"), true);
});

/* NEEDS-ATTENTION-DEF (Coach Ed, 2026-12-12): the API's attention_reasons show as chips under the status; a shipped, unregistered order is listed under Needs attention. */
const REG_R = { code: "registration", label: "For user registration" }, ADDR_R = { code: "address", label: "No delivery address" };
const reasonChipsOf = (t: Awaited<ReturnType<typeof openPage>>, i: number) => t.cell(t.rows()[i], "ol-st").all((n) => n.classList.contains("po-reason")).map((n) => n.textContent);
test("attention_reasons: one chip per reason under the status, none when the list is empty", async () => {
  const ship = { shipping_enabled: true, shipment_status: "not_shipped", can_book: false, needs_attention: true };
  const t = await openPage({ orders: [
    order("a", "SMP1", { ...ship, registration_pending: true, attention_reasons: [REG_R] }),
    order("b", "SMP2", { ...ship, missing_address: true, attention_reasons: [ADDR_R] }),
    order("c", "SMP3", { ...ship, registration_pending: true, missing_address: true, attention_reasons: [REG_R, ADDR_R] }),
    order("d", "SMP4", { shipping_enabled: true, shipment_status: "not_shipped", can_book: true, attention_reasons: [] }),
    order("e", "SMP5"),
  ] });
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => reasonChipsOf(t, i)), [["For user registration"], ["No delivery address"], ["For user registration", "No delivery address"], [], []]);
});
/* VERIFIED-PILL (ClickUp z8uq9mv68t): a verified row with a gold reason pill drops the green Verified pill. */
test("a verified row with a reason pill shows no Verified pill; a verified row without one still does", async () => {
  const verifiedChips = (t: Awaited<ReturnType<typeof openPage>>, i: number) => t.cell(t.rows()[i], "ol-st").all((n) => n.classList.contains("chip-ok")).map((n) => n.textContent);
  const t = await openPage({ orders: [
    order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", can_book: false, needs_attention: true, registration_pending: true, attention_reasons: [REG_R] }),
    order("b", "SMP2", { shipping_enabled: true, shipment_status: "not_shipped", can_book: false, attention_reasons: [] }),
    order("c", "SMP3"),
  ] });
  assert.deepEqual(verifiedChips(t, 0), []); assert.deepEqual(reasonChipsOf(t, 0), ["For user registration"]);
  assert.deepEqual(verifiedChips(t, 1), ["Verified"]);
  assert.deepEqual(verifiedChips(t, 2), ["Verified"]);
});
test("a shipped order whose registration is not done: Shipped chip, a reason chip, the Needs attention icon, and a Needs attention card hit", async () => {
  const t = await openPage({ orders: [
    order("a", "SMP1", { shipping_enabled: true, shipment_status: "shipped", needs_attention: true, registration_pending: true, attention_reasons: [REG_R] }),
    order("b", "SMP2", { shipping_enabled: true, shipment_status: "shipped" }),
  ] });
  const st = t.cell(t.rows()[0], "ol-st");
  assert.match(st.textContent, /Shipped/); assert.match(st.textContent, /For user registration/);
  assert.equal(slotsOf(t, 0)[0].l, "Needs attention"); assert.equal(slotsOf(t, 1)[0].l, "Mark delivered");
  const card = t.$("po-body").all((n) => n.tagName === "BUTTON" && /Needs attention/.test(n.textContent) && /1/.test(n.textContent) && !n.classList.contains("ol-ib"))[0];
  assert.ok(card, "Needs attention card counts 1");
});
test("the Needs attention pop-up uses the reason labels as headings", async () => {
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, missing_address: true, can_book: false, attention_reasons: [REG_R, ADDR_R] })], detail: { registration: { id: "m1", name: "Ana", status: "ready_to_register", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null }, buyer_name: "Buyer SMP1" } });
  t.cell(t.rows()[0], "ol-act").all((n) => n.tagName === "BUTTON")[0].fire("click"); await t.settle();
  const hs = t.$("po-dlg-slot").all((n) => n.classList.contains("po-reason-h")).map((n) => n.textContent);
  assert.deepEqual(hs, ["For user registration", "No delivery address"]);
});

/* OWNER-REG-ENTRY (ClickUp z8uq9mtbpw): Fill in registration in the Needs attention modal. */
const REG_ORDER = () => order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, missing_address: false, can_book: false });
const ENTRY = (over: Record<string, unknown> = {}) => ({ needs_address: false, state_version: null, prefill: { date_of_birth: "1990-03-07", delivery_address: null }, ...over });
const pick = (t: Awaited<ReturnType<typeof openPage>>, id: string, v: string) => { const sel = t.$("po-dlg-slot").all((n) => n.getAttribute("id") === id)[0]; sel.value = v; sel.fire("change"); };
const fill = (t: Awaited<ReturnType<typeof openPage>>, id: string, v: string) => { const i = t.$("po-dlg-slot").all((n) => n.getAttribute("id") === id)[0]; i.value = v; i.fire("input"); };
const saveBtn = (t: Awaited<ReturnType<typeof openPage>>) => dlgBtns(t).filter((b) => b.textContent === "Save details")[0];
const entryCalls = (t: Awaited<ReturnType<typeof openPage>>) => t.calls.filter((c) => /^POST .*registration-entry\//.test(c));

test("Fill in registration: without registration_entry the old line stays and there is no button", async () => {
  const t = await openPage({ orders: [REG_ORDER()], detail: {} });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  assert.match(dlgText(t), /This member is not registered in Santé yet\./); assert.match(dlgText(t), /The registration form is not available for this order\./);
  assert.ok(!dlgBtns(t).some((b) => b.textContent === "Fill in registration"));
});

test("Fill in registration: the button replaces the line, the form prefills the birth date, checks the fields, posts and the modal shows the registration section", async () => {
  const t = await openPage({ orders: [REG_ORDER()], detail: { registration_entry: ENTRY() } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  assert.match(dlgText(t), /This member is not registered in Santé yet\./); assert.doesNotMatch(dlgText(t), /form is not available/);
  dlgBtns(t).filter((b) => b.textContent === "Fill in registration")[0].fire("click"); await t.settle();
  const txt = dlgText(t);
  for (const w of ["Fill in registration, order SMP1", "Date of birth", "Preferred Santé username", "Secondary Santé Username", "8 to 20 lowercase letters or numbers."]) assert.ok(txt.includes(w), w);
  assert.doesNotMatch(txt, /Receiver Name|Terms/, "no address block, no Terms tick");
  assert.equal(t.$("po-dlg-slot").all((n) => n.getAttribute("id") === "re-dob-month")[0].value, "3", "prefilled from the member's birth date");
  assert.equal(dlgBtns(t).filter((b) => b.getAttribute("aria-label") === "Close").length, 1, "the X at the top right");
  saveBtn(t).fire("click"); await t.settle();
  assert.match(dlgText(t), /Enter the preferred username\./); assert.match(dlgText(t), /Enter the secondary username\./);
  assert.equal(entryCalls(t).length, 0, "client checks block the post");
  fill(t, "re-desired_username", " anasantos1 "); fill(t, "re-alternate_username", "anasantos2");
  const before = t.calls.length;
  saveBtn(t).fire("click"); await t.settle();
  const post = entryCalls(t); assert.equal(post.length, 1, t.calls.join("\n"));
  assert.match(post[0], /\/sites\/[^/]*\/pack\/orders\/a\/registration-entry\/ |\/pack\/orders\/a\/registration-entry\/ /);
  assert.deepEqual(JSON.parse(post[0].replace(/^POST \S+ /, "")), { date_of_birth: "1990-03-07", desired_username: "anasantos1", alternate_username: "anasantos2", });
  assert.ok(t.calls.slice(before).some((c) => /^GET .*pack\/orders\/a\/$/.test(c)), "the order is read again");
  assert.match(dlgText(t), /Needs attention, order SMP1/, "the Needs attention modal is back");
});

test("Fill in registration: a changed birth date posts as typed; an impossible one is refused before any post", async () => {
  const t = await openPage({ orders: [REG_ORDER()], detail: { registration_entry: ENTRY({ prefill: { date_of_birth: "", delivery_address: null }, state_version: 5 }) } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Fill in registration")[0].fire("click"); await t.settle();
  saveBtn(t).fire("click"); await t.settle(); assert.match(dlgText(t), /Enter the date of birth\./);
  assert.doesNotMatch(dlgText(t), /Date of birth \*/, "no asterisk, as on the member form");
  pick(t, "re-dob-month", "2"); pick(t, "re-dob-day", "9");
  assert.match(dlgText(t), /Enter the date of birth\./, "still shown until all three are picked");
  pick(t, "re-dob-year", "1985");
  assert.doesNotMatch(dlgText(t), /Enter the date of birth\./, "gone once Month, Day and Year are all picked");
  pick(t, "re-dob-day", "31");
  fill(t, "re-desired_username", "anasantos1"); fill(t, "re-alternate_username", "anasantos2");
  saveBtn(t).fire("click"); await t.settle(); assert.match(dlgText(t), /Enter a real date of birth\./); assert.equal(entryCalls(t).length, 0);
  pick(t, "re-dob-day", "9");
  saveBtn(t).fire("click"); await t.settle();
  assert.deepEqual(JSON.parse(entryCalls(t)[0].replace(/^POST \S+ /, "")), { date_of_birth: "1985-02-09", desired_username: "anasantos1", alternate_username: "anasantos2", state_version: 5 });
});

test("Fill in registration: with no Membership Agreement on record there is no Terms line and Save is enabled (z8uq9mtbr3)", async () => {
  const t = await openPage({ orders: [REG_ORDER()], detail: { registration_entry: ENTRY({ terms_on_record: false }) } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Fill in registration")[0].fire("click"); await t.settle();
  assert.doesNotMatch(dlgText(t), /Membership Terms|has not accepted/);
  assert.notEqual(saveBtn(t).getAttribute("aria-disabled"), "true");
  fill(t, "re-desired_username", "anasantos1"); fill(t, "re-alternate_username", "anasantos2"); pick(t, "re-dob-month", "2"); pick(t, "re-dob-day", "9"); pick(t, "re-dob-year", "1985");
  saveBtn(t).fire("click"); await t.settle();
  assert.equal(entryCalls(t).length, 1, "the save posts with no terms_on_record in the way");
});

test("Fill in registration: 422 field errors show under their fields; 409 shows the server's detail and the form stays", async () => {
  for (const [entry, want] of [
    [{ status: 422, body: { error: { code: "invalid_details", message: "Check the details.", fields: { desired_username: ["That username is taken."], date_of_birth: ["You must be at least 18."] } } } }, [/That username is taken\./, /at least 18/]],
    [{ status: 409, body: { error: { code: "wrong_status", message: "This order is already registered." } } }, [/This order is already registered\./]],
  ] as const) {
    const t = await openPage({ orders: [REG_ORDER()], detail: { registration_entry: ENTRY() }, entry });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    dlgBtns(t).filter((b) => b.textContent === "Fill in registration")[0].fire("click"); await t.settle();
    fill(t, "re-desired_username", "anasantos1"); fill(t, "re-alternate_username", "anasantos2");
    saveBtn(t).fire("click"); await t.settle();
    for (const w of want) assert.match(dlgText(t), w);
    assert.match(dlgText(t), /Fill in registration, order SMP1/, "the form stays open");
    assert.ok(dlgText(t).includes("Preferred Santé username"));
  }
});

test("Fill in registration: needs_address adds the delivery block, prefilled, and posts delivery_address", async () => {
  const addr = { receiver_name: "Ana Santos", receiver_mobile: "09171234567", line: "12 Mabini St", landmark: "Near the hall", province: "Camarines Sur", city: "Naga City", barangay: "Triangulo", zip: "4400" };
  const t = await openPage({ orders: [REG_ORDER()], detail: { registration_entry: ENTRY({ needs_address: true, prefill: { date_of_birth: "1990-03-07", delivery_address: addr } }) } });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Fill in registration")[0].fire("click"); await t.settle();
  assert.match(dlgText(t), /Receiver Name/); assert.match(dlgText(t), /Street name, Building, House no\./);
  const rn = t.$("po-dlg-slot").all((n) => n.getAttribute("name") === "receiver_name")[0]; assert.equal(rn.value, "Ana Santos");
  fill(t, "re-desired_username", "anasantos1"); fill(t, "re-alternate_username", "anasantos2");
  saveBtn(t).fire("click"); await t.settle();
  const body = JSON.parse(entryCalls(t)[0].replace(/^POST \S+ /, ""));
  assert.equal(body.delivery_address.receiver_name, "Ana Santos"); assert.equal(body.delivery_address.receiver_mobile, "09171234567"); assert.equal(body.delivery_address.line, "12 Mabini St"); assert.ok(!("zip" in body.delivery_address), "no zip key"); assert.ok(!("state_version" in body), "null state_version is left out");
});

/* SANTE-USERNAME-LOWERCASE (ClickUp z8uq9m92fv, Coach Ed 2026-12-15): Santé usernames are lowercase only. Own block; the registration dialog's other tests are above. */
test.describe("Santé usernames are lowercase only (owner Orders page)", () => {
  const DETAILS = { desired_username: "ESaron11", alternate_username: "EmmanuelSaron11", mobile: "+63 995 568 7166", temp_password: "09955687166", date_of_birth: "1982-11-23" };
  const REGISTRATION = { id: "m1", name: "Ana Santos", status: "in_registration", order_number: "SMP1", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: DETAILS, first_name: "Ana", last_name: "Saron" };
  const openCard = async (written: string[]) => {
    const t = await openPage({ navigator: { clipboard: { writeText: (x: string) => { written.push(x); return Promise.resolve(); } } }, orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, can_book: false })], detail: { registration: REGISTRATION, buyer_name: "Buyer SMP1" } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    return t;
  };

  test("an older row saved as ESaron11 shows esaron11 and emmanuelsaron11, and Copy copies the lowercase value", async () => {
    const written: string[] = [], t = await openCard(written), full = dlgText(t);
    assert.match(full, /Desired Username\s*esaron11/); assert.match(full, /Second choice\s*emmanuelsaron11/);
    assert.doesNotMatch(full, /ESaron11|EmmanuelSaron11/);
    for (const label of ["Copy Desired Username", "Copy Second choice"]) t.$("po-dlg-slot").all((n) => n.getAttribute("aria-label") === label)[0].fire("click");
    await t.settle();
    assert.deepEqual(written, ["esaron11", "emmanuelsaron11"]);
  });

  test("Mark registered offers the lowercase usernames and sends the choice, never the typed case", async () => {
    const t = await openCard([]);
    dlgBtns(t).filter((b) => b.textContent === "Mark registered")[0].fire("click"); await t.settle();
    assert.match(dlgText(t), /esaron11 \(first choice\)/); assert.match(dlgText(t), /emmanuelsaron11 \(second choice\)/);
    assert.doesNotMatch(dlgText(t), /ESaron11|EmmanuelSaron11/);
  });

  test("Fill in registration lowercases the username fields as typed, says lowercase in the hint, and posts lowercase", async () => {
    const t = await openPage({ orders: [REG_ORDER()], detail: { registration_entry: ENTRY() } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    dlgBtns(t).filter((b) => b.textContent === "Fill in registration")[0].fire("click"); await t.settle();
    assert.match(dlgText(t), /8 to 20 lowercase letters or numbers\./);
    fill(t, "re-desired_username", "ESaron11"); fill(t, "re-alternate_username", "EmmanuelSaron11");
    const val = (id: string) => t.$("po-dlg-slot").all((n) => n.getAttribute("id") === id)[0].value;
    assert.equal(val("re-desired_username"), "esaron11"); assert.equal(val("re-alternate_username"), "emmanuelsaron11");
    saveBtn(t).fire("click"); await t.settle();
    const body = JSON.parse(entryCalls(t)[0].replace(/^POST \S+ /, ""));
    assert.equal(body.desired_username, "esaron11"); assert.equal(body.alternate_username, "emmanuelsaron11");
  });
  /* Mark registered: radios only, a username input only for "Another username" (ClickUp z8uq9m92fv, Coach Ed 2026-12-15). */
  const find = (t: Awaited<ReturnType<typeof openPage>>, id: string) => t.$("po-dlg-slot").all((n) => n.getAttribute("id") === id)[0];
  const openMark = async (o: { regAnswer?: { status: number; body: unknown }; details?: Record<string, unknown> } = {}) => {
    const started: Record<string, unknown>[] = [];
    const registration = { ...REGISTRATION, details: o.details ?? DETAILS };
    const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, missing_address: true, can_book: false })], detail: { registration, buyer_name: "Buyer SMP1" }, started, regAnswer: o.regAnswer });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    dlgBtns(t).filter((b) => b.textContent === "Mark registered")[0].fire("click"); await t.settle();
    return { t, started };
  };
  type Radio = { checked: boolean; fire: (e: string) => void };
  const radio = (t: Awaited<ReturnType<typeof openPage>>, id: string) => find(t, id) as unknown as Radio;
  const pickOther = (t: Awaited<ReturnType<typeof openPage>>) => { const r = radio(t, "rg-un-other"); r.checked = true; r.fire("change"); };

  test("Mark registered shows the two names and Another username as radios, with no username input until the third is picked", async () => {
    const { t } = await openMark();
    assert.ok(find(t, "rg-un-desired") && find(t, "rg-un-alternate") && find(t, "rg-un-other"));
    assert.match(dlgText(t), /Another username/);
    assert.equal(find(t, "rg-other"), undefined, "no input yet");
    pickOther(t);
    const inp = find(t, "rg-other"); assert.ok(inp, "the input appears");
    assert.match(dlgText(t), /Type the username Santé assigned/);
    assert.equal(inp.getAttribute("maxlength"), "20"); assert.equal(inp.getAttribute("autocapitalize"), "none"); assert.equal(inp.getAttribute("autocomplete"), "off");
    assert.match(dlgText(t), /8 to 20 lowercase letters or numbers\./);
    radio(t, "rg-un-desired").checked = true; radio(t, "rg-un-desired").fire("change");
    assert.equal(find(t, "rg-other"), undefined, "gone again");
  });

  test("the Another username input keeps a-z and 0-9 only as typed or pasted, and Continue sends other_username", async () => {
    const { t, started } = await openMark();
    pickOther(t);
    fill(t, "rg-other", "Radfadfasf23123!!!!!"); assert.equal(find(t, "rg-other").value, "radfadfasf23123");
    fill(t, "rg-other", "E Saron.11"); assert.equal(find(t, "rg-other").value, "esaron11");
    fill(t, "rg-other", "Ángel Pérez-9"); assert.equal(find(t, "rg-other").value, "ngelprez9");
    fill(t, "rg-other", "radfadfasf23123");
    dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle();
    assert.deepEqual(started[0], { assigned_username: "other", other_username: "radfadfasf23123", state_version: 7 });
  });

  test("a named choice sends no other_username, and a 422 other_username error shows under the input with role alert", async () => {
    const named = await openMark();
    dlgBtns(named.t).filter((b) => b.textContent === "Continue")[0].fire("click"); await named.t.settle();
    assert.deepEqual(named.started[0], { assigned_username: "desired", state_version: 7 });
    const bad = await openMark({ regAnswer: { status: 422, body: { error: { code: "invalid", message: "Check the highlighted fields.", fields: { other_username: ["That username is taken."] } } } } });
    pickOther(bad.t); fill(bad.t, "rg-other", "takenname1");
    dlgBtns(bad.t).filter((b) => b.textContent === "Continue")[0].fire("click"); await bad.t.settle();
    assert.match(dlgText(bad.t), /That username is taken\./);
    assert.equal(find(bad.t, "rg-other-err").getAttribute("role"), "alert"); assert.equal(find(bad.t, "rg-other").getAttribute("aria-invalid"), "true");
    assert.equal(find(bad.t, "rg-other").value, "takenname1", "what was typed is kept");
  });

  test("with no usable desired name the radios still offer Another username (and its input shows, as it is the only choice)", async () => {
    const { t } = await openMark({ details: { ...DETAILS, desired_username: "", alternate_username: "" } });
    assert.equal(find(t, "rg-un-desired"), undefined); assert.equal(find(t, "rg-un-alternate"), undefined);
    assert.equal(radio(t, "rg-un-other").checked, true); assert.ok(find(t, "rg-other"));
  });

  test("Fill in registration keeps a-z and 0-9 only in both username fields and posts them filtered", async () => {
    const t = await openPage({ orders: [REG_ORDER()], detail: { registration_entry: ENTRY() } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    dlgBtns(t).filter((b) => b.textContent === "Fill in registration")[0].fire("click"); await t.settle();
    fill(t, "re-desired_username", "Radfadfasf23123!!!!!"); fill(t, "re-alternate_username", "E Saron.11");
    assert.equal(find(t, "re-desired_username").value, "radfadfasf23123"); assert.equal(find(t, "re-alternate_username").value, "esaron11");
    saveBtn(t).fire("click"); await t.settle();
    const body = JSON.parse(entryCalls(t)[0].replace(/^POST \S+ /, ""));
    assert.equal(body.desired_username, "radfadfasf23123"); assert.equal(body.alternate_username, "esaron11");
  });
  test("a general 422 shows its message in an alert above Continue, and a registered row with no ID shows no Santé member ID line", async () => {
    const bad = await openMark({ regAnswer: { status: 422, body: { error: { code: "invalid", message: "Please check and try again.", fields: {} } } } });
    dlgBtns(bad.t).filter((b) => b.textContent === "Continue")[0].fire("click"); await bad.t.settle();
    assert.match(dlgText(bad.t), /Please check and try again\./); assert.equal(find(bad.t, "rg-form-err").getAttribute("role"), "alert");
    const done = { ...REGISTRATION, status: "registered", sante_member_id: "", registered_at: "2026-12-01T02:00:00Z", details: undefined };
    const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: true, can_book: false })], detail: { registration: done, buyer_name: "Buyer SMP1" } });
    slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
    assert.doesNotMatch(dlgText(t), /Santé member ID/); assert.match(dlgText(t), /Registered/);
  });
});

/* PACK-ORDER-SHOW-SPONSOR (ClickUp z8uq9n1fh5): Sponsor and Source on the open order. */
const SPONSORED = { ...EMAIL_DETAIL, sponsor: { username: "Distro", name: "Dis <b>Tro</b>", mobile: "+639171112222", email: "distro@example.test" }, source: { kind: "funnel_link", label: "Funnel (link of Distro - Dis Tro), Membership Pack page", funnel: "Membership Pack page" } };
async function detailsOf(detail: Record<string, unknown>) {
  const t = await openPage({ orders: [order("o1", "SMP0001")], detail });
  t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Show details")[0].fire("click"); await t.settle();
  return t.$("po-body").all((n) => n.classList.contains("mc-detail"))[0];
}
const pairs = (root: N) => root.all((n) => n.tagName === "DL").flatMap((dl) => { const c = dl.all((n) => n.tagName === "DT" || n.tagName === "DD"); return c.flatMap((n, i) => (n.tagName === "DT" ? [[n.textContent, c[i + 1].textContent]] : [])); });
const sponsorPairs = (root: N) => pairs(root).filter(([k]) => /^(Sponsor|Source)/.test(k));

test("the open order shows the sponsor with their contact, and the source, as plain text", async () => {
  const d = await detailsOf(SPONSORED);
  assert.deepEqual(sponsorPairs(d), [["Sponsor", "Distro - Dis <b>Tro</b>"], ["Sponsor mobile", "+639171112222"], ["Sponsor email", "distro@example.test"], ["Source", "Funnel (link of Distro - Dis Tro), Membership Pack page"]]);
  assert.equal(d.all((n) => n.tagName === "B" && n.textContent === "Tro").length, 0);
});

test("no sponsor reads as on the registration card, and a sponsor with no contact has no contact rows", async () => {
  const none = await detailsOf({ ...EMAIL_DETAIL, sponsor: null, source: { kind: "not_recorded", label: "Source not recorded", funnel: "" } });
  assert.deepEqual(sponsorPairs(none), [["Sponsor", "No distributor on record"], ["Source", "Source not recorded"]]);
  const bare = await detailsOf({ ...EMAIL_DETAIL, sponsor: { username: "twin", name: null, mobile: null, email: null }, source: { kind: "legacy_list", label: "Legacy subscriber list", funnel: "" } });
  assert.deepEqual(sponsorPairs(bare), [["Sponsor", "twin"], ["Source", "Legacy subscriber list"]]);
});

test("an older API without sponsor and source shows neither row", async () => {
  assert.deepEqual(sponsorPairs(await detailsOf(EMAIL_DETAIL)), []);
});

test("the Needs attention pop-up shows them with the buyer's contact", async () => {
  const t = await openPage({ orders: [order("a", "SMP1", { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, registration_pending: false, missing_address: true, can_book: false })], detail: SPONSORED });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  assert.deepEqual(sponsorPairs(t.$("po-dlg-slot")).map(([k]) => k), ["Sponsor", "Sponsor mobile", "Sponsor email", "Source"]);
});

/* ORDER-CONTACT-COUNTRY (ClickUp z8uq9n2dy1): the New mobile box of the order's Update contact has the contact editor's country picker. */
const NUM = "ct-dlg-new_mobile-a", CC = `${NUM}-country`;
async function openUpdate(extra: Partial<Parameters<typeof openPage>[0]> = {}) {
  const t = await openPage({ orders: [ATTN()], detail: EMAIL_DETAIL, ...extra });
  slotBtn(t, 0, "Needs attention").fire("click"); await t.settle();
  dlgBtns(t).filter((b) => b.textContent === "Update")[0].fire("click"); await t.settle();
  const at = (id: string) => t.doc.getElementById(id)!;
  const slot = () => t.$("po-dlg-slot");
  const type = (id: string, v: string) => { const n = at(id); n.value = v; n.fire("input"); };
  const go = async () => { dlgBtns(t).filter((b) => b.textContent === "Continue")[0].fire("click"); await t.settle(); };
  const rows = () => slot().all((n) => n.getAttribute("role") === "option");
  const search = (q: string) => { at(CC).parentNode!.fire("click"); if (q) type(CC, q); };
  const choose = (q: string, name: string) => { search(q); rows().filter((r) => r.textContent.startsWith(name))[0].fire("click"); };
  const posts = () => t.calls.filter((c) => /^POST .*pack\/orders\/a\/contact\/ /.test(c)).map((c) => JSON.parse(c.replace(/^POST \S+ /, "")));
  const doc = t.doc as unknown as { activeElement: unknown };
  return { t, at, slot, type, go, rows, search, choose, posts, focused: () => doc.activeElement };
}

test("Update contact mobile: the contact editor's picker with its one country list, Philippines +63 by default, unique ids, the label on the number box, the same body as before", async () => {
  const u = await openUpdate();
  assert.equal(u.at(CC).value, "PH +63");
  assert.equal(u.at(CC).getAttribute("aria-label"), "Country");
  assert.equal(u.at(NUM).getAttribute("name"), "new_mobile");
  assert.equal(u.at(NUM).getAttribute("placeholder"), "9XX XXX XXXX");
  const ids = u.slot().all((n) => n.getAttribute("id") !== null).map((n) => n.getAttribute("id"));
  assert.equal(new Set(ids).size, ids.length, ids.join(" "));
  assert.deepEqual(u.slot().all((n) => n.tagName === "LABEL" && n.textContent === "New mobile").map((n) => n.getAttribute("for")), [NUM]);
  assert.ok(!u.slot().all((n) => n.classList.contains("po-phone-prefix")).length, "no fixed +63");
  assert.ok(!u.slot().all((n) => n.tagName === "SELECT").length, "the house dropdown, never a native select");
  u.search("");
  assert.equal(u.at(CC).value, "", "a blank search box");
  assert.equal(u.rows().length, (u.t.window as { NOContactEditor: { countries: unknown[] } }).NOContactEditor.countries.length);
  u.type(CC, "sing");
  assert.deepEqual(u.rows().map((r) => r.textContent), ["Singapore (+65)"]);
  u.rows()[0].fire("click");
  assert.equal(u.at(CC).value, "SG +65");
  u.choose("phil", "Philippines");
  u.type(NUM, "09171234567");
  assert.equal(u.at(NUM).value, "917 123 4567", "one formatter: grouped as before");
  await u.go();
  assert.deepEqual(u.posts(), [{ new_mobile: "09171234567" }]);
});

test("Update contact mobile: another country is sent as +CC and the digits; a pasted +CC number picks the country itself", async () => {
  const u = await openUpdate();
  u.choose("sing", "Singapore");
  u.type(NUM, "8123 4567");
  await u.go();
  assert.deepEqual(u.posts(), [{ new_mobile: "+6581234567" }]);
  const p = await openUpdate();
  p.type(NUM, "+971 50 123 4567");
  assert.equal(p.at(CC).value, "AE +971");
  assert.equal(p.at(NUM).value, "501234567");
  await p.go();
  assert.deepEqual(p.posts(), [{ new_mobile: "+971501234567" }]);
});

test("Update contact mobile: an overseas number that is too short is refused with the editor's words and gets the focus; an empty box is left out whatever the country", async () => {
  const u = await openUpdate();
  u.choose("sing", "Singapore");
  u.type(NUM, "8123");
  await u.go();
  assert.equal(u.posts().length, 0);
  assert.equal(u.at(`${NUM}-err`).textContent, "Enter a complete mobile number.");
  assert.equal(u.at(NUM).getAttribute("aria-invalid"), "true");
  assert.equal(u.at(NUM).getAttribute("aria-describedby"), `${NUM}-err`);
  assert.equal(u.focused(), u.at(NUM), "the first bad field is the number box, not the country");
  assert.equal(u.at(CC).value, "SG +65", "the country survives the repaint");
  assert.equal(u.at(NUM).value, "8123", "and so does the number");
  u.type(NUM, "");
  u.type("ct-dlg-new_email-a", "new@example.test");
  await u.go();
  assert.deepEqual(u.posts(), [{ new_email: "new@example.test" }]);
  const n = await openUpdate();
  n.choose("sing", "Singapore");
  await n.go();
  assert.match(dlgText(n.t), /Nothing to change\. Enter a new email or mobile\./);
});

test("Update contact mobile: the chosen country survives a repaint, with no number yet, and Canada stays Canada beside a refused email", async () => {
  const u = await openUpdate();
  u.choose("canada", "Canada");
  await u.go();
  assert.equal(u.at(CC).value, "CA +1", "country chosen, nothing typed");
  u.type(NUM, "416 555 0100");
  u.type("ct-dlg-new_email-a", "bad");
  await u.go();
  assert.equal(u.at(CC).value, "CA +1");
  assert.equal(u.at(NUM).value, "4165550100");
  assert.equal(u.at(NUM).getAttribute("aria-invalid"), null, "the good number is not marked");
  assert.equal(u.focused(), u.at("ct-dlg-new_email-a"));
  u.type("ct-dlg-new_email-a", "new@example.test");
  await u.go();
  assert.deepEqual(u.posts(), [{ new_email: "new@example.test", new_mobile: "+14165550100" }]);
});

test("Update contact mobile: a refused save shows the server's answer under the number box, keeps the country, and the fixed number drops the red mark", async () => {
  const u = await openUpdate({ contact: { status: 422, body: { error: { code: "invalid", message: "Check.", fields: { new_mobile: ["That mobile is already used."] } } } } });
  u.choose("sing", "Singapore");
  u.type(NUM, "81234567");
  await u.go();
  assert.equal(u.at(`${NUM}-err`).textContent, "That mobile is already used.");
  assert.equal(u.at(NUM).getAttribute("aria-invalid"), "true");
  assert.equal(u.focused(), u.at(NUM));
  assert.equal(u.at(CC).value, "SG +65");
  assert.equal(u.at(NUM).value, "81234567");
  u.type(NUM, "");
  u.type("ct-dlg-new_email-a", "bad");
  await u.go();
  assert.equal(u.at(NUM).getAttribute("aria-invalid"), null, "the repaint without a mobile message is clean");
  assert.equal(u.at(NUM).getAttribute("aria-describedby"), null);
});

test("Update contact mobile: Escape closes only the open country list, and the number box keeps its value", async () => {
  const u = await openUpdate();
  u.type(NUM, "9171234567");
  u.search("");
  let stopped = false;
  u.at(CC).fire("keydown", { key: "Escape", stopPropagation: () => { stopped = true; } });
  assert.ok(stopped, "the popup's own Escape handler never hears it");
  assert.equal(u.at(`${CC}-list`).hidden, true);
  assert.equal(u.at(CC).value, "PH +63");
  assert.equal(u.at(NUM).value, "917 123 4567");
});
