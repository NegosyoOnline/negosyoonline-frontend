import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { POST as confirmPost, GET as confirmGet } from "../src/app/dashboard/sante-app/confirm/route.ts";
import { appPromptFor, promptSession, santeAppConfirmPost } from "../src/lib/app-prompt.ts";
import { homePage, type Dash } from "../src/lib/dashboard-flow.ts";
import { memberSanteAppConfirm, wantsAppPrompt } from "../src/lib/django.ts";
import { confirmEmailDocument } from "../src/views/sante/confirm-email.ts";
import { usernameDocument } from "../src/views/sante/username.ts";
import { chrome, homeDocument } from "../src/views/sante/member.ts";
import { html } from "../src/lib/html.ts";
import { installLinks, APP_PROMPT_TITLE, APP_PROMPT_LINE, APP_PROMPT_INSTALL, APP_PROMPT_HAVE } from "../src/views/sante/app-prompt.ts";
import { orderLinks } from "../src/views/sante/pic-detail.ts";
import { SITE } from "./site.ts";

/* SANTE-APP-INSTALL-PROMPT (ClickUp z8uq9mwyub, Coach Ed 2026-12-21). */
const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
const APPS = { ios: "https://apps.apple.com/ph/app/sante/id1", android: "https://play.google.com/store/apps/details?id=ph.sante", fallback: "https://example.test/app" };
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile";
const DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const NONE = { ios: "", android: "", fallback: "" };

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
function pageFor(m: Record<string, unknown>, ua = IPHONE, apps: Dash["appUrl"] = APPS): string {
  const d = dashOf(fake(() => new Response()), { appUrl: apps }, ua);
  d.member = member(m) as Dash["member"];
  return homeDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), "Juan", html`<p>hi</p>`).value;
}

