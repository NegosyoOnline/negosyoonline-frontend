import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { POST as confirmPost, GET as confirmGet } from "../src/app/dashboard/twc-home/confirm/route.ts";
import { appPromptFor, promptSession, twcHomeConfirmPost } from "../src/lib/app-prompt.ts";
import { homePage, type Dash } from "../src/lib/dashboard-flow.ts";
import { memberTwcHomeConfirm, wantsTwcHomePrompt } from "../src/lib/django.ts";
import { confirmEmailDocument } from "../src/views/sante/confirm-email.ts";
import { chrome, homeDocument } from "../src/views/sante/member.ts";
import { html } from "../src/lib/html.ts";
import { isPhone } from "../src/lib/app-prompt.ts";
import { TWC_HOME_VIDEO_STAGING, twcHomeVideoEmbed } from "../src/lib/env.ts";
import nextConfig from "../next.config.ts";
import { createRequire } from "node:module";
import {
  TWC_HOME_CONFIRM_PATH, TWC_HOME_HAVE, TWC_HOME_INSTALL, TWC_HOME_LINE, TWC_HOME_LINE_ANDROID, TWC_HOME_PLACEHOLDER, TWC_HOME_STEPS_ANDROID, TWC_HOME_TITLE, twcHomeMarkup,
} from "../src/views/sante/twc-home-prompt.ts";
import {
  NOTICE_LINE, NOTICE_SANTE, NOTICE_TITLE, NOTICE_TWC,
} from "../src/views/sante/install-notice.ts";
import { SITE } from "./site.ts";

/* TWC-HOME-SCREEN-PROMPT (ClickUp z8uq9mwzz3, Coach Ed 2026-12-21; layout: TWC-HOME-VIDEO-LAYOUT). */
const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const APPS = { ios: "https://apps.apple.com/ph/app/sante/id1", android: "https://play.google.com/store/apps/details?id=ph.sante", fallback: "https://example.test/app" };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile";
const DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)";
const ANDROID_TABLET = "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/120 Safari/537.36";
const ANDROID_PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
const IPOD = "Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)";
const IPAD_AS_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";
const PHONES = [IPHONE, IPOD, ANDROID_PHONE];
const BIG = [DESKTOP, IPAD, IPAD_AS_MAC, ANDROID_TABLET, ""]; // tablet or computer (an unknown agent is not a phone)
const CSS_PATH = path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "twc-home-prompt.css");

type Call = { path: string; body: Record<string, unknown> };
function fake(answer: () => Response) {
  const calls: Call[] = [];
  return { calls, fetchImpl: (url: string, init: RequestInit) => { calls.push({ path: url.replace("http://api.test/storefront/v1/", ""), body: JSON.parse(String(init.body)) }); return Promise.resolve(answer()); } };
}
const member = (extra: Record<string, unknown> = {}) => ({ id: "m1", full_name: "Juan", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, ...extra });
function dashOf(f: ReturnType<typeof fake>, over: Partial<Dash> = {}, ua = IPHONE, token = TOKEN): Dash {
  const request = new Request("http://www.santetest.com/dashboard/", { headers: { "user-agent": ua, host: "www.santetest.com" } });
  return { site: SITE, now: new Date("2026-12-21T00:00:00Z"), appUrl: APPS, call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env }, calls: { env, fetchImpl: f.fetchImpl, log: () => {} }, ...over } as Dash;
}
function pageFor(m: Record<string, unknown>, ua = IPHONE): string {
  const d = dashOf(fake(() => new Response()), {}, ua);
  d.member = member(m) as Dash["member"];
  return homeDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), "Juan", html`<p>hi</p>`).value;
}
const hasTwc = (page: string) => /data-twc-home[ >]/.test(page);
const hasSante = (page: string) => /data-app-prompt[ >]/.test(page);
const hasNotice = (page: string) => /data-install-notice[ >]/.test(page);

test("the popup wording is exact: title, line, the I-already-added-it button, Install app, Close, the placeholder", () => {
  assert.equal(TWC_HOME_TITLE, "Add TWC to your Home Screen");
  assert.equal(TWC_HOME_LINE, "Open the TWC Dashboard in one tap, like an app. Watch how, then tap the button below.");
  assert.equal(TWC_HOME_HAVE, "I already added it");
  assert.equal(TWC_HOME_INSTALL, "Install app");
  assert.equal(TWC_HOME_PLACEHOLDER, "How-to video coming soon");
  assert.equal(TWC_HOME_CONFIRM_PATH, "/dashboard/twc-home/confirm/");
  const page = pageFor({ twc_home_prompt: true });
  assert.match(page, /<h2 id="th-title" class="th-title">Add TWC to your Home Screen<\/h2>/);
  assert.match(page, /Open the TWC Dashboard in one tap, like an app\. Watch how, then tap the button below\./);
  assert.match(page, />I already added it<\/button>/);
  assert.match(page, /aria-label="Close" data-twc-home-close/);
});

test("the popup is an accessible dialog: role, aria-modal, labelled, no autofocus; its css and script are linked after the markup", () => {
  const page = pageFor({ twc_home_prompt: true });
  assert.match(page, /role="dialog" aria-modal="true" aria-labelledby="th-title" aria-describedby="th-line"/);
  assert.doesNotMatch(page, /role="tab(list|panel)?"/); // no iPhone / Android choice any more
  assert.doesNotMatch(page.slice(page.indexOf("data-twc-home ")), /autofocus/);
  assert.match(page, /css\/twc-home-prompt\.css\?v=[0-9a-f]{8}/);
  assert.match(page, /js\/twc-home-prompt\.js\?v=[0-9a-f]{8}/);
  assert.ok(page.indexOf("data-twc-home ") < page.indexOf("js/twc-home-prompt.js"));
});

test("the flag decides: true shows it; false and an absent or odd value show nothing", () => {
  assert.ok(hasTwc(pageFor({ twc_home_prompt: true }, IPHONE)));
  assert.ok(hasTwc(pageFor({ twc_home_prompt: true }, ANDROID)));
  for (const m of [{ twc_home_prompt: false }, {}, { twc_home_prompt: "true" }, { twc_home_prompt: 1 }]) assert.ok(!hasTwc(pageFor(m, IPHONE)), JSON.stringify(m));
  assert.equal(wantsTwcHomePrompt(null), false);
  assert.equal(wantsTwcHomePrompt({}), false);
  assert.equal(wantsTwcHomePrompt({ twc_home_prompt: true }), true);
});

test("phone only (TWC-HOME-FIX-2): the TWC popup shows on an iPhone, iPod and Android phone, never on a computer, iPad or Android tablet", () => {
  for (const ua of PHONES) assert.ok(hasTwc(pageFor({ twc_home_prompt: true }, ua)), ua);
  for (const ua of BIG) assert.ok(!hasTwc(pageFor({ twc_home_prompt: true }, ua)), ua);
  for (const ua of [...PHONES, ...BIG]) assert.ok(!hasTwc(pageFor({ twc_home_prompt: false }, ua)), ua);
  assert.deepEqual(PHONES.map(isPhone), [true, true, true]);
  assert.deepEqual(BIG.map(isPhone), [false, false, false, false, false]);
});

test("audience: member, distributor and affiliate all get it when the backend flags them (the backend decides, the page just obeys)", () => {
  for (const membership_type of ["member", "distributor", "affiliate"]) assert.ok(hasTwc(pageFor({ twc_home_prompt: true, membership_type })), membership_type);
  assert.ok(!hasTwc(pageFor({ twc_home_prompt: false, membership_type: "affiliate" })));
});

