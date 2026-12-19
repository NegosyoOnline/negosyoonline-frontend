import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { addressOf, homePage, purchasesPage, proofGet, registrationPost, resubmitPost, type Dash } from "../src/lib/dashboard-flow.ts";
import { confirmEmailGet, emailPost, safeNext } from "../src/lib/email-confirm-flow.ts";
import { pesos } from "../src/views/sante/pack-member.ts";
import { PROOF_MAX_BYTES } from "../src/lib/pack-api.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;

type Reply = { status: number; body: unknown; bytes?: Uint8Array; type?: string };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown>; form?: FormData }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    const form = init.body instanceof FormData ? init.body : undefined;
    calls.push({ path: route, body: form || init.body === undefined ? {} : JSON.parse(String(init.body)), form });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    if (next.bytes) return Promise.resolve(new Response(next.bytes as unknown as BodyInit, { status: next.status, headers: { "content-type": next.type ?? "" } }));
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, token = "M".repeat(43), url = "http://www.santetest.com/dashboard/"): Dash {
  const request = new Request(url);
  return {
    site: SITE, now: new Date("2026-11-12T00:00:00Z"),
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code: string, message: string, fields?: Record<string, string[]>): Reply => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });
const REG = { status: "details_needed", label: "Details needed", line: "Add your details.", tone: "wait", details_form: true, details_erased: false, state_version: "1" };
const MOBILE = { pending: false, mobile: "", locked: false, code_sent_to: "", resend_in: 0, attempts_left: 5 };
function pack(over: Record<string, unknown> = {}) {
  return {
    order_number: "SP-1001", payment_status: "pending_review", payment_label: "Under review", method_label: "Bank transfer",
    price_centavos: 148800, tone: "rev", benefits_off: true, lock: null, proofs: [], ...over,
  };
}
const LOCK = { reason_label: "Amount does not match", other_text: "", resubmitted: false, accounts: [{ id: "a1", provider_name: "BDO", account_name: "Santé Store" }] };
const cookies = (r: Response) => r.headers.getSetCookie().join("\n");

test("the Home shows the under-review payment card, with the order's own price", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack(), registration: null })] });
  const r = await purchasesPage(dashOf(f));
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /Membership Pack/);
  assert.match(body, /pk-chip rev">Under review</);
  assert.match(body, /SP-1001/);
  assert.match(body, /Bank transfer · ₱1,488\.00/);
  assert.match(body, /Ships after the store verifies your payment/);
  assert.doesNotMatch(body, /pk-lock/);
  assert.doesNotMatch(body, /<script>/); // no inline script
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("a verified order shows the shipment line and no dialog", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack({ payment_status: "verified", payment_label: "Verified", tone: "ok", benefits_off: false }), registration: null })] });
  const body = await (await purchasesPage(dashOf(f))).text();
  assert.match(body, /The store will let you know when it ships/);
  assert.doesNotMatch(body, /Ships after the store verifies/);
});

const VERIFIED = () => pack({ payment_status: "verified", payment_label: "Verified", tone: "ok", benefits_off: false });
const STEPS = (done: number, dates: string[] = []) => ["Order Placed", "Payment Verified", "Shipped", "Delivered"].map((label, i) => ({ state: i < done ? "done" : i === done ? "current" : "pending", num: i + 1, label, date: dates[i] ?? "" }));
const shipped = (over: Record<string, unknown>) => ok({ cards: [{ ...CARD, ...over }] });

test("a paid purchase's row follows the member/orders card: preparing, shipped, delivered, with the receipt button", async () => {
  const cases: [Record<string, unknown>, RegExp, RegExp?][] = [
    [{ steps: STEPS(2) }, /Preparing your order/],
    [{ steps: STEPS(3, ["2026-11-12T02:00:00Z", "", "2026-11-13T02:00:00Z"]), courier: "J&T", tracking: "JT-TEST-0002B" }, /Shipped &middot; J&amp;T &middot; Tracking# JT-TEST-0002B/, /Preparing your order/],
    [{ steps: STEPS(4, ["", "", "", "2026-11-14T02:00:00Z"]), courier: "J&T", tracking: "JT-TEST-0002B" }, /<span class="mp-detail">Delivered/, /Preparing your order/],
  ];
  for (const [over, want, not] of cases) {
    const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: VERIFIED(), registration: null })], "member/orders": [shipped({ payment_status: "verified", ...over })] });
    const body = await (await purchasesPage(dashOf(f))).text();
    assert.match(body, want);
    assert.match(body, /data-mp-receipt="SP-1001"/);
    assert.match(body, /<span class="mp-pill mp-pill-ok">Paid<\/span>/);
    if (not) assert.doesNotMatch(body, not);
    assert.doesNotMatch(body, /<section class="pk-card"/); // the timeline row replaces the payment card
  }
});

test("the receipts data block holds only the paid purchases' own fields, escaped", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: VERIFIED(), registration: null })], "member/orders": [ok({ cards: [{ ...CARD, payment_status: "verified", steps: STEPS(2), receiver_name: "A </script> B" }, { ...CARD, order_number: "SP-0999", payment_status: "rejected", problem: true, problem_line: "No." }] })] });
  const body = await (await purchasesPage(dashOf(f))).text();
  const m = /<script type="application\/json" id="mp-receipts">([^]*?)<\/script>/.exec(body)!;
  const data = JSON.parse(m[1]!) as Record<string, { number: string; total: string; ship_to: { name: string } }>;
  assert.deepEqual(Object.keys(data), ["SP-1001"]);
  assert.equal(data["SP-1001"]!.total, "1,488.00");
  assert.equal(data["SP-1001"]!.ship_to.name, "A </script> B");
  assert.doesNotMatch(m[1]!, /</);
  assert.match(body, /mp-event-rej/);
  assert.doesNotMatch(body, /data-mp-receipt="SP-0999"/);
});

