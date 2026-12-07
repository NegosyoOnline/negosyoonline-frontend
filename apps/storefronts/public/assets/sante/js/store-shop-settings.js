/* The owner's Shop settings card, in the owner's Settings (Partnership > Settings; ONE-ORDERS-LIST, ClickUp z8uq9mqquh, Coach Ed 2026-12-08: moved off the Orders page; the one store-wide value for every distributor's and affiliate's shop order) (Affiliate Shop, ruling 2026-12-07): "Free shipping minimum order (PHP)". 0 means every order ships free. An affiliate's order
   whose total reaches this amount is charged no shipping; the server decides, this only saves the number. Reads and writes GET and POST /shop/settings through the owner shim
   (window.NOOwner) and the proxy /dashboard/store/api/ (see SHOP_SETTINGS_PATH in src/lib/member-owner.ts). Pesos are typed, centavos are sent.
   Every word from an answer reaches the page through textContent only. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var STATE = { centavos: null };

  function byId(id) { return document.getElementById(id); }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  /* centavos -> "1500" or "1500.50" (what the field shows) */
  function pesosText(c) { var s = (c / 100).toFixed(2); return s.replace(/\.00$/, ""); }
  /* "1,500.5" -> 150050; null when it is not a plain amount of pesos */
  function centavosOf(text) {
    var t = String(text || "").replace(/[,\s₱]/g, "");
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null;
    var c = Math.round(parseFloat(t) * 100);
    return c <= 100000000 ? c : null;
  }

  function draw(msg) {
    var root = byId("so-settings-body"); if (!root) return;
    clear(root);
    var label = D.el("label", { "for": "so-fsm" }, "Free shipping minimum order (PHP)"), input = D.el("input", { id: "so-fsm", type: "text", inputmode: "decimal", maxlength: "12", autocomplete: "off", "class": "so-input", "aria-describedby": "so-fsm-hint so-fsm-err" });
    input.value = STATE.centavos === null ? "" : pesosText(STATE.centavos);
    var hint = D.el("p", { id: "so-fsm-hint", "class": "po-sub" }, "Orders from your affiliates ship free once their total reaches this amount. Enter 0 and every order ships free.");
    var err = D.el("p", { id: "so-fsm-err", "class": "po-error", role: "alert" }, msg || ""); err.hidden = !msg;
    var save = D.el("button", { type: "button", "class": "no-btn no-btn-primary" }, "Save");
    save.addEventListener("click", function () {
      var c = centavosOf(input.value);
      if (c === null) { err.textContent = "Enter an amount in pesos, for example 1500 (0 means every order ships free)."; err.hidden = false; input.setAttribute("aria-invalid", "true"); return; }
      err.hidden = true; input.removeAttribute("aria-invalid"); save.disabled = true; save.setAttribute("aria-busy", "true");
      D.call("POST", "/shop/settings", { free_shipping_minimum_centavos: c }).then(function (r) {
        save.disabled = false; save.removeAttribute("aria-busy");
        if (r.status === 401) return;
        if (r.ok) { STATE.centavos = c; D.toast("Shop settings saved"); draw(""); return; }
        err.textContent = (r.data && (r.data.message || (r.data.fields && r.data.fields.free_shipping_minimum_centavos))) || "We could not save this. Please try again."; err.hidden = false;
      });
    });
    root.appendChild(label); root.appendChild(input); root.appendChild(hint); root.appendChild(err); root.appendChild(save);
  }

  function show() {
    D.call("GET", "/shop/settings").then(function (r) {
      if (r.status === 401) return;
      if (r.status === 404) { var c = byId("so-settings"); if (c) c.hidden = true; return; } /* no shop settings on this store */
      if (!r.ok) { STATE.centavos = null; draw("We could not load your Shop settings. Please reload the page."); return; }
      var v = r.data && r.data.free_shipping_minimum_centavos;
      STATE.centavos = typeof v === "number" && isFinite(v) && v >= 0 ? v : null;
      draw("");
    });
  }

  window.NOShopSettings = { show: show, centavosOf: centavosOf, pesosText: pesosText };
  /* starts itself: the card exists only on the verified owner's Settings (the shim, owner-dash.js, loads before this file) */
  if (D && byId("so-settings-body")) show();
})();
