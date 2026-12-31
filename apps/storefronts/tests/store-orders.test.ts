/* The store owner's Orders (ClickUp z8uq9mptz0, S1 of the sales menus): the proxy allow-list (every route the ported dash scripts call, nothing else),
   what each browser call becomes for Django, the proof file passing through as bytes, the page's gate, the CSP on the page, and the script files'
   rules (no native select, the shim's helpers). Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import nextConfig from "../next.config.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { commandCenterPage, ownerApi } from "../src/lib/owner-flow.ts";
import { ownerQuery, planOf, type Plan } from "../src/lib/member-owner.ts";
import { OWNER_SCRIPTS, OWNER_STYLES } from "../src/views/sante/owner.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");

type Reply = { status: number; body?: unknown; bytes?: Uint8Array; type?: string; disposition?: string };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body === undefined ? {} : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    if (next.bytes) return Promise.resolve(new Response(next.bytes as BodyInit, { status: next.status, headers: { "Content-Type": next.type ?? "application/octet-stream", ...(next.disposition ? { "Content-Disposition": next.disposition } : {}) } }));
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
const NOT_FOUND: Reply = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
const plan = (method: string, p: string, query: Record<string, string> = {}, body: unknown = {}): Plan | null => planOf(method, p.split("/"), query, body);

test("every route the ported dash scripts call is on the allow-list, and goes to the dash's path as a contract call", () => {
  const cases: [string, string, string, Record<string, string>?][] = [
    ["GET", "pack/orders", "pack/orders", { filter: "all" }],
    ["GET", "pack/orders/o_1", "pack/orders/o_1"],
    ["GET", "pack/orders/o_1/proofs/p_2", "pack/orders/o_1/proofs/p_2"],
    ["POST", "pack/orders/o_1/approve", "pack/orders/o_1/approve"],
    ["POST", "pack/orders/o_1/reject", "pack/orders/o_1/reject"],
    ["POST", "pack/orders/o_1/shipment", "pack/orders/o_1/shipment"],
    ["POST", "pack/orders/o_1/shipment/correct", "pack/orders/o_1/shipment/correct"],
    ["POST", "pack/orders/o_1/delivery", "pack/orders/o_1/delivery"],
    ["GET", "pack/registrations", "pack/registrations", { filter: "registered" }],
    ["POST", "pack/registrations/m_1/start", "pack/registrations/m_1/start"],
    ["POST", "pack/registrations/m_1/registered", "pack/registrations/m_1/registered"],
    ["GET", "shop/orders", "shop/orders", { filter: "all" }],
    ["GET", "shop/orders/o_1", "shop/orders/o_1"],
    ["GET", "shop/orders/o_1/proofs/p_2", "shop/orders/o_1/proofs/p_2"],
    ["POST", "shop/orders/o_1/confirm-receipt", "shop/orders/o_1/confirm-receipt"],
    ["POST", "shop/orders/o_1/cancel", "shop/orders/o_1/cancel"],
    ["POST", "shop/orders/o_1/ship", "shop/orders/o_1/ship"],
    ["POST", "shop/orders/o_1/deliver", "shop/orders/o_1/deliver"],
    ["POST", "pack/orders/o_1/contact", "pack/orders/o_1/contact"],
    ["GET", "pack/payment-problems", "pack/payment-problems"],
    ["POST", "pack/payment-problems/o_1/recheck", "pack/payment-problems/o_1/recheck"],
    ["POST", "pack/payment-problems/o_1/accept", "pack/payment-problems/o_1/accept"],
    ["POST", "pack/payment-problems/o_1/contact", "pack/payment-problems/o_1/contact"],
    ["POST", "pack/payment-problems/o_1/close", "pack/payment-problems/o_1/close"],
  ];
  for (const [method, p, to, query] of cases) {
    const got = plan(method, p, query ?? {});
    assert.equal(got?.path, to, `${method} ${p}`);
  }
  assert.deepEqual(plan("GET", "pack/orders", { filter: "all" })?.payload, { filter: "all" });
  assert.deepEqual(plan("POST", "pack/orders/o_1/contact", {}, { new_mobile: "+6581234567" })?.payload, { new_mobile: "+6581234567" }, "an overseas number passes to Django as typed");
  assert.deepEqual(plan("POST", "pack/orders/o_1/contact", {}, { new_email: "a@b.test", new_mobile: "09171234567" })?.payload, { new_email: "a@b.test", new_mobile: "09171234567" });
  assert.deepEqual(plan("POST", "pack/orders/o_1/reject", {}, { state_version: 3, reason_code: "other" })?.payload, { state_version: 3, reason_code: "other" });
  assert.equal(plan("GET", "pack/orders/o_1/proofs/p_2")?.file, true);
  assert.equal(plan("GET", "shop/orders/o_1/proofs/p_2")?.file, true);
  assert.equal(plan("GET", "pack/orders/o_1")?.file, undefined);
  assert.deepEqual(plan("POST", "pack/payment-problems/o_1/close", {}, { state_version: 4, reason: "Refunded in Xendit.", outcome: "refunded", xendit_reference: "rf_1", event_id: 9 })?.payload, { state_version: 4, reason: "Refunded in Xendit.", outcome: "refunded", xendit_reference: "rf_1", event_id: 9 });
});

test("anything else is not on the allow-list: other areas, wrong methods, odd ids, extra segments", () => {
  const refused: [string, string][] = [
    ["GET", "inquiries/unread/x"], ["GET", "contacts/x/y/z"], ["GET", "sms/status"], ["GET", "pack/prospects"], ["GET", "journey"], ["GET", "shop/reviews"],
    ["POST", "pack/orders"], ["DELETE", "pack/orders/o_1"], ["PATCH", "pack/orders/o_1/approve"], ["GET", "pack/orders/o_1/approve"],
    ["POST", "pack/orders/o_1/refund"], ["POST", "pack/orders/o_1/shipment/delete"], ["POST", "shop/orders/o_1/approve"], ["POST", "shop/orders"],
    ["GET", "pack/orders/../x"], ["GET", "pack/orders/o 1"], ["GET", "pack/orders/o.1"], ["GET", "pack/orders/o_1/proofs"], ["GET", "pack/orders/o_1/proofs/p/x"],
    ["GET", "members/m_1"], ["POST", "members/m_1/recovery/save"], ["GET", "members/m_1/recovery/check"], ["GET", "members/by-order"], ["GET", "members/m_1/recovery"], ["POST", "members/m_1/recovery"], ["POST", "members/m_1/recovery/check"], ["POST", "pack/registrations/m_1/delete"],
    ["POST", "pack/payment-problems"], ["GET", "pack/payment-problems/o_1"], ["POST", "pack/payment-problems/o_1/refund"], ["GET", "pack/payment-problems/o_1/close"], ["DELETE", "pack/payment-problems/o_1/close"], ["POST", "pack/payment-problems/o 1/close"],
    ["GET", "sites/me/pack/orders"], ["GET", "a/b/c/d/e/f/g/h/i"],
  ];
  for (const [m, p] of refused) assert.equal(plan(m, p), null, `${m} ${p}`);
  assert.equal(planOf("GET", [], {}, {}), null);
});

test("the query is plain: an odd filter is dropped, ids are bounded, long values are dropped", () => {
  assert.deepEqual(plan("GET", "pack/orders", { filter: "all; drop" })?.payload, {});
  const q = ownerQuery(new URLSearchParams("filter=all&ids=" + "a,".repeat(500) + "&x=" + "y".repeat(200) + "&Bad=1"));
  assert.equal(q.filter, "all");
  assert.equal(q.ids?.length, 1000);
  assert.equal(q.x, undefined);
  assert.equal(q.Bad, undefined);
});

test("a list call: the secret, host, token and the dash's query as fields; the body comes back as Django sent it", async () => {
  const f = fake({ "member/owner/pack/orders": [{ status: 200, body: { orders: [{ id: "o_1" }] } }] });
  const res = await api("pack/orders?filter=all")(f);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { orders: [{ id: "o_1" }] });
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.deepEqual(f.calls[0].body, { filter: "all", host: "demo.negosyotest.com", token: TOKEN });
});

test("a write: the body fields go on, and the site and token cannot be set from the browser", async () => {
  const f = fake({ "member/owner/pack/orders/o_1/approve": [{ status: 200, body: { ok: true } }] });
  const res = await api("pack/orders/o_1/approve", { method: "POST", body: JSON.stringify({ state_version: 4, host: "evil.test", token: "x", site_id: "other" }), headers: { "Content-Type": "application/json" } })(f);
  assert.equal(res.status, 200);
  assert.equal(f.calls[0].body.host, "demo.negosyotest.com");
  assert.equal(f.calls[0].body.token, TOKEN);
  assert.equal(f.calls[0].body.state_version, 4);
});

test("Django's 409, 422, 403 and 404 reach the script as they are; a 500 is a 503", async () => {
  for (const status of [403, 404, 409, 422]) {
    const f = fake({ "member/owner/shop/orders/o_1/cancel": [{ status, body: { error: { code: "x", message: "m" } } }] });
    const res = await api("shop/orders/o_1/cancel", { method: "POST", body: "{}" })(f);
    assert.equal(res.status, status);
  }
  const down = fake({ "member/owner/shop/orders": [{ status: 500, body: {} }] });
  assert.equal((await api("shop/orders")(down)).status, 503);
});

test("the non-owner answer is the one neutral 404; an unknown path never reaches Django; signed out is a 401", async () => {
  const f = fake({ "member/owner/pack/orders": [NOT_FOUND] });
  const res = await api("pack/orders")(f);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: { code: "not_found", message: "Not found." } });
  for (const p of ["inquiries/unread/x", "sms/status", "pack/orders/o_1/refund"]) assert.equal((await api(p)(f)).status, 404);
  assert.equal(f.calls.length, 1);
  const out = await api("pack/orders", {}, "")(f);
  assert.equal(out.status, 401);
  assert.equal(f.calls.length, 1);
  const bad = await api("pack/orders/o_1/approve", { method: "POST", body: "[1]" })(f);
  assert.equal(bad.status, 400);
  const big = await api("pack/orders/o_1/approve", { method: "POST", body: JSON.stringify({ note: "x".repeat(120_000) }) })(f);
  assert.equal(big.status, 413);
  assert.equal(f.calls.length, 1);
});

test("a proof file passes through as bytes with its content type, never cached, as a download", async () => {
  const bytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  const f = fake({ "member/owner/pack/orders/o_1/proofs/p_2": [{ status: 200, bytes, type: "image/png" }, { status: 200, bytes, type: "text/html" }, { status: 404, body: NOT_FOUND.body }, { status: 200, bytes: new Uint8Array(), type: "image/png" }] });
  const ok = await api("pack/orders/o_1/proofs/p_2")(f);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "image/png");
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.equal(ok.headers.get("x-content-type-options"), "nosniff");
  assert.match(ok.headers.get("content-disposition") ?? "", /attachment/);
  assert.deepEqual(new Uint8Array(await ok.arrayBuffer()), bytes);
  const odd = await api("pack/orders/o_1/proofs/p_2")(f);
  assert.equal(odd.headers.get("content-type"), "application/octet-stream"); // a type the backend never stores is not drawn as a page
  const gone = await api("pack/orders/o_1/proofs/p_2")(f);
  assert.equal(gone.status, 404);
  const empty = await api("pack/orders/o_1/proofs/p_2")(f);
  assert.equal(empty.status, 503);
});

test("J&T bulk file (z8uq9mrmka): one POST on the allow-list, passed through as a named .xls download; nothing ready is Django's 422 as JSON", async () => {
  assert.equal(plan("POST", "jnt-export")?.path, "jnt-export");
  assert.equal(plan("POST", "jnt-export")?.file, true);
  for (const [m, p] of [["GET", "jnt-export"], ["DELETE", "jnt-export"], ["POST", "jnt-export/x"]] as const) assert.equal(plan(m, p), null, `${m} ${p}`);
  const bytes = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3]);
  const f = fake({ "member/owner/jnt-export": [{ status: 200, bytes, type: "application/vnd.ms-excel" }, { status: 422, body: { error: { code: "no_ready_orders", message: "There are no Ready-to-ship orders to export." } } }] });
  const ok = await api("jnt-export", { method: "POST" })(f);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), "application/vnd.ms-excel");
  assert.match(ok.headers.get("content-disposition") ?? "", /attachment; filename="jnt-bulk-orders\.xls"/);
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.deepEqual(new Uint8Array(await ok.arrayBuffer()), bytes);
  const none = await api("jnt-export", { method: "POST" })(f);
  assert.equal(none.status, 422);
  assert.equal(((await none.json()) as { error: { code: string } }).error.code, "no_ready_orders");
});

test("J&T tracking upload (z8uq9mrmrc): the proxy sends the one multipart file to Django and passes the JSON answer back; a too-large or missing file never reaches Django", async () => {
  assert.equal(plan("POST", "jnt-tracking")?.path, "jnt-tracking");
  assert.equal(plan("GET", "jnt-tracking"), null);
  const answer = { updated: [{ order: "SMP00001", tracking: "T1" }], skipped: [{ row: 10, order: "SO00002", reason: "Already shipped." }] };
  const seen: { path: string; form: FormData | null }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    seen.push({ path: url.replace("http://api.test/storefront/v1/", ""), form: init.body instanceof FormData ? init.body : null });
    return Promise.resolve(Response.json(answer, { status: 200 }));
  };
  const send = (fd: FormData) => {
    const f = fake({});
    const d = dashOf(f, "http://www.santetest.com/dashboard/store/api/jnt-tracking", { method: "POST", body: fd });
    return ownerApi({ ...d, calls: { env, fetchImpl: fetchImpl as never, log: () => {} } }, ["jnt-tracking"]);
  };
  const ok = new FormData();
  ok.set("file", new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1])], "jnt.xls"));
  const res = await send(ok);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), answer);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].path, "member/owner/jnt-tracking/");
  assert.equal(seen[0].form?.get("token"), TOKEN);
  assert.equal(seen[0].form?.get("host"), "demo.negosyotest.com");
  assert.ok(seen[0].form?.get("file") instanceof File);
  const none = await send(new FormData());
  assert.equal(none.status, 422);
  const big = new FormData();
  big.set("file", new File([new Uint8Array(4_400_001)], "big.xls"));
  assert.equal((await send(big)).status, 413);
  assert.equal(seen.length, 1, "nothing else reached Django");
});

test("the Orders script has the Download J&T file button, wired to the proxy, with a message instead of an empty file", () => {
  const pack = readFileSync(path.join(PUBLIC, "js", "store-pack-orders.js"), "utf8");
  assert.match(pack, /btn\("Download J&T file", "no-btn-ghost", downloadJnt\)/);
  assert.match(pack, /D\.url\("\/jnt-export\/"\)/);
  assert.match(pack, /no_ready_orders/);
  assert.match(pack, /btn\("Upload J&T tracking", "no-btn-ghost", uploadJnt\)/);
  assert.match(pack, /D\.url\("\/jnt-tracking\/"\)/);
  assert.match(pack, /D\.el\("input", \{ type: "file", hidden: "hidden"/); // no accept attribute: macOS greys out real .xls files
  assert.doesNotMatch(pack, /type: "file", accept:/);
  assert.match(pack, /\^?\\\.xlsx\?\$\/i\.test\(f\.name/);
  assert.match(pack, /That is not the J&T file/);
  assert.match(pack, /btn\("Close", "no-btn-primary"/);
  assert.match(pack, /sx\.title\("J&T tracking upload", true\)/); // no package chip on this pop-up; the others keep it
  assert.match(pack, /if \(!noChip\) add\(t, add\(h\("span", "mc-mpp"\), pill\(\)\)\)/);
});

test("the Orders item of the Command Center (ORDERS-MENU): one list with no tab bar, the dash's element ids, the styles and scripts in order, and no inline script", async () => {
  const me = { status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: { sms_marketing: false, store_owner: true } } } };
  const f = fake({ "member/me": [me], "member/owner/ping": [{ status: 200, body: { ok: true } }], "member/pack": [{ status: 200, body: { pack: null, registration: null } }] });
  const res = await commandCenterPage(dashOf(f, "http://www.santetest.com/dashboard/command-center/?order=abc"));
  assert.equal(res.status, 200);
  const page = await res.text();
  for (const id of ["view-pack-orders", "po-body", "po-dlg-slot"]) assert.match(page, new RegExp(`id="${id}"`), id);
  for (const gone of ["orders-tabs", "reg-root"]) assert.doesNotMatch(page, new RegExp(`id="${gone}"`), gone);
  assert.doesNotMatch(page, />Registrations</);
  /* ONE-ORDERS-LIST (ClickUp z8uq9mqquh): no separate Product orders section and no Shop settings card on this page; the shop's dialog slot stays, its script feeds the one table */
  for (const gone of ["view-shop-orders", "so-body", "so-sub", "so-settings-body", "so-settings"]) assert.doesNotMatch(page, new RegExp(`id="${gone}"`), gone);
  assert.doesNotMatch(page, /Free shipping minimum|Shop settings|Affiliate Shop/);
  assert.match(page, /id="so-dlg-slot"/);
  assert.ok(OWNER_SCRIPTS.includes("js/store-shop-orders.js") && OWNER_SCRIPTS.indexOf("js/store-shop-orders.js") < OWNER_SCRIPTS.indexOf("js/store-boot.js"), "the shop rows module loads before the boot script (the table script reaches it only when it starts)");
  assert.ok(!OWNER_SCRIPTS.includes("js/store-shop-settings.js") && !page.includes("store-shop-settings"), "the Shop settings script is not on the Orders page");
  const scripts = [...page.matchAll(/<script src="\/assets\/sante\/(js\/[^"?]+)/g)].map((m) => m[1]);
  assert.deepEqual(scripts.filter((s) => OWNER_SCRIPTS.includes(s)), OWNER_SCRIPTS.filter((s) => s !== "js/store-boot.js")); // the boot script is not loaded: pack-partnership.js starts the screen when the item opens
  assert.ok(!OWNER_SCRIPTS.includes("js/store-recovery.js") && !page.includes("store-recovery"), "Help this member sign in is gone");
  assert.ok(scripts.indexOf("js/store-registrations.js") < scripts.indexOf("js/store-pack-orders.js"));
  for (const css of OWNER_STYLES) assert.match(page, new RegExp(css.replace(".", "\\.") + "\\?v=[0-9a-f]{8}"));
  assert.ok(page.indexOf("pack-sms-base.css") < page.indexOf("pack-store-orders.css"));
  assert.doesNotMatch(page, /<script>[^<]/);
});

