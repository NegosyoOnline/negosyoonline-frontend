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
import { createRequire } from "node:module";
import nextConfig from "../next.config.ts";
import { SITE } from "./site.ts";

type Rule = { source: string; headers: { key: string; value: string }[] };
const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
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
  assert.equal(plan("POST", "media/mda_abc1/image/token", { kind: "file", content_type: "image/jpeg" })?.path, "media/mda_abc1/image/token");
  assert.deepEqual(plan("POST", "media/mda_abc1/image/token", { kind: "file", content_type: "image/jpeg" })?.payload, { kind: "file", content_type: "image/jpeg" });
  assert.equal(plan("POST", "media/mda_abc1/image/attach", { kind: "poster", url: "https://x.test/a.jpg" })?.path, "media/mda_abc1/image/attach");
  assert.equal(plan("GET", "media/mda_abc1/image/token"), null);
  assert.equal(plan("POST", "media/mda_abc1/image/other"), null);
});

test("the video upload's two calls are allowed: the short-lived token and the attach, with the body passed as sent", () => {
  assert.equal(plan("POST", "media/mda_abc1/video/token")?.path, "media/mda_abc1/video/token");
  assert.equal(plan("POST", "media/mda_abc1/video/attach", { url: "https://x.test/a.mp4" })?.path, "media/mda_abc1/video/attach");
  assert.deepEqual(plan("POST", "media/mda_abc1/video/attach", { video_id: "abcdefgh12" })?.payload, { video_id: "abcdefgh12" });
  assert.equal(plan("GET", "media/mda_abc1/video/token"), null);
});

