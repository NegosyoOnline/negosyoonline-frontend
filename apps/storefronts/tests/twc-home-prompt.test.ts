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
  TWC_HOME_CONFIRM_PATH, TWC_HOME_HAVE, TWC_HOME_INSTALL, TWC_HOME_LINE, TWC_HOME_PLACEHOLDER, TWC_HOME_TITLE, twcHomeMarkup,
} from "../src/views/sante/twc-home-prompt.ts";
import {
  NOTICE_DONE, NOTICE_LINE, NOTICE_SANTE, NOTICE_SANTE_PATH, NOTICE_TITLE, NOTICE_TWC, NOTICE_TWC_PATH,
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

test("the device is detected, there is no choice: Android phone gets Install app (hidden until the browser offers it) and I already added it; iPhone only I already added it", () => {
  for (const ua of [IPHONE, IPOD]) {
    const page = pageFor({ twc_home_prompt: true }, ua);
    assert.match(page, /data-device="ios"/, ua);
    assert.doesNotMatch(page, /data-twc-home-install/, ua);
    assert.match(page, /<button type="button" class="th-btn th-btn-primary" data-twc-home-have>I already added it<\/button>/);
  }
  const android = pageFor({ twc_home_prompt: true }, ANDROID_PHONE);
  assert.match(android, /data-device="android"/);
  assert.match(android, /<button type="button" class="th-btn th-btn-primary" data-twc-home-install hidden>Install app<\/button><button type="button" class="th-btn th-btn-primary" data-twc-home-have>I already added it<\/button>/);
  assert.doesNotMatch(android, /iPhone<\/button>|Android<\/button>|data-twc-home-tab|data-twc-home-panel/); // the toggle is gone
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
  const page = pageFor({ twc_home_prompt: true }, IPHONE);
  assert.equal((page.match(/<iframe/g) ?? []).length, 1); // ONE video, not two
  assert.match(page, /<iframe class="th-video" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" src="https:\/\/iframe\.mediadelivery\.net\/embed\/825692\/fa9d9d63-c7f6-429d-9990-eee3dd58d17f\?[^"]*" allow="[^"]*" allowfullscreen="true" title="How to add TWC to your Home Screen" data-twc-home-video>/);
  assert.doesNotMatch(page, /<video|data-twc-home-placeholder/);
  assert.match(pageFor({ twc_home_prompt: true }, ANDROID_PHONE), /<iframe class="th-video"/);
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
    assert.doesNotMatch(hit[0], /youtube|vimeo|player\.mediadelivery|facebook|media-src|blob:|unsafe-eval|\*(;| |$)/, p);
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

const items = (page: string) => [...page.matchAll(/data-install-item="(\w+)" data-confirm-path="([^"]+)"/g)].map((m) => [m[1], m[2]]);

test("notice: wording is exact; title, one short line, each open item with its own I-already-did-this button", () => {
  assert.equal(NOTICE_TITLE, "Install TWC and the Santé app on your phone");
  assert.equal(NOTICE_LINE, "Open this dashboard on your phone, then finish the steps below.");
  assert.equal(NOTICE_TWC, "Add TWC to your Home Screen");
  assert.equal(NOTICE_SANTE, "Install the Santé Mobile App");
  assert.equal(NOTICE_DONE, "I already did this");
  assert.equal(NOTICE_TWC_PATH, "/dashboard/twc-home/confirm/");
  assert.equal(NOTICE_SANTE_PATH, "/dashboard/sante-app/confirm/");
  const page = pageFor({ twc_home_prompt: true, sante_app_prompt: true }, DESKTOP);
  assert.match(page, /<h2 id="in-title" class="in-title">Install TWC and the Santé app on your phone<\/h2>/);
  assert.match(page, /<p id="in-line" class="in-line">Open this dashboard on your phone, then finish the steps below\.<\/p>/);
  assert.match(page, /<span class="in-name">Add TWC to your Home Screen<\/span><button type="button" class="in-btn" data-install-done>I already did this<\/button>/);
  assert.match(page, /<span class="in-name">Install the Santé Mobile App<\/span><button type="button" class="in-btn" data-install-done>I already did this<\/button>/);
  assert.match(page, /role="dialog" aria-modal="true" aria-labelledby="in-title" aria-describedby="in-line"/);
  assert.match(page, /aria-label="Close" data-install-notice-close/);
  assert.doesNotMatch(page.slice(page.indexOf("data-install-notice ")), /autofocus/);
  assert.match(page, /css\/install-notice\.css\?v=[0-9a-f]{8}/);
  assert.match(page, /js\/install-notice\.js\?v=[0-9a-f]{8}/);
  assert.ok(page.indexOf("data-install-notice ") < page.indexOf("js/install-notice.js"));
});

test("notice: it lists only the items still open, each on its own flag (the TWC flag is irrelevant for the Santé item); none open, no notice", () => {
  for (const ua of BIG) {
    assert.deepEqual(items(pageFor({ twc_home_prompt: true, sante_app_prompt: true }, ua)), [["twc", "/dashboard/twc-home/confirm/"], ["sante", "/dashboard/sante-app/confirm/"]], ua);
    assert.deepEqual(items(pageFor({ twc_home_prompt: true }, ua)), [["twc", "/dashboard/twc-home/confirm/"]], ua);
    assert.deepEqual(items(pageFor({ twc_home_prompt: true, sante_app_prompt: false }, ua)), [["twc", "/dashboard/twc-home/confirm/"]], ua);
    assert.deepEqual(items(pageFor({ twc_home_prompt: false, sante_app_prompt: true }, ua)), [["sante", "/dashboard/sante-app/confirm/"]], ua);
    assert.deepEqual(items(pageFor({ sante_app_prompt: true }, ua)), [["sante", "/dashboard/sante-app/confirm/"]], ua);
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
  const install = mk({ class: "th-btn th-btn-primary" }); install.hidden = true;
  const frame = Object.assign(mk(), { style: {} as Record<string, string> }); frame.parentNode = Object.assign(mk(), { clientWidth: opts.frameWidth ?? 137 });
  Object.assign(frame.parentNode, { removeChild: (n: El) => { n.parentNode = null; } });
  const focus = { at: null as unknown };
  dlg.contains = (n) => [dlg, close, have, install].includes(n as El);
  for (const e of [dlg, close, have, install]) Object.assign(e, { focus: () => { focus.at = e; } });
  Object.assign(parent, { removeChild: (n: El) => { n.parentNode = null; (parent as unknown as { gone: El }).gone = n; } });
  const byAttr = (sel: string): El | null => ({ "[data-twc-home-dialog]": dlg, "[data-twc-home-close]": close, "[data-twc-home-have]": have, "[data-twc-home-error]": err, "[data-twc-home-install]": opts.android ? install : null, "[data-twc-home-video]": frame }[sel] ?? null);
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
  return { root, parent, dlg, close, have, install, frame, err, store, key, click, posts, focus, loc, emit, cls, winListeners };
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

test("script: Android with an install offer: Install app shows and I already added it becomes secondary; tapping Install app runs the saved prompt once", async () => {
  const s = stage({ android: true });
  assert.equal(s.install.hidden, true); // before the browser offers an install: hidden, and I already added it is primary (the fallback)
  assert.equal(s.cls(s.have), "th-btn th-btn-primary");
  let prompted = 0;
  const e = s.emit("beforeinstallprompt", { prompt: () => { prompted++; }, userChoice: Promise.resolve({ outcome: "dismissed" }) });
  assert.equal(e.prevented, true); // the browser's own mini-bar is held back
  assert.equal(s.install.hidden, false);
  assert.equal(s.cls(s.have), "th-btn th-btn-quiet");
  assert.equal(s.root.hidden, false);
  s.click(s.install);
  assert.equal(prompted, 1);
  s.click(s.install); // the saved prompt is spent: a second tap does nothing
  assert.equal(prompted, 1);
  await tick(); await tick();
  assert.equal(s.install.hidden, true); // dismissed: back to the fallback, I already added it is primary again
  assert.equal(s.cls(s.have), "th-btn th-btn-primary");
  assert.equal(s.posts.length, 0); // choosing in the browser's dialog confirms nothing by itself
  assert.equal(s.root.hidden, false);
});

test("script: Android with no install offer (browser gives no prompt): Install app stays hidden, I already added it is the primary button and works", async () => {
  const s = stage({ android: true });
  assert.equal(s.install.hidden, true);
  assert.equal(s.cls(s.have), "th-btn th-btn-primary");
  s.click(s.have); await tick(); await tick();
  assert.equal(s.posts.length, 1);
  assert.equal(s.posts[0].path, "/dashboard/twc-home/confirm/");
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
  const css = readFileSync(CSS_PATH, "utf8").replace(/\/\*[^]*?\*\//g, "");
  for (const rule of css.split("}").map((r) => r.split("{")[0].trim()).filter(Boolean)) {
    for (const sel of rule.replace(/:is\([^)]*\)/g, ":is").split(",").map((x) => x.trim())) assert.match(sel, /^(?:html\[data-theme="dark"\] )?(?:\.th-back\b|body\.th-open)/, sel);
  }
});

test("the stylesheet centres the popup at every width, is never a bottom sheet, and has no gold or blue focus glow", () => {
  const css = readFileSync(CSS_PATH, "utf8").replace(/\/\*[^]*?\*\//g, "");
  assert.match(css, /\.th-back \{[^}]*display: flex; align-items: center; justify-content: center;/);
  assert.doesNotMatch(css, /flex-end|0 0;|bottom:\s*0|sheet|translateY|@media/);
  assert.doesNotMatch(css, /#(?:b8860b|d4af37|c9a227|ffd700)/i);
  assert.match(css, /var\(--pk-focus/);
});

/* --- the notice script, on a small stand-in for the page ---------------------------------------------------------------- */

function noticeStage(opts: { stored?: string; fetchAnswer?: (path: string) => Promise<unknown>; storageBlocked?: boolean; only?: "twc" | "sante" } = {}) {
  type NEl = El & { focus?: (o?: unknown) => void };
  const mk = (attrs: Record<string, string> = {}): NEl => ({ hidden: false, textContent: "", attrs, listeners: {}, parentNode: null, classes: new Set() });
  const root = mk({ "data-session": "SESSION1", "data-error": "We couldn't save that. Please try again." }); root.hidden = true;
  const parent = mk(); root.parentNode = parent;
  const dlg = mk(), close = mk(), err = mk(); err.hidden = true;
  const list = mk();
  const mkItem = (key: string, p: string) => {
    const item = mk({ "data-install-item": key, "data-confirm-path": p }); const btn = mk();
    item.parentNode = list;
    Object.assign(item, { querySelector: (sel: string) => (sel === "[data-install-done]" ? btn : null) });
    return { item, btn };
  };
  const all = [mkItem("twc", "/dashboard/twc-home/confirm/"), mkItem("sante", "/dashboard/sante-app/confirm/")].filter((i) => !opts.only || i.item.attrs["data-install-item"] === opts.only);
  const focus = { at: null as unknown };
  Object.assign(parent, { removeChild: (n: NEl) => { n.parentNode = null; (parent as unknown as { gone: unknown }).gone = n; } });
  Object.assign(list, { removeChild: (n: NEl) => { n.parentNode = null; } });
  Object.assign(dlg, { contains: (n: unknown) => n === dlg || n === close || all.some((i) => i.btn === n) });
  for (const e of [dlg, close, ...all.map((i) => i.btn)]) Object.assign(e, { focus: () => { focus.at = e; } });
  Object.assign(root, { querySelector: (sel: string) => ({ "[data-install-notice-dialog]": dlg, "[data-install-notice-close]": close, "[data-install-notice-error]": err }[sel] ?? null), querySelectorAll: (sel: string) => (sel === "[data-install-item]" ? all.map((i) => i.item) : []) });
  Object.assign(dlg, { querySelectorAll: () => [close, ...all.filter((i) => i.item.parentNode).map((i) => i.btn)] });
  for (const e of [root, close, err, dlg, ...all.flatMap((i) => [i.item, i.btn])]) Object.assign(e, {
    addEventListener: (t: string, fn: (x: unknown) => void) => { (e.listeners[t] ||= []).push(fn); },
    getAttribute: (k: string) => e.attrs[k] ?? null,
  });
  const store: Record<string, string> = opts.stored ? { "no-install-notice-dismissed": opts.stored } : {};
  const storage = opts.storageBlocked ? { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } : { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
  const keys: ((e: unknown) => void)[] = [];
  const posts: string[] = [];
  const document = {
    querySelector: (sel: string) => (sel === "[data-install-notice]" ? root : null),
    addEventListener: (t: string, fn: (e: unknown) => void) => { if (t === "keydown") keys.push(fn); },
    removeEventListener: (t: string, fn: (e: unknown) => void) => { if (t === "keydown") keys.splice(keys.indexOf(fn), 1); },
    body: { classList: { add: (c: string) => root.classes.add(c), remove: (c: string) => root.classes.delete(c) } },
    get activeElement() { return focus.at; },
  };
  const fetchFn = (p: string) => { posts.push(p); return (opts.fetchAnswer ?? (() => Promise.resolve({ status: 200, json: () => Promise.resolve({ ok: true }) })))(p); };
  const loc = { to: "" };
  const win = { localStorage: storage, sessionStorage: storage, location: { assign: (u: string) => { loc.to = u; } } };
  vm.runInContext(readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "install-notice.js"), "utf8"), vm.createContext({ document, window: win, fetch: fetchFn, FormData: class { append() {} }, console }), { filename: "install-notice.js" });
  const key = (k: string) => { const e = { key: k, prevented: false, preventDefault() { this.prevented = true; } }; keys.slice().forEach((fn) => fn(e)); return e; };
  const click = (el: NEl) => (el.listeners.click || []).forEach((fn) => fn({}));
  return { root, parent, dlg, close, err, all, store, key, click, posts, focus, loc };
}

test("notice script: it opens, locks the page scroll and focuses only the dialog", () => {
  const s = noticeStage();
  assert.equal(s.root.hidden, false);
  assert.ok(s.root.classes.has("in-open"));
  assert.equal(s.focus.at, s.dlg);
  assert.equal(s.posts.length, 0);
});

test("notice script: each button posts to ITS item's confirm route and removes that item only; the notice goes when the last one is confirmed", async () => {
  const s = noticeStage();
  s.click(s.all[0].btn); await tick(); await tick();
  assert.deepEqual(s.posts, ["/dashboard/twc-home/confirm/"]);
  assert.equal(s.all[0].item.parentNode, null);
  assert.notEqual(s.all[1].item.parentNode, null);
  assert.equal(s.root.hidden, false);
  s.click(s.all[1].btn); await tick(); await tick();
  assert.deepEqual(s.posts, ["/dashboard/twc-home/confirm/", "/dashboard/sante-app/confirm/"]);
  assert.equal(s.root.hidden, true);
  assert.equal((s.parent as unknown as { gone: unknown }).gone, s.root);
  assert.ok(!s.root.classes.has("in-open"));
  assert.equal(s.store["no-install-notice-dismissed"], undefined); // confirming is not the X
  const one = noticeStage({ only: "sante" });
  one.click(one.all[0].btn); await tick(); await tick();
  assert.deepEqual(one.posts, ["/dashboard/sante-app/confirm/"]);
  assert.equal(one.root.hidden, true);
});

test("notice script: on failure a short error shows, the item stays and its button works again; a 401 goes to the redirect", async () => {
  const s = noticeStage({ fetchAnswer: () => Promise.resolve({ status: 503, json: () => Promise.resolve({ ok: false }) }) });
  s.click(s.all[0].btn); await tick(); await tick();
  assert.equal(s.root.hidden, false);
  assert.equal(s.err.hidden, false);
  assert.equal(s.err.textContent, "We couldn't save that. Please try again.");
  assert.equal(s.all[0].btn.disabled, false);
  assert.notEqual(s.all[0].item.parentNode, null);
  const n = noticeStage({ fetchAnswer: () => Promise.reject(new Error("offline")) });
  n.click(n.all[0].btn); await tick(); await tick();
  assert.equal(n.err.hidden, false);
  const u = noticeStage({ fetchAnswer: () => Promise.resolve({ status: 401, json: () => Promise.resolve({ ok: false, redirect: "/" }) }) });
  u.click(u.all[0].btn); await tick(); await tick();
  assert.equal(u.loc.to, "/");
});

test("notice script: the X and Esc hide it for this sign-in only (own key), without a post; a new sign-in shows it again; blocked storage still closes it", () => {
  const a = noticeStage(); a.click(a.close);
  assert.equal(a.root.hidden, true);
  assert.equal(a.store["no-install-notice-dismissed"], "SESSION1");
  assert.equal(a.posts.length, 0);
  const b = noticeStage(); assert.equal(b.key("Escape").prevented, true);
  assert.equal(b.root.hidden, true);
  assert.equal(b.store["no-install-notice-dismissed"], "SESSION1");
  assert.equal(noticeStage({ stored: "SESSION1" }).root.hidden, true);
  assert.equal(noticeStage({ stored: "SESSION-OLD" }).root.hidden, false);
  const blocked = noticeStage({ storageBlocked: true }); blocked.click(blocked.close);
  assert.equal(blocked.root.hidden, true);
});

test("notice script: Tab and Shift+Tab wrap inside the dialog", () => {
  const s = noticeStage();
  s.focus.at = s.all[1].btn;
  const e = s.key("Tab");
  assert.equal(e.prevented, true);
  assert.equal(s.focus.at, s.close);
});
