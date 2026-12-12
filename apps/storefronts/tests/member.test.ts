import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  memberMe, memberSignInRequest, memberSignInResend, memberSignInAcceptEmail, memberSignInVerify, memberSignOut,
} from "../src/lib/django.ts";
import { GET as signInGet, POST as signInPost } from "../src/app/dashboard/sign-in/route.ts";
import { contactOf } from "../src/lib/member.ts";
import { GET as homeGet } from "../src/app/dashboard/route.ts";
import { POST as signOutPost, GET as signOutGet } from "../src/app/dashboard/sign-out/route.ts";
import { assetVersions } from "../src/lib/assets.ts";
import { chrome, homeDocument, nextKey, nextTarget, signInDocument, signInModel, SECTIONS, TEXT_ME_ENABLED } from "../src/views/sante/member.ts";
import { CYRA_FACEBOOK_URL } from "../src/views/sante/member.ts";
import { FILLED, SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret };
const TOKEN = "T".repeat(43);
const BINDING = "B".repeat(43);
const MEMBER = { id: "mem_1", full_name: "Ana Reyes", email: "a@x.test", mobile: "+639171234567", email_verified: true, mobile_verified: true };

type Call = { url: string; init: RequestInit };
function fake(answer: () => Response) {
  const calls: Call[] = [];
  const logs: string[] = [];
  return { calls, logs, fetchImpl: (url: string, init: RequestInit) => { calls.push({ url, init }); return Promise.resolve(answer()); }, log: (r: string) => logs.push(r) };
}
const json = (status: number, body: unknown) => () => Response.json(body, { status });
const args = { host: "demo-store.negosyotest.com", visitor_ip: "", binding: BINDING };

/* --- the calls to Django ---------------------------------------------------------------------- */

test("each member call is one POST to its own route, with the credential and the data as JSON", async () => {
  const cases: [string, (f: ReturnType<typeof fake>) => Promise<unknown>, unknown][] = [
    ["signin/request", (f) => memberSignInRequest({ ...args, contact: "+639171234567" }, { env, fetchImpl: f.fetchImpl, log: f.log }), { step: "code", message: "m", offer_email: false }],
    ["signin/resend", (f) => memberSignInResend(args, { env, fetchImpl: f.fetchImpl, log: f.log }), { step: "code", message: "m", offer_email: false }],
    ["signin/accept-email", (f) => memberSignInAcceptEmail(args, { env, fetchImpl: f.fetchImpl, log: f.log }), { step: "code", message: "m", offer_email: false }],
    ["signin/verify", (f) => memberSignInVerify({ ...args, code: "123456" }, { env, fetchImpl: f.fetchImpl, log: f.log }), { token: TOKEN, member: MEMBER }],
    ["me", (f) => memberMe({ host: args.host, token: TOKEN }, { env, fetchImpl: f.fetchImpl, log: f.log }), { member: MEMBER }],
    ["signout", (f) => memberSignOut({ host: args.host, token: TOKEN }, { env, fetchImpl: f.fetchImpl, log: f.log }), { status: "signed_out" }],
  ];
  for (const [route, run, body] of cases) {
    const f = fake(json(200, body));
    const result = await run(f) as { state: string };
    assert.equal(result.state, "ok", route);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].url, `http://api.test/storefront/v1/member/${route}/`);
    const init = f.calls[0].init;
    assert.equal(init.method, "POST");
    assert.equal((init.headers as Record<string, string>).Authorization, `Bearer ${secret}`);
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    assert.deepEqual(f.logs, []);
  }
});

test("verify hands back the token once, and the member", async () => {
  const f = fake(json(200, { token: TOKEN, member: MEMBER }));
  const r = await memberSignInVerify({ ...args, code: "123456" }, { env, fetchImpl: f.fetchImpl, log: f.log });
  assert.deepEqual(r, { state: "ok", token: TOKEN, member: MEMBER });
});

test("a refusal keeps Django's code, message and the first message of each field", async () => {
  const f = fake(json(400, { error: { code: "wrong_code", message: "That code did not work. Please try again.", fields: { code: ["That code did not work. Please try again."] } } }));
  const r = await memberSignInVerify({ ...args, code: "000000" }, { env, fetchImpl: f.fetchImpl, log: f.log });
  assert.deepEqual(r, { state: "refused", status: 400, code: "wrong_code", message: "That code did not work. Please try again.", fields: { code: "That code did not work. Please try again." } });
  assert.equal((await memberMe({ host: "h", token: "" }, { env, fetchImpl: fake(json(401, { error: { code: "member_session_invalid", message: "Not signed in." } })).fetchImpl })).state, "refused");
});

test("404 is unavailable; a bad shape, a 500, a missing secret and a network error all fail closed and say why", async () => {
  assert.deepEqual(await memberMe({ host: "h", token: TOKEN }, { env, fetchImpl: fake(json(404, { error: {} })).fetchImpl }), { state: "unavailable" });
  const shapes: [() => Response, string][] = [
    [json(200, { member: { id: 1 } }), "the API answer had the wrong shape"],
    [json(500, { error: {} }), "the API answered 500"],
    [() => new Response("<html>", { status: 200 }), "the API answered 200 without JSON"],
  ];
  for (const [answer, reason] of shapes) {
    const f = fake(answer);
    assert.deepEqual(await memberMe({ host: "h", token: TOKEN }, { env, fetchImpl: f.fetchImpl, log: f.log }), { state: "failed" });
    assert.deepEqual(f.logs, [reason]);
  }
  const f = fake(json(200, {}));
  assert.deepEqual(await memberMe({ host: "h", token: TOKEN }, { env: { apiBase: "x", secret: "short" }, fetchImpl: f.fetchImpl, log: f.log }), { state: "failed" });
  assert.equal(f.calls.length, 0);
  const lost = { fetchImpl: () => Promise.reject(new Error("down")), log: (r: string) => f.logs.push(r) };
  assert.deepEqual(await memberMe({ host: "h", token: TOKEN }, { env, ...lost }), { state: "failed" });
  assert.ok(f.logs.some((l) => l === "the API could not be reached"));
  assert.ok(f.logs.every((l) => !l.includes(secret) && !l.includes(TOKEN)));
});

/* --- the routes ------------------------------------------------------------------------------- */

type Route = { member: () => Response; signin: (body: URLSearchParams) => Response };
async function withDjango(
  routes: Record<string, () => Response>,
  run: (seen: Call[]) => Promise<void>,
): Promise<void> {
  const seen: Call[] = [];
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "VERCEL"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    seen.push({ url, init: init ?? {} });
    if (url.startsWith("http://api.test/storefront/v1/site/")) return Response.json(FILLED);
    const route = url.replace("http://api.test/storefront/v1/member/", "").replace(/\/$/, "");
    return (routes[route] ?? json(404, { error: {} }))();
  }) as typeof fetch;
  console.error = () => {};
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "www.santetest.com=demo-store.negosyotest.com", VERCEL: "" });
  try { await run(seen); } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}
void (null as unknown as Route);

