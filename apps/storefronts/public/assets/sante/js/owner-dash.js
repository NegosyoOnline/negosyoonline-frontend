/* The store owner's shim (ClickUp z8uq9mpr5g, S0 of the sales menus): what the owner screens of the later slices (Orders, Contacts, Inbox, SMS,
   Prospects) ask of window.NOOwner, written for the member dashboard.
   - call(method, "/<rest>", body): goes to THIS storefront's proxy, /dashboard/store/api/<rest>. The browser never calls Django, and the member
     session is a cookie the proxy reads. The proxy has an allow-list (src/lib/member-owner.ts): GET /ping, and the Orders routes (S1, ClickUp
     z8uq9mptz0). The ported dash scripts (store-*.js) keep the dash's own paths, "/sites/<id>/pack/orders/": the site part is dropped, as the SMS
     shim does (the site is the store's own, never a value the browser sends). GET /sites/ answers one item here, without a call.
   - The helpers the ported scripts ask of window.NODash are here too: el, sitesOf, siteFromQuery, toast, url (a proof file's address), combo (the
     house dropdown, ported from sms-inbox.js) and cfg.
   - A 401 means the member session is gone: the page goes to the store home, as every member page does. A 404 means this is not an owner
     page for this member (the proxy answers the same 404 to everything that is not the owner).
   Every word from an answer reaches the page through textContent only. Plain ES5. */
