/* The Subscriber Product education authoring (ClickUp z8uq9mn2c9, education.js: /product-education/ and /product-education/edit/?id=). Driven like training.test.mjs: the real
   scripts run in a vm with the stand-in document from dom.mjs and a recorded fetch that plays the owner API of apps/education. Fake data only; no health or product claims. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "./dom.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const read = (f) => fs.readFileSync(path.join(ROOT, "assets", f), "utf8");
const HTML = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const A = "site_aaaaaaaaaaaaaaaaaaaa";
const P = `/sites/${A}/product-articles/`;
const tick = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 12; i++) await tick(); };
const BLOB = "https://abc123.public.blob.vercel-storage.com/education/a.png";
const err = (status, code, message, fields) => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
const ok = (body, status = 200) => ({ status, body });

const PRODUCTS = [{ id: "p1", code: "A1", name: "Sample Product A", category: "barley" }, { id: "p2", code: "B1", name: "Sample Product B", category: "drinks" }];
const article = (id, over = {}) => ({
  id, product: { id: "p1", code: "A1", name: "Sample Product A", category: "barley" }, title: "Sample title " + id, summary: "Sample summary", cover_url: null, body: [],
  status: "published", sort_order: 1, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T03:00:00Z", ...over,
});

function boot({ view = "edu", articles = [], off = null, search = "" } = {}) {
  const doc = makeDocument(), calls = [], toasts = [], went = [], combos = [];
  const make = doc.createElement;
  doc.createElement = (tag) => { const n = make(tag); n.replaceChild = (fresh, old) => { n.insertBefore(fresh, old); n.removeChild(old); return old; }; return n; };
  const page = doc.body.appendChild(doc.createElement("div"));
  for (const id of ["edu-root", "edue-root", "edu-live", "h-edu-edit"]) { const n = doc.createElement("div"); n.setAttribute("id", id); page.appendChild(n); }
  const nav = [0, 1, 2].map(() => { const a = doc.createElement("a"); a.setAttribute("data-edu-nav", ""); a.hidden = true; page.appendChild(a); return a; });
  doc.querySelectorAll = (sel) => (sel === "[data-edu-nav]" ? nav : []);
  const s = { articles: articles.map((a) => ({ ...a })), off, next: 100, imageAnswer: null, coverAnswer: null, answer: null, imageN: 0 };
  const fetch = (url, opts) => {
    const p = url.replace("http://api.test/v1", "");
    const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
    const body = opts.body && !isForm ? JSON.parse(opts.body) : null;
    calls.push({ method: opts.method, path: p, body, form: isForm ? opts.body : null });
    let a = err(404, "not_found", "Not found.");
    const rest = p.startsWith(P) ? p.slice(P.length) : null, seg = rest ? rest.split("/").filter(Boolean) : [];
    if (opts.method === "GET" && p === "/sites/") a = ok({ items: [{ id: A, template: "sante" }], next_cursor: null });
    else if (opts.method === "GET" && p === `/sites/${A}/catalog/products/`) a = ok({ products: PRODUCTS });
    else if (s.off && rest !== null) a = s.off;
    else if (rest === "" && opts.method === "GET") a = ok({ articles: s.articles });
    else if (rest === "" && opts.method === "POST") a = s.answer || (() => { const c = article("art_" + ++s.next, { ...body, product: PRODUCTS.find((x) => x.id === body.product_id), sort_order: body.sort_order || 9 }); s.articles.push(c); return ok(c, 201); })();
    else if (seg.length === 1 && opts.method === "PATCH") { const c = s.articles.find((x) => x.id === seg[0]); a = s.answer || (c ? (Object.assign(c, body, body.product_id ? { product: PRODUCTS.find((x) => x.id === body.product_id) } : {}), ok(c)) : a); }
    else if (seg.length === 1 && opts.method === "DELETE") { s.articles = s.articles.filter((x) => x.id !== seg[0]); a = ok({ status: "deleted" }); }
    else if (seg[1] === "cover") { const c = s.articles.find((x) => x.id === seg[0]); a = s.coverAnswer || (c.cover_url = opts.method === "POST" ? BLOB : null, ok(c)); }
    else if (seg[1] === "images" && opts.method === "POST") a = s.imageAnswer || ok({ image_key: "k" + ++s.imageN, image_url: BLOB }, 201);
    return Promise.resolve({ ok: a.status >= 200 && a.status < 300, status: a.status, json: () => Promise.resolve(a.body) });
  };
  const winOn = {};
  const window = { NO_CONFIG: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" }, addEventListener: (t, f) => { (winOn[t] = winOn[t] || []).push(f); }, removeEventListener() {}, innerHeight: 800 };
  window.NOProducts = { combo(sel, label) { combos.push({ id: sel.id, label, parent: !!sel.parentNode }); } };
  const storage = { getItem: () => null, removeItem() {}, setItem() {} };
  const location = { search, pathname: "/product-education/", replace() {}, assign(u) { went.push(u); } };
  const history = { replaced: [], replaceState(a, b, u) { this.replaced.push(u); } };
  const context = vm.createContext({ window, document: doc, location, history, console, URLSearchParams, Promise, setTimeout, clearTimeout, Intl, Date, URL, FormData, File, Blob,
    localStorage: storage, sessionStorage: storage, requestAnimationFrame() {}, fetch });
  vm.runInContext(read("js/app.js"), context, { filename: "app.js" });
  vm.runInContext(read("js/education.js"), context, { filename: "education.js" });
  window.NODash.toast = (title, text) => toasts.push(title + ": " + text);
  window.NODash.go = (u) => went.push(u);
  const $ = (id) => doc.getElementById(id);
  const all = (n, c) => n.all((x) => x.classList.contains(c));
  const buttons = (n) => n.all((x) => x.tagName === "BUTTON");
  const root = () => $({ edu: "edu-root", "edu-edit": "edue-root" }[view]);
  return { doc, calls, toasts, went, s, $, all, buttons, nav, window, root, combos, history,
    list: () => calls.map((c) => c.method + " " + c.path),
    press: (n, label) => buttons(n).find((b) => b.textContent === label || b.getAttribute("aria-label") === label),
    async open() { window.NOEducation.show(view); await settle(); },
    async click(node) { node.fire("click"); await settle(); },
    set(id, v) { $(id).value = v; } };
}
const rowOf = (d, id) => d.root().all((n) => n.getAttribute("data-article") === id)[0];
const chips = (n) => n.all((x) => x.classList.contains("chip")).map((c) => c.textContent);
const links = (n) => n.all((x) => x.tagName === "A").map((a) => [a.textContent, a.getAttribute("href")]);
const file = (type = "image/png", size = 10) => ({ type, size, name: "x" });
/* The helpers live in the script's own vm realm: their objects are cloned so deepEqual compares plain data. */
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const utilOf = (d) => new Proxy(d.window.NOEducation.util, { get: (t, k) => (typeof t[k] === "function" ? (...a) => clone(t[k](...a)) : t[k]) });

