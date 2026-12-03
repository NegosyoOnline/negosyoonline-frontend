/* The Prospect List moved to the Santé Dashboard (ClickUp z8uq9mpu7g, S5 of the sales menus; Coach Ed, 2026-12-03: "move it on the sante dashboard").
   For an Account with a Santé site the dash no longer shows the list: /prospect-list/ (and /journey/, which moves there) shows a "Moved to your Santé Dashboard"
   card with a button to the store's own page, https://<store host>/dashboard/partnership/store-prospects/. The store's host is the site's store_host (its custom
   domain) or host from GET /sites/. Nobody is redirected: the owner signs in on the store as their member, and the card says so. journey.js hands this file the
   sites it just read (take) and asks it (santeOf) whether to show its menu links, which stay hidden for a Santé Account. The old owner API routes stay.
   No prospect data is read here. Every string reaches the page through D.el. Plain ES5. */
(function () {
  var D = window.NODash;

  function str(v) { return typeof v === "string" ? v : ""; }
  function santeOf(list) { return (list || []).filter(function (s) { return s && s.template === "sante" && typeof s.id === "string"; }); }
  function pick(list) {
    var sante = santeOf(list);
    if (!sante.length) return null;
    var id = D.siteFromQuery(sante.map(function (s) { return s.id; }), location.search);
    return sante.filter(function (s) { return s.id === id; })[0] || sante[0];
  }
  /* https://<host>/dashboard/partnership/store-prospects/ ; "" when the store has no address yet. */
  function storeUrl(site) {
    var host = str(site && site.store_host) || str(site && site.host);
    if (!/^[a-z0-9.-]{3,253}$/.test(host)) return "";
    return "https://" + host + "/dashboard/partnership/store-prospects/";
  }
  function icon() {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    p.setAttribute("d", "M4 19V5M4 19h16M8 15l3-4 3 2 5-6"); s.appendChild(p); return s;
  }
  function card(site) {
    var url = storeUrl(site), name = str(site.display_name) || str(site.business_name) || "your store";
    var c = D.el("section", { "class": "dash-card ph-card om-card", "aria-labelledby": "pm-h" }), tile = D.el("span", { "class": "icon-tile", "aria-hidden": "true" });
    tile.appendChild(icon());
    c.appendChild(tile);
    c.appendChild(D.el("span", { "class": "chip chip-info" }, "Moved"));
    c.appendChild(D.el("h2", { id: "pm-h" }, "Moved to your Santé Dashboard"));
    c.appendChild(D.el("p", {}, "The Prospect List is now in your Santé Dashboard on " + name + ". Sign in on your store as your member, then open Store Prospect List under Partnership."));
    if (url) c.appendChild(D.el("a", { "class": "no-btn no-btn-primary", href: url, rel: "noopener" }, "Open Store Prospect List in your Santé Dashboard"));
    var note = D.el("p", { "class": "om-note" });
    note.appendChild(document.createTextNode("Prospects show there once your member account is linked. Link it in "));
    note.appendChild(D.el("a", { href: "/account/" }, "Account Settings"));
    note.appendChild(document.createTextNode("."));
    c.appendChild(note);
    return c;
  }

  /* journey.js calls this with the sites it just read and the node it draws in. True: the card is drawn and the old screen stops. */
  function take(list, root) {
    var site = pick(list);
    if (!site || !root) return false;
    root.removeAttribute("aria-busy");
    root.textContent = "";
    root.appendChild(card(site));
    return true;
  }

  window.NOProspectsMoved = { take: take, santeOf: santeOf, util: { storeUrl: storeUrl, pick: pick } };
})();
