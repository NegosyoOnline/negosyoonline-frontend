/* The order page's payment state (src/views/sante/shop.ts payPanel), after the Membership Pack's return page (pack-return.js): while the order awaits payment, it reads the
   order through the proxy every 3 seconds and reloads the page when the payment state changes. After 20 reads it stops. The server decides the state; this only reads it. */
(function () {
  var box = document.getElementById("sh-pay");
  if (!box) return;
  /* Continue to payment / Pay again: the server opens (or reopens) the invoice and the page goes to Xendit's own address. */
  var payBtn = box.querySelector("[data-sh-pay]");
  if (payBtn) payBtn.addEventListener("click", function () {
    var err = box.querySelector("[data-sh-pay-err]"), x = new XMLHttpRequest();
    payBtn.disabled = true; if (err) err.hidden = true;
    x.open("POST", box.getAttribute("data-pay-path"), true);
    x.setRequestHeader("Accept", "application/json"); x.setRequestHeader("Content-Type", "application/json");
    x.onload = function () {
      var b = {}; try { b = JSON.parse(x.responseText); } catch (e) { /* ignore */ }
      if (x.status === 401) { window.location.replace("/"); return; }
      if (x.status === 200 && typeof b.invoice_url === "string" && /^https:\/\//.test(b.invoice_url)) { window.location.assign(b.invoice_url); return; }
      payBtn.disabled = false;
      if (err) { err.textContent = (b.error && b.error.message) || "We could not open the payment page. Please try again in a moment."; err.hidden = false; }
    };
    x.onerror = function () { payBtn.disabled = false; if (err) { err.textContent = "We could not reach the server. Please try again."; err.hidden = false; } };
    x.send("{}");
  });
  if (box.getAttribute("data-poll") !== "1") return;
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
      if (b && typeof b.payment_state === "string" && b.payment_state !== was) { window.location.reload(); return; }
      if (tries < 20) again();
    };
    x.onerror = function () { if (tries < 20) again(); };
    x.send();
  }
  again();
})();