test("nothing else under media is allowed: no GET of one asset, no odd ids or verbs", () => {
  for (const [m, p] of [["POST", "media/mda_abc1/video/other"], ["POST", "media/mda_abc1/video"], ["POST", "media/reorder/video/token"], ["GET", "media/mda_abc1"], ["PUT", "media"], ["DELETE", "media"],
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
  assert.doesNotMatch(src, /NODash|NOShared|D\.send/);
  assert.match(src, /video\/token/);
  assert.match(src, /video\/attach/);
  assert.match(src, /window\.NOTus\.upload/);
  assert.doesNotMatch(src, /vercel_blob_rw|BLOB_READ_WRITE|Bearer/); // only the short-lived client token the API names ever reaches the page
  assert.doesNotMatch(src, /gold|#[Ff][Cc]/);
  assert.match(src, /\/image\/token\//);
});

test("the module's pure helpers: a 10 MB picture cap, field checks, reorder and upsert", () => {
  const window: Record<string, unknown> = { NOOwner: {} };
  const context = vm.createContext({ window, document: { getElementById: () => null }, location: {}, console, Promise, FormData, fetch: () => Promise.reject(new Error("no")) });
  vm.runInContext(src, context, { filename: "store-media.js" });
  const u = (window.NOStoreMedia as { util: Record<string, (...a: unknown[]) => unknown> }).util;
  const MB = 1024 * 1024;
  assert.ok((u.imageCheck({ type: "image/png", size: 9 * MB }, "x") as { file?: unknown }).file);
  assert.match(String((u.imageCheck({ type: "image/png", size: 11 * MB }, "x") as { error: string }).error), /10 MB/);
  assert.match(String((u.imageCheck({ type: "image/gif", size: 10 }, "x") as { error: string }).error), /JPEG, PNG or WebP/);
  assert.match(String((u.imageCheck(null, "the image") as { error: string }).error), /Choose the image first/);
  const bad = u.buildAsset({ title: " ", category: "x", crop_ratio: "7:3" }) as { errors: Record<string, string> };
  assert.deepEqual(Object.keys(bad.errors).slice().sort(), ["caption", "category", "crop_ratio", "title"]);
  const good = u.buildAsset({ title: " Barley ", category: "promo", product_category: "", crop_ratio: "1:1", caption: "c" }) as { body: Record<string, unknown> };
  assert.deepEqual(JSON.parse(JSON.stringify(good.body)), { title: "Barley", category: "promo", product_category: null, crop_ratio: "1:1", caption: "c" });
  assert.deepEqual(JSON.parse(JSON.stringify(u.moved(["a", "b", "c"], "b", -1))), ["b", "a", "c"]);
  assert.equal(u.moved(["a", "b"], "a", -1), null);
  assert.equal(u.httpsUrl("http://x.test/a.png"), "");
  assert.equal(u.embedUrl("https://iframe.mediadelivery.net/embed/123/abcdefgh12"), "https://iframe.mediadelivery.net/embed/123/abcdefgh12");
  assert.equal(u.embedUrl("https://evil.test/embed/1/abcdefgh12"), "");
});

test("the list rows show a picture (thumb, then poster, then an image's file), https or the local stand-in only, and no other host", () => {
  const window: Record<string, unknown> = { NOOwner: {} };
  const context = vm.createContext({ window, document: { getElementById: () => null }, location: {}, console, Promise, FormData, fetch: () => Promise.reject(new Error("no")) });
  vm.runInContext(src, context, { filename: "store-media.js" });
  const u = (window.NOStoreMedia as { util: Record<string, (...a: unknown[]) => string> }).util;
  const T = "https://abc.public.blob.vercel-storage.com/t.jpg", P = "https://abc.public.blob.vercel-storage.com/p.jpg", F = "https://abc.public.blob.vercel-storage.com/f.jpg";
  assert.equal(u.picture({ asset_type: "image", thumb_url: T, poster_url: P, file_url: F }), T);
  assert.equal(u.picture({ asset_type: "video", thumb_url: null, poster_url: P, file_url: F }), P);
  assert.equal(u.picture({ asset_type: "image", thumb_url: null, poster_url: null, file_url: F }), F);
  assert.equal(u.picture({ asset_type: "video", thumb_url: null, poster_url: null, file_url: F }), "");
  assert.equal(u.picture({ asset_type: "image", thumb_url: "http://127.0.0.1:8392/b4/a-t.jpg" }), "http://127.0.0.1:8392/b4/a-t.jpg");
  assert.equal(u.picture({ asset_type: "image", thumb_url: "http://evil.test/a.jpg", file_url: "javascript:alert(1)" }), "");
  assert.match(src, /D\.el\("img", \{ "class": "ml-thumb"/);
});

test("the list is the page; adding and editing open the window over it, with no inline form and no manual width, height, duration or thumbnail control", () => {
  assert.match(src, /function render\(\) \{[^}]*r\.appendChild\(listCard\(\)\);\s*\}/);
  assert.match(src, /btn\("Add media", "primary", function \(\) \{ S\.confirm = ""; openModal\(null\); \}\)/);
  assert.match(src, /openModal\(a\); \}\);/);
  assert.doesNotMatch(src, /input\("text", "(width|height|duration_seconds)"|newCard|editCard|imageControl|Thumbnail \(optional\)|Clear thumbnail/);
  assert.equal((src.match(/listCard\(\)/g) || []).length, 2); /* the definition and the one call */
});

/* ---- the Upload asset / Edit asset window (ClickUp z8uq9muqth) ---- */
type U = Record<string, (...a: unknown[]) => unknown>;
function util(): U {
  const window: Record<string, unknown> = { NOOwner: {} };
  const context = vm.createContext({ window, document: { getElementById: () => null }, location: {}, console, Promise, FormData, DataView, ArrayBuffer, fetch: () => Promise.reject(new Error("no")) });
  vm.runInContext(src, context, { filename: "store-media.js" });
  return (window.NOStoreMedia as { util: U }).util;
}
const plain = (x: unknown) => JSON.parse(JSON.stringify(x));

test("the publish gate: title, caption and the cropped picture; a video also its MP4; an edit needs no file", () => {
  const u = util(), pic = { size: 1 }, mp4 = { size: 1 };
  assert.equal(u.ready({ title: "A", caption: "c", type: "image", image: null }), false);
  assert.equal(u.ready({ title: "A", caption: "c", type: "image", image: pic }), true);
  assert.equal(u.ready({ title: " ", caption: "c", type: "image", image: pic }), false);
  assert.equal(u.ready({ title: "A", caption: "  ", type: "image", image: pic }), false);
  assert.equal(u.ready({ title: "A", caption: "c", type: "video", image: pic, video: null }), false, "a video needs its MP4");
  assert.equal(u.ready({ title: "A", caption: "c", type: "video", image: null, video: mp4 }), false, "and its cropped poster");
  assert.equal(u.ready({ title: "A", caption: "c", type: "video", image: pic, video: mp4 }), true);
  assert.equal(u.ready({ title: "A", caption: "c", editing: true, type: "video" }), true);
  assert.equal(u.ready({ title: "", caption: "c", editing: true, type: "image" }), false);
});

test("the crop ratio and the cropped size go to the API: the frame table, the draft body and the edit body", () => {
  const u = util();
  assert.deepEqual(plain(u.frames), {
    "4:5": { n: 0.8, w: 1080, h: 1350, label: "4:5 Portrait" }, "1:1": { n: 1, w: 1080, h: 1080, label: "1:1 Square" },
    "9:16": { n: 0.5625, w: 1080, h: 1920, label: "9:16 Vertical" }, "16:9": { n: 16 / 9, w: 1920, h: 1080, label: "16:9 Landscape" },
  });
  const body = { title: "T", category: "ad", product_category: null, crop_ratio: "9:16", caption: "c" };
  assert.deepEqual(plain(u.createBody(body, { type: "video", width: 1080, height: 1920, duration: 32 })),
    { title: "T", asset_type: "video", category: "ad", crop_ratio: "9:16", caption: "c", width: 1080, height: 1920, duration_seconds: 32 });
  assert.deepEqual(plain(u.createBody({ ...body, product_category: "barley", crop_ratio: "1:1" }, { type: "image", width: 1080, height: 1080, duration: 0 })),
    { title: "T", asset_type: "image", category: "ad", crop_ratio: "1:1", caption: "c", width: 1080, height: 1080, product_category: "barley" });
  assert.deepEqual(plain(u.patchBody(body, { image: null, video: null })), { title: "T", category: "ad", product_category: null, caption: "c" }, "no new picture: the stored frame is untouched");
  assert.deepEqual(plain(u.patchBody(body, { image: {}, video: {}, width: 1080, height: 1920, duration: 12 })),
    { title: "T", category: "ad", product_category: null, caption: "c", crop_ratio: "9:16", width: 1080, height: 1920, duration_seconds: 12 });
});

function doer(log: string[], fail: string[] = [], videoMessage = "The video did not upload.") {
  const ok = (data: unknown = { id: "mda_abc1", title: "T" }) => Promise.resolve({ ok: true, status: 200, data });
  return {
    stale: () => false,
    create: (b: unknown) => { log.push("create:" + (b as { asset_type: string }).asset_type); return fail.includes("create") ? Promise.resolve({ ok: false, status: 422, data: {} }) : ok(); },
    patch: () => { log.push("patch"); return ok(); },
    image: (_id: string, kind: string) => { log.push("image:" + kind); return fail.includes("image") ? Promise.resolve({ ok: false, status: 413, data: {} }) : ok(); },
    video: () => { log.push("video"); return Promise.resolve(fail.includes("video") ? { ok: false, message: videoMessage } : { ok: true, asset: { id: "mda_abc1", title: "T" } }); },
    publish: () => { log.push("publish"); return fail.includes("publish") ? Promise.resolve({ ok: false, status: 400, data: {} }) : ok({ id: "mda_abc1", title: "T", published: true }); },
  };
}

test("publish order: an image is draft, picture, publish; a video is draft, poster, video, publish", async () => {
  const u = util(), run = u.runAdd as (x: unknown, v: unknown) => Promise<{ ok?: boolean; asset?: { published?: boolean } }>;
  const a: string[] = [];
  const r1 = await run(doer(a), { body: { asset_type: "image" }, kind: "file", image: {}, video: null });
  assert.deepEqual(a, ["create:image", "image:file", "publish"]);
  assert.equal(r1.ok, true); assert.equal(r1.asset?.published, true);
  const b: string[] = [];
  await run(doer(b), { body: { asset_type: "video" }, kind: "poster", image: {}, video: {} });
  assert.deepEqual(b, ["create:video", "image:poster", "video", "publish"]);
});

test("a failed step leaves the draft: nothing after it runs, and the result names the step", async () => {
  const u = util(), run = u.runAdd as (x: unknown, v: unknown) => Promise<{ ok?: boolean; stage?: string; id?: string; message?: string }>;
  const a: string[] = [];
  const picture = await run(doer(a, ["image"]), { body: { asset_type: "image" }, kind: "file", image: {}, video: null });
  assert.deepEqual(a, ["create:image", "image:file"]);
  assert.equal(picture.ok, false); assert.equal(picture.stage, "image"); assert.equal(picture.id, "mda_abc1");
  const b: string[] = [];
  const clip = await run(doer(b, ["video"]), { body: { asset_type: "video" }, kind: "poster", image: {}, video: {} });
  assert.deepEqual(b, ["create:video", "image:poster", "video"], "no publish after a failed upload");
  assert.equal(clip.stage, "video"); assert.equal(clip.message, "The video did not upload.");
  const c: string[] = [];
  const pub = await run(doer(c, ["publish"]), { body: { asset_type: "image" }, kind: "file", image: {}, video: null });
  assert.equal(pub.stage, "publish"); assert.equal(pub.id, "mda_abc1");
  const d: string[] = [];
  const none = await run(doer(d, ["create"]), { body: { asset_type: "image" }, kind: "file", image: {}, video: null });
  assert.deepEqual(d, ["create:image"]); assert.equal(none.stage, "create");
});

test("an edit saves the fields, then replaces only what was chosen, and never publishes", async () => {
  const u = util(), run = u.runEdit as (x: unknown, v: unknown) => Promise<{ ok?: boolean }>;
  const a: string[] = [];
  await run(doer(a), { id: "mda_abc1", asset: { id: "mda_abc1", title: "T" }, body: {}, kind: "poster", image: {}, video: {} });
  assert.deepEqual(a, ["patch", "image:poster", "video"]);
  const b: string[] = [];
  await run(doer(b), { id: "mda_abc1", asset: { id: "mda_abc1", title: "T" }, body: {}, kind: "file", image: null, video: null });
  assert.deepEqual(b, ["patch"]);
});

test("the clip's length is read from its mvhd header (version 0 and 1), and 0 when unreadable", () => {
  const u = util();
  const box = (type: string, payload: Uint8Array) => { const b = new Uint8Array(8 + payload.length), v = new DataView(b.buffer); v.setUint32(0, b.length); for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i); b.set(payload, 8); return b; };
  const mvhd0 = new Uint8Array(100), v0 = new DataView(mvhd0.buffer); v0.setUint32(12, 1000); v0.setUint32(16, 32_400);
  const moov0 = box("moov", box("mvhd", mvhd0));
  assert.equal(u.mvhdSeconds(moov0.buffer, 8), 32);
  const mvhd1 = new Uint8Array(112), v1 = new DataView(mvhd1.buffer); mvhd1[0] = 1; v1.setUint32(20, 600); v1.setUint32(28, 6000);
  assert.equal(u.mvhdSeconds(box("moov", box("mvhd", mvhd1)).buffer, 8), 10);
  assert.equal(u.mvhdSeconds(box("moov", box("free", new Uint8Array(40))).buffer, 8), 0);
  assert.equal(u.mvhdSeconds(new ArrayBuffer(4), 8), 0);
});

test("the window: Image | Video switch hidden on edit, titles and buttons, Delete in the footer, no autofocus", () => {
  assert.match(src, /u\.seg\.hidden = edit;/);
  assert.match(src, /edit \? "Edit asset" : "Upload asset"/);
  assert.match(src, /btn\(edit \? "Save changes" : "Publish", "primary"/);
  assert.match(src, /if \(edit\) \{\s*u\.del = btn\("Delete", "danger"/);
  assert.match(src, /u\.del\.textContent = "Confirm delete"/); /* the existing two-step delete confirm */
  assert.match(src, /stripOf\("Current file"\)/);
  assert.match(src, /stripOf\("Current poster"\)/);
  assert.match(src, /Uploading — don't close this window/);
  assert.match(src, /No poster chosen yet/);
  assert.match(src, /No image chosen yet/);
  assert.match(src, /"Choose the frame"/);
  assert.match(src, /"Apply crop"/);
  assert.match(src, /btn\("Back", "ghost"/);
  assert.doesNotMatch(src, /autofocus/i);
  assert.equal((src.match(/\.focus\(\)/g) || []).length, 1); /* only a failed save focuses the first invalid field (K6) */
  assert.doesNotMatch(src, /funnel|best_for|extraFields/i); /* Coach Ed 2026-12-18: no funnel, no "Best for" */
});

test("Esc closes the crop step first, then the window; nothing closes while a save runs", () => {
  const key = src.slice(src.indexOf("function onKey(e)"), src.indexOf("function openModal"));
  assert.ok(key.indexOf("m.crop.ov.hidden") < key.indexOf("closeModal()"));
  assert.match(key, /if \(!m\.busy\) closeModal\(\)/);
  assert.match(src, /document\.addEventListener\("keydown", KEYS\)/);
});

test("the hints are true: images 10 MB (direct to the store), a video has no size cap of ours (Coach Ed, 2026-12-19)", () => {
  assert.match(src, /JPG, PNG or WebP up to 10 MB\. You choose the 4:5, 1:1, 9:16 or 16:9 frame in the crop step\./);
  assert.match(src, /return "MP4, 1080p H\.264 recommended\."/);
  assert.doesNotMatch(src, /VIDEO_MAX|up to 50 MB|larger than 50 MB/);
  assert.match(src, /Infinity, "Choose the video first\."/);
  assert.doesNotMatch(src, /150 MB|4 MB/);
  assert.match(src, /Becomes the download filename members see\./);
  assert.match(src, /Members copy this as-is\. Keep it compliant — no income promises\./);
  assert.match(src, /This is the card image\. It goes through the same crop step as a normal image, and its frame becomes the video's frame\./);
});

test("the media sheet is scoped to .ml-root and never gold", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-media.css"), "utf8");
  assert.match(css, /\.ml-root \.ml-input:focus/);
  assert.doesNotMatch(css.replace(/\/\*[^]*?\*\//g, "").split("\n").filter((l) => /:focus/.test(l)).join("\n"), /--link|6C8CFF/i); /* K6: no blue focus border or ring */
  assert.doesNotMatch(css, /gold|#c59a3b|#d4af37/i);
});

test("Command Center: the media item draws its panel and data-cc-mount NOStoreMedia, and the page loads its script and sheet", () => {
  const h = commandCenterContent(false).value;
  assert.match(h, /<div id="phq-sec-media" class="phq-sec" data-phq-sec="media" data-cc-mount="NOStoreMedia"[^>]*>[^]*?<div id="phq-media-panel"><\/div>/);
  assert.doesNotMatch(h.slice(h.indexOf('id="phq-sec-media"'), h.indexOf('id="phq-sec-product-information"')), /cc-soon/);
  assert.ok(ccModuleAssets().scripts.includes("js/cropper.min.js") && ccModuleAssets().scripts.indexOf("js/cropper.min.js") < ccModuleAssets().scripts.indexOf("js/store-media.js"));
  assert.ok(ccModuleAssets().styles.includes("css/cropper.min.css") && ccModuleAssets().styles.indexOf("css/cropper.min.css") < ccModuleAssets().styles.indexOf("css/pack-store-media.css"));
  assert.ok(ccModuleAssets().scripts.includes("js/store-media.js") && ccModuleAssets().scripts.indexOf("js/store-tus.js") < ccModuleAssets().scripts.indexOf("js/store-media.js") && ccModuleAssets().styles.includes("css/pack-store-media.css"));
});

test("the Command Center path alone may send a video to the media store and Bunny's TUS host; every other path keeps its own policy", async () => {
  const rules = (await nextConfig.headers!()) as Rule[];
  const csps = rules.filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy"));
  const hit = csps.filter((r) => pathToRegexp(r.source).test("/dashboard/command-center/"));
  assert.equal(hit.length, 1, "one policy only");
  assert.equal(hit[0].source.startsWith("/:path("), false, "not the default rule");
  const csp = hit[0].headers.find((h) => h.key === "Content-Security-Policy")!.value;
  assert.match(csp, /connect-src 'self' https:\/\/vercel\.com https:\/\/video\.bunnycdn\.com(;|$)/);
  assert.match(csp, /frame-src [^;]*https:\/\/iframe\.mediadelivery\.net(;| |$)/); // 2b's Training preview also frames YouTube and Vimeo here
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /facebook|media-src/);
  assert.equal(csp.match(/blob:/g)?.length, 1); // 2d Store Settings: the QR crop image, nothing else
  assert.match(csp, /img-src 'self' data: blob: /);
  assert.equal(pathToRegexp(csps[0].source).test("/dashboard/command-center"), false, "the bare path too is off the default rule");
  for (const path of ["/dashboard/", "/dashboard/partnership/", "/dashboard/store-orders/", "/dashboard/command-center/x/", "/dashboard/media/", "/"]) {
    for (const r of csps.filter((r) => pathToRegexp(r.source).test(path))) {
      assert.doesNotMatch(r.headers.find((h) => h.key === "Content-Security-Policy")!.value, /vercel\.com|bunnycdn/, path);
    }
  }
});

test("media form fix round: every select goes through the house combo, the house-dropdown sheet loads before the media sheet on the Command Center, and file inputs get the dash upload button", () => {
  /* the selects: field() hands every SELECT to D.combo, and the form builds only selects through select() */
  assert.match(src, /if \(input\.tagName === "SELECT" && D\.combo\) D\.combo\(input, label\)/);
  assert.equal((src.match(/document\.createElement\("select"\)|D\.el\("select"/g) || []).length, 1, "one select factory");
  /* the sheets */
  const styles = ccModuleAssets().styles;
  assert.ok(styles.indexOf("css/pack-combo.css") >= 0 && styles.indexOf("css/pack-combo.css") < styles.indexOf("css/pack-store-media.css"));
  assert.ok(styles.includes("css/pack-file.css"));
  const combo = readFileSync(path.join(PUBLIC, "css", "pack-combo.css"), "utf8");
  for (const sel of [".ib-combo-native", ".ib-combo-box", ".ib-combo-panel", ".ib-combo-opt", ".ib-combo-caret"]) assert.ok(combo.includes(`.sms-app ${sel}`) || combo.includes(sel), sel);
  assert.match(combo, /\.ib-combo \.ib-combo-native \{[^}]*opacity: 0/); /* the native box is hidden, no repeated text */
  /* the house dropdown is one copy: the owner pages load it, and pack-store-orders.css no longer repeats it */
  assert.doesNotMatch(readFileSync(path.join(PUBLIC, "css", "pack-store-orders.css"), "utf8"), /\.ib-combo-panel/);
  /* the media sheet no longer forces the browser's own select look */
  assert.doesNotMatch(readFileSync(path.join(PUBLIC, "css", "pack-store-media.css"), "utf8"), /select\.ml-input \{ appearance: auto/);
  /* the file inputs: the dash's filled upload button, light-blue focus */
  const file = readFileSync(path.join(PUBLIC, "css", "pack-file.css"), "utf8");
  assert.match(file, /input\[type="file"\]::file-selector-button \{[^}]*background: var\(--primary\)/);
  assert.doesNotMatch(file.replace(/\/\*[^]*?\*\//g, ""), /--link|6C8CFF/i); /* K6: no blue */
  assert.doesNotMatch(file, /gold|#c59a3b|#d4af37/i);
  assert.match(src, /fileInput\(name, accept\) \{ return D\.el\("input", \{ "class": "ml-input", type: "file"/);
});

test("the other Command Center panels with a file input load the dash upload button sheet (Academy, Store Settings)", () => {
  const mods = ccModuleAssets();
  assert.ok(mods.styles.indexOf("css/pack-file.css") < mods.styles.indexOf("css/pack-store-training.css"));
  assert.ok(mods.styles.indexOf("css/pack-file.css") < mods.styles.indexOf("css/pack-store-settings.css"));
});

test("K6: opening Add media or Edit focuses nothing; only a failed save focuses the first invalid field", () => {
  assert.equal((src.match(/\.focus\(\)/g) || []).length, 1);
  assert.match(src, /if \(first\) first\.focus\(\);/);
  assert.doesNotMatch(src, /ml-m-title-in"\); if \(t\)/);
});

test("an image and a poster go direct: token, PUT with the named headers, attach with kind, url and the crop size (file only); no multipart image from the window", () => {
  assert.match(src, /"\/image\/token\/", \{ kind: kind, content_type: file\.type/);
  assert.match(src, /"\/image\/attach\/", body/);
  assert.match(src, /put\(d\.method, d\.upload_url, headers, file/);
  assert.match(src, /if \(kind === "file" && dims && dims\.width > 0 && dims\.height > 0\) \{ body\.width = dims\.width; body\.height = dims\.height; \}/);
  assert.match(src, /image: function \(id, kind, file, dims\) \{ return sendImage\(/);
  assert.doesNotMatch(src, /form\.append\("kind"/);
  assert.match(src, /status === 502[^}]*could not be found/);
});

test("the image step runs token, PUT, attach in that order and sends width and height for a file only", async () => {
  const calls: string[] = [], bodies: Record<string, unknown>[] = [];
  const D = {
    call: (m: string, p: string, b: Record<string, unknown>) => {
      calls.push(m + " " + p); bodies.push(b);
      if (/token\/$/.test(p)) return Promise.resolve({ ok: true, status: 200, data: { upload_url: "https://blob.test/up", method: "PUT", headers: { authorization: "x" }, max_bytes: 10485760, public_url: "https://x.public.blob.vercel-storage.com/a.jpg" } });
      return Promise.resolve({ ok: true, status: 200, data: { id: "mda_abc1", title: "T" } });
    },
    el: () => ({}),
  };
  class XHR { upload: Record<string, unknown> = {}; status = 200; onload: (() => void) | null = null; open(m: string, u: string) { calls.push(m + " " + u); bodies.push({}); } setRequestHeader() {} send() { setTimeout(() => this.onload && this.onload(), 0); } }
  const window: Record<string, unknown> = { NOOwner: D };
  const context = vm.createContext({ window, document: { getElementById: () => null }, location: {}, console, Promise, FormData, XMLHttpRequest: XHR, setTimeout, fetch: () => Promise.reject(new Error("no")) });
  vm.runInContext(src, context, { filename: "store-media.js" });
  const util = (window.NOStoreMedia as { util: U }).util;
  util.arm("s1");
  const send = (id: unknown, kind: unknown, file: unknown, dims: unknown) => util.sendImage(id, kind, file, dims, () => {}, 1) as Promise<{ ok: boolean }>;
  const file = { type: "image/jpeg", size: 1000 };
  assert.equal((await send("mda_abc1", "file", file, { width: 1080, height: 1350 })).ok, true);
  assert.deepEqual(calls, ["POST /sites/s1/media/mda_abc1/image/token/", "PUT https://blob.test/up", "POST /sites/s1/media/mda_abc1/image/attach/"]);
  assert.deepEqual(plain(bodies[0]), { kind: "file", content_type: "image/jpeg" });
  assert.deepEqual(plain(bodies[2]), { kind: "file", url: "https://x.public.blob.vercel-storage.com/a.jpg", width: 1080, height: 1350 });
  await send("mda_abc1", "poster", file, { width: 1080, height: 1920 });
  assert.deepEqual(plain(bodies[5]), { kind: "poster", url: "https://x.public.blob.vercel-storage.com/a.jpg" });
});

test("MODAL-VERTICAL-CENTER: the windows are centred both ways at every width, scroll inside themselves, and never become a bottom sheet", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-media.css"), "utf8").replace(/\/\*[^]*?\*\//g, "");
  assert.match(css, /\.ml-root\.ml-ov \{[^}]*place-items: center; align-items: center; justify-content: center;[^}]*overflow: hidden;/);
  assert.match(css, /\.ml-root \.ml-modal \{[^}]*max-height: calc\(100dvh - 40px\)/);
  assert.match(css, /\.ml-root \.ml-m-body \{[^}]*overflow-y: auto/);
  assert.match(css, /max-width: 640px\) \{[^]*max-height: calc\(100dvh - 16px\)/);
  assert.doesNotMatch(css, /align-items: (flex-)?end|align-self: (flex-)?end|bottom: 0/);
  assert.match(src, /document\.body\.style\.overflow = "hidden"/); /* the page behind does not scroll */
});

test("the crop window mounts Cropper only after the picture loaded and the stage is laid out, in a fixed contained stage", () => {
  assert.match(src, /img\.addEventListener\("load", function \(\) \{\s*c\.loaded = true;[\s\S]*requestAnimationFrame/);
  const css = readFileSync(new URL("../public/assets/sante/css/pack-store-media.css", import.meta.url), "utf8");
  assert.match(css, /\.ml-crop-stage \{[^}]*position: relative;[^}]*height: min\(46vh, 420px\)/);
  assert.match(css, /\.ml-crop-stage \.cropper-container \{ max-width: 100%; \}/);
});
