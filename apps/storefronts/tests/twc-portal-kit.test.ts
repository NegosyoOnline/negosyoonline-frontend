/* TWC-ONLY-LOOK (ClickUp z8uq9mu954), B2-reduced and B3: the buyer portal, the "We're updating the site." page and the cookie notice wear the TWC look
   on the member site (by site id) and keep the Santé look on every other store; the README documents the member settings. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { resetSiteLookupCache } from "../src/lib/django.ts";
import { metaPage } from "../src/lib/meta.ts";
import { homeGet } from "../src/lib/portal-flow.ts";
import { resetMemberHostMemo } from "../src/lib/member-host.ts";
import { siteUnavailable } from "../src/views/neutral.ts";
import { ordersDocument, portalSignInDocument, signInModel } from "../src/views/sante/portal.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const PORTAL_SITE = { display_name: "Demo Store", accent_color: "#0a7d3c", closes_at: null, banner: "This store is not taking orders." };
const ORDERS = { cards: [], closes_at: null, banner: "" };
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");

test("portal: the member site (TWC) gets the TWC logo, navy and member-twc.css; another store keeps the Santé bar", () => {
  for (const make of [
    (twc: boolean) => portalSignInDocument(PORTAL_SITE, signInModel(), twc).value,
    (twc: boolean) => ordersDocument(PORTAL_SITE, ORDERS, twc).value,
  ]) {
    const twc = make(true);
    assert.match(twc, /twc-logo-horizontal-light\.svg/);
    assert.match(twc, /css\/member-twc\.css/);
    assert.match(twc, /<body class="twc-brand">/);
    assert.match(twc, /--accent:#1a237e/);
    assert.match(twc, /<title>[^<]*Techno Wealth Creators<\/title>/);
    assert.doesNotMatch(twc, /navbar-logo\.webp|Santé International|Demo Store/);
    const other = make(false);
    assert.match(other, /navbar-logo\.webp/);
    assert.match(other, /alt="Santé International"/);
    assert.match(other, /--accent:#0a7d3c/);
    assert.match(other, /Demo Store/);
    assert.doesNotMatch(other, /twc-brand|member-twc|twc-logo/);
  }
});

test("portal flow: with the member host set, the site found by id is TWC; with it unset, or another site, the Santé look stays", async () => {
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "STOREFRONT_MEMBER_HOST", "STOREFRONT_MEMBER_SITE_HOST", "VERCEL"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  const run = async (member: Record<string, string>, memberSiteId: string): Promise<string> => {
    resetSiteLookupCache();
    resetMemberHostMemo();
    Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "", VERCEL: "",
      STOREFRONT_MEMBER_HOST: "", STOREFRONT_MEMBER_SITE_HOST: "", ...member });
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/portal/site")) return Response.json(PORTAL_SITE);
      if (url.includes("/storefront/v1/site/")) {
        const host = new URL(url).searchParams.get("host") ?? (JSON.parse(String(init?.body ?? "{}")) as { host?: string }).host ?? "";
        return Response.json({ ...SITE, id: host.startsWith("member.") ? memberSiteId : "site_1" });
      }
      return Response.json({ error: {} }, { status: 404 });
    }) as typeof fetch;
    console.error = () => {};
    const request = new Request("http://shop.negosyotest.com/portal/", { headers: { host: "shop.negosyotest.com" } });
    return (await homeGet(request)).text();
  };
  try {
    const set = { STOREFRONT_MEMBER_HOST: "dash.twctest.com", STOREFRONT_MEMBER_SITE_HOST: "member.negosyotest.com" };
    assert.match(await run(set, "site_1"), /twc-brand/); // the store's site id is the member site's
    assert.match(await run(set, "site_other"), /navbar-logo\.webp/); // another site than the member site
    assert.match(await run({}, "site_1"), /navbar-logo\.webp/); // no member host set
  } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
    resetSiteLookupCache();
    resetMemberHostMemo();
  }
});

test("503 page: the button is the TWC navy only when asked; otherwise the Santé green, and the page stays neutral", async () => {
  const twc = await siteUnavailable("/dashboard/", true).text();
  assert.match(twc, /--btn:#1a237e/);
  assert.doesNotMatch(twc, /<script/i);
  const other = await siteUnavailable("/dashboard/").text();
  assert.match(other, /--btn:#0b5d34/);
  assert.doesNotMatch(other, /#1a237e/);
});

test("cookie notice: navy only when twc: true is passed; the Santé green otherwise, even on a member_site-stamped site (funnels)", () => {
  const site = { ...SITE, meta_pixel_id: "123456789012345" }; // a made-up number, not a real Pixel
  const req = () => new Request("https://shop.negosyotest.com/");
  const base = { host: "shop.negosyotest.com", env: { apiBase: "http://api.test", secret }, events: ["PageView" as const] };
  const navy = /--sante-green:#1a237e;--sante-green-dark:#0d1b6e;/;
  assert.doesNotMatch(metaPage({ ...base, request: req(), site: { ...site, member_site: true } }).markup.value, navy);
  assert.match(metaPage({ ...base, request: req(), site, twc: true }).markup.value, navy);
  assert.doesNotMatch(metaPage({ ...base, request: req(), site: { ...site, member_site: true }, twc: false }).markup.value, navy);
  const other = metaPage({ ...base, request: req(), site }).markup.value;
  assert.doesNotMatch(other, /#1a237e/);
  assert.match(other, /var\(--sante-green,#03572d\)/);
});

test("member-twc.css re-declares the Tailwind primary scale on the body, so the utilities turn navy too", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "member-twc.css"), "utf8");
  assert.match(css, /body\.twc-brand \{\s*--color-primary-900: var\(--sante-green-dark\);[^}]*--color-primary-600: var\(--sante-green\);[^}]*--color-primary-700: var\(--sante-green-hover\);/);
  const tokens = readFileSync(path.join(PUBLIC, "css", "sante-tokens.css"), "utf8");
  assert.match(tokens, /:root \{[^}]*--color-primary-600: var\(--sante-green\)/); // why: it resolves at :root without the body copy
});

test("README documents the member settings with the local defaults", () => {
  const readme = readFileSync(path.join(import.meta.dirname, "..", "README.md"), "utf8");
  assert.match(readme, /\| `STOREFRONT_MEMBER_HOST` \|[^\n]*`dash\.twctest\.com`/);
  assert.match(readme, /\| `STOREFRONT_MEMBER_SITE_HOST` \|[^\n]*`www\.twctest\.com`/);
  assert.match(readme, /^STOREFRONT_MEMBER_HOST=dash\.twctest\.com$/m);
  assert.match(readme, /^STOREFRONT_MEMBER_SITE_HOST=www\.twctest\.com$/m);
  assert.doesNotMatch(readme, /santetest\.com/);
});
