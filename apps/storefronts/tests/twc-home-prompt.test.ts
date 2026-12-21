import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { POST as confirmPost, GET as confirmGet } from "../src/app/dashboard/twc-home/confirm/route.ts";
import { appPromptFor, isPhone, promptSession, twcHomeConfirmPost } from "../src/lib/app-prompt.ts";
import { homePage, type Dash } from "../src/lib/dashboard-flow.ts";
import { memberTwcHomeConfirm, wantsTwcHomePrompt } from "../src/lib/django.ts";
import { confirmEmailDocument } from "../src/views/sante/confirm-email.ts";
import { chrome, homeDocument } from "../src/views/sante/member.ts";
import { html } from "../src/lib/html.ts";
import {
  TWC_HOME_CONFIRM_PATH, TWC_HOME_HAVE, TWC_HOME_LINE, TWC_HOME_PLACEHOLDER, TWC_HOME_TITLE, TWC_HOME_VIDEO_ANDROID, TWC_HOME_VIDEO_IOS, twcHomeMarkup,
} from "../src/views/sante/twc-home-prompt.ts";
import { SITE } from "./site.ts";

/* TWC-HOME-SCREEN-PROMPT (ClickUp z8uq9mwzz3, Coach Ed 2026-12-21; layout: TWC-HOME-VIDEO-LAYOUT). */
const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const APPS = { ios: "https://apps.apple.com/ph/app/sante/id1", android: "https://play.google.com/store/apps/details?id=ph.sante", fallback: "https://example.test/app" };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8)";
const DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)";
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

test("the popup wording is exact: title, line, tabs, the I-already-added-it button, Close, the placeholder", () => {
  assert.equal(TWC_HOME_TITLE, "Add TWC to your Home Screen");
  assert.equal(TWC_HOME_LINE, "Open the TWC Dashboard in one tap, like an app. Watch how, then tap the button below.");
  assert.equal(TWC_HOME_HAVE, "I already added it");
  assert.equal(TWC_HOME_PLACEHOLDER, "How-to video coming soon");
  assert.equal(TWC_HOME_CONFIRM_PATH, "/dashboard/twc-home/confirm/");
  const page = pageFor({ twc_home_prompt: true });
  assert.match(page, /<h2 id="th-title" class="th-title">Add TWC to your Home Screen<\/h2>/);
  assert.match(page, /Open the TWC Dashboard in one tap, like an app\. Watch how, then tap the button below\./);
  assert.match(page, />iPhone<\/button>/);
  assert.match(page, />Android<\/button>/);
  assert.match(page, />I already added it<\/button>/);
  assert.match(page, /aria-label="Close" data-twc-home-close/);
});

test("the popup is an accessible dialog: role, aria-modal, labelled, tablist, no autofocus; its css and script are linked after the markup", () => {
  const page = pageFor({ twc_home_prompt: true });
  assert.match(page, /role="dialog" aria-modal="true" aria-labelledby="th-title" aria-describedby="th-line"/);
  assert.match(page, /role="tablist" aria-label="Your phone"/);
  assert.match(page, /role="tab" id="th-tab-ios" aria-controls="th-panel-ios"/);
  assert.match(page, /role="tabpanel" id="th-panel-android" aria-labelledby="th-tab-android"/);
  assert.doesNotMatch(page.slice(page.indexOf("data-twc-home ")), /autofocus/);
  assert.match(page, /css\/twc-home-prompt\.css\?v=[0-9a-f]{8}/);
  assert.match(page, /js\/twc-home-prompt\.js\?v=[0-9a-f]{8}/);
  assert.ok(page.indexOf("data-twc-home ") < page.indexOf("js/twc-home-prompt.js"));
});

test("the flag decides: true on a phone shows it; false and an absent or odd value show nothing", () => {
  assert.ok(hasTwc(pageFor({ twc_home_prompt: true }, IPHONE)));
  assert.ok(hasTwc(pageFor({ twc_home_prompt: true }, ANDROID)));
  for (const m of [{ twc_home_prompt: false }, {}, { twc_home_prompt: "true" }, { twc_home_prompt: 1 }]) assert.ok(!hasTwc(pageFor(m, IPHONE)), JSON.stringify(m));
  assert.equal(wantsTwcHomePrompt(null), false);
  assert.equal(wantsTwcHomePrompt({}), false);
  assert.equal(wantsTwcHomePrompt({ twc_home_prompt: true }), true);
});

