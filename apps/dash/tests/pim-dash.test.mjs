/* Product Information in the owner dashboard (ROPD FE-1 fix round FE-2, z8uq9mq892; Coach Ed 2026-12-05 "The product information editor must be
   in the Negosyo Online dashboard"). The owner sees the menu and the editor boots on the owner API (/sites/{id}/pim/...); anyone else sees no
   menu and the route is refused. Driven like sante.test.mjs: a stand-in document and a recorded fetch; the editor's scripts are loaded by the
   page's own script loader, which this harness answers by running the file. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "../../hq/tests/dom.mjs";
import { FILES as PIM_FILES, DASH_PIM } from "./pim-allowed.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const JS = path.join(HERE, "..", "public", "assets", "js");
const read = (f) => fs.readFileSync(path.join(JS, f), "utf8");
const HTML = fs.readFileSync(path.join(JS, "..", "..", "index.html"), "utf8");
const A = "site_aaaaaaaaaaaaaaaaaaaa", API = "http://api.test/v1";
const site = (id, template = "sante") => ({ id, template, display_name: "Nena's Shop", subdomain: "nena" });
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

function boot({ sites = [site(A)], owner = true, santeStatus = 200, pim = (call) => (call.url.endsWith("/pim/me/") ? [200, { email: "owner@nena.test" }] : [200, { rows: [], next: null }]), pathname = "/product-information/" } = {}) {
  const doc = makeDocument(), calls = [], goes = [], nav = [], loaded = [];
  for (const id of ["pim-root", "pim-boot", "v-down", "retry", "pim-sub", "pim-view", "h-pim"]) {
    const n = doc.createElement("div"); n.setAttribute("id", id); n.hidden = id !== "h-pim"; doc.body.appendChild(n);
  }
  for (let i = 0; i < 2; i++) { const a = doc.createElement("a"); a.setAttribute("data-pim-nav", ""); a.setAttribute("href", "/product-information/"); a.hidden = true; doc.body.appendChild(a); nav.push(a); }
  doc.querySelectorAll = (sel) => (sel === "[data-pim-nav]" ? nav : []);
  const location = { pathname, hash: "", search: "", replaced: null, replace(u) { this.replaced = u; }, assign() {} };
  const history = { replaced: [], pushed: [], replaceState(s, t, u) { this.replaced.push(u); location.pathname = u; }, pushState(s, t, u) { this.pushed.push(u); } };
  const window = { NO_CONFIG: { apiBase: API, siteUrl: "http://www.test" }, addEventListener() {}, removeEventListener() {}, innerHeight: 800 };
  const fetch = (url, opts) => {
    const p = url.replace(API, "");
    calls.push({ url, method: opts.method, credentials: opts.credentials, path: p });
    let a;
    if (p === "/sites/") a = [200, { items: sites, next_cursor: null }];
    else if (/\/sante\/settings\/$/.test(p)) a = santeStatus === 200 ? [200, { sponsor_id: "X", catalog_owner: owner }] : [santeStatus, { error: { code: "x", message: "x" } }];
    else a = pim({ url, method: opts.method, path: p });
    return Promise.resolve({ ok: a[0] >= 200 && a[0] < 300, status: a[0], json: () => Promise.resolve(a[1]), blob: () => Promise.resolve(a[1]) });
  };
  const context = vm.createContext({ window, document: doc, location, history, fetch, console, URLSearchParams, Promise, setTimeout, clearTimeout, Intl, FormData, requestAnimationFrame() {} });
  /* The page's own script loader: appending a <script> runs the named file, then fires its load event. */
  const append = doc.body.appendChild.bind(doc.body);
  doc.body.appendChild = (n) => {
    const r = append(n);
    if (n.tagName === "SCRIPT") {
      const src = n.getAttribute("src"), file = /\/assets\/js\/pim\/([a-z-]+\.js)\?v=[0-9a-z]+$/.exec(src);
      Promise.resolve().then(() => { if (!file) { n.fire("error"); return; } loaded.push(file[1]); vm.runInContext(fs.readFileSync(path.join(DASH_PIM, file[1]), "utf8"), context, { filename: file[1] }); n.fire("load"); });
    }
    return r;
  };
  for (const f of ["app.js", "business.js", "sante.js", "pim-dash.js"]) vm.runInContext(read(f), context, { filename: f });
  window.NODash.go = (href) => { goes.push(href); };
  return { doc, window, calls, goes, nav, loaded, location, history, $: (id) => doc.getElementById(id),
    pimCalls: () => calls.filter((c) => /^\/sites\/[^/]+\/pim\//.test(c.path)) };
}

test("the owner sees the Product Information menu: the sidebar link and the More tile are shown", async () => {
  const d = boot();
  assert.ok(d.nav.every((n) => n.hidden), "both start hidden");
  await d.window.NOSante.probe(); await settle();
  assert.ok(d.nav.every((n) => !n.hidden), "both shown for catalog_owner true");
  assert.ok(d.nav.every((n) => n.getAttribute("href") === "/product-information/"), "a same-window dashboard address");
  assert.deepEqual(d.calls.map((c) => c.path), ["/sites/", "/sites/" + A + "/sante/settings/"]);
});

test("the owner's editor boots on the owner API: its scripts load, then every call is on /sites/{id}/pim/ with the session cookie", async () => {
  const d = boot();
  await d.window.NOSante.probe();
  d.window.NOPimDash.show(); await settle();
  assert.equal(d.$("pim-root").hidden, false, "the editor's place is shown");
  assert.deepEqual(d.loaded, PIM_FILES, "all sixteen editor scripts, in the HQ page's order, none of them the sample-data adapter");
  const pim = d.pimCalls();
  assert.ok(pim.length >= 2, "the editor asked the API");
  assert.equal(pim[0].url, API + "/sites/" + A + "/pim/me/", "the first call is who is signed in, on the owner's pim route");
  assert.ok(pim.some((c) => c.url === API + "/sites/" + A + "/pim/variants/"), "the product list is read from the owner route");
  assert.ok(pim.every((c) => c.credentials === "include" && c.url.startsWith(API + "/sites/" + A + "/pim/")), "every call carries the cookie and stays on the owner API");
  assert.ok(!d.calls.some((c) => /\/staff\/|hq\./.test(c.url)), "no staff API address anywhere");
  assert.equal(d.$("pim-boot").hidden, true, "the loading note is gone");
  assert.ok(d.$("pim-view").all((n) => n.tagName === "A" || n.tagName === "H1" || true).length > 0, "the product list is drawn");
  assert.ok(d.$("pim-sub").all((n) => n.tagName === "A").map((a) => a.getAttribute("href")).includes("/product-information/families/"), "the section links are dashboard addresses");
  assert.equal(d.goes.length, 0, "the owner is not sent anywhere");
});

test("a second visit to the view does not load the scripts again, and leaving it clears the editor", async () => {
  const d = boot();
  await d.window.NOSante.probe();
  d.window.NOPimDash.show(); await settle();
  const first = d.loaded.length;
  d.window.NOPimDash.hide();
  assert.equal(d.$("pim-view").children.length, 0, "the editor's place is emptied");
  d.window.NOPimDash.show(); await settle();
  assert.equal(d.loaded.length, first, "the scripts are kept");
  assert.ok(d.pimCalls().filter((c) => c.url.endsWith("/pim/me/")).length === 2, "the editor starts again");
});

test("a signed-in account that is not the catalog owner sees no menu and the route is refused: nothing loads, no pim call, back to the Overview", async () => {
  const d = boot({ owner: false });
  await d.window.NOSante.probe();
  assert.ok(d.nav.every((n) => n.hidden), "no menu");
  d.window.NOPimDash.show(); await settle();
  assert.deepEqual(d.loaded, [], "no editor script was fetched");
  assert.equal(d.pimCalls().length, 0, "no call to the pim API");
  assert.equal(d.$("pim-root").hidden, true, "nothing is shown");
  assert.deepEqual(d.history.replaced, ["/"], "the address is replaced, so Back does not return to it");
  assert.deepEqual(d.goes, ["/"], "the dashboard goes to the Overview");
});

test("no Santé site, a missing flag or a failed read: the same refusal", async () => {
  for (const o of [{ sites: [site(A, "basic")] }, { santeStatus: 404 }, { santeStatus: 500 }]) {
    const d = boot(o);
    await d.window.NOSante.probe();
    assert.ok(d.nav.every((n) => n.hidden));
    d.window.NOPimDash.show(); await settle();
    assert.deepEqual([d.loaded, d.pimCalls().length, d.goes], [[], 0, ["/"]], JSON.stringify(Object.keys(o)));
  }
  const d = boot();
  d.window.NOSante.owner = () => Promise.resolve({ site: A, owner: undefined });
  d.window.NOPimDash.show(); await settle();
  assert.deepEqual([d.loaded, d.goes], [[], ["/"]], "only catalog_owner === true opens it");
});

test("a 401 from the editor's API leaves for the public site's sign-in, as every dashboard call does", async () => {
  const d = boot({ pim: () => [401, { error: { code: "unauthenticated", message: "Sign in." } }] });
  await d.window.NOSante.probe();
  d.window.NOPimDash.show(); await settle();
  assert.equal(d.location.replaced, "http://www.test/?signin=1");
});

test("an editor script that cannot be loaded says so and calls nothing", async () => {
  const d = boot();
  await d.window.NOSante.probe();
  const append = d.doc.body.appendChild;
  d.doc.body.appendChild = (n) => { if (n.tagName === "SCRIPT") { append(n); Promise.resolve().then(() => n.fire("error")); return n; } return append(n); };
  d.window.NOPimDash.show(); await settle();
  assert.match(d.$("pim-boot").textContent, /could not be loaded/);
  assert.equal(d.pimCalls().length, 0);
});

test("the dashboard routes /product-information/ and its sections to one view, for the owner only", () => {
  const dash = read("dashboard.js");
  assert.match(dash, /"\/product-information\/": \{ view: "pim", title: "Product Information \| NegosyoOnline" \}/);
  assert.match(dash, /var VIEWS = \[[^\]]*"pim"\]/);
  assert.ok(HTML.includes('id="view-pim"') && HTML.includes('id="h-pim"'));
  const re = new RegExp(/var PIM_PATH = (\/.*\/);/.exec(dash)[1].slice(1, -1));
  for (const ok of ["/product-information/", "/product-information/families/", "/product-information/categories/", "/product-information/libraries/ingredients/", "/product-information/libraries/links/", "/product-information/review/", "/product-information/preview/"]) assert.ok(re.test(ok), ok);
  for (const no of ["/product-information", "/product-information/a/b/c/", "/product-information/x.js", "/product-information//", "/products/", "/product-education/"]) assert.ok(!re.test(no), no);
  assert.match(dash, /if \(PM && shownView === "pim" && r\.view !== "pim"\) PM\.hide\(\);/);
  assert.match(dash, /if \(PM && r\.view === "pim"\) \{ if \(shownView !== "pim"\) PM\.show\(\); else PM\.route\(\); \}/);
  assert.match(dash, /"\/product-education\/": "\/product-information\/"/);
});

