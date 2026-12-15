/* Command Center 2f (ClickUp z8uq9m92fv): the Product Information editor in the store owner's Command Center. The ported scripts match the dash's (tests/pim-port.ts lists the few allowed
   differences), the proxy's allow-list (planOf) is exactly what the editor calls, an upload and a media file go through, and the module is wired into its Command Center slot. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi } from "../src/lib/owner-flow.ts";
import { PIM_KINDS, planOf } from "../src/lib/member-owner.ts";
import { PIM_UPLOAD_MAX_BYTES } from "../src/lib/owner-pim.ts";
import { CC_MODULES, ccModuleAssets, commandCenterContent } from "../src/views/sante/command-center.ts";
import { PIM_SCRIPTS, PIM_STYLES } from "../src/views/sante/command-center-pim.ts";
import { assetVersions } from "../src/lib/assets.ts";
import { DASH_JS, DASH_PIM_CSS, NAMES, PIM_BASE, PUBLIC_CSS, PUBLIC_JS, copyName, copyText, dashText, transform } from "./pim-port.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);

/* ---- the port ---- */
test("every ported script is its dash file plus the allowed differences, and nothing else", () => {
  for (const n of NAMES) assert.equal(copyText(n), transform(n, dashText(n)), n);
  assert.equal(readFileSync(PUBLIC_CSS, "utf8"), readFileSync(DASH_PIM_CSS, "utf8"), "store-pim.css is the dash pim.css");
});

test("the load order is the dash's (pim-dash.js SCRIPTS), the bridge first, and every file is in the asset list", () => {
  const dash = readFileSync(path.join(DASH_JS, "pim-dash.js"), "utf8");
  const listed = /var SCRIPTS = \[([^\]]*)\]/.exec(dash)?.[1].match(/"([^"]+)"/g)?.map((x) => x.slice(1, -1));
  assert.deepEqual(listed, NAMES);
  assert.deepEqual([...PIM_SCRIPTS], ["js/store-pim-dash.js", ...NAMES.map((n) => `js/${copyName(n)}`)]);
  const versions = assetVersions();
  for (const f of [...PIM_SCRIPTS, ...PIM_STYLES]) assert.ok(f in versions, f);
  assert.equal(new Set(PIM_SCRIPTS).size, PIM_SCRIPTS.length);
});

