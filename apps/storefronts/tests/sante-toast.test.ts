/* TOAST-MATCH-DASH: one dashboard toast for every Santé dashboard page, the NegosyoOnline dash toast (apps/dash app.js toast()). */
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { makeDocument } from "./dom.mjs";
import { chrome, memberDocument } from "../src/views/sante/member.ts";
import { html } from "../src/lib/html.ts";
import { FILLED } from "./site.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const read = (f: string) => readFileSync(path.join(PUBLIC, f), "utf8");

type Fake = { attrs: Record<string, string>; classList: { contains(c: string): boolean }; textContent: string; children: Fake[]; parentNode: Fake | null; fire(t: string): void; querySelector(s: string): Fake | null; all(f?: (n: Fake) => boolean): Fake[] };

function load() {
  const document = makeDocument() as unknown as { body: Fake };
  const timers: { fn: () => void; ms: number }[] = [];
  const raf: (() => void)[] = [];
  const ctx = vm.createContext({ document, setTimeout: (fn: () => void, ms: number) => { timers.push({ fn, ms }); return timers.length; }, requestAnimationFrame: (fn: () => void) => raf.push(fn), String });
  const window: Record<string, unknown> = {};
  (ctx as Record<string, unknown>).window = window;
  vm.runInContext(read("js/sante-toast.js"), ctx, { filename: "sante-toast.js" });
  const toast = window.NOToast as (t: string, s?: string, k?: string) => Fake;
  const toasts = () => document.body.all((n: Fake) => n.classList.contains("toast"));
  return { document, toast, toasts, timers, raf };
}

test("NOToast builds the dash markup: icon, title, sub, close button, progress bar, role status", () => {
  const { toast, toasts, raf } = load();
  const t = toast("Link copied.", "Paste it anywhere.");
  assert.equal(toasts().length, 1);
  assert.equal(t.attrs["class"], "toast");
  assert.equal(t.attrs.role, "status");
  assert.deepEqual(t.children.map((c) => c.attrs["class"]), ["toast-icon", "toast-body", "toast-close", "toast-bar"]);
  const body = t.children[1].children;
  assert.deepEqual(body.map((c) => c.attrs["class"]), ["toast-title", "toast-sub"]);
  assert.equal(body[0].textContent, "Link copied.");
  assert.equal(body[1].textContent, "Paste it anywhere.");
  assert.equal(t.children[2].attrs["aria-label"], "Dismiss");
  assert.equal(t.children[0].children[0].children[0].attrs.d, "M5 12.5l4.5 4.5L19 7.5");
  assert.equal(t.classList.contains("show"), false);
  raf.forEach((f) => f());
  assert.equal(t.classList.contains("show"), true);
});

test("no sub line draws no empty paragraph; the text is set as text, never as HTML", () => {
  const { toast } = load();
  const t = toast("<b>x</b>");
  assert.deepEqual(t.children[1].children.map((c) => c.attrs["class"]), ["toast-title"]);
  assert.equal(t.children[1].children[0].textContent, "<b>x</b>");
});

test("the error kind is the red card with the exclamation icon; any other kind is the green one", () => {
  const { toast } = load();
  const bad = toast("That did not work", "Try again.", "error");
  assert.equal(bad.attrs["class"], "toast toast-error");
  assert.equal(bad.children[0].children[0].children[0].attrs.d, "M12 7v6M12 17h.01");
  assert.equal(toast("Saved", "", "whatever").attrs["class"], "toast");
});

test("the close button hides it and removes it; it closes once; it also closes by itself after 4.5 seconds", () => {
  const { toast, toasts, timers, raf } = load();
  const t = toast("Saved"); raf.forEach((f) => f());
  assert.ok(timers.some((x) => x.ms === 4500));
  t.children[2].fire("click");
  assert.equal(t.classList.contains("show"), false);
  timers.filter((x) => x.ms === 320).forEach((x) => x.fn());
  assert.equal(toasts().length, 0);
  timers.filter((x) => x.ms === 4500).forEach((x) => x.fn()); // the timer after a manual close does nothing more
  assert.equal(toasts().length, 0);
  const u = toast("Again"); timers.filter((x) => x.ms === 4500).at(-1)!.fn();
  assert.equal(u.classList.contains("show"), false);
});

test("a second toast sits on top of the first; each is removed on its own", () => {
  const { toast, toasts, timers } = load();
  const a = toast("One"), b = toast("Two");
  assert.deepEqual(toasts().map((n) => n.children[1].children[0].textContent), ["One", "Two"]);
  a.children[2].fire("click"); timers.filter((x) => x.ms === 320)[0].fn();
  assert.deepEqual(toasts(), [b]);
});

test("the stylesheet is the dash card at the top right, in Santé green, light and dark, with the phone layout", () => {
  const css = read("css/sante-toast.css");
  assert.match(css, /\.toast \{[^}]*position: fixed; top: 32px; right: 40px/);
  assert.match(css, /html\[data-theme="dark"\] \.toast \{/);
  assert.match(css, /\.toast\.toast-error \.toast-icon/);
  assert.match(css, /\.toast-bar \{[^}]*4\.5s linear/);
  assert.match(css, /@media \(max-width: 899\.98px\) \{ \.toast \{ top: calc\(8px \+ env\(safe-area-inset-top\)\); left: 16px; right: 16px/);
  assert.match(css, /prefers-reduced-motion/);
  assert.doesNotMatch(css, /bottom: *\d+px; *transform: *translate\(-50%/);
});

test("every member page loads the toast sheet and script; a signed-out page does not", () => {
  const c = chrome(FILLED);
  const on = memberDocument(c, { title: "T", member: "Ann", current: "home", content: html``, scripts: [] }).value;
  assert.match(on, /css\/sante-toast\.css\?v=[0-9a-f]{8}/);
  assert.match(on, /js\/sante-toast\.js\?v=[0-9a-f]{8}/);
  const off = memberDocument(c, { title: "T", member: null, current: "", content: html``, scripts: [] }).value;
  assert.doesNotMatch(off, /sante-toast/);
});

test("the old bottom pills are gone: no phq-toast, ac-toast or ds-flash in any storefront script, sheet or page", () => {
  for (const dir of ["js", "css"]) for (const f of readdirSync(path.join(PUBLIC, dir))) {
    const text = read(`${dir}/${f}`);
    assert.doesNotMatch(text, /phq-toast|ac-toasts?\b|ds-flash|sms-toast-bar|\.sms-app \.toast/, `${dir}/${f}`);
  }
  for (const f of readdirSync(path.join(import.meta.dirname, "..", "src", "views", "sante"))) {
    assert.doesNotMatch(readFileSync(path.join(import.meta.dirname, "..", "src", "views", "sante", f), "utf8"), /phq-toast|ac-toasts/, f);
  }
});

test("the page scripts route their messages through window.NOToast", () => {
  for (const f of ["js/pack-account.js", "js/pack-partnership.js", "js/store-distributors.js", "js/pack-media.js", "js/pic-detail.js", "js/owner-dash.js", "js/sms-dash.js"]) {
    assert.match(read(f), /window\.NOToast/, f);
  }
  for (const f of ["js/owner-dash.js", "js/sms-dash.js"]) assert.doesNotMatch(read(f), /toast-bar|createElementNS/, f);
});
