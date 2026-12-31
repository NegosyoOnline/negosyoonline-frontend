/* A reviewer's session (z8uq9myu18): GET /sites/ marks its store `inbox_here: true`, and /inbox/ then works the Inbox on the dash, Messenger only.
   Absent or anything but true is the "Moved to your Santé Dashboard" card, as before. The fake API refuses what the server refuses this session. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "assets", "js");
const read = (f) => fs.readFileSync(path.join(JS, f), "utf8");
const A = "site_aaaaaaaaaaaaaaaaaaaa", REF = "fm_aaaaaaaaaaaaaaaaaaaaaaaa";
const BASE = `/sites/${A}/inquiries/`;
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };

function makeClock() {
  let now = 0, seq = 0, timers = [];
  return {
    setTimeout(fn, ms) { const id = ++seq; timers.push({ id, at: now + (ms || 0), fn }); return id; },
    clearTimeout(id) { timers = timers.filter((t) => t.id !== id); },
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = timers.filter((t) => t.at <= end).sort((x, y) => x.at - y.at || x.id - y.id)[0];
        if (!next) break;
        timers = timers.filter((t) => t !== next); now = next.at; next.fn(); await settle();
      }
      now = end; await settle();
    },
  };
}

/* `flag` is the site's inbox_here; undefined leaves the key out. */
function boot(flag) {
  const doc = makeDocument(), calls = [], bodies = [], streams = [], clock = makeClock();
  const make = doc.createElement;
  doc.createElement = (tag) => { const n = make(tag); n.replaceChild = (fresh, old) => { n.insertBefore(fresh, old); n.removeChild(old); return old; }; n.dispatchEvent = (e) => n.fire(e.type); return n; };
  doc.createTextNode = (t) => { const w = make("span"); w.textContent = t; return w.firstChild; };
  const page = doc.body.appendChild(doc.createElement("div")); page.setAttribute("id", "view-inbox");
  const setBox = doc.createElement("div"); setBox.setAttribute("id", "ib-settings"); setBox.hidden = true;
  for (const id of ["ib-root", "ib-live"]) { const n = doc.createElement("div"); n.setAttribute("id", id); page.appendChild(n); }
  for (const id of ["ibs-root", "ibs-live", "ibs-sms-root", "sg-root"]) { const n = doc.createElement("div"); n.setAttribute("id", id); setBox.appendChild(n); }
  page.appendChild(setBox);
  const links = (attr) => { const a = doc.createElement("a"); a.setAttribute(attr, ""); a.setAttribute("data-route", attr.split("-")[1]); a.hidden = true; page.appendChild(a); return a; };
  const inboxNav = links("data-inbox-nav"), smsNav = links("data-sms-nav");
  doc.querySelectorAll = (sel) => (sel === "[data-inbox-nav]" ? [inboxNav] : sel === "[data-sms-nav]" ? [smsNav] : []);
  const site = { id: A, template: "sante", display_name: "Test Store", host: "store.negosyotest.com", ...(flag === undefined ? {} : { inbox_here: flag }) };
  const at = new Date().toISOString();
  const row = { ref: REF, display_name: "Maria Santos", snippet: "Hi po", updated_at: at, channel: "messenger", status: "open", unread: true };
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", ""), bare = p.split("?")[0];
    calls.push(opts.method + " " + p);
    if (opts.body) bodies.push(JSON.parse(opts.body));
    const ok = (body) => ({ status: 200, body });
    let a = { status: 403, body: { error: { code: "forbidden", message: "This sign-in cannot do that." } } };
    if (bare === "/sites/") a = ok({ items: [site], next_cursor: null });
    else if (bare === BASE + "channels/") a = ok({ webchat_enabled: true, sms_available: true, messenger_available: true });
    else if (bare === BASE + "unread/") a = ok({ count: 1 });
    else if (bare === BASE + "conversations/") a = ok({ items: [row], stored_next_cursor: null, unread_total: 1 });
    else if (bare === `${BASE}conversations/${REF}/`) a = ok({ ...row, messages: [{ id: "m1", direction: "in", text: "Hi po", at }], replies: [], reply: { open: true, reason: "" }, reply_window: { open: true, closes_at: new Date(Date.now() + 3600000).toISOString() } });
    else if (bare === `${BASE}conversations/${REF}/read/`) a = ok({});
    else if (bare === `${BASE}conversations/${REF}/reply/`) a = ok({ state: "sent" });
    else if (bare === BASE + "messenger/connection/") a = ok({ status: "active", page_name: "Test Page" });
    else if (bare === BASE + "messenger/latest-post/") a = ok({ status: "ok", post: { text: "Reviewer post", created_at: at, permalink: "https://www.facebook.com/1/posts/2" } });
    return Promise.resolve({ ok: a.status < 300, status: a.status, json: () => Promise.resolve(a.body) });
  };
  class EventSource {
    constructor(url) { this.url = url; this.readyState = 0; this.on = {}; streams.push(this); }
    addEventListener(t, f) { this.on[t] = f; }
    close() { this.readyState = 2; }
    refuse() { this.readyState = 2; this.on.error(); }
  }
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1" }, addEventListener() {}, removeEventListener() {}, innerHeight: 800, history: { replaceState() {} } };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const context = vm.createContext({ window, document: doc, EventSource, Event: class { constructor(type) { this.type = type; } }, location: { search: "", pathname: "/inbox/", replace() {}, assign() {} }, console, URL, URLSearchParams, Promise, Intl, Uint8Array, Date,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, localStorage: storage, sessionStorage: storage, requestAnimationFrame() {}, fetch });
  for (const f of ["app.js", "inbox-moved.js", "inbox-sms.js", "inbox-comments.js", "inbox.js", "inbox-settings.js"]) vm.runInContext(read(f), context, { filename: f });
  const $ = (id) => doc.getElementById(id);
  const all = (cls) => $("ib-root").all((n) => n.classList.contains(cls));
  return { calls, bodies, streams, clock, window, $, all, inboxNav, smsNav,
    tabs: () => all("ib-tab").map((b) => b.textContent),
    async open(tab = "") { window.NOInbox.probe(); window.NOInbox.show("inbox", tab); await settle(); } };
}