test("no ported script carries a dash-only helper, the video file upload, or an address outside the Command Center", () => {
  for (const n of NAMES) {
    const t = copyText(n);
    assert.doesNotMatch(t, /"\/product-information\//, n);
    assert.doesNotMatch(t, /NOPimVideo\./, n);
  }
  assert.match(readFileSync(path.join(PUBLIC_JS, "store-pim-dash.js"), "utf8"), /NOStorePim/);
});

/* ---- the proxy's allow-list ---- */
const plan = (method: string, p: string, query: Record<string, string> = {}, body: unknown = {}) => planOf(method, p.split("/"), query, body);

test("planOf: the editor's reads, writes and file read, and only those", () => {
  assert.deepEqual(plan("GET", "pim/me")?.path, "pim/c/me");
  assert.deepEqual(plan("GET", "pim/me")?.payload, { method: "GET", query: {} });
  assert.deepEqual(plan("GET", "pim/families", { q: "ab", status: "draft", evil: "x" })?.payload, { method: "GET", query: { q: "ab", status: "draft" } });
  assert.equal(plan("GET", "pim/variants/12/preview")?.path, "pim/c/variants/12/preview");
  assert.equal(plan("POST", "pim/families/3/status", {}, { status: "pending_review" })?.path, "pim/c/families/3/status");
  assert.deepEqual(plan("POST", "pim/families/3/status", {}, { status: "approved" })?.payload, { method: "POST", data: { status: "approved" } });
  assert.deepEqual(plan("PATCH", "pim/variants/9", {}, { name: "x" })?.payload, { method: "PATCH", data: { name: "x" } });
  assert.equal(plan("POST", "pim/families/3/new-variant")?.path, "pim/c/families/3/new-variant");
  assert.equal(plan("POST", "pim/variants/3/duplicate")?.path, "pim/c/variants/3/duplicate");
  assert.equal(plan("POST", "pim/bulk-assign")?.path, "pim/c/bulk-assign");
  assert.equal(plan("GET", "pim/media")?.path, "pim/c/media");
  assert.equal(plan("POST", "pim/media")?.path, "pim/c/media");
  assert.equal(plan("PATCH", "pim/media/4")?.path, "pim/c/media/4");
  const file = plan("GET", "pim/media/4/file");
  assert.equal(file?.path, "pim/c/media/4/file");
  assert.equal(file?.file, true);
  assert.equal(plan("POST", "pim/marketing-resources/5/file")?.path, "pim/u/marketing-resources/5/file");
  for (const kind of PIM_KINDS) {
    assert.equal(plan("GET", `pim/${kind}`)?.path, `pim/c/${kind}`, kind);
    assert.equal(plan("POST", `pim/${kind}`)?.path, `pim/c/${kind}`, kind);
    assert.equal(plan("GET", `pim/${kind}/7`)?.path, `pim/c/${kind}/7`, kind);
    assert.equal(plan("POST", `pim/${kind}/7/status`)?.path, `pim/c/${kind}/7/status`, kind);
  }
});

test("planOf: everything else of pim/ is refused, and the site is never a value of the browser", () => {
  for (const [m, p] of [["DELETE", "pim/families/3"], ["PUT", "pim/families/3"], ["GET", "pim"], ["GET", "pim/nothing"], ["GET", "pim/families/3/status"], ["POST", "pim/variants/3/new-variant"],
    ["POST", "pim/media/video/upload"], ["GET", "pim/media/4/video/status"], ["PATCH", "pim/me"], ["GET", "pim/families/3/4/5"], ["GET", "pim/families/a b"], ["POST", "pim/media/4/file"], ["GET", "pim/marketing-resources/5/file"]] as const) {
    assert.equal(plan(m, p), null, `${m} ${p}`);
  }
  assert.equal(plan("GET", "pim/me", {}, { host: "other.test", token: "x", site_id: "x" })?.payload.host, undefined);
});

/* ---- the proxy ---- */
type Seen = { path: string; json?: Record<string, unknown>; form?: FormData };
function fake(reply: (path: string) => Response) {
  const seen: Seen[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    seen.push(init.body instanceof FormData ? { path: route, form: init.body } : { path: route, json: init.body === undefined ? {} : JSON.parse(String(init.body)) });
    return Promise.resolve(reply(route));
  };
  return { seen, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, url: string, init: RequestInit = {}, token = TOKEN): Dash {
  return {
    site: SITE, now: new Date("2026-12-16T00:00:00Z"), appUrl: "",
    call: { request: new Request(url, init), host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl as never, log: () => {} },
  };
}
const API = "http://www.santetest.com/dashboard/store/api/";
const run = (f: ReturnType<typeof fake>, p: string, init: RequestInit = {}, token = TOKEN) => ownerApi(dashOf(f, API + p, init, token), p.split("?")[0].split("/"));

test("the proxy sends a read to member/owner/pim/c/ with the host and the member token, and gives Django's JSON back", async () => {
  const f = fake(() => Response.json({ rows: [{ id: 1 }], next: null }));
  const res = await run(f, "pim/families?q=ab&status=draft");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { rows: [{ id: 1 }], next: null });
  assert.equal(f.seen[0].path, "member/owner/pim/c/families");
  assert.deepEqual(f.seen[0].json, { method: "GET", query: { q: "ab", status: "draft" }, host: "demo.negosyotest.com", token: TOKEN });
});

test("the proxy passes a write's body, a refusal's fields, and Django's 404 as the one plain 404", async () => {
  const f = fake((p) => (p.endsWith("/status") ? Response.json({ error: { code: "invalid_transition", message: "No." } }, { status: 409 }) : Response.json({ error: { code: "not_found", message: "x" } }, { status: 404 })));
  const bad = await run(f, "pim/families/3/status", { method: "POST", body: JSON.stringify({ status: "published" }) });
  assert.equal(bad.status, 409);
  assert.deepEqual(f.seen[0].json, { method: "POST", data: { status: "published" }, host: "demo.negosyotest.com", token: TOKEN });
  const gone = await run(f, "pim/categories");
  assert.equal(gone.status, 404);
  assert.deepEqual(await gone.json(), { error: { code: "not_found", message: "Not found." } });
});

test("a signed-out browser is 401, an unknown path is 404 before anything is sent", async () => {
  const f = fake(() => Response.json({}));
  assert.equal((await run(f, "pim/me", {}, "")).status, 401);
  assert.equal((await run(f, "pim/nothing")).status, 404);
  assert.equal((await run(f, "pim/families/3", { method: "DELETE" })).status, 404);
  assert.equal(f.seen.length, 0);
});

test("an image or a PDF goes to Django as multipart with only the editor's fields; the host and token are the member's own", async () => {
  const f = fake(() => Response.json({ id: 4, name: "Pic" }, { status: 201 }));
  const form = new FormData();
  form.set("file", new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" }));
  form.set("name", "Pic"); form.set("restricted", "true"); form.set("host", "evil.test"); form.set("token", "stolen"); form.set("extra", "x");
  const res = await run(f, "pim/media", { method: "POST", body: form });
  assert.equal(res.status, 201);
  assert.equal(f.seen[0].path, "member/owner/pim/u/media");
  const sent = f.seen[0].form as FormData;
  assert.equal(sent.get("host"), "demo.negosyotest.com");
  assert.equal(sent.get("token"), TOKEN);
  assert.equal(sent.get("name"), "Pic");
  assert.equal(sent.get("restricted"), "true");
  assert.equal(sent.get("extra"), null);
  assert.ok(sent.get("file") instanceof File);
  const resource = new FormData();
  resource.set("file", new File([new Uint8Array([1])], "g.pdf", { type: "application/pdf" })); resource.set("kind", "file");
  assert.equal((await run(f, "pim/marketing-resources/5/file", { method: "POST", body: resource })).status, 201);
  assert.equal(f.seen[1].path, "member/owner/pim/u/marketing-resources/5/file");
});

test("an upload with no file, or one too large, is refused here and sends nothing", async () => {
  const f = fake(() => Response.json({}));
  const none = new FormData();
  none.set("name", "x");
  assert.equal((await run(f, "pim/media", { method: "POST", body: none })).status, 422);
  const big = new FormData();
  big.set("file", new File([new Uint8Array(PIM_UPLOAD_MAX_BYTES + 1)], "big.png", { type: "image/png" }));
  assert.equal((await run(f, "pim/media", { method: "POST", body: big })).status, 413);
  assert.equal(f.seen.length, 0);
});

test("a media row's bytes come back as the file (an image or a PDF), through the file route", async () => {
  const f = fake(() => new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), { status: 200, headers: { "Content-Type": "application/pdf" } }));
  const res = await run(f, "pim/media/4/file");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "application/pdf");
  assert.equal(new Uint8Array(await res.arrayBuffer()).length, 4);
  assert.equal(f.seen[0].path, "member/owner/pim/c/media/4/file");
});

