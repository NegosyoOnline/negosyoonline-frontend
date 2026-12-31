/* The Contacts page (ClickUp z8uq9mj9rw, /contacts/, contacts.js). Driven like sms-gateway-settings.test.mjs: the real scripts run in a vm
   with the small stand-in document from dom.mjs and a recorded fetch that plays the owner contacts API (agreed shape, HQ z8uq9mj9q4).
   Fake data only. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const JS = path.join(ROOT, "assets", "js");
const read = (f) => fs.readFileSync(path.join(JS, f), "utf8");
const HTML = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const CSS = fs.readFileSync(path.join(ROOT, "assets", "css", "contacts.css"), "utf8");
const SITE = "site_aaaaaaaaaaaaaaaaaaaa";
const BASE = `/sites/${SITE}/contacts/`;
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };
const J = (v) => JSON.parse(JSON.stringify(v));
const err = (status, code, message, fields) => ({ status, body: { error: { code, message, fields: fields || {} } } });
const row = (id, first, last, masked, groups = [], opted = false) => ({ id, first_name: first, last_name: last, mobile_masked: masked, groups, opted_out: opted });
const GROUPS = [{ id: "g1", name: "Regulars", count: 2 }, { id: "g2", name: "VIP", count: 0 }];
const ROWS = [
  row("c1", "Ana", "Reyes", "0917 *** 1234", [{ id: "g1", name: "Regulars" }]),
  row("c2", "", "", "0918 *** 5678", [], true),
  row("c3", "<img src=x onerror=alert(1)>", "Cruz", "0920 *** 9999", [{ id: "g2", name: "<b>VIP</b>" }]),
];

function boot({ off = null, contacts = true, rows = ROWS, groups = GROUPS, status = { contacts: true, count: 3, max: 20000 }, sites = true, search = "", legacy = null } = {}) {
  const doc = makeDocument(), calls = [], live = [], urls = [];
  const make = doc.createElement;
  doc.createElement = (tag) => { const n = make(tag); n.replaceChild = (fresh, old) => { n.insertBefore(fresh, old); n.removeChild(old); return old; }; return n; };
  const page = doc.body.appendChild(doc.createElement("div"));
  for (const id of ["ct-root", "ct-live", "ct-dialog-slot"]) { const n = doc.createElement("div"); n.setAttribute("id", id); page.appendChild(n); }
  const nav = [0, 1].map(() => { const a = doc.createElement("a"); a.setAttribute("data-contacts-nav", ""); a.hidden = true; page.appendChild(a); return a; });
  doc.querySelectorAll = (sel) => (sel === "[data-contacts-nav]" ? nav : []);
  const s = { off, rows, groups, status: contacts ? status : { contacts: false, count: 0, max: 20000 }, next: null, auto: null, detail: null, check: null, save: null, post: null, patch: null, del: null, gpost: null };
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", "");
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method: opts.method, path: p, body });
    let a = err(404, "not_found", "Not found.");
    const [pathOnly, qs] = p.split("?");
    const m = opts.method;
    if (m === "GET" && pathOnly === "/sites/") a = sites ? { status: 200, body: { items: [{ id: SITE, template: "sante" }], next_cursor: null } } : { status: 200, body: { items: [] } };
    else if (s.off && pathOnly.startsWith(BASE)) a = s.off;
    else if (m === "GET" && pathOnly === BASE + "status/") a = { status: 200, body: s.status };
    else if (m === "GET" && pathOnly === BASE + "groups/") a = { status: 200, body: s.groups };
    else if (m === "POST" && pathOnly === BASE + "groups/") a = s.gpost || { status: 201, body: { id: "g3", name: body.name, count: 0 } };
    else if (m === "PATCH" && pathOnly.startsWith(BASE + "groups/")) a = { status: 200, body: { id: "g1", name: body.name, count: 2 } };
    else if (m === "DELETE" && pathOnly.startsWith(BASE + "groups/")) a = { status: 204, body: undefined };
    else if (m === "GET" && pathOnly === BASE && s.listErr) a = s.listErr;
    else if (m === "GET" && pathOnly === BASE) a = { status: 200, body: { results: s.rows, count: s.rows.length, next: s.next } };
    else if (m === "POST" && /\/members\/[^/]+\/(inactive|reactivate)\/$/.test(pathOnly)) a = s.post || { status: 200, body: { id: "mem_1", inactive: true, deactivated_at: null } };
    else if (m === "POST" && pathOnly === BASE) a = s.post || { status: 201, body: { id: "c9" } };
    else if (m === "POST" && pathOnly === BASE + "upload/check/") a = s.check || { status: 200, body: { new: 2, already: 1, refused: [{ line: 4, reason: "Not a Philippine mobile <b>x</b>" }] } };
    else if (m === "POST" && pathOnly === BASE + "upload/save/") a = s.save || { status: 200, body: { added: 2 } };
    else if (m === "GET" && pathOnly.endsWith("/main-group/") && pathOnly.startsWith(BASE)) a = { status: 200, body: { main_group: (s.detail || {}).main_group || null } };
    else if (m === "GET" && pathOnly.startsWith(BASE)) a = { status: 200, body: s.detail || { ...ROWS[0], mobile: "09171234567" } };
    else if (m === "PATCH" && pathOnly.startsWith(BASE)) a = s.patch || { status: 200, body: { id: "c1" } };
    else if (m === "DELETE" && pathOnly.startsWith(BASE)) a = s.del || { status: 204, body: undefined };
    void qs;
    return Promise.resolve({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => (a.body === undefined ? Promise.reject(new Error("none")) : Promise.resolve(a.body)) });
  };
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener() {}, removeEventListener() {}, innerHeight: 800, history: { replaceState: (st, t, u) => { urls.push(u); } } };
  if (legacy) window.NODistributors = legacy;
  const location = { search, pathname: "/contacts/", replace() {}, assign() {} };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const context = vm.createContext({ window, document: doc, location, console, URLSearchParams, Promise, setTimeout, clearTimeout, Intl, Uint8Array, Date,
    FormData, localStorage: storage, sessionStorage: storage, navigator: {}, requestAnimationFrame() {}, fetch });
  vm.runInContext(read("app.js"), context, { filename: "app.js" });
  vm.runInContext(read("contact-editor.js"), context, { filename: "contact-editor.js" });
  vm.runInContext(read("contacts.js"), context, { filename: "contacts.js" });
  const $ = (id) => doc.getElementById(id);
  const buttons = (n) => n.all((x) => x.tagName === "BUTTON");
  const press = (n, label) => buttons(n).find((b) => b.textContent === label);
  void live;
  return { doc, calls, urls, s, $, nav, window, buttons, press,
    list: () => calls.map((c) => c.method + " " + c.path),
    sheet: () => doc.body.all((n) => n.classList.contains("ce-sheet"))[0] || null,
    box(name) { return this.sheet().all((n) => n.tagName === "INPUT" && n.id.endsWith("-" + name))[0] || null; },
    async pick(name, label) {
      this.box(name).parentNode.fire("click"); await settle();
      const combo = this.box(name).parentNode.parentNode;
      combo.all((n) => n.classList.contains("ce-opt") && n.textContent === label)[0].fire("click"); await settle();
    },
    options(name) {
      this.box(name).parentNode.fire("click");
      return this.box(name).parentNode.parentNode.all((n) => n.classList.contains("ce-opt")).map((n) => n.textContent);
    },
    root: () => $("ct-root"), slot: () => $("ct-dialog-slot"),
    async open() { window.NOContacts.show(); await settle(); },
    async click(node) { node.fire("click"); await settle(); },
    input(node, value) { node.value = value; node.fire("input"); } };
}

test("pure helpers: names, query rule, list path, body shapes", () => {
  const u = boot().window.NOContacts.util;
  assert.equal(u.nameOf({ first_name: " Ana ", last_name: "Reyes" }), "Ana Reyes");
  assert.equal(u.nameOf({ first_name: "", last_name: "" }), "No name");
  assert.equal(u.nameOf(null), "No name");
  assert.deepEqual({ ...u.queryMode("") }, { mode: "all", q: "" });
  assert.equal(u.queryMode("a").mode, "short");
  assert.equal(u.queryMode(" ab ").mode, "search");
  assert.equal(u.queryMode(" ab ").q, "ab");
  assert.equal(u.listPath("s", {}), "/sites/s/contacts/");
  assert.equal(u.listPath("s", { group: "g1", q: "an a", cursor: "c=2" }), "/sites/s/contacts/?group=g1&q=an%20a&cursor=c%3D2");
  assert.deepEqual(J(u.contactBody({ first: " A ", last: "", mobile: " 0917 ", groups: ["g1"] })), { first_name: "A", last_name: "", mobile: "0917", groups: ["g1"] });
  assert.equal(u.contactError({ first: "A", mobile: "  " }), "Enter a mobile number.");
  assert.equal(u.contactError({ first: "A", mobile: "0917" }), "");
  assert.equal(u.contactError({ first: " ", mobile: "0917" }), "Enter a first name");
  assert.equal(u.contactError({ first: "A", mobile: "" }), "Enter a mobile number.");
  assert.equal(u.contactError({ first: "", mobile: "0917" }), "Enter a first name", "a first name is always required");
  assert.equal(u.groupNameError(""), "Enter a group name.");
  assert.equal(u.groupNameError("x".repeat(61)), "Use 60 characters or fewer.");
  assert.equal(u.fileError({ size: 1048577 }), "The file is over 1 MB.");
  assert.equal(u.fileError({ size: 10 }), "");
  assert.deepEqual(J(u.uploadBody("t", "g1", 2)), { text: "t", group: "g1", expected_new: 2 });
  assert.deepEqual(J(u.uploadBody("t", "", undefined)), { text: "t" });
  assert.deepEqual(J(u.checkSummary({ new: 2, already: 1, refused: [{ line: 1, reason: "x" }, null] })), { news: 2, already: 1, refused: [{ line: 1, reason: "x" }] });
  assert.equal(u.fieldMessage({ data: { fields: { mobile: "Bad." } } }, "mobile"), "Bad.");
  assert.equal(u.countText(1), "1 contact");
  assert.equal(u.countText(0), "0 contacts");
});

test("gating: the links show only for 200 with contacts true; 404, contacts false, errors and no site leave them hidden", async () => {
  let d = boot();
  d.window.NOContacts.probe(); await settle();
  assert.deepEqual(d.list(), ["GET /sites/", "GET " + BASE + "status/"]);
  assert.ok(d.nav.every((n) => n.hidden === false));
  d = boot({ off: err(404, "not_found", "Not found.") });
  d.window.NOContacts.probe(); await settle();
  assert.ok(d.nav.every((n) => n.hidden === true), "404 means hidden");
  d = boot({ contacts: false });
  d.window.NOContacts.probe(); await settle();
  assert.ok(d.nav.every((n) => n.hidden === true), "contacts false means hidden");
  d = boot({ off: err(500, "server_error", "Oops.") });
  d.window.NOContacts.probe(); await settle();
  assert.ok(d.nav.every((n) => n.hidden === true));
  d = boot({ sites: false });
  d.window.NOContacts.probe(); await settle();
  assert.deepEqual(d.list(), ["GET /sites/"]);
  assert.ok(d.nav.every((n) => n.hidden === true));
});

test("the page on a 404 says nothing about the feature beyond not available, and hides the links", async () => {
  const d = boot({ off: err(404, "not_found", "Not found.") });
  await d.open();
  assert.ok(d.root().textContent.includes("Contacts are not available"));
  assert.ok(d.nav.every((n) => n.hidden === true));
});

const byClass = (d, c) => d.root().all((n) => n.classList.contains(c));
const openBtn = (d, name) => d.root().all((n) => n.tagName === "BUTTON" && n.getAttribute("aria-label") === "Open " + name)[0];
const sideBtn = (d, name) => d.root().all((n) => n.classList.contains("ct-side-btn") && n.textContent.startsWith(name))[0];

test("three columns: groups, list, detail; the list with masked mobile, No name, escaped text; the saved count under the groups", async () => {
  const d = boot();
  await d.open();
  assert.deepEqual(d.list(), ["GET /sites/", "GET " + BASE + "status/", "GET " + BASE + "groups/", "GET " + BASE]);
  const app = byClass(d, "ct-app")[0];
  assert.deepEqual(app.children.map((c) => c.classList.contains("ct-col-groups") ? "groups" : c.classList.contains("ct-col-list") ? "list" : "detail"), ["groups", "list", "detail"]);
  const text = d.root().textContent;
  assert.ok(text.includes("3 of 20,000 contacts saved"));
  assert.ok(byClass(d, "ct-col-groups")[0].all((n) => n.classList.contains("ct-saved")).length === 1, "saved count in the groups column");
  assert.ok(text.includes("Ana Reyes") && text.includes("0917 *** 1234") && text.includes("No name"));
  assert.ok(text.includes("<img src=x onerror=alert(1)>"));
  assert.equal(d.root().all((n) => n.tagName === "IMG" || n.tagName === "B").length, 0);
  assert.ok(!text.includes("09171234567"), "no full mobile in the list");
  assert.equal(d.nav[0].hidden, false);
  assert.ok(text.includes("Select a contact to see the details."));
});

test("left column: All Contacts first, then groups with counts; picking one filters the list; All Contacts leaves group out", async () => {
  const d = boot();
  await d.open();
  const names = byClass(d, "ct-side-btn").map((b) => b.children.map((x) => x.textContent).join("|"));
  assert.deepEqual(names, ["All Contacts|3", "Regulars|2", "VIP|0"]);
  assert.equal(sideBtn(d, "All Contacts").getAttribute("aria-current"), "true");
  await d.click(sideBtn(d, "Regulars"));
  assert.equal(d.calls[d.calls.length - 1].path, BASE + "?group=g1");
  assert.equal(sideBtn(d, "Regulars").getAttribute("aria-current"), "true");
  await d.click(sideBtn(d, "All Contacts"));
  assert.equal(d.calls[d.calls.length - 1].path, BASE);
  assert.ok(d.press(d.root(), "New group"), "a way to add a group");
});

test("A-Z list: letter headers in order, number-only contacts under # at the end", async () => {
  const d = boot({ rows: [row("c2", "", "", "0918 *** 5678"), row("c4", "ben", "Lim", "0921 *** 1"), row("c1", "Ana", "Reyes", "0917 *** 1234"), row("c5", "Álvaro", "Cruz", "0922 *** 2"), row("c6", "Zed", "", "0923 *** 3")] });
  await d.open();
  assert.deepEqual(byClass(d, "ct-letter").map((n) => n.textContent), ["A", "B", "Z", "#"]);
  const u = d.window.NOContacts.util;
  assert.equal(u.letterOf({ first_name: "", last_name: "" }), "#");
  assert.equal(u.letterOf({ first_name: "", last_name: "Mata" }), "M");
  assert.equal(u.letterOf({ first_name: "9lives" }), "#");
  assert.equal(u.letterOf({ first_name: "Álvaro" }), "A");
});

test("search: one character sends nothing; two or more sends q; Load more follows the cursor", async () => {
  const d = boot();
  d.s.next = "CUR2";
  await d.open();
  const q = d.$("ct-q");
  const before = d.calls.length;
  d.input(q, "a"); await new Promise((r) => setTimeout(r, 420)); await settle();
  assert.equal(d.calls.length, before, "no request for one character");
  assert.ok(d.root().textContent.includes("Type at least 2 characters"));
  d.input(q, "an"); await new Promise((r) => setTimeout(r, 420)); await settle();
  assert.equal(d.calls[d.calls.length - 1].path, BASE + "?q=an");
  d.input(q, ""); await new Promise((r) => setTimeout(r, 420)); await settle();
  assert.equal(d.calls[d.calls.length - 1].path, BASE);
  d.s.next = null;
  await d.click(d.press(d.root(), "Load more"));
  assert.equal(d.calls[d.calls.length - 1].path, BASE + "?cursor=CUR2");
});

test("detail: choosing a contact shows it from the list row with no extra read; Edit opens the shared editor, reads the full number and PATCHes only the change", async () => {
  const d = boot();
  await d.open();
  await d.click(openBtn(d, "Ana Reyes"));
  assert.ok(!d.list().includes("GET " + BASE + "c1/"), "no detail read on select");
  assert.equal(d.list().filter((c) => c === "GET " + BASE + "c1/main-group/").length, 1, "exactly one main-group read on select");
  const det = d.$("ct-detail");
  assert.ok(det.textContent.includes("Ana Reyes") && det.textContent.includes("0917 *** 1234") && det.textContent.includes("Regulars"));
  assert.equal(byClass(d, "ct-app")[0].getAttribute("data-pane"), "detail");
  await d.click(d.press(det, "Edit"));
  assert.equal(d.list().filter((c) => c === "GET " + BASE + "c1/").length, 1);
  assert.equal(d.box("mobile").value, "917 123 4567");
  assert.equal(d.sheet().getAttribute("aria-modal"), "true");
  assert.equal(d.doc.activeElement, d.sheet(), "no field takes the focus on open");
  assert.deepEqual(d.sheet().all((n) => n.tagName === "SELECT" || n.getAttribute("type") === "checkbox"), [], "house dropdowns only");
  assert.deepEqual(d.sheet().all((n) => n.classList.contains("ce-chip")).map((n) => n.textContent), ["Regulars\u00d7"]);
  d.box("last_name").value = "Santos";
  await d.click(d.press(d.sheet(), "Save contact"));
  const patch = d.calls.find((c) => c.method === "PATCH");
  assert.equal(patch.path, BASE + "c1/");
  assert.deepEqual(patch.body, { last_name: "Santos" });
  assert.equal(d.sheet(), null, "the sheet is closed");
});

test("groups: added from the house dropdown, removed by their chip, sent as one list", async () => {
  const d = boot();
  await d.open();
  await d.click(openBtn(d, "Ana Reyes"));
  await d.click(d.press(d.$("ct-detail"), "Edit"));
  assert.deepEqual(d.options("groups"), ["VIP"], "a chosen group is not offered again");
  await d.pick("groups", "VIP");
  await d.click(d.sheet().all((n) => n.getAttribute("aria-label") === "Remove Regulars")[0]);
  await d.click(d.press(d.sheet(), "Save contact"));
  assert.deepEqual(d.calls.find((c) => c.method === "PATCH").body, { groups: ["g2"] });
});

test("detail: delete asks first", async () => {
  const d = boot();
  await d.open();
  await d.click(openBtn(d, "Ana Reyes"));
  await d.click(d.buttons(d.$("ct-detail")).find((b) => b.getAttribute("aria-label") === "Delete Ana Reyes"));
  assert.ok(d.slot().textContent.includes("This cannot be undone."));
  assert.ok(!d.calls.some((c) => c.method === "DELETE"));
  await d.click(d.press(d.slot(), "Cancel"));
  assert.ok(!d.calls.some((c) => c.method === "DELETE"));
  await d.click(d.buttons(d.$("ct-detail")).find((b) => b.getAttribute("aria-label") === "Delete Ana Reyes"));
  await d.click(d.press(d.slot(), "Delete contact"));
  assert.deepEqual(d.calls.filter((c) => c.method === "DELETE").map((c) => c.path), [BASE + "c1/"]);
});

test("add a contact: mobile is required; the body carries names, mobile and group ids; the list reloads", async () => {
  const d = boot();
  await d.open();
  const plus = d.root().all((n) => n.classList.contains("ct-plus"))[0];
  assert.equal(plus.textContent, "+");
  await d.click(plus);
  const dlg = d.slot();
  assert.ok(dlg.textContent.includes("Add contact") && dlg.textContent.includes("Regulars") && dlg.textContent.includes("VIP"));
  assert.ok(d.$("ct-first").getAttribute("aria-required") === "true" && dlg.textContent.includes("First name *"));
  assert.ok(!dlg.textContent.includes("Last name *"));
  await d.click(d.press(dlg, "Add contact"));
  assert.ok(dlg.textContent.includes("Enter a first name") && dlg.textContent.includes("Enter a mobile number."));
  d.$("ct-first").value = "Lito";
  assert.ok(!d.list().some((c) => c.startsWith("POST " + BASE)));
  d.$("ct-first").value = " Lito "; d.$("ct-mobile").value = " 0917 111 2222 ";
  assert.ok(!dlg.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "checkbox").length, "Add has a Group dropdown, not checkboxes");
  assert.equal(d.$("ct-agroup").tagName, "SELECT");
  assert.equal(d.$("ct-agroup").children[0].textContent, "No group");
  const agin = dlg.all((n) => n.classList.contains("ct-combo-input"))[0];
  assert.equal(agin.value, "", "No group is only a placeholder");
  assert.equal(agin.getAttribute("placeholder"), "No group");
  d.$("ct-agroup").value = "g2";
  await d.click(d.press(dlg, "Add contact"));
  const post = d.calls.find((c) => c.method === "POST" && c.path === BASE);
  assert.deepEqual(post.body, { first_name: "Lito", last_name: "", mobile: "09171112222", groups: ["g2"] });
  assert.equal(d.slot().children.length, 0, "dialog closed");
  assert.equal(d.list().filter((c) => c === "GET " + BASE).length, 2, "list read again");
});

test("add: the API's field errors and a duplicate number land on the field", async () => {
  const d = boot();
  d.s.post = err(400, "invalid_request", "Check it.", { mobile: ["Not a Philippine mobile number."] });
  await d.open();
  await d.click(d.root().all((n) => n.classList.contains("ct-plus"))[0]);
  d.$("ct-first").value = "Lito";
  d.$("ct-mobile").value = "123";
  await d.click(d.press(d.slot(), "Add contact"));
  assert.ok(d.slot().textContent.includes("Not a Philippine mobile number."));
  d.s.post = err(409, "already_exists", "Exists.", {});
  await d.click(d.press(d.slot(), "Add contact"));
  assert.ok(d.slot().textContent.includes("That number is already a contact."));
});

test("groups: add, rename and delete from the left column", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "New group"));
  d.$("ct-gname").value = "  New ones ";
  await d.click(d.press(d.slot(), "Add group"));
  assert.deepEqual(d.calls.find((c) => c.method === "POST" && c.path === BASE + "groups/").body, { name: "New ones" });
  await d.click(d.press(d.root(), "New group"));
  d.$("ct-gname").value = "  ";
  await d.click(d.press(d.slot(), "Add group"));
  assert.ok(d.slot().textContent.includes("Enter a group name."));
  await d.click(d.press(d.slot(), "Cancel"));
  await d.click(sideBtn(d, "Regulars"));
  await d.click(d.buttons(d.root()).find((b) => b.getAttribute("aria-label") === "Rename Regulars"));
  assert.equal(d.$("ct-rename").value, "Regulars");
  d.$("ct-rename").value = "Loyal";
  await d.click(d.press(d.slot(), "Save name"));
  const patch = d.calls.find((c) => c.method === "PATCH");
  assert.equal(patch.path, BASE + "groups/g1/"); assert.deepEqual(patch.body, { name: "Loyal" });
  await d.click(d.buttons(d.root()).find((b) => b.getAttribute("aria-label") === "Delete Regulars"));
  assert.ok(d.slot().textContent.includes("Its contacts stay in your contacts."));
  assert.ok(!d.calls.some((c) => c.method === "DELETE"));
  await d.click(d.press(d.slot(), "Delete group"));
  assert.deepEqual(d.calls.filter((c) => c.method === "DELETE").map((c) => c.path), [BASE + "groups/g1/"]);
});

test("Upload CSV: the group dropdown is empty with a placeholder, nothing is sent for it; the sample CSV link and file match the parser", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "Upload CSV"));
  const inp = d.root().all((n) => n.classList.contains("ct-combo-input"))[0];
  assert.equal(inp.value, "");
  assert.equal(inp.getAttribute("placeholder"), "No group");
  d.$("ct-paste").value = "09171234567";
  await d.click(d.press(d.root(), "Check"));
  assert.deepEqual(d.calls.find((c) => c.path === BASE + "upload/check/").body, { text: "09171234567" }, "group left out");
  const a = d.root().all((n) => n.tagName === "A" && n.textContent === "Download sample CSV")[0];
  assert.ok(a, "sample link");
  assert.equal(a.getAttribute("href"), "/assets/samples/contacts-sample.csv");
  const file = fs.readFileSync(path.join(ROOT, a.getAttribute("href")), "utf8").trim().split(/\r?\n/).map((l) => l.split(","));
  assert.deepEqual(file[0], ["first_name", "last_name", "mobile"], "header names the three columns the server reads");
  assert.ok(!/\d/.test(file[0][2]), "header is skipped by the server: no digits in the third cell");
  assert.equal(file.length, 4, "header plus 3 rows");
  for (const r of file.slice(1)) { assert.equal(r.length, 3); assert.ok(/^09\d{9}$/.test(r[2])); }
  assert.ok(file.slice(1).every((r) => r[0].length > 0), "every sample row has a first name");
  assert.ok(fs.statSync(path.join(ROOT, a.getAttribute("href"))).size < 1048576);
});

test("CSV upload: check shows new, already and refused lines; save sends expected_new; a changed file asks for a new check", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "Upload CSV"));
  await d.click(d.press(d.root(), "Check"));
  assert.ok(d.root().textContent.includes("Choose a file or paste some lines first."));
  assert.ok(!d.calls.some((c) => c.path.includes("upload")));
  d.$("ct-paste").value = "Maria,Santos,09171234567\n09180000000";
  await d.click(d.press(d.root(), "Check"));
  const chk = d.calls.find((c) => c.path === BASE + "upload/check/");
  assert.deepEqual(chk.body, { text: "Maria,Santos,09171234567\n09180000000" });
  const t = d.root().textContent;
  assert.ok(t.includes("New contacts") && t.includes("Already in contacts") && t.includes("Refused lines"));
  assert.ok(t.includes("Line 4") && t.includes("Not a Philippine mobile <b>x</b>"));
  assert.equal(d.root().all((n) => n.tagName === "B").length, 0);
  assert.ok(!d.calls.some((c) => c.path === BASE + "upload/save/"), "nothing saved at the check");
  /* a changed file */
  d.s.save = err(409, "changed", "Changed.");
  await d.click(d.press(d.root(), "Add 2 contacts"));
  assert.deepEqual(d.calls.find((c) => c.path === BASE + "upload/save/").body, { text: "Maria,Santos,09171234567\n09180000000", expected_new: 2 });
  assert.ok(d.root().textContent.includes("Check it again."));
  assert.equal(d.press(d.root(), "Add 2 contacts"), undefined);
  /* check again, then save */
  d.s.save = null;
  await d.click(d.press(d.root(), "Check"));
  await d.click(d.press(d.root(), "Add 2 contacts"));
  assert.ok(d.root().textContent.includes("2 contacts were saved."));
});