test("the Shipment line keeps its text when the orders read fails or has no card for the order", async () => {
  const f = fake({ "member/me": [ME, ME], "member/pack": [ok({ pack: VERIFIED(), registration: null }), ok({ pack: VERIFIED(), registration: null })], "member/orders": [err(500, "x", "x"), ok({ cards: [] })] });
  for (let i = 0; i < 2; i++) assert.match(await (await purchasesPage(dashOf(f))).text(), /The store will let you know when it ships/);
});

test("the registration card lists the details form, with the mobile check when it is pending", async () => {
  const f = fake({
    "member/me": [ME, ME],
    "member/pack": [ok({ pack: pack(), registration: REG }), ok({ pack: pack(), registration: REG })],
    "member/registration": [ok({ registration: REG, mobile: MOBILE }), ok({ registration: REG, mobile: { ...MOBILE, pending: true, mobile: "+639171234567" } })],
  });
  const form = await (await purchasesPage(dashOf(f))).text();
  assert.match(form, /Santé membership registration/);
  assert.match(form, /action="\/dashboard\/registration\/details\/#registration"/);
  assert.match(form, /<section class="pk-card" id="registration"/); // a refused post re-renders at the card, not the page top
  assert.match(form, /name="dob_month"/);
  assert.doesNotMatch(form, /type="date"/);
  const mobile = await (await purchasesPage(dashOf(f))).text();
  assert.match(mobile, /Confirm your mobile number/);
  assert.match(mobile, /action="\/dashboard\/registration\/mobile\/send\/#registration"/);
  assert.match(mobile, /name="desired_username"/); // the pending mobile no longer holds the form back
  assert.ok(mobile.indexOf("Confirm your mobile number") < mobile.indexOf('name="desired_username"'), "the confirmation shows above the form");
});

test("a rejected order opens the dialog with the reason, the accounts and the resubmit form", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack({ payment_status: "rejected", payment_label: "Needs attention", tone: "att", lock: LOCK }), registration: null })] });
  const body = await (await purchasesPage(dashOf(f))).text();
  assert.match(body, /<dialog class="pk-dlg" id="pk-lock" open/);
  assert.match(body, /Your payment needs attention/);
  assert.match(body, /Reason from the store<\/b>Amount does not match/);
  assert.match(body, /action="\/dashboard\/pack\/resubmit\/"/);
  assert.match(body, /<option value="a1">BDO · Santé Store<\/option>/);
  assert.match(body, /<select id="pk-acct" class="inp" name="account_id" data-pk-select data-placeholder="Choose an account"/);
  assert.match(body, /<option value="">Choose an account<\/option>/);
  assert.doesNotMatch(body, /<option value="a1" selected>/);
  assert.match(body, /js\/pack-select\.js/);
  assert.match(body, /css\/pack-select\.css/);
  assert.match(body, /up to 4 MB/);
  assert.match(body, /pack-lock\.js/);
  assert.match(body, /name="submit_key" value="[A-Za-z0-9_-]{16}"/);
});

test("the reason of an Other rejection reads 'Other: ...', and a sent proof shows the waiting note without the form", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack({ payment_status: "rejected", tone: "att", lock: { ...LOCK, other_text: "Blurry", resubmitted: true } }), registration: null })] });
  const body = await (await purchasesPage(dashOf(f))).text();
  assert.match(body, /Other: Blurry/);
  assert.match(body, /We received your new proof\. The store is reviewing it\./);
  assert.doesNotMatch(body, /pk-resubmit/);
  assert.doesNotMatch(body, /Send new proof/);
});

test("a session the API no longer knows clears the cookie and goes to the store home", async () => {
  const f = fake({ "member/me": [err(401, "member_session_invalid", "Sign in again.")] });
  const r = await purchasesPage(dashOf(f));
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/");
  assert.match(cookies(r), /no_member=; .*Max-Age=0/);
  const none = await purchasesPage(dashOf(fake({}), ""));
  assert.equal(none.headers.get("location"), "/");
});

test("resubmit sends the fields and the proof to Django, then goes to My Purchases", async () => {
  const f = fake({ "member/me": [ME], "member/pack/resubmit": [ok({ pack: pack(), registration: null })] });
  const form = new FormData();
  for (const [k, v] of Object.entries({ submit_key: "K1", account_id: "a1", sender_bank: "BDO", reference_number: "R1", sender_name: "Juan", sender_account_number: "123", amount_sent: "1488.00", transferred_at: "2026-11-12T10:00" })) form.append(k, v);
  form.append("proof", new File(["x"], "p.png", { type: "image/png" }));
  const r = await resubmitPost(dashOf(f), form);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/dashboard/purchases/");
  const sent = f.calls.find((c) => c.path === "member/pack/resubmit")!.form!;
  assert.equal(sent.get("token"), "M".repeat(43));
  assert.equal(sent.get("host"), "demo.negosyotest.com");
  assert.equal(sent.get("submit_key"), "K1");
  assert.equal(sent.get("sender_name"), "Juan");
  assert.ok(sent.get("proof") instanceof File);
});

test("a refused resubmit shows the field messages in the dialog and keeps what was typed", async () => {
  const f = fake({
    "member/me": [ME, ME],
    "member/pack/resubmit": [err(422, "invalid_proof", "Check the highlighted fields.", { amount_sent: ["Enter the amount you sent."] })],
    "member/pack": [ok({ pack: pack({ payment_status: "rejected", tone: "att", lock: LOCK }), registration: null })],
  });
  const form = new FormData();
  form.append("sender_bank", "BDO");
  form.append("account_id", "a1");
  const r = await resubmitPost(dashOf(f), form);
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /<option value="a1" selected>/);
  assert.match(body, /Enter the amount you sent\./);
  assert.match(body, /value="BDO"/);
});

