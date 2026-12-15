/* SIGNIN-FORM-BEFORE-EMAIL (ClickUp z8uq9mt9yx): after the SMS sign-in the Santé form comes first, then Confirm your email, then the dashboard. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { homePage, purchasesPage, type Dash } from "../src/lib/dashboard-flow.ts";
import { confirmEmailGet, emailPost } from "../src/lib/email-confirm-flow.ts";
import { membershipFormGet, membershipFormPost } from "../src/lib/membership-form-flow.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body === undefined || init.body instanceof FormData ? {} : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, url = "http://www.santetest.com/dashboard/"): Dash {
  const request = new Request(url);
  return {
    site: SITE, now: new Date("2026-12-12T00:00:00Z"),
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: "M".repeat(43), binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code: string, message: string, fields?: Record<string, string[]>): Reply => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
const me = (extra: Record<string, unknown> = {}): Reply => ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, ...extra } });
const REG = { status: "awaiting_buyer_details", label: "Details needed", line: "Add your details to finish your registration.", tone: "wait", details_form: true, details_erased: false, state_version: "1", sante_member_id: "", needs_address: false, address_prefill: {}, terms_required: false };
const pack = (registration: Record<string, unknown> | null = REG) => ok({ pack: { order_number: "SMP00020", payment_status: "verified", payment_label: "Verified", method_label: "Bank transfer", price_centavos: 148800, tone: "ok", benefits_off: false, lock: null, proofs: [] }, registration });
const EMAIL = { email: "j***@example.test", verified: false, required: true, can_change: true, pending_email: "", code_sent: false, resend_in: 0, attempts_left: 5 };
const FORM_URL = "http://www.santetest.com/dashboard/membership-form/";
const PURCHASES_URL = "http://www.santetest.com/dashboard/purchases/";

test("gate order: a form-required member goes to the form from every member page, before any email read", async () => {
  const home = fake({ "member/me": [me({ registration_required: true, email_verified: false })], "member/pack": [pack()], "member/orders": [ok({ cards: [] })], "member/notices": [ok({ notices: [] })] });
  const a = await homePage(dashOf(home));
  assert.equal(a.status, 303);
  assert.equal(a.headers.get("location"), "/dashboard/membership-form/");
  assert.equal(home.calls.filter((c) => c.path === "member/email").length, 0, "the form comes first: no email read");
  const buys = fake({ "member/me": [me({ registration_required: true, email_verified: false })], "member/pack": [pack()], "member/orders": [ok({ cards: [] })], "member/registration": [] });
  const b = await purchasesPage(dashOf(buys, PURCHASES_URL));
  assert.equal(b.headers.get("location"), "/dashboard/membership-form/");
});

test("gate order: form done and email unverified goes to the email step; both done reaches the dashboard", async () => {
  const email = fake({ "member/me": [me({ registration_required: false, email_verified: false })], "member/pack": [pack(null)], "member/orders": [ok({ cards: [] })], "member/notices": [ok({ notices: [] })], "member/email": [ok(EMAIL)] });
  assert.equal((await homePage(dashOf(email))).headers.get("location"), "/dashboard/confirm-email/");
  const done = fake({ "member/me": [me({ registration_required: false })], "member/pack": [pack(null)], "member/orders": [ok({ cards: [] })], "member/notices": [ok({ notices: [] })], "member/sale-1212/state": [] });
  assert.equal((await homePage(dashOf(done))).status, 200);
});

test("a verified-registration member (no flag, or false) is not held, and an older answer without the key is read as false", async () => {
  for (const extra of [{}, { registration_required: false }]) {
    const f = fake({ "member/me": [me(extra)], "member/pack": [pack(null)], "member/orders": [ok({ cards: [] })] });
    const r = await purchasesPage(dashOf(f, PURCHASES_URL));
    assert.equal(r.status, 200);
  }
});

test("an affiliate is never held at the form", async () => {
  const f = fake({ "member/me": [me({ registration_required: true, membership_type: "affiliate", capabilities: { affiliate: true } })], "member/pack": [ok({ pack: null, registration: null })], "member/orders": [ok({ cards: [] })], "member/notices": [ok({ notices: [] })], "member/email": [] });
  const r = await homePage(dashOf(f));
  assert.notEqual(r.headers.get("location"), "/dashboard/membership-form/");
  assert.equal(r.status, 200);
  const g = fake({ "member/me": [me({ registration_required: true, membership_type: "affiliate", capabilities: { affiliate: true } })] });
  assert.equal((await membershipFormGet(dashOf(g, FORM_URL))).headers.get("location"), "/dashboard/?notice=not-allowed");
});

test("the confirm-email page and its posts send a form-required member to the form first", async () => {
  const get = fake({ "member/me": [me({ registration_required: true, email_verified: false })] });
  const g = await confirmEmailGet(dashOf(get, "http://www.santetest.com/dashboard/confirm-email/"));
  assert.equal(g.headers.get("location"), "/dashboard/membership-form/");
  const post = fake({ "member/me": [me({ registration_required: true, email_verified: false })] });
  const p = await emailPost(dashOf(post), "send", {});
  assert.equal(p.headers.get("location"), "/dashboard/membership-form/");
  assert.equal(post.calls.filter((c) => c.path.startsWith("member/email")).length, 0);
});

test("the form page: a shipped-order member sees the Santé form with no address fields, no mobile check and the card's own wording", async () => {
  const f = fake({ "member/me": [me({ registration_required: true, email_verified: false })], "member/pack": [pack()] });
  const r = await membershipFormGet(dashOf(f, FORM_URL));
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /<h1>Santé membership registration<\/h1>/);
  assert.match(body, /Add your details to finish your registration\./);
  assert.match(body, /action="\/dashboard\/membership-form\/"/);
  assert.match(body, /name="desired_username"/);
  assert.match(body, /name="dob_month"/);
  assert.doesNotMatch(body, /name="receiver_name"|name="line"|pp-addr/, "no address fields unless the backend asks");
  assert.doesNotMatch(body, /registration\/mobile/, "no mobile check");
  assert.doesNotMatch(body, /name="terms"/);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("the form page carries the address block and the terms tick only when the card asks for them", async () => {
  const reg = { ...REG, needs_address: true, address_prefill: { receiver_name: "Juan" }, terms_required: true };
  const f = fake({ "member/me": [me({ registration_required: true })], "member/pack": [pack(reg)] });
  // fetchPack (the public terms version) is not a /member route: a failed read leaves the version null, the tick still shows
  const body = await (await membershipFormGet(dashOf(f, FORM_URL))).text();
  assert.match(body, /name="receiver_name"/);
  assert.match(body, /name="terms"/);
});

test("the form page without a flag goes on (email step or Home); with no open form it says try again, never a redirect loop", async () => {
  const unverified = fake({ "member/me": [me({ email_verified: false })] });
  assert.equal((await membershipFormGet(dashOf(unverified, FORM_URL))).headers.get("location"), "/dashboard/confirm-email/");
  const verified = fake({ "member/me": [me()] });
  assert.equal((await membershipFormGet(dashOf(verified, FORM_URL))).headers.get("location"), "/dashboard/");
  const closed = fake({ "member/me": [me({ registration_required: true })], "member/pack": [pack({ ...REG, details_form: false })] });
  assert.equal((await membershipFormGet(dashOf(closed, FORM_URL))).status, 503);
});

const FORM = { dob_month: "3", dob_day: "4", dob_year: "1990", desired_username: "juandelacruz1", alternate_username: "juandelacruz2" };

test("posting the form: saved goes to the email step while unverified, else the Home; the details post carries no address for a card that asked none", async () => {
  const a = fake({ "member/me": [me({ registration_required: true, email_verified: false })], "member/registration/details": [ok({ pack: null, registration: REG })] });
  const r = await membershipFormPost(dashOf(a, FORM_URL), FORM);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/dashboard/confirm-email/");
  const sent = a.calls.find((c) => c.path === "member/registration/details")!.body;
  assert.equal(sent.desired_username, "juandelacruz1");
  assert.equal("delivery_address" in sent, false);
  const b = fake({ "member/me": [me({ registration_required: true })], "member/registration/details": [ok({ pack: null, registration: REG })] });
  assert.equal((await membershipFormPost(dashOf(b, FORM_URL), FORM)).headers.get("location"), "/dashboard/");
});

test("posting the form: a 422 re-renders the form with the messages and what was typed; a dead session signs out", async () => {
  const f = fake({
    "member/me": [me({ registration_required: true })],
    "member/registration/details": [err(422, "invalid", "Check the highlighted fields.", { desired_username: ["That username is taken."] })],
    "member/pack": [pack()],
  });
  const r = await membershipFormPost(dashOf(f, FORM_URL), FORM);
  assert.equal(r.status, 200);
  const body = await r.text();
  assert.match(body, /That username is taken\./);
  assert.match(body, /value="juandelacruz1"/);
  assert.match(body, /<h1>Santé membership registration<\/h1>/);
  const dead = fake({ "member/me": [me({ registration_required: true })], "member/registration/details": [err(401, "member_session_invalid", "Sign in again.")] });
  assert.equal((await membershipFormPost(dashOf(dead, FORM_URL), FORM)).headers.get("location"), "/");
});

test("posting the form lowercases both usernames before the details post (Santé usernames are lowercase only)", async () => {
  const a = fake({ "member/me": [me({ registration_required: true })], "member/registration/details": [ok({ pack: null, registration: REG })] });
  await membershipFormPost(dashOf(a, FORM_URL), { ...FORM, desired_username: "ESaron11", alternate_username: "EmmanuelSaron11" });
  const sent = a.calls.find((c) => c.path === "member/registration/details")!.body;
  assert.deepEqual([sent.desired_username, sent.alternate_username], ["esaron11", "emmanuelsaron11"]);
});
test("posting the form keeps a-z and 0-9 only in both usernames", async () => {
  const a = fake({ "member/me": [me({ registration_required: true })], "member/registration/details": [ok({ pack: null, registration: REG })] });
  await membershipFormPost(dashOf(a, FORM_URL), { ...FORM, desired_username: "Radfadfasf23123!!!!!", alternate_username: "E Saron.11" });
  const sent = a.calls.find((c) => c.path === "member/registration/details")!.body;
  assert.deepEqual([sent.desired_username, sent.alternate_username], ["radfadfasf23123", "esaron11"]);
});

