/* Subscriber Product education authoring (ClickUp z8uq9mn2c9, design z8uq9mn1t0 @bd9862d; /product-education/ and /product-education/edit/?id=). The Subscriber writes the
   articles their members read on the Products page of the member dashboard. Reads and writes /sites/{id}/product-articles/ (the article: product, title, summary, cover,
   body blocks heading / text / image, status, order; pictures are multipart `file`, JPEG, PNG or WebP up to 2 MB) and reads the product picker from /sites/{id}/catalog/products/.
   A body picture can only be uploaded once the article exists, so Save creates the article first (as a draft while pictures are still to come), uploads the pictures,
   then saves the full body and the chosen status. Every string from the API reaches the page through textContent or D.el only; the preview draws text, never HTML.
   The dropdowns are the house combo() of products.js (window.NOProducts.combo). While the API answers 404 (members are off, or not a Santé site) the pages say Product
   education is not available yet and its links stay hidden (probe). Plain ES5. NOEducation.util holds the pure helpers (tests/education.test.mjs). */
(function () {
  var D = window.NODash;
  var token = 0, S = null, seq = 0;
  var TITLE_MAX = 120, SUMMARY_MAX = 200, HEAD_MAX = 200, TEXT_MAX = 5000, ALT_MAX = 200, CAP_MAX = 200, MAX_BLOCKS = 40, ORDER_MAX = 999;
  var PIC_MAX = 2 * 1024 * 1024, PIC_TYPES = ["image/jpeg", "image/png", "image/webp"];
  var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  var ROOTS = { "edu": "edu-root", "edu-edit": "edue-root" };
  var LIST_PATH = "/product-education/", EDIT_PATH = "/product-education/edit/";

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function say(text) { var l = byId("edu-live"); if (l) l.textContent = text; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function root() { return byId(ROOTS[S ? S.view : "edu"]); }
  function base() { return "/sites/" + S.site + "/product-articles/"; }
  function btn(label, kind, fn) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost") + (kind === "danger" ? " tr-danger" : ""), label);
    b.setAttribute("type", "button");
    if (fn) b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function busy(b, on) { if (!b) return; if (on) { b.setAttribute("aria-busy", "true"); b.disabled = true; } else { b.removeAttribute("aria-busy"); b.disabled = false; } }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function hasErrors(o) { for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k)) return true; } return false; }

  /* ---------- pure helpers ---------- */

  function pictureError(file) {
    if (!file) return "";
    if (PIC_TYPES.indexOf(file.type) < 0) return "Use a JPEG, PNG or WebP picture.";
    if (file.size > PIC_MAX) return "The picture is over 2 MB. Choose a smaller one.";
    return "";
  }
  /* A picture address the page may show: https, or plain http on this computer's own preview names (the local media stand-in); the CSP still decides. */
  function httpsPic(url) { return typeof url === "string" && /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?\/)/.test(url) ? url : ""; }
  function textErr(value, name, max, required) {
    var v = String(value || "").trim();
    if (required && !v) return "Enter " + name + ".";
    if (v.length > max) return "Keep it to " + max + " characters.";
    return "";
  }
  /* The editor's values as the API body, or errors. v: {product, title, summary, status, order, blocks: [{type, text, key, alt, caption, hasFile}]}.
     Returns {errors: {product|title|summary|order|body: text}, blockErrors: [{index, field, text}]} or {fields, blocks}: `fields` is the article's own keys (sent trimmed;
     sort_order only when typed), `blocks` the body blocks in order as {out, pending, index}: `out` is the block as the API takes it (an image carries its image_key),
     `pending` is a picture still to upload (no key yet), which cannot be sent until the article exists. */
  function buildArticle(v) {
    var errors = {}, blockErrors = [], title = String(v.title || "").trim(), summary = String(v.summary || "").trim(), order = String(v.order == null ? "" : v.order).trim();
    if (!v.product) errors.product = "Choose a product.";
    var e = textErr(title, "a title", TITLE_MAX, true); if (e) errors.title = e;
    e = textErr(summary, "", SUMMARY_MAX, false); if (e) errors.summary = e;
    var n = null;
    if (order !== "") { if (!/^\d{1,3}$/.test(order) || +order < 1 || +order > ORDER_MAX) errors.order = "Use a whole number from 1 to " + ORDER_MAX + "."; else n = +order; }
    var list = v.blocks || [];
    if (list.length > MAX_BLOCKS) errors.body = "An article can have up to " + MAX_BLOCKS + " blocks.";
    var blocks = [];
    list.forEach(function (b, i) {
      if (b.type === "image") {
        var alt = String(b.alt || "").trim(), cap = String(b.caption || "").trim();
        if (!b.key && !b.hasFile) blockErrors.push({ index: i, field: "file", text: "Choose a picture, or remove this block." });
        var ea = textErr(alt, "", ALT_MAX, false); if (ea) blockErrors.push({ index: i, field: "alt", text: ea });
        var ec = textErr(cap, "", CAP_MAX, false); if (ec) blockErrors.push({ index: i, field: "caption", text: ec });
        blocks.push({ index: i, pending: !b.key, out: b.key ? { type: "image", image_key: b.key, alt: alt, caption: cap } : null, alt: alt, caption: cap });
      } else {
        var t = String(b.text || "").trim(), max = b.type === "heading" ? HEAD_MAX : TEXT_MAX;
        var et = textErr(t, b.type === "heading" ? "the heading" : "the text", max, true);
        if (et) blockErrors.push({ index: i, field: "text", text: et + (/^Enter/.test(et) ? " Or remove this block." : "") });
        blocks.push({ index: i, pending: false, out: { type: b.type, text: t } });
      }
    });
    if (hasErrors(errors) || blockErrors.length) return { errors: errors, blockErrors: blockErrors };
    var fields = { product_id: v.product, title: title, summary: summary, status: v.status === "published" ? "published" : "draft" };
    if (n !== null) fields.sort_order = n;
    return { fields: fields, blocks: blocks };
  }
  /* Moves item `id` one place up (-1) or down (+1) inside the visible ids, leaving the hidden ones where they are; returns the whole list of ids in the new order, or null. */
  function moved(all, visible, id, dir) {
    var at = visible.indexOf(id), to = at + dir;
    if (at < 0 || to < 0 || to >= visible.length) return null;
    var a = all.indexOf(visible[at]), b = all.indexOf(visible[to]);
    if (a < 0 || b < 0) return null;
    var out = all.slice(); out[a] = visible[to]; out[b] = visible[at];
    return out;
  }
  /* The PATCH bodies that make the order of `ids` the articles' sort_order (1, 2, 3 ...): [{id, sort_order}] only for the ones that change. */
  function renumber(articles, ids) {
    var by = {}; articles.forEach(function (a) { by[a.id] = a; });
    var out = [];
    ids.forEach(function (id, k) { if (by[id] && by[id].sort_order !== k + 1) out.push({ id: id, sort_order: k + 1 }); });
    return out;
  }
  function filterArticles(list, product, status) {
    return list.filter(function (a) { return (!product || (a.product && a.product.id === product)) && (!status || a.status === status); });
  }
  function upsert(list, x) {
    var out = [], found = false;
    list.forEach(function (y) { if (y.id === x.id) { out.push(x); found = true; } else out.push(y); });
    if (!found) out.push(x);
    return out;
  }
  function statusChip(a) { return a.status === "published" ? ["ok", "Published"] : ["neutral", "Draft"]; }
  function whenText(iso) {
    var t = iso ? new Date(iso) : null;
    if (!t || isNaN(t.getTime())) return "";
    return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" }).format(t);
  }
  function queryId(search) { var m = /[?&]id=([^&#]*)/.exec(search == null ? location.search : search); return m && ID_RE.test(m[1]) ? m[1] : ""; }
  /* The order a new article takes: one after the highest in the list (1 when empty), capped at the field's maximum. */
  function nextOrder(list) {
    var top = 0; (list || (S && S.articles) || []).forEach(function (a) { if (a && typeof a.sort_order === "number" && a.sort_order > top) top = a.sort_order; });
    return Math.min(top + 1, ORDER_MAX);
  }
  function summaryChip(list) {
    var p = list.filter(function (a) { return a.status === "published"; }).length;
    return plural(list.length, "article", "articles") + " · " + p + " published";
  }

  /* ---------- load ---------- */

  function siteQuery() { var m = /[?&]site=(site_[0-9a-z]{20})/.exec(location.search); return m ? "site=" + m[1] : ""; }
  function href(path, extra) {
    var q = [];
    if (extra) q.push(extra);
    if (S && S.site && siteQuery()) q.push(siteQuery());
    return path + (q.length ? "?" + q.join("&") : "");
  }
  function link(label, to, cls) { return D.el("a", { "class": cls || "tr-link", href: to }, label); }
  function go(to) { if (D.go) D.go(to); else location.assign(to); }
  function setNav(on) { Array.prototype.forEach.call(document.querySelectorAll("[data-edu-nav]"), function (n) { n.hidden = !on; }); }

  function show(view) {
    var mine = ++token, r = clear(byId(ROOTS[view]));
    S = { view: view, site: null, articles: [], products: [], article: null, id: "", confirm: "", fp: "", fs: "", f: {}, blocks: [], cover: null, preview: false };
    r.setAttribute("aria-busy", "true");
    add(r, h("p", "tr-meta", "Loading…"));
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== token || res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!res.ok) { failedPanel(); return; }
      if (!sites.length) { unavailable(); return; }
      S.site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      read(mine);
    });
  }
  function hide() { token++; S = null; say(""); ["edu-root", "edue-root"].forEach(function (id) { var r = byId(id); if (r) clear(r); }); }
  function read(mine) {
    var view = S.view;
    Promise.all([D.call("GET", base(), null, true), D.call("GET", "/sites/" + S.site + "/catalog/products/", null, true)]).then(function (all) {
      if (mine !== token || !S) return;
      var res = all[0], cat = all[1];
      if (res.status === 401 || cat.status === 401) return;
      if (res.status === 404) { unavailable(); return; }
      if (!res.ok) { failedPanel(res.status === 403 ? msgOf(res, "") : ""); return; }
      S.articles = Array.isArray(res.data && res.data.articles) ? res.data.articles : [];
      S.products = cat.ok && Array.isArray(cat.data && cat.data.products) ? cat.data.products : [];
      if (view === "edu-edit") {
        var id = queryId();
        if (id) {
          S.article = S.articles.filter(function (a) { return a.id === id; })[0] || null;
          if (!S.article) { missingArticle(); return; }
          S.id = id;
        }
      }
      render(); setNav(true);
    });
  }
  function probe() {
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!sites.length) return;
      var site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      D.call("GET", "/sites/" + site + "/product-articles/", null, true).then(function (r) { if (r.ok) setNav(true); });
    });
  }

  function card(id, title, chip) {
    var s = h("section", "tr-card"); s.setAttribute("aria-labelledby", "edu-h-" + id);
    var t = h("h2", "tr-h2", title); t.setAttribute("id", "edu-h-" + id);
    add(s, add(h("div", "tr-head"), t, chip ? h("span", "chip chip-" + chip[0], chip[1]) : null));
    return s;
  }
  function failedPanel(extra) {
    var r = clear(root()); r.removeAttribute("aria-busy");
    var s = card("err", "We couldn’t load Product Information");
    s.setAttribute("role", "alert");
    var view = S ? S.view : "edu";
    add(s, h("p", "tr-lead", extra || "Check your connection and try again. Nothing was changed."), btn("Try again", "ghost", function () { show(view); }));
    r.appendChild(s);
    setNav(false);
  }
  function unavailable() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    r.appendChild(add(card("off", "Product Information is not available yet"), h("p", "tr-lead", "It is not open for this site right now. Nothing is wrong with your account.")));
    setNav(false);
  }
  function missingArticle() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    r.appendChild(add(card("gone", "We can’t find that article"), h("p", "tr-lead", "It may have been deleted."), link("Back to your articles", href(LIST_PATH), "no-btn no-btn-ghost")));
  }
  function render() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    if (S.view === "edu") renderList(r); else renderEditor(r);
  }

  /* ---------- the house dropdown ---------- */

  /* A <select> drawn as the house dropdown (products.js combo()); without it the native select stays (still works). */
  function house(sel, label) {
    var P = window.NOProducts;
    if (P && typeof P.combo === "function") P.combo(sel, label, { blankEmpty: false });
    return sel;
  }
  function selectOf(id, options, value) {
    var sel = D.el("select", { id: id, "class": "pr-input pr-select" });
    options.forEach(function (o) { var op = D.el("option", { value: o[0] }, o[1]); if (o[0] === value) op.selected = true; sel.appendChild(op); });
    sel.value = value;
    return sel;
  }
  function productOptions(blank, current) {
    var seen = {}, out = [[ "", blank ]];
    S.products.forEach(function (p) { if (p && typeof p.id === "string" && typeof p.name === "string") { seen[p.id] = true; out.push([p.id, p.name]); } });
    if (current && !seen[current.id]) out.push([current.id, current.name]);
    return out;
  }

  /* ---------- /product-education/: the list ---------- */

  function renderList(r) {
    var s = card("list", "Articles", [ "neutral", summaryChip(S.articles) ]);
    add(s, h("p", "tr-lead", "Write what each product is, what it is for and how to use it. Members read these articles, then order in the Santé Mobile App. Only published articles show to members."));
    add(s, add(h("div", "tr-actions"), link("Add article", href(EDIT_PATH), "no-btn no-btn-primary")));
    var box = h("div", "pe-rows");
    if (S.articles.length) {
      var f = h("div", "pe-filters");
      var pOpts = productOptions("All products", null).filter(function (o) { return !o[0] || S.articles.some(function (a) { return a.product && a.product.id === o[0]; }); });
      var ps = selectOf("edu-f-product", pOpts, S.fp), ss = selectOf("edu-f-status", [["", "All status"], ["published", "Published"], ["draft", "Draft"]], S.fs);
      var again = function () { S.fp = ps.value; S.fs = ss.value; S.confirm = ""; drawRows(box); };
      ps.addEventListener("change", again); ss.addEventListener("change", again);
      [["edu-f-product", "Product", ps, "Filter by product"], ["edu-f-status", "Status", ss, "Filter by status"]].forEach(function (x) {
        var w = h("div", "pe-filter"), lab = h("label", "tr-label", x[1]); lab.setAttribute("for", x[0]);
        add(w, lab, x[2]); house(x[2], x[3]); f.appendChild(w); /* the combo needs its select in the page first */
      });
      s.appendChild(f);
    }
    s.appendChild(box);
    drawRows(box);
    r.appendChild(s);
  }
  function drawRows(box) {
    clear(box);
    if (!S.articles.length) { box.appendChild(h("p", "tr-meta", "No articles yet. Add your first one.")); return; }
    var rows = filterArticles(S.articles, S.fp, S.fs), all = S.articles.map(function (a) { return a.id; }), vis = rows.map(function (a) { return a.id; });
    if (!rows.length) { box.appendChild(h("p", "tr-meta", "No articles match these filters.")); return; }
    var ul = h("ul", "tr-list");
    rows.forEach(function (a, i) { ul.appendChild(articleRow(a, i, rows.length, all, vis, box)); });
    box.appendChild(ul);
  }
  function svg(path) {
    var ns = "http://www.w3.org/2000/svg", n = document.createElementNS ? document.createElementNS(ns, "svg") : D.el("svg", {});
    ["viewBox:0 0 24 24", "width:18", "height:18", "fill:none", "stroke:currentColor", "stroke-width:2", "stroke-linecap:round", "stroke-linejoin:round", "aria-hidden:true", "focusable:false"].forEach(function (p) { var kv = p.split(":"); n.setAttribute(kv[0], kv[1]); });
    var pa = document.createElementNS ? document.createElementNS(ns, "path") : D.el("path", {}); pa.setAttribute("d", path); n.appendChild(pa);
    return n;
  }
  function iconBtn(label, path, fn, disabled, cls) {
    var b = h("button", cls || "no-btn no-btn-ghost"); b.setAttribute("type", "button"); b.setAttribute("aria-label", label); b.appendChild(svg(path));
    if (disabled) b.disabled = true;
    b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function articleRow(a, i, n, all, vis, box) {
    var li = h("li", "tr-row"), st = statusChip(a), pic = httpsPic(a.cover_url);
    li.setAttribute("data-article", a.id);
    if (pic) li.appendChild(D.el("img", { "class": "tr-thumb", src: pic, alt: "", width: "96", height: "96", loading: "lazy" }));
    var head = add(h("div", "tr-row-head"), h("span", "chip chip-" + st[0], st[1]), a.product && a.product.name ? h("span", "chip chip-info", a.product.name) : null);
    var main = add(h("div", "tr-row-main"), head, h("h3", "tr-row-title", a.title));
    if (a.summary) main.appendChild(h("p", "tr-row-body", a.summary));
    var when = whenText(a.updated_at);
    main.appendChild(h("p", "tr-meta", "Order " + a.sort_order + (when ? " · Updated " + when : "")));
    var acts = h("div", "tr-row-actions");
    acts.appendChild(link("Edit", href(EDIT_PATH, "id=" + encodeURIComponent(a.id)), "no-btn no-btn-ghost"));
    acts.appendChild(iconBtn("Move up", "M6 15l6-6 6 6", function (b) { move(b, a, -1, all, vis, box); }, i === 0));
    acts.appendChild(iconBtn("Move down", "M6 9l6 6 6-6", function (b) { move(b, a, 1, all, vis, box); }, i === n - 1));
    if (S.confirm === a.id) {
      acts.appendChild(btn("Yes, delete", "danger", function (b) { remove(b, a, box); }));
      acts.appendChild(btn("Keep", "ghost", function () { S.confirm = ""; drawRows(box); }));
    } else acts.appendChild(btn("Delete", "danger", function () { S.confirm = a.id; drawRows(box); }));
    return add(li, main, acts);
  }
  function move(b, a, dir, all, vis, box) {
    var next = moved(all, vis, a.id, dir);
    if (!next) return;
    var changes = renumber(S.articles, next), mine = token;
    if (!changes.length) return;
    busy(b, true);
    /* One after the other: each answer is the article as saved, and a stale or parallel write cannot undo another. Stops at the first refusal. */
    var done = [];
    changes.reduce(function (p, c) {
      return p.then(function () {
        if (done.length && !done[done.length - 1].ok) return null;
        return D.call("PATCH", base() + c.id + "/", { sort_order: c.sort_order }, true).then(function (x) { done.push(x); });
      });
    }, Promise.resolve()).then(function () {
      var all2 = done;
      if (mine !== token || !S) return;
      if (all2.some(function (x) { return x.status === 401; })) return;
      var bad = all2.filter(function (x) { return !x.ok; })[0];
      if (bad) { D.toast("That did not work", msgOf(bad, "We could not change the order. Please try again."), "error"); show("edu"); return; }
      var by = {}; all2.forEach(function (x) { if (x.data && x.data.id) by[x.data.id] = x.data; });
      var map = {}; S.articles.forEach(function (x) { map[x.id] = by[x.id] || x; });
      S.articles = next.map(function (id) { return map[id]; });
      drawRows(box); say("Order changed.");
    });
  }
  function remove(b, a, box) {
    var mine = token; busy(b, true);
    D.call("DELETE", base() + a.id + "/", null, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not delete the article. Please try again."), "error"); return; }
      S.articles = S.articles.filter(function (x) { return x.id !== a.id; }); S.confirm = ""; render();
      D.toast("Deleted", "The article was deleted."); say("Article deleted.");
    });
  }

  /* ---------- field helpers ---------- */

  function field(id, label, input, hint) {
    var w = h("div", "tr-field"), lab = h("label", "tr-label", label), err = h("p", "tr-error");
    lab.setAttribute("for", id); input.setAttribute("id", id); err.setAttribute("id", id + "-err"); err.hidden = true;
    input.trErr = err;
    var tip = hint ? h("p", "tr-hint", hint) : null;
    if (tip) { tip.setAttribute("id", id + "-hint"); input.setAttribute("aria-describedby", id + "-hint"); input.setAttribute("data-hint", id + "-hint"); }
    return add(w, lab, input, tip, err);
  }
  function markBad(input, text) {
    var err = input.trErr; if (!err) return;
    err.textContent = text; err.hidden = false;
    input.classList.add("tr-invalid"); input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", (input.getAttribute("data-hint") ? input.getAttribute("data-hint") + " " : "") + err.id);
  }
  function markOk(input) {
    var err = input.trErr;
    if (err) { err.hidden = true; err.textContent = ""; }
    input.classList.remove("tr-invalid"); input.removeAttribute("aria-invalid");
    if (input.getAttribute("data-hint")) input.setAttribute("aria-describedby", input.getAttribute("data-hint")); else input.removeAttribute("aria-describedby");
  }
  function input(type, name, max) {
    var a = { "class": "tr-input", type: type, name: name, autocomplete: "off" };
    if (max) a.maxlength = String(max);
    return D.el("input", a);
  }
  function textarea(name, max, rows) { return D.el("textarea", { "class": "tr-input tr-textarea", name: name, rows: String(rows || 4), maxlength: String(max) }); }
  function fileInput() { return D.el("input", { "class": "tr-input", type: "file", name: "file", accept: "image/jpeg,image/png,image/webp" }); }
  function counter(box, max) {
    var c = h("p", "pe-count"); c.setAttribute("aria-hidden", "true");
    var up = function () { c.textContent = String(box.value || "").length + " / " + max; };
    box.addEventListener("input", up); up();
    return c;
  }

  /* ---------- /product-education/edit/: the editor ---------- */

  function renderEditor(r) {
    var a = S.article, f = S.f = {};
    r.appendChild(link("← Product Information", href(LIST_PATH), "tr-back"));
    var s = card("edit", a ? "Edit article" : "New article", a ? statusChip(a) : ["neutral", "Draft"]);
    document.getElementById("h-edu-edit").textContent = a ? "Edit article" : "Add article";

    f.product = selectOf("edu-product", productOptions("Choose a product", a && a.product), a && a.product ? a.product.id : "");
    var pw = h("div", "tr-field"), pl = h("label", "tr-label", "Product"), perr = h("p", "tr-error");
    pl.setAttribute("for", "edu-product"); perr.setAttribute("id", "edu-product-err"); perr.hidden = true; f.product.trErr = perr;
    add(pw, pl, f.product); house(f.product, "Product");
    add(pw, h("p", "tr-hint", "The product this article is about. It comes from your product catalog."), perr);
    s.appendChild(pw);

    f.title = input("text", "title", TITLE_MAX); f.title.value = a ? a.title || "" : "";
    var tw = field("edu-title", "Title", f.title); tw.appendChild(counter(f.title, TITLE_MAX)); s.appendChild(tw);

    S.cover = { file: fileInput(), remove: false };
    var pic = a ? httpsPic(a.cover_url) : "";
    var cw = h("div", "tr-field tr-pic-wrap"); add(cw, h("span", "tr-label", "Cover image"));
    if (pic) {
      var note = h("p", "tr-meta", "A picture is attached."), rm;
      rm = btn("Remove picture", "ghost", function () { S.cover.remove = true; note.textContent = "The picture will be removed when you save."; rm.disabled = true; });
      add(cw, add(h("div", "tr-pic"), D.el("img", { "class": "pe-cover-prev", src: pic, alt: "Cover image" }), add(h("div", "tr-pic-side"), note, rm)));
    }
    if (pic) s.appendChild(cw); /* with no picture attached the file field below carries the "Cover image" label */
    s.appendChild(field("edu-file", pic ? "Replace cover image" : "Cover image", S.cover.file, "Optional. JPEG, PNG or WebP, up to 2 MB. It shows at 16:9 on the article card and at the top of the article."));

    f.summary = textarea("summary", SUMMARY_MAX, 3); f.summary.value = a ? a.summary || "" : "";
    var sw = field("edu-summary", "Summary", f.summary); sw.appendChild(counter(f.summary, SUMMARY_MAX)); s.appendChild(sw);

    s.appendChild(bodyField(a));

    f.status = selectOf("edu-status", [["draft", "Draft (members do not see it)"], ["published", "Published (members see it)"]], a && a.status === "published" ? "published" : "draft");
    var stw = h("div", "tr-field"), stl = h("label", "tr-label", "Status"); stl.setAttribute("for", "edu-status");
    add(stw, stl, f.status); house(f.status, "Status");
    f.order = input("number", "sort_order"); f.order.setAttribute("min", "1"); f.order.setAttribute("max", String(ORDER_MAX)); f.order.setAttribute("inputmode", "numeric");
    f.order.value = a ? String(a.sort_order) : String(nextOrder()); /* a new article starts last, so it never ties with another */
    add(s, add(h("div", "pe-two"), stw, field("edu-order", "Order", f.order, "1 shows first on the Products page.")));

    var prev = h("div", "pe-prev-host");
    var acts = h("div", "tr-actions");
    add(acts, btn("Save", "primary", function (b) { save(b); }), btn("Preview as member", "ghost", function () { S.preview = !S.preview; drawPreview(prev); }), link("Cancel", href(LIST_PATH), "no-btn no-btn-ghost"));
    s.appendChild(prev);
    s.appendChild(acts);
    r.appendChild(s);
    drawPreview(prev);
  }

  function bodyField(a) {
    var w = h("div", "tr-field"), lab = h("span", "tr-label", "Article body"), ul = h("ul", "pe-blocks");
    lab.setAttribute("id", "edu-body-l"); ul.setAttribute("aria-labelledby", "edu-body-l");
    var err = h("p", "tr-error"); err.hidden = true; err.setAttribute("id", "edu-body-err"); S.bodyErr = err;
    var hint = h("p", "tr-hint", "Add headings, text and pictures, in the order members read them."); hint.setAttribute("style", "margin:0 0 10px");
    add(w, lab, hint, ul); S.list = ul; S.blocks = [];
    ((a && Array.isArray(a.body)) ? a.body : []).forEach(function (b) { if (b && (b.type === "heading" || b.type === "text" || b.type === "image")) addBlock(b.type, b); });
    var adds = h("div", "pe-add");
    [["heading", "+ Heading"], ["text", "+ Text"], ["image", "+ Picture"]].forEach(function (x) {
      adds.appendChild(btn(x[1], "ghost", function () {
        if (S.blocks.length >= MAX_BLOCKS) { markBodyBad("An article can have up to " + MAX_BLOCKS + " blocks."); return; }
        var nb = addBlock(x[0], null); var first = nb.main; if (first && first.focus) first.focus();
      }));
    });
    add(w, adds, err);
    return w;
  }
  function markBodyBad(text) { S.bodyErr.textContent = text; S.bodyErr.hidden = false; }
  function markBodyOk() { S.bodyErr.textContent = ""; S.bodyErr.hidden = true; }

  var LABELS = { heading: "Heading", text: "Text", image: "Image" };
  /* One body block: {type, li, main (the first input), text, alt, caption, file, key, url}. The values stay in the page's own fields so a chosen file survives reordering. */
  function addBlock(type, data) {
    var n = ++seq, b = { type: type, key: "", url: "", n: n }, li = h("li", "pe-block");
    li.setAttribute("data-type", type); b.li = li;
    var tools = add(h("div", "pe-block-tools"),
      iconBtn("Move block up", "M6 15l6-6 6 6", function () { shift(b, -1); }, false, "pe-ib"),
      iconBtn("Move block down", "M6 9l6 6 6-6", function () { shift(b, 1); }, false, "pe-ib"),
      iconBtn("Remove block", "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", function () { drop(b); }, false, "pe-ib pe-del"));
    li.appendChild(add(h("div", "pe-block-head"), h("span", "chip chip-neutral", LABELS[type]), tools));
    if (type === "image") {
      b.file = fileInput(); b.alt = input("text", "alt", ALT_MAX); b.caption = input("text", "caption", CAP_MAX);
      if (data) { b.key = typeof data.image_key === "string" ? data.image_key : ""; b.url = httpsPic(data.image_url); b.alt.value = data.alt || ""; b.caption.value = data.caption || ""; }
      var wrap = h("div", "pe-block-img");
      if (b.url) wrap.appendChild(D.el("img", { src: b.url, alt: "" }));
      add(wrap, add(h("div", "pe-block-img-f"),
        field("edu-b" + n + "-f", b.url ? "Replace picture" : "Picture", b.file, "JPEG, PNG or WebP, up to 2 MB."),
        field("edu-b" + n + "-a", "Describe the picture (for screen readers)", b.alt),
        field("edu-b" + n + "-c", "Caption (optional)", b.caption)));
      li.appendChild(wrap); b.main = b.file;
    } else {
      b.text = type === "heading" ? input("text", "text", HEAD_MAX) : textarea("text", TEXT_MAX, 4);
      if (data) b.text.value = data.text || "";
      li.appendChild(field("edu-b" + n + "-t", type === "heading" ? "Heading" : "Text", b.text)); b.main = b.text;
    }
    S.list.appendChild(li); S.blocks.push(b);
    return b;
  }
  function shift(b, dir) {
    var i = S.blocks.indexOf(b), j = i + dir;
    if (j < 0 || j >= S.blocks.length) return;
    var other = S.blocks[j];
    if (dir < 0) S.list.insertBefore(b.li, other.li); else S.list.insertBefore(other.li, b.li);
    S.blocks[i] = other; S.blocks[j] = b;
  }
  function drop(b) { var i = S.blocks.indexOf(b); if (i < 0) return; S.blocks.splice(i, 1); S.list.removeChild(b.li); markBodyOk(); }

  function values() {
    return {
      product: S.f.product.value, title: S.f.title.value, summary: S.f.summary.value, status: S.f.status.value, order: S.f.order.value,
      blocks: S.blocks.map(function (b) {
        return b.type === "image"
          ? { type: "image", key: b.key, alt: b.alt.value, caption: b.caption.value, hasFile: !!(b.file.files && b.file.files[0]) }
          : { type: b.type, text: b.text.value };
      }),
    };
  }
  function chosenFile(node) { return node && node.files && node.files[0] ? node.files[0] : null; }

  /* ---------- preview as member ---------- */

  function drawPreview(host) {
    clear(host);
    if (!S.preview) return;
    var v = values(), box = h("div", "pe-prev"), p = null;
    S.products.concat(S.article && S.article.product ? [S.article.product] : []).forEach(function (x) { if (x && x.id === v.product) p = x; });
    box.appendChild(h("h3", "", String(v.title || "").trim() || "(No title yet)"));
    box.appendChild(h("p", "pe-prev-by", (p ? p.name : "No product chosen") + (v.status === "published" ? "" : " · Draft: members do not see it")));
    S.blocks.forEach(function (b) {
      if (b.type === "heading") { var t = String(b.text.value || "").trim(); if (t) box.appendChild(h("h4", "", t)); }
      else if (b.type === "text") {
        String(b.text.value || "").split(/\n{2,}/).forEach(function (para) { var t = para.trim(); if (t) box.appendChild(h("p", "", t)); });
      } else if (b.url && !(b.file.files && b.file.files[0])) {
        var fig = h("figure"); fig.appendChild(D.el("img", { src: b.url, alt: String(b.alt.value || "").trim() }));
        if (String(b.caption.value || "").trim()) fig.appendChild(h("figcaption", "", String(b.caption.value).trim()));
        box.appendChild(fig);
      } else box.appendChild(h("p", "pe-prev-note", "A picture shows here after you save."));
    });
    box.appendChild(h("p", "pe-prev-note", "This is how the article reads for members. Pictures you have just chosen show after you save."));
    host.appendChild(box);
  }

  /* ---------- save ---------- */

  var FIELD_OF = { product_id: "product", title: "title", summary: "summary", status: "status", sort_order: "order" };
  function showBuilt(built) {
    var first = null;
    ["product", "title", "summary", "status", "order"].forEach(function (k) { if (S.f[k]) markOk(S.f[k]); });
    markBodyOk();
    S.blocks.forEach(function (b) { [b.text, b.alt, b.caption, b.file].forEach(function (n) { if (n) markOk(n); }); });
    Object.keys(built.errors || {}).forEach(function (k) {
      if (k === "body") { markBodyBad(built.errors.body); return; }
      var box = S.f[k]; if (box) { markBad(box, built.errors[k]); if (!first) first = box; }
    });
    (built.blockErrors || []).forEach(function (e) {
      var b = S.blocks[e.index], box = b && (e.field === "file" ? b.file : b[e.field]);
      if (box) { markBad(box, e.text); if (!first) first = box; }
    });
    if (first && first.focus) first.focus();
    return !!first || !!(built.errors && built.errors.body);
  }
  function showApi(res) {
    var fields = res && res.data && res.data.fields, shown = false, first = null;
    if (fields) Object.keys(fields).forEach(function (k) {
      var box = S.f[FIELD_OF[k]]; if (box) { markBad(box, String(fields[k])); shown = true; if (!first) first = box; } else if (k === "body") { markBodyBad(String(fields[k])); shown = true; }
    });
    if (first && first.focus) first.focus();
    if (!shown) D.toast("That did not work", msgOf(res, "We could not save the article. Please try again."), "error");
  }
  function pictureText(res, saved) {
    var code = res.data && res.data.code;
    return res.status === 503 || code === "image_store_not_configured" ? "Picture upload is not set up yet." + (saved ? " The article was saved without it." : "")
      : res.status === 502 || code === "image_not_saved" ? "The picture was not saved. Please try again."
      : (res.data && res.data.fields && res.data.fields.file ? String(res.data.fields.file) : msgOf(res, "The picture was not saved. Please try again."));
  }
  function save(b) {
    var v = values(), built = buildArticle(v);
    if (built.fields === undefined) { showBuilt(built); return; }
    showBuilt({ errors: {}, blockErrors: [] });
    var cover = chosenFile(S.cover.file), ce = pictureError(cover);
    if (ce) { markBad(S.cover.file, ce); S.cover.file.focus(); return; }
    var bad = null;
    S.blocks.forEach(function (bl, i) { var f = bl.type === "image" ? chosenFile(bl.file) : null, e = pictureError(f); if (e && !bad) { markBad(bl.file, e); bad = bl.file; } });
    if (bad) { bad.focus(); return; }
    var mine = token, pending = built.blocks.filter(function (x) { return x.pending; });
    var created = false;
    busy(b, true);
    function stale() { return mine !== token || !S; }
    function stop(res, text) { if (stale()) return false; busy(b, false); if (text) D.toast("That did not work", text, "error"); else showApi(res); return false; }
    function outOf(list) { return list.map(function (x) { return x.out; }); }
    function create() {
      if (S.id) return Promise.resolve(true);
      var body = { product_id: built.fields.product_id, title: built.fields.title, summary: built.fields.summary, status: pending.length ? "draft" : built.fields.status,
        body: outOf(built.blocks.filter(function (x) { return !x.pending; })) };
      if (built.fields.sort_order !== undefined) body.sort_order = built.fields.sort_order;
      return D.call("POST", base(), body, true).then(function (res) {
        if (res.status === 401 || stale()) return false;
        if (!res.ok) return stop(res);
        S.id = res.data.id; S.article = res.data; created = !pending.length;
        try { history.replaceState(null, "", href(EDIT_PATH, "id=" + encodeURIComponent(S.id))); } catch (e) { /* ignore */ }
        return true;
      });
    }
    function upload(i) {
      if (i >= pending.length) return Promise.resolve(true);
      var bl = S.blocks[pending[i].index], form = new FormData(); form.append("file", chosenFile(bl.file));
      return D.send("POST", base() + S.id + "/images/", form).then(function (res) {
        if (res.status === 401 || stale()) return false;
        if (!res.ok) return stop(res, pictureText(res, false) + (S.article ? " The article was saved as a draft; press Save to try again." : ""));
        bl.key = res.data.image_key; bl.url = httpsPic(res.data.image_url); pending[i].out = { type: "image", image_key: bl.key, alt: pending[i].alt, caption: pending[i].caption }; pending[i].pending = false;
        return upload(i + 1);
      });
    }
    function patch() {
      if (created) return Promise.resolve(true);
      var body = { product_id: built.fields.product_id, title: built.fields.title, summary: built.fields.summary, status: built.fields.status, body: outOf(built.blocks) };
      if (built.fields.sort_order !== undefined) body.sort_order = built.fields.sort_order;
      return D.call("PATCH", base() + S.id + "/", body, true).then(function (res) {
        if (res.status === 401 || stale()) return false;
        if (!res.ok) return stop(res);
        S.article = res.data; return true;
      });
    }
    function coverStep() {
      var removing = S.cover.remove && !cover;
      if (!cover && !removing) return Promise.resolve("");
      var req;
      if (cover) { var form = new FormData(); form.append("file", cover); req = D.send("POST", base() + S.id + "/cover/", form); } else req = D.call("DELETE", base() + S.id + "/cover/", null, true);
      return req.then(function (res) {
        if (res.status === 401 || stale()) return null;
        if (res.ok) { S.article = res.data; return ""; }
        return pictureText(res, true);
      });
    }
    create().then(function (ok) { return ok ? upload(0) : false; }).then(function (ok) { return ok ? patch() : false; }).then(function (ok) {
      if (!ok) return null;
      return coverStep();
    }).then(function (coverFail) {
      if (coverFail === null || stale()) return;
      busy(b, false);
      S.preview = false; S.cover.remove = false;
      render();
      if (coverFail) { D.toast("Saved, with a problem", coverFail, "error"); say("Article saved. " + coverFail); return; }
      D.toast("Saved", "The article was saved."); say("Article saved.");
    });
  }

  window.NOEducation = { show: show, hide: hide, probe: probe, util: { pictureError: pictureError, buildArticle: buildArticle, moved: moved, renumber: renumber, filterArticles: filterArticles,
    upsert: upsert, statusChip: statusChip, whenText: whenText, queryId: queryId, summaryChip: summaryChip, nextOrder: nextOrder, ID_RE: ID_RE } };
})();
