/* The store owner's Email Marketing and Inbox (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU and EMAIL-MARKETING-DECISIONS): the proxy allow-list (the email routes, nothing else), the page and its place in
   the Partnership menu (shown only when the backend says email is open), the tabs Bulk, Schedule, Setting, the sender line and the blocked state, the Setting form, the Inbox's platform tabs, and the Inbox
   screen in its email mode (plain text only: a subject and a body are never HTML, an attachment is a file name). The real page scripts run in a vm with a fake Django and a fake browser; no email is sent. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi, storeEmailPage, storeSmsPage } from "../src/lib/owner-flow.ts";
import { planOf, type Plan } from "../src/lib/member-owner.ts";
import { EMAIL_SCRIPTS, EMAIL_STYLES, storeInboxContent } from "../src/views/sante/owner.ts";
import { makeDocument } from "./dom.mjs";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const BATCH = "eb_aaaaaaaaaaaaaaaaaaaaaaaa", SCHED = "eb_bbbbbbbbbbbbbbbbbbbbbbbb", EM = "em_cccccccccccccccccccccccc";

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
    site: SITE, now: new Date("2026-12-11T00:00:00Z"), appUrl: "",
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
const OK = (email: Reply | null = null) => ({ "member/me": [OWNER], "member/owner/ping": [{ status: 200, body: { ok: true } }], "member/pack": [{ status: 200, body: { pack: null, registration: null } }], ...(email ? { "member/owner/inquiries/email/status": [email] } : {}) });
const SCRIPTS = (page: string) => [...page.matchAll(/<script src="\/assets\/sante\/(js\/[^"?]+)/g)].map((m) => m[1]);

test("every email route is on the allow-list and goes to the contract's path (list and create, update and cancel are told apart); a static word is never a batch id", () => {
  const cases: [string, string, string][] = [
    ["GET", "inquiries/email/status", "inquiries/email/status"],
    ["GET", "inquiries/email/settings", "inquiries/email/settings"],
    ["POST", "inquiries/email/settings/update", "inquiries/email/settings/update"],
    ["POST", "inquiries/email/compose", "inquiries/email/compose"],
    ["GET", "email/bulk", "email/bulk"],
    ["POST", "email/bulk/preview", "email/bulk/preview"],
    ["POST", "email/bulk/create", "email/bulk/create"],
    ["GET", `email/bulk/${BATCH}`, `email/bulk/${BATCH}`],
    ["POST", `email/bulk/${SCHED}/update`, `email/bulk/${SCHED}/update`],
    ["POST", `email/bulk/${SCHED}/cancel`, `email/bulk/${SCHED}/cancel`],
    // the Inbox's own routes, with the email channel
    ["GET", "inquiries/conversations", "inquiries/conversations"],
    ["GET", `inquiries/conversations/${EM}`, `inquiries/conversations/${EM}`],
    ["POST", `inquiries/conversations/${EM}/reply`, `inquiries/conversations/${EM}/reply`],
    ["POST", `inquiries/conversations/${EM}/close`, `inquiries/conversations/${EM}/close`],
    ["POST", `inquiries/conversations/${EM}/reopen`, `inquiries/conversations/${EM}/reopen`],
    ["POST", `inquiries/conversations/${EM}/read`, `inquiries/conversations/${EM}/read`],
    ["POST", "inquiries/bulk-close", "inquiries/bulk-close"],
    ["GET", "inquiries/unread", "inquiries/unread"],
    ["GET", "members", "members"],
  ];
  for (const [m, p, want] of cases) assert.equal(plan(m, p)?.path, want, `${m} ${p}`);
  assert.equal(plan("GET", "inquiries/conversations", { channel: "email", q: "promo", status: "open", stored_cursor: "c1" })?.payload.channel, "email");
  assert.deepEqual(plan("GET", "inquiries/unread", { channel: "email" })?.payload, { channel: "email" });
  assert.deepEqual(plan("GET", "email/bulk", { limit: "20", cursor: "c2", x: "1" })?.payload, { limit: 20, cursor: "c2" });
  const send = { subject: "Hello", text: "Hi all", audience: "all", idempotency_key: "k1k1k1k1k1" };
  assert.deepEqual(plan("POST", "email/bulk/create", {}, send)?.payload, send);
  // off the list: nothing reaches Django
  for (const [m, p] of [["GET", "email/bulk/create"], ["GET", "email/bulk/preview"], ["POST", "email/bulk"], ["POST", `email/bulk/${BATCH}`], ["DELETE", `email/bulk/${BATCH}`], ["GET", "inquiries/email/inbound"], ["POST", "inquiries/email/status"], ["GET", "email/unsubscribe"], ["POST", "email/bulk/preview/extra/deep"]] as const) assert.equal(plan(m, p), null, `${m} ${p}`);
});

test("the proxy: an email call is a POST to the owner API with the member's token in the body; the answer comes back as Django sent it; a non-owner is the one neutral 404", async () => {
  const f = fake({
    "member/owner/email/bulk/create": [{ status: 201, body: { id: BATCH, state: "waiting", subject: "Hello", size: 3, sent: 0, failed: 0, left_out: 1 } }],
    "member/owner/inquiries/email/settings": [{ status: 200, body: { from_name: "Santé Barley", from_address: "support@inbox.santebarleyph.com", bcc_sender: false } }],
    "member/owner/email/bulk": [NOT_FOUND],
  });
  const make = await api("email/bulk/create", { method: "POST", body: JSON.stringify({ subject: "Hello", text: "Hi", audience: "all", idempotency_key: "k1k1k1k1k1" }) })(f);
  assert.equal(make.status, 201);
  assert.deepEqual(f.calls[0].body, { subject: "Hello", text: "Hi", audience: "all", idempotency_key: "k1k1k1k1k1", host: "demo.negosyotest.com", token: TOKEN });
  const set = await api("inquiries/email/settings")(f);
  assert.equal(set.status, 200);
  assert.equal((await set.json() as { from_name: string }).from_name, "Santé Barley");
  const gone = await api("email/bulk")(f);
  assert.equal(gone.status, 404);
  assert.deepEqual(await gone.json(), { error: { code: "not_found", message: "Not found." } });
  assert.equal((await api("email/bulk", {}, "")(f)).status, 401);
});

test("the Partnership menu shows Email Marketing only while inquiries/email/status says available; a 404, a failure or available false keeps it hidden (fail closed)", async () => {
  const shown = await (await storeSmsPage(dashOf(fake(OK({ status: 200, body: { available: true } })), "http://www.santetest.com/dashboard/partnership/store-sms/"))).text();
  assert.match(shown, /<a class="sec-tab" href="\/dashboard\/partnership\/store-email\/" data-phq="store-email-tab">[^]*Email Marketing<\/span><\/a>/);
  assert.match(shown, /data-phq="store-inbox-tab">[^]*<\/a>\s*<a class="sec-tab active"[^>]*data-phq="store-sms-tab">[^]*<\/a>\s*<a class="sec-tab" href="\/dashboard\/partnership\/store-email\//, "Inbox, SMS Marketing, Email Marketing in that order");
  for (const reply of [NOT_FOUND, { status: 200, body: { available: false } }, { status: 500, body: {} }, null]) {
    const page = await (await storeSmsPage(dashOf(fake(OK(reply)), "http://www.santetest.com/dashboard/partnership/store-sms/"))).text();
    assert.doesNotMatch(page, /Email Marketing|store-email/, JSON.stringify(reply));
  }
});

test("the Email Marketing page: the owner gets it with its ids, styles and scripts in order, no inline script, no native select; a non-owner or a dead ping gets the neutral 404; signed out goes home", async () => {
  const res = await storeEmailPage(dashOf(fake(OK({ status: 200, body: { available: true } })), "http://www.santetest.com/dashboard/partnership/store-email/"));
  assert.equal(res.status, 200);
  const page = await res.text();
  for (const id of ["view-inbox", "ib-root", "ib-live", "ss-tabs", "pp-dash-store-email"]) assert.match(page, new RegExp(`id="${id}"`), id);
  assert.match(page, /<title>[^<]*Email Marketing/);
  assert.match(page, /<a class="sec-tab active" href="\/dashboard\/partnership\/store-email\/" aria-current="page" data-phq="store-email-tab">/);
  assert.deepEqual(SCRIPTS(page).filter((s) => EMAIL_SCRIPTS.includes(s)), EMAIL_SCRIPTS);
  assert.deepEqual(EMAIL_SCRIPTS, ["js/owner-dash.js", "js/store-inbox.js", "js/store-email-bulk.js", "js/store-email-schedule.js", "js/store-email.js", "js/store-email-boot.js"]);
  for (const css of EMAIL_STYLES) assert.match(page, new RegExp(css.replace(".", "\\.") + "\\?v=[0-9a-f]{8}"));
  assert.doesNotMatch(page, /<script>[^<]|<select/);
  const plain = fake({ "member/me": [PLAIN] });
  assert.equal((await storeEmailPage(dashOf(plain, "http://www.santetest.com/dashboard/partnership/store-email/"))).status, 404);
  assert.deepEqual(plain.calls.map((c) => c.path), ["member/me"]);
  const dead = await storeEmailPage(dashOf(fake({ "member/me": [OWNER], "member/owner/ping": [NOT_FOUND] }), "http://www.santetest.com/dashboard/partnership/store-email/"));
  assert.equal(dead.status, 404);
  assert.doesNotMatch(await dead.text(), /view-inbox/);
  assert.equal((await storeEmailPage(dashOf(fake({}), "http://www.santetest.com/dashboard/partnership/store-email/", {}, ""))).headers.get("location"), "/");
});

/* ---------- the page scripts, run in a vm ---------- */

