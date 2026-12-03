/* The store owner's shim (ClickUp z8uq9mpr5g, S0 of the sales menus): what the owner screens of the later slices (Orders, Contacts, Inbox, SMS,
   Prospects) ask of window.NOOwner, written for the member dashboard.
   - call(method, "/<rest>", body): goes to THIS storefront's proxy, /dashboard/store/api/<rest>. The browser never calls Django, and the member
     session is a cookie the proxy reads. The proxy has an allow-list; S0 has one route, GET /ping.
   - A 401 means the member session is gone: the page goes to the store home, as every member page does. A 404 means this is not an owner
     page for this member (the proxy answers the same 404 to everything that is not the owner).
   Every word from an answer reaches the page through textContent only. Plain ES5. */
(function () {
  var API = "/dashboard/store/api";
  var DOWN = "We could not reach the server. Please check your connection and try again.";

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
  /* "/ping" -> "/ping"; null for anything that is not a plain path. */
  function restOf(path) {
    return /^\/[A-Za-z0-9_\/-]*(\?[^#]*)?$/.test(String(path)) ? String(path) : null;
  }
  function call(method, path, body) {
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

  window.NOOwner = { call: call, ping: function () { return call("GET", "/ping"); } };
})();