/* ---------- pure helpers ---------- */

test("buildArticle: product, title, summary, order and every block are checked; the body is sent as the API takes it", () => {
  const d = boot(), u = utilOf(d);
  const good = { product: "p1", title: "  Sample title ", summary: " s ", status: "published", order: "2", blocks: [{ type: "heading", text: " Sample heading " }, { type: "text", text: "Sample text" }, { type: "image", key: "k1", alt: " a ", caption: "" }] };
  const r = u.buildArticle(good);
  assert.deepEqual(r.fields, { product_id: "p1", title: "Sample title", summary: "s", status: "published", sort_order: 2 });
  assert.deepEqual(r.blocks.map((b) => b.out), [{ type: "heading", text: "Sample heading" }, { type: "text", text: "Sample text" }, { type: "image", image_key: "k1", alt: "a", caption: "" }]);
  assert.equal(u.buildArticle({ ...good, order: "" }).fields.sort_order, undefined, "a blank order is not sent");
  assert.equal(u.buildArticle({ ...good, status: "x" }).fields.status, "draft");
  const bad = u.buildArticle({ product: "", title: " ", summary: "x".repeat(201), status: "draft", order: "0", blocks: [] });
  assert.deepEqual(Object.keys(bad.errors).sort(), ["order", "product", "summary", "title"]);
  assert.equal(u.buildArticle({ ...good, title: "x".repeat(121) }).errors.title, "Keep it to 120 characters.");
  assert.equal(u.buildArticle({ ...good, order: "1000" }).errors.order, "Use a whole number from 1 to 999.");
  const bl = u.buildArticle({ ...good, blocks: [{ type: "heading", text: " " }, { type: "text", text: "y".repeat(5001) }, { type: "image", key: "", alt: "", caption: "", hasFile: false }, { type: "image", key: "", alt: "z".repeat(201), caption: "", hasFile: true }] });
  assert.deepEqual(bl.blockErrors.map((e) => e.index + e.field), ["0text", "1text", "2file", "3alt"]);
  assert.equal(u.buildArticle({ ...good, blocks: Array.from({ length: 41 }, () => ({ type: "text", text: "t" })) }).errors.body, "An article can have up to 40 blocks.");
  const pending = u.buildArticle({ ...good, blocks: [{ type: "image", key: "", alt: "p", caption: "c", hasFile: true }] });
  assert.deepEqual(pending.blocks.map((b) => [b.pending, b.out]), [[true, null]]);
  for (const k of Object.keys(r.fields)) assert.notEqual(r.fields[k], null, "no null is ever sent");
});