test("a proof over the cap is refused here, before Django is called", async () => {
  const f = fake({ "member/me": [ME, ME], "member/pack": [ok({ pack: pack({ payment_status: "rejected", tone: "att", lock: LOCK }), registration: null })] });
  const form = new FormData();
  form.append("proof", new File([new Uint8Array(PROOF_MAX_BYTES + 1)], "big.pdf", { type: "application/pdf" }));
  const r = await resubmitPost(dashOf(f), form);
  assert.match(await r.text(), /The file is too large\. The limit is 4 MB\./);
  assert.equal(f.calls.some((c) => c.path === "member/pack/resubmit"), false);
});

test("resubmit on an order that is not rejected goes to My Purchases", async () => {
  const f = fake({ "member/me": [ME], "member/pack/resubmit": [err(409, "not_rejected", "Nothing to send.")] });
  const r = await resubmitPost(dashOf(f), new FormData());
  assert.equal(r.headers.get("location"), "/dashboard/purchases/");
});

test("the details post sends the one date as is, the usernames and the address block only when typed", async () => {
  assert.deepEqual(addressOf({}), {});
  assert.deepEqual(addressOf({ line: " 1 Rizal St ", city: "Quezon City", province: "Metro Manila", zip: "1100" }), {
    delivery_address: { receiver_name: "", receiver_mobile: "", line: "1 Rizal St", barangay: "", city: "Quezon City", province: "Metro Manila", landmark: "", zip: "1100" },
  });
  const f = fake({ "member/me": [ME], "member/registration/details": [ok({ registration: REG, mobile: MOBILE })] });
  const r = await registrationPost(dashOf(f), "details", { date_of_birth: "1990-03-07", desired_username: "juan12345", alternate_username: "juan54321" });
  assert.equal(r.headers.get("location"), "/dashboard/purchases/#pp-dash-orders");
  assert.deepEqual(f.calls.find((c) => c.path === "member/registration/details")!.body, {
    host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43), date_of_birth: "1990-03-07",
    desired_username: "juan12345", alternate_username: "juan54321",
  });
});

test("a wrong code is shown on the Home and is not put back", async () => {
  const f = fake({
    "member/me": [ME, ME],
    "member/registration/mobile/verify": [err(422, "invalid_code", "That code is not right.", { code: ["That code is not right."] })],
    "member/pack": [ok({ pack: pack(), registration: REG })],
    "member/registration": [ok({ registration: REG, mobile: { ...MOBILE, pending: true, code_sent_to: "+639171234567" } })],
  });
  const r = await registrationPost(dashOf(f), "mobile_verify", { code: "000000" });
  const body = await r.text();
  assert.match(body, /Confirm your mobile number/);
  assert.match(body, /That code is not right\./);
  assert.doesNotMatch(body, /value="000000"/);
  assert.match(body, /action="\/dashboard\/registration\/mobile\/verify\/#registration"/);
});

test("own proof goes through this host, no-store, as an image or PDF only", async () => {
  const bytes = new Uint8Array([1, 2, 3]);
  const f = fake({ "member/pack/proof": [{ status: 200, body: null, bytes, type: "image/png" }, { status: 200, body: null, bytes, type: "text/html" }, { status: 404, body: {} }] });
  const r = await proofGet(dashOf(f), "p1");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/png");
  assert.equal(r.headers.get("cache-control"), "private, no-store");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(f.calls[0].body, { host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43), proof_id: "p1" });
  assert.equal((await proofGet(dashOf(f), "p1")).status, 404); // not an image or PDF
  assert.equal((await proofGet(dashOf(f), "p2")).status, 404); // another member's proof
  assert.equal((await proofGet(dashOf(f), "../x")).status, 404);
});

test("pesos writes centavos as TWCinc writes money", () => {
  assert.equal(pesos(148800), "₱1,488.00");
  assert.equal(pesos(5), "₱0.05");
});

const CARD = {
  order_number: "SP-1001", created_at: "2026-11-12T02:00:00Z", total: 1488, total_text: "1,488.00", total_centavos: 148800, payment_label: "Bank transfer", headline: "Membership Pack",
  chip_class: "is-review", chip_label: "Under review", problem: false, problem_line: "", note: "", awaiting_payment: false, under_review: true, steps: [],
  courier: "", tracking: "", shipping_label: "Free", item_count: 1, item_lines: [{ qty: 1, name: "Membership Pack" }],
  address: "1 Rizal St, Manila", receiver_name: "Juan Dela Cruz", receiver_mobile: "+639171234567",
  membership: { label: "Details received", line: "We have your details.", registered: false, sante_member_id: "", act: false },
};

/* ---- the Santé Membership Terms on the account details card (terms_required) ---- */

const PACK_READ = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" }, payment_accounts: [] };
const REG_TERMS = { ...REG, terms_required: true };

test("terms_required puts the Membership Terms tick, the popup of the active version and its script on the details card", async () => {
  const f = fake({
    "member/me": [ME], "member/pack": [ok({ pack: pack(), registration: REG_TERMS }), ],
    "member/registration": [ok({ registration: REG_TERMS, mobile: MOBILE })], pack: [ok(PACK_READ)],
  });
  const body = await (await purchasesPage(dashOf(f))).text();
  assert.match(body, /<input type="hidden" name="agreement_version_id" value="7">/);
  assert.match(body, /<input type="checkbox" id="dt-terms" name="terms" value="1">/);
  assert.match(body, /I have read and agree to the <a class="lnk"[^>]*data-terms-popup>Sant&eacute; Membership Terms&nbsp;&#8599;<\/a>\./);
  assert.match(body, /data-file="\/funnel\/membership-pack\/membership-terms\.pdf\?v=7"/);
  assert.match(body, /pack-terms-popup\.js/);
});

test("terms_required false or absent shows no tick, no popup, no script", async () => {
  for (const registration of [REG, { ...REG, terms_required: false }]) {
    const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack(), registration })], "member/registration": [ok({ registration, mobile: MOBILE })] });
    const body = await (await purchasesPage(dashOf(f))).text();
    assert.match(body, /name="desired_username"/);
    assert.doesNotMatch(body, /dt-terms|agreement_version_id|pp-terms-dlg|pack-terms-popup/);
    assert.ok(!f.calls.some((c) => c.path === "pack")); // the agreement is not even read
  }
});

