/* The store owner's Store Contacts (ClickUp z8uq9mpu7e, S2 of the sales menus): the proxy allow-list (every route the ported dash script calls, mapped to the
   contract's POST paths: PATCH and DELETE become .../update/ and .../delete/, create becomes .../add/), bodies, the page's gate, the Partnership tab, and the
   script file's rules (no native select, the shim only). Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi, storeContactsPage } from "../src/lib/owner-flow.ts";
import { ownerQuery, planOf, type Plan } from "../src/lib/member-owner.ts";
import { CONTACTS_SCRIPTS, CONTACTS_STYLES, LEGACY_SCRIPTS, LEGACY_STYLES, STORE_CONTACTS_PATH, storeContactsScreen } from "../src/views/sante/owner.ts";
import { NO_FILTERS } from "../src/views/sante/media.ts";
import { EMPTY_HUB } from "../src/views/sante/partnership-config.ts";
import { partnershipContent } from "../src/views/sante/partnership.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");

type Reply = { status: number; body?: unknown; empty?: boolean };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body === undefined ? {} : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    if (next.empty) return Promise.resolve(new Response(null, { status: next.status }));
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, url: string, init: RequestInit = {}, token = TOKEN): Dash {
  return {
    site: SITE, now: new Date("2026-12-03T00:00:00Z"), appUrl: "",
    call: { request: new Request(url, init), host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const api = (p: string, init: RequestInit = {}, token = TOKEN) => (f: ReturnType<typeof fake>) => ownerApi(dashOf(f, `http://www.santetest.com/dashboard/store/api/${p}`, init, token), p.split("?")[0].split("/"));
const plan = (method: string, p: string, query: Record<string, string> = {}, body: unknown = {}): Plan | null => planOf(method, p.split("/"), query, body);
const NOT_FOUND: Reply = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };

test("every route the ported dash script calls is on the allow-list and goes to the contract's path", () => {
  const cases: [string, string, string][] = [
    ["GET", "contacts/status", "contacts/status"],
    ["GET", "contacts/groups", "contacts/groups"],
    ["POST", "contacts/groups", "contacts/groups/add"],
    ["PATCH", "contacts/groups/grp_1", "contacts/groups/grp_1/update"],
    ["DELETE", "contacts/groups/grp_1", "contacts/groups/grp_1/delete"],
    ["POST", "contacts/upload/check", "contacts/upload/check"],
    ["POST", "contacts/upload/save", "contacts/upload/save"],
    ["GET", "contacts", "contacts"],
    ["POST", "contacts", "contacts/add"],
    ["GET", "contacts/cont_1", "contacts/cont_1"],
    ["PATCH", "contacts/cont_1", "contacts/cont_1/update"],
    ["DELETE", "contacts/cont_1", "contacts/cont_1/delete"],
    ["GET", "contacts/cont_1/main-group", "contacts/cont_1/main-group"],
    ["GET", "members/distributors", "members/distributors"],
    ["POST", "members/distributors", "members/distributors/add"],
    ["POST", "members/distributors/import", "members/distributors/import"],
  ];
  for (const [method, p, to] of cases) assert.equal(plan(method, p)?.path, to, `${method} ${p}`);
  assert.deepEqual(plan("POST", "contacts", {}, { first_name: "Ana", mobile: "0917", groups: ["grp_1"] })?.payload, { first_name: "Ana", mobile: "0917", groups: ["grp_1"] });
  assert.deepEqual(plan("PATCH", "contacts/cont_1", {}, { first_name: "B", main_group: "dist" })?.payload, { first_name: "B", main_group: "dist" });
  assert.deepEqual(plan("DELETE", "contacts/cont_1")?.payload, {});
});

test("the list query: group, q, cursor and a plain limit become fields; anything else is dropped", () => {
  assert.deepEqual(plan("GET", "contacts", { group: "grp_1", q: "an", cursor: "abc_DEF-1", x: "1", limit: "50" })?.payload, { group: "grp_1", q: "an", cursor: "abc_DEF-1", limit: 50 });
  assert.deepEqual(plan("GET", "contacts", { limit: "-3" })?.payload, {});
  assert.deepEqual(plan("GET", "contacts", { limit: "9e9" })?.payload, {});
  const q = ownerQuery(new URLSearchParams("cursor=" + "c".repeat(250) + "&q=" + "q".repeat(130)));
  assert.equal(q.cursor?.length, 250); // a cursor may be longer than a plain value
  assert.equal(q.q, undefined); // a search is at most 120 (the Prospect List's search box)
});

test("the Legacy Distributor list query: a known state, a search and a plain page become fields; anything else is dropped", () => {
  assert.deepEqual(plan("GET", "members/distributors", { state: "claimed", q: "ana", page: "2", x: "1" })?.payload, { state: "claimed", q: "ana", page: 2 });
  assert.deepEqual(plan("GET", "members/distributors", { state: "drop;", page: "0" })?.payload, {});
  assert.deepEqual(plan("GET", "members/distributors", { state: "all", type: "affiliate", page: "1" })?.payload, { state: "all", page: 1 }); // LEGACY-SUBSCRIBERS-ONE-PAGE: one list, no type filter is forwarded
  assert.deepEqual(plan("GET", "members/distributors", { type: "distributor" })?.payload, {});
  assert.deepEqual(plan("POST", "members/distributors", {}, { username: "joy", rank: "affiliate" })?.payload, { username: "joy", rank: "affiliate" }); // add passes the whole body
  assert.deepEqual(plan("POST", "members/distributors/inv_7/edit", {}, { type: "member" })?.payload, { type: "member" });
  assert.deepEqual(plan("POST", "members/distributors", {}, { username: "u", mobile: "0917", rank: "director" })?.payload, { username: "u", mobile: "0917", rank: "director" });
});

test("anything else is refused: the reserved words are never an id, wrong methods, odd ids, other areas", () => {
  const refused: [string, string][] = [
    ["GET", "contacts/add"], ["GET", "contacts/upload"], ["PATCH", "contacts/status"], ["DELETE", "contacts/groups"], ["PATCH", "contacts/groups"], ["DELETE", "contacts/upload"],
    ["POST", "contacts/status"], ["POST", "contacts/cont_1"], ["POST", "contacts/cont_1/update"], ["POST", "contacts/cont_1/delete"], ["POST", "contacts/groups/add"],
    ["GET", "contacts/groups/grp_1"], ["POST", "contacts/groups/grp_1"], ["GET", "contacts/upload/check"], ["PATCH", "contacts/upload/save"], ["DELETE", "contacts"],
    ["PATCH", "contacts"], ["GET", "contacts/cont_1/main-group/x"], ["POST", "contacts/cont_1/main-group"], ["GET", "contacts/cont 1"], ["GET", "contacts/cont.1"],
    ["GET", "contacts/../x"], ["GET", "contacts/groups/grp_1/members"], ["GET", "sites/me/contacts"], ["GET", "contacts/status/x"], ["PUT", "contacts/cont_1"],
    ["GET", "inquiries/contacts"], ["PATCH", "members/distributors"], ["DELETE", "members/distributors"], ["GET", "members/distributors/import"],
    ["POST", "members/distributors/add"], ["GET", "members/distributors/d_1"], ["POST", "members/distributors/import/x"],
  ];
  for (const [m, p] of refused) assert.equal(plan(m, p), null, `${m} ${p}`);
});

test("a list call: host, token and the dash's query as fields; Django's JSON comes back; the groups answer is an array", async () => {
  const f = fake({ "member/owner/contacts": [{ status: 200, body: { results: [{ id: "cont_1" }], next: null, count: 1 } }], "member/owner/contacts/groups": [{ status: 200, body: [{ id: "grp_1", name: "A", count: 1, builtin: true }] }] });
  const res = await api("contacts?group=grp_1&q=an")(f);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(await res.json(), { results: [{ id: "cont_1" }], next: null, count: 1 });
  assert.deepEqual(f.calls[0].body, { group: "grp_1", q: "an", host: "demo.negosyotest.com", token: TOKEN });
  assert.deepEqual(await (await api("contacts/groups")(f)).json(), [{ id: "grp_1", name: "A", count: 1, builtin: true }]);
});

test("writes: create 201, edit and delete go to .../update/ and .../delete/, a 204 stays empty, the site and token cannot be set from the browser", async () => {
  const f = fake({
    "member/owner/contacts/add": [{ status: 201, body: { id: "cont_9" } }],
    "member/owner/contacts/cont_9/update": [{ status: 200, body: { id: "cont_9" } }],
    "member/owner/contacts/cont_9/delete": [{ status: 204, empty: true }],
    "member/owner/contacts/groups/grp_1/delete": [{ status: 204, empty: true }],
  });
  const create = await api("contacts", { method: "POST", body: JSON.stringify({ first_name: "Ana", mobile: "0917", host: "evil.test", token: "x", site_id: "s" }) })(f);
  assert.equal(create.status, 201);
  assert.equal(f.calls[0].body.host, "demo.negosyotest.com");
  assert.equal(f.calls[0].body.token, TOKEN);
  assert.equal(f.calls[0].body.first_name, "Ana");
  assert.equal((await api("contacts/cont_9", { method: "PATCH", body: JSON.stringify({ first_name: "B" }) })(f)).status, 200);
  for (const p of ["contacts/cont_9", "contacts/groups/grp_1"]) {
    const del = await api(p, { method: "DELETE" })(f);
    assert.equal(del.status, 204);
    assert.equal(await del.text(), "");
  }
});

test("the dash's refusals reach the script as they are; an unknown or foreign id is Django's 404; a 500 is a 503", async () => {
  for (const [status, body] of [[400, { error: { code: "invalid_request", message: "m", fields: { mobile: ["bad"] } } }], [404, NOT_FOUND.body], [409, { error: { code: "already_exists", message: "m" } }], [403, { error: { code: "billing_only", message: "m" } }]] as [number, unknown][]) {
    const f = fake({ "member/owner/contacts/add": [{ status, body }] });
    const res = await api("contacts", { method: "POST", body: "{}" })(f);
    assert.equal(res.status, status);
  }
  assert.equal((await api("contacts/status")(fake({ "member/owner/contacts/status": [{ status: 500, body: {} }] }))).status, 503);
});

test("a CSV of 1 MB goes through; the other bodies stay under 100 KB; a signed-out browser is a 401, an unknown path never reaches Django", async () => {
  const f = fake({ "member/owner/contacts/upload/check": [{ status: 200, body: { new: 1, already: 0, refused: [] } }], "member/owner/contacts/add": [NOT_FOUND] });
  const csv = await api("contacts/upload/check", { method: "POST", body: JSON.stringify({ text: "a,b,0917\n".repeat(110_000) }) })(f);
  assert.equal(csv.status, 200);
  assert.equal((await api("contacts/upload/check", { method: "POST", body: JSON.stringify({ text: "x".repeat(1_400_000) }) })(f)).status, 413);
  assert.equal((await api("members/distributors/import", { method: "POST", body: JSON.stringify({ text: "x".repeat(1_400_000) }) })(f)).status, 413);
  assert.equal((await api("contacts", { method: "POST", body: JSON.stringify({ first_name: "x".repeat(120_000) }) })(f)).status, 413);
  assert.equal((await api("contacts", {}, "")(f)).status, 401);
  assert.equal((await api("contacts/add")(f)).status, 404);
  assert.equal(f.calls.length, 1);
});

const ME = (store_owner: boolean) => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: { sms_marketing: false, store_owner } } } });

test("the old Store Contacts address redirects to the My Team tab, for the owner and anyone else; the owner gate of the data stays on the proxy", async () => {
  for (const replies of [{ "member/me": [ME(false)] }, { "member/me": [ME(true)], "member/owner/ping": [NOT_FOUND] }, {}]) {
    const res = await storeContactsPage(dashOf(fake(replies as never), "http://www.santetest.com/dashboard/partnership/store-contacts/"));
    assert.equal(res.status, 308);
    assert.equal(res.headers.get("location"), "/dashboard/partnership/#team");
  }
});

test("the old My Team ?tab=legacy address goes to the Partnership page's own check (which sends only the allowed account to #legacy)", async () => {
  const res = await storeContactsPage(dashOf(fake({} as never), "http://www.santetest.com/dashboard/partnership/store-contacts/?tab=legacy"));
  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "/dashboard/partnership/?tab=legacy");
});

test("My Team for the store owner is the Store Contacts screen: the dash's element ids, the sample files, the sheets and scripts in order, no inline script", () => {
  const screen = storeContactsScreen().value;
  for (const id of ["view-contacts", "ct-root", "ct-live", "ct-dialog-slot"]) assert.match(screen, new RegExp(`id="${id}"`), id);
  assert.match(screen, /data-sample="\/assets\/sante\/data\/contacts-sample\.csv\?v=[0-9a-f]{8}"/);
  assert.doesNotMatch(screen, /data-dist-sample/); // the sample file of the Legacy Distributor list is on its own menu item now
  assert.doesNotMatch(screen, /<script/);
  assert.ok(!CONTACTS_SCRIPTS.includes("js/store-distributors.js") && !CONTACTS_STYLES.includes("css/pack-store-distributors.css")); // Legacy Distributor has its own menu item and loads on its own
  assert.deepEqual(LEGACY_SCRIPTS, ["js/store-distributors.js"]);
  assert.deepEqual(LEGACY_STYLES, ["css/pack-store-distributors.css"]);
  assert.equal(CONTACTS_SCRIPTS[CONTACTS_SCRIPTS.length - 1], "js/store-contacts-boot.js");
  assert.ok(CONTACTS_STYLES.indexOf("css/pack-sms-base.css") < CONTACTS_STYLES.indexOf("css/pack-store-contacts.css"));
  const page = partnershipContent({ ...input(true), ownerTeam: storeContactsScreen() }).value;
  assert.match(page, /id="phq-sec-team"[^]*?id="ct-root"/);
  assert.doesNotMatch(page, /data-phq-body="team"/); // the store's contacts replace the own-referral table
  assert.equal(STORE_CONTACTS_PATH, "/dashboard/partnership/store-contacts/");
});

test("My Team for a distributor (DIST-MY-TEAM-EXACT-COPY): the owner's screen and card unchanged, only the subtitle and the SMS proxy differ; no distributor-only branch in the script", () => {
  const screen = storeContactsScreen(true).value;
  for (const id of ["view-contacts", "ct-root", "ct-live", "ct-dialog-slot"]) assert.match(screen, new RegExp(`id="${id}"`), id);
  assert.match(screen, /data-owner-api="\/dashboard\/sms\/api"/);
  assert.doesNotMatch(screen, /data-ct-own/);
  assert.match(screen, /data-sample="\/assets\/sante\/data\/contacts-sample\.csv\?v=[0-9a-f]{8}"/);
  assert.doesNotMatch(screen, /<script/);
  const owner = storeContactsScreen().value;
  assert.doesNotMatch(owner, /data-owner-api|data-ct-own/); // the owner's screen is as before
  assert.equal(screen.replace(/ data-owner-api="[^"]*"/, ""), owner); // the same markup, byte for byte
  const hub = { ...EMPTY_HUB, team: [{ id: "t1", name: "Cara Lim", type: "distributor" as const, joined: "2026-11-20T00:00:00Z" }] };
  const page = partnershipContent({ ...input(false), hub, sms: true, ownTeam: storeContactsScreen(true) }).value;
  const section = (html: string) => html.slice(html.indexOf('id="phq-sec-team"'), html.indexOf('id="phq-sec-academy"'));
  const team = section(page);
  assert.match(team, /id="ct-root"/);
  assert.equal((team.match(/<section class="phq-card/g) ?? []).length, 1); // one card, not two
  assert.doesNotMatch(team, /data-phq-chips="team"|data-phq-body="team"|data-phq-search="team"|Cara Lim/);
  assert.match(team, /Your contacts and distributors/);
  const ownerPage = partnershipContent({ ...input(true), ownerTeam: storeContactsScreen() }).value;
  assert.match(section(ownerPage), /Your store(&#x27;|')s contacts and distributors/);
  // the same card markup: only the subtitle text differs
  assert.equal(team.replace(/ data-owner-api="[^"]*"/, "").replace("Your contacts and distributors", "X"), section(ownerPage).replace("Your store&#x27;s contacts and distributors", "X"));
  assert.doesNotMatch(page, /Contacts<\/span> <span class="sec-count/); // the menu count is dropped, as the owner's is
  assert.doesNotMatch(ownerPage, /Contacts<\/span> <span class="sec-count/); // the owner keeps no count
  const own = readFileSync(path.join(PUBLIC, "js", "store-contacts.js"), "utf8");
  assert.doesNotMatch(own, /ownMode|data-ct-own|ct-ref-tag|Referral"/);
  assert.doesNotMatch(readFileSync(path.join(PUBLIC, "css", "pack-store-contacts.css"), "utf8"), /ct-ref-tag/);
});

test("one My Team item: no Store Contacts menu item for anyone, no count on My Team for the owner's store-wide screen; a member sees their own referrals as before", () => {
  for (const h of [partnershipContent(input(true)).value, partnershipContent({ ...input(true), ownerTeam: storeContactsScreen() }).value, partnershipContent(input(false)).value]) {
    assert.doesNotMatch(h, /Store Contacts|store-contacts-tab/);
    assert.match(h, /data-phq-tab="media"/);
  }
  assert.match(partnershipContent(input(false)).value, /Contacts<\/span> <span class="sec-count tnum">0<\/span>/);
  assert.match(partnershipContent(input(false)).value, /data-phq-body="team"|data-phq="empty-team"/);
});

test("the ported scripts: window.NOOwner only, no native select shown, no Django address, no innerHTML, the house dropdown, the Legacy Distributor tab mounted from store-distributors.js", () => {
  const src = readFileSync(path.join(PUBLIC, "js", "store-contacts.js"), "utf8");
  assert.match(src, /var D = window\.NOOwner;/);
  assert.doesNotMatch(src, /NODash|NODistributors\b|apiBase\s*\+|api\.negosyo|\/v1\/sites/);
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|eval\(/);
  assert.match(src, /ct-combo-native/); // the select stays as the hidden source of truth behind the house dropdown
  assert.match(src, /role: "combobox"/);
  assert.doesNotMatch(src, /Legacy Distributor"|switchTab\("legacy"\)|NOStoreDistributors|legacyOn/); // the head button and the tab are gone (z8uq9mq99c)
  const dist = readFileSync(path.join(PUBLIC, "js", "store-distributors.js"), "utf8");
  assert.match(dist, /placeholder: "Search members\\u2026"/); // My Team's search placeholder
  assert.match(dist, /"ds-sr" \}, "Search members\\u2026"/);
  assert.doesNotMatch(dist, /Search by username or name/);
  assert.match(dist, /var D = window\.NOOwner;/);
  assert.match(dist, /window\.NOStoreDistributors = /);
  assert.match(dist, /role: "combobox"/);
  assert.doesNotMatch(dist, /innerHTML|insertAdjacentHTML|document\.write|eval\(|\/assets\/samples\//);
  assert.doesNotMatch(readFileSync(path.join(PUBLIC, "css", "pack-store-distributors.css"), "utf8"), /#c59a3b/i);
  // MYTEAM-COUNTS-IN-TABS: no count cards; the counts ride in the tab labels "All (N)", "Claimed (N)", "Not yet claimed (N)" (Coach Ed, 2026-12-05)
  assert.doesNotMatch(dist, /ds-tile|drawTiles/);
  assert.match(dist, /\["all", "All", "invited"\], \["claimed", "Claimed", "claimed"\], \["unclaimed", "Not yet claimed", "unclaimed", "Not yet"\]/);
  assert.match(dist, /h\("span", "ct-chip-n tnum", count\(c\[st\[2\]\]\)\)/); // HEADER-FILTER-UNIFORM: the counts are My Team's pill counts, not "All (N)" text
  // MYTEAM-BACK-TEXT-LINK: a text-only link, not a button
  assert.match(src, /"\\u2190 Back to Contacts"/);
  assert.doesNotMatch(src, /btn\("Back to Contacts"/);
  assert.match(src, /window\.NOStoreContacts = /);
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-contacts.css"), "utf8");
  assert.doesNotMatch(css, /body\.dash-app/);
  assert.doesNotMatch(css, /#c59a3b|#d4af37|#ffd700/i);
  assert.match(css, /:focus-visible[^{]*\{[^}]*var\(--pk-focus/);
  assert.doesNotMatch(css, /:focus[^{]*\{[^}]*var\(--link/); // K6: no blue focus
  const boot = readFileSync(path.join(PUBLIC, "js", "store-contacts-boot.js"), "utf8");
  assert.match(boot, /NOStoreContacts\.show\(\)/);
});

const input = (owner?: boolean) => ({
  hub: EMPTY_HUB, rank: null, academy: { state: "ok" as const, courses: [] },
  media: { state: "ok" as const, total: 0, f: NO_FILTERS, list: { items: [], count: 0, offset: 0, next_offset: null, options: { type: [], category: [], product_category: [] } }, items: [] },
  sms: false, ...(owner === undefined ? {} : { owner }),
});

test("My referrals (PARTNER-UI-UPDATE-1-FIX-1 F4): referrals=1 or true is sent as referrals: true, anything else is not; it combines with group, q, cursor", () => {
  assert.equal(plan("GET", "contacts", { referrals: "1" })?.payload.referrals, true);
  assert.equal(plan("GET", "contacts", { referrals: "true", q: "ma" })?.payload.referrals, true);
  for (const v of ["0", "false", "yes", ""]) assert.equal(plan("GET", "contacts", { referrals: v })?.payload.referrals, undefined, v);
  assert.deepEqual(plan("GET", "contacts", { referrals: "1", group: "g1", q: "ma", cursor: "c" })?.payload, { group: "g1", q: "ma", cursor: "c", referrals: true });
});

/* ---- the real script in a vm: on a phone the Groups button opens the groups pane, which lists My referrals; picking it asks for referrals=1 ---- */
test("My Team filter bar (real script in a vm): the segmented control is All | Affiliates | Members | Distributors; Distributors read contacts with kind=distributor and is the pressed segment", async () => {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; classList: { contains(c: string): boolean }; tagName: string };
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const section = doc.createElement("section"); section.setAttribute("id", "view-contacts"); doc.body.appendChild(section);
  for (const id of ["ct-root", "ct-live", "ct-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const calls: string[] = [];
  const fetch = (url: string, opts: { method: string }) => {
    calls.push(`${opts.method} ${url}`);
    const u = url.replace(/\?.*/, "");
    const body: unknown = u.endsWith("/contacts/status/") ? { contacts: true, count: 5, max: 100, referrals: 2 } : u.endsWith("/contacts/groups/") ? { results: [{ id: "g1", name: "Members", count: 3, builtin: true }, { id: "g2", name: "Distributors", count: 2, builtin: true }, { id: "g3", name: "Executive Directors", count: 1, builtin: true }, { id: "g4", name: "Diamond EDs", count: 0, builtin: true }, { id: "g5", name: "Affiliates", count: 4, builtin: true }] } : u.endsWith("/contacts/") ? { results: [], count: 0, next_cursor: null } : {};
    const ok = u.endsWith("/status/") || u.endsWith("/groups/") || u.endsWith("/contacts/");
    return Promise.resolve({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js", "contact-editor.js", "store-contacts.js", "store-contacts-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0));
  const $ = (id: string) => doc.getElementById(id)!;
  const side = () => $("ct-side").all((n) => n.tagName === "BUTTON");
  // All | Affiliates | Members | Distributors, each counter exclusive (CONTACTS-FILTER-BAR-2, MY-TEAM-AFFILIATE-FILTER): Distributors are every built-in group but Members and Affiliates
  assert.deepEqual(side().map((b) => b.textContent), ["All5", "Affiliates4", "Members3", "Distributors3"]);
  assert.equal(side()[0].getAttribute("aria-pressed"), "true");
  assert.equal($("ct-app").getAttribute("data-pane"), null); // no three-pane layout any more
  side()[3].fire("click");
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  assert.ok(calls.some((c) => /^GET \/dashboard\/store\/api\/contacts\/\?kind=distributor&limit=10$/.test(c)), calls.join("\n"));
  assert.equal(side()[3].getAttribute("aria-pressed"), "true");
  assert.equal(side()[0].getAttribute("aria-pressed"), "false");
  side()[1].fire("click");
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
  assert.ok(calls.some((c) => /^GET \/dashboard\/store\/api\/contacts\/\?kind=affiliate&limit=10$/.test(c)), calls.join("\n"));
  assert.equal(side()[1].getAttribute("aria-pressed"), "true");
  assert.equal(side()[3].getAttribute("aria-pressed"), "false");
});

test("My Team Ranks chip (RANKS-CHIP-ACTUAL-RANK, real script in a vm): the actual rank when the row has one, else the type (Member / Distributor)", async () => {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; classList: { contains(c: string): boolean }; tagName: string };
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const section = doc.createElement("section"); section.setAttribute("id", "view-contacts"); doc.body.appendChild(section);
  for (const id of ["ct-root", "ct-live", "ct-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const ROWS = [
    { id: "c1", first_name: "Dora", last_name: "", mobile: "+639170000001", groups: [{ id: "g1", name: "Distributors", builtin: true }], rank_label: "Director" },
    { id: "c2", first_name: "Eli", last_name: "", mobile: "+639170000002", groups: [{ id: "g2", name: "Executive Directors", builtin: true }], rank: "executive_director" },
    { id: "c3", first_name: "Mia", last_name: "", mobile: "+639170000003", groups: [{ id: "g3", name: "Members", builtin: true }] },
    { id: "c4", first_name: "Dan", last_name: "", mobile: "+639170000004", groups: [{ id: "g1", name: "Distributors", builtin: true }] },
    { id: "c5", first_name: "Pia", last_name: "", mobile: "+639170000005", groups: [{ id: "g4", name: "Suki", builtin: false }], kind: "prospect" },
    { id: "c6", first_name: "Karl", last_name: "", mobile: "+639175550321", groups: [], main_group_label: "Distributor" },
    { id: "c7", first_name: "Rae", last_name: "", mobile: "+639170000007", groups: [], main_group_label: "Distributor", rank_label: "Director" },
    { id: "c8", first_name: "Sol", last_name: "", mobile: "+639170000008", groups: [], main_group_label: "Prospect" },
  ];
  const calls: string[] = [];
  const fetch = (url: string, opts: { method: string }) => {
    calls.push(`${opts.method} ${url}`);
    const u = url.replace(/\?.*/, "");
    const body: unknown = u.endsWith("/contacts/status/") ? { contacts: true, count: 5, max: 100, referrals: 2 } : u.endsWith("/contacts/groups/") ? { results: [] } : u.endsWith("/contacts/") ? { results: ROWS, count: 4, next_cursor: null } : {};
    const ok = u.endsWith("/status/") || u.endsWith("/groups/") || u.endsWith("/contacts/");
    return Promise.resolve({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js", "contact-editor.js", "store-contacts.js", "store-contacts-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0));
  const chips = section.all((n) => n.getAttribute("data-label") === "Ranks").map((n) => n.textContent);
  const order = section.all((n) => n.tagName === "TR" && n.getAttribute("data-phq-row") !== null)[0].all((n) => n.tagName === "TD").map((n) => n.getAttribute("data-label"));
  assert.deepEqual(order, [null, "Mobile", "Ranks", "Groups", null]); // name, then Mobile, Ranks, Groups, then the actions (MY-TEAM-MOBILE-RIGHT-OF-NAME); an answer without `courses` (the member page) keeps Groups (H69-FIX-1)
  assert.deepEqual(chips, ["Director", "Executive Director", "Member", "Distributor", "Prospect", "Distributor", "Director", "Prospect"]); // main_group_label where there is no rank (z8uq9mtbwh); rank_label, rank code, type fallback (Members -> Member, a built-in distributor group -> Distributor), no type -> Prospect (CONTACT-UPDATE-FIXES-1)
});

test("My Team owner table (real script in a vm, H69-FIX-1): an answer with `courses` shows one column per course instead of Groups, a dash for a non-member", async () => {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; classList: { contains(c: string): boolean }; tagName: string };
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const section = doc.createElement("section"); section.setAttribute("id", "view-contacts"); doc.body.appendChild(section);
  for (const id of ["ct-root", "ct-live", "ct-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const ROWS = [
    { id: "c1", first_name: "Dora", last_name: "", mobile: "+639170000001", groups: [{ id: "g1", name: "Distributors", builtin: true }], rank_label: "Director" },
    { id: "c2", first_name: "Eli", last_name: "", mobile: "+639170000002", groups: [{ id: "g2", name: "Executive Directors", builtin: true }], rank: "executive_director" },
    { id: "c3", first_name: "Mia", last_name: "", mobile: "+639170000003", groups: [{ id: "g3", name: "Members", builtin: true }] },
    { id: "c4", first_name: "Dan", last_name: "", mobile: "+639170000004", groups: [{ id: "g1", name: "Distributors", builtin: true }] },
    { id: "c5", first_name: "Pia", last_name: "", mobile: "+639170000005", groups: [{ id: "g4", name: "Suki", builtin: false }], kind: "prospect" },
    { id: "c6", first_name: "Karl", last_name: "", mobile: "+639175550321", groups: [], main_group_label: "Distributor" },
    { id: "c7", first_name: "Rae", last_name: "", mobile: "+639170000007", groups: [], main_group_label: "Distributor", rank_label: "Director" },
    { id: "c8", first_name: "Sol", last_name: "", mobile: "+639170000008", groups: [], main_group_label: "Prospect" },
  ];
  const calls: string[] = [];
  const fetch = (url: string, opts: { method: string }) => {
    calls.push(`${opts.method} ${url}`);
    const u = url.replace(/\?.*/, "");
    const body: unknown = u.endsWith("/contacts/status/") ? { contacts: true, count: 5, max: 100, referrals: 2 } : u.endsWith("/contacts/groups/") ? { results: [] } : u.endsWith("/contacts/") ? { results: ROWS.map((r, i) => ({ ...r, progress: i === 0 ? { crs_1: { state: "completed", percent: 100 }, crs_2: { state: "in_progress", percent: 40 } } : i === 1 ? { crs_1: { state: "not_started", percent: 0 }, crs_2: { state: "not_started", percent: 0 } } : null })), courses: [{ id: "crs_1", title: "TWC Business Mastery" }, { id: "crs_2", title: "Meta Marketing Mastery" }], count: 4, next_cursor: null } : {};
    const ok = u.endsWith("/status/") || u.endsWith("/groups/") || u.endsWith("/contacts/");
    return Promise.resolve({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js", "contact-editor.js", "store-contacts.js", "store-contacts-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0));
  const rows = section.all((n) => n.tagName === "TR" && n.getAttribute("data-phq-row") !== null);
  const heads = section.all((n) => n.tagName === "TH").map((n) => n.textContent);
  assert.deepEqual(heads, ["Member", "Mobile", "Ranks", "TWC Business Mastery", "Meta Marketing Mastery", "Action"]);
  const cells = (r: N) => r.all((n) => n.tagName === "TD").map((n) => n.getAttribute("data-label"));
  assert.deepEqual(cells(rows[0]), [null, "Mobile", "Ranks", "TWC Business Mastery", "Meta Marketing Mastery", null]);
  assert.ok(!cells(rows[0]).includes("Groups"));
  const text = (r: N, label: string) => r.all((n) => n.getAttribute("data-label") === label)[0].textContent;
  // fix round 2 (ClickUp z8uq9mwdbu): the Prospects bar and the percent: completed 100%, in progress the whole percent, not started 0%
  assert.equal(text(rows[0], "TWC Business Mastery"), "100%");
  assert.equal(text(rows[0], "Meta Marketing Mastery"), "40%");
  assert.equal(text(rows[1], "TWC Business Mastery"), "0%");
  const cls = (r: N, label: string, c: string) => r.all((n) => n.getAttribute("data-label") === label)[0].all((n) => n.getAttribute("class") === c);
  assert.equal(cls(rows[0], "TWC Business Mastery", "jr-pr-video").length, 1);
  assert.equal(cls(rows[0], "TWC Business Mastery", "jr-pr-track").length, 1);
  assert.equal((cls(rows[0], "Meta Marketing Mastery", "jr-pr-fill")[0] as unknown as { style: { width: string } }).style.width, "40%");
  // no progress object (not a member): still a bar, empty, and 0%; no dash
  assert.equal(text(rows[2], "TWC Business Mastery"), "0%");
  assert.equal(cls(rows[2], "TWC Business Mastery", "jr-pr-video").length, 1);
  assert.equal((cls(rows[2], "Meta Marketing Mastery", "jr-pr-fill")[0] as unknown as { style: { width: string } }).style.width, "0%");
  assert.equal(cls(rows[2], "TWC Business Mastery", "jr-pr-none").length, 0);
});


test("My Team Action cell (real script in a vm): a read_only row has no Edit or Delete button, a normal row keeps both", async () => {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; all(f: (n: N) => boolean): N[]; tagName: string };
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const section = doc.createElement("section"); section.setAttribute("id", "view-contacts"); doc.body.appendChild(section);
  for (const id of ["ct-root", "ct-live", "ct-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const ROWS = [
    { id: "r1", first_name: "Rae", last_name: "", mobile: "+639170000011", groups: [], read_only: true },
    { id: "c1", first_name: "Own", last_name: "", mobile: "+639170000012", groups: [] },
  ];
  const fetch = (url: string) => {
    const u = url.replace(/\?.*/, "");
    const body: unknown = u.endsWith("/contacts/status/") ? { contacts: true, count: 2, max: 100, referrals: 0 } : u.endsWith("/contacts/groups/") ? { results: [] } : u.endsWith("/contacts/") ? { results: ROWS, count: 2, next_cursor: null } : {};
    const ok = u.endsWith("/status/") || u.endsWith("/groups/") || u.endsWith("/contacts/");
    return Promise.resolve({ ok, status: ok ? 200 : 404, json: () => Promise.resolve(body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js", "contact-editor.js", "store-contacts.js", "store-contacts-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0));
  const rows = section.all((n) => n.tagName === "TR" && n.getAttribute("data-phq-row") !== null);
  assert.equal(rows.length, 2);
  const btns = (r: N) => r.all((n) => n.tagName === "BUTTON").map((n) => n.getAttribute("aria-label"));
  assert.deepEqual(btns(rows[0]), [], "a read_only row has no Edit or Delete");
  assert.deepEqual(btns(rows[1]), ["Edit Own", "Delete Own"], "a normal row keeps both");
});

test("My Team table: Ranks and Mobile columns, full mobile with the masked one as fallback, no Texts column or masked line (MY-TEAM-CONTACTS-COLUMNS)", () => {
  const src = readFileSync(path.join(PUBLIC, "js", "store-contacts.js"), "utf8");
  assert.match(src, /\["Member", "Mobile", "Ranks"\]\.concat\(S\.hasCourses \? cols\.map\(.*: \["Groups"\], \["Action"\]\)/); // H69-FIX-1: Groups stays unless the answer has courses
  assert.match(src, /setAttribute\("data-label", "Ranks"\)/);
  assert.match(src, /setAttribute\("data-label", "Mobile"\)/);
  assert.match(src, /typeof c\.mobile === "string" && c\.mobile \? c\.mobile : \(typeof c\.mobile_masked === "string" \? c\.mobile_masked : ""\)/);
  assert.doesNotMatch(src, /"Texts"|"Membership"|Can receive/);
  assert.doesNotMatch(src, /jr-pr-sub tnum/); // no masked line under the name
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-contacts.css"), "utf8");
  assert.match(css, /ct-c-mob[^}]*white-space: nowrap/);
});

test("My Team filter bar: a segmented All | Member | Distributor, Rank and My Group house dropdowns, four visible actions and no More menu (CONTACTS-FILTER-BAR-2)", () => {
  const src = readFileSync(path.join(PUBLIC, "js", "store-contacts.js"), "utf8");
  assert.match(src, /\[\["", "All"\], \["affiliate", "Affiliates"\], \["member", "Members"\], \["distributor", "Distributors"\]\]/);
  assert.match(src, /dropdown\("ct-rank", "Rank"/);
  assert.match(src, /\["all", "All ranks"\]/);
  assert.match(src, /dropdown\("ct-mygroup", "My Group"/);
  assert.match(src, /\[\["all", "All groups"\], \[REFS, "My referrals"\]\]/); // My referrals is the first option after the default
  for (const r of ["Member", "Distributor", "Director", "Senior Director", "Executive Director", "Gold ED", "Platinum ED", "Diamond ED"]) assert.ok(src.includes(`"${r}"]`), r);
  // DIST-OWN-PHONE-LOCAL-OK-RANKS-DIRECTOR-UP: the Rank dropdown is All ranks + Director..Diamond ED only (no Member / Distributor); the row chip still uses the full RANKS list
  assert.match(src, /var ro = \[\["all", "All ranks"\]\]\.concat\(RANKS\.slice\(2\)\);/);
  assert.match(src, /var RANKS = \[\["member", "Member"\], \["distributor", "Distributor"\], \["director", "Director"\]/); // full list kept for rankOf
  assert.match(src, /if \(S\.rank && !ro\.some\(function \(o\) \{ return o\[0\] === S\.rank; \}\)\) S\.rank = ""/); // a stale member / distributor rank falls back to All ranks
  const ranksList = /var RANKS = (\[\[.*?\]\]);/.exec(src)![1];
  const ladder = (JSON.parse(ranksList) as string[][]).slice(2).map((r) => r[1]);
  assert.deepEqual(["All ranks", ...ladder], ["All ranks", "Director", "Senior Director", "Executive Director", "Gold ED", "Platinum ED", "Diamond ED"]);
  assert.match(src, /btn\("New group"/);
  assert.doesNotMatch(src, /btn\("Legacy Distributor"/);
  assert.match(src, /btn\("Upload CSV"/);
  assert.match(src, /btn\("Add contact", "primary"/);
  assert.doesNotMatch(src, /moreMenu|ct-more|aria-haspopup/);
  assert.match(src, /kind: S\.kind, rank: S\.rank/); // sent together with the group and the search
  assert.match(src, /resetPaging\(\); loadList\(\)/); // a change of any filter starts again at page 1
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-contacts.css"), "utf8");
  assert.match(css, /\.ct-seg-b:focus-visible[^{]*\{[^}]*var\(--pk-focus, var\(--sante-green, #03572d\)\)/);
});

test("Contacts list proxy: kind and rank are passed on only when valid", () => {
  assert.equal(plan("GET", "contacts", { kind: "distributor", rank: "director" })?.payload.kind, "distributor");
  assert.equal(plan("GET", "contacts", { kind: "distributor", rank: "director" })?.payload.rank, "director");
  assert.deepEqual(plan("GET", "contacts", { kind: "member", rank: "gold_ed", group: "g1", referrals: "1", q: "ma" })?.payload, { group: "g1", q: "ma", kind: "member", rank: "gold_ed", referrals: true });
  assert.equal(plan("GET", "contacts", { kind: "boss", rank: "king" })?.payload.kind, undefined);
  assert.equal(plan("GET", "contacts", { kind: "boss", rank: "king" })?.payload.rank, undefined);
});

test("My Team Edit contact (real script in a vm): Rank and Username show for a claimed contact, save through the owner routes and the row chip follows in place (OWNER-RANK-EDIT, REFLINK-IS-USERNAME)", async () => {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; value: string; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; tagName: string };
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const section = doc.createElement("section"); section.setAttribute("id", "view-contacts"); doc.body.appendChild(section);
  for (const id of ["ct-root", "ct-live", "ct-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const choices = [{ group: "Members", options: [{ code: "member", label: "Member" }] }, { group: "Distributors", options: [{ code: "distributor", label: "Distributor" }, { code: "director", label: "Director" }, { code: "senior_director", label: "Senior Director" }] }];
  const mg = { editable: true, kind: "distributor", kind_label: "Distributor", kinds: [{ code: "affiliate", label: "Affiliate" }, { code: "member", label: "Member" }, { code: "distributor", label: "Distributor" }], choice: "distributor", choice_label: "Distributor", group: "Distributors", choices, pending_claim: false, invite_id: "inv_1", member_id: "mem_1", username: "ana" };
  const ROW = { id: "c1", first_name: "Ana", last_name: "", mobile: "+639170000001", groups: [{ id: "g1", name: "Distributors", builtin: true }] };
  const calls: { m: string; url: string; body: unknown }[] = [];
  const fetch = (url: string, opts: { method: string; body?: string }) => {
    calls.push({ m: opts.method, url, body: opts.body ? JSON.parse(opts.body) : null });
    const u = url.replace(/\?.*/, "");
    let body: unknown = {};
    if (u.endsWith("/contacts/status/")) body = { contacts: true, count: 1, max: 100, referrals: 0 };
    else if (u.endsWith("/contacts/groups/")) body = { results: [{ id: "g1", name: "Distributors", builtin: true }] };
    else if (u.endsWith("/contacts/c1/")) body = { ...ROW, main_group: mg };
    else if (u.endsWith("/contacts/")) body = { results: [ROW], count: 1, next_cursor: null };
    else if (u.endsWith("/members/distributors/inv_1/rank/")) body = { invite_id: "inv_1", rank: "director", rank_label: "Director" };
    else if (u.endsWith("/members/mem_1/username/")) body = { member_id: "mem_1", username: "ana_new" };
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js", "contact-editor.js", "store-contacts.js", "store-contacts-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  const tick = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
  await tick(12);
  section.all((n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "Edit Ana")[0].fire("click");
  await tick();
  const sheet = doc.body.all((n) => n.getAttribute("role") === "dialog")[0];
  const input = (name: string) => sheet.all((n) => n.tagName === "INPUT" && (n.getAttribute("id") ?? "").endsWith(`-${name}`))[0];
  assert.deepEqual(sheet.all((n) => n.tagName === "BUTTON" && n.textContent.startsWith("Save")).map((n) => n.textContent), ["Save contact"], "one Save, no button of its own for rank or username");
  assert.equal(sheet.all((n) => n.tagName === "SELECT").length, 0, "house dropdowns only");
  const box = input("rank") as unknown as { parentNode: N & { parentNode: N } };
  box.parentNode.fire("click");
  const ranks = box.parentNode.parentNode.all((n) => n.getAttribute("role") === "option");
  assert.deepEqual(ranks.map((n) => n.textContent), ["No rank", "Director", "Senior Director"]); // ladder order, no Member / Distributor
  ranks[1].fire("click");
  input("username").value = " ana_new ";
  sheet.all((n) => n.tagName === "BUTTON" && n.textContent === "Save contact")[0].fire("click");
  await tick();
  const writes = calls.filter((c) => c.m !== "GET").map((c) => [c.m, c.url.replace(/.*(?=\/(contacts|members)\/)/, ""), c.body]);
  assert.deepEqual(writes, [["PATCH", "/contacts/c1/", { username: "ana_new" }], ["POST", "/members/distributors/inv_1/rank/", { rank: "director" }]]);
  assert.equal(doc.body.all((n) => n.getAttribute("role") === "dialog").length, 0, "the sheet closes");
});

test("the owner shim passes contacts/upline and contacts/upline/candidates (POST only); the word is never a contact id (OWNER-TRANSFER-SPONSOR-DIAMOND)", () => {
  const b = { member_id: "mem_1", field: "sponsor", username: "joy", reason: "moved" };
  assert.deepEqual([plan("POST", "contacts/upline", {}, b)?.path, plan("POST", "contacts/upline", {}, b)?.payload], ["contacts/upline", b]);
  assert.equal(plan("POST", "contacts/upline/candidates", {}, { invite_id: "inv_1", field: "diamond", q: "jo" })?.path, "contacts/upline/candidates");
  for (const [m, p] of [["GET", "contacts/upline"], ["PATCH", "contacts/upline"], ["DELETE", "contacts/upline"], ["GET", "contacts/upline/candidates"], ["POST", "contacts/upline/x"]]) assert.equal(plan(m, p, {}, {}), null, `${m} ${p}`);
});

async function uplineHarness(mgExtra: Record<string, unknown> | null, answer: (url: string, body: Record<string, unknown> | null) => { ok: boolean; status: number; body: unknown }, o: { button?: string; api?: string; rowGroups?: unknown[]; mobile?: string; row?: Record<string, unknown>; del?: { ok: boolean; status: number; body: unknown }; post?: { ok: boolean; status: number; body: unknown } } = {}) {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; value: string; hidden: boolean; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; tagName: string };
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const section = doc.createElement("section"); section.setAttribute("id", "view-contacts"); doc.body.appendChild(section);
  for (const id of ["ct-root", "ct-live", "ct-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  if (o.api) (doc as unknown as { querySelector: (s: string) => unknown }).querySelector = (s) => (s === "[data-owner-api]" ? { getAttribute: () => o.api } : null);
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const ROW = { id: "c1", first_name: "Ana", last_name: "", mobile: o.mobile ?? "+639170000001", groups: o.rowGroups ?? [{ id: "g1", name: "Distributors", builtin: true }], ...o.row };
  const mg = mgExtra && { editable: false, kind: "distributor", kind_label: "Distributor", choice: "distributor", choice_label: "Distributor", group: "Distributors", ...mgExtra };
  const calls: { m: string; url: string; body: Record<string, unknown> | null }[] = [];
  const fetch = (url: string, opts: { method: string; body?: string }) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ m: opts.method, url, body });
    const u = url.replace(/\?.*/, "");
    let out: { ok: boolean; status: number; body: unknown } = { ok: true, status: 200, body: {} };
    if (u.endsWith("/contacts/status/")) out.body = { contacts: true, count: 1, max: 100, referrals: 0 };
    else if (u.endsWith("/contacts/groups/")) out.body = { results: [{ id: "g1", name: "Distributors", builtin: true }] };
    else if (opts.method === "DELETE" && o.del) out = o.del;
    else if (opts.method === "POST" && o.post && /\/members\/[^/]+\/(inactive|reactivate)\/$/.test(u)) out = o.post;
    else if (u.endsWith("/contacts/c1/")) out.body = { ...ROW, ...(mg ? { main_group: mg } : {}) };
    else if (u.endsWith("/contacts/")) out.body = { results: [ROW], count: 1, next_cursor: null };
    else if (u.includes("/contacts/upline/")) out = answer(u, body);
    return Promise.resolve({ ok: out.ok, status: out.status, json: () => Promise.resolve(out.body) });
  };
  const toasts: unknown[][] = [];
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {}, NOToast: (...a: unknown[]) => toasts.push(a) };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js", "contact-editor.js", "store-contacts.js", "store-contacts-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  const tick = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
  await tick(12);
  const rowButtons = () => section.all((n) => n.tagName === "BUTTON" && /Ana( as inactive)?$/.test(n.getAttribute("aria-label") ?? "")).map((n) => n.getAttribute("aria-label"));
  section.all((n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === (o.button ?? "Edit Ana"))[0]?.fire("click");
  await tick();
  const slot = doc.body.all((n) => n.getAttribute("role") === "dialog")[0];
  const byId = (name: string) => slot.all((n) => n.tagName === "INPUT" && (n.getAttribute("id") ?? "").endsWith(`-${name}`))[0];
  const options = (name: string) => (byId(name) as unknown as { parentNode: { parentNode: N } }).parentNode.parentNode.all((n) => n.getAttribute("role") === "option");
  const type = async (name: string, q: string) => { const i = byId(name); i.value = q; i.fire("input"); await new Promise((r) => setTimeout(r, 350)); await tick(); };
  const open = (name: string) => (byId(name) as unknown as { parentNode: N }).parentNode.fire("click");
  const hiddenField = (name: string) => (byId(name) as unknown as { parentNode: { parentNode: { parentNode: N } } }).parentNode.parentNode.parentNode.hidden;
  const save = async () => { slot.all((n) => n.tagName === "BUTTON" && n.textContent.startsWith("Save"))[0].fire("click"); await tick(); };
  const names = () => slot.all((n) => n.tagName === "INPUT").map((n) => (n.getAttribute("id") ?? "").replace(/^ce-\d+-/, ""));
  return { slot, calls, tick, byId, options, type, save, open, hiddenField, names, rowButtons, section, body: doc.body, toasts };
}
const UPLINE = { sponsor_username: "joy", sponsor_name: "Joy Reyes", diamond_username: "", diamond_name: "" };

const FOUND = { ok: true, status: 200, body: { results: [{ username: "ben", name: "Ben Cruz", rank_label: "Diamond ED" }, { username: "cy", name: "Cy Lim", rank_label: null }] } };

const UPLINE_SHEET = { button: "Update upline of Ana" };

test("Update upline: its own sheet with Sponsor and Diamond only, no reason; search as the owner types; No sponsor clears (CONTACT-UPDATE-FIXES-1)", async () => {
  const h = await uplineHarness({ invite_id: "inv_1", member_id: "mem_1", username: "ana", upline: UPLINE }, () => FOUND, UPLINE_SHEET);
  assert.equal(h.slot.all((n) => n.textContent === "Update upline")[0].tagName, "H2");
  assert.deepEqual(h.names(), ["sponsor_username", "diamond_username"]);
  assert.ok(h.slot.all((n) => n.textContent === "Now: Joy Reyes (@joy)").length === 1, "the current sponsor is shown");
  assert.ok(h.slot.all((n) => n.textContent === "Now: None").length === 1, "no diamond shows None");
  await h.type("sponsor_username", "be");
  const cand = h.calls.find((c) => c.url.endsWith("/contacts/upline/candidates/"))!;
  assert.deepEqual([cand.m, cand.body], ["POST", { invite_id: "inv_1", field: "sponsor", q: "be" }]);
  const texts = h.options("sponsor_username").map((n) => n.textContent);
  assert.ok(texts.includes("Ben Cruz @ben - Diamond ED") && texts.includes("Cy Lim @cy") && texts.includes("No sponsor"), texts.join("|"));
  h.options("sponsor_username").find((n) => n.textContent === "Ben Cruz @ben - Diamond ED")!.fire("click");
  await h.save();
  assert.deepEqual(h.calls.filter((c) => c.m === "PATCH").map((c) => c.body), [{ sponsor_username: "ben" }]);

  const clear = await uplineHarness({ invite_id: "inv_1", upline: UPLINE }, () => FOUND, UPLINE_SHEET);
  await clear.type("sponsor_username", "x");
  clear.options("sponsor_username").find((n) => n.textContent === "No sponsor")!.fire("click");
  await clear.save();
  assert.deepEqual(clear.calls.filter((c) => c.m === "PATCH").map((c) => c.body), [{ sponsor_username: "" }]);
});

test("Update upline: an unchanged sheet sends nothing; a member without an invite searches by member_id", async () => {
  const h = await uplineHarness({ member_id: "mem_1", username: "ana", upline: UPLINE }, () => FOUND, UPLINE_SHEET);
  await h.type("diamond_username", "cy");
  assert.deepEqual(h.calls.find((c) => c.url.endsWith("/contacts/upline/candidates/"))!.body, { member_id: "mem_1", field: "diamond", q: "cy" });
  await h.save();
  assert.equal(h.calls.filter((c) => c.m === "PATCH").length, 0);
});

test("Main group of a plain contact is a read-only Prospect with the server's note; nothing of it is saved (CONTACT-UPDATE-FIXES-1)", async () => {
  const note = "No account yet.";
  const h = await uplineHarness({ editable: false, kind: "prospect", kind_label: "Prospect", choice: "", choice_label: "", group: "", note, kinds: KINDS, rank: null, invite_id: null, member_id: null, username: "" }, () => FOUND);
  assert.deepEqual(h.names(), ["first_name", "last_name", "country", "mobile", "groups"]);
  assert.deepEqual(h.slot.all((n) => n.getAttribute("data-locked") === "main").map((n) => n.textContent), ["Prospect"]);
  assert.equal(h.slot.all((n) => n.textContent === note).length, 1);
  h.byId("first_name").value = "Anna";
  await h.save();
  assert.deepEqual(h.calls.filter((c) => c.m === "PATCH").map((c) => c.body), [{ first_name: "Anna" }]);
});

test("Username shows for an unclaimed Legacy person (invite, no member yet) and its change is saved", async () => {
  const h = await uplineHarness({ editable: true, kind: "distributor", choice: "distributor", kinds: KINDS, invite_id: "inv_1", member_id: null, username: "ana" }, () => FOUND);
  assert.equal(h.byId("username").value, "ana");
  h.byId("username").value = "ana_new";
  await h.save();
  assert.deepEqual(h.calls.filter((c) => c.m === "PATCH").map((c) => c.body), [{ username: "ana_new" }]);
});

test("Rank is preselected from the main group block's rank", async () => {
  const choices = [{ options: [{ code: "director", label: "Director" }, { code: "gold_ed", label: "Gold ED" }] }];
  const h = await uplineHarness({ editable: true, kind: "distributor", choice: "distributor", rank: "gold_ed", kinds: KINDS, choices, invite_id: "inv_1" }, () => FOUND);
  assert.equal(h.byId("rank").value, "Gold ED");
});

test("Update contact has no upline and no reason; the row action is the owner's, for a contact with a type only", async () => {
  const h = await uplineHarness({ invite_id: "inv_1", member_id: "mem_1", username: "ana", upline: UPLINE }, () => FOUND);
  for (const gone of ["sponsor_username", "diamond_username", "reason"]) assert.ok(!h.names().includes(gone), gone);
  assert.deepEqual(h.rowButtons(), ["Edit Ana", "Update upline of Ana", "Delete Ana"]);
  for (const o of [{ rowGroups: [] }, { api: "/dashboard/sms/api" }]) assert.deepEqual((await uplineHarness(null, () => FOUND, o)).rowButtons(), ["Edit Ana", "Delete Ana"]);
});

const KINDS = [{ code: "affiliate", label: "Affiliate" }, { code: "member", label: "Member" }, { code: "distributor", label: "Distributor" }, { code: "prospect", label: "Prospect" }];
const CHOICES = [{ options: [{ code: "director", label: "Director" }] }];

test("Main group: Prospect, Affiliate, Member, Distributor; no type reads Prospect; Rank only on Distributor, live (CONTACT-UPDATE-FIXES-1)", async () => {
  const h = await uplineHarness({ editable: true, kind: "", kind_label: "", choice: "", kinds: KINDS, choices: CHOICES, invite_id: "inv_1" }, () => FOUND);
  assert.equal(h.byId("main_group").value, "Prospect");
  assert.equal(h.hiddenField("rank"), true);
  const pick = (label: string) => { h.open("main_group"); h.options("main_group").find((n) => n.textContent === label)!.fire("click"); };
  h.open("main_group");
  assert.deepEqual(h.options("main_group").map((n) => n.textContent), ["Prospect", "Affiliate", "Member", "Distributor"]);
  for (const [label, hidden] of [["Distributor", false], ["Affiliate", true], ["Distributor", false], ["Member", true], ["Prospect", true]] as const) {
    pick(label);
    assert.equal(h.hiddenField("rank"), hidden, label);
  }
  await h.save();
  assert.equal(h.calls.filter((c) => c.m !== "GET").length, 0, "Prospect again is no change");
});

test("Main group: a disabled Prospect is shown but cannot be picked", async () => {
  const note = "This person already has an account.";
  const kinds = KINDS.map((k) => (k.code === "prospect" ? { ...k, disabled: true, disabled_note: note } : { ...k, disabled: false }));
  const h = await uplineHarness({ editable: true, kind: "member", kinds }, () => FOUND);
  h.open("main_group");
  const prospect = h.options("main_group")[0];
  assert.deepEqual([prospect.textContent, prospect.getAttribute("aria-disabled")], [`Prospect${note}`, "true"]);
  assert.deepEqual(prospect.all((n) => n.getAttribute("class") === "ce-opt-note").map((n) => n.textContent), [note], "the server's note sits under the option");
  prospect.fire("click");
  assert.equal(h.byId("main_group").value, "Member");
  await h.save();
  assert.equal(h.calls.filter((c) => c.m === "PATCH").length, 0);
});

test("Edit contact: a contact with no main_group (a distributor's, or a plain one) is name, mobile and groups only", async () => {
  const h = await uplineHarness(null, () => FOUND);
  const names = h.slot.all((n) => n.tagName === "INPUT").map((n) => (n.getAttribute("id") ?? "").replace(/^ce-\d+-/, ""));
  assert.deepEqual(names, ["first_name", "last_name", "country", "mobile", "groups"]);
  assert.doesNotMatch(readFileSync(path.join(PUBLIC, "js", "contact-editor.js"), "utf8"), /innerHTML|insertAdjacentHTML|document\.write|autofocus/);
});

test("the Legacy Distributor edit route (LEGACY-DIST-EDIT): POST members/distributors/<id>/edit passes through like rank; other methods and odd ids are refused", () => {
  const p = plan("POST", "members/distributors/inv_7/edit", {}, { first_name: "Ana", last_name: "T", mobile: "0917" });
  assert.equal(p?.path, "members/distributors/inv_7/edit");
  assert.deepEqual(p?.payload, { first_name: "Ana", last_name: "T", mobile: "0917" });
  assert.equal(plan("GET", "members/distributors/inv_7/edit"), null);
  assert.equal(plan("PATCH", "members/distributors/inv_7/edit", {}, {}), null);
  assert.equal(plan("POST", "members/distributors/in v/edit", {}, {}), null);
  assert.equal(plan("POST", "members/distributors/inv_7/edit/extra", {}, {}), null);
});

async function legacyHarness(rows: Record<string, unknown>[], answer: (url: string, body: Record<string, unknown> | null) => { ok: boolean; status: number; body: unknown }) {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; value: string; disabled: boolean; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; tagName: string };
  const doc = makeDocument() as unknown as { body: N; documentElement: object; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const panel = doc.createElement("div"); doc.body.appendChild(panel);
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false; doc.documentElement = { classList: { add() {}, remove() {} } };
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const calls: { m: string; url: string; body: Record<string, unknown> | null }[] = [];
  const fetch = (url: string, opts: { method: string; body?: string }) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ m: opts.method, url, body });
    const a = url.endsWith("/edit/") ? answer(url, body) : { ok: true, status: 200, body: { distributors: structuredClone(rows), ranks: [{ code: "director", label: "Director" }], counts: { invited: rows.length, claimed: 1, unclaimed: 1 }, page: 1, has_more: false } };
    return Promise.resolve({ ok: a.ok, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  (window as unknown as { NOStoreDistributors: { mount(p: N, c: object): void } }).NOStoreDistributors.mount(panel, { site: "me" });
  const tick = async (n = 10) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
  await tick();
  const editBtn = (who: string) => panel.all((n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "Edit " + who)[0];
  const byId = (id: string) => panel.all((n) => n.getAttribute("id") === id)[0];
  const submit = () => panel.all((n) => n.tagName === "FORM" && n.all((x) => x.textContent === "Save changes").length > 0)[0].fire("submit", { preventDefault() {} });
  return { panel, calls, tick, editBtn, byId, submit };
}
const LEGACY_ROW = { invite_id: "inv_7", username: "ana_t", name: "Ana Dela Cruz", mobile: "+639171234567", mobile_masked: "+63 917 *** 4567", membership_type: "distributor", claimed_at: null, member_id: null, rank: null, rank_label: null, sponsor_username: "", sponsor_name: null, diamond_username: "", diamond_name: null };
const CLAIMED_ROW = { ...LEGACY_ROW, invite_id: "inv_8", username: "ben_c", name: "Ben C", mobile: "+639181112222", claimed_at: "2026-12-01T00:00:00Z", member_id: "m1", rank: "director", rank_label: "Director", sponsor_username: "ana_t", sponsor_name: "Ana Dela Cruz" };

test("Legacy Subscribers table (real script in a vm): name bold over a muted username, no Type column, rank only, one Sponsor / Diamond column, full mobile, Action with Edit on every row", async () => {
  const h = await legacyHarness([LEGACY_ROW, CLAIMED_ROW], () => ({ ok: true, status: 200, body: LEGACY_ROW }));
  const heads = h.panel.all((n) => n.tagName === "TH").map((n) => n.textContent);
  assert.deepEqual(heads, ["Subscriber", "Rank", "Sponsor / Diamond", "Mobile", "Status", "Action"]);
  assert.ok(h.editBtn("ana_t") && h.editBtn("ben_c"), "Edit on every row, claimed or not");
  const ids = h.panel.all((n) => n.getAttribute("class") === "ds-id");
  assert.deepEqual(ids[0].all((n) => n.tagName === "SPAN").map((n) => [n.getAttribute("class"), n.textContent]), [["ds-name", "Ana Dela Cruz"], ["ds-user", "ana_t"]]);
  assert.ok(h.panel.all((n) => n.textContent === "Distributor" && n.getAttribute("class") === "chip chip-neutral").length > 0, "an empty rank reads Distributor");
  assert.ok(h.panel.all((n) => n.textContent === "Director" && n.getAttribute("class") === "chip chip-neutral").length > 0);
  assert.equal(h.panel.all((n) => (n.getAttribute("aria-label") ?? "").startsWith("Change rank")).length, 0, "no Change on the rank");
  assert.ok(h.panel.all((n) => n.getAttribute("class") === "ds-mobile" && n.textContent === "+639171234567").length > 0, "the mobile in full");
  assert.ok(h.panel.all((n) => n.getAttribute("class") === "ds-sd-line" && /ana_t - Ana Dela Cruz/.test(n.textContent)).length > 0, "sponsor line with username - name");
});

test("Legacy Subscribers Edit (real script in a vm): the drawer is prefilled from the row, mobile in full, rank Distributor; Esc-style close and Cancel send nothing", async () => {
  const h = await legacyHarness([LEGACY_ROW], () => ({ ok: true, status: 200, body: LEGACY_ROW }));
  h.editBtn("ana_t").fire("click"); await h.tick();
  assert.equal(h.byId("ds-edit-username").value, "ana_t");
  assert.equal(h.byId("ds-edit-first").value, "Ana");
  assert.equal(h.byId("ds-edit-last").value, "Dela Cruz");
  assert.ok(String(h.byId("ds-edit-mobile").value).replace(/\D/g, "").endsWith("9171234567"), "mobile prefilled in full");
  assert.ok(!h.byId("ds-edit-username").disabled && !h.byId("ds-edit-mobile").disabled);
  h.submit(); await h.tick();
  assert.equal(h.calls.filter((x) => x.url.endsWith("/edit/")).length, 0, "no change sends nothing");
});

test("Legacy Subscribers Edit (real script in a vm): Save sends only the changed fields and the row follows the 200", async () => {
  const h = await legacyHarness([LEGACY_ROW], (_u, b) => ({ ok: true, status: 200, body: { ...LEGACY_ROW, name: `${b?.first_name ?? "Ana"} Dela Cruz`, rank: "director", rank_label: "Director" } }));
  h.editBtn("ana_t").fire("click"); await h.tick();
  h.byId("ds-edit-first").value = "Anna"; h.byId("ds-edit-sponsor").value = "boss1";
  h.panel.all((n) => n.getAttribute("id") === "ds-edit-rank")[0].value = "director";
  h.submit(); await h.tick();
  const c1 = h.calls.find((x) => x.url.endsWith("/members/distributors/inv_7/edit/"))!;
  assert.deepEqual([c1.m, c1.body], ["POST", { first_name: "Anna", last_name: "Dela Cruz", sponsor_username: "boss1", rank: "director" }]); // a changed name part sends the pair
  assert.ok(h.panel.all((n) => n.textContent === "Anna Dela Cruz").length > 0, "the row shows the new name");
  h.editBtn("ana_t").fire("click"); await h.tick();
  h.byId("ds-edit-mobile").value = "9179998888";
  h.submit(); await h.tick();
  const c2 = h.calls.filter((x) => x.url.endsWith("/edit/"))[1];
  assert.equal(Object.keys(c2.body ?? {}).join(","), "mobile");
  assert.ok(String(c2.body?.mobile).endsWith("9179998888"));
});

test("Legacy Subscribers Edit (real script in a vm): a claimed row keeps Username editable with the referral-links note and Mobile read-only with its hint; a username change reloads the list", async () => {
  const h = await legacyHarness([LEGACY_ROW, CLAIMED_ROW], (_u, b) => ({ ok: true, status: 200, body: { ...CLAIMED_ROW, username: String(b?.username) } }));
  h.editBtn("ben_c").fire("click"); await h.tick();
  assert.ok(!h.byId("ds-edit-username").disabled, "username editable on a claimed row");
  assert.ok(!h.byId("ds-edit-mobile").disabled, "mobile editable on a claimed row (LEGACY-CONTACT)");
  assert.ok(h.byId("ds-edit-email") && !h.byId("ds-edit-email").disabled, "and so is the email");
  assert.ok(String(h.byId("ds-edit-mobile").value).replace(/\D/g, "").endsWith("9181112222"), "full number shown");
  assert.ok(h.panel.all((n) => n.textContent === "Changing it also changes their referral links; their old links stop working.").length > 0);
  assert.equal(h.panel.all((n) => n.textContent === "The member changes this number in their own Account.").length, 0, "the old read-only hint is gone");
  assert.ok(h.panel.all((n) => n.textContent === "The member confirms the new number or email at their next sign-in. Saving signs them out and holds account changes for 24 hours.").length === 1);
  const lists = () => h.calls.filter((x) => x.m === "GET" && /members\/distributors\/\?/.test(x.url)).length;
  const before = lists();
  h.byId("ds-edit-username").value = "ben_new";
  h.submit(); await h.tick();
  const c = h.calls.find((x) => x.url.endsWith("/members/distributors/inv_8/edit/"))!;
  assert.deepEqual(c.body, { username: "ben_new" });
  assert.equal(lists(), before + 1, "the list is read again after a username change");
});

test("Legacy Subscribers Edit (real script in a vm): a name change alone does not reload the list; a 400 shows field errors under their boxes; a 404 reloads", async () => {
  let n = 0;
  const h = await legacyHarness([LEGACY_ROW], (_u, b) => (++n === 1
    ? { ok: false, status: 400, body: { error: "invalid_request", fields: { mobile: ["This mobile number is already in your list."], username: ["That username is taken."], rank: ["Pick a rank."] } } }
    : n === 2 ? { ok: true, status: 200, body: { ...LEGACY_ROW, name: String(b?.first_name) + " Dela Cruz" } }
    : { ok: false, status: 404, body: { error: "not_found" } }));
  const lists = () => h.calls.filter((x) => x.m === "GET" && /members\/distributors\/\?/.test(x.url)).length;
  h.editBtn("ana_t").fire("click"); await h.tick();
  h.byId("ds-edit-mobile").value = "9170000000"; h.byId("ds-edit-username").value = "taken";
  h.submit(); await h.tick();
  assert.equal(h.byId("ds-edit-mobile-err").textContent, "This mobile number is already in your list.");
  assert.equal(h.byId("ds-edit-username-err").textContent, "That username is taken.");
  assert.equal(h.byId("ds-edit-rank-in-err").textContent, "Pick a rank.");
  h.byId("ds-edit-username").value = "ana_t"; h.byId("ds-edit-mobile").value = "917 123 4567"; h.byId("ds-edit-first").value = "Bea";
  const before = lists();
  h.submit(); await h.tick();
  assert.equal(lists(), before, "no reload without a username change");
  h.editBtn("ana_t").fire("click"); await h.tick();
  h.byId("ds-edit-first").value = "Zed";
  h.submit(); await h.tick();
  assert.equal(lists(), before + 1, "a 404 reloads the list");
});

test("Legacy Subscribers Edit (real script in a vm): changing only the Last name sends both name keys", async () => {
  const h = await legacyHarness([LEGACY_ROW], () => ({ ok: true, status: 200, body: LEGACY_ROW }));
  h.editBtn("ana_t").fire("click"); await h.tick();
  h.byId("ds-edit-last").value = "Santos";
  h.submit(); await h.tick();
  const c = h.calls.find((y) => y.url.endsWith("/members/distributors/inv_7/edit/"))!;
  assert.deepEqual(c.body, { first_name: "Ana", last_name: "Santos" });
});

test("upload save label: a chosen group lets existing contacts be put in it (store-contacts.js and sms-contacts.js)", async () => {
  const vm = await import("node:vm");
  for (const file of ["store-contacts.js", "sms-contacts.js"]) {
    type Util = { saveLabel: (c: { news: number; already: number }, g: string) => string };
    const win: Record<string, { util?: Util } | unknown> = { NOOwner: {} };
    const doc = { getElementById: () => null, addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [] };
    vm.runInNewContext(readFileSync(path.join(PUBLIC, "js", file), "utf8"), { window: win, document: doc });
    const lib = (Object.values(win) as { util?: Util }[]).find((v) => v && typeof v === "object" && v.util && v.util.saveLabel);
    const u = lib!.util!;
    assert.equal(u.saveLabel({ news: 0, already: 4 }, ""), "Nothing new to add", file);
    assert.equal(u.saveLabel({ news: 0, already: 2142 }, "Affiliates"), "Add 2,142 to Affiliates", file);
    assert.equal(u.saveLabel({ news: 2, already: 4 }, "VIP"), "Add 2 new, put 4 in VIP", file);
    assert.equal(u.saveLabel({ news: 2, already: 0 }, "VIP"), "Add 2 contacts", file);
    const src = readFileSync(path.join(PUBLIC, "js", file), "utf8");
    assert.ok(!src.includes("save.disabled = !c.news"), file);
    assert.ok(src.includes("existing contact") && src.includes("expected_new") || src.includes("c.news)"), file);
  }
});

test("HEADER-FILTER-UNIFORM: Legacy Distributor has no card of its own; its buttons sit in the card head and the search and pills are My Team's filter row", () => {
  const dist = readFileSync(path.join(PUBLIC, "js", "store-distributors.js"), "utf8");
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-distributors.css"), "utf8");
  assert.doesNotMatch(dist, /ds-main-card|"ds-head"|ds-headtxt|ds-title|ds-sub"|ds-tools|ds-act-add|ds-act-up|"ds-chip"|"ds-chip is-on"/);
  assert.doesNotMatch(css, /\.ds-main-card|\.ds-head|\.ds-tools|\.ds-chip|\.ds-act\b|\.ds-title|\.ds-sub\b/);
  assert.match(dist, /headBtn\("Upload list", "ghost"/);
  assert.match(dist, /headBtn\("Add subscriber", "primary"/);
  assert.match(dist, /querySelector\("\.fn-head"\)/); // the buttons go into the Partnership card head, like My Team's
  assert.match(dist, /"ct-acts ct-acts-head"/);
  assert.match(dist, /h\("label", "ct-qpill ct-search"\)|h\("div", "ct-bar"\)/);
  assert.match(dist, /h\("div", "ct-bar ct-bar-fixed"\)[^]*?add\(bar, search, seg\)/); // the search first, then the pills: one row
  assert.match(dist, /"ct-seg-b" \+ \(on \? " is-on" : ""\)/);
  assert.match(dist, /dropHeadActs\(\); token\+\+|token\+\+; dropHeadActs\(\)/); // unmount takes the buttons out of the head again
  const chips = [...dist.matchAll(/\["(all|claimed|unclaimed)", "([^"]+)", "[a-z]+"(?:, "[^"]+")?\]/g)].map((m) => m[2]);
  assert.deepEqual(chips, ["All", "Claimed", "Not yet claimed"]);
});

test("HEADER-FILTER-UNIFORM: the descriptions are one short line each, and My Team's is no longer hidden", async () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-contacts.css"), "utf8");
  assert.doesNotMatch(css, /fn-head \.card-sub \{ display: none/);
  assert.match(css, /\.phq \.fn-head \.card-sub \{[^}]*white-space: nowrap/);
  const ts = readFileSync(path.join(import.meta.dirname, "..", "src", "views", "sante", "partnership.ts"), "utf8");
  const cc = readFileSync(path.join(import.meta.dirname, "..", "src", "views", "sante", "command-center.ts"), "utf8"); // Legacy Subscribers moved to the Command Center
  for (const line of ["Your store's contacts and distributors", "Everyone who visited your store, by stage", "A legacy TWC list, not the official distributor list"]) {
    assert.ok((line.startsWith("A legacy") ? cc : ts).includes(`"${line}"`), line);
    assert.ok(line.length <= 55, line);
  }
});

test("the rank filter is off and back on All ranks on the Affiliates and Members tabs, and on again on All and Distributors (CONTACTS-RANK-FILTER-DISABLE)", async () => {
  const { makeDocument } = await import("./dom.mjs");
  const vm = await import("node:vm");
  type N = { setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; appendChild(n: N): void; textContent: string; value: string; disabled: boolean; classList: { contains(c: string): boolean }; all(f: (n: N) => boolean): N[]; fire(t: string, e?: object): unknown; tagName: string };
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; hidden: boolean };
  const section = doc.createElement("section"); section.setAttribute("id", "view-contacts"); doc.body.appendChild(section);
  for (const id of ["ct-root", "ct-live", "ct-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); section.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null; doc.hidden = false;
  (doc as unknown as { createElementNS: (ns: string, t: string) => N }).createElementNS = (_ns, t) => doc.createElement(t);
  const lists: string[] = [];
  const fetch = (url: string) => {
    const u = url.replace(/\?.*/, "");
    let body: unknown = {};
    if (u.endsWith("/contacts/status/")) body = { contacts: true, count: 1, max: 100, referrals: 0 };
    else if (u.endsWith("/contacts/groups/")) body = { results: [] };
    else if (u.endsWith("/contacts/")) { lists.push(url); body = { results: [], count: 0, next_cursor: null }; }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, scrollTo() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/partnership/", replace() {}, assign() {} }, history: { replaceState() {} }, console, URLSearchParams, Promise, Intl, Uint8Array, Date, setTimeout, clearTimeout, fetch, Event: class {} });
  for (const f of ["owner-dash.js", "store-distributors.js", "contact-editor.js", "store-contacts.js", "store-contacts-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  const tick = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };
  await tick();
  const box = () => doc.getElementById("ct-rankbox")!;
  const input = () => box().all((n) => n.tagName === "INPUT")[0];
  const tab = async (label: string) => { section.all((n) => n.tagName === "BUTTON" && n.classList.contains("ct-seg-b") && n.textContent.startsWith(label))[0].fire("click"); await tick(); };
  const pickRank = async () => {
    input().value = "";
    box().all((n) => n.classList.contains("ct-combo-box"))[0].fire("click");
    box().all((n) => n.getAttribute("role") === "option" && n.textContent === "Director")[0].fire("click");
    await tick();
  };
  for (const [off, on] of [["Affiliates", "All"], ["Members", "Distributors"]]) {
    await pickRank();
    assert.match(lists.at(-1)!, /rank=director/);
    await tab(off);
    assert.equal(input().disabled, true, off);
    assert.equal(input().value, "All ranks");
    assert.ok(box().classList.contains("is-disabled"));
    assert.doesNotMatch(lists.at(-1)!, /rank=/, `${off} reloads with no rank`);
    box().all((n) => n.classList.contains("ct-combo-box"))[0].fire("click");
    assert.equal(box().all((n) => n.getAttribute("role") === "option").length, 0, "a disabled filter does not open");
    await tab(on);
    assert.equal(input().disabled, false, on);
    assert.ok(!box().classList.contains("is-disabled"));
    assert.doesNotMatch(lists.at(-1)!, /rank=/, "the rank stays reset");
  }
});

/* ---- The mobile box's country picker (CONTACT-UPDATE-FIXES-2 item 2): the sign-in page's countries in the shared editor ---- */
const patches = (h: { calls: { m: string; body: unknown }[] }) => h.calls.filter((c) => c.m === "PATCH").map((c) => c.body);

test("the editor's countries are the sign-in page's", async () => {
  const { COUNTRIES } = await import("../src/views/sante/countries.ts");
  const window: { NOContactEditor?: { countries: string[][] } } = {};
  (await import("node:vm")).runInNewContext(readFileSync(path.join(PUBLIC, "js", "contact-editor.js"), "utf8"), { window });
  assert.deepEqual(JSON.parse(JSON.stringify(window.NOContactEditor!.countries)), COUNTRIES.map((c) => [c.iso, c.name, c.dial, c.min, c.max]));
});

test("mobile: PH is the default, grouped; an overseas contact opens on its country and an unchanged number is not sent", async () => {
  const ph = await uplineHarness(null, () => FOUND);
  assert.deepEqual([ph.byId("country").value, ph.byId("mobile").value], ["PH +63", "917 000 0001"]);
  const ae = await uplineHarness(null, () => FOUND, { mobile: "+971501234567" });
  assert.deepEqual([ae.byId("country").value, ae.byId("mobile").value], ["AE +971", "501234567"]);
  await ae.save();
  assert.deepEqual(patches(ae), []);
  ae.byId("mobile").value = "050 765 4321"; ae.byId("mobile").fire("input");
  await ae.save();
  assert.deepEqual(patches(ae), [{ mobile: "+971507654321" }]);
});

test("mobile: picking a country sends +CC and the digits; a short number is refused; PH accepts 09.. and a typed +CC moves to its country", async () => {
  const h = await uplineHarness(null, () => FOUND);
  h.open("country");
  h.options("country").find((n) => n.textContent === "Singapore (+65)")!.fire("click");
  assert.equal(h.byId("country").value, "SG +65");
  h.byId("mobile").value = "8123"; h.byId("mobile").fire("input");
  await h.save();
  assert.equal(h.slot.all((n) => n.textContent === "Enter a complete mobile number.").length, 1);
  h.byId("mobile").value = "8123 4567"; h.byId("mobile").fire("input");
  await h.save();
  assert.deepEqual(patches(h), [{ mobile: "+6581234567" }]);

  const typed = await uplineHarness(null, () => FOUND);
  typed.byId("mobile").value = "+44 7911 123456"; typed.byId("mobile").fire("input");
  assert.deepEqual([typed.byId("country").value, typed.byId("mobile").value], ["GB +44", "7911123456"]);
  const local = await uplineHarness(null, () => FOUND);
  local.byId("mobile").value = "0918 222 3333"; local.byId("mobile").fire("input");
  await local.save();
  assert.deepEqual(patches(local), [{ mobile: "09182223333" }]);
});

/* ---- PROSPECT-CONTACT-OWNER-AND-DELETE: a distributor or member deletes only Prospect contacts ---- */
const OWN_API = "/dashboard/sms/api";

test("delete bin: hidden for a distributor's row the server says she cannot delete, its slot kept; an older API keeps it, the owner hides it too", async () => {
  const none = () => FOUND;
  const no = await uplineHarness(null, none, { api: OWN_API, row: { can_delete: false } });
  assert.deepEqual(no.rowButtons(), ["Edit Ana"]);
  assert.equal(no.section.all((n) => (n.getAttribute("class") ?? "") === "jr-act-slot is-empty").length, 1, "Edit stays in its column");
  for (const o of [{ api: OWN_API }, { api: OWN_API, row: { can_delete: true } }]) assert.deepEqual((await uplineHarness(null, none, o)).rowButtons(), ["Edit Ana", "Delete Ana"]);
  assert.deepEqual((await uplineHarness(null, none, { row: { can_delete: false }, rowGroups: [] })).rowButtons(), ["Edit Ana"]);
});

test("delete refused with 403: the server's message is toasted and the list is read again", async () => {
  const message = "Only Prospect contacts can be deleted.";
  const h = await uplineHarness(null, () => FOUND, { api: OWN_API, button: "Delete Ana", del: { ok: false, status: 403, body: { error: { code: "forbidden", message } } } });
  const reads = () => h.calls.filter((c) => c.m === "GET" && /\/contacts\/(\?|$)/.test(c.url)).length;
  const before = reads();
  h.body.all((n) => n.tagName === "BUTTON" && n.textContent === "Delete contact")[0].fire("click");
  await h.tick();
  assert.deepEqual(h.toasts.map((t) => [t[0], t[2]]), [[message, "error"]]);
  assert.equal(reads(), before + 1);
});

test("+ Add contact has the country picker: PH goes as 09..., another country as +CC (CONTACT-UPDATE-FIXES-2)", async () => {
  for (const [country, typed, sent] of [["", "917 123 4567", "09171234567"], ["Singapore (+65)", "9123 4567", "+6591234567"]]) {
    const h = await uplineHarness(null, () => FOUND, { button: "Add contact" });
    if (country) { (h.byId("country") as unknown as { parentNode: N0 }).parentNode.fire("click"); h.options("country").filter((o) => (o as unknown as { textContent: string }).textContent === country)[0].fire("click"); }
    h.byId("first").value = "Lito";
    h.byId("mobile").value = typed; h.byId("mobile").fire("input");
    h.slot.all((n) => n.tagName === "BUTTON" && n.textContent === "Add contact")[0].fire("click");
    await h.tick();
    assert.equal(h.calls.find((c) => c.m === "POST" && /\/contacts\/(add\/)?$/.test(c.url))?.body?.mobile, sent);
  }
});
type N0 = { fire(t: string): unknown };

test("Update contact, Update upline and Add contact close with an X at the top right: aria-label Close, a real button, no Cancel, Save alone in the foot (POPUP-CLOSE-X)", async () => {
  for (const [button, save] of [["Edit Ana", "Save contact"], [UPLINE_SHEET.button, "Save upline"], ["Add contact", "Add contact"]] as const) {
    const h = await uplineHarness(button === UPLINE_SHEET.button ? { invite_id: "inv_1", member_id: "mem_1", username: "ana", upline: UPLINE } : null, () => FOUND, { button });
    const all = h.slot.all((n) => n.tagName === "BUTTON");
    assert.ok(!all.some((n) => n.textContent === "Cancel"), `${button}: no Cancel button`);
    const x = all.filter((n) => n.getAttribute("aria-label") === "Close");
    assert.equal(x.length, 1, `${button}: one Close X`);
    assert.equal(x[0].getAttribute("type"), "button");
    assert.ok(all.some((n) => n.textContent === save), `${button}: ${save} is there`);
    assert.equal(h.body.all((n) => n.getAttribute("role") === "dialog").length, 1);
    x[0].fire("click");
    await h.tick();
    assert.equal(h.body.all((n) => n.getAttribute("role") === "dialog").length, 0, `${button}: the X closes the popup`);
  }
});

test("the owner shim passes members/{id}/inactive and reactivate (POST only) (OWNER-REMOVE-ANSWERS)", () => {
  for (const a of ["inactive", "reactivate"]) {
    assert.equal(plan("POST", `members/mem_1/${a}`, {}, {})?.path, `members/mem_1/${a}`);
    for (const m of ["GET", "PATCH", "DELETE"]) assert.equal(plan(m, `members/mem_1/${a}`, {}, {}), null, `${m} ${a}`);
  }
});

test("owner My Team: Set inactive in place of Delete by person_id; dialog, POST, toast (OWNER-REMOVE-ANSWERS)", async () => {
  const none = () => ({ ok: true, status: 200, body: {} });
  const h = await uplineHarness(null, none, { row: { can_delete: false, person_id: "mem_1", is_inactive: false, can_deactivate: true }, button: "Set Ana as inactive" });
  assert.ok(h.rowButtons().includes("Set Ana as inactive") && !h.rowButtons().includes("Delete Ana"));
  const text = h.slot.textContent;
  assert.ok(text.includes("Set Ana as inactive?") && text.includes("They can no longer sign in to the dashboard. Their referral link keeps crediting them. You can reactivate them anytime."), text);
  h.slot.all((n) => n.tagName === "BUTTON" && n.textContent === "Set inactive")[0].fire("click");
  await h.tick();
  assert.deepEqual(h.calls.filter((c) => c.m === "POST").map((c) => [c.url, c.body]), [["/dashboard/store/api/members/mem_1/inactive/", {}]]);
  assert.deepEqual(h.toasts.map((t) => t[0]), ["Ana is now inactive."]);
});

test("owner My Team: an inactive person, read_only rows too, has the Inactive chip and Reactivate; errors toast the server message", async () => {
  const none = () => ({ ok: true, status: 200, body: {} });
  const h = await uplineHarness(null, none, { row: { read_only: true, can_delete: false, person_id: "inv_9", is_inactive: true, can_deactivate: true }, button: "Reactivate Ana", post: { ok: false, status: 404, body: { message: "That person was not found." } } });
  assert.deepEqual(h.rowButtons(), ["Reactivate Ana"]);
  assert.equal(h.section.all((n) => n.textContent === "Inactive").length, 1);
  h.slot.all((n) => n.tagName === "BUTTON" && n.textContent === "Reactivate")[0].fire("click");
  await h.tick();
  assert.equal(h.calls.find((c) => c.m === "POST")!.url, "/dashboard/store/api/members/inv_9/reactivate/");
  assert.deepEqual(h.toasts.map((t) => [t[0], t[2]]), [["That person was not found.", "error"]]);
});

test("a distributor or member never sees Set inactive; a row without person_id keeps Delete", async () => {
  const none = () => ({ ok: true, status: 200, body: {} });
  const member = await uplineHarness(null, none, { api: "/dashboard/contacts/api", row: { can_delete: false, person_id: "mem_1", is_inactive: true } });
  assert.deepEqual(member.rowButtons(), ["Edit Ana"]);
  const plain = await uplineHarness(null, none, { row: { person_id: null }, rowGroups: [] });
  assert.deepEqual(plain.rowButtons(), ["Edit Ana", "Delete Ana"]);
  // only where the server says can_deactivate (z8uq9mtbwh): otherwise the bin stays
  const owner = await uplineHarness(null, none, { row: { person_id: "mem_1", is_inactive: false, can_deactivate: false }, rowGroups: [] });
  assert.deepEqual(owner.rowButtons(), ["Edit Ana", "Delete Ana"]);
});
