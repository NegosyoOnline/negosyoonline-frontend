/* The TWC team site (ClickUp z8uq9mte7t): the look is gated on the Santé site record, Coach Ed's missing content hides its pages while it is null,
   and the copy rules hold. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GET as homeGet } from "../src/app/route.ts";
import { GET as aboutGet } from "../src/app/about/route.ts";
import { GET as eventsGet } from "../src/app/events/route.ts";
import { GET as storiesGet } from "../src/app/stories/route.ts";
import { GET as productsGet } from "../src/app/products/route.ts";
import { GET as joinGet } from "../src/app/join/route.ts";
import { GET as faqGet } from "../src/app/faq/route.ts";
import { GET as contactGet, POST as contactPost } from "../src/app/contact/route.ts";
import { GET as sitemapGet } from "../src/app/sitemap.xml/route.ts";
import { GET as privacyGet } from "../src/app/privacy-policy/route.ts";
import { resetMemberHostMemo } from "../src/lib/member-host.ts";
import { resetSiteLookupCache } from "../src/lib/django.ts";
import { twcRoute } from "../src/lib/twc-route.ts";
import { eventDate, pageVisible, visiblePages, TWC_CONTENT, type TwcContent } from "../src/views/twc/content.ts";
import { termsField } from "../src/views/sante/pack-terms.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const MEMBER = "member.santetest.example";
const TWC_HOST = "team.twc.example";
const OTHER_HOST = "other-store.negosyotest.example";
const SANTE_SITE = { ...SITE, id: "site_sante", owner_username: "evgeronilla", display_name: "Santé Barley",
  business: { ...SITE.business, registered_name: "Nena Santos Trading", dti_business_number: "1234567", contact_email: "hello@team.example.test", contact_mobile: "09171234567" },
  distributor: { name: "Nena Santos", mobile: "+639171234567", has_photo: false }, policy_links: [{ label: "Privacy policy", path: "/privacy-policy/" }] };
const OTHER_SITE = { ...SITE, id: "site_other", display_name: "Other Store" };
const SENT_POLICY = { slug: "privacy-policy", title: "Privacy Policy", version: "1", effective_date: "",
  business: { name: "Nena Santos Trading", address: "1 Rizal St", email: "hello@team.example.test", phone: "09171234567", website_url: "https://team.twc.example", privacy_email: "p@team.example.test", complaints_contact: "Nena", registration_details: "" },
  shipping: { processing_time: "1 day", metro_manila_estimate: "", luzon_estimate: "", visayas_estimate: "", mindanao_estimate: "", other_areas_estimate: "" },
  privacy: { order_retention_period: "5 years", account_retention_period: "2 years", support_retention_period: "2 years", marketing_retention_period: "x", security_retention_period: "x", analytics_retention_period: "x" } };

type Served = Record<string, typeof SITE>;
const HOSTS: Served = { [MEMBER]: SANTE_SITE, [TWC_HOST]: SANTE_SITE, [OTHER_HOST]: OTHER_SITE };

async function withApi<T>(memberSetting: string | undefined, run: (sent: { url: string; body: string }[]) => Promise<T>): Promise<T> {
  resetMemberHostMemo();
  resetSiteLookupCache();
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "STOREFRONT_MEMBER_HOST", "VERCEL"];
  const before = { fetch: globalThis.fetch, env: names.map((n) => process.env[n]) };
  const sent: { url: string; body: string }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    sent.push({ url: url.pathname, body: String(init?.body ?? "") });
    if (url.pathname.endsWith("/storefront/v1/site/")) {
      const site = HOSTS[url.searchParams.get("host") ?? ""];
      return site ? Response.json(site) : Response.json({ error: {} }, { status: 404 });
    }
    if (url.pathname.includes("/storefront/v1/policies/")) return Response.json(SENT_POLICY);
    if (url.pathname.endsWith("/storefront/v1/contact/")) return String(init?.body).includes('"name":""') ? Response.json({}, { status: 429 }) : Response.json({ status: "sent" });
    return Response.json({ error: {} }, { status: 404 });
  }) as typeof fetch;
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "", VERCEL: "" });
  if (memberSetting === undefined) delete process.env.STOREFRONT_MEMBER_HOST; else process.env.STOREFRONT_MEMBER_HOST = memberSetting;
  try { return await run(sent); } finally {
    globalThis.fetch = before.fetch;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
    resetMemberHostMemo();
    resetSiteLookupCache();
  }
}

const get = (host: string, p: string) => new Request(`https://${host}${p}`, { headers: { host } });
const FORM = "name=Ana&email=ana%40example.test&subject=Hello&message=Hi&website=";
const post = (host: string, body = FORM) => new Request(`https://${host}/contact/`, {
  method: "POST", body, headers: { host, "content-type": "application/x-www-form-urlencoded", "sec-fetch-site": "same-origin" },
});

test("the gate: the Santé site record (the member site) gets the TWC look, on every host mapped to it; another store does not", async () => {
  await withApi(MEMBER, async () => {
    for (const host of [MEMBER, TWC_HOST]) {
      const page = await (await homeGet(get(host, "/"))).text();
      assert.match(page, /<body class="twc">/, host);
      assert.match(page, /<h1>Techno Wealth Creators<\/h1>/);
      assert.match(page, /css\/twc\.css\?v=/);
      assert.doesNotMatch(page, /pack-home\.css|pack-storefront\.css|sante-tokens\.css|navbar-logo/);
    }
    const other = await (await homeGet(get(OTHER_HOST, "/"))).text();
    assert.doesNotMatch(other, /class="twc"|twc\.css|Techno Wealth/);
    assert.match(other, /Sant&eacute; International/); // its own home, unchanged
  });
});

test("the gate is off when the member host setting is not set, or does not resolve: every store keeps its look", async () => {
  for (const setting of [undefined, "", "unknown.example"]) {
    await withApi(setting, async () => {
      const page = await (await homeGet(get(MEMBER, "/"))).text();
      assert.doesNotMatch(page, /class="twc"|twc\.css/, String(setting));
      for (const route of [aboutGet, productsGet, joinGet, faqGet, contactGet, eventsGet, storiesGet]) {
        assert.equal((await route(get(MEMBER, "/x/"))).status, 404);
      }
    });
  }
});

test("another store answers the neutral 404 on every TWC page and the TWC contact page, and its policy page keeps the Santé chrome", async () => {
  await withApi(MEMBER, async () => {
    for (const [route, p] of [[aboutGet, "/about/"], [productsGet, "/products/"], [joinGet, "/join/"], [faqGet, "/faq/"], [contactGet, "/contact/"]] as const) {
      const answer = await route(get(OTHER_HOST, p));
      assert.equal(answer.status, 404, p);
      assert.doesNotMatch(await answer.text(), /Techno Wealth/);
    }
    const policy = await (await privacyGet(get(OTHER_HOST, "/privacy-policy/"))).text();
    assert.doesNotMatch(policy, /twc/);
    assert.match(policy, /pp-pack/);
  });
});

test("hidden when null: with no content from Coach Ed, About, Events and Stories answer 404 and are in no menu, no footer and no sitemap", async () => {
  await withApi(MEMBER, async () => {
    for (const [route, p] of [[aboutGet, "/about/"], [eventsGet, "/events/"], [storiesGet, "/stories/"]] as const) assert.equal((await route(get(TWC_HOST, p))).status, 404, p);
    const home = await (await homeGet(get(TWC_HOST, "/"))).text();
    for (const hidden of ['href="/about/"', 'href="/events/"', 'href="/stories/"', "Next team event", "From the team", "TBA"]) assert.ok(!home.includes(hidden), hidden);
    for (const shown of ['href="/products/"', 'href="/join/"', 'href="/faq/"', 'href="/contact/"']) assert.ok(home.includes(shown), shown);
    const map = await (await sitemapGet(get(TWC_HOST, "/sitemap.xml"))).text();
    assert.match(map, /\/products\//);
    assert.doesNotMatch(map, /\/about\/|\/events\/|\/stories\/|\/contact\//);
  });
  assert.deepEqual(visiblePages(TWC_CONTENT), ["home", "products", "join", "faq", "contact"]);
});

const FULL: TwcContent = {
  intro: { paragraphs: ["We are a group of friends.", "We meet every month."], photo: null, lead: null },
  nextEvent: { title: "Product and team training", date: "2026-12-20", time: "2:00 PM", venue: "Quezon City", link: "https://example.test/join", description: "" },
  stories: [{ quote: "It helped me learn.", name: "Ana R.", area: "Cebu" }],
  logoTagline: true,
};

test("shown once the content exists: each page, its menu link, the home sections and the tagline logo", async () => {
  await withApi(MEMBER, async () => {
    const req = get(TWC_HOST, "/");
    const run = (page: Parameters<typeof twcRoute>[0]) => twcRoute(page, FULL)(req);
    const about = await (await run("about")).text();
    assert.match(about, /We meet every month\./);
    assert.match(about, /<a href="\/about\/" class="on" aria-current="page">About the team<\/a>/);
    const events = await (await run("events")).text();
    assert.match(events, /Product and team training/);
    assert.match(events, /December 20, 2026 &middot; 2:00 PM &middot; Quezon City/);
    assert.match(events, /href="https:\/\/example\.test\/join" target="_blank" rel="noopener noreferrer"/);
    const stories = await (await run("stories")).text();
    assert.match(stories, /&ldquo;It helped me learn\.&rdquo;/);
    assert.match(stories, /Ana R\., Cebu/);
    const home = await (await run("home")).text();
    for (const shown of ["Next team event", "From the team", 'href="/about/"', 'href="/events/"', 'href="/stories/"', "twc-logo-tagline.webp"]) assert.ok(home.includes(shown), shown);
  });
  assert.deepEqual(visiblePages(FULL), ["home", "about", "products", "join", "events", "stories", "faq", "contact"]);
  assert.equal(pageVisible("about", { ...FULL, intro: { ...FULL.intro!, paragraphs: [] } }), false);
  assert.equal(pageVisible("stories", { ...FULL, stories: [] }), false);
  assert.deepEqual(eventDate("2026-12-20"), { day: "20", month: "Dec", long: "December 20, 2026" });
  assert.equal(eventDate("soon"), null);
});

test("an event with a link that is not plain https shows no link", async () => {
  await withApi(MEMBER, async () => {
    const content = { ...FULL, nextEvent: { ...FULL.nextEvent!, link: "javascript:alert(1)" } };
    const page = await (await twcRoute("events", content)(get(TWC_HOST, "/events/"))).text();
    assert.doesNotMatch(page, /javascript:|Join or register/);
  });
});

test("the copy rules: independent Santé distributors, never TWC Inc. or a Santé branch; nothing of the old template; no income wording; no em dash", async () => {
  await withApi(MEMBER, async () => {
    for (const [route, p] of [[homeGet, "/"], [aboutGet, "/about/"], [productsGet, "/products/"], [joinGet, "/join/"], [faqGet, "/faq/"], [contactGet, "/contact/"]] as const) {
      const answer = route === aboutGet ? await twcRoute("about", FULL)(get(TWC_HOST, p)) : await route(get(TWC_HOST, p));
      const text = await answer.text();
      if (p === "/about/") assert.equal(answer.status, 200);
      const visible = text.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
      assert.doesNotMatch(visible, /lesson|course|academy/i, p); // the member Academy is gone (ruling 2026-12-01)
      assert.doesNotMatch(visible, /TWC Inc|TWCinc|Official Distributor|Barley Authority|2 to 4 weeks|salesPopup|Maria D\.|Rico M\.|Jen B\./i, p);
      assert.doesNotMatch(text, /salesPopup|sales-popup|tcard/, p);
      assert.doesNotMatch(visible, /income|\bearn|passive|guarantee|profit|commission|₱\s?\d|\bPHP\b/i, p);
      assert.ok(!text.includes("—") && !text.includes("&mdash;") || p === "/contact/", p); // the one &mdash; is the form's approved thank-you line
      assert.doesNotMatch(text, /santebarleyph/i, p);
    }
    const home = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.match(home, /A team of independent Sant&eacute; distributors|independent Santé distributors/);
    const contact = await (await contactGet(get(TWC_HOST, "/contact/"))).text();
    assert.match(contact, /Independent Sant&eacute; distributor/);
    assert.match(contact, /Nena Santos/);
    const faq = await (await faqGet(get(TWC_HOST, "/faq/"))).text();
    assert.match(faq, /No\. TWC is a team of independent Santé distributors\. We are not a Santé branch\./);
    assert.doesNotMatch(faq, /2 to 4 weeks/);
  });
});

test("every Shop link goes to the owner's Santé partner store in a new tab; the Products page says orders are paid there; Join is training and support", async () => {
  await withApi(MEMBER, async () => {
    for (const p of ["/", "/products/"]) {
      const page = await (p === "/" ? homeGet : productsGet)(get(TWC_HOST, p)).then((r) => r.text());
      const links = [...page.matchAll(/<a [^>]*href="(https:\/\/partner\.mysante\.com\/evgeronilla)"[^>]*>/g)];
      assert.ok(links.length >= 5, p);
      for (const m of links) assert.match(m[0], /target="_blank" rel="noopener noreferrer"/);
    }
    const join = await (await joinGet(get(TWC_HOST, "/join/"))).text();
    assert.match(join, /Training and support for Santé distributors/);
    assert.match(join, /href="\/dashboard\/sign-in\/">Member login/);
  });
});

test("the header carries Member login, the logo without its tagline until Coach Ed keeps it, no Santé logo, and the page is indexable with its own icons", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.match(page, /<a class="twc-login" href="\/dashboard\/sign-in\/">Member login<\/a>/);
    assert.match(page, /twc-logo\.webp/);
    assert.doesNotMatch(page, /twc-logo-tagline|sante-logo|sante-favicon|sante-share|navbar-logo/);
    assert.match(page, /<link rel="canonical" href="https:\/\/team\.twc\.example\/">/);
    assert.match(page, /twc-favicon-32\.png/);
    assert.match(page, /"@type":"Organization","name":"Techno Wealth Creators"/);
    assert.match(page, /<title>Techno Wealth Creators \| Independent Santé distributors<\/title>/);
  });
});

test("the team pages draw no inline script or style tag and load nothing from another origin", async () => {
  await withApi(MEMBER, async () => {
    for (const p of ["/", "/products/", "/join/", "/faq/", "/contact/"]) {
      const route = { "/": homeGet, "/products/": productsGet, "/join/": joinGet, "/faq/": faqGet, "/contact/": contactGet }[p]!;
      const page = await (await route(get(TWC_HOST, p))).text();
      assert.doesNotMatch(page, /<style|<iframe|\son[a-z]+\s*=|javascript:/i, p);
      for (const m of page.matchAll(/<script([^>]*)>/g)) if (!m[1].includes("application/ld+json")) assert.match(m[1], /src="\/assets\/sante\//, p);
      const loaded = [...page.matchAll(/<(?:link|img|script|source)[^>]*(?:href|src|srcset)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith("/dashboard") && !u.startsWith("#"));
      for (const url of loaded) assert.ok(url.startsWith("/assets/sante/") || url.startsWith("https://team.twc.example/"), `${p} ${url}`);
    }
  });
});

test("contact: the form posts to /contact/, a sent message goes to the TWC contact page, and the answers keep the team chrome", async () => {
  await withApi(MEMBER, async (calls) => {
    const page = await (await contactGet(get(TWC_HOST, "/contact/"))).text();
    assert.match(page, /<form class="cf-form" method="post" action="\/contact\/#contact-form"/);
    assert.match(page, /contact-form\.js\?v=/);
    assert.match(page, /<meta name="robots" content="noindex">/);
    const sent = await contactPost(post(TWC_HOST));
    assert.equal(sent.status, 303);
    assert.equal(sent.headers.get("location"), "/contact/?contact=sent#contact-form");
    assert.ok(calls.some((c) => c.url.endsWith("/storefront/v1/contact/")));
    const thanks = await (await contactGet(get(TWC_HOST, "/contact/?contact=sent"))).text();
    assert.match(thanks, /Thanks! Your message has been sent/);
    const refused = await contactPost(post(TWC_HOST, "name=&email=&subject=&message=&website="));
    assert.equal(refused.status, 429);
    const answer = await refused.text();
    assert.match(answer, /<body class="twc">/);
    assert.match(answer, /Too many messages from this connection/);
  });
});

test("contact on another store is unchanged: a sent message goes to its home, and its GET is the neutral 404", async () => {
  await withApi(MEMBER, async () => {
    const sent = await contactPost(post(OTHER_HOST));
    assert.equal(sent.status, 303);
    assert.equal(sent.headers.get("location"), "/?contact=sent#contact-form");
    assert.equal((await contactGet(get(OTHER_HOST, "/contact/"))).status, 404);
  });
});

test("a store policy page on the TWC site is the same text inside the team chrome, with the legal link and no Santé chrome", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await privacyGet(get(TWC_HOST, "/privacy-policy/"))).text();
    assert.match(page, /<body class="twc">/);
    assert.match(page, /<div class="twc-policy">/);
    assert.match(page, /<h1>Privacy Policy<\/h1>/);
    assert.match(page, /<title>Privacy Policy \| Techno Wealth Creators<\/title>/);
    assert.doesNotMatch(page, /pp-pack|sante-logo|Free Shipping Nationwide/);
    assert.match(page, /<meta name="robots" content="noindex">/);
  });
});

test("the footer: the team's words, the registered business from the site record, the legal links and the wellness line", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.match(page, /A team of independent Santé distributors\. We are not Santé and not a Santé branch\./);
    assert.match(page, /Registered business<\/span>Nena Santos Trading/);
    assert.match(page, /DTI registration no\.<\/span>1234567/);
    assert.match(page, /<a href="\/privacy-policy\/">Privacy policy<\/a>/);
    assert.match(page, /Products are for general wellness support only\./);
    assert.match(page, /&#169; \d{4} Techno Wealth Creators\./);
    assert.doesNotMatch(page, /Sant\u00e9 Barley\. All rights|<title>[^<]*Sant\u00e9 Barley/); // the record's display name names the installed app, not the page
  });
});

test("the Membership Terms link has no fixed host: the terms file of the shown version on the page's own host", () => {
  const withVersion = termsField(3, {}, {}).value;
  assert.match(withVersion, /href="\/funnel\/membership-pack\/membership-terms\.pdf\?v=3"/);
  assert.match(termsField(null, {}, {}).value, /href="\/"/);
  for (const file of ["views/sante/pack-terms.ts", "views/sante/pack-onboarding.ts"]) {
    assert.doesNotMatch(readFileSync(path.join(import.meta.dirname, "..", "src", file), "utf8"), /santebarleyph/i);
  }
});

test("PWA-INSTALL: the TWC home on the member host carries the manifest link and the app-loader script, once; a non-member host, another store and the other team pages carry none", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await homeGet(get(MEMBER, "/"))).text();
    assert.match(page, /<body class="twc">/);
    assert.match(page, /<link rel="manifest" href="\/manifest\.webmanifest">/);
    assert.match(page, /<script src="\/assets\/sante\/js\/app-loader\.js\?v=[0-9a-f]{8}"[^>]*async><\/script>/);
    assert.match(page, /<meta name="theme-color"/);
    assert.match(page, /rel="apple-touch-startup-image"/);
    assert.equal(page.match(/rel="apple-touch-icon"/g)?.length, 1); // the layout's own tag, not a second one
    assert.match(page, /rel="apple-touch-icon"[^>]*twc-touch-180/);
    const about = await (await aboutGet(get(MEMBER, "/about/"))).text();
    assert.doesNotMatch(about, /rel="manifest"|app-loader/); // the home page and the dashboard only
    for (const host of [TWC_HOST, OTHER_HOST]) {
      const other = await (await homeGet(get(host, "/"))).text();
      assert.doesNotMatch(other, /rel="manifest"|app-loader|apple-mobile-web-app|theme-color/, host);
    }
  });
});
