/* Signed-out redirects and the Facebook return ticket (ClickUp z8uq9n1kk7, the six ticket rules). All data is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { homePage, lockedHome, session } from "../src/lib/dashboard-flow.ts";
import { storeInboxPage } from "../src/lib/owner-flow.ts";
import { memberRedirect, resetMemberHostMemo, signedOutLocation } from "../src/lib/member-host.ts";
import { asset } from "../src/lib/assets.ts";
import { OFF, ON, TWC, dashOf, fake, withEnv } from "./combined-inbox-kit.ts";
import { SITE } from "./site.ts";

const INBOX = "/dashboard/partnership/store-inbox/";
const dead = { status: 401, body: { error: { code: "unauthorized", message: "Please sign in again." } } };
const member = (owner: boolean) => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: { store_owner: owner } } } });
const MEMBER_HOST = { STOREFRONT_MEMBER_HOST: "dash.example.test" };

test("every signed-out visitor of the store inbox gets an empty fragment: no cookie, a dead session, switch on or off, any store", async () => {
  for (const [vars, site] of [[ON, TWC], [OFF, TWC], [OFF, SITE], [ON, SITE]] as const) {
    await withEnv({ ...vars, STOREFRONT_MEMBER_HOST: undefined }, async () => {
      for (const url of [INBOX, "/dashboard/partnership/store-inbox", `${INBOX}?tab=sms`]) {
        const none = await storeInboxPage(dashOf(fake(), "http://www.santetest.com" + url, {}, site, ""));
        assert.equal(none.headers.get("location"), "/#", url);
        const gone = await storeInboxPage(dashOf(fake({ "member/me": [dead] }), "http://www.santetest.com" + url, {}, site));
        assert.equal(gone.headers.get("location"), "/#", url);
        assert.match(gone.headers.get("set-cookie") ?? "", /__Host-no_member=;|Max-Age=0/);
      }
    });
  }
});

test("on the member host it is the sign-in page with an empty fragment", async () => {
  await withEnv(MEMBER_HOST, async () => {
    const res = await storeInboxPage(dashOf(fake(), "https://dash.example.test" + INBOX, { headers: { host: "dash.example.test" } }, TWC, ""));
    assert.equal(res.headers.get("location"), "/dashboard/sign-in/#");
  });
});

test("session() and homePage() use the same rule; every other page's signed-out redirect is as before", async () => {
  await withEnv({ STOREFRONT_MEMBER_HOST: undefined }, async () => {
    const inbox = await session(dashOf(fake(), "http://www.santetest.com" + INBOX, {}, SITE, ""));
    assert.equal("response" in inbox && inbox.response.headers.get("location"), "/#");
    for (const url of ["/dashboard/", "/dashboard/purchases/", "/dashboard/partnership/store-sms/", "/dashboard/partnership/store-inboxes/"]) {
      const s = await session(dashOf(fake(), "http://www.santetest.com" + url, {}, SITE, ""));
      assert.equal("response" in s && s.response.headers.get("location"), "/", url);
    }
    assert.equal((await homePage(dashOf(fake(), "http://www.santetest.com/dashboard/", {}, SITE, ""))).headers.get("location"), "/");
    assert.equal(signedOutLocation(new Request("http://www.santetest.com" + INBOX)), "/#");
  });
});

test("the member-host redirect adds no fragment of its own, so the browser keeps the ticket's", async () => {
  resetMemberHostMemo();
  const real = globalThis.fetch;
  globalThis.fetch = (async () => Response.json({ ...SITE, id: "site_1" })) as typeof fetch;
  try {
    await withEnv({ ...MEMBER_HOST, STOREFRONT_MEMBER_SITE_HOST: undefined, STOREFRONT_SERVER_SECRET: "s".repeat(48), STOREFRONT_API_BASE: "http://api.test" }, async () => {
      const res = await memberRedirect(new Request("https://shop.example.test" + INBOX, { headers: { host: "shop.example.test" } }), SITE);
      assert.equal(res?.headers.get("location"), "https://dash.example.test" + INBOX);
      assert.ok(!res!.headers.get("location")!.includes("#"));
    });
  } finally {
    globalThis.fetch = real;
    resetMemberHostMemo();
  }
});

/* The script in a made-up window. */
const SCRIPT = readFileSync(new URL("../public/assets/sante/js/store-inbox-ticket.js", import.meta.url), "utf8");
function run(url: string) {
  const address = new URL(url);
  const replaced: string[] = [];
  const listeners: Record<string, (() => void)[]> = {};
  const events: string[] = [];
  const touched: string[] = [];
  const window: Record<string, unknown> = {};
  const location = { get hash() { return address.hash; }, pathname: address.pathname, search: address.search, set hash(v: string) { address.hash = v; } };
  const history = { state: null, replaceState: (_s: unknown, _t: string, to: string) => { replaced.push(to); address.hash = ""; } };
  const storage = new Proxy({}, { get: (_t, key) => { touched.push(String(key)); return () => null; } });
  Object.assign(window, {
    location, history, localStorage: storage, sessionStorage: storage,
    addEventListener: (type: string, fn: () => void) => { (listeners[type] ||= []).push(fn); },
    document: { dispatchEvent: (e: { type: string }) => { events.push(e.type); }, get cookie() { touched.push("cookie"); return ""; }, set cookie(_v: string) { touched.push("cookie"); } },
  });
  const logged: unknown[] = [];
  const console_ = { log: (...a: unknown[]) => logged.push(a), warn: (...a: unknown[]) => logged.push(a), error: (...a: unknown[]) => logged.push(a) };
  vm.runInNewContext(SCRIPT, { window, location, history, document: window.document, console: console_, localStorage: storage, sessionStorage: storage, Event: class { type: string; constructor(t: string) { this.type = t; } }, decodeURIComponent });
  const take = () => (window.NOMessengerReturn as { take: () => unknown }).take();
  return { take, replaced, listeners, events, touched, logged, address };
}
const PAGE = "https://dash.example.test" + INBOX;

