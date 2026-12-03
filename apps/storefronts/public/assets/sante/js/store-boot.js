/* The store owner's Orders page (ClickUp z8uq9mptz0, S1 of the sales menus): the tab bar and the start. The page has Package Orders, Product Orders and
   Registrations; the first and the last are drawn by store-pack-orders.js (with store-recovery.js and store-registrations.js), Product Orders by
   store-shop-orders.js. The address keeps the tab (?tab=product or ?tab=registrations; Package Orders has none) and a deep link ?order=<id> opens that
   package order once. Plain ES5, no inline script. */
(function () {
  var P = window.NOPackOrders, SH = window.NOShopOrders, current = "";
  function byId(id) { return document.getElementById(id); }
  function tabOfAddress() {
    var m = /[?&]tab=(product|registrations)(?:&|$)/.exec(location.search || "");
    return m ? m[1] : "pack";
  }
  function mark(t) {
    Array.prototype.forEach.call(byId("orders-tabs").querySelectorAll("a"), function (a) {
      if (a.getAttribute("data-tab") === t) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }
  function remember(t) {
    var path = location.pathname + (t === "pack" ? "" : "?tab=" + t);
    try { history.replaceState(null, "", path); } catch (e) { /* a page without history keeps its address */ }
  }
  function go(t, first) {
    if (!first && t === current) return;
    var packFamily = t === "pack" || t === "registrations", wasPack = current === "pack" || current === "registrations";
    if (!packFamily) {
      if (P && wasPack) P.hide();
      byId("view-orders").hidden = true; byId("view-shop-orders").hidden = false;
      if (SH) SH.show();
    } else {
      if (SH && current === "product") SH.hide();
      byId("view-shop-orders").hidden = true; byId("view-orders").hidden = false;
      if (P) { if (wasPack && !first) P.tab(t); else P.show(t); }
    }
    current = t; mark(t);
    if (!first) remember(t);
  }
  var tabs = byId("orders-tabs");
  if (!tabs) return;
  tabs.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[data-tab]") : null;
    if (!a) return;
    e.preventDefault();
    go(a.getAttribute("data-tab"), false);
  });
  go(tabOfAddress(), true);
})();
