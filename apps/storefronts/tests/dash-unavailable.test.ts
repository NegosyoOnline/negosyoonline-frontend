import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { GET as homeGet, POST as homePost } from "../src/app/dashboard/route.ts";
import { dashGet, dashPost } from "../src/lib/dashboard-route.ts";
import { siteUnavailable } from "../src/views/neutral.ts";
import { resetSiteLookupCache } from "../src/lib/django.ts";
import { SITE } from "./site.ts";

/* While the API is down (a rollout), a dashboard page says "We're updating the site." with a 503; an unknown site keeps the neutral 404. */
const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const HOST = "demo-store.negosyotest.com";

async function withApi(answer: () => Response, run: () => Promise<void>): Promise<void> {
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "VERCEL"];
  resetSiteLookupCache(); // the last-good record is per process; each case starts empty
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  globalThis.fetch = (async () => answer()) as typeof fetch;
  console.error = () => {};
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "", VERCEL: "" });
  try { await run(); } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}

const get = (p: string) => new Request(`http://${HOST}${p}`, { headers: { host: HOST } });
const post = (p: string) => new Request(`http://${HOST}${p}`, { method: "POST", body: "a=1", headers: { host: HOST, "content-type": "application/x-www-form-urlencoded", "sec-fetch-site": "same-origin" } });
const status = (code: number) => () => Response.json({ error: {} }, { status: code });
const ok = () => new Response("ran");

async function assertUnavailable(r: Response, retry: string) {
  assert.equal(r.status, 503);
  assert.equal(r.headers.get("retry-after"), "60");
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.match(r.headers.get("x-robots-tag") ?? "", /noindex/);
  const body = await r.text();
  assert.match(body, /We&#x27;re updating the site\./);
  assert.match(body, /Please try again in a minute\./);
  assert.ok(body.includes(`<a href="${retry}">Try again</a>`), body);
  assert.doesNotMatch(body, /<script/i);
  assert.doesNotMatch(body, /Demo Store|demo-store|negosyotest|api\.test/i);
}
async function assertNotFound(r: Response) {
  assert.equal(r.status, 404);
  assert.match(await r.text(), /Page not found\./);
}

test("dashGet: API 502/503/504 gives the 503 page, which retries the same path and query", async () => {
  for (const code of [502, 503, 504]) {
    await withApi(status(code), async () => {
      await assertUnavailable(await dashGet(get("/dashboard/orders/?page=2"), async () => ok()), "/dashboard/orders/?page=2");
    });
  }
});

test("dashGet: a network error gives the 503 page; API 404 keeps the neutral 404; a served site runs the page", async () => {
  await withApi(() => { throw new TypeError("fetch failed"); }, async () => {
    await assertUnavailable(await dashGet(get("/dashboard/x/"), async () => ok()), "/dashboard/x/");
  });
  await withApi(status(404), async () => {
    await assertNotFound(await dashGet(get("/dashboard/x/"), async () => ok()));
  });
  await withApi(() => Response.json(SITE), async () => {
    assert.equal(await (await dashGet(get("/dashboard/x/"), async () => ok())).text(), "ran");
  });
});

test("dashPost: API 503 gives the 503 page (path only, the run is not called); API 404 keeps the neutral 404", async () => {
  let ran = false;
  const run = async () => { ran = true; return ok(); };
  await withApi(status(503), async () => {
    await assertUnavailable(await dashPost(post("/dashboard/sign-out/?x=1"), run), "/dashboard/sign-out/");
  });
  await withApi(status(404), async () => {
    await assertNotFound(await dashPost(post("/dashboard/sign-out/"), run));
  });
  assert.equal(ran, false);
});

test("dashboard home: API 503 gives the 503 page; API 404 keeps the neutral 404", async () => {
  await withApi(status(503), async () => {
    await assertUnavailable(await homeGet(get("/dashboard/?a=b")), "/dashboard/?a=b");
  });
  await withApi(status(404), async () => {
    await assertNotFound(await homeGet(get("/dashboard/")));
  });
});

test("dashboard home POST stays the neutral 404 (unchanged)", async () => {
  await assertNotFound(await homePost());
});

test("the 503 page escapes the retry path", async () => {
  const body = await siteUnavailable('/a"><script>x</script>').text();
  assert.doesNotMatch(body, /<script>x/);
});