test("CSV upload with a group sends it, and nothing new disables the save", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "Upload CSV"));
  d.$("ct-ugroup").value = "g1";
  d.$("ct-paste").value = "09171234567";
  d.s.check = { status: 200, body: { new: 0, already: 1, refused: [] } };
  await d.click(d.press(d.root(), "Check"));
  assert.deepEqual(d.calls.find((c) => c.path === BASE + "upload/check/").body, { text: "09171234567", group: "g1" });
  /* a group is chosen and 1 number already exists: the save is on and says what happens */
  const save = d.press(d.root(), "Add 1 to Regulars");
  assert.equal(save.disabled, false);
});

test("CSV upload with no group and nothing new keeps the save disabled", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "Upload CSV"));
  d.$("ct-paste").value = "09171234567";
  d.s.check = { status: 200, body: { new: 0, already: 1, refused: [] } };
  await d.click(d.press(d.root(), "Check"));
  assert.equal(d.press(d.root(), "Nothing new to add").disabled, true);
});

test("CSV upload with a group and only existing contacts saves with expected_new 0 and the done card counts them", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "Upload CSV"));
  d.$("ct-ugroup").value = "g1";
  d.$("ct-paste").value = "09171234567";
  d.s.check = { status: 200, body: { new: 0, already: 2142, refused: [{ line: 3, reason: "x" }] } };
  d.s.save = { status: 200, body: { lines: 2166, added: 0, existing: 2142, refused: 24 } };
  await d.click(d.press(d.root(), "Check"));
  const save = d.press(d.root(), "Add 2,142 to Regulars");
  assert.equal(save.disabled, false);
  await d.click(save);
  assert.deepEqual(d.calls.find((c) => c.path === BASE + "upload/save/").body, { text: "09171234567", group: "g1", expected_new: 0 });
  assert.ok(d.root().textContent.includes("2,142 existing contacts were put in Regulars."));
  assert.ok(!d.root().textContent.includes("0 contacts were saved"));
});