test("the popup wording is exact, with the title, the line, the install button and the I-already-have-it button", () => {
  assert.equal(APP_PROMPT_TITLE, "Get the Santé Mobile App");
  assert.equal(APP_PROMPT_LINE, "Your Santé orders are placed in the Santé Mobile App. Install it on your phone so you're ready to order.");
  assert.equal(APP_PROMPT_INSTALL, "Install the Santé app");
  assert.equal(APP_PROMPT_HAVE, "I already have the app");
  const page = pageFor({ sante_app_prompt: true });
  assert.match(page, /<h2 id="ap-title" class="ap-title">Get the Santé Mobile App<\/h2>/);
  assert.match(page, /Your Santé orders are placed in the Santé Mobile App\. Install it on your phone so you&#x27;re ready to order\./);
  assert.match(page, /data-app-prompt-install>Get<\/a>/); // TWC-HOME-FIX-7: the app card's Get pill is the install action
  assert.match(page, /<span class="ap-name">Sante Barley<\/span><span class="ap-sub">Sante Barley Fitness Products<\/span>/);
  assert.match(page, /<img class="ap-icon" src="\/assets\/sante\/img\/sante-app-store-icon\.png\?v=[0-9a-f]{8}" width="60" height="60" alt="">/);
  assert.doesNotMatch(page, /ap-btn-primary/);
  assert.match(page, />I already have the app<\/button>/);
});

test("the popup is an accessible dialog: role, aria-modal, aria-labelledby, a labelled close X, no autofocus", () => {
  const page = pageFor({ sante_app_prompt: true });
  assert.match(page, /role="dialog" aria-modal="true" aria-labelledby="ap-title"/);
  assert.match(page, /<button type="button" class="ap-x" aria-label="Close" data-app-prompt-close>/);
  const box = page.slice(page.indexOf("data-app-prompt "));
  assert.doesNotMatch(box, /autofocus/);
  assert.match(page, /css\/sante-app-prompt\.css\?v=[0-9a-f]{8}/);
  assert.match(page, /js\/sante-app-prompt\.js\?v=[0-9a-f]{8}/);
});

test("the popup markup comes before its script, so the script finds it when it runs", () => {
  const page = pageFor({ sante_app_prompt: true });
  assert.ok(page.indexOf("data-app-prompt ") < page.indexOf("js/sante-app-prompt.js"));
});

test("it shows only when the backend says sante_app_prompt is true; false and an absent field show nothing", () => {
  assert.match(pageFor({ sante_app_prompt: true }), /data-app-prompt/);
  for (const m of [{ sante_app_prompt: false }, {}, { sante_app_prompt: "true" }, { sante_app_prompt: 1 }]) {
    const page = pageFor(m);
    assert.doesNotMatch(page, /data-app-prompt|sante-app-prompt|Get the Santé Mobile App/, JSON.stringify(m));
  }
  assert.equal(wantsAppPrompt(null), false);
  assert.equal(wantsAppPrompt({}), false);
  assert.equal(wantsAppPrompt({ sante_app_prompt: true }), true);
});

test("a signed-out page (no member) never carries it", () => {
  const d = dashOf(fake(() => new Response()), {}, IPHONE, "");
  d.member = member({ sante_app_prompt: true }) as Dash["member"];
  assert.equal(appPromptFor(d), undefined);
});

test("the install link follows the product page order button: iPhone, Android, desktop with and without a fallback, nothing set", () => {
  assert.deepEqual(installLinks(APPS, IPHONE), [{ href: APPS.ios, label: "Install the Santé app" }]);
  assert.deepEqual(installLinks(APPS, ANDROID), [{ href: APPS.android, label: "Install the Santé app" }]);
  assert.deepEqual(installLinks(APPS, DESKTOP), [{ href: APPS.fallback, label: "Install the Santé app" }]);
  const stores = { ...APPS, fallback: "" };
  assert.deepEqual(installLinks(stores, DESKTOP), [{ href: APPS.ios, label: "App Store" }, { href: APPS.android, label: "Google Play" }]);
  assert.deepEqual(installLinks(NONE, DESKTOP), []);
  assert.deepEqual(installLinks(NONE, IPHONE), []);
  // the same hrefs as the product page button, for every device
  for (const ua of [IPHONE, ANDROID, DESKTOP, ""]) for (const apps of [APPS, stores, NONE, { ...NONE, ios: APPS.ios }]) {
    assert.deepEqual(installLinks(apps, ua).map((l) => l.href), orderLinks(apps, ua).map((l) => l.href));
  }
});

test("the page draws the install button per device and no button when no link is set (no dead button); install marks nothing", () => {
  assert.match(pageFor({ sante_app_prompt: true }, IPHONE), new RegExp(`href="${APPS.ios.replace(/[.?]/g, "\\$&")}" target="_blank" rel="noopener" data-app-prompt-install>Get<`));
  assert.match(pageFor({ sante_app_prompt: true }, ANDROID), new RegExp(`href="${APPS.android.replace(/[.?]/g, "\\$&")}" target="_blank" rel="noopener" data-app-prompt-install>Get<`));
  // phone only (TWC-HOME-FIX-2, ClickUp z8uq9mwzz3): a computer gets the install notice, not this popup
  const desktop = pageFor({ sante_app_prompt: true }, DESKTOP, { ...APPS, fallback: "" });
  assert.doesNotMatch(desktop, /data-app-prompt|sante-app-prompt/);
  assert.match(desktop, /data-install-notice/);
  const none = pageFor({ sante_app_prompt: true }, IPHONE, NONE);
  assert.doesNotMatch(none, /data-app-prompt-install|data-app-prompt-card|ap-get/); // no link, no dead Get and no card
  assert.match(none, /data-app-prompt-have/); // the I-already-have-it button stays
});

test("the X remembers a per-sign-in value, not the token: same token same value, a new sign-in a new value", () => {
  const a = promptSession(TOKEN, secret);
  assert.match(a, /^[0-9a-f]{24}$/);
  assert.equal(promptSession(TOKEN, secret), a);
  assert.notEqual(promptSession("N".repeat(43), secret), a);
  assert.ok(!a.includes(TOKEN.slice(0, 8)));
  const page = pageFor({ sante_app_prompt: true });
  assert.match(page, new RegExp(`data-session="${a}"`));
  assert.ok(!page.includes(TOKEN));
});

test("the confirm route calls Django sante-app/confirm with the session and answers ok", async () => {
  const f = fake(() => Response.json({ member: member({ sante_app_prompt: false }) }));
  const r = await santeAppConfirmPost(dashOf(f));
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].path, "member/sante-app/confirm/");
  assert.deepEqual(f.calls[0].body, { host: "demo.negosyotest.com", token: TOKEN });
});

test("the confirm route refuses without a session: 401 and no call to Django", async () => {
  const f = fake(() => Response.json({}));
  const r = await santeAppConfirmPost(dashOf(f, {}, IPHONE, ""));
  assert.equal(r.status, 401);
  assert.equal((await r.json()).signed_out, true);
  assert.equal(f.calls.length, 0);
});

