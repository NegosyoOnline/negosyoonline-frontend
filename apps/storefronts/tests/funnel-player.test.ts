/* ACADEMY-FIX-1 (ClickUp z8uq9mvgjp): the funnel's video player shared with the Academy lesson player and the Command Center lesson preview
   (public/assets/sante/js/funnel-player.js, the bunny() helper and the reel's muted-autoplay-then-green-button pattern of pack-landing.js).
   The script is run against a small stand-in browser: an iframe that records the player.js messages posted to it, a box, a button. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const SRC = readFileSync(path.join(PUBLIC, "js", "funnel-player.js"), "utf8");
const EMBED = "https://iframe.mediadelivery.net/embed/816560/0a1b2c3d-4e5f-6789-abcd-0123456789ab";

type Msg = { method: string; value?: unknown };
class Frame {
  attrs: Record<string, string> = {}; style: Record<string, string> = {}; title = ""; src = ""; sent: Msg[] = []; on: Record<string, () => void> = {};
  contentWindow = { postMessage: (m: string, origin: string) => { assert.equal(origin, "https://iframe.mediadelivery.net"); this.sent.push(JSON.parse(m)); } };
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  addEventListener(t: string, f: () => void) { this.on[t] = f; }
}
/** a plain element for the lock's own pieces (stage, shield, row, buttons) */
class El {
  className = ""; innerHTML = ""; hidden = false; type = ""; attrs: Record<string, string> = {}; style: Record<string, string> = {}; kids: El[] = []; parentNode: El | null = null; on: Record<string, () => void> = {};
  tag: string;
  constructor(tag: string) { this.tag = tag; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  addEventListener(t: string, f: () => void) { this.on[t] = f; }
  appendChild(c: El) { c.parentNode = this; this.kids.push(c); return c; }
  removeChild(c: El) { this.kids = this.kids.filter((k) => k !== c); c.parentNode = null; }
  ctl(name: string): El { const hit = this.kids.find((k) => k.attrs["data-fp-ctl"] === name); if (!hit) throw new Error(name); return hit; }
}
class Btn {
  hidden = true; innerHTML = ""; firstChild: unknown = null; removed = false; click: (() => void) | null = null;
  addEventListener(t: string, f: () => void) { if (t === "click") this.click = f; }
  remove() { this.removed = true; }
}
function setup(opts: { calm?: boolean; lock?: boolean; noFs?: boolean } = {}) {
  const btn = new Btn(), frames: Frame[] = [], events: { name: string; detail: { frame?: Frame; muted?: boolean; reloaded?: boolean } }[] = [], attrs: Record<string, string> = { "data-fp-src": EMBED, "data-fp-title": "Lesson one", "data-fp-sandbox": "1", ...(opts.lock ? { "data-fp-lock": "1" } : {}) };
  const classes = new Set<string>(), boxKids: El[] = [];
  const box = {
    getAttribute: (k: string) => attrs[k] ?? null,
    querySelector: (sel: string) => (sel === "[data-fp-play]" ? btn : null),
    // the plain preview inserts the frame itself; the lock inserts its stage (which holds the frame)
    insertBefore: (f: Frame | El) => { if (!(f instanceof Frame)) { boxKids.unshift(f); f.parentNode = box as unknown as El; stage = f; } },
    appendChild: (c: El) => { c.parentNode = box as unknown as El; boxKids.push(c); return c; },
    removeChild: (c: El) => { const i = boxKids.indexOf(c); if (i >= 0) boxKids.splice(i, 1); c.parentNode = null; },
    classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) },
    requestFullscreen: opts.noFs ? undefined : () => { fsCalls += 1; return Promise.resolve(); },
    firstChild: null,
    dispatchEvent: (e: { name: string; detail: never }) => { events.push(e); },
  };
  let stage: El | null = null, fsCalls = 0;
  const listeners: Record<string, (e: unknown) => void> = {};
  const window = {
    matchMedia: (q: string) => ({ matches: !!opts.calm && /reduced-motion/.test(q) }),
    addEventListener: (t: string, f: (e: unknown) => void) => { listeners[t] = f; },
    removeEventListener: (t: string) => { delete listeners[t]; },
  } as Record<string, unknown>;
  const docOn: Record<string, (e?: unknown) => void> = {};
  const root = { style: { overflow: "" } };
  const document = { createElement: (tag: string) => { if (tag !== "iframe") return new El(tag); const f = new Frame(); frames.push(f); return f; }, querySelectorAll: () => [], addEventListener: (t: string, f: () => void) => { docOn[t] = f; }, removeEventListener: (t: string) => { delete docOn[t]; }, documentElement: root, fullscreenElement: null as unknown };
  class CustomEvent { name: string; detail: unknown; constructor(name: string, init: { detail: unknown }) { this.name = name; this.detail = init.detail; } }
  vm.runInNewContext(SRC, { window, document, URL, CustomEvent, JSON });
  const FP = window.NOFunnelPlayer as { preview(box: unknown): { destroy(): void; unlock(): void } };
  const handle = FP.preview(box);
  const ready = () => listeners.message?.({ origin: "https://iframe.mediadelivery.net", source: frames[0].contentWindow, data: JSON.stringify({ context: "player.js", event: "ready" }) });
  const player = (event: string) => listeners.message?.({ origin: "https://iframe.mediadelivery.net", source: frames[0].contentWindow, data: JSON.stringify({ context: "player.js", event }) });
  const cmds = () => frames[0].sent.map((m) => m.method).filter((m) => m !== "addEventListener");
  return { btn, frames, events, handle, ready, listeners, player, cmds, classes, boxKids, stage: () => stage!, fsCalls: () => fsCalls, docOn, root, document };
}
const q = (src: string) => Object.fromEntries(new URL(src).searchParams);

