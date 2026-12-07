import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { type Member, canSmsMarketing, isAffiliate, memberClaimEmailSend, memberClaimEmailVerify, isMember, membershipType, memberClaimAvailable, memberClaimFinish, memberClaimRequest, memberClaimResend, memberClaimVerify } from "../src/lib/django.ts";
import { GET as claimGet, POST as claimPost } from "../src/app/dashboard/claim/route.ts";
import { GET as signInGet } from "../src/app/dashboard/sign-in/route.ts";
import { chrome, homeDocument, memberDocument } from "../src/views/sante/member.ts";
import { homeBody } from "../src/views/sante/member-home.ts";
import { accountContent } from "../src/views/sante/pack-account.ts";
import { parseAccount } from "../src/lib/pack-api.ts";
import { html } from "../src/lib/html.ts";
import { FILLED } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const BINDING = "B".repeat(43);
const TOKEN = "T".repeat(43);
const MEMBER: Member = { id: "m1", full_name: "Ana Reyes", email: "a@x.test", mobile: "+639171234567", email_verified: true, mobile_verified: true };
const DIST: Member = { ...MEMBER, membership_type: "distributor", capabilities: { sms_marketing: true } };
const NEUTRAL = "We could not match those details. Please check them and try again.";

type Handler = (body: Record<string, string>) => Response;
async function withDjango(routes: Record<string, Handler>, run: (seen: { route: string; body: Record<string, string> }[]) => Promise<void>) {
  const seen: { route: string; body: Record<string, string> }[] = [];
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "VERCEL"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("http://api.test/storefront/v1/site/")) return Response.json(FILLED);
    const route = url.replace("http://api.test/storefront/v1/member/", "").replace(/\/$/, "");
    const body = JSON.parse(String(init?.body ?? "{}"));
    seen.push({ route, body });
    return (routes[route] ?? (() => Response.json({ error: {} }, { status: 404 })))(body);
  }) as typeof fetch;
  console.error = () => {};
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "www.santetest.com=demo-store.negosyotest.com", VERCEL: "" });
  try { await run(seen); } finally {
    globalThis.fetch = before.fetch; console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}
const HOST = "www.santetest.com:3062";
const get = (p: string, cookie = "") => new Request(`http://${HOST}${p}`, { headers: { host: HOST, ...(cookie ? { cookie } : {}) } });
const post = (p: string, fields: Record<string, string>, cookie = "") => new Request(`http://${HOST}${p}`, { method: "POST", body: new URLSearchParams(fields).toString(),
  headers: { host: HOST, "content-type": "application/x-www-form-urlencoded", "sec-fetch-site": "same-origin", ...(cookie ? { cookie } : {}) } });
const unauth: Handler = () => Response.json({ error: { code: "member_session_invalid", message: "Not signed in." } }, { status: 401 });
const refusal: Handler = () => Response.json({ error: { code: "claim_refused", message: NEUTRAL, fields: {} } }, { status: 422 });
// The exact BE-1 bodies (a992a75): no offer_email on request/resend; status answers {enabled: true}.
const sent: Handler = () => Response.json({ step: "code", message: "If these details match an invited distributor, we sent a code to the mobile number." });
const on: Handler = () => Response.json({ enabled: true });

test("the member type and the SMS capability default to member and false when the backend sends neither", () => {
  assert.equal(isMember(MEMBER), true);
  assert.equal(membershipType(MEMBER), "member");
  assert.equal(canSmsMarketing(MEMBER), false);
  assert.equal(isMember(DIST), true);
  assert.equal(membershipType(DIST), "distributor");
  assert.equal(canSmsMarketing(DIST), true);
  assert.equal(membershipType({ membership_type: "weird" as never }), "member");
  assert.equal(isMember({ ...MEMBER, capabilities: "yes" }), false);
  assert.equal(isMember({ ...MEMBER, membership_type: 3 }), false);
});

test("SMS Marketing is in no menu, for a distributor or a member", () => {
  const doc = memberDocument(chrome(FILLED), { title: "T", member: "Ana", current: "home", content: html``, scripts: [] }).value;
  assert.doesNotMatch(doc, /\/dashboard\/sms\/|SMS Marketing/);
});

