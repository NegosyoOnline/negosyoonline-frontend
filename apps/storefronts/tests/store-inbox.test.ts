/* The store owner's Store Inbox (ClickUp z8uq9mpu7f, S3 of the sales menus): the proxy allow-list (every route the ported Inbox scripts call, nothing else), what each
   browser call becomes for Django, the page and its Partnership tab, the owner gate, the policy of the page, the ported scripts' rules, and the page's polling
   (about 15 s while the tab is visible, nothing while it is hidden, no live stream). Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import nextConfig from "../next.config.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi, storeInboxPage } from "../src/lib/owner-flow.ts";
import { ownerQuery, planOf, type Plan } from "../src/lib/member-owner.ts";
import { INBOX_SCRIPTS, INBOX_STYLES, storeInboxContent } from "../src/views/sante/owner.ts";
import { partnershipContent } from "../src/views/sante/partnership.ts";
import { NO_FILTERS } from "../src/views/sante/media.ts";
import { EMPTY_HUB } from "../src/views/sante/partnership-config.ts";
import { makeDocument } from "./dom.mjs";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const WC = "wc_aaaaaaaaaaaaaaaaaaaaaaaa", FM = "fm_bbbbbbbbbbbbbbbbbbbbbbbb", CM = "cm_cccccccccccccccccccccccc";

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

test("every route the ported Inbox scripts call is on the allow-list, and goes to the dash's path as a contract call", () => {
  const cases: [string, string, string][] = [
    ["GET", "inquiries/channels", "inquiries/channels"],
    ["GET", "inquiries/conversations", "inquiries/conversations"],
    ["GET", `inquiries/conversations/${WC}`, `inquiries/conversations/${WC}`],
    ["POST", `inquiries/conversations/${WC}/reply`, `inquiries/conversations/${WC}/reply`],
    ["POST", `inquiries/conversations/${FM}/close`, `inquiries/conversations/${FM}/close`],
    ["POST", "inquiries/bulk-close", "inquiries/bulk-close"],
    ["POST", `inquiries/conversations/${FM}/reopen`, `inquiries/conversations/${FM}/reopen`],
    ["POST", `inquiries/conversations/${WC}/read`, `inquiries/conversations/${WC}/read`],
    ["GET", "inquiries/comments", "inquiries/comments"],
    ["GET", `inquiries/comments/${CM}`, `inquiries/comments/${CM}`],
    ["POST", `inquiries/comments/${CM}/read`, `inquiries/comments/${CM}/read`],
    ["POST", `inquiries/comments/${CM}/reply`, `inquiries/comments/${CM}/reply`],
    ["POST", `inquiries/comments/${CM}/private-reply`, `inquiries/comments/${CM}/private-reply`],
    ["POST", `inquiries/comments/${CM}/hide`, `inquiries/comments/${CM}/hide`],
  ];
  for (const [m, p, want] of cases) assert.equal(plan(m, p)?.path, want, `${m} ${p}`);
  assert.deepEqual(plan("POST", `inquiries/conversations/${WC}/reply`, {}, { text: "Hello", idempotency_key: "k1k1k1k1k1" })?.payload, { text: "Hello", idempotency_key: "k1k1k1k1k1" });
  assert.deepEqual(plan("POST", `inquiries/comments/${CM}/hide`)?.payload, {});
});

test("SMS-BULK-CLOSE (z8uq9mrkhp): bulk-close is a POST with the body passed on; a GET, a PATCH or a sub-path is not mapped", () => {
  const refs = [WC, FM];
  assert.deepEqual(plan("POST", "inquiries/bulk-close", {}, { refs })?.payload, { refs });
  assert.equal(plan("POST", "inquiries/bulk-close")?.path, "inquiries/bulk-close");
  assert.equal(plan("GET", "inquiries/bulk-close"), null);
  assert.equal(plan("PATCH", "inquiries/bulk-close"), null);
  assert.equal(plan("POST", "inquiries/bulk-close/extra"), null);
  assert.equal(plan("POST", "inquiries/bulk-reopen"), null);
});

test("the list calls carry the dash's query as body fields, the known keys only", () => {
  const q = { channel: "nosms", status: "closed", unread: "1", answered: "unanswered", q: "maria", stored_cursor: "30", evil: "1" };
  assert.deepEqual(plan("GET", "inquiries/conversations", q)?.payload, { channel: "nosms", status: "closed", unread: "1", answered: "unanswered", q: "maria", stored_cursor: "30" });
  assert.deepEqual(plan("GET", "inquiries/conversations")?.payload, {});
  assert.deepEqual(plan("GET", "inquiries/comments", { unread: "0", answered: "answered", q: "x", cursor: "abc", channel: "sms" })?.payload, { unread: "0", answered: "answered", q: "x", cursor: "abc" });
  const parsed = ownerQuery(new URLSearchParams("channel=nosms&status=open&stored_cursor=" + "9".repeat(200) + "&q=" + "y".repeat(200)));
  assert.equal(parsed.stored_cursor?.length, 200);
  assert.equal(parsed.q, undefined);
});

test("SMS Marketing (PARTNER-UI-UPDATE-1-FIX-1 F5): the SMS-only unread count passes only channel; the text switch PATCH goes to inquiries/channels/update with its body", () => {
  assert.deepEqual(plan("GET", "inquiries/unread", { channel: "sms", evil: "1" })?.payload, { channel: "sms" });
  assert.equal(plan("GET", "inquiries/unread", { channel: "sms" })?.path, "inquiries/unread");
  assert.deepEqual(plan("GET", "inquiries/conversations", { channel: "sms" })?.payload, { channel: "sms" });
  const sw = plan("PATCH", "inquiries/channels", {}, { sms_enabled: true });
  assert.equal(sw?.path, "inquiries/channels/update");
  assert.deepEqual(sw?.payload, { sms_enabled: true });
});

test("QUICK-REPLY-TEMPLATES: the owner's templates go to their POST sub-paths", () => {
  const p = (m: string, r: string) => planOf(m, r.split("/"), {}, { shortcut: "hello", message: "Hi" })?.path;
  assert.equal(p("GET", "inquiries/sms/templates"), "inquiries/sms/templates");
  assert.equal(p("POST", "inquiries/sms/templates"), "inquiries/sms/templates/add");
  assert.equal(p("PATCH", "inquiries/sms/templates/sqr_1"), "inquiries/sms/templates/sqr_1/update");
  assert.equal(p("DELETE", "inquiries/sms/templates/sqr_1"), "inquiries/sms/templates/sqr_1/delete");
  assert.equal(p("GET", "inquiries/sms/templates/sqr_1"), undefined);
});

test("anything else is not on the allow-list: texts, settings, rules, the stream, other methods, odd refs, extra segments", () => {
  const refused: [string, string][] = [
    ["POST", "inquiries/unread"], ["GET", "inquiries/comments/status"], ["POST", "inquiries/sms/status"], ["GET", "inquiries/sms/compose"], ["POST", "members"], ["GET", "members/m_1"], ["GET", "inquiries/sms/gateway"], ["POST", "sms-gateway"], ["POST", "sms-gateway/x"],
    ["GET", "inquiries/stream"], ["PUT", "inquiries/channels"], ["POST", "inquiries/channels"], ["PATCH", "inquiries/channels/update"], ["DELETE", "inquiries/channels"], ["GET", "inquiries/connection"], ["POST", "inquiries/connection/test"],
    ["POST", "inquiries/messenger/connection"], ["GET", "inquiries/messenger/connect"], ["GET", "inquiries/comment-rules"], ["PUT", "inquiries/comment-rules/automation"],
    ["GET", "inquiries/sms/bulk"], ["POST", "inquiries/sms/bulk/batches/create"],
    ["POST", "inquiries/conversations"], ["DELETE", `inquiries/conversations/${WC}`], ["PATCH", `inquiries/conversations/${WC}/reply`], ["GET", `inquiries/conversations/${WC}/reply`],
    ["POST", `inquiries/conversations/${WC}/delete`], ["POST", `inquiries/conversations/${WC}/reply/x`], ["POST", `inquiries/comments/${CM}/delete`], ["GET", `inquiries/comments/${CM}/hide`],
    ["GET", "inquiries/conversations/status"], ["GET", "inquiries/conversations/unread"], ["GET", "inquiries/comments/sms"],
    ["GET", "inquiries/conversations/ab"], ["GET", "inquiries/conversations/wc_a.b"], ["GET", "inquiries/conversations/wc:a1b2"], ["GET", "inquiries/conversations/wc a1b2"], ["GET", "inquiries/conversations/.."],
    ["GET", "inquiries/conversations/" + "w".repeat(129)], ["GET", "inquiries"], ["GET", "sites/me/inquiries/conversations"],
  ];
  for (const [m, p] of refused) assert.equal(plan(m, p), null, `${m} ${p}`);
});

test("a list call to Django: the secret, host, token and the dash's query as fields; the answer comes back as Django sent it", async () => {
  const body = { items: [{ ref: WC }], stored_next_cursor: null, unread_total: 2 };
  const f = fake({ "member/owner/inquiries/conversations": [{ status: 200, body }] });
  const res = await api("inquiries/conversations?channel=nosms&status=open&q=maria")(f);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), body);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(f.calls[0].body, { channel: "nosms", status: "open", q: "maria", host: "demo.negosyotest.com", token: TOKEN });
});

test("a reply: the text and key go on, and the site and token cannot be set from the browser; Django's 409 and 422 reach the script", async () => {
  const f = fake({ [`member/owner/inquiries/conversations/${WC}/reply`]: [{ status: 200, body: { state: "sent" } }, { status: 409, body: { error: { code: "closed", message: "m" } } }, { status: 422, body: { error: { code: "invalid", message: "m" } } }] });
  const send = JSON.stringify({ text: "Hello", idempotency_key: "k1k1k1k1k1", host: "evil.test", token: "x" });
  const ok = await api(`inquiries/conversations/${WC}/reply`, { method: "POST", body: send })(f);
  assert.equal(ok.status, 200);
  assert.equal(f.calls[0].body.host, "demo.negosyotest.com");
  assert.equal(f.calls[0].body.token, TOKEN);
  assert.equal(f.calls[0].body.text, "Hello");
  assert.equal((await api(`inquiries/conversations/${WC}/reply`, { method: "POST", body: send })(f)).status, 409);
  assert.equal((await api(`inquiries/conversations/${WC}/reply`, { method: "POST", body: send })(f)).status, 422);
});

test("SMS-BULK-CLOSE: the refs go to member/owner/inquiries/bulk-close with the host and token from the session, never the browser; Django's answer and 422 reach the script", async () => {
  const f = fake({ "member/owner/inquiries/bulk-close": [{ status: 200, body: { closed: 2, skipped: 1 } }, { status: 422, body: { error: { code: "invalid", message: "m" } } }] });
  const send = JSON.stringify({ refs: [WC, FM], host: "evil.test", token: "x" });
  const ok = await api("inquiries/bulk-close", { method: "POST", body: send })(f);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { closed: 2, skipped: 1 });
  assert.equal(f.calls[0].body.host, "demo.negosyotest.com");
  assert.equal(f.calls[0].body.token, TOKEN);
  assert.deepEqual(f.calls[0].body.refs, [WC, FM]);
  assert.equal((await api("inquiries/bulk-close", { method: "POST", body: JSON.stringify({ refs: [] }) })(f)).status, 422);
  assert.equal(f.calls.length, 2);
});

test("the non-owner answer is the one neutral 404; a call off the list never reaches Django; signed out is a 401; Django down is a 503", async () => {
  const f = fake({ "member/owner/inquiries/conversations": [NOT_FOUND, { status: 500, body: {} }] });
  const res = await api("inquiries/conversations")(f);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: { code: "not_found", message: "Not found." } });
  for (const p of ["inquiries/sms/gateway", "inquiries/stream"]) assert.equal((await api(p)(f)).status, 404);
  assert.equal(f.calls.length, 1);
  assert.equal((await api("inquiries/conversations", {}, "")(f)).status, 401);
  assert.equal((await api("inquiries/conversations")(f)).status, 503);
});

const SCRIPTS = (page: string) => [...page.matchAll(/<script src="\/assets\/sante\/(js\/[^"?]+)/g)].map((m) => m[1]);

test("the Inbox is shown again (EMAIL-MARKETING-DECISIONS): the owner gets the page with the platform tabs' host and the Inbox scripts in order; a non-owner, a dead ping and a signed-out visitor get the neutral 404 or the sign-in redirect", async () => {
  const owner = fake({ "member/me": [OWNER], "member/owner/ping": [{ status: 200, body: { ok: true } }], "member/pack": [{ status: 200, body: { pack: null, registration: null } }] });
  const res = await storeInboxPage(dashOf(owner, "http://www.santetest.com/dashboard/partnership/store-inbox/"));
  assert.equal(res.status, 200);
  const page = await res.text();
  for (const id of ["view-inbox", "ib-root", "ib-live", "ss-tabs", "pp-dash-store-inbox"]) assert.match(page, new RegExp(`id="${id}"`), id);
  assert.match(page, /<title>[^<]*Inbox/);
  assert.doesNotMatch(page, /<select|Store Inbox/);
  assert.deepEqual(SCRIPTS(page).filter((s) => INBOX_SCRIPTS.includes(s)), INBOX_SCRIPTS);
  assert.match(page, /aria-current="page" data-phq="store-inbox-tab">[^]*Inbox<\/span>/, "the Inbox item of the menu is the current one");
  for (const [replies, token] of [[{ "member/me": [PLAIN] }, TOKEN], [{ "member/me": [OWNER], "member/owner/ping": [NOT_FOUND] }, TOKEN]] as const) {
    const f = fake(replies as unknown as Record<string, Reply[]>);
    const r = await storeInboxPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/store-inbox/", {}, token));
    assert.equal(r.status, 404);
    assert.doesNotMatch(await r.text(), /view-inbox/);
  }
  assert.equal((await storeInboxPage(dashOf(fake({}), "http://www.santetest.com/dashboard/partnership/store-inbox/", {}, ""))).headers.get("location"), "/#"); // an empty fragment: the Facebook ticket never travels on (z8uq9n1kk7)
  // the script order: the shim first, the SMS and email pieces before the Inbox that reads them, the hub after it, the boot script last; the old website chat and Facebook comments are not loaded
  assert.deepEqual(INBOX_SCRIPTS, ["js/owner-dash.js", "js/quick-reply.js", "js/store-sms-text.js", "js/store-email-compose.js", "js/phone-box.js", "js/contact-editor.js", "js/store-inbox.js", "js/store-inbox-hub.js", "js/store-inbox-boot.js"]);
  assert.ok(!INBOX_SCRIPTS.includes("js/store-inbox-comments.js"));
  assert.ok(INBOX_STYLES.includes("css/pack-store-inbox.css") && INBOX_STYLES.includes("css/pack-store-email.css"));
});

const input = (owner: boolean | undefined) => ({ hub: EMPTY_HUB, rank: null, academy: { state: "ok" as const, courses: [] }, media: { state: "ok" as const, total: 0, f: NO_FILTERS, list: { items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } }, items: [] }, sms: false, ...(owner === undefined ? {} : { owner }) });

test("the Partnership menu has an Inbox item for the owner only (below My Team), the own items stay (Media Library included), and Email Marketing shows only when the backend says it is open", () => {
  const owner = partnershipContent(input(true)).value;
  for (const key of ["prospects", "team", "academy", "media"]) assert.match(owner, new RegExp(`data-phq-tab="${key}"`), key);
  assert.match(owner, /Media Library/);
  assert.match(owner, /<a class="sec-tab" href="\/dashboard\/partnership\/store-inbox\/" data-phq="store-inbox-tab">[^]*<span class="sec-lbl">Inbox<\/span><\/a>/);
  assert.doesNotMatch(owner, /Store Inbox|Email Marketing|store-email-tab/, "email is closed by default: fail closed");
  for (const any of [partnershipContent(input(false)).value, partnershipContent(input(undefined)).value]) assert.doesNotMatch(any, /Store Inbox|store-inbox|Email Marketing/);
  const open = partnershipContent({ ...input(true), email: true }).value;
  assert.match(open, /data-phq="store-inbox-tab">[^]*<\/a>\s*<a class="sec-tab" href="\/dashboard\/partnership\/store-email\/" data-phq="store-email-tab">[^]*<span class="sec-lbl">Email Marketing<\/span>/);
  assert.doesNotMatch(partnershipContent({ ...input(false), email: true }).value, /Email Marketing/, "never for a non-owner");
});

test("the Store Inbox page has no policy of its own: the default one, no blob:, no facebook, no widening", async () => {
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
  const rules = (await nextConfig.headers!()) as { source: string; headers: { key: string; value: string }[] }[];
  const hits = rules.filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy")).filter((r) => pathToRegexp(r.source).test("/dashboard/partnership/store-inbox/"));
  assert.equal(hits.length, 1);
  const csp = hits[0].headers.find((h) => h.key === "Content-Security-Policy")!.value;
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /connect-src 'self'( https:\/\/vz-aed02560-8db\.b-cdn\.net)?(;|$)/); // the TWC popup's own video (TWC-HOME-FIX-8)
  assert.doesNotMatch(csp.replace("media-src 'self' blob:", ""), /blob:|unsafe-eval|media-src|facebook/);
});

test("the ported scripts: window.NOOwner only, no Django address, no stream, no native select, no HTML from words", () => {
  const files = ["store-inbox", "store-inbox-comments", "store-inbox-boot"].map((n) => [n, readFileSync(path.join(PUBLIC, "js", `${n}.js`), "utf8")]);
  for (const [name, src] of files) {
    assert.doesNotMatch(src, /NODash|NOInbox\b|api\.negosyo|\/v1\/sites/, name);
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|eval\(/, name);
    assert.doesNotMatch(src, /createElement\(["']select["']\)|h\(["']select["']/, name);
  }
  const inbox = files[0][1];
  assert.match(inbox, /var D = window\.NOOwner;/);
  assert.match(inbox, /function streamOpen\(\) \{\n\s*return;/); // the live stream never opens
  assert.match(inbox, /var EVERY = \{ thread: 15000, list: 15000 \}/);
  assert.match(inbox, /PAGE_PATHS = \{ inbox: \{ "": "\/dashboard\/partnership\/store-inbox\/" \}/);
  assert.doesNotMatch(inbox, /\/inbox\/settings\/|Resume or change in Settings/); // Inbox Settings stay on the dash
  assert.match(inbox, /combo\(/); // the house dropdown
});

/* ---- the page's polling, with the real scripts in a vm and a fake clock ---- */