test("on open the lesson video autoplays muted, inline, no loop, with the green play button on top, and nothing says it has sound", () => {
  const t = setup();
  assert.equal(t.frames.length, 1);
  const f = t.frames[0];
  assert.equal(new URL(f.src).origin + new URL(f.src).pathname, EMBED); // the same embed host and address the API gave
  assert.deepEqual(q(f.src), { autoplay: "true", muted: "true", preload: "true", loop: "false", playsinline: "true" });
  assert.match(f.attrs.allow, /autoplay/);
  assert.equal(f.attrs.sandbox, "allow-scripts allow-same-origin allow-presentation");
  assert.equal(f.title, "Lesson one");
  assert.equal(t.btn.hidden, false, "the button shows over the muted preview");
  assert.match(t.btn.innerHTML, /pp-reel-icon[^]*pp-reel-tri/); // the funnel's green icon, filled in when the button is empty
  assert.deepEqual(t.events.map((e) => [e.name, e.detail.muted]), [["nofp:mount", true]]); // a mount, but no "nofp:sound": the preview counts for nothing
});

test("the green button restarts it from 0:00 with sound through player.js, no loop, and then goes", () => {
  const t = setup();
  t.ready();
  t.btn.click!();
  assert.deepEqual(t.frames[0].sent.map((m) => m.method).filter((m) => m !== "addEventListener"), ["setLoop", "setCurrentTime", "unmute", "setVolume", "play"]);
  const sent = t.frames[0].sent;
  assert.equal(sent.find((m) => m.method === "setLoop")!.value, false);
  assert.equal(sent.find((m) => m.method === "setCurrentTime")!.value, 0);
  assert.equal(sent.find((m) => m.method === "setVolume")!.value, 100);
  assert.equal(t.btn.hidden, true);
  assert.equal(t.btn.removed, true);
  assert.deepEqual([t.events.at(-1)!.name, t.events.at(-1)!.detail.reloaded], ["nofp:sound", false]);
  assert.equal(t.frames.length, 1, "the same player, not a second one");
});

test("when the player has not said ready the button reloads the same address with sound, from 0:00, no loop (the funnel's fallback)", () => {
  const t = setup();
  t.btn.click!();
  assert.deepEqual(q(t.frames[0].src), { autoplay: "true", muted: "false", preload: "true", loop: "false", playsinline: "true" });
  assert.equal(t.frames[0].sent.filter((m) => m.method !== "addEventListener").length, 0, "no command was posted to a player that is not ready");
  assert.equal(t.btn.removed, true);
  assert.deepEqual([t.events.at(-1)!.name, t.events.at(-1)!.detail.reloaded], ["nofp:sound", true]);
});