test("the type label shows on the Home and in Account Settings", () => {
  const input = { first_name: "Ana", orders: { state: "failed" as const }, registration: null, products: null, notices: html`` };
  assert.match(homeDocument(chrome(FILLED), "Ana", homeBody({ ...input, membership_type: "distributor" })).value, /data-membership-type="distributor">Distributor</);
  assert.match(homeBody({ ...input, membership_type: "member" }).value, />Member</);
  assert.doesNotMatch(homeBody(input).value, /data-membership-type/);
  const a = parseAccount({ mobile_masked: "09*****4567", mobile_state: "verified", email_masked: "a***@x.test", email_state: "verified", default_channel: "email", hold_banner: "" })!;
  assert.match(accountContent(a, { membershipType: "distributor" }).value, /<span class="ac-type distributor">Distributor<\/span>/);
  assert.match(accountContent({ ...a, membership_type: "member" }, { membershipType: "distributor" }).value, /<span class="ac-type member">Member<\/span>/); // the backend's own answer wins
});

test("the sign-in page shows the activate link only while the claim switch answers", async () => {
  await withDjango({ me: unauth, "claim/status": on }, async () => {
    assert.match(await (await signInGet(get("/dashboard/sign-in/"))).text(), /Existing TWC distributor\? Activate your account/);
  });
  await withDjango({ me: unauth }, async () => {
    const page = await (await signInGet(get("/dashboard/sign-in/"))).text();
    assert.doesNotMatch(page, /Activate your account/);
  });
});

test("GET claim: the first step; 404 hides the page; a signed-in member goes home", async () => {
  await withDjango({ me: unauth, "claim/status": on }, async () => {
    const r = await claimGet(get("/dashboard/claim/"));
    assert.equal(r.status, 200);
    const page = await r.text();
    assert.match(page, /name="username"/);
    assert.match(page, /name="mobile"/);
    assert.doesNotMatch(page, /<script>/); // no inline script
    assert.doesNotMatch(page, /type="checkbox"/); // no new consent box
  });
  await withDjango({ me: unauth }, async () => assert.equal((await claimGet(get("/dashboard/claim/"))).status, 404));
  await withDjango({ me: () => Response.json({ member: DIST }) }, async () => {
    const r = await claimGet(get("/dashboard/claim/", `no_member=${TOKEN}`));
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/dashboard/");
  });
});

test("POST request: username and +63 mobile go to Django with a new binding; the code step comes back", async () => {
  await withDjango({ "claim/request": sent }, async (seen) => {
    const r = await claimPost(post("/dashboard/claim/", { action: "request", username: " ana_t ", mobile: "0917 123 4567" }));
    assert.equal(r.status, 200);
    const body = seen.find((s) => s.route === "claim/request")!.body;
    assert.equal(body.username, "ana_t");
    assert.equal(body.mobile, "+639171234567");
    assert.match(body.binding, /^[A-Za-z0-9_-]{43}$/);
    const page = await r.text();
    assert.equal((page.match(/class="otp-box[ "]/g) ?? []).length, 6);
    assert.match(page, /data-pp-count="60"/);
    assert.ok(r.headers.getSetCookie().some((c) => c.startsWith(`no_member_pre=${body.binding}`)));
    assert.ok(!page.includes(body.binding));
  });
});

test("a refusal shows only the backend's neutral message and keeps what was typed; a 404 is the neutral page", async () => {
  await withDjango({ "claim/request": refusal }, async () => {
    const r = await claimPost(post("/dashboard/claim/", { action: "request", username: "nobody", mobile: "09171234567" }));
    const page = await r.text();
    assert.match(page, new RegExp(NEUTRAL));
    assert.match(page, /value="nobody"/);
    assert.ok(!r.headers.getSetCookie().some((c) => c.includes("no_member=")));
  });
  await withDjango({}, async () => assert.equal((await claimPost(post("/dashboard/claim/", { action: "request", username: "a", mobile: "b" }))).status, 404));
});

