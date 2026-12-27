/* OTP-BUTTON-BUSY (ClickUp z8uq9mytq3): every button that sends a code turns busy on the first click and sends one request. The real pack-busy.js and
   pack-code-timer.js run over the forms of the rendered pages, on a fake clock. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
import { chrome as chromeOf, signInDocument, signInModel } from "../src/views/sante/member.ts";
import { claimBody, claimModel } from "../src/views/sante/claim.ts";
import { confirmEmailBody, type ConfirmEmailModel } from "../src/views/sante/confirm-email.ts";
import { SITE } from "./site.ts";

const ASSETS = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const BUSY = readFileSync(path.join(ASSETS, "js", "pack-busy.js"), "utf8");
const TIMER = readFileSync(path.join(ASSETS, "js", "pack-code-timer.js"), "utf8");
const chrome = chromeOf(SITE);

const signIn = (over: Parameters<typeof signInModel>[0]) => signInDocument(chrome, signInModel({ step: "code", ...over })).value;
const claim = (over: Parameters<typeof claimModel>[0]) => claimBody(claimModel(over)).value;
const confirm = (resend_in: number, error = "") => confirmEmailBody({
  check: { email: "j***@x.test", verified: false, required: true, can_change: false, pending_email: "", code_sent: true, resend_in, attempts_left: 5 },
  change: false, next: "", error_message: error, field_errors: {}, typed: "",
} as ConfirmEmailModel).value;

/* The seven buttons: the page that draws each, the action its click must send (null: the form's address says it) and the countdown it can wait out. */
type Case = { name: string; page: (wait: number, error?: string) => string; label: string; action: string | null; countdown: boolean };
const CASES: Case[] = [
  { name: "Email me a code", page: (_w, e = "") => signIn({ offer_email: true, error_message: e }), label: "Email me a code", action: "email", countdown: false },
  { name: "expired code, Send a new code", page: (_w, e = "") => signIn({ error_code: "code_expired", error_message: e }), label: "Send a new code", action: "resend", countdown: false },
  { name: "Resend by SMS", page: (w, e = "") => signIn({ email_in: w, error_message: e }), label: "Resend by SMS", action: "resend", countdown: true },
  { name: "Send to my email", page: (w, e = "") => signIn({ email_after: true, email_in: w, error_message: e }), label: "Send to my email", action: "email", countdown: true },
  { name: "claim, Send a new code", page: (w, e = "") => claim({ step: "code", resend_in: w, error_message: e }), label: "Send a new code", action: "resend", countdown: true },
  { name: "claim email, Send a new code", page: (w, e = "") => claim({ step: "email_code", resend_in: w, error_message: e }), label: "Send a new code", action: "email_send", countdown: true },
  { name: "confirm email, Send a new code", page: (w, e = "") => confirm(w, e), label: "Send a new code", action: null, countdown: true },
];

