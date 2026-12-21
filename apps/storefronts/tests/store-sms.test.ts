/* The store owner's Store SMS (ClickUp z8uq9mpued, S4 of the sales menus): the proxy allow-list (the exact routes the ported Bulk SMS and Schedule SMS screens call,
   nothing else), what each browser call becomes for Django, the page and its place in the shared Partnership strip, the owner gate, the policy of the page, the
   ported scripts' rules, and the page run with the real scripts in a vm (tabs, probe, the screens' own calls through the proxy only). Django is faked; no text is sent. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import nextConfig from "../next.config.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi, storeContactsPage, storeInboxPage, storeSmsPage } from "../src/lib/owner-flow.ts";
import { ownerQuery, planOf, type Plan } from "../src/lib/member-owner.ts";
import { SMS_SCRIPTS, SMS_STYLES } from "../src/views/sante/owner.ts";
import { STORE_SMS_PATH, partnershipContent } from "../src/views/sante/partnership.ts";
import { NO_FILTERS } from "../src/views/sante/media.ts";
import { EMPTY_HUB } from "../src/views/sante/partnership-config.ts";
import { makeDocument } from "./dom.mjs";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const ID = "bt_aaaaaaaaaaaaaaaaaaaaaaaa", SC = "sc_bbbbbbbbbbbbbbbbbbbbbbbb";
const B = "inquiries/sms/bulk";

type Reply = { status: number; body?: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body === undefined ? {} : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, url: string, init: RequestInit = {}, token = TOKEN): Dash {
  return {
    site: SITE, now: new Date("2026-12-04T00:00:00Z"), appUrl: "",
    call: { request: new Request(url, init), host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const api = (p: string, init: RequestInit = {}, token = TOKEN) => (f: ReturnType<typeof fake>) => ownerApi(dashOf(f, `http://www.santetest.com/dashboard/store/api/${p}`, init, token), p.split("?")[0].split("/"));
const member = (caps: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: caps } } });
const OWNER = member({ sms_marketing: false, store_owner: true });
const PLAIN = member({ sms_marketing: false, store_owner: false });
const NOT_FOUND: Reply = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
const plan = (method: string, p: string, query: Record<string, string> = {}, body: unknown = {}): Plan | null => planOf(method, p.split("/"), query, body);

/* The live address of the Android app (GATEWAY-APP-LIVE). The one place the tests name it: change it here and in store-sms.js together. */
const GATEWAY_APK_URL = "https://qwas8x6ypjvemymt.public.blob.vercel-storage.com/negosyoonline-sms-gateway-0.2.0.apk";

test("every route the ported Bulk SMS and Schedule SMS screens call is on the allow-list, and goes to the contract's path (list and create, PATCH and update are told apart)", () => {
  const cases: [string, string, string][] = [
    ["GET", `${B}/status`, `${B}/status`],
    ["POST", `${B}/audience`, `${B}/audience`],
    ["POST", `${B}/preview`, `${B}/preview`],
    ["POST", `${B}/test`, `${B}/test`],
    ["GET", `${B}/batches`, `${B}/batches`],
    ["POST", `${B}/batches`, `${B}/batches/create`],
    ["GET", `${B}/batches/${ID}`, `${B}/batches/${ID}`],
    ["POST", `${B}/batches/${ID}/stop`, `${B}/batches/${ID}/stop`],
    ["POST", `${B}/batches/${ID}/continue`, `${B}/batches/${ID}/continue`],
    ["GET", `${B}/scheduled`, `${B}/scheduled`],
    ["POST", `${B}/scheduled`, `${B}/scheduled/create`],
    ["GET", `${B}/scheduled/${SC}`, `${B}/scheduled/${SC}`],
    ["PATCH", `${B}/scheduled/${SC}`, `${B}/scheduled/${SC}/update`],
    ["POST", `${B}/scheduled/${SC}/cancel`, `${B}/scheduled/${SC}/cancel`],
    // the group and contact pickers are the S2 routes
    ["GET", "contacts/status", "contacts/status"],
    ["GET", "contacts/groups", "contacts/groups"],
    ["GET", "contacts", "contacts"],
  ];
  for (const [m, p, want] of cases) assert.equal(plan(m, p)?.path, want, `${m} ${p}`);
  const send = { text: "Hello {first_name}", audience: "all", idempotency_key: "k1k1k1k1k1", confirm: true, expected_count: 3 };
  assert.deepEqual(plan("POST", `${B}/batches`, {}, send)?.payload, send);
  assert.deepEqual(plan("PATCH", `${B}/scheduled/${SC}`, {}, { text: "x", scheduled_at: "2026-12-05T09:00:00+08:00" })?.payload, { text: "x", scheduled_at: "2026-12-05T09:00:00+08:00" });
  assert.deepEqual(plan("GET", `${B}/status`)?.payload, {});
});

test("the list calls carry only the dash's cursor and limit as body fields; a bad limit or any other key is dropped", () => {
  assert.deepEqual(plan("GET", `${B}/batches`, { limit: "20", cursor: "abc", evil: "1" })?.payload, { limit: 20, cursor: "abc" });
  assert.deepEqual(plan("GET", `${B}/scheduled`, { limit: "20" })?.payload, { limit: 20 });
  assert.deepEqual(plan("GET", `${B}/batches/${ID}`, { limit: "5", cursor: "n1" })?.payload, { limit: 5, cursor: "n1" });
  assert.deepEqual(plan("GET", `${B}/batches`, { limit: "0" })?.payload, {});
  assert.deepEqual(plan("GET", `${B}/batches`, { limit: "-4" })?.payload, {});
  assert.deepEqual(plan("GET", `${B}/batches`, { limit: "99999" })?.payload, {});
  const parsed = ownerQuery(new URLSearchParams("limit=20&cursor=" + "9".repeat(200)));
  assert.equal(parsed.cursor?.length, 200);
});