test("the Orders page has its own policy that adds blob: to img-src and nothing else; other pages do not get it", async () => {
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
  const rules = (await nextConfig.headers!()) as { source: string; headers: { key: string; value: string }[] }[];
  const hits = (p: string) => rules.filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy")).filter((r) => pathToRegexp(r.source).test(p));
  for (const p of ["/dashboard/store-orders/", "/dashboard/store-orders"]) {
    const hit = hits(p);
    assert.equal(hit.length, 1, p);
    const csp = hit[0].headers.find((h) => h.key === "Content-Security-Policy")!.value;
    assert.match(csp, /img-src 'self' data: blob: https:\/\/\*\.public\.blob\.vercel-storage\.com/);
    assert.match(csp, /script-src 'self'(;|$)/);
    assert.match(csp, /connect-src 'self'(;|$)/);
    assert.doesNotMatch(csp, /unsafe-eval|media-src|facebook/);
  }
  for (const p of ["/dashboard/", "/dashboard/store-orders/x/", "/products/"]) {
    const hit = hits(p);
    assert.equal(hit.length, 1, p);
    assert.doesNotMatch(hit[0].headers.find((h) => h.key === "Content-Security-Policy")!.value.replace("media-src 'self' blob:", ""), /blob:/, p);
  }
});