test("the page takes the ticket or error from the fragment, removes it, keeps it in memory for one reader only, and never stores or logs it", () => {
  const t = run(`${PAGE}?screen=x#messenger_ticket=abc_DEF-123`);
  assert.deepEqual(t.replaced, [INBOX + "?screen=x"]);
  assert.equal(JSON.stringify(t.take()), JSON.stringify({ ticket: "abc_DEF-123" }));
  assert.equal(t.take(), null);
  assert.deepEqual(t.touched, []);
  assert.deepEqual(t.logged, []);
  const e = run(`${PAGE}#messenger_error=permission_missing`);
  assert.equal(JSON.stringify(e.take()), JSON.stringify({ error: "permission_missing" }));
  assert.deepEqual(e.replaced, [INBOX]);
});

test("a fragment added to an already open page is removed at once, and nothing is held or announced", () => {
  for (const hash of ["#messenger_ticket=later", "#messenger_error=cancelled"]) {
    const t = run(PAGE);
    t.address.hash = hash;
    t.listeners.hashchange.forEach((fn) => fn());
    assert.deepEqual(t.replaced, [INBOX], hash);
    assert.deepEqual(t.events, [], hash);
    assert.equal(t.take(), null, hash);
    assert.deepEqual(t.touched, []);
  }
});

test("a later hashchange does not throw away the return of the page load", () => {
  const t = run(`${PAGE}#messenger_ticket=first`);
  t.address.hash = "#messenger_ticket=second";
  t.listeners.hashchange.forEach((fn) => fn());
  assert.equal(JSON.stringify(t.take()), JSON.stringify({ ticket: "first" }));
});

test("other fragments are left alone", () => {
  for (const hash of ["", "#", "#inbox", "#team"]) assert.deepEqual(run(PAGE + hash).replaced, [], hash);
});

const OWNER_REPLIES = () => ({ "member/me": [member(true)], "member/owner/ping": [{ status: 200, body: { ok: true } }], "member/pack": [{ status: 200, body: { pack: null, registration: null } }] });

