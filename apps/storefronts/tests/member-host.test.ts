import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { GET as dashHome } from "../src/app/dashboard/route.ts";
import { GET as signInGet, POST as signInPost } from "../src/app/dashboard/sign-in/route.ts";
import { POST as signOutPost } from "../src/app/dashboard/sign-out/route.ts";
import { GET as claimGet } from "../src/app/dashboard/claim/[[...rest]]/route.ts";
import { GET as accountGet } from "../src/app/dashboard/account/route.ts";
import { GET as shopApiGet } from "../src/app/dashboard/shop/api/[...path]/route.ts";
import { GET as homeGet } from "../src/app/route.ts";
import { GET as landingGet } from "../src/app/funnel/membership-pack/landing-page/route.ts";
import { memberHost } from "../src/lib/env.ts";
import { completedPost, type ObFlow } from "../src/lib/onboarding-flow.ts";
import { resetMemberHostMemo } from "../src/lib/member-host.ts";
import { resetSiteLookupCache, type Pack } from "../src/lib/django.ts";
import { SITE } from "./site.ts";

/* MEMBER-HOST-REDIRECT (z8uq9mrxth): with STOREFRONT_MEMBER_HOST set, the member routes of the member site answer a redirect to the member host
   on every other host of that site; nothing else changes. */
const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const MEMBER = "santebarleyph.com";
const ALIAS = "www.santetest.com";
const OTHER = "other-store.negosyotest.com";
const OFFICIAL = { ...SITE, id: "site_official", custom_host: MEMBER };
const ELSEWHERE = { ...SITE, id: "site_other" };

type Hosts = Record<string, "down" | "missing" | typeof SITE>;
async function withApi(hosts: Hosts, memberSetting: string | undefined, run: (lookups: string[]) => Promise<void>): Promise<void> {
  resetMemberHostMemo();
  resetSiteLookupCache();
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "STOREFRONT_MEMBER_HOST", "VERCEL"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  const lookups: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/storefront/v1/site/")) {
      const host = url.searchParams.get("host") ?? "";
      lookups.push(host);
      const answer = hosts[host] ?? "missing";
      if (answer === "down") return new Response("x", { status: 503 });
      if (answer === "missing") return Response.json({ error: {} }, { status: 404 });
      return Response.json(answer);
    }
    return Response.json({ error: {} }, { status: 404 });
  }) as typeof fetch;
  console.error = () => {};
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "", VERCEL: "" });
  if (memberSetting === undefined) delete process.env.STOREFRONT_MEMBER_HOST; else process.env.STOREFRONT_MEMBER_HOST = memberSetting;
  try { await run(lookups); } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
    resetMemberHostMemo();
    resetSiteLookupCache();
  }
}

const req = (host: string, path: string, method = "GET") => new Request(`http://${host}${path}`, {
  method, headers: { host, ...(method === "POST" ? { "content-type": "application/x-www-form-urlencoded", "sec-fetch-site": "same-origin" } : {}) },
  ...(method === "POST" ? { body: "action=request&contact=09171234567" } : {}),
});
const hosts: Hosts = { [MEMBER]: OFFICIAL, [ALIAS]: OFFICIAL, [OTHER]: ELSEWHERE };
const ctx = { params: Promise.resolve({ path: ["x"] }) };
const moved = (r: Response, status: number, to: string) => {
  assert.equal(r.status, status);
  assert.equal(r.headers.get("location"), to);
  assert.equal(r.headers.get("cache-control"), "no-store");
};

/** Served here: whatever the route answers (a signed-out page goes to its own local sign-in), it is not a send to the member host. */
const stays = (r: Response) => assert.ok(!(r.headers.get("location") ?? "").includes(MEMBER), `moved to ${r.headers.get("location")}`);

test("memberHost normalises the setting", () => {
  assert.equal(memberHost({}), "");
  assert.equal(memberHost({ STOREFRONT_MEMBER_HOST: "  " }), "");
  assert.equal(memberHost({ STOREFRONT_MEMBER_HOST: "SanteBarleyPH.com" }), "santebarleyph.com");
  assert.equal(memberHost({ STOREFRONT_MEMBER_HOST: "https://SanteBarleyPH.com.:443/dash" }), "santebarleyph.com");
  assert.equal(memberHost({ STOREFRONT_MEMBER_HOST: "santebarleyph.com:8443" }), "santebarleyph.com");
  assert.equal(memberHost({ STOREFRONT_MEMBER_HOST: "not a host" }), "");
});

test("an alias host of the member site: GET is a 308 to the member host with path and query", async () => {
  await withApi(hosts, MEMBER, async () => {
    moved(await accountGet(req(ALIAS, "/dashboard/account/?x=1")), 308, `https://${MEMBER}/dashboard/account/?x=1`);
    moved(await dashHome(req(ALIAS, "/dashboard/")), 308, `https://${MEMBER}/dashboard/`);
    moved(await signInGet(req(ALIAS, "/dashboard/sign-in/?next=a")), 308, `https://${MEMBER}/dashboard/sign-in/?next=a`);
    moved(await claimGet(req(ALIAS, "/dashboard/claim/abc")), 308, `https://${MEMBER}/dashboard/claim/abc`);
    moved(await shopApiGet(req(ALIAS, "/dashboard/shop/api/x?y=2"), ctx as never), 308, `https://${MEMBER}/dashboard/shop/api/x?y=2`);
  });
});