test("the ported scripts: window.NOOwner only, no native select, no Django address, the house dropdown for the courier", () => {
  const files = ["store-boot", "store-pack-orders", "store-shop-orders", "store-registrations", "order-contact", "store-payment-problems"].map((n) => [n, readFileSync(path.join(PUBLIC, "js", `${n}.js`), "utf8")]);
  for (const [name, src] of files) {
    assert.doesNotMatch(src, /NODash|apiBase\s*\+|api\.negosyo|\/v1\/sites/, `${name}`);
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|document\.write|eval\(/, `${name}`);
  }
  const pack = files.find(([n]) => n === "store-pack-orders")![1];
  assert.match(pack, /D\.combo\(sel, "Courier"/);
  const shim = readFileSync(path.join(PUBLIC, "js", "owner-dash.js"), "utf8");
  assert.match(shim, /\/dashboard\/store\/api/);
  assert.match(shim, /\^\\\/sites\\\/\[\^\/\?#\]\+/); // "/sites/<id>/..." loses its site part
});

test("delivery status file (z8uq9mt6n0): the download is a named .xlsx passed through, a bad name falls back, 422 stays JSON; the upload sends file and apply to Django", async () => {
  const X = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  assert.equal(plan("POST", "jnt-status-export")?.path, "jnt-status-export");
  assert.equal(plan("POST", "jnt-status-export")?.file, true);
  assert.equal(plan("POST", "jnt-status-upload")?.path, "jnt-status-upload");
  for (const [m, p] of [["GET", "jnt-status-export"], ["GET", "jnt-status-upload"], ["POST", "jnt-status-export/x"]] as const) assert.equal(plan(m, p), null, `${m} ${p}`);
  const bytes = new Uint8Array([0x50, 0x4b, 3, 4, 9]);
  const f = fake({ "member/owner/jnt-status-export": [
    { status: 200, bytes, type: X, disposition: 'attachment; filename="shipped-orders-2026-12-12.xlsx"' },
    { status: 200, bytes, type: X, disposition: 'attachment; filename="../evil.xlsx"' },
    { status: 422, body: { error: { code: "no_shipped_orders", message: "There are no Shipped orders to download." } } },
  ] });
  const ok = await api("jnt-status-export", { method: "POST" })(f);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("content-type"), X);
  assert.equal(ok.headers.get("content-disposition"), 'attachment; filename="shipped-orders-2026-12-12.xlsx"');
  assert.deepEqual(new Uint8Array(await ok.arrayBuffer()), bytes);
  const odd = await api("jnt-status-export", { method: "POST" })(f);
  assert.equal(odd.headers.get("content-disposition"), 'attachment; filename="shipped-orders.xlsx"');
  const none = await api("jnt-status-export", { method: "POST" })(f);
  assert.equal(none.status, 422);
  assert.equal(((await none.json()) as { error: { message: string } }).error.message, "There are no Shipped orders to download.");

  const answer = { delivered: [{ order: "SMP00001" }], returned: [], unchanged: [], skipped: [{ row: 3, order: "SO1", reason: "Tracking number changed since the download." }] };
  const seen: { path: string; form: FormData | null }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    seen.push({ path: url.replace("http://api.test/storefront/v1/", ""), form: init.body instanceof FormData ? init.body : null });
    return Promise.resolve(Response.json(answer, { status: 200 }));
  };
  const send = (fd: FormData, seg = "jnt-status-upload") => {
    const d = dashOf(fake({}), `http://www.santetest.com/dashboard/store/api/${seg}`, { method: "POST", body: fd });
    return ownerApi({ ...d, calls: { env, fetchImpl: fetchImpl as never, log: () => {} } }, [seg]);
  };
  for (const [sent, want] of [["false", "false"], ["true", "true"], [null, "false"]] as const) {
    const fd = new FormData();
    fd.set("file", new File([new Uint8Array([0x50, 0x4b, 3, 4])], "shipped.xlsx"));
    if (sent !== null) fd.set("apply", sent);
    const res = await send(fd);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), answer);
    const last = seen[seen.length - 1];
    assert.equal(last.path, "member/owner/jnt-status-upload/");
    assert.equal(last.form?.get("apply"), want);
    assert.equal(last.form?.get("token"), TOKEN);
    assert.ok(last.form?.get("file") instanceof File);
  }
  assert.equal((await send(new FormData())).status, 422);
  const big = new FormData();
  big.set("file", new File([new Uint8Array(4_400_001)], "big.xlsx"));
  assert.equal((await send(big)).status, 413);
  assert.equal(seen.length, 3, "nothing else reached Django");
  const tr = new FormData();
  tr.set("file", new File([new Uint8Array([1])], "a.xls")); tr.set("apply", "true");
  await send(tr, "jnt-tracking");
  assert.equal(seen[3].form?.get("apply"), null, "the tracking upload never forwards apply");
});

test("the Orders script swaps the toolbar on the Shipped filter only, with a preview then Apply flow", () => {
  const pack = readFileSync(path.join(PUBLIC, "js", "store-pack-orders.js"), "utf8");
  assert.match(pack, /S\.filter === "shipped" \? \[btn\("Download shipped orders", "no-btn-ghost", downloadStatus\), btn\("Upload delivery status", "no-btn-ghost", uploadStatus\)\] : \[btn\("Download J&T file", "no-btn-ghost", downloadJnt\), btn\("Upload J&T tracking", "no-btn-ghost", uploadJnt\)\]/);
  assert.match(pack, /D\.url\("\/jnt-status-export\/"\)/);
  assert.match(pack, /D\.url\("\/jnt-status-upload\/"\)/);
  assert.match(pack, /fd\.append\("apply", apply \? "true" : "false"\)/);
  assert.match(pack, /postStatus\(f, false\)/);
  assert.match(pack, /postStatus\(file, true\)/);
  assert.match(pack, /shipped-orders\.xlsx/);
  assert.match(pack, /btn\("Apply", "no-btn-primary"/);
  assert.match(pack, /btn\("Cancel", "no-btn-ghost"/);
  assert.match(pack, /to mark Delivered, /);
});