test("order, on a phone: the Santé popup waits while the TWC one is due; once confirmed (false) or the flag is absent it shows", () => {
  for (const ua of PHONES) {
    const both = pageFor({ twc_home_prompt: true, sante_app_prompt: true }, ua);
    assert.ok(hasTwc(both) && !hasSante(both) && !hasNotice(both), "TWC first, Santé held back: " + ua);
    assert.doesNotMatch(both, /sante-app-prompt\.(css|js)/);
    const confirmed = pageFor({ twc_home_prompt: false, sante_app_prompt: true }, ua);
    assert.ok(!hasTwc(confirmed) && hasSante(confirmed) && !hasNotice(confirmed), "TWC confirmed: " + ua);
    const absent = pageFor({ sante_app_prompt: true }, ua);
    assert.ok(!hasTwc(absent) && hasSante(absent), "flag absent: " + ua);
    assert.ok(!hasSante(pageFor({ twc_home_prompt: true }, ua)), ua);
  }
});

test("phone only: the Santé app popup never shows on a tablet or computer, whatever the flags say", () => {
  for (const ua of BIG) for (const m of [{ sante_app_prompt: true }, { twc_home_prompt: false, sante_app_prompt: true }, { twc_home_prompt: true, sante_app_prompt: true }]) {
    const page = pageFor(m, ua);
    assert.ok(!hasSante(page) && !hasTwc(page), ua + JSON.stringify(m));
    assert.doesNotMatch(page, /sante-app-prompt\.(css|js)|twc-home-prompt\.(css|js)/);
  }
});

test("the device is detected, there is no choice: any Android gets Install app as the MAIN button (always visible) with its own line, the steps hidden and a small I-already-added-it link; iPhone is unchanged", () => {
  assert.equal(TWC_HOME_LINE_ANDROID, "Open the TWC Dashboard in one tap, like an app. Tap Install app below.");
  assert.equal(TWC_HOME_STEPS_ANDROID, "Tap the menu (⋮) at the top right, then Install app or Add to Home screen.");
  for (const ua of [IPHONE, IPOD]) {
    const page = pageFor({ twc_home_prompt: true }, ua);
    assert.match(page, /data-device="ios"/, ua);
    assert.doesNotMatch(page, /data-twc-home-install|data-twc-home-steps|th-link/, ua);
    assert.match(page, /<button type="button" class="th-btn th-btn-primary" data-twc-home-have>I already added it<\/button>/);
    assert.match(page, /Open the TWC Dashboard in one tap, like an app\. Watch how, then tap the button below\./);
  }
  for (const ua of [ANDROID_PHONE, ANDROID]) {
    const android = pageFor({ twc_home_prompt: true }, ua);
    assert.match(android, /data-device="android"/);
    assert.match(android, /<button type="button" class="th-btn th-btn-primary" data-twc-home-install>Install app<\/button><button type="button" class="th-link" data-twc-home-have>I already added it<\/button>/);
    assert.match(android, /<p id="th-line" class="th-line">Open the TWC Dashboard in one tap, like an app\. Tap Install app below\.<\/p>/);
    assert.match(android, /<p class="th-steps" role="status" data-twc-home-steps hidden>Tap the menu \(⋮\) at the top right, then Install app or Add to Home screen\.<\/p>/);
    assert.doesNotMatch(android, /Watch how|data-twc-home-install hidden|iPhone<\/button>|Android<\/button>|data-twc-home-tab|data-twc-home-panel/);
  }
});

test("data-next is set only when the Santé popup is due after this one", () => {
  assert.match(pageFor({ twc_home_prompt: true, sante_app_prompt: true }), /data-device="ios" data-next /);
  assert.doesNotMatch(pageFor({ twc_home_prompt: true }), /data-next/);
});

test("the one video is Bunny Stream's embed player, from the library and video id the settings name; the staging pair is the default, a bad value leaves the placeholder", () => {
  assert.deepEqual(TWC_HOME_VIDEO_STAGING, { library: "825692", video: "fa9d9d63-c7f6-429d-9990-eee3dd58d17f" });
  const embed = twcHomeVideoEmbed({});
  assert.equal(embed, "https://iframe.mediadelivery.net/embed/825692/fa9d9d63-c7f6-429d-9990-eee3dd58d17f?autoplay=false&loop=false&muted=false&preload=true&responsive=true&playsinline=true&disableIosPlayer=true");
  assert.equal(twcHomeVideoEmbed({ STOREFRONT_TWC_HOME_VIDEO_LIBRARY: "111222", STOREFRONT_TWC_HOME_VIDEO_ID: "0A1B2C3D-4E5F-6789-ABCD-0123456789AB" }), "https://iframe.mediadelivery.net/embed/111222/0a1b2c3d-4e5f-6789-abcd-0123456789ab?autoplay=false&loop=false&muted=false&preload=true&responsive=true&playsinline=true&disableIosPlayer=true");
  assert.equal(twcHomeVideoEmbed({ STOREFRONT_TWC_HOME_VIDEO_ID: "../evil" }), "");
  assert.equal(twcHomeVideoEmbed({ STOREFRONT_TWC_HOME_VIDEO_LIBRARY: "12/../3" }), "");
  assert.equal(twcHomeVideoEmbed({ STOREFRONT_TWC_HOME_VIDEO_LIBRARY: "", STOREFRONT_TWC_HOME_VIDEO_ID: "" }), embed); // empty = unset
  // TWC-HOME-FIX-8: the page plays the stream in its own <video> (hls.js); the Bunny embed address rides along as the script's fallback (it builds the one iframe only if the stream fails)
  const page = pageFor({ twc_home_prompt: true }, IPHONE);
  assert.equal((page.match(/<iframe/g) ?? []).length, 0);
  assert.equal((page.match(/<video/g) ?? []).length, 1); // ONE video, not two
  assert.match(page, /data-fallback="https:\/\/iframe\.mediadelivery\.net\/embed\/825692\/fa9d9d63-c7f6-429d-9990-eee3dd58d17f\?[^"]*"/);
  assert.doesNotMatch(page, /data-twc-home-placeholder/);
  assert.match(pageFor({ twc_home_prompt: true }, ANDROID_PHONE), /<video class="th-vid"/);
  assert.doesNotMatch(page.slice(page.indexOf("data-twc-home ")), /autoplay=true/);
  const none = twcHomeMarkup({ session: "S", device: "ios", next: false, video: "" }).value;
  assert.match(none, /<div class="th-frame"><div class="th-ph" data-twc-home-placeholder>How-to video coming soon<\/div><\/div>/);
  assert.doesNotMatch(none, /<iframe/);
});

test("the page's iframe policy: /dashboard/ pages frame iframe.mediadelivery.net and nothing else; every other path keeps its policy, exactly one policy per path", async () => {
  type Rule = { source: string; headers: { key: string; value: string }[] };
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
  const rules = (await nextConfig.headers!()) as Rule[];
  const policyFor = (p: string) => rules.filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy")).filter((r) => pathToRegexp(r.source).test(p)).map((r) => r.headers.find((h) => h.key === "Content-Security-Policy")!.value);
  for (const p of ["/dashboard", "/dashboard/", "/dashboard/account/", "/dashboard/membership/", "/dashboard/sante-app/confirm/", "/dashboard/twc-home/confirm/", "/dashboard/partnership/x/", "/dashboard/training/", "/dashboard/store-orders/x"]) {
    const hit = policyFor(p);
    assert.equal(hit.length, 1, p);
    assert.match(hit[0], /(^|; )frame-src https:\/\/iframe\.mediadelivery\.net(;|$)/, p);
    assert.match(hit[0], /script-src 'self'(;|$)/, p);
    assert.doesNotMatch(hit[0], /youtube|vimeo|player\.mediadelivery|facebook|unsafe-eval|\*(;| |$)/, p);
    assert.doesNotMatch(hit[0].replace("media-src 'self' blob:", ""), /media-src|blob:/, p); // only the TWC popup's own video (TWC-HOME-FIX-8)
  }
  for (const p of ["/dashboard/training/lesson/5/", "/dashboard/partnership/", "/dashboard/store-orders/", "/dashboard/command-center/", "/dashboard/products/", "/dashboard/products/x/"]) assert.equal(policyFor(p).length, 1, p);
  for (const p of ["/", "/products/", "/about/", "/funnel/membership-pack/", "/portal/"]) {
    const hit = policyFor(p);
    assert.equal(hit.length, 1, p);
    if (p !== "/funnel/membership-pack/") assert.doesNotMatch(hit[0], /frame-src https:\/\/iframe/, p);
  }
});