test("the ticket script is the page's first script, only for the combined Inbox", async () => {
  await withEnv({ STOREFRONT_MEMBER_HOST: undefined, ...ON }, async () => {
    const res = await storeInboxPage(dashOf(fake(OWNER_REPLIES()), "http://www.santetest.com" + INBOX, {}, TWC));
    assert.equal(res.status, 200);
    const page = await res.text();
    const scripts = [...page.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
    assert.equal(scripts[0], `<script src="${asset("js/store-inbox-ticket.js")}">`);
  });
  for (const [vars, site] of [[OFF, TWC], [ON, SITE]] as const) {
    await withEnv({ STOREFRONT_MEMBER_HOST: undefined, ...vars }, async () => {
      const page = await (await storeInboxPage(dashOf(fake(OWNER_REPLIES()), "http://www.santetest.com" + INBOX, {}, site))).text();
      assert.doesNotMatch(page, /store-inbox-ticket/);
    });
  }
});

test("the combined page has its sheet and screen scripts and no tab row; off, or another store, the page has none of them", async () => {
  const render = (vars: Record<string, string | undefined>, site: typeof SITE) => withEnv({ STOREFRONT_MEMBER_HOST: undefined, ...vars }, async () =>
    (await storeInboxPage(dashOf(fake(OWNER_REPLIES()), "http://www.santetest.com" + INBOX, {}, site))).text());
  const on = await render(ON, TWC);
  for (const file of ["css/pack-store-inbox-all.css", "js/store-inbox-screens.js", "js/store-inbox-messenger.js"]) assert.ok(on.includes(asset(file)), file);
  assert.ok(on.indexOf(asset("js/store-inbox-messenger.js")) < on.indexOf(asset("js/store-inbox-boot.js")));
  assert.match(on, /data-combined="1"/);
  assert.match(on, /<div class="cb-tools sms-app" id="cb-tools"><\/div>/);
  assert.doesNotMatch(on, /id="ss-tabs"/);
  for (const [vars, site] of [[OFF, TWC], [ON, SITE]] as const) {
    const page = await render(vars, site);
    assert.doesNotMatch(page, /store-inbox-all|store-inbox-screens|store-inbox-messenger|data-combined|cb-tools|cb-head/);
    assert.match(page, /<div id="ss-tabs"><\/div>\n  <div id="ib-root">/);
  }
});

/* F9: a signed-in visitor sent away from the store inbox must not carry the ticket along. */
const who = (over: Record<string, unknown> = {}) => ({ status: 200, body: { member: { ...member(true).body.member, ...over } } });
const AWAY: [string, () => Record<string, { status: number; body: unknown }[]>, string][] = [
  ["an affiliate goes Home", () => ({ "member/me": [who({ membership_type: "affiliate" })] }), "/dashboard/?notice=not-allowed"],
  ["the required form", () => ({ "member/me": [who({ registration_required: true })] }), "/dashboard/membership-form/"],
  ["an unconfirmed email", () => ({ "member/me": [who({ email_verified: false })], "member/email": [{ status: 200, body: { email: "a@example.test", verified: false, required: true } }] }),
    `/dashboard/confirm-email/?next=${encodeURIComponent(INBOX)}`],
  ["a locked account", () => ({ ...OWNER_REPLIES(), "member/pack": [{ status: 200, body: { pack: { order_number: "SP-1", payment_status: "rejected", lock: { accounts: [] } }, registration: null } }] }), "/dashboard/purchases/"],
];

test("every other redirect away from the store inbox ends in an empty fragment too", async () => {
  await withEnv({ STOREFRONT_MEMBER_HOST: undefined, ...ON }, async () => {
    for (const [name, replies, to] of AWAY) {
      const res = await storeInboxPage(dashOf(fake(replies()), "http://www.santetest.com" + INBOX, {}, TWC));
      assert.equal(res.headers.get("location"), `${to}#`, name);
    }
  });
});

test("the same redirects from another page stay exactly as they were", async () => {
  await withEnv({ STOREFRONT_MEMBER_HOST: undefined, ...ON }, async () => {
    const url = "http://www.santetest.com/dashboard/purchases/";
    for (const [name, replies, to] of AWAY.slice(0, 2)) {
      const s = await session(dashOf(fake(replies()), url, {}, TWC));
      assert.equal("response" in s && s.response.headers.get("location"), to, name);
    }
    const s = await session(dashOf(fake(AWAY[2][1]()), url, {}, TWC));
    assert.equal("response" in s && s.response.headers.get("location"), `/dashboard/confirm-email/?next=${encodeURIComponent("/dashboard/purchases/")}`);
    const locked = await lockedHome(dashOf(fake(AWAY[3][1]()), url, {}, TWC));
    assert.equal(locked?.headers.get("location"), "/dashboard/purchases/");
  });
});
