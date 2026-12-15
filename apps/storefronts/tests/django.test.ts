import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { fetchSite, resetSiteLookupCache, SITE_FRESH_MS } from "../src/lib/django.ts";
import { storefrontEnv } from "../src/lib/env.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret };

type Call = { url: string; init: RequestInit };

function fake(answer: () => Response | Promise<Response>) {
  const calls: Call[] = [];
  const logs: string[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve().then(answer);
  };
  return { calls, logs, fetchImpl, log: (reason: string) => logs.push(reason) };
}

const json = (status: number, body: unknown) => () => Response.json(body, { status });

test("a served site: one call, with the credential, the host as a query value, never cached", async () => {
  const f = fake(json(200, SITE));
  const site = await fetchSite("demo-store.negosyotest.com:3002", env, f.fetchImpl, f.log);
  assert.deepEqual(site, SITE);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, "http://api.test/storefront/v1/site/?host=demo-store.negosyotest.com%3A3002");
  const headers = f.calls[0].init.headers as Record<string, string>;
  assert.equal(headers.Authorization, `Bearer ${secret}`);
  assert.equal(f.calls[0].init.cache, "no-store");
  assert.equal(f.calls[0].init.redirect, "error");
  assert.ok(f.calls[0].init.signal instanceof AbortSignal);
  assert.deepEqual(f.logs, []);
});

test("the host cannot add a second query value", async () => {
  const f = fake(json(200, SITE));
  await fetchSite("a.test&host=b.test#x", env, f.fetchImpl, f.log);
  assert.equal(new URL(f.calls[0].url).searchParams.getAll("host").length, 1);
  assert.equal(new URL(f.calls[0].url).searchParams.get("host"), "a.test&host=b.test#x");
});

test("a site that is not served is null, and is not logged", async () => {
  const f = fake(json(404, { error: { code: "not_found", message: "Not found." } }));
  assert.equal(await fetchSite("unknown.negosyotest.com", env, f.fetchImpl, f.log), null);
  assert.deepEqual(f.logs, []);
});

test("any other status is null, logged by status only", async () => {
  resetSiteLookupCache();
  for (const status of [401, 403, 429, 500, 502, 204, 301]) {
    const f = fake(() => new Response(null, { status }));
    assert.equal(await fetchSite("a.negosyotest.com", env, f.fetchImpl, f.log), null, String(status));
    const attempts = status >= 500 ? 2 : 1; // a 5xx is tried once more
    assert.deepEqual(f.logs, Array(attempts).fill(`the API answered ${status}`));
  }
});

test("the API down, or slow, is null (after one retry, so each reason is logged twice)", async () => {
  resetSiteLookupCache();
  const down = fake(() => { throw new TypeError("fetch failed"); });
  assert.equal(await fetchSite("a.negosyotest.com", env, down.fetchImpl, down.log), null);
  assert.deepEqual(down.logs, ["the API could not be reached", "the API could not be reached"]);
  const slow = fake(() => { throw new DOMException("timed out", "TimeoutError"); });
  assert.equal(await fetchSite("a.negosyotest.com", env, slow.fetchImpl, slow.log), null);
  assert.deepEqual(slow.logs, ["the API did not answer in time", "the API did not answer in time"]);
});

test("an answer of the wrong shape is null", async () => {
  const wrong: unknown[] = [
    null, [], "x", {},
    { ...SITE, template: "basic" },
    { ...SITE, display_name: 5 },
    { ...SITE, business: null },
    { ...SITE, business: { ...SITE.business, has_seal: "no" } },
    { ...SITE, distributor: { name: "x" } },
    { ...SITE, policy_links: [{ label: "Terms" }] },
    { ...SITE, free_shipping_banner: undefined },
  ];
  for (const body of wrong) {
    const f = fake(json(200, body));
    assert.equal(await fetchSite("a.negosyotest.com", env, f.fetchImpl, f.log), null, JSON.stringify(body));
    assert.deepEqual(f.logs, ["the API answer was not a Santé site"]);
  }
  const notJson = fake(() => new Response("<html>", { status: 200 }));
  assert.equal(await fetchSite("a.negosyotest.com", env, notJson.fetchImpl, notJson.log), null);
  assert.deepEqual(notJson.logs, ["the API answer was not JSON"]);
});

test("policy links, when present, are kept", async () => {
  const withLinks = { ...SITE, policy_links: [{ label: "Terms", path: "/terms/" }] };
  const f = fake(json(200, withLinks));
  assert.deepEqual(await fetchSite("a.negosyotest.com", env, f.fetchImpl, f.log), withLinks);
});