test("the details post carries terms and agreement_version_id only when the form had them", async () => {
  const typed = { date_of_birth: "1990-03-07", desired_username: "juan12345", alternate_username: "juan54321" };
  const done = ok({ registration: REG, mobile: MOBILE });
  const f = fake({ "member/me": [ME, ME, ME], "member/registration/details": [done, done, done] });
  await registrationPost(dashOf(f), "details", { ...typed, terms: "1", agreement_version_id: "7" });
  await registrationPost(dashOf(f), "details", { ...typed, agreement_version_id: "7" });
  await registrationPost(dashOf(f), "details", typed);
  const sent = f.calls.filter((c) => c.path === "member/registration/details").map((c) => c.body);
  assert.deepEqual([sent[0].terms, sent[0].agreement_version_id], [true, "7"]);
  assert.deepEqual([sent[1].terms, sent[1].agreement_version_id], [false, "7"]);
  assert.ok(!("terms" in sent[2]) && !("agreement_version_id" in sent[2]));
});

test("a submit without the tick shows the terms error; a changed version clears the tick and shows the backend's message", async () => {
  const text = { date_of_birth: "1990-03-07", desired_username: "juan12345", alternate_username: "juan54321", agreement_version_id: "7" };
  const required = "Please review and agree to the Membership Terms to continue.";
  const missing = fake({
    "member/me": [ME, ME], "member/registration/details": [err(422, "invalid_details", "Check the highlighted fields.", { terms: [required] })],
    "member/pack": [ok({ pack: pack(), registration: REG_TERMS })], "member/registration": [ok({ registration: REG_TERMS, mobile: MOBILE })], pack: [ok(PACK_READ)],
  });
  const m = await (await registrationPost(dashOf(missing), "details", text)).text();
  assert.match(m, /<p class="err pp-ob-terms-err">Please review and agree to the Membership Terms to continue\.<\/p>/);
  const stale = fake({
    "member/me": [ME, ME],
    "member/registration/details": [err(409, "agreement_changed", "The Membership Terms were updated. Please review and agree again.", {})],
    "member/pack": [ok({ pack: pack(), registration: REG_TERMS })], "member/registration": [ok({ registration: REG_TERMS, mobile: MOBILE })],
    pack: [ok({ ...PACK_READ, agreement: { id: 8, label: "v2.0", effective_date: "2026-11-13" } })],
  });
  const s = await (await registrationPost(dashOf(stale), "details", { ...text, terms: "1", agreement_version_id: "7" })).text();
  assert.match(s, /The Membership Terms were updated\. Please review and agree again\./);
  assert.doesNotMatch(s, /name="terms" value="1" checked/);
  assert.match(s, /name="agreement_version_id" value="8"/);
  const none = fake({
    "member/me": [ME, ME], "member/registration/details": [err(422, "agreement_required", required, { terms: [required] })],
    "member/pack": [ok({ pack: pack(), registration: REG_TERMS })], "member/registration": [ok({ registration: REG_TERMS, mobile: MOBILE })], pack: [ok(PACK_READ)],
  });
  assert.match(await (await registrationPost(dashOf(none), "details", { ...text, terms: "1" })).text(), /pp-ob-terms-err">Please review and agree/);
});

/* ---- DELIVERY-ADDRESS-EXPLICIT (ClickUp z8uq9mt5z9): the card's delivery block, pre-filled, posted with the new keys ---- */
const PREFILL = { receiver_name: "Juan Dela Cruz", receiver_mobile: "+639171234567", line: "12 Mabini St", barangay: "SAN ROQUE", city: "ANTIPOLO", province: "RIZAL", landmark: "Gate 2", zip: "1870" };
const REG_ADDR = { ...REG, needs_address: true, address_prefill: PREFILL };

test("the card draws the delivery block with the picker and the pre-filled values while needs_address is true, and loads the picker's script and sheet", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack(), registration: REG_ADDR })], "member/registration": [ok({ registration: REG_ADDR, mobile: MOBILE })] });
  const body = await (await purchasesPage(dashOf(f))).text();
  assert.match(body, /<b>Delivery details<\/b>: who receives your Membership Pack and where\./);
  assert.match(body, /name="receiver_name"[^>]*value="Juan Dela Cruz"/);
  assert.match(body, /name="receiver_mobile"[^>]*value="917 123 4567"/);
  assert.match(body, /name="province"[^>]*value="RIZAL"/);
  assert.match(body, /name="city"[^>]*value="ANTIPOLO"/);
  assert.match(body, /name="barangay"[^>]*value="SAN ROQUE"/);
  assert.match(body, /name="line"[^>]*value="12 Mabini St"/);
  assert.match(body, /name="landmark"[^>]*value="Gate 2"/);
  assert.match(body, /name="zip"[^>]*value="1870"/);
  assert.match(body, /data-pp-pick-mount/);
  assert.match(body, /data-ph-provinces=/);
  assert.match(body, /js\/pack-address\.js\?v=/);
  assert.match(body, /css\/pack-picker\.css\?v=/);
});

test("no delivery block, picker script or sheet while needs_address is false", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack(), registration: { ...REG, needs_address: false, address_prefill: PREFILL } })], "member/registration": [ok({ registration: REG, mobile: MOBILE })] });
  const body = await (await purchasesPage(dashOf(f))).text();
  assert.match(body, /name="desired_username"/);
  assert.doesNotMatch(body, /Delivery details/);
  assert.doesNotMatch(body, /name="receiver_name"|name="landmark"|data-pp-pick-mount/);
  /* the registration form brings no picker of its own; the page's other scripts (the "Orders from your link" section, ORDERS-MENU) may load pack-address.js and pack-picker.css for their own dialogs */
  const bare = body.replace(/<section class="mp-link-orders"[^]*?<\/section>\s*<\/section>/, "");
  assert.doesNotMatch(bare, /data-pp-pick-mount|Delivery details/);
});

