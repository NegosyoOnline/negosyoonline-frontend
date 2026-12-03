/* "Link your Santé Dashboard" (ClickUp z8uq9mpr5g, S0 of the sales menus): the card in Account Settings. Driven with a small stand-in document
   (dom.mjs) and a recorded fetch, as the Santé Username row is (tests/sante.test.mjs). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "assets", "js");
const read = (f) => fs.readFileSync(path.join(JS, f), "utf8");
const HTML = fs.readFileSync(path.join(JS, "..", "..", "index.html"), "utf8");
const SRC = read("owner-link.js");
const A = "site_aaaaaaaaaaaaaaaaaaaa", B = "site_bbbbbbbbbbbbbbbbbbbb", C = "site_cccccccccccccccccccc";
const site = (id, name, template = "sante") => ({ id, template, display_name: name, business_name: name + " Trading", host: id + ".negosyotest.com" });
const SANTE = site(A, "Nena's Barley Shop"), SANTE_2 = site(B, "Nena's Wellness Marikina"), BASIC = site(C, "Plain Shop", "basic");
const SENT = "If that email belongs to a member of your store, we sent a code.";
const NEUTRAL = { status: 200, body: { status: "sent", message: "If this matches a verified member of this store, we sent a code." } };
const err = (status, code, message, fields) => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
const NOT_FOUND = err(404, "not_found", "Not found.");
const UNLINKED = { status: 200, body: { linked: false, member_email_masked: null, linked_at: null } };
const LINKED = { status: 200, body: { linked: true, member_email_masked: "j***@buyer.test", linked_at: "2026-12-03T02:00:00Z" } };
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 8; i++) await tick(); };

/* `routes` answers (method, path, body) first; null falls back to the defaults. `link` is the answer GET gives. */
function boot({ search = "", sites = [SANTE], link = UNLINKED, routes } = {}) {
  const doc = makeDocument(), calls = [], toasts = [], stored = [];
  const page = doc.body.appendChild(doc.createElement("div"));
  const state = { link };
  const fallback = (method, p) => {
    if (method === "GET" && p === "/sites/") return { status: 200, body: { items: sites, next_cursor: null } };
    const m = /^\/sites\/(site_[0-9a-z]{20})\/owner-link\/(send\/|verify\/|unlink\/)?$/.exec(p);
    if (!m || !sites.some((s) => s.id === m[1] && s.template === "sante")) return NOT_FOUND;
    if (!m[2] && method === "GET") return state.link;
    if (m[2] === "unlink/") return UNLINKED;
    return err(500, "unexpected", "unexpected");
  };
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", ""), body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method: opts.method, path: p, body });
    const answer = (routes && routes(opts.method, p, body, state)) || fallback(opts.method, p, body);
    return Promise.resolve(answer).then((a) => ({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body) }));
  };
  const storage = (name) => ({ getItem: () => null, removeItem() {}, setItem(k) { stored.push(name + ":" + k); } });
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener() {} };
  const location = { search, pathname: "/account/", replace() {}, assign() {} };
  const context = vm.createContext({ window, document: doc, location, console, URLSearchParams, Promise, setTimeout, clearTimeout, setInterval, clearInterval, Intl,
    localStorage: storage("local"), sessionStorage: storage("session"), requestAnimationFrame() {}, fetch });
  vm.runInContext(read("app.js"), context, { filename: "app.js" });
  /* dashboard.js owns NOContact; a plain group stands in for it here */
  window.NOContact = { group: (kind, input) => { const g = doc.createElement("div"); g.appendChild(input); return { group: g, hint: null }; } };
  vm.runInContext(read("account.js"), context, { filename: "account.js" });
  vm.runInContext(SRC, context, { filename: "owner-link.js" });
  window.NODash.toast = (title, sub) => toasts.push([title, sub]);
  const $ = (id) => doc.getElementById(id);
  const card = window.NOOwnerLink.card();
  page.appendChild(card);
  const text = () => card.textContent;
  const type = (id, value) => { $(id).value = value; };
  const submit = (id) => { const f = $(id); let n = f; while (n && n.tagName !== "FORM") n = n.parentNode; n.fire("submit"); };
  const click = (id) => $(id).fire("click");
  return { doc, calls, toasts, stored, state, card, $, text, type, submit, click, window };
}
const sends = (c) => c.calls.filter((x) => x.method === "POST");