test("no secret, a short secret or no host: Django is not called", async () => {
  for (const short of ["", "x".repeat(31)]) {
    const f = fake(json(200, SITE));
    assert.equal(await fetchSite("a.negosyotest.com", { ...env, secret: short }, f.fetchImpl, f.log), null);
    assert.equal(f.calls.length, 0);
    assert.deepEqual(f.logs, ["STOREFRONT_SERVER_SECRET is not set"]);
  }
  const f = fake(json(200, SITE));
  assert.equal(await fetchSite("", env, f.fetchImpl, f.log), null);
  assert.equal(f.calls.length, 0);
});

test("the secret and the URL are never in a log line", async () => {
  resetSiteLookupCache();
  const answers = [json(500, {}), json(200, {}), () => { throw new Error(`boom ${secret}`); },
    () => new Response(secret, { status: 200 })];
  for (const answer of answers) {
    const f = fake(answer);
    await fetchSite("a.negosyotest.com", env, f.fetchImpl, f.log);
    assert.ok(f.logs.length >= 1);
    for (const line of f.logs) assert.ok(!line.includes(secret) && !line.includes("api.test") && !line.includes("negosyotest"));
  }
});

test("the environment: staging by default, trailing slashes dropped, no secret by default", () => {
  assert.deepEqual(storefrontEnv({}), {
    apiBase: "https://api-staging.negosyonline.com", secret: "", hostAliases: "" });
  assert.deepEqual(
    storefrontEnv({ STOREFRONT_API_BASE: " http://127.0.0.1:8032// ", STOREFRONT_SERVER_SECRET: ` ${secret}\n`,
      STOREFRONT_HOST_ALIASES: "a.test=b.test" }),
    { apiBase: "http://127.0.0.1:8032", secret, hostAliases: "a.test=b.test" });
});

test("owner_username is read when the API sends it, and is empty when it is missing, null or blank", async () => {
  const read = async (extra: Record<string, unknown>) => (resetSiteLookupCache(), await fetchSite("a.test", env, fake(json(200, { ...SITE, ...extra })).fetchImpl, () => undefined))?.owner_username;
  assert.equal(await read({ owner_username: " claimowner " }), "claimowner");
  assert.equal(await read({ owner_username: "" }), "");
  assert.equal(await read({ owner_username: null }), "");
  const { owner_username: _omit, ...older } = SITE;
  resetSiteLookupCache();
  const f = fake(json(200, older));
  assert.equal((await fetchSite("a.test", env, f.fetchImpl, f.log))?.owner_username, "");
});

/* ---- fetchSiteLookup: "the API is unavailable" apart from "not a served site" ---------------------------------- */

import { fetchSiteLookup } from "../src/lib/django.ts";

test("lookup: 502, 503, 504, a network error and a timeout are unavailable; fetchSite still answers null", async () => {
  resetSiteLookupCache();
  for (const status of [502, 503, 504]) {
    const f = fake(() => new Response(null, { status }));
    assert.deepEqual(await fetchSiteLookup("a.negosyotest.com", env, f.fetchImpl, f.log), { unavailable: true }, String(status));
    assert.deepEqual(f.logs, [`the API answered ${status}`, `the API answered ${status}`]);
    const g = fake(() => new Response(null, { status }));
    assert.equal(await fetchSite("a.negosyotest.com", env, g.fetchImpl, g.log), null);
  }
  const down = fake(() => { throw new TypeError("fetch failed"); });
  assert.deepEqual(await fetchSiteLookup("a.negosyotest.com", env, down.fetchImpl, down.log), { unavailable: true });
  assert.deepEqual(down.logs, ["the API could not be reached", "the API could not be reached"]);
  const slow = fake(() => { throw new DOMException("timed out", "TimeoutError"); });
  assert.deepEqual(await fetchSiteLookup("a.negosyotest.com", env, slow.fetchImpl, slow.log), { unavailable: true });
  assert.deepEqual(slow.logs, ["the API did not answer in time", "the API did not answer in time"]);
});

