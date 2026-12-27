/* The link preview of the TWC member site's dashboard (ClickUp z8uq9myu5g, ruling DASH-LINK-PREVIEW): share tags on the signed-out
   sign-in page, and a robots.txt group that lets Messenger's crawler reach it through the two redirects. Every other store is unchanged. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GET as homeGet } from "../src/app/route.ts";
import { GET as dashGet } from "../src/app/dashboard/route.ts";
import { GET as signInGet, POST as signInPost } from "../src/app/dashboard/sign-in/route.ts";
import { GET as robotsGet } from "../src/app/robots.txt/route.ts";
import { GET as saleGet } from "../src/app/funnel/upgrade-sale/route.ts";
import { assetVersions } from "../src/lib/assets.ts";
import { resetMemberHostMemo } from "../src/lib/member-host.ts";
import { resetSiteLookupCache } from "../src/lib/django.ts";
import { PRIVATE_PREFIXES } from "../src/lib/seo.ts";
import { chrome, signInDocument, signInModel } from "../src/views/sante/member.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const DASH = "dash.twcako.com";
const FRONT = "twcako.com";
const WWW = "www.twcako.com";
const OTHER = "other-store.example.test";
const TWC = { ...SITE, id: "site_twc", display_name: "Santé Barley PH", custom_host: FRONT };
const ELSE = { ...SITE, id: "site_else", display_name: "Else Store" };
const PACK = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 1, label: "v1.0", effective_date: "2026-11-01" }, payment_accounts: [] };
const SITES: Record<string, typeof SITE> = { [FRONT]: TWC, [WWW]: TWC, [OTHER]: ELSE };
const NAMES = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "STOREFRONT_MEMBER_HOST", "STOREFRONT_MEMBER_SITE_HOST", "VERCEL"];

async function withApi<T>(run: () => Promise<T>): Promise<T> {
  resetMemberHostMemo();
  resetSiteLookupCache();
  const before = { fetch: globalThis.fetch, error: console.error, env: NAMES.map((n) => process.env[n]) };
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/storefront/v1/site/")) {
      const site = SITES[url.searchParams.get("host") ?? ""];
      return site ? Response.json(site) : Response.json({ error: {} }, { status: 404 });
    }
    if (url.pathname.endsWith("/storefront/v1/pack/")) return Response.json(PACK);
    if (url.pathname.endsWith("/storefront/v1/member/me/")) return Response.json({ error: { code: "unauthenticated", message: "x" } }, { status: 401 });
    return Response.json({ error: {} }, { status: 404 });
  }) as typeof fetch;
  console.error = () => {};
  Object.assign(process.env, {
    STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "",
    STOREFRONT_MEMBER_HOST: DASH, STOREFRONT_MEMBER_SITE_HOST: FRONT, VERCEL: "",
  });
  try { return await run(); } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    NAMES.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
    resetMemberHostMemo();
    resetSiteLookupCache();
  }
}

const AGENT = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const req = (host: string, p: string) => new Request(`https://${host}${p}`, { headers: { host, "user-agent": AGENT } });
const meta = (page: string, key: string) => page.match(new RegExp(`<meta ${key} content="([^"]*)"`))?.[1];

const TITLE = "TWCako Dashboard";
const DESCRIPTION = "Log in using your registered mobile number.";
const ALT = "TWCako Dashboard. Log in using your registered mobile number.";
const FILE = "img/twc-dashboard-share-1200x630.jpg";
const SHARE = /property="og:|name="twitter:/;

function expectTags(page: string, host: string): void {
  const image = `https://${host}/assets/sante/${FILE}?v=${assetVersions()[FILE]}`;
  const expected: [string, string][] = [
    ['property="og:type"', "website"],
    ['property="og:site_name"', "Techno Wealth Creators"],
    ['property="og:title"', TITLE],
    ['property="og:description"', DESCRIPTION],
    ['property="og:url"', `https://${host}/dashboard/sign-in/`],
    ['property="og:image"', image],
    ['property="og:image:width"', "1200"],
    ['property="og:image:height"', "630"],
    ['property="og:image:type"', "image/jpeg"],
    ['property="og:image:alt"', ALT],
    ['name="twitter:card"', "summary_large_image"],
    ['name="twitter:title"', TITLE],
    ['name="twitter:description"', DESCRIPTION],
    ['name="twitter:image"', image],
    ['name="twitter:image:alt"', ALT],
  ];
  for (const [key, value] of expected) assert.equal(meta(page, key), value, key);
  assert.equal(page.match(/property="og:image"/g)?.length, 1);
}

test("TWC sign-in: every share tag, absolute on the served host, and the page stays noindex", async () => {
  await withApi(async () => {
    const response = await signInGet(req(DASH, "/dashboard/sign-in/"));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-robots-tag"), "noindex");
    const page = await response.text();
    expectTags(page, DASH);
    assert.match(page, /<meta name="robots" content="noindex">/);
    assert.ok(page.indexOf('property="og:image"') < page.indexOf("</head>"));
  });
});

test("TWC sign-in: ?next= and other query values change nothing in the tags", async () => {
  await withApi(async () => {
    for (const query of ["?next=orders", "?next=account&fbclid=abc", "?next=%22%3E%3Cscript%3E"]) {
      expectTags(await (await signInGet(req(DASH, `/dashboard/sign-in/${query}`))).text(), DASH);
    }
  });
});

test("the member host's / reaches the tags through the two redirects, which are unchanged", async () => {
  await withApi(async () => {
    const root = await homeGet(req(DASH, "/"));
    assert.equal(root.status, 308);
    assert.equal(root.headers.get("location"), "/dashboard/");
    const home = await dashGet(req(DASH, "/dashboard/"));
    assert.equal(home.headers.get("location"), "/dashboard/sign-in/");
    expectTags(await (await signInGet(req(DASH, "/dashboard/sign-in/"))).text(), DASH);
  });
});

test("an alias host of the member site is sent to the member host, where the tags are", async () => {
  await withApi(async () => {
    const moved = await signInGet(req(WWW, "/dashboard/sign-in/"));
    assert.equal(moved.status, 308);
    const to = new URL(moved.headers.get("location") ?? "");
    assert.equal(to.href, `https://${DASH}/dashboard/sign-in/`);
    expectTags(await (await signInGet(req(to.host, to.pathname))).text(), DASH);
  });
});

test("the POST steps and other stores carry no share tags; a caller that passes none gets the same document", async () => {
  await withApi(async () => {
    const posted = await signInPost(new Request(`https://${DASH}/dashboard/sign-in/`, {
      method: "POST", headers: { host: DASH, "sec-fetch-site": "same-origin", "content-type": "application/x-www-form-urlencoded" }, body: "action=restart",
    }));
    assert.equal(posted.status, 200);
    assert.doesNotMatch(await posted.text(), SHARE);
    const other = await signInGet(req(OTHER, "/dashboard/sign-in/"));
    assert.equal(other.status, 200);
    assert.equal(other.headers.get("x-robots-tag"), "noindex");
    const page = await other.text();
    assert.doesNotMatch(page, SHARE);
    assert.doesNotMatch(page, /twc-dashboard-share/);
    assert.equal(page, signInDocument(chrome(ELSE), signInModel()).value);
  });
});

test("the funnel share tags of the member site are not the dashboard's", async () => {
  await withApi(async () => {
    const page = await (await saleGet(req(FRONT, "/funnel/upgrade-sale/"))).text();
    assert.equal(meta(page, 'property="og:title"'), "Santé Business Upgrade Sale");
    assert.doesNotMatch(page, /twc-dashboard-share|TWCako Dashboard/);
  });
});

const defaultRobots = (host: string): string =>
  ["User-agent: *", "Allow: /", ...PRIVATE_PREFIXES.map((p) => `Disallow: ${p}`), "", `Sitemap: https://${host}/sitemap.xml`, ""].join("\n");

/* The rule a crawler applies inside one group: the longest matching path wins, Allow on a tie, allowed when none matches. */
function allowed(robots: string, agent: string, urlPath: string): boolean {
  const groups = robots.split("\n\n").map((g) => g.split("\n"));
  const group = groups.find((g) => g[0] === `User-agent: ${agent}`) ?? [];
  let best = { length: -1, allow: true };
  for (const line of group.slice(1)) {
    const [kind, rule] = line.split(": ");
    const matches = rule.endsWith("$") ? urlPath === rule.slice(0, -1) : urlPath.startsWith(rule);
    if (matches && (rule.length > best.length || (rule.length === best.length && kind === "Allow"))) best = { length: rule.length, allow: kind === "Allow" };
  }
  return best.allow;
}