test("layout (TWC-HOME-VIDEO-LAYOUT, TWC-HOME-FIX-2): video left, title, line and buttons right, X top right; the slot is portrait 9:16", () => {
  const page = pageFor({ twc_home_prompt: true }, ANDROID_PHONE);
  const at = (m: string) => page.indexOf(m, page.indexOf("data-twc-home "));
  assert.ok(at('class="th-x"') < at('class="th-body"'));
  assert.ok(at('class="th-body"') < at('class="th-stage"'));
  assert.ok(at('class="th-stage"') < at('class="th-side"')); // the video column comes first = left
  for (const inside of ['id="th-title"', 'id="th-line"', "data-twc-home-have"]) assert.ok(at('class="th-side"') < at(inside), inside);
  assert.ok(at('class="th-frame"') < at('class="th-side"')); // the video frame sits in the left column
  assert.ok(at("data-twc-home-install") < at("data-twc-home-have")); // Android: Install app comes first
  const css = readFileSync(CSS_PATH, "utf8").replace(/\/\*[^]*?\*\//g, "");
  assert.match(css, /\.th-back \.th-body \{[^}]*display: flex;/);
  assert.match(css, /\.th-back \.th-stage \{[^}]*flex: 0 0 48%/);
  assert.match(css, /\.th-back \.th-frame \{[^}]*aspect-ratio: 9 \/ 16;/);
  assert.doesNotMatch(css, /aspect-ratio: 4 \/ 5/);
  assert.match(css, /\.th-back \.th-video \{[^}]*position: absolute; inset: 0;[^}]*width: 100%; height: 100%;/);
  assert.doesNotMatch(css, /flex-wrap/);
  // the title never sits under the X: the X's hit area reaches 8px + 36px = 44px from the popup's edge, 16px of which is the popup's padding, so the title clears 28px + a gap
  const x = /\.th-back \.th-x \{[^}]*top: 8px; right: 8px;[^}]*width: 36px;/.test(css);
  const pad = Number(/\.th-back \.th-dlg \{[^}]*padding: \d+px (\d+)px/.exec(css)?.[1]);
  const clear = Number(/\.th-back \.th-title \{[^}]*margin: 0 (\d+)px/.exec(css)?.[1]);
  assert.ok(x && pad > 0);
  assert.ok(clear >= 44 - pad + 4, `title right margin ${clear}px must clear the X`);
});

test("the X remembers a per-sign-in value, not the token, and not the Santé popup's value", () => {
  const twc = promptSession(TOKEN, secret, "twc-home-prompt");
  assert.match(twc, /^[0-9a-f]{24}$/);
  assert.notEqual(twc, promptSession(TOKEN, secret));
  assert.notEqual(promptSession("N".repeat(43), secret, "twc-home-prompt"), twc);
  const page = pageFor({ twc_home_prompt: true });
  assert.match(page, new RegExp(`data-session="${twc}"`));
  assert.ok(!page.includes(TOKEN));
});

test("a signed-out page (no session) carries nothing", () => {
  const d = dashOf(fake(() => new Response()), {}, IPHONE, "");
  d.member = member({ twc_home_prompt: true, sante_app_prompt: true }) as Dash["member"];
  assert.equal(appPromptFor(d), undefined);
});

test("the confirm route calls Django twc-home/confirm with the session and answers ok", async () => {
  const f = fake(() => Response.json({ member: member({ twc_home_prompt: false }) }));
  const r = await twcHomeConfirmPost(dashOf(f));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].path, "member/twc-home/confirm/");
  assert.deepEqual(f.calls[0].body, { host: "demo.negosyotest.com", token: TOKEN });
});

test("the confirm route refuses without a session (401, no call), maps an ended session to 401 and a Django failure to not ok", async () => {
  const f = fake(() => Response.json({}));
  const r = await twcHomeConfirmPost(dashOf(f, {}, IPHONE, ""));
  assert.equal(r.status, 401);
  assert.equal((await r.json()).signed_out, true);
  assert.equal(f.calls.length, 0);
  const gone = await twcHomeConfirmPost(dashOf(fake(() => Response.json({ error: { code: "not_signed_in", message: "x" } }, { status: 401 }))));
  assert.equal(gone.status, 401);
  assert.equal((await gone.json()).signed_out, true);
  const down = await twcHomeConfirmPost(dashOf(fake(() => Response.json({}, { status: 500 }))));
  assert.notEqual(down.status, 200);
  assert.equal((await down.json()).ok, false);
});

test("the confirm call is one POST of {host, token} to member/twc-home/confirm/ and reads the member back; the route is a same-origin post only", async () => {
  const f = fake(() => Response.json({ member: member({ twc_home_prompt: false }) }));
  const r = await memberTwcHomeConfirm({ host: "h.test", token: TOKEN }, { env, fetchImpl: f.fetchImpl, log: () => {} } as never);
  assert.equal(r.state, "ok");
  assert.equal(f.calls[0].path, "member/twc-home/confirm/");
  assert.equal(confirmGet().status, 404);
  assert.equal(typeof confirmPost, "function");
});

test("end to end through homePage: a phone gets the TWC popup (then Santé's once confirmed); a computer gets the notice, never a popup", async () => {
  const run = async (extra: Record<string, unknown>, ua: string) => {
    const f = fake(() => new Response());
    const routes: Record<string, unknown> = { "member/me/": { member: member(extra) }, "member/pack/": { pack: null, registration: null }, "member/orders/": { cards: [] }, "member/notices/": { notices: [] } };
    const fetchImpl = (url: string) => {
      const key = url.replace("http://api.test/storefront/v1/", "");
      return Promise.resolve(key in routes ? Response.json(routes[key]) : Response.json({}, { status: 404 }));
    };
    const res = await homePage(dashOf({ ...f, fetchImpl } as never, {}, ua));
    return res.status === 200 ? await res.text() : "";
  };
  const first = await run({ twc_home_prompt: true, sante_app_prompt: true }, IPHONE);
  assert.ok(hasTwc(first) && !hasSante(first) && !hasNotice(first));
  const second = await run({ twc_home_prompt: false, sante_app_prompt: true }, IPHONE);
  assert.ok(!hasTwc(second) && hasSante(second) && !hasNotice(second));
  const desktop = await run({ twc_home_prompt: true, sante_app_prompt: true }, DESKTOP);
  assert.ok(!hasTwc(desktop) && !hasSante(desktop) && hasNotice(desktop));
  const desktopDone = await run({ twc_home_prompt: false, sante_app_prompt: false }, DESKTOP);
  assert.ok(!hasTwc(desktopDone) && !hasSante(desktopDone) && !hasNotice(desktopDone));
});