test("CSV upload with a group, new and existing: label and done card name both counts", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "Upload CSV"));
  d.$("ct-ugroup").value = "g1";
  d.$("ct-paste").value = "09171234567";
  d.s.check = { status: 200, body: { new: 3, already: 5, refused: [] } };
  d.s.save = { status: 200, body: { added: 3, existing: 5 } };
  await d.click(d.press(d.root(), "Check"));
  await d.click(d.press(d.root(), "Add 3 new, put 5 in Regulars"));
  const t = d.root().textContent;
  assert.ok(t.includes("3 contacts were saved.") && t.includes("5 existing contacts were put in Regulars."));
});

test("saveLabel wording", () => {
  const u = boot().window.NOContacts.util;
  assert.equal(u.saveLabel({ news: 0, already: 4 }, ""), "Nothing new to add");
  assert.equal(u.saveLabel({ news: 2, already: 4 }, ""), "Add 2 contacts");
  assert.equal(u.saveLabel({ news: 0, already: 4 }, "VIP"), "Add 4 to VIP");
  assert.equal(u.saveLabel({ news: 2, already: 4 }, "VIP"), "Add 2 new, put 4 in VIP");
  assert.equal(u.saveLabel({ news: 2, already: 0 }, "VIP"), "Add 2 contacts");
  assert.equal(u.saveLabel({ news: 0, already: 0 }, "VIP"), "Nothing new to add");
});