test("moved and renumber: one place up or down inside the visible rows; only the changed orders are patched", () => {
  const d = boot(), u = utilOf(d);
  assert.deepEqual(u.moved(["a", "b", "c"], ["a", "b", "c"], "b", -1), ["b", "a", "c"]);
  assert.deepEqual(u.moved(["a", "x", "b"], ["a", "b"], "b", -1), ["b", "x", "a"]);
  assert.equal(u.moved(["a", "b"], ["a", "b"], "a", -1), null);
  assert.equal(u.moved(["a", "b"], ["a", "b"], "b", 1), null);
  const list = [article("a", { sort_order: 1 }), article("b", { sort_order: 2 }), article("c", { sort_order: 3 })];
  assert.deepEqual(u.renumber(list, ["b", "a", "c"]), [{ id: "b", sort_order: 1 }, { id: "a", sort_order: 2 }]);
  assert.deepEqual(u.renumber([article("a", { sort_order: 5 }), article("b", { sort_order: 5 })], ["a", "b"]), [{ id: "a", sort_order: 1 }, { id: "b", sort_order: 2 }]);
});

test("filterArticles, pictureError, queryId, statusChip", () => {
  const d = boot(), u = utilOf(d);
  const list = [article("a"), article("b", { product: { id: "p2", name: "B" }, status: "draft" })];
  assert.deepEqual(u.filterArticles(list, "p2", "").map((a) => a.id), ["b"]);
  assert.deepEqual(u.filterArticles(list, "", "published").map((a) => a.id), ["a"]);
  assert.equal(u.filterArticles(list, "", "").length, 2);
  assert.equal(u.pictureError(file("image/gif")), "Use a JPEG, PNG or WebP picture.");
  assert.equal(u.pictureError(file("image/png", 2 * 1024 * 1024 + 1)), "The picture is over 2 MB. Choose a smaller one.");
  assert.equal(u.pictureError(file("image/webp", 2 * 1024 * 1024)), "");
  assert.equal(u.queryId("?id=art_1&site=x"), "art_1");
  assert.equal(u.queryId("?id=../x"), "");
  assert.deepEqual(u.statusChip({ status: "draft" }), ["neutral", "Draft"]);
  assert.deepEqual(u.statusChip({ status: "published" }), ["ok", "Published"]);
});

test("a new article starts last: its Order field holds one after the highest, so it never ties with another", async () => {
  const d = boot({ view: "edu-edit", articles: [article("a1", { sort_order: 1 }), article("a2", { sort_order: 7 })] }); await d.open();
  assert.equal(d.$("edu-order").value, "8");
  assert.equal(utilOf(d).nextOrder([]), 1);
  assert.equal(utilOf(d).nextOrder([{ sort_order: 999 }]), 999);
});

/* ---------- the list ---------- */

