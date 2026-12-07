/* The store owner's Orders page (ClickUp z8uq9mptz0, S1 of the sales menus; ORDERS-PAGE-REWORK z8uq9mq7zw): the start. There is one list of orders and no tab bar:
   registration and shipment are done inside each order (Action > Show details), drawn by store-pack-orders.js with the registration script.
   ONE-ORDERS-LIST (z8uq9mqquh): the Affiliate Shop's product orders are rows of that same list (store-shop-orders.js feeds them to it), and the Shop settings card is in the owner's Settings (Partnership > Settings).
   An old address with ?tab=product or ?tab=registrations lands on the same list; a deep link ?order=<id> opens that order once. Plain ES5, no inline script. */
(function () {
  var P = window.NOPackOrders;
  if (P) P.show();
})();