test("a list failure shows a message and a retry; leaving the page clears it", async () => {
  const d = boot();
  d.s.listErr = err(500, "server_error", "Boom.");
  await d.open();
  assert.ok(d.root().textContent.includes("Boom."));
  assert.ok(d.press(d.root(), "Try again"));
  d.s.listErr = null;
  await d.click(d.press(d.root(), "Try again"));
  assert.ok(d.root().textContent.includes("Ana Reyes"));
  d.window.NOContacts.hide();
  assert.equal(d.root().children.length, 0);
});

test("wiring: dashboard.js knows the view; the links sit right after Inbox, start hidden; the root, slot, live region, css and script exist", () => {
  const dash = read("dashboard.js");
  assert.ok(dash.includes('"/contacts/"') && dash.includes("NOContacts") && /"settings-notification", "contacts"[,\]]/.test(dash));
  const at = (needle) => HTML.indexOf(needle);
  assert.ok(at('data-route="contacts" data-contacts-nav hidden>') > at('data-route="inbox" data-inbox-nav hidden>'));
  const links = [...HTML.matchAll(/<a\b[^>]*data-contacts-nav[^>]*>/g)].map((m) => m[0]);
  assert.equal(links.length, 2, "the sidebar link and the More tile");
  for (const l of links) assert.ok(/\bhidden\b/.test(l) && /href="\/contacts\/"/.test(l), l);
  for (const id of ["view-contacts", "ct-root", "ct-dialog-slot", "ct-live"]) assert.ok(HTML.includes('id="' + id + '"'), id);
  assert.ok(at("contacts.js") > at("assets/js/dashboard.js"));
  assert.ok(HTML.includes("assets/css/contacts.css"));
});