const HOST = "www.santetest.com:3062";
const get = (p: string, cookie = "") => new Request(`http://${HOST}${p}`, { headers: { host: HOST, ...(cookie ? { cookie } : {}) } });
function post(p: string, fields: Record<string, string>, extra: Record<string, string> = {}, cookie = ""): Request {
  return new Request(`http://${HOST}${p}`, { method: "POST", body: new URLSearchParams(fields).toString(),
    headers: { host: HOST, "content-type": "application/x-www-form-urlencoded", "sec-fetch-site": "same-origin", ...(cookie ? { cookie } : {}), ...extra } });
}
const answer = { step: "code", message: "If this matches a member of this store, we sent a code.", offer_email: false };
const unauth = json(401, { error: { code: "member_session_invalid", message: "Not signed in." } });
const setCookies = (r: Response) => r.headers.getSetCookie();

test("GET sign-in: a signed-out visitor gets the number box, no-store, no script of its own, and any old binding is cleared", async () => {
  await withDjango({ me: unauth }, async (seen) => {
    const r = await signInGet(get("/dashboard/sign-in/", `no_member_pre=${BINDING}`));
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const page = await r.text();
    assert.match(page, /<h1>Member Login<\/h1>/);
    assert.doesNotMatch(page, /members only/i);
    assert.match(page, /Enter the mobile number you registered with/);
    assert.match(page, /name="action" value="request"/);
    assert.ok(setCookies(r).some((c) => c.startsWith("no_member_pre=; ") && c.includes("Max-Age=0")));
    assert.equal(seen.filter((s) => s.url.endsWith("/me/")).length, 1);
  });
});

test("GET sign-in?next=orders: no longer a Track Your Orders page, the plain Member Login", async () => {
  await withDjango({ me: unauth }, async () => {
    const page = await (await signInGet(get("/dashboard/sign-in/?next=orders"))).text();
    assert.match(page, /<h1>Member Login<\/h1>/);
    assert.doesNotMatch(page, /value="orders"|Track Your Orders/);
  });
});

test("GET sign-in: a signed-in member goes to the dashboard; members switched off is the neutral 404", async () => {
  await withDjango({ me: json(200, { member: MEMBER }) }, async () => {
    const r = await signInGet(get("/dashboard/sign-in/", `no_member=${TOKEN}`));
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/dashboard/");
  });
  await withDjango({}, async () => {
    const r = await signInGet(get("/dashboard/sign-in/"));
    assert.equal(r.status, 404);
    assert.doesNotMatch(await r.text(), /Member Login/);
  });
});

test("POST request: +63 number goes to Django with a new binding; the code step and its cookie come back", async () => {
  await withDjango({ "signin/request": json(200, answer) }, async (seen) => {
    const r = await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567" }));
    assert.equal(r.status, 200);
    const body = JSON.parse(seen.find((s) => s.url.endsWith("signin/request/"))!.init.body as string);
    assert.equal(body.contact, "+639171234567");
    assert.equal(body.host, "demo-store.negosyotest.com");
    assert.match(body.binding, /^[A-Za-z0-9_-]{43}$/);
    const page = await r.text();
    assert.doesNotMatch(page, /Enter your OTP/); // the old title above "Check your phone" is gone
    assert.match(page, />Check your phone<\/h2>/);
    assert.match(page, /Your code was sent by text to the number you typed\./);
    assert.match(page, /No text\? Wait a minute, or tap Resend by SMS\./);
    assert.doesNotMatch(page, /If this matches a member/);
    assert.equal((page.match(/class="otp-box[ "]/g) ?? []).length, 6);
    const cookie = setCookies(r).find((c) => c.startsWith("no_member_pre="))!;
    assert.ok(cookie.includes(`no_member_pre=${body.binding}`));
    assert.ok(cookie.includes("Max-Age=600") && cookie.includes("HttpOnly") && cookie.includes("SameSite=Lax"));
    assert.ok(!page.includes(body.binding), "the binding never reaches the page");
  });
});

test("POST request with a typed email: the page says where the code went, masked; a typed mobile gets the rule and no address", async () => {
  await withDjango({ "signin/request": json(200, answer), "signin/resend": json(200, answer) }, async () => {
    const r = await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "ben.d@example.test" }));
    const page = await r.text();
    assert.match(page, EMAIL_HEAD);
    assert.match(page, MASKED_BODY);
    assert.doesNotMatch(page, /ben\.d@/);
    assert.doesNotMatch(page, /Check your phone|No text\? Wait a minute|If this matches a member/);
    assert.match(page, /name="sent_to" value="b\*\*\*@example\.test"/); // carried so resend and a wrong code keep saying where
    const again = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_to: "b***@example.test" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.match(again, MASKED_BODY);
    const forged = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_to: "<script>x</script>" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.doesNotMatch(forged, /<script>x|Your code was sent to <strong>/);
    assert.match(forged, />Check your phone<\/h2>/);
  });
  await withDjango({ "signin/request": json(200, answer) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567" }))).text();
    assert.match(page, />Check your phone<\/h2>/);
    assert.match(page, /Your code was sent by text to the number you typed\./);
    assert.match(page, /No text\? Wait a minute, or tap Resend by SMS\./);
    const card = page.slice(page.indexOf('<div class="sc-card">'), page.indexOf('</main>') > 0 ? page.indexOf('</main>') : undefined);
    assert.doesNotMatch(card, /We emailed a code|Your code was sent to <strong>|@|If this matches a member|sent_to/);
  });
  await withDjango({ "signin/request": json(200, { ...answer, offer_email: true }) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "ben.d@example.test" }))).text();
    assert.match(page, /Email me a code/);
  });
});

const EMAIL_HEAD = />Check your email<\/h2>/;
const EMAIL_BODY = /Your code was sent to the email on file for this number\./;
const MASKED_BODY = /Your code was sent to <strong>b\*\*\*@example\.test<\/strong>\./;
const EMAIL_FOOT = /No email\? Check Spam, or tap Send a new code\./;
const cardOf = (page: string) => page.slice(page.indexOf('<div class="sc-card">'));
const BIND = `no_member_pre=${BINDING}`;

test("sign-in code wording follows the channel: email fallback for a typed mobile says email, never phone, never an address; resend goes back to the phone wording or the offer", async () => {
  // request (mobile) -> offer_email -> email -> code screen shows the email wording; then resend goes back to the phone wording
  await withDjango({ "signin/request": json(200, { ...answer, offer_email: true }), "signin/accept-email": json(200, answer), "signin/resend": json(200, answer) }, async () => {
    const offer = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567" }))).text();
    assert.match(offer, /Email me a code/);
    const emailed = await (await signInPost(post("/dashboard/sign-in/", { action: "email" }, {}, BIND))).text();
    assert.match(emailed, EMAIL_HEAD);
    assert.match(emailed, EMAIL_BODY);
    assert.match(emailed, EMAIL_FOOT);
    assert.doesNotMatch(emailed, /Check your phone|sent by text|No text\?|We emailed a code to|\*\*\*@|Your code was sent to <strong>/);
    assert.match(emailed, /name="sent_via" value="email"/);
    // resend asks Django to try the typed number again (SMS first), so it shows the phone wording, never a stale email claim
    const again = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_via: "email" }, {}, BIND))).text();
    assert.match(again, />Check your phone<\/h2>/);
    assert.doesNotMatch(again, /Check your email|name="sent_via"/);
    // and when the retried SMS fails again, resend shows the email offer, not the email wording
    await withDjango({ "signin/resend": json(200, { ...answer, offer_email: true }) }, async () => {
      const offered = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_via: "email" }, {}, BIND))).text();
      assert.match(offered, /Email me a code/);
      assert.doesNotMatch(offered, /Check your email/);
    });
    // a wrong code keeps the channel in the form it posts next
    const wrong = json(400, { error: { code: "wrong_code", message: "That code did not work. Please try again.", fields: { code: ["That code did not work. Please try again."] } } });
    await withDjango({ "signin/verify": wrong }, async () => {
      const page = await (await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "1", sent_via: "email" }, {}, BIND))).text();
      assert.match(page, /name="sent_via" value="email"/);
    });
  });
});