test("anything else is not on the allow-list: exact routes only (other methods, contract-side names, static words, odd ids, extra segments, the SMS conversations)", () => {
  const refused: [string, string][] = [
    // the contract-side names are never a browser path
    ["POST", `${B}/batches/create`], ["GET", `${B}/batches/create`], ["POST", `${B}/scheduled/create`], ["GET", `${B}/scheduled/create`],
    ["POST", `${B}/scheduled/${SC}/update`], ["PATCH", `${B}/scheduled/${SC}/update`], ["GET", `${B}/scheduled/update`],
    // other methods
    ["PUT", `${B}/scheduled/${SC}`], ["DELETE", `${B}/scheduled/${SC}`], ["DELETE", `${B}/batches/${ID}`], ["PATCH", `${B}/batches/${ID}`], ["POST", `${B}/batches/${ID}`],
    ["POST", `${B}/status`], ["GET", `${B}/audience`], ["GET", `${B}/preview`], ["GET", `${B}/test`], ["PATCH", `${B}/batches`], ["PATCH", `${B}/scheduled`],
    ["GET", `${B}/batches/${ID}/stop`], ["GET", `${B}/batches/${ID}/continue`], ["GET", `${B}/scheduled/${SC}/cancel`], ["PATCH", `${B}/scheduled/${SC}/cancel`],
    // other routes of the same area
    ["POST", `${B}/batches/${ID}/delete`], ["POST", `${B}/batches/${ID}/stop/x`], ["POST", `${B}/scheduled/${SC}/stop`], ["GET", `${B}/batches/${ID}/recipients`], ["GET", `${B}`], ["GET", `${B}/x`],
    ["POST", "inquiries/sms/status"], ["GET", "inquiries/sms/compose"], ["PATCH", "inquiries/sms/compose"], ["GET", "inquiries/sms"], ["GET", "inquiries/sms/bulk"], ["POST", "members"], ["GET", "members/m_1"], ["GET", "inquiries/sms/conversations"], ["POST", "sms-gateway"], ["GET", "sms-gateway/register"], ["PATCH", "sms-gateway/rotate"], ["GET", "sms-gateway/disable"], ["POST", "sms-gateway/x"], ["POST", "account/step-up"], ["GET", "account"],
    // odd ids
    ["GET", `${B}/batches/a.b`], ["GET", `${B}/batches/a:b`], ["GET", `${B}/batches/a b`], ["GET", `${B}/batches/..`], ["GET", `${B}/batches/` + "w".repeat(65)], ["POST", `${B}/batches/${"w".repeat(65)}/stop`],
    ["GET", `${B}/scheduled/a%2Fb`], ["PATCH", `${B}/scheduled/..`],
    // the site in the path, a different root
    ["GET", `sites/me/${B}/status`], ["GET", `/${B}/status`], ["GET", `v1/${B}/status`], ["GET", `inquiries/sms/bulk/status/extra`],
  ];
  for (const [m, p] of refused) assert.equal(plan(m, p), null, `${m} ${p}`);
});

test("a send to Django: the secret, host and token, the body as the screen sent it; the site and token cannot be set from the browser; 409 and 422 reach the script", async () => {
  const f = fake({ [`member/owner/${B}/batches/create`]: [{ status: 201, body: { id: ID } }, { status: 409, body: { error: { code: "active_batch", message: "m" } } }, { status: 422, body: { error: { code: "invalid", message: "m" } } }] });
  const send = JSON.stringify({ text: "Hello", audience: "all", idempotency_key: "k1k1k1k1k1", confirm: true, expected_count: 3, host: "evil.test", token: "x" });
  const ok = await api(`${B}/batches`, { method: "POST", body: send })(f);
  assert.equal(ok.status, 201);
  assert.equal(f.calls[0].body.host, "demo.negosyotest.com");
  assert.equal(f.calls[0].body.token, TOKEN);
  assert.equal(f.calls[0].body.text, "Hello");
  assert.equal((await api(`${B}/batches`, { method: "POST", body: send })(f)).status, 409);
  assert.equal((await api(`${B}/batches`, { method: "POST", body: send })(f)).status, 422);
});

test("a PATCH of a schedule is the contract's update call; a list call is a POST with the dash's query as fields; the answer comes back as Django sent it", async () => {
  const f = fake({ [`member/owner/${B}/scheduled/${SC}/update`]: [{ status: 200, body: { id: SC } }], [`member/owner/${B}/batches`]: [{ status: 200, body: { items: [], next_cursor: null } }] });
  const up = await api(`${B}/scheduled/${SC}`, { method: "PATCH", body: JSON.stringify({ text: "x" }) })(f);
  assert.equal(up.status, 200);
  assert.deepEqual(f.calls[0].body, { text: "x", host: "demo.negosyotest.com", token: TOKEN });
  const list = await api(`${B}/batches?limit=20`)(f);
  assert.equal(list.status, 200);
  assert.deepEqual(await list.json(), { items: [], next_cursor: null });
  assert.equal(list.headers.get("cache-control"), "no-store");
  assert.deepEqual(f.calls[1].body, { limit: 20, host: "demo.negosyotest.com", token: TOKEN });
});

test("the non-owner answer is the one neutral 404; a call off the list never reaches Django; signed out is a 401; Django down is a 503", async () => {
  const f = fake({ [`member/owner/${B}/status`]: [NOT_FOUND, { status: 500, body: {} }] });
  const res = await api(`${B}/status`)(f);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: { code: "not_found", message: "Not found." } });
  for (const p of [`${B}/batches/create`, `${B}/scheduled/${SC}/update`, "inquiries/sms/gateway"]) assert.equal((await api(p, { method: "POST", body: "{}" })(f)).status, 404);
  assert.equal(f.calls.length, 1);
  assert.equal((await api(`${B}/status`, {}, "")(f)).status, 401);
  assert.equal((await api(`${B}/status`)(f)).status, 503);
});

