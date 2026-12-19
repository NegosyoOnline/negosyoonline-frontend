/* The store owner's Prospect List (ClickUp z8uq9mpu7g, S5 of the sales menus): the proxy allow-list for the two prospect routes and what each browser call becomes for
   Django, the owner gate on /dashboard/partnership/store-prospects/, the Partnership tab (owner only), the page's frame, scripts and styles, and the ported script's
   rules (the order link, no native select, the shim only). Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi } from "../src/lib/owner-flow.ts";
import { ownerQuery, planOf, type Plan } from "../src/lib/member-owner.ts";
import { PROSPECTS_SCRIPTS, PROSPECTS_STYLES, STORE_PROSPECTS_PATH, storeProspectsScreen } from "../src/views/sante/owner.ts";
import { partnershipContent, partnershipMenu } from "../src/views/sante/partnership.ts";
import { EMPTY_HUB } from "../src/views/sante/partnership-config.ts";
import { NO_FILTERS } from "../src/views/sante/media.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");

type Reply = { status: number; body: unknown };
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
const plan = (method: string, p: string, query: Record<string, string> = {}, body: unknown = {}): Plan | null => planOf(method, p.split("/"), query, body);
const member = (caps: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: caps } } });
const OWNER = member({ sms_marketing: false, store_owner: true });
const PLAIN = member({ sms_marketing: false, store_owner: false });
const NOT_FOUND: Reply = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };

test("the two prospect routes of the contract are on the allow-list, as contract calls with the dash's filters as fields", () => {
  assert.equal(plan("GET", "pack/journey/prospects")?.path, "pack/journey/prospects");
  assert.deepEqual(plan("GET", "pack/journey/prospects", {})?.payload, {});
  assert.deepEqual(plan("GET", "pack/journey/prospects", { stage: "purchased", q: " ana ", page: "2" })?.payload, { stage: "purchased", q: "ana", page: 2 });
  assert.equal(plan("GET", "pack/journey")?.path, "pack/journey");
  assert.deepEqual(plan("GET", "pack/journey", { period: "7d" })?.payload, { period: "7d" });
  assert.deepEqual(plan("GET", "pack/journey", { period: "forever" })?.payload, {});
});

test("an odd stage, a blank search or a page that is not a number is dropped, never sent", () => {
  assert.deepEqual(plan("GET", "pack/journey/prospects", { stage: "all; drop", q: "   ", page: "1e9" })?.payload, {});
  assert.deepEqual(plan("GET", "pack/journey/prospects", { page: "-1" })?.payload, {});
  assert.equal(ownerQuery(new URLSearchParams("q=" + "a".repeat(120))).q?.length, 120); // the dash's search box allows 120
  assert.equal(ownerQuery(new URLSearchParams("q=" + "a".repeat(121))).q, undefined);
});

test("nothing else of the prospect area is open: other methods, other paths, extra segments", () => {
  const refused: [string, string][] = [
    ["POST", "pack/journey/prospects"], ["PATCH", "pack/journey/prospects"], ["DELETE", "pack/journey/prospects"], ["POST", "pack/journey"],
    ["GET", "pack/prospects"], ["GET", "pack/journey/prospects/x"], ["GET", "pack/journey/people"], ["GET", "journey/prospects"], ["GET", "journey"],
    ["GET", "pack/journey/prospects/export"], ["GET", "sites/me/pack/journey/prospects"],
  ];
  for (const [m, p] of refused) assert.equal(plan(m, p), null, `${m} ${p}`);
});

test("a list call: the secret, host, token and the filters as fields; the answer comes back as Django sent it", async () => {
  const f = fake({ "member/owner/pack/journey/prospects": [{ status: 200, body: { page: 2, pages: 3, total: 55, results: [{ kind: "order", order_id: "ord_1" }] } }] });
  const res = await api("pack/journey/prospects?stage=purchased&q=ana&page=2")(f);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { page: 2, pages: 3, total: 55, results: [{ kind: "order", order_id: "ord_1" }] });
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(f.calls[0].body, { stage: "purchased", q: "ana", page: 2, host: "demo.negosyotest.com", token: TOKEN });
});

test("Django's 403, 404 and 422 reach the script as they are; a 500 is a 503; signed out is a 401 and a non-write is never a POST", async () => {
  for (const status of [403, 404, 422]) {
    const f = fake({ "member/owner/pack/journey/prospects": [{ status, body: { error: { code: "x", message: "m" } } }] });
    assert.equal((await api("pack/journey/prospects?stage=nope")(f)).status, status);
  }
  assert.equal((await api("pack/journey/prospects")(fake({ "member/owner/pack/journey/prospects": [{ status: 500, body: {} }] }))).status, 503);
  const f = fake({});
  assert.equal((await api("pack/journey/prospects", {}, "")(f)).status, 401);
  assert.equal((await api("pack/journey/prospects", { method: "POST", body: "{}" })(f)).status, 404);
  assert.equal(f.calls.length, 0);
});

const input = (owner?: boolean) => ({
  hub: EMPTY_HUB, rank: null, academy: { state: "ok" as const, courses: [] },
  media: { state: "ok" as const, total: 0, f: NO_FILTERS, list: { items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } }, items: [] },
  sms: false, ...(owner === undefined ? {} : { owner }),
});

test("the owner's Prospects body: the dash's ids and the store name inside the Partnership card, no banner of its own; the styles and scripts are the ported ones in order", () => {
  const screen = storeProspectsScreen("My <Store>").value;
  for (const id of ["view-journey", "h-journey", "jr-root", "jr-live"]) assert.match(screen, new RegExp(`id="${id}"`), id);
  assert.match(screen, /<div class="jr-root" id="jr-root" data-store-name="My &lt;Store&gt;"/);
  assert.match(screen, /<h1[^>]*id="h-journey"[^>]*>Prospects<\/h1>/);
  assert.deepEqual(PROSPECTS_SCRIPTS, ["js/owner-dash.js", "js/store-prospects.js", "js/store-prospects-boot.js"]);
  assert.ok(PROSPECTS_STYLES.indexOf("css/pack-sms-base.css") < PROSPECTS_STYLES.indexOf("css/pack-store-prospects.css"));
  const page = partnershipContent({ ...input(true), ownerProspects: storeProspectsScreen("Store") }).value;
  assert.match(page, /id="phq-sec-prospects"[^]*?id="jr-root"/);
  assert.doesNotMatch(page, /data-phq-body="prospects"/); // the store-wide list replaces the member's own table
  assert.equal((page.match(/>Prospects</g) ?? []).length >= 2, true);
});

test("one Prospects menu: no Store Prospect List item for anyone, no count on Prospects for the owner's store-wide list; a member sees their own count", () => {
  for (const html of [partnershipContent(input(true)).value, partnershipContent({ ...input(true), ownerProspects: storeProspectsScreen("S") }).value, partnershipContent(input(false)).value]) {
    assert.doesNotMatch(html, /Store Prospect List|store-prospects-tab|store-prospects\//);
  }
  const own = partnershipContent(input(false)).value;
  assert.match(own, /Prospects<\/span> <span class="sec-count tnum">0<\/span>/);
  const store = partnershipContent({ ...input(true), ownerProspects: storeProspectsScreen("S") }).value;
  assert.match(store, /data-phq-tab="prospects"[^>]*>[^]*?Prospects<\/span><\/button>/);
  assert.equal(STORE_PROSPECTS_PATH, "/dashboard/partnership/store-prospects/");
});

test("the ported script and sheet: the shim only, the store's own Orders link, no native select, no inner HTML, every selector under .sms-app, focus never gold", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  assert.match(js, /var D = window\.NOOwner;/);
  assert.doesNotMatch(js, /NODash|apiBase|api\.negosyo|innerHTML|insertAdjacentHTML|document\.write|eval\(|<select|createElement\("select"\)|function probe|setNav\(/);
  assert.match(js, /\/pack\/journey\/prospects\//);
  assert.match(js, /h\("h2", "jr-pr-title jr-sr", "Store Prospect List"\)/); // the heading is the card head of the Partnership frame; no second banner
  assert.doesNotMatch(js, /"jr-pr-title", "Prospects"|jr-pr-head|jr-pr-lead/);
  assert.match(js, /"\/dashboard\/command-center\/\?order=" \+ encodeURIComponent\(id\) \+ "#orders"/);
  assert.doesNotMatch(js, /"\/orders\/\?order="/);
  assert.match(readFileSync(path.join(PUBLIC, "js", "store-prospects-boot.js"), "utf8"), /NOStoreProspects[^]*show\(\)/);
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-prospects.css"), "utf8");
  for (const rule of css.replace(/\/\*[^]*?\*\//g, "").split("}")) {
    const sel = rule.split("{")[0].trim().replace(/^@media[^{]*$/, "");
    if (!sel || sel.startsWith("@media")) continue;
    for (const one of sel.split(",")) assert.match(one.trim().replace(/^@media[^{]*\{\s*/, ""), /^(\.sms-app |\.phq \.fn-head )/, one); // the card head is outside .sms-app: its search field styles itself
  }
  for (const line of css.split("\n")) if (/focus/.test(line)) assert.doesNotMatch(line, /gold/, line);
});