test("the confirm route: an ended session is 401 signed_out, a Django failure is not ok", async () => {
  const gone = await santeAppConfirmPost(dashOf(fake(() => Response.json({ error: { code: "not_signed_in", message: "x" } }, { status: 401 }))));
  assert.equal(gone.status, 401);
  assert.equal((await gone.json()).signed_out, true);
  const down = await santeAppConfirmPost(dashOf(fake(() => Response.json({}, { status: 500 }))));
  assert.notEqual(down.status, 200);
  assert.equal((await down.json()).ok, false);
});

test("the confirm call is one POST of {host, token} to member/sante-app/confirm/ and reads the member back", async () => {
  const f = fake(() => Response.json({ member: member({ sante_app_prompt: false }) }));
  const r = await memberSanteAppConfirm({ host: "h.test", token: TOKEN }, { env, fetchImpl: f.fetchImpl, log: () => {} } as never);
  assert.equal(r.state, "ok");
  assert.equal(f.calls[0].path, "member/sante-app/confirm/");
});

test("the route is a same-origin post only", async () => {
  assert.equal(confirmGet().status, 404);
  assert.equal(typeof confirmPost, "function");
});

test("the home page draws the popup for a flagged member and not for another (end to end through homePage)", async () => {
  const run = async (extra: Record<string, unknown>) => {
    const f = fake(() => new Response());
    const routes: Record<string, unknown> = { "member/me/": { member: member(extra) }, "member/pack/": { pack: null, registration: null }, "member/orders/": { cards: [] }, "member/notices/": { notices: [] } };
    const fetchImpl = (url: string) => {
      const key = url.replace("http://api.test/storefront/v1/", "");
      f.calls.push({ path: key, body: {} });
      return Promise.resolve(key in routes ? Response.json(routes[key]) : Response.json({}, { status: 404 }));
    };
    const res = await homePage(dashOf({ ...f, fetchImpl } as never));
    return res.status === 200 ? await res.text() : "";
  };
  const on = await run({ sante_app_prompt: true });
  const off = await run({});
  assert.match(on, /data-app-prompt/);
  assert.doesNotMatch(off, /data-app-prompt/);
});

/* --- the script: the X, Esc, confirm and the focus trap, on a small stand-in for the page ------------------------------ */

type El = { hidden: boolean; disabled?: boolean; textContent: string; attrs: Record<string, string>; listeners: Record<string, ((e: unknown) => void)[]>; parentNode: El | null; classes: Set<string>; contains(n: unknown): boolean };
function stage(opts: { stored?: string; fetchAnswer?: () => Promise<unknown>; storageBlocked?: boolean } = {}) {
  const mk = (attrs: Record<string, string> = {}): El => {
    const el: El = { hidden: false, textContent: "", attrs, listeners: {}, parentNode: null, classes: new Set(), contains: (n) => n === el };
    return el;
  };
  const root = mk({ "data-session": "SESSION1", "data-confirm-path": "/dashboard/sante-app/confirm/", "data-error": "We couldn't save that. Please try again." });
  root.hidden = true;
  const parent = mk(); root.parentNode = parent;
  const dlg = mk() as El & { focus(o?: unknown): void };
  const close = mk(), have = mk(), err = mk(); err.hidden = true;
  const install = mk({ href: "https://x.test" });
  dlg.contains = (n) => n === dlg || n === close || n === have || n === install;
  const focus = { at: null as unknown };
  const tag = (e: El) => Object.assign(e, { focus: () => { focus.at = e; } });
  [dlg, close, have, install].forEach((e) => tag(e));
  Object.assign(parent, { removeChild: (n: El) => { n.parentNode = null; (parent as unknown as { gone: El }).gone = n; } });
  Object.assign(root, {
    querySelector: (sel: string) => ({ "[data-app-prompt-dialog]": dlg, "[data-app-prompt-close]": close, "[data-app-prompt-have]": have, "[data-app-prompt-error]": err }[sel] ?? null),
    getAttribute: (k: string) => root.attrs[k] ?? null,
  });
  for (const e of [close, have, err, dlg, install]) Object.assign(e, { addEventListener: (t: string, fn: (x: unknown) => void) => { (e.listeners[t] ||= []).push(fn); }, getAttribute: (k: string) => e.attrs[k] ?? null });
  Object.assign(dlg, { querySelectorAll: () => [install, have, close].filter((e) => !e.hidden) });
  const store: Record<string, string> = opts.stored ? { "no-sante-app-dismissed": opts.stored } : {};
  const storage = opts.storageBlocked ? { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } } : { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
  const keys: ((e: unknown) => void)[] = [];
  const posts: { path: string; init: Record<string, unknown> }[] = [];
  const document = {
    querySelector: (sel: string) => (sel === "[data-app-prompt]" ? root : null),
    addEventListener: (t: string, fn: (e: unknown) => void) => { if (t === "keydown") keys.push(fn); },
    removeEventListener: (t: string, fn: (e: unknown) => void) => { if (t === "keydown") keys.splice(keys.indexOf(fn), 1); },
    body: { classList: { add: (c: string) => root.classes.add(c), remove: (c: string) => root.classes.delete(c) } },
    get activeElement() { return focus.at; },
  };
  const fetchFn = (p: string, init: Record<string, unknown>) => { posts.push({ path: p, init }); return (opts.fetchAnswer ?? (() => Promise.resolve({ status: 200, json: () => Promise.resolve({ ok: true }) })))(); };
  const loc = { to: "" };
  const win = { localStorage: storage, sessionStorage: storage, location: { assign: (u: string) => { loc.to = u; } } };
  const ctx = vm.createContext({ document, window: win, fetch: fetchFn, FormData: class { append() {} }, console });
  vm.runInContext(readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "sante-app-prompt.js"), "utf8"), ctx, { filename: "sante-app-prompt.js" });
  const key = (k: string, extra: Record<string, unknown> = {}) => { const e = { key: k, prevented: false, preventDefault() { this.prevented = true; }, ...extra }; keys.slice().forEach((fn) => fn(e)); return e; };
  const click = (el: El) => (el.listeners.click || []).forEach((fn) => fn({}));
  return { root, parent, dlg, close, have, err, install, store, key, click, posts, focus, loc, keys };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

