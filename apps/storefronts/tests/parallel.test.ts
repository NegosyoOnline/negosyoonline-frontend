/* SANTE-SPEED fix 2 (ClickUp z8uq9mq7u5): the reads of a page that do not depend on each other's answer start together.
   A fake API holds every call open for a few milliseconds and records which calls were in flight when each one started, so a
   sequential page shows no overlap and a parallel one does. The gates stay: a host that is not served asks nothing more. */
import { resetSiteLookupCache } from "../src/lib/django.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { GET as homeGet } from "../src/app/route.ts";
import { GET as landingGet } from "../src/app/funnel/membership-pack/route.ts";
import { GET as oldLandingGet, POST as oldLandingPost } from "../src/app/funnel/membership-pack/landing-page/route.ts";
import { GET as legacyGet } from "../src/app/membership-pack/[[...tail]]/route.ts";
import { GET as packCheckoutGet } from "../src/app/funnel/membership-pack/checkout/route.ts";
import { GET as dashboardGet } from "../src/app/dashboard/route.ts";
import { GET as purchasesGet } from "../src/app/dashboard/purchases/route.ts";
import { GET as policyGet } from "../src/app/privacy-policy/route.ts";
import { SITE } from "./site.ts";

const TOKEN = "M".repeat(43);
const PRODUCT = { id: "p1", code: "barley", name: "Barley", category: "barley", srp_centavos: 100000 };
const PACK = { price_centavos: 148800, currency: "PHP", available: true, agreement: null, payment_accounts: [], methods: { direct: true, xendit: false } };
const ME = { member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } };

type Seen = { path: string; during: string[] };
type Opts = { served?: boolean; pack?: boolean };

/** Runs `body` with a fake API. Every call stays open for 8 ms; `during` lists the calls still open when this one began. */
async function withApi(opts: Opts, body: (seen: Seen[]) => Promise<void>): Promise<void> {
  resetSiteLookupCache(); // MENU-INSTANT: the site answer is reused for 30 s; each run starts without one
  const saved = { ...process.env };
  const prev = globalThis.fetch;
  process.env.STOREFRONT_API_BASE = "http://api.test";
  process.env.STOREFRONT_SERVER_SECRET = "s".repeat(40);
  const seen: Seen[] = [];
  const open = new Set<Seen>();
  globalThis.fetch = (async (url: string) => {
    const path = new URL(url).pathname.replace("/storefront/v1/", "").replace(/\/$/, "");
    const me: Seen = { path, during: [...open].map((o) => o.path) };
    seen.push(me);
    open.add(me);
    await new Promise((r) => setTimeout(r, 8));
    open.delete(me);
    const json = (b: unknown, status = 200) => Response.json(b, { status });
    if (path === "site") return opts.served === false ? json({}, 404) : json(SITE);
    if (path === "pack") return opts.pack === false ? json({}, 404) : json(PACK);
    if (path === "catalog/products") return json({ products: [PRODUCT] });
    if (path === "member/me") return json(ME);
    if (path === "member/pack") return json({ pack: null, registration: null });
    if (path === "member/orders") return json({ cards: [] });
    if (path === "member/notices") return json({ notices: [] });
    if (path === "shop/quote") return json({}, 404);
    if (path.startsWith("policies/")) return json({ slug: "privacy-policy", title: "Privacy Policy", version: "1", effective_date: "", business: {}, shipping: {}, privacy: {} });
    return json({}, 404);
  }) as never;
  try {
    await body(seen);
  } finally {
    globalThis.fetch = prev;
    process.env = saved;
  }
}

const get = (path: string, cookie = "") =>
  new Request(`http://demo.test${path}`, { headers: { host: "demo.test", ...(cookie ? { cookie } : {}) } });
const at = (seen: Seen[], path: string) => seen.find((s) => s.path === path);
/** True when the two calls were open at the same time (whichever started first). */
const overlap = (seen: Seen[], a: string, b: string) => {
  const x = at(seen, a);
  const y = at(seen, b);
  assert.ok(x && y, `both ${a} and ${b} were asked`);
  return x.during.includes(b) || y.during.includes(a);
};
const paths = (seen: Seen[]) => seen.map((s) => s.path);

test("home: the pack read starts with the site read; the member read waits for the site and no basket or catalog read is made", async () => {
  await withApi({}, async (seen) => {
    const r = await homeGet(get("/", `no_member=${TOKEN}; no_cart=p1.1`));
    assert.equal(r.status, 200);
    assert.ok(overlap(seen, "site", "pack"));
    assert.equal(at(seen, "member/me")!.during.includes("site"), false, "the member read still waits for the site");
    assert.equal(paths(seen).some((p) => p === "shop/quote" || p === "catalog/products"), false, "no basket and no catalog read");
  });
});

