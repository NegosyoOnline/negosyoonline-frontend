/* The Santé Distributors page (ClickUp z8uq9mn1t8, distributors.js: /distributors/). Driven like journey.test.mjs: the real scripts run in a vm with the stand-in
   document from dom.mjs and a recorded fetch that plays GET /sites/{id}/members/distributors/. Fake data only. */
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
const CSS = fs.readFileSync(path.join(JS, "..", "css", "distributors.css"), "utf8");
const A = "site_aaaaaaaaaaaaaaaaaaaa";
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };

const body = (over = {}) => ({
  counts: { invited: 4, claimed: 2, unclaimed: 2 },
  distributors: [
    { username: "ana01", name: "Ana Reyes", mobile_masked: "+63917***0009", membership_type: "distributor", claimed_at: "2026-11-30T03:00:00Z", member_id: "mem_1" },
    { username: "ben02", name: "", mobile_masked: "+63917***0010", membership_type: "member", claimed_at: "2026-11-29T03:00:00Z", member_id: "mem_2" },
    { username: "cora03", name: "Cora Cruz", mobile_masked: "+63917***0011", membership_type: "distributor", claimed_at: null, member_id: null },
    { username: "dino04", name: "Dino Dee", mobile_masked: "+63917***0012", membership_type: "distributor", claimed_at: null, member_id: null },
  ],
  page: 1, has_more: false, ...over,
});

function boot({ list = () => ({ status: 200, body: body() }), siteId = A } = {}) {
  const doc = makeDocument(), calls = [];
  const page = doc.body.appendChild(doc.createElement("div"));
  for (const id of ["ds-root", "ds-live"]) { const n = doc.createElement("div"); n.setAttribute("id", id); page.appendChild(n); }
  const nav = [0, 1, 2].map(() => { const a = doc.createElement("a"); a.setAttribute("data-distributors-nav", ""); a.hidden = true; page.appendChild(a); return a; });
  doc.querySelectorAll = (sel) => (sel === "[data-distributors-nav]" ? nav : []);
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", "");
    calls.push({ p, method: (opts && opts.method) || "GET" });
    let a = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (p === "/sites/") a = { status: 200, body: { items: [{ id: siteId, template: "sante", display_name: "Sante Shop" }], next_cursor: null } };
    else if (p.startsWith(`/sites/${A}/members/distributors/`)) a = list(p);
    return Promise.resolve({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener() {}, removeEventListener() {}, innerHeight: 800 };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/distributors/", replace() {}, assign() {} }, history: {}, console, URLSearchParams,
    Promise, setTimeout, clearTimeout, Intl, Date, localStorage: storage, sessionStorage: storage, requestAnimationFrame() {}, fetch });
  vm.runInContext(read("app.js"), context, { filename: "app.js" });
  vm.runInContext(read("distributors.js"), context, { filename: "distributors.js" });
  const $ = (id) => doc.getElementById(id);
  const gets = () => calls.map((c) => c.p).filter((p) => p.includes("/members/distributors/"));
  return { doc, calls, gets, nav, window, $, root: () => $("ds-root"), text: () => $("ds-root").textContent, async open() { window.NODistributors.show(); await settle(); } };
}
const buttons = (n) => n.all((x) => x.tagName === "BUTTON");

test("index.html: the view, root, script and stylesheet are in the page; the sidebar link and the More tile start hidden and are named Distributors", () => {
  for (const id of ["view-distributors", "h-distributors", "ds-root", "ds-live"]) assert.ok(HTML.includes(`id="${id}"`), id);
  assert.ok(HTML.includes("/assets/js/distributors.js?v=") && HTML.includes("/assets/css/distributors.css?v="));
  const links = [...HTML.matchAll(/<a\b[^>]*href="\/distributors\/"[^>]*>[^<]*(?:<svg[\s\S]*?<\/svg>)?([^<]*)<\/a>/g)];
  assert.equal(links.length, 2, "sidebar and More sheet");
  for (const l of links) { assert.ok(/data-distributors-nav/.test(l[0]) && /\bhidden\b/.test(l[0]), l[0]); assert.equal(l[1], "Distributors"); }
  assert.ok(HTML.indexOf('href="/distributors/"') > HTML.indexOf('href="/prospect-list/"'), "after the Prospect List");
});

