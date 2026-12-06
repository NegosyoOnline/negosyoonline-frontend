/* The order page's payment state (src/views/sante/shop.ts payPanel), after the Membership Pack's return page (pack-return.js): while the order awaits payment, it reads the
   order through the proxy every 3 seconds and reloads the page when the payment state changes. After 20 reads it stops. The server decides the state; this only reads it. */
(function () {
  var box = document.getElementById("sh-pay");
  if (!box || box.getAttribute("data-poll") !== "1") return;
  var url = box.getAttribute("data-status-path"), was = box.getAttribute("data-status"), tries = 0;
  function again() { setTimeout(poll, 3000); }
  function poll() {
    tries += 1;
    var x = new XMLHttpRequest();
    x.open("GET", url, true);
    x.setRequestHeader("Accept", "application/json");
    x.onload = function () {
      var b = {}; try { b = JSON.parse(x.responseText); } catch (e) { /* ignore */ }
      if (x.status === 401) { window.location.replace("/"); return; }
      if (b && typeof b.payment_status === "string" && b.payment_status !== was) { window.location.reload(); return; }
      if (tries < 20) again();
    };
    x.onerror = function () { if (tries < 20) again(); };
    x.send();
  }
  again();
})();