/* ---- a small browser ------------------------------------------------------------------------- */
/* eslint-disable @typescript-eslint/no-explicit-any */
const VOID = new Set(["input", "br", "img", "rect", "path"]);
const decode = (s: string) => s.replace(/&hellip;/g, "…").replace(/&rsquo;/g, "’").replace(/&larr;/g, "←").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function parse(doc: any, markup: string, into: any) {
  const stack = [into];
  for (const [token, closing, tag, attrs] of markup.matchAll(/<(\/?)([a-z0-9]+)((?:\s+[^\s=/>]+(?:="[^"]*")?)*)\s*\/?>|[^<]+/gi)) {
    const top = stack[stack.length - 1];
    if (!tag) { if (token.trim()) top.appendChild(doc.createTextNode(decode(token))); continue; }
    if (closing) { if (!VOID.has(tag)) stack.pop(); continue; }
    const node = doc.createElement(tag);
    for (const [, k, v] of attrs.matchAll(/([^\s=/>]+)(?:="([^"]*)")?/g)) node.setAttribute(k, decode(v ?? ""));
    if (node.hasAttribute("disabled")) node.disabled = true;
    top.appendChild(node);
    if (!VOID.has(tag) && !token.endsWith("/>")) stack.push(node);
  }
}
const serialize = (n: any): string => n.text !== null ? escape(n.text) : `<${n.tagName.toLowerCase()}${Object.entries(n.attrs).map(([k, v]) => ` ${k}="${escape(v as string)}"`).join("")}>${VOID.has(n.tagName.toLowerCase()) ? "" : `${n.childNodes.map(serialize).join("")}</${n.tagName.toLowerCase()}>`}`;

function browser(markup: string, script = BUSY) {
  const doc = makeDocument() as any;
  const create = doc.createElement;
  doc.createElement = (tag: string) => {
    const n = create(tag);
    Object.defineProperty(n, "className", { set(v: string) { n.setAttribute("class", v); } });
    Object.defineProperty(n, "innerHTML", { get: () => n.childNodes.map(serialize).join(""), set(v: string) { n.textContent = ""; parse(doc, v, n); } });
    return n;
  };
  for (const [form] of markup.matchAll(/<form\b[\s\S]*?<\/form>/g)) parse(doc, form, doc.body);
  const forms: any[] = doc.body.all((n: any) => n.tagName === "FORM");
  const buttons = (f: any) => f.all((n: any) => n.tagName === "BUTTON");
  const sends: { form: any; data: [string, string][] }[] = [];
  /* What a browser does with a submit: the listeners, then, unless one refused it, the named fields plus the submitter's own name and value. */
  const submit = (form: any, submitter: any) => {
    const e = { submitter, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    (form.listeners.submit ?? []).forEach((fn: any) => fn(e));
    if (e.defaultPrevented) return;
    const data: [string, string][] = form.all((n: any) => n.tagName === "INPUT" && n.hasAttribute("name") && !n.disabled).map((n: any) => [n.getAttribute("name"), n.value]);
    if (submitter?.hasAttribute("name") && !submitter.disabled) data.push([submitter.getAttribute("name"), submitter.getAttribute("value") ?? ""]);
    sends.push({ form, data });
  };
  for (const f of forms) {
    f.requestSubmit = () => submit(f, null);
    f.querySelector = (s: string) => (s.startsWith("button") ? buttons(f)[0] : null);
  }
  doc.querySelectorAll = (s: string) => (s.includes("form") ? forms.filter((f) => f.hasAttribute("data-pp-busy-msg")) : forms.flatMap(buttons).filter((b: any) => b.hasAttribute("data-pp-count")));
  let now = 0, id = 0;
  const timers = new Map<number, { at: number; every: number; fn: () => void }>();
  const add = (every: boolean) => (fn: () => void, ms: number) => { timers.set(++id, { at: now + ms, every: every ? ms : 0, fn }); return id; };
  const clear = (t: number) => { timers.delete(t); };
  const tick = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [key, t] = next;
      now = t.at;
      if (t.every) t.at += t.every; else timers.delete(key);
      t.fn();
    }
    now = end;
  };
  const listeners: ((e: { persisted: boolean }) => void)[] = [];
  const context = vm.createContext({ document: doc, window: { addEventListener: (_t: string, fn: any) => listeners.push(fn) }, setTimeout: add(false), setInterval: add(true), clearTimeout: clear, clearInterval: clear });
  vm.runInContext(script, context);
  vm.runInContext(TIMER, context);
  const form = (c: Case) => forms.find((f) => buttons(f).some((b: any) => b.textContent.startsWith(c.label)));
  return {
    forms, sends, tick, submit,
    form,
    button: (c: Case) => buttons(form(c))[0],
    click: (button: any) => { if (!button.disabled) submit(forms.find((f) => buttons(f).includes(button)), button); },
    back: () => listeners.forEach((fn) => fn({ persisted: true })),
  };
}
const actions = (data: [string, string][]) => data.filter(([k]) => k === "action").map(([, v]) => v);
const hidden = (f: any) => f.all((n: any) => n.tagName === "INPUT").length;

/* ---- the tests -------------------------------------------------------------------------------- */

test("all seven buttons carry the busy label on a busy form, and keep their own name and value for a browser without JavaScript", () => {
  for (const c of CASES) {
    const d = browser(c.page(0));
    const form = d.form(c), button = d.button(c);
    assert.equal(form.getAttribute("data-pp-busy-msg"), "Sending OTP…", c.name);
    assert.equal(form.getAttribute("method"), "post", c.name);
    assert.equal(button.getAttribute("data-pp-busy-label"), "Sending OTP…", c.name);
    assert.equal(button.getAttribute("type"), "submit", c.name);
    assert.equal(button.getAttribute("name"), c.action === null ? null : "action", c.name);
    assert.equal(button.getAttribute("value"), c.action, c.name);
    assert.equal(button.disabled, false, c.name);
  }
});

test("first click: disabled at once with a spinner and Sending OTP…; a double click and Enter plus a click send one request, with the clicked action", () => {
  for (const c of CASES) {
    const d = browser(c.page(0));
    const form = d.form(c), button = d.button(c);
    d.click(button);
    assert.equal(button.disabled, true, c.name);
    assert.equal(button.getAttribute("aria-busy"), "true", c.name);
    assert.equal(button.textContent, "Sending OTP…", c.name);
    assert.ok(button.firstChild.classList.contains("pp-spin"), c.name);
    d.click(button);                 // the second of a double click
    d.submit(form, button);          // and a submit that got past the disabled button (Enter just before it closed)
    assert.equal(d.sends.length, 0, c.name);
    d.tick(2000);
    assert.equal(d.sends.length, 1, c.name);
    assert.deepEqual(actions(d.sends[0].data), c.action === null ? [] : [c.action], c.name);
    d.click(button);
    d.tick(10000);
    assert.equal(d.sends.length, 1, c.name);
  }
});

test("while one form is sending, another busy form's submit is ignored: the check-code, resend and email forms never send twice", () => {
  const [, , sms, email] = CASES;
  const d = browser(email.page(0));
  const verify = d.forms.find((f) => f.hasAttribute("data-pp-otp"));
  const [smsButton, emailButton] = [d.button(sms), d.button(email)];
  d.click(smsButton);
  d.click(emailButton);
  d.submit(verify, null);
  assert.equal(emailButton.disabled, false);
  assert.equal(emailButton.getAttribute("aria-busy"), null);
  d.tick(2000);
  assert.equal(d.sends.length, 1);
  assert.deepEqual(actions(d.sends[0].data), ["resend"]);
  d.back();
  assert.equal(smsButton.disabled, false); // nothing is left stuck
});

test("back (a restored page) and the 45 s timeout: the button is as it was, no hidden field is left, and the next click sends once again", () => {
  for (const c of CASES) {
    for (const recover of ["back before the send", "back after the send", "timeout"]) {
      const d = browser(c.page(0));
      const form = d.form(c), button = d.button(c);
      const before = button.innerHTML, fields = hidden(form);
      d.click(button);
      if (recover === "back before the send") d.back();
      else if (recover === "back after the send") { d.tick(2000); d.back(); }
      else { d.tick(44999); assert.equal(button.disabled, true, c.name); d.tick(1); }
      assert.equal(button.disabled, false, `${c.name}: ${recover}`);
      assert.equal(button.getAttribute("aria-busy"), null, `${c.name}: ${recover}`);
      assert.equal(button.innerHTML, before, `${c.name}: ${recover}`);
      assert.equal(hidden(form), fields, `${c.name}: ${recover}`);
      const sent = d.sends.length;
      d.click(button);
      d.tick(2000);
      assert.equal(d.sends.length, sent + 1, `${c.name}: ${recover}`);
      assert.deepEqual(actions(d.sends.at(-1)!.data), c.action === null ? [] : [c.action], `${c.name}: ${recover}`);
    }
  }
});

test("the countdown still opens each button at zero, and busy works after it; a sibling's countdown leaves a busy button alone", () => {
  for (const c of CASES.filter((x) => x.countdown)) {
    const d = browser(c.page(3));
    const button = d.button(c);
    assert.equal(button.disabled, true, c.name);
    assert.match(button.textContent, /\(3s\)$/, c.name);
    d.click(button);
    d.tick(2000);
    assert.equal(d.sends.length, 0, c.name);
    assert.match(button.textContent, /\(1s\)$/, c.name);
    d.tick(1000);
    assert.equal(button.disabled, false, c.name);
    assert.equal(button.textContent, c.label, c.name);
    d.click(button);
    assert.equal(button.textContent, "Sending OTP…", c.name);
    d.tick(2000);
    assert.equal(d.sends.length, 1, c.name);
    d.back();
    assert.equal(button.textContent, c.label, c.name);
    assert.equal(button.disabled, false, c.name);
  }
  const [, expired] = CASES;
  const d = browser(expired.page(0) + CASES[3].page(3));
  const button = d.button(expired);
  d.click(button);
  d.tick(1500);
  assert.equal(button.textContent, "Sending OTP…");
  assert.equal(button.disabled, true);
});

test("a busy form whose button has no name adds no field, as onboarding, username and account forms expect", () => {
  const d = browser('<form method="post" data-pp-busy-msg="Saving&hellip;"><input type="hidden" name="action" value="save"><button class="btn" type="submit">Save</button></form>');
  const [form] = d.forms;
  const button = form.all((n: any) => n.tagName === "BUTTON")[0];
  d.click(button);
  assert.equal(button.disabled, false); // unlabelled: a spinner only
  d.click(button);
  d.tick(2000);
  assert.deepEqual(d.sends.map((s) => s.data), [[["action", "save"]]]);
  assert.equal(hidden(form), 1);
  d.back();
  assert.equal(button.textContent, "Save");
});

test("after an error the server draws the page again with a button that works and is not busy", () => {
  for (const c of CASES) {
    const d = browser(c.page(0, "Too many attempts. Please wait and try again."));
    const button = d.button(c);
    assert.equal(button.disabled, false, c.name);
    assert.equal(button.getAttribute("aria-busy"), null, c.name);
    d.click(button);
    d.tick(2000);
    assert.equal(d.sends.length, 1, c.name);
  }
});

test("a sending ghost button does not look like one waiting out its countdown, in the light and the dark theme", () => {
  const css = readFileSync(path.join(ASSETS, "css", "sante-overrides.css"), "utf8");
  assert.match(css, /\n\.sc-card \.btn\.ghost\.sc-alt\[aria-busy="true"\]:disabled \{[^}]*cursor: progress/);
  /* Dark: one rule for the enabled button (hover included: it outranks the light hover background) and the sending one, never the countdown's disabled one. */
  const dark = /\nhtml\[data-theme="dark"\] \.sc-card \.btn\.ghost\.sc-alt:enabled,\nhtml\[data-theme="dark"\] \.sc-card \.btn\.ghost\.sc-alt\[aria-busy="true"\]:disabled \{([^}]*)\}/.exec(css)?.[1] ?? "";
  for (const want of ["border-color: currentColor", "background: var(--card)", "color: var(--sante-green-on-dark)"]) assert.ok(dark.includes(want), want);
  assert.doesNotMatch(css, /data-theme="dark"\][^,{]*\.sc-alt(:disabled|:hover)?\s*[,{]/);
});