test("verify moves to the final-username step, prefilled; Continue goes to the one finish screen; finish sends the username, signs in and goes home", async () => {
  await withDjango({
    "claim/verify": () => Response.json({ ticket: "tkt_1", full_name: "Ana Reyes", email: "ana@x.test", username: "ana_twc" }),
    "claim/finish": () => Response.json({ token: TOKEN, member: DIST }),
  }, async (seen) => {
    const v = await claimPost(post("/dashboard/claim/", { action: "verify", code: "123456" }, `no_member_pre=${BINDING}`));
    const step = await v.text();
    assert.match(step, /<h1>Your Sant&eacute; User<\/h1>/);
    assert.match(step, /name="final_username" value="ana_twc"/);
    assert.match(step, /name="ticket" value="tkt_1"/);
    assert.match(step, /name="full_name" value="Ana Reyes"/); // carried to the next screen
    assert.doesNotMatch(step, /checkbox/);
    const c = await claimPost(post("/dashboard/claim/", { action: "username", ticket: "tkt_1", full_name: "Ana Reyes", email: "ana@x.test", final_username: " ana_new " }, `no_member_pre=${BINDING}`));
    const page = await c.text();
    assert.match(page, /name="full_name" value="Ana Reyes"/);
    assert.match(page, /name="email"[^>]*value="ana@x\.test"|value="ana@x\.test"[^>]*name="email"/);
    assert.match(page, /name="ticket" value="tkt_1"/);
    assert.match(page, /name="final_username" value="ana_new"/);
    assert.equal((page.match(/<input /g) ?? []).length, 6); // action, ticket, username, name, email, proof: no consent box
    assert.doesNotMatch(page, /checkbox/);
    assert.equal(seen.some((s) => s.route === "claim/finish"), false); // Continue calls nothing
    const f = await claimPost(post("/dashboard/claim/", { action: "finish", ticket: "tkt_1", full_name: " Ana R ", email: "ana@x.test", final_username: "ana_new" }, `no_member_pre=${BINDING}`));
    assert.equal(f.status, 303);
    assert.equal(f.headers.get("location"), "/dashboard/");
    const body = seen.find((s) => s.route === "claim/finish")!.body;
    assert.deepEqual([body.ticket, body.full_name, body.email, body.username, body.binding], ["tkt_1", "Ana R", "ana@x.test", "ana_new", BINDING]);
    const cookies = f.headers.getSetCookie();
    assert.ok(cookies.some((c) => c.startsWith(`no_member=${TOKEN}`) && c.includes("HttpOnly")));
    assert.ok(cookies.some((c) => c.startsWith("no_member_pre=") && /Max-Age=0|expires/i.test(c)));
  });
});

test("the username step: a blank name stays on the step; a username refusal from finish comes back under the username box, other refusals stay on finish", async () => {
  await withDjango({ "claim/finish": () => Response.json({ error: { code: "invalid_request", message: "Some values are missing or invalid.", fields: { username: ["This username is already taken."] } } }, { status: 400 }) }, async () => {
    const blank = await (await claimPost(post("/dashboard/claim/", { action: "username", ticket: "t", full_name: "A", email: "a@x.test", final_username: "  " }, `no_member_pre=${BINDING}`))).text();
    assert.match(blank, /Enter your username\./);
    assert.match(blank, /<h1>Your Sant&eacute; User<\/h1>/);
    const taken = await (await claimPost(post("/dashboard/claim/", { action: "finish", ticket: "t", full_name: "A", email: "a@x.test", final_username: "dup" }, `no_member_pre=${BINDING}`))).text();
    assert.match(taken, /<h1>Your Sant&eacute; User<\/h1>/);
    assert.match(taken, /id="final_username-msg" role="alert">This username is already taken\./);
    assert.match(taken, /name="final_username" value="dup"/);
    assert.match(taken, /name="ticket" value="t"/);
  });
});

