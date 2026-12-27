/* Product Information in the owner dashboard (ClickUp z8uq9mq892, ROPD FE-1 fix round "FE-2"; Coach Ed 2026-12-05: "The product information
   editor must be in the Negosyo Online dashboard"). The editor is the HQ product editor (PIM): the same form, fields and workflow
   (submit, approve, publish), ported file for file into pim/pim-*.js. tests/pim-allowed.mjs lists the few lines that differ from the HQ
   copy, and tests/pim-drift.test.mjs fails if a copy drifts from HQ.

   This file is the bridge. It does three things.
   1. The two helper objects the HQ scripts were written against, in the part they use: window.NOHq (cfg, call, upload, fileGet), built on the
      dash's own API (cfg.apiBase, the session cookie, a 401 leaves for the public site's sign-in as app.js does), and window.NOFin (el, dayOf,
      inside, left, combo). el, manila, dayOf, inside and combo are copied word for word from the HQ finance-common.js (the house dropdown).
      The editor calls its HQ paths ("pim/families/", "pim/variants/<id>/") and `me/`; call() puts them on the owner routes of the site,
      /sites/{site}/pim/... (the same paths and shapes as the staff routes /staff/v1/pim/...), and `me/` becomes pim/me/.
   2. The view: show() / route() / hide() are called by dashboard.js. The editor's scripts load only for the Santé catalog owner
      (NOSante.owner(): catalog_owner on GET /sites/{id}/sante/settings/); anyone else is sent back to the Overview and sees nothing.
   3. A guard for unsaved changes: a link click that would leave a changed form asks "Discard changes?" first.
   The API decides everything (who may draft, review and publish): this page follows its answers. Plain ES5. */
