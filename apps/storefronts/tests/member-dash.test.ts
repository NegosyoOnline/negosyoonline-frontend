import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { affiliatePage, homePage, purchasesPage, type Dash } from "../src/lib/dashboard-flow.ts";
import { trainingPage } from "../src/lib/training-flow.ts";
import { partnershipPage } from "../src/lib/partnership-flow.ts";
import { bellGet, bellRead, bellReadAll } from "../src/lib/bell-flow.ts";
import { initials, chrome, memberDocument, AVATAR_PATH } from "../src/views/sante/member.ts";
import { html } from "../src/lib/html.ts";
import { readFileSync } from "node:fs";
import { assetVersions } from "../src/lib/assets.ts";
import { SITE, FILLED } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);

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
function dashOf(f: ReturnType<typeof fake>, over: Partial<Dash> = {}, token = TOKEN): Dash {
  const request = new Request("http://www.santetest.com/dashboard/");
  return {
    site: SITE, now: new Date("2026-11-14T00:00:00Z"), appUrl: "",
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
    ...over,
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code = "x"): Reply => ({ status, body: { error: { code, message: "x" } } });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });
const FREE = ok({ pack: null, registration: null });
const LOCKED = ok({ pack: { order_number: "SP-1", payment_status: "rejected", payment_label: "Needs attention", method_label: "Bank transfer", price_centavos: 100, tone: "att", benefits_off: true, proofs: [],
  lock: { reason_label: "Amount does not match", other_text: "", resubmitted: false, accounts: [] } }, registration: null });
const BLOB = "https://abc123.public.blob.vercel-storage.com/member-notices/a.png";
const NOTICE = (over: Record<string, unknown> = {}) => ({ id: "n1", kind: "announcement", title: "Store <news>", body: "Open on Sunday.", image_url: null, starts_at: null, ends_at: null, ...over });

const home = async (replies: Record<string, Reply[]>, over: Partial<Dash> = {}) => homePage(dashOf(fake(replies), over));

/* ---- the menu and the name dropdown ---------------------------------------------------------------------------- */