test("sign-in code wording: a forged or stale channel gives the phone wording (the Text me instead action is off, TEXT_ME_ENABLED, and clears the channel in route code); a typed email keeps its masked address", async () => {
  await withDjango({ "signin/resend": json(200, answer), "signin/request": json(200, answer) }, async () => {
    for (const forged of ["<script>x</script>", "EMAIL", "email ", "phone", "text"]) {
      const page = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_via: forged }, {}, BIND))).text();
      assert.match(page, />Check your phone<\/h2>/);
      assert.doesNotMatch(page, /<script>x|Check your email|name="sent_via"/);
    }
    // a typed email: the masked address, no channel wording
    const typed = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "ben.d@example.test" }))).text();
    assert.match(typed, MASKED_BODY);
    assert.match(typed, EMAIL_HEAD);
    assert.match(typed, EMAIL_FOOT);
    assert.doesNotMatch(cardOf(typed), /Check your phone|name="sent_via"/);
    // a fresh typed mobile never inherits an old channel
    const mobile = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567", sent_via: "email" }))).text();
    assert.match(mobile, />Check your phone<\/h2>/);
  });
});

test("maskEmail hides all but the first letter, and gives nothing for a non-address", async () => {
  const { maskEmail } = await import("../src/lib/member.ts");
  assert.equal(maskEmail(" Ben.D@Example.test "), "B***@Example.test");
  assert.equal(maskEmail("917 123 4567"), "");
  assert.equal(maskEmail("@x.com"), "");
  assert.equal(maskEmail("a@"), "");
});

test("POST request: a number Django refuses shows its message under the field, and keeps the number step", async () => {
  const refused = json(400, { error: { code: "invalid_request", message: "x", fields: { contact: ["Enter a valid Philippine mobile number."] } } });
  await withDjango({ "signin/request": refused }, async () => {
    const r = await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "123" }));
    assert.equal(r.status, 200);
    const page = await r.text();
    assert.match(page, /<h1>Member Login<\/h1>/);
    assert.match(page, /<p class="err" id="contact-msg" role="alert">Enter a valid Philippine mobile number\.<\/p>/);
    assert.match(page, /autofocus aria-invalid="true" aria-describedby="contact-msg"/);
  });
});

test("POST request: too many attempts answers 429 with Django's words", async () => {
  await withDjango({ "signin/request": json(429, { error: { code: "rate_limited", message: "Too many attempts. Please wait and try again." } }) }, async () => {
    const r = await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567" }));
    assert.equal(r.status, 429);
    assert.match(await r.text(), /<div class="note bad" role="alert">Too many attempts\. Please wait and try again\.<\/div>/);
  });
});

test("POST verify: a good code sets the session cookie (30 days), clears the binding, and goes to the dashboard", async () => {
  await withDjango({ "signin/verify": json(200, { token: TOKEN, member: MEMBER }) }, async (seen) => {
    const r = await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "123456" }, {}, `no_member_pre=${BINDING}`));
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/dashboard/");
    const cookies = setCookies(r);
    assert.ok(cookies.includes(`no_member=${TOKEN}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Lax`));
    assert.ok(cookies.some((c) => c.startsWith("no_member_pre=;")));
    const body = JSON.parse(seen.find((s) => s.url.endsWith("signin/verify/"))!.init.body as string);
    assert.deepEqual(body, { host: "demo-store.negosyotest.com", visitor_ip: "", binding: BINDING, code: "123456" });
  });
});

test("POST verify: the date of birth is offered on the code step, sent only when all three are picked, and kept after a wrong code", async () => {
  const wrong = json(400, { error: { code: "wrong_code", message: "That code did not work. Please try again.", fields: { code: ["That code did not work. Please try again."] } } });
  await withDjango({ "signin/verify": wrong }, async (seen) => {
    const bodyOf = () => JSON.parse(seen.filter((x) => x.url.endsWith("signin/verify/")).pop()!.init.body as string);
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "1", dob_month: "2", dob_day: "29", dob_year: "1990" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.match(page, /First time signing in\? Enter your date of birth\./);
    assert.match(page, /name="dob_month"/);
    assert.equal(bodyOf().birth_date, undefined, "29 February 1990 is not a date");
    const kept = await (await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "1", dob_month: "3", dob_day: "9", dob_year: "1990" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.equal(bodyOf().birth_date, "1990-03-09");
    assert.match(kept, /<option value="3" selected>/);
    assert.match(kept, /<option value="9" selected>/);
    assert.match(kept, /<option value="1990" selected>/);
    await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "1", dob_month: "3", dob_day: "", dob_year: "1990" }, {}, `no_member_pre=${BINDING}`));
    assert.equal(bodyOf().birth_date, undefined, "a partial date is never sent");
    await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "1" }, {}, `no_member_pre=${BINDING}`));
    assert.equal(bodyOf().birth_date, undefined);
  });
});

test("POST verify with next=orders: lands on the Home", async () => {
  await withDjango({ "signin/verify": json(200, { token: TOKEN, member: MEMBER }) }, async () => {
    const r = await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "123456", next: "orders" }, {}, `no_member_pre=${BINDING}`));
    assert.equal(r.headers.get("location"), "/dashboard/");
  });
});

test("POST verify: a wrong code shows the error under the boxes; an expired one offers a new code", async () => {
  const wrong = json(400, { error: { code: "wrong_code", message: "That code did not work. Please try again.", fields: { code: ["That code did not work. Please try again."] } } });
  await withDjango({ "signin/verify": wrong }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "1" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.match(page, /<p class="pp-mb-error" role="alert">That code did not work\. Please try again\.<\/p>/);
    assert.match(page, /otp-box is-invalid/);
  });
  const expired = json(400, { error: { code: "code_expired", message: "This code has expired. Request a new one.", fields: { code: ["This code has expired. Request a new one."] } } });
  await withDjango({ "signin/verify": expired }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "1" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.match(page, /This code is no longer valid\. Ask for a new code\./);
    assert.match(page, /name="action" value="resend">Send a new code</);
  });
});

test("POST verify without a binding cookie is an expired code, and Django is not asked", async () => {
  await withDjango({}, async (seen) => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "123456" }))).text();
    assert.match(page, /This code is no longer valid\./);
    assert.equal(seen.filter((s) => s.url.includes("/member/")).length, 0);
  });
});

