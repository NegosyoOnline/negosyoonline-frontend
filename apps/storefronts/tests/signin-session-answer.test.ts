/* The sign-in page when Django answers the number with a session instead of a code (z8uq9myu18), and the
   dash card's Store Inbox link: signed out, sign-in first, then the Inbox. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { POST as signInPost } from "../src/app/dashboard/sign-in/route.ts";
import { GET as inboxGet } from "../src/app/dashboard/partnership/store-inbox/route.ts";
import { memberSignInRequest, memberSignInResend } from "../src/lib/django.ts";
import { nextKey, nextTarget } from "../src/views/sante/member.ts";
import { MEMBER, readMemberCookie } from "../src/lib/cookies.ts";
import { FILLED } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret };
const TOKEN = "rv." + "T".repeat(43);
const HOST = "demo-store.negosyotest.com";
const INBOX = "/dashboard/partnership/store-inbox/";
const SITE = { ...FILLED, inbox_signin: true }; // the one test store

async function withDjango(routes: Record<string, unknown>, run: () => Promise<void>): Promise<void> {
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  process.env.STOREFRONT_API_BASE = env.apiBase;
  process.env.STOREFRONT_SERVER_SECRET = secret;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith("http://api.test/storefront/v1/site/")) return Response.json(SITE);
    const route = url.replace("http://api.test/storefront/v1/member/", "").replace(/\/$/, "");
    return route in routes ? Response.json(routes[route]) : Response.json({ error: {} }, { status: 404 });
  }) as typeof fetch;
  console.error = () => {};
  try {
    await run();
  } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}

const post = (fields: Record<string, string>) => signInPost(new Request(`http://${HOST}/dashboard/sign-in/`, {
  method: "POST",
  headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(fields).toString(),
}));
const cookies = (r: Response) => r.headers.getSetCookie();

test("a session in the answer sets the member cookie and goes to the Inbox; the token is in no body and no address", async () => {
  await withDjango({ "signin/request": { token: TOKEN } }, async () => {
    for (const next of ["", "store-inbox"]) {
      const r = await post({ action: "request", contact: "9000000123", country: "PH", next });
      assert.equal(r.status, 303);
      assert.equal(r.headers.get("location"), INBOX, next);
      const member = cookies(r).find((c) => c.startsWith("no_member="));
      assert.ok(member?.startsWith(`no_member=${TOKEN};`), "the member cookie holds it");
      assert.match(member!, /HttpOnly/);
      assert.ok(cookies(r).some((c) => c.startsWith("no_member_pre=;")), "the sign-in attempt is cleared");
      assert.equal(await r.text(), "");
    }
    const account = await post({ action: "request", contact: "9000000123", country: "PH", next: "account" });
    assert.equal(account.headers.get("location"), "/dashboard/account/");
  });
});

test("only the first request can answer with a session; the ordinary answer is unchanged", async () => {
  await withDjango({ "signin/resend": { token: TOKEN }, "signin/request": { step: "code", message: "m", offer_email: false } }, async () => {
    const c = { env, log: () => {} };
    const args = { host: HOST, visitor_ip: "", binding: "B".repeat(43) };
    assert.equal((await memberSignInResend(args, c)).state, "failed");
    assert.deepEqual(await memberSignInRequest({ ...args, contact: "+639171234567" }, c), { state: "ok", step: "code", message: "m", offer_email: false });
    const r = await post({ action: "request", contact: "9171234567", country: "PH", next: "store-inbox" });
    assert.equal(r.status, 200);
    assert.ok(!cookies(r).some((x) => x.startsWith("no_member=")), "no session cookie");
    const page = await r.text();
    assert.match(page, /name="next" value="store-inbox"/, "the code step carries where to go");
  });
});

test("the Inbox link: a signed-out visitor goes to sign-in and comes back to the Inbox", async () => {
  assert.equal(nextKey("store-inbox"), "store-inbox");
  assert.equal(nextTarget("store-inbox"), INBOX);
  await withDjango({}, async () => {
    const r = await inboxGet(new Request(`http://${HOST}${INBOX}`, { headers: { host: HOST } }));
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/dashboard/sign-in/?next=store-inbox");
  });
});

test("the cookie is read back whole, prefix included, so the next page is signed in; no other dotted value is", () => {
  const read = (value: string) => readMemberCookie(new Request(`http://${HOST}/`, { headers: { cookie: `no_member=${value}` } }), MEMBER);
  assert.equal(read(TOKEN), TOKEN);
  assert.equal(read("T".repeat(43)), "T".repeat(43));
  for (const bad of ["xx." + "T".repeat(43), "rv.rv." + "T".repeat(43), "T".repeat(20) + "." + "T".repeat(20), "rv.short"]) assert.equal(read(bad), "", bad);
});