test("the list: rows with cover, status and product chips, order and Edit / up / down / Delete; Add article; house dropdown filters", async () => {
  const d = boot({ articles: [article("a1", { cover_url: BLOB }), article("a2", { sort_order: 2, status: "draft", product: PRODUCTS[1] })] });
  await d.open();
  assert.deepEqual(d.list(), ["GET /sites/", `GET ${P}`, `GET /sites/${A}/catalog/products/`].sort((x, y) => d.list().indexOf(x) - d.list().indexOf(y)));
  const r1 = rowOf(d, "a1"), r2 = rowOf(d, "a2");
  assert.deepEqual(chips(r1), ["Published", "Sample Product A"]);
  assert.deepEqual(chips(r2), ["Draft", "Sample Product B"]);
  assert.ok(r1.all((n) => n.tagName === "IMG" && n.getAttribute("src") === BLOB).length === 1);
  assert.ok(r1.textContent.includes("Order 1 · Updated Dec 1, 2026"));
  assert.deepEqual(links(r1), [["Edit", "/product-education/edit/?id=a1"]]);
  assert.ok(d.press(r1, "Move up").disabled && !d.press(r1, "Move down").disabled);
  assert.ok(!d.press(r2, "Move up").disabled && d.press(r2, "Move down").disabled);
  assert.ok(d.press(r1, "Delete"));
  assert.deepEqual(links(d.root()).filter(([t]) => t === "Add article"), [["Add article", "/product-education/edit/"]]);
  assert.ok(d.root().textContent.includes("2 articles · 1 published"));
  assert.deepEqual(d.combos.map((c) => c.id + ":" + c.label + ":" + c.parent), ["edu-f-product:Filter by product:true", "edu-f-status:Filter by status:true"]);
  // The status filter hides the draft
  const status = d.$("edu-f-status"); status.value = "published"; status.fire("change");
  assert.ok(rowOf(d, "a1") && !rowOf(d, "a2"));
  d.$("edu-f-product").value = "p2"; d.$("edu-f-product").fire("change");
  assert.ok(d.root().textContent.includes("No articles match these filters."));
});

test("the list: no articles says so; Move down patches only the orders that change", async () => {
  const empty = boot(); await empty.open();
  assert.ok(empty.root().textContent.includes("No articles yet. Add your first one."));
  assert.equal(empty.root().all((n) => n.getAttribute("id") === "edu-f-product").length, 0, "no filters without articles");
  const d = boot({ articles: [article("a1", { sort_order: 1 }), article("a2", { sort_order: 2 }), article("a3", { sort_order: 3 })] });
  await d.open();
  await d.click(d.press(rowOf(d, "a1"), "Move down"));
  assert.deepEqual(d.list().slice(3), [`PATCH ${P}a2/`, `PATCH ${P}a1/`].sort((x, y) => d.list().slice(3).indexOf(x) - d.list().slice(3).indexOf(y)));
  assert.deepEqual(d.calls.filter((c) => c.method === "PATCH").map((c) => [c.path.slice(P.length), c.body]).sort(), [[ "a1/", { sort_order: 2 }], ["a2/", { sort_order: 1 }]]);
  assert.deepEqual(d.root().all((n) => n.getAttribute("data-article")).map((n) => n.getAttribute("data-article")), ["a2", "a1", "a3"]);
});

test("Delete asks first, then deletes; Keep cancels", async () => {
  const d = boot({ articles: [article("a1"), article("a2", { sort_order: 2 })] });
  await d.open();
  await d.click(d.press(rowOf(d, "a1"), "Delete"));
  assert.ok(d.press(rowOf(d, "a1"), "Yes, delete") && d.press(rowOf(d, "a1"), "Keep"));
  await d.click(d.press(rowOf(d, "a1"), "Keep"));
  assert.ok(d.press(rowOf(d, "a1"), "Delete") && !d.calls.some((c) => c.method === "DELETE"));
  await d.click(d.press(rowOf(d, "a1"), "Delete"));
  await d.click(d.press(rowOf(d, "a1"), "Yes, delete"));
  assert.ok(d.calls.some((c) => c.method === "DELETE" && c.path === `${P}a1/`));
  assert.ok(!rowOf(d, "a1") && rowOf(d, "a2"));
  assert.deepEqual(d.toasts, ["Deleted: The article was deleted."]);
});

/* ---------- probe and gates ---------- */

test("probe shows the Product Information links only when the articles read answers 200", async () => {
  const d = boot();
  d.window.NOEducation.probe(); await settle();
  assert.deepEqual(d.list(), ["GET /sites/", `GET ${P}`]);
  assert.deepEqual(d.nav.map((n) => n.hidden), [false, false, false]);
  const off = boot({ off: err(404, "not_found", "Not found.") });
  off.window.NOEducation.probe(); await settle();
  assert.deepEqual(off.nav.map((n) => n.hidden), [true, true, true]);
});