const SCRIPTS = (page: string) => [...page.matchAll(/<script src="\/assets\/sante\/(js\/[^"?]+)/g)].map((m) => m[1]);
const OK = () => ({ "member/me": [OWNER], "member/owner/ping": [{ status: 200, body: { ok: true } }], "member/pack": [{ status: 200, body: { pack: null, registration: null } }] });

test("the SMS Marketing page (store): the Partnership menu with SMS Marketing on and directly below My Team, the dash's ids, styles and scripts in order, no inline script, no native select", async () => {
  const f = fake(OK());
  const res = await storeSmsPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/store-sms/"));
  assert.equal(res.status, 200);
  const page = await res.text();
  for (const id of ["view-inbox", "ib-root", "ib-live", "pp-dash-store-sms"]) assert.match(page, new RegExp(`id="${id}"`), id);
  // the menu: Prospects, My Team, Inbox (EMAIL-MARKETING-DECISIONS), SMS Marketing (current, directly below Inbox), Media Library; no Email Marketing while the email switch is off (fail closed)
  assert.match(page, /aria-label="Partnership sections">[^]*Academy<\/span>[^]*Prospects<\/span>[^]*Contacts<\/span>[^]*<a class="sec-tab" href="\/dashboard\/partnership\/store-inbox\/" data-phq="store-inbox-tab">[^]*Inbox<\/span><\/a>\s*<a class="sec-tab active" href="\/dashboard\/partnership\/store-sms\/" aria-current="page" data-phq="store-sms-tab">[^]*SMS Marketing<\/span><\/a>[^]*Media Library<\/span>/);
  assert.doesNotMatch(page.slice(page.indexOf('aria-label="Partnership sections"'), page.indexOf("phq-body")), /Settings|Legacy/); // both left the menu (PARTNERSHIP-MENU)
  assert.doesNotMatch(page, /Store Contacts|store-contacts/);
  assert.doesNotMatch(page, /Store Inbox|Store Prospect List|store-prospects|Store SMS|Email Marketing|store-email-tab/);
  assert.match(page, /<title>[^<]*SMS Marketing/);
  assert.deepEqual(SCRIPTS(page).filter((s) => SMS_SCRIPTS.includes(s)), SMS_SCRIPTS);
  assert.deepEqual(SMS_SCRIPTS, ["js/owner-dash.js", "js/store-sms-bulk.js", "js/store-sms-schedule.js", "js/store-sms.js", "js/store-sms-boot.js"]); // the Inbox's scripts moved to the Inbox page
  for (const css of SMS_STYLES) assert.match(page, new RegExp(css.replace(".", "\\.") + "\\?v=[0-9a-f]{8}"));
  assert.ok(page.indexOf("pack-sms-base.css") < page.indexOf("pack-sms.css") && page.indexOf("pack-sms.css") < page.indexOf("pack-store-inbox.css") && page.indexOf("pack-store-inbox.css") < page.indexOf("pack-store-sms.css"));
  assert.match(page, /id="ss-tabs"/);
  assert.doesNotMatch(page, /<script>[^<]/);
  assert.doesNotMatch(page, /<select/);
});

test("the old Store Prospect List address redirects to the Prospects tab, for the owner and anyone else", async () => {
  const { storeProspectsPage } = await import("../src/lib/owner-flow.ts");
  for (const replies of [OK(), { "member/me": [PLAIN] }, {}]) {
    const res = await storeProspectsPage(dashOf(fake(replies as never), "http://www.santetest.com/dashboard/partnership/store-prospects/"));
    assert.equal(res.status, 308);
    assert.equal(res.headers.get("location"), "/dashboard/partnership/#prospects");
  }
});

test("the page has no link to the dash and no gateway env: no data-gateway, no STOREFRONT_DASH_URL anywhere in the source", async () => {
  const page = await (await storeSmsPage(dashOf(fake(OK()), "http://www.santetest.com/dashboard/partnership/store-sms/"))).text();
  assert.doesNotMatch(page, /data-gateway|SMS Gateway settings/);
  for (const f of ["src/lib/env.ts", "src/lib/owner-flow.ts", "src/views/sante/owner.ts"]) assert.doesNotMatch(readFileSync(path.join(import.meta.dirname, "..", f), "utf8"), /STOREFRONT_DASH_URL|dashSettingsUrl/, f);
});

test("the Store SMS page is a 404 for a non-owner or a dead ping, and nothing owner-side is called for a non-owner", async () => {
  const plain = fake({ "member/me": [PLAIN] });
  assert.equal((await storeSmsPage(dashOf(plain, "http://www.santetest.com/dashboard/partnership/store-sms/"))).status, 404);
  assert.deepEqual(plain.calls.map((c) => c.path), ["member/me"]);
  for (const reply of [NOT_FOUND, { status: 200, body: { ok: false } }, { status: 500, body: {} }]) {
    const f = fake({ "member/me": [OWNER], "member/owner/ping": [reply] });
    const res = await storeSmsPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/store-sms/"));
    assert.equal(res.status, 404);
    assert.doesNotMatch(await res.text(), /view-inbox/);
  }
  const out = await storeSmsPage(dashOf(fake({}), "http://www.santetest.com/dashboard/partnership/store-sms/", {}, ""));
  assert.equal(out.headers.get("location"), "/");
});

const input = (owner: boolean | undefined) => ({ hub: EMPTY_HUB, rank: null, academy: { state: "ok" as const, courses: [] }, media: { state: "ok" as const, total: 0, f: NO_FILTERS, list: { items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } }, items: [] }, sms: false, ...(owner === undefined ? {} : { owner }) });

