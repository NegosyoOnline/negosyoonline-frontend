/* The Product Information editor in the Command Center (ClickUp z8uq9m92fv, step 2f; Coach Ed 2026-12-15: the Command Center is "basically just a duplicate" of the
   store owner's dash pages). The editor is the dash's one (apps/dash/public/assets/js/pim/pim-*.js, itself the HQ editor): ported file for file into
   js/store-pim-*.js, and tests/store-pim.test.ts fails if a copy drifts. This file is the bridge, the counterpart of the dash's pim-dash.js:
   1. window.NOHq (cfg, call, upload, fileGet) and window.NOFin (el, dayOf, inside, left, combo), the two helper objects the editor was written against.
      The editor calls its HQ paths ("pim/families/", "pim/variants/<id>/") and `me/`; call() sends them to THIS storefront's proxy, /dashboard/store/api/pim/...
      (`me/` is pim/me/), which passes the allow-listed ones to the Django owner routes (src/lib/member-owner.ts, apps/members/api_owner_pim.py). The site is the
      owner's own store, never a value sent from here. The browser never calls Django.
   2. The Command Center contract: window.NOStorePim = { mount(panel, { D }), unmount() }, mounted into #phq-product-information-panel of /dashboard/command-center/#product-information.
      The editor's section and record are the address's ?pim= and &pimid= (where(), push()); a click on an address of the editor goes through NOPim.app.go (no page load), and back and forward show the section.
   3. A guard for unsaved changes: a link that would leave a changed form asks "Discard changes?" first.
   The API decides everything (who may draft, review and publish): this page follows its answers. A 401 means the member session is gone: the store home, as every owner page.
   Every word from an answer reaches the page through textContent only. Plain ES5. */