/* --- the tablet / computer notice ------------------------------------------------------------------------------------- */

const items = (page: string) => [...page.matchAll(/<li class="in-item">([^<]*)<\/li>/g)].map((m) => m[1]);
const TWC_STEP = "Add TWC to your Home Screen", SANTE_STEP = "Install the Santé Mobile App";

test("notice: wording is exact; title, one short line, the open steps as plain numbered steps, and NO confirm button (TWC-HOME-FIX-3)", () => {
  assert.equal(NOTICE_TITLE, "Install TWC and the Santé app on your phone");
  assert.equal(NOTICE_LINE, "Open this dashboard on your phone and finish these steps there.");
  assert.equal(NOTICE_TWC, TWC_STEP);
  assert.equal(NOTICE_SANTE, SANTE_STEP);
  const page = pageFor({ twc_home_prompt: true, sante_app_prompt: true }, DESKTOP);
  assert.match(page, /<h2 id="in-title" class="in-title">Install TWC and the Santé app on your phone<\/h2>/);
  assert.match(page, /<p id="in-line" class="in-line">Open this dashboard on your phone and finish these steps there\.<\/p>/);
  assert.match(page, /<ol class="in-list"><li class="in-item">Add TWC to your Home Screen<\/li><li class="in-item">Install the Santé Mobile App<\/li><\/ol>/);
  const notice = page.slice(page.indexOf("data-install-notice "), page.indexOf("js/install-notice.js"));
  assert.doesNotMatch(notice, /I already did this|data-install-done|data-confirm-path|<button type="button" class="in-btn"|confirm\//); // nothing here can confirm
  assert.equal((notice.match(/<button/g) ?? []).length, 1); // the X only
  assert.match(page, /role="dialog" aria-modal="true" aria-labelledby="in-title" aria-describedby="in-line"/);
  assert.match(page, /aria-label="Close" data-install-notice-close/);
  assert.doesNotMatch(notice, /autofocus/);
  assert.match(page, /css\/install-notice\.css\?v=[0-9a-f]{8}/);
  assert.match(page, /js\/install-notice\.js\?v=[0-9a-f]{8}/);
  assert.ok(page.indexOf("data-install-notice ") < page.indexOf("js/install-notice.js"));
  const js = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "install-notice.js"), "utf8").replace(/\/\*[^]*?\*\//g, "");
  assert.doesNotMatch(js, /fetch|FormData|confirm/i);
});

test("notice: it lists only the steps still open, each on its own flag (the TWC flag is irrelevant for the Santé step); none open, no notice", () => {
  for (const ua of BIG) {
    assert.deepEqual(items(pageFor({ twc_home_prompt: true, sante_app_prompt: true }, ua)), [TWC_STEP, SANTE_STEP], ua);
    assert.deepEqual(items(pageFor({ twc_home_prompt: true }, ua)), [TWC_STEP], ua);
    assert.deepEqual(items(pageFor({ twc_home_prompt: true, sante_app_prompt: false }, ua)), [TWC_STEP], ua);
    assert.deepEqual(items(pageFor({ twc_home_prompt: false, sante_app_prompt: true }, ua)), [SANTE_STEP], ua);
    assert.deepEqual(items(pageFor({ sante_app_prompt: true }, ua)), [SANTE_STEP], ua);
    for (const m of [{}, { twc_home_prompt: false, sante_app_prompt: false }, { twc_home_prompt: "true" }, { sante_app_prompt: 1 }]) assert.ok(!hasNotice(pageFor(m, ua)), ua + JSON.stringify(m));
  }
});

test("notice: a phone never gets it (a phone has the popups), a signed-out page has nothing, owner and staff have no flags so see nothing", () => {
  for (const ua of PHONES) assert.ok(!hasNotice(pageFor({ twc_home_prompt: true, sante_app_prompt: true }, ua)), ua);
  const d = dashOf(fake(() => new Response()), {}, DESKTOP, "");
  d.member = member({ twc_home_prompt: true, sante_app_prompt: true }) as Dash["member"];
  assert.equal(appPromptFor(d), undefined);
  assert.ok(!hasNotice(pageFor({ membership_type: "owner" }, DESKTOP)));
  for (const membership_type of ["member", "distributor", "affiliate"]) assert.ok(hasNotice(pageFor({ twc_home_prompt: true, membership_type }, DESKTOP)), membership_type);
});

test("notice: its X value is its own (not the token, not the popups')", () => {
  const n = promptSession(TOKEN, secret, "install-notice");
  assert.match(n, /^[0-9a-f]{24}$/);
  assert.notEqual(n, promptSession(TOKEN, secret, "twc-home-prompt"));
  assert.notEqual(n, promptSession(TOKEN, secret));
  const page = pageFor({ twc_home_prompt: true }, DESKTOP);
  assert.match(page, new RegExp(`data-install-notice data-session="${n}"`));
  assert.ok(!page.includes(TOKEN));
});

test("notice: the gate and step pages never draw it, even when flagged", () => {
  const d = dashOf(fake(() => new Response()), {}, DESKTOP);
  d.member = member({ twc_home_prompt: true }) as Dash["member"];
  const v = chrome(d.site, d.now, d.member, appPromptFor(d));
  const check = { email: "a***@x.test", verified: false, required: true, can_change: true, pending_email: "", code_sent: false, resend_in: 0, attempts_left: 5 };
  assert.doesNotMatch(confirmEmailDocument(v, { check, change: false, next: "", error_message: "", field_errors: {}, typed: "" } as never, "Juan").value, /data-install-notice|install-notice/);
  assert.match(homeDocument(v, "Juan").value, /data-install-notice/);
});