test("dashboard.js: the route, its title, the enter and leave hooks and the probe", () => {
  const dash = read("dashboard.js");
  assert.match(dash, /"\/distributors\/": \{ view: "distributors", title: "Distributors \| NegosyoOnline"/);
  assert.match(dash, /"journey", "distributors"/);
  assert.match(dash, /DS\.show\(\)/);
  assert.match(dash, /DS\.hide\(\)/);
  assert.match(dash, /window\.NODistributors\.probe\(\)/);
});

test("the page is read-only: it only ever issues GETs, to this site's distributors route", async () => {
  const d = boot(); await d.open();
  assert.ok(d.calls.every((c) => c.method === "GET"));
  assert.deepEqual(d.gets(), [`/sites/${A}/members/distributors/?state=all&page=1`]);
  assert.equal(d.root().all((n) => n.tagName === "SELECT" || n.tagName === "FORM").length, 0);
  assert.ok(!/export|download|edit|delete/i.test(d.text()));
});

test("count tiles show Invited, Claimed and Not yet claimed from the counts", async () => {
  const d = boot(); await d.open();
  const tiles = d.$("ds-tiles").children.map((t) => t.textContent);
  assert.deepEqual(tiles, ["4Invited", "2Claimed", "2Not yet claimed"]);
});

test("filter chips: All, Claimed, Not yet claimed; a click re-reads with that state from page 1 and the counts stay", async () => {
  const d = boot({ list: (p) => (p.includes("state=unclaimed") ? { status: 200, body: body({ distributors: body().distributors.slice(2) }) } : { status: 200, body: body() }) });
  await d.open();
  const chips = buttons(d.$("ds-chips"));
  assert.deepEqual(chips.map((b) => b.textContent), ["All", "Claimed", "Not yet claimed"]);
  assert.equal(chips[0].getAttribute("aria-pressed"), "true");
  chips[2].fire("click"); await settle();
  assert.ok(d.gets().includes(`/sites/${A}/members/distributors/?state=unclaimed&page=1`));
  assert.equal(buttons(d.$("ds-chips"))[2].getAttribute("aria-pressed"), "true");
  assert.equal(d.$("ds-tiles").children[0].textContent, "4Invited");
  assert.equal(d.$("ds-body").all((n) => n.tagName === "TR").length, 3, "head and two rows");
});

test("rows: username with name, masked mobile, status and claimed date; a blank name says No name; an unclaimed row has a dash", async () => {
  const d = boot(); await d.open();
  const rows = d.$("ds-body").all((n) => n.tagName === "TR").slice(1);
  assert.equal(rows.length, 4);
  assert.deepEqual(d.$("ds-body").all((n) => n.tagName === "TH").map((n) => n.textContent), ["Distributor", "Type", "Mobile", "Status", "Claimed on"]);
  assert.equal(rows[0].textContent, "ARana01Ana ReyesDistributor+63917***0009ClaimedNov 30, 2026");
  assert.ok(rows[1].textContent.includes("No name"));
  const type = (r) => r.all((n) => n.classList && n.classList.contains("ds-c-type"))[0].textContent;
  assert.deepEqual(rows.map(type), ["Distributor", "Member", "Distributor", "Distributor"], "the type label: the claimed Member's, Distributor while unclaimed");
  assert.equal(rows[2].textContent, "CCcora03Cora CruzDistributor+63917***0011Not yet claimed–");
  assert.ok(!/\+639\d{9}/.test(d.text()), "no full mobile on the page");
  assert.equal(d.$("ds-body").all((n) => n.tagName === "A").length, 0, "no link or action on a row");
});

test("search waits for a pause, then re-reads from page 1 with q", async () => {
  const d = boot(); await d.open();
  const q = d.$("ds-q"); q.value = "ana"; q.fire("input");
  await new Promise((r) => setTimeout(r, 350)); await settle();
  assert.ok(d.gets().includes(`/sites/${A}/members/distributors/?state=all&page=1&q=ana`));
  assert.equal(d.gets().filter((p) => p.includes("q=")).length, 1);
});

test("paging: Next and Previous follow has_more and the page", async () => {
  const d = boot({ list: (p) => ({ status: 200, body: body({ page: Number((p.match(/page=(\d+)/) || [0, 1])[1]), has_more: !p.includes("page=2") }) }) });
  await d.open();
  let [prev, next] = buttons(d.$("ds-body")).filter((b) => ["Previous", "Next"].includes(b.textContent));
  assert.ok(prev.disabled && !next.disabled);
  next.fire("click"); await settle();
  [prev, next] = buttons(d.$("ds-body")).filter((b) => ["Previous", "Next"].includes(b.textContent));
  assert.ok(d.gets().includes(`/sites/${A}/members/distributors/?state=all&page=2`));
  assert.ok(!prev.disabled && next.disabled);
  assert.ok(d.$("ds-body").textContent.includes("Page 2"));
});

test("empty states: none invited yet, and nothing matching a filter", async () => {
  let d = boot({ list: () => ({ status: 200, body: body({ counts: { invited: 0, claimed: 0, unclaimed: 0 }, distributors: [] }) }) }); await d.open();
  assert.ok(d.text().includes("No distributors have been invited yet."));
  d = boot({ list: () => ({ status: 200, body: body({ distributors: [] }) }) }); await d.open();
  assert.ok(d.text().includes("No one matches this search or filter."));
});

test("a 404 says Distributors are not available and keeps the links hidden; an error offers Try again; probe shows the links only on a 200", async () => {
  let d = boot({ list: () => ({ status: 404, body: {} }) }); await d.open();
  assert.ok(d.text().includes("Distributors are not available yet"));
  assert.ok(d.nav.every((n) => n.hidden === true));
  d = boot({ list: () => ({ status: 500, body: { error: { code: "x", message: "Boom." } } }) }); await d.open();
  assert.ok(d.text().includes("We could not load the distributors.") && d.text().includes("Boom."));
  d = boot(); d.window.NODistributors.probe(); await settle();
  assert.ok(d.nav.every((n) => n.hidden === false));
  d = boot({ list: () => ({ status: 404, body: {} }) }); d.window.NODistributors.probe(); await settle();
  assert.ok(d.nav.every((n) => n.hidden === true));
});

test("hide clears the page", async () => {
  const d = boot(); await d.open(); d.window.NODistributors.hide();
  assert.equal(d.text(), "");
});

test("stylesheet: royal blue header, gold-selected chips, light blue focus and never gold, a stacked list at phone width", () => {
  assert.match(CSS, /\.ds-head \{[^}]*background: var\(--primary\);[^}]*color: #fff/);
  assert.match(CSS, /\.ds-chip\.is-on[^{]*\{[^}]*background: var\(--ov-gold\)/);
  const focus = CSS.replace(/\/\*[\s\S]*?\*\//g, "").match(/[^{}]*:focus[^{}]*\{[^}]*\}/g) || [];
  assert.ok(focus.length >= 3);
  for (const r of focus) { assert.ok(/var\(--link\)|border: 0|outline: 0/.test(r), r); assert.ok(!/gold|#f2d99b|#c59a3b|#e8c16a/i.test(r), r); }
  assert.match(CSS, /@media \(max-width: 640px\) \{[\s\S]*\.ds-table tr, [^{]*\{ display: block/);
  assert.ok(!/<select|appearance/.test(CSS));
});

test("util: initials, path and day", () => {
  const u = boot().window.NODistributors.util;
  assert.equal(u.initials("ana reyes cruz"), "AR");
  assert.equal(u.initials(""), "?");
  assert.equal(u.dsPath("s1", { state: "claimed", page: 3, q: "a b" }), "/sites/s1/members/distributors/?state=claimed&page=3&q=a%20b");
  assert.equal(u.day("not a date"), "");
  assert.equal(u.count(12345), "12,345");
});