test("robots.txt of the member site: the * group unchanged, and a facebookexternalhit group that repeats every Disallow", async () => {
  await withApi(async () => {
    for (const host of [DASH, FRONT, WWW]) {
      const text = await (await robotsGet(req(host, "/robots.txt"))).text();
      assert.equal(text, [
        "User-agent: *", "Allow: /", ...PRIVATE_PREFIXES.map((p) => `Disallow: ${p}`), "",
        "User-agent: facebookexternalhit", "Allow: /dashboard/$", "Allow: /dashboard/sign-in/", ...PRIVATE_PREFIXES.map((p) => `Disallow: ${p}`), "",
        `Sitemap: https://${host}/sitemap.xml`, "",
      ].join("\n"), host);
      for (const p of ["/", "/dashboard/", "/dashboard/sign-in/", `/assets/sante/${FILE}`]) assert.equal(allowed(text, "facebookexternalhit", p), true, p);
      for (const p of ["/dashboard/account/", "/dashboard/shop/", "/dashboard/purchases/", "/dashboard/sign-out/", "/checkout/", "/portal/", "/chat/"]) {
        assert.equal(allowed(text, "facebookexternalhit", p), false, p);
      }
      for (const p of ["/dashboard/", "/dashboard/sign-in/"]) assert.equal(allowed(text, "*", p), false, p);
    }
  });
});

test("robots.txt of another store is byte for byte what it was", async () => {
  await withApi(async () => {
    assert.equal(await (await robotsGet(req(OTHER, "/robots.txt"))).text(), defaultRobots(OTHER));
  });
});

test("the dashboard share image is a 1200x630 JPEG with no metadata, under 300 KB", () => {
  const bytes = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", ...FILE.split("/")));
  assert.ok(bytes.length < 300 * 1024);
  assert.equal(bytes[0], 0xff);
  assert.equal(bytes[1], 0xd8);
  let i = 2, w = 0, h = 0;
  while (i < bytes.length) {
    const marker = bytes[i + 1];
    assert.ok(marker !== 0xe1 && marker !== 0xe2 && marker !== 0xed, "no Exif, ICC or Photoshop block");
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) { h = bytes.readUInt16BE(i + 5); w = bytes.readUInt16BE(i + 7); break; }
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  assert.deepEqual([w, h], [1200, 630]);
});
