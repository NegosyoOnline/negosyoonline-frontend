/* Ported to the Command Center (ClickUp z8uq9m92fv, step 2d) from apps/dash/public/assets/js/shop-settings.js: the Shop settings card of Store Settings > Business (the store owner's one Free shipping minimum order,
   for every distributor's and affiliate's shop orders). The calls keep the dash's shape ("/sites/me/settings/shop/"); window.NOOwner drops the site part and the proxy passes them to /member/owner/settings/shop/
   (the site is the owner's own store, never sent by the browser). Same rules as the dash file below. */
/* Shop settings (Settings > Shipping, ClickUp z8uq9mqquh, Coach Ed 2026-12-08 SHOP-SETTINGS-IN-NEGOSYO-DASH-1500): the store owner's one
   Free shipping minimum order, for every distributor's and affiliate's shop orders. Reads and writes GET and PATCH /sites/{id}/shop-settings/
   with {free_shipping_minimum_centavos}. The card shows only where the API answers (a Santé site with the Shop on); any other answer leaves
   it hidden. NOShopSettings.show(siteId) is called by business.js for the site Business Settings shows (host #ss-shop in view-settings-general). Plain ES5; API strings reach the page
   through textContent only; no storage key. */
(function () {
  var D = window.NOOwner;
  var token = 0;
  var HELP = "Applies to every distributor's and affiliate's shop orders. 0 = free shipping on every order.";

  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function host() { return document.getElementById("ss-shop"); }

  /* "1,500" or "1500.50" -> whole centavos, or null when it is not an amount of pesos. */
  function centavosOf(text) {
    var t = String(text == null ? "" : text).replace(/[,\s₱]/g, "");
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
    var p = t.split(".");
    return parseInt(p[0], 10) * 100 + (p[1] ? parseInt((p[1] + "0").slice(0, 2), 10) : 0);
  }
  /* centavos -> the pesos text of the input: 150000 -> "1500", 150050 -> "1500.50". */
  function pesosText(c) {
    var whole = Math.floor(c / 100), cents = c % 100;
    return String(whole) + (cents ? "." + (cents < 10 ? "0" : "") + cents : "");
  }
  function fieldText(res) {
    var f = res && res.data && res.data.fields && res.data.fields.free_shipping_minimum_centavos;
    if (Array.isArray(f)) f = f[0];
    if (typeof f === "string" && f) return f;
    if (res && res.data && typeof res.data.message === "string" && res.data.message) return res.data.message;
    return "We couldn’t save. Check your connection and try again.";
  }

  function draw(box, siteId, centavos, mine) {
    var f = D.el("form", { "class": "ss-form ss-shop-form", novalidate: "" });
    f.appendChild(h("h2", "ss-shop-title", "Shop settings"));
    var lab = D.el("label", { "class": "ss-shop-label", "for": "ss-shop-min" }, "Free shipping minimum order (PHP)");
    var input = D.el("input", { "class": "ss-shop-input", id: "ss-shop-min", type: "text", inputmode: "decimal", autocomplete: "off", "aria-describedby": "ss-shop-help ss-shop-err" });
    input.value = pesosText(centavos);
    var help = D.el("p", { "class": "ss-note", id: "ss-shop-help" }, HELP);
    var err = D.el("p", { "class": "ss-error", id: "ss-shop-err", role: "alert" });
    err.hidden = true;
    var save = D.el("button", { type: "submit", "class": "no-btn no-btn-primary" }, "Save");
    var row = h("div", "ss-actions"); row.appendChild(save);
    f.appendChild(lab); f.appendChild(input); f.appendChild(help); f.appendChild(err); f.appendChild(row);
    function problem(t) { err.textContent = t; err.hidden = !t; }
    input.addEventListener("input", function () { problem(""); });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      problem("");
      var c = centavosOf(input.value);
      if (c === null) { problem("Enter an amount in pesos, for example 1500. Use 0 for free shipping on every order."); return; }
      save.disabled = true; save.textContent = "Saving…"; f.setAttribute("aria-busy", "true");
      D.call("PATCH", "/sites/me/settings/shop/", { free_shipping_minimum_centavos: c }, true).then(function (res) {
        if (mine !== token) return;
        save.disabled = false; save.textContent = "Save"; f.removeAttribute("aria-busy");
        var v = res.data && res.data.free_shipping_minimum_centavos;
        if (res.ok && typeof v === "number") {
          input.value = pesosText(v);
          D.toast("Saved", "Your shop settings are saved.");
          return;
        }
        problem(fieldText(res));
        D.toast("We couldn’t save", "Check the message and try again.", "error");
      });
    });
    clear(box).appendChild(f);
    box.hidden = false;
  }

  function show(siteId) {
    var box = host();
    if (!box) return;
    var mine = ++token;
    box.hidden = true; clear(box);
    D.call("GET", "/sites/me/settings/shop/", null, true).then(function (res) {
      if (mine !== token) return;
      var v = res.data && res.data.free_shipping_minimum_centavos;
      if (res.ok && typeof v === "number") draw(box, siteId, v, mine);
    });
  }
  function hide() { token++; var box = host(); if (box) { box.hidden = true; clear(box); } }

  window.NOShopSettings = { show: show, hide: hide, centavosOf: centavosOf, pesosText: pesosText };
})();
