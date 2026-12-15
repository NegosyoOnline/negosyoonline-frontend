/* Orders moved to the Santé Dashboard (ClickUp z8uq9mptz0, S1 of the sales menus; Coach Ed, 2026-12-03: "move it on the sante dashboard").
   For an Account with a Santé site the dash no longer works orders: /orders/ and /orders/products/ show a "Moved to your Santé Dashboard" card with a
   button to the store's own page, https://<store host>/dashboard/store-orders/ (the same ?order= kept; Product Orders opens its tab with ?tab=product).
   The store's host is the site's `host` from GET /sites/. Nobody is redirected: the owner has to sign in on the store as their member, and the card says so.
   pack-orders.js and shop-orders.js hand this file the sites they just read (take); dashboard.js asks it to point the Overview's "Payments to review"
   and "Ready to book" at the store (link) and to show the Orders menu only for an Account with no Santé site (probe). The old owner API routes stay.
   S2 (ClickUp z8uq9mpu7e) does the same for Contacts: /contacts/ shows the card (kind "contacts", button to https://<store host>/dashboard/partnership/store-contacts/),
   and contacts.js hands this file the sites it reads; dashboard.js shows the Contacts menu only when notSante() answers true.
   The dash decides nothing about orders here; no order data is read. Every string reaches the page through D.el. Plain ES5. */