test("phone only: desktop and iPad never get the TWC popup", () => {
  assert.equal(isPhone(IPHONE), true);
  assert.equal(isPhone(ANDROID), true);
  assert.equal(isPhone(DESKTOP), false);
  assert.equal(isPhone(IPAD), false);
  assert.equal(isPhone(""), false);
  assert.ok(!hasTwc(pageFor({ twc_home_prompt: true }, DESKTOP)));
  assert.ok(!hasTwc(pageFor({ twc_home_prompt: true }, IPAD)));
});

test("audience: member, distributor and affiliate all get it when the backend flags them (the backend decides, the page just obeys)", () => {
  for (const membership_type of ["member", "distributor", "affiliate"]) assert.ok(hasTwc(pageFor({ twc_home_prompt: true, membership_type })), membership_type);
  assert.ok(!hasTwc(pageFor({ twc_home_prompt: false, membership_type: "affiliate" })));
});

test("order on a phone: the Santé popup waits while the TWC one is due; once confirmed (false) or the flag is absent it shows", () => {
  for (const ua of [IPHONE, ANDROID]) {
    const both = pageFor({ twc_home_prompt: true, sante_app_prompt: true }, ua);
    assert.ok(hasTwc(both) && !hasSante(both), "TWC first, Santé held back: " + ua);
    assert.doesNotMatch(both, /sante-app-prompt\.(css|js)/);
    const confirmed = pageFor({ twc_home_prompt: false, sante_app_prompt: true }, ua);
    assert.ok(!hasTwc(confirmed) && hasSante(confirmed), "TWC confirmed: " + ua);
    const absent = pageFor({ sante_app_prompt: true }, ua);
    assert.ok(!hasTwc(absent) && hasSante(absent), "flag absent: " + ua);
  }
});

test("desktop: the Santé popup is unchanged whatever the TWC flag says, and no TWC popup", () => {
  for (const t of [{ twc_home_prompt: true }, { twc_home_prompt: false }, {}]) {
    const page = pageFor({ ...t, sante_app_prompt: true }, DESKTOP);
    assert.ok(hasSante(page) && !hasTwc(page), JSON.stringify(t));
  }
  assert.ok(!hasSante(pageFor({ twc_home_prompt: true }, DESKTOP)));
});

test("the device default follows the phone and the other choice is one tap away; the other panel starts hidden", () => {
  const ios = pageFor({ twc_home_prompt: true }, IPHONE);
  assert.match(ios, /data-device="ios"/);
  assert.match(ios, /id="th-tab-ios"[^>]*aria-selected="true" tabindex="0"/);
  assert.match(ios, /id="th-tab-android"[^>]*aria-selected="false" tabindex="-1"/);
  assert.match(ios, /data-twc-home-panel="ios">/);
  assert.match(ios, /data-twc-home-panel="android" hidden>/);
  const android = pageFor({ twc_home_prompt: true }, ANDROID);
  assert.match(android, /data-device="android"/);
  assert.match(android, /data-twc-home-panel="ios" hidden>/);
  assert.match(android, /data-twc-home-panel="android">/);
});

test("data-next is set only when the Santé popup is due after this one", () => {
  assert.match(pageFor({ twc_home_prompt: true, sante_app_prompt: true }), /data-device="ios" data-next /);
  assert.doesNotMatch(pageFor({ twc_home_prompt: true }), /data-next/);
});