test("verify without a binding says the code expired; a wrong code stays on the code step; finish refusal stays on finish", async () => {
  await withDjango({ "claim/verify": refusal, "claim/finish": refusal }, async () => {
    assert.match(await (await claimPost(post("/dashboard/claim/", { action: "verify", code: "123456" }))).text(), /no longer valid/);
    assert.match(await (await claimPost(post("/dashboard/claim/", { action: "verify", code: "000000" }, `no_member_pre=${BINDING}`))).text(), new RegExp(NEUTRAL));
    const f = await claimPost(post("/dashboard/claim/", { action: "finish", ticket: "t", full_name: "A", email: "bad" }, `no_member_pre=${BINDING}`));
    const page = await f.text();
    assert.match(page, new RegExp(NEUTRAL));
    assert.match(page, /name="ticket" value="t"/);
  });
});

test("a foreign-origin post is forbidden and the claim calls hit their own routes", async () => {
  const r = await claimPost(new Request(`http://${HOST}/dashboard/claim/`, { method: "POST", body: "action=request", headers: { host: HOST, "content-type": "application/x-www-form-urlencoded", "sec-fetch-site": "cross-site" } }));
  assert.equal(r.status === 403 || r.status === 404, true);
  const seenUrls: string[] = [];
  const fetchImpl = (url: string) => { seenUrls.push(url); return Promise.resolve(Response.json({ ticket: "t" })); };
  const env = { apiBase: "http://api.test", secret };
  const v = await memberClaimVerify({ host: "h", visitor_ip: "", binding: BINDING, code: "123456" }, { env, fetchImpl: fetchImpl as never });
  assert.deepEqual(v, { state: "ok", ticket: "t", full_name: "", email: "", username: "", username_step: true, email_proof_required: false });
  assert.equal(seenUrls[0], "http://api.test/storefront/v1/member/claim/verify/");
  const avail = (res: () => Response) => memberClaimAvailable({ host: "h", visitor_ip: "" }, { env, fetchImpl: (() => Promise.resolve(res())) as never });
  assert.equal(await avail(() => Response.json({ error: {} }, { status: 404 })), false);
  assert.equal(await avail(() => Response.json({ enabled: true })), true);
  assert.equal(await avail(() => Response.json({ enabled: false })), false);
  assert.equal(await avail(() => Response.json({ error: { code: "x" } }, { status: 503 })), false);
});

test("the real BE-1 bodies parse: request and resend carry no offer_email; a 422 claim_refused is the neutral refusal", async () => {
  const env = { apiBase: "http://api.test", secret };
  const real = { step: "code", message: "If these details match an invited distributor, we sent a code to the mobile number." };
  const f = (res: () => Response) => ({ env, fetchImpl: (() => Promise.resolve(res())) as never });
  const a = { host: "h", visitor_ip: "", binding: BINDING };
  assert.deepEqual(await memberClaimRequest({ ...a, username: "ana", mobile: "+639171234567" }, f(() => Response.json(real))), { state: "ok", ...real, offer_email: false });
  assert.deepEqual(await memberClaimResend(a, f(() => Response.json(real))), { state: "ok", ...real, offer_email: false });
  assert.equal((await memberClaimRequest({ ...a, username: "ana", mobile: "x" }, f(() => Response.json({ step: "code" })))).state, "failed");
  const refused = { error: { code: "claim_refused", message: NEUTRAL, fields: {} } };
  assert.deepEqual(await memberClaimFinish({ ...a, ticket: "t", full_name: "A", email: "a@x.test", username: "ana" }, f(() => Response.json(refused, { status: 422 }))), { state: "refused", status: 422, code: "claim_refused", message: NEUTRAL, fields: {} });
  const bad = { error: { code: "invalid_request", message: "Some values are missing or invalid.", fields: { username: ["Enter your username."] } } };
  assert.deepEqual(await memberClaimRequest({ ...a, username: "", mobile: "" }, f(() => Response.json(bad, { status: 400 }))), { state: "refused", status: 400, code: "invalid_request", message: "Some values are missing or invalid.", fields: { username: "Enter your username." } });
  assert.deepEqual(await memberClaimVerify({ ...a, code: "1" }, f(() => Response.json({ ticket: "t", full_name: "Ana", email: "" }))), { state: "ok", ticket: "t", full_name: "Ana", email: "", username: "", username_step: true, email_proof_required: false });
});

