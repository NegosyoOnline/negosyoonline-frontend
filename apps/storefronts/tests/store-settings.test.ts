/* Command Center > Store Settings (ClickUp z8uq9m92fv, step 2d): the owner's own Settings > Business and Settings > Payments pages of the dash. The proxy allow-list (the settings routes, nothing else, the
   dash's PATCH/DELETE/PUT told apart), the multipart badge and QR calls, the slot in the Command Center, the look (light-blue focus, no gold), and the real page scripts run in a vm with a fake Django:
   the tabs, the Business cards and an edit, the Payments methods, accounts and Xendit key. No secret is ever drawn. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi } from "../src/lib/owner-flow.ts";
import { planOf, type Plan } from "../src/lib/member-owner.ts";
import { CC_MODULES, ccModuleAssets } from "../src/views/sante/command-center.ts";
import { makeDocument } from "./dom.mjs";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const ACC = "pay_aaaaaaaaaaaaaaaaaaaa";
const plan = (method: string, p: string, query: Record<string, string> = {}, body: unknown = {}): Plan | null => planOf(method, p.split("/"), query, body);

/* ---- the allow-list ---- */
test("every settings call is on the allow-list and goes to the contract's path: the dash's PATCH, DELETE and PUT are told apart", () => {
  const cases: [string, string, string][] = [
    ["GET", "settings/site", "settings/site"],
    ["PATCH", "settings/site", "settings/site/update"],
    ["GET", "settings/business-profile", "settings/business-profile"],
    ["PATCH", "settings/business-profile", "settings/business-profile/update"],
    ["GET", "settings/business-profile/seal", "settings/business-profile/seal"],
    ["POST", "settings/business-profile/seal", "settings/business-profile/seal/upload"],
    ["DELETE", "settings/business-profile/seal", "settings/business-profile/seal/remove"],
    ["GET", "settings/payment-methods", "settings/payment-methods"],
    ["PATCH", "settings/payment-methods", "settings/payment-methods/update"],
    ["POST", "settings/payment-methods/accounts", "settings/payment-methods/accounts/add"],
    ["POST", `settings/payment-methods/accounts/${ACC}`, `settings/payment-methods/accounts/${ACC}/update`],
    ["DELETE", `settings/payment-methods/accounts/${ACC}`, `settings/payment-methods/accounts/${ACC}/remove`],
    ["POST", "settings/payment-methods/xendit", "settings/payment-methods/xendit/save"],
    ["DELETE", "settings/payment-methods/xendit", "settings/payment-methods/xendit/remove"],
  ];
  for (const [method, p, want] of cases) assert.equal(plan(method, p)?.path, want, `${method} ${p}`);
  assert.equal(plan("GET", "settings/business-profile/seal")?.file, true); // the badge is an image
});

test("anything else under settings is refused, and a site id from the browser is never read", () => {
  for (const [method, p] of [
    ["PUT", "settings/payment-methods/xendit"], ["GET", "settings/payment-methods/xendit"], ["POST", "settings/site"], ["DELETE", "settings/site"], ["GET", "settings/billing"],
    ["GET", "settings/sites/site_x/business-profile"], ["POST", "settings/payment-methods/accounts/a/b"], ["GET", "settings/payment-methods/accounts"], ["GET", "settings"], ["PATCH", "settings/business-profile/seal"],
    ["GET", "sites/site_x/business-profile"], ["POST", "settings/payment-methods/accounts/%2e%2e"], ["POST", "settings/payment-methods/accounts/a.b"],
  ] as const) assert.equal(plan(method, p), null, `${method} ${p}`);
});

test("a PATCH body is passed as it is (Django refuses a key it does not know), and the site is never added by the proxy", () => {
  const p = plan("PATCH", "settings/site", {}, { display_name: "Ana", site_id: "site_other" });
  assert.deepEqual(p?.payload, { display_name: "Ana", site_id: "site_other" });
});

