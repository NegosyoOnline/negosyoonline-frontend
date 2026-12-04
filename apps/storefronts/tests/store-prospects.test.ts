/* The store owner's Prospect List (ClickUp z8uq9mpu7g, S5 of the sales menus): the proxy allow-list for the two prospect routes and what each browser call becomes for
   Django, the owner gate on /dashboard/partnership/store-prospects/, the Partnership tab (owner only), the page's frame, scripts and styles, and the ported script's
   rules (the order link, no native select, the shim only). Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi, storeProspectsPage } from "../src/lib/owner-flow.ts";
import { ownerQuery, planOf, type Plan } from "../src/lib/member-owner.ts";
import { PROSPECTS_SCRIPTS, PROSPECTS_STYLES, STORE_PROSPECTS_LABEL, STORE_PROSPECTS_PATH, storeContactsContent, storeInboxContent, storeProspectsContent } from "../src/views/sante/owner.ts";
import { partnershipContent } from "../src/views/sante/partnership.ts";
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

test("the Store Prospect List page: the frame has the dash's ids, the store name, styles and scripts in order, no inline script; the Partnership tab is the current page", async () => {
  const f = fake({ "member/me": [OWNER], "member/owner/ping": [{ status: 200, body: { ok: true } }], "member/pack": [{ status: 200, body: { pack: null, registration: null } }] });
  const res = await storeProspectsPage(dashOf(f, "http://www.santetest.com/dashboard/partnership/store-prospects/"));
  assert.equal(res.status, 200);
  const page = await res.text();
  for (const id of ["view-journey", "h-journey", "jr-root", "jr-live"]) assert.match(page, new RegExp(`id="${id}"`), id);
  assert.match(page, new RegExp(`<h1[^>]*id="h-journey"[^>]*>${STORE_PROSPECTS_LABEL}</h1>`));
  assert.match(page, /<div class="jr-root" id="jr-root" data-store-name="[^"]*"/);
  assert.match(page, new RegExp(`<title>${STORE_PROSPECTS_LABEL} \\|`));
  const scripts = [...page.matchAll(/<script src="\/assets\/sante\/(js\/[^"?]+)/g)].map((m) => m[1]);
  assert.deepEqual(scripts.filter((s) => PROSPECTS_SCRIPTS.includes(s)), PROSPECTS_SCRIPTS);
  for (const css of PROSPECTS_STYLES) assert.match(page, new RegExp(css.replace(".", "\\.") + "\\?v=[0-9a-f]{8}"));
  assert.ok(page.indexOf("pack-sms-base.css") < page.indexOf("pack-store-prospects.css"));
  assert.doesNotMatch(page, /<script>[^<]/);
  assert.doesNotMatch(page, /store-pack-orders\.js/); // this page loads nothing of the Orders screens
  assert.match(page, /<a [^>]*href="\/dashboard\/partnership\/"[^>]*aria-current="page"/);
  // the Partnership tab strip: the member's own tabs link to the hub, "Store Prospect List" is the current tab
  const strip = page.match(/<div class="sec-tabs" aria-label="Partnership sections">([^]*?)<\/div>/)?.[1] ?? "";
  for (const key of ["prospects", "team", "academy", "media", "settings"]) assert.match(strip, new RegExp(`<a class="sec-tab" href="/dashboard/partnership/#${key}">`), key);
  assert.doesNotMatch(strip, /<button/); // links to the Partnership page, not tab buttons
  assert.match(strip, new RegExp(`<a class="sec-tab active" href="${STORE_PROSPECTS_PATH}" aria-current="page" data-phq="store-prospects-tab">[^]*?${STORE_PROSPECTS_LABEL}</span></a>`));
  assert.equal((strip.match(/aria-current="page"/g) ?? []).length, 1);
  // the one shared strip: Store Contacts and Store Inbox are plain links here, in the same order as on their own pages
  assert.match(strip, /store-contacts\/" data-phq="store-contacts-tab">[^]*?Store Contacts<\/span><\/a>[^]*?store-inbox\/" data-phq="store-inbox-tab">[^]*?Store Inbox<\/span><\/a>[^]*?store-sms\/" data-phq="store-sms-tab">[^]*?Store SMS<\/span><\/a>[^]*?<a class="sec-tab active"/);
  assert.match(page, /pack-partnership\.css\?v=[0-9a-f]{8}/);
  assert.ok(page.indexOf("pack-partnership.css") < page.indexOf("pack-store-prospects.css"));
});

test("the page is the neutral 404 for a member who is not the owner, and for an owner whose ping is not ok; signed out goes home", async () => {
  const plain = fake({ "member/me": [PLAIN] });
  assert.equal((await storeProspectsPage(dashOf(plain, "http://www.santetest.com/dashboard/partnership/store-prospects/"))).status, 404);
  assert.equal(plain.calls.filter((c) => c.path.startsWith("member/owner")).length, 0);
  const noPing = fake({ "member/me": [OWNER], "member/owner/ping": [NOT_FOUND] });
  assert.equal((await storeProspectsPage(dashOf(noPing, "http://www.santetest.com/dashboard/partnership/store-prospects/"))).status, 404);
  const out = fake({ "member/me": [{ status: 401, body: { error: { code: "unauthorized", message: "no" } } }] });
  const res = await storeProspectsPage(dashOf(out, "http://www.santetest.com/dashboard/partnership/store-prospects/"));
  assert.ok([302, 303, 307].includes(res.status));
});

const tabs = (owner?: boolean) => partnershipContent({
  hub: EMPTY_HUB, rank: null, academy: { state: "ok", courses: [] },
  media: { state: "ok", total: 0, f: NO_FILTERS, list: { items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } }, items: [] },
  sms: false, ...(owner === undefined ? {} : { owner }),
}).value;

test("Partnership: the Store Prospect List tab is a link for the owner only; the member's own Prospects and Media Library tabs are unchanged", () => {
  const owner = tabs(true);
  assert.match(owner, new RegExp(`<a class="sec-tab" href="${STORE_PROSPECTS_PATH}" data-phq="store-prospects-tab">[^]*?${STORE_PROSPECTS_LABEL}</span></a>`));
  assert.equal(STORE_PROSPECTS_PATH, "/dashboard/partnership/store-prospects/");
  for (const plain of [tabs(false), tabs()]) {
    assert.doesNotMatch(plain, /store-prospects/);
    assert.doesNotMatch(plain, new RegExp(STORE_PROSPECTS_LABEL));
  }
  for (const html of [owner, tabs(false)]) {
    assert.match(html, /data-phq-tab="prospects"[^>]*>[^]*?Prospects/);
    assert.match(html, /data-phq-tab="media"[^>]*>[^]*?Media Library/);
  }
  // the owner's four links (Store Contacts, Store Inbox, Store SMS, Store Prospect List) are the only difference
  const squash = (h: string) => h.replace(/\s+/g, " ");
  const without = owner.replace(/<span class="sec-sep"[^]*?<\/span>/, "").replace(/<a class="sec-tab" href="\/dashboard\/partnership\/store-(?:prospects|contacts|inbox|sms)\/"[^]*?<\/span><\/a>/g, "");
  assert.equal(squash(without), squash(tabs(false)));
});

test("the ported script and sheet: the shim only, the store's own Orders link, no native select, no inner HTML, every selector under .sms-app, focus never gold", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-prospects.js"), "utf8");
  assert.match(js, /var D = window\.NOOwner;/);
  assert.doesNotMatch(js, /NODash|apiBase|api\.negosyo|innerHTML|insertAdjacentHTML|document\.write|eval\(|<select|createElement\("select"\)|function probe|setNav\(/);
  assert.match(js, /\/pack\/journey\/prospects\//);
  assert.match(js, /h\("h2", "jr-pr-title jr-sr", "Store Prospect List"\)/); // the heading is the card head of the Partnership frame; no second banner
  assert.doesNotMatch(js, /"jr-pr-title", "Prospects"|jr-pr-head|jr-pr-lead/);
  assert.match(js, /"\/dashboard\/store-orders\/\?order=" \+ encodeURIComponent\(id\)/);
  assert.doesNotMatch(js, /"\/orders\/\?order="/);
  assert.match(readFileSync(path.join(PUBLIC, "js", "store-prospects-boot.js"), "utf8"), /NOStoreProspects[^]*show\(\)/);
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-prospects.css"), "utf8");
  for (const rule of css.replace(/\/\*[^]*?\*\//g, "").split("}")) {
    const sel = rule.split("{")[0].trim().replace(/^@media[^{]*$/, "");
    if (!sel || sel.startsWith("@media")) continue;
    for (const one of sel.split(",")) assert.match(one.trim().replace(/^@media[^{]*\{\s*/, ""), /^\.sms-app /, one);
  }
  for (const line of css.split("\n")) if (/focus/.test(line)) assert.doesNotMatch(line, /gold/, line);
});

test("the one shared strip: Store Contacts, Store Inbox and Store Prospect List each show all three owner tabs, with only their own page current", () => {
  const pages: [string, string][] = [["/dashboard/partnership/store-contacts/", storeContactsContent().value], ["/dashboard/partnership/store-inbox/", storeInboxContent().value], [STORE_PROSPECTS_PATH, storeProspectsContent("Store").value]];
  for (const [current, page] of pages) {
    const strip = page.match(/<div class="sec-tabs" aria-label="Partnership sections">([^]*?)<\/div>/)?.[1] ?? "";
    for (const [href] of pages) assert.match(strip, new RegExp(`href="${href}"`), href);
    assert.equal((strip.match(/aria-current="page"/g) ?? []).length, 1);
    assert.match(strip, new RegExp(`class="sec-tab active" href="${current}" aria-current="page"`));
  }
});