const NOTICE_CSS = path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "install-notice.css");
test("notice: every rule sits under .in-back, it is centred at every width, never a bottom sheet, no gold or blue focus glow", () => {
  const css = readFileSync(NOTICE_CSS, "utf8").replace(/\/\*[^]*?\*\//g, "");
  for (const rule of css.split("}").map((r) => r.split("{")[0].trim()).filter(Boolean)) {
    for (const sel of rule.replace(/:is\([^)]*\)/g, ":is").split(",").map((x) => x.trim())) assert.match(sel, /^(?:html\[data-theme="dark"\] )?(?:\.in-back\b|body\.in-open)/, sel);
  }
  assert.match(css, /\.in-back \{[^}]*display: flex; align-items: center; justify-content: center;/);
  assert.doesNotMatch(css, /flex-end|bottom:\s*0|sheet|translateY|@media/);
  assert.doesNotMatch(css, /#(?:b8860b|d4af37|c9a227|ffd700)/i);
  assert.match(css, /var\(--pk-focus/);
  assert.doesNotMatch(css, /in-btn|in-err/); // no button of its own
  assert.match(css, /\.in-back \.in-item::before \{[^}]*counter\(in-step\)/); // numbered steps
  assert.match(css, /\.in-item:only-child::before \{ display: none; \}/); // one step stands alone
});

test("the gate and step pages never draw it, even when flagged", () => {
  const d = dashOf(fake(() => new Response()));
  d.member = member({ twc_home_prompt: true }) as Dash["member"];
  const v = chrome(d.site, d.now, d.member, appPromptFor(d));
  const check = { email: "a***@x.test", verified: false, required: true, can_change: true, pending_email: "", code_sent: false, resend_in: 0, attempts_left: 5 };
  const page = confirmEmailDocument(v, { check, change: false, next: "", error_message: "", field_errors: {}, typed: "" } as never, "Juan").value;
  assert.doesNotMatch(page, /data-twc-home|twc-home-prompt/);
  assert.match(homeDocument(v, "Juan").value, /data-twc-home/);
});

/* --- the script, on a small stand-in for the page ---------------------------------------------------------------------- */

type El = { hidden: boolean; disabled?: boolean; textContent: string; attrs: Record<string, string>; listeners: Record<string, ((e: unknown) => void)[]>; parentNode: El | null; classes: Set<string> };
function stage(opts: { stored?: string; standalone?: boolean; navStandalone?: boolean; next?: boolean; android?: boolean; frameWidth?: number; fetchAnswer?: () => Promise<unknown>; storageBlocked?: boolean } = {}) {
  const mk = (attrs: Record<string, string> = {}): El => ({ hidden: false, textContent: "", attrs, listeners: {}, parentNode: null, classes: new Set() });
  const rootAttrs: Record<string, string> = { "data-session": "SESSION1", "data-confirm-path": "/dashboard/twc-home/confirm/", "data-error": "We couldn't save that. Please try again.", "data-device": opts.android ? "android" : "ios" };
  if (opts.next) rootAttrs["data-next"] = "";
  const root = mk(rootAttrs);
  root.hidden = true;
  const parent = mk(); root.parentNode = parent;
  const dlg = mk() as El & { focus(o?: unknown): void; contains(n: unknown): boolean };
  const close = mk(), have = mk({ class: "th-btn th-btn-primary" }), err = mk(); err.hidden = true;
  const install = mk({ class: "th-btn th-btn-primary" });
  const steps = mk(); steps.hidden = true;
  const frame = Object.assign(mk(), { style: {} as Record<string, string> }); frame.parentNode = Object.assign(mk(), { clientWidth: opts.frameWidth ?? 137 });
  Object.assign(frame.parentNode, { removeChild: (n: El) => { n.parentNode = null; } });
  const focus = { at: null as unknown };
  dlg.contains = (n) => [dlg, close, have, install].includes(n as El);
  for (const e of [dlg, close, have, install]) Object.assign(e, { focus: () => { focus.at = e; } });
  Object.assign(parent, { removeChild: (n: El) => { n.parentNode = null; (parent as unknown as { gone: El }).gone = n; } });
  const byAttr = (sel: string): El | null => ({ "[data-twc-home-dialog]": dlg, "[data-twc-home-close]": close, "[data-twc-home-have]": have, "[data-twc-home-error]": err, "[data-twc-home-install]": opts.android ? install : null, "[data-twc-home-steps]": opts.android ? steps : null, "[data-twc-home-video]": frame }[sel] ?? null);
  Object.assign(root, { querySelector: byAttr });
  for (const e of [root, close, have, err, dlg, install]) Object.assign(e, { addEventListener: (t: string, fn: (x: unknown) => void) => { (e.listeners[t] ||= []).push(fn); } });
  for (const e of [root, close, have, err, dlg, install]) Object.assign(e, {
    getAttribute: (k: string) => e.attrs[k] ?? null,
    setAttribute: (k: string, v: string) => { e.attrs[k] = v; },
  });
  Object.assign(dlg, { querySelectorAll: () => [close, install, have].filter((e) => !e.hidden) });
  const store: Record<string, string> = opts.stored ? { "no-twc-home-dismissed": opts.stored } : {};
  const storage = opts.storageBlocked ? { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } : { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
  const keys: ((e: unknown) => void)[] = [];
  const posts: { path: string; init: Record<string, unknown> }[] = [];
  const document = {
    querySelector: (sel: string) => (sel === "[data-twc-home]" ? root : null),
    addEventListener: (t: string, fn: (e: unknown) => void) => { if (t === "keydown") keys.push(fn); },
    removeEventListener: (t: string, fn: (e: unknown) => void) => { if (t === "keydown") keys.splice(keys.indexOf(fn), 1); },
    body: { classList: { add: (c: string) => root.classes.add(c), remove: (c: string) => root.classes.delete(c) } },
    get activeElement() { return focus.at; },
  };
  const fetchFn = (p: string, init: Record<string, unknown>) => { posts.push({ path: p, init }); return (opts.fetchAnswer ?? (() => Promise.resolve({ status: 200, json: () => Promise.resolve({ ok: true }) })))(); };
  const loc = { to: "", reloads: 0 };
  const winListeners: Record<string, ((e: unknown) => void)[]> = {};
  const win = {
    addEventListener: (t: string, fn: (e: unknown) => void) => { (winListeners[t] ||= []).push(fn); },
    localStorage: storage, sessionStorage: storage, navigator: { standalone: opts.navStandalone === true },
    matchMedia: (q: string) => ({ matches: opts.standalone === true && q.includes("standalone") }),
    location: { assign: (u: string) => { loc.to = u; }, reload: () => { loc.reloads++; } },
  };
  const ctx = vm.createContext({ document, window: win, fetch: fetchFn, FormData: class { append() {} }, console });
  vm.runInContext(readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "twc-home-prompt.js"), "utf8"), ctx, { filename: "twc-home-prompt.js" });
  const key = (k: string, extra: Record<string, unknown> = {}) => { const e = { key: k, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra }; keys.slice().forEach((fn) => fn(e)); return e; };
  const click = (el: El) => (el.listeners.click || []).forEach((fn) => fn({}));
  const emit = (t: string, e: Record<string, unknown> = {}) => { const ev = { preventDefault() { this.prevented = true; }, prevented: false, ...e }; (winListeners[t] || []).forEach((fn) => fn(ev)); return ev; };
  const cls = (e: El) => e.attrs.class;
  return { root, parent, dlg, close, have, install, steps, frame, err, store, key, click, posts, focus, loc, emit, cls, winListeners };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test("script: it opens, locks the page scroll and focuses only the dialog", () => {
  const s = stage();
  assert.equal(s.root.hidden, false);
  assert.ok(s.root.classes.has("th-open"));
  assert.equal(s.focus.at, s.dlg);
  assert.equal(s.posts.length, 0);
});

test("script: iPhone: no Install app, no iPhone/Android choice; I already added it is the one (primary) button", () => {
  const s = stage();
  assert.equal(s.cls(s.have), "th-btn th-btn-primary");
  assert.equal(s.emit("beforeinstallprompt").prevented, false); // nothing listens: no install button to show
});

test("script: Android with an install offer: Install app runs the saved prompt once; accepted confirms and closes; dismissed confirms nothing", async () => {
  const s = stage({ android: true });
  assert.equal(s.steps.hidden, true);
  let prompted = 0;
  const e = s.emit("beforeinstallprompt", { prompt: () => { prompted++; }, userChoice: Promise.resolve({ outcome: "dismissed" }) });
  assert.equal(e.prevented, true); // the browser's own mini-bar is held back
  s.click(s.install);
  assert.equal(prompted, 1);
  await tick(); await tick();
  assert.equal(s.posts.length, 0); // dismissed in the browser's dialog: nothing saved
  assert.equal(s.root.hidden, false);
  assert.equal(s.steps.hidden, true);
  s.click(s.install); // the saved prompt is spent: now the steps show
  assert.equal(prompted, 1);
  assert.equal(s.steps.hidden, false);
  const ok = stage({ android: true });
  ok.emit("beforeinstallprompt", { prompt() {}, userChoice: Promise.resolve({ outcome: "accepted" }) });
  ok.click(ok.install); await tick(); await tick();
  assert.equal(ok.posts.length, 1);
  assert.equal(ok.posts[0].path, "/dashboard/twc-home/confirm/");
  assert.equal(ok.root.hidden, true);
  const both = stage({ android: true, next: true });
  both.emit("beforeinstallprompt", { prompt() {}, userChoice: Promise.resolve({ outcome: "accepted" }) });
  both.click(both.install); both.emit("appinstalled"); await tick(); await tick();
  assert.equal(both.posts.length, 1); // accepted + appinstalled is one post, not two
  assert.equal(both.loc.reloads, 1); // the Santé popup follows
});

test("script: Android with no install offer (not fired, another browser, plain http): a tap on Install app shows the menu steps and posts nothing; the I-already-added-it link still confirms", async () => {
  const s = stage({ android: true });
  assert.equal(s.steps.hidden, true);
  s.click(s.install);
  assert.equal(s.steps.hidden, false);
  assert.equal(s.posts.length, 0);
  assert.equal(s.root.hidden, false);
  s.click(s.have); await tick(); await tick();
  assert.equal(s.posts.length, 1);
  assert.equal(s.posts[0].path, "/dashboard/twc-home/confirm/");
  assert.equal(s.root.hidden, true);
});

test("script: the browser's appinstalled event confirms by itself (same post as the button) and closes the popup; a failed save keeps the popup", async () => {
  const s = stage({ android: true });
  s.emit("beforeinstallprompt", { prompt() {}, userChoice: Promise.resolve({ outcome: "accepted" }) });
  s.click(s.install);
  s.emit("appinstalled");
  await tick(); await tick();
  assert.equal(s.posts.length, 1);
  assert.equal(s.posts[0].path, "/dashboard/twc-home/confirm/");
  assert.equal(s.posts[0].init.method, "POST");
  assert.equal(s.root.hidden, true);
  assert.equal((s.parent as unknown as { gone: unknown }).gone, s.root);
  assert.equal(s.loc.reloads, 0);
  const next = stage({ android: true, next: true }); next.emit("appinstalled"); await tick(); await tick();
  assert.equal(next.loc.reloads, 1); // the Santé popup is due now
  const failed = stage({ android: true, fetchAnswer: () => Promise.resolve({ status: 503, json: () => Promise.resolve({ ok: false }) }) });
  failed.emit("appinstalled"); await tick(); await tick();
  assert.equal(failed.root.hidden, false);
  assert.equal(failed.err.hidden, false);
  const dismissedFirst = stage({ android: true, stored: "SESSION1" }); dismissedFirst.emit("appinstalled"); await tick(); await tick();
  assert.equal(dismissedFirst.posts.length, 1); // installed means added, even after an X this visit
});

test("script: Bunny's player is at least 200px wide, so in a narrower frame it is drawn at 200px (9:16) and scaled down to fit; in a wide enough frame it is left alone", () => {
  const narrow = stage();
  assert.equal(narrow.frame.style.width, "200px");
  assert.equal(narrow.frame.style.height, `${(200 * 16) / 9}px`);
  assert.equal(narrow.frame.style.transformOrigin, "0 0");
  assert.equal(narrow.frame.style.transform, `scale(${137 / 200})`);
  const wide = stage({ frameWidth: 240 });
  assert.equal(wide.frame.style.transform ?? "", "");
  assert.equal(wide.frame.style.width ?? "", "");
  assert.equal(narrow.winListeners.resize.length, 1); // refitted when the phone turns
});

test("script: the X and the confirm stop the video (the embedded player is taken out of the page)", async () => {
  const a = stage(); a.click(a.close);
  assert.equal(a.frame.parentNode, null);
  const b = stage(); b.key("Escape");
  assert.equal(b.frame.parentNode, null);
});

test("script: the X hides it for this sign-in only (own key), Esc does the same, and neither posts", () => {
  const a = stage(); a.click(a.close);
  assert.equal(a.root.hidden, true);
  assert.equal(a.store["no-twc-home-dismissed"], "SESSION1");
  assert.equal(a.posts.length, 0);
  const b = stage(); const e = b.key("Escape");
  assert.equal(e.prevented, true);
  assert.equal(b.root.hidden, true);
  assert.equal(b.store["no-twc-home-dismissed"], "SESSION1");
  assert.equal(stage({ stored: "SESSION1" }).root.hidden, true);
  assert.equal(stage({ stored: "SESSION-OLD" }).root.hidden, false); // a new sign-in shows it again
  const blocked = stage({ storageBlocked: true }); blocked.click(blocked.close);
  assert.equal(blocked.root.hidden, true);
});

test("script: Tab and Shift+Tab wrap inside the dialog", () => {
  const s = stage();
  s.focus.at = s.have;
  assert.equal(s.key("Tab").prevented, true);
  assert.equal(s.focus.at, s.close);
  s.focus.at = s.close;
  assert.equal(s.key("Tab", { shiftKey: true }).prevented, true);
  assert.equal(s.focus.at, s.have);
});

test("script: I already added it posts to the confirm path; on ok it is removed for good, and the X key is not written", async () => {
  const s = stage(); s.click(s.have); await tick(); await tick();
  assert.equal(s.posts.length, 1);
  assert.equal(s.posts[0].path, "/dashboard/twc-home/confirm/");
  assert.equal(s.posts[0].init.method, "POST");
  assert.equal(s.posts[0].init.credentials, "same-origin");
  assert.equal(s.root.hidden, true);
  assert.equal((s.parent as unknown as { gone: unknown }).gone, s.root);
  assert.equal(s.store["no-twc-home-dismissed"], undefined);
  assert.equal(s.loc.reloads, 0); // no Santé popup due: no reload
});

test("script: when the Santé popup is due next, confirming reloads the page so it shows at once", async () => {
  const s = stage({ next: true }); s.click(s.have); await tick(); await tick();
  assert.equal(s.loc.reloads, 1);
});

test("script: on failure a short error shows, the popup stays and the button works again; a 401 goes to the redirect", async () => {
  const s = stage({ fetchAnswer: () => Promise.resolve({ status: 503, json: () => Promise.resolve({ ok: false }) }) });
  s.click(s.have); await tick(); await tick();
  assert.equal(s.root.hidden, false);
  assert.equal(s.err.hidden, false);
  assert.equal(s.err.textContent, "We couldn't save that. Please try again.");
  assert.equal(s.have.disabled, false);
  const n = stage({ fetchAnswer: () => Promise.reject(new Error("offline")) });
  n.click(n.have); await tick(); await tick();
  assert.equal(n.err.hidden, false);
  const u = stage({ fetchAnswer: () => Promise.resolve({ status: 401, json: () => Promise.resolve({ ok: false, signed_out: true, redirect: "/" }) }) });
  u.click(u.have); await tick(); await tick();
  assert.equal(u.loc.to, "/");
});

test("script: opened from the Home Screen (standalone display mode or navigator.standalone) it confirms silently and shows nothing", async () => {
  for (const o of [{ standalone: true }, { navStandalone: true }]) {
    const s = stage(o); await tick(); await tick();
    assert.equal(s.posts.length, 1, JSON.stringify(o));
    assert.equal(s.posts[0].path, "/dashboard/twc-home/confirm/");
    assert.equal(s.root.hidden, true);
    assert.ok(!s.root.classes.has("th-open"));
    assert.equal((s.parent as unknown as { gone: unknown }).gone, s.root);
  }
  const next = stage({ standalone: true, next: true }); await tick(); await tick();
  assert.equal(next.loc.reloads, 1); // the Santé popup is due now
  const failed = stage({ standalone: true, next: true, fetchAnswer: () => Promise.resolve({ status: 503, json: () => Promise.resolve({}) }) }); await tick(); await tick();
  assert.equal(failed.loc.reloads, 0);
  assert.equal(failed.root.hidden, true); // still no popup
  const dismissed = stage({ standalone: true, stored: "SESSION1" }); await tick(); await tick();
  assert.equal(dismissed.posts.length, 1); // installed means added, even after an X
});

test("every popup rule sits under .th-back, so the dashboard's element rules (.e4 h2, .e4 p, .e4 button) cannot override it", () => {
  const css = readFileSync(CSS_PATH, "utf8").split("/* iPhone Share hint")[0].replace(/\/\*[^]*?\*\//g, "");
  for (const rule of css.split("}").map((r) => r.split("{")[0].trim()).filter(Boolean)) {
    for (const sel of rule.replace(/:is\([^)]*\)/g, ":is").split(",").map((x) => x.trim())) assert.match(sel, /^(?:html\[data-theme="dark"\] )?(?:\.th-back\b|body\.th-open)/, sel);
  }
});

test("the stylesheet centres the popup at every width, is never a bottom sheet, and has no gold or blue focus glow", () => {
  const css = readFileSync(CSS_PATH, "utf8").split("/* iPhone Share hint")[0].replace(/\/\*[^]*?\*\//g, "");
  assert.match(css, /\.th-back \{[^}]*display: flex; align-items: center; justify-content: center;/);
  assert.doesNotMatch(css, /flex-end|0 0;|bottom:\s*0|sheet|translateY|@media/);
  assert.doesNotMatch(css, /#(?:b8860b|d4af37|c9a227|ffd700)/i);
  assert.match(css, /var\(--pk-focus/);
});

/* --- the notice script, on a small stand-in for the page ---------------------------------------------------------------- */

function noticeStage(opts: { stored?: string; storageBlocked?: boolean } = {}) {
  type NEl = El & { focus?: (o?: unknown) => void };
  const mk = (attrs: Record<string, string> = {}): NEl => ({ hidden: false, textContent: "", attrs, listeners: {}, parentNode: null, classes: new Set() });
  const root = mk({ "data-session": "SESSION1" }); root.hidden = true;
  const parent = mk(); root.parentNode = parent;
  const dlg = mk(), close = mk();
  const focus = { at: null as unknown };
  Object.assign(parent, { removeChild: (n: NEl) => { n.parentNode = null; (parent as unknown as { gone: unknown }).gone = n; } });
  Object.assign(dlg, { contains: (n: unknown) => n === dlg || n === close, querySelectorAll: () => [close] });
  for (const e of [dlg, close]) Object.assign(e, { focus: () => { focus.at = e; } });
  Object.assign(root, { querySelector: (sel: string) => ({ "[data-install-notice-dialog]": dlg, "[data-install-notice-close]": close }[sel] ?? null) });
  for (const e of [root, close, dlg]) Object.assign(e, {
    addEventListener: (t: string, fn: (x: unknown) => void) => { (e.listeners[t] ||= []).push(fn); },
    getAttribute: (k: string) => e.attrs[k] ?? null,
  });
  const store: Record<string, string> = opts.stored ? { "no-install-notice-dismissed": opts.stored } : {};
  const storage = opts.storageBlocked ? { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } : { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
  const keys: ((e: unknown) => void)[] = [];
  let fetched = 0;
  const document = {
    querySelector: (sel: string) => (sel === "[data-install-notice]" ? root : null),
    addEventListener: (t: string, fn: (e: unknown) => void) => { if (t === "keydown") keys.push(fn); },
    removeEventListener: (t: string, fn: (e: unknown) => void) => { if (t === "keydown") keys.splice(keys.indexOf(fn), 1); },
    body: { classList: { add: (c: string) => root.classes.add(c), remove: (c: string) => root.classes.delete(c) } },
    get activeElement() { return focus.at; },
  };
  const win = { localStorage: storage, sessionStorage: storage };
  vm.runInContext(readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "install-notice.js"), "utf8"), vm.createContext({ document, window: win, fetch: () => { fetched++; return Promise.resolve(); }, console }), { filename: "install-notice.js" });
  const key = (k: string, extra: Record<string, unknown> = {}) => { const e = { key: k, prevented: false, preventDefault() { this.prevented = true; }, ...extra }; keys.slice().forEach((fn) => fn(e)); return e; };
  const click = (el: NEl) => (el.listeners.click || []).forEach((fn) => fn({}));
  return { root, parent, dlg, close, store, key, click, focus, fetched: () => fetched };
}

test("notice script: it opens, locks the page scroll and focuses only the dialog; it never posts anything", () => {
  const s = noticeStage();
  assert.equal(s.root.hidden, false);
  assert.ok(s.root.classes.has("in-open"));
  assert.equal(s.focus.at, s.dlg);
  s.click(s.close);
  assert.equal(s.fetched(), 0);
});

test("notice script: the X and Esc hide it for this sign-in only (own key); a new sign-in shows it again; blocked storage still closes it", () => {
  const a = noticeStage(); a.click(a.close);
  assert.equal(a.root.hidden, true);
  assert.ok(!a.root.classes.has("in-open"));
  assert.equal(a.store["no-install-notice-dismissed"], "SESSION1");
  const b = noticeStage(); assert.equal(b.key("Escape").prevented, true);
  assert.equal(b.root.hidden, true);
  assert.equal(b.store["no-install-notice-dismissed"], "SESSION1");
  assert.equal(noticeStage({ stored: "SESSION1" }).root.hidden, true);
  assert.equal(noticeStage({ stored: "SESSION-OLD" }).root.hidden, false);
  const blocked = noticeStage({ storageBlocked: true }); blocked.click(blocked.close);
  assert.equal(blocked.root.hidden, true);
});

test("notice script: Tab and Shift+Tab stay on the one control (the X)", () => {
  const s = noticeStage();
  s.focus.at = s.close;
  assert.equal(s.key("Tab").prevented, true);
  assert.equal(s.focus.at, s.close);
  assert.equal(s.key("Tab", { shiftKey: true }).prevented, true);
});

test("TWC-HOME-FIX-6: the I-already-added-it link has no underline at rest (underline on hover only, the house text-link pattern), keeps its small muted look and the focus outline", () => {
  const css = readFileSync(CSS_PATH, "utf8").replace(/\/\*[^]*?\*\//g, "");
  assert.match(css, /\.th-back \.th-link \{[^}]*border: 0; background: transparent; color: #3d4a44; font: inherit; font-size: 13px; font-weight: 600;[^}]*text-decoration: none;/);
  assert.match(css, /\.th-back \.th-link:hover \{ text-decoration: underline; \}/);
  assert.doesNotMatch(css, /\.th-link \{[^}]*underline/);
  assert.match(css, /\.th-back \.th-dlg :is\(button, a\):focus-visible \{ outline: 2px solid var\(--pk-focus/);
});

/* TWC-HOME-IOS-SHARE-HINT; TWC-HOME-FIX-8 (Coach Ed 2026-12-22). */
const IOS26 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const IOS18 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const CRIOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1";
const FXIOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/130.0 Mobile/15E148 Safari/605.1.15";
const HINT_LINE = "Tap Share at the bottom, then Add to Home Screen. Don't see Share? Tap ☰ or ••• first.";
const text = (m: string) => m.replace(/<[^>]*>/g, "").replace(/\s+/g, " ");

test("iosHint: every iPhone Safari is one variant (no version detection); other iPhone browsers are 'other'; Android and computers are null", async () => {
  const { iosHint } = await import("../src/views/sante/twc-home-prompt.ts");
  assert.equal(iosHint(IOS26), "ios");
  assert.equal(iosHint(IOS18), "ios");
  assert.equal(iosHint(CRIOS), "other");
  assert.equal(iosHint(FXIOS), "other");
  assert.equal(iosHint(ANDROID_PHONE), null);
  assert.equal(iosHint(DESKTOP), null);
});

test("iPhone markup: ONE Share line and a bottom-centre arrow; Chrome gets the open-in-Safari line and no arrow", () => {
  const base = { session: "s", device: "ios" as const, next: false };
  const b = twcHomeMarkup({ ...base, hint: "ios" }).value;
  assert.ok(text(b).includes(HINT_LINE));
  assert.match(b, /th-arrow th-arrow-centre" aria-hidden="true"/);
  assert.doesNotMatch(b, /th-arrow-right|•••<\/b>/);
  const c = twcHomeMarkup({ ...base, hint: "other" }).value;
  assert.match(c, /Open this page in Safari, then tap Share, then Add to Home Screen/);
  assert.doesNotMatch(c, /th-arrow/);
  for (const m of [b, c]) { assert.match(m, />I already added it<\/button>/); assert.match(m, /th-line/); }
});

test("the page picks the variant from the user agent; Android has no hint or arrow", () => {
  assert.match(pageFor({ twc_home_prompt: true }, IOS26), /data-ios-hint="ios"/);
  assert.match(pageFor({ twc_home_prompt: true }, IOS18), /data-ios-hint="ios"/);
  assert.match(pageFor({ twc_home_prompt: true }, CRIOS), /data-ios-hint="other"/);
  const and = pageFor({ twc_home_prompt: true }, ANDROID_PHONE);
  assert.doesNotMatch(and, /data-ios-hint|th-hint|th-arrow/);
  for (const ua of BIG) assert.doesNotMatch(pageFor({ twc_home_prompt: true }, ua), /th-arrow|data-twc-home[ >]/);
});

const STREAM = { src: "https://vz-x.b-cdn.net/fa9d9d63-c7f6-429d-9990-eee3dd58d17f/playlist.m3u8", poster: "https://vz-x.b-cdn.net/fa9d9d63-c7f6-429d-9990-eee3dd58d17f/thumbnail.jpg", hls: "/assets/sante/js/hls.min.js?v=abcd1234" };
test("the player: a <video> with hls.js and no iframe when a stream is set; exactly play/pause, mute and full screen plus the centred play button; the iframe stays when there is no stream", () => {
  const m = twcHomeMarkup({ session: "s", device: "ios", next: false, video: "https://iframe.mediadelivery.net/embed/1/x", stream: STREAM, hint: "ios" }).value;
  assert.doesNotMatch(m, /<iframe/);
  assert.match(m, /<video class="th-vid" playsinline preload="metadata" poster="https:\/\/vz-x\.b-cdn\.net\/[^"]+\/thumbnail\.jpg"/);
  assert.match(m, /data-src="https:\/\/vz-x\.b-cdn\.net\/[^"]+\/playlist\.m3u8" data-hls="\/assets\/sante\/js\/hls\.min\.js\?v=abcd1234" data-fallback="https:\/\/iframe\.mediadelivery\.net\/embed\/1\/x"/);
  assert.equal((m.match(/<button/g) ?? []).length, 1 + 1 + 3 + 1); // X, centred play, the three bar buttons, I already added it
  assert.equal(m.slice(m.indexOf("data-twc-home-player")).match(/<button[^>]*data-twc-home-(\w+)/g)!.map((b) => /data-twc-home-(\w+)/.exec(b)![1]).join(), "bigplay,pp,mute,full,have");
  for (const b of m.match(/<button[^>]*>/g)!) assert.match(b, /aria-label=|data-twc-home-have/);
  assert.doesNotMatch(m, /<input|range|progress|settings|airplay|pip|controls/i);
  const none = twcHomeMarkup({ session: "s", device: "android", next: false, video: "https://iframe.mediadelivery.net/embed/1/x" }).value;
  assert.match(none, /<iframe class="th-video"/);
  assert.doesNotMatch(none, /<video|data-twc-home-player/);
});

test("the stream address: CDN host from STOREFRONT_TWC_HOME_VIDEO_CDN_HOST with the staging fallback; a bad host or id is no stream", async () => {
  const { twcHomeVideoStream, twcHomeVideoCdnHost, TWC_HOME_VIDEO_CDN_STAGING } = await import("../src/lib/env.ts");
  assert.equal(TWC_HOME_VIDEO_CDN_STAGING, "vz-aed02560-8db.b-cdn.net");
  assert.equal(twcHomeVideoCdnHost({}), TWC_HOME_VIDEO_CDN_STAGING);
  assert.equal(twcHomeVideoCdnHost({ STOREFRONT_TWC_HOME_VIDEO_CDN_HOST: "vz-prod.b-cdn.net" }), "vz-prod.b-cdn.net");
  for (const bad of ["https://x.b-cdn.net", "x.b-cdn.net/a", "x.b-cdn.net:3477", "*.b-cdn.net", "nohost", "a b.c"]) assert.equal(twcHomeVideoCdnHost({ STOREFRONT_TWC_HOME_VIDEO_CDN_HOST: bad }), "", bad);
  assert.deepEqual(twcHomeVideoStream({}), { src: `https://${TWC_HOME_VIDEO_CDN_STAGING}/${TWC_HOME_VIDEO_STAGING.video}/playlist.m3u8`, poster: `https://${TWC_HOME_VIDEO_CDN_STAGING}/${TWC_HOME_VIDEO_STAGING.video}/thumbnail.jpg` });
  assert.equal(twcHomeVideoStream({ STOREFRONT_TWC_HOME_VIDEO_ID: "../evil" }), null);
  const iphone = pageFor({ twc_home_prompt: true }, IOS18);
  assert.match(iphone, /<video class="th-vid"/);
  assert.match(iphone, /data-hls="\/assets\/sante\/js\/hls\.min\.js\?v=[0-9a-f]{8}"/);
});

test("the CSP: /dashboard/ adds the video CDN host to connect-src and img-src and media-src 'self' blob:; script-src stays 'self'; other paths do not", async () => {
  type Rule = { source: string; headers: { key: string; value: string }[] };
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
  const rules = (await nextConfig.headers!()) as Rule[];
  const policyFor = (p: string) => rules.filter((r) => pathToRegexp(r.source).test(p)).map((r) => r.headers.find((h) => h.key === "Content-Security-Policy")!.value);
  const [dash] = policyFor("/dashboard/");
  assert.match(dash, /(^|; )connect-src 'self' https:\/\/vz-aed02560-8db\.b-cdn\.net(;|$)/);
  assert.match(dash, /(^|; )img-src [^;]*https:\/\/vz-aed02560-8db\.b-cdn\.net/);
  assert.match(dash, /(^|; )media-src 'self' blob:(;|$)/);
  assert.match(dash, /(^|; )frame-src https:\/\/iframe\.mediadelivery\.net(;|$)/);
  assert.match(dash, /script-src 'self'(;|$)/);
  assert.doesNotMatch(dash, /unsafe-eval|\*(;| |$)/);
  for (const p of ["/", "/products/", "/about/"]) assert.doesNotMatch(policyFor(p)[0], /b-cdn|media-src/, p);
});

test("the arrow css: bounces, is still under prefers-reduced-motion, sits at the safe-area bottom, has a dark variant", () => {
  const css = readFileSync(CSS_PATH, "utf8");
  assert.match(css, /\.th-back \.th-arrow \{[^}]*env\(safe-area-inset-bottom[^}]*animation: th-bounce/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.th-back \.th-arrow \{ animation: none; \} \}/);
  assert.match(css, /html\[data-theme="dark"\] \.th-back \.th-arrow/);
  const hint = css.slice(css.indexOf("/* iPhone Share hint")).replace(/\/\*[^]*?\*\//g, "");
  assert.doesNotMatch(hint, /flex-end|sheet/);
});
