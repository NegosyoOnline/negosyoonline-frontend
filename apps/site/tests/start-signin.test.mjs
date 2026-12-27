/* Step 1 of the sign-in popup: what is sent and where the page goes. The number is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "assets", "js");
const CFG = { apiBase: "http://api.test/v1", dashUrl: "http://dash.test" };
const PHONE = "0900 000-0123";
const BAD = { error: { code: "invalid_request", message: "Some values are missing or invalid.",
  fields: { email: ["Enter a valid email address."] } } };

function element() {
  const listeners = {}, classes = new Set(), attrs = {};
  const node = { value: "", textContent: "", innerHTML: "", hidden: false, disabled: false, style: {}, focused: 0,
    addEventListener(name, fn) { listeners[name] = fn; }, fire(name, event) { listeners[name].call(node, event); },
    setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; }, appendChild() {},
    querySelector() { return element(); }, focus() { node.focused += 1; },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
  node.parentNode = { classList: node.classList };
  return node;
}

function page(status, body, mode = "signin") {
  const nodes = {}, calls = [];
  const byId = (id) => (nodes[id] ||= element());
  const location = { search: "", pathname: "/", assigned: null, assign(u) { this.assigned = u; } };
  const window = { NO_CONFIG: CFG, addEventListener() {} };
  const fetch = (url, opts) => { calls.push({ url, opts }); return Promise.resolve({
    ok: status < 300, status, json: () => (body ? Promise.resolve(body) : Promise.reject(new Error("no body"))) }); };
  const boxes = [1, 2, 3, 4, 5, 6].map(element);
  const document = { getElementById: byId, querySelectorAll: (q) => (q === "#otp input" ? boxes : []), createElement: element, cookie: "" };
  const context = vm.createContext({ window, document, location, history: {}, console, URLSearchParams, Promise,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, Intl, fetch });
  for (const f of ["api.js", "start.js"]) vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), context);
  window.NOSignup.setMode(mode);
  return { byId, calls, location, async submit(value) {
    byId("email").value = value;
    byId("form1").fire("submit", { preventDefault() {} });
    for (let i = 0; i < 10; i++) await null;
    await new Promise((r) => setTimeout(r, 0));
  } };
}

test("a phone-shaped value signs in, stays busy and opens the dashboard", async () => {
  for (const value of [PHONE, "+63 900 000 0123", "639000000123", "09000000123"]) {
    const p = page(200, { signed_in: true });
    await p.submit(value);
    assert.equal(p.calls.length, 1, value);
    assert.equal(p.calls[0].url, "http://api.test/v1/auth/email-code/request/");
    assert.equal(p.calls[0].opts.credentials, "include");
    assert.deepEqual(JSON.parse(p.calls[0].opts.body), { email: value });
    assert.equal(p.location.assigned, "http://dash.test/");
    assert.equal(p.byId("btn1").disabled, true);
    assert.equal(p.byId("btn1").textContent, "Sending...");
  }
});

test("a refused number shows today's message in the same place", async () => {
  const p = page(400, BAD);
  await p.submit(PHONE);
  assert.equal(p.byId("email-err").textContent, "Enter a valid email address.");
  assert.equal(p.byId("email-err").hidden, false);
  assert.equal(p.byId("email").focused > 0, true);
  assert.equal(p.byId("btn1").disabled, false);
  assert.equal(p.location.assigned, null);
});

test("other invalid text is refused in the page without a request", async () => {
  for (const value of ["abc", "123", "0900abc0123", "juan@", ""]) {
    const p = page(200, { signed_in: true });
    await p.submit(value);
    assert.equal(p.calls.length, 0, value);
    assert.equal(p.byId("email-err").textContent, "Enter a valid email address.");
  }
});

test("sign-up keeps refusing a phone number in the page", async () => {
  const p = page(200, { signed_in: true }, "signup");
  await p.submit(PHONE);
  assert.equal(p.calls.length, 0);
});

test("an email address goes as before, without credentials, to the code step", async () => {
  const p = page(204);
  await p.submit("juan@example.test");
  assert.equal(p.calls[0].opts.credentials, undefined);
  assert.equal(p.location.assigned, null);
  assert.equal(p.byId("code-email").textContent, "juan@example.test");
});
