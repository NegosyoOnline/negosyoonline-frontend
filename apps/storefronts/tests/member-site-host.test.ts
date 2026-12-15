/* TWC-DASH-SUBDOMAIN (ClickUp z8uq9mte7t, round 2): STOREFRONT_MEMBER_SITE_HOST names the member site's own public host, because the API cannot
   resolve the member host (dash.twcako.com). A request on the member host is looked up as that host; the member routes of the front site go to the
   member host (http locally, https when secure); the member host's "/" is the dashboard; the front site's Login links are absolute; the app's
   manifest and worker are offered on the member host only; the member site's sign-in and dashboard carry the TWC brand. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { GET as homeGet } from "../src/app/route.ts";
import { GET as aboutGet } from "../src/app/about/route.ts";
import { GET as dashGet } from "../src/app/dashboard/route.ts";
import { GET as signInGet } from "../src/app/dashboard/sign-in/route.ts";
import { POST as signOutPost } from "../src/app/dashboard/sign-out/route.ts";
import { GET as packGet } from "../src/app/funnel/membership-pack/route.ts";
import { GET as checkoutGet } from "../src/app/funnel/membership-pack/checkout/route.ts";
import { GET as saleGet } from "../src/app/funnel/upgrade-sale/route.ts";
import { GET as faviconGet } from "../src/app/favicon.ico/route.ts";
import { GET as offlineGet } from "../src/app/dashboard/offline/route.ts";
import { GET as manifestGet } from "../src/app/manifest.webmanifest/route.ts";
import { memberHost, memberSiteHost } from "../src/lib/env.ts";
import { siteFor, siteLookup } from "../src/lib/site.ts";
import { resetMemberHostMemo } from "../src/lib/member-host.ts";
import { resetSiteLookupCache } from "../src/lib/django.ts";
import { chrome, homeDocument, signInDocument, signInModel } from "../src/views/sante/member.ts";
import { html } from "../src/lib/html.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const DASH = "dash.twcako.com";
const FRONT = "twcako.com";
const WWW = "www.twcako.com";
const OTHER = "other-store.example.test";
const TWC = { ...SITE, id: "site_twc", display_name: "Santé Barley PH", accent_color: "#0aa14a", custom_host: FRONT };
const ELSE = { ...SITE, id: "site_else", display_name: "Else Store", accent_color: "#112233" };
const PACK = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 1, label: "v1.0", effective_date: "2026-11-01" }, payment_accounts: [] };
const SITES: Record<string, typeof SITE> = { [FRONT]: TWC, [WWW]: TWC, [OTHER]: ELSE };
const NAMES = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "STOREFRONT_MEMBER_HOST", "STOREFRONT_MEMBER_SITE_HOST", "VERCEL"];

async function withEnv<T>(env: { member?: string; siteHost?: string; aliases?: string }, run: (lookups: string[]) => Promise<T>): Promise<T> {
  resetMemberHostMemo();
  resetSiteLookupCache();
  const before = { fetch: globalThis.fetch, error: console.error, env: NAMES.map((n) => process.env[n]) };
  const lookups: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/storefront/v1/site/")) {
      const host = url.searchParams.get("host") ?? "";
      lookups.push(host);
      const site = SITES[host];
      return site ? Response.json(site) : Response.json({ error: {} }, { status: 404 }); // dash.twcako.com is not resolved by the API
    }
    if (url.pathname.endsWith("/storefront/v1/pack/")) return Response.json(PACK);
    if (url.pathname.endsWith("/storefront/v1/member/me/")) return Response.json({ error: { code: "unauthenticated", message: "x" } }, { status: 401 });
    return Response.json({ error: {} }, { status: 404 });
  }) as typeof fetch;
  console.error = () => {};
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: env.aliases ?? "", VERCEL: "" });
  for (const [name, value] of [["STOREFRONT_MEMBER_HOST", env.member], ["STOREFRONT_MEMBER_SITE_HOST", env.siteHost]] as const) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
  try { return await run(lookups); } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    NAMES.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
    resetMemberHostMemo();
    resetSiteLookupCache();
  }
}

const SET = { member: DASH, siteHost: FRONT };
const req = (host: string, p: string, opts: { proto?: "http" | "https"; method?: string } = {}) =>
  new Request(`${opts.proto ?? "https"}://${host}${p}`, { method: opts.method ?? "GET", headers: { host, ...(opts.method === "POST" ? { "sec-fetch-site": "same-origin", "content-type": "application/x-www-form-urlencoded" } : {}) }, ...(opts.method === "POST" ? { body: "" } : {}) });

test("memberSiteHost normalises like the member host", () => {
  assert.equal(memberSiteHost({}), "");
  assert.equal(memberSiteHost({ STOREFRONT_MEMBER_SITE_HOST: " HTTPS://TWCako.com:443/x " }), "twcako.com");
  assert.equal(memberSiteHost({ STOREFRONT_MEMBER_SITE_HOST: "not a host" }), "");
  assert.equal(memberHost({ STOREFRONT_MEMBER_HOST: "dash.twcako.com" }), "dash.twcako.com");
});

test("(1) a request on the member host is looked up as STOREFRONT_MEMBER_SITE_HOST; the member site is that site", async () => {
  await withEnv(SET, async (lookups) => {
    const res = await signInGet(req(DASH, "/dashboard/sign-in/"));
    assert.equal(res.status, 200);
    assert.ok(lookups.includes(FRONT) && !lookups.includes(DASH), lookups.join());
    assert.match(await res.text(), /Member Login/);
  });
});

test("(1) with the site host unset the member host is looked up as itself, exactly as before", async () => {
  await withEnv({ member: DASH }, async (lookups) => {
    const res = await signInGet(req(DASH, "/dashboard/sign-in/"));
    assert.equal(res.status, 404); // the API cannot resolve it: nothing is served
    assert.deepEqual(lookups, [DASH]);
  });
  await withEnv({}, async (lookups) => {
    await signInGet(req(WWW, "/dashboard/sign-in/"));
    assert.deepEqual(lookups, [WWW]);
  });
});

test("(1) STOREFRONT_HOST_ALIASES keep working next to it, for another host and for the site host", async () => {
  await withEnv({ ...SET, aliases: `local.twctest.test=${OTHER}` }, async (lookups) => {
    assert.equal((await aboutGet(req("local.twctest.test", "/about/"))).status, 404); // an other store, aliased: not the TWC site
    assert.ok(lookups.includes(OTHER));
  });
  await withEnv({ member: DASH, siteHost: "www.twctest.com", aliases: `www.twctest.com=${FRONT}` }, async (lookups) => {
    assert.equal((await signInGet(req(DASH, "/dashboard/sign-in/"))).status, 200);
    assert.ok(lookups.includes(FRONT));
  });
});

test("(2) member routes on the front hosts go to the member host: https when the request is secure, http locally, with the local port", async () => {
  await withEnv(SET, async () => {
    for (const host of [FRONT, WWW]) {
      const r = await signInGet(req(host, "/dashboard/sign-in/?next=a"));
      assert.equal(r.status, 308);
      assert.equal(r.headers.get("location"), `https://${DASH}/dashboard/sign-in/?next=a`);
    }
    const local = await dashGet(req("www.twctest.com:3466", "/dashboard/", { proto: "http" }));
    assert.equal(local.status, 404); // not a served host in this test
  });
  await withEnv({ member: "dash.twctest.com", siteHost: "www.twctest.com", aliases: `www.twctest.com=${FRONT}` }, async () => {
    const r = await dashGet(req("www.twctest.com:3466", "/dashboard/", { proto: "http" }));
    assert.equal(r.status, 308);
    assert.equal(r.headers.get("location"), "http://dash.twctest.com:3466/dashboard/");
    const post = await signOutPost(req("www.twctest.com:3466", "/dashboard/sign-out/", { proto: "http", method: "POST" }));
    assert.equal(post.status, 303);
    assert.equal(post.headers.get("location"), "http://dash.twctest.com:3466/dashboard/sign-out/");
    const behindProxy = new Request("http://www.twctest.com:3466/dashboard/", { headers: { host: "www.twctest.com:3466", "x-forwarded-proto": "https" } });
    assert.equal((await dashGet(behindProxy)).headers.get("location"), "https://dash.twctest.com:3466/dashboard/");
  });
});

test("(3) the member host's \"/\" is the dashboard (308); no other host, no other site, no setting: the home as before", async () => {
  await withEnv(SET, async () => {
    const r = await homeGet(req(DASH, "/"));
    assert.equal(r.status, 308);
    assert.equal(r.headers.get("location"), "/dashboard/");
    assert.equal((await homeGet(req(WWW, "/"))).status, 200);
    assert.equal((await homeGet(req(FRONT, "/"))).status, 200);
    assert.equal((await homeGet(req(OTHER, "/"))).status, 200);
  });
  await withEnv({}, async () => assert.equal((await homeGet(req(WWW, "/"))).status, 200));
  /* a signed-out visitor of /dashboard/ on the member host goes to the sign-in page, not back to "/" (which would loop) */
  await withEnv(SET, async () => {
    const dash = await dashGet(req(DASH, "/dashboard/"));
    assert.equal(dash.headers.get("location"), "/dashboard/sign-in/");
  });
  await withEnv({ member: DASH }, async () => assert.notEqual((await dashGet(req(WWW, "/dashboard/"))).headers.get("location"), "/dashboard/sign-in/"));
});

