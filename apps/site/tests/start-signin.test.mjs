/* The email-code request of the sign-in popup: what is sent and where the page goes. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "assets", "js");
const CFG = { apiBase: "http://api.test/v1", dashUrl: "http://dash.test" };
const EMAIL = "juan@example.test";
const REQUEST = "http://api.test/v1/auth/email-code/request/";

function element() {
  const listeners = {}, classes = new Set(), attrs = {};
  const node = { value: "", textContent: "", innerHTML: "", hidden: false, disabled: false, style: {},
    addEventListener(name, fn) { listeners[name] = fn; }, fire(name, event) { listeners[name].call(node, event); },
    setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; }, appendChild() {},
    querySelector() { return element(); }, focus() {},
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) } };
  node.parentNode = { classList: node.classList };
  return node;
}

/* `answer` is what the next request gets; a test may change it between calls. */
function page(status, body, mode = "signin") {
  const nodes = {}, calls = [], answer = { status, body };
  const byId = (id) => (nodes[id] ||= element());
  const location = { search: "", pathname: "/", assigned: null, assign(u) { this.assigned = u; } };
  const window = { NO_CONFIG: CFG, addEventListener() {} };
  const fetch = (url, opts) => { calls.push({ url, opts }); const { status: s, body: b } = answer; return Promise.resolve({
    ok: s < 300, status: s, json: () => (b ? Promise.resolve(b) : Promise.reject(new Error("no body"))) }); };
  const boxes = [1, 2, 3, 4, 5, 6].map(element);
  const document = { getElementById: byId, querySelectorAll: (q) => (q === "#otp input" ? boxes : []), createElement: element, cookie: "" };
  const context = vm.createContext({ window, document, location, history: {}, console, URLSearchParams, Promise,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, Intl, fetch });
  for (const f of ["api.js", "start.js"]) vm.runInContext(fs.readFileSync(path.join(JS, f), "utf8"), context);
  window.NOSignup.setMode(mode);
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return { byId, calls, location, answer,
    async submit(value) { byId("email").value = value; byId("form1").fire("submit", { preventDefault() {} }); await settle(); },
    async resend() { byId("code-resend").fire("click"); await settle(); } };
}

function assertRequest(call) {
  assert.equal(call.url, REQUEST);
  assert.equal(call.opts.credentials, "include");
  assert.deepEqual(JSON.parse(call.opts.body), { email: EMAIL });
}

test("an email answered 204 shows the code step", async () => {
  for (const mode of ["signin", "signup"]) {
    const p = page(204, null, mode);
    await p.submit(EMAIL);
    assert.equal(p.calls.length, 1, mode);
    assertRequest(p.calls[0]);
    assert.equal(p.location.assigned, null);
    assert.equal(p.byId("code").hidden, false);
    assert.equal(p.byId("step1").hidden, true);
    assert.equal(p.byId("code-email").textContent, EMAIL);
    assert.equal(p.byId("btn1").disabled, false);
    assert.equal(p.byId("btn1").textContent, "Continue");
  }
});

test("an email answered signed_in opens the dashboard and stays busy", async () => {
  const p = page(200, { signed_in: true });
  await p.submit(EMAIL);
  assertRequest(p.calls[0]);
  assert.equal(p.location.assigned, "http://dash.test/");
  assert.equal(p.byId("btn1").disabled, true);
  assert.equal(p.byId("btn1").textContent, "Sending...");
});

test("resend sends credentials too, and follows either answer", async () => {
  const p = page(204);
  await p.submit(EMAIL);
  await p.resend();
  assertRequest(p.calls[1]);
  assert.equal(p.location.assigned, null);
  assert.equal(p.byId("code-msg").textContent, "A new code is on its way.");
  p.answer.status = 200;
  p.answer.body = { signed_in: true };
  await p.resend();
  assertRequest(p.calls[2]);
  assert.equal(p.location.assigned, "http://dash.test/");
  assert.equal(p.byId("code-resend").disabled, true);
});

test("a mobile number or other text is refused in the page without a request", async () => {
  for (const mode of ["signin", "signup"]) {
    for (const value of ["0900 000-0123", "+63 900 000 0123", "639000000123", "09000000123", "abc", "juan@", ""]) {
      const p = page(200, { signed_in: true }, mode);
      await p.submit(value);
      assert.equal(p.calls.length, 0, value);
      assert.equal(p.byId("email-err").textContent, "Enter a valid email address.");
      assert.equal(p.location.assigned, null);
    }
  }
});
