/* The Command Center, /dashboard/command-center/ (ClickUp z8uq9m92fv, step 2a; Coach Ed, 2026-12-15): the store owner's own main menu. The page and its 404 for anyone who is
   not the verified owner, the nav item for the owner only, the six items in Coach Ed's order, Legacy Subscribers moved in from the Partnership menu (same allowed account only),
   and the five placeholders. The Django answers are faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { commandCenterPage } from "../src/lib/owner-flow.ts";
import { CC_MODULES, COMMAND_CENTER_ITEMS, COMING_SOON, ccModuleAssets, commandCenterContent, commandCenterDefault, commandCenterItems } from "../src/views/sante/command-center.ts";
import { COMMAND_CENTER_PATH, SECTIONS, bottomItems, menuSections } from "../src/views/sante/member.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const root = path.join(import.meta.dirname, "..");

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: string[] = [];
  const fetchImpl = (url: string) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push(route);
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
const dashOf = (f: ReturnType<typeof fake>): Dash => ({
  site: SITE, now: new Date("2026-12-15T00:00:00Z"), appUrl: "",
  call: { request: new Request("http://www.santetest.com/dashboard/command-center/"), host: "demo.negosyotest.com", visitor_ip: "", member_token: TOKEN, binding: "", env },
  calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
});
const me = (caps: Record<string, unknown>): Reply => ({ status: 200, body: { member: { id: "m1", full_name: "Ed Geronilla", email: "e@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: { sms_marketing: false, ...caps } } } });
const OK: Reply = { status: 200, body: { ok: true } };
const NOPACK: Reply = { status: 200, body: { pack: null, registration: null } };
const NOT_FOUND: Reply = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
const owner = (legacy: boolean) => ({ "member/me": [me({ store_owner: true, legacy_distributor: legacy })], "member/owner/ping": [OK], "member/pack": [NOPACK] });
const SOON = 5 - Object.values(CC_MODULES).filter(Boolean).length; // the placeholders left: these tests hold whichever slots later steps fill
const EMPTY_KEYS = Object.entries(CC_MODULES).filter(([, m]) => !m).map(([k]) => k);
const LABELS = ["Overview", "Orders", "Academy", "Media Library", "Product Information", "Legacy Subscribers", "Store Settings"];
const tabLabels = (h: string) => [...h.matchAll(/data-phq-tab="[a-z-]+">[^]*?<span class="sec-lbl">([^<]+)<\/span>/g)].map((m) => m[1]);

test("a non-owner (a plain member, an older answer with no capabilities, a dead owner ping) gets the neutral 404 and nothing is drawn", async () => {
  for (const replies of [{ "member/me": [me({ store_owner: false })] }, { "member/me": [me({ legacy_distributor: true })] }, { "member/me": [me({ store_owner: true })], "member/owner/ping": [NOT_FOUND], "member/pack": [NOPACK] }, { "member/me": [me({ store_owner: true })], "member/owner/ping": [{ status: 200, body: { ok: false } }], "member/pack": [NOPACK] }] as Record<string, Reply[]>[]) {
    const res = await commandCenterPage(dashOf(fake(replies)));
    assert.equal(res.status, 404);
    assert.doesNotMatch(await res.text(), /Command Center|phq-sec|store-distributors/);
  }
  const plain = fake({ "member/me": [me({ store_owner: false })] });
  await commandCenterPage(dashOf(plain));
  assert.deepEqual(plain.calls, ["member/me"]); // no owner-side call for a non-owner
});

test("the owner sees the page: the items in order (Orders after Overview), the Command Center current in both bars, no inline script", async () => {
  const res = await commandCenterPage(dashOf(fake(owner(false))));
  assert.equal(res.status, 200);
  const h = await res.text();
  assert.match(h, /<title>Command Center \|/);
  assert.match(h, /data-md-page="command-center"/);
  assert.deepEqual(tabLabels(h.slice(h.indexOf('aria-label="Command Center sections"'), h.indexOf("phq-body"))), ["Overview", "Orders", "Academy", "Media Library", "Product Information", "Store Settings"]); // no Legacy for this account
  assert.match(h, /<a href="\/dashboard\/command-center\/" aria-current="page">Command Center<\/a>/);
  assert.match(h, /<a class="mbn-item is-active" href="\/dashboard\/command-center\/" aria-current="page">/);
  assert.doesNotMatch(h, /<a href="\/dashboard\/partnership\/" aria-current="page">/); // Partnership is not the current page
  assert.doesNotMatch(h, /<script>[^<]/);
  assert.doesNotMatch(h, /<select/);
  assert.match(h, /css\/pack-partnership\.css\?v=[0-9a-f]{8}/);
  assert.match(h, /js\/pack-partnership\.js\?v=[0-9a-f]{8}/);
});

test("the items and their order are fixed in one place: Overview, Orders, Academy, Media Library, Product Information, Legacy Subscribers, Store Settings", () => {
  assert.deepEqual(COMMAND_CENTER_ITEMS.map((i) => i.label), LABELS);
  assert.deepEqual(commandCenterItems(true).map((i) => i.label), LABELS);
  assert.deepEqual(commandCenterItems(false).map((i) => i.label), LABELS.filter((l) => l !== "Legacy Subscribers"));
  assert.equal(commandCenterDefault(true), "overview"); // Coach Ed, 2026-12-16: the Command Center opens on Overview, also for the Legacy account
  assert.equal(commandCenterDefault(false), "overview");
});

test("Legacy Subscribers is in the Command Center for the allowed account only: item, section, default, its script and sheet; the other five say coming soon", async () => {
  const on = await (await commandCenterPage(dashOf(fake(owner(true))))).text();
  assert.deepEqual(tabLabels(on.slice(on.indexOf('aria-label="Command Center sections"'), on.indexOf("phq-body"))), LABELS);
  assert.match(on, /data-phq-default="overview"/); // the bare URL and the menu link open Overview, never Legacy Subscribers
  assert.match(on, /class="sec-tab active" type="button" role="tab" aria-selected="true" data-phq-tab="overview"/);
  assert.doesNotMatch(on, /aria-selected="true" data-phq-tab="legacy"/);
  assert.match(on, /<div id="phq-sec-overview" class="phq-sec" data-phq-sec="overview"(?: data-cc-mount="\w+")?>/);
  assert.match(on, /<div id="phq-sec-legacy" class="phq-sec" data-phq-sec="legacy" hidden>[^]*?id="phq-legacy-panel"/); // still there for a #legacy deep link
  assert.match(on, /data-dist-sample="\/assets\/sante\/data\/distributors-sample\.csv\?v=[0-9a-f]{8}"/);
  assert.match(on, /pack-store-distributors\.css/);
  const at = (f: string) => on.indexOf(`/${f}?v=`);
  assert.ok(at("js/owner-dash.js") > -1 && at("js/owner-dash.js") < at("js/phone-box.js") && at("js/phone-box.js") < at("js/store-distributors.js") && at("js/store-distributors.js") < at("js/pack-partnership.js"));
  assert.equal((on.match(/data-phq="cc-soon">/g) ?? []).length, SOON);
  assert.equal((on.match(/data-phq-sec="[a-z-]+"(?: data-cc-mount="\w+")? hidden>/g) ?? []).length, 6); // only the default item's body is open
  const off = await (await commandCenterPage(dashOf(fake(owner(false))))).text();
  assert.match(off, /data-phq-default="overview"/);
  assert.match(off, /class="sec-tab active" type="button" role="tab" aria-selected="true" data-phq-tab="overview"/);
  assert.match(off, /<div id="phq-sec-overview" class="phq-sec" data-phq-sec="overview"(?: data-cc-mount="\w+")?>/);
  assert.doesNotMatch(off, /Legacy Subscribers|data-phq-tab="legacy"|phq-sec-legacy|store-distributors\.js|pack-store-distributors\.css|data-dist-sample|distributors-sample/);
  assert.equal((off.match(/data-phq="cc-soon">/g) ?? []).length, SOON);
  if (SOON > 0) assert.ok(off.includes(`>${COMING_SOON}<`));
});

test("every item is a placeholder except Legacy Subscribers; no fake data, no form, no input", () => {
  const h = commandCenterContent(true).value;
  for (const key of EMPTY_KEYS) assert.match(h, new RegExp(`id="phq-sec-${key}"[^]*?data-phq="cc-soon">Coming soon in your Command Center\\.<`), key);
  assert.doesNotMatch(h, /<input|<form|<table|₱/);
});

test("the nav item: the owner's bars have it last, nobody else's do, and it is not in the static section list", () => {
  assert.equal(COMMAND_CENTER_PATH, "/dashboard/command-center/");
  assert.equal(menuSections(true).at(-1)?.path, COMMAND_CENTER_PATH);
  assert.equal(bottomItems(true).at(-1)?.path, COMMAND_CENTER_PATH);
  for (const affiliate of [false, true]) {
    assert.ok(!menuSections(false, affiliate).some((s) => s.key === "command-center"));
    assert.ok(!bottomItems(false, affiliate).some((s) => s.key === "command-center"));
  }
  assert.equal(SECTIONS.some((s) => s.key === "command-center"), false);
});

test("drift: the route exists and serves only GET through the owner gate; the menu code and its sections agree", () => {
  const route = path.join(root, "src", "app", "dashboard", "command-center", "route.ts");
  assert.ok(existsSync(route));
  const src = readFileSync(route, "utf8");
  assert.match(src, /commandCenterPage/);
  assert.match(src, /export \{ neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS \}/);
  const h = commandCenterContent(true).value;
  const tabs = [...h.matchAll(/data-phq-tab="([a-z-]+)"/g)].map((m) => m[1]);
  const secs = [...h.matchAll(/data-phq-sec="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, secs);
  assert.deepEqual(tabs, COMMAND_CENTER_ITEMS.map((i) => i.key));
  const js = readFileSync(path.join(root, "public", "assets", "sante", "js", "pack-partnership.js"), "utf8");
  assert.match(js, /legacy\(name === "legacy"\)/);
  assert.match(js, /orders\(name === "orders"\)/);
  assert.match(js, /m\.show\(\)/);
  assert.match(js, /m\.hide\(\)/); // the key the script mounts the Legacy screen on is the one drawn here
});

test("module slots: every non-legacy item has one (unregistered for now); a registered fake module draws its panel and data-cc-mount, the rest keep Coming soon", () => {
  assert.deepEqual(Object.keys(CC_MODULES), ["overview", "training", "media", "product-information", "store-settings"]);
  assert.ok(Object.values(CC_MODULES).every((m) => m === undefined || typeof m.global === "string"));
  const none = commandCenterContent(false, {}).value;
  assert.doesNotMatch(none, /data-cc-mount/);
  const fake = { global: "NOFakeModule", scripts: ["js/fake-a.js", "js/fake-b.js"], styles: ["css/fake.css"] };
  const h = commandCenterContent(false, { training: fake }).value;
  assert.match(h, /<div id="phq-sec-training" class="phq-sec" data-phq-sec="training" data-cc-mount="NOFakeModule" hidden>[^]*?<div id="phq-training-panel"><\/div>/);
  assert.match(h, /id="phq-sec-training"[^]*?class="card-title">Academy</); // the same card head as Legacy: the item's own label
  assert.equal((h.match(/data-cc-mount=/g) ?? []).length, 1);
  assert.equal((h.match(/data-phq="cc-soon">/g) ?? []).length, 4); // the other four still say coming soon
  assert.doesNotMatch(h.slice(h.indexOf('id="phq-sec-training"'), h.indexOf('id="phq-sec-media"')), /cc-soon/);
  assert.deepEqual(ccModuleAssets({ training: fake, media: { global: "G", scripts: ["js/fake-b.js", "js/fake-c.js"], styles: ["css/fake.css"] } }), { scripts: ["js/fake-a.js", "js/fake-b.js", "js/fake-c.js"], styles: ["css/fake.css"] }); // each once
  assert.deepEqual(ccModuleAssets({}), { scripts: [], styles: [] });
});

test("the page adds every registered module's scripts and sheets once, the owner shim first; pack-partnership.js mounts and unmounts a data-cc-mount section in try/catch and keeps Legacy as it was", () => {
  const flow = readFileSync(path.join(root, "src", "lib", "owner-flow.ts"), "utf8");
  assert.match(flow, /uniq\(\["js\/owner-dash\.js", "js\/phone-box\.js", \.\.\.ORDERS_SCRIPTS, \.\.\.\(legacy \? LEGACY_SCRIPTS : \[\]\), \.\.\.mods\.scripts, PARTNERSHIP_SCRIPT\]\)/);
  assert.match(flow, /\.\.\.mods\.styles\]\)/);
  assert.match(flow, /ORDERS_SCRIPTS = OWNER_SCRIPTS\.filter\(\(s\) => s !== "js\/store-boot\.js"\)/); // the Orders screen starts when its item opens, not at load
  const js = readFileSync(path.join(root, "public", "assets", "sante", "js", "pack-partnership.js"), "utf8");
  assert.match(js, /root\.querySelectorAll\("\[data-cc-mount\]"\)/);
  assert.match(js, /try \{ m\.mount\(panel, \{ D: window\.NOOwner \}\); \} catch \(e\) \{ mounted\[key\] = false; \}/);
  assert.match(js, /try \{ if \(typeof m\.unmount === "function"\) m\.unmount\(\); \} catch/);
  assert.match(js, /ccMount\(name\);/);
  assert.match(js, /m\.mount\(panel, \{ D: window\.NOOwner \}\)/);
  assert.match(js, /legacy\(name === "legacy"\)/);
  assert.match(js, /orders\(name === "orders"\)/);
  assert.match(js, /m\.show\(\)/);
  assert.match(js, /m\.hide\(\)/);
});

test("the owner's five-item phone bar: every label on one line (nowrap, 12px, zero padding), columns weighted by label length with at least 44px each, tap height kept; the four-item bar is unchanged", () => {
  const css = readFileSync(path.join(root, "public", "assets", "sante", "css", "pack-member-bar.css"), "utf8");
  const cols = /\.mbn\.mbn-five \.mbn-list \{[^}]*grid-template-columns: ([^;]+);/.exec(css)?.[1] ?? "";
  const mins = [...cols.matchAll(/minmax\((\d+)px, ([\d.]+)fr\)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.equal(mins.length, 5); // one column per item
  assert.ok(mins.every(([min]) => min >= 44), "every column is at least 44px wide");
  for (const width of [320, 360, 375]) {
    // the grid's own algorithm: a column whose minimum is above its share keeps the minimum, the rest share what is left
    const col: number[] = mins.map(() => 0);
    let free = mins.map((_, i) => i), left = width;
    for (;;) {
      const fr = left / free.reduce((n, i) => n + mins[i][1], 0);
      const stuck = free.filter((i) => mins[i][0] > mins[i][1] * fr);
      if (!stuck.length) { free.forEach((i) => { col[i] = mins[i][1] * fr; }); break; }
      stuck.forEach((i) => { col[i] = mins[i][0]; left -= mins[i][0]; });
      free = free.filter((i) => !stuck.includes(i));
    }
    assert.ok(col.every((c, i) => c >= mins[i][0] - 0.01), `${width}px: every column keeps its minimum`);
    // widest label (Command Center, 14 characters, about 8.4em in Open Sans 600) at 12px with -0.2px spacing must fit its own, last column; Partnership (about 6.2em) the fourth
    const size = width <= 340 ? 11 : 12; // the 340px rule below
    assert.ok(8.4 * size - 14 * 0.2 <= col[4], `${width}px: Command Center fits one line`);
    assert.ok(6.2 * size - 11 * 0.2 <= col[3], `${width}px: Partnership fits one line`);
  }
  const label = /\.mbn\.mbn-five \.mbn-list \.mbn-label \{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.match(label, /font-size: 12px/);
  assert.match(label, /white-space: nowrap/);
  assert.match(css, /@media \(max-width: 340px\) \{ \.mbn\.mbn-five \.mbn-list \.mbn-label \{ font-size: 11px; \} \}/);
  assert.match(css, /\.mbn\.mbn-five \.mbn-list \.mbn-item \{ padding-left: 0; padding-right: 0;/);
  assert.doesNotMatch(css, /\.mbn-five[^{]*\{[^}]*(?:height|max-height): *(?:[1-3]?\d)px/); // no short tap target: the item keeps min-height from --mbn-h
  assert.match(css, /\.mbn-list:has\(> li:nth-child\(4\)\) \.mbn-label \{[^}]*white-space: normal/); // the four-item bar still wraps as before
  assert.doesNotMatch(css.slice(css.indexOf(".mbn.mbn-five .mbn-list {")), /^\s*\.mbn:not\(\.mbn-five\)/m);
});

test("H69-FIX-1: the Command Center opens on Overview (bare URL, menu link, unknown #hash), #legacy still deep-links, ?tab=legacy keeps its 308", () => {
  assert.equal(commandCenterDefault(true), "overview");
  assert.equal(commandCenterDefault(false), "overview");
  assert.equal(commandCenterDefault(), "overview");
  const menu = menuSections(true).at(-1);
  assert.equal(menu?.path, COMMAND_CENTER_PATH); // the menu link carries no #hash, so it lands on the default
  assert.ok(!/#/.test(menu?.path ?? ""));
  const h = commandCenterContent(true).value;
  assert.match(h, /data-phq-sec="legacy" hidden>/); // present for a #legacy link, closed until asked for
  const flow = readFileSync(path.join(root, "src", "lib", "partnership-flow.ts"), "utf8");
  assert.match(flow, /get\("tab"\) === "legacy"\) return redirect\(isStoreOwner\(s\.member\) && canLegacyDistributor\(s\.member\) \? `\$\{COMMAND_CENTER_PATH\}#legacy`/);
  const of = readFileSync(path.join(root, "src", "lib", "owner-flow.ts"), "utf8");
  assert.match(of, /get\("tab"\) === "legacy"\) return redirect\(`\$\{PARTNERSHIP_PATH\}\?tab=legacy`, 308\)/);
});

test("H69-FIX-1: the Legacy Subscribers search stretches and the All | Claimed | Not yet claimed pills sit at the right edge; a phone wraps with no overflow", () => {
  const css = readFileSync(path.join(root, "public", "assets", "sante", "css", "pack-store-distributors.css"), "utf8");
  const desk = css.slice(css.indexOf("@media (min-width: 901px)"));
  assert.match(desk, /\.phq \.ds-jr \.ct-bar-fixed \.ct-qpill \{ flex: 1 1 280px; \}/);
  assert.match(desk, /\.phq \.ds-jr \.ct-bar-fixed \.ct-seg \{[^}]*margin-left: auto;[^}]*\}/);
  assert.match(css, /\.phq \.ds-jr \.ct-bar-fixed \{ min-width: 0; max-width: 100%; \}/);
  const contacts = readFileSync(path.join(root, "public", "assets", "sante", "css", "pack-store-contacts.css"), "utf8");
  assert.match(contacts, /\.phq \.ct-bar \{ display: flex; flex-wrap: wrap;/); // the base row wraps; at 480px the search and the pills each take the full line
  assert.match(contacts, /\.phq \.ct-qpill \{ flex: 1 1 100%; \}/);
  assert.match(contacts, /\.sms-app \.jr-root \.ct-seg \{ flex: 1 1 100%; min-width: 0; \}/);
  assert.match(readFileSync(path.join(root, "public", "assets", "sante", "js", "store-distributors.js"), "utf8"), /h\("div", "ct-bar ct-bar-fixed"\)/); // the row this CSS targets
});

test("MENU-INSTANT H69-FIX-1: the loading bar is TWC Blue (the --blue token of twc.css, #1565c0), no longer the dark navy", () => {
  const bar = readFileSync(path.join(root, "public", "assets", "sante", "css", "pack-member-bar.css"), "utf8");
  const twc = readFileSync(path.join(root, "public", "assets", "sante", "css", "twc.css"), "utf8");
  assert.match(twc, /--blue:#1565c0;/);
  assert.match(bar, /:root \{ --nav-bar-color: var\(--blue, #1565c0\);/);
  assert.doesNotMatch(bar, /--nav-bar-color: #02124e/);
});
