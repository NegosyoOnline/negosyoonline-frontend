/* Orders > Registrations (ClickUp z8uq9meyqj). Driven with the real app.js, pack-orders.js and registrations.js,
   a small stand-in document (dom.mjs) and a recorded fetch answering the owner API's registrations routes (backend apps/pack/api_owner.py). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const read = (f) => fs.readFileSync(path.join(PUBLIC, "assets", "js", f), "utf8");
const HTML = fs.readFileSync(path.join(PUBLIC, "index.html"), "utf8");
const CSS = fs.readFileSync(path.join(PUBLIC, "assets", "css", "registrations.css"), "utf8");
const A = "site_aaaaaaaaaaaaaaaaaaaa";
const REGS = `/sites/${A}/pack/registrations/`;
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 14; i++) await tick(); };
const err = (code, message, fields) => ({ error: { code, message, fields: fields || {} } });

const ADDRESS = { line: "12 Rizal St", barangay: "Poblacion", city: "Naga", province: "Camarines Sur", zip: "4400", receiver_name: "Maria Santos" };
const DETAILS = { date_of_birth: "1990-05-17", desired_username: "mariasantos90", alternate_username: "msantos1990", mobile: "+639171234567", delivery_address: ADDRESS, details_erased: false };
const reg = (o) => ({ id: "mem_1", name: "Maria Santos", status: "ready_to_register", order_number: "SMP00042", state_version: 2, status_entered_at: "2026-11-13T01:00:00+00:00",
  sante_member_id: "", registered_at: null, email: null, details: DETAILS, ...o });
const TO_REGISTER = [reg({}), reg({ id: "mem_2", name: "Carlo Mendoza", status: "in_registration", order_number: "SMP00038", state_version: 3 })];
const DONE = [{ id: "mem_3", name: "Liza Ramos", status: "registered", order_number: "SMP00037", state_version: 4, status_entered_at: "2026-11-13T02:00:00+00:00",
  sante_member_id: "SA-1234567", registered_at: "2026-11-13T02:00:00+00:00", email: { state: "sent", attempts: 1, last_error_code: "", sent_at: "2026-11-13T02:00:05+00:00", gave_up_at: null } }];

function boot({ lists = {}, handlers = {} } = {}) {
  const doc = makeDocument(), make = doc.createElement;
  doc.createElement = (tag) => {
    const n = make(tag), plain = n.querySelector.bind(n);
    n.querySelector = (sel) => (/^[a-z]+(\s*,\s*[a-z]+)*$/.test(sel) ? n.querySelectorAll(sel)[0] || null : plain(sel));
    n.click = () => n.fire("click");
    return n;
  };
  doc.createTextNode = (t) => { const n = doc.createElement("#text"); n.text = String(t); return n; };
  doc.documentElement = doc.createElement("html");
  const calls = [], toasts = [];
  const page = doc.body.appendChild(doc.createElement("div"));
  const tabs = doc.createElement("nav"); tabs.setAttribute("id", "orders-tabs"); page.appendChild(tabs);
  for (const t of ["overview", "product", "pack", "registrations"]) { const a = doc.createElement("a"); a.setAttribute("data-tab", t); a.textContent = t; tabs.appendChild(a); }
  const vw = doc.createElement("div"); vw.setAttribute("id", "view-pack-orders"); page.appendChild(vw);
  for (const id of ["po-sub", "po-body"]) { const n = doc.createElement("div"); n.setAttribute("id", id); vw.appendChild(n); }
  for (const id of ["po-dlg-slot", "reg-root"]) { const n = doc.createElement("div"); n.setAttribute("id", id); page.appendChild(n); }
  doc.getElementById("reg-root").hidden = true;
  const state = { to_register: lists.to_register || TO_REGISTER, registered: lists.registered || DONE, status: lists.status || 200 };
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", ""), body = opts.body ? JSON.parse(opts.body) : null, method = opts.method || "GET";
    calls.push({ method, path: p, body, credentials: opts.credentials });
    const res = (status, b) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(b), blob: () => Promise.resolve({}) });
    if (p === "/sites/") return res(200, { items: [{ id: A, template: "sante" }], next_cursor: null });
    if (p === `/sites/${A}/pack/orders/?filter=all`) return res(200, { orders: [] });
    if (p.startsWith(REGS + "?filter=")) return state.status === 200 ? res(200, { registrations: state[p.split("=")[1]] }) : res(state.status, err("not_found", "Not found."));
    const key = method + " " + p.replace(REGS, "");
    for (const k of Object.keys(handlers)) if (key.startsWith(k)) return handlers[k](body, res, state);
    return res(404, err("not_found", "Not found."));
  };
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener() {}, removeEventListener() {}, innerHeight: 800, open() {} };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/orders/", replace() {}, assign() {} }, console, URLSearchParams, Promise, setTimeout, clearTimeout, Intl,
    localStorage: storage, sessionStorage: storage, requestAnimationFrame() {}, fetch, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} } });
  vm.runInContext(read("app.js"), context, { filename: "app.js" });
  vm.runInContext(read("registrations.js"), context, { filename: "registrations.js" });
  vm.runInContext(read("pack-orders.js"), context, { filename: "pack-orders.js" });
  window.NODash.toast = (title, text, kind) => toasts.push([title, text || "", kind || "ok"]);
  const $ = (id) => doc.getElementById(id), root = $("reg-root");
  const all = (n, test) => n.all(test);
  const buttons = (n) => all(n, (x) => x.tagName === "BUTTON");
  const press = (n, label, i = 0) => buttons(n).filter((b) => b.textContent === label)[i];
  const cls = (n, c) => all(n, (x) => x.classList.contains(c));
  const text = (n) => all(n, () => true).map((x) => x.text || x.textContent || "").join(" ");
  return { doc, calls, toasts, $, root, vw, tabs, buttons, press, cls, text, state,
    list: () => calls.map((c) => c.method + " " + c.path),
    async show() { window.NOPackOrders.show(); await settle(); },
    async tab(name) { const a = tabs.children.filter((x) => x.getAttribute("data-tab") === name)[0]; a.fire("click", { preventDefault() {} }); await settle(); } };
}

test("the page: the Registrations tab, its panel, stylesheet and script; no inline script; registrations.js loads before pack-orders.js", () => {
  const view = HTML.slice(HTML.indexOf('id="orders-tabs"'), HTML.indexOf('id="orders-tabs"') + 400);
  assert.ok(view.includes('<a href="#" data-tab="registrations">Registrations</a>'));
  assert.ok(HTML.includes('<div id="reg-root" hidden></div>'));
  assert.ok(HTML.includes("/assets/css/registrations.css?v=") && HTML.includes("/assets/js/registrations.js?v="));
  assert.ok(HTML.indexOf("registrations.js") < HTML.indexOf("pack-orders.js"));
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(HTML), "no inline script");
});

test("the focus is light blue, never gold; only the API's strings go through textContent", () => {
  assert.ok(!/#f2d99b|#c59a3b|var\(--gold\)|var\(--cat\)/i.test(CSS), "no gold");
  assert.match(CSS, /\.rg-input:focus[^{]*\{[^}]*border-color:var\(--link\)/);
  assert.ok(!/innerHTML|insertAdjacentHTML/.test(read("registrations.js")));
  assert.ok(!/tabindex/.test(read("registrations.js")), "card titles are not focusable");
});

test("opening the tab reads the to-register list with the session and shows details and the right button per status", async () => {
  const d = boot();
  await d.show(); await d.tab("registrations");
  assert.ok(d.list().includes(`GET ${REGS}?filter=to_register`));
  assert.equal(d.calls.find((c) => c.path.startsWith(REGS)).credentials, "include");
  assert.equal(d.root.hidden, false);
  assert.equal(d.vw.hidden, true);
  const t = d.text(d.root);
  for (const s of ["Maria Santos", "May 17, 1990", "mariasantos90", "msantos1990", "+639171234567", "12 Rizal St", "Ready to register", "In registration"]) assert.ok(t.includes(s), s);
  assert.equal(d.buttons(d.root).filter((b) => b.textContent === "Start registration").length, 1);
  assert.equal(d.buttons(d.root).filter((b) => b.textContent === "Mark registered").length, 1);
});

test("Start posts the row's state_version, toasts, and reloads", async () => {
  const d = boot({ handlers: { "POST mem_1/start/": (body, res) => res(200, reg({ status: "in_registration", state_version: 3 })) } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Start registration").fire("click"); await settle();
  const post = d.calls.find((c) => c.method === "POST");
  assert.equal(post.path, REGS + "mem_1/start/");
  assert.deepEqual(post.body, { state_version: 2 });
  assert.equal(d.toasts[0][0], "Registration started");
  assert.equal(d.list().filter((x) => x === `GET ${REGS}?filter=to_register`).length, 2, "the list is read again");
});

test("Mark registered has no Santé member ID input: Continue with the first choice sends only assigned_username, and a general 422 shows an alert", async () => {
  const seen = [];
  const d = boot({ handlers: { "POST mem_2/registered/": (body, res) => { seen.push(body); return seen.length === 1 ? res(422, err("invalid_success", "Please check and try again.", {})) : res(200, {}); } } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.equal(d.$("rg-sid"), null, "no member ID input");
  assert.ok(d.text(d.root).includes("SMP00038 - Mark as Registered"));
  assert.ok(d.root.querySelectorAll("hr").some((n) => n.classList.contains("rg-rule-head")), "a divider under the title");
  assert.ok(d.root.querySelectorAll("div").some((n) => n.classList.contains("rg-actions-c")), "the button is centred"); assert.ok(!d.text(d.root).includes("Santé member ID"));
  assert.equal(d.$("rg-un-desired").checked, true);
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.deepEqual(seen[0], { state_version: 3, assigned_username: "desired" });
  assert.ok(!("sante_member_id" in seen[0]));
  assert.ok(d.text(d.root).includes("Please check and try again.")); assert.equal(d.$("rg-form-err").getAttribute("role"), "alert");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.equal(d.toasts.at(-1)[0], "Marked as registered");
  assert.equal(d.$("rg-un-desired"), null, "the form closes");
});

test("a 409 reloads and says so; nothing else changes", async () => {
  const d = boot({ handlers: { "POST mem_1/start/": (body, res) => res(409, err("stale", "This registration changed.")) } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Start registration").fire("click"); await settle();
  assert.equal(d.toasts[0][2], "error");
  assert.equal(d.list().filter((x) => x === `GET ${REGS}?filter=to_register`).length, 2);
});

test("the Registered view shows name, ID, date and the email state, and never the encoding details", async () => {
  const d = boot();
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Registered").fire("click"); await settle();
  assert.ok(d.list().includes(`GET ${REGS}?filter=registered`));
  const t = d.text(d.root);
  for (const s of ["Liza Ramos", "SA-1234567", "Email sent"]) assert.ok(t.includes(s), s);
  for (const s of ["1990", "mariasantos90", "Rizal", "+63917"]) assert.ok(!t.includes(s), s);
  assert.equal(d.buttons(d.root).filter((b) => /Start|Mark registered/.test(b.textContent)).length, 0);
});

test("the three email states: sending/failed and trying again, and gave up with the reason", async () => {
  const mk = (email) => [{ ...DONE[0], email }];
  let d = boot({ lists: { registered: mk({ state: "retrying", attempts: 2, last_error_code: "no_verified_email", sent_at: null, gave_up_at: null }) } });
  await d.show(); await d.tab("registrations"); d.press(d.root, "Registered").fire("click"); await settle();
  let t = d.text(d.root);
  assert.ok(t.includes("Email failed, trying again") && t.includes("The member's email is not verified.") && t.includes("Tried 2 times."));
  assert.equal(d.cls(d.root, "chip-warn").length, 1);
  d = boot({ lists: { registered: mk({ state: "gave_up", attempts: 7, last_error_code: "email_not_sent", sent_at: null, gave_up_at: "2026-11-15T00:00:00+00:00" }) } });
  await d.show(); await d.tab("registrations"); d.press(d.root, "Registered").fire("click"); await settle();
  t = d.text(d.root);
  assert.ok(t.includes("Email not sent") && t.includes("We gave up after 7 tries.") && t.includes("Contact the member yourself."));
  assert.equal(d.cls(d.root, "chip-danger").length, 1);
  d = boot({ lists: { registered: mk({ state: "sending", attempts: 0, last_error_code: "", sent_at: null, gave_up_at: null }) } });
  await d.show(); await d.tab("registrations"); d.press(d.root, "Registered").fire("click"); await settle();
  assert.ok(d.text(d.root).includes("Email sending"));
});

test("erased details are shown as such; a 404 (not a Santé site) and an empty list say so; leaving the tab hides the panel", async () => {
  let d = boot({ lists: { to_register: [reg({ details: { ...DETAILS, date_of_birth: null, desired_username: "", alternate_username: "", details_erased: true } })] } });
  await d.show(); await d.tab("registrations");
  assert.ok(d.text(d.root).includes("Erased or not given"));
  d = boot({ lists: { status: 404 } });
  await d.show(); await d.tab("registrations");
  assert.ok(d.text(d.root).includes("Nothing to register here"));
  d = boot({ lists: { to_register: [] } });
  await d.show(); await d.tab("registrations");
  assert.ok(d.text(d.root).includes("No one is waiting to be registered"));
  await d.tab("pack");
  assert.equal(d.root.hidden, true);
  assert.equal(d.vw.hidden, false);
});

test("Mark registered: first choice is preselected, shows the real names, and the payload carries the chosen username", async () => {
  const seen = [];
  const d = boot({ handlers: { "POST mem_2/registered/": (body, res) => { seen.push(body); return res(200, {}); } } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  const radios = [d.$("rg-un-desired"), d.$("rg-un-alternate")];
  assert.ok(radios[0] && radios[1]);
  assert.equal(radios[0].checked, true); assert.equal(radios[1].checked, false);
  const t = d.text(d.root);
  assert.ok(t.includes("Username Santé assigned") && t.includes("mariasantos90 (first choice)") && t.includes("msantos1990 (second choice)"));
  radios[0].checked = false; radios[1].checked = true; radios[1].fire("change");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.deepEqual(seen[0], { state_version: 3, assigned_username: "alternate" });
});

test("Mark registered: a 422 assigned_username error shows under the choice", async () => {
  const d = boot({ handlers: { "POST mem_2/registered/": (body, res) => res(422, err("invalid_success", "Check the highlighted fields.", { assigned_username: ["Pick one of the two usernames."] })) } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.ok(d.text(d.root).includes("Pick one of the two usernames."));
  assert.ok(d.$("rg-un-err"));
});

test("Mark registered: a row with no second choice shows first choice and Another username, and still sends desired", async () => {
  const seen = [];
  const one = reg({ id: "mem_2", status: "in_registration", state_version: 3, details: { ...DETAILS, alternate_username: "" } });
  const d = boot({ lists: { to_register: [one] }, handlers: { "POST mem_2/registered/": (body, res) => { seen.push(body); return res(200, {}); } } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.ok(d.$("rg-un-desired")); assert.equal(d.$("rg-un-alternate"), null); assert.ok(d.$("rg-un-other"));
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.deepEqual(seen[0], { state_version: 3, assigned_username: "desired" });
});

test("Mark registered: no username input until Another username is picked; then it filters to a-z and 0-9 and the body carries other_username", async () => {
  const seen = [];
  const d = boot({ handlers: { "POST mem_2/registered/": (body, res) => { seen.push(body); return res(200, {}); } } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.equal(d.$("rg-other"), null, "no input yet");
  assert.ok(d.text(d.root).includes("Another username"));
  const other = d.$("rg-un-other"); other.checked = true; other.fire("change");
  const inp = d.$("rg-other"); assert.ok(inp, "the input appears");
  assert.equal(inp.getAttribute("maxlength"), "20"); assert.equal(inp.getAttribute("autocapitalize"), "none"); assert.equal(inp.getAttribute("autocomplete"), "off");
  assert.ok(d.text(d.root).includes("8 to 20 lowercase letters or numbers."));
  assert.ok(d.text(d.root).includes("Type the username Santé assigned"));
  inp.value = "Radfadfasf23123!!!!!"; inp.fire("input"); assert.equal(inp.value, "radfadfasf23123");
  inp.value = "E Saron.11"; inp.fire("input"); assert.equal(inp.value, "esaron11");
  inp.value = "Ångel Pérez-9"; inp.fire("input"); assert.equal(inp.value, "ngelprez9");
  inp.value = "radfadfasf23123"; inp.fire("input");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.deepEqual(seen[0], { state_version: 3, assigned_username: "other", other_username: "radfadfasf23123" });
});

test("Mark registered: picking a name again removes the input and sends no other_username; a 422 other_username error shows under the input", async () => {
  const seen = [];
  const d = boot({ handlers: { "POST mem_2/registered/": (body, res) => { seen.push(body); return body.assigned_username === "other" ? res(422, err("invalid_success", "Check the highlighted fields.", { other_username: ["That username is taken."] })) : res(200, {}); } } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  let o = d.$("rg-un-other"); o.checked = true; o.fire("change");
  const dsr = d.$("rg-un-desired"); dsr.checked = true; dsr.fire("change");
  assert.equal(d.$("rg-other"), null, "input gone again");
  o = d.$("rg-un-other"); o.checked = true; o.fire("change");
  d.$("rg-other").value = "takenname1"; d.$("rg-other").fire("input");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.equal(seen[0].other_username, "takenname1");
  assert.ok(d.text(d.root).includes("That username is taken."));
  assert.equal(d.$("rg-other-err").getAttribute("role"), "alert");
  assert.equal(d.$("rg-other").getAttribute("aria-invalid"), "true");
  d.$("rg-un-desired").checked = true; d.$("rg-un-desired").fire("change");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.ok(!("other_username" in seen[1]), "not sent for a named choice");
});

test("Mark registered: with no usable desired name the radios still offer Another username", async () => {
  const none = reg({ id: "mem_2", status: "in_registration", state_version: 3, details: { ...DETAILS, desired_username: "", alternate_username: "" } });
  const d = boot({ lists: { to_register: [none] } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  assert.equal(d.$("rg-un-desired"), null); assert.equal(d.$("rg-un-alternate"), null);
  assert.equal(d.$("rg-un-other").checked, true); assert.ok(d.$("rg-other"), "the only option is Another username, so its input shows");
});

test("Santé usernames are lowercase only: an older row saved as ESaron11 shows esaron11 and emmanuelsaron11 in the details and in the Mark registered choice", async () => {
  const old = reg({ id: "mem_9", status: "in_registration", state_version: 3, details: { ...DETAILS, desired_username: "ESaron11", alternate_username: "EmmanuelSaron11" } });
  const seen = [];
  const d = boot({ lists: { to_register: [old] }, handlers: { "POST mem_9/registered/": (body, res) => { seen.push(body); return res(200, {}); } } });
  await d.show(); await d.tab("registrations");
  const all = d.text(d.root);
  assert.ok(all.includes("esaron11") && all.includes("emmanuelsaron11"), all);
  assert.ok(!/ESaron11|EmmanuelSaron11/.test(all), "no capitals shown");
  d.press(d.root, "Mark registered").fire("click"); await settle();
  const radios = d.text(d.root);
  assert.ok(radios.includes("esaron11 (first choice)") && radios.includes("emmanuelsaron11 (second choice)"), radios);
  assert.ok(!/ESaron11|EmmanuelSaron11/.test(radios), "no capitals in the choice");
});

test("a registered row with an empty Santé member ID shows no Santé member ID line but keeps Registered", async () => {
  const none = { ...DONE[0], sante_member_id: "" };
  const d = boot({ lists: { registered: [none] } });
  await d.show(); await d.tab("registrations");
  d.press(d.root, "Registered").fire("click"); await settle();
  const t = d.text(d.root);
  assert.ok(t.includes("Liza Ramos") && t.includes("Registered")); assert.ok(!t.includes("Santé member ID"), t);
});

test("the Mark registered radios are explicit: navy filled when checked, no focus, hover or active halo", () => {
  assert.match(CSS, /\.rg-radio input\{[^}]*appearance:none[^}]*border:2px solid var\(--link\)/);
  assert.match(CSS, /\.rg-radio input:checked\{background:radial-gradient/);
  assert.match(CSS, /\.rg-radio input:focus-visible,\.rg-radio input:active\{outline:none;box-shadow:none/);
  assert.doesNotMatch(CSS, /\.rg-radio input:focus-visible\{[^}]*box-shadow:0 0 0/);
});

test("the Mark registered form spacing: every visible gap is 20px (40px rows carry 10px, so the margins beside them are 10px)", () => {
  assert.match(CSS, /\.rg-form\{display:grid;gap:0;/);
  assert.match(CSS, /\.rg-rule-head\{[^}]*margin:8px 0 20px/);
  assert.match(CSS, /\.rg-radio-title\{margin:0 0 10px;/);
  assert.match(CSS, /\.rg-radios\{margin-bottom:10px\}/);
  assert.match(CSS, /\.rg-form > \.rg-hint,\.rg-form > \.rg-err\{margin-top:20px\}/);
  assert.match(CSS, /\.rg-actions-c\{justify-content:center;margin-top:20px\}/);
  assert.match(CSS, /\.rg-other\{display:grid;gap:6px\}/);
});
