/* Product Information is a link to the HQ product editor (ROPD FE-1 option A, ClickUp z8uq9mq892; Coach Ed 2026-12-05): the HQ address
   comes from the dash config (hqUrlFor), the link shows only for the Santé catalog owner (catalog_owner in GET /sites/{id}/sante/settings/,
   sante.js probe), and the old /product-education/ addresses go to the dash home. Fake data only. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
import { hqUrlFor } from "../src/lib/site-env.ts";

const read = (f) => fs.readFileSync(new URL("../public/assets/js/" + f, import.meta.url), "utf8");
const HTML = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const A = "site_aaaaaaaaaaaaaaaaaaaa", B = "site_bbbbbbbbbbbbbbbbbbbb";
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 8; i++) await tick(); };

/* ---- (i) the HQ address ---- */
test("hqUrlFor: the three known dash hosts map to their HQ hosts (the staging domain is negosyonline, one o)", () => {
  assert.equal(hqUrlFor("https://dash.negosyoonline.com"), "https://hq.negosyoonline.com");
  assert.equal(hqUrlFor("https://dash-staging.negosyonline.com"), "https://hq-staging.negosyonline.com");
  assert.equal(hqUrlFor("https://dash-staging.negosyonline.com/"), "https://hq-staging.negosyonline.com");
  for (const port of ["3412", "3001", "8080", ""]) assert.equal(hqUrlFor("http://dash.negosyotest.com" + (port ? ":" + port : "")), "http://hq.negosyotest.com:3414", "local port " + port);
});
test("hqUrlFor: SITE_HQ_URL wins, trimmed and without a trailing slash", () => {
  assert.equal(hqUrlFor("https://dash.negosyoonline.com", " https://hq.example.test/ "), "https://hq.example.test");
  assert.equal(hqUrlFor("https://unknown.example.test", "https://hq.example.test"), "https://hq.example.test");
  assert.equal(hqUrlFor("https://dash.negosyoonline.com", "  "), "https://hq.negosyoonline.com", "a blank override is no override");
});
test("hqUrlFor: an unknown host, a wrong scheme, a look-alike host or a bad address gives an empty string", () => {
  for (const bad of ["https://dash.example.com", "http://dash.negosyoonline.com", "https://dash.negosyoonline.com.evil.test", "https://evil.test/dash.negosyoonline.com", "https://dash.negosyotest.com:3412", "", "not a url"]) assert.equal(hqUrlFor(bad), "", bad);
});
test("config.js carries hqUrl from the one function; no env file is touched", () => {
  const route = fs.readFileSync(new URL("../src/app/assets/js/config.js/route.ts", import.meta.url), "utf8");
  assert.match(route, /hqUrl: siteEnv\.hqUrl/);
  const env = fs.readFileSync(new URL("../src/lib/site-env.ts", import.meta.url), "utf8");
  assert.match(env, /siteEnv\.hqUrl = hqUrlFor\(siteEnv\.dashUrl, process\.env\.SITE_HQ_URL\)/);
});