const REFUSED = /comments|sms\/|stream|media|contacts|messenger\/pages/;

test("inbox_here true: the Inbox with Messenger only, no card, the menu item shown and SMS hidden", async () => {
  const t = boot(true);
  await t.open();
  assert.doesNotMatch(t.$("ib-root").textContent, /Moved to your Santé Dashboard/);
  assert.deepEqual(t.tabs(), ["FB Messenger", "Settings"]);
  assert.match(t.$("ib-root").textContent, /Maria Santos/);
  assert.equal(t.inboxNav.hidden, false);
  assert.equal(t.smsNav.hidden, true);
  await t.clock.advance(130000);
  assert.deepEqual(t.calls.filter((c) => REFUSED.test(c)), []);
});

test("no live stream is opened, the server refuses it; polling reads Messenger and no error shows", async () => {
  const t = boot(true);
  await t.open();
  assert.equal(t.streams.length, 0);
  const before = t.calls.filter((c) => c.startsWith(`GET ${BASE}conversations/?channel=nosms`)).length;
  await t.clock.advance(15000);
  assert.ok(t.calls.filter((c) => c.startsWith(`GET ${BASE}conversations/?channel=nosms`)).length > before);
  assert.doesNotMatch(t.$("ib-root").textContent, /cannot do that|couldn.t load/);
});

test("a reply goes through conversations/<ref>/reply/, with the 24-hour notice", async () => {
  const t = boot(true);
  await t.open();
  t.all("ib-item")[0].fire("click");
  await settle();
  assert.match(t.$("ib-root").textContent, /You can reply until/);
  const box = t.$("ib-rb");
  box.value = "Hello"; box.fire("input");
  t.all("ib-reply")[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Send")[0].fire("click");
  await settle();
  assert.ok(t.calls.includes(`POST ${BASE}conversations/${REF}/reply/`));
  assert.equal(t.bodies[0].text, "Hello");
  assert.deepEqual(t.calls.filter((c) => REFUSED.test(c)), []);
});

test("Inbox Settings for that session is the Messenger card alone", async () => {
  const t = boot(true);
  await t.open("settings");
  const text = t.$("ibs-root").textContent;
  assert.match(text, /Facebook Messenger/);
  assert.match(text, /Test Page/);
  assert.match(text, /Latest post on your Page/);
  assert.match(text, /Reviewer post/);
  assert.match(text, /View on Facebook/);
  assert.doesNotMatch(text, /Inbox channels|Website chat|Email|cannot do that/);
  assert.deepEqual(t.calls.filter((c) => REFUSED.test(c)), []);
});

test("the key absent, false or not exactly true: the card, as today, and nothing is read", async () => {
  for (const flag of [undefined, false, "true", 1]) {
    const t = boot(flag);
    await t.open();
    assert.match(t.$("ib-root").textContent, /Moved to your Santé Dashboard/, String(flag));
    assert.equal(t.inboxNav.hidden, true, String(flag));
    assert.equal(t.all("ib-tab").filter((b) => b.textContent !== "Settings").length, 0, String(flag));
    assert.equal(t.calls.some((c) => c.includes("/conversations/")), false, String(flag));
    assert.equal(t.streams.length, 0, String(flag));
  }
});