test("safety and look: no innerHTML or markup writes; light-blue focus; phone rules; scoped to the view", () => {
  const src = read("contacts.js");
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(src));
  assert.ok(!/localStorage|sessionStorage/.test(src), "nothing is stored");
  assert.ok(CSS.includes("var(--link"));
  assert.ok(!/#d4af37|var\(--focus\)/i.test(CSS));
  assert.ok(/@media \(max-width: 720px\)/.test(CSS));
  assert.ok(/\.ct-app \{ display: block;/.test(CSS) && /data-pane="detail"\] \.ct-col-detail \{ display: flex/.test(CSS) && /\.ct-back \{ display: inline-flex/.test(CSS), "one column at a time on a phone, with back controls");
  assert.ok(!/overflow-x:\s*(scroll|auto)/.test(CSS));
  const rules = CSS.split("\n").filter((l) => /\{/.test(l) && !/^\s*(\/\*|@)/.test(l));
  for (const l of rules) assert.ok(/^\s*(body\.dash-app )?:is\(#view-contacts, #ct-dialog-slot\)|^@media[^{]*\{ :is\(#view-contacts, #ct-dialog-slot\)/.test(l), "scoped: " + l.slice(0, 60));
});

test("edit: First name is always required, even for a contact that had no name", async () => {
  const d = boot();
  d.s.detail = { ...ROWS[1], mobile: "09180000000" };
  await d.open();
  await d.click(openBtn(d, "No name"));
  await d.click(d.press(d.$("ct-detail"), "Edit"));
  assert.ok(d.sheet().textContent.includes("First name *"));
  await d.click(d.press(d.sheet(), "Save contact"));
  assert.ok(d.sheet().textContent.includes("Enter a first name"));
  assert.ok(!d.calls.some((c) => c.method === "PATCH"), "no request is sent");
  d.box("first_name").value = " Pedro ";
  await d.click(d.press(d.sheet(), "Save contact"));
  assert.deepEqual(d.calls.find((c) => c.method === "PATCH").body, { first_name: "Pedro" });
});

test("edit: a 400 shows each field's message on that field", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("director", { member_id: "m1", username: "ana" }) };
  await d.open();
  await d.click(openBtn(d, "Ana Reyes"));
  await d.click(d.press(d.$("ct-detail"), "Edit"));
  const fields = { first_name: ["First bad."], last_name: ["Last bad."], mobile: ["Mobile bad."], username: ["Username taken."], main_group: ["Group bad."], groups: ["Groups bad."] };
  d.s.patch = err(400, "invalid_request", "Check it.", fields);
  d.box("first_name").value = "Anna";
  await d.click(d.press(d.sheet(), "Save contact"));
  const lines = d.sheet().all((n) => n.classList.contains("ce-error") && !n.hidden);
  assert.deepEqual(lines.map((n) => [n.id.replace(/^ce-\d+-(.*)-err$/, "$1"), n.textContent]).sort(), Object.entries(fields).map(([k, v]) => [k, v[0]]).sort());
  assert.ok(!d.sheet().textContent.includes("Check it."));
  assert.ok(d.press(d.sheet(), "Save contact"), "the sheet stays");
});

test("CSV file picker: the native input is hidden behind a dash secondary button label, with the light-blue focus", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "Upload CSV"));
  const file = d.$("ct-file");
  assert.ok(file.classList.contains("ct-sr"), "native control visually hidden");
  const lab = d.root().all((n) => n.tagName === "LABEL" && n.classList.contains("ct-filebtn"))[0];
  assert.equal(lab.textContent, "Choose file");
  assert.ok(lab.classList.contains("no-btn") && lab.classList.contains("no-btn-ghost"));
  assert.equal(lab.getAttribute("for"), "ct-file");
  assert.ok(d.root().textContent.includes("No file chosen"));
  const pick = d.root().all((n) => n.classList.contains("ct-filepick"))[0];
  assert.equal(pick.children[0], file, "the input is inside the picker, first");
  assert.equal(pick.children[1], lab, "and directly before its label");
  assert.ok(/\.ct-file:focus-visible \+ \.ct-filebtn \{[^}]*var\(--link/.test(CSS));
});

test("no page title block: no kicker, title or subtitle; the sr-only h1 stays; the tabs are the Settings menu in a host at the top; the saved count is a muted line in the list card", async () => {
  const d = boot();
  await d.open();
  const root = d.root();
  assert.ok(!root.all((n) => n.tagName === "H1" || n.classList.contains("dash-eyebrow") || n.classList.contains("ct-title") || n.classList.contains("ct-head")).length);
  assert.ok(HTML.includes('<h1 class="bl-sr" id="h-contacts"'));
  const host = root.children[0];
  assert.ok(host.classList.contains("ct-tabs-host"));
  const bar = host.children[0];
  assert.ok(bar.classList.contains("set-tabs") && bar.getAttribute("role") === "tablist");
  assert.deepEqual(bar.children.map((b) => b.textContent), ["Contacts", "Upload CSV"]);
  assert.deepEqual(bar.children.map((b) => b.classList.contains("is-on")), [true, false]);
  const saved = root.all((n) => n.classList.contains("ct-saved"))[0];
  assert.equal(saved.textContent, "3 of 20,000 contacts saved");
  await d.click(bar.children[1]);
  assert.deepEqual(d.root().children[0].children[0].children.map((b) => b.classList.contains("is-on")), [false, true]);
  assert.ok(/\.ct-tabs-host \{[^}]*margin-bottom: 16px/.test(CSS) && /min-width: 900px\) \{ :is\(#view-contacts, #ct-dialog-slot\) \.ct-tabs-host \{ padding-right: 164px; margin-bottom: 24px/.test(CSS));
});

test("no contact maximum: a status with max null shows \"N contacts saved\" with no \"of\"", async () => {
  const d = boot({ status: { contacts: true, count: 3, max: null } });
  await d.open();
  const saved = d.root().all((n) => n.classList.contains("ct-saved"))[0];
  assert.equal(saved.textContent, "3 contacts saved");
  assert.ok(!/ of /.test(saved.textContent));
});

test("INBOX-FIX-9 F8: the Upload CSV intro has no plain 'Download the sample file' sentence; the Download sample CSV link stays", async () => {
  const d = boot();
  await d.open();
  await d.click(d.press(d.root(), "Upload CSV"));
  const t = d.root().textContent;
  assert.ok(!/Download the sample file/.test(t) && !/Not sure how to fill/.test(t));
  assert.ok(t.includes("Up to 1 MB."));
  assert.equal(d.root().all((n) => n.tagName === "A" && n.textContent === "Download sample CSV").length, 1);
});

test("INBOX-FIX-9 F6: on a phone the groups pane is one continuous card (no tinted block) and changing pane puts the page at the top, so the tab row does not move", async () => {
  assert.match(CSS, /\.ct-col-groups \{ background: transparent; flex: 1 1 auto; \}/);
  const d = boot();
  const tops = [];
  d.window.scrollTo = (x, y) => tops.push([x, y]);
  await d.open();
  const app = byClass(d, "ct-app")[0];
  await d.click(byClass(d, "ct-back")[0]);
  assert.equal(app.getAttribute("data-pane"), "groups");
  assert.deepEqual(tops, [[0, 0]], "the page goes to the top when the pane changes");
  await d.click(byClass(d, "ct-side-btn")[0]);
  assert.equal(app.getAttribute("data-pane"), "list");
  assert.equal(tops.length, 2);
});

/* ---------- BUILT-IN GROUPS (z8uq9mn889, AUTO-GROUPS-BUILTIN) ---------- */

const BG = [
  { id: "b1", name: "Members", count: 7, builtin: true },
  { id: "b2", name: "Distributors", count: 3, builtin: true },
  { id: "b3", name: "Executive Directors", count: 2, builtin: true },
  { id: "b4", name: "Diamond EDs", count: 1, builtin: true },
  { id: "g1", name: "Regulars", count: 2, builtin: false },
  { id: "g2", name: "VIP", count: 0, builtin: false },
];
const BROWS = [row("c1", "Ana", "Reyes", "0917 *** 1234", [{ id: "g1", name: "Regulars" }, { id: "b2", name: "Distributors" }])];
const sideLis = (d) => d.$("ct-side").all((n) => n.tagName === "LI");
const sideKind = (li) => (li.classList.contains("ct-side-label") ? "#" + li.textContent : li.all((n) => n.classList.contains("ct-side-name"))[0].textContent);
const noDots = (d) => assert.ok(!d.buttons(d.root()).some((b) => b.textContent === "\u2026" || /^Options for/.test(b.getAttribute("aria-label") || "")), "no ... button on any group row");

test("builtin groups: switch off (no builtin key) is as before: no labels, no divider, no menu, no note", async () => {
  const d = boot();
  await d.open();
  noDots(d);
  assert.equal(d.$("ct-side").all((n) => n.classList.contains("ct-side-divider") || n.classList.contains("ct-side-label")).length, 0);
  assert.ok(!/Membership Type|My Groups/.test(d.root().textContent));
  assert.ok(!d.root().textContent.includes("Auto-fill"));
  await d.click(sideBtn(d, "Regulars"));
  assert.ok(!d.$("ct-plus").hidden);
  assert.ok(d.press(d.$("ct-side-foot"), "Rename") && d.press(d.$("ct-side-foot"), "Delete"));
});

test("builtin groups: All Contacts, Membership Type, the four in funnel order, My Groups, then the owner's own; the divider is gone", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  await d.open();
  assert.deepEqual(sideLis(d).map(sideKind), ["All Contacts", "#Membership Type", "Members", "Distributors", "Executive Directors", "Diamond EDs", "#My Groups", "Regulars", "VIP"]);
  assert.equal(d.$("ct-side").all((n) => n.classList.contains("ct-side-divider") || n.getAttribute("role") === "separator").length, 0);
  const foot = d.$("ct-side-foot").children[0];
  assert.equal(foot.textContent, "New group");
});

test("section labels: plain text, not a button or link, not tabbable, not hidden from screen readers", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  await d.open();
  const labels = d.$("ct-side").all((n) => n.classList.contains("ct-side-label"));
  assert.deepEqual(labels.map((n) => n.textContent), ["Membership Type", "My Groups"]);
  for (const n of labels) {
    assert.ok(!["BUTTON", "A", "INPUT"].includes(n.tagName) && n.getAttribute("tabindex") === null);
    assert.equal(n.getAttribute("role"), "presentation");
    assert.notEqual(n.getAttribute("aria-hidden"), "true");
    assert.equal(n.all((x) => ["BUTTON", "A"].includes(x.tagName)).length, 0);
  }
  const rule = CSS.split("\n").find((l) => /\.ct-side-label \{/.test(l));
  assert.ok(/font-size: 12px/.test(rule) && /font-weight: 600/.test(rule) && /color: var\(--meta\)/.test(rule), "small, semi-bold, muted");
});

test("builtin groups: the API order is kept but built-ins are always put first", async () => {
  const mixed = [BG[4], BG[1], BG[0], BG[5], BG[2], BG[3]];
  const d = boot({ groups: mixed, rows: BROWS });
  await d.open();
  assert.deepEqual(sideLis(d).map(sideKind), ["All Contacts", "#Membership Type", "Distributors", "Members", "Executive Directors", "Diamond EDs", "#My Groups", "Regulars", "VIP"]);
});

test("builtin groups: only built-ins and no owner groups still shows My Groups, with New group under it", async () => {
  const d = boot({ groups: BG.slice(0, 4), rows: BROWS });
  await d.open();
  assert.deepEqual(sideLis(d).map(sideKind), ["All Contacts", "#Membership Type", "Members", "Distributors", "Executive Directors", "Diamond EDs", "#My Groups"]);
  assert.ok(d.press(d.$("ct-side-foot"), "New group"));
});

test("builtin groups: a built-in shows name and count only; no group row has a ... menu", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  await d.open();
  noDots(d);
  for (const name of ["Members", "Distributors", "Executive Directors", "Diamond EDs"]) {
    const b = sideBtn(d, name);
    assert.deepEqual(b.children.map((x) => x.classList.contains("ct-side-name") || x.classList.contains("ct-side-count")), [true, true]);
  }
  assert.equal(byClass(d, "chip").length, 0);
  assert.deepEqual(sideBtn(d, "Members").children.map((x) => x.textContent), ["Members", "7"]);
  assert.equal(d.$("ct-side").all((n) => n.tagName === "BUTTON").length, 7, "All Contacts, four built-ins, two own groups: nothing else is a button");
});

test("own groups: Rename and Delete sit under New group, act on the selected own group, and are hidden for All Contacts and built-ins", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  await d.open();
  const here = () => [!!d.press(d.$("ct-side-foot"), "Rename"), !!d.press(d.$("ct-side-foot"), "Delete")];
  assert.deepEqual(here(), [false, false], "All Contacts");
  for (const name of ["Members", "Distributors", "Executive Directors", "Diamond EDs"]) { await d.click(sideBtn(d, name)); assert.deepEqual(here(), [false, false], name); }
  await d.click(sideBtn(d, "Regulars"));
  assert.deepEqual(here(), [true, true]);
  assert.equal(d.press(d.$("ct-side-foot"), "Rename").getAttribute("aria-label"), "Rename Regulars");
  await d.click(d.press(d.$("ct-side-foot"), "Rename"));
  assert.ok(d.slot().textContent.includes("Rename"));
  await d.click(d.press(d.slot(), "Cancel"));
  await d.click(d.press(d.$("ct-side-foot"), "Delete"));
  assert.ok(d.slot().textContent.includes("Regulars"));
  await d.click(d.press(d.slot(), "Cancel"));
  await d.click(sideBtn(d, "All Contacts"));
  assert.deepEqual(here(), [false, false]);
});