test("(4) the front site's Login link is absolute to the member host; relative when the page is on the member host (with no member host set there is no TWC page at all)", async () => {
  await withEnv(SET, async () => {
    for (const host of [WWW, FRONT]) {
      const page = await (await homeGet(req(host, "/"))).text();
      assert.match(page, new RegExp(`<a class="twc-login" href="https://${DASH.replace(/\./g, "\\.")}/dashboard/sign-in/">Login</a>`), host);
      assert.doesNotMatch(page, /href="\/dashboard\/sign-in\/"/);
    }
    const about = await (await aboutGet(req(DASH, "/about/"))).text();
    assert.match(about, /<a class="twc-login" href="\/dashboard\/sign-in\/">Login<\/a>/); // already on the member host: relative
  });
  await withEnv({ ...SET, aliases: `www.twctest.com=${FRONT}` }, async () => {
    const local = await (await homeGet(new Request("http://www.twctest.com:3466/", { headers: { host: "www.twctest.com:3466" } }))).text();
    assert.match(local, /href="http:\/\/dash\.twcako\.com:3466\/dashboard\/sign-in\/">Login</); // http on http, with the local port
  });
});

test("(5) the manifest link, theme tags and worker registration are on member-host pages only; unset: nowhere", async () => {
  await withEnv(SET, async () => {
    const tags = /rel="manifest"|theme-color|apple-mobile-web-app|app-loader/;
    assert.doesNotMatch(await (await homeGet(req(WWW, "/"))).text(), tags);
    assert.doesNotMatch(await (await aboutGet(req(FRONT, "/about/"))).text(), tags);
    const signIn = await (await signInGet(req(DASH, "/dashboard/sign-in/"))).text();
    assert.match(signIn, /<link rel="manifest" href="\/manifest\.webmanifest">/);
    assert.match(signIn, /apple-mobile-web-app-title" content="TWC"/);
    assert.equal((await manifestGet(req(DASH, "/manifest.webmanifest"))).status, 200);
    assert.equal((await manifestGet(req(WWW, "/manifest.webmanifest"))).status, 404);
    const manifest = await (await manifestGet(req(DASH, "/manifest.webmanifest"))).json() as { start_url: string; scope: string };
    assert.equal(manifest.start_url, "/dashboard/");
    assert.equal(manifest.scope, "/");
  });
  await withEnv({}, async () => {
    assert.doesNotMatch(await (await signInGet(req(WWW, "/dashboard/sign-in/"))).text(), /rel="manifest"|apple-mobile-web-app|app-loader/);
    assert.equal((await manifestGet(req(WWW, "/manifest.webmanifest"))).status, 404);
  });
});

test("(6) the sign-in page and the dashboard chrome carry TWC for the member site; Santé and other stores are unchanged", async () => {
  await withEnv(SET, async () => {
    const page = await (await signInGet(req(DASH, "/dashboard/sign-in/"))).text();
    assert.match(page, /<title>Member Login \| Techno Wealth Creators<\/title>/);
    assert.match(page, /<img src="\/assets\/sante\/img\/twc-logo-horizontal-light\.svg\?v=[0-9a-f]{8}" alt="Techno Wealth Creators"/);
    assert.match(page, /css\/member-twc\.css/);
    assert.match(page, /<body class="twc-brand">/);
    assert.match(page, /--accent:#1a237e/);
    assert.doesNotMatch(page, /navbar-logo|Santé International|Santé Barley PH/);
    const other = await (await signInGet(req(OTHER, "/dashboard/sign-in/"))).text();
    assert.match(other, /Member Login \| Else Store/);
    assert.match(other, /navbar-logo/);
    assert.doesNotMatch(other, /twc-brand|member-twc|twc-logo/);
  });
  await withEnv({}, async () => {
    const plain = await (await signInGet(req(WWW, "/dashboard/sign-in/"))).text();
    assert.match(plain, /Member Login \| Santé Barley PH/);
    assert.match(plain, /navbar-logo/);
    assert.doesNotMatch(plain, /twc-brand|member-twc/);
  });
  /* the dashboard chrome follows the same flag */
  const twcDash = homeDocument(chrome({ ...TWC, member_site: true } as never), "Juan", html`<p>hi</p>`).value;
  assert.match(twcDash, /<body class="mem twc-brand">/);
  assert.match(twcDash, /<title>Home \| Techno Wealth Creators<\/title>/);
  assert.match(twcDash, /twc-logo-horizontal-light\.svg/);
  assert.match(twcDash, /Techno Wealth Creators\. All rights reserved/);
  const santeDash = homeDocument(chrome(TWC as never), "Juan", html`<p>hi</p>`).value;
  assert.match(santeDash, /navbar-logo/);
  assert.doesNotMatch(santeDash, /twc-brand|member-twc/);
});

test("(7) SIGNIN-NO-LEGAL-CARD: the member host's signed-out pages have no registration card but keep the footer bottom; other hosts keep the card", async () => {
  const biz = { registered_name: "Nena Santos Trading", tin: "1", dti_business_number: "1234567", contact_email: "hello@demo-store.example.test", contact_mobile: "09171234567", has_seal: true };
  const policy = [{ label: "Privacy Policy", path: "/privacy/" }];
  await withEnv(SET, async () => {
    const page = await (await signInGet(req(DASH, "/dashboard/sign-in/"))).text();
    assert.doesNotMatch(page, /footer-registration|Registered business|DTI registration no\./);
    assert.match(page, /footer-copyright/);
  });
  const site = { ...SITE, business: biz, policy_links: policy };
  const doc = (member: boolean) => signInDocument(chrome({ ...site, ...(member ? { member_site: true } : {}) } as never), signInModel()).value;
  const twc = doc(true);
  assert.doesNotMatch(twc, /footer-registration|footer-seal|Registered business/);
  assert.match(twc, /footer-copyright/);
  assert.match(twc, /href="\/privacy\/"/);
  const other = doc(false);
  assert.match(other, /footer-registration/);
  assert.match(other, /Registered business/);
  assert.match(other, /footer-seal/);
});

const TWC_ICON = /<link rel="icon" type="image\/png" sizes="32x32" href="\/assets\/sante\/img\/twc-favicon-32\.png\?v=[0-9a-f]{8}">/g;
const ICON_TAGS = /<link rel="icon"/g;

test("TWC-TAB-ICON (z8uq9mtupj): every member-host page carries the TWC tab icon once; Santé pages keep theirs", async () => {
  await withEnv(SET, async () => {
    const signIn = await (await signInGet(req(DASH, "/dashboard/sign-in/"))).text();
    assert.equal(signIn.match(TWC_ICON)?.length, 1);
    assert.equal(signIn.match(ICON_TAGS)?.length, 1);
    const off = await (await offlineGet(req(DASH, "/dashboard/offline/"))).text();
    assert.equal(off.match(TWC_ICON)?.length, 1);
    assert.equal(off.match(ICON_TAGS)?.length, 1);
    const signedIn = homeDocument(chrome({ ...TWC, member_site: true, pwa: true }), "Juan", html`<p>hi</p>`).value;
    assert.equal(signedIn.match(TWC_ICON)?.length, 1);
    assert.equal(signedIn.match(ICON_TAGS)?.length, 1);
    const team = await (await aboutGet(req(FRONT, "/about/"))).text(); // the team site: its own head already writes it
    assert.equal(team.match(TWC_ICON)?.length, 1);
    assert.equal(team.match(ICON_TAGS)?.length, 1);
    const other = await (await signInGet(req(OTHER, "/dashboard/sign-in/"))).text();
    assert.doesNotMatch(other, /twc-favicon/);
  });
  await withEnv({}, async () => assert.doesNotMatch(await (await signInGet(req(WWW, "/dashboard/sign-in/"))).text(), /twc-favicon/));
});

test("TWC-TAB-ICON: /favicon.ico is the TWC icon on the member host and the team site, the Santé icon on another site, 404 on an unknown host", async () => {
  await withEnv(SET, async () => {
    for (const host of [DASH, FRONT, WWW]) {
      const r = await faviconGet(req(host, "/favicon.ico"));
      assert.equal(r.status, 302, host);
      assert.match(r.headers.get("location") ?? "", /^\/assets\/sante\/img\/twc-favicon-32\.png\?v=[0-9a-f]{8}$/, host);
    }
    const sante = await faviconGet(req(OTHER, "/favicon.ico"));
    assert.match(sante.headers.get("location") ?? "", /sante-favicon-32\.png/);
    assert.equal((await faviconGet(req("nobody.example.test", "/favicon.ico"))).status, 404);
  });
  await withEnv({}, async () => assert.match((await faviconGet(req(WWW, "/favicon.ico"))).headers.get("location") ?? "", /sante-favicon-32\.png/));
});

/* TWC-ONLY-LOOK (ClickUp z8uq9mu954, B1): the member look follows the SITE (its id), not the Host header. */
test("TWC-ONLY-LOOK: member_site is stamped by the site id on every host of the member site; pwa stays on the member host only; other stores and an unset setting get neither", async () => {
  await withEnv(SET, async () => {
    const onDash = await siteFor(req(DASH, "/dashboard/sign-in/"));
    assert.equal(onDash?.member_site, true);
    assert.equal(onDash?.pwa, true);
    for (const host of [FRONT, WWW]) {
      const found = await siteFor(req(host, "/favicon.ico"));
      assert.equal(found?.member_site, true, host);
      assert.equal(found?.pwa, undefined, host); // the app is offered on the member host only
      const looked = await siteLookup(req(host, "/dashboard/"));
      assert.ok(looked && "site" in looked && looked.site.member_site === true && looked.site.pwa === undefined, host);
    }
    const other = await siteFor(req(OTHER, "/dashboard/sign-in/"));
    assert.equal(other?.member_site, undefined);
    assert.equal(other?.pwa, undefined);
  });
  await withEnv({}, async () => assert.equal((await siteFor(req(WWW, "/favicon.ico")))?.member_site, undefined));
  await withEnv({ member: DASH }, async () => assert.equal((await siteFor(req(OTHER, "/favicon.ico")))?.member_site, undefined)); // the member site is not found: plain look
});

test("TWC-ONLY-LOOK: a member page of the member site off the installable host is TWC in full (logo, name, colours, tab icon once, no Santé logo or registration card)", () => {
  const site = { ...TWC, business: { ...SITE.business, registered_name: "Nena Santos Trading", dti_business_number: "1234567", contact_email: "a@b.test", contact_mobile: "09171234567" } };
  const page = signInDocument(chrome({ ...site, member_site: true } as never), signInModel()).value; // member_site without pwa: another host of the member site
  assert.match(page, /<title>Member Login \| Techno Wealth Creators<\/title>/);
  assert.match(page, /twc-logo-horizontal-light\.svg/);
  assert.match(page, /<body class="twc-brand">/);
  assert.equal(page.match(TWC_ICON)?.length, 1);
  assert.equal(page.match(ICON_TAGS)?.length, 1);
  assert.equal(page.match(/rel="apple-touch-icon"/g)?.length, 1);
  assert.doesNotMatch(page, /manifest\.webmanifest/); // not installable there
  assert.doesNotMatch(page, /navbar-logo|Santé International|footer-registration|sante-favicon/);
  const plain = signInDocument(chrome({ ...site } as never), signInModel()).value; // a store that is not the member site keeps the Santé look
  assert.match(plain, /navbar-logo/);
  assert.match(plain, /footer-registration/);
  assert.doesNotMatch(plain, /twc-brand|twc-favicon|member-twc/);
});

test("TWC-ONLY-LOOK: the cookie notice is navy on the TWC team pages and stays the Santé green on the promotion funnels of the same site", async () => {
  const navy = /--sante-green:#1a237e;--sante-green-dark:#0d1b6e;/;
  const before = TWC.meta_pixel_id;
  (TWC as { meta_pixel_id: string }).meta_pixel_id = "123456789012345"; // a made-up number, not a real Pixel
  try {
    await withEnv(SET, async () => {
      for (const host of [WWW, FRONT]) {
        const team = await (await homeGet(req(host, "/"))).text();
        assert.match(team, /no-meta-notice/, host);
        assert.match(team, navy, host);
        for (const [get, p] of [[packGet, "/funnel/membership-pack/"], [checkoutGet, "/funnel/membership-pack/checkout/"], [saleGet, "/funnel/upgrade-sale/"]] as const) {
          const page = await (await get(req(host, p))).text();
          assert.match(page, /no-meta-notice/, `${host}${p}`);
          assert.doesNotMatch(page, navy, `${host}${p}`);
        }
      }
    });
  } finally { (TWC as { meta_pixel_id: string }).meta_pixel_id = before; }
});