test("Home: a distributor without a package order sees the membership card alone; members and distributors with an order are unchanged", () => {
  const base = { first_name: "Ana", registration: null, products: null, notices: html`` };
  const none = { state: "ok" as const, cards: [] };
  const d = homeBody({ ...base, orders: none, membership_type: "distributor" }).value;
  assert.doesNotMatch(d, /id="mh-order"|No package order yet|not available right now|Member ID/);
  assert.match(d, /id="mh-member"/);
  assert.match(d, /data-membership-type="distributor">Distributor</);
  assert.match(d, /No renewal fees/);
  const m = homeBody({ ...base, orders: none, membership_type: "member" }).value;
  assert.match(m, /id="mh-order"[^]*No package order yet/);
  assert.match(m, /not available right now/);
  const card = { order_number: "SP-1", created_at: "2026-11-17T02:00:00Z", total_text: "1,488.00", total_centavos: 148800, payment_status: "verified", payment_label: "Bank transfer", chip_label: "Delivered", chip_class: "", problem: false, problem_line: "", awaiting_payment: false, under_review: false,
    steps: [1, 2, 3, 4].map((n) => ({ num: n, label: "s", state: "done", date: "2026-11-17" })), courier: "", tracking: "", note: "", shipping_label: "FREE", headline: "Pack", item_count: 1, item_lines: [{ qty: 1, name: "Membership Package" }],
    address: "x", receiver_name: "Ana", receiver_mobile: "+639171234567", membership: { label: "Registered", line: "", tone: "ok", registered: true, sante_member_id: "SF-1", act: false } };
  const w = homeBody({ ...base, orders: { state: "ok", cards: [card] } as never, membership_type: "distributor" }).value;
  assert.match(w, /id="mh-order"/);
  assert.doesNotMatch(w, /grid-template-columns/);
});

/* ---- LEGACY-AFFILIATES-AND-AFFILIATE-SHOP: the overseas claim (email proof), the kept-type line, the +CC mobile ---- */

const AFF: Member = { ...MEMBER, membership_type: "affiliate", capabilities: { affiliate: true } };