(function () {
  var cfg = window.NO_CONFIG || {};
  var V = "?v=20261227rb";
  var SCRIPTS = ["pim-wire", "pim-api", "pim-fields", "pim-kit", "pim-controls", "pim-editor", "pim-lists", "pim-screens", "pim-groups", "pim-lib-schema", "pim-lib-screens",
    "pim-lib-thumbs", "pim-lib-media", "pim-lib-links", "pim-review", "pim-preview", "pim-app"];
  var site = "", live = false, token = 0, loaded = false, loading = null;

  /* ---- window.NOHq: the API calls ---- */
  var GONE = { ok: false, status: 0, code: "", message: "", fields: {}, data: {} };
  function goSignIn() { window.NODash.goSignIn(); } /* app.js: the public site opens its sign-in popup, and the page is kept */
  function fieldsOf(e) {
    if (e && e.fields && typeof e.fields === "object") return e.fields;
    if (e && typeof e.field === "string" && e.field && typeof e.message === "string") { var o = {}; o[e.field] = e.message; return o; }
    return {};
  }
  /* The owner route of an HQ staff path: /sites/{site}/<path>; the staff `me/` is the owner's pim/me/. "" while no site is chosen. */
  function urlOf(path) {
    if (!site) return "";
    return String(cfg.apiBase || "") + "/sites/" + encodeURIComponent(site) + "/" + (path === "me/" ? "pim/me/" : path);
  }
  function answer(r) {
    if (r.status === 401) goSignIn();
    if (r.status === 204) return { ok: true, status: 204, code: "", message: "", fields: {}, data: {} };
    return r.json().catch(function () { return {}; }).then(function (data) {
      var e = data && data.error;
      return { ok: r.ok, status: r.status, code: e && typeof e.code === "string" ? e.code : "", message: e && typeof e.message === "string" ? e.message : "",
        fields: fieldsOf(e), data: r.ok ? data || {} : {} };
    });
  }
  function call(method, path, body) {
    var u = urlOf(path), opts = { method: method, credentials: "include" };
    if (!u) return Promise.resolve(GONE);
    if (body) { opts.headers = { "Content-Type": "application/json" }; opts.body = JSON.stringify(body); }
    return fetch(u, opts).then(answer).catch(function () { return GONE; });
  }
  /* A multipart form (an image or a PDF and its fields): the browser writes the Content-Type with the boundary. */
  function upload(path, form) {
    var u = urlOf(path);
    if (!u) return Promise.resolve(GONE);
    return fetch(u, { method: "POST", credentials: "include", body: form }).then(answer).catch(function () { return GONE; });
  }
  /* A media row's bytes ({ok, status, blob}); held in this tab's memory only, shown from a blob: address (the CSP's img-src allows blob:). */
  function fileGet(path) {
    var u = urlOf(path);
    if (!u) return Promise.resolve({ ok: false, status: 0, blob: null });
    return fetch(u, { credentials: "include" })
      .then(function (r) {
        if (r.status === 401) goSignIn();
        return r.ok ? r.blob().then(function (b) { return { ok: true, status: r.status, blob: b }; }) : { ok: false, status: r.status, blob: null };
      })
      .catch(function () { return { ok: false, status: 0, blob: null }; });
  }
  window.NOHq = { cfg: {}, call: call, upload: upload, fileGet: fileGet };

  /* ---- window.NOFin: the helpers the editor draws with (copied from the HQ finance-common.js, except left) ---- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.setAttribute("class", cls);
    if (text != null) n.textContent = text;
    return n;
  }
  function manila(iso) {
    var d = new Date(iso), p = {};
    if (!iso || isNaN(d.getTime())) return null;
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", day: "numeric", month: "short", year: "numeric",
      hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p;
  }
  function dayOf(iso) {
    var p = manila(iso);
    return p ? p.month + " " + p.day + ", " + p.year : "";
  }
  function inside(box, n) { for (; n; n = n.parentNode) if (n === box) return true; return false; }
  /* True when the answer sent the person to sign in: call() has already left for the public site's sign-in. */
  function left(res) { return !!res && res.status === 401; }
  function combo(select, label, choices, describedby, onPick) {
    var wrap = el("div", "fin-combo"), box = el("div", "fin-combo-box"), panel = el("div", "fin-combo-panel"), rows = [], vals = [], active = -1;
    var input = el("input", "fin-combo-input");
    input.setAttribute("type", "text"); input.setAttribute("role", "combobox"); input.setAttribute("autocomplete", "off");
    input.setAttribute("spellcheck", "false"); input.setAttribute("placeholder", choices[0][1]); input.setAttribute("aria-label", label);
    input.setAttribute("aria-autocomplete", "list"); input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", select.id + "-list");
    if (describedby) input.setAttribute("aria-describedby", describedby);
    panel.setAttribute("id", select.id + "-list"); panel.setAttribute("role", "listbox");
    select.parentNode.insertBefore(wrap, select);
    select.setAttribute("class", "fin-combo-native"); select.setAttribute("aria-hidden", "true");
    wrap.appendChild(select); box.appendChild(input); box.appendChild(el("span", "fin-combo-caret")); wrap.appendChild(box); wrap.appendChild(panel);
    function chosen() { var c = choices.filter(function (x) { return x[0] === select.value && x[0]; })[0]; return c ? c[1] : ""; }
    function isOpen() { return wrap.classList.contains("is-open"); }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].id); else input.removeAttribute("aria-activedescendant");
    }
    function pick(value) { select.value = value; input.value = chosen(); shut(); if (onPick) onPick(value); }
    function draw(q) {
      panel.textContent = ""; rows = []; vals = [];
      choices.forEach(function (c) {
        if (!c[0] || (q && c[1].toLowerCase().indexOf(q) < 0)) return;
        var row = el("div", "fin-combo-opt" + (c[0] === select.value ? " is-selected" : ""), c[1]);
        row.setAttribute("id", select.id + "-opt-" + rows.length); row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(c[0] === select.value));
        row.addEventListener("click", function () { pick(c[0]); });
        rows.push(row); vals.push(c[0]); panel.appendChild(row);
      });
      if (!rows.length) panel.appendChild(el("div", "fin-combo-opt is-disabled", "No matches"));
      mark(-1);
    }
    /* Fixed, so a dialog's scrolling cannot clip it; opens upward only when there is no room below. */
    function place() {
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 160 && r.top > below;
      panel.style.left = r.left + "px"; panel.style.width = r.width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(320, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onScroll(e) { if (!inside(panel, e.target)) shut(); }
    function onDoc(e) { if (!inside(wrap, e.target)) shut(); }
    function open() {
      if (isOpen()) return;
      wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true");
      draw(""); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.value = chosen(); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    box.addEventListener("click", function () { open(); input.focus(); });
    select.addEventListener("focus", function () { input.focus(); });
    input.addEventListener("focus", function () { if (input.select) input.select(); });
    input.addEventListener("input", function () { open(); draw(String(input.value).trim().toLowerCase()); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; } /* the dialog stays open */
      if (e.key === "Enter") { e.preventDefault(); if (active >= 0) pick(vals[active]); else open(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { open(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, n = rows.length;
      if (n) mark(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    });
    input.value = chosen();
    return { input: input, sync: function () { shut(); input.value = chosen(); } };
  }
  window.NOFin = { el: el, dayOf: dayOf, inside: inside, left: left, combo: combo };

  /* ---- the view ---- */
  function $(id) { return document.getElementById(id); }
  function note(text) { var n = $("pim-boot"); if (n) { n.textContent = text; n.hidden = !text; } }

  function loadScripts() {
    if (loaded) return Promise.resolve(true);
    if (loading) return loading;
    loading = new Promise(function (done) {
      var i = 0;
      function next() {
        if (i >= SCRIPTS.length) { loaded = true; done(true); return; }
        var s = document.createElement("script");
        s.setAttribute("src", "/assets/js/pim/" + SCRIPTS[i++] + ".js" + V);
        s.async = false;
        s.addEventListener("load", next);
        s.addEventListener("error", function () { loading = null; done(false); });
        document.body.appendChild(s);
      }
      next();
    });
    return loading;
  }

  /* Not the catalog owner: nothing is shown and the dashboard goes back to the Overview (no history entry for this address). */
  function bounce() {
    try { history.replaceState(null, "", "/"); } catch (e) { /* ignore */ }
    if (window.NODash && window.NODash.go) window.NODash.go("/");
  }

  function show() {
    var my = ++token, root = $("pim-root"), S = window.NOSante;
    live = true;
    if (root) root.hidden = true;
    (S && S.owner ? S.owner() : Promise.resolve({ site: null, owner: false })).then(function (who) {
      if (my !== token) return;
      if (who.signedOut) { live = false; return; } /* leaving for sign-in: the address stays, so the kept page survives */
      if (!who.owner || !who.site) { live = false; bounce(); return; }
      site = who.site;
      if (root) root.hidden = false;
      var ready = loaded && window.NOPim && window.NOPim.app;
      if (ready) { window.NOPim.app.start(); return; }
      note("Loading product information…");
      loadScripts().then(function (ok) {
        if (my !== token) return;
        if (!ok || !window.NOPim || !window.NOPim.app) { note("The product editor could not be loaded. Reload the page to try again."); return; }
        window.NOPim.app.start();
      });
    });
  }
  /* The address changed inside the view (a link, back or forward): the editor shows the section and record the address names. */
  function route() {
    if (live && loaded && window.NOPim && window.NOPim.app && site) window.NOPim.app.show();
  }
  function hide() {
    token++; live = false;
    var P = window.NOPim, view = $("pim-view");
    if (P && P.app) P.app.clean();
    if (P && P.thumbs && P.thumbs.page) P.thumbs.page.release();
    if (view) view.textContent = "";
  }

  /* ---- unsaved changes: a link that leaves a changed form asks first ---- */
  function onClick(e) {
    var P = window.NOPim, a = e.target && e.target.closest ? e.target.closest("a[href]") : null, href = a ? a.getAttribute("href") : "";
    if (!live || !P || !P.app || !P.app.dirty() || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!a || (a.target && a.target !== "_self") || !/^\/(?!\/)/.test(href)) return;
    e.preventDefault(); e.stopPropagation();
    if (href.indexOf("/product-information/") === 0) { P.app.go(href); return; }
    P.kit.dialog({ title: "Discard changes?", build: function (body, foot, d) {
      body.appendChild(el("p", "dash-copy", "This page has changes that are not saved."));
      var stay = P.kit.btn("Keep editing", ""), drop = el("button", "no-btn no-btn-primary", "Discard changes");
      drop.setAttribute("type", "button");
      stay.addEventListener("click", function () { d.close(true); });
      drop.addEventListener("click", function () { d.close(false); P.app.clean(); if (window.NODash && window.NODash.go) window.NODash.go(href); });
      foot.appendChild(stay); foot.appendChild(drop);
    } });
  }
  document.addEventListener("click", onClick, true);

  window.NOPimDash = { show: show, hide: hide, route: route, use: function (id) { site = String(id || ""); }, urlOf: urlOf };
})();
