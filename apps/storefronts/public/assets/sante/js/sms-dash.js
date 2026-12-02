/* Distributor SMS Marketing (ClickUp z8uq9mn1rd): the few things the ported dash scripts (sms-inbox.js, sms-compose.js, sms-bulk.js,
   sms-schedule.js, sms-contacts.js) ask of window.NODash, written for the member dashboard.
   - call(method, "/sites/<id>/<rest>", body): the scripts keep the dash's own paths; the site part is dropped and the call goes to THIS
     storefront's proxy, /dashboard/sms/api/<rest>. The browser never calls Django, and the member session is a cookie the proxy reads.
   - There is one "site" for a member: the member's own SMS desk, so GET /sites/ answers with one item here, without a call.
   - A 401 means the member session is gone: the page goes to the store home, as every member page does.
   Every word from an answer reaches the page through textContent only. Plain ES5. */
(function () {
  var API = "/dashboard/sms/api";
  var SITE = "me";
  var DOWN = "We could not reach the server. Please check your connection and try again.";

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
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
  /* "/sites/<id>/inquiries/x/" -> "/inquiries/x/"; null for anything else. */
  function restOf(path) {
    var m = /^\/sites\/[^/?#]+(\/[^#]*)$/.exec(String(path));
    return m ? m[1] : null;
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
  function sitesOf(res) { var d = res && res.data; return d && Array.isArray(d.items) ? d.items : []; }
  function siteFromQuery(ids) { return ids[0]; }
  /* The tabs are separate pages here: a tab press goes to its address. */
  function go(path) { location.assign(path); }
  function app() { return document.querySelector(".sms-app") || document.body; }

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
    app().appendChild(t);
    var gone = false;
    function shut() { if (gone) return; gone = true; t.classList.remove("show"); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 320); }
    close.addEventListener("click", shut);
    requestAnimationFrame(function () { t.classList.add("show"); });
    setTimeout(shut, 4500);
  }

  window.NODash = { call: call, el: el, sitesOf: sitesOf, siteFromQuery: siteFromQuery, go: go, toast: toast, cfg: { apiBase: API },
    util: { restOf: restOf, flatten: flatten, SITE: SITE } };
})();
