/* Quick reply templates (QUICK-REPLY-TEMPLATES, ClickUp z8uq9mtbu8): assets/js/inbox-sms-quick.js run for real against the stand-in document. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";

const JS = path.join(import.meta.dirname, "..", "public", "assets", "js");
const SRC = fs.readFileSync(path.join(JS, "inbox-sms-quick.js"), "utf8");
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
const ROWS = [{ id: "sqr_1", shortcut: "hello", message: "Hello #{FIRST_NAME}, salamat po!" }, { id: "sqr_2", shortcut: "price", message: "Our price list, hello again." }];
const BASE = "/sites/s1/inquiries/sms/templates/";

function boot({ name = "Kit1 Affiliate", list = { ok: true, status: 200, data: { templates: ROWS, max: 100 } }, save = null } = {}) {
  const doc = makeDocument(), calls = [], changes = [];
  const window = {};
  vm.runInContext(SRC, vm.createContext({ window, document: doc, console, Promise, Date }), { filename: "inbox-sms-quick.js" });
  const view = doc.body.appendChild(doc.createElement("div")); view.setAttribute("id", "view-inbox");
  const box = view.appendChild(doc.createElement("div"));
  const ta = box.appendChild(doc.createElement("textarea")); ta.setAttribute("id", "ta");
  const foot = box.appendChild(doc.createElement("div"));
  const count = foot.appendChild(doc.createElement("span")), send = foot.appendChild(doc.createElement("button"));
  const call = (method, p, body) => { calls.push({ method, path: p, body }); return Promise.resolve(method === "GET" ? list : save || { ok: true, status: method === "DELETE" ? 204 : 200, data: method === "DELETE" ? {} : { id: "sqr_new", ...body } }); };
  window.NOQuickReply.attach({ ta, foot, path: BASE, call, firstName: () => name, onChange: () => changes.push(ta.value) });
  const byClass = (c) => view.all((n) => n.classList.contains(c));
  const press = (label) => view.all((n) => n.tagName === "BUTTON").find((b) => b.textContent === label || b.getAttribute("aria-label") === label);
  const click = async (n) => { n.fire("click"); await settle(); };
  const open = async () => { await settle(); await click(icon()); };
  const icon = () => foot.childNodes.find((n) => n.classList.contains("nq-btn"));
  return { doc, window, view, ta, foot, count, send, icon, calls, changes, byClass, press, click, open, util: window.NOQuickReply.util };
}

test("helpers: the first name, the placeholder filled or dropped with one space, the \"/\" word, the filter", () => {
  const { util: u } = boot();
  assert.equal(u.firstNameOf("Kit1 Affiliate"), "Kit1");
  for (const n of ["", "+63 982 132 1311", "0917 *** 2222", "Member", "Customer"]) assert.equal(u.firstNameOf(n), "", n);
  assert.equal(u.fill("Hello #{FIRST_NAME}, hi", "Kit1"), "Hello Kit1, hi");
  assert.equal(u.fill("Hello #{FIRST_NAME}, hi", ""), "Hello, hi");
  assert.equal(u.fill("#{FIRST_NAME}, your order is ready", ""), "your order is ready");
  assert.equal(u.fill("Hi #{FIRST_NAME} and #{FIRST_NAME}", ""), "Hi and");
  assert.equal(u.slashAt("/hel", 4).query, "hel");
  assert.equal(u.slashAt("ok /hel", 7).start, 3);
  assert.equal(u.slashAt("km/h", 4), null);
  assert.deepEqual(Array.from(u.filterList(ROWS, "hel", false), (r) => r.shortcut), ["hello"]);
  assert.deepEqual(Array.from(u.filterList(ROWS, "hello", true), (r) => r.shortcut), ["hello", "price"]);
});

test("the icon stays hidden when the list cannot be read (403, 404)", async () => {
  for (const status of [403, 404]) {
    const d = boot({ list: { ok: false, status, data: {} } });
    await settle();
    assert.equal(d.icon().hidden, true);
  }
});

test("the icon sits directly left of Send, and its bolt is gold", async () => {
  const d = boot();
  await settle();
  assert.deepEqual(d.foot.childNodes, [d.count, d.icon(), d.send]);
  /* Santé takes its own gold: there --ov-gold is light green on the Partnership frame. */
  for (const [gold, ...f] of [["var\\(--ov-gold\\)", "dash", "public", "assets", "css", "inbox.css"], ["var\\(--gold, #C9A646\\)", "storefronts", "public", "assets", "sante", "css", "pack-sms.css"]]) {
    const css = fs.readFileSync(path.join(import.meta.dirname, "..", "..", ...f), "utf8");
    assert.match(css, new RegExp(`#view-inbox \\.nq-btn svg \\{ color: ${gold}; \\}`), f.at(-1));
    assert.match(css, /#view-inbox \.ib-rfoot \.nq-btn \{ margin-left: auto; \}/, f.at(-1));
  }
});