(function () {
  var API = "/dashboard/store/api";
  var BASE = "/dashboard/command-center/product-information/";
  var GONE = { ok: false, status: 0, code: "", message: "", fields: {}, data: {} };
  function goHome() { location.replace("/"); }
  function fieldsOf(e) {
    if (e && e.fields && typeof e.fields === "object") return e.fields;
    if (e && typeof e.field === "string" && e.field && typeof e.message === "string") { var o = {}; o[e.field] = e.message; return o; }
    return {};
  }
  /* The proxy's address of an HQ staff path: /dashboard/store/api/<path>; the staff `me/` is pim/me/. Only plain paths: letters, digits, "-", "_", "/" and a query. */
  function urlOf(path) {
    var p = path === "me/" ? "pim/me/" : String(path);
    return /^pim\/[A-Za-z0-9_\/-]*(\?[^#]*)?$/.test(p) ? API + "/" + p : "";
  }
  function answer(r) {
    if (r.status === 401) goHome();
    if (r.status === 204) return { ok: true, status: 204, code: "", message: "", fields: {}, data: {} };
    return r.json().catch(function () { return {}; }).then(function (data) {
      var e = data && data.error;
      return { ok: r.ok, status: r.status, code: e && typeof e.code === "string" ? e.code : "", message: e && typeof e.message === "string" ? e.message : "",
        fields: fieldsOf(e), data: r.ok ? data || {} : {} };
    });
  }
  function call(method, path, body) {
    var u = urlOf(path), opts = { method: method, credentials: "same-origin", headers: { Accept: "application/json" } };
    if (!u) return Promise.resolve(GONE);
    if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(u, opts).then(answer).catch(function () { return GONE; });
  }
  /* A multipart form (an image or a PDF and its fields): the browser writes the Content-Type with the boundary. */
  function upload(path, form) {
    var u = urlOf(path);
    if (!u) return Promise.resolve(GONE);
    return fetch(u, { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: form }).then(answer).catch(function () { return GONE; });
  }
  /* A media row's bytes ({ok, status, blob}); held in this tab's memory only, shown from a blob: address (the CSP's img-src allows blob:). */
  function fileGet(path) {
    var u = urlOf(path);
    if (!u) return Promise.resolve({ ok: false, status: 0, blob: null });
    return fetch(u, { credentials: "same-origin" })
      .then(function (r) {
        if (r.status === 401) goHome();
        return r.ok ? r.blob().then(function (b) { return { ok: true, status: r.status, blob: b }; }) : { ok: false, status: r.status, blob: null };
      })
      .catch(function () { return { ok: false, status: 0, blob: null }; });
  }
  window.NOHq = { cfg: {}, call: call, upload: upload, fileGet: fileGet };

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
  /* True when the answer sent the person to sign in: call() has already left for the store home. */
  function left(res) { return !!res && res.status === 401; }
  window.NOFin = { el: el, dayOf: dayOf, inside: inside, left: left, combo: combo };

  /* ---- where the editor is: its section and record are the address's ?pim=<section> and &pimid=<record>, never the page's path and hash ---- */
  function params() { try { return new URLSearchParams(location.search); } catch (e) { return null; } }
  function where() {
    var q = params(), path = q ? q.get("pim") || "" : "", id = q ? q.get("pimid") || "" : "";
    if (path.indexOf(BASE) !== 0 || !/^[A-Za-z0-9_\/-]*$/.test(path)) path = BASE;
    return { path: path, hash: /^[A-Za-z0-9_-]{1,64}$/.test(id) ? "#" + id : "" };
  }
  /* url: an address of the editor (BASE + section + optional #record). The page keeps its own path and #product-information. */
  function push(url, replace) {
    var at = String(url).indexOf("#"), path = at < 0 ? String(url) : String(url).slice(0, at), id = at < 0 ? "" : String(url).slice(at + 1);
    var q = params() || new URLSearchParams();
    if (path === BASE) q.delete("pim"); else q.set("pim", path);
    if (id) q.set("pimid", id); else q.delete("pimid");
    var next = location.pathname + (q.toString() ? "?" + q.toString() : "") + "#product-information";
    try { if (replace) history.replaceState(null, "", next); else history.pushState(null, "", next); } catch (e) { /* the editor still shows the section */ }
  }

  /* ---- the frame: built now, because the editor's scripts look their elements up when they load; mount() moves it into the Command Center's panel ---- */
  var stage = el("div", "");
  stage.hidden = true; stage.setAttribute("id", "pim-stage");
  document.body.appendChild(stage);
  var frame = el("section", "view");
  frame.setAttribute("id", "view-pim"); frame.setAttribute("aria-label", "Product Information");
  var root = el("div", "view"); root.setAttribute("id", "pim-root");
  var boot = el("p", "dash-copy", "Loading product information…"); boot.setAttribute("id", "pim-boot");
  var down = el("div", "view"); down.setAttribute("id", "v-down"); down.hidden = true;
  var downNote = el("p", "field-err", "The products service could not be reached."); downNote.setAttribute("role", "alert");
  var retryBox = el("div", ""), retry = el("button", "no-btn no-btn-ghost", "Try again"); retry.setAttribute("type", "button"); retry.setAttribute("id", "retry");
  retryBox.appendChild(retry); down.appendChild(downNote); down.appendChild(retryBox);
  var sub = el("nav", "fin-tabs pim-subnav"); sub.setAttribute("id", "pim-sub"); sub.setAttribute("aria-label", "Product information sections"); sub.hidden = true;
  var view = el("div", "view"); view.setAttribute("id", "pim-view");
  var slot = el("div", ""); slot.setAttribute("id", "pim-dlg-slot");
  [boot, down, sub, view].forEach(function (n) { root.appendChild(n); });
  frame.appendChild(root); frame.appendChild(slot);
  stage.appendChild(frame);

  /* ---- the links stay inside the page; unsaved changes ask first ---- */
  var mounted = null;
  function onClick(e) {
    var P = window.NOPim, a = e.target && e.target.closest ? e.target.closest("a[href]") : null, href = a ? a.getAttribute("href") : "";
    if (!mounted || !P || !P.app || !a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((a.target && a.target !== "_self") || href.indexOf(BASE) !== 0 || !frame.contains(a)) return;
    e.preventDefault(); e.stopPropagation();
    P.app.go(href); /* asks "Discard changes?" itself when the form has unsaved changes */
  }
  document.addEventListener("click", onClick, true);
  window.addEventListener("popstate", function () { if (mounted && window.NOPim && window.NOPim.app && !window.NOPim.app.dirty()) window.NOPim.app.show(); });

  /* ---- the Command Center's contract: window.NOStorePim = { mount(panel, { D }), unmount() } (the panel is #phq-product-information-panel) ---- */
  window.NOStorePim = {
    mount: function (panel) {
      var P = window.NOPim;
      if (!panel) return;
      if (!P || !P.app || !P.app.start) { boot.textContent = "The product editor could not be loaded. Reload the page to try again."; boot.hidden = false; }
      mounted = panel;
      panel.classList.add("sms-app", "so-pim");
      panel.appendChild(frame);
      if (P && P.app && P.app.start) P.app.start();
    },
    unmount: function () {
      var P = window.NOPim;
      if (!mounted) return;
      if (P && P.app) P.app.clean();
      if (P && P.thumbs && P.thumbs.page) P.thumbs.page.release();
      view.textContent = ""; sub.hidden = true;
      mounted.classList.remove("sms-app", "so-pim");
      mounted = null;
      stage.appendChild(frame);
    }
  };
  window.NOPimDash = { urlOf: urlOf, BASE: BASE, where: where, push: push };
})();