test("the details post sends the delivery block with the new keys and a 09 mobile", async () => {
  const f = fake({ "member/me": [ME], "member/registration/details": [ok({ registration: REG, mobile: MOBILE })] });
  await registrationPost(dashOf(f), "details", {
    date_of_birth: "1990-03-07", desired_username: "juan12345", alternate_username: "juan54321",
    receiver_name: " Ana Reyes ", receiver_mobile: "917 555 0705", line: "1 Rizal St", province: "RIZAL", city: "ANTIPOLO", barangay: "SAN ROQUE", landmark: "Gate", zip: "1870",
  });
  assert.deepEqual((f.calls.find((c) => c.path === "member/registration/details")!.body as Record<string, unknown>).delivery_address, {
    receiver_name: "Ana Reyes", receiver_mobile: "09175550705", line: "1 Rizal St", barangay: "SAN ROQUE", city: "ANTIPOLO", province: "RIZAL", landmark: "Gate", zip: "1870",
  });
  assert.equal(addressOf({ receiver_mobile: "+63 917 555 0705" }).delivery_address!.receiver_mobile, "09175550705");
  assert.equal(addressOf({ receiver_mobile: "12345" }).delivery_address!.receiver_mobile, "12345", "a number that is not one is left for the server to refuse");
});

test("a 422 invalid_address shows each field's message and keeps the typed values over the pre-fill", async () => {
  const fields = { receiver_name: ["Enter the receiver name."], receiver_mobile: ["Enter a valid mobile number."], barangay: ["Choose your barangay."], landmark: ["Enter a landmark."], zip: ["Enter the 4-digit ZIP code."] };
  const f = fake({
    "member/me": [ME, ME], "member/registration/details": [err(422, "invalid_address", "Check the highlighted fields.", fields)],
    "member/pack": [ok({ pack: pack(), registration: REG_ADDR })], "member/registration": [ok({ registration: REG_ADDR, mobile: MOBILE })], pack: [ok(PACK_READ)],
  });
  const r = await registrationPost(dashOf(f), "details", { date_of_birth: "1990-03-07", desired_username: "juan12345", alternate_username: "juan54321", receiver_name: "", receiver_mobile: "12", line: "Typed St", province: "RIZAL", city: "ANTIPOLO", barangay: "", landmark: "", zip: "" });
  assert.equal(r.status, 200);
  const body = await r.text();
  for (const m of ["Enter the receiver name.", "Enter a valid mobile number.", "Choose your barangay.", "Enter a landmark.", "Enter the 4-digit ZIP code."]) assert.match(body, new RegExp(m.replace(/\./g, "\\.")));
  assert.match(body, /name="line"[^>]*value="Typed St"/);
  assert.match(body, /name="receiver_name"[^>]*value=""/);
  assert.match(body, /name="receiver_mobile"[^>]*value="12"/);
});

test("the registration read keeps address_prefill only while needs_address, as strings", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack(), registration: { ...REG, needs_address: true, address_prefill: { receiver_name: "A", bad: 5 } } })], "member/registration": [ok({ registration: REG_ADDR, mobile: MOBILE })] });
  const body = await (await purchasesPage(dashOf(f))).text();
  assert.match(body, /name="receiver_name"[^>]*value="A"/);
});

/* ---- the details form inside the order's purchase card (ClickUp z8uq9mt5z9, Coach Ed's walk) ---- */
const inCard = (reg: Record<string, unknown>, extra: Record<string, unknown> = {}) => fake({
  "member/me": [ME, ME], "member/pack": [ok({ pack: pack({ order_number: "SP-1001" }), registration: reg }), ok({ pack: pack({ order_number: "SP-1001" }), registration: reg })],
  "member/registration": [ok({ registration: reg, mobile: MOBILE })], "member/orders": [ok({ cards: [{ ...CARD, order_number: "SP-1001", membership: { label: "Details needed", line: "Add your details so the store can register your membership with Santé.", registered: false, sante_member_id: "", act: true } }] }), ok({ cards: [{ ...CARD, order_number: "SP-1001" }] })],
  pack: [ok(PACK_READ)], ...extra,
});

test("the details form is inside the order's purchase card, its fold open, with no separate registration section and no date input", async () => {
  const body = await (await purchasesPage(dashOf(inCard(REG_ADDR)))).text();
  const art = body.slice(body.indexOf('<article class="mp-event"'), body.indexOf("</article>"));
  assert.match(art, /<details class="mp-fold" open>/);
  assert.match(art, /<div class="mp-reg" id="registration">/);
  assert.match(art, /action="\/dashboard\/registration\/details\/#registration"/);
  assert.match(art, /name="dob_month"[\s\S]*name="dob_day"[\s\S]*name="dob_year"/);
  assert.match(art, /name="receiver_name"[^>]*value="Juan Dela Cruz"/);
  assert.doesNotMatch(body, /<section class="pk-card" id="registration"/);
  assert.doesNotMatch(body, /Santé membership registration/);
  assert.doesNotMatch(body, /type="date"/);
  assert.match(body, /js\/pack-select\.js\?v=/);
  assert.match(body, /css\/pack-select\.css\?v=/);
});

test("a refused details post shows its errors inside the purchase card", async () => {
  const f = inCard(REG_ADDR, { "member/registration/details": [err(422, "invalid_details", "Check the highlighted fields.", { date_of_birth: ["Enter your date of birth."], desired_username: ["Too short."] })] });
  const r = await registrationPost(dashOf(f), "details", { desired_username: "x" });
  const body = await r.text();
  const art = body.slice(body.indexOf('<article class="mp-event"'), body.indexOf("</article>"));
  assert.match(art, /Enter your date of birth\./);
  assert.match(art, /Too short\./);
  assert.match(art, /<details class="mp-fold" open>/);
});