test("a 404 on either page says Product Information is not available yet and keeps the links hidden", async () => {
  for (const view of ["edu", "edu-edit"]) {
    const d = boot({ view, off: err(404, "not_found", "Not found.") }); await d.open();
    assert.ok(d.root().textContent.includes("Product Information is not available yet"), view);
    assert.deepEqual(d.nav.map((n) => n.hidden), [true, true, true]);
  }
  const e = boot({ view: "edu-edit", articles: [article("a1")], search: "?id=zzz" }); await e.open();
  assert.ok(e.root().textContent.includes("We can’t find that article"));
});

/* ---------- the editor ---------- */

test("a new article: house dropdowns, the three starter buttons; Save creates it with the typed fields and no null", async () => {
  const d = boot({ view: "edu-edit" }); await d.open();
  assert.deepEqual(d.combos.map((c) => c.id), ["edu-product", "edu-status"]);
  assert.ok(d.combos.every((c) => c.parent), "each select is in the page before it becomes a combo");
  for (const label of ["+ Heading", "+ Text", "+ Picture", "Save", "Preview as member"]) assert.ok(d.press(d.root(), label), label);
  assert.deepEqual(links(d.root()).filter(([t]) => t === "Cancel"), [["Cancel", "/product-education/"]]);
  // Nothing chosen yet: the form says what is missing and sends nothing
  await d.click(d.press(d.root(), "Save"));
  assert.equal(d.calls.filter((c) => c.method === "POST").length, 0);
  assert.ok(d.$("edu-product-err").textContent === "Choose a product." && !d.$("edu-product-err").hidden);
  assert.ok(d.$("edu-title-err").textContent === "Enter a title.");
  d.set("edu-product", "p2"); d.set("edu-title", "  Sample new title "); d.set("edu-summary", "Sample summary"); d.set("edu-status", "published");
  await d.click(d.press(d.root(), "+ Heading")); await d.click(d.press(d.root(), "+ Text"));
  const [h1, t1] = d.root().all((n) => n.getAttribute("name") === "text");
  h1.value = "Sample heading"; t1.value = "Sample text\n\nSecond paragraph";
  await d.click(d.press(d.root(), "Save"));
  const post = d.calls.filter((c) => c.method === "POST");
  assert.equal(post.length, 1);
  assert.equal(post[0].path, P);
  assert.deepEqual(post[0].body, { product_id: "p2", title: "Sample new title", summary: "Sample summary", status: "published", body: [{ type: "heading", text: "Sample heading" }, { type: "text", text: "Sample text\n\nSecond paragraph" }], sort_order: 1 });
  assert.deepEqual(d.history.replaced, ["/product-education/edit/?id=art_101"]);
  assert.deepEqual(d.toasts, ["Saved: The article was saved."]);
  assert.ok(d.root().textContent.includes("Edit article"));
});

test("a picture block: the article is created as a draft first, the picture uploaded, then the full body and the chosen status saved", async () => {
  const d = boot({ view: "edu-edit" }); await d.open();
  d.set("edu-product", "p1"); d.set("edu-title", "Sample title"); d.set("edu-status", "published");
  await d.click(d.press(d.root(), "+ Text")); await d.click(d.press(d.root(), "+ Picture"));
  d.root().all((n) => n.getAttribute("name") === "text")[0].value = "Sample text";
  const pic = d.root().all((n) => n.getAttribute("name") === "file").find((n) => n.getAttribute("id") && n.getAttribute("id").startsWith("edu-b"));
  pic.files = [file()];
  d.root().all((n) => n.getAttribute("name") === "alt")[0].value = "Sample picture";
  await d.click(d.press(d.root(), "Save"));
  assert.deepEqual(d.list().slice(3), ["POST " + P, `POST ${P}art_101/images/`, `PATCH ${P}art_101/`]);
  const [post, up, patch] = d.calls.slice(3);
  assert.equal(post.body.status, "draft", "members never see the half-built article");
  assert.deepEqual(post.body.body, [{ type: "text", text: "Sample text" }]);
  assert.ok(up.form instanceof FormData && up.form.get("file"));
  assert.deepEqual(patch.body, { product_id: "p1", title: "Sample title", summary: "", status: "published", body: [{ type: "text", text: "Sample text" }, { type: "image", image_key: "k1", alt: "Sample picture", caption: "" }], sort_order: 1 });
  assert.deepEqual(d.toasts, ["Saved: The article was saved."]);
});