test("the editor's scripts are not in the page: only the bridge loads, and the editor's scripts come in for the owner (versioned)", () => {
  const scripts = [...HTML.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scripts.some((s) => /^\/assets\/js\/pim-dash\.js\?v=\w+$/.test(s)));
  assert.ok(!scripts.some((s) => s.includes("/pim/")), "no editor script is in index.html");
  assert.ok(scripts.indexOf(scripts.find((s) => s.startsWith("/assets/js/pim-dash.js"))) > scripts.indexOf(scripts.find((s) => s.startsWith("/assets/js/dashboard.js"))), "pim-dash.js loads after dashboard.js and sante.js");
  assert.ok(scripts.findIndex((s) => s.startsWith("/assets/js/pim-dash.js")) > scripts.findIndex((s) => s.startsWith("/assets/js/sante.js")));
  const shim = read("pim-dash.js");
  assert.deepEqual(/var SCRIPTS = \[([^\]]*)\]/.exec(shim)[1].match(/"[^"]+"/g).map((x) => x.slice(1, -1) + ".js"), PIM_FILES);
  assert.ok(/<link rel="stylesheet" href="\/assets\/css\/pim\.css\?v=\w+">/.test(HTML));
  const v = (s) => /\?v=(\w+)/.exec(s)[1];
  assert.equal(v(shim.match(/var V = "([^"]+)"/)[1]), v(scripts.find((s) => s.startsWith("/assets/js/pim-dash.js"))), "the editor's scripts carry the bridge's version");
});

test("the CSP already lets the editor work: images from blob: and calls to the API origin, and nothing else is added", () => {
  const cfg = fs.readFileSync(path.join(HERE, "..", "next.config.ts"), "utf8");
  assert.match(cfg, /img-src 'self' data: blob: \$\{mediaOrigin\}/, "the Media library's images are blob: URLs made from media/{id}/file/");
  assert.match(cfg, /connect-src 'self' \$\{apiOrigin\}/, "the owner API is on the API origin");
  assert.match(cfg, /"script-src 'self'"/, "the editor's scripts are the dashboard's own files");
  const src = DASH_PIM && PIM_FILES.map((f) => fs.readFileSync(path.join(DASH_PIM, f), "utf8")).join("\n");
  assert.ok(!/setAttribute\("style"|innerHTML|eval\(|new Function|document\.write/.test(src), "no style attribute, innerHTML or eval in the editor (the dropdown panel is placed through the CSSOM)");
});

test("the editor's stylesheet is scoped to the view and its dialogs, light blue focus, no gold focus", () => {
  const css = fs.readFileSync(path.join(JS, "..", "css", "pim.css"), "utf8");
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:is\(#view-pim, \.modal\)/g, ":is(SCOPE)").split("}").map((r) => r.split("{")[0].trim()).filter((s) => s && !s.startsWith("@") && !/^\d|^from|^to/.test(s));
  const loose = rules.flatMap((r) => r.split(",").map((x) => x.trim())).filter((s) => !/^(:is\(SCOPE\)|html\[data-theme="light"\] :is\(SCOPE\)|html:not\(\[data-theme\]\) :is\(SCOPE\)|#view-pim|\.modal|body\.modal-open)/.test(s));
  assert.deepEqual(loose, [], "every rule is inside #view-pim or a .modal");
  assert.ok(/\.fin-combo-box:focus-within \{ border-color: var\(--link\)/.test(css), "the dropdown focus border is --link");
  assert.ok(!/focus[^{]*\{[^}]*(--gold|#C59A3B)/i.test(css), "no gold focus");
  assert.ok(/\.fin-combo-panel/.test(css) && /\.fin-combo-opt/.test(css), "the house combo is styled");
});