test("POST email and resend go to their own routes with the binding from the cookie", async () => {
  await withDjango({ "signin/accept-email": json(200, answer), "signin/resend": json(200, answer) }, async (seen) => {
    const e = await signInPost(post("/dashboard/sign-in/", { action: "email" }, {}, `no_member_pre=${BINDING}`));
    const page = await e.text();
    assert.match(page, /Send a new code<b data-pp-count-label> \(60s\)<\/b>/);
    assert.doesNotMatch(page, /Email me the code|Text me the code/);
    assert.match(page, /disabled data-pp-count="60"/);
    await signInPost(post("/dashboard/sign-in/", { action: "resend" }, {}, `no_member_pre=${BINDING}`));
    const bodies = seen.filter((s) => s.url.includes("/member/")).map((s) => JSON.parse(s.init.body as string).binding);
    assert.deepEqual(bodies, [BINDING, BINDING]);
  });
});

test("POST restart goes back to the number box and clears the binding", async () => {
  await withDjango({}, async () => {
    const r = await signInPost(post("/dashboard/sign-in/", { action: "restart" }, {}, `no_member_pre=${BINDING}`));
    assert.match(await r.text(), /<h1>Member Login<\/h1>/);
    assert.ok(setCookies(r).some((c) => c.startsWith("no_member_pre=;")));
  });
});