/* ---- the proxy ---- */
type Reply = { status: number; body?: unknown; bytes?: Uint8Array; type?: string };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; json: Record<string, unknown> | null; form: FormData | null; auth: string | null }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/member/owner/", "").replace(/\/$/, "");
    const form = init.body instanceof FormData ? init.body : null;
    calls.push({ path: route, json: form || init.body === undefined ? null : JSON.parse(String(init.body)), form, auth: new Headers(init.headers).get("Authorization") });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    if (next.bytes) return Promise.resolve(new Response(next.bytes as unknown as BodyInit, { status: next.status, headers: { "Content-Type": next.type ?? "image/png" } }));
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, url: string, init: RequestInit = {}, token = TOKEN): Dash {
  return {
    site: SITE, now: new Date("2026-12-16T00:00:00Z"), appUrl: "",
    call: { request: new Request(url, init), host: "demo.negosyotest.com", visitor_ip: "203.0.113.5", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const api = (f: ReturnType<typeof fake>, p: string, init: RequestInit = {}, token = TOKEN) => ownerApi(dashOf(f, `http://www.santetest.com/dashboard/store/api/${p}`, init, token), p.split("?")[0].split("/"));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

test("a PATCH becomes a POST to .../update/ with host, token and the dash's fields; Django's error body is passed on", async () => {
  const f = fake({ "settings/site/update": [{ status: 200, body: { id: "site_1", display_name: "Ana" } }], "settings/business-profile/update": [{ status: 400, body: { error: { code: "invalid_request", message: "Some values are missing or invalid.", fields: { tin: ["Too long."] } } } }] });
  const ok = await api(f, "settings/site", { method: "PATCH", body: JSON.stringify({ display_name: "Ana" }) });
  assert.equal(ok.status, 200);
  assert.deepEqual(f.calls[0].json, { display_name: "Ana", host: "demo.negosyotest.com", token: TOKEN, visitor_ip: "203.0.113.5" });
  assert.equal(f.calls[0].auth, `Bearer ${secret}`);
  const bad = await api(f, "settings/business-profile", { method: "PATCH", body: JSON.stringify({ tin: "x" }) });
  assert.equal(bad.status, 400);
  assert.deepEqual((await bad.json()).error.fields, { tin: ["Too long."] });
});

test("the badge comes back as an image, a signed-out browser is 401, a call that is not on the list is 404 and reaches nothing", async () => {
  const f = fake({ "settings/business-profile/seal": [{ status: 200, bytes: PNG }] });
  const img = await api(f, "settings/business-profile/seal");
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("Content-Type"), "image/png");
  assert.equal(img.headers.get("X-Content-Type-Options"), "nosniff");
  assert.deepEqual(new Uint8Array(await img.arrayBuffer()), PNG);
  assert.equal((await api(f, "settings/site", {}, "")).status, 401);
  assert.equal((await api(f, "settings/payment-methods/xendit", { method: "PUT", body: "{}" })).status, 404);
  assert.equal((await api(f, "settings/nothing")).status, 404);
  assert.equal(f.calls.length, 1);
});

test("the badge upload is multipart: only the image goes on, with host, token and visitor_ip; a large file is refused here", async () => {
  const f = fake({ "settings/business-profile/seal/upload": [{ status: 200, body: { has_seal: true } }] });
  const form = new FormData();
  form.set("seal", new File([PNG], "seal.png", { type: "image/png" }));
  form.set("host", "evil.example"); form.set("token", "stolen"); form.set("extra", "x");
  const res = await api(f, "settings/business-profile/seal", { method: "POST", body: form });
  assert.equal(res.status, 200);
  const sent = f.calls[0].form!;
  assert.deepEqual([...sent.keys()].sort(), ["host", "seal", "token", "visitor_ip"]);
  assert.equal(sent.get("host"), "demo.negosyotest.com");
  assert.equal(sent.get("token"), TOKEN);
  const big = new FormData();
  big.set("seal", new File([new Uint8Array(2 * 1024 * 1024 + 1)], "big.png", { type: "image/png" }));
  const refused = await api(f, "settings/business-profile/seal", { method: "POST", body: big });
  assert.equal(refused.status, 400);
  assert.deepEqual((await refused.json()).error.fields, { seal: ["The file is too large. The limit is 2 MB."] });
  assert.equal(f.calls.length, 1);
});

test("an account form goes on with only the dash's five fields and its QR; Django's 404 is the neutral 404", async () => {
  const f = fake({ "settings/payment-methods/accounts/add": [{ status: 201, body: { id: ACC } }], [`settings/payment-methods/accounts/${ACC}/update`]: [{ status: 404, body: { error: { code: "not_found", message: "Not found." } } }] });
  const form = new FormData();
  for (const [k, v] of Object.entries({ kind: "bank", account_type: "savings", provider_name: "BDO", account_name: "Ana", account_number: "001", site: "other", is_admin: "1" })) form.set(k, v);
  form.set("qr", new File([PNG], "qr.png", { type: "image/png" }));
  assert.equal((await api(f, "settings/payment-methods/accounts", { method: "POST", body: form })).status, 201);
  assert.deepEqual([...f.calls[0].form!.keys()].sort(), ["account_name", "account_number", "account_type", "host", "kind", "provider_name", "qr", "token", "visitor_ip"]);
  const again = new FormData(); again.set("kind", "bank");
  const gone = await api(f, `settings/payment-methods/accounts/${ACC}`, { method: "POST", body: again });
  assert.equal(gone.status, 404);
  assert.equal((await gone.json()).error.code, "not_found");
});

/* ---- the slot in the Command Center and the look ---- */
test("Store Settings is the one slot of this step: its global, scripts in load order, and sheet; the other items are untouched", () => {
  const m = CC_MODULES["store-settings"]!;
  assert.equal(m.global, "NOStoreSettings");
  assert.deepEqual(m.scripts, ["js/store-settings-business.js", "js/store-settings-payments.js", "js/store-settings.js"]);
  assert.deepEqual(m.styles, ["css/pack-store-settings.css"]);
  assert.ok(ccModuleAssets().scripts.includes("js/store-settings.js"));
  for (const f of [...m.scripts, ...m.styles]) readFileSync(path.join(PUBLIC, f), "utf8");
});

test("the sheet is scoped to .sms-app, focus is the light blue and never gold, and no rule leaks to the page", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-settings.css"), "utf8");
  assert.doesNotMatch(css, /var\(--focus\)/);
  for (const m of css.matchAll(/:focus-visible[^{]*\{([^}]*)\}/g)) assert.doesNotMatch(m[1], /gold|D9A21B|F2C055/i);
  const bare = css.replace(/\/\*[^]*?\*\//g, "").split("\n").filter((l) => /^[.#a-z]/i.test(l) && l.includes("{") && !/^(\.sms-app|html\[data-theme="dark"\] \.sms-app|body\.acct-lock|@keyframes)/.test(l));
  assert.deepEqual(bare, []);
  assert.match(css, /\.set-tabs:not\(\[hidden\]\) \{ display: flex/); // the dash's horizontal settings menu
});

/* ---- the real scripts ---- */
type N = { parentNode: N | null; all(f: (n: N) => boolean, out?: N[]): N[]; textContent: string; fire(t: string, e?: Record<string, unknown>): { prevented: boolean }; attrs: Record<string, string>; tagName: string; value: string; checked: boolean; children: N[]; classList: { contains(c: string): boolean }; disabled: boolean; hidden: boolean; getAttribute(k: string): string | null; appendChild(n: N): N };
type Answer = { status: number; body?: unknown; image?: boolean };
const SITE_OUT = { id: "site_abc", template: "sante", template_label: "Santé", display_name: "Ana's Wellness", subdomain: "ana", host: "ana.negosyoonline.com", store_host: "ana.negosyoonline.com", business_name: "Ana Trading", contact_email: "ana@store.test", contact_mobile: "+639171234567", accent_color: "#173DB8", facebook_url: "", instagram_url: "", tiktok_url: "", held: false, created_at: "2026-11-01T00:00:00Z" };
const PROFILE = { business_name: "Ana Trading", registered_name: "Ana Trading Co.", tin: "123-456", dti_business_number: "DTI-1", bir_rsn: "", business_address: "1 Rizal St, Naga", complaints_contact_name: "", privacy_contact_email: "", shipping_processing_time: "1-2 days", shipping_metro_manila_estimate: "2-3 days", shipping_luzon_estimate: "3-5 days", shipping_visayas_estimate: "5-7 days", shipping_mindanao_estimate: "5-7 days", shipping_other_areas_estimate: "", shipping_estimates_confirmed: false, has_seal: false, updated_at: "2026-11-01T00:00:00Z" };
const METHODS = (over: Record<string, unknown> = {}) => ({ enabled: { direct: true, xendit: false }, available: { direct: true, xendit: false }, accounts: [{ id: ACC, kind: "bank", account_type: "savings", provider_name: "BDO", account_name: "Ana Santos", account_number_last4: "7890", account_number: "001234567890", has_qr: true }], xendit: { offered: true, configured: false, key_mode: "", webhook_url: "https://api.test/v1/webhooks/xendit/k1/", key_failed: false, key_failed_at: null }, ...over });

function browser(answers: (method: string, url: string, body: unknown) => Answer | undefined) {
  const doc = makeDocument() as unknown as { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; activeElement: unknown };
  const app = doc.createElement("div"); app.attrs["class"] = "sms-app"; doc.body.appendChild(app);
  const panel = doc.createElement("div"); panel.attrs.id = "phq-store-settings-panel"; app.appendChild(panel);
  doc.querySelectorAll = () => []; doc.querySelector = () => null;
  /* the stand-in's querySelector takes one selector; the payments dialog asks for "input, select" */
  const proto = Object.getPrototypeOf(app) as { querySelector(sel: string): N | null };
  proto.querySelector = function (this: N, sel: string) {
    const parts = sel.split(",").map((x) => x.trim());
    return this.all((n) => parts.some((p) => { const m = /^\[(\w+)='([^']*)'\]$/.exec(p); return m ? n.attrs[m[1]] === m[2] : p.toUpperCase() === n.tagName; }))[0] ?? null;
  };
  const calls: string[] = [], sent: unknown[] = [], toasts: string[] = [];
  const fetch = (url: string, opts: { method: string; body?: string | FormData }) => {
    const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
    const body = opts.body && !isForm ? JSON.parse(String(opts.body)) : isForm ? Object.fromEntries((opts.body as FormData).entries()) : null;
    calls.push(`${opts.method ?? "GET"} ${url.replace("/dashboard/store/api", "")}`); sent.push(body);
    const a = answers(opts.method ?? "GET", url.replace("/dashboard/store/api", "").replace(/\?.*/, ""), body) ?? { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    return Promise.resolve({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body ?? {}), blob: () => Promise.resolve({}) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, NOToast: (t: string) => toasts.push(t) };
  const context = vm.createContext({
    window, document: doc, location: { search: "", hash: "", pathname: "/", replace() {}, assign() {} }, history: { replaceState() {} }, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    console, URLSearchParams, Promise, Intl, Uint8Array, Date, Event: class { type: string; constructor(type: string) { this.type = type; } }, FormData,
    setTimeout: (fn: () => void, ms?: number) => { const t = setTimeout(fn, ms); t.unref(); return t; }, clearTimeout, requestAnimationFrame() {}, fetch, navigator: {},
  });
  (doc.body as unknown as { classList: unknown }).classList = { add() {}, remove() {}, contains: () => false };
  const run = (files: string[]) => { for (const f of files) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f }); };
  const mount = () => (window.NOStoreSettings as { mount(p: N, c: unknown): void }).mount(panel, { D: window.NOOwner });
  return { doc, window, panel, run, mount, calls, sent, toasts, text: () => panel.textContent };
}
const settle = () => new Promise((r) => setTimeout(r, 15));
const SCRIPTS = ["owner-dash.js", "store-settings-business.js", "store-settings-payments.js", "store-settings.js"];
function dashApi(over: { methods?: Answer; site?: Answer; profile?: Answer; patch?: Answer } = {}) {
  return (method: string, url: string, body: unknown): Answer | undefined => {
    const u = url.replace(/^\//, "").replace(/\/$/, "");
    if (u === "settings/site" && method === "GET") return over.site ?? { status: 200, body: SITE_OUT };
    if (u === "settings/business-profile" && method === "GET") return over.profile ?? { status: 200, body: PROFILE };
    if (u === "settings/site" && method === "PATCH") return over.patch ?? { status: 200, body: { ...SITE_OUT, ...(body as object) } };
    if (u === "settings/business-profile" && method === "PATCH") return { status: 200, body: { ...PROFILE, ...(body as object) } };
    if (u === "settings/payment-methods" && method === "GET") return over.methods ?? { status: 200, body: METHODS() };
    if (u === "settings/payment-methods" && method === "PATCH") return { status: 200, body: METHODS({ enabled: { direct: false, xendit: false } }) };
    if (u === "settings/payment-methods/xendit" && method === "POST") return { status: 200, body: METHODS({ xendit: { offered: true, configured: true, key_mode: "test", webhook_url: "https://api.test/v1/webhooks/xendit/k1/", key_failed: false, key_failed_at: null } }) };
    if (u === `settings/payment-methods/accounts/${ACC}` && method === "DELETE") return { status: 200, body: { removed: true } };
    return undefined;
  };
}
const tabs = (b: ReturnType<typeof browser>) => b.panel.all((n) => n.tagName === "A" && "data-ss-tab" in n.attrs);

test("the tabs are Business (the default) and Payments, in the dash's settings menu; Business reads the site and the profile through the proxy and draws the dash's cards", async () => {
  const b = browser(dashApi());
  b.run(SCRIPTS); b.mount(); await settle();
  assert.deepEqual(tabs(b).map((t) => t.textContent), ["Business", "Payments"]);
  assert.equal(tabs(b)[0].attrs["aria-current"], "page");
  assert.deepEqual(b.calls.slice(0, 2), ["GET /settings/site/", "GET /settings/business-profile/"]);
  const t = b.text();
  for (const s of ["Site readiness", "Business identity", "Customer contact", "Web address", "Legal page details", "Delivery estimates and Shipping Policy", "Ana Trading", "ana@store.test", "+63 917 123 4567", "ana.negosyoonline.com"]) assert.ok(t.includes(s), s);
  assert.ok(t.includes("TIN") && t.includes("Private"));
  assert.ok(!b.calls.some((c) => /sites\/site_abc|site_id/.test(c)), "the browser never sends a site id");
});

test("an edit goes out as ONE PATCH to the right route with only its own keys and draws what Django returns", async () => {
  const b = browser(dashApi());
  b.run(SCRIPTS); b.mount(); await settle();
  const edit = b.doc.getElementById("bs-edit-site")!;
  edit.fire("click"); await settle();
  const dlg = b.doc.getElementById("bs-dlg")!;
  assert.ok(dlg, "the dialog opens inside the Store Settings frame");
  assert.ok(dlg.parentNode && dlg.parentNode.attrs["class"].includes("acct-overlay"));
  const input = b.doc.getElementById("bs-f-display_name")!;
  input.value = "Ana's Store";
  dlg.all((n) => n.tagName === "FORM")[0].fire("submit"); await settle();
  assert.ok(b.calls.includes("PATCH /settings/site/"));
  assert.deepEqual(b.sent[b.calls.findIndex((c) => c.startsWith("PATCH"))], { display_name: "Ana's Store" });
  assert.ok(b.text().includes("Ana's Store"));
  assert.ok(b.toasts.includes("Saved"));
  assert.equal(b.doc.getElementById("bs-dlg"), null);
});

test("a site that answers 404 draws the dash's 'not available' state and nothing else", async () => {
  const b = browser(dashApi({ site: { status: 404, body: { error: { code: "not_found", message: "Not found." } } }, profile: { status: 404, body: {} } }));
  b.run(SCRIPTS); b.mount(); await settle(); await settle();
  assert.ok(b.text().includes("This site is not available."));
});

test("Payments: the Payments tab reads the methods; the account shows its last four digits only; the Xendit card shows no key; removing needs a second tap", async () => {
  const b = browser(dashApi());
  b.run(SCRIPTS); b.mount(); await settle();
  tabs(b)[1].fire("click", {}); await settle();
  assert.equal(tabs(b)[1].attrs["aria-current"], "page");
  assert.ok(b.calls.includes("GET /settings/payment-methods/"));
  const t = b.text();
  for (const s of ["Payment methods at checkout", "Bank and e-wallet accounts", "Xendit", "ending 7890", "Add Xendit key", "Webhook URL"]) assert.ok(t.includes(s), s);
  assert.ok(!t.includes("001234567890"), "the full number is never drawn");
  assert.ok(!b.panel.all((n) => n.tagName === "INPUT" && n.attrs.type === "password").length, "no key field until the form opens");
  assert.ok(!b.doc.getElementById("bs-root"), "the Business page was unmounted");
  const del = b.panel.all((n) => n.tagName === "BUTTON" && n.textContent === "Remove")[0];
  del.fire("click"); await settle();
  assert.equal(del.textContent, "Confirm remove");
  assert.ok(!b.calls.some((c) => c.startsWith("DELETE")), "nothing is sent on the first tap");
  del.fire("click"); await settle();
  assert.ok(b.calls.includes(`DELETE /settings/payment-methods/accounts/${ACC}/`));
});

test("the Xendit key is write-only: sent once as a POST, the field is emptied, and nothing the answer holds is drawn as a key", async () => {
  const b = browser(dashApi());
  b.run(SCRIPTS); b.mount(); await settle();
  tabs(b)[1].fire("click", {}); await settle();
  b.panel.all((n) => n.tagName === "BUTTON" && n.textContent === "Add Xendit key")[0].fire("click"); await settle();
  const key = b.panel.all((n) => n.tagName === "INPUT" && n.attrs.name === "api_key")[0], tok = b.panel.all((n) => n.tagName === "INPUT" && n.attrs.name === "webhook_token")[0];
  assert.equal(key.attrs.type, "password");
  key.value = "xnd_development_secretkeyvalue1"; tok.value = "whsec-token-1";
  const form = b.panel.all((n) => n.tagName === "FORM")[0];
  form.fire("submit"); await settle();
  assert.ok(b.calls.includes("POST /settings/payment-methods/xendit/"), "a POST: the proxy takes no PUT");
  assert.deepEqual(b.sent[b.calls.indexOf("POST /settings/payment-methods/xendit/")], { api_key: "xnd_development_secretkeyvalue1", webhook_token: "whsec-token-1" });
  assert.equal(key.value, "");
  assert.equal(tok.value, "");
  assert.ok(!b.text().includes("xnd_development"));
});

test("unmount removes everything it drew, and mounting again starts clean", async () => {
  const b = browser(dashApi());
  b.run(SCRIPTS); b.mount(); await settle();
  (b.window.NOStoreSettings as { unmount(): void }).unmount();
  assert.equal(b.panel.children.length, 0);
  b.mount(); await settle();
  assert.equal(tabs(b).length, 2);
  assert.ok(b.text().includes("Business identity"));
});