test("the claim's mobile box takes a +CC number as well as a Philippine one; no fixed +63 prefix, no phone-box script", async () => {
  await withDjango({ me: unauth, "claim/status": on }, async () => {
    const page = await (await claimGet(get("/dashboard/claim/"))).text();
    assert.doesNotMatch(page, /sc-phone-prefix|data-pp-phone|phone-box\.js/);
    assert.doesNotMatch(page, /placeholder="09XX/); // ROUND1: no placeholder in the mobile box; the helper line below stays
    assert.match(page, /Overseas: start with \+ and your country code/);
  });
  await withDjango({ "claim/request": sent }, async (seen) => {
    await claimPost(post("/dashboard/claim/", { action: "request", username: "ana", mobile: " +971 50 123 4567 " }));
    assert.equal(seen.find((x) => x.route === "claim/request")!.body.mobile, "+971501234567");
    await claimPost(post("/dashboard/claim/", { action: "request", username: "ana", mobile: "+63 917 123 4567" }));
    assert.equal(seen.filter((x) => x.route === "claim/request")[1].body.mobile, "+639171234567");
  });
});

test("an overseas verify (email_proof_required) goes to the email step; send -> code -> verified -> username -> finish, the email read-only at finish", async () => {
  await withDjango({
    "claim/verify": () => Response.json({ ticket: "tkt_9", full_name: "Joy Lim", email: "joy@x.test", username: "joy_twc", email_proof_required: true }),
    "claim/email/send": () => Response.json({ step: "email_code", message: "If this email can be used, we sent a code to it." }),
    "claim/email/verify": () => Response.json({ status: "verified" }),
    "claim/finish": () => Response.json({ token: TOKEN, member: AFF, kept_type: false }),
  }, async (seen) => {
    const cookie = `no_member_pre=${BINDING}`;
    const v = await (await claimPost(post("/dashboard/claim/", { action: "verify", code: "123456" }, cookie))).text();
    assert.match(v, /<h1>Verify your email<\/h1>/);
    assert.match(v, /name="action" value="email_send"/);
    assert.match(v, /value="joy@x\.test"/);
    assert.doesNotMatch(v, /Your final Sant/);
    const sendPage = await (await claimPost(post("/dashboard/claim/", { action: "email_send", ticket: "tkt_9", email: " joy@x.test ", full_name: "Joy Lim", final_username: "joy_twc", proof: "1" }, cookie))).text();
    const sent1 = seen.find((x) => x.route === "claim/email/send")!.body;
    assert.deepEqual([sent1.ticket, sent1.email, sent1.binding], ["tkt_9", "joy@x.test", BINDING]);
    assert.match(sendPage, /<h1>Enter the code from your email<\/h1>/);
    assert.equal((sendPage.match(/class="otp-box[ "]/g) ?? []).length, 6);
    assert.match(sendPage, /data-pp-count="60"/); // the resend countdown, as the SMS step
    assert.match(sendPage, /name="action" value="email_verify"/);
    assert.match(sendPage, /If this email can be used, we sent a code to it\./);
    const verified = await (await claimPost(post("/dashboard/claim/", { action: "email_verify", code: "654321", ticket: "tkt_9", email: "joy@x.test", full_name: "Joy Lim", final_username: "joy_twc", proof: "1" }, cookie))).text();
    assert.equal(seen.find((x) => x.route === "claim/email/verify")!.body.code, "654321");
    assert.match(verified, /<h1>Your Sant&eacute; User<\/h1>/);
    assert.match(verified, /name="proof" value="verified"/);
    const fin = await (await claimPost(post("/dashboard/claim/", { action: "username", ticket: "tkt_9", email: "joy@x.test", full_name: "Joy Lim", final_username: "joy_twc", proof: "verified" }, cookie))).text();
    assert.match(fin, /<h1>Almost done<\/h1>/);
    assert.match(fin, /<input id="email"[^>]* disabled/); // the verified email is disabled, not editable
    assert.match(fin, /<input type="hidden" name="email" value="joy@x\.test">/); // and still travels to finish
    assert.match(fin, /Your verified email is where we send your sign-in codes/);
    const done = await claimPost(post("/dashboard/claim/", { action: "finish", ticket: "tkt_9", email: "joy@x.test", full_name: "Joy Lim", final_username: "joy_twc", proof: "verified" }, cookie));
    assert.equal(done.status, 303);
    assert.equal(done.headers.get("location"), "/dashboard/");
  });
});

test("a +63 verify skips the email proof; an email refusal or a wrong email code stays on its step with the neutral words; resend and Use a different email work", async () => {
  await withDjango({ "claim/verify": () => Response.json({ ticket: "t", full_name: "A", email: "", username: "a" }) }, async () => {
    assert.match(await (await claimPost(post("/dashboard/claim/", { action: "verify", code: "123456" }, `no_member_pre=${BINDING}`))).text(), /Your Sant&eacute; User/);
  });
  await withDjango({ "claim/email/send": refusal, "claim/email/verify": () => Response.json({ error: { code: "code_invalid", message: "That code is not right.", fields: {} } }, { status: 400 }) }, async () => {
    const cookie = `no_member_pre=${BINDING}`;
    const bad = await (await claimPost(post("/dashboard/claim/", { action: "email_send", ticket: "t", email: "x@x.test", proof: "1" }, cookie))).text();
    assert.match(bad, new RegExp(NEUTRAL));
    assert.match(bad, /<h1>Verify your email<\/h1>/);
    const wrong = await (await claimPost(post("/dashboard/claim/", { action: "email_verify", code: "000000", ticket: "t", email: "x@x.test", proof: "1" }, cookie))).text();
    assert.match(wrong, /That code is not right\./);
    assert.match(wrong, /name="ticket" value="t"/);
    const back = await (await claimPost(post("/dashboard/claim/", { action: "email_change", ticket: "t", email: "x@x.test", proof: "1" }, cookie))).text();
    assert.match(back, /<h1>Verify your email<\/h1>/);
  });
  await withDjango({}, async () => assert.match(await (await claimPost(post("/dashboard/claim/", { action: "email_verify", code: "1", ticket: "t" }))).text(), /no longer valid/)); // no binding
});