test("POST from another site, or with no origin signal, is refused before anything is read", async () => {
  await withDjango({}, async (seen) => {
    for (const headers of [{ "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "", origin: "http://evil.test" }] as Record<string, string>[]) {
      const req = post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567" }, headers);
      if (!headers["sec-fetch-site"]) req.headers.delete("sec-fetch-site");
      assert.equal((await signInPost(req)).status, 403);
    }
    const bare = post("/dashboard/sign-in/", { action: "request" });
    bare.headers.delete("sec-fetch-site");
    assert.equal((await signInPost(bare)).status, 403);
    assert.equal(seen.filter((s) => s.url.includes("/member/")).length, 0);
  });
});

test("the text action is a 404 while the Text me button is off", async () => {
  assert.equal(TEXT_ME_ENABLED, false);
  await withDjango({}, async () => {
    assert.equal((await signInPost(post("/dashboard/sign-in/", { action: "text" }, {}, `no_member_pre=${BINDING}`))).status, 404);
    assert.equal((await signInPost(post("/dashboard/sign-in/", { action: "nope" }))).status, 404);
  });
});

test("an unknown host gets the neutral 404 on every member route", async () => {
  await withDjango({}, async () => {
    const orig = globalThis.fetch;
    globalThis.fetch = (async () => Response.json({ error: {} }, { status: 404 })) as typeof fetch;
    try {
      assert.equal((await signInGet(get("/dashboard/sign-in/"))).status, 404);
      assert.equal((await homeGet(get("/dashboard/"))).status, 404);
      assert.equal((await signOutPost(post("/dashboard/sign-out/", {}))).status, 404);
    } finally { globalThis.fetch = orig; }
  });
});

test("dashboard home: signed in shows the hero with the member's name; no cookie and a dead session go to the store home", async () => {
  await withDjango({ me: json(200, { member: MEMBER }), pack: json(200, { pack: null, registration: null }) }, async () => {
    const r = await homeGet(get("/dashboard/", `no_member=${TOKEN}`));
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const page = await r.text();
    assert.match(page, /<h1>Welcome, Ana<\/h1>/);
    assert.doesNotMatch(page, /Signed in as/);
    assert.match(page, /<form method="post" action="\/dashboard\/sign-out\/" class="pdn-dd-out">/);
    assert.match(page, /href="\/dashboard\/purchases\/"/);
    assert.doesNotMatch(page, /Commission|acct-kpi|My Orders|\/dashboard\/orders\//);
  });
  await withDjango({ me: unauth }, async (seen) => {
    const none = await homeGet(get("/dashboard/"));
    assert.equal(none.status, 303);
    assert.equal(none.headers.get("location"), "/");
    assert.equal(seen.filter((s) => s.url.includes("/member/")).length, 0);
    const dead = await homeGet(get("/dashboard/", `no_member=${TOKEN}`));
    assert.equal(dead.headers.get("location"), "/");
    assert.ok(setCookies(dead).some((c) => c.startsWith("no_member=;")));
  });
});

test("sign-out: POST only; Django is told, both cookies go, and the visitor lands on the store home", async () => {
  await withDjango({ signout: json(200, { status: "signed_out" }) }, async (seen) => {
    const r = await signOutPost(post("/dashboard/sign-out/", {}, {}, `no_member=${TOKEN}; no_member_pre=${BINDING}`));
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/");
    const cookies = setCookies(r);
    assert.ok(cookies.some((c) => c.startsWith("no_member=;")) && cookies.some((c) => c.startsWith("no_member_pre=;")));
    assert.equal(JSON.parse(seen.find((s) => s.url.endsWith("signout/"))!.init.body as string).token, TOKEN);
    assert.equal((await signOutGet()).status, 404);
    const forged = post("/dashboard/sign-out/", {}, { "sec-fetch-site": "cross-site" }, `no_member=${TOKEN}`);
    assert.equal((await signOutPost(forged)).status, 403);
  });
});

/* --- the pages -------------------------------------------------------------------------------- */

test("no member page carries an inline script, and every script and style it names is a listed asset", () => {
  const v = chrome(FILLED);
  const pages = [
    signInDocument(v, signInModel()).value,
    signInDocument(v, signInModel({ step: "code", message: "m", sms_in: 60 })).value,
    homeDocument(v, "Ana Reyes").value,
  ];
  const listed = new Set(Object.keys(assetVersions()));
  for (const page of pages) {
    for (const m of page.matchAll(/<script\b([^>]*)>/g)) assert.match(m[1], /\bsrc="\/assets\/sante\/js\/[^"]+\?v=[0-9a-f]{8}"/);
    assert.doesNotMatch(page, /<script(?![^>]*\bsrc=)[^>]*>/, "a script without a file");
    assert.doesNotMatch(page, /\son[a-z]+=/i, "an inline handler");
    for (const m of page.matchAll(/\/assets\/sante\/([^"?]+)\?v=/g)) assert.ok(listed.has(m[1]), m[1]);
  }
});

test("the shell links the TWCinc stylesheets and scripts by their approved files", () => {
  const signedOut = signInDocument(chrome(SITE), signInModel()).value;
  for (const f of ["css/pack-landing.min.css", "css/pack-footer.min.css", "css/pack-registration.css", "css/pack-dashboard-shell.css", "css/pack-dashboard.css", "css/pack-focus.css",
    "js/pack-otp.js", "js/pack-busy.js", "js/pack-code-timer.js", "js/pack-nav-toggle.js"]) {
    assert.ok(signedOut.includes(`/assets/sante/${f}?v=`), f);
  }
  assert.doesNotMatch(signedOut, /pack-basket/);
});

test("the sign-in page keeps TWCinc's wording and its hooks", () => {
  const v = chrome(SITE);
  const code = signInDocument(v, signInModel({ step: "code", message: "If this matches a member of this store, we sent a code." })).value;
  for (const text of ["Didn&rsquo;t receive the OTP?", "Resend by SMS", "&larr; Use a different number", "Log in to My Account",
    'data-pp-otp', 'autocomplete="one-time-code"', 'aria-label="Digit 6 of 6"']) assert.ok(code.includes(text), text);
  assert.doesNotMatch(code, /Text me the code/);
  const offer = signInDocument(v, signInModel({ step: "code", offer_email: true })).value;
  assert.match(offer, /We can email your code\./);
  assert.doesNotMatch(offer, /Text messages|text you|Text me/i);
  assert.match(offer, />Email me a code</);
  const paused = signInDocument(v, signInModel({ error_code: "sms_paused", error_message: "Please try again shortly.", hint: "If you have verified your email, you can sign in with it instead." })).value;
  assert.match(paused, /<b>Please try again shortly\.<\/b><br>If you have verified your email/);
  const contact = signInDocument(v, signInModel()).value;
  for (const text of ["Mobile number", "9XX XXX XXXX", "Send Verification Code", "We&rsquo;ll send a one-time code to it"]) assert.ok(contact.includes(text), text);
  assert.ok(!/you@example\.com|Email or mobile number/.test(contact), "mobile only: no email wording");
  assert.match(contact, /<input id="contact"[^>]*type="tel"[^>]*name="contact"/);
});

test("the menu shows only the built sections, and the footer follows TWCinc's pack footer", () => {
  assert.deepEqual(SECTIONS.filter((s) => s.built && s.menu).map((s) => s.label), ["Home", "Products", "Partnership"]);
  assert.equal(SECTIONS.some((s) => s.key === "orders"), false); // the Santé app's order page is gone
  assert.equal(SECTIONS.find((s) => s.key === "partnership")?.built, true); // Partner HQ landed (z8uq9mn1wm, 2026-12-01)
  assert.deepEqual(SECTIONS.filter((s) => s.built && s.earn).map((s) => s.label), ["Academy", "Media Library", "Affiliate Hub"]);
  assert.equal(nextTarget("account"), "/dashboard/account/");
  assert.equal(nextKey("orders"), ""); // the Track Your Orders sign-in path is gone
  assert.equal(nextKey("javascript:x"), "");
  assert.equal(nextKey("__proto__"), "");
  assert.equal(nextTarget("orders"), "/dashboard/");
  const v = chrome({ ...FILLED, business: { ...FILLED.business, contact_mobile: "+639171234567" } });
  // The signed-out sign-in page keeps TWCinc's pack footer; the signed-in member pages have the light compact footer (corrections 2).
  const out = signInDocument(v, signInModel()).value;
  assert.match(out, /<footer class="footer">/);
  assert.match(out, /Registered business<\/span>Nena Santos Trading/);
  assert.match(out, /href="mailto:hello@demo-store\.example\.test"/);
  assert.match(out, /\+63 917 123 4567<\/a>/);
  assert.match(out, /Products are for general wellness support only\./);
  const page = homeDocument(v, "Ana").value;
  assert.doesNotMatch(page, /footer-reg-contact|footer-legal-row/); // not the signed-out pack footer: the desktop footer is the storefront's business-details block (corrections 3)
  assert.doesNotMatch(page, /class="mfoot"|data-mfoot>/); // corrections 4: no phone/tablet footer
  assert.match(page, /Products are for general wellness support only\. Not intended to diagnose, treat, cure, or prevent any disease\. Results may vary\./);
});

test("the number typed is read as pack-phone.js reads it", () => {
  assert.equal(contactOf("917 123 4567"), "+639171234567");
  assert.equal(contactOf("0917 123 4567"), "+639171234567");
  assert.equal(contactOf("+63 917 123 4567"), "+639171234567");
  assert.equal(contactOf("639171234567"), "+639171234567");
  assert.equal(contactOf(""), "");
  assert.equal(contactOf("ana@example.test"), "ana@example.test");
});

test("the copied TWCinc files are byte for byte the originals", () => {
  const twc = "/Users/edgeronilla/Dev/twcinc/app/negosyoonline_sante_pack/static/sante_pack";
  const here = path.join(import.meta.dirname, "..", "public", "assets", "sante");
  for (const f of Object.keys(assetVersions()).filter((n) => /pack-(landing|footer|registration|dashboard|phone|otp|busy|code-timer)/.test(n))) {
    let original: Buffer;
    try { original = readFileSync(path.join(twc, f)); } catch { continue; } // the TWCinc checkout is on Coach Ed's machine only
    assert.ok(readFileSync(path.join(here, f)).equals(original), f);
  }
});

test("the focus rule: light blue on inputs, never gold, no ring on headings, loaded after the TWCinc sheets", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-focus.css"), "utf8");
  assert.match(css, /border-color: #6C8CFF; box-shadow: 0 0 0 1px #6C8CFF/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /gold|#(?:d4af37|c9a|ffd7|f5b|e6b)/i);
  const page = signInDocument(chrome(SITE), signInModel()).value;
  assert.ok(page.indexOf("pack-focus.css") > page.indexOf("pack-dashboard.css"));
});

test("isSignedIn: true only for a live session; a missing cookie, a 401 and a failure read as signed out", async () => {
  const { isSignedIn } = await import("../src/lib/member.ts");
  const env = { apiBase: "http://api.test", secret: "s".repeat(40) } as never;
  const req = (cookie?: string) => new Request("http://www.santetest.com/", { headers: cookie ? { cookie, host: "www.santetest.com" } : { host: "www.santetest.com" } });
  const member = { id: "m1", full_name: "Ben", email: "", mobile: "", email_verified: true, mobile_verified: true };
  const ok = (async () => new Response(JSON.stringify({ member }), { status: 200, headers: { "content-type": "application/json" } })) as never;
  const denied = (async () => new Response(JSON.stringify({ detail: "no" }), { status: 401, headers: { "content-type": "application/json" } })) as never;
  const boom = (async () => { throw new Error("down"); }) as never;
  assert.equal(await isSignedIn(req(), { env, fetchImpl: ok }), false);
  assert.equal(await isSignedIn(req("no_member=tokentokentokentoken"), { env, fetchImpl: ok }), true);
  assert.equal(await isSignedIn(req("no_member=tokentokentokentoken"), { env, fetchImpl: denied }), false);
  assert.equal(await isSignedIn(req("no_member=tokentokentokentoken"), { env, fetchImpl: boom }), false);
});

test("/business-seal/: the badge image comes through this host; no badge, a non-image or a bad host is the neutral 404", async () => {
  const { GET } = await import("../src/app/business-seal/route.ts");
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "VERCEL"];
  const before = { fetch: globalThis.fetch, env: names.map((n) => process.env[n]) };
  let sealAnswer: () => Response = () => new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { "content-type": "image/png" } });
  const urls: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input); urls.push(url);
    if (url.startsWith("http://api.test/storefront/v1/site/")) return Response.json(FILLED);
    return sealAnswer();
  }) as typeof fetch;
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "www.santetest.com=demo-store.negosyotest.com", VERCEL: "" });
  try {
    const r = await GET(get("/business-seal/"));
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "image/png");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal((await r.arrayBuffer()).byteLength, 4);
    assert.ok(urls.some((u) => u.startsWith("http://api.test/storefront/v1/seal/?host=demo-store.negosyotest.com")));
    sealAnswer = () => new Response("nope", { status: 404 });
    assert.equal((await GET(get("/business-seal/"))).status, 404);
    sealAnswer = () => new Response("<svg/>", { status: 200, headers: { "content-type": "image/svg+xml" } });
    assert.equal((await GET(get("/business-seal/"))).status, 404);
  } finally {
    globalThis.fetch = before.fetch;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
});

