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
    { username: "ana01", name: "Ana Reyes", mobile_masked: "+63917***0009", membership_type: "distributor", claimed_at: "2026-11-30T03:00:00Z", member_id: "mem_1", invite_id: "dsi_1", rank: "gold_ed", rank_label: "Gold ED" },
    { username: "ben02", name: "", mobile_masked: "+63917***0010", membership_type: "member", claimed_at: "2026-11-29T03:00:00Z", member_id: "mem_2", invite_id: "dsi_2", rank: null, rank_label: null },
    { username: "cora03", name: "Cora Cruz", mobile_masked: "+63917***0011", membership_type: "distributor", claimed_at: null, member_id: null, invite_id: "dsi_3", rank: null, rank_label: null },
    { username: "dino04", name: "Dino Dee", mobile_masked: "+63917***0012", membership_type: "distributor", claimed_at: null, member_id: null, invite_id: null, rank: "director", rank_label: "Director" },
  ],
  ranks: [["director", "Director"], ["senior_director", "Senior Director"], ["executive_director", "Executive Director"], ["gold_ed", "Gold ED"], ["platinum_ed", "Platinum ED"], ["diamond_ed", "Diamond ED"]].map(([code, label]) => ({ code, label })),
  page: 1, has_more: false, ...over,
});

