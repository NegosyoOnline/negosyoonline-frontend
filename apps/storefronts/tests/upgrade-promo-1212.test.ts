/* The 12.12 Membership Upgrade promo on the affiliate Home (ClickUp z8uq9mrcv8). */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { homePage } from "../src/lib/dashboard-flow.ts";
import { UPGRADE_1212, UPGRADE_TEST_NOW_ENV, upgradeVisible } from "../src/lib/membership-upgrade-1212.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const fetchImpl = (url: string) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    const next = (replies[route] ?? []).shift();
    return Promise.resolve(next ? Response.json(next.body, { status: next.status }) : Response.json({ error: { code: "affiliate_not_allowed", message: "no" } }, { status: 403 }));
  };
  return { fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, now: string): Dash {
  return {
    site: SITE, now: new Date(now), appUrl: "",
    call: { request: new Request("http://www.santetest.com/dashboard/"), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const me = (extra: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Joy Lim", email: "j@x.test", mobile: "+971501234567", email_verified: true, mobile_verified: true, ...extra } } });
const AFFILIATE = me({ membership_type: "affiliate", capabilities: { sms_marketing: false, affiliate: true, store_owner: false } });
const PLAIN = me({ membership_type: "member", capabilities: { sms_marketing: false, affiliate: false, store_owner: false } });

const DURING = "2026-12-12T04:00:00Z";
const BEFORE = "2026-12-09T04:00:00Z";
const AFTER = "2026-12-15T16:00:00Z"; // 2026-12-16 00:00 Manila

async function home(member: Reply, now: string, vars: Record<string, string | undefined>): Promise<string> {
  const saved: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) { saved[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
  try { return await (await homePage(dashOf(fake({ "member/me": [member] }), now))).text(); }
  finally { for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
}

test("during the window the affiliate Home opens with the promo: banner, title, OFFER ENDS IN, exact CTA href, the note", async () => {
  const page = await home(AFFILIATE, DURING, { NODE_ENV: "production" });
  assert.match(page, /<section class="s12 up12" id="up12"/);
  assert.ok(page.indexOf('id="up12"') < page.indexOf('class="mh-welcome"'), "above the welcome header");
  assert.match(page, /12-12-membership-upgrade-hero-2000x667\.webp\?v=[0-9a-f]{8}" alt="12\.12 Santé Membership Upgrade Extended\. Increase your potential retail profit from 20% to 40%\." width="2000" height="667"/);
  assert.match(page, /<h3>12\.12 Membership Upgrade<\/h3><p>December 10–15, 2026 Only!<\/p>/);
  assert.match(page, /OFFER ENDS IN:/);
  assert.match(page, /<a class="s12-viewbtn" href="https:\/\/go\.twcako\.com\/upgrade" data-campaign="12_12_membership_upgrade_2026" data-up-cta>/);
  assert.match(page, /UPGRADE NOW/);
  assert.match(page, /Starting at <strong>₱1,388<\/strong> · Free Shipping Nationwide/);
  assert.match(page, /js\/upgrade-1212\.js\?v=/);
  assert.doesNotMatch(page, /sale-1212\.js|data-s12-add|s12-details/);
  assert.match(page, /data-affiliate-home/, "every existing affiliate section stays");
});

test("before the start, in production, nothing is rendered", async () => {
  const page = await home(AFFILIATE, BEFORE, { NODE_ENV: "production", [UPGRADE_TEST_NOW_ENV]: "2026-12-12T12:00:00+08:00" });
  assert.doesNotMatch(page, /up12|upgrade-1212|go\.twcako\.com/);
});

test("after the end nothing is rendered", async () => {
  const page = await home(AFFILIATE, AFTER, { NODE_ENV: "production" });
  assert.doesNotMatch(page, /up12|upgrade-1212|go\.twcako\.com/);
});

test("the dev override is honoured outside production only", async () => {
  const dev = await home(AFFILIATE, AFTER, { NODE_ENV: "development", [UPGRADE_TEST_NOW_ENV]: "2026-12-09T12:00:00+08:00" });
  assert.match(dev, /OFFER STARTS IN:/);
  const prod = await home(AFFILIATE, AFTER, { NODE_ENV: "production", [UPGRADE_TEST_NOW_ENV]: "2026-12-09T12:00:00+08:00" });
  assert.doesNotMatch(prod, /up12/);
  assert.equal(upgradeVisible(new Date(AFTER), { NODE_ENV: "development", [UPGRADE_TEST_NOW_ENV]: "2026-12-12T12:00:00+08:00" })?.phase, "during");
  assert.equal(upgradeVisible(new Date(AFTER), { NODE_ENV: "development", [UPGRADE_TEST_NOW_ENV]: "2026-12-16T00:00:00+08:00" }), null);
  assert.equal(upgradeVisible(new Date(DURING), { NODE_ENV: "production" })?.phase, "during");
});

test("the window is Dec 10 00:00 to Dec 16 00:00 Manila, and the member Home does not carry the promo", async () => {
  assert.equal(UPGRADE_1212.starts_at, "2026-12-10T00:00:00+08:00");
  assert.equal(UPGRADE_1212.ends_at, "2026-12-16T00:00:00+08:00");
  assert.equal(upgradeVisible(new Date("2026-12-15T15:59:59Z"), { NODE_ENV: "production" })?.phase, "during"); // 23:59:59 Dec 15 Manila
  assert.equal(upgradeVisible(new Date("2026-12-09T15:59:59Z"), { NODE_ENV: "production" }), null); // 23:59:59 Dec 9 Manila
  const member = await home(PLAIN, DURING, { NODE_ENV: "production" });
  assert.doesNotMatch(member, /up12|go\.twcako\.com|upgrade-1212/);
});