test("FIX-2: SMS, Email and Receipt open the right-side drawer (no popup); HEADER-FILTER-UNIFORM: the search and the stage pills are My Team's filter row", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  assert.match(js, /drawer\("sms", r, b\)/);
  assert.match(js, /drawer\("email", r, b\)/);
  assert.match(js, /drawer\("order", r, b\)/);
  assert.doesNotMatch(js, /messagePopup|orderPopup|jr-overlay|jr-dialog/);
  assert.match(js, /\/inquiries\/conversations\/" \+ encodeURIComponent\(thread\.ref\) \+ "\/reply\/"/); // the inbox's own reply route, no new one
  assert.doesNotMatch(js, /searchToHead|jr-in-head|jr-pr-toolbar|jr-pr-tools/); // the search no longer moves into the card head
  assert.match(js, /h\("label", "ct-qpill ct-search"\)/);
  assert.match(js, /h\("div", "ct-bar ct-bar-fixed ct-bar-funnel"\); add\(bar, search, chips, fsel\)/); // the search on the left, then the pills, then the funnel dropdown
  assert.match(js, /h\("div", "ct-seg ct-seg-scroll"\)/);
  assert.match(js, /"ct-seg-b" \+ \(on \? " is-on" : ""\)/);
  assert.match(js, /h\("span", "ct-chip-n tnum", count\(n\)\)/); // the stage counts the list already carries
  assert.match(js, /\[\["", "All"\]\]\.concat\(PR_FILTERS\)/); // the pills: All, Landing Page, Checked Out, Purchased, Activated
  assert.match(js, /PR_FILTERS = PR_STAGES\.filter\(.*!== "start_watching" && st\[0\] !== "done_watching"/);
  assert.match(js, /\["start_watching", "Start Watching"\], \["done_watching", "Done Watching"\]/); // the Stage column and its tones keep the watching stages
  assert.doesNotMatch(js, /"jr-pr-chip"|"jr-pr-chip" \+/);
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-prospects.css"), "utf8");
  assert.match(css, /\.jr-dw \{ position: fixed; top: 0; right: 0; bottom: 0;/);
  assert.match(css, /\.jr-pr-chip \{[^}]*border-radius: 0;/); // the member's own Prospects bar (pack-partnership.js), segmented: square inner corners
  const cc = readFileSync(path.join(PUBLIC, "css", "pack-store-contacts.css"), "utf8");
  assert.match(cc, /\.ct-seg\.ct-seg-scroll \{[^}]*overflow-x: auto/);
  assert.match(cc, /\.ct-seg-b\.is-on \{ background: var\(--sante-green-dark, #094E26\); color: #fff/); // the active pill is the dark green
  assert.match(css, /\.jr-pr-chip\.is-on:hover \{ background: var\(--sante-green-dark, #094E26\)/);
});


test("FIX-2 round 2: a text reply is 160 characters until the conversation gives the server's max_length, the other channels keep 900", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  assert.match(js, /var SMS_MAX = 160, MSG_MAX = 900;/);
  assert.match(js, /MAXL = sms \? SMS_MAX : MSG_MAX/);
  assert.match(js, /"0 \/ " \+ MAXL/);
  assert.match(js, /maxlength: String\(MAXL\)/);
  assert.match(js, /n \+ " \/ " \+ MAXL/);
  assert.match(js, /MAXL = Math\.floor\(data\.max_length\)/); // INBOX-SMS-306: the stored conversation's limit
  assert.equal((js.match(/room\((t|res)\.data\)/g) ?? []).length, 2);
  assert.doesNotMatch(js, /"0 \/ 900"|" \/ 900"|maxlength: "900"/);
});

test("FIX-2 round 2: the Action column keeps three fixed slots (SMS, Email, Receipt) so the icons line up", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  assert.match(js, /function slot\(btn\)/);
  assert.match(js, /jr-act-slot/);
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-prospects.css"), "utf8");
  assert.match(css, /\.jr-act-slot \{[^}]*width: 44px/);
  assert.match(css, /\.jr-act-slot\.is-empty \{ display: none; \}/);
});

test("FIX-3: video progress is never blanked (no data is 0%), the Action head is centred, the drawer has SMS / Email / Receipt switches that are disabled when unusable", () => {
  const src = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  assert.doesNotMatch(src, /function videoBar[^]*?"–"/);
  assert.match(src, /isFinite\(v\) \? Math\.floor\(v\) : 0/);
  assert.match(src, /jr-pr-th-act/);
  for (const k of ["sms", "email", "order"]) assert.match(src, new RegExp(`\\["${k}", "(SMS|Email|Receipt)"`));
  assert.match(src, /setAttribute\("aria-disabled", "true"\)/);
  assert.match(src, /SMS_MAX = 160, MSG_MAX = 900/);
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-prospects.css"), "utf8");
  assert.match(css, /th\.jr-pr-th-act \{[^}]*text-align: center/);
  assert.match(css, /\.jr-dw-sw\[aria-disabled="true"\]/);
});

test("the drawer texts through the store's SMS line: the proxy passes prospect_mobile to compose, and the script never hands off to sms:", () => {
  const body = { prospect_mobile: "+639175550101", text: "Hi", idempotency_key: "k1k1k1k1" };
  const p = planOf("POST", ["inquiries", "sms", "compose"], {}, body);
  assert.equal(p?.path, "inquiries/sms/compose");
  assert.deepEqual(p?.payload, body);
  const js = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  assert.doesNotMatch(js, /smsHref|"sms:"|sms:<|sms:\/\//);
  assert.match(js, /\/inquiries\/sms\/compose\//);
  assert.match(js, /prospect_mobile: intl\(mobile\)/);
  assert.match(js, /mailHref\(to, siteName, text\)/); // Email Send with no conversation keeps mailto:
});

/* ---------- PARTNERSHIP-UI (ClickUp z8uq9mqbcd): the funnel filter, the Rank Milestones green, the segmented bars ---------- */

test("the funnel filter: the proxy passes pack_page and upgrade_sale as a field, drops anything else, and All funnels sends nothing", () => {
  assert.deepEqual(plan("GET", "pack/journey/prospects", { funnel: "pack_page" })?.payload, { funnel: "pack_page" });
  assert.deepEqual(plan("GET", "pack/journey/prospects", { funnel: "upgrade_sale", stage: "purchased", q: "ana", page: "2" })?.payload, { stage: "purchased", q: "ana", page: 2, funnel: "upgrade_sale" });
  assert.deepEqual(plan("GET", "pack/journey/prospects", { funnel: "" })?.payload, {});
  assert.deepEqual(plan("GET", "pack/journey/prospects", { funnel: "all; drop" })?.payload, {});
});

test("the funnel filter, owner list: &funnel= joins the stage, search and page; the house dropdown starts at All funnels; a change goes back to page 1", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  const sandbox: Record<string, unknown> = { window: { NOOwner: {} }, document: {} };
  vm.runInNewContext(js, sandbox);
  const util = (sandbox.window as { NOStoreProspects: { util: { prPath: (site: string, pr: Record<string, unknown>) => string } } }).NOStoreProspects.util;
  assert.equal(util.prPath("7", { page: 1, stage: "", q: "", funnel: "" }), "/sites/7/pack/journey/prospects/?page=1");
  assert.equal(util.prPath("7", { page: 3, stage: "purchased", q: "ana cruz", funnel: "upgrade_sale" }), "/sites/7/pack/journey/prospects/?page=3&stage=purchased&q=ana%20cruz&funnel=upgrade_sale");
  assert.equal(util.prPath("7", { page: 1, stage: "", q: "", funnel: "pack_page" }), "/sites/7/pack/journey/prospects/?page=1&funnel=pack_page");
  assert.match(js, /PR_FUNNELS = \[\["", "All funnels"\], \["pack_page", "Membership Pack page"\], \["upgrade_sale", "Upgrade Sale"\]\]/);
  assert.match(js, /D\.combo\(sel, "Funnel"\)/); // the house dropdown (owner-dash.js), the native select hidden
  assert.match(js, /pr\.funnel = sel\.value; pr\.page = 1; prRead\(\)/);
  assert.match(js, /pr: \{ stage: "", q: "", funnel: "", page: 1/); // default: All funnels
  assert.match(js, /pr\.q = v; pr\.page = 1; prRead\(\)/); // the search still resets to page 1 and keeps the funnel (prPath reads pr.funnel)
});

test("the funnel filter, member list: every row carries data-funnel from its source, the dropdown is in the filter row, and the script filters on it with the search and the stage chips", () => {
  const prospect = (id: string, source: string) => ({ id, name: `P ${id}`, source, video_percent: 10, stage: "landing_page" as const, last_activity: "", mobile: "" });
  const hub = { ...EMPTY_HUB, referral_username: "juan", prospects: [prospect("a", "upgrade_sale"), prospect("b", "pack_page"), prospect("c", ""), prospect("d", "Messenger")] };
  const page = partnershipContent({ ...input(false), hub }).value;
  const rows = page.slice(page.indexOf('data-phq-body="prospects"'), page.indexOf('id="phq-sec-team"'));
  assert.equal((rows.match(/data-funnel="upgrade_sale"/g) ?? []).length, 1);
  assert.equal((rows.match(/data-funnel="pack_page"/g) ?? []).length, 3); // pack_page, a blank source and an unknown one: the Membership Pack page, as the funnel line says
  assert.match(page, /<select id="phq-funnel" data-phq-funnel="prospects" aria-label="Filter prospects by funnel"><option value="" selected>All funnels<\/option><option value="pack_page">Membership Pack page<\/option><option value="upgrade_sale">Upgrade Sale<\/option><\/select>/);
  assert.ok(page.indexOf('data-phq-chips="prospects"') < page.indexOf('data-phq-funnel="prospects"')); // beside the stage bar, in one filter row (.jr-pr-bar)
  assert.match(page, /<div class="jr-pr-bar">/);
  const js = readFileSync(path.join(PUBLIC, "js", "pack-partnership.js"), "utf8");
  assert.match(js, /\(!funnel \|\| r\.getAttribute\("data-funnel"\) === funnel\)/);
  assert.match(js, /fsel\.addEventListener\("change", function \(\) \{ funnel = fsel\.value; apply\(\); \}\)/);
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML/);
  const own = partnershipContent({ ...input(true), ownerProspects: storeProspectsScreen("S") }).value;
  assert.doesNotMatch(own, /data-phq-funnel/); // the owner's list has its own (js/store-prospects.js)
});

test("Rank Milestones: the lime is gone from the card; Santé green tokens only, dots and line --sante-green, text and icons on the dark card --sante-green-on-dark", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-partnership.css"), "utf8");
  const rank = css.split("\n").filter((l) => /\.(rr-|rank-div)/.test(l)).join("\n");
  assert.doesNotMatch(rank, /#8CC63F|--gl|140,\s*198,\s*63/i);
  assert.doesNotMatch(css, /--gl\b/);
  assert.match(css, /\.rr-step\.done \+ \.rr-step\.done::before[^}]*background: var\(--sante-green\)/);
  assert.match(css, /\.rr-step\.done \.rr-dot \{ background: var\(--sante-green\)/);
  assert.match(css, /\.rank-div span \{ color: var\(--sante-green-on-dark\)/);
  assert.match(css, /\.rr-you \{[^}]*color: var\(--sante-green-on-dark\)/);
  assert.match(css, /html\[data-theme="dark"\] \.phq \.rr-step\.done \.rr-dot \{ background: var\(--sante-green\)/);
});

test("segmented bars: the first segment has square right corners, the last square left corners, the middle none; the bar keeps its radius and the active segment fills it", () => {
  const contacts = readFileSync(path.join(PUBLIC, "css", "pack-store-contacts.css"), "utf8");
  assert.match(contacts, /\.ct-seg \{[^}]*padding: 0; gap: 0; overflow: hidden/);
  assert.match(contacts, /\.ct-seg-b \{[^}]*border-radius: 0;/);
  assert.match(contacts, /\.ct-seg-b:first-child \{ border-radius: 999px 0 0 999px; \}/);
  assert.match(contacts, /\.ct-seg-b:last-child \{ border-radius: 0 999px 999px 0; \}/);
  const part = readFileSync(path.join(PUBLIC, "css", "pack-partnership.css"), "utf8");
  assert.match(part, /\.chipseg \{[^}]*gap: 0;[^}]*border-radius: 10px; padding: 0/);
  assert.match(part, /\.chipseg \.chip \{[^}]*border-radius: 0;/);
  assert.match(part, /\.chipseg \.chip:first-child \{ border-radius: 9px 0 0 9px; \}/);
  assert.match(part, /\.chipseg \.chip:last-child \{ border-radius: 0 9px 9px 0; \}/);
  const pros = readFileSync(path.join(PUBLIC, "css", "pack-store-prospects.css"), "utf8");
  assert.match(pros, /\.jr-pr-chips \{[^}]*gap: 0;[^}]*border-radius: 999px/);
  assert.match(pros, /\.jr-pr-chip:first-child \{ border-radius: 999px 0 0 999px; \}/);
  assert.match(pros, /\.jr-pr-chip:last-child \{ border-radius: 0 999px 999px 0; \}/);
});

/* ---------- PARTNERSHIP-UI item 4: the SMS Marketing unread bubble on every Partnership page, not only the SMS page ---------- */

type StubNode = { attrs: Record<string, string>; kids: StubNode[]; className: string; textContent: string; getAttribute(k: string): string | null; setAttribute(k: string, v: string): void; appendChild(n: StubNode): StubNode; querySelector(sel: string): StubNode | null };
function stubNode(attrs: Record<string, string> = {}): StubNode {
  const n: StubNode = {
    attrs: { ...attrs }, kids: [], className: "", textContent: "",
    getAttribute: (k) => (k in n.attrs ? n.attrs[k] : null), setAttribute: (k, v) => { n.attrs[k] = v; },
    appendChild: (c) => { n.kids.push(c); return c; },
    querySelector: (sel) => n.kids.find((k) => sel.startsWith(".") && k.className.split(" ").includes(sel.slice(1))) ?? null,
  };
  return n;
}
/* Runs the end of pack-partnership.js (the bubble) on a page whose menu has `links`, with `answer` for the one unread read; returns the fetch calls. */
async function runBubble(links: StubNode[], answer: { ok: boolean; body?: unknown } | "fail") {
  const calls: string[] = [];
  const sandbox: Record<string, unknown> = {
    window: {}, location: { hash: "", search: "" },
    document: { querySelector: () => null, querySelectorAll: () => links, createElement: () => stubNode(), createTextNode: () => stubNode() },
    fetch: (url: string) => { calls.push(url); return answer === "fail" ? Promise.reject(new Error("down")) : Promise.resolve({ ok: answer.ok, json: () => Promise.resolve(answer.body) }); },
    console,
  };
  vm.runInNewContext(readFileSync(path.join(PUBLIC, "js", "pack-partnership.js"), "utf8"), sandbox);
  await new Promise((r) => setTimeout(r, 5));
  return calls;
}
const bubbleOf = (a: StubNode) => a.querySelector(".sec-count");

test("the Inbox bubble on any Partnership page: the owner's Inbox item carries texts plus emails; the owner's SMS Marketing item carries none", async () => {
  const inbox = stubNode({ "data-phq": "store-inbox-tab" }), sms = stubNode({ "data-phq": "store-sms-tab" });
  const calls = await runBubble([inbox, sms], { ok: true, body: { count: 3 } });
  assert.deepEqual(calls.sort(), ["/dashboard/store/api/inquiries/unread/?channel=email", "/dashboard/store/api/inquiries/unread/?channel=sms"]); // one read each, no timer off the Inbox page
  const b = bubbleOf(inbox);
  assert.equal(b?.textContent, "6"); // 3 + 3
  assert.equal(b?.className, "sec-count tnum"); // the badge Academy and Media Library carry
  assert.equal(inbox.getAttribute("aria-label"), "Inbox, 6 unread");
  assert.equal(bubbleOf(sms), null);
});

test("the Inbox bubble: the email count refused (4xx) counts as 0 and the text count still shows; 99+ above 99; 0 draws nothing", async () => {
  const mk = (map: Record<string, { ok: boolean; status: number; body?: unknown }>) => async (links: StubNode[]) => {
    const sandbox: Record<string, unknown> = {
      window: {}, location: { hash: "", search: "" },
      document: { querySelector: () => null, querySelectorAll: () => links, createElement: () => stubNode(), createTextNode: () => stubNode() },
      fetch: (url: string) => { const m = map[url.split("channel=")[1]]; return Promise.resolve({ ok: m.ok, status: m.status, json: () => Promise.resolve(m.body) }); }, console,
    };
    vm.runInNewContext(readFileSync(path.join(PUBLIC, "js", "pack-partnership.js"), "utf8"), sandbox);
    await new Promise((r) => setTimeout(r, 5));
    return sandbox.window as { NOPartnerUnread: { get(): { sms: number; email: number } } };
  };
  const a = stubNode({ "data-phq": "store-inbox-tab" });
  const w = await mk({ sms: { ok: true, status: 200, body: { count: 120 } }, email: { ok: false, status: 404 } })([a]);
  assert.equal(bubbleOf(a)?.textContent, "99+");
  assert.equal(JSON.stringify(w.NOPartnerUnread.get()), JSON.stringify({ sms: 120, email: 0 }));
  const z = stubNode({ "data-phq": "store-inbox-tab" });
  await mk({ sms: { ok: true, status: 200, body: { count: 0 } }, email: { ok: false, status: 404 } })([z]);
  assert.equal(bubbleOf(z), null);
});

test("the SMS bubble: a distributor's link reads the member's own SMS proxy; 99+ above 99", async () => {
  const a = stubNode({ "data-phq": "sms-tab" });
  const calls = await runBubble([a], { ok: true, body: { count: 120 } });
  assert.deepEqual(calls, ["/dashboard/sms/api/inquiries/unread/?channel=sms"]);
  assert.equal(bubbleOf(a)?.textContent, "99+");
});

test("the SMS bubble is hidden at 0, on a refused or failed read, on a bad answer, on the SMS page itself, and when the menu has no SMS item", async () => {
  for (const answer of [{ ok: true, body: { count: 0 } }, { ok: false, body: { count: 5 } }, { ok: true, body: {} }, { ok: true, body: { count: "5" } }, { ok: true, body: { count: -2 } }, "fail"] as const) {
    const a = stubNode({ "data-phq": "sms-tab" });
    await runBubble([a], answer);
    assert.equal(bubbleOf(a), null, JSON.stringify(answer));
  }
  const here = stubNode({ "data-phq": "sms-tab", "aria-current": "page" }); // the SMS page: sms-inbox.js draws and refreshes it
  assert.deepEqual(await runBubble([here], { ok: true, body: { count: 4 } }), []);
  assert.equal(bubbleOf(here), null);
  assert.deepEqual(await runBubble([], { ok: true, body: { count: 4 } }), []); // a member without SMS has no SMS item
});

test("the SMS item is in the menu of every Partnership page for the owner and for a distributor with SMS, and not for a member without it (the script above finds it by data-phq)", () => {
  const frame = (o: { sms: boolean; owner: boolean }) => ({ hub: EMPTY_HUB, rank: null, academy: { done: 1, total: 4 }, media: 2, ...o });
  for (const active of ["referral-links", "prospects", "team", "academy", "media"] as const) {
    assert.match(partnershipMenu(frame({ sms: false, owner: true }), active, false).value, /data-phq="store-sms-tab"/, active);
    assert.match(partnershipMenu(frame({ sms: true, owner: false }), active, true).value, /data-phq="sms-tab"/, active);
    assert.doesNotMatch(partnershipMenu(frame({ sms: false, owner: false }), active, true).value, /sms-tab/, active);
  }
  assert.match(partnershipMenu(frame({ sms: false, owner: true }), "sms", true).value, /data-phq="store-sms-tab"[^>]*>|aria-current="page" data-phq="store-sms-tab"/); // on the SMS page the link is current
  const js = readFileSync(path.join(PUBLIC, "js", "pack-partnership.js"), "utf8");
  const tail = js.slice(js.indexOf("The unread count bubbles"));
  assert.doesNotMatch(tail, /setInterval/);
  assert.equal((tail.match(/setTimeout\(/g) || []).length, 1); // the one 60 s re-read, armed only on the Inbox page (live)
  assert.match(tail, /function arm\(\) \{\s*if \(!live \|\|/);
});

test("Partnership UI #3: from 1200px the search, the stage bar and the funnel dropdown share one 44px line (nowrap, flexible search, 168px dropdown with a wider open list); the phone and tablet stacking stays", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-prospects.css"), "utf8");
  const m = css.match(/@media \(min-width: 1200px\) \{([^]*?)\n\}/);
  assert.ok(m, "the 1200px block");
  const b = m[1];
  assert.match(b, /\.ct-bar-fixed\.ct-bar-funnel, \.sms-app \.jr-root \.jr-pr-bar \{ flex-wrap: nowrap; \}/);
  assert.match(b, /\.ct-qpill \{ flex: 1 1 140px; min-width: 140px; \}/);
  assert.match(b, /\.jr-fsel \{ flex: 0 0 168px; width: 168px; \}/);
  assert.match(b, /\.ib-combo-panel \{ min-width: 204px; \}/);
  assert.match(b, /\.ct-seg-b \{ padding: 0 10px; \}/);
  assert.doesNotMatch(b, /border-radius|\.is-on|height/); // corner shapes, the active fill and the 44px height are untouched
  assert.match(css, /@media \(max-width: 640px\) \{ \.sms-app \.jr-root \.jr-fsel \{ flex: 1 1 100%/); // the phone stacking stays
  for (const rule of b.split("}")) { const sel = rule.split("{")[0].trim(); if (sel) for (const one of sel.split(",")) assert.match(one.trim(), /^(\.sms-app |\.phq )/, one); }
});

test("funnel dropdown shows the START of the chosen text (scroll reset after a pick, on shut and on blur) in the owner and the hub combos; the owner search placeholder is short at 1200-1439px", () => {
  for (const f of ["owner-dash.js", "pack-partnership.js"]) {
    const js = readFileSync(path.join(PUBLIC, "js", f), "utf8");
    assert.match(js, /function home\(\) \{[^]*?setSelectionRange\(0, 0\)[^]*?input\.scrollLeft = 0;/, f);
    assert.match(js, /shut\(\); input\.focus\(\); home\(\);/, f);
    assert.match(js, /input\.value = chosen\(\); home\(\); mark\(-1\);/, f);
    assert.match(js, /input\.addEventListener\("blur", home\);/, f);
  }
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-prospects.css"), "utf8");
  assert.match(css, /\.jr-fsel \.ib-combo-input[^{]*\{[^}]*text-overflow: ellipsis;/);
  const js = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  assert.match(js, /\(min-width: 1200px\) and \(max-width: 1439px\)[^]*"Search\\u2026" : "Search prospects\\u2026"/);
  assert.match(js, /placeholder: "Search prospects\\u2026"/); // the full wording stays the default
});

test("Rank Milestones on TWC (RANK-CHECK-GOLD): gold #e1c340 checks, dot outlines, line, YOUR RANK and current ring only under body.twc-brand in member-twc.css; pack-partnership.css has no gold", () => {
  const twc = readFileSync(path.join(PUBLIC, "css", "member-twc.css"), "utf8");
  const lines = twc.split("\n").filter((l) => /\.rr-|\.rank-div/.test(l));
  assert.ok(lines.length >= 4);
  for (const l of lines) assert.match(l, /^(html\[data-theme="dark"\] )?body\.twc-brand \.phq /); // every rank rule is scoped to the TWC brand
  const rail = lines.join("\n");
  assert.match(rail, /body\.twc-brand \.phq \.rr-step\.done \.rr-dot[^{]*\{ color: #e1c340; border-color: #e1c340; \}/);
  assert.match(rail, /html\[data-theme="dark"\] body\.twc-brand \.phq \.rr-step\.done \.rr-dot/); // dark mode wins over pack-partnership's dark rule
  assert.match(rail, /\.rr-step\.current \.rr-dot[^{]*\{ border-color: #e1c340; box-shadow: 0 0 0 4px rgb\(225 195 64/);
  assert.match(rail, /\.rr-you \{ color: #e1c340; \}/);
  assert.doesNotMatch(rail, /\.rr-lbl|\.rank-div/); // labels and heading are not recoloured
  const part = readFileSync(path.join(PUBLIC, "css", "pack-partnership.css"), "utf8");
  assert.doesNotMatch(part, /e1c340|225,\s*195,\s*64|225 195 64/i);
  assert.match(part, /\.rr-you \{[^}]*color: var\(--sante-green-on-dark\)/); // Santé unchanged
});