test("lookup: 404, 500, other statuses, bad JSON, wrong shape, no host and no secret are null (not unavailable)", async () => {
  const notServed = fake(json(404, { error: {} }));
  assert.equal(await fetchSiteLookup("a.negosyotest.com", env, notServed.fetchImpl, notServed.log), null);
  assert.deepEqual(notServed.logs, []);
  for (const status of [401, 403, 429, 500, 204, 301]) {
    const f = fake(() => new Response(null, { status }));
    assert.equal(await fetchSiteLookup("a.negosyotest.com", env, f.fetchImpl, f.log), null, String(status));
  }
  const notJson = fake(() => new Response("<html>", { status: 200 }));
  assert.equal(await fetchSiteLookup("a.negosyotest.com", env, notJson.fetchImpl, notJson.log), null);
  const wrong = fake(json(200, { ...SITE, template: "basic" }));
  assert.equal(await fetchSiteLookup("a.negosyotest.com", env, wrong.fetchImpl, wrong.log), null);
  const noHost = fake(json(200, SITE));
  assert.equal(await fetchSiteLookup("", env, noHost.fetchImpl, noHost.log), null);
  assert.equal(await fetchSiteLookup("a.negosyotest.com", { ...env, secret: "" }, noHost.fetchImpl, noHost.log), null);
  assert.equal(noHost.calls.length, 0);
});

test("lookup: a served site comes back as { site }", async () => {
  const f = fake(json(200, SITE));
  assert.deepEqual(await fetchSiteLookup("a.negosyotest.com", env, f.fetchImpl, f.log), { site: SITE });
});

/* ---- fetchSiteLookup: one retry, an overall budget, and the per-host last-good fallback -------------------------- */


/* A fake clock: sleep advances it, and a fetch may advance it too (a slow answer). */
function clockAt() {
  const state = { t: 1_000_000, slept: [] as number[] };
  return { state, now: () => state.t, sleep: async (ms: number) => { state.slept.push(ms); state.t += ms; } };
}

/* Answers in turn (the last repeats); each step is a Response, an Error to throw, or {delay, then} to move the clock first. */
function scripted(steps: (Response | Error | { delay: number; then: Response | Error })[], clock: ReturnType<typeof clockAt>) {
  const calls: Call[] = [];
  const logs: string[] = [];
  let i = 0;
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    let step = steps[Math.min(i++, steps.length - 1)];
    if (!(step instanceof Response) && !(step instanceof Error)) {
      clock.state.t += step.delay;
      step = step.then;
    }
    if (step instanceof Error) throw step;
    return step.clone();
  };
  return { calls, logs, fetchImpl, log: (reason: string) => logs.push(reason) };
}

const ok = () => Response.json(SITE, { status: 200 });
const timeoutError = () => new DOMException("timed out", "TimeoutError");
const H = "retry.negosyotest.com";

test("retry: 502 then 200 gives the site after one sleep of 250 ms", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const f = scripted([new Response(null, { status: 502 }), ok()], c);
  assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), { site: SITE });
  assert.equal(f.calls.length, 2);
  assert.deepEqual(c.state.slept, [250]);
});

test("retry: a timeout, a network error and any 5xx are each retried once, then 200 gives the site", async () => {
  resetSiteLookupCache();
  for (const first of [timeoutError(), new TypeError("fetch failed"), new Response(null, { status: 500 }), new Response(null, { status: 503 })]) {
    const c = clockAt();
    const f = scripted([first, ok()], c);
    assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), { site: SITE });
    assert.equal(f.calls.length, 2);
  }
});

test("retry: both attempts down with no last-good entry is exactly today's answer", async () => {
  resetSiteLookupCache();
  for (const [status, want] of [[502, { unavailable: true }], [503, { unavailable: true }], [504, { unavailable: true }], [500, null]] as const) {
    const c = clockAt();
    const f = scripted([new Response(null, { status })], c);
    assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), want, String(status));
    assert.equal(f.calls.length, 2);
  }
  const c = clockAt();
  const f = scripted([new TypeError("fetch failed")], c);
  assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), { unavailable: true });
});

test("retry: a 404 is null with no retry, never stored, and clears an earlier entry", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const seed = scripted([ok()], c);
  await fetchSiteLookup(H, env, seed.fetchImpl, seed.log, c);
  c.state.t += SITE_FRESH_MS; // past the 30 s reuse, so the lookup asks Django
  const f = scripted([new Response(null, { status: 404 })], c);
  assert.equal(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), null);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(c.state.slept, []);
  const down = scripted([new Response(null, { status: 502 })], c);
  assert.deepEqual(await fetchSiteLookup(H, env, down.fetchImpl, down.log, c), { unavailable: true }); // the entry is gone
});

test("retry: 400, 403, a non-JSON body and a wrong shape are never retried", async () => {
  resetSiteLookupCache();
  for (const make of [() => new Response(null, { status: 400 }), () => new Response(null, { status: 403 }), () => new Response("<html>", { status: 200 }), () => Response.json({ ...SITE, template: "basic" })]) {
    const c = clockAt();
    const f = scripted([make()], c);
    assert.equal(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), null);
    assert.equal(f.calls.length, 1);
    assert.deepEqual(c.state.slept, []);
  }
});