function makeClock() {
  let now = 0, seq = 0, timers: { id: number; at: number; fn: () => void }[] = [];
  const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
  return {
    setTimeout(fn: () => void, ms: number) { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn }); return id; },
    clearTimeout(id: number) { timers = timers.filter((t) => t.id !== id); },
    pending: () => timers.length,
    settle,
    async advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!next) break;
        timers = timers.filter((t) => t !== next); now = next.at; next.fn(); await settle();
      }
      now = end; await settle();
    },
  };
}

async function openPage(extra: Record<string, unknown> = {}, hook?: { items?: unknown[]; scripts?: string[]; mode?: string; onFetch?: (method: string, url: string) => Promise<unknown> | undefined }) {
  const clock = makeClock();
  type Node = { setAttribute(k: string, v: string): void; appendChild(n: Node): void; querySelector(s: string): Node | null; textContent: string };
  const doc = makeDocument() as unknown as { body: Node; createElement(t: string): Node; fire(t: string): void; getElementById(id: string): Node | null; hidden: boolean; querySelectorAll: () => unknown[]; querySelector: (s: string) => Node | null };
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-inbox"); doc.body.appendChild(app);
  const section = doc.createElement("section"); section.setAttribute("id", "view-inbox"); app.appendChild(section);
  for (const id of ["h-inbox", "ib-root", "ib-live"]) { const n = doc.createElement(id === "h-inbox" ? "h1" : "div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => [];
  doc.querySelector = (sel: string) => doc.body.querySelector(sel);
  doc.hidden = false;
  const calls: string[] = [];
  const streams: string[] = [];
  const conversation = { items: hook?.items ?? [{ ref: WC, display_name: "Maria Santos", snippet: "Hi po", updated_at: "2026-12-03T23:00:00Z", channel: "webchat", source: "stored", status: "open", unread: false }], stored_next_cursor: null, unread_total: 0 };
  const fetch = (url: string, opts: { method: string }) => {
    calls.push(`${opts.method} ${url}`);
    const custom = hook?.onFetch?.(opts.method, url); if (custom) return custom;
    const found = /\/dashboard\/store\/api\/inquiries\/conversations\/\?/.test(url);
    const answer = found ? { status: 200, body: conversation } : { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    return Promise.resolve({ ok: answer.status === 200, status: answer.status, json: () => Promise.resolve(answer.body) });
  };
  const winListeners: Record<string, (() => void)[]> = {};
  const window: Record<string, unknown> = { addEventListener(t: string, f: () => void) { (winListeners[t] = winListeners[t] || []).push(f); }, removeEventListener() {}, innerHeight: 800, ...extra };
  const context = vm.createContext({
    window, document: doc, location: { search: "", pathname: "/dashboard/partnership/store-inbox/", replace() {}, assign() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date,
    Event: class { type: string; constructor(type: string) { this.type = type; } },
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, requestAnimationFrame() {}, fetch,
    EventSource: class { constructor(u: string) { streams.push(u); } close() {} addEventListener() {} },
  });
  for (const f of hook?.scripts ?? ["owner-dash.js", "store-inbox.js", "store-inbox-comments.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  const inbox = window.NOStoreInbox as { show(mode: string, tab: string): void; hide(): void };
  inbox.show(hook?.mode ?? "inbox", "");
  await clock.settle();
  const lists = () => calls.filter((c) => /conversations\/\?/.test(c)).length;
  return { clock, doc, calls, streams, inbox, lists, winListeners, window };
}

test("INBOX-SMS-306: the owner's text reply counts to 306, says \"sent as 2 texts\" over 160 and refuses 307", async () => {
  const SM = "sm_1";
  const answer = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  const thread = { ref: SM, channel: "sms", status: "open", display_name: "Ana", contact_mobile: "0917***4567", unread: false, messages: [], max_length: 306, reply: { open: true, reason: "" } };
  const t = await openPage({}, {
    mode: "sms", scripts: ["owner-dash.js", "store-sms-text.js", "store-inbox.js"],
    items: [{ ref: SM, display_name: "Ana", snippet: "Hi", updated_at: "2026-12-03T23:00:00Z", channel: "sms", source: "stored", status: "open", unread: false }],
    onFetch: (_m, url) => (url.includes(`conversations/${SM}/`) ? answer(thread) : url.includes("channels") ? answer({ sms_available: true, sms_enabled: true }) : undefined),
  });
  type N = { textContent: string; value: string; disabled: boolean; fire(t: string): void; classList: { contains(c: string): boolean }; all(f: (n: N) => boolean): N[] };
  const body = t.doc.body as unknown as N;
  body.all((n) => n.classList.contains("ib-item"))[0].fire("click");
  await t.clock.settle();
  const by = (id: string) => t.doc.getElementById(id) as unknown as N;
  const type = (n: number) => { by("ib-rb").value = "a".repeat(n); by("ib-rb").fire("input"); };
  assert.equal(by("ib-rc").textContent, "0 / 306");
  type(160); assert.equal(by("ib-rc").textContent, "160 / 306");
  type(161); assert.equal(by("ib-rc").textContent, "161 / 306sent as 2 texts");
  type(307); assert.equal(by("ib-rp").textContent, "The message is over 306 characters. Shorten it to send.");
});

test("the page reads through the proxy only (never Django, no site in the path) and opens no live stream", async () => {
  const t = await openPage();
  assert.ok(t.calls.length > 0);
  for (const c of t.calls) assert.match(c, /^GET \/dashboard\/store\/api\/inquiries\/(conversations|comments|channels)\/(\?|$)/, c);
  assert.ok(t.calls.every((c) => !/\/sites\/|api\.test|stream/.test(c)));
  assert.match(t.calls[0], /channel=nosms/);
  assert.deepEqual(t.streams, []);
  const label = t.doc.getElementById("ib-root");
  assert.match(label?.textContent ?? "", /Maria Santos/);
});

test("polling: the list is read every 15 s while the tab is visible, not before", async () => {
  const t = await openPage();
  const n = t.lists();
  await t.clock.advance(14999);
  assert.equal(t.lists(), n, "not before 15 s");
  await t.clock.advance(1);
  assert.equal(t.lists(), n + 1);
  await t.clock.advance(15000);
  assert.equal(t.lists(), n + 2);
  assert.deepEqual(t.streams, []);
});

test("polling: a hidden tab reads nothing and leaves no timer; coming back (visibilitychange or focus) reads at once and starts again", async () => {
  const t = await openPage();
  t.doc.hidden = true; t.doc.fire("visibilitychange");
  const n = t.calls.length;
  await t.clock.advance(120000);
  assert.equal(t.calls.length, n, "nothing while hidden");
  assert.equal(t.clock.pending(), 0, "no timer left running while hidden");
  t.doc.hidden = false; t.doc.fire("visibilitychange"); await t.clock.settle();
  assert.ok(t.calls.length > n, "one read at once on return");
  const l = t.lists();
  await t.clock.advance(15000);
  assert.equal(t.lists(), l + 1, "the 15 s timer runs again");
  t.doc.hidden = true; t.doc.fire("visibilitychange"); await t.clock.advance(60000);
  t.doc.hidden = false;
  const m = t.calls.length;
  (t.winListeners.focus ?? []).forEach((f) => f()); await t.clock.settle();
  assert.ok(t.calls.length > m, "focus reads at once");
});

test("polling: leaving the page stops it", async () => {
  const t = await openPage();
  t.inbox.hide();
  const n = t.calls.length;
  await t.clock.advance(120000);
  assert.equal(t.calls.length, n);
});

test("instant hide on close (z8uq9mrkhp): the pure helpers", async () => {
  const t = await openPage();
  const util = (t.window.NOStoreInbox as { util: { withoutHeld(i: { ref: string }[], h: Record<string, boolean>): { ref: string }[]; leavesList(f: string, to: string): boolean } }).util;
  const items = [{ ref: "a" }, { ref: "b" }, { ref: "c" }];
  assert.deepEqual(util.withoutHeld(items, { b: true }).map((i) => i.ref), ["a", "c"]);
  assert.equal(util.withoutHeld(items, {}).length, 3);
  assert.equal(util.leavesList("open", "closed"), true);
  assert.equal(util.leavesList("closed", "open"), true);
  assert.equal(util.leavesList("open", "open"), false);
  assert.equal(util.leavesList("closed", "closed"), false);
});

async function closeFlow(closeAnswer: { status: number; body: unknown }) {
  const iso = "2026-12-03T23:00:00Z";
  const two = [
    { ref: WC, display_name: "Maria Santos", snippet: "Hi po", updated_at: iso, channel: "webchat", source: "stored", status: "open", unread: false },
    { ref: FM, display_name: "Jose Reyes", snippet: "Hello", updated_at: "2026-12-03T22:00:00Z", channel: "messenger", source: "stored", status: "open", unread: false },
  ];
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  const t = await openPage({}, {
    items: two,
    onFetch: (method, url) => {
      if (method === "POST" && url.includes(`/conversations/${WC}/close/`)) return gate.then(() => ({ ok: closeAnswer.status < 400, status: closeAnswer.status, json: () => Promise.resolve(closeAnswer.body) }));
      if (method === "GET" && url.includes(`/conversations/${WC}/`) && !url.includes("?")) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ref: WC, channel: "webchat", status: "open", display_name: "Maria Santos", messages: [], reply: { open: true } }) });
      return undefined;
    },
  });
  type N = { tagName: string; classList: { contains(c: string): boolean }; getAttribute(k: string): string | null; fire(t: string): void; all(f: (n: N) => boolean): N[] };
  const root = t.doc.getElementById("ib-root") as unknown as N;
  const rows = () => root.all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item")).map((n) => n.getAttribute("data-ref"));
  const wcRow = () => root.all((n) => n.tagName === "BUTTON" && n.getAttribute("data-ref") === WC)[0];
  assert.deepEqual(rows().sort(), [FM, WC].sort());
  wcRow().fire("click"); await t.clock.settle();
  const closeBtn = () => root.all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-open"))[0];
  assert.ok(closeBtn(), "the thread is open with its Close button");
  return { t, rows, closeBtn, release, root };
}

test("closing one conversation hides its row at once (Open filter), before the server answers, and a poll in flight does not bring it back", async () => {
  const f = await closeFlow({ status: 200, body: { ref: WC, status: "closed" } });
  f.closeBtn().fire("click"); await f.t.clock.settle();
  assert.deepEqual(f.rows(), [FM], "gone before the POST has answered");
  await f.t.clock.advance(15000); /* a list poll lands while the close is still running */
  assert.deepEqual(f.rows(), [FM], "the poll does not flash it back");
  f.release(); await f.t.clock.settle();
  assert.deepEqual(f.rows(), [FM], "still gone after the server answered");
  await f.t.clock.advance(15000);
  assert.deepEqual(f.rows(), [FM]);
});

test("a failed close puts the row back", async () => {
  const f = await closeFlow({ status: 500, body: { error: { code: "x", message: "m" } } });
  f.closeBtn().fire("click"); await f.t.clock.settle();
  assert.deepEqual(f.rows(), [FM]);
  f.release(); await f.t.clock.settle();
  assert.deepEqual(f.rows().sort(), [FM, WC].sort(), "back where it was");
});