test("a failed picture upload keeps the created article: the next Save does not create a second one", async () => {
  const d = boot({ view: "edu-edit" }); await d.open();
  d.set("edu-product", "p1"); d.set("edu-title", "Sample title");
  await d.click(d.press(d.root(), "+ Picture"));
  d.root().all((n) => n.getAttribute("name") === "file").find((n) => n.getAttribute("id") && n.getAttribute("id").startsWith("edu-b")).files = [file()];
  d.s.imageAnswer = err(503, "image_store_not_configured", "No store.");
  await d.click(d.press(d.root(), "Save"));
  assert.ok(d.toasts[0].startsWith("That did not work: Picture upload is not set up yet."));
  d.s.imageAnswer = null;
  await d.click(d.press(d.root(), "Save"));
  assert.equal(d.calls.filter((c) => c.method === "POST" && c.path === P).length, 1);
  assert.ok(d.calls.some((c) => c.method === "PATCH" && c.path === `${P}art_101/`));
});

test("editing: the form shows the saved article and its blocks; Save patches the changes, replaces the cover and removes none unasked", async () => {
  const a = article("a1", { cover_url: BLOB, body: [{ type: "heading", text: "H" }, { type: "image", image_key: "k9", image_url: BLOB, alt: "alt", caption: "cap" }, { type: "text", text: "T" }], sort_order: 3 });
  const d = boot({ view: "edu-edit", articles: [a], search: "?id=a1" }); await d.open();
  assert.equal(d.$("edu-title").value, "Sample title a1");
  assert.equal(d.$("edu-product").value, "p1");
  assert.equal(d.$("edu-order").value, "3");
  assert.deepEqual(d.root().all((n) => n.hasAttribute("data-type")).map((n) => n.getAttribute("data-type")), ["heading", "image", "text"]);
  assert.ok(d.root().textContent.includes("A picture is attached.") && d.root().textContent.includes("Replace cover image"));
  // reorder: move the text block up above the picture; remove the heading
  const blocks = d.root().all((n) => n.hasAttribute("data-type"));
  await d.click(d.press(blocks[2], "Move block up"));
  await d.click(d.press(blocks[0], "Remove block"));
  d.set("edu-title", "Sample changed");
  d.$("edu-file").files = [file("image/webp")];
  await d.click(d.press(d.root(), "Save"));
  const patch = d.calls.find((c) => c.method === "PATCH");
  assert.deepEqual(patch.body, { product_id: "p1", title: "Sample changed", summary: "Sample summary", status: "published", body: [{ type: "text", text: "T" }, { type: "image", image_key: "k9", alt: "alt", caption: "cap" }], sort_order: 3 });
  assert.ok(d.calls.some((c) => c.method === "POST" && c.path === `${P}a1/cover/` && c.form));
  assert.ok(!d.calls.some((c) => c.method === "DELETE"));
  assert.deepEqual(d.toasts, ["Saved: The article was saved."]);
});

test("Remove picture deletes the cover when saved; a cover over 2 MB or of the wrong type is refused before any call", async () => {
  const d = boot({ view: "edu-edit", articles: [article("a1", { cover_url: BLOB })], search: "?id=a1" }); await d.open();
  d.$("edu-file").files = [file("image/png", 3 * 1024 * 1024)];
  await d.click(d.press(d.root(), "Save"));
  assert.equal(d.$("edu-file-err").textContent, "The picture is over 2 MB. Choose a smaller one.");
  assert.equal(d.calls.filter((c) => c.method !== "GET").length, 0);
  d.$("edu-file").files = [];
  await d.click(d.press(d.root(), "Remove picture"));
  await d.click(d.press(d.root(), "Save"));
  assert.ok(d.calls.some((c) => c.method === "DELETE" && c.path === `${P}a1/cover/`));
});