test("sign-in lead: neither the member nor the Track Order lead promises a text", () => {
  const v = chrome(SITE);
  for (const next of ["", "orders"]) {
    const page = signInDocument(v, signInModel({ next })).value;
    const lead = /<p class="sc-lead">([\s\S]*?)<\/p>/.exec(page)?.[1] ?? "";
    assert.ok(lead.length > 0, `lead found for next=${next || "member"}`);
    assert.match(lead, /one-time code|one quick code/);
    assert.doesNotMatch(lead, /text/i);
    assert.doesNotMatch(lead, /\(or /);
  }
});

/* --- LEGACY-CLAIM-VIA-SIGNIN (z8uq9mrr6p) ---------------------------------------------------- */

const reqAnswer = (next: string, message: string) => json(200, { step: "contact", message, offer_email: false, next });
const NOT_FOUND = "This email address is not found in our system.";
const CLAIMED = "This account has already been activated. Sign in with the mobile number or email on that account, or contact the store.";
const NO_EMAIL = "We can't send a code to an overseas number without an email address on file. Please message our page Cyra with your email address so we can add it.";
const bodyOf = (seen: { url: string; init: RequestInit }[], route: string) => JSON.parse(seen.find((s) => s.url.endsWith(`${route}/`))!.init.body as string);

test("an answer without next is today's code step; next=not_found and next=claimed show the message under the box, keep the typed value, set no code step", async () => {
  await withDjango({ "signin/request": json(200, answer) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567" }))).text();
    assert.equal((page.match(/class="otp-box[ "]/g) ?? []).length, 6);
  });
  for (const [next, msg] of [["not_found", NOT_FOUND], ["claimed", CLAIMED]]) {
    await withDjango({ "signin/request": reqAnswer(next, msg) }, async () => {
      const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "who@example.test" }))).text();
      assert.match(page, /id="contact-msg" role="alert">/);
      assert.ok(page.includes(msg.replace(/'/g, "&#39;")) || page.includes(msg));
      assert.match(page, /value="who@example\.test"/);
      assert.doesNotMatch(page, /otp-box/);
      assert.doesNotMatch(page, /Existing TWC distributor|Activate your account/);
    });
  }
});

test("next=username shows the username step; posting it sends only the username, and a sent code is the claim code step posting back to sign-in with flow=claim", async () => {
  await withDjango({
    "signin/request": reqAnswer("username", "Enter your Santé username to activate your account."),
    "signin/username": json(200, { next: "code_sent", channel: "sms", sent_to: "", message: "We sent a code by text to the mobile number on your invitation." }),
  }, async (seen) => {
    const step = await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567" }));
    const page = await step.text();
    assert.match(page, /<h1>Activate your account<\/h1>/);
    assert.match(page, /We found your invitation\. Enter your TWC username to continue\./);
    assert.match(page, /<label for="username">TWC username<\/label>/);
    assert.match(page, />Send Verification Code</);
    assert.match(page, /&larr; Use a different number/);
    assert.ok(setCookies(step).some((c) => c.startsWith("no_member_pre=")));
    const r = await signInPost(post("/dashboard/sign-in/", { action: "username", username: " ana_t " }, {}, `no_member_pre=${BINDING}`));
    const body = bodyOf(seen, "signin/username");
    assert.equal(body.username, "ana_t");
    assert.equal(body.binding, BINDING);
    assert.equal("contact" in body, false); // the contact is never sent back
    const code = await r.text();
    assert.equal((code.match(/class="otp-box[ "]/g) ?? []).length, 6);
    assert.match(code, /We sent a code by text to the mobile number on your invitation\./);
    assert.match(code, /<form method="post" action="\/dashboard\/sign-in\/" class="sc-otp"/);
    assert.match(code, /<input type="hidden" name="flow" value="claim">/);
    assert.doesNotMatch(code, /dashboard\/claim/);
    assert.doesNotMatch(code, /<form method="post">/); // every claim form names its action
    assert.ok(setCookies(r).some((c) => c.startsWith(`no_member_pre=${BINDING}`)));
  });
});

test("username outcomes: mismatch under the field with the typed name kept; claimed and no_email are a banner and no form; no_email carries the Cyra link", async () => {
  const MISMATCH = "This username does not match our records. Please check it and try again.";
  const post1 = () => signInPost(post("/dashboard/sign-in/", { action: "username", username: "wrong" }, {}, `no_member_pre=${BINDING}`));
  await withDjango({ "signin/username": json(200, { next: "username_mismatch", channel: "", sent_to: "", message: MISMATCH }) }, async () => {
    const page = await (await post1()).text();
    assert.match(page, /id="username-msg" role="alert">This username does not match our records\. Please check it and try again\./);
    assert.match(page, /name="username" value="wrong"/);
  });
  await withDjango({ "signin/username": json(200, { next: "claimed", channel: "", sent_to: "", message: CLAIMED }) }, async () => {
    const page = await (await post1()).text();
    assert.match(page, /class="note bad" role="alert">This account has already been activated\./);
    assert.doesNotMatch(page, /name="username"|Cyra/);
  });
  await withDjango({ "signin/username": json(200, { next: "no_email", channel: "", sent_to: "", message: NO_EMAIL }) }, async () => {
    const page = await (await post1()).text();
    assert.match(page, /Please message our page Cyra with your email address so we can add it\./);
    assert.doesNotMatch(page, /name="username"/);
    assert.equal(CYRA_FACEBOOK_URL, "https://www.facebook.com/contactcyra");
    assert.match(page, /<a class="btn ghost" href="https:\/\/www\.facebook\.com\/contactcyra" target="_blank" rel="noopener noreferrer">Message Cyra on Facebook<\/a>/);
    assert.match(page, /&larr; Use a different number/);
  });
});

test("username step: a lost binding goes back to the number box, a 429 stays on the step, a code sent by email still shows the claim code step; Django's message is HTML-escaped", async () => {
  await withDjango({}, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "username", username: "a" }))).text();
    assert.match(page, /id="contact"/);
    assert.match(page, /This code has expired/);
  });
  await withDjango({ "signin/username": json(429, { error: { code: "rate_limited", message: "Too many tries.", fields: {} } }) }, async () => {
    const r = await signInPost(post("/dashboard/sign-in/", { action: "username", username: "a" }, {}, `no_member_pre=${BINDING}`));
    assert.equal(r.status, 429);
    assert.match(await r.text(), /Too many tries\./);
  });
  await withDjango({ "signin/username": json(200, { next: "code_sent", channel: "email", sent_to: "a***@x.test", message: "We sent a code to the email on your invitation, a***@x.test <b>" }) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "username", username: "a" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.match(page, /a\*\*\*@x\.test &lt;b&gt;/);
    assert.doesNotMatch(page, /<b>/);
  });
});