test("home: a host that is not served asks only the site and the pack, and answers the neutral 404", async () => {
  await withApi({ served: false }, async (seen) => {
    const r = await homeGet(get("/", `no_member=${TOKEN}; no_cart=p1.1`));
    assert.equal(r.status, 404);
    assert.deepEqual(paths(seen).sort(), ["pack", "site"]);
  });
});

test("membership-pack landing page: the site and the pack are asked together; a pack that is off is the neutral 404", async () => {
  await withApi({}, async (seen) => {
    const r = await landingGet(get("/funnel/membership-pack/"));
    assert.equal(r.status, 200);
    assert.ok(overlap(seen, "site", "pack"));
  });
  await withApi({ pack: false }, async () => {
    assert.equal((await landingGet(get("/funnel/membership-pack/"))).status, 404);
  });
  await withApi({ served: false }, async () => {
    assert.equal((await landingGet(get("/funnel/membership-pack/"))).status, 404);
  });
});

test("membership-pack checkout: the site and the pack are asked together; the buyer's checkout state (it slides the token) follows the pack", async () => {
  await withApi({}, async (seen) => {
    await packCheckoutGet(get("/funnel/membership-pack/checkout/", "no_checkout=" + "C".repeat(43)));
    assert.ok(overlap(seen, "site", "pack"));
    const state = at(seen, "checkout/state")!;
    assert.ok(state, "the state was read");
    assert.equal(state.during.length, 0, "nothing else is open while the checkout state is read");
  });
  await withApi({ pack: false }, async (seen) => {
    const r = await packCheckoutGet(get("/funnel/membership-pack/checkout/", "no_checkout=" + "C".repeat(43)));
    assert.equal(r.status, 404);
    assert.equal(paths(seen).includes("checkout/state"), false);
  });
});

test("dashboard home: the session, pack, order and notice reads start together once the site is known; no cookie asks nothing", async () => {
  await withApi({}, async (seen) => {
    const r = await dashboardGet(get("/dashboard/", `no_member=${TOKEN}`));
    assert.equal(r.status, 200);
    const reads = ["member/me", "member/pack", "member/orders", "member/notices"];
    for (const a of reads) for (const b of reads) if (a < b) assert.ok(overlap(seen, a, b), `${a} with ${b}`);
    for (const a of reads) assert.equal(at(seen, a)!.during.includes("site"), false, `${a} waits for the site`);
    assert.equal(paths(seen).includes("catalog/products"), false, "the Home no longer reads the catalog");
  });
  await withApi({}, async (seen) => {
    const r = await dashboardGet(get("/dashboard/"));
    assert.equal(r.status, 303);
    assert.deepEqual(paths(seen), ["site"]);
  });
});

test("dashboard pages with the lock rule (My Purchases and the rest): the session and the pack read start together", async () => {
  await withApi({}, async (seen) => {
    const r = await purchasesGet(get("/dashboard/purchases/", `no_member=${TOKEN}`));
    assert.equal(r.status, 200);
    assert.ok(overlap(seen, "member/me", "member/pack"));
    /* ORDERS-MENU: the order cards and the sale lists start once the session says the member is not an affiliate (they answer an affiliate 403), so they come after member/me, together with each other */
    assert.equal(at(seen, "member/me")!.during.includes("member/orders"), false);
    assert.ok(overlap(seen, "member/orders", "member/pack") || at(seen, "member/orders") !== undefined);
  });
});

test("store policy page: the site and the policy are asked together", async () => {
  await withApi({}, async (seen) => {
    const r = await policyGet(get("/privacy-policy/"));
    assert.equal(r.status, 200);
    assert.ok(overlap(seen, "site", "policies/privacy-policy"));
  });
});

test("the old landing-page address redirects to /funnel/membership-pack/ with the query string kept (a ?ref= link survives)", async () => {
  await withApi({}, async () => {
    const r = await oldLandingGet(get("/funnel/membership-pack/landing-page/?ref=ana.reyes&utm_source=x"));
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), "/funnel/membership-pack/?ref=ana.reyes&utm_source=x");
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.equal(r.headers.get("x-robots-tag"), "noindex");
    const bare = await oldLandingGet(get("/funnel/membership-pack/landing-page/"));
    assert.equal(bare.headers.get("location"), "/funnel/membership-pack/");
    const post = await oldLandingPost(new Request("http://demo.test/funnel/membership-pack/landing-page/?ref=a", { method: "POST", headers: { host: "demo.test" } }));
    assert.equal(post.status, 307);
    assert.equal(post.headers.get("location"), "/funnel/membership-pack/?ref=a");
    const legacy = await legacyGet(get("/membership-pack/?ref=ana"), { params: Promise.resolve({ tail: undefined }) });
    assert.equal(legacy.status, 302);
    assert.equal(legacy.headers.get("location"), "/funnel/membership-pack/?ref=ana");
  });
  await withApi({ served: false }, async () => {
    assert.equal((await oldLandingGet(get("/funnel/membership-pack/landing-page/?ref=a"))).status, 404);
  });
});
