/* The Inbox moved to the Santé Dashboard (ClickUp z8uq9mpu7f, S3 of the sales menus; Coach Ed, 2026-12-03, SALES-MENUS-TO-SANTE-DASHBOARD). For an Account whose site is a
   Santé site the dash no longer works the Inbox: /inbox/ shows a "Moved to your Santé Dashboard" card with a button to the store's own page,
   https://<store host>/dashboard/partnership/store-inbox/, and the Inbox menu stays hidden. The store's host is the site's `store_host` (its custom domain when it
   has one) from GET /sites/, else its managed `host`. Nobody is redirected: the owner signs in on the store as their member, and the card says so. Inbox Settings
   (Messenger connect, /inbox/settings/, formerly /settings/inbox/) and the old API routes stay on the dash, so the card links to them.
   inbox.js asks this file for the card (card) and whether a site is a Santé site (isSante). No inbox data is read here. Every string reaches the page through
   D.el. Plain ES5. */
(function () {
  var D = window.NODash;

  function str(v) { return typeof v === "string" ? v : ""; }
  function isSante(site) { return !!site && typeof site === "object" && site.template === "sante" && typeof site.id === "string"; }
  /* https://<host>/dashboard/partnership/store-inbox/; "" when the store has no address yet. */
  function storeUrl(site) {
    var host = str(site && site.store_host) || str(site && site.host);
    return /^[a-z0-9.-]{3,253}$/.test(host) ? "https://" + host + "/dashboard/partnership/store-inbox/" : "";
  }
  function icon() {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    p.setAttribute("d", "M4 5h16v11H9l-5 4z"); s.appendChild(p); return s;
  }
  function card(site) {
    var url = storeUrl(site), name = str(site && site.display_name) || str(site && site.business_name) || "your store";
    var c = D.el("section", { "class": "dash-card ph-card om-card", "aria-labelledby": "om-h" }), tile = D.el("span", { "class": "icon-tile", "aria-hidden": "true" });
    tile.appendChild(icon());
    c.appendChild(tile);
    c.appendChild(D.el("span", { "class": "chip chip-info" }, "Moved"));
    c.appendChild(D.el("h2", { id: "om-h" }, "Moved to your Santé Dashboard"));
    c.appendChild(D.el("p", {}, "Your Inbox is now in your Santé Dashboard on " + name + ". Sign in on your store as your member, then open Store Inbox."));
    if (url) c.appendChild(D.el("a", { "class": "no-btn no-btn-primary", href: url, rel: "noopener" }, "Open Store Inbox in your Santé Dashboard"));
    var note = D.el("p", { "class": "om-note" });
    note.appendChild(document.createTextNode("Store Inbox shows there once your member account is linked. Link it in "));
    note.appendChild(D.el("a", { href: "/account/" }, "Account Settings"));
    note.appendChild(document.createTextNode(". Messenger and channel settings stay here, in "));
    note.appendChild(D.el("a", { href: "/inbox/settings/" }, "Inbox Settings"));
    note.appendChild(document.createTextNode("."));
    c.appendChild(note);
    return c;
  }

  window.NOInboxMoved = { card: card, isSante: isSante, util: { storeUrl: storeUrl } };
})();