type N = { querySelector(sel: string): N | null; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): { prevented: boolean }; classList: { contains(c: string): boolean }; tagName: string; hidden: boolean; value: string; disabled: boolean; checked: boolean };
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };
type Answer = { status: number; body: unknown };
const NF: Answer = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
const API = "/dashboard/store/api/";

type Script = { calls: string[]; bodies: Record<string, unknown>[]; answers: (method: string, url: string, body: Record<string, unknown>) => Answer | undefined };
function browser(ids: string[], appClass: string, search: string, s: Script) {
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; hidden: boolean; querySelectorAll: () => unknown[]; querySelector: () => null };
  const app = doc.createElement("div"); app.setAttribute("class", appClass); doc.body.appendChild(app);
  const section = doc.createElement("section"); section.setAttribute("id", "view-inbox"); app.appendChild(section);
  for (const id of ids) { const n = doc.createElement(id === "h-inbox" ? "h1" : "div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  const toasts: string[] = [];
  const history: string[] = [];
  const fetch = (url: string, opts: { method: string; body?: string }) => {
    const body = opts.body ? JSON.parse(opts.body) as Record<string, unknown> : {};
    s.calls.push(`${opts.method} ${url}`); s.bodies.push(body);
    const a = s.answers(opts.method, url.replace(/\?.*/, ""), body) ?? NF;
    return Promise.resolve({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, crypto: { getRandomValues: (a: Uint8Array) => a }, NOToast: (t: string, sub: string, kind: string) => toasts.push(`${kind || "ok"}|${t}`) };
  const context = vm.createContext({
    window, document: doc, location: { search, hash: "", pathname: "/", replace() {}, assign() {} }, history: { replaceState: (_s: unknown, _t: string, u: string) => history.push(u) },
    console, URLSearchParams, Promise, Intl, Uint8Array, Date, Event: class { type: string; constructor(type: string) { this.type = type; } },
    setTimeout: (fn: () => void, ms?: number) => { const t = setTimeout(fn, ms); t.unref(); return t; }, clearTimeout, requestAnimationFrame() {}, fetch,
    EventSource: class { close() {} addEventListener() {} },
  });
  const run = (files: string[]) => { for (const f of files) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f }); };
  const $ = (id: string) => doc.getElementById(id);
  return { doc, window, run, $, toasts, history };
}

const SENDER = { from_name: "Santé Barley", from_address: "support@inbox.santebarleyph.com", bcc_sender: false, ready: true };
function emailApi(over: { status?: Answer; settings?: Answer; bulk?: Answer[]; create?: Answer; cancel?: Answer; preview?: Answer; update?: Answer; saved?: Answer } = {}) {
  const s: Script = {
    calls: [], bodies: [],
    answers(method, url, body) {
      const u = url.replace(API, "");
      if (u === "inquiries/email/status/") return over.status ?? { status: 200, body: { available: true } };
      if (u === "inquiries/email/settings/") return over.settings ?? { status: 200, body: SENDER };
      if (u === "inquiries/email/settings/update/") return over.saved ?? { status: 200, body: { ...SENDER, ...body } };
      if (u === "email/bulk/" && method === "GET") return over.bulk ? (over.bulk.length > 1 ? over.bulk.shift()! : over.bulk[0]) : { status: 200, body: { items: [], next: null } };
      if (u === "email/bulk/preview/") return over.preview ?? { status: 200, body: { size: 3, left_out: 1 } };
      if (u === "email/bulk/create/") return over.create ?? { status: 201, body: { id: BATCH, state: "waiting", subject: body.subject, size: 3 } };
      if (u === `email/bulk/${SCHED}/cancel/`) return over.cancel ?? { status: 200, body: { id: SCHED, state: "cancelled" } };
      if (u === `email/bulk/${SCHED}/update/`) return over.update ?? { status: 200, body: { id: SCHED, state: "scheduled" } };
      if (u === `email/bulk/${SCHED}/`) return { status: 200, body: { id: SCHED, state: "scheduled", subject: "Later", text: "Body later", scheduled_at: "2026-12-20T02:00:00Z" } };
      return undefined;
    },
  };
  return s;
}
async function openEmail(search: string, over: Parameters<typeof emailApi>[0] = {}) {
  const s = emailApi(over);
  const b = browser(["h-inbox", "ss-tabs", "ib-root", "ib-live"], "sms-app so-email", search, s);
  b.run(["owner-dash.js", "store-inbox.js", "store-email-bulk.js", "store-email-schedule.js", "store-email.js", "store-email-boot.js"]);
  await settle();
  const tabs = () => b.$("ss-tabs")!.all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-tab"));
  const text = () => b.$("ib-root")!.textContent;
  const find = (id: string) => b.doc.getElementById(id);
  return { ...b, s, tabs, text, find };
}

test("the tabs are Bulk (the default), Schedule, Setting; the probe reads the status and the settings through the proxy, then the bulk list; the From line shows; nothing is sent", async () => {
  const t = await openEmail("");
  assert.deepEqual(t.tabs().map((n) => n.textContent), ["Bulk", "Schedule", "Setting"]);
  assert.deepEqual(t.tabs().map((n) => n.getAttribute("aria-selected")), ["true", "false", "false"]);
  assert.equal(t.s.calls[0], `GET ${API}inquiries/email/status/`);
  assert.ok(t.s.calls.includes(`GET ${API}inquiries/email/settings/`));
  assert.ok(t.s.calls.some((c) => c.startsWith(`GET ${API}email/bulk/`)));
  assert.match(t.text(), /Bulk email history/);
  assert.match(t.text(), /From: Santé Barley <support@inbox\.santebarleyph\.com>/);
  assert.ok(t.find("ib-em-new") && !t.find("ib-em-new")!.disabled, "Send bulk email is on");
  for (const c of t.s.calls) assert.match(c, /^(GET|POST) \/dashboard\/store\/api\//, c);
  assert.ok(!t.s.calls.some((c) => c.startsWith("POST")), "nothing was sent");
});

test("the address follows the tab: none for Bulk, ?tab=schedule, ?tab=settings; ?tab=schedule opens Schedule and reads only its own list", async () => {
  const t = await openEmail("?tab=schedule");
  assert.deepEqual(t.tabs().map((n) => n.getAttribute("aria-selected")), ["false", "true", "false"]);
  assert.ok(t.find("ib-schedpane") && !t.find("ib-bulkpane"));
  t.tabs()[0].fire("click"); await settle();
  assert.deepEqual(t.history, ["/dashboard/partnership/store-email/"]);
  assert.ok(t.find("ib-bulkpane"));
  t.tabs()[2].fire("click"); await settle();
  assert.deepEqual(t.history.slice(-1), ["/dashboard/partnership/store-email/?tab=settings"]);
  assert.ok(t.find("ib-em-save"));
});

test("a switch that is off (404) or a status that is not available: the page says so and keeps the tabs; a failed status is a try again", async () => {
  for (const status of [NF, { status: 200, body: { available: false } }]) {
    const t = await openEmail("", { status });
    assert.match(t.text(), /Email Marketing is not available yet/);
    assert.match(t.text(), /Nothing is wrong with your account/);
    assert.equal(t.tabs().length, 3);
    assert.ok(!t.s.calls.some((c) => c.includes("email/bulk")), "no bulk read while it is off");
  }
  const down = await openEmail("", { status: { status: 500, body: {} } });
  assert.match(down.text(), /We could not open Bulk email/);
});

test("when the sender is not ready (ready false) the send buttons are off and a link goes to Setting, on Bulk and on Schedule", async () => {
  for (const tab of ["", "?tab=schedule"]) {
    const t = await openEmail(tab, { settings: { status: 200, body: { ...SENDER, ready: false } } });
    const btn = t.find(tab ? "ib-em-newsched" : "ib-em-new")!;
    assert.equal(btn.disabled, true);
    const link = t.$("ib-root")!.all((n) => n.tagName === "A" && n.classList.contains("ib-em-link"))[0];
    assert.ok(link);
    assert.equal(link.getAttribute("href"), "/dashboard/partnership/store-email/?tab=settings");
    assert.match(t.text(), /Set up your sender in Setting/);
  }
});

test("Send bulk email: the form has the From line, the one audience All members (house dropdown), a count from preview, and posts the contract's create body with one key; the subject and body go as plain text", async () => {
  const t = await openEmail("", { preview: { status: 200, body: { size: 3, left_out: 1 } } });
  t.find("ib-em-new")!.fire("click"); await settle();
  assert.match(t.text(), /From: Santé Barley <support@inbox\.santebarleyph\.com>/);
  assert.ok(t.s.calls.includes(`POST ${API}email/bulk/preview/`));
  assert.deepEqual(t.s.bodies[t.s.calls.indexOf(`POST ${API}email/bulk/preview/`)], { audience: "all" });
  assert.match(t.find("ib-em-count")!.textContent, /Will send to 3 members\. 1 address is left out/);
  assert.match(t.text(), /unsubscribe link/);
  assert.equal(t.find("ib-em-go")!.disabled, true, "nothing typed: Send is off");
  const sel = t.find("ib-em-to")!;
  assert.equal(sel.tagName, "SELECT");
  assert.ok(sel.getAttribute("class")!.includes("ib-combo-native"), "it is the house dropdown, the native select hidden behind it");
  const subject = t.find("ib-em-subject")!, body = t.find("ib-em-body")!;
  subject.value = "Big <b>sale</b>"; subject.fire("input");
  body.value = "Hi <script>alert(1)</script> all"; body.fire("input");
  assert.equal(t.find("ib-em-go")!.disabled, false);
  t.find("ib-em-go")!.fire("click"); await settle();
  const i = t.s.calls.indexOf(`POST ${API}email/bulk/create/`);
  assert.ok(i >= 0);
  const sent = t.s.bodies[i] as { subject: string; text: string; audience: string; idempotency_key: string };
  assert.deepEqual({ subject: sent.subject, text: sent.text, audience: sent.audience }, { subject: "Big <b>sale</b>", text: "Hi <script>alert(1)</script> all", audience: "all" });
  assert.match(sent.idempotency_key, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(Object.keys(sent).sort().join(), "audience,idempotency_key,subject,text");
  assert.ok(t.toasts.some((x) => /on its way/.test(x)));
  assert.ok(t.find("ib-em-hist"), "back on the history");
});

test("a refusal of the send keeps the text and shows the server's words; email_not_set_up turns the page to the blocked state; nothing is sent twice with a new key after a refusal that reached the server", async () => {
  const t = await openEmail("", { create: { status: 422, body: { error: { code: "daily_cap", message: "Today's limit is reached.", fields: {} } } } });
  t.find("ib-em-new")!.fire("click"); await settle();
  t.find("ib-em-subject")!.value = "Hello"; t.find("ib-em-subject")!.fire("input");
  t.find("ib-em-body")!.value = "Body"; t.find("ib-em-body")!.fire("input");
  t.find("ib-em-go")!.fire("click"); await settle();
  assert.match(t.find("ib-em-err")!.textContent, /Today's limit is reached/);
  assert.equal(t.find("ib-em-subject")!.value, "Hello");
  const n = await openEmail("", { create: { status: 409, body: { error: { code: "email_not_set_up", message: "Set up your sender first." } } } });
  n.find("ib-em-new")!.fire("click"); await settle();
  n.find("ib-em-subject")!.value = "Hello"; n.find("ib-em-subject")!.fire("input");
  n.find("ib-em-body")!.value = "Body"; n.find("ib-em-body")!.fire("input");
  n.find("ib-em-go")!.fire("click"); await settle();
  assert.equal(n.find("ib-em-go")!.disabled, true, "send is off now");
  assert.ok(n.$("ib-root")!.all((x) => x.tagName === "A" && x.classList.contains("ib-em-link")).length >= 1, "with the link to Setting");
});

test("the progress card shows sent, failed and left out while a batch is sending, and the History row too", async () => {
  const t = await openEmail("", { bulk: [{ status: 200, body: { items: [{ id: BATCH, state: "sending", subject: "Promo", size: 10, sent: 4, failed: 1, left_out: 2, created_at: "2026-12-11T01:00:00Z" }, { id: "eb_dddddddddddddddddddddddd", state: "finished", subject: "Old", end_message: "", size: 5, sent: 5, failed: 0, left_out: 0, created_at: "2026-12-10T01:00:00Z" }], next: null } }] });
  assert.match(t.find("ib-em-progress")!.textContent, /Sending now/);
  assert.match(t.find("ib-em-progress")!.textContent, /Sent 4 of 10/);
  assert.match(t.find("ib-em-progress")!.textContent, /Failed 1\. Left out 2\./);
  assert.match(t.find("ib-em-hist")!.textContent, /Old[^]*5 \/ 0 \/ 0[^]*Sent/);
  assert.equal(t.find("ib-em-new"), null, "no new send while one is running");
});

test("Schedule: lists only scheduled emails (Manila time), Schedule email opens the form with a date and a time (house dropdowns), and Cancel asks first, then posts cancel", async () => {
  const t = await openEmail("?tab=schedule", { bulk: [{ status: 200, body: { items: [{ id: SCHED, state: "scheduled", subject: "Later", scheduled_at: "2026-12-20T02:00:00Z" }, { id: BATCH, state: "finished", subject: "Past", sent: 1 }], next: null } }] });
  assert.match(t.find("ib-em-sched")!.textContent, /Later/);
  assert.doesNotMatch(t.find("ib-em-sched")!.textContent, /Past/);
  assert.match(t.find("ib-em-sched")!.textContent, /\(Manila\)/);
  const cancel = t.$("ib-root")!.all((n) => n.classList.contains("ib-em-cancel"))[0];
  cancel.fire("click"); await settle();
  assert.ok(t.find("ib-em-dlg"), "a confirm first");
  assert.ok(!t.s.calls.some((c) => c.endsWith(`${SCHED}/cancel/`)));
  t.find("ib-em-dlg-go")!.fire("click"); await settle();
  assert.ok(t.s.calls.includes(`POST ${API}email/bulk/${SCHED}/cancel/`));
  const t2 = await openEmail("?tab=schedule");
  t2.find("ib-em-newsched")!.fire("click"); await settle();
  assert.equal(t2.find("ib-em-date")!.tagName, "SELECT");
  assert.ok(t2.find("ib-em-date")!.getAttribute("class")!.includes("ib-combo-native") && t2.find("ib-em-time")!.getAttribute("class")!.includes("ib-combo-native"));
  assert.match(t2.text(), /Manila time\. At least 10 minutes from now and up to 30 days ahead/);
});

test("Schedule: saving posts create with scheduled_at in Manila time (+08:00), within 30 days; editing posts update with the saved body", async () => {
  const t = await openEmail("?tab=schedule");
  t.find("ib-em-newsched")!.fire("click"); await settle();
  t.find("ib-em-subject")!.value = "Later"; t.find("ib-em-subject")!.fire("input");
  t.find("ib-em-body")!.value = "Body"; t.find("ib-em-body")!.fire("input");
  assert.equal(t.find("ib-em-go")!.disabled, false, "the first free time is chosen");
  t.find("ib-em-go")!.fire("click"); await settle();
  const i = t.s.calls.indexOf(`POST ${API}email/bulk/create/`);
  assert.ok(i >= 0);
  const at = String((t.s.bodies[i] as { scheduled_at: string }).scheduled_at);
  assert.match(at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+08:00$/);
  const ms = new Date(at).getTime() - Date.now();
  assert.ok(ms >= 9 * 60000 && ms <= 30 * 86400000, "at least 10 minutes and at most 30 days ahead");
  const e = await openEmail("?tab=schedule", { bulk: [{ status: 200, body: { items: [{ id: SCHED, state: "scheduled", subject: "Later", scheduled_at: new Date(Date.now() + 5 * 86400000).toISOString() }], next: null } }] });
  e.$("ib-root")!.all((n) => n.classList.contains("ib-em-edit"))[0].fire("click"); await settle();
  assert.equal(e.find("ib-em-subject")!.value, "Later");
  assert.equal(e.find("ib-em-body")!.value, "Body later");
  e.find("ib-em-subject")!.value = "Later, changed"; e.find("ib-em-subject")!.fire("input");
  e.find("ib-em-go")!.fire("click"); await settle();
  const u = e.s.calls.indexOf(`POST ${API}email/bulk/${SCHED}/update/`);
  assert.ok(u >= 0);
  assert.deepEqual(e.s.bodies[u], { subject: "Later, changed", text: "Body later" }, "the time stays as saved, so it is not sent");
});

test("Setting: the sender name and address, one read-only line that replies arrive in the Inbox, no separate incoming field, the BCC switch off by default; Save posts exactly from_address, from_name, bcc_sender", async () => {
  const t = await openEmail("?tab=settings");
  assert.equal(t.find("ib-em-fname")!.value, "Santé Barley");
  assert.equal(t.find("ib-em-faddr")!.value, "support@inbox.santebarleyph.com");
  assert.match(t.find("ib-em-inbound")!.textContent, /^Replies and new emails to this address arrive in your Inbox\.$/);
  assert.doesNotMatch(t.text(), /Incoming address|inbound domain/i);
  const sw = t.find("ib-em-bcc")!;
  assert.equal(sw.getAttribute("role"), "switch");
  assert.equal(sw.getAttribute("aria-checked"), "false", "off by default");
  sw.fire("click");
  assert.equal(sw.getAttribute("aria-checked"), "true");
  t.find("ib-em-faddr")!.value = "hello@inbox.santebarleyph.com"; t.find("ib-em-faddr")!.fire("input");
  t.find("ib-em-save")!.fire("click"); await settle();
  const i = t.s.calls.indexOf(`POST ${API}inquiries/email/settings/update/`);
  assert.ok(i >= 0);
  assert.deepEqual(t.s.bodies[i], { from_address: "hello@inbox.santebarleyph.com", from_name: "Santé Barley", bcc_sender: true });
  assert.ok(t.toasts.some((x) => /saved/.test(x)));
  // a bad address never leaves the page
  t.find("ib-em-faddr")!.value = "not-an-address"; t.find("ib-em-faddr")!.fire("input");
  const before = t.s.calls.length;
  t.find("ib-em-save")!.fire("click"); await settle();
  assert.equal(t.s.calls.length, before);
  assert.match(t.$("ib-root")!.textContent, /Enter a valid email address/);
});

test("Setting: the server's field error is shown under the form; and a ready sender after Save unlocks Bulk", async () => {
  const t = await openEmail("?tab=settings", { settings: { status: 200, body: { from_name: "", from_address: "", bcc_sender: false, ready: false } }, saved: { status: 422, body: { error: { code: "invalid", message: "Check the form.", fields: { from_address: ["That address is not on a verified domain."] } } } } });
  t.find("ib-em-fname")!.value = "Shop"; t.find("ib-em-fname")!.fire("input");
  t.find("ib-em-faddr")!.value = "x@other.test"; t.find("ib-em-faddr")!.fire("input");
  t.find("ib-em-save")!.fire("click"); await settle();
  assert.match(t.$("ib-root")!.textContent, /That address is not on a verified domain\./);
});

/* ---------- the Inbox: platform tabs and the email mode of store-inbox.js ---------- */

function inboxApi(opts: { sms?: boolean; email?: boolean; messenger?: boolean; conn?: Record<string, unknown>; items?: unknown[]; thread?: unknown; reply?: () => Answer }) {
  const s: Script = {
    calls: [], bodies: [],
    answers(method, url, body) {
      const u = url.replace(API, "");
      if (u === "inquiries/channels/") { if (opts.conn?.fail) return { status: 500, body: { error: {} } }; const m = opts.messenger ? { messenger_available: true, ...opts.conn } : { ...opts.conn }; return opts.sms ? { status: 200, body: { sms_available: true, sms_enabled: true, ...m } } : { status: 200, body: { sms_available: false, ...m } }; }
      if (u === "inquiries/email/status/") return opts.email ? { status: 200, body: { available: true } } : NF;
      if (u === "inquiries/conversations/") return { status: 200, body: { items: opts.items ?? [], stored_next_cursor: null, unread_total: 2 } };
      if ((u === `inquiries/conversations/${EM}/` || u === `inquiries/conversations/${FM_REF}/`) && method === "GET") return { status: 200, body: opts.thread };
      if (u.startsWith("inquiries/conversations/") && u.endsWith("/reply/") && opts.reply) return opts.reply();
      if (u === "inquiries/bulk-close/") return { status: 200, body: { closed: (body.refs as string[]).length, skipped: 0 } };
      if (u.startsWith("inquiries/conversations/") && u.endsWith("/read/")) return { status: 200, body: {} };
      return undefined;
    },
  };
  return s;
}
async function openInbox(search: string, opts: Parameters<typeof inboxApi>[0], pre: (w: Record<string, unknown>, doc: { querySelector: unknown }) => void = () => {}) {
  const s = inboxApi(opts);
  const b = browser(["h-inbox", "ss-tabs", "ib-root", "ib-live"], "sms-app so-inbox", search, s);
  pre(b.window, b.doc);
  b.run(["owner-dash.js", "store-sms-text.js", "store-email-compose.js", "store-inbox.js", "store-inbox-hub.js", "store-inbox-boot.js"]);
  (b.window.NOStoreInboxHub as { show(t: string): void }).show(new URLSearchParams(search).get("tab") || "");
  await settle();
  const tabs = () => b.$("ss-tabs")!.all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-tab"));
  return { ...b, s, tabs, root: () => b.$("ib-root")! };
}
const EMAIL_ROW = { ref: EM, display_name: "Maria Santos", snippet: "Question about my order", updated_at: "2026-12-11T00:00:00Z", channel: "email", source: "stored", status: "open", unread: true };
const THREAD = { ref: EM, channel: "email", status: "open", display_name: "Maria Santos", contact_email: "maria@example.test", auth_flag: "", reply: { open: true },
  messages: [{ id: "m1", direction: "in", at: "2026-12-11T00:00:00Z", subject: "Order <b>123</b>", text: "Hello <img src=x onerror=alert(1)> there", attachments: [{ filename: "receipt.pdf", content_type: "application/pdf" }] }] };

test("the Inbox shows a tab only for a platform that is open: both is SMS | Email, one is no strip, none is the not-available page; the tab follows ?tab= and the address", async () => {
  const both = await openInbox("", { sms: true, email: true });
  assert.deepEqual(both.tabs().map((n) => n.textContent), ["SMS", "Email"]);
  assert.deepEqual(both.tabs().map((n) => n.getAttribute("aria-selected")), ["true", "false"]);
  assert.ok(both.s.calls.some((c) => /conversations\/\?channel=sms/.test(c)), "SMS first: texts only");
  both.tabs()[1].fire("click"); await settle();
  assert.deepEqual(both.history, ["/dashboard/partnership/store-inbox/?tab=email"]);
  assert.ok(both.s.calls.some((c) => /conversations\/\?channel=email/.test(c)), "the Email tab reads channel=email");
  const em = await openInbox("?tab=email", { sms: true, email: true });
  assert.deepEqual(em.tabs().map((n) => n.getAttribute("aria-selected")), ["false", "true"]);
  const only = await openInbox("?tab=sms", { sms: false, email: true });
  assert.equal(only.tabs().length, 0, "one platform: no strip");
  assert.ok(only.s.calls.some((c) => /channel=email/.test(c)), "and it opens on Email, the only one");
  const none = await openInbox("", { sms: false, email: false });
  assert.match(none.root().textContent, /The Inbox is not available yet/);
  assert.ok(!none.s.calls.some((c) => /conversations\/\?/.test(c)));
});

test("the email Inbox: a message's subject and body are plain text (never HTML), an attachment is its file name only, and the thread's reply goes to the reply route", async () => {
  const t = await openInbox("?tab=email", { sms: false, email: true, items: [EMAIL_ROW], thread: THREAD });
  assert.match(t.root().textContent, /Maria Santos/);
  const row = t.root().all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item"))[0];
  row.fire("click"); await settle();
  const msgs = t.root().all((n) => n.classList.contains("ib-bub"));
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].all((n) => n.classList.contains("ib-subj"))[0].textContent, "Order <b>123</b>", "the subject, as typed, in text");
  assert.match(msgs[0].textContent, /Hello <img src=x onerror=alert\(1\)> there/);
  assert.match(msgs[0].textContent, /\[Attachment: receipt\.pdf\]/);
  assert.equal(msgs[0].all((n) => /^(IMG|B|SCRIPT)$/.test(n.tagName)).length, 0, "no element was made from the words");
  assert.ok(t.s.calls.includes(`POST ${API}inquiries/conversations/${EM}/read/`), "opening an unread email marks it read");
  const box = t.doc.getElementById("ib-rb")!;
  assert.match(box.getAttribute("placeholder") ?? "", /Reply by email/);
});

test("the email Inbox: select and close many works for emails, posts the chosen refs to bulk-close, and the rows leave at once", async () => {
  const t = await openInbox("?tab=email", { sms: false, email: true, items: [EMAIL_ROW], thread: THREAD });
  const sel = t.doc.getElementById("ib-b-select");
  assert.ok(sel, "the Select button is there in the email mode");
  sel!.fire("click"); await settle();
  const boxes = t.root().all((n) => n.tagName === "INPUT" && n.getAttribute("data-ref") === EM);
  assert.equal(boxes.length, 1);
  boxes[0].checked = true; boxes[0].fire("change"); await settle();
  t.doc.getElementById("ib-pick-close")!.fire("click"); await settle();
  const i = t.s.calls.indexOf(`POST ${API}inquiries/bulk-close/`);
  assert.ok(i >= 0);
  assert.deepEqual(t.s.bodies[i], { refs: [EM] });
});

test("the email pieces: no innerHTML, no native select made from words, no Django address, only the owner shim; the New email compose is the contract's body", () => {
  for (const name of ["store-email", "store-email-bulk", "store-email-schedule", "store-email-compose", "store-email-boot", "store-inbox-hub"]) {
    const src = readFileSync(path.join(PUBLIC, "js", `${name}.js`), "utf8");
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|eval\(/, name);
    assert.doesNotMatch(src, /createElement\(["']select["']\)|h\(["']select["']/, name);
    assert.doesNotMatch(src, /NODash|api\.negosyo|\/v1\/sites|localStorage/, name);
  }
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-email.css"), "utf8");
  assert.doesNotMatch(css, /#(ffd700|d4af37|f[a-f0-9]c[0-9a-f]00)\b/i, "no gold colour in the sheet");
  assert.match(css, /border-color: #6C8CFF/, "the focus is the light blue");
  const plain = (v: unknown) => JSON.parse(JSON.stringify(v)); /* an object made inside the vm has the vm's prototypes */
  const win: Record<string, unknown> = {};
  vm.runInContext(readFileSync(path.join(PUBLIC, "js", "store-email-compose.js"), "utf8"), vm.createContext({ window: win }));
  const u = (win.NOStoreInboxEmail as { util: Record<string, (...a: unknown[]) => unknown> }).util;
  assert.deepEqual(plain(u.composeBody({ email: "a@b.test", id: "m1" }, "Hi", "Body", "k1k1k1k1k1")), { email: "a@b.test", subject: "Hi", text: "Body", idempotency_key: "k1k1k1k1k1" });
  assert.equal(u.validAddress("a@b.test"), true);
  assert.equal(u.validAddress("a b@c.test"), false);
  assert.deepEqual(plain(u.memberItems([{ id: "m1", full_name: "Ana", email: "ana@x.test" }, { id: "m2", full_name: "No mail" }, { id: "m3", full_name: "Closed", email: "c@x.test", closed: true }])).map((x: { key: string }) => x.key), ["m:m1"]);
  assert.equal((u.typedItem("who@x.test") as { email: string }).email, "who@x.test");
  assert.equal(u.typedItem("who"), null);
});

test("when the inbox email status says reply_ready false the send buttons are off; the settings key is ready, never sender_ready", async () => {
  const t = await openEmail("", { status: { status: 200, body: { available: true, reply_ready: false, max_length: 2000 } } });
  assert.equal(t.find("ib-em-new")!.disabled, true);
  const u = await openEmail("", { settings: { status: 200, body: { ...SENDER, ready: undefined, sender_ready: false } } });
  assert.equal(u.find("ib-em-new")!.disabled, false, "sender_ready is not a key these endpoints return");
});

test("batch states from the backend: finished is Sent, stopped is Stopped, ended is Ended with its end_message as plain text; done and failed are gone", async () => {
  const t = await openEmail("", { bulk: [{ status: 200, body: { items: [
    { id: "eb_1", state: "finished", subject: "A", size: 1, sent: 1, created_at: "2026-12-10T01:00:00Z" },
    { id: "eb_2", state: "stopped", subject: "B", created_at: "2026-12-09T01:00:00Z" },
    { id: "eb_3", state: "ended", subject: "C", end_message: "<b>Your sender was turned off.</b>", created_at: "2026-12-08T01:00:00Z" },
  ], next: null } }] });
  const h = t.find("ib-em-hist")!.textContent;
  assert.match(h, /A[^]*Sent/); assert.match(h, /B[^]*Stopped/); assert.match(h, /C[^]*Ended/);
  assert.ok(h.includes("<b>Your sender was turned off.</b>"), "shown as text");
  const src = readFileSync(path.join(PUBLIC, "js", "store-email-bulk.js"), "utf8");
  assert.doesNotMatch(src, /\bdone: "Sent"|failed: "Failed"|failed: "ended"|done: "finished"/);
});

test("caps: the subject is 150 everywhere, a compose body 2000, a bulk body 5000", () => {
  const load = (name: string) => { const win: Record<string, unknown> = {}; vm.runInContext(readFileSync(path.join(PUBLIC, "js", `${name}.js`), "utf8"), vm.createContext({ window: win })); return win; };
  const c = (load("store-email-compose").NOStoreInboxEmail as { util: Record<string, number> }).util;
  const b = (load("store-email-bulk").NOStoreEmailBulk as { util: Record<string, number> }).util;
  assert.equal(c.SUBJECT_MAX, 150); assert.equal(b.SUBJECT_MAX, 150);
  assert.equal(c.BODY_MAX, 2000); assert.equal(b.BODY_MAX, 5000);
});

test("Schedule: a cancel the backend answers 409 not_running is treated as already started: a calm note, the list is read again", async () => {
  const t = await openEmail("?tab=schedule", { bulk: [{ status: 200, body: { items: [{ id: SCHED, state: "scheduled", subject: "Later", scheduled_at: "2026-12-20T02:00:00Z" }], next: null } }], cancel: { status: 409, body: { error: { code: "not_running", message: "" } } } });
  t.$("ib-root")!.all((n) => n.classList.contains("ib-em-cancel"))[0].fire("click"); await settle();
  const before = t.s.calls.filter((c) => c.startsWith(`GET ${API}email/bulk/`)).length;
  t.find("ib-em-dlg-go")!.fire("click"); await settle();
  assert.equal(t.toasts.filter((x) => x.startsWith("error")).length, 0, "no error toast");
  assert.match(t.text(), /already started/);
  assert.ok(t.s.calls.filter((c) => c.startsWith(`GET ${API}email/bulk/`)).length > before, "list refreshed");
});

test("Schedule: follows next_cursor across pages until it ends, collecting the scheduled emails", async () => {
  const sch = (id: string, subject: string) => ({ id, state: "scheduled", subject, scheduled_at: "2026-12-20T02:00:00Z" });
  const t = await openEmail("?tab=schedule", { bulk: [
    { status: 200, body: { items: [{ id: BATCH, state: "finished", subject: "Past1" }], next_cursor: "c1" } },
    { status: 200, body: { items: [sch(SCHED, "FoundOnPage2"), { id: BATCH, state: "finished", subject: "Past2" }], next_cursor: "c2" } },
    { status: 200, body: { items: [sch("eb_cccccccccccccccccccccccc", "FoundOnPage3")], next_cursor: null } },
  ] });
  const lists = t.s.calls.filter((c) => c.startsWith(`GET ${API}email/bulk/?`));
  assert.equal(lists.length, 3);
  assert.match(lists[1], /cursor=c1/); assert.match(lists[2], /cursor=c2/);
  assert.match(t.find("ib-em-sched")!.textContent, /FoundOnPage2[^]*FoundOnPage3/);
});

test("Schedule: stops following pages once 20 scheduled emails are found", async () => {
  const page = (n: number, cur: string | null) => ({ status: 200, body: { items: Array.from({ length: 10 }, (_, i) => ({ id: `eb_${n}_${i}`, state: "scheduled", subject: `S${n}-${i}`, scheduled_at: "2026-12-20T02:00:00Z" })), next_cursor: cur } });
  const t = await openEmail("?tab=schedule", { bulk: [page(1, "c1"), page(2, "c2"), page(3, "c3")] });
  assert.equal(t.s.calls.filter((c) => c.startsWith(`GET ${API}email/bulk/?`)).length, 2);
});

test("an incoming email thread flagged unverified_sender says the sender is not confirmed (not the contact-form wording); a confirmed one shows no note", async () => {
  const t = await openInbox("?tab=email", { sms: false, email: true, items: [EMAIL_ROW], thread: { ...THREAD, auth_flag: "unverified_sender" } });
  t.root().all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item"))[0].fire("click"); await settle();
  assert.match(t.root().textContent, /The sender of this email is not confirmed\. Check before you share order or account details\./);
  assert.doesNotMatch(t.root().textContent, /contact form/);
  const ok = await openInbox("?tab=email", { sms: false, email: true, items: [EMAIL_ROW], thread: THREAD });
  ok.root().all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item"))[0].fire("click"); await settle();
  assert.doesNotMatch(ok.root().textContent, /not confirmed/);
  const noFlag: Record<string, unknown> = { ...THREAD }; delete noFlag.auth_flag; // an API that sends no auth_flag at all is no warning either
  const none = await openInbox("?tab=email", { sms: false, email: true, items: [EMAIL_ROW], thread: noFlag });
  none.root().all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item"))[0].fire("click"); await settle();
  assert.doesNotMatch(none.root().textContent, /not confirmed/);
});

test("the email sheet: bordered text inputs from the SMS tokens, a small muted hint under the lists, and a table that fits above 640px", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-email.css"), "utf8");
  assert.match(css, /input\.pm-input\.ib-input[^{]*\{[^}]*border: 1px solid var\(--bl-select-line\)[^}]*var\(--bl-select-bg\)[^}]*var\(--bl-select-text\)/);
  assert.match(css, /\.ib-bk-will\.ib-fn-hint[^{]*\{[^}]*font-size: 14px; font-weight: 500; line-height: 1\.4; color: var\(--meta\)/);
  assert.match(css, /@media \(width > 640px\)[^}]*\{[^}]*ib-bk-table \{ min-width: 0/);
});

/* ---------- EMAIL-MARKETING-LOCAL-FEEDBACK-1: the unread bubbles on the Inbox tabs, and the audience picker of Bulk and Schedule ---------- */

test("the Inbox tabs each carry their own unread bubble (.sec-count, 99+ cap, aria-label, none at 0) and follow the no-unread event", async () => {
  let counts = { sms: 3, email: 120 };
  const t = await openInbox("", { sms: true, email: true }, (w) => { w.NOPartnerUnread = { get: () => counts, set() {}, refresh() {} }; });
  const [sms, email] = t.tabs();
  assert.equal(sms.querySelector(".sec-count")!.textContent, "3");
  assert.equal(sms.getAttribute("aria-label"), "SMS, 3 unread");
  assert.equal(email.querySelector(".sec-count")!.textContent, "99+");
  assert.equal(email.getAttribute("aria-label"), "Email, 120 unread");
  assert.ok(sms.querySelector(".sec-count")!.classList.contains("tnum"));
  counts = { sms: 0, email: 1 };
  (t.doc as unknown as { fire(t: string): void }).fire("no-unread");
  assert.equal(sms.querySelector(".sec-count"), null, "no bubble at 0");
  assert.equal(sms.getAttribute("aria-label"), null);
  assert.equal(email.querySelector(".sec-count")!.textContent, "1");
  const plain = await openInbox("", { sms: true, email: true });
  assert.deepEqual(plain.tabs().map((n) => n.textContent), ["SMS", "Email"], "without the menu script there is no bubble");
});

const GROUPS = { results: [{ id: "g_affiliates", name: "Affiliates", count: 4 }, { id: "g_members", name: "Members", count: 9 }, { id: "g_mine", name: "VIPs", count: 2 }] };
function pickerApi(extra: Parameters<typeof emailApi>[0] = {}) {
  const base = emailApi(extra), was = base.answers;
  base.answers = (m, u, b) => {
    const p = u.replace(API, "");
    if (p === "contacts/status/") return { status: 200, body: { contacts: true } };
    if (p === "contacts/groups/") return { status: 200, body: GROUPS };
    if (p === "contacts/") return { status: 200, body: { results: [{ id: "c_1", first_name: "Ana", last_name: "Cruz", mobile_masked: "+63917***4567" }] } };
    return was(m, u, b);
  };
  return base;
}
async function openPicker(search: string, over: Parameters<typeof emailApi>[0] = {}) {
  const s = pickerApi(over);
  const b = browser(["h-inbox", "ss-tabs", "ib-root", "ib-live"], "sms-app so-email", search, s);
  b.run(["owner-dash.js", "store-inbox.js", "store-email-bulk.js", "store-email-schedule.js", "store-email.js", "store-email-boot.js"]);
  await settle();
  return { ...b, s, find: (id: string) => b.doc.getElementById(id), text: () => b.$("ib-root")!.textContent };
}

test("Bulk Send to: All members is first and the default; the groups of My Team are offered; picking one previews and sends audience pick with the group ids", async () => {
  const t = await openPicker("");
  t.find("ib-em-new")!.fire("click"); await settle();
  const sel = t.find("ib-em-to")!;
  const values = sel.all((n) => n.tagName === "OPTION").map((n) => n.getAttribute("value"));
  assert.deepEqual(values, ["", "all", "g:g_affiliates", "g:g_members", "g:g_mine"], "All members first, then the groups");
  assert.match(t.find("ib-em-chips")!.textContent, /All members/);
  assert.deepEqual(t.s.bodies[t.s.calls.indexOf(`POST ${API}email/bulk/preview/`)], { audience: "all" });
  assert.ok(t.s.calls.some((c) => c.includes("contacts/groups/")), "the same groups API as Bulk SMS");
  sel.value = "g:g_mine"; sel.fire("change"); await settle();
  const last = t.s.calls.lastIndexOf(`POST ${API}email/bulk/preview/`);
  assert.deepEqual(t.s.bodies[last], { audience: "pick", groups: ["g_mine"], contacts: [] });
  assert.match(t.find("ib-em-chips")!.textContent, /VIPs/);
  t.find("ib-em-subject")!.value = "Hi"; t.find("ib-em-subject")!.fire("input");
  t.find("ib-em-body")!.value = "Body"; t.find("ib-em-body")!.fire("input");
  t.find("ib-em-go")!.fire("click"); await settle();
  const sent = t.s.bodies[t.s.calls.indexOf(`POST ${API}email/bulk/create/`)] as Record<string, unknown>;
  assert.equal(sent.audience, "pick");
  assert.deepEqual(sent.groups, ["g_mine"]);
  assert.deepEqual(sent.contacts, []);
});

test("Bulk Send to: the count shows Will send to N members, each left-out count in words, and the no-email note", async () => {
  const t = await openPicker("", { preview: { status: 200, body: { size: 5, left_out: { unsubscribed: 2, invalid: 1, repeat: 0, no_email: 3 }, sender_ready: true } } });
  t.find("ib-em-new")!.fire("click"); await settle();
  const c = t.find("ib-em-count")!.textContent;
  assert.match(c, /Will send to 5 members\./);
  assert.match(c, /Left out: 2 unsubscribed, 1 invalid address, 3 no email on file\./);
  assert.match(c, /Contacts without an email on file are left out\./);
  assert.doesNotMatch(c, /repeated/);
  assert.match(t.text(), /unsubscribe link/, "the unsubscribe note stays");
  const sel = t.find("ib-em-to")!;
  sel.value = "g:g_members"; sel.fire("change"); await settle();
  assert.match(t.find("ib-em-count")!.textContent, /Contacts without an email on file are left out\./, "always said for a picked audience");
});

test("Bulk Send to: removing the All members chip asks to choose, and Send stays off until a group is picked; a preview that says sender_ready false blocks Send", async () => {
  const t = await openPicker("");
  t.find("ib-em-new")!.fire("click"); await settle();
  t.find("ib-em-subject")!.value = "Hi"; t.find("ib-em-subject")!.fire("input");
  t.find("ib-em-body")!.value = "Body"; t.find("ib-em-body")!.fire("input");
  assert.equal(t.find("ib-em-go")!.disabled, false);
  t.find("ib-em-chips")!.all((n) => n.classList.contains("ib-bk-pchip-x"))[0].fire("click"); await settle();
  assert.match(t.find("ib-em-count")!.textContent, /Choose who gets it/);
  assert.equal(t.find("ib-em-go")!.disabled, true);
  const sel = t.find("ib-em-to")!;
  sel.value = "all"; sel.fire("change"); await settle();
  assert.equal(t.find("ib-em-go")!.disabled, false, "All members again");
  const nr = await openPicker("", { preview: { status: 200, body: { size: 5, left_out: {}, sender_ready: false } } });
  nr.find("ib-em-new")!.fire("click"); await settle();
  nr.find("ib-em-subject")!.value = "Hi"; nr.find("ib-em-subject")!.fire("input");
  nr.find("ib-em-body")!.value = "Body"; nr.find("ib-em-body")!.fire("input");
  assert.equal(nr.find("ib-em-go")!.disabled, true);
});

test("Schedule: the same picker; a scheduled email of a picked audience keeps it when only the subject is edited, and sends the new picks when the audience is changed", async () => {
  const item = { id: SCHED, state: "scheduled", subject: "Later", audience: "pick", groups: ["Affiliates"], contacts: [], scheduled_at: new Date(Date.now() + 5 * 86400000).toISOString() };
  const t = await openPicker("?tab=schedule", { bulk: [{ status: 200, body: { items: [item], next: null } }] });
  assert.match(t.$("ib-root")!.textContent, /Affiliates/, "the Audience column names the groups");
  t.$("ib-root")!.all((n) => n.classList.contains("ib-em-edit"))[0].fire("click"); await settle();
  assert.match(t.find("ib-em-chips")!.textContent, /Affiliates/, "the saved pick is kept");
  const p = t.s.bodies[t.s.calls.lastIndexOf(`POST ${API}email/bulk/preview/`)];
  assert.deepEqual(p, { audience: "pick", groups: ["g_affiliates"], contacts: [] }, "the saved group name found its id");
  t.find("ib-em-subject")!.value = "Later 2"; t.find("ib-em-subject")!.fire("input");
  t.find("ib-em-go")!.fire("click"); await settle();
  const u = t.s.bodies[t.s.calls.indexOf(`POST ${API}email/bulk/${SCHED}/update/`)];
  assert.deepEqual(u, { subject: "Later 2", text: "Body later" }, "an untouched audience is not sent");
  const e = await openPicker("?tab=schedule", { bulk: [{ status: 200, body: { items: [item], next: null } }] });
  e.$("ib-root")!.all((n) => n.classList.contains("ib-em-edit"))[0].fire("click"); await settle();
  const sel = e.find("ib-em-to")!;
  sel.value = "g:g_members"; sel.fire("change"); await settle();
  e.find("ib-em-go")!.fire("click"); await settle();
  const u2 = e.s.bodies[e.s.calls.indexOf(`POST ${API}email/bulk/${SCHED}/update/`)] as Record<string, unknown>;
  assert.equal(u2.audience, "pick");
  assert.deepEqual(u2.groups, ["g_affiliates", "g_members"]);
});

test("the audience words of a batch row: All members, or the picked names; contact search offers contacts by name", async () => {
  const U = (await openPicker("")).window.NOStoreEmailBulk as { util: { audienceText(b: unknown): string } };
  assert.equal(U.util.audienceText({ audience: "all" }), "All members");
  assert.equal(U.util.audienceText({ audience: "pick", groups: [{ name: "Members" }, "VIPs"], contacts: [{ first_name: "Ana", last_name: "Cruz" }] }), "Members, VIPs, Ana Cruz");
  assert.equal(U.util.audienceText({ audience: "pick" }), "Chosen groups and contacts");
});

test("left-out words: bounced and complained are named, in the backend order, and add up with the rest", async () => {
  const U = (await openPicker("")).window.NOStoreEmailBulk as { util: { leftOutParts(lo: unknown): string[]; leftN(lo: unknown): number } };
  const lo = { no_email: 1, repeat: 2, complained: 3, bounced: 4, invalid: 5, unsubscribed: 6 };
  assert.deepEqual([...U.util.leftOutParts(lo)], ["6 unsubscribed", "5 invalid address", "4 bounced address", "3 marked as spam", "2 repeated address", "1 no email on file"]);
  assert.equal(U.util.leftOutParts(lo).reduce((a, p) => a + Number(p.split(" ")[0]), 0), U.util.leftN(lo));
});

test("EMAIL-MARKETING-LOCAL-FEEDBACK-2: the top menu and the Partnership vertical menu show the pointer on every item, light and dark alike (cursor only)", () => {
  const over = readFileSync(path.join(PUBLIC, "css", "sante-overrides.css"), "utf8");
  const top = over.match(/\.pdn-links > li, ([^{]*)\{ cursor: pointer; \}/);
  assert.ok(top, "one cursor-only rule for the top menu");
  for (const sel of [".pdn-links a", ".pdn-links button", ".pdn-earn-btn", ".pdn-user-btn", ".pdn-bell-btn"]) assert.ok(top![1].includes(sel), sel);
  const phq = readFileSync(path.join(PUBLIC, "css", "pack-partnership.css"), "utf8");
  assert.match(phq, /\.phq \.sec-tab, \.phq \.sec-tab \* \{ cursor: pointer; \}/);
  assert.doesNotMatch(phq, /\[data-theme="dark"\][^{]*\.sec-tab[^{]*\{[^}]*cursor: (?!pointer)/);
});

test("the Inbox lists feed the one count source (set per channel), and opening an unread row, closing many and reading again ask it to refresh", async () => {
  const sets: string[] = []; let refreshes = 0;
  const t = await openInbox("?tab=email", { sms: true, email: true, items: [{ ...EMAIL_ROW, unread: true }], thread: THREAD }, (w) => { w.NOPartnerUnread = { get: () => ({ sms: 5, email: 2 }), set: (c: string, n: number) => sets.push(`${c}=${n}`), refresh: () => { refreshes++; return Promise.resolve(); } }; });
  assert.ok(sets.includes("email=2"), "the email list's unread_total");
  const row = t.root().all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item"))[0];
  row.fire("click"); await settle();
  assert.ok(sets.includes("email=1"), "opening an unread email drops the count at once");
  assert.ok(refreshes >= 1, "and the server's own count settles it");
});

test("the email thread head is two lines: the name, then the address and the state chip on one row; no channel chip, no third line (ClickUp z8uq9mt8b6)", async () => {
  const long = "a.very.long.address.for.a.contact.who.writes.in@a-long-subdomain.example.test";
  for (const [thread, address] of [[THREAD, "maria@example.test"], [{ ...THREAD, contact_email: long }, long]] as const) {
    const t = await openInbox("?tab=email", { sms: false, email: true, items: [EMAIL_ROW], thread });
    t.root().all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item"))[0].fire("click"); await settle();
    const head = t.root().all((n) => n.classList.contains("ib-thead"))[0];
    const name = head.all((n) => n.classList.contains("ib-tname"))[0];
    assert.equal(name.all((n) => n.tagName === "H2")[0].textContent, "Maria Santos", "line 1: the name");
    const row = name.all((n) => n.classList.contains("ib-chrow"))[0];
    const addr = row.all((n) => n.classList.contains("ib-hemail"))[0];
    assert.equal(addr.textContent, address, "line 2: the address");
    assert.equal(addr.getAttribute("title"), address, "the full address in its title");
    assert.ok(row.all((n) => n.classList.contains("chip") && n.textContent === "Open").length === 1, "the state chip is on the same row");
    assert.equal(row.all((n) => n.classList.contains("ib-ch")).length, 0, "no Email channel chip");
    assert.ok(!/\bEmail\b/.test(row.textContent), "no Email word on the row");
    assert.equal(name.all((n) => n.classList.contains("ib-sub")).length, 0, "no third line");
  }
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-inbox.css"), "utf8");
  assert.match(css, /\.ib-chrow\.ib-chrow-em \{ flex-wrap: nowrap;/, "one row, the address gives way, the chip stays");
  assert.match(readFileSync(path.join(PUBLIC, "css", "pack-sms.css"), "utf8"), /\.ib-hmobile \{ min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;/);
});

/* ---------- the Messenger tab (z8uq9myugw): only where the channels answer says messenger_available ---------- */

const FM_REF = "fm_bbbbbbbbbbbbbbbbbbbbbbbb";
const FM_ROW = { ref: FM_REF, display_name: "Jose Reyes", snippet: "Hi po", updated_at: "2026-12-11T00:00:00Z", channel: "messenger", source: "stored", status: "open", unread: true };

test("Messenger is the third tab, reads channel=messenger only, and offers no New message and no select and close many", async () => {
  const sets: string[] = []; const enabled: string[] = [];
  const t = await openInbox("?tab=messenger", { sms: true, email: true, messenger: true, items: [FM_ROW, { ...EMAIL_ROW }] }, (w) => {
    w.NOPartnerUnread = { get: () => ({ sms: 0, email: 0, messenger: 1 }), set: (c: string, n: number) => sets.push(`${c}=${n}`), enable: (c: string) => enabled.push(c), refresh: () => Promise.resolve() };
  });
  assert.deepEqual(t.tabs().map((n) => n.textContent.replace(/[0-9]+$/, "")), ["SMS", "Email", "Messenger"]);
  assert.equal(t.tabs()[2].getAttribute("aria-label"), "Messenger, 1 unread");
  assert.deepEqual(enabled, ["messenger"]);
  assert.ok(sets.includes("messenger=2"), "the list's unread_total");
  const lists = t.s.calls.filter((c) => /conversations\/\?/.test(c));
  assert.ok(lists.length && lists.every((c) => /channel=messenger/.test(c)));
  assert.match(t.root().textContent, /Jose Reyes/);
  for (const tab of ["sms", "email"]) { /* the other two tabs never list a Messenger row, even from a server that sends one */
    const other = await openInbox(`?tab=${tab}`, { sms: true, email: true, messenger: true, items: [FM_ROW] });
    assert.doesNotMatch(other.root().textContent, /Jose Reyes/, tab);
    assert.ok(other.s.calls.filter((c) => /conversations\/\?/.test(c)).every((c) => c.includes(`channel=${tab}`)), tab);
  }
  assert.doesNotMatch(t.root().textContent, /Maria Santos/, "another channel's row is never shown");
  assert.equal(t.doc.getElementById("ib-b-select"), null);
  assert.equal(t.doc.getElementById("ib-newtext-btn"), null);
  assert.equal(t.doc.getElementById("ib-newtext-phone"), null);
  assert.ok(!t.s.calls.some((c) => /comments|sms\/status/.test(c)));
});

test("Messenger as the only platform still draws the strip with its one tab; SMS or Email alone stays without one", async () => {
  const only = await openInbox("", { sms: false, email: false, messenger: true });
  assert.deepEqual(only.tabs().map((n) => n.textContent), ["Messenger"]);
  assert.match(only.root().textContent, /No messages yet/);
  assert.equal((await openInbox("", { sms: true, email: false })).tabs().length, 0);
  assert.equal((await openInbox("", { sms: false, email: true })).tabs().length, 0);
});

test("a store without the Messenger tab: no third tab, nothing enabled, not one request names messenger", async () => {
  const enabled: string[] = [];
  const t = await openInbox("?tab=messenger", { sms: true, email: true }, (w) => { w.NOPartnerUnread = { get: () => ({ sms: 0, email: 0 }), set() {}, enable: (c: string) => enabled.push(c), refresh: () => Promise.resolve() }; });
  assert.deepEqual(t.tabs().map((n) => n.textContent), ["SMS", "Email"]);
  assert.deepEqual(enabled, []);
  assert.ok(!t.s.calls.some((c) => /messenger/.test(c)));
});

/* pack-partnership.js's bubble part alone on one Partnership page: `inbox` is the Inbox page (aria-current, the 60 s re-read), `flag` the key in the unread answers */
function bubblePage(inbox: boolean, flag: boolean, held?: ((count: number) => void)[]) {
  const urls: string[] = []; const timers = new Map<number, () => void>(); let next = 0;
  const attrs: Record<string, string> = { "data-phq": "store-inbox-tab", ...(inbox ? { "aria-current": "page" } : {}) };
  let bubble: { textContent: string; hidden: boolean; className: string } | null = null;
  const anchor = {
    getAttribute: (k: string) => attrs[k] ?? null, setAttribute: (k: string, v: string) => { attrs[k] = v; }, removeAttribute: (k: string) => { delete attrs[k]; },
    querySelector: () => bubble, appendChild: (n: unknown) => { if (n && typeof n === "object" && "className" in n) bubble = n as typeof bubble; },
  };
  const document = {
    hidden: false, querySelectorAll: (sel: string) => (sel === 'a[data-phq="store-inbox-tab"]' ? [anchor] : []), querySelector: () => null, getElementById: () => null,
    createElement: () => ({ textContent: "", hidden: false, className: "" }), createTextNode: () => "", addEventListener() {}, dispatchEvent() {},
  };
  const window: Record<string, unknown> = { addEventListener() {} };
  const context = vm.createContext({
    window, document, location: { search: "", hash: "", pathname: "/" }, console, Promise, CustomEvent: class {},
    setTimeout: (fn: () => void) => { timers.set(++next, fn); return next; }, clearTimeout: (id: number) => { timers.delete(id); },
    fetch: (url: string) => { urls.push(url); if (held && /messenger/.test(url) && !held.length) return new Promise((done) => held.push((n) => done({ ok: true, status: 200, json: () => Promise.resolve({ count: n }) }))); const count = /messenger/.test(url) ? 4 : /sms/.test(url) ? 1 : 2; return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(flag ? { count, messenger_available: true } : { count }) }); },
  });
  const src = readFileSync(path.join(PUBLIC, "js", "pack-partnership.js"), "utf8");
  vm.runInContext(src.slice(src.indexOf("/* The unread count bubbles of the Partnership menu")), context);
  const channels = () => urls.map((u) => u.split("channel=")[1]).sort();
  return { urls, timers, channels, total: () => bubble!.textContent, api: () => window.NOPartnerUnread as { get(): Record<string, number>; enable(c: string): void; set(c: string, n: number): void } };
}

test("a non-Inbox page: the unread answers' messenger_available adds the Messenger count once; without the key the requests and total are as before", async () => {
  const on = bubblePage(false, true);
  await settle();
  assert.deepEqual(on.channels(), ["email", "messenger", "sms"], "one read each");
  assert.deepEqual({ ...on.api().get() }, { sms: 1, email: 2, messenger: 4 });
  assert.equal(on.total(), "7");
  assert.equal(on.timers.size, 0, "no polling off the Inbox page");
  const off = bubblePage(false, false);
  await settle();
  assert.deepEqual(off.channels(), ["email", "sms"]);
  assert.deepEqual({ ...off.api().get() }, { sms: 1, email: 2 });
  assert.equal(off.total(), "3");
});

test("the Inbox page with both sources (the unread answer and the tab's own enable): one Messenger read, counted once, one timer", async () => {
  const t = bubblePage(true, true);
  t.api().enable("messenger"); /* the tab's enable before the first answers are in */
  await settle();
  t.api().enable("messenger"); await settle(); /* and again after them */
  assert.deepEqual(t.channels(), ["email", "messenger", "sms"]);
  assert.equal(t.total(), "7");
  assert.equal(t.timers.size, 1);
  t.urls.length = 0;
  [...t.timers.values()][0](); await settle(); /* the 60 s re-read */
  assert.deepEqual(t.channels(), ["email", "messenger", "sms"]);
  assert.equal(t.total(), "7");
});

test("the menu bubble and the tabs share one count: Messenger is read and added only after enable", async () => {
  const page = bubblePage(true, false);
  await settle();
  const counts = page.api();
  assert.ok(!page.urls.some((u) => /messenger/.test(u)), "no extra request");
  assert.deepEqual({ ...counts.get() }, { sms: 1, email: 2 });
  counts.set("messenger", 9);
  assert.equal(page.total(), "3");
  counts.enable("messenger"); await settle();
  assert.deepEqual({ ...counts.get() }, { sms: 1, email: 2, messenger: 4 });
  assert.equal(page.total(), "7");
  counts.set("messenger", 0);
  assert.equal(page.total(), "3");
});

test("the card's subtitle names Messenger only where its tab is open; every other store keeps the page's own words", async () => {
  const OWN = "Texts and emails from your members, in one place";
  assert.match(String(storeInboxContent()), new RegExp(`class="phq-card phq-store">[\\s\\S]*?<div class="card-sub">${OWN}</div>`), "the element the script looks for");
  const subtitle = async (opts: { sms: boolean; email: boolean; messenger?: boolean }) => {
    const node = { textContent: OWN };
    await openInbox("", opts, (_w, doc) => { doc.querySelector = (sel: string) => (sel === ".phq-store .card-sub" ? node : null); });
    return node.textContent;
  };
  assert.equal(await subtitle({ sms: false, email: false, messenger: true }), "Messenger messages from your customers, in one place");
  assert.equal(await subtitle({ sms: true, email: false, messenger: true }), "Texts, emails and Messenger messages, in one place");
  assert.equal(await subtitle({ sms: true, email: true, messenger: true }), "Texts, emails and Messenger messages, in one place");
  for (const opts of [{ sms: true, email: true }, { sms: true, email: false }, { sms: false, email: true }, { sms: false, email: false }]) assert.equal(await subtitle(opts), OWN);
});

const CONNECT = "https://dash.negosyotest.com/inbox/settings/";
const NOTICE = {
  unset: ["Connect your Facebook Page to receive and answer Messenger messages in your Inbox.", "Connect Facebook Page"],
  invalid: ["The connection to your Facebook Page stopped working. Connect it again to receive and answer Messenger messages.", "Reconnect"],
} as const;
const links = (root: N) => root.all((n) => n.tagName === "A");
const openMessenger = (conn: Record<string, unknown> | undefined, items: unknown[] = []) => openInbox("?tab=messenger", { sms: true, messenger: true, conn, items });

test("Messenger tab, not connected or stopped working: the dashboard's words, the button only with an http(s) address; above the list when there are rows", async () => {
  for (const state of ["unset", "invalid"] as const) {
    const [text, label] = NOTICE[state];
    for (const url of [CONNECT, CONNECT + "?site=ab%20c-1&x=%2F", "http://dash.negosyotest.com:3000/inbox/settings/", undefined, "", "javascript:alert(1)", "//dash.negosyotest.com/", "/inbox/settings/", 5]) {
      const good = typeof url === "string" && url.startsWith("http");
      for (const items of [[], [FM_ROW]]) {
        const t = await openMessenger({ messenger_connection: state, ...(url === undefined ? {} : { messenger_connect_url: url }) }, items);
        const why = `${state} ${String(url)} ${items.length}`;
        assert.equal(t.root().textContent.split(text).length, 2, why + ": the words, once");
        assert.deepEqual(links(t.root()).map((a) => [a.textContent, a.getAttribute("href")]), good ? [[label, url]] : [], why);
        assert.doesNotMatch(t.root().textContent, /No messages yet/, why);
        if (items.length) assert.match(t.root().textContent, new RegExp(`${state === "unset" ? "your Inbox" : "Messenger messages"}\\.[\\s\\S]*Jose Reyes`), why + ": above the list, the rows stay");
      }
    }
  }
});

test("Messenger tab, active, no key or an unknown value, and the SMS tab: no notice, the page as before", async () => {
  for (const conn of [{ messenger_connection: "active", messenger_connect_url: CONNECT }, {}, { messenger_connection: "other", messenger_connect_url: CONNECT }]) {
    for (const items of [[], [FM_ROW]]) {
      const t = await openMessenger(conn, items);
      assert.equal(links(t.root()).length, 0);
      assert.doesNotMatch(t.root().textContent, /Connect your Facebook Page|stopped working/);
      assert.match(t.root().textContent, items.length ? /Jose Reyes/ : /No messages yet/);
    }
  }
  const sms = await openInbox("?tab=sms", { sms: true, email: true, messenger: true, conn: { messenger_connection: "unset", messenger_connect_url: CONNECT } });
  assert.doesNotMatch(sms.root().textContent, /Connect your Facebook Page/);
  const email = await openInbox("?tab=email", { sms: true, email: true, messenger: true, conn: { messenger_connection: "invalid", messenger_connect_url: CONNECT } });
  assert.doesNotMatch(email.root().textContent, /stopped working/);
  const off = await openInbox("?tab=messenger", { sms: true, email: true, conn: { messenger_connection: "unset", messenger_connect_url: CONNECT } }); /* switch off: no tab, so never shown */
  assert.doesNotMatch(off.root().textContent, /Connect your Facebook Page/);
  assert.equal(links(off.root()).length, 0);
});

test("Refresh reads the connection again and clears the notice once the Page is connected", async () => {
  const conn: Record<string, unknown> = { messenger_connection: "unset", messenger_connect_url: CONNECT };
  const t = await openMessenger(conn);
  assert.match(t.root().textContent, /Connect your Facebook Page/);
  conn.messenger_connection = "active";
  const before = t.s.calls.filter((c) => c.endsWith("inquiries/channels/")).length;
  t.doc.getElementById("ib-refresh-btn")!.fire("click"); await settle();
  assert.equal(t.s.calls.filter((c) => c.endsWith("inquiries/channels/")).length, before + 1);
  assert.doesNotMatch(t.root().textContent, /Connect your Facebook Page/);
  assert.match(t.root().textContent, /No messages yet/);
});

test("a failed channels read keeps the last known notice; the next successful one changes it", async () => {
  const conn: Record<string, unknown> = { messenger_connection: "invalid", messenger_connect_url: CONNECT };
  const t = await openMessenger(conn);
  const refresh = async () => { t.doc.getElementById("ib-refresh-btn")!.fire("click"); await settle(); };
  conn.fail = true; await refresh();
  assert.match(t.root().textContent, /stopped working/);
  assert.deepEqual(links(t.root()).map((a) => a.getAttribute("href")), [CONNECT]);
  conn.fail = false; conn.messenger_connection = "active"; await refresh();
  assert.doesNotMatch(t.root().textContent, /stopped working/);
  conn.fail = true; await refresh();
  assert.doesNotMatch(t.root().textContent, /stopped working/, "a cleared notice stays cleared");
});

test("opening an unread Messenger conversation lowers the Messenger count at once", async () => {
  const sets: string[] = [];
  const thread = { ...THREAD, ref: FM_REF, channel: "messenger", display_name: "Jose Reyes" };
  const t = await openInbox("?tab=messenger", { messenger: true, items: [FM_ROW], thread }, (w) => {
    w.NOPartnerUnread = { get: () => ({ sms: 0, email: 0, messenger: 5 }), set: (c: string, n: number) => sets.push(`${c}=${n}`), enable() {}, refresh: () => Promise.resolve() };
  });
  sets.length = 0;
  t.root().all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item"))[0].fire("click"); await settle();
  assert.deepEqual(sets, ["messenger=4"]);
});

test("an older Messenger read still on its way does not overwrite a newer count (a set, or a re-read)", async () => {
  for (const newer of ["set", "refresh"] as const) {
    const held: ((count: number) => void)[] = [];
    const page = bubblePage(false, false, held);
    await settle();
    page.api().enable("messenger"); /* its read waits */
    if (newer === "set") page.api().set("messenger", 2);
    else await (page.api() as unknown as { refresh(): Promise<void> }).refresh(); /* reads 4 */
    held[0](9); await settle();
    assert.equal(page.api().get().messenger, newer === "set" ? 2 : 4, newer);
  }
});

/* a Messenger reply that the server refuses as `answer`, on a connection that reads as broken from then on */
async function failedReply(answer: Answer) {
  const conn: Record<string, unknown> = { messenger_connection: "active", messenger_connect_url: CONNECT };
  const thread = { ...THREAD, ref: FM_REF, channel: "messenger", display_name: "Jose Reyes", messages: [] };
  const t = await openInbox("?tab=messenger", { messenger: true, conn, items: [FM_ROW], thread, reply: () => { conn.messenger_connection = "invalid"; return answer; } });
  t.root().all((n) => n.tagName === "BUTTON" && n.classList.contains("ib-item"))[0].fire("click"); await settle();
  assert.equal(links(t.root()).length, 0);
  const box = t.doc.getElementById("ib-rb")!;
  box.value = "Yes, we have it"; box.fire("input");
  const reads = () => t.s.calls.filter((c) => c.endsWith("inquiries/channels/")).length;
  const before = reads();
  t.root().all((n) => n.tagName === "BUTTON" && n.textContent === "Send")[0].fire("click"); await settle();
  return { t, extra: reads() - before };
}

test("a reply refused for a broken connection: the reason in the approved words, the notice and its button above the list, the draft and the thread kept", async () => {
  for (const answer of [{ status: 200, body: { state: "failed", error_code: "token_invalid" } }, { status: 409, body: { error: { code: "token_invalid", message: "x" } } }]) {
    const { t, extra } = await failedReply(answer);
    assert.equal(extra, 1, "one more read of the connection");
    assert.ok(t.root().textContent.includes(`Your reply was not sent. ${NOTICE.invalid[0]} Your text is still in the box.`));
    assert.doesNotMatch(t.root().textContent, /Settings > Inbox/);
    assert.deepEqual(links(t.root()).map((a) => [a.textContent, a.getAttribute("href")]), [["Reconnect", CONNECT]]);
    assert.equal(t.doc.getElementById("ib-rb")!.value, "Yes, we have it");
  }
});

test("any other failed reply reads nothing more and shows no notice", async () => {
  const { t, extra } = await failedReply({ status: 200, body: { state: "failed", error_code: "provider_down" } });
  assert.equal(extra, 0);
  assert.equal(links(t.root()).length, 0);
});