test("empty video slots show the neutral placeholder and no video element; a filled slot is a muted inline player with controls and no autoplay", () => {
  assert.equal(TWC_HOME_VIDEO_IOS, "");
  assert.equal(TWC_HOME_VIDEO_ANDROID, "");
  const empty = pageFor({ twc_home_prompt: true });
  assert.equal((empty.match(/data-twc-home-placeholder>How-to video coming soon</g) ?? []).length, 2);
  assert.doesNotMatch(empty.slice(empty.indexOf("data-twc-home ")), /<video/);
  const m = twcHomeMarkup({ session: "S", device: "ios", next: false }, { ios: "https://v.test/ios.mp4", android: "" }).value;
  assert.match(m, /<video class="th-video" playsinline muted controls preload="metadata" src="https:\/\/v\.test\/ios\.mp4"/);
  assert.doesNotMatch(m, /autoplay/);
  assert.equal((m.match(/<video/g) ?? []).length, 1);
  assert.equal((m.match(/data-twc-home-placeholder/g) ?? []).length, 1);
});

test("layout (TWC-HOME-VIDEO-LAYOUT): video left, title, line, choice and button right, X top right; the slot is portrait 4:5", () => {
  const page = pageFor({ twc_home_prompt: true });
  const at = (m: string) => page.indexOf(m, page.indexOf("data-twc-home "));
  assert.ok(at('class="th-x"') < at('class="th-body"'));
  assert.ok(at('class="th-body"') < at('class="th-stage"'));
  assert.ok(at('class="th-stage"') < at('class="th-side"')); // the video column comes first = left
  for (const inside of ['id="th-title"', 'id="th-line"', 'role="tablist"', "data-twc-home-have"]) assert.ok(at('class="th-side"') < at(inside), inside);
  assert.ok(at("data-twc-home-panel") < at('class="th-side"')); // both video panels sit in the left column
  assert.ok(at('role="tablist"') < at("data-twc-home-have"));
  const css = readFileSync(CSS_PATH, "utf8").replace(/\/\*[^]*?\*\//g, "");
  assert.match(css, /\.th-back \.th-body \{[^}]*display: flex;/);
  assert.match(css, /\.th-back \.th-stage \{[^}]*flex: 0 0 44%/);
  assert.match(css, /\.th-back \.th-video, \.th-back \.th-ph \{[^}]*aspect-ratio: 4 \/ 5;/);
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

test("end to end through homePage: a flagged phone gets the TWC popup (not Santé's), a confirmed one gets Santé's, desktop keeps Santé's", async () => {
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
  assert.ok(hasTwc(first) && !hasSante(first));
  const second = await run({ twc_home_prompt: false, sante_app_prompt: true }, IPHONE);
  assert.ok(!hasTwc(second) && hasSante(second));
  const desktop = await run({ twc_home_prompt: true, sante_app_prompt: true }, DESKTOP);
  assert.ok(!hasTwc(desktop) && hasSante(desktop));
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
function stage(opts: { stored?: string; standalone?: boolean; navStandalone?: boolean; next?: boolean; device?: string; fetchAnswer?: () => Promise<unknown>; storageBlocked?: boolean } = {}) {
  const mk = (attrs: Record<string, string> = {}): El => ({ hidden: false, textContent: "", attrs, listeners: {}, parentNode: null, classes: new Set() });
  const rootAttrs: Record<string, string> = { "data-session": "SESSION1", "data-confirm-path": "/dashboard/twc-home/confirm/", "data-error": "We couldn't save that. Please try again.", "data-device": opts.device ?? "ios" };
  if (opts.next) rootAttrs["data-next"] = "";
  const root = mk(rootAttrs);
  root.hidden = true;
  const parent = mk(); root.parentNode = parent;
  const dlg = mk() as El & { focus(o?: unknown): void; contains(n: unknown): boolean };
  const close = mk(), have = mk(), err = mk(); err.hidden = true;
  const tabIos = mk({ "data-twc-home-tab": "ios", "aria-selected": "true", tabindex: "0" });
  const tabAnd = mk({ "data-twc-home-tab": "android", "aria-selected": "false", tabindex: "-1" });
  const paused: string[] = [];
  const vid = (n: string) => ({ pause: () => paused.push(n) });
  const panIos = Object.assign(mk({ "data-twc-home-panel": "ios" }), { querySelector: () => vid("ios") });
  const panAnd = Object.assign(mk({ "data-twc-home-panel": "android" }), { querySelector: () => vid("android") });
  panAnd.hidden = true;
  const focus = { at: null as unknown };
  dlg.contains = (n) => [dlg, close, have, tabIos, tabAnd].includes(n as El);
  for (const e of [dlg, close, have, tabIos, tabAnd]) Object.assign(e, { focus: () => { focus.at = e; } });
  Object.assign(parent, { removeChild: (n: El) => { n.parentNode = null; (parent as unknown as { gone: El }).gone = n; } });
  const byAttr = (sel: string): El | null => ({ "[data-twc-home-dialog]": dlg, "[data-twc-home-close]": close, "[data-twc-home-have]": have, "[data-twc-home-error]": err }[sel] ?? null);
  Object.assign(root, {
    querySelector: byAttr,
    querySelectorAll: (sel: string) => (sel === "[data-twc-home-tab]" ? [tabIos, tabAnd] : sel === "[data-twc-home-panel]" ? [panIos, panAnd] : []),
  });
  for (const e of [root, close, have, err, dlg, tabIos, tabAnd]) Object.assign(e, { addEventListener: (t: string, fn: (x: unknown) => void) => { (e.listeners[t] ||= []).push(fn); } });
  for (const e of [root, close, have, err, dlg, tabIos, tabAnd, panIos, panAnd]) Object.assign(e, {
    getAttribute: (k: string) => e.attrs[k] ?? null,
    setAttribute: (k: string, v: string) => { e.attrs[k] = v; },
  });
  Object.assign(dlg, { querySelectorAll: () => [close, tabIos, tabAnd, have].filter((e) => !e.hidden) });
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
  const win = {
    localStorage: storage, sessionStorage: storage, navigator: { standalone: opts.navStandalone === true },
    matchMedia: (q: string) => ({ matches: opts.standalone === true && q.includes("standalone") }),
    location: { assign: (u: string) => { loc.to = u; }, reload: () => { loc.reloads++; } },
  };
  const ctx = vm.createContext({ document, window: win, fetch: fetchFn, FormData: class { append() {} }, console });
  vm.runInContext(readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "twc-home-prompt.js"), "utf8"), ctx, { filename: "twc-home-prompt.js" });
  const key = (k: string, extra: Record<string, unknown> = {}) => { const e = { key: k, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra }; keys.slice().forEach((fn) => fn(e)); return e; };
  const click = (el: El) => (el.listeners.click || []).forEach((fn) => fn({}));
  const sel = (t: El) => t.attrs["aria-selected"];
  return { root, parent, dlg, close, have, err, tabIos, tabAnd, panIos, panAnd, paused, store, key, click, posts, focus, loc, sel };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test("script: it opens, locks the page scroll and focuses only the dialog", () => {
  const s = stage();
  assert.equal(s.root.hidden, false);
  assert.ok(s.root.classes.has("th-open"));
  assert.equal(s.focus.at, s.dlg);
  assert.equal(s.posts.length, 0);
});

test("script: the choice follows the device default and a tap switches the videos (the other one pauses)", () => {
  const a = stage({ device: "android" });
  assert.equal(a.sel(a.tabAnd), "true");
  assert.equal(a.sel(a.tabIos), "false");
  assert.equal(a.panAnd.hidden, false);
  assert.equal(a.panIos.hidden, true);
  const s = stage({ device: "ios" });
  assert.equal(s.panIos.hidden, false);
  s.click(s.tabAnd);
  assert.equal(s.sel(s.tabAnd), "true");
  assert.equal(s.tabAnd.attrs.tabindex, "0");
  assert.equal(s.tabIos.attrs.tabindex, "-1");
  assert.equal(s.panAnd.hidden, false);
  assert.equal(s.panIos.hidden, true);
  assert.ok(s.paused.includes("ios"));
  s.click(s.tabIos);
  assert.equal(s.panIos.hidden, false);
  assert.equal(s.panAnd.hidden, true);
});

test("script: arrow keys move between the two choices", () => {
  const s = stage({ device: "ios" });
  const e = { key: "ArrowRight", prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {} };
  s.tabIos.listeners.keydown.forEach((fn) => fn(e));
  assert.equal(s.sel(s.tabAnd), "true");
  assert.equal(s.focus.at, s.tabAnd);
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