test("an alias host of the member site: POST is a 303", async () => {
  await withApi(hosts, MEMBER, async () => {
    moved(await signInPost(req(ALIAS, "/dashboard/sign-in/", "POST")), 303, `https://${MEMBER}/dashboard/sign-in/`);
    moved(await signOutPost(req(ALIAS, "/dashboard/sign-out/", "POST")), 303, `https://${MEMBER}/dashboard/sign-out/`);
  });
});

test("the member host itself is served as today, with no member-site lookup", async () => {
  await withApi(hosts, MEMBER, async (lookups) => {
    const r = await signInGet(req(MEMBER, "/dashboard/sign-in/"));
    stays(r);
    assert.deepEqual(lookups, [MEMBER]); // only the request's own site lookup
  });
});

test("another site's host is never redirected", async () => {
  await withApi(hosts, MEMBER, async () => {
    const r = await accountGet(req(OTHER, "/dashboard/account/"));
    stays(r);
  });
});

test("home and funnel routes on the alias host are served, not redirected", async () => {
  await withApi(hosts, MEMBER, async () => {
    for (const r of [await homeGet(req(ALIAS, "/")), await landingGet(req(ALIAS, "/funnel/membership-pack/landing-page/"))]) {
      stays(r);
    }
  });
});

test("setting unset: no redirect anywhere, and no extra lookup", async () => {
  for (const unset of [undefined, ""]) {
    await withApi(hosts, unset, async (lookups) => {
      const r = await accountGet(req(ALIAS, "/dashboard/account/?x=1"));
      stays(r);
      assert.deepEqual(lookups, [ALIAS]);
      const s = await signInPost(req(ALIAS, "/dashboard/sign-in/", "POST"));
      assert.notEqual(s.headers.get("location"), `https://${MEMBER}/dashboard/sign-in/`);
    });
  }
});

test("member-host lookup unavailable or not served: no redirect", async () => {
  for (const answer of ["down", "missing"] as const) {
    await withApi({ ...hosts, [MEMBER]: answer }, MEMBER, async () => {
      const r = await accountGet(req(ALIAS, "/dashboard/account/"));
      stays(r);
    });
  }
});

test("member host known-good, then down: alias hosts still redirect while the answer is fresh; once it is stale they do not", async () => {
  const state: Hosts = { ...hosts };
  await withApi(state, MEMBER, async () => {
    moved(await accountGet(req(ALIAS, "/dashboard/account/")), 308, `https://${MEMBER}/dashboard/account/`);
    state[MEMBER] = "down";
    for (let i = 0; i < 2; i++) moved(await accountGet(req(ALIAS, "/dashboard/account/")), 308, `https://${MEMBER}/dashboard/account/`); // within 60 s
    const realNow = Date.now;
    Date.now = () => realNow() + 6 * 60 * 1000; // past the memo (5 min) and the last-good answer (60 s)
    try { stays(await accountGet(req(ALIAS, "/dashboard/account/"))); } finally { Date.now = realNow; }
  });
});

test("the member site id is remembered for a while: one lookup of the member host for many requests", async () => {
  await withApi(hosts, MEMBER, async (lookups) => {
    await accountGet(req(ALIAS, "/dashboard/account/"));
    await accountGet(req(ALIAS, "/dashboard/purchases/"));
    assert.equal(lookups.filter((h) => h === MEMBER).length, 1);
  });
});

const PACK: Pack = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" }, payment_accounts: [] };
function completion(host: string, site: typeof SITE): ObFlow {
  const fetchImpl = () => Promise.resolve(Response.json({ result: "issued", session_token: "S".repeat(43) }));
  return {
    site, pack: PACK, host, visitor_ip: "", token: "T".repeat(43), request: req(host, "/funnel/membership-pack/completed/", "POST"),
    calls: { env: { apiBase: "http://api.test", secret }, fetchImpl: fetchImpl as never, log: () => {} },
  };
}

test("onboarding completion on an alias host: no session cookie, checkout cookie cleared, 303 to the member host sign-in", async () => {
  await withApi(hosts, MEMBER, async () => {
    const r = (await completedPost(completion(ALIAS, OFFICIAL)))!;
    moved(r, 303, `https://${MEMBER}/dashboard/sign-in/`);
    const cookies = r.headers.getSetCookie().join("\n");
    assert.doesNotMatch(cookies, /no_member=S/);
    assert.match(cookies, /no_checkout=; .*Max-Age=0/);
  });
});

test("onboarding completion keeps today's behaviour on the member host, for another site, and with the setting unset", async () => {
  const cases: [string | undefined, string, typeof SITE][] = [[MEMBER, MEMBER, OFFICIAL], [MEMBER, OTHER, ELSEWHERE], [undefined, ALIAS, OFFICIAL]];
  for (const [setting, host, site] of cases) {
    await withApi(hosts, setting, async () => {
      const r = (await completedPost(completion(host, site)))!;
      assert.equal(r.headers.get("location"), "/dashboard/");
      assert.match(r.headers.getSetCookie().join("\n"), /no_member=S{43}/);
    });
  }
});