(function () {
  var D = window.NODash;
  var LIFE = 30000; /* the sites are read again after this long */
  var memo = null, gone = false; /* gone: Orders are not a dash page for this Account (a Santé site), so the menu and the quick search leave it out */

  function str(v) { return typeof v === "string" ? v : ""; }
  function santeOf(list) { return (list || []).filter(function (s) { return s && s.template === "sante" && typeof s.id === "string"; }); }
  function pick(list) {
    var sante = santeOf(list);
    if (!sante.length) return null;
    var id = D.siteFromQuery(sante.map(function (s) { return s.id; }), location.search);
    return sante.filter(function (s) { return s.id === id; })[0] || sante[0];
  }
  /* The account's sites, read once and kept for a short while: { ok, sites }. */
  function sites() {
    if (memo && Date.now() - memo.at < LIFE) return memo.promise;
    var promise = D.call("GET", "/sites/", null, true).then(function (res) { return { ok: !!(res && res.ok), sites: D.sitesOf(res) }; });
    memo = { at: Date.now(), promise: promise };
    promise.then(function (r) { if (!r.ok && memo && memo.promise === promise) memo = null; });
    return promise;
  }
  /* https://<host>/dashboard/store-orders/ with the tab and the order the old address carried; "" when the store has no address yet. */
  function storeUrl(site, kind) {
    var host = str(site && site.store_host) || str(site && site.host); /* store_host: the custom domain when the site has one, else the managed host */
    if (!/^[a-z0-9.-]{3,253}$/.test(host)) return "";
    var parts = [], m = /[?&]order=([A-Za-z0-9_-]{1,64})(?:&|$)/.exec(location.search || "");
    if (kind === "product") parts.push("tab=product");
    if (m) parts.push("order=" + m[1]);
    if (kind === "contacts") { /* /contacts/?tab=legacy (and the old /distributors/) and ?tab=upload open the same tab in the store */
      var t = /[?&]tab=(legacy|upload)(?:&|$)/.exec(location.search || "");
      return "https://" + host + "/dashboard/partnership/store-contacts/" + (t ? "?tab=" + t[1] : "");
    }
    return "https://" + host + "/dashboard/store-orders/" + (parts.length ? "?" + parts.join("&") : "");
  }
  function icon(kind) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    p.setAttribute("d", kind === "contacts" ? "M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M9 5a3.2 3.2 0 1 0 0 6.4A3.2 3.2 0 0 0 9 5zM16 5.5a3 3 0 0 1 0 5.7M18 14.2c1.8.8 3 2.6 3 4.8" : "M6 4h12v16H6zM9 8h6M9 12h6M9 16h3"); s.appendChild(p); return s;
  }
  function card(site, kind) {
    var url = storeUrl(site, kind), name = str(site.display_name) || str(site.business_name) || "your store";
    var c = D.el("section", { "class": "dash-card ph-card om-card", "aria-labelledby": "om-h" }), tile = D.el("span", { "class": "icon-tile", "aria-hidden": "true" });
    tile.appendChild(icon(kind));
    c.appendChild(tile);
    c.appendChild(D.el("span", { "class": "chip chip-info" }, "Moved"));
    c.appendChild(D.el("h2", { id: "om-h" }, "Moved to your Santé Dashboard"));
    var what = kind === "contacts" ? "Store Contacts" : "Orders";
    c.appendChild(D.el("p", {}, (kind === "contacts" ? "Your contacts are" : "Orders are") + " now in your Santé Dashboard on " + name + ". Sign in on your store as your member, then open " + what + "."));
    if (url) c.appendChild(D.el("a", { "class": "no-btn no-btn-primary", href: url, rel: "noopener" }, "Open " + what + " in your Santé Dashboard"));
    var note = D.el("p", { "class": "om-note" });
    note.appendChild(document.createTextNode(what + " show there once your member account is linked. Link it in "));
    note.appendChild(D.el("a", { href: "/account/" }, "Account Settings"));
    note.appendChild(document.createTextNode("."));
    c.appendChild(note);
    return c;
  }

  /* pack-orders.js ("pack") and shop-orders.js ("product") call this with the sites they just read. True: the card is drawn and the old screen stops. */
  function take(list, kind) {
    var site = pick(list);
    if (!site) return false;
    var body = document.getElementById(kind === "contacts" ? "ct-root" : kind === "product" ? "so-body" : "po-body"), tabs = kind === "contacts" ? null : document.getElementById(kind === "product" ? "shop-tabs" : "orders-tabs");
    if (!body) return false;
    if (tabs) tabs.hidden = true;
    body.removeAttribute("aria-busy");
    body.textContent = "";
    body.appendChild(card(site, kind));
    return true;
  }
  /* The Overview's links to Orders: pointed at the store once the sites are known; until then (or if they cannot be read) they open /orders/, which shows the card. */
  function link(scope) {
    var nodes = (scope || document).querySelectorAll("a[data-orders-link]");
    if (!nodes.length) return Promise.resolve();
    return sites().then(function (r) {
      var site = r.ok ? pick(r.sites) : null, url = site ? storeUrl(site, "pack") : "";
      /* an Overview card names the Orders card it opens with data-orders-filter (review, ready, needs_attention): the store's Orders page takes it as ?filter= */
      if (url) Array.prototype.forEach.call(nodes, function (a) {
        var f = a.getAttribute("data-orders-filter");
        a.setAttribute("href", url + (f && /^[a-z_]{1,24}$/.test(f) ? (url.indexOf("?") < 0 ? "?" : "&") + "filter=" + f : ""));
      });
    });
  }
  /* The Orders menu is for an Account with sites and none of them a Santé site (the launch scope has no such site); everyone else has it in the Santé Dashboard. */
  function probe() {
    return sites().then(function (r) {
      gone = !!(r.ok && santeOf(r.sites).length);
      if (!r.ok || !r.sites.length || santeOf(r.sites).length) return;
      Array.prototype.forEach.call(document.querySelectorAll("[data-orders-nav]"), function (n) { n.hidden = false; });
    });
  }
  /* Contacts menu: true when the sites could be read and none of them is a Santé site (or there are none; contacts.js probe then decides). */
  function notSante() { return sites().then(function (r) { return !(r.ok && santeOf(r.sites).length); }); }
  function reset() { memo = null; gone = false; }
  function ordersGone() { return gone; }

  window.NOOrdersMoved = { take: take, link: link, probe: probe, reset: reset, ordersGone: ordersGone, notSante: notSante, util: { storeUrl: storeUrl, pick: pick, santeOf: santeOf } };
})();