test("under reduced motion nothing autoplays: no frame until the button, which mounts the player with sound", () => {
  const t = setup({ calm: true });
  assert.equal(t.frames.length, 0);
  assert.equal(t.btn.hidden, false);
  assert.equal(t.events.length, 0);
  t.btn.click!();
  assert.equal(t.frames.length, 1);
  assert.deepEqual(q(t.frames[0].src), { autoplay: "true", muted: "false", preload: "true", loop: "false", playsinline: "true" });
  assert.equal(t.btn.removed, true);
  assert.deepEqual(t.events.map((e) => e.name), ["nofp:mount", "nofp:sound"]);
});

test("only the frame's own origin and window are heard, and destroy() stops listening", () => {
  const t = setup();
  t.listeners.message?.({ origin: "https://evil.test", source: t.frames[0].contentWindow, data: JSON.stringify({ context: "player.js", event: "ready" }) });
  t.btn.click!();
  assert.equal(t.frames[0].sent.some((m) => m.method === "setCurrentTime"), false, "a ready from another origin is ignored, so the reload fallback ran");
  t.handle.destroy();
  assert.equal(t.listeners.message, undefined);
});

test("the landing page and the lesson player share this one helper; the landing script no longer holds its own copy", () => {
  const landing = readFileSync(path.join(PUBLIC, "js", "pack-landing.js"), "utf8");
  assert.doesNotMatch(landing, /var bunny=function/);
  assert.match(landing, /var bunny=window\.NOFunnelPlayer\.bunny;/);
  assert.match(SRC, /var bunny=function\(fr\)\{/);
  assert.match(SRC, /send\("setLoop",false\);send\("setCurrentTime",0\);send\("unmute"\);send\("setVolume",100\);send\("play"\)/);
});

test("a lesson that is not completed (data-fp-lock) asks the embed to hide the speed menu, also after the reload fallback; a completed lesson and the funnel do not", () => {
  const t = setup({ lock: true });
  assert.deepEqual(q(t.frames[0].src), { autoplay: "true", muted: "true", preload: "true", loop: "false", playsinline: "true", showSpeed: "false" });
  t.btn.click!(); // not ready yet: the reload keeps the same address, still without the speed menu
  assert.equal(q(t.frames[0].src).showSpeed, "false");
  assert.equal(q(t.frames[0].src).muted, "false");
  const calm = setup({ lock: true, calm: true });
  calm.btn.click!();
  assert.equal(q(calm.frames[0].src).showSpeed, "false");
  assert.equal("showSpeed" in q(setup().frames[0].src), false);
});

/* ---- Round 2 (ClickUp z8uq9mvk3u, Coach Ed 2026-12-19): no timeline until the lesson is completed ----------------------------------- */

test("the lock crops Bunny's bar away: a frame two bar heights taller than the box, one bar height up, no input, in a stage with a shield and our own row", () => {
  const t = setup({ lock: true });
  const f = t.frames[0];
  assert.match(f.style.cssText, /top:calc\(-1 \* var\(--fp-b, 96px\)\);height:calc\(100% \+ 2 \* var\(--fp-b, 96px\)\)/);
  assert.match(f.style.cssText, /pointer-events:none/);
  assert.equal(f.attrs.tabindex, "-1");
  assert.equal(t.stage().kids.length, 1);
  assert.equal(t.stage().kids[0] as unknown, f as unknown, "the frame sits in the stage");
  assert.equal(t.stage().className, "fp-stage");
  assert.deepEqual(t.boxKids.map((k) => k.className), ["fp-stage", "fp-shield", "fp-ctr", "fp-exit"]);
  assert.equal(t.boxKids[1].attrs["aria-hidden"], "true");
  assert.ok(t.classes.has("fp-lock"));
});

test("the lock's row has play/pause, mute and fullscreen only: no timeline, time, speed, settings or links", () => {
  const t = setup({ lock: true });
  const row = t.boxKids.find((k) => k.className === "fp-ctr")!;
  assert.deepEqual(row.kids.map((k) => k.attrs["data-fp-ctl"]), ["play", "mute", "fs"]);
  assert.ok(row.kids.every((k) => k.tag === "button"));
  assert.doesNotMatch(SRC.match(/var buildLock[^]*?\n};/)![0], /range|slider|<a |href|speed|duration|seek/i);
});