/* ---- (ii) the link ---- */
function boot({ hqUrl = "http://hq.test:3414", settings = { sponsor_id: "", catalog_owner: true }, sites, search = "" } = {}) {
  const doc = makeDocument(), calls = [];
  const page = doc.body.appendChild(doc.createElement("div"));
  const side = doc.createElement("a"); side.setAttribute("href", "#"); side.setAttribute("data-hq-nav", ""); side.hidden = true; page.appendChild(side);
  const label = doc.createElement("h3"); label.hidden = true; page.appendChild(label);
  const tile = doc.createElement("a"); tile.setAttribute("href", "#"); tile.hidden = true; page.appendChild(tile);
  const nav = [side, label, tile];
  doc.querySelectorAll = (sel) => (sel === "[data-hq-nav]" ? nav : []);
  const list = sites || [{ id: A, template: "sante" }, { id: B, template: "sante" }];
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", "");
    calls.push(opts.method + " " + p);
    let a = { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    if (p === "/sites/") a = { status: 200, body: { items: list, next_cursor: null } };
    else if (/^\/sites\/site_[0-9a-z]{20}\/sante\/settings\/$/.test(p)) a = settings === "fail" ? { status: 500, body: {} } : { status: 200, body: typeof settings === "function" ? settings(p) : settings };
    return Promise.resolve({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test", hqUrl }, addEventListener() {} };
  const location = { search, pathname: "/", replace() {}, assign() {} };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const context = vm.createContext({ window, document: doc, location, history: { replaceState() {} }, console, URLSearchParams, Promise, setTimeout, clearTimeout, Intl,
    localStorage: storage, sessionStorage: storage, requestAnimationFrame() {}, fetch });
  for (const f of ["app.js", "business.js", "sante.js"]) vm.runInContext(read(f), context, { filename: f });
  return { window, calls, side, label, tile, nav, async probe() { window.NOSante.probe(); await settle(); } };
}

test("the Product Information link shows for the catalog owner and points to <HQ origin>/products/", async () => {
  const d = boot();
  assert.deepEqual(d.nav.map((n) => n.hidden), [true, true, true], "hidden before the probe answers");
  await d.probe();
  assert.deepEqual(d.nav.map((n) => n.hidden), [false, false, false]);
  assert.equal(d.side.getAttribute("href"), "http://hq.test:3414/products/");
  assert.equal(d.tile.getAttribute("href"), "http://hq.test:3414/products/");
  assert.deepEqual(d.calls, ["GET /sites/", `GET /sites/${A}/sante/settings/`], "one sites read and one settings read");
});
test("the link stays hidden for a non-owner, a missing flag, a non-true flag, a failed read, or no HQ address", async () => {
  for (const [name, over] of [["owner false", { settings: { catalog_owner: false } }], ["flag missing", { settings: { sponsor_id: "X" } }], ["flag truthy but not true", { settings: { catalog_owner: "yes" } }],
    ["read failed", { settings: "fail" }], ["no HQ address", { hqUrl: "" }], ["bad HQ address", { hqUrl: "javascript:alert(1)" }], ["HQ address with a path", { hqUrl: "http://hq.test/x" }],
    ["no Santé site", { sites: [{ id: A, template: "basic" }] }]]) {
    const d = boot(over);
    await d.probe();
    assert.deepEqual(d.nav.map((n) => n.hidden), [true, true, true], name);
    assert.equal(d.side.getAttribute("href"), "#", name + ": href untouched");
  }
});
test("the probe asks about the site the dash is on (?site=)", async () => {
  const d = boot({ search: "?site=" + B });
  await d.probe();
  assert.ok(d.calls.includes(`GET /sites/${B}/sante/settings/`));
});
test("markup: both links open in a new tab with noopener, start hidden, and are no dash route", () => {
  const links = [...HTML.matchAll(/<a\b[^>]*data-hq-nav[^>]*>/g)].map((m) => m[0]);
  assert.equal(links.length, 2);
  for (const l of links) assert.ok(/target="_blank"/.test(l) && /rel="noopener noreferrer"/.test(l) && /\bhidden\b/.test(l) && !/data-route/.test(l), l);
  assert.match(HTML, /sante\.js\?v=20261205hq1/);
  assert.ok(!/education\.(js|css)|combo\.js|view-edu|NOEducation/.test(HTML + read("dashboard.js")), "the old editor is gone from the dash");
  for (const f of ["education.js", "combo.js"]) assert.ok(!fs.existsSync(new URL("../public/assets/js/" + f, import.meta.url)), f + " is deleted");
  assert.ok(!fs.existsSync(new URL("../public/assets/css/education.css", import.meta.url)));
});

/* ---- (iii) the old addresses ---- */
function bootRouter(pathname, search = "") {
  const nodes = {}, shown = [];
  const node = (id) => (nodes[id] = nodes[id] || { id, hidden: false, textContent: "", style: {}, className: "", focus() {}, setAttribute() {}, removeAttribute() {}, appendChild() {}, addEventListener() {} });
  const document = { readyState: "complete", title: "", getElementById: node, createElement: () => node("x"), addEventListener() {}, querySelectorAll: () => [] };
  const location = { pathname, search };
  const history = { replaceState(a, b, url) { const q = url.indexOf("?"); location.pathname = q < 0 ? url : url.slice(0, q); location.search = q < 0 ? "" : url.slice(q); }, pushState() {} };
  const window = { addEventListener() {}, NODash: { el: () => node("x"), requireAccount: () => ({ then(fn) { window.start = fn; } }), cfg: {}, setWorkspace() {}, call: () => new Promise(() => {}) } };
  vm.runInContext(read("dashboard.js"), vm.createContext({ window, document, location, history, console, Intl, Promise, setTimeout, clearTimeout }), { filename: "dashboard.js" });
  window.start({ first_name: "Nena" });
  return { location, document, visible: () => Object.keys(nodes).filter((k) => k.indexOf("view-") === 0 && nodes[k].hidden === false) };
}
test("/product-education/ and /product-education/edit/ (with or without ?id=) redirect to the dash home", () => {
  for (const [path, search] of [["/product-education/", ""], ["/product-education/edit/", ""], ["/product-education/edit/", "?id=art_1"]]) {
    const p = bootRouter(path, search);
    assert.equal(p.location.pathname, "/", path);
    assert.equal(p.location.search, "", path + " drops the query");
    assert.deepEqual(p.visible(), ["view-overview"], path);
    assert.ok(!/Product Information|Article/.test(p.document.title), path + " is not titled as the old editor");
  }
});