test("the bar lists Home, Products, Orders (a member's closed sales) and Partnership, no More menu, then the bell and the name", async () => {
  const body = await (await home({ "member/me": [ME], "member/pack": [FREE], "member/notices": [ok({ notices: [] })] })).text();
  const nav = body.slice(body.indexOf('id="pdnLinks"'), body.indexOf("</ul>", body.indexOf('id="pdnLinks"')));
  const labels = [...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => `${m[2]} ${m[1]}`);
  assert.deepEqual(labels, ["Home /dashboard/", "Products /dashboard/products/", "Orders /dashboard/sales/", "Partnership /dashboard/partnership/referral-links/"]);
  assert.doesNotMatch(nav, /data-pdn-earn|More|Training|Media Library|Affiliate Hub|Membership|Help/);
  assert.doesNotMatch(nav, /Dashboard<|Buy|Cart|store-orders/);
  assert.match(nav, /<a href="\/dashboard\/"[^>]*aria-current="page"/);
  assert.ok(body.indexOf("data-pdn-bell-btn") > body.indexOf('id="pdnLinks"') && body.indexOf("data-pdn-user-btn") > body.indexOf("data-pdn-bell-btn"));
  const bar = body.slice(body.indexOf('<nav class="pdn"'), body.indexOf("</nav>"));
  assert.doesNotMatch(bar, /My Orders|class="pdn-who">Juan[^]*class="pdn-out"|<li><a href="\/dashboard\/account\//);
  assert.doesNotMatch(body, /pdnToggle|class="pdn-toggle"/); // no hamburger: the bottom navigation replaces it (corrections 2)
});

test("the name opens a dropdown: My Purchases first, Account Settings, Help Center, Theme, Logout and the legal links, and no app-order link", async () => {
  const body = await (await home({ "member/me": [ME], "member/pack": [FREE], "member/notices": [ok({ notices: [] })] })).text();
  const pop = body.slice(body.indexOf("data-pdn-user-pop"), body.indexOf("</nav>"));
  assert.match(pop, /<a href="\/dashboard\/purchases\/">[^]*?<span>My Purchases<\/span>/);
  assert.doesNotMatch(pop, /App Order|\/dashboard\/orders\//);
  assert.ok(pop.indexOf("My Purchases") < pop.indexOf("Account Settings")); // first, where the app-order link was
  assert.match(pop, /<a href="\/dashboard\/account\/">[^]*?<span>Account Settings<\/span>/);
  assert.match(pop, /<a href="\/dashboard\/help\/">[^]*?<span>Help Center<\/span>/);
  assert.match(pop, /data-pdn-theme[^>]*>[^]*>Light<\/span>[^]*>Dark<\/span>/);
  assert.match(pop, /<form method="post" action="\/dashboard\/sign-out\/" class="pdn-dd-out"><button type="submit" class="pdn-dd-logout">[^]*Logout<\/button><\/form>/);
  assert.match(body, /<span class="pdn-avatar" aria-hidden="true">JD<\/span><span class="pdn-who">Juan Dela Cruz<\/span>/);
  assert.match(body, /<script src="\/assets\/sante\/js\/pack-member-bar\.js\?v=[0-9a-f]{8}"><\/script>\n?<\/head>|pack-member-bar\.js/);
});

test("the initials avatar: two letters, one for a one-word name, a mark for none", () => {
  assert.equal(initials("juan dela cruz"), "JD");
  assert.equal(initials("Ana"), "A");
  assert.equal(initials("  "), "?");
});

test("the bar's files are listed assets, the script has no inline form, and the theme switch and boxed width are in them", async () => {
  assert.ok("css/pack-member-bar.css" in assetVersions() && "js/pack-member-bar.js" in assetVersions());
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../public/assets/sante/css/pack-member-bar.css", import.meta.url), "utf8");
  const js = readFileSync(new URL("../public/assets/sante/js/pack-member-bar.js", import.meta.url), "utf8");
  assert.match(css, /max-width: min\(1600px, calc\(50vw \+ 620px\)\)/);
  assert.match(css, /padding: 24px 15px 40px/);
  assert.match(css, /html\[data-theme="dark"\]/);
  assert.match(css, /html\[data-theme="dark"\] \.e4 \.pk-date-box \{ background: #17201B/);
  assert.match(css, /html\[data-theme="dark"\] \.e4 \.pk-date-panel/);
  assert.match(css, /\.e4 \.pk-date-box \{ background: #fff; border: 1\.5px solid #dee2e6/);
  assert.match(css, /html\[data-theme="dark"\] \.e4 \.pk-date-cell\.is-disabled/);
  assert.match(css, /\.e4 \.pk-date-cell\.is-disabled/);
  assert.match(js, /no-member-theme/);
  assert.match(js, /localStorage/);
  assert.match(js, /\/dashboard\/notifications\/read-all\//);
});

/* ---- the Home ---------------------------------------------------------------------------------------------------- */

test("the Home shows the Announcements & promos panel, escaped, with the kind, a picture from the media store and the dates", async () => {
  const body = await (await home({ "member/me": [ME], "member/pack": [FREE], "member/notices": [ok({ notices: [
    NOTICE({ image_url: BLOB }),
    NOTICE({ id: "n2", kind: "promo", title: "Promo", body: "", starts_at: "2026-11-14T00:00:00Z", ends_at: "2026-11-20T00:00:00Z", image_url: "https://evil.test/x.png" }),
  ] })] })).text();
  assert.match(body, /Announcements &amp; promos/);
  assert.match(body, /<span class="md-kind md-kind-announcement">Announcement<\/span>\s*<h3>Store &lt;news&gt;<\/h3>/);
  assert.match(body, /<span class="md-kind md-kind-promo">Promo<\/span>/);
  assert.ok(body.includes(`src="${BLOB}"`));
  assert.doesNotMatch(body, /evil\.test/);
  assert.match(body, /Nov 14, 2026 to Nov 20, 2026/);
  // the notices sit below the order card, never above it
  assert.ok(body.indexOf('id="mh-order"') < body.indexOf('id="md-notices"'));
});

test("the panel is hidden when there are no notices, or the notices cannot be read; the order figures are gone", async () => {
  for (const notices of [ok({ notices: [] }), err(500), err(404)]) {
    const body = await (await home({ "member/me": [ME], "member/pack": [FREE], "member/notices": [notices] })).text();
    assert.doesNotMatch(body, /md-notices|Announcements/);
    assert.match(body, /<h1>Welcome, Juan<\/h1>/);
    assert.doesNotMatch(body, /Signed in as|<h1>Dashboard<\/h1>|acct-kpi|Total Spent|Order Monitoring|View all orders/);
  }
});

test("the Notices read sends host and member token only; a dead session goes to the store home", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [FREE], "member/notices": [ok({ notices: [] })] });
  await homePage(dashOf(f));
  assert.deepEqual(f.calls.find((c) => c.path === "member/notices")!.body, { host: "demo.negosyotest.com", token: TOKEN });
  const dead = await homePage(dashOf(fake({ "member/me": [ME], "member/pack": [FREE], "member/notices": [err(401, "member_session_invalid")] })));
  assert.equal(dead.headers.get("location"), "/");
  assert.equal((await homePage(dashOf(fake({}), {}, ""))).headers.get("location"), "/");
});

test("a rejected order sends the Home to My Purchases", async () => {
  assert.equal((await home({ "member/me": [ME], "member/pack": [LOCKED] })).headers.get("location"), "/dashboard/purchases/");
});

/* ---- My Purchases ------------------------------------------------------------------------------------------------ */

test("My Purchases holds the Membership Pack payment card, and the rejected order's dialog, off the Home", async () => {
  const pack = { order_number: "SP-1001", payment_status: "pending_review", payment_label: "Under review", method_label: "Bank transfer", price_centavos: 148800, tone: "rev", benefits_off: true, lock: null, proofs: [] };
  const body = await (await purchasesPage(dashOf(fake({ "member/me": [ME], "member/pack": [ok({ pack, registration: null })] })))).text();
  assert.match(body, /<h1>My Purchases<\/h1>/);
  assert.match(body, /<title>My Purchases \| /);
  assert.match(body, /SP-1001/);
  assert.match(body, /Bank transfer · ₱1,488\.00/);
  const lock = await (await purchasesPage(dashOf(fake({ "member/me": [ME], "member/pack": [LOCKED] })))).text();
  assert.match(lock, /<dialog class="pk-dlg" id="pk-lock" open/);
  const gone = await (await home({ "member/me": [ME], "member/pack": [ok({ pack, registration: null })], "member/notices": [ok({ notices: [] })] })).text();
  assert.doesNotMatch(gone, /SP-1001|\bMembership Pack\b/);
});

test("The rejected-payment dialog has a dark rule for its card and contents, before and after resubmit", async () => {
  const resub = ok({ pack: { ...(LOCKED.body as { pack: Record<string, unknown> }).pack, lock: { reason_label: "Amount does not match", other_text: "", resubmitted: true, accounts: [] } }, registration: null });
  for (const reply of [LOCKED, resub]) {
    const body = await (await purchasesPage(dashOf(fake({ "member/me": [ME], "member/pack": [reply] })))).text();
    assert.match(body, /<dialog class="pk-dlg" id="pk-lock" open/);
    assert.match(body, /\.pk-dlg\{[^}]*background:#fff/); // light mode unchanged
    assert.match(body, /html\[data-theme="dark"\] \.pk-dlg\{background:#17201B;color:#E6EDE9/);
    for (const sel of [".pk-dlg-head", ".pk-dlg .pk-reason", ".pk-dlg .note.info", ".pk-dlg .pk-file", ".pk-dlg .pk-linkbtn", ".pk-dlg .pk-select-box", ".pk-dlg .pk-select-panel"]) {
      assert.ok(body.includes(`html[data-theme="dark"] ${sel}`), `dark rule for ${sel}`);
    }
  }
});

test("My Purchases: a member with no pack sees the empty-state sentence, a member with a pack does not", async () => {
  const none = await (await purchasesPage(dashOf(fake({ "member/me": [ME], "member/pack": [FREE] })))).text();
  assert.match(none, /You have no Membership Pack purchase on this account yet\./);
  assert.match(none, /<section class="md-card"/);
  const pack = { order_number: "SP-1001", payment_status: "pending_review", payment_label: "Under review", method_label: "Bank transfer", price_centavos: 148800, tone: "rev", benefits_off: true, lock: null, proofs: [] };
  const has = await (await purchasesPage(dashOf(fake({ "member/me": [ME], "member/pack": [ok({ pack, registration: null })] })))).text();
  assert.doesNotMatch(has, /no Membership Pack purchase/);
  assert.match(has, /SP-1001/);
});

test("My Purchases: signed out goes to the store home, a dead session clears the cookie", async () => {
  assert.equal((await purchasesPage(dashOf(fake({}), {}, ""))).headers.get("location"), "/");
  const dead = await purchasesPage(dashOf(fake({ "member/me": [err(401, "member_session_invalid")] })));
  assert.equal(dead.headers.get("location"), "/");
});

/* ---- the plain pages --------------------------------------------------------------------------------------- */

test("Affiliate Hub says the orders are in the app, with the app link only when it is set, and shows no earnings or referral link", async () => {
  for (const [page, title] of [[affiliatePage, "Affiliate Hub"]] as const) {
    const withLink = await (await page(dashOf(fake({ "member/me": [ME], "member/pack": [FREE] }), { appUrl: "https://apps.example.test/sante" }))).text();
    assert.match(withLink, new RegExp(`<h1>${title}</h1>`));
    assert.match(withLink, /Your orders are placed and tracked in the Sant(é|&eacute;) Mobile App\./);
    assert.match(withLink, /<a class="btn md-app-btn" href="https:\/\/apps\.example\.test\/sante"[^>]*>Open the Sant(é|&eacute;) Mobile App<\/a>/);
    const without = await (await page(dashOf(fake({ "member/me": [ME], "member/pack": [FREE] })))).text();
    assert.match(without, /placed and tracked in the Sant/);
    assert.doesNotMatch(without, /Open the Sant/);
    assert.doesNotMatch((withLink + without).replaceAll("/dashboard/partnership/referral-links/", ""), /earnings|referral/i); // the Partnership bar link itself is /referral-links/
  }
});

test("a placeholder page goes to My Purchases while the order is rejected, and to the store home signed out", async () => {
  for (const page of [trainingPage, partnershipPage, affiliatePage]) {
    assert.equal((await page(dashOf(fake({ "member/me": [ME], "member/pack": [LOCKED] })))).headers.get("location"), "/dashboard/purchases/");
    assert.equal((await page(dashOf(fake({}), {}, ""))).headers.get("location"), "/");
  }
});

/* ---- the bell's routes ------------------------------------------------------------------------------------------- */

const HOST = "www.santetest.com:3062";
type Seen = { url: string; body: string };
async function withDjango(routes: Record<string, Reply>, run: (seen: Seen[]) => Promise<void>): Promise<void> {
  const seen: Seen[] = [];
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "VERCEL"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    seen.push({ url, body: String(init?.body ?? "") });
    if (url.startsWith("http://api.test/storefront/v1/site/")) return Response.json(FILLED);
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    const r = routes[route];
    return r ? Response.json(r.body, { status: r.status }) : Response.json({ error: {} }, { status: 404 });
  }) as typeof fetch;
  console.error = () => {};
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "www.santetest.com=demo-store.negosyotest.com" });
  delete process.env.VERCEL;
  try { await run(seen); } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}
const cookie = { cookie: `no_member=${TOKEN}` };
const req = (p: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) =>
  new Request(`http://${HOST}${p}`, { method: init.method ?? "GET", body: init.body, headers: { host: HOST, ...init.headers } });
const postJson = (p: string, body: unknown, headers: Record<string, string> = { ...cookie, "sec-fetch-site": "same-origin", "content-type": "application/json" }) =>
  req(p, { method: "POST", body: JSON.stringify(body), headers });
const BELL = { notifications: [{ id: "k1", kind: "notice", title: "New promo", url: "/dashboard/", created_at: "2026-11-14T01:00:00Z", read_at: null }, { id: "k2", kind: "notice", title: "Old", url: "/dashboard/", created_at: "2026-11-13T01:00:00Z", read_at: "2026-11-13T02:00:00Z" }], unread_count: 1 };

test("GET /dashboard/notifications/ gives the list and the unread count as no-store JSON, calling Django with the cookie's token as data", async () => {
  await withDjango({ "member/notifications": ok(BELL) }, async (seen) => {
    const r = await bellGet(req("/dashboard/notifications/", { headers: cookie }));
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type") ?? "", /application\/json/);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const body = await r.json() as { notifications: { id: string; read_at: string }[]; unread_count: number };
    assert.equal(body.unread_count, 1);
    assert.deepEqual(body.notifications.map((n) => n.id), ["k1", "k2"]);
    assert.equal(body.notifications[0].read_at, "");
    const call = seen.find((s) => s.url.endsWith("/member/notifications/"))!;
    assert.deepEqual(JSON.parse(call.body), { host: "demo-store.negosyotest.com", token: TOKEN });
    assert.ok(!JSON.stringify(body).includes(TOKEN));
  });
});

test("the bell's GET without a session is 401 with no call to Django; a dead session is 401; an API failure is 503", async () => {
  await withDjango({ "member/notifications": err(401, "member_session_invalid") }, async (seen) => {
    assert.equal((await bellGet(req("/dashboard/notifications/"))).status, 401);
    assert.equal(seen.filter((s) => s.url.includes("/member/")).length, 0);
    assert.equal((await bellGet(req("/dashboard/notifications/", { headers: cookie }))).status, 401);
  });
  await withDjango({ "member/notifications": err(500) }, async () => {
    assert.equal((await bellGet(req("/dashboard/notifications/", { headers: cookie }))).status, 503);
  });
});

test("POST read marks one notification read and answers the new count; a bad id is 404 before Django is called", async () => {
  await withDjango({ "member/notifications/k1/read": ok({ notification: BELL.notifications[0], unread_count: 0 }) }, async (seen) => {
    const r = await bellRead(postJson("/dashboard/notifications/read/", { id: "k1" }));
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { unread_count: 0 });
    const call = seen.find((s) => s.url.endsWith("/member/notifications/k1/read/"))!;
    assert.deepEqual(JSON.parse(call.body), { host: "demo-store.negosyotest.com", token: TOKEN });
    const before = seen.filter((s) => s.url.includes("/member/")).length;
    for (const id of ["../x", "", "a b", 5]) assert.equal((await bellRead(postJson("/dashboard/notifications/read/", { id }))).status, 404);
    assert.equal((await bellRead(req("/dashboard/notifications/read/", { method: "POST", body: "not json", headers: { ...cookie, "sec-fetch-site": "same-origin" } }))).status, 404);
    assert.equal(seen.filter((s) => s.url.includes("/member/")).length, before);
  });
});

test("another member's or a missing notification is 404 from Django and 404 here", async () => {
  await withDjango({ "member/notifications/other/read": err(404, "not_found") }, async () => {
    assert.equal((await bellRead(postJson("/dashboard/notifications/read/", { id: "other" }))).status, 404);
  });
});

test("POST read-all marks them all and answers the new count", async () => {
  await withDjango({ "member/notifications/read-all": ok({ marked: 1, unread_count: 0 }) }, async () => {
    const r = await bellReadAll(postJson("/dashboard/notifications/read-all/", {}));
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { unread_count: 0 });
  });
});

test("the bell's posts follow the Origin rule: another site or no origin is 403, and no session is 401", async () => {
  await withDjango({ "member/notifications/k1/read": ok({ unread_count: 0 }), "member/notifications/read-all": ok({ unread_count: 0 }) }, async (seen) => {
    const cross = { ...cookie, "sec-fetch-site": "cross-site", "content-type": "application/json" };
    assert.equal((await bellRead(postJson("/dashboard/notifications/read/", { id: "k1" }, cross))).status, 403);
    assert.equal((await bellReadAll(postJson("/dashboard/notifications/read-all/", {}, cross))).status, 403);
    assert.equal((await bellRead(postJson("/dashboard/notifications/read/", { id: "k1" }, { ...cookie, origin: "http://evil.test" }))).status, 403);
    assert.equal((await bellRead(postJson("/dashboard/notifications/read/", { id: "k1" }, { ...cookie }))).status, 403);
    assert.equal((await bellRead(postJson("/dashboard/notifications/read/", { id: "k1" }, { "sec-fetch-site": "same-origin" }))).status, 401);
    assert.equal(seen.filter((s) => s.url.includes("/member/")).length, 0);
  });
});

test("the header avatar (Partnership UI item 8): the photo through the proxy route with the backend's avatar_v when has_avatar, the initials otherwise; no storage URL", () => {
  const page = (member: Parameters<typeof chrome>[2]) => memberDocument(chrome(SITE, new Date(), member), { title: "T", member: "Ed Geronilla", current: "home", content: html``, scripts: [] }).value;
  const withPic = page({ capabilities: {}, has_avatar: true, avatar_v: "0123456789ab" });
  assert.equal(AVATAR_PATH, "/dashboard/account/avatar/");
  assert.match(withPic, /<span class="pdn-avatar" aria-hidden="true"><img src="\/dashboard\/account\/avatar\/\?v=0123456789ab" alt=""><\/span>/);
  assert.match(withPic, /<span class="pdn-avatar pdn-avatar-lg" aria-hidden="true"><img src="\/dashboard\/account\/avatar\/\?v=0123456789ab" alt=""><\/span>/);
  assert.doesNotMatch(withPic, /pdn-avatar[^>]*>EG</);
  for (const m of [{ capabilities: {}, has_avatar: false, avatar_v: "" }, { capabilities: {} }, null]) {
    const none = page(m);
    assert.match(none, /<span class="pdn-avatar" aria-hidden="true">EG<\/span>/);
    assert.match(none, /<span class="pdn-avatar pdn-avatar-lg" aria-hidden="true">EG<\/span>/);
    assert.doesNotMatch(none, /account\/avatar/);
  }
  const css = readFileSync(new URL("../public/assets/sante/css/pack-member-bar.css", import.meta.url), "utf8");
  assert.match(css, /\.pdn-avatar img \{[^}]*border-radius: 50%; object-fit: cover;/);
});

/* ---- the name menu runs the bar's script, with and without the bell (AFF-LOGOUT-NOT-CLICKABLE) ----------------------- */

async function runBar(withBell: boolean) {
  const vm = (await import("node:vm")).default;
  const { makeDocument } = await import("./dom.mjs");
  type N = {
    hidden: boolean; attrs: Record<string, string>; appendChild(n: N): N; setAttribute(k: string, v: string): void;
    fire(t: string, e?: object): void; contains(n: unknown): boolean; textContent: string; constructor: { prototype: Record<string, unknown> };
  };
  const doc = makeDocument() as unknown as Record<string, unknown> & { createElement(t: string): N; body: N; fire(t: string, e?: object): void };
  const proto = doc.createElement("div").constructor.prototype;
  proto.contains = function (this: { all(): unknown[] }, n: unknown) { return n === this || this.all().includes(n); };
  const mk = (attr: string, parent: N, text = "") => { const n = doc.createElement("div"); n.setAttribute(attr, ""); n.textContent = text; parent.appendChild(n); return n; };
  const user = mk("data-pdn-user", doc.body);
  const userBtn = mk("data-pdn-user-btn", user); userBtn.hidden = false;
  const userPop = mk("data-pdn-user-pop", user, "Logout"); userPop.hidden = true;
  let bellBtn: N | null = null, bellPop: N | null = null;
  if (withBell) {
    const bell = mk("data-pdn-bell", doc.body);
    bellBtn = mk("data-pdn-bell-btn", bell);
    bellPop = mk("data-pdn-bell-pop", bell); bellPop.hidden = true;
    for (const a of ["data-pdn-badge", "data-pdn-bell-list", "data-pdn-bell-empty", "data-pdn-readall"]) mk(a, bellPop);
  }
  let fetched = 0;
  doc.documentElement = doc.createElement("html");
  doc.readyState = "complete";
  doc.querySelector = (sel: string) => (doc.body as unknown as { all(f: (n: { matches(s: string): boolean }) => boolean): unknown[] }).all((n) => n.matches(sel))[0] || null;
  const ctx = vm.createContext({
    document: doc,
    window: { localStorage: { getItem: () => null, setItem: () => {} }, fetch: () => { fetched += 1; return Promise.resolve({ ok: false, json: () => null }); }, addEventListener: () => {}, innerWidth: 1200 },
  });
  vm.runInContext(readFileSync(new URL("../public/assets/sante/js/pack-member-bar.js", import.meta.url), "utf8"), ctx);
  return { doc, userBtn, userPop, bellBtn, bellPop, fetched: () => fetched };
}

test("an affiliate's bar (no bell): the name button opens the menu with Logout, a click elsewhere or Escape closes it", async () => {
  const t = await runBar(false);
  assert.equal(t.userPop.hidden, true);
  t.userBtn.fire("click", { stopPropagation() {} });
  assert.equal(t.userPop.hidden, false);
  assert.equal(t.userBtn.attrs["aria-expanded"], "true");
  assert.match(t.userPop.textContent, /Logout/);
  t.doc.fire("click", { target: t.doc.body });
  assert.equal(t.userPop.hidden, true);
  t.userBtn.fire("click", { stopPropagation() {} });
  t.doc.fire("keydown", { key: "Escape" });
  assert.equal(t.userPop.hidden, true);
  assert.equal(t.fetched(), 0); // no bell, so no notifications read
});

test("a member's bar (with the bell): the bell and the name menu still open one at a time, and the bell loads the list", async () => {
  const t = await runBar(true);
  assert.equal(t.fetched(), 1); // the initial count load
  t.userBtn.fire("click", { stopPropagation() {} });
  assert.equal(t.userPop.hidden, false);
  t.bellBtn!.fire("click", { stopPropagation() {} });
  assert.equal(t.bellPop!.hidden, false);
  assert.equal(t.userPop.hidden, true);
  assert.equal(t.fetched(), 2);
  t.userBtn.fire("click", { stopPropagation() {} });
  assert.equal(t.userPop.hidden, false);
  assert.equal(t.bellPop!.hidden, true);
  t.doc.fire("keydown", { key: "Escape" });
  assert.equal(t.userPop.hidden, true);
});

test("the member bar markup: an affiliate header has the name menu with Logout and no bell, a member has both", () => {
  const src = readFileSync(new URL("../src/views/sante/member.ts", import.meta.url), "utf8");
  assert.match(src, /\$\{v\.affiliate === true \? "" : bell\(\)\}/);
  assert.match(src, /data-pdn-user-btn/);
});
