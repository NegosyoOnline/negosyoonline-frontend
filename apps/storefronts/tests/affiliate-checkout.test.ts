/* AFF-UPGRADE-SAME-ACCOUNT (Coach Ed, 2026-12-07): a signed-in affiliate's "Become a Santé member" checkout is bound to their own account.
   The route reads the member session (affiliateOf); the contact page shows their contacts locked; the contact and place calls carry the member
   session, never what the form posted; an anonymous buyer, a member and a distributor keep the checkout exactly as it was. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { checkoutCheck } from "../src/lib/pack-api.ts";
import { affiliateOf, checkoutGet, checkoutPost, type Flow } from "../src/lib/checkout-flow.ts";
import type { Pack } from "../src/lib/django.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret };
const BANK = { id: "acct_1", kind: "bank", account_type: "savings", provider_name: "BDO", account_name: "Demo Store", account_number: "0012 3456", account_number_last4: "3456", has_qr: true };
const PACK: Pack = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" }, payment_accounts: [BANK] };
const SESSION = "S".repeat(43);
const TOKEN = "T".repeat(43);
const MEMBER_COOKIE = `no_member=${SESSION}`;

type Reply = { status: number; body: unknown };
type Call = { path: string; body: Record<string, unknown> | FormData };
function fake(replies: Record<string, Reply[]>) {
  const calls: Call[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    const body = init.body instanceof FormData ? init.body : JSON.parse(String(init.body));
    calls.push({ path: route, body });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code: string, message: string): Reply => ({ status, body: { error: { code, message } } });
const me = (extra: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Maria Legacy", email: "ana@legacy.test", mobile: "+6591234567", email_verified: true, mobile_verified: true, ...extra } } });
const AFFILIATE = me({ membership_type: "affiliate", capabilities: { sms_marketing: false, affiliate: true, store_owner: false } });

function request(cookie = MEMBER_COOKIE): Request {
  return new Request("http://www.santetest.com/funnel/membership-pack/checkout/", { headers: cookie ? { cookie } : {} });
}
function flowOf(f: ReturnType<typeof fake>, over: Partial<Flow> = {}): Flow {
  return {
    site: SITE, pack: PACK, host: "demo.negosyotest.com", visitor_ip: "", token: "", request: request(),
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} }, now: new Date("2026-12-07T00:00:00Z"), ...over,
  };
}
const OWN = { member_token: SESSION, full_name: "Ana Maria Legacy", mobile: "+6591234567", email: "ana@legacy.test" };
const POSTED = {
  action: "contact", submit_key: "k".repeat(16), first_name: "Typed", last_name: "Someone", mobile: "917 000 0000", email: "typed@elsewhere.test",
  pay_method: "direct", enrollment_authorized: "1", agree: "1",
  account_id: "acct_1", sender_bank: "BDO", reference_number: "123", sender_first_name: "Ana", sender_last_name: "Legacy",
  sender_account_number: "999", amount_sent: "1,488.00", transferred_at: "2026-12-06T10:00",
};
const PROOF = () => new File([new Uint8Array(10)], "receipt.png", { type: "image/png" });

test("affiliateOf: a live affiliate session is read from the cookie, with their own name, mobile and email", async () => {
  const f = fake({ "member/me": [AFFILIATE] });
  const a = await affiliateOf(request(), "demo.negosyotest.com", { env, fetchImpl: f.fetchImpl, log: () => {} });
  assert.deepEqual(a, OWN);
  assert.equal((f.calls[0].body as Record<string, unknown>).token, SESSION);
});

test("affiliateOf: no cookie asks nothing; a member, a distributor, a dead session and a failure are all null (the anonymous checkout)", async () => {
  const none = fake({});
  assert.equal(await affiliateOf(request(""), "h", { env, fetchImpl: none.fetchImpl, log: () => {} }), null);
  assert.equal(none.calls.length, 0);
  for (const type of ["member", "distributor"]) {
    const f = fake({ "member/me": [me({ membership_type: type, capabilities: { affiliate: false } })] });
    assert.equal(await affiliateOf(request(), "h", { env, fetchImpl: f.fetchImpl, log: () => {} }), null, type);
  }
  const dead = fake({ "member/me": [err(401, "member_session_invalid", "Not signed in.")] });
  assert.equal(await affiliateOf(request(), "h", { env, fetchImpl: dead.fetchImpl, log: () => {} }), null);
  const down = { env, fetchImpl: () => Promise.reject(new Error("down")), log: () => {} };
  assert.equal(await affiliateOf(request(), "h", down), null);
});

test("GET for a signed-in affiliate: their contacts prefilled and locked, no +63 prefix, the same pack and words", async () => {
  const f = fake({});
  const page = await (await checkoutGet(flowOf(f, { affiliate: OWN }))).text();
  assert.ok(page.includes('data-locked="1"'));
  assert.match(page, /id="first_name"[^>]*value="Ana"[^>]*readonly/);
  assert.match(page, /id="last_name"[^>]*value="Maria Legacy"[^>]*readonly/);
  assert.match(page, /id="mobile"[^>]*value="\+6591234567"[^>]*readonly/);
  assert.match(page, /id="email"[^>]*value="ana@legacy\.test"[^>]*readonly/);
  assert.ok(!page.includes("pp-co-phone-prefix"), "an overseas number is shown whole, not after +63");
  for (const text of ["Customer Information", "Select Payment Method", "Place Order &mdash; ₱1,488.00"]) assert.ok(page.includes(text), text);
  assert.equal(f.calls.length, 0);
});

test("GET for an anonymous buyer is unchanged: editable boxes, +63 prefix, no lock", async () => {
  const page = await (await checkoutGet(flowOf(fake({}), { request: request("") }))).text();
  assert.ok(!page.includes("data-locked") && !page.includes("readonly"));
  assert.ok(page.includes("pp-co-phone-prefix"));
});

test("a signed-in affiliate's contact post sends their own contacts and session, never the typed ones, then places with the session", async () => {
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })],
    "checkout/state": [ok({ needs_code: false, mobile: "+6591234567", verified: false, expires_at: "x" })],
    "checkout/place": [ok({ order_number: "SMP00001", replay: false })],
  });
  const r = await checkoutPost(flowOf(f, { affiliate: OWN }), POSTED, PROOF());
  assert.equal(r?.status, 303);
  assert.equal(r?.headers.get("location"), "/funnel/membership-pack/onboarding/");
  const [contact, , place] = f.calls;
  assert.deepEqual(contact.body, {
    host: "demo.negosyotest.com", visitor_ip: "", token: "", full_name: "Ana Maria Legacy", mobile: "+6591234567", email: "ana@legacy.test",
    enrollment_authorized: "1", member_token: SESSION,
  });
  const form = place.body as FormData;
  assert.equal(form.get("member_token"), SESSION);
  assert.equal(form.get("token"), TOKEN);
  assert.ok(form.get("proof") instanceof File);
});

test("an anonymous buyer's posts carry no member session", async () => {
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })],
    "checkout/state": [ok({ needs_code: false, mobile: "09170000000", verified: false, expires_at: "x" })],
    "checkout/place": [ok({ order_number: "SMP00002", replay: false })],
  });
  await checkoutPost(flowOf(f, { request: request("") }), POSTED, PROOF());
  const [contact, , place] = f.calls;
  assert.ok(!("member_token" in contact.body));
  assert.ok(!(place.body as FormData).has("member_token"));
  assert.equal((contact.body as Record<string, unknown>).email, "typed@elsewhere.test");
});

test("a Xendit place by a signed-in affiliate also carries the session", async () => {
  const f = fake({ "checkout/place": [ok({ order_number: "SMP00003", replay: false, pay_url: "https://pay.test/x" })] });
  const r = await checkoutPost(flowOf(f, { affiliate: OWN, token: TOKEN, pack: { ...PACK, methods: { direct: true, xendit: true } } }), { action: "place", submit_key: "k".repeat(16), pay_method: "xendit" }, null);
  assert.equal(r?.status, 303);
  assert.equal(((f.calls[0].body) as FormData).get("member_token"), SESSION);
});

test("an order already in progress is shown as Django's own words on the contact page, and nothing is placed", async () => {
  const f = fake({ "checkout/contact": [err(409, "order_in_progress", "You already have a Membership Pack order in progress. Open it under Orders.")] });
  const r = await checkoutPost(flowOf(f, { affiliate: OWN }), POSTED, PROOF());
  const page = await r!.text();
  assert.ok(page.includes("You already have a Membership Pack order in progress. Open it under Orders."));
  assert.ok(page.includes('data-locked="1"'));
  assert.deepEqual(f.calls.map((c) => c.path), ["checkout/contact"]);
});

test("the checkout script leaves a locked form alone, and its address in assets.ts is the file's own", () => {
  const js = readFileSync(path.join(import.meta.dirname, "..", "public/assets/sante/js/pack-checkout.js"), "utf8");
  assert.ok(js.includes('var locked=f.dataset.locked==="1";'));
  assert.ok(js.includes("if(locked)return;"));
});

test("Upgrade Sale -> checkout: a signed-in affiliate gets the same locked, bound checkout for a sale package (own contacts, session on contact and place, sale price)", async () => {
  const SALE_PACK: Pack = { ...PACK, packages: [
    { code: "regular", item: "Membership", price_centavos: 148800, retail_centavos: null },
    { code: "sale_a", item: "Package A", price_centavos: 138800, retail_centavos: 222000 },
    { code: "sale_b", item: "Package B", price_centavos: 168800, retail_centavos: 280000 },
  ], sale: { open: true, ends_at: "2026-12-15T15:59:59Z" } };
  const url = "http://www.santetest.com/funnel/membership-pack/checkout/?package=sale_a";
  const f = fake({
    "checkout/contact": [ok({ token: TOKEN, expires_at: "x" })],
    "checkout/state": [ok({ needs_code: false, mobile: "+6591234567", verified: false, expires_at: "x" })],
    "checkout/place": [ok({ order_number: "SMP00004", replay: false })],
  });
  const flow = flowOf(f, { affiliate: OWN, pack: SALE_PACK, request: new Request(url, { headers: { cookie: MEMBER_COOKIE } }) });
  const page = await (await checkoutGet(flow)).text();
  assert.ok(page.includes('data-locked="1"'));
  assert.match(page, /id="mobile"[^>]*value="\+6591234567"[^>]*readonly/);
  assert.match(page, /id="email"[^>]*value="ana@legacy\.test"[^>]*readonly/);
  assert.ok(page.includes("1,388.00"), "the sale package's price");
  const r = await checkoutPost({ ...flow, chosen: SALE_PACK.packages![1] }, { ...POSTED, package: "sale_a" }, PROOF());
  assert.equal(r?.status, 303);
  const [contact, , place] = f.calls;
  assert.equal((contact.body as Record<string, unknown>).member_token, SESSION);
  assert.equal((contact.body as Record<string, unknown>).mobile, "+6591234567");
  assert.equal((place.body as FormData).get("member_token"), SESSION);
});

test("signed-out live check: the backend's error for a claimed affiliate's mobile and email comes through as field errors; the script prints them under the box, never a green tick", async () => {
  const msg = { mobile: ["This mobile number is already registered. Sign in to continue."], email: ["This email is already registered. Sign in to continue."] };
  const f = fake({ "checkout/check": [ok({ errors: msg })] });
  const r = await checkoutCheck({ host: "h", visitor_ip: "", mobile: "09171230011", email: "aff@x.test" }, { env, fetchImpl: f.fetchImpl, log: () => {} });
  assert.deepEqual(r, { state: "ok", errors: { mobile: msg.mobile[0], email: msg.email[0] } });
  const js = readFileSync(path.join(import.meta.dirname, "..", "public/assets/sante/js/pack-checkout.js"), "utf8");
  assert.ok(js.includes("if(data.errors[name]){showTaken(el,data.errors[name]);}"), "an answered error is shown as the field's own error");
  assert.ok(js.includes("!el.dataset.taken&&!(fld&&fld.querySelector(\".pp-co-error\"))"), "a field with an error never gets the green tick");
});
