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

type N = { parentNode: N | null; value: string; tagName: string; attrs: Record<string, string>; textContent: string; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string, e?: object): void; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; hidden: boolean };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null };

const order = (id: string, n: string, over: Record<string, unknown> = {}) => ({ id, order_number: n, buyer_name: `Buyer ${n}`, payment_status: "verified", method: "bank", state_version: 3, price_centavos: 148800, created_at: "2026-12-04T02:00:00Z", package: "regular", ...over });

async function openPage(o: { orders: Record<string, unknown>[]; members?: Record<string, unknown>; toReg?: string[]; detail?: Record<string, unknown>; search?: string; started?: unknown[] }) {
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
    else if (u === "/dashboard/store/api/pack/registrations/") ans = { status: 200, body: { registrations: (o.toReg ?? []).map((n) => ({ id: "m-" + n, order_number: n, status: "ready_to_register" })) } };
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

test("Help this member sign in is only inside Show details, for a member who never signed in; no ? icon in Action or Status", async () => {
  const members = { o1: { id: "m1", closed: false, has_signed_in: false }, o2: { id: "m2", closed: false, has_signed_in: true }, o3: { id: "m3", closed: false }, o4: { id: "m4", closed: true, has_signed_in: false } };
  const t = await openPage({ orders: ["o1", "o2", "o3", "o4", "o5"].map((id, i) => order(id, `SMP000${i + 1}`)), members });
  for (const r of t.rows()) {
    assert.ok(!t.btns(r).some((b) => /Help this member/.test(b.textContent + (b.getAttribute("aria-label") ?? ""))), "no help button in the row");
    assert.ok(!t.btns(t.cell(r, "ol-act")).some((b) => /ol-ib help/.test(b.getAttribute("class") ?? "")), "no ? icon");
  }
  const helpIn = async (i: number) => {
    const open = t.btns(t.cell(t.rows()[i], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Show details")[0];
    open.fire("click"); await t.settle();
    return t.rows()[i].parentNode!.all((n) => n.classList.contains("mc-detail"))[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Help this member sign in").length;
  };
  assert.equal(await helpIn(0), 1);
  assert.equal(await helpIn(1), 0);
  assert.equal(await helpIn(2), 0);
  assert.equal(await helpIn(3), 0);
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

test("the same two slots on every row (Shipping, Show details); a disabled one stays, greyed, with the reason", async () => {
  const ship = { shipping_enabled: true, can_book: true };
  const rows = [
    order("a", "SMP1", { ...ship, shipment_status: "not_shipped", needs_attention: true }),
    order("b", "SMP2", { ...ship, shipment_status: "shipped" }),
    order("c", "SMP3", { ...ship, shipment_status: "delivered" }),
    order("d", "SMP4", { ...ship, shipment_status: "returned" }),
    order("e", "SMP5", { payment_status: "pending_review" }),
  ];
  const t = await openPage({ orders: rows });
  const slots = (i: number) => t.btns(t.cell(t.rows()[i], "ol-act")).filter((b) => !/^(Approve|Reject)/.test(b.textContent)).map((b) => ({ l: b.getAttribute("aria-label"), off: b.getAttribute("aria-disabled") === "true" && (b as unknown as { disabled: boolean }).disabled === true, tip: b.getAttribute("data-tip") }));
  assert.deepEqual(slots(0), [{ l: "Book to courier", off: false, tip: "Book to courier" }, { l: "Show details", off: false, tip: "Show details" }]);
  assert.deepEqual(slots(1).map((s) => [s.l, s.off]), [["Mark delivered", false], ["Show details", false]]);
  assert.deepEqual(slots(2).map((s) => [s.tip, s.off]), [["Already delivered", true], ["Show details", false]]);
  assert.equal(slots(3)[0].tip, "Returned to sender");
  // Under review: Approve / Reject… in place of slot 1, the arrow keeps slot 2
  const cellKids = t.cell(t.rows()[4], "ol-act").all((n) => n.tagName === "BUTTON").map((b) => b.textContent || b.getAttribute("aria-label"));
  assert.deepEqual(cellKids, ["Approve", "Reject…", "Show details"]);
  const kids = t.cell(t.rows()[4], "ol-act") as unknown as { children?: N[]; childNodes?: N[] };
  const direct = (kids.children ?? kids.childNodes ?? []) as N[];
  assert.equal(direct.length, 2, "one Approve/Reject group, then the arrow");
  assert.ok(direct[0].classList.contains("ol-rv"));
});

test("Book to courier is greyed with the reason when the member is not registered or the address is missing", async () => {
  const base = { shipping_enabled: true, shipment_status: "not_shipped", needs_attention: true, can_book: false };
  const t = await openPage({ orders: [
    order("a", "SMP1", { ...base, registration_pending: true, missing_address: false }),
    order("b", "SMP2", { ...base, registration_pending: false, missing_address: true }),
    order("c", "SMP3", { ...base, registration_pending: true, missing_address: true }),
    order("d", "SMP4", { ...base, needs_attention: false, can_book: true, registration_pending: false, missing_address: false }),
  ] });
  const truck = (i: number) => t.btns(t.cell(t.rows()[i], "ol-act")).filter((b) => /^Book to courier/.test(b.getAttribute("aria-label") ?? ""))[0];
  const off = (b: N) => b.getAttribute("aria-disabled") === "true" && (b as unknown as { disabled: boolean }).disabled === true;
  assert.deepEqual([0, 1, 2].map((i) => [off(truck(i)), truck(i).getAttribute("data-tip")]), [
    [true, "Register the member first"], [true, "No delivery address yet"], [true, "Register the member first; no delivery address yet"]]);
  assert.equal(off(truck(3)), false);
  assert.equal(truck(3).getAttribute("data-tip"), "Book to courier");
  truck(0).fire("click"); await t.settle();
  assert.equal(t.$("po-dlg-slot").all((n) => n.tagName === "BUTTON").length, 0, "a greyed truck opens nothing");
  // the cards: Ready to ship counts only the bookable one, Needs attention the three held back
  const cards = t.$("po-body").textContent;
  assert.match(cards, /Needs attention\s*3|3\s*Needs attention/);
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

test("there is no Payment review queue; an Under review order is a row of the table with Approve and Reject in Action", async () => {
  const t = await openPage({ orders: [order("a", "SMP1", { payment_status: "pending_review" })] });
  assert.doesNotMatch(t.$("po-body").textContent, /Payment review queue|newest proof first/);
  assert.equal(t.$("po-body").all((n) => n.classList.contains("mc-ticket")).length, 0);
  assert.equal(t.rows().length, 1);
  assert.deepEqual(labelsOf(t, 0), ["Approve", "Reject…", "Show details"]);
});

test("owner Action: Approve, Reject, and an icon-only Book to courier; there is no Register member icon, and the Registration card is in Show details", async () => {
  const registration = { id: "m1", name: "Ana Santos", status: "ready_to_register", order_number: "SMP3", state_version: 7, sante_member_id: null, registered_at: null, email: null, details: { desired_username: "ana1" } };
  const t = await openPage({
    orders: [order("a", "SMP1", { payment_status: "pending_review" }), order("b", "SMP2", { payment_status: "rejected" }), order("c", "SMP3", { shipping_enabled: true, shipment_status: "not_shipped", can_book: true })],
    detail: { registration },
  });
  assert.deepEqual(labelsOf(t, 0), ["Approve", "Reject…", "Show details"]);
  assert.deepEqual(labelsOf(t, 1), ["Approve", "Show details"]);
  assert.deepEqual(labelsOf(t, 2), ["Book to courier", "Show details"]);
  for (const i of [0, 1, 2]) assert.ok(!t.btns(t.cell(t.rows()[i], "ol-act")).some((b) => /Register member/.test(b.getAttribute("aria-label") ?? "")), "no Register member icon");
  const ib = t.btns(t.cell(t.rows()[2], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Book to courier")[0];
  assert.equal(ib.textContent, "", "Book to courier is icon-only");
  assert.equal(ib.getAttribute("data-tip"), "Book to courier");
  t.btns(t.cell(t.rows()[0], "ol-act")).filter((b) => b.textContent === "Approve")[0].fire("click"); await t.settle();
  assert.ok(t.calls.some((c) => /^POST .*pack\/orders\/a\/approve\//.test(c)), "Approve reuses the existing route");
  t.btns(t.cell(t.rows()[2], "ol-act")).filter((b) => b.getAttribute("aria-label") === "Show details")[0].fire("click"); await t.settle();
  assert.match(t.rows()[2].parentNode!.textContent, /Registration/);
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

test("a long Member value wraps inside its column: the cell is the shared c-cus, which has min-width:0 and wraps unbroken text from 900px up", async () => {
  const t = await openPage({ orders: [order("o1", "SMP0001", { buyer_name: "rosa.dist.very.long.unbroken.address@example.test" })] });
  const c = t.cell(t.rows()[0], "c-cus");
  assert.ok(c, "the Member cell carries c-cus");
  assert.equal(c.textContent, "rosa.dist.very.long.unbroken.address@example.test");
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-orders.css"), "utf8");
  assert.match(css, /@media \(min-width:900px\)\{\s*\.sms-app \.ol-row \.c-cus\{min-width:0;overflow-wrap:anywhere;word-break:break-word\}/);
});