test("claim verify with email_verified skips the email proof, posted to sign-in with flow=claim; a flow-less verify is the sign-in verify", async () => {
  await withDjango({ "claim/verify": json(200, { ticket: "t1", full_name: "Ana", email: "a@x.test", username: "ana", username_step: true, email_proof_required: false, email_verified: true }) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { flow: "claim", action: "verify", code: "123456" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.match(page, /<h1>Your Sant&eacute; User<\/h1>/);
    assert.match(page, /name="proof" value="verified"/);
    assert.doesNotMatch(page, /Verify your email/);
  });
});

/* --- SIGNIN-MOBILE-ONLY-EMAIL-FALLBACK and SIGNIN-COUNTRY-DROPDOWN (z8uq9mrr6p) ------------- */

const sentSms = { step: "code", message: "If this matches a member of this store, we sent a code.", offer_email: false, next: "code_sent" };
const contactOfCall = (seen: { url: string; init: RequestInit }[], route = "signin/request") => bodyOf(seen, route).contact;

test("the country picker: Philippines +63 is the default, the house dropdown and its two assets load, the box is bounded", async () => {
  await withDjango({ me: unauth }, async () => {
    const page = await (await signInGet(get("/dashboard/sign-in/"))).text();
    assert.match(page, /<select name="country" data-pk-select aria-label="Country">/);
    assert.match(page, /<option value="PH" data-dial="63"[^>]*selected>Philippines \(\+63\)<\/option>/);
    assert.equal((page.match(/ selected>/g) ?? []).length, 1);
    assert.match(page, /<div class="sc-phone"><div class="sc-cc"><select name="country"/);
    assert.doesNotMatch(page, /sc-phone-prefix|data-cc-prefix/);
    assert.match(page, /placeholder="9XX XXX XXXX" maxlength="12"/);
    assert.doesNotMatch(page, /you@example\.com/);
    for (const f of ["js/phone-box.js", "js/pack-select.js", "js/signin-country.js", "css/pack-select.css", "css/signin-country.css"]) assert.ok(page.includes(f.split("/")[1].replace(/\.(js|css)$/, "")), f);
    assert.match(page, /signin-country\.js/);
  });
});

test("switching the country changes the posted E.164 value, and back to Philippines restores +63", async () => {
  await withDjango({ "signin/request": json(200, sentSms) }, async (seen) => {
    await signInPost(post("/dashboard/sign-in/", { action: "request", country: "PH", contact: "917 123 4567" }));
    await signInPost(post("/dashboard/sign-in/", { action: "request", country: "AE", contact: "50 123 4567" }));
    await signInPost(post("/dashboard/sign-in/", { action: "request", country: "US", contact: "(415) 555-0100" }));
    await signInPost(post("/dashboard/sign-in/", { action: "request", country: "PH", contact: "0917 123 4567" }));
    await signInPost(post("/dashboard/sign-in/", { action: "request", country: "XX", contact: "917 123 4567" })); // an unknown country is the default
    const sent = seen.filter((s) => s.url.endsWith("signin/request/")).map((s) => JSON.parse(s.init.body as string).contact);
    assert.deepEqual(sent, ["+639171234567", "+971501234567", "+14155550100", "+639171234567", "+639171234567"]);
  });
});

test("an email typed in the mobile box is refused by Django and the message shows under the box, with the picked country kept", async () => {
  await withDjango({ "signin/request": json(400, { error: { code: "invalid_request", message: "Some values are missing or invalid.", fields: { contact: ["Enter your mobile number."] } } }) }, async (seen) => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "AE", contact: "ben@example.test" }))).text();
    assert.equal(contactOfCall(seen), "ben@example.test"); // an address goes as typed so Django refuses it
    assert.match(page, /id="contact-msg" role="alert">Enter your mobile number\./);
    assert.match(page, /<option value="AE"[^>]*selected>/);
    assert.match(page, /value="ben@example\.test"/);
  });
});

test("an unregistered mobile: Django's message under the box, the typed number kept, no code step", async () => {
  await withDjango({ "signin/request": reqAnswer("not_found", "This mobile number is not registered in our system.") }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "PH", contact: "917 123 4567" }))).text();
    assert.match(page, /id="contact-msg" role="alert">This mobile number is not registered in our system\./);
    assert.match(page, /value="917 123 4567"/);
    assert.doesNotMatch(page, /otp-box/);
  });
});

test("PH member with an email on file: SMS first, then after the countdown Resend by SMS and Send to my email; the email choice is one code at a time and then shows the email wording", async () => {
  await withDjango({ "signin/request": json(200, { ...sentSms, offer_email: true }), "signin/accept-email": json(200, sentSms), "signin/resend": json(200, sentSms) }, async (seen) => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "PH", contact: "917 123 4567" }))).text();
    assert.equal((page.match(/class="otp-box[ "]/g) ?? []).length, 6); // the code boxes, not the old email-only offer
    assert.match(page, /name="action" value="resend" disabled data-pp-count="60"><[^]*?Resend by SMS/);
    assert.match(page, /name="action" value="email" disabled data-pp-count="60"><span>Send to my email/);
    assert.match(page, /name="email_ok" value="1"/);
    const emailed = await (await signInPost(post("/dashboard/sign-in/", { action: "email", email_ok: "1" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.ok(seen.some((s) => s.url.endsWith("signin/accept-email/")));
    assert.match(emailed, /Check your email/);
    assert.doesNotMatch(emailed, /Send to my email/); // one code at a time: the email code is not offered a second email
    const again = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", email_ok: "1" }, {}, `no_member_pre=${BINDING}`))).text();
    assert.match(again, /Resend by SMS/);
    assert.match(again, /Send to my email/); // a resend by SMS keeps the choice
  });
});

test("PH member with no email on file: Resend by SMS only", async () => {
  await withDjango({ "signin/request": json(200, sentSms) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "PH", contact: "917 123 4567" }))).text();
    assert.match(page, /Resend by SMS/);
    assert.doesNotMatch(page, /Send to my email/);
  });
});

test("an overseas member with an email gets the email code (masked address); the typed number goes as E.164", async () => {
  await withDjango({ "signin/request": json(200, { step: "code", message: "We emailed a code.", offer_email: false, next: "code_sent" }) }, async (seen) => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "AE", contact: "50 123 4567" }))).text();
    assert.equal(contactOfCall(seen), "+971501234567");
    assert.equal((page.match(/class="otp-box[ "]/g) ?? []).length, 6);
  });
});

test("an overseas member with no email: the Cyra message and link, no code step, the country kept", async () => {
  await withDjango({ "signin/request": reqAnswer("no_email", NO_EMAIL) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "AE", contact: "50 123 4567" }))).text();
    assert.match(page, /Please message our page Cyra with your email address so we can add it\./);
    assert.doesNotMatch(page, /invitation/);
    assert.match(page, /<a class="btn ghost" href="https:\/\/www\.facebook\.com\/contactcyra" target="_blank" rel="noopener noreferrer">Message Cyra on Facebook<\/a>/);
    assert.doesNotMatch(page, /otp-box/);
    assert.match(page, /<option value="AE"[^>]*selected>/);
  });
});