test("our controls drive the embed over player.js: pause/play, mute/unmute", () => {
  const t = setup({ lock: true });
  t.ready();
  t.btn.click!(); // the green button: from 0:00 with sound
  const row = t.boxKids.find((k) => k.className === "fp-ctr")!;
  const before = t.cmds().length;
  t.player("play");
  row.ctl("play").on.click(); // playing: pause
  row.ctl("mute").on.click(); // has sound: mute
  t.player("pause");
  row.ctl("play").on.click(); // paused: play
  row.ctl("mute").on.click(); // muted: unmute
  assert.deepEqual(t.cmds().slice(before), ["pause", "mute", "play", "unmute", "setVolume"]);
  assert.match(row.ctl("mute").innerHTML, /14 3\.2/, "the volume icon shows once unmuted");
});

test("a play or an unmute before the sound start is the green button (from 0:00 with sound), so the lesson's progress counts", () => {
  const t = setup({ lock: true });
  t.ready();
  const row = t.boxKids.find((k) => k.className === "fp-ctr")!;
  row.ctl("mute").on.click();
  assert.deepEqual(t.cmds(), ["setLoop", "setCurrentTime", "unmute", "setVolume", "play"]);
  assert.deepEqual(t.events.map((e) => e.name), ["nofp:mount", "nofp:sound"]);
  assert.equal(t.btn.removed, true);
});

test("fullscreen is the box itself; without element fullscreen (iPhone Safari) a fixed full-viewport fallback with a close button", () => {
  const t = setup({ lock: true });
  const row = t.boxKids.find((k) => k.className === "fp-ctr")!, exit = t.boxKids.find((k) => k.className === "fp-exit")!;
  row.ctl("fs").on.click();
  assert.equal(t.fsCalls(), 1);
  const n = setup({ lock: true, noFs: true });
  const nrow = n.boxKids.find((k) => k.className === "fp-ctr")!, nexit = n.boxKids.find((k) => k.className === "fp-exit")!;
  assert.equal(nexit.hidden, true);
  nrow.ctl("fs").on.click();
  assert.ok(n.classes.has("fp-cssfs") && n.classes.has("fp-isfs"));
  assert.equal(nexit.hidden, false);
  assert.equal(n.root.style.overflow, "hidden");
  nexit.on.click();
  assert.ok(!n.classes.has("fp-cssfs") && !n.classes.has("fp-isfs"));
  assert.equal(n.root.style.overflow, "");
  assert.ok(exit);
});

test("unlock() (the lesson is completed) removes the crop, the shield and our row and keeps the same frame, so Bunny's own full bar shows", () => {
  const t = setup({ lock: true });
  const f = t.frames[0];
  t.handle.unlock();
  assert.deepEqual(t.boxKids.map((k) => k.className), [""], "only the stage is left");
  assert.equal(t.stage().className, "", "the stage is no longer a box");
  assert.equal(t.stage().style.cssText, "display:contents");
  assert.equal(f.style.cssText, "border:0;position:absolute;top:0;left:0;height:100%;width:100%;");
  assert.ok(!t.classes.has("fp-lock"));
  assert.equal(t.frames.length, 1, "no remount");
  t.handle.unlock(); // a second call does nothing
});

test("without the lock the box gets the plain full player: no crop, no stage, no shield, no controls (completed lesson, Command Center preview, funnel)", () => {
  const t = setup();
  const f = t.frames[0];
  assert.equal(f.style.cssText, "border:0;position:absolute;top:0;left:0;height:100%;width:100%;");
  assert.equal(f.attrs.tabindex, undefined);
  assert.deepEqual(t.boxKids, []);
  assert.ok(!t.classes.has("fp-lock"));
  t.handle.unlock(); // harmless
  assert.match(readFileSync(path.join(PUBLIC, "css", "pack-member-bar.css"), "utf8"), /\.tr-player\.fp-lock \{ --fp-b: 96px; \}/);
});