test("the details post carries the Month / Day / Year parts when they are chosen", async () => {
  const f = fake({ "member/me": [ME], "member/registration/details": [ok({ registration: REG, mobile: MOBILE })] });
  await registrationPost(dashOf(f), "details", { dob_month: "3", dob_day: "7", dob_year: "1990", desired_username: "juan12345", alternate_username: "juan54321" });
  const b = f.calls.find((c) => c.path === "member/registration/details")!.body as Record<string, unknown>;
  assert.equal(b.date_of_birth, "");
  assert.deepEqual([b.dob_month, b.dob_day, b.dob_year], ["3", "7", "1990"]);
});

test("a registered card keeps the separate-card path off: no form, the timeline Membership row stays", async () => {
  const reg = { ...REG, status: "registered", details_form: false, sante_member_id: "SM-1" };
  const body = await (await purchasesPage(dashOf(inCard(reg)))).text();
  assert.doesNotMatch(body, /class="mp-reg"/);
  assert.doesNotMatch(body, /<details class="mp-fold" open>/);
});

test("every non-form state shows in the order's Membership row only, never as a separate card; the row carries the registration's label and line", async () => {
  const states = [
    { ...REG, status: "details_received", label: "Details received", line: "We have your details and will register you.", details_form: false },
    { ...REG, status: "waiting", label: "Waiting for payment", line: "We register you once payment is verified.", details_form: false },
    { ...REG, status: "details_erased", label: "Details needed", line: "Your details were removed. Add them again.", details_form: false },
    { ...REG, status: "cancelled", label: "Cancelled", line: "This registration was cancelled.", details_form: false },
  ];
  for (const reg of states) {
    const body = await (await purchasesPage(dashOf(inCard(reg)))).text();
    assert.doesNotMatch(body, /<section class="pk-card" id="registration"/, reg.status);
    assert.doesNotMatch(body, /Santé membership registration/, reg.status);
    assert.doesNotMatch(body, /class="mp-reg"/, reg.status);
    assert.match(body, new RegExp(`<dt>Membership</dt><dd><b>${reg.label}</b><br>${reg.line.replace(/\./g, "\\.")}`), reg.status);
  }
  const done = { ...REG, status: "registered", label: "Registered", line: "Registered.", details_form: false, sante_member_id: "SM-1" };
  const body = await (await purchasesPage(dashOf(inCard(done)))).text();
  assert.doesNotMatch(body, /<section class="pk-card" id="registration"/);
});

test("when the order is not in the timeline the separate card stays, as the fallback", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack(), registration: { ...REG, details_form: false, label: "Details received" } })], "member/orders": [err(500, "x", "x")] });
  assert.match(await (await purchasesPage(dashOf(f))).text(), /<section class="pk-card" id="registration"/);
});

test("the date of birth row wraps Month over Day and Year below 520px, so the three read in full at 375px", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-purchases.css"), "utf8");
  assert.match(css, /@media \(max-width: 520px\) \{ \.mp-reg \.mp-dob-row \{ grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\);/);
  assert.match(css, /\.mp-reg \.mp-dob-row > :first-child \{ grid-column: 1 \/ -1; \}/);
});

test("Receiver Name and Receiver Mobile share one row, each with its own error, stacked below 520px; the lock dialog uses the same block", async () => {
  const body = await (await purchasesPage(dashOf(inCard(REG_ADDR)))).text();
  assert.match(body, /<div class="pk-who">\s*<div class="fld"><label for="reg-receiver_name">[\s\S]*?<\/div>\s*<div class="fld"><label for="reg-receiver_mobile">[\s\S]*?<\/div>\s*<\/div>\s*<div class="pp-pick-row">/);
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-purchases.css"), "utf8");
  assert.match(css, /\.pk-who \{ display: grid; grid-template-columns: minmax\(0, 1\.6fr\) minmax\(200px, 1fr\);/);
  assert.match(css, /@media \(max-width: 520px\) \{ \.pk-who \{ grid-template-columns: minmax\(0, 1fr\);/);
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: pack({ payment_status: "rejected", tone: "att", lock: LOCK }), registration: REG_ADDR })], "member/registration": [ok({ registration: REG_ADDR, mobile: MOBILE })] });
  assert.match(await (await purchasesPage(dashOf(f))).text(), /<dialog class="pk-dlg"[\s\S]*<div class="pk-who">[\s\S]*dlg-receiver_mobile/);
});

test("the +63 mobile box and the text inputs of the card form and the lock dialog's delivery block are one height (48px), scoped so other sc-phone boxes keep their look", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-purchases.css"), "utf8");
  assert.match(css, /\.mp-reg \.fld \.inp, \.mp-reg \.fld \.sc-phone, \.pk-who \.fld \.inp, \.pk-who \.fld \.sc-phone \{ box-sizing: border-box; height: 48px;/);
  assert.doesNotMatch(css, /^\.sc-phone \{/m);
});

test("the card form's Month, Day and Year dropdown boxes are 48px like the text inputs, scoped to .mp-reg", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-purchases.css"), "utf8");
  assert.match(css, /\.mp-reg \.mp-dob-row \.pk-select-box \{ box-sizing: border-box; height: 48px;/);
  assert.match(css, /grid-column: 1 \/ -1;/, "the phone wrap stays");
});

const ME_UNVERIFIED = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: false, mobile_verified: true } });
const EMAIL = { email: "j***@example.test", verified: false, required: true, can_change: true, pending_email: "", code_sent: false, resend_in: 0, attempts_left: 5 };
const NO_PACK = ok({ pack: null, registration: null });
const PURCHASES_URL = "http://www.santetest.com/dashboard/purchases/";
const CONFIRM_URL = "http://www.santetest.com/dashboard/confirm-email/";