test("last good: both attempts down with a fresh entry serve that site and log one line", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const seed = scripted([ok()], c);
  await fetchSiteLookup(H, env, seed.fetchImpl, seed.log, c);
  c.state.t += 59_000;
  const f = scripted([new Response(null, { status: 502 }), timeoutError()], c);
  assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), { site: SITE });
  assert.equal(f.logs.at(-1), "served the last good answer");
});

test("last good: a fresh answer is never replaced by the entry, and it refreshes the entry", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const seed = scripted([ok()], c);
  await fetchSiteLookup(H, env, seed.fetchImpl, seed.log, c);
  const changed = { ...SITE, display_name: "Changed" };
  c.state.t += SITE_FRESH_MS; // past the 30 s reuse, so the lookup asks Django
  const f = scripted([Response.json(changed)], c);
  assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), { site: changed });
  c.state.t += 30_000;
  const down = scripted([new Response(null, { status: 502 })], c);
  assert.deepEqual(await fetchSiteLookup(H, env, down.fetchImpl, down.log, c), { site: changed });
});

test("last good: an entry older than 60 s is not used", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const seed = scripted([ok()], c);
  await fetchSiteLookup(H, env, seed.fetchImpl, seed.log, c);
  c.state.t += 60_000;
  const f = scripted([new Response(null, { status: 502 })], c);
  assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), { unavailable: true });
});

test("last good: the entry for host A is never returned for host B", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const seed = scripted([ok()], c);
  await fetchSiteLookup("a.negosyotest.com", env, seed.fetchImpl, seed.log, c);
  const f = scripted([new Response(null, { status: 502 })], c);
  assert.deepEqual(await fetchSiteLookup("b.negosyotest.com", env, f.fetchImpl, f.log, c), { unavailable: true });
  assert.deepEqual(await fetchSiteLookup("A.negosyotest.com", env, f.fetchImpl, f.log, c), { unavailable: true }); // exact string only
});

test("last good: nothing but a valid 200 site is stored (wrong shape, 403 and 500 leave no entry)", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  for (const bad of [Response.json({ ...SITE, template: "basic" }), new Response(null, { status: 403 }), new Response(null, { status: 500 })]) {
    const f = scripted([bad], c);
    await fetchSiteLookup(H, env, f.fetchImpl, f.log, c);
  }
  const down = scripted([new Response(null, { status: 502 })], c);
  assert.deepEqual(await fetchSiteLookup(H, env, down.fetchImpl, down.log, c), { unavailable: true });
});

test("last good: bounded at 500 hosts, the oldest is dropped", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  for (let i = 0; i < 501; i++) {
    const f = scripted([ok()], c);
    await fetchSiteLookup(`h${i}.test`, env, f.fetchImpl, f.log, c);
  }
  const down = scripted([new Response(null, { status: 502 })], c);
  assert.deepEqual(await fetchSiteLookup("h0.test", env, down.fetchImpl, down.log, c), { unavailable: true });
  assert.deepEqual(await fetchSiteLookup("h500.test", env, down.fetchImpl, down.log, c), { site: SITE });
});

test("budget: a slow first failure skips the retry; a retry after a 5 s timeout still runs", async () => {
  resetSiteLookupCache();
  const slow = clockAt();
  const f = scripted([{ delay: 7_000, then: new Response(null, { status: 502 }) }], slow); // 8000 - 7000 - 250 < 1000
  assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, slow), { unavailable: true });
  assert.equal(f.calls.length, 1);
  assert.deepEqual(slow.state.slept, []);

  const mid = clockAt();
  const g = scripted([{ delay: 5_000, then: timeoutError() }, ok()], mid);
  assert.deepEqual(await fetchSiteLookup(H, env, g.fetchImpl, g.log, mid), { site: SITE });
  assert.equal(g.calls.length, 2);
});

test("budget: a skipped retry still serves a fresh last-good entry", async () => {
  resetSiteLookupCache();
  const c = clockAt();
  const seed = scripted([ok()], c);
  await fetchSiteLookup(H, env, seed.fetchImpl, seed.log, c);
  c.state.t += SITE_FRESH_MS; // past the 30 s reuse, so the lookup asks Django
  const f = scripted([{ delay: 7_500, then: new Response(null, { status: 502 }) }], c);
  assert.deepEqual(await fetchSiteLookup(H, env, f.fetchImpl, f.log, c), { site: SITE });
  assert.equal(f.calls.length, 1);
});