function boot({ list = () => ({ status: 200, body: body() }), siteId = A, patch = null, post = null } = {}) {
  const doc = makeDocument(), calls = [];
  const page = doc.body.appendChild(doc.createElement("div"));
  for (const id of ["ds-root", "ds-live"]) { const n = doc.createElement("div"); n.setAttribute("id", id); page.appendChild(n); }
  const nav = [0, 1, 2].map(() => { const a = doc.createElement("a"); a.setAttribute("data-distributors-nav", ""); a.hidden = true; page.appendChild(a); return a; });
  doc.querySelectorAll = (sel) => (sel === "[data-distributors-nav]" ? nav : []);
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", "");
    calls.push({ p, method: (opts && opts.method) || "GET", body: opts && opts.body ? JSON.parse(opts.body) : null });
    let a = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (p === "/sites/") a = { status: 200, body: { items: [{ id: siteId, template: "sante", display_name: "Sante Shop" }], next_cursor: null } };
    else if (opts && opts.method === "POST" && post) a = post(p, JSON.parse(opts.body));
    else if (opts && opts.method === "PATCH" && patch) a = patch(p, JSON.parse(opts.body));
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

test("opening the page only issues GETs, to this site's distributors route, and has no form, export or delete", async () => {
  const d = boot(); await d.open();
  assert.ok(d.calls.every((c) => c.method === "GET"));
  assert.deepEqual(d.gets(), [`/sites/${A}/members/distributors/?state=all&page=1`]);
  assert.equal(d.root().all((n) => n.tagName === "FORM").length, 0);
  assert.ok(!/export|download|delete/i.test(d.text()));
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
  assert.deepEqual(d.$("ds-body").all((n) => n.tagName === "TH").map((n) => n.textContent), ["Distributor", "Type", "Rank", "Sponsor", "Diamond", "Mobile", "Status", "Claimed on"]);
  const cell = (r, c) => r.all((n) => n.classList && n.classList.contains(c))[0];
  assert.equal(cell(rows[0], "ds-c-who").textContent, "ARana01Ana Reyes");
  assert.equal(cell(rows[0], "ds-c-mobile").textContent, "+63917***0009");
  assert.equal(cell(rows[0], "ds-c-state").textContent, "Claimed");
  assert.equal(cell(rows[0], "ds-c-when").textContent, "Nov 30, 2026");
  assert.ok(rows[1].textContent.includes("No name"));
  const type = (r) => r.all((n) => n.classList && n.classList.contains("ds-c-type"))[0].textContent;
  assert.deepEqual(rows.map(type), ["Distributor", "Member", "Distributor", "Distributor"], "the type label: the claimed Member's, Distributor while unclaimed");
  assert.equal(cell(rows[2], "ds-c-state").textContent, "Not yet claimed");
  assert.equal(cell(rows[2], "ds-c-when").textContent, "–");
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
  assert.match(CSS, /\.ds-combo-box \{[^}]*min-height: 44px/);
  assert.match(CSS, /\.ds-combo-opt \{[^}]*min-height: 44px/);
});

test("util: initials, path and day", () => {
  const u = boot().window.NODistributors.util;
  assert.equal(u.initials("ana reyes cruz"), "AR");
  assert.equal(u.initials(""), "?");
  assert.equal(u.dsPath("s1", { state: "claimed", page: 3, q: "a b" }), "/sites/s1/members/distributors/?state=claimed&page=3&q=a%20b");
  assert.equal(u.day("not a date"), "");
  assert.equal(u.count(12345), "12,345");
});

/* ---------- OWN-1b: the Rank column and the owner's rank edit (z8uq9mn6nz) ---------- */
const rankCells = (d) => d.$("ds-body").all((n) => n.classList && n.classList.contains("ds-c-rank"));
const input = (c) => c.all((n) => n.tagName === "INPUT")[0];
const pick = async (cell, text) => {
  cell.all((n) => n.classList && n.classList.contains("ds-combo-box"))[0].fire("click");
  const opt = cell.all((n) => n.classList && n.classList.contains("ds-combo-opt") && n.textContent === text)[0];
  assert.ok(opt, "option " + text);
  opt.fire("click"); await settle();
};
const noteOf = (cell) => cell.all((n) => n.classList && n.classList.contains("ds-rank-note"))[0];
const patches = (d) => d.calls.filter((c) => c.method === "PATCH");

test("rank column: the label or No rank, a house dropdown (hidden native select, combobox input) on rows with an invite_id, read-only text on a row without", async () => {
  const d = boot(); await d.open();
  const cells = rankCells(d);
  assert.equal(cells.length, 4);
  assert.equal(input(cells[0]).value, "Gold ED");
  assert.equal(input(cells[1]).value, "");
  assert.equal(input(cells[1]).getAttribute("placeholder"), "No rank");
  assert.equal(input(cells[0]).getAttribute("role"), "combobox");
  assert.equal(input(cells[0]).getAttribute("aria-label"), "Rank for ana01");
  assert.equal(cells[3].all((n) => n.tagName === "INPUT" || n.tagName === "SELECT").length, 0, "no invite: read-only");
  assert.equal(cells[3].textContent, "Director");
  assert.ok(cells[0].all((n) => n.tagName === "SELECT")[0].classList.contains("ds-combo-native"), "the native select is hidden, never shown");
});

test("the dropdown lists No rank and the six ranks in ladder order", async () => {
  const d = boot(); await d.open();
  const cell = rankCells(d)[1];
  cell.all((n) => n.classList && n.classList.contains("ds-combo-box"))[0].fire("click");
  const opts = cell.all((n) => n.classList && n.classList.contains("ds-combo-opt")).map((n) => n.textContent);
  assert.deepEqual(opts, ["No rank", "Director", "Senior Director", "Executive Director", "Gold ED", "Platinum ED", "Diamond ED"]);
});

test("choosing a rank saves at once: PATCH to this site's invite route with the code, the row updates and says Rank saved", async () => {
  const d = boot({ patch: (p, b) => ({ status: 200, body: { invite_id: "dsi_2", rank: b.rank, rank_label: "Platinum ED" } }) });
  await d.open();
  const cell = rankCells(d)[1];
  await pick(cell, "Platinum ED");
  assert.deepEqual(patches(d).map((c) => [c.p, c.body]), [[`/sites/${A}/members/distributors/dsi_2/rank/`, { rank: "platinum_ed" }]]);
  assert.equal(input(cell).value, "Platinum ED");
  assert.equal(noteOf(cell).textContent, "Rank saved");
  assert.equal(d.calls.filter((c) => c.method === "GET" && c.p.includes("/members/distributors/")).length, 1, "no re-read needed");
});

test("choosing No rank sends null; choosing the same rank again sends nothing", async () => {
  const d = boot({ patch: (p, b) => ({ status: 200, body: { rank: b.rank, rank_label: null } }) });
  await d.open();
  const cell = rankCells(d)[0];
  await pick(cell, "Gold ED");
  assert.equal(patches(d).length, 0);
  await pick(cell, "No rank");
  assert.deepEqual(patches(d).map((c) => c.body), [{ rank: null }]);
  assert.equal(input(cell).value, "");
});

test("a refusal keeps the old value and shows the server's message under the box (400 and 404)", async () => {
  for (const [status, message] of [[400, "Choose one of the listed ranks."], [404, "Not found."]]) {
    const d = boot({ patch: () => ({ status, body: { error: { code: "x", message } } }) });
    await d.open();
    const cell = rankCells(d)[0];
    await pick(cell, "Diamond ED");
    assert.equal(input(cell).value, "Gold ED", "the old rank is back");
    assert.equal(noteOf(cell).textContent, message);
    assert.equal(noteOf(cell).getAttribute("role"), "alert");
  }
});

test("stylesheet: the Rank dropdown is the house one, with a light blue focus and the selected option light blue", () => {
  assert.match(CSS, /\.ds-combo-box:focus-within \{[^}]*border-color: var\(--link\)/);
  assert.match(CSS, /\.ds-combo-opt\.is-selected \{[^}]*color: var\(--link\)/);
  assert.match(CSS, /\.ds-c-rank \{ order: 3; flex: 0 0 100%/);
});

const withNames = () => body({ distributors: [
  { ...body().distributors[0], sponsor_username: "boss", sponsor_name: "Big Boss", diamond_username: "dia1", diamond_name: null },
  { ...body().distributors[1], sponsor_username: "", sponsor_name: null, diamond_username: "", diamond_name: null },
] });
const act = (d, label) => d.root().all((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
const poster = (d) => d.calls.filter((c) => c.method === "POST");

test("Sponsor and Diamond cells: username - Name when the name is known, else the username, else a dash (card labels Sponsor and Diamond)", async () => {
  const d = boot({ list: () => ({ status: 200, body: withNames() }) }); await d.open();
  const rows = d.$("ds-body").all((n) => n.tagName === "TR").slice(1);
  const cell = (r, c) => r.all((n) => n.classList && n.classList.contains(c))[0];
  assert.equal(cell(rows[0], "ds-c-sponsor").textContent, "boss - Big Boss");
  assert.equal(cell(rows[0], "ds-c-diamond").textContent, "dia1");
  assert.equal(cell(rows[1], "ds-c-sponsor").textContent, "-");
  assert.equal(cell(rows[0], "ds-c-sponsor").getAttribute("data-label"), "Sponsor");
  assert.equal(cell(rows[0], "ds-c-diamond").getAttribute("data-label"), "Diamond");
});

test("the header has Add distributor and Upload list, and nothing is posted until they are used", async () => {
  const d = boot(); await d.open();
  assert.ok(act(d, "Add distributor") && act(d, "Upload list"));
  assert.equal(poster(d).length, 0);
});

test("Add distributor: the form posts the eight fields to this site, then closes, says Added and re-reads the list", async () => {
  const d = boot({ post: () => ({ status: 201, body: { invite_id: "dsi_9", username: "new1" } }) }); await d.open();
  act(d, "Add distributor").fire("click");
  const v = (id, val) => { d.$(id).value = val; };
  v("ds-add-username", " new1 "); v("ds-add-mobile", "09170000001"); v("ds-add-first", "Nia"); v("ds-add-last", "Ng"); v("ds-add-sponsor", "boss"); v("ds-add-diamond", "dia1");
  d.$("ds-add-type").value = "member"; d.$("ds-add-rank").value = "gold_ed";
  const form = d.root().all((n) => n.tagName === "FORM")[0];
  form.fire("submit"); await settle();
  assert.deepEqual(poster(d).map((c) => [c.p, c.body]), [[`/sites/${A}/members/distributors/`, { username: "new1", mobile: "09170000001", first_name: "Nia", last_name: "Ng", type: "member", rank: "gold_ed", sponsor_username: "boss", diamond_username: "dia1" }]]);
  assert.equal(d.root().all((n) => n.tagName === "FORM").length, 0, "the dialog closed");
  assert.equal(d.$("ds-flash").textContent, "Added");
  assert.equal(d.calls.filter((c) => c.method === "GET" && c.p.includes("/members/distributors/")).length, 2, "the list was read again");
});

test("Add distributor: a 400 shows each field error under its box and keeps the form open", async () => {
  const d = boot({ post: () => ({ status: 400, body: { error: { code: "invalid_request", message: "Some values are missing or invalid.", fields: { username: ["This username is already in your list."], mobile: ["Enter a valid Philippine mobile number."] } } } }) });
  await d.open(); act(d, "Add distributor").fire("click");
  d.$("ds-add-username").value = "ana01"; d.$("ds-add-mobile").value = "1";
  d.root().all((n) => n.tagName === "FORM")[0].fire("submit"); await settle();
  assert.equal(d.$("ds-add-username-err").textContent, "This username is already in your list.");
  assert.equal(d.$("ds-add-mobile-err").textContent, "Enter a valid Philippine mobile number.");
  assert.equal(d.$("ds-add-username").getAttribute("aria-invalid"), "true");
  assert.equal(d.root().all((n) => n.tagName === "FORM").length, 1);
});

test("Upload list: the file's text goes in one POST, then the counts and the refused lines show", async () => {
  const d = boot({ post: () => ({ status: 200, body: { counts: { new: 2, updated: 1, unchanged: 0, refused: 2 }, refused: [{ line: 4, reason: "Invalid mobile number." }, { line: 6, reason: "Unknown rank." }] } }) });
  await d.open(); act(d, "Upload list").fire("click");
  const file = d.$("ds-file");
  file.files = [{ name: "list.csv", size: 50, text: () => Promise.resolve("username,mobile\nx,09170000001\n") }];
  file.fire("change"); await settle();
  const go = act(d, "Upload"); assert.ok(!go.disabled);
  go.fire("click"); await settle();
  assert.deepEqual(poster(d).map((c) => [c.p, c.body]), [[`/sites/${A}/members/distributors/import/`, { text: "username,mobile\nx,09170000001\n" }]]);
  const t = d.$("ds-root").textContent;
  assert.ok(t.includes("Line 4: Invalid mobile number.") && t.includes("Line 6: Unknown rank."));
  assert.ok(t.includes("New") && t.includes("Updated") && t.includes("Refused"));
  assert.ok(d.root().all((n) => n.tagName === "A" && n.getAttribute("href") === "/assets/samples/distributors-sample.csv").length === 1, "the sample link");
});

test("the sample CSV has the eight headers and three fake rows; assets are versioned ds5 / ds3", () => {
  const csv = fs.readFileSync(path.join(JS, "..", "samples", "distributors-sample.csv"), "utf8").trim().split("\n");
  assert.equal(csv[0], "username,mobile,first_name,last_name,type,rank,sponsor_username,diamond_username");
  assert.equal(csv.length, 4);
  assert.ok(HTML.includes("distributors.css?v=20261201ds5") && HTML.includes("distributors.js?v=20261201ds3"));
});

test("stylesheet: the header actions are full-width 44 px buttons on a phone, and the Sponsor and Diamond cells follow the rank in the card", () => {
  assert.match(CSS, /\.ds-act \{ width: 100%; min-height: 44px; \}/);
  assert.match(CSS, /\.ds-c-sponsor \{ order: 4; \}/);
  assert.match(CSS, /\.ds-act:focus-visible \{[^}]*var\(--link\)/);
});
