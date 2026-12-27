/* The Messenger tab of the store Inbox and the test-store sign-in link (z8uq9myu18, "MESSENGER TAB"). */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { GET as signInGet } from "../src/app/dashboard/sign-in/route.ts";
import { GET as inboxGet } from "../src/app/dashboard/partnership/store-inbox/route.ts";
import { resetSiteLookupCache } from "../src/lib/django.ts";
import { FILLED } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const HOST = "demo-store.negosyotest.com";
const INBOX = "/dashboard/partnership/store-inbox/";

async function withSite(site: unknown, run: () => Promise<void>): Promise<void> {
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  process.env.STOREFRONT_API_BASE = "http://api.test";
  process.env.STOREFRONT_SERVER_SECRET = secret;
  globalThis.fetch = (async (input: string | URL | Request) =>
    String(input).startsWith("http://api.test/storefront/v1/site/")
      ? Response.json(site)
      : String(input).includes("/member/me/")
        ? Response.json({ error: {} }, { status: 401 })
        : Response.json({ error: {} }, { status: 404 })) as typeof fetch;
  console.error = () => {};
  resetSiteLookupCache();
  try {
    await run();
  } finally {
    resetSiteLookupCache();
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}

const get = (route: (r: Request) => Promise<Response>, path: string) => route(new Request(`http://${HOST}${path}`, { headers: { host: HOST } }));

test("signed out on the test store: the Inbox link goes to sign-in and the sign-in page carries where to go", async () => {
  await withSite({ ...FILLED, inbox_signin: true }, async () => {
    const r = await get(inboxGet, INBOX);
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/dashboard/sign-in/?next=store-inbox");
    const page = await (await get(signInGet, "/dashboard/sign-in/?next=store-inbox")).text();
    assert.match(page, /name="next" value="store-inbox"/);
    assert.doesNotMatch(page, /inbox_signin/, "the flag stays on the server");
  });
});

test("signed out on any other store: as before, to the store home, and next=store-inbox is not taken", async () => {
  await withSite(FILLED, async () => {
    const r = await get(inboxGet, INBOX);
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/");
    const asked = await (await get(signInGet, "/dashboard/sign-in/?next=store-inbox")).text();
    assert.doesNotMatch(asked, /store-inbox/);
  });
});