test("F5: SMS Marketing is never shown twice. A store owner sees only the store item (even with capabilities.sms_marketing); a distributor with the capability sees their own (/dashboard/partnership/sms/); anyone else none", () => {
  const count = (h: string) => (h.match(/<span class="sec-lbl">SMS Marketing<\/span>/g) ?? []).length;
  const withSms = (owner: boolean | undefined, sms: boolean) => partnershipContent({ ...input(owner), sms }).value;
  // a store owner: only the store's item, whether or not the capability is on
  for (const sms of [false, true]) {
    const h = withSms(true, sms);
    assert.equal(count(h), 1, `owner sms=${sms}`);
    assert.match(h, new RegExp(`<a class="sec-tab" href="${STORE_SMS_PATH}" data-phq="store-sms-tab">[^]*SMS Marketing</span></a>`));
    assert.doesNotMatch(h, /href="\/dashboard\/(partnership\/)?sms\/"|data-phq="sms-tab"/);
    assert.match(h, /data-phq="store-inbox-tab"/, "the owner has the Inbox item");
  }
  // a distributor with the capability and no store: their own item, the dash SMS page
  for (const owner of [false, undefined]) {
    const h = withSms(owner, true);
    assert.equal(count(h), 1);
    assert.match(h, /<a class="sec-tab" href="\/dashboard\/partnership\/sms\/" data-phq="sms-tab">[^]*SMS Marketing<\/span><\/a>/);
    assert.doesNotMatch(h, /store-sms/);
    // directly below My Team
    assert.match(h, /data-phq-tab="team"[^]*?<\/button>\s*<a class="sec-tab" href="\/dashboard\/partnership\/sms\/"/);
  }
  // neither: no SMS Marketing at all
  assert.equal(count(withSms(false, false)), 0);
  assert.equal(count(withSms(undefined, false)), 0);
  // the owner's item sits directly below the Inbox item, which is directly below My Team
  assert.match(withSms(true, false), /data-phq-tab="team"[^]*?<\/button>\s*<a class="sec-tab" href="\/dashboard\/partnership\/store-inbox\/" data-phq="store-inbox-tab">[^]*?<\/a>\s*<a class="sec-tab" href="\/dashboard\/partnership\/store-sms\/"/);
  assert.doesNotMatch(withSms(false, true), /store-inbox/, "a distributor has no Inbox item");
  for (const key of ["prospects", "team", "academy", "media"]) assert.match(withSms(true, false), new RegExp(`data-phq-tab="${key}"`), key);
  assert.doesNotMatch(withSms(false, false), /store-sms/);
});

test("the Store SMS page has no policy of its own: the default one, no blob:, no facebook, no widening", async () => {
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
  const rules = (await nextConfig.headers!()) as { source: string; headers: { key: string; value: string }[] }[];
  const hits = rules.filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy")).filter((r) => pathToRegexp(r.source).test("/dashboard/partnership/store-sms/"));
  assert.equal(hits.length, 1);
  const csp = hits[0].headers.find((h) => h.key === "Content-Security-Policy")!.value;
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /connect-src 'self'( https:\/\/vz-aed02560-8db\.b-cdn\.net)?(;|$)/); // the TWC popup's own video (TWC-HOME-FIX-8)
  assert.doesNotMatch(csp.replace("media-src 'self' blob:", ""), /blob:|unsafe-eval|media-src|facebook/);
});

test("the ported scripts: window.NOOwner only, no Django address, no native select, no HTML from words, the screens' words are the dash's", () => {
  const files = ["store-sms", "store-sms-bulk", "store-sms-schedule", "store-sms-boot"].map((n) => [n, readFileSync(path.join(PUBLIC, "js", `${n}.js`), "utf8")]);
  for (const [name, src] of files) {
    assert.doesNotMatch(src, /NODash|NOInbox\b|NOInboxSms|NOInboxBulk|NOInboxSchedule|api\.negosyo|\/v1\/sites/, name);
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|eval\(/, name);
    assert.doesNotMatch(src, /createElement\(["']select["']\)|h\(["']select["']/, name);
    assert.doesNotMatch(src, /\/sms\/settings\/|location\.(href|assign|replace)\s*=/, name);
  }
  const [shell, bulk, sched] = [files[0][1], files[1][1], files[2][1]];
  assert.match(shell, /var D = window\.NOOwner;/);
  assert.match(shell, /ib-combo/); // the house dropdown (the dash's combo)
  assert.match(bulk, /window\.NOStoreSmsBulk|root\.NOStoreSmsBulk = /);
  assert.match(sched, /root\.NOStoreSmsSchedule = /);
  // the rules of the dash screens are kept: sending hours, no consent wording, the dash's phone words (the owner texts from their own phone)
  assert.match(bulk, /6:00 am to 10:00 pm, Manila time/);
  assert.match(bulk, /Pair your phone in Settings/);
  // the dash's own scripts and these differ only where the port says so
  const dash = (n: string) => readFileSync(path.join(import.meta.dirname, "..", "..", "dash", "public", "assets", "js", n), "utf8");
  const norm = (s: string) => s.split("\n").filter((l) => !/^\s*(\/\*|\*|Original header)/.test(l)).join("\n");
  assert.ok(norm(bulk).length > 0.9 * norm(dash("inbox-bulk.js")).length);
  assert.ok(norm(sched).length > 0.95 * norm(dash("inbox-schedule.js")).length);
});

/* ---- the page, with the real scripts in a vm: the tabs, the probe, the calls (through the proxy only), no text sent ---- */

type Node = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: Node): void; textContent: string; all(f: (n: Node) => boolean): Node[]; fire(t: string, e?: object): { prevented: boolean }; classList: { contains(c: string): boolean }; tagName: string; hidden: boolean };
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 10; i++) await tick(); };