test("no store-owner email link or email mode: the sign-in page is the mobile box only, and ?mode=email changes nothing", async () => {
  await withDjango({ me: unauth }, async () => {
    for (const url of ["/dashboard/sign-in/", "/dashboard/sign-in/?mode=email"]) {
      const page = await (await signInGet(get(url))).text();
      assert.doesNotMatch(page, /Store owner|Sign in with email|name="mode"|mode=email/);
      assert.match(page, /<label for="contact">Mobile number<\/label>/);
      assert.match(page, /name="country"/);
      assert.match(page, /signin-country\.js/);
    }
  });
});

test("the country picker opens blank: signin-country.js empties the search box on open and leaves pack-select's own close to restore the label", async () => {
  const { readFileSync } = await import("node:fs");
  const js = readFileSync(new URL("../public/assets/sante/js/signin-country.js", import.meta.url), "utf8");
  assert.match(js, /blankOnOpen/);
  assert.match(js, /field\.value = ""/);
  assert.match(js, /setSelectionRange\(0, 0\)/);
});

test("next sms_down with offer_email is the old SMS-outage email-only offer; a missing next does the same; code_sent keeps the code boxes", async () => {
  for (const next of ["sms_down", undefined]) {
    await withDjango({ "signin/request": json(200, { step: "code", message: "We can email your code instead.", offer_email: true, ...(next ? { next } : {}) }) }, async () => {
      const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "PH", contact: "917 123 4567" }))).text();
      assert.match(page, />Email me a code</);
      assert.doesNotMatch(page, /otp-box|Send to my email|Resend by SMS/);
    });
  }
  await withDjango({ "signin/request": json(200, { ...sentSms, offer_email: true }) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "PH", contact: "917 123 4567" }))).text();
    assert.match(page, /otp-box/);
    assert.doesNotMatch(page, />Email me a code</);
  });
});

test("an overseas mobile's code step is an email send: email wording, Send a new code, no Send to my email; resend and verify stay email; PH is unchanged", async () => {
  const sent = { ...answer, next: "code_sent", offer_email: true };
  await withDjango({ "signin/request": json(200, sent), "signin/resend": json(200, { ...answer, next: "code_sent" }) }, async () => {
    const sg = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "SG", contact: "9123 4501" }))).text();
    assert.match(sg, EMAIL_HEAD);
    assert.match(sg, EMAIL_BODY);
    assert.match(sg, /name="sent_via" value="email"/);
    assert.match(sg, /name="intl" value="1"/);
    assert.match(sg, /<span>Send a new code/);
    assert.doesNotMatch(sg, /Resend by SMS|Send to my email|sent by text|Check your phone/);
    assert.match(sg, EMAIL_FOOT); // email send: button and hint both say Send a new code
    assert.doesNotMatch(sg, /No text\?/);
    const again = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_via: "email", intl: "1" }, {}, BIND))).text();
    assert.match(again, EMAIL_HEAD);
    assert.match(again, /name="intl" value="1"/);
    assert.doesNotMatch(again, /Resend by SMS|Send to my email|Check your phone/);
    const ph = await (await signInPost(post("/dashboard/sign-in/", { action: "request", country: "PH", contact: "917 123 4567" }))).text();
    assert.match(ph, />Check your phone<\/h2>/);
    assert.match(ph, /Resend by SMS/);
    assert.match(ph, /No text\? Wait a minute, or tap Resend by SMS\./); // hint names the button shown beside it
    assert.doesNotMatch(ph, /tap Send a new code/);
    assert.doesNotMatch(ph, /name="intl"|name="sent_via"/);
  });
});

const MASKED_ANSWER = { ...answer, sent_to: "l***@example.test" };
const LMASK = /Your code was sent to <strong>l\*\*\*@example\.test<\/strong>\./;

test("every email path shows the masked address Django answered; an SMS send shows the old text; a full address is never rendered", async () => {
  // PH "Send to my email" fallback
  await withDjango({ "signin/request": json(200, { ...answer, offer_email: true, next: "code_sent" }), "signin/accept-email": json(200, MASKED_ANSWER), "signin/resend": json(200, { ...answer, sent_to: "" }) }, async () => {
    const emailed = await (await signInPost(post("/dashboard/sign-in/", { action: "email" }, {}, BIND))).text();
    assert.match(emailed, EMAIL_HEAD);
    assert.match(emailed, LMASK);
    assert.match(emailed, EMAIL_FOOT);
    assert.match(emailed, /name="sent_to" value="l\*\*\*@example\.test"/);
    assert.doesNotMatch(emailed, /Enter your OTP/);
    // a wrong or expired code keeps it
    const wrong = json(400, { error: { code: "wrong_code", message: "That code did not work. Please try again.", fields: { code: ["That code did not work. Please try again."] } } });
    await withDjango({ "signin/verify": wrong }, async () => {
      const page = await (await signInPost(post("/dashboard/sign-in/", { action: "verify", code: "1", sent_via: "email", sent_to: "l***@example.test" }, {}, BIND))).text();
      assert.match(page, /name="sent_to" value="l\*\*\*@example\.test"/);
    });
    // resend by SMS clears it, back to the text screen
    const sms = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_via: "email", sent_to: "l***@example.test" }, {}, BIND))).text();
    assert.match(sms, />Check your phone<\/h2>/);
    assert.match(sms, /Your code was sent by text to the number you typed\./);
    assert.doesNotMatch(sms, /l\*\*\*@example|name="sent_to"|Check your email/);
  });
  // SMS-outage email path: a resend that goes by email
  await withDjango({ "signin/resend": json(200, MASKED_ANSWER) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_via: "email" }, {}, BIND))).text();
    assert.match(page, EMAIL_HEAD);
    assert.match(page, LMASK);
    assert.match(page, EMAIL_FOOT);
  });
  // step 6: overseas member, auto-email on the first request
  await withDjango({ "signin/request": json(200, { ...MASKED_ANSWER, next: "code_sent" }) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "+44 7700 900123", country: "GB" }))).text();
    assert.match(page, EMAIL_HEAD);
    assert.match(page, LMASK);
    assert.match(page, EMAIL_FOOT);
    assert.doesNotMatch(page, /Check your phone|sent by text/);
    assert.doesNotMatch(page, /<h1>Enter your OTP<\/h1>/);
  });
  // an unmasked or full address, or markup, is never rendered
  for (const bad of ["lee@example.test", "<script>x</script>", "***@example.test"]) {
    await withDjango({ "signin/resend": json(200, { ...answer, sent_to: bad }) }, async () => {
      const page = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_via: "email" }, {}, BIND))).text();
      assert.doesNotMatch(page, /lee@example|<script>x|Your code was sent to <strong>/);
    });
  }
  // a masked-shaped value with markup in it is escaped, never live
  await withDjango({ "signin/resend": json(200, { ...answer, sent_to: "l***@example.test<b>" }) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "resend", sent_via: "email" }, {}, BIND))).text();
    assert.doesNotMatch(page, /example\.test<b>/);
  });
  // a text send shows the old text
  await withDjango({ "signin/request": json(200, { ...answer, sent_to: "" }) }, async () => {
    const page = await (await signInPost(post("/dashboard/sign-in/", { action: "request", contact: "917 123 4567" }))).text();
    assert.match(page, />Check your phone<\/h2>/);
    assert.match(page, /Your code was sent by text to the number you typed\./);
    assert.match(page, /No text\? Wait a minute, or tap Resend by SMS\./);
  });
});