/* ---- the module: the bridge's contract and its slot in the Command Center ---- */
class Node_ {
  children: Node_[] = []; attrs: Record<string, string> = {}; hidden = false; textContent = ""; className = ""; id = ""; parent: Node_ | null = null;
  classList = { add: (...c: string[]) => { for (const x of c) if (!this.className.split(" ").includes(x)) this.className = `${this.className} ${x}`.trim(); }, remove: (...c: string[]) => { this.className = this.className.split(" ").filter((x) => !c.includes(x)).join(" "); } };
  setAttribute(k: string, v: string) { this.attrs[k] = v; if (k === "id") this.id = v; if (k === "class") this.className = v; }
  appendChild(n: Node_) { n.parent?.children.splice(n.parent.children.indexOf(n), 1); n.parent = this; this.children.push(n); return n; }
  contains(n: Node_ | null): boolean { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
  addEventListener() {}
}
test("the bridge builds its frame at load and mounts into, and leaves, a Command Center panel (window.NOStorePim)", () => {
  const body = new Node_();
  const document = { createElement: () => new Node_(), body, addEventListener() {}, getElementById: () => null };
  const calls: string[] = [];
  const window: Record<string, unknown> = { addEventListener() {}, NOPim: { app: { start: () => calls.push("start"), clean: () => calls.push("clean"), dirty: () => false, show() {} }, thumbs: { page: { release: () => calls.push("release") } } } };
  const location = { search: "?pim=%2Fdashboard%2Fcommand-center%2Fproduct-information%2Ffamilies%2F&pimid=12", pathname: "/dashboard/command-center/" };
  const history = { pushState: (_a: unknown, _b: string, u: string) => calls.push(`push ${u}`), replaceState: (_a: unknown, _b: string, u: string) => calls.push(`replace ${u}`) };
  const context = vm.createContext({ window, document, location, history, URLSearchParams, console, Intl, Promise, fetch: () => Promise.reject(new Error("no")) });
  vm.runInContext(readFileSync(path.join(PUBLIC_JS, "store-pim-dash.js"), "utf8"), context, { filename: "store-pim-dash.js" });
  const pim = window.NOStorePim as { mount(p: Node_): void; unmount(): void };
  const where = (window.NOPimDash as { where(): { path: string; hash: string }; push(u: string, r?: boolean): void; urlOf(p: string): string });
  assert.deepEqual({ ...where.where() }, { path: `${PIM_BASE}families/`, hash: "#12" });
  where.push(`${PIM_BASE}categories/`);
  where.push(`${PIM_BASE}`, true);
  assert.equal(calls[0], "push /dashboard/command-center/?pim=%2Fdashboard%2Fcommand-center%2Fproduct-information%2Fcategories%2F#product-information");
  assert.equal(calls[1], "replace /dashboard/command-center/#product-information");
  assert.equal(where.urlOf("pim/families/?q=a"), "/dashboard/store/api/pim/families/?q=a");
  assert.equal(where.urlOf("me/"), "/dashboard/store/api/pim/me/");
  assert.equal(where.urlOf("../x"), "");
  assert.equal(where.urlOf("sites/x/pack/"), "");
  const panel = new Node_();
  calls.length = 0;
  pim.mount(panel);
  assert.ok(panel.className.includes("sms-app"));
  assert.equal(panel.children.length, 1);
  assert.equal(panel.children[0].id, "view-pim");
  assert.deepEqual(calls, ["start"]);
  pim.unmount();
  assert.ok(!panel.className.includes("sms-app"));
  assert.equal(panel.children.length, 0);
  assert.ok(calls.includes("clean") && calls.includes("release"));
});

test("Command Center: the Product Information item is its module, and the page carries its panel and its assets", () => {
  const slot = CC_MODULES["product-information"];
  assert.equal(slot?.global, "NOStorePim");
  assert.deepEqual([...(slot?.scripts ?? [])], [...PIM_SCRIPTS]);
  assert.deepEqual([...(slot?.styles ?? [])], [...PIM_STYLES]);
  const page = commandCenterContent(false).value;
  assert.match(page, /data-phq-sec="product-information"[^>]*data-cc-mount="NOStorePim"/);
  assert.match(page, /id="phq-product-information-panel"/);
  const assets = ccModuleAssets();
  for (const s of PIM_SCRIPTS) assert.ok(assets.scripts.includes(s), s);
  assert.ok(assets.styles.includes("css/store-pim.css"));
});