test("builtin groups: no Auto-fill text anywhere in the rendered page, even on a built-in's page and the edit sheet", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567" };
  await d.open();
  await d.click(sideBtn(d, "Members"));
  assert.ok(!/auto-?fill|turn off/i.test(d.root().textContent));
  await d.click(openBtn(d, "Ana Reyes"));
  await d.click(d.press(d.$("ct-detail"), "Edit"));
  assert.ok(!/auto/i.test(d.sheet().textContent));
  assert.ok(!/auto-?fill/i.test(read("contacts.js").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")), "no Auto-fill string left in the script");
});

test("builtin groups: a built-in's page has no heading and no note, no add button, no Rename or Delete", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  await d.open();
  const plus = d.$("ct-plus");
  await d.click(sideBtn(d, "Regulars"));
  assert.ok(!plus.hidden, "an owner group is as before");
  assert.ok(d.press(d.$("ct-side-foot"), "Rename") && d.press(d.$("ct-side-foot"), "Delete"));
  await d.click(sideBtn(d, "Distributors"));
  assert.equal(d.$("ct-gbar"), null);
  assert.ok(!/Fills itself/.test(d.root().textContent) && !d.root().all((n) => /^H[1-6]$/.test(n.tagName) && n.textContent === "Distributors").length, "no group heading or note");
  assert.ok(plus.hidden, "Add is hidden");
  assert.ok(!d.press(d.$("ct-side-foot"), "Rename") && !d.press(d.$("ct-side-foot"), "Delete"));
  assert.ok(!d.calls.some((c) => c.method === "DELETE" || c.method === "PATCH"));
  await d.click(sideBtn(d, "All Contacts"));
  assert.ok(!plus.hidden);
});

test("builtin groups: no hand-add or upload into a built-in group", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  await d.open();
  await d.click(d.$("ct-plus"));
  assert.deepEqual(d.$("ct-agroup").children.map((o) => o.textContent), ["No group", "Regulars", "VIP"]);
  await d.click(d.press(d.slot(), "Cancel"));
  await d.click(d.root().all((n) => n.getAttribute("data-tab") === "upload")[0]);
  assert.deepEqual(d.$("ct-ugroup").children.map((o) => o.textContent), ["No group", "Regulars", "VIP"]);
});

test("builtin groups: the edit sheet never offers or lists a built-in, and keeps its membership in the save", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567" };
  await editOf(d);
  assert.deepEqual(d.options("groups"), ["VIP"]);
  assert.deepEqual(d.sheet().all((n) => n.classList.contains("ce-chip")).map((n) => n.textContent), ["Regulars\u00d7"]);
  await d.click(d.sheet().all((n) => n.getAttribute("aria-label") === "Remove Regulars")[0]);
  await d.click(d.press(d.sheet(), "Save contact"));
  assert.deepEqual(d.calls.find((c) => c.method === "PATCH" && c.path === BASE + "c1/").body, { groups: ["b2"] }, "the built-in group stays in the list sent");
});

test("builtin groups: an auto_group 400 shows the API's message on edit, add and delete of a contact", async () => {
  const msg = "Distributors fills itself from your Santé members. You can't add or remove people here.";
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567" };
  d.s.patch = err(400, "auto_group", msg);
  d.s.post = d.s.patch; d.s.del = { status: 400, body: { error: "auto_group", message: "This person is one of your Santé members, so the contact can't be deleted here." } };
  await d.open();
  await d.click(openBtn(d, "Ana Reyes"));
  await d.click(d.press(d.$("ct-detail"), "Edit"));
  d.box("last_name").value = "Santos";
  await d.click(d.press(d.sheet(), "Save contact"));
  assert.ok(d.sheet().textContent.includes(msg));
  await d.click(d.press(d.sheet(), "Cancel"));
  await d.click(d.buttons(d.$("ct-detail")).find((b) => b.getAttribute("aria-label") === "Delete Ana Reyes"));
  await d.click(d.press(d.slot(), "Delete contact"));
  assert.ok(d.slot().textContent.includes("can't be deleted here"));
  await d.click(d.press(d.slot(), "Cancel"));
  await d.click(d.$("ct-plus"));
  d.$("ct-first").value = "Lito"; d.$("ct-mobile").value = "0917 111 2222";
  await d.click(d.press(d.slot(), "Add contact"));
  assert.ok(d.slot().textContent.includes(msg));
});

