/* The store owner's Orders page (ClickUp z8uq9mptz0, S1 of the sales menus; ORDERS-PAGE-REWORK z8uq9mq7zw): the start. There is one list of orders and no tab bar:
   registration and shipment are done inside each order (Action > Show details), drawn by store-pack-orders.js with the registration script.
   An old address with ?tab=product or ?tab=registrations lands on the same list; a deep link ?order=<id> opens that order once. Plain ES5, no inline script. */
(function () {
  var P = window.NOPackOrders;
  if (P) P.show();
  /* the Product orders section (the Affiliate Shop) under the Package list, when its script is on the page */
  var Sh = window.NOShopOrders;
  if (Sh) Sh.show();
  var St = window.NOShopSettings;
  if (St) St.show();
})();