test("the gate: an unverified email that Django requires sends every member page to /dashboard/confirm-email/, carrying where they were heading", async () => {
  const home = fake({ "member/me": [ME_UNVERIFIED], "member/pack": [NO_PACK], "member/orders": [ok({ cards: [] })], "member/notices": [ok({ notices: [] })], "member/email": [ok(EMAIL)] });
  const a = await homePage(dashOf(home));
  assert.equal(a.status, 303);
  assert.equal(a.headers.get("location"), "/dashboard/confirm-email/");
  const buys = fake({ "member/me": [ME_UNVERIFIED], "member/pack": [NO_PACK], "member/email": [ok(EMAIL)] });
  const b = await purchasesPage(dashOf(buys, "M".repeat(43), PURCHASES_URL));
  assert.equal(b.headers.get("location"), "/dashboard/confirm-email/?next=%2Fdashboard%2Fpurchases%2F");
});

test("the gate: required false, or a verified email, is not redirected (and a verified member costs no email read)", async () => {
  const notRequired = fake({ "member/me": [ME_UNVERIFIED], "member/pack": [NO_PACK], "member/email": [ok({ ...EMAIL, required: false })] });
  assert.equal((await purchasesPage(dashOf(notRequired, "M".repeat(43), PURCHASES_URL))).status, 200);
  const verified = fake({ "member/me": [ME], "member/pack": [NO_PACK] });
  assert.equal((await purchasesPage(dashOf(verified, "M".repeat(43), PURCHASES_URL))).status, 200);
  assert.equal(verified.calls.filter((c) => c.path === "member/email").length, 0);
});

test("the gate: a failed email read holds nobody, a dead session signs out", async () => {
  const failed = fake({ "member/me": [ME_UNVERIFIED], "member/pack": [NO_PACK], "member/email": [{ status: 500, body: {} }] });
  assert.equal((await purchasesPage(dashOf(failed, "M".repeat(43), PURCHASES_URL))).status, 200);
  const dead = fake({ "member/me": [ME_UNVERIFIED], "member/pack": [NO_PACK], "member/email": [err(401, "member_session_invalid", "Sign in again.")] });
  assert.equal((await purchasesPage(dashOf(dead, "M".repeat(43), PURCHASES_URL))).headers.get("location"), "/");
});

test("the gate does not hold the confirm page, its posts or sign-out", async () => {
  const get = fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok(EMAIL)] });
  const r = await confirmEmailGet(dashOf(get, "M".repeat(43), CONFIRM_URL));
  assert.equal(r.status, 200);
  assert.equal(get.calls.filter((c) => c.path === "member/email").length, 1, "only the page's own read");
  const post = fake({ "member/me": [ME_UNVERIFIED], "member/email/send": [ok({ ...EMAIL, code_sent: true, resend_in: 60 })] });
  assert.equal((await emailPost(dashOf(post), "send", {})).status, 303);
  assert.equal(post.calls.filter((c) => c.path === "member/email").length, 0);
  const signOut = readFileSync(path.join(import.meta.dirname, "..", "src", "app", "dashboard", "sign-out", "route.ts"), "utf8");
  assert.doesNotMatch(signOut, /session\(/, "sign-out never reads the gate");
});

test("the confirm page: Send code first; after a send the six boxes, the countdown, the attempts left and the address the code went to", async () => {
  const before = await (await confirmEmailGet(dashOf(fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok(EMAIL)] }), "M".repeat(43), CONFIRM_URL))).text();
  assert.match(before, /<h1>Confirm your email<\/h1>/);
  assert.match(before, /We'll send a 6-digit code to <b>j\*\*\*@example\.test<\/b>\./);
  assert.match(before, /action="\/dashboard\/email\/send\/"/);
  assert.doesNotMatch(before, /otp-box/, "no code boxes before a code is sent");
  const after = await (await confirmEmailGet(dashOf(fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok({ ...EMAIL, code_sent: true, resend_in: 42, attempts_left: 3 })] }), "M".repeat(43), CONFIRM_URL))).text();
  assert.equal((after.match(/class="otp-box"/g) ?? []).length, 6);
  assert.match(after, /action="\/dashboard\/email\/verify\/"/);
  assert.match(after, /Your code was sent to <b>j\*\*\*@example\.test<\/b>/);
  assert.match(after, /You have 3 attempts left\./);
  assert.match(after, /data-pp-count="42"/);
  assert.match(after, /Send a new code/);
  assert.match(after, /js\/pack-otp\.js/);
});

test("the confirm page: a change code's boxes say it went to pending_email", async () => {
  const body = await (await confirmEmailGet(dashOf(fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok({ ...EMAIL, code_sent: true, pending_email: "n***@new.test" })] }), "M".repeat(43), CONFIRM_URL))).text();
  assert.match(body, /Your code was sent to <b>n\*\*\*@new\.test<\/b>/);
  assert.doesNotMatch(body, /sent to <b>j\*\*\*@example/);
});

test("Wrong email? Change it shows only when can_change; ?change=1 opens one email box with Cancel back to the address view", async () => {
  const no = await (await confirmEmailGet(dashOf(fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok({ ...EMAIL, can_change: false })] }), "M".repeat(43), CONFIRM_URL))).text();
  assert.doesNotMatch(no, /Change it/);
  const yes = await (await confirmEmailGet(dashOf(fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok(EMAIL)] }), "M".repeat(43), CONFIRM_URL))).text();
  assert.match(yes, /Wrong email\? <a class="link-btn" href="\/dashboard\/confirm-email\/\?change=1">Change it<\/a>/);
  const form = await (await confirmEmailGet(dashOf(fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok(EMAIL)] }), "M".repeat(43), `${CONFIRM_URL}?change=1&next=%2Fdashboard%2Fpurchases%2F`))).text();
  assert.match(form, /name="new_email"/);
  assert.match(form, /action="\/dashboard\/email\/send\/"/);
  assert.match(form, />Send code</);
  assert.match(form, /name="next" value="\/dashboard\/purchases\/"/);
  assert.match(form, /<a class="link-btn" href="\/dashboard\/confirm-email\/\?next=%2Fdashboard%2Fpurchases%2F">Cancel<\/a>/);
  const refusedOpen = await (await confirmEmailGet(dashOf(fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok({ ...EMAIL, can_change: false })] }), "M".repeat(43), `${CONFIRM_URL}?change=1`))).text();
  assert.doesNotMatch(refusedOpen, /name="new_email"/, "no change form when Django does not allow it");
});