(function () {
  /* The Orders page of a member who is not the owner (member-sales.js) names its own proxy in data-owner-api; every owner page uses the store one. */
  var mount = document.querySelector ? document.querySelector("[data-owner-api]") : null;
  var API = (mount && mount.getAttribute("data-owner-api")) || "/dashboard/store/api";
  var SITE = "me";
  var DOWN = "We could not reach the server. Please check your connection and try again.";

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  /* The API answers errors as {error: {code, message, fields: {name: [messages]}}}; the screens read data.code, data.message and data.fields[name] as one string. */
  function flatten(data) {
    var e = data && data.error;
    if (!e || typeof e !== "object") return data || {};
    var fields = {};
    Object.keys(e.fields || {}).forEach(function (k) {
      var v = e.fields[k];
      fields[k] = Array.isArray(v) ? v.join(" ") : String(v);
    });
    return { code: e.code, message: e.message, fields: fields };
  }
  /* "/ping" -> "/ping"; "/sites/<id>/pack/orders/?filter=all" -> "/pack/orders/?filter=all"; null for anything that is not a plain path. */
  function restOf(path) {
    var p = String(path), m = /^\/sites\/[^/?#]+(\/[^#]*)$/.exec(p);
    if (m) p = m[1];
    return /^\/[A-Za-z0-9_\/-]*(\?[^#]*)?$/.test(p) ? p : null;
  }
  function call(method, path, body) {
    if (path === "/sites/") return Promise.resolve({ ok: true, status: 200, data: { items: [{ id: SITE }] } });
    var rest = restOf(path);
    if (rest === null) return Promise.resolve({ ok: false, status: 404, data: {} });
    var opts = { method: method, credentials: "same-origin", headers: { Accept: "application/json" } };
    if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(API + rest, opts)
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          if (r.status === 401) location.replace("/");
          return { ok: r.ok, status: r.status, data: flatten(data) };
        });
      })
      .catch(function () { return { ok: false, status: 0, data: { message: DOWN } }; });
  }
  /* The address of a file (a payment proof) the browser fetches itself as a blob; the same path rules as call(). */
  function url(path) { var rest = restOf(path); return rest === null ? API + "/none/" : API + rest; }
  function sitesOf(res) { var d = res && res.data; return d && Array.isArray(d.items) ? d.items : []; }
  function siteFromQuery(ids) { return ids[0]; }

  /* A short confirmation card, top right. kind "error" draws the red one. */
  function toast(title, sub, kind) {
    var failed = kind === "error";
    var t = el("div", { "class": failed ? "toast toast-error" : "toast", role: "status" });
    var icon = el("span", { "class": "toast-icon", "aria-hidden": "true" });
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ["viewBox:0 0 24 24", "width:20", "height:20", "fill:none", "stroke:currentColor", "stroke-width:2.6", "stroke-linecap:round", "stroke-linejoin:round"].forEach(function (kv) {
      var i = kv.indexOf(":"); svg.setAttribute(kv.slice(0, i), kv.slice(i + 1));
    });
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", failed ? "M12 7v6M12 17h.01" : "M5 12.5l4.5 4.5L19 7.5");
    svg.appendChild(p); icon.appendChild(svg);
    var body = el("div", { "class": "toast-body" });
    body.appendChild(el("p", { "class": "toast-title" }, title));
    if (sub) body.appendChild(el("p", { "class": "toast-sub" }, sub));
    var close = el("button", { type: "button", "class": "toast-close", "aria-label": "Dismiss" }, "×");
    t.appendChild(icon); t.appendChild(body); t.appendChild(close); t.appendChild(el("span", { "class": "toast-bar", "aria-hidden": "true" }));
    (document.querySelector(".sms-app") || document.body).appendChild(t);
    var gone = false;
    function shut() { if (gone) return; gone = true; t.classList.remove("show"); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 320); }
    close.addEventListener("click", shut);
    requestAnimationFrame(function () { t.classList.add("show"); });
    setTimeout(shut, 4500);
  }

  /* The house dropdown (ported from sms-inbox.js combo(), itself from products.js): the same box, panel below it (above when there is no room),
     typing filters, textContent only. The native select stays in the page, hidden, as the source of truth. The select must already be in the page.
     select.ibSync() redraws the box after the code sets select.value. Focus is the light blue (--link), never gold. */
  function combo(select, label, o) {
    o = o || {};
    var wrap = el("div", { "class": "ib-combo" }), box = el("div", { "class": "ib-combo-box" }), panel = el("div", { "class": "ib-combo-panel" }), rows = [], active = -1;
    var input = el("input", { "class": "ib-combo-input", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-label": label, "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": select.id + "-list" });
    if (o.describedby) input.setAttribute("aria-describedby", o.describedby);
    panel.setAttribute("id", select.id + "-list"); panel.setAttribute("role", "listbox");
    select.parentNode.insertBefore(wrap, select);
    select.classList.add("ib-combo-native"); select.setAttribute("tabindex", "-1"); select.setAttribute("aria-hidden", "true");
    wrap.appendChild(select); box.appendChild(input); box.appendChild(el("span", { "class": "ib-combo-caret" })); wrap.appendChild(box); wrap.appendChild(panel);
    function opts() { return Array.prototype.slice.call(select.children); }
    function chosen() {
      var all = opts(), t = all.length ? all[0].textContent : "";
      for (var i = 0; i < all.length; i++) if (all[i].value === select.value) { t = all[i].textContent; if (o.blankEmpty && all[i].value === "") t = ""; break; }
      return t;
    }
    function isOpen() { return wrap.classList.contains("is-open"); }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].id); else input.removeAttribute("aria-activedescendant");
    }
    function announce() { select.dispatchEvent(new Event("change", { bubbles: true })); }
    function draw(q) {
      clear(panel); rows = [];
      opts().forEach(function (op) {
        if (o.blankEmpty && op.value === "") return;
        if (q && op.textContent.toLowerCase().indexOf(q) < 0) return;
        var on = op.value === select.value && !(o.blankEmpty && op.value === "");
        var row = el("div", { "class": "ib-combo-opt" + (on ? " is-selected" : ""), id: select.id + "-opt-" + rows.length, role: "option", "aria-selected": String(on) }, op.textContent);
        row.addEventListener("click", function () { select.value = op.value; input.value = chosen(); announce(); shut(); input.focus(); });
        rows.push(row); panel.appendChild(row);
      });
      if (!rows.length) panel.appendChild(el("div", { "class": "ib-combo-opt is-disabled" }, "No matches"));
      mark(-1);
    }
    function place() {
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 160 && r.top > below;
      panel.style.left = r.left + "px"; panel.style.width = r.width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(320, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onScroll(e) { if (!panel.contains(e.target)) shut(); }
    function onDoc(e) { if (!wrap.contains(e.target)) shut(); }
    function show() {
      if (isOpen()) return;
      wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true");
      draw(""); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.value = chosen(); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    box.addEventListener("click", function () { show(); input.focus(); });
    select.addEventListener("focus", function () { input.focus(); });
    select.addEventListener("change", function () { input.value = chosen(); });
    select.ibSync = function () { input.value = chosen(); };
    input.addEventListener("input", function () { show(); draw(input.value.trim().toLowerCase()); });
    input.addEventListener("keydown", function (e) {
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && input.value !== "" && input.value === chosen()) input.value = "";
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (e.key === "Enter") { e.preventDefault(); if (active >= 0) rows[active].click(); else show(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { show(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, n = rows.length;
      if (n) mark(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    });
    if (o.blankEmpty && select.firstChild && select.firstChild.value === "") input.setAttribute("placeholder", select.firstChild.textContent);
    input.value = chosen();
  }

  window.NOOwner = { call: call, ping: function () { return call("GET", "/ping"); }, el: el, sitesOf: sitesOf, siteFromQuery: siteFromQuery, toast: toast, url: url, combo: combo,
    cfg: { apiBase: API }, util: { restOf: restOf, flatten: flatten, SITE: SITE } };
})();