test("script: it opens (not hidden), locks the page scroll and focuses only the dialog, not a button", () => {
  const s = stage();
  assert.equal(s.root.hidden, false);
  assert.ok(s.root.classes.has("ap-open"));
  assert.equal(s.focus.at, s.dlg);
});

test("script: the X hides it and remembers this sign-in; Esc does the same", () => {
  const a = stage(); a.click(a.close);
  assert.equal(a.root.hidden, true);
  assert.equal(a.store["no-sante-app-dismissed"], "SESSION1");
  const b = stage(); const e = b.key("Escape");
  assert.equal(e.prevented, true);
  assert.equal(b.root.hidden, true);
  assert.equal(b.store["no-sante-app-dismissed"], "SESSION1");
});

test("script: the next page of the same sign-in stays closed; a new sign-in (a new session value) shows it again", () => {
  const same = stage({ stored: "SESSION1" });
  assert.equal(same.root.hidden, true);
  assert.equal((same.parent as unknown as { gone: unknown }).gone, same.root);
  const next = stage({ stored: "SESSION-OLD" });
  assert.equal(next.root.hidden, false);
});

test("script: with storage blocked the X still closes for this page and nothing throws", () => {
  const s = stage({ storageBlocked: true }); s.click(s.close);
  assert.equal(s.root.hidden, true);
});

test("script: Tab wraps inside the dialog and Shift+Tab wraps back", () => {
  const s = stage();
  s.focus.at = s.have; // the last focusable in order [install, have, close] is close
  s.focus.at = s.close;
  const t = s.key("Tab");
  assert.equal(t.prevented, true);
  assert.equal(s.focus.at, s.install);
  s.focus.at = s.install;
  const b = s.key("Tab", { shiftKey: true });
  assert.equal(b.prevented, true);
  assert.equal(s.focus.at, s.close);
});

test("script: installing is a plain link, the script marks nothing and closes nothing for it", () => {
  const s = stage();
  assert.equal((s.install.listeners.click ?? []).length, 0);
  assert.equal(s.posts.length, 0);
  assert.equal(s.root.hidden, false);
});

test("script: I already have the app posts to the confirm path; on ok the popup is removed for good", async () => {
  const s = stage(); s.click(s.have); await tick(); await tick();
  assert.equal(s.posts.length, 1);
  assert.equal(s.posts[0].path, "/dashboard/sante-app/confirm/");
  assert.equal(s.posts[0].init.method, "POST");
  assert.equal(s.posts[0].init.credentials, "same-origin");
  assert.equal(s.root.hidden, true);
  assert.equal((s.parent as unknown as { gone: unknown }).gone, s.root);
  assert.equal(s.store["no-sante-app-dismissed"], undefined); // confirming is not the X
});

test("script: on failure a short error shows, the popup stays and the button works again", async () => {
  const s = stage({ fetchAnswer: () => Promise.resolve({ status: 503, json: () => Promise.resolve({ ok: false }) }) });
  s.click(s.have); await tick(); await tick();
  assert.equal(s.root.hidden, false);
  assert.equal(s.err.hidden, false);
  assert.equal(s.err.textContent, "We couldn't save that. Please try again.");
  assert.equal(s.have.disabled, false);
  const n = stage({ fetchAnswer: () => Promise.reject(new Error("offline")) });
  n.click(n.have); await tick(); await tick();
  assert.equal(n.root.hidden, false);
  assert.equal(n.err.hidden, false);
});