test("builtin groups: pure helpers, the phone layout (44px taps, no sideways scroll) and the look rules", () => {
  const U = boot().window.NOContacts.util;
  assert.equal(U.builtin({ builtin: true }), true);
  assert.equal(U.builtin({ builtin: false }), false);
  assert.equal(U.builtin({}), false);
  assert.equal(U.builtinKnown([{ id: 1 }]), false);
  assert.equal(U.builtinKnown([{ id: 1, builtin: false }]), true);
  assert.deepEqual(J(U.ordered([{ id: "a" }, { id: "b", builtin: true }, { id: "c", builtin: true }]).map((g) => g.id)), ["b", "c", "a"]);
  assert.equal(U.autoCode({ data: { error: "auto_group" } }), "auto_group");
  assert.equal(U.autoCode({ data: { code: "auto_group" } }), "auto_group");
  assert.ok(/max-width: 899\.98px\) \{[^}]*\.ct-side-btn \{ min-height: 44px; \}/.test(CSS), "phone: group rows are 44px taps");
  assert.ok(!/ct-more|ct-menu|ct-side-divider|ct-gbar/.test(CSS) && !/openMenu|ct-more|ct-side-divider/.test(read("contacts.js")));
  assert.ok(!/ct-auto|ct-side-main/.test(CSS) && !/ct-auto|Auto-fill/.test(read("contacts.js")));
  assert.ok(!/\.ct-overlay\.ct-sheet \{[^}]*place-items: end/.test(CSS) && !/\.ct-overlay\.ct-sheet \.ct-dialog \{[^}]*border-radius: 16px 16px 0 0/.test(CSS), 'MODAL-VERTICAL-CENTER: no bottom sheet at phone width');
  assert.ok(!/#d4af37|var\(--focus\)/i.test(CSS) && !/overflow-x:\s*(scroll|auto)/.test(CSS));
  const rules = CSS.split("\n").filter((l) => /\{/.test(l) && !/^\s*(\/\*|@)/.test(l));
  for (const l of rules) assert.ok(/^\s*(body\.dash-app )?:is\(#view-contacts, #ct-dialog-slot\)|^@media[^{]*\{ :is\(#view-contacts, #ct-dialog-slot\)/.test(l), l.slice(0, 80));
});

/* ---- Legacy Distributor tab (z8uq9mn889) ---- */
const legacyMod = (ok = true) => { const m = { mounts: [], unmounts: 0, ctx: null, mount(el, ctx) { m.mounts.push(el); m.ctx = ctx; el.appendChild(el.ownerDocument ? el.ownerDocument.createElement("p") : { }); }, unmount() { m.unmounts++; }, available: (ctx) => { m.availCtx = ctx; return Promise.resolve(ok); } }; return m; };
const tabNames = (d) => d.root().children[0].children[0].children.map((b) => b.textContent);

test("tabs: Contacts, Legacy Subscribers, Upload CSV in that order when the module says it is available", async () => {
  const mod = legacyMod(true);
  const d = boot({ legacy: mod });
  await d.open();
  assert.deepEqual(tabNames(d), ["Contacts", "Legacy Subscribers", "Upload CSV"]);
  assert.equal(mod.availCtx.site, SITE);
  assert.ok(mod.availCtx.D);
});

test("tabs: no Legacy Subscribers tab when the module is absent or not available, and ?tab=legacy falls back to the list", async () => {
  for (const legacy of [null, legacyMod(false), { mount() {}, unmount() {} }, { available() { throw new Error("x"); }, mount() {} }, { available: () => Promise.reject(new Error("x")), mount() {} }]) {
    const d = boot({ legacy, search: "?tab=legacy" });
    await d.open();
    assert.deepEqual(tabNames(d), ["Contacts", "Upload CSV"]);
    assert.deepEqual(d.root().children[0].children[0].children.map((b) => b.classList.contains("is-on")), [true, false]);
  }
});

test("tabs: ?tab=legacy opens that tab and mounts the module with the site; ?tab=upload opens Upload CSV", async () => {
  const mod = legacyMod(true);
  const d = boot({ legacy: mod, search: "?tab=legacy" });
  await d.open();
  assert.equal(mod.mounts.length, 1);
  assert.equal(mod.mounts[0], d.$("ct-panel"));
  assert.equal(mod.ctx.site, SITE);
  assert.deepEqual(d.root().children[0].children[0].children.map((b) => b.classList.contains("is-on")), [false, true, false]);
  const up = boot({ search: "?tab=upload" });
  await up.open();
  assert.deepEqual(up.root().children[0].children[0].children.map((b) => b.classList.contains("is-on")), [false, true]);
});

test("tabs: switching keeps ?tab= in the URL (none for the list), and leaving the legacy tab or the page unmounts it", async () => {
  const mod = legacyMod(true);
  const d = boot({ legacy: mod });
  await d.open();
  const tabs = () => d.root().children[0].children[0].children;
  await d.click(tabs()[1]);
  assert.equal(mod.mounts.length, 1);
  assert.equal(d.urls.at(-1), "/contacts/?tab=legacy");
  await d.click(tabs()[2]);
  assert.equal(mod.unmounts, 1);
  assert.equal(d.urls.at(-1), "/contacts/?tab=upload");
  await d.click(tabs()[0]);
  assert.equal(d.urls.at(-1), "/contacts/");
  await d.click(tabs()[1]);
  d.window.NOContacts.hide();
  assert.equal(mod.unmounts, 2);
});

/* ---- Main group on the contact (MAIN-GROUP-IN-EDIT, z8uq9mn888) ---- */
const MG_GROUPS = [
  ["Members", [["member", "Member"]]],
  ["Distributors", [["distributor", "Distributor"], ["director", "Director"], ["senior_director", "Senior Director"]]],
  ["Executive Directors", [["executive_director", "Executive Director"], ["gold_ed", "Gold ED"], ["platinum_ed", "Platinum ED"]]],
  ["Diamond EDs", [["diamond_ed", "Diamond ED"]]],
];
const KINDS = [{ code: "affiliate", label: "Affiliate" }, { code: "member", label: "Member" }, { code: "distributor", label: "Distributor" }];
const labelOf = (code) => MG_GROUPS.flatMap(([g, o]) => o.map(([c, l]) => [c, l, g])).find((x) => x[0] === code);
const mainBlock = (choice, extra = {}) => {
  const [, label, group] = labelOf(choice), kind = choice === "member" ? "member" : "distributor";
  return { editable: true, choice, choice_label: label, group, kind, kind_label: KINDS.find((k) => k.code === kind).label, kinds: KINDS,
    choices: MG_GROUPS.map(([g, o]) => ({ group: g, options: o.map(([code, l]) => ({ code, label: l })) })), ...extra };
};
const editOf = async (d) => { await d.open(); await d.click(openBtn(d, "Ana Reyes")); await d.click(d.press(d.$("ct-detail"), "Edit")); return d.$("ct-detail"); };

test("main group: the detail shows a plain read-only line, no Santé rank and no Change control; a plain contact shows nothing", async () => {
  const d = boot();
  d.s.detail = { ...ROWS[0], mobile: "09171234567", main_group: mainBlock("director") };
  await d.open();
  await d.click(openBtn(d, "Ana Reyes"));
  const det = d.$("ct-detail");
  assert.ok(det.textContent.includes("Main group") && det.textContent.includes("Distributors \u00b7 Director"));
  assert.ok(!det.textContent.includes("Santé rank") && !d.press(det, "Change"));
  assert.ok(!d.calls.some((c) => c.path.endsWith("/rank/")));
  const m = boot();
  m.s.detail = { ...ROWS[0], mobile: "09171234567", main_group: mainBlock("member") };
  await m.open(); await m.click(openBtn(m, "Ana Reyes"));
  assert.ok(m.$("ct-detail").textContent.includes("Main group") && m.$("ct-detail").textContent.includes("Members") && !m.$("ct-detail").textContent.includes("\u00b7"));
  const none = boot();
  none.s.detail = { ...ROWS[0], mobile: "09171234567", main_group: null };
  await none.open(); await none.click(openBtn(none, "Ana Reyes"));
  assert.ok(!none.$("ct-detail").textContent.includes("Main group"));
});

test("main group: the dropdown offers Affiliate, Member and Distributor only; a stored rank reads as Distributor", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("gold_ed") };
  await editOf(d);
  assert.equal(d.box("main_group").value, "Distributor");
  assert.deepEqual(d.options("main_group"), ["Affiliate", "Member", "Distributor"]);
  assert.equal(d.box("rank"), null, "no rank control outside the owner's Sant\u00e9 page");
  assert.equal(d.box("sponsor_username"), null);
});

test("main group: the pick is saved by the one Save in the same PATCH; an unchanged sheet sends nothing", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("director") };
  await editOf(d);
  d.box("last_name").value = "Santos";
  await d.pick("main_group", "Affiliate");
  await d.click(d.press(d.sheet(), "Save contact"));
  const patches = d.calls.filter((c) => c.method === "PATCH");
  assert.equal(patches.length, 1);
  assert.deepEqual(patches[0].body, { last_name: "Santos", main_group: "affiliate" });
  const same = boot({ groups: BG, rows: BROWS });
  same.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("director") };
  await editOf(same);
  await same.click(same.press(same.sheet(), "Save contact"));
  assert.equal(same.calls.filter((c) => c.method === "PATCH").length, 0);
  assert.equal(same.sheet(), null);
});

test("main group: changing own groups never touches the main group, and the built-in membership is kept", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("director") };
  await editOf(d);
  await d.pick("groups", "VIP");
  await d.click(d.sheet().all((n) => n.getAttribute("aria-label") === "Remove Regulars")[0]);
  await d.click(d.press(d.sheet(), "Save contact"));
  const body = d.calls.find((c) => c.method === "PATCH").body;
  assert.ok(!("main_group" in body), "no main_group in the body");
  assert.deepEqual(body.groups.slice().sort(), ["b2", "g2"]);
});

test("username: saved by the one Save, with no button of its own", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("director", { member_id: "m1", username: "ana" }) };
  await editOf(d);
  assert.deepEqual(d.buttons(d.sheet()).map((b) => b.textContent).filter((t) => /^Save/.test(t)), ["Save contact"]);
  d.box("username").value = "ana2";
  await d.click(d.press(d.sheet(), "Save contact"));
  assert.deepEqual(d.calls.find((c) => c.method === "PATCH").body, { username: "ana2" });
});

test("main group: an unclaimed Legacy row (pending_claim) is labelled Main group (Legacy list) with the note and stays editable; false or absent is unchanged", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("director", { pending_claim: true, note: "Applies when they claim from the Legacy list" }) };
  await editOf(d);
  assert.ok(d.box("main_group") !== null, "dropdown stays");
  assert.ok(d.sheet().textContent.includes("Main group (Legacy list)"));
  assert.ok(d.sheet().textContent.includes("Applies when they claim from the Legacy list"));
  for (const extra of [{ pending_claim: false }, {}]) {
    const c = boot({ groups: BG, rows: BROWS });
    c.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("director", extra) };
    await editOf(c);
    assert.ok(c.sheet().textContent.includes("Main group") && !c.sheet().textContent.includes("Legacy list"));
  }
});

test("main group: a pack-only member shows a plain locked chip and a small note, no dropdown; no block shows nothing", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: { editable: false, choice: "member", choice_label: "Member", group: "Members", kind: "member", kind_label: "Member", kinds: KINDS, note: "Becomes a distributor by claiming from the Legacy list" } };
  await editOf(d);
  assert.equal(d.box("main_group"), null);
  assert.equal(d.sheet().all((n) => n.getAttribute("data-locked") === "main")[0].textContent, "Member");
  assert.ok(d.sheet().textContent.includes("Becomes a distributor by claiming from the Legacy list"));
  await d.click(d.press(d.sheet(), "Save contact"));
  assert.equal(d.calls.filter((c) => c.method === "PATCH").length, 0);
  const n = boot({ groups: BG, rows: BROWS });
  n.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: null };
  await editOf(n);
  assert.ok(!n.sheet().textContent.includes("Main group") && n.box("main_group") === null && n.box("username") === null);
});

test("main group: an API error with no field shows its message and keeps the sheet", async () => {
  const d = boot({ groups: BG, rows: BROWS });
  d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group: mainBlock("director") };
  d.s.patch = err(500, "server_error", "Something went wrong.");
  await editOf(d);
  d.box("last_name").value = "Santos";
  await d.click(d.press(d.sheet(), "Save contact"));
  assert.ok(d.sheet().textContent.includes("Something went wrong."));
  assert.ok(d.press(d.sheet(), "Save contact"));
});

test("main group: the helper line and the phone rules (44px combo, headings muted, no sideways scroll)", () => {
  const U = boot().window.NOContacts.util;
  assert.equal(U.mainLine({ group: "Members", choice_label: "Member" }), "Members");
  assert.equal(U.mainLine({ group: "Distributors", choice_label: "Distributor" }), "Distributors \u00b7 Distributor");
  assert.equal(U.mainLine({ group: "Diamond EDs", choice_label: "Diamond ED" }), "Diamond EDs");
  assert.ok(/\.ct-combo-head \{[^}]*var\(--meta\)/.test(CSS) && /\.ct-combo-box \{[^}]*min-height: 44px/.test(CSS));
  assert.ok(/\.ct-main-line \{[^}]*overflow-wrap: anywhere/.test(CSS));
});