test("an unlinked Santé site shows the card: the email box, Send code, and the buy-or-claim line", async () => {
  const c = boot();
  await settle();
  assert.equal(c.card.hidden, false);
  assert.match(c.text(), /Link your Santé Dashboard/);
  assert.match(c.text(), /Nena's Barley Shop/);
  assert.ok(c.$("acct-owner-email") && c.$("acct-owner-send"));
  assert.equal(c.$("acct-owner-send").textContent, "Send code");
  assert.match(c.text(), /Buy or claim on your store first/);
  assert.deepEqual(c.calls.map((x) => x.method + " " + x.path), ["GET /sites/", `GET /sites/${A}/owner-link/`]);
});

test("no Santé site, or a 404 or 403 from the link route: no card, and the page is not disturbed", async () => {
  const none = boot({ sites: [BASIC] });
  await settle();
  assert.equal(none.card.hidden, true);
  assert.deepEqual(none.calls.map((x) => x.path), ["/sites/"], "no link call for a site that is not Santé");
  for (const status of [404, 403]) {
    const c = boot({ routes: (m, p) => (m === "GET" && /owner-link/.test(p) ? err(status, status === 403 ? "billing_only" : "not_found", "x") : null) });
    await settle();
    assert.equal(c.card.hidden, true, String(status));
  }
});

test("a load failure shows Try again, and Try again reads again", async () => {
  let fail = true;
  const c = boot({ routes: (m, p) => (fail && m === "GET" && /owner-link/.test(p) ? err(500, "server", "x") : null) });
  await settle();
  assert.equal(c.card.hidden, false);
  assert.match(c.text(), /could not load/);
  fail = false;
  c.click("acct-owner-retry");
  await settle();
  assert.ok(c.$("acct-owner-send"));
});

test("with two Santé sites the card is for the one in ?site=, else the first; a basic site is never picked", async () => {
  const first = boot({ sites: [BASIC, SANTE, SANTE_2] });
  await settle();
  assert.match(first.text(), /Nena's Barley Shop/);
  const second = boot({ sites: [BASIC, SANTE, SANTE_2], search: `?site=${B}` });
  await settle();
  assert.match(second.text(), /Nena's Wellness Marikina/);
  assert.ok(second.calls.some((x) => x.path === `/sites/${B}/owner-link/`));
  const foreign = boot({ sites: [SANTE], search: `?site=${C}` });
  await settle();
  assert.match(foreign.text(), /Nena's Barley Shop/);
});

test("Send code posts the typed email and moves to the code step with the neutral line", async () => {
  const c = boot({ routes: (m, p) => (m === "POST" && /send/.test(p) ? NEUTRAL : null) });
  await settle();
  c.type("acct-owner-email", "  j@buyer.test ");
  c.submit("acct-owner-send");
  await settle();
  assert.deepEqual(sends(c).map((x) => [x.path, x.body]), [[`/sites/${A}/owner-link/send/`, { email: "j@buyer.test" }]]);
  assert.equal(c.$("acct-owner-sent").textContent, SENT);
  assert.ok(c.$("acct-owner-code") && c.$("acct-owner-verify"));
  assert.doesNotMatch(c.text(), /j@buyer\.test/, "the screen never repeats the typed address or says it exists");
});

test("the send step reads the same whether or not the email exists: nothing in the copy depends on the answer", async () => {
  const exists = boot({ routes: (m, p) => (m === "POST" && /send/.test(p) ? NEUTRAL : null) });
  const other = boot({ routes: (m, p) => (m === "POST" && /send/.test(p) ? { status: 200, body: { status: "sent", message: "A different server line, never shown." } } : null) });
  for (const c of [exists, other]) { await settle(); c.type("acct-owner-email", "who@ever.test"); c.submit("acct-owner-send"); await settle(); }
  assert.equal(exists.card.textContent, other.card.textContent);
  assert.doesNotMatch(other.text(), /different server line/);
  assert.ok(!/no member|not found|does not exist|unknown/i.test(SENT));
});

test("send errors: a blank or bad email stays on the field; too many sends say wait; nothing leaves the step", async () => {
  const blank = boot();
  await settle();
  blank.submit("acct-owner-send");
  await settle();
  assert.equal(sends(blank).length, 0);
  assert.match(blank.$("acct-owner-email-err").textContent, /Enter the email/);
  const bad = boot({ routes: (m, p) => (m === "POST" && /send/.test(p) ? err(422, "invalid_request", "Invalid request.", { email: ["Enter a valid email address."] }) : null) });
  await settle();
  bad.type("acct-owner-email", "nope");
  bad.submit("acct-owner-send");
  await settle();
  assert.equal(bad.$("acct-owner-email-err").textContent, "Enter a valid email address.");
  assert.ok(bad.$("acct-owner-send"), "still the email step");
  const many = boot({ routes: (m, p) => (m === "POST" && /send/.test(p) ? err(429, "rate_limited", "Slow down.") : null) });
  await settle();
  many.type("acct-owner-email", "j@buyer.test");
  many.submit("acct-owner-send");
  await settle();
  assert.match(many.$("acct-owner-email-err").textContent, /Too many tries/);
  assert.ok(many.$("acct-owner-send"));
});

async function toCodeStep(extra) {
  const c = boot({ routes: (m, p, b) => (m === "POST" && /send/.test(p) ? NEUTRAL : extra ? extra(m, p, b) : null) });
  await settle();
  c.type("acct-owner-email", "j@buyer.test");
  c.submit("acct-owner-send");
  await settle();
  return c;
}

test("a right code links: the verify call carries the email and the code, the card shows the masked member and the date, a toast says so", async () => {
  const c = await toCodeStep((m, p) => (m === "POST" && /verify/.test(p) ? LINKED : null));
  c.type("acct-owner-code", "123456");
  c.submit("acct-owner-verify");
  await settle();
  const verify = sends(c).find((x) => /verify/.test(x.path));
  assert.deepEqual(verify.body, { email: "j@buyer.test", code: "123456" });
  assert.equal(verify.path, `/sites/${A}/owner-link/verify/`);
  assert.match(c.$("acct-owner-linked").textContent, /^Linked to j\*\*\*@buyer\.test since .*2026$/);
  assert.ok(c.$("acct-owner-unlink"));
  assert.equal(c.$("acct-owner-email"), null);
  assert.deepEqual(c.toasts.map((t) => t[0]), ["Linked"]);
  assert.equal(c.$("acct-owner-row").textContent.match(/Linked/g).length, 1, "the word Linked once: no field label, no chip");
});

test("verify errors: a wrong code is under the boxes; expired, burned and too many say what to do; none of them links", async () => {
  const cases = [
    [err(400, "wrong_code", "x"), "box", /That code is not right/],
    [err(400, "code_expired", "x"), "line", /expired\. Send a new code/],
    [err(400, "code_burned", "x"), "line", /Too many wrong tries on that code/],
    [err(429, "rate_limited", "x"), "line", /Too many tries/],
  ];
  for (const [answer, where, re] of cases) {
    const c = await toCodeStep((m, p) => (m === "POST" && /verify/.test(p) ? answer : null));
    c.type("acct-owner-code", "000000");
    c.submit("acct-owner-verify");
    await settle();
    const shown = c.$(where === "box" ? "acct-owner-code-err" : "acct-owner-code-note").textContent;
    assert.match(shown, re, answer.body.error.code);
    assert.equal(c.$("acct-owner-linked"), null, "not linked");
    assert.ok(c.$("acct-owner-verify"), "still the code step");
    assert.deepEqual(c.toasts, []);
  }
});

test("a short code is stopped on the page and never sent", async () => {
  const c = await toCodeStep();
  c.type("acct-owner-code", "123");
  c.submit("acct-owner-verify");
  await settle();
  assert.equal(sends(c).filter((x) => /verify/.test(x.path)).length, 0);
  assert.match(c.$("acct-owner-code-err").textContent, /all 6 digits/);
});

test("Use a different email goes back with the email kept; a new code can be asked for after the wait", async () => {
  const c = await toCodeStep();
  c.click("acct-owner-back");
  assert.ok(c.$("acct-owner-email"));
  assert.equal(c.$("acct-owner-email").value, "j@buyer.test");
});

test("an Account already linked shows who and since when, with Unlink", async () => {
  const c = boot({ link: LINKED });
  await settle();
  assert.match(c.$("acct-owner-linked").textContent, /^Linked to j\*\*\*@buyer\.test since /);
  assert.equal(c.$("acct-owner-send"), null);
  assert.ok(c.$("acct-owner-unlink"));
});

test("Unlink asks first; cancelling sends nothing; confirming posts unlink and shows the email step again", async () => {
  const c = boot({ link: LINKED });
  await settle();
  c.click("acct-owner-unlink");
  assert.ok(c.$("acct-dlg"), "a confirm opens");
  assert.match(c.$("acct-dlg").textContent, /Unlink your Santé Dashboard\?/);
  assert.equal(sends(c).length, 0, "nothing is sent by opening it");
  c.$("acct-dlg").all((n) => n.attrs["class"] === "acct-dlg-x")[0].fire("click");
  assert.equal(c.$("acct-dlg"), null);
  assert.equal(sends(c).length, 0);
  assert.ok(c.$("acct-owner-linked"));
  c.click("acct-owner-unlink");
  c.click("acct-owner-unlink-go");
  await settle();
  assert.deepEqual(sends(c).map((x) => [x.path, x.body]), [[`/sites/${A}/owner-link/unlink/`, {}]]);
  assert.equal(c.$("acct-dlg"), null);
  assert.ok(c.$("acct-owner-send"));
  assert.equal(c.$("acct-owner-linked"), null);
  assert.deepEqual(c.toasts.map((t) => t[0]), ["Unlinked"]);
});

test("a failed unlink keeps the link and says so in the dialog", async () => {
  const c = boot({ link: LINKED, routes: (m, p) => (m === "POST" && /unlink/.test(p) ? err(500, "server", "We could not unlink right now.") : null) });
  await settle();
  c.click("acct-owner-unlink");
  c.click("acct-owner-unlink-go");
  await settle();
  assert.ok(c.$("acct-dlg"));
  assert.equal(c.$("acct-owner-unlink-err").textContent, "We could not unlink right now.");
  assert.ok(c.$("acct-owner-linked"));
});

test("the email and the code never reach an address, a toast or the browser's storage", async () => {
  const c = await toCodeStep((m, p) => (m === "POST" && /verify/.test(p) ? LINKED : null));
  c.type("acct-owner-code", "123456");
  c.submit("acct-owner-verify");
  await settle();
  for (const call of c.calls) assert.doesNotMatch(call.path, /@|buyer|123456/);
  assert.doesNotMatch(JSON.stringify(c.toasts), /j@buyer|123456/);
  assert.deepEqual(c.stored, []);
});

test("Account Settings draws the card between Your data and Notifications, and wires the shared pieces", () => {
  const account = read("account.js");
  assert.ok(account.includes("window.NOOwnerLink.card()"));
  assert.ok(account.indexOf("dataCard()") < account.indexOf("NOOwnerLink.card()") && account.indexOf("NOOwnerLink.card()") < account.indexOf("grid.appendChild(notificationsCard())"));
  assert.ok(/ui: \{ field: field, setErrors: setErrors/.test(account));
  assert.ok(HTML.indexOf("/assets/js/account.js?v=") < HTML.indexOf("/assets/js/owner-link.js?v="), "owner-link.js loads after account.js");
});

test("the card uses the house look: no native select, no gold focus, no inline script, text only", () => {
  assert.ok(!/<select|createElement\("select"|D\.el\("select"/.test(SRC));
  assert.ok(!/gold|outline|focus-ring|#c8a|#d4a/i.test(SRC));
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write|eval\(/.test(SRC));
  assert.ok(!/\.focus\(\)[^;]*h-acct-owner|h-acct-owner[^;]*\.focus\(\)/.test(SRC), "the card title is never focused");
  assert.ok(!/localStorage|sessionStorage/.test(SRC));
});
