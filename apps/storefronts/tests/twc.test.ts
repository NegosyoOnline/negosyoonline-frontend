/* The TWC team site (ClickUp z8uq9mte7t): the look follows the TWC Inc site and is gated on the Santé site record; the old team pages are gone; the
   one price and the join button come from the Membership Pack read; and the copy rules hold. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GET as homeGet } from "../src/app/route.ts";
import { GET as aboutGet } from "../src/app/about/route.ts";
import { GET as whyGet } from "../src/app/why/route.ts";
import { GET as helpGet } from "../src/app/help/route.ts";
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
import { PACK_INCLUSIONS } from "../src/views/twc/pages.ts";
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

const PACK = { price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 1, label: "v1.0", effective_date: "2026-11-01" }, payment_accounts: [{ id: "a", kind: "bank", account_type: "bank", provider_name: "BDO", account_name: "D", account_number: "1", account_number_last4: "0001", has_qr: false }] };
let packReply: typeof PACK | null = PACK;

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
    if (url.pathname.endsWith("/storefront/v1/pack/")) return packReply === null ? Response.json({ error: {} }, { status: 404 }) : Response.json(packReply);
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

const text = (page: string) => page.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
const PAGES: [string, (r: Request) => Promise<Response>][] = [["/", homeGet], ["/about/", aboutGet], ["/why/", whyGet], ["/help/", helpGet]];

test("the gate: the Santé site record (the member site) gets the TWC look, on every host mapped to it; another store does not", async () => {
  await withApi(MEMBER, async () => {
    for (const host of [MEMBER, TWC_HOST]) {
      const page = await (await homeGet(get(host, "/"))).text();
      assert.match(page, /<body class="twc">/, host);
      assert.match(page, /<h1>Your Business\.<br><span>Your System\.<\/span><br>Your Rules\.<\/h1>/);
      assert.match(page, /css\/twc\.css\?v=/);
      assert.doesNotMatch(page, /pack-home\.css|pack-storefront\.css|sante-tokens\.css|navbar-logo/);
    }
    const other = await (await homeGet(get(OTHER_HOST, "/"))).text();
    assert.doesNotMatch(other, /class="twc"|twc\.css|Techno Wealth/);
    assert.match(other, /Sant&eacute; International/); // its own home, unchanged
  });
});

test("the gate is off when the member host setting is not set, or does not resolve: every store keeps its look, and no TWC page answers", async () => {
  for (const setting of [undefined, "", "unknown.example"]) {
    await withApi(setting, async () => {
      const page = await (await homeGet(get(MEMBER, "/"))).text();
      assert.doesNotMatch(page, /class="twc"|twc\.css/, String(setting));
      for (const route of [aboutGet, whyGet, helpGet, productsGet, joinGet, faqGet, contactGet, eventsGet, storiesGet]) {
        assert.equal((await route(get(MEMBER, "/x/"))).status, 404);
      }
    });
  }
});

test("another store answers the neutral 404 on every TWC page and the old team pages, and its policy page keeps the Santé chrome", async () => {
  await withApi(MEMBER, async () => {
    for (const [route, p] of [[aboutGet, "/about/"], [whyGet, "/why/"], [helpGet, "/help/"], [productsGet, "/products/"], [joinGet, "/join/"], [faqGet, "/faq/"], [eventsGet, "/events/"], [storiesGet, "/stories/"], [contactGet, "/contact/"]] as const) {
      const answer = await route(get(OTHER_HOST, p));
      assert.equal(answer.status, 404, p);
      assert.doesNotMatch(await answer.text(), /Techno Wealth/);
    }
    const policy = await (await privacyGet(get(OTHER_HOST, "/privacy-policy/"))).text();
    assert.doesNotMatch(policy, /twc/);
    assert.match(policy, /pp-pack/);
    const map = await (await sitemapGet(get(OTHER_HOST, "/sitemap.xml"))).text();
    assert.doesNotMatch(map, /\/about\/|\/why\/|\/help\//);
  });
});

test("the old team pages are gone: each answers a permanent redirect to the home on the team site, the contact page goes to Help, and the sitemap lists the new pages only", async () => {
  await withApi(MEMBER, async () => {
    for (const [route, p] of [[productsGet, "/products/"], [joinGet, "/join/"], [eventsGet, "/events/"], [storiesGet, "/stories/"], [faqGet, "/faq/"]] as const) {
      const answer = await route(get(TWC_HOST, p));
      assert.equal(answer.status, 308, p);
      assert.equal(answer.headers.get("location"), "/", p);
    }
    const contact = await contactGet(get(TWC_HOST, "/contact/"));
    assert.equal(contact.status, 308);
    assert.equal(contact.headers.get("location"), "/help/");
    const map = await (await sitemapGet(get(TWC_HOST, "/sitemap.xml"))).text();
    for (const shown of ["/about/", "/why/", "/help/"]) assert.ok(map.includes(`https://${TWC_HOST}${shown}`), shown);
    assert.doesNotMatch(map, /\/products\/|\/join\/|\/events\/|\/stories\/|\/faq\/|\/contact\//);
    const home = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.doesNotMatch(home, /href="\/(products|join|events|stories|faq|contact)\/"/);
  });
});

test("the home follows the TWC Inc section order: hero, market shift, new way 01-04, three pillars, 4 steps, what you get, proof, one price card, FAQ, final CTA, footer", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await homeGet(get(TWC_HOST, "/"))).text();
    const marks = ['class="twc-hero"', 'id="market-shift"', 'id="new-way"', 'id="pillars"', 'id="starter-path"', 'id="what-you-get"', 'id="proof"', 'id="pricing"', 'id="faq"', 'class="twc-final"', "<footer"];
    let last = -1;
    for (const m of marks) {
      const at = page.indexOf(m);
      assert.ok(at > last, `${m} out of order`);
      last = at;
    }
    for (const n of ["01", "02", "03", "04"]) assert.ok(page.includes(`<b class="twc-num">${n}</b>`), n);
    for (const tab of ["Santé Barley Products", "TWC Training", "TWC Community"]) assert.ok(page.includes(`>${tab}</button>`), tab);
    assert.equal(page.match(/role="tabpanel"/g)?.length, 3);
    assert.equal(page.match(/class="twc-card step"><b class="twc-num round"/g)?.length, 4);
    for (const tile of ["Live trainings", "Filipino-built", "Guided system", "Santé Barley team"]) assert.ok(page.includes(`<h3>${tile}</h3>`), tile);
    assert.doesNotMatch(text(page.slice(page.indexOf('id="proof"'), page.indexOf('id="pricing"'))), /\d/); // the proof tiles carry no number
    const faq = page.match(/<details class="twc-faq"/g)?.length ?? 0;
    assert.ok(faq >= 7 && faq <= 9, `faq ${faq}`);
    assert.match(page, /js\/twc-home\.js\?v=/);
    assert.doesNotMatch(page, /free guide|starter guide|resources|\bblog|popup/i);
  });
});

test("the hero and the trust strip: the tagline, the Santé Barley subline, the registrations and the recognized team line", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.match(page, /twc-logo-stacked-light\.svg/);
    assert.match(page, /team of independent Sant&eacute; Barley distributors/);
    assert.match(page, /<b>TWC Inc SEC 2026030244650-00<\/b>/);
    assert.match(page, /<b>TIN 802-236-139-00000<\/b>/);
    assert.match(page, /<b>Recognized Sant&eacute; Barley team<\/b>/);
  });
});

test("the one price: the Preferred Membership card reads the pack price, with no crossed-out price and no commission; the inclusions are the Membership Pack page's lines", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.equal(page.match(/class="twc-price-card"/g)?.length, 1);
    assert.match(page, /<p class="twc-price-name">Preferred Membership<\/p>/);
    assert.match(page, /<span>₱1,488<\/span> one-time/);
    assert.doesNotMatch(page, /<s>|<del>|line-through|compare|retail|commission/i);
    const priced = page.slice(page.indexOf('id="pricing"'), page.indexOf('id="faq"'));
    for (const line of PACK_INCLUSIONS) assert.ok(priced.includes(line), line);
    assert.equal(PACK_INCLUSIONS.length, 6);
    // the lines are the approved pack page's own (entities read as characters; its one em dash is a comma here)
    const source = readFileSync(path.join(import.meta.dirname, "..", "src", "views", "sante", "pack-landing.ts"), "utf8").replace(/&rsquo;/g, "’").replace(/&mdash;/g, "—").replace(/&eacute;/g, "é");
    for (const line of PACK_INCLUSIONS.map((l) => l.replace("per box, 20", "per box — 20"))) assert.ok(source.includes(line), line);
    packReply = { ...PACK, price_centavos: 199900 };
    try {
      const other = await (await homeGet(get(TWC_HOST, "/"))).text();
      assert.match(other, /<span>₱1,999<\/span> one-time/);
      assert.match(other, /Join for ₱1,999/);
      assert.doesNotMatch(other, /1,488/);
    } finally { packReply = PACK; }
  });
});

test("the buttons: Join for the price goes to the existing Membership Pack checkout, Login to the member sign-in; no join button when the pack cannot be bought", async () => {
  await withApi(MEMBER, async () => {
    for (const [p, route] of PAGES) {
      const page = await (await route(get(TWC_HOST, p))).text();
      assert.match(page, /<a class="twc-btn gold sm" href="\/funnel\/membership-pack\/checkout\/">Join for ₱1,488<\/a>/, p);
      assert.match(page, /<a class="twc-login" href="\/dashboard\/sign-in\/">Login<\/a>/, p);
      assert.ok(!page.includes("Member login"), p);
    }
    const home = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.ok((home.match(/Join for ₱1,488/g)?.length ?? 0) >= 4);
    packReply = { ...PACK, available: false };
    try {
      const closed = await (await homeGet(get(TWC_HOST, "/"))).text();
      assert.doesNotMatch(closed, /Join for|funnel\/membership-pack\/checkout/);
      assert.match(closed, /Ask about membership/);
      assert.match(closed, /The Membership Pack is not open for orders right now/);
    } finally { packReply = PACK; }
    packReply = null;
    try {
      const off = await (await homeGet(get(TWC_HOST, "/"))).text();
      assert.doesNotMatch(off, /Join for|twc-price-card|₱/);
      assert.match(off, /<a class="twc-login" href="\/dashboard\/sign-in\/">Login<\/a>/);
    } finally { packReply = PACK; }
  });
});

test("the inner pages: About (mission, vision, five founders with photos), Why TWC (comparison), Help (form and the site record's contact)", async () => {
  await withApi(MEMBER, async () => {
    const about = await (await aboutGet(get(TWC_HOST, "/about/"))).text();
    assert.match(about, /<h1>About Techno Wealth Creators<\/h1>/);
    assert.match(about, /Mission<\/p><p>To equip aspiring entrepreneurs/);
    assert.match(about, /Vision<\/p><p>To build a global community/);
    for (const name of ["Ed Geronilla", "Kent Buhawe", "Jimsimon Cerdina", "Elijah Jhay Imbing", "Jaymie Sarthou"]) assert.match(about, new RegExp(`alt="${name}"[^>]*>\\s*<b>${name}</b>`));
    assert.equal(about.match(/twc-founder-[a-z]+\.webp/g)?.length, 5);
    const why = await (await whyGet(get(TWC_HOST, "/why/"))).text();
    assert.match(why, /<h1>Why Choose TWC\?<\/h1>/);
    assert.match(why, /<table class="twc-table">/);
    assert.match(why, /What TWC Will Never Do/);
    const help = await (await helpGet(get(TWC_HOST, "/help/"))).text();
    assert.match(help, /<form class="cf-form" method="post" action="\/contact\/#contact-form"/);
    assert.match(help, /Independent Sant&eacute; distributor/);
    assert.match(help, /Nena Santos/);
    assert.match(help, /hello@team\.example\.test/);
    assert.match(help, /09171234567/);
    assert.match(help, /contact-form\.js\?v=/);
    assert.match(help, /<link rel="canonical" href="https:\/\/team\.twc\.example\/help\/">/);
  });
});

test("the copy rules: independent Santé distributors, never official Santé; no income, commission or earnings wording; no em dash; no dropshipping, solutions or university claim", async () => {
  await withApi(MEMBER, async () => {
    for (const [p, route] of PAGES) {
      const page = await (await route(get(TWC_HOST, p))).text();
      const visible = text(page);
      assert.doesNotMatch(visible, /income|\bearn|passive|guarantee|profit|commission|payout|withdraw|\bPHP\b/i, p);
      assert.doesNotMatch(visible, /dropship|universit|business solutions|marketplace/i, p);
      assert.doesNotMatch(visible, /lesson|course|academy|official distributor|2 to 4 weeks|10,000|millions/i, p);
      assert.ok(!page.includes("—") && !page.includes("&mdash;") && !page.includes("&#8212;"), p);
      assert.doesNotMatch(page, /salesPopup|sales-popup|tcard|santebarleyph/i, p);
      assert.match(page, /We are not Sant(é|&eacute;) and not a Sant(é|&eacute;) branch\./, p);
    }
    const home = text(await (await homeGet(get(TWC_HOST, "/"))).text());
    assert.match(home, /independent Sant(é|&eacute;) Barley distributors/);
    assert.doesNotMatch(home, /Preferred Membership.{0,40}account/i);
    const faq = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.match(faq, /No\. TWC is a team of independent Santé distributors\. We are not a Santé branch\./);
  });
});

test("the team pages draw no inline script or style tag, no popup, and load nothing from another origin", async () => {
  await withApi(MEMBER, async () => {
    for (const [p, route] of PAGES) {
      const page = await (await route(get(TWC_HOST, p))).text();
      assert.doesNotMatch(page, /<style|<iframe|\son[a-z]+\s*=|javascript:|fonts\.googleapis/i, p);
      for (const m of page.matchAll(/<script([^>]*)>/g)) if (!m[1].includes("application/ld+json")) assert.match(m[1], /src="\/assets\/sante\//, p);
      const loaded = [...page.matchAll(/<(?:link|img|script|source)[^>]*(?:href|src|srcset)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith("/dashboard") && !u.startsWith("#"));
      for (const url of loaded) assert.ok(url.startsWith("/assets/sante/") || url.startsWith("https://team.twc.example/"), `${p} ${url}`);
    }
  });
});

test("the header and the page head: navy header with the four pages, no Santé logo, indexable with its own icons and title", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await homeGet(get(TWC_HOST, "/"))).text();
    for (const [href, label] of [["/", "Home"], ["/about/", "About Us"], ["/why/", "Why TWC"], ["/help/", "Help"]]) assert.ok(page.includes(`href="${href}"`) && page.includes(`>${label}</a>`), label);
    assert.match(page, /twc-logo-horizontal-light\.svg/);
    assert.doesNotMatch(page, /sante-logo|sante-favicon|sante-share|navbar-logo/);
    assert.match(page, /<link rel="canonical" href="https:\/\/team\.twc\.example\/">/);
    assert.match(page, /twc-favicon-32\.png/);
    assert.match(page, /"@type":"Organization","name":"Techno Wealth Creators"/);
    assert.match(page, /<title>Techno Wealth Creators \| Your Business\. Your System\. Your Rules\.<\/title>/);
    const signedIn = await (await homeGet(new Request(`https://${TWC_HOST}/`, { headers: { host: TWC_HOST } }))).text();
    assert.match(signedIn, /Login/);
  });
});

test("help: the form posts to /contact/, a sent message goes to the Help page, and the answers keep the team chrome", async () => {
  await withApi(MEMBER, async (calls) => {
    const sent = await contactPost(post(TWC_HOST));
    assert.equal(sent.status, 303);
    assert.equal(sent.headers.get("location"), "/help/?contact=sent#contact-form");
    assert.ok(calls.some((c) => c.url.endsWith("/storefront/v1/contact/")));
    const thanks = await helpGet(get(TWC_HOST, "/help/?contact=sent"));
    const body = await thanks.text();
    assert.match(body, /Thanks! Your message has been sent/);
    assert.match(body, /<meta name="robots" content="noindex">/);
    const refused = await contactPost(post(TWC_HOST, "name=&email=&subject=&message=&website="));
    assert.equal(refused.status, 429);
    const answer = await refused.text();
    assert.match(answer, /<body class="twc">/);
    assert.match(answer, /Too many messages from this connection/);
    assert.match(answer, /Join for ₱1,488/);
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
    assert.match(page, /href="\/funnel\/membership-pack\/checkout\/">Join for ₱1,488/);
  });
});

test("the footer: the team's words, the registrations, the registered business from the site record, the contact, the legal links and the wellness line", async () => {
  await withApi(MEMBER, async () => {
    const page = await (await homeGet(get(TWC_HOST, "/"))).text();
    assert.match(page, /A team of independent Santé distributors\. We are not Santé and not a Santé branch\./);
    assert.match(page, /TWC Inc SEC registration no\.<\/span>2026030244650-00/);
    assert.match(page, /TWC Inc TIN<\/span>802-236-139-00000/);
    assert.match(page, /Registered business<\/span>Nena Santos Trading/);
    assert.match(page, /DTI registration no\.<\/span>1234567/);
    assert.match(page, /<a href="mailto:hello@team\.example\.test">hello@team\.example\.test<\/a>/);
    assert.match(page, /<a href="\/privacy-policy\/">Privacy policy<\/a>/);
    assert.match(page, /Products are for general wellness support only\./);
    assert.match(page, /&#169; \d{4} Techno Wealth Creators\./);
    assert.doesNotMatch(page, /Santé Barley\. All rights|<title>[^<]*Santé Barley/); // the record's display name names the installed app, not the page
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

test("the TWC pages source carries no price: the price is read from the pack, not written", () => {
  for (const file of ["views/twc/pages.ts", "views/twc/layout.ts", "views/twc/content.ts"]) {
    assert.doesNotMatch(readFileSync(path.join(import.meta.dirname, "..", "src", file), "utf8"), /1,?488|148800|₱\s?\d/, file);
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