test("an API 400 puts the sentence on the field; an unknown one is a toast", async () => {
  const d = boot({ view: "edu-edit", articles: [article("a1")], search: "?id=a1" }); await d.open();
  d.s.answer = err(400, "invalid_request", "Bad.", { title: ["Too long."], sort_order: ["Bad number."] });
  await d.click(d.press(d.root(), "Save"));
  assert.equal(d.$("edu-title-err").textContent, "Too long.");
  assert.equal(d.$("edu-order-err").textContent, "Bad number.");
  d.s.answer = err(500, "boom", "Server trouble.");
  await d.click(d.press(d.root(), "Save"));
  assert.deepEqual(d.toasts, ["That did not work: Server trouble."]);
});

test("Preview as member shows the article as text, never as markup, and a chosen picture waits for Save", async () => {
  const a = article("a1", { body: [{ type: "heading", text: "<b>Head</b>" }, { type: "text", text: "One\n\nTwo" }, { type: "image", image_key: "k", image_url: BLOB, alt: "Sample alt", caption: "Sample caption" }] });
  const d = boot({ view: "edu-edit", articles: [a], search: "?id=a1" }); await d.open();
  assert.ok(!d.root().textContent.includes("This is how the article reads"));
  await d.click(d.press(d.root(), "Preview as member"));
  const prev = d.root().all((n) => n.classList.contains("pe-prev"))[0];
  assert.ok(prev && prev.textContent.includes("<b>Head</b>"), "markup in the text stays text");
  assert.deepEqual(prev.all((n) => n.tagName === "P").map((p) => p.textContent).slice(0, 3), ["Sample Product A", "One", "Two"]);
  assert.equal(prev.all((n) => n.tagName === "IMG").length, 1);
  assert.ok(prev.textContent.includes("Sample caption"));
  await d.click(d.press(d.root(), "Preview as member"));
  assert.equal(d.root().all((n) => n.classList.contains("pe-prev")).length, 0);
});

/* ---------- wiring and safety ---------- */

test("wiring: dashboard.js routes, hooks and probe; the links start hidden; roots, css and script exist; the heading ids the router focuses exist", () => {
  const dash = read("js/dashboard.js");
  assert.match(dash, /"\/product-education\/": \{ view: "edu"/);
  assert.match(dash, /"\/product-education\/edit\/": \{ view: "edu-edit", nav: "edu"/);
  assert.match(dash, /"edu", "edu-edit"\]/);
  assert.match(dash, /NOEducation\.probe\(\)/);
  assert.match(dash, /ED\.hide\(shownView\)/);
  assert.match(dash, /ED\.show\(r\.view\)/);
  const links = [...HTML.matchAll(/<a\b[^>]*data-edu-nav[^>]*>/g)].map((m) => m[0]);
  assert.equal(links.length, 2);
  for (const l of links) assert.ok(/\bhidden\b/.test(l) && /href="\/product-education\/"/.test(l), l);
  for (const id of ["view-edu", "view-edu-edit", "edu-root", "edue-root", "edu-live", "h-edu", "h-edu-edit"]) assert.ok(HTML.includes('id="' + id + '"'), id);
  assert.ok(HTML.indexOf("education.js") > HTML.indexOf("assets/js/combo.js"), "combo.js (the combo) loads first");
  assert.ok(HTML.indexOf("education.js") > HTML.indexOf("assets/js/dashboard.js"));
  assert.ok(HTML.includes("assets/css/education.css"));
  assert.match(HTML, /<h3 class="sheet-label" data-edu-nav hidden>Product Information<\/h3>/);
  assert.match(read("js/combo.js"), /window\.NOProducts = \{\s*combo: combo\b/);
});

test("safety and look: no markup writes; no native select drawn bare; light-blue focus, no gold; the house dropdown rules cover both views", () => {
  const src = read("js/education.js"), css = read("css/education.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
  assert.ok(src.includes("window.NOProducts") && src.includes("P.combo"));
  assert.doesNotMatch(css, /gold|#d4a017|#c9a227|#f5c518|#ffd700/i);
  assert.match(css, /pe-block:focus-within \{ border-color: var\(--link/);
  assert.match(css, /pe-ib:focus-visible \{ outline: 2px solid var\(--link/);
  for (const sel of [".pr-combo-box:focus-within", ".pr-combo-panel", ".pr-combo-opt.is-selected"]) assert.ok(css.includes(":is(#view-edu, #view-edu-edit) " + sel), sel);
});
