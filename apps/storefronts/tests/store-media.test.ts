/* Command Center Media Library (ClickUp z8uq9m92fv, step 2c): the proxy allow-list (the dash's own paths, mapped to the owner router's), the multipart image
   upload through the proxy, and the module's rules (window.NOStoreMedia contract, house dropdown, no native select, no video upload, no innerHTML). Django is faked. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { ownerApi } from "../src/lib/owner-flow.ts";
import { planOf, type Plan } from "../src/lib/member-owner.ts";
import { commandCenterContent, ccModuleAssets } from "../src/views/sante/command-center.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex");
const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const plan = (method: string, p: string, body: unknown = {}): Plan | null => planOf(method, p.split("/"), {}, body);
const src = readFileSync(path.join(PUBLIC, "js", "store-media.js"), "utf8");

test("the media routes the module calls are on the allow-list and become the owner router's paths", () => {
  assert.equal(plan("GET", "media")?.path, "media");
  assert.equal(plan("POST", "media", { title: "A" })?.path, "media/add");
  assert.deepEqual(plan("POST", "media", { title: "A" })?.payload, { title: "A" });
  assert.equal(plan("POST", "media/reorder", { ids: ["a"] })?.path, "media/reorder");
  assert.equal(plan("PATCH", "media/mda_abc1", { title: "B" })?.path, "media/mda_abc1/update");
  assert.equal(plan("DELETE", "media/mda_abc1")?.path, "media/mda_abc1/delete");
  assert.equal(plan("POST", "media/mda_abc1/publish")?.path, "media/mda_abc1/publish");
  assert.equal(plan("POST", "media/mda_abc1/unpublish")?.path, "media/mda_abc1/unpublish");
  assert.equal(plan("DELETE", "media/mda_abc1/image")?.path, "media/mda_abc1/image/clear");
  assert.equal(plan("POST", "media/mda_abc1/image")?.path, "media/mda_abc1/image");
});

test("nothing else under media is allowed: no video token or attach, no GET of one asset, no odd ids or verbs", () => {
  for (const [m, p] of [["POST", "media/mda_abc1/video/token"], ["POST", "media/mda_abc1/video/attach"], ["GET", "media/mda_abc1"], ["PUT", "media"], ["DELETE", "media"],
    ["PATCH", "media/reorder"], ["DELETE", "media/add"], ["POST", "media/a b/publish"], ["POST", "media/mda_abc1/update"], ["POST", "media/mda_abc1/delete"], ["GET", "media/mda_abc1/image"]]) {
    assert.equal(plan(m, p), null, `${m} ${p}`);
  }
});

function dashOf(fetchImpl: unknown, url: string, init: RequestInit, token = TOKEN): Dash {
  return {
    site: SITE, now: new Date("2026-12-03T00:00:00Z"), appUrl: "",
    call: { request: new Request(url, init), host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: fetchImpl as never, log: () => {} },
  };
}

test("an image goes to Django as multipart with its kind; a missing, oversize or odd-kind file never reaches Django", async () => {
  const seen: { path: string; form: FormData | null }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    seen.push({ path: url.replace("http://api.test/storefront/v1/", ""), form: init.body instanceof FormData ? init.body : null });
    return Promise.resolve(Response.json({ id: "mda_abc1", title: "A" }, { status: 200 }));
  };
  const send = (fd: FormData, p = "media/mda_abc1/image") => ownerApi(dashOf(fetchImpl, `http://www.santetest.com/dashboard/store/api/${p}`, { method: "POST", body: fd }), p.split("/"));
  const ok = new FormData();
  ok.set("kind", "poster");
  ok.set("file", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "p.png", { type: "image/png" }));
  const res = await send(ok);
  assert.equal(res.status, 200);
  assert.equal(seen[0].path, "member/owner/media/mda_abc1/image/");
  assert.equal(seen[0].form?.get("kind"), "poster");
  assert.equal(seen[0].form?.get("token"), TOKEN);
  assert.equal(seen[0].form?.get("host"), "demo.negosyotest.com");
  assert.ok(seen[0].form?.get("file") instanceof File);
  const none = new FormData(); none.set("kind", "file");
  assert.equal((await send(none)).status, 422);
  const odd = new FormData(); odd.set("kind", "../x"); odd.set("file", new File([new Uint8Array([1])], "p.png"));
  assert.equal((await send(odd)).status, 422);
  const big = new FormData(); big.set("kind", "file"); big.set("file", new File([new Uint8Array(4_400_001)], "big.png"));
  assert.equal((await send(big)).status, 413);
  assert.equal(seen.length, 1, "nothing else reached Django");
});

test("a JSON media call goes to Django as a POST with the member's token in the body", async () => {
  const seen: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    seen.push({ path: url.replace("http://api.test/storefront/v1/", ""), body: JSON.parse(String(init.body)) });
    return Promise.resolve(Response.json({ status: "deleted" }, { status: 200 }));
  };
  const p = "media/mda_abc1";
  const res = await ownerApi(dashOf(fetchImpl, `http://www.santetest.com/dashboard/store/api/${p}`, { method: "DELETE" }), p.split("/"));
  assert.equal(res.status, 200);
  assert.equal(seen[0].path, "member/owner/media/mda_abc1/delete/");
  assert.equal(seen[0].body.token, TOKEN);
});

test("the module: the NOStoreMedia mount/unmount contract, the house dropdown, no native select left bare, no video upload, no innerHTML", () => {
  assert.match(src, /window\.NOStoreMedia = \{ mount: mount, unmount: unmount/);
  assert.match(src, /function mount\(panelEl, ctx\)/);
  assert.match(src, /D\.combo\(input, label\)/);
  assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
  assert.doesNotMatch(src, /NODash|NOShared|NOTus|XMLHttpRequest|D\.send|video\/token|video\/attach/);
  assert.doesNotMatch(src, /gold|#[Ff][Cc]/);
  assert.match(src, /\/image\/"/);
});

test("the module's pure helpers: a 4 MB picture cap, field checks, reorder and upsert", () => {
  const window: Record<string, unknown> = { NOOwner: {} };
  const context = vm.createContext({ window, document: { getElementById: () => null }, location: {}, console, Promise, FormData, fetch: () => Promise.reject(new Error("no")) });
  vm.runInContext(src, context, { filename: "store-media.js" });
  const u = (window.NOStoreMedia as { util: Record<string, (...a: unknown[]) => unknown> }).util;
  const MB = 1024 * 1024;
  assert.ok((u.imageCheck({ type: "image/png", size: 3 * MB }, "x") as { file?: unknown }).file);
  assert.match(String((u.imageCheck({ type: "image/png", size: 5 * MB }, "x") as { error: string }).error), /4 MB/);
  assert.match(String((u.imageCheck({ type: "image/gif", size: 10 }, "x") as { error: string }).error), /JPEG, PNG or WebP/);
  assert.match(String((u.imageCheck(null, "the image") as { error: string }).error), /Choose the image first/);
  const bad = u.buildAsset({ title: " ", category: "x", crop_ratio: "7:3" }, false) as { errors: Record<string, string> };
  assert.deepEqual(Object.keys(bad.errors).slice().sort(), ["category", "crop_ratio", "title"]);
  const good = u.buildAsset({ title: " Barley ", category: "promo", product_category: "", crop_ratio: "1:1", caption: "c" }, false) as { body: Record<string, unknown> };
  assert.deepEqual(JSON.parse(JSON.stringify(good.body)), { title: "Barley", category: "promo", product_category: null, crop_ratio: "1:1", caption: "c" });
  assert.deepEqual(JSON.parse(JSON.stringify(u.moved(["a", "b", "c"], "b", -1))), ["b", "a", "c"]);
  assert.equal(u.moved(["a", "b"], "a", -1), null);
  assert.equal(u.httpsUrl("http://x.test/a.png"), "");
  assert.equal(u.embedUrl("https://iframe.mediadelivery.net/embed/123/abcdefgh12"), "https://iframe.mediadelivery.net/embed/123/abcdefgh12");
  assert.equal(u.embedUrl("https://evil.test/embed/1/abcdefgh12"), "");
});

test("the media sheet is scoped to .ml-root and never gold", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-media.css"), "utf8");
  assert.match(css, /\.ml-root \.ml-input:focus/);
  assert.doesNotMatch(css, /gold|#c59a3b|#d4af37/i);
});

test("Command Center: the media item draws its panel and data-cc-mount NOStoreMedia, and the page loads its script and sheet", () => {
  const h = commandCenterContent(false).value;
  assert.match(h, /<div id="phq-sec-media" class="phq-sec" data-phq-sec="media" data-cc-mount="NOStoreMedia"[^>]*>[^]*?<div id="phq-media-panel"><\/div>/);
  assert.doesNotMatch(h.slice(h.indexOf('id="phq-sec-media"'), h.indexOf('id="phq-sec-product-information"')), /cc-soon/);
  assert.ok(ccModuleAssets().scripts.includes("js/store-media.js") && ccModuleAssets().styles.includes("css/pack-store-media.css"));
});
