/* The username work of ClickUp z8uq9mq7x3 (REFLINK-IS-USERNAME, USERNAME-SET-ONCE, USERNAME-FINAL-AT-ONBOARDING): the proxy allow-list for the owner's rank and username
   routes, the Account username box, the "Your final Santé username" page and the gate that sends a member there. Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { accountPage, usernamePost } from "../src/lib/account-flow.ts";
import { homePage } from "../src/lib/dashboard-flow.ts";
import { needsUsernameStep } from "../src/lib/django.ts";
import { planOf } from "../src/lib/member-owner.ts";
import { usernameGet, usernamePost as confirmPost } from "../src/lib/username-flow.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\?.*$/, "").replace(/\/$/, "");
    calls.push({ path: route, body: init.body ? JSON.parse(String(init.body)) : {} });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
const dashOf = (f: ReturnType<typeof fake>, url = "http://www.santetest.com/dashboard/"): Dash => ({
  site: SITE, now: new Date("2026-12-05T00:00:00Z"),
  call: { request: new Request(url), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
  calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
});
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code: string, message: string, fields?: Record<string, string[]>): Reply => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
const ME = (extra: Record<string, unknown> = {}) => ok({ member: { id: "m1", full_name: "Ana Reyes", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, membership_type: "distributor", ...extra } });
const NOT_LOCKED = ok({ pack: null, registration: null });
const BLANK = { full_name: "Ana Reyes", gender: "", birth_date: "", mobile_masked: "", mobile_state: "verified", email_masked: "", email_state: "verified", default_channel: "sms", hold_banner: "", referral_username: "", username_locked: false, setup: { mobile: true, email: true, agreements: true, percent: 100 }, legal: {}, address: {} };
const AGREEMENT = ok({ price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1", effective_date: "2026-11-01" }, payment_accounts: [] });
const ACCT = "http://www.santetest.com/dashboard/account/";

test("the owner proxy knows the rank and username routes and nothing near them", () => {
  const rank = planOf("POST", ["members", "distributors", "inv_1", "rank"], {}, { rank: "gold_ed" });
  assert.deepEqual([rank?.path, rank?.payload], ["members/distributors/inv_1/rank", { rank: "gold_ed" }]);
  assert.equal(planOf("POST", ["members", "distributors", "inv_1", "rank"], {}, { rank: "" })?.payload.rank, "");
  const name = planOf("POST", ["members", "mem_9", "username"], {}, { username: "ana" });
  assert.deepEqual([name?.path, name?.payload], ["members/mem_9/username", { username: "ana" }]);
  for (const [m, seg] of [["GET", ["members", "distributors", "inv_1", "rank"]], ["GET", ["members", "mem_9", "username"]], ["DELETE", ["members", "mem_9", "username"]], ["POST", ["members", "distributors", "inv_1", "rank", "x"]], ["POST", ["members", "a b", "username"]]] as const) {
    assert.equal(planOf(m, seg, {}, {}), null, `${m} ${seg.join("/")}`);
  }
});

test("needsUsernameStep: only a member whom /me holds, never the store owner", () => {
  assert.equal(needsUsernameStep({ username_step: true }), true);
  assert.equal(needsUsernameStep({ username_step: false }), false);
  assert.equal(needsUsernameStep({}), false);
  assert.equal(needsUsernameStep({ username_step: true, capabilities: { store_owner: true } }), false);
});

test("the gate: username_step sends the member to /dashboard/username/ from the Home and a gated page; the store owner and others are not held", async () => {
  const held = fake({ "member/me": [ME({ username_step: true })], "member/pack": [NOT_LOCKED], "member/orders": [ok({ cards: [] })], "member/notices": [ok({ notices: [] })] });
  const home = await homePage(dashOf(held));
  assert.equal(home.status, 303);
  assert.equal(home.headers.get("location"), "/dashboard/username/");
  const held2 = fake({ "member/me": [ME({ username_step: true })], "member/pack": [NOT_LOCKED] });
  assert.equal((await accountPage(dashOf(held2, ACCT))).headers.get("location"), "/dashboard/username/");
  const owner = fake({ "member/me": [ME({ username_step: true, capabilities: { store_owner: true } })], "member/pack": [NOT_LOCKED], "member/account": [ok(BLANK)], pack: [AGREEMENT] });
  assert.equal((await accountPage(dashOf(owner, ACCT))).status, 200);
  const free = fake({ "member/me": [ME({ username_step: false })], "member/pack": [NOT_LOCKED], "member/account": [ok(BLANK)], pack: [AGREEMENT] });
  assert.equal((await accountPage(dashOf(free, ACCT))).status, 200);
});

test("/dashboard/username/: GET shows the field prefilled from the account; POST confirms and goes home; taken shows inline; locked and not-needed go home", async () => {
  const f = fake({ "member/me": [ME({ username_step: true })], "member/account": [ok({ ...BLANK, referral_username: "ana_twc" })] });
  const r = await usernameGet(dashOf(f, "http://www.santetest.com/dashboard/username/"));
  assert.equal(r.status, 200);
  const page = await r.text();
  assert.match(page, /<h1>Your final Sant&eacute; username<\/h1>/);
  assert.match(page, /name="username" value="ana_twc"/);
  assert.match(page, /justify-content:center"><div class="sc-card">/); // the card stays centred in the signed-in main
  assert.match(page, /aria-label="Dashboard"/); // the signed-in member header ...
  assert.doesNotMatch(page, /pdn-login|pdn-cart|>Login</); // ... never the public one (no Login button, no basket)
  const go = fake({ "member/me": [ME({ username_step: true })], "member/me/username/confirm": [ok({ username: "ana_new" })] });
  const p = await confirmPost(dashOf(go), { username: " ana_new " });
  assert.equal(p.status, 303);
  assert.equal(p.headers.get("location"), "/dashboard/");
  assert.deepEqual(go.calls.find((c) => c.path === "member/me/username/confirm")!.body, { host: "demo.negosyotest.com", token: TOKEN, username: "ana_new" });
  const taken = fake({ "member/me": [ME({ username_step: true })], "member/me/username/confirm": [err(400, "invalid_request", "Some values are missing or invalid.", { username: ["This username is already taken."] })] });
  const t = await confirmPost(dashOf(taken), { username: "dup" });
  assert.equal(t.status, 400);
  const th = await t.text();
  assert.match(th, /id="username-msg" role="alert">This username is already taken\./);
  assert.match(th, /name="username" value="dup"/);
  const locked = fake({ "member/me": [ME({ username_step: true })], "member/me/username/confirm": [err(403, "username_locked", "To change your username, contact your store owner.")] });
  assert.equal((await confirmPost(dashOf(locked), { username: "x" })).headers.get("location"), "/dashboard/");
  const blank = fake({ "member/me": [ME({ username_step: true })] });
  assert.equal((await confirmPost(dashOf(blank), { username: " " })).status, 400);
  assert.equal(blank.calls.some((c) => c.path.includes("confirm")), false);
  assert.equal((await usernameGet(dashOf(fake({ "member/me": [ME()] })))).headers.get("location"), "/dashboard/");
});

test("Account settings username: blank shows a box and Save; set is read-only with the contact-your-store-owner line; the post goes to member/account/username", async () => {
  const blank = fake({ "member/me": [ME()], "member/pack": [NOT_LOCKED], "member/account": [ok(BLANK)], pack: [AGREEMENT] });
  const h = await (await accountPage(dashOf(blank, ACCT))).text();
  assert.match(h, /name="referral_username"/);
  assert.match(h, /Your referral link uses your username\./);
  const set = fake({ "member/me": [ME()], "member/pack": [NOT_LOCKED], "member/account": [ok({ ...BLANK, referral_username: "ana", username_locked: true })], pack: [AGREEMENT] });
  const s = await (await accountPage(dashOf(set, ACCT))).text();
  assert.doesNotMatch(s, /name="referral_username"/);
  assert.match(s, /<dd>ana<p class="ac-ref-help">To change your username, contact your store owner\.<\/p><\/dd>/);
  const save = fake({ "member/me": [ME()], "member/pack": [NOT_LOCKED], "member/account/username": [ok({ referral_username: "ana" })] });
  const r = await usernamePost(dashOf(save), { referral_username: " ana " });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/dashboard/account/?saved=username");
  assert.equal(save.calls.find((c) => c.path === "member/account/username")!.body.referral_username, "ana");
  const taken = fake({ "member/me": [ME(), ME()], "member/pack": [NOT_LOCKED, NOT_LOCKED], "member/account/username": [err(400, "invalid_request", "Some values are missing or invalid.", { referral_username: ["This username is already taken."] })], "member/account": [ok(BLANK)], pack: [AGREEMENT] });
  const t = await usernamePost(dashOf(taken), { referral_username: "dup" });
  assert.equal(t.status, 400);
  const th = await t.text();
  assert.match(th, /id="ac-username-msg" role="alert">This username is already taken\./);
  assert.match(th, /name="referral_username" value="dup"/);
});