test("delete: no Delete button where the server says can_delete false; a 403 says the server's message (PROSPECT-CONTACT-OWNER-AND-DELETE)", async () => {
  const del = (d) => d.buttons(d.$("ct-detail")).find((b) => b.getAttribute("aria-label") === "Delete Ana Reyes");
  const no = boot({ groups: BG, rows: [{ ...BROWS[0], can_delete: false }] });
  await no.open();
  await no.click(openBtn(no, "Ana Reyes"));
  assert.ok(!del(no));
  const d = boot({ groups: BG, rows: [{ ...BROWS[0], can_delete: true }] });
  d.s.del = { status: 403, body: { error: "forbidden", message: "Only Prospect contacts can be deleted." } };
  await d.open();
  const toasts = [];
  d.window.NODash.toast = (title, sub, kind) => toasts.push([title, kind]);
  await d.click(openBtn(d, "Ana Reyes"));
  await d.click(del(d));
  await d.click(d.press(d.slot(), "Delete contact"));
  assert.deepEqual(toasts, [["Only Prospect contacts can be deleted.", "error"]]);
});

test("add a contact: the mobile box has the country picker; PH goes as 09..., another country as +CC (CONTACT-UPDATE-FIXES-2)", async () => {
  const d = boot();
  await d.open();
  await d.click(d.root().all((n) => n.classList.contains("ct-plus"))[0]);
  const dlg = d.slot(), country = d.$("ct-country");
  assert.equal(country.value, "PH +63");
  country.parentNode.fire("click");
  country.parentNode.parentNode.all((n) => n.classList.contains("ce-opt") && n.textContent === "Singapore (+65)")[0].fire("click");
  assert.equal(country.value, "SG +65");
  d.$("ct-first").value = "Lito"; d.input(d.$("ct-mobile"), "9123");
  await d.click(d.press(dlg, "Add contact"));
  assert.ok(dlg.textContent.includes("Enter a complete mobile number."));
  d.input(d.$("ct-mobile"), "9123 4567");
  await d.click(d.press(dlg, "Add contact"));
  assert.equal(d.calls.find((c) => c.method === "POST" && c.path === BASE).body.mobile, "+6591234567");
});

test("the country search stays open when its own input or its list scrolls, and closes when the sheet or the page scrolls (PICKER-SEARCH-FIX, z8uq9n2dy1)", async () => {
  const d = boot();
  await d.open();
  await d.click(d.root().all((n) => n.classList.contains("ct-plus"))[0]);
  const country = d.$("ct-country"), box = country.parentNode, wrap = box.parentNode, list = d.$("ct-country-list");
  /* the stand-in nodes have no contains() of their own */
  const contains = function (n) { for (; n; n = n.parentNode) if (n === this) return true; return false; };
  wrap.contains = contains; list.contains = contains;
  box.fire("click");
  assert.equal(list.hidden, false);
  country.doc.fire("scroll", { target: country });
  assert.equal(list.hidden, false, "a long name scrolls the narrow input sideways");
  country.doc.fire("scroll", { target: list });
  assert.equal(list.hidden, false, "the list scrolls");
  country.doc.fire("scroll", { target: d.slot() });
  assert.equal(list.hidden, true, "the sheet scrolls");
  box.fire("click");
  country.doc.fire("scroll", { target: country.doc });
  assert.equal(list.hidden, true, "the page scrolls");
});

const BODY_OFF = "They can no longer sign in to the dashboard. Their referral link keeps crediting them. You can reactivate them anytime.";
const lab = (d, label) => d.buttons(d.$("ct-detail")).find((b) => b.getAttribute("aria-label") === label);

test("Set inactive: a person with a person_id gets it in place of Delete; the app's dialog, then POST members/{id}/inactive/ and a toast (OWNER-REMOVE-ANSWERS)", async () => {
  const d = boot({ groups: BG, rows: [{ ...BROWS[0], can_delete: true, person_id: "mem_1", is_inactive: false, can_deactivate: true }] });
  await d.open();
  const toasts = [];
  d.window.NODash.toast = (title, sub, kind) => toasts.push([title, kind]);
  await d.click(openBtn(d, "Ana Reyes"));
  assert.ok(!lab(d, "Delete Ana Reyes") && !lab(d, "Reactivate Ana Reyes"));
  await d.click(lab(d, "Set Ana Reyes as inactive"));
  assert.ok(d.slot().textContent.includes("Set Ana Reyes as inactive?") && d.slot().textContent.includes(BODY_OFF));
  assert.ok(d.press(d.slot(), "Cancel"));
  await d.click(d.press(d.slot(), "Set inactive"));
  assert.deepEqual(d.calls.filter((c) => c.method === "POST").map((c) => [c.path, c.body]), [[`/sites/${SITE}/members/mem_1/inactive/`, {}]]);
  assert.deepEqual(toasts, [["Ana Reyes is now inactive.", undefined]]);
  assert.ok(d.calls.filter((c) => c.method === "GET" && c.path === BASE).length >= 2, "the list is read again");
});

test("Reactivate: an inactive person has a chip on the row and Reactivate; an error toasts the server's message", async () => {
  const d = boot({ groups: BG, rows: [{ ...BROWS[0], can_delete: false, person_id: "mem_1", is_inactive: true, can_deactivate: true }] });
  await d.open();
  const toasts = [];
  d.window.NODash.toast = (title, sub, kind) => toasts.push([title, kind]);
  assert.ok(openBtn(d, "Ana Reyes").all((n) => n.textContent === "Inactive").length, "chip on the row");
  await d.click(openBtn(d, "Ana Reyes"));
  assert.ok(!lab(d, "Set Ana Reyes as inactive") && !lab(d, "Delete Ana Reyes"));
  await d.click(lab(d, "Reactivate Ana Reyes"));
  assert.ok(d.slot().textContent.includes("Reactivate Ana Reyes?"));
  await d.click(d.press(d.slot(), "Reactivate"));
  assert.equal(d.calls.find((c) => c.method === "POST").path, `/sites/${SITE}/members/mem_1/reactivate/`);
  assert.deepEqual(toasts, [["Ana Reyes was reactivated.", undefined]]);
});

test("Set inactive fails: the server's message is toasted; without a person_id there is no action", async () => {
  const d = boot({ groups: BG, rows: [{ ...BROWS[0], person_id: "mem_1", is_inactive: false, can_deactivate: true }] });
  d.s.post = { status: 404, body: { error: { code: "not_found", message: "That person was not found." } } };
  await d.open();
  const toasts = [];
  d.window.NODash.toast = (title, sub, kind) => toasts.push([title, kind]);
  await d.click(openBtn(d, "Ana Reyes"));
  await d.click(lab(d, "Set Ana Reyes as inactive"));
  await d.click(d.press(d.slot(), "Set inactive"));
  assert.deepEqual(toasts, [["That person was not found.", "error"]]);
});

test("no person_id: Delete as before, no inactive actions", async () => {
  const d = boot({ groups: BG, rows: [{ ...BROWS[0], can_delete: true, person_id: null, is_inactive: false }] });
  await d.open();
  await d.click(openBtn(d, "Ana Reyes"));
  assert.ok(lab(d, "Delete Ana Reyes") && !lab(d, "Set Ana Reyes as inactive"));
});

test("Set inactive only where can_deactivate is true: a person_id without it keeps Delete (z8uq9mtbwh)", async () => {
  for (const can_deactivate of [false, undefined]) {
    const d = boot({ groups: BG, rows: [{ ...BROWS[0], can_delete: true, person_id: "mem_1", is_inactive: false, can_deactivate }] });
    await d.open();
    await d.click(openBtn(d, "Ana Reyes"));
    assert.ok(lab(d, "Delete Ana Reyes") && !lab(d, "Set Ana Reyes as inactive"));
  }
});

test("Main group is the row's main_group_label pill, with a rank still after it; without the label, the main-group line as before (z8uq9mtbwh)", async () => {
  const shown = async (label, main_group) => {
    const d = boot({ groups: BG, rows: [{ ...BROWS[0], ...(label ? { main_group_label: label } : {}) }] });
    d.s.detail = { ...BROWS[0], mobile: "09171234567", main_group };
    await d.open(); await d.click(openBtn(d, "Ana Reyes"));
    const box = d.$("ct-d-main");
    return { text: box.hidden ? "" : box.textContent, pills: box.all((n) => n.classList.contains("chip")).map((n) => n.textContent) };
  };
  assert.deepEqual(await shown("Distributor", null), { text: "Main groupDistributor", pills: ["Distributor"] });
  assert.deepEqual(await shown("Distributor", mainBlock("director")), { text: "Main groupDistributor \u00b7 Director", pills: ["Distributor"] });
  assert.deepEqual(await shown("Member", mainBlock("member")), { text: "Main groupMember", pills: ["Member"] });
  assert.deepEqual(await shown("", mainBlock("director")), { text: "Main groupDistributors \u00b7 Director", pills: [] });
});