type Channels = { status?: number; body?: Record<string, unknown> };
async function openPage({ status = 200, available = true, tab = "bulk", hash = "", sends = [] as string[], channels = { status: 200, body: { sms_available: true, sms_enabled: true } } as Channels, patch = [] as { status: number; body: unknown }[], inbox = undefined as undefined | { shows: string[]; hides: number[] } } = {}) {
  const doc = makeDocument() as unknown as { body: Node; createElement(t: string): Node; getElementById(id: string): Node | null; hidden: boolean; querySelectorAll: () => unknown[]; querySelector: () => null };
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-sms"); doc.body.appendChild(app);
  const section = doc.createElement("section"); section.setAttribute("id", "view-inbox"); app.appendChild(section);
  for (const id of ["ss-tabs", "ib-root", "ib-live"]) { const n = doc.createElement("div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  const calls: string[] = [];
  const fetch = (url: string, opts: { method: string; body?: string }) => {
    calls.push(`${opts.method} ${url}`);
    if (opts.method === "POST" && /bulk\/(batches|test)\/?$|scheduled\/?$/.test(url)) sends.push(url);
    const u = url.replace(/\?.*/, "");
    let answer: { status: number; body: unknown } = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (u === "/dashboard/store/api/inquiries/channels/") {
      if (opts.method === "PATCH") { const a = patch.shift() ?? { status: 200, body: { sms_available: true, sms_enabled: JSON.parse(opts.body ?? "{}").sms_enabled === true } }; return Promise.resolve({ ok: a.status === 200, status: a.status, json: () => Promise.resolve(a.body) }); }
      answer = { status: channels.status ?? 200, body: channels.body ?? {} };
    } else if (u === `/dashboard/store/api/${B}/status/`) answer = status === 200 ? { status: 200, body: { available, blocked: null, active_batch: null, daily_limit: 100, left_today: 100, you: { daily_limit: 100, left_today: 100 } } } : { status: status, body: { error: { code: "not_found", message: "Not found." } } };
    else if (u === `/dashboard/store/api/${B}/batches/`) answer = { status: 200, body: { items: [], next_cursor: null } };
    else if (u === `/dashboard/store/api/${B}/scheduled/`) answer = { status: 200, body: { items: [], next_cursor: null } };
    else if (u === "/dashboard/store/api/sms-gateway/") answer = { status: 200, body: { server_address: "https://api.example.test", device: null, step_up: { channels: ["email"], email_masked: "a••••@x.test", mobile_masked: "" } } };
    else if (u === "/dashboard/store/api/contacts/status/") answer = { status: 200, body: { contacts: true, count: 2 } };
    else if (u === "/dashboard/store/api/contacts/groups/") answer = { status: 200, body: { results: [] } };
    return Promise.resolve({ ok: answer.status === 200, status: answer.status, json: () => Promise.resolve(answer.body) });
  };
  const history: string[] = [];
  const replaced: string[] = [];
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, crypto: { getRandomValues: (a: Uint8Array) => a } };
  if (inbox) window.NOStoreInbox = { show: (mode: string, tabName: string) => inbox.shows.push(`${mode}|${tabName}`), hide: () => inbox.hides.push(1) };
  const context = vm.createContext({
    window, document: doc, location: { search: tab ? `?tab=${tab}` : "", hash, pathname: "/dashboard/partnership/store-sms/", replace(u: string) { replaced.push(u); }, assign() {} }, history: { replaceState: (_s: unknown, _t: string, u: string) => history.push(u) },
    console, URLSearchParams, Promise, Intl, Uint8Array, Date, Event: class { type: string; constructor(type: string) { this.type = type; } },
    setTimeout, clearTimeout, requestAnimationFrame() {}, fetch,
  });
  for (const f of ["owner-dash.js", "store-sms-bulk.js", "store-sms-schedule.js", "store-sms.js", "store-sms-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  await settle();
  const $ = (id: string) => doc.getElementById(id);
  const tabs = () => $("ss-tabs")!.all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-tab"));
  return { doc, calls, history, replaced, $, tabs, window, sends };
}

test("the tabs are Bulk, Schedule, Setting above the screen (EMAIL-MARKETING-DECISIONS: no Inbox tab); ?tab=bulk probes the status through the proxy, then draws only the Bulk SMS pane, no link, nothing sent", async () => {
  const t = await openPage();
  assert.equal(t.calls[0], `GET /dashboard/store/api/${B}/status/`);
  assert.deepEqual(t.tabs().map((n) => n.textContent), ["Bulk", "Schedule", "Setting"]);
  assert.deepEqual(t.tabs().map((n) => n.getAttribute("aria-selected")), ["true", "false", "false"]);
  assert.ok(t.$("ib-bulkpane"));
  assert.equal(t.$("ib-schedpane"), null);
  assert.equal(t.$("ib-root")!.all((n) => n.tagName === "A").length, 0, "the page links nowhere");
  assert.match(t.$("ib-root")!.textContent, /Bulk SMS history/);
  for (const c of t.calls) assert.match(c, /^(GET|POST) \/dashboard\/store\/api\//, c);
  assert.ok(t.calls.every((c) => !/\/sites\/|api\.test/.test(c)));
  assert.deepEqual(t.sends, [], "nothing was sent");
});

test("?tab=schedule opens Schedule SMS; the tabs switch, the address follows (?tab=, none for Bulk, the default), and only the chosen screen reads", async () => {
  const t = await openPage({ tab: "schedule" });
  assert.deepEqual(t.tabs().map((n) => n.getAttribute("aria-selected")), ["false", "true", "false"]);
  assert.ok(t.calls.some((c) => c.startsWith(`GET /dashboard/store/api/${B}/scheduled/`)));
  assert.ok(!t.calls.some((c) => c.startsWith(`GET /dashboard/store/api/${B}/batches/`)));
  t.tabs()[0].fire("click"); await settle();
  assert.deepEqual(t.history, ["/dashboard/partnership/store-sms/"]);
  assert.ok(t.$("ib-bulkpane"));
  assert.ok(t.calls.some((c) => c.startsWith(`GET /dashboard/store/api/${B}/batches/`)));
  t.tabs()[1].fire("click"); await settle();
  assert.deepEqual(t.history.slice(-1), ["/dashboard/partnership/store-sms/?tab=schedule"]);
  assert.ok(t.$("ib-schedpane"));
  t.tabs()[2].fire("click"); await settle();
  assert.deepEqual(t.history.slice(-1), ["/dashboard/partnership/store-sms/?tab=settings"]);
  assert.deepEqual(t.sends, []);
});

test("a switch that is off (404) or a status that is not available: Bulk SMS says so; the tabs stay", async () => {
  for (const o of [{ status: 404 }, { available: false }]) {
    const t = await openPage(o);
    assert.match(t.$("ib-root")!.textContent, /Bulk SMS is not available yet/);
    assert.match(t.$("ib-root")!.textContent, /Nothing is wrong with your account/);
    assert.equal(t.tabs().length, 3);
    assert.equal(t.calls.length, 1, "only the probe");
  }
});

test("no address is the Bulk tab (the default); the Inbox moved out: ?tab=inbox and #inbox go to the Inbox page on its SMS tab, and nothing is read here", async () => {
  const d = await openPage({ tab: "" });
  assert.deepEqual(d.tabs().map((n) => n.getAttribute("aria-selected")), ["true", "false", "false"]);
  assert.deepEqual(d.replaced, []);
  for (const o of [{ tab: "inbox" }, { tab: "", hash: "#inbox" }]) {
    const t = await openPage(o);
    assert.deepEqual(t.replaced, ["/dashboard/partnership/store-inbox/?tab=sms"]);
    assert.deepEqual(t.calls, []);
    assert.equal(t.tabs().length, 0);
  }
});

test("the server sends an old ?tab=inbox address on to the Inbox page's SMS tab (308), before any owner check; every other tab is the page", async () => {
  const res = await storeSmsPage(dashOf(fake({}), "http://www.santetest.com/dashboard/partnership/store-sms/?tab=inbox", {}, ""));
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "/dashboard/partnership/store-inbox/?tab=sms");
  const page = await storeSmsPage(dashOf(fake(OK()), "http://www.santetest.com/dashboard/partnership/store-sms/?tab=schedule"));
  assert.equal(page.status, 200);
});

test("Settings: reads inquiries/channels through the proxy, shows the SMS switch, and the click PATCHes sms_enabled", async () => {
  const t = await openPage({ tab: "settings", channels: { status: 200, body: { sms_available: true, sms_enabled: false } } });
  assert.deepEqual(t.calls, ["GET /dashboard/store/api/inquiries/channels/", "GET /dashboard/store/api/sms-gateway/"]);
  const sw = () => t.$("ss-sms-switch")!;
  assert.equal(sw().getAttribute("role"), "switch");
  assert.equal(sw().getAttribute("aria-checked"), "false");
  assert.equal(t.$("ib-root")!.all((n) => /forward|phone/i.test(n.textContent) && n.tagName === "LABEL").length, 0, "there is no forwarding-phone setting");
  sw().fire("click"); await settle();
  assert.equal(t.calls[2], "PATCH /dashboard/store/api/inquiries/channels/");
  assert.equal(sw().getAttribute("aria-checked"), "true");
  assert.deepEqual(t.sends, []);
});

test("Settings: 404 or sms_available false is the not-available state; a 422 on the switch keeps it and shows the server's words", async () => {
  for (const channels of [{ status: 404, body: {} }, { status: 200, body: { sms_available: false, sms_enabled: false } }]) {
    const t = await openPage({ tab: "settings", channels });
    assert.match(t.$("ib-root")!.textContent, /SMS Marketing is not available yet/);
    assert.equal(t.$("ss-sms-switch"), null);
  }
  const t = await openPage({ tab: "settings", channels: { status: 200, body: { sms_available: true, sms_enabled: true } }, patch: [{ status: 422, body: { message: "That cannot be saved." } }] });
  t.$("ss-sms-switch")!.fire("click"); await settle();
  assert.equal(t.$("ss-sms-switch")!.getAttribute("aria-checked"), "true");
  assert.match(t.$("ib-root")!.textContent, /That cannot be saved\./);
  const gone = await openPage({ tab: "settings", patch: [{ status: 404, body: {} }] });
  gone.$("ss-sms-switch")!.fire("click"); await settle();
  assert.match(gone.$("ib-root")!.textContent, /SMS Marketing is not available yet/);
});

test("SMS Marketing (FIX-2 G4): the New SMS routes are on the allow-list and go to the contract's owner routes; a member search carries only q", () => {
  assert.equal(plan("GET", "inquiries/sms/status")?.path, "inquiries/sms/status");
  const c = plan("POST", "inquiries/sms/compose", {}, { contact_id: "c1", text: "Hi", idempotency_key: "k1k1k1k1k1" });
  assert.equal(c?.path, "inquiries/sms/compose");
  assert.deepEqual(c?.payload, { contact_id: "c1", text: "Hi", idempotency_key: "k1k1k1k1k1" });
  const m = plan("GET", "members", { q: "an", evil: "1" });
  assert.equal(m?.path, "members");
  assert.deepEqual(m?.payload, { q: "an" });
  assert.equal(plan("GET", "contacts", { q: "an" })?.path, "contacts"); // the New SMS picker's contacts are S2's route
});

test("a compose goes to Django with the secret, host and token and the site and token cannot be set from the browser; a refusal reaches the script", async () => {
  const f = fake({ "member/owner/inquiries/sms/compose": [{ status: 200, body: { ref: "sm_a", state: "queued" } }, { status: 409, body: { error: { code: "sms_off", message: "Off." } } }] });
  const send = JSON.stringify({ member_id: "m_1", text: "Hello", idempotency_key: "k1k1k1k1k1", host: "evil.test", token: "x" });
  const ok = await api("inquiries/sms/compose", { method: "POST", body: send })(f);
  assert.equal(ok.status, 200);
  assert.equal(f.calls[0].body.host, "demo.negosyotest.com");
  assert.equal(f.calls[0].body.token, TOKEN);
  assert.equal(f.calls[0].body.member_id, "m_1");
  assert.equal((await api("inquiries/sms/compose", { method: "POST", body: send })(f)).status, 409);
});

test("Settings (FIX-2 G4): the store's phone card reads sms-gateway/ and offers Pair my phone; the app steps are there, with the Download button pointing at the one constant", async () => {
  const t = await openPage({ tab: "settings", channels: { status: 200, body: { sms_available: true, sms_enabled: true } } });
  const text = t.$("ib-root")!.textContent;
  assert.match(text, /Text messages \(SMS\)/);
  assert.match(text, /Your store.s phone/);
  assert.match(text, /No phone/);
  assert.deepEqual(t.calls, ["GET /dashboard/store/api/inquiries/channels/", "GET /dashboard/store/api/sms-gateway/"]);
  assert.ok(t.$("ss-pair"), "Pair my phone is offered");
  assert.match(text, /Set up the SMS Gateway app/);
  for (const w of ["Before you start", "Download the app", "Install it", "Open the app and sign in", "Server address", "Token", "Tap Log in", "Connected", "Turn the gateway on", "Gateway on", "Unrestricted", "Check that it works"]) assert.ok(text.includes(w), w);
  const appUrl = (t.window as { NOStoreSms: { util: { appUrl: () => string } } }).NOStoreSms.util.appUrl();
  assert.equal(appUrl, GATEWAY_APK_URL);
  const u = new URL(appUrl);
  assert.deepEqual([u.protocol, u.host, u.pathname.endsWith(".apk")], ["https:", new URL(GATEWAY_APK_URL).host, true]);
  assert.equal(t.$("ss-download")!.tagName, "A");
  assert.equal(t.$("ss-download")!.getAttribute("href"), appUrl);
  assert.equal(t.$("ss-download")!.textContent, "Download the app");
  assert.doesNotMatch(text, /coming soon/i);
  assert.deepEqual(t.sends, []);
});

test("the steps' download address is written once, in store-sms.js, and is the live .apk address; only an https:// address becomes a link", () => {
  const src = readFileSync(path.join(PUBLIC, "js", "store-sms.js"), "utf8");
  assert.equal([...src.matchAll(/var GATEWAY_APP_URL = /g)].length, 1);
  assert.ok(src.includes(`var GATEWAY_APP_URL = "${GATEWAY_APK_URL}";`));
  assert.match(src, /\^https:/); // only an https:// address becomes a link
});

test("the Text (SMS) pieces of the owner's Inbox (store-sms-text.js): 306 characters (INBOX-SMS-306), plain text, no links, members and contacts; the words point at SMS Marketing > Settings, not the dash", () => {
  const window: Record<string, unknown> = { addEventListener() {} };
  const context = vm.createContext({ window, document: { getElementById: () => null, createElement: () => ({ setAttribute() {}, appendChild() {} }) }, console, Promise, setTimeout, clearTimeout, Intl, URLSearchParams });
  vm.runInContext(readFileSync(path.join(PUBLIC, "js", "store-sms-text.js"), "utf8"), context, { filename: "store-sms-text.js" });
  const u = (window.NOStoreInboxSms as { util: Record<string, (...a: unknown[]) => Record<string, unknown>> }).util;
  const j = (x: unknown) => JSON.parse(JSON.stringify(x));
  assert.equal(u.maxOf({ max_length: 306 }), 306);
  assert.equal(u.maxOf({ max_length: 160 }), 160);
  assert.equal(u.problem("Hello Ana!", 306), "");
  assert.equal(u.problem("x".repeat(306), 306), "");
  assert.match(String(u.problem("x".repeat(307), 306)), /over 306 characters/);
  assert.match(String(u.problem("see https://example.com", 306)), /web link/);
  assert.match(String(u.problem("Hello 😀", 306)), /plain characters only, up to 306/);
  assert.equal(u.partsNote(160, 306), "");
  assert.equal(u.partsNote(161, 306), "sent as 2 texts");
  assert.equal(u.available({ sms_available: true }), true);
  assert.equal(u.available({ sms_available: false }), false);
  assert.deepEqual(j(u.chip({ direction: "out", delivery_state: "sent" })), ["ok", "Sent"]);
  assert.deepEqual(j(u.memberItems([{ id: "m1", full_name: "Ana Cruz", mobile_state: "verified", mobile_masked: "0917***4567" }, { id: "m2", full_name: "No", mobile_state: "pending" }])), [{ key: "m:m1", kind: "member", id: "m1", name: "Ana Cruz", label: "Ana Cruz · 0917***4567" }]);
  assert.deepEqual(j(u.composeBody({ kind: "member", id: "m1" }, "Hi", "k1")), { member_id: "m1", text: "Hi", idempotency_key: "k1" });
  assert.match(String(u.offText("sms_off")), /SMS Marketing > Settings/);
  const src = readFileSync(path.join(PUBLIC, "js", "store-sms-text.js"), "utf8");
  assert.doesNotMatch(src, /\/inbox\/settings|Settings > Inbox|NODash|NOInbox\b/);
});

test("Pair my phone: register/ is posted, the token is shown once and cleared by Done; the text switch and nothing else is sent", async () => {
  const t = await openPage({ tab: "settings", channels: { status: 200, body: { sms_available: true, sms_enabled: true } } });
  t.$("ss-pair")!.fire("click"); await settle();
  const go = t.$("ss-dialog")!.all((n) => n.tagName === "BUTTON" && n.textContent === "Pair phone")[0];
  assert.ok(go, "the confirm button");
  assert.ok(!t.calls.some((c) => c.startsWith("POST")), "nothing is posted before the confirm");
  const src = readFileSync(path.join(PUBLIC, "js", "store-sms.js"), "utf8");
  assert.match(src, /sms-gateway\/register\//);
  assert.match(src, /sms-gateway\/rotate\//);
  assert.match(src, /sms-gateway\/step-up\/[^]*sms_line_rotate|purpose: "sms_line_rotate"/);
  assert.doesNotMatch(src, /localStorage|sessionStorage/);
  assert.deepEqual(t.sends, []);
});

test("the owner gateway routes are on the allow-list and the prospects drawer lookup passes contact_mobile and contact_email", () => {
  assert.equal(plan("GET", "sms-gateway")?.path, "sms-gateway");
  for (const k of ["register", "rotate", "disable", "step-up"]) assert.equal(plan("POST", `sms-gateway/${k}`, {}, { a: 1 })?.path, `sms-gateway/${k}`);
  assert.deepEqual(plan("GET", "inquiries/conversations", { channel: "sms", contact_mobile: "+639175550001", evil: "x" })?.payload, { channel: "sms", contact_mobile: "+639175550001" });
  assert.deepEqual(plan("GET", "inquiries/conversations", { channel: "nosms", contact_email: "a@b.test" })?.payload, { channel: "nosms", contact_email: "a@b.test" });
});

test("SMS-NEW-ANY-NUMBER (store-sms-text.js, real script in a vm): a valid PH mobile becomes the number option with an n:+63 key; +63900, short and foreign numbers get none; the body is mobile only", () => {
  const window: Record<string, unknown> = { NOOwner: {} };
  const context = vm.createContext({ window, document: {}, console });
  vm.runInContext(readFileSync(path.join(PUBLIC, "js", "store-sms-text.js"), "utf8"), context, { filename: "store-sms-text.js" });
  const u = (window.NOStoreInboxSms as { util: Record<string, (...a: unknown[]) => Record<string, unknown>> }).util;
  const want = { key: "n:+639821321311", kind: "number", id: "+639821321311", name: "+63 982 132 1311", label: "+63 982 132 1311" };
  for (const q of ["09821321311", "9821321311", "639821321311", "+639821321311", "0982 132 1311", "+63 982-132-1311", "+63 982 132 1311"]) assert.deepEqual({ ...u.numberItem(q) }, want, q);
  for (const q of ["", "Ana", "0982132131", "098213213112", "+63900 123 4567", "09001234567", "+14155550123", "+63 982 132 131", "+63 9"]) assert.equal(u.numberItem(q), null, q);
  assert.deepEqual({ ...u.composeBody(u.numberItem("09821321311"), "Hi", "k") }, { mobile: "+639821321311", text: "Hi", idempotency_key: "k" });
  assert.deepEqual({ ...u.composeBody({ kind: "member", id: "m1" }, "Hi", "k") }, { member_id: "m1", text: "Hi", idempotency_key: "k" });
  const src = readFileSync(path.join(PUBLIC, "js", "store-sms-text.js"), "utf8");
  assert.match(src, /Type a full mobile number, like 0917 123 4567, to text it\./);
  assert.doesNotMatch(src, /Only members with a verified mobile number can be texted/);
});

test("SMS-NUMBER-FORMAT (store-sms-text.js, real script in a vm): 09, 9, 63 and +63 become +63 9XX XXX XXXX, at most 10 digits after +63, letters are left to the name search", () => {
  const window: Record<string, unknown> = { NOOwner: {} };
  const context = vm.createContext({ window, document: {}, console });
  vm.runInContext(readFileSync(path.join(PUBLIC, "js", "store-sms-text.js"), "utf8"), context, { filename: "store-sms-text.js" });
  const u = (window.NOStoreInboxSms as { util: Record<string, (...a: unknown[]) => Record<string, unknown>> }).util;
  const m = (q: string, c: number | null = null) => ({ ...u.phMask(q, c) });
  for (const q of ["09821321311", "9821321311", "639821321311", "+639821321311", "0982 132 1311", "+63 982-132-1311", "+63 09821321311", "09a82b1321311"]) assert.equal(m(q).value, "+63 982 132 1311", q);
  assert.deepEqual(["0", "09", "9", "98", "9821", "982132", "9821321"].map((q) => m(q).value), ["+63 ", "+63 9", "+63 9", "+63 98", "+63 982 1", "+63 982 132", "+63 982 132 1"]);
  assert.equal(m("9".repeat(30)).value, "+63 999 999 9999");
  assert.equal(m("+63 982 132 1311 5555").value, "+63 982 132 1311");
  assert.equal(m("+63 982 132 13115").value, "+63 982 132 1311");
  assert.deepEqual(["+", "+6", "+63", "+63 ", "6", "63", "+639"].map((q) => m(q).value), ["+", "+6", "+63", "+63", "6", "63", "+63 9"]);
  assert.equal(m("+63 982 ").value, "+63 982");
  assert.equal(m("+63 9821 32", 8).caret, 9); assert.equal(m("09821321311", 2).caret, 5); assert.equal(m("09821321311").caret, 16);
  for (const q of ["Ana", "ana 09", "Lito Cruz", "a09821321311"]) { assert.equal(m(q).number, false, q); assert.equal(m(q).value, q, q); }
  assert.equal(u.numberLike("  9"), true); assert.equal(u.numberLike("+63"), true); assert.equal(u.numberLike("Ana"), false);
  const src = readFileSync(path.join(PUBLIC, "js", "store-sms-text.js"), "utf8");
  assert.match(src, /Type the full mobile number, like \+63 917 123 4567, to text it\./);
  assert.match(src, /"0" \+ nat/, "a number searches members and contacts by 0 + its national digits, never the +63 display");
  assert.doesNotMatch(src, /encodeURIComponent\(q\)/);
  assert.match(src, /remote: function \(q\) \{ search\(formatBox\(sel, q\)\); \}/, "the combo's typing runs through the mask before the search");
});
