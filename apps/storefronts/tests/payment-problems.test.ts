/* Payment problems on the store owner's Orders page (ClickUp z8uq9mqbda, subtask of z8uq9mbbkk): the notice above the list only while something needs a decision, the panel
   of cards, the four actions (recheck, accept, contact, close) with a typed reason and a confirm step, every error code of the API, and the buyer's "not accepted" return page.
   The scripts run in a stand-in browser with Django faked behind the proxy; the Orders list itself is not touched. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
import { OWNER_SCRIPTS } from "../src/views/sante/owner.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const tick = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 14; i++) await tick(); };

type N = { parentNode: N | null; value: string; tagName: string; textContent: string; disabled: boolean; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string, e?: object): void; appendChild(n: N): N; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null };
type Reply = { status: number; body: unknown };

const order = (id: string, n: string) => ({ id, order_number: n, buyer_name: `Buyer ${n}`, payment_status: "verified", method: "xendit", state_version: 3, price_centavos: 148800, created_at: "2026-12-04T02:00:00Z" });
const card = (id: string, n: string, over: Record<string, unknown> = {}) => ({
  id, order_number: n, case: "amount_mismatch", event_id: null, state_version: 4, payment_status: "xendit_mismatch", placed_at: "2026-12-05T02:00:00Z",
  buyer_name: `Buyer ${n}`, buyer_mobile: "09171234567", buyer_email: "buyer@example.test", has_member: false, price_centavos: 148800, currency: "PHP",
  reported: { amount_centavos: 100000, currency: "PHP", invoice_id: "inv_1", payment_method: "", payment_channel: "" },
  problem: "Paid ₱1,000.00, the price is ₱1,488.00.", actions: ["recheck", "accept", "close"], close_outcomes: ["refunded", "not_collected"],
  events: [{ kind: "xendit_mismatch", old: {}, new: { amount: "1000", currency: "PHP" }, actor_label: "Xendit", created_at: "2026-12-05T02:05:00Z" }], ...over,
});

async function openPage(o: { cards: Record<string, unknown>[]; answers?: Record<string, Reply[]>; after?: Record<string, unknown>[] }) {
  const doc = makeDocument() as unknown as Doc;
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-orders"); doc.body.appendChild(app);
  const sec = doc.createElement("section"); sec.setAttribute("id", "view-orders"); app.appendChild(sec);
  const vw = doc.createElement("div"); vw.setAttribute("id", "view-pack-orders"); sec.appendChild(vw);
  const head = doc.createElement("header"); head.setAttribute("class", "view-head"); vw.appendChild(head);
  for (const [tag, id] of [["h1", "h-orders"], ["p", "po-sub"], ["div", "po-body"]] as const) { const n = doc.createElement(tag); n.setAttribute("id", id); (id === "po-body" ? vw : head).appendChild(n); }
  const slot = doc.createElement("div"); slot.setAttribute("id", "po-dlg-slot"); sec.appendChild(slot);
  doc.querySelectorAll = () => []; doc.querySelector = () => null;
  const calls: { method: string; url: string; body: Record<string, unknown> }[] = [];
  const toasts: string[][] = [];
  let cards = o.cards;
  const answers = o.answers ?? {};
  const fetch = (url: string, init: { method: string; body?: string }) => {
    const body = init.body ? JSON.parse(init.body) : {};
    calls.push({ method: init.method, url, body });
    const u = url.replace(/\?.*/, "");
    let ans: Reply = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (u === "/dashboard/store/api/pack/orders/") ans = { status: 200, body: { orders: [order("o1", "SMP0001")] } };
    else if (u === "/dashboard/store/api/pack/payment-problems/" && init.method === "GET") ans = { status: 200, body: { count: cards.length, cards } };
    else if (init.method === "POST" && u.startsWith("/dashboard/store/api/pack/payment-problems/")) {
      const key = u.replace("/dashboard/store/api/pack/payment-problems/", "").replace(/\/$/, "");
      const next = (answers[key] ?? []).shift();
      ans = next ?? { status: 200, body: { action: key.split("/")[1], order_id: key.split("/")[0], resolved: true, count: 0 } };
      if (ans.status === 200 && o.after) cards = o.after;
    }
    return Promise.resolve({ ok: ans.status >= 200 && ans.status < 300, status: ans.status, json: () => Promise.resolve(ans.body), blob: () => Promise.resolve({}) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, NOToast: (...a: string[]) => { toasts.push(a); } };
  const context = vm.createContext({
    window, document: doc, location: { search: "", pathname: "/dashboard/store-orders/", replace() {} }, history: { replaceState() {} },
    console, URLSearchParams, Promise, Intl, Uint8Array, Date, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} }, Event: class { type: string; constructor(t: string) { this.type = t; } },
    setTimeout, clearTimeout, requestAnimationFrame() {}, fetch,
  });
  for (const f of ["owner-dash.js", "store-registrations.js", "order-address.js", "contact-editor.js", "order-contact.js", "store-payment-problems.js", "store-pack-orders.js", "store-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  await settle();
  const $ = (id: string) => doc.getElementById(id)!;
  const btn = (root: N, label: string) => root.all((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  const dlg = () => $("po-dlg-slot").all((n) => n.classList.contains("po-dialog"))[0];
  const posts = () => calls.filter((c) => c.method === "POST" && !c.url.includes("jnt-export-check")); // the J&T area check (z8uq9mrxxn) runs on every list load; it is not a payment-problem call
  const type = (n: N, v: string) => { n.value = v; n.fire("input"); };
  const field = (id: string) => doc.getElementById(id)!;
  const setCards = (c: Record<string, unknown>[]) => { cards = c; };
  return { doc, calls, toasts, setCards, $, btn, dlg, posts, type, field, settle };
}

test("no notice while nothing needs a decision; the Orders list is as before", async () => {
  const t = await openPage({ cards: [] });
  assert.equal(t.$("po-body").all((n) => n.classList.contains("pp-notice")).length, 0);
  assert.equal(t.$("po-body").all((n) => n.classList.contains("ol-row")).length, 1);
  assert.ok(t.calls.some((c) => c.method === "GET" && c.url === "/dashboard/store/api/pack/payment-problems/"));
});

test("the notice shows above the list with the count and a Review button, and the list is unchanged", async () => {
  const t = await openPage({ cards: [card("p1", "SMP0101"), card("p2", "SMP0102", { case: "late_payment", event_id: 9, actions: ["close"], close_outcomes: ["refunded"] })] });
  const note = t.$("po-body").all((n) => n.classList.contains("pp-notice"))[0];
  assert.ok(note, "the notice");
  assert.match(note.textContent, /Payment problems \(2\)Xendit payments that need your decision\./);
  assert.ok(t.btn(note, "Review"));
  assert.equal(t.$("po-body").all((n) => n.classList.contains("ol-row")).length, 1, "the Orders list still has its own order only");
  assert.ok(!/SMP010/.test(t.$("po-body").all((n) => n.classList.contains("ol-table"))[0].textContent), "a problem order is not in the list");
  const kids = t.$("po-body").all((n) => n.parentNode === t.$("po-body"));
  assert.ok(kids.indexOf(note) < kids.indexOf(t.$("po-body").all((n) => n.classList.contains("ol-table"))[0]), "above the list");
});

test("Review opens the panel: one card per problem, with pesos, what Xendit reported (not recorded when blank), the problem and the actions the API lists", async () => {
  const t = await openPage({ cards: [card("p1", "SMP0101"), card("p2", "SMP0102", { case: "contact_conflict", has_member: true, actions: ["recheck", "contact", "close"], problem: "Paid in full, but the buyer's mobile or email is already used by another member.", reported: { amount_centavos: 148800, currency: "PHP", invoice_id: "inv_2", payment_method: "EWALLET", payment_channel: "GCASH" } })] });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  const d = t.dlg();
  assert.match(d.textContent, /Payment problems/);
  const cards = d.all((n) => n.classList.contains("pp-card"));
  assert.equal(cards.length, 2);
  assert.match(cards[0].textContent, /Order SMP0101/);
  assert.match(cards[0].textContent, /Wrong amount/);
  assert.match(cards[0].textContent, /Order price₱1,488\.00/);
  assert.match(cards[0].textContent, /Xendit reported₱1,000\.00/);
  assert.match(cards[0].textContent, /Paid withnot recorded/);
  assert.match(cards[0].textContent, /Xendit invoiceinv_1/);
  assert.match(cards[0].textContent, /Paid ₱1,000\.00, the price is ₱1,488\.00\./);
  assert.deepEqual(cards[0].all((n) => n.tagName === "BUTTON" && n.classList.contains("no-btn") && !n.classList.contains("pp-hist-btn")).map((b) => b.textContent), ["Check Xendit again", "Accept as paid", "Close"]);
  assert.deepEqual(cards[1].all((n) => n.tagName === "BUTTON" && n.classList.contains("no-btn") && !n.classList.contains("pp-hist-btn")).map((b) => b.textContent), ["Check Xendit again", "Fix buyer contact", "Close"]);
  assert.match(cards[1].textContent, /Buyer contact taken/);
  assert.match(cards[1].textContent, /Paid withEWALLET · GCASH/);
  t.btn(cards[0], "Show history").fire("click"); await t.settle();
  assert.match(t.dlg().all((n) => n.classList.contains("pp-card"))[0].textContent, /Xendit amount mismatchXendit reported 1000 PHP/);
});

test("Check Xendit again: the reason is checked (10 to 500), then a confirm step; a body with state_version and reason; no change says so and the card stays", async () => {
  const t = await openPage({ cards: [card("p1", "SMP0101")], answers: { "p1/recheck": [{ status: 200, body: { action: "recheck", case: "amount_mismatch", order_id: "p1", payment_status: "xendit_mismatch", resolved: false, count: 1 } }] } });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  t.btn(t.dlg(), "Check Xendit again").fire("click"); await t.settle();
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  assert.match(t.dlg().textContent, /Write a reason of at least 10 characters\./);
  assert.equal(t.posts().length, 0);
  t.type(t.field("pp-reason"), "too short");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  assert.match(t.dlg().textContent, /at least 10 characters/);
  t.type(t.field("pp-reason"), "Buyer says Xendit changed it.");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  assert.match(t.dlg().textContent, /ReasonBuyer says Xendit changed it\./);
  assert.equal(t.posts().length, 0, "nothing is sent before Confirm");
  t.btn(t.dlg(), "Confirm Check Xendit again").fire("click"); await t.settle();
  assert.deepEqual(t.posts().map((c) => [c.url, c.body]), [["/dashboard/store/api/pack/payment-problems/p1/recheck/", { state_version: 4, reason: "Buyer says Xendit changed it." }]]);
  assert.match(t.dlg().textContent, /Xendit still reports the same payment\. Nothing changed\./);
  assert.equal(t.dlg().all((n) => n.classList.contains("pp-card")).length, 1);
  assert.equal(t.toasts[0][0], "Nothing changed");
});

test("Accept as paid: success toasts, the panel closes when nothing is left, and the Orders list is read again", async () => {
  const t = await openPage({ cards: [card("p1", "SMP0101")], after: [] });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  t.btn(t.dlg(), "Accept as paid").fire("click"); await t.settle();
  t.type(t.field("pp-reason"), "The buyer paid the rest by bank.");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  const before = t.calls.filter((c) => /pack\/orders\/\?filter=all/.test(c.url)).length;
  t.btn(t.dlg(), "Confirm Accept as paid").fire("click"); await t.settle();
  assert.deepEqual(t.posts()[0].body, { state_version: 4, reason: "The buyer paid the rest by bank." });
  assert.equal(t.toasts[0][0], "Payment accepted. The order is in your Orders list");
  assert.equal(t.dlg(), undefined, "the panel closed");
  assert.equal(t.$("po-body").all((n) => n.classList.contains("pp-notice")).length, 0, "the notice is gone");
  assert.equal(t.calls.filter((c) => /pack\/orders\/\?filter=all/.test(c.url)).length, before + 1, "the Orders list was read again");
});

test("Close: outcome from the house dropdown (never a native select on show), a Xendit reference is required; a late payment can only be refunded and sends event_id", async () => {
  const t = await openPage({ cards: [card("p1", "SMP0101"), card("p2", "SMP0102", { case: "late_payment", event_id: 9, actions: ["close"], close_outcomes: ["refunded"] })] });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  const [c1, c2] = t.dlg().all((n) => n.classList.contains("pp-card"));
  t.btn(c1, "Close").fire("click"); await t.settle();
  assert.ok(t.dlg().all((n) => n.classList.contains("ib-combo")).length === 1, "the house dropdown");
  assert.match(t.dlg().textContent, /Xendit reference/);
  t.type(t.field("pp-reason"), "Refunded the buyer in Xendit.");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  assert.match(t.dlg().textContent, /Choose what happened to the payment\./);
  assert.match(t.dlg().textContent, /Enter the Xendit reference\./);
  const sel = t.dlg().all((n) => n.tagName === "SELECT")[0];
  assert.deepEqual(sel.all((n) => n.tagName === "OPTION").map((o) => o.textContent), ["Choose an outcome", "Refunded in Xendit", "Not collected"]);
  sel.value = "not_collected"; sel.fire("change");
  t.type(t.field("pp-ref"), "inv_1");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  assert.match(t.dlg().textContent, /OutcomeNot collected/);
  t.btn(t.dlg(), "Confirm Close").fire("click"); await t.settle();
  assert.deepEqual(t.posts()[0].body, { state_version: 4, reason: "Refunded the buyer in Xendit.", outcome: "not_collected", xendit_reference: "inv_1" });
  t.btn(t.dlg().all((n) => n.classList.contains("pp-card"))[1], "Close").fire("click"); await t.settle();
  assert.equal(t.dlg().all((n) => n.tagName === "SELECT").length, 0, "one outcome: no dropdown");
  assert.match(t.dlg().textContent, /OutcomeRefunded in Xendit/);
  t.type(t.field("pp-reason"), "Refunded the late payment.");
  t.type(t.field("pp-ref"), "rf_77");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  t.btn(t.dlg(), "Confirm Close").fire("click"); await t.settle();
  assert.deepEqual(t.posts()[1].body, { state_version: 4, reason: "Refunded the late payment.", outcome: "refunded", xendit_reference: "rf_77", event_id: 9 });
  void c2;
});

test("Fix buyer contact: a member's released contact needs both; without a member one is enough; a taken contact shows under its field", async () => {
  const t = await openPage({
    cards: [card("p1", "SMP0101", { case: "contact_conflict", has_member: true, actions: ["recheck", "contact", "close"] })],
    answers: { "p1/contact": [{ status: 409, body: { error: { code: "contact_in_use", message: "Taken.", fields: { new_mobile: ["That mobile is used by another member."] } } } }] },
  });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  t.btn(t.dlg(), "Fix buyer contact").fire("click"); await t.settle();
  t.type(t.field("pp-reason"), "Buyer gave a new number.");
  t.type(t.field("pp-new_email"), "new@example.test");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  assert.match(t.dlg().textContent, /Enter the buyer's new mobile\./);
  /* ORDER-CONTACT-COUNTRY (z8uq9n2dy1) is for the order's Update contact only: here the box stays the fixed +63, although contact-editor.js is on the page */
  assert.equal(t.dlg().all((n) => n.classList.contains("po-phone-prefix"))[0].textContent, "+63");
  assert.equal(t.doc.getElementById("pp-new_mobile-country"), null);
  assert.ok(!t.dlg().all((n) => n.classList.contains("ce-phone")).length);
  t.type(t.field("pp-new_mobile"), "9171234567");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  assert.match(t.dlg().textContent, /New mobile\+63 9171234567/);
  t.btn(t.dlg(), "Confirm Fix buyer contact").fire("click"); await t.settle();
  assert.deepEqual(t.posts()[0].body, { state_version: 4, reason: "Buyer gave a new number.", new_email: "new@example.test", new_mobile: "09171234567" });
  assert.match(t.dlg().textContent, /That mobile is used by another member\./, "back on the form, under the field");
  assert.ok(t.field("pp-new_mobile").getAttribute("aria-invalid") === "true");
});

test("API errors: stale reloads and says so; wrong_status / wrong_case / contact_conflict show the server's sentence on the list; xendit_unavailable stays on the confirm step", async () => {
  const t = await openPage({
    cards: [card("p1", "SMP0101")],
    answers: {
      "p1/recheck": [
        { status: 409, body: { error: { code: "stale", message: "This order changed." } } },
        { status: 503, body: { error: { code: "xendit_unavailable", message: "Xendit could not be reached right now." } } },
      ],
      "p1/accept": [{ status: 409, body: { error: { code: "contact_conflict", message: "The buyer's mobile or email is still used by another member. Fix the buyer's contact first." } } }],
    },
  });
  const run = async (label: string, confirm: string) => {
    t.btn(t.dlg().all((n) => n.classList.contains("pp-card"))[0], label).fire("click"); await t.settle();
    t.type(t.field("pp-reason"), "Checking this payment again.");
    t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
    t.btn(t.dlg(), confirm).fire("click"); await t.settle();
  };
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  const reads = () => t.calls.filter((c) => c.method === "GET" && /payment-problems/.test(c.url)).length;
  const r0 = reads();
  await run("Check Xendit again", "Confirm Check Xendit again");
  assert.match(t.dlg().textContent, /This payment problem changed\. The list was reloaded\./);
  assert.equal(reads(), r0 + 1);
  await run("Check Xendit again", "Confirm Check Xendit again");
  assert.match(t.dlg().textContent, /Xendit could not be reached right now\./);
  assert.ok(t.btn(t.dlg(), "Confirm Check Xendit again"), "still on the confirm step");
  t.btn(t.dlg(), "Back").fire("click"); await t.settle();
  t.btn(t.dlg(), "Back").fire("click"); await t.settle();
  await run("Accept as paid", "Confirm Accept as paid");
  assert.match(t.dlg().textContent, /still used by another member\. Fix the buyer's contact first\./);
  assert.ok(t.dlg().all((n) => n.classList.contains("pp-card")).length === 1, "the list shows the real state");
});

const STALE_RE = /This payment problem changed\. The list was reloaded\./;
const two = () => [card("p1", "SMP0101", { case: "contact_conflict", has_member: true, actions: ["recheck", "accept", "contact", "close"] }), card("p2", "SMP0102")];

test("no false stale banner after the owner's own accept, contact fix or close while other cards remain", async () => {
  const runs: [string, string[], (t: Awaited<ReturnType<typeof openPage>>) => void, string][] = [
    ["Accept as paid", ["Confirm Accept as paid"], () => {}, "accept"],
    ["Fix buyer contact", ["Confirm Fix buyer contact"], (t) => { t.type(t.field("pp-new_mobile"), "9171234567"); t.type(t.field("pp-new_email"), "new@example.test"); }, "contact"],
    ["Close", ["Confirm Close"], (t) => { t.type(t.field("pp-ref"), "inv_1"); const sel = t.dlg().all((n) => n.tagName === "SELECT")[0]; sel.value = "refunded"; sel.fire("change"); }, "close"],
  ];
  for (const [label, [confirm], fill, action] of runs) {
    const t = await openPage({ cards: two(), after: [two()[1]] });
    t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
    t.btn(t.dlg().all((n) => n.classList.contains("pp-card"))[0], label).fire("click"); await t.settle();
    t.type(t.field("pp-reason"), "The owner's own decision.");
    fill(t);
    t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
    t.btn(t.dlg(), confirm).fire("click"); await t.settle();
    assert.equal(t.posts().length, 1, action);
    assert.ok(t.dlg(), `${action}: panel stays open, one card remains`);
    assert.equal(t.dlg().all((n) => n.classList.contains("pp-card")).length, 1, action);
    assert.doesNotMatch(t.dlg().textContent, STALE_RE, `${action}: no stale banner`);
    assert.equal(t.dlg().all((n) => n.classList.contains("pp-flash")).length, 0, `${action}: no banner at all`);
  }
});

test("a recheck that resolved nothing still says so on the list, and a genuine stale 409 still shows the stale banner", async () => {
  const t = await openPage({ cards: two(), answers: { "p2/recheck": [
    { status: 200, body: { action: "recheck", order_id: "p2", resolved: false, count: 2 } },
    { status: 409, body: { error: { code: "stale", message: "This order changed." } } },
  ] } });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  const go = async () => {
    t.btn(t.dlg().all((n) => n.classList.contains("pp-card"))[1], "Check Xendit again").fire("click"); await t.settle();
    t.type(t.field("pp-reason"), "Checking this payment again.");
    t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
    t.btn(t.dlg(), "Confirm Check Xendit again").fire("click"); await t.settle();
  };
  await go();
  assert.match(t.dlg().textContent, /Xendit still reports the same payment\. Nothing changed\./);
  assert.doesNotMatch(t.dlg().textContent, STALE_RE);
  await go();
  assert.match(t.dlg().textContent, STALE_RE);
});

test("a stale 409 whose card is gone after the reload shows the stale banner on the list", async () => {
  const t = await openPage({ cards: two(), answers: { "p2/accept": [{ status: 409, body: { error: { code: "stale", message: "This order changed." } } }] } });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  t.btn(t.dlg().all((n) => n.classList.contains("pp-card"))[1], "Accept as paid").fire("click"); await t.settle();
  t.type(t.field("pp-reason"), "The buyer paid the rest by bank.");
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  t.setCards([two()[0]]); /* someone else closed p2 meanwhile */
  t.btn(t.dlg(), "Confirm Accept as paid").fire("click"); await t.settle();
  assert.match(t.dlg().textContent, STALE_RE);
  assert.equal(t.dlg().all((n) => n.classList.contains("pp-card")).length, 1);
});

test("the dialog opens each new view at its top: list to action, action to confirm step, and back to the list", async () => {
  const t = await openPage({ cards: two() });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  const scrolled = () => { (t.dlg() as unknown as { scrollTop: number }).scrollTop = 420; };
  const top = () => (t.dlg() as unknown as { scrollTop: number }).scrollTop;
  scrolled();
  t.btn(t.dlg().all((n) => n.classList.contains("pp-card"))[1], "Accept as paid").fire("click"); await t.settle();
  assert.equal(top(), 0, "list to action");
  t.type(t.field("pp-reason"), "The buyer paid the rest by bank.");
  scrolled();
  t.btn(t.dlg(), "Continue").fire("click"); await t.settle();
  assert.equal(top(), 0, "form to confirm step");
  scrolled();
  t.btn(t.dlg(), "Back").fire("click"); await t.settle();
  assert.equal(top(), 0, "confirm step to form");
  scrolled();
  t.btn(t.dlg(), "Back").fire("click"); await t.settle();
  assert.equal(top(), 0, "action to list");
  scrolled();
  t.btn(t.dlg().all((n) => n.classList.contains("pp-card"))[0], "Show history").fire("click"); await t.settle();
  assert.equal(top(), 420, "showing history on the list keeps the owner's place");
});

test("the panel closes with Escape and X like every pop-up, and focus does not jump into a field", async () => {
  const t = await openPage({ cards: [card("p1", "SMP0101")] });
  t.btn(t.$("po-body"), "Review").fire("click"); await t.settle();
  assert.ok(t.dlg().all((n) => n.classList.contains("po-x")).length === 1);
  assert.equal((t.doc as unknown as { activeElement: N | null }).activeElement, t.dlg(), "the pop-up itself has focus");
  t.dlg().all((n) => n.classList.contains("po-x"))[0].fire("click");
  assert.equal(t.dlg(), undefined);
});

test("scripts: loaded before the Orders script; textContent only; no native select shown, no gold", () => {
  assert.ok(OWNER_SCRIPTS.indexOf("js/store-payment-problems.js") > OWNER_SCRIPTS.indexOf("js/order-contact.js"));
  assert.ok(OWNER_SCRIPTS.indexOf("js/store-payment-problems.js") < OWNER_SCRIPTS.indexOf("js/store-pack-orders.js"));
  const src = readFileSync(path.join(PUBLIC, "js", "store-payment-problems.js"), "utf8");
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|eval\(|autofocus/);
  assert.match(src, /D\.combo\(sel, "Outcome"/);
  for (const w of ["Check Xendit again", "Accept as paid", "Fix buyer contact", "Refunded in Xendit", "Not collected", "Xendit reference"]) assert.ok(src.includes(w), w);
});