test("the confirm page goes on when nothing is required any more", async () => {
  const r = await confirmEmailGet(dashOf(fake({ "member/me": [ME_UNVERIFIED], "member/email": [ok({ ...EMAIL, required: false })] }), "M".repeat(43), `${CONFIRM_URL}?next=%2Fdashboard%2Fpurchases%2F`));
  assert.equal(r.headers.get("location"), "/dashboard/purchases/");
});

test("send posts new_email only from the change form; a plain send posts none", async () => {
  const change = fake({ "member/me": [ME_UNVERIFIED], "member/email/send": [ok({ ...EMAIL, code_sent: true, resend_in: 60, pending_email: "n***@new.test" })] });
  const a = await emailPost(dashOf(change), "send", { new_email: " New@Example.test " });
  assert.equal(a.headers.get("location"), "/dashboard/confirm-email/");
  assert.equal(change.calls.find((c) => c.path === "member/email/send")!.body.new_email, "New@Example.test");
  const plain = fake({ "member/me": [ME_UNVERIFIED], "member/email/send": [ok({ ...EMAIL, code_sent: true, resend_in: 60 })] });
  await emailPost(dashOf(plain), "send", { next: "/dashboard/purchases/" });
  assert.equal("new_email" in plain.calls.find((c) => c.path === "member/email/send")!.body, false);
});

test("a refused change shows its message on the form and keeps what was typed", async () => {
  const f = fake({
    "member/me": [ME_UNVERIFIED], "member/email": [ok(EMAIL)],
    "member/email/send": [err(422, "invalid_email", "Enter a valid email.", { new_email: ["Enter a valid email."] })],
  });
  const r = await emailPost(dashOf(f), "send", { new_email: "nope" });
  const body = await r.text();
  assert.match(body, /Enter a valid email\./);
  assert.match(body, /value="nope"/);
  assert.match(body, /Change your email/);
});

test("the verify post: a good code goes to the page they were heading to (or the Home with the note), a wrong code shows on the page, a dead session signs out", async () => {
  const good = fake({ "member/me": [ME_UNVERIFIED], "member/email/verify": [ok({ ...EMAIL, verified: true, required: false })] });
  const b = await emailPost(dashOf(good), "verify", { code: " 123456 " });
  assert.equal(b.headers.get("location"), "/dashboard/?email=verified");
  assert.equal(good.calls.find((c) => c.path === "member/email/verify")!.body.code, "123456");
  const heading = fake({ "member/me": [ME_UNVERIFIED], "member/email/verify": [ok({ ...EMAIL, verified: true, required: false })] });
  assert.equal((await emailPost(dashOf(heading), "verify", { code: "123456", next: "/dashboard/purchases/" })).headers.get("location"), "/dashboard/purchases/");
  const offsite = fake({ "member/me": [ME_UNVERIFIED], "member/email/verify": [ok({ ...EMAIL, verified: true, required: false })] });
  assert.equal((await emailPost(dashOf(offsite), "verify", { code: "123456", next: "//evil.test/" })).headers.get("location"), "/dashboard/?email=verified");
  const bad = fake({
    "member/me": [ME_UNVERIFIED],
    "member/email/verify": [err(422, "invalid_code", "That code is not right.", { code: ["That code is not right."] })],
    "member/email": [ok({ ...EMAIL, code_sent: true, attempts_left: 2 })],
  });
  const body = await (await emailPost(dashOf(bad), "verify", { code: "000000" })).text();
  assert.match(body, /That code is not right\./);
  assert.match(body, /You have 2 attempts left\./);
  const dead = fake({ "member/me": [ME_UNVERIFIED], "member/email/send": [err(401, "member_session_invalid", "Sign in again.")] });
  assert.equal((await emailPost(dashOf(dead), "send", {})).headers.get("location"), "/");
});

test("safeNext keeps only plain /dashboard/ paths that are not the gate's own", () => {
  assert.equal(safeNext("/dashboard/purchases/"), "/dashboard/purchases/");
  for (const bad of ["", null, "/dashboard/", "//evil.test/", "https://evil.test/", "/dashboard/../x", "/dashboard/confirm-email/", "/dashboard/email/send/", "/dashboard/sign-out/", "/other/"]) assert.equal(safeNext(bad), "");
});

test("the Home says the email is confirmed once, after a good code", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [ok({ pack: null, registration: null })] });
  const body = await (await homePage(dashOf(f, "M".repeat(43), "http://www.santetest.com/dashboard/?email=verified"))).text();
  assert.match(body, /Your email is confirmed\./);
});

test("the dashboard details post lowercases both usernames (Santé usernames are lowercase only)", async () => {
  const f = fake({ "member/me": [ME], "member/registration/details": [ok({ registration: REG, mobile: MOBILE })] });
  await registrationPost(dashOf(f), "details", { date_of_birth: "1990-03-07", desired_username: "ESaron11", alternate_username: "EmmanuelSaron11" });
  const sent = f.calls.find((c) => c.path === "member/registration/details")!.body;
  assert.deepEqual([sent.desired_username, sent.alternate_username], ["esaron11", "emmanuelsaron11"]);
});
test("the dashboard details post keeps a-z and 0-9 only in both usernames", async () => {
  const f = fake({ "member/me": [ME], "member/registration/details": [ok({ registration: REG, mobile: MOBILE })] });
  await registrationPost(dashOf(f), "details", { date_of_birth: "1990-03-07", desired_username: "Radfadfasf23123!!!!!", alternate_username: "E Saron.11" });
  const sent = f.calls.find((c) => c.path === "member/registration/details")!.body;
  assert.deepEqual([sent.desired_username, sent.alternate_username], ["radfadfasf23123", "esaron11"]);
});