test("popup: picking a row puts the filled text in the box and closes; nothing is sent", async () => {
  const d = boot();
  await d.open();
  assert.equal(d.byClass("nq-pick").length, 2);
  await d.click(d.byClass("nq-pick")[0]);
  assert.equal(d.ta.value, "Hello Kit1, salamat po!");
  assert.deepEqual(d.changes, ["Hello Kit1, salamat po!"]);
  assert.equal(d.byClass("nq-ov").length, 0);
  assert.deepEqual(d.calls.map((c) => c.method), ["GET"]);
});

test("popup manage mode: add, edit, and delete only after the confirm", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press("Edit quick replies"));
  await d.click(d.press("Add quick reply"));
  const fields = () => d.byClass("nq-input");
  fields()[0].value = "bye"; fields()[0].fire("input"); fields()[1].value = "Bye po"; fields()[1].fire("input");
  await d.click(d.byClass("nq-save")[0]);
  assert.deepEqual(JSON.parse(JSON.stringify(d.calls.at(-1))), { method: "POST", path: BASE, body: { shortcut: "bye", message: "Bye po" } });
  assert.equal(d.byClass("nq-row").length, 3);
  await d.click(d.byClass("nq-edit")[0]); /* "bye" sorts first */
  fields()[1].value = "Bye!"; fields()[1].fire("input");
  await d.click(d.byClass("nq-save")[0]);
  assert.equal(d.calls.at(-1).method, "PATCH"); assert.equal(d.calls.at(-1).path, BASE + "sqr_new/");
  await d.click(d.byClass("nq-del")[0]);
  assert.ok(!d.calls.some((c) => c.method === "DELETE"), "asks first");
  await d.click(d.byClass("nq-yes")[0]);
  assert.equal(d.calls.at(-1).method, "DELETE");
  assert.equal(d.byClass("nq-row").length, 2);
});

test("a refused save shows the server's words by the field and keeps the form", async () => {
  const d = boot({ save: { ok: false, status: 400, data: { code: "invalid_request", fields: { shortcut: "You already have that shortcut." } } } });
  await d.open();
  await d.click(d.press("Edit quick replies")); await d.click(d.press("Add quick reply"));
  const [sc, ta] = d.byClass("nq-input");
  sc.value = "hello"; sc.fire("input"); ta.value = "x"; ta.fire("input");
  await d.click(d.byClass("nq-save")[0]);
  assert.deepEqual(d.byClass("field-err").filter((p) => !p.hidden).map((p) => p.textContent), ["You already have that shortcut."]);
  assert.equal(d.byClass("nq-form").length, 1);
});

test("\"/\": arrows move, Enter takes the row and flags the event, Escape closes; a number-only recipient drops the placeholder", async () => {
  const d = boot({ name: "+63 982 132 1311" });
  await settle();
  d.ta.value = "/"; d.ta.fire("input");
  assert.equal(d.byClass("nq-opt").length, 2);
  d.ta.fire("keydown", { key: "ArrowDown" }); d.ta.fire("keydown", { key: "ArrowUp" });
  const e = d.ta.fire("keydown", { key: "Enter" });
  assert.equal(e.ibTaken, true); assert.equal(e.prevented, true);
  assert.equal(d.ta.value, "Hello, salamat po!");
  d.ta.value = "/pri"; d.ta.fire("input");
  d.ta.fire("keydown", { key: "Escape" });
  assert.equal(d.byClass("nq-sug").length, 0);
});

test("the Santé copy is the same file, and every SMS composer attaches it", () => {
  const sante = path.join(import.meta.dirname, "..", "..", "storefronts", "public", "assets", "sante", "js");
  assert.equal(fs.readFileSync(path.join(sante, "quick-reply.js"), "utf8"), SRC);
  for (const f of ["inbox.js", "inbox-sms.js"]) assert.match(fs.readFileSync(path.join(JS, f), "utf8"), /NOQuickReply\.attach\(/, f);
  for (const f of ["store-inbox.js", "store-sms-text.js", "sms-inbox.js", "sms-compose.js"]) assert.match(fs.readFileSync(path.join(sante, f), "utf8"), /NOQuickReply\.attach\(/, f);
});

test("QUICK-REPLY-ICON-GOLD: the dash --ov-gold the bolt takes is a gold in both themes", () => {
  const css = fs.readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "css", "dash.css"), "utf8");
  const golds = [...css.matchAll(/--ov-gold: (#[0-9A-Fa-f]{6})/g)].map((m) => m[1].toUpperCase());
  assert.deepEqual([...new Set(golds)].sort(), ["#D9A21B", "#F2C055"]);
});

/* QUICK-REPLY-SAVE-FIX (ClickUp z8uq9mxvyn): the server's refusal looked like ordinary text in the Santé popup. */
test("a refusal in the popup is in the error color on both looks", () => {
  for (const f of [["dash", "public", "assets", "css", "inbox.css"], ["storefronts", "public", "assets", "sante", "css", "pack-sms.css"]]) {
    const css = fs.readFileSync(path.join(import.meta.dirname, "..", "..", ...f), "utf8");
    assert.match(css, /#view-inbox \.nq-card \.field-err \{[^}]*color: var\(--err-h\);/, f.at(-1));
  }
});