test("script: a 401 from the route sends the member to its redirect", async () => {
  const s = stage({ fetchAnswer: () => Promise.resolve({ status: 401, json: () => Promise.resolve({ ok: false, signed_out: true, redirect: "/" }) }) });
  s.click(s.have); await tick(); await tick();
  assert.equal(s.loc.to, "/");
});

test("the stylesheet centres the popup at every width and is never a bottom sheet", () => {
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "sante-app-prompt.css"), "utf8").replace(/\/\*[^]*?\*\//g, "");
  assert.match(css, /\.ap-back \{[^}]*display: flex; align-items: center; justify-content: center;/);
  assert.doesNotMatch(css, /flex-end|0 0;|bottom:\s*0|sheet|translateY|@media/);
  assert.doesNotMatch(css, /#(?:b8860b|d4af37|c9a227|ffd700)/i); // no gold
});

test("the gate and step pages never draw the popup, even with sante_app_prompt true (confirm email, final username, registration form)", () => {
  const d = dashOf(fake(() => new Response()));
  d.member = member({ sante_app_prompt: true }) as Dash["member"];
  const v = chrome(d.site, d.now, d.member, appPromptFor(d));
  assert.ok(v.app_prompt, "the chrome does carry it; the gate documents ignore it");
  const check = { email: "a***@x.test", verified: false, required: true, can_change: true, pending_email: "", code_sent: false, resend_in: 0, attempts_left: 5 };
  const pages = [
    confirmEmailDocument(v, { check, change: false, next: "", error_message: "", field_errors: {}, typed: "" } as never, "Juan").value,
    usernameDocument(v, { value: "", error: "" } as never, "Juan").value,
  ];
  for (const page of pages) assert.doesNotMatch(page, /data-app-prompt|sante-app-prompt|Get the Santé Mobile App/);
  assert.match(homeDocument(v, "Juan").value, /data-app-prompt/); // the dashboard proper still does
});

test("TWC-HOME-FIX-5: I already have the app is a small muted text link (a button element, same wording and hook) under the main button, on iPhone and Android", () => {
  for (const ua of [IPHONE, ANDROID]) {
    const page = pageFor({ sante_app_prompt: true }, ua);
    assert.match(page, /<button type="button" class="ap-link" data-app-prompt-have>I already have the app<\/button>/, ua);
    assert.ok(page.indexOf("data-app-prompt-install") < page.indexOf("data-app-prompt-have"), ua);
    assert.doesNotMatch(page, /ap-btn-quiet/);
  }
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "sante-app-prompt.css"), "utf8");
  assert.match(css, /\.ap-link \{[^}]*border: 0; background: transparent;[^}]*font-size: 13px;[^}]*text-decoration: none;/);
  assert.match(css, /\.ap-link:hover \{ text-decoration: underline; \}/); // underline on hover only, the house text-link pattern
  assert.doesNotMatch(css, /ap-btn-quiet/);
});

test("TWC-HOME-FIX-7: the app card sits between the line and the I-already-have-it link; no store link means no card; the icon is a square PNG with transparent corners", () => {
  const page = pageFor({ sante_app_prompt: true }, IPHONE);
  assert.ok(page.indexOf('id="ap-line"') < page.indexOf("data-app-prompt-card") && page.indexOf("data-app-prompt-card") < page.indexOf("data-app-prompt-have"));
  const two = pageFor({ sante_app_prompt: true }, IPHONE, { ios: "", android: "", fallback: "" });
  assert.doesNotMatch(two, /data-app-prompt-card/);
  const png = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "img", "sante-app-store-icon.png"));
  assert.equal(png.readUInt32BE(16), png.readUInt32BE(20)); // square
  assert.ok(png.readUInt32BE(16) >= 256 && png.readUInt32BE(16) <= 350);
  assert.equal(png[25], 6); // RGBA: corners are transparent
  const css = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "sante-app-prompt.css"), "utf8");
  assert.match(css, /\.ap-get \{[^}]*border-radius: 999px;/);
  assert.match(css, /\.ap-icon \{[^}]*width: 60px; height: 60px;/);
  assert.match(css, /html\[data-theme="dark"\] \.ap-get/);
  assert.match(css, /\.ap-dlg :is\(button, a\):focus-visible \{ outline: 2px solid var\(--pk-focus/);
});