test("finish with kept_type sends the person Home with the one neutral line; the client reads email/send, email/verify and kept_type", async () => {
  await withDjango({ "claim/finish": () => Response.json({ token: TOKEN, member: DIST, kept_type: true }), me: () => Response.json({ member: DIST }), "member/pack": unauth }, async () => {
    const f = await claimPost(post("/dashboard/claim/", { action: "finish", ticket: "t", full_name: "A", email: "a@x.test", final_username: "ana" }, `no_member_pre=${BINDING}`));
    assert.equal(f.headers.get("location"), "/dashboard/?claimed=kept");
  });
  const env = { apiBase: "http://api.test", secret };
  const urls: string[] = [];
  const fx = (res: () => Response) => ({ env, fetchImpl: ((u: string) => { urls.push(u); return Promise.resolve(res()); }) as never });
  const a = { host: "h", visitor_ip: "", binding: BINDING };
  assert.deepEqual(await memberClaimEmailSend({ ...a, ticket: "t", email: "e@x.test" }, fx(() => Response.json({ step: "email_code", message: "m" }))), { state: "ok", step: "email_code", message: "m", offer_email: false });
  assert.deepEqual(await memberClaimEmailVerify({ ...a, ticket: "t", code: "1" }, fx(() => Response.json({ status: "verified" }))), { state: "ok", status: "verified" });
  assert.equal((await memberClaimEmailVerify({ ...a, ticket: "t", code: "1" }, fx(() => Response.json({ status: "no" })))).state, "failed");
  assert.deepEqual(urls, ["http://api.test/storefront/v1/member/claim/email/send/", "http://api.test/storefront/v1/member/claim/email/verify/", "http://api.test/storefront/v1/member/claim/email/verify/"]);
  const fin = await memberClaimFinish({ ...a, ticket: "t", full_name: "A", email: "a@x.test", username: "a" }, fx(() => Response.json({ token: TOKEN, member: AFF, kept_type: true })));
  assert.equal(fin.state === "ok" && fin.kept_type, true);
  assert.equal(isAffiliate(AFF), true);
  assert.equal(isAffiliate(MEMBER), false);
  assert.equal(membershipType(AFF), "affiliate");
  assert.equal(isMember({ ...MEMBER, capabilities: { affiliate: "yes" } }), false);
});

test("sign-in accepts a +CC number: an overseas mobile is sent as E.164, a Philippine one as +63", async () => {
  const { contactOf } = await import("../src/lib/member.ts");
  assert.equal(contactOf("+971 50 123 4567"), "+971501234567");
  assert.equal(contactOf("+1 (415) 555-0100"), "+14155550100");
  assert.equal(contactOf("+63 917 123 4567"), "+639171234567");
  assert.equal(contactOf("0917 123 4567"), "+639171234567");
  assert.equal(contactOf("ana@x.test"), "ana@x.test");
  assert.equal(contactOf("+"), "");
});

/* ---- AFF-MORNING-ROUND1-FEEDBACK: an affiliate claim has no username step; a distributor's step is "Your Santé User" ---- */

test("the distributor's step is Your Santé User and says to enter their Santé username; the field, its validation and errors are as before", async () => {
  await withDjango({ "claim/verify": () => Response.json({ ticket: "t1", full_name: "Ana", email: "a@x.test", username: "ana_twc", username_step: true }) }, async () => {
    const page = await (await claimPost(post("/dashboard/claim/", { action: "verify", code: "123456" }, `no_member_pre=${BINDING}`))).text();
    assert.match(page, /<h1>Your Sant&eacute; User<\/h1>/);
    assert.match(page, /This is your Sant&eacute; username\. Enter your Sant&eacute; username here\./);
    assert.match(page, /id="final_username"[^>]*value="ana_twc"[^>]*required/);
    assert.doesNotMatch(page, /Your final Sant/);
    const blank = await (await claimPost(post("/dashboard/claim/", { action: "username", ticket: "t1", full_name: "Ana", email: "a@x.test", final_username: " " }, `no_member_pre=${BINDING}`))).text();
    assert.match(blank, /Enter your username\./);
  });
});

test("an affiliate (PH) verify skips the username step: straight to the finish screen, which sends no username and never shows one", async () => {
  await withDjango({
    "claim/verify": () => Response.json({ ticket: "t2", full_name: "Aida", email: "", username: "", username_step: false }),
    "claim/finish": () => Response.json({ token: TOKEN, member: AFF, kept_type: false }),
  }, async (seen) => {
    const cookie = `no_member_pre=${BINDING}`;
    const step = await (await claimPost(post("/dashboard/claim/", { action: "verify", code: "123456" }, cookie))).text();
    assert.match(step, /<h1>Almost done<\/h1>/);
    assert.doesNotMatch(step, /Sant&eacute; User|Sant\u00e9 User|final_username" value="[^"]/);
    assert.match(step, /name="ustep" value="0"/);
    const done = await claimPost(post("/dashboard/claim/", { action: "finish", ticket: "t2", full_name: "Aida", email: "aida@x.test", final_username: "", ustep: "0" }, cookie));
    assert.equal(done.status, 303);
    assert.equal(seen.find((x) => x.route === "claim/finish")!.body.username, "");
  });
});

test("an overseas affiliate: verify -> email -> code -> verified goes to finish, not the username step; a typed username is never sent", async () => {
  await withDjango({
    "claim/verify": () => Response.json({ ticket: "t3", full_name: "Joy", email: "joy@x.test", username: "", username_step: false, email_proof_required: true }),
    "claim/email/send": () => Response.json({ step: "email_code", message: "If this email can be used, we sent a code to it." }),
    "claim/email/verify": () => Response.json({ status: "verified" }),
    "claim/finish": () => Response.json({ token: TOKEN, member: AFF, kept_type: false }),
  }, async (seen) => {
    const cookie = `no_member_pre=${BINDING}`;
    const v = await (await claimPost(post("/dashboard/claim/", { action: "verify", code: "123456" }, cookie))).text();
    assert.match(v, /<h1>Verify your email<\/h1>/);
    assert.match(v, /name="ustep" value="0"/);
    const sendPage = await (await claimPost(post("/dashboard/claim/", { action: "email_send", ticket: "t3", email: "joy@x.test", full_name: "Joy", ustep: "0", proof: "1" }, cookie))).text();
    assert.match(sendPage, /name="ustep" value="0"/);
    const verified = await (await claimPost(post("/dashboard/claim/", { action: "email_verify", code: "654321", ticket: "t3", email: "joy@x.test", full_name: "Joy", ustep: "0", proof: "1" }, cookie))).text();
    assert.match(verified, /<h1>Almost done<\/h1>/);
    assert.doesNotMatch(verified, /Sant&eacute; User/);
    await claimPost(post("/dashboard/claim/", { action: "finish", ticket: "t3", email: "joy@x.test", full_name: "Joy", final_username: "typed_by_attacker", ustep: "0", proof: "verified" }, cookie));
    assert.equal(seen.find((x) => x.route === "claim/finish")!.body.username, "");
  });
});

test("an affiliate finish refused with a username field error stays on the finish screen (no username step to go back to)", async () => {
  await withDjango({ "claim/finish": () => Response.json({ error: { code: "invalid_request", message: "Some values are missing or invalid.", fields: { username: ["Taken."] } } }, { status: 400 }) }, async () => {
    const page = await (await claimPost(post("/dashboard/claim/", { action: "finish", ticket: "t", full_name: "A", email: "a@x.test", ustep: "0" }, `no_member_pre=${BINDING}`))).text();
    assert.match(page, /<h1>Almost done<\/h1>/);
  });
});
