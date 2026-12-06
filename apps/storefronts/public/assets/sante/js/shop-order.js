/* The Affiliate Shop page (ruling LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B), /dashboard/shop/. Ported from TWCinc static/dashboard/subscriber/js/commerce.js
   (the Order Builder: quantity steps, the cart panel, the shipping quote, the confirm modal, one idempotency key per checkout), adapted to the Santé dashboard.
   The cart is kept in the page and repriced by the server on every change (POST /dashboard/shop/api/quote); the page never computes a price, a discount or a total,
   it only shows what the server returned. The order is one multipart post to /dashboard/shop/api/orders; payment is Xendit only: the answer carries the invoice address and the page goes there. Every word from an
   answer reaches the page through textContent only. Plain ES5, no inline script. window.NOShop holds the pure helpers (formatting, cart rows) for the tests. */
(function () {
  "use strict";

  /* centavos -> "₱1,234.00" (a display of the server's number, not a calculation) */
  function peso(c) {
    if (typeof c !== "number" || !isFinite(c)) return "";
    var s = (Math.abs(c) / 100).toFixed(2).split("."), whole = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (c < 0 ? "-" : "") + "₱" + whole + "." + s[1];
  }
  /* The rows of the cart panel from a server quote. `info` is what the product cards carry: the name, the unit price the server gave and the SRP when it is higher
     (shown struck through). The line total is the server's own; nothing is added up here. A line the server could not price (not available) is left out. */
  function cartRows(quote, info) {
    var out = [];
    ((quote && quote.lines) || []).forEach(function (l) {
      if (!l.quantity || l.available === false) return;
      var i = info[l.id] || {};
      out.push({ id: l.id, name: l.name || i.name || "Product", quantity: l.quantity, unit: i.unit || "", srp: i.srp || "", line: peso(l.line_total_centavos) });
    });
    return out;
  }

  /* The +63 box: the digits after +63 (a pasted 0917..., 63917... or +63917... all read the same). "" until there are 10 starting with 9. */
  function mobileOf(text) {
    var d = String(text || "").replace(/\D/g, "");
    if (d.indexOf("63") === 0) d = d.slice(2); else if (d.indexOf("0") === 0) d = d.slice(1);
    return /^9\d{9}$/.test(d) ? "+63" + d : "";
  }

  window.NOShop = { peso: peso, cartRows: cartRows, mobileOf: mobileOf };

  var root = document.getElementById("pp-dash-shop");
  if (!root) return;
  var D = window.NOOwner;
  var API = root.getAttribute("data-owner-api") || "/dashboard/shop/api";
  var IDEM = root.getAttribute("data-idem") || "";
  var MAXQ = parseInt(root.getAttribute("data-max-qty") || "99", 10);
  var ORDERS = root.getAttribute("data-orders") || "/dashboard/shop/orders/";
  var DOWN = "We could not reach the server. Please check your connection and try again.";

  var saved = null, recipients = [];
  try { recipients = JSON.parse(root.getAttribute("data-recipients") || "[]"); } catch (e) { recipients = []; }
  var qty = {}, info = {}, quote = null, seq = 0, timer = null, busy = false, lastFocus = null;

  function byId(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function val(id) { var n = byId(id); return n ? String(n.value || "").trim() : ""; }
  function named(name) { return root.querySelector('[name="' + name + '"]'); }
  function say(text) { var n = byId("sh-live"); if (n) n.textContent = text; }
  function show(n, on) { if (n) n.hidden = !on; }
  function setText(id, text) { var n = byId(id); if (n) n.textContent = text; }

  var cards = root.querySelectorAll("[data-sh-card]");
  Array.prototype.forEach.call(cards, function (card) {
    var id = card.getAttribute("data-product-id"), h = card.querySelector(".sh-name");
    info[id] = { name: h ? h.textContent : "Product", unit: card.getAttribute("data-unit") || "", srp: card.getAttribute("data-srp") || "" };
    var minus = card.querySelector("[data-sh-minus]"), plus = card.querySelector("[data-sh-plus]");
    if (minus) minus.addEventListener("click", function () { setQty(id, (qty[id] || 0) - 1); });
    if (plus) plus.addEventListener("click", function () { setQty(id, (qty[id] || 0) + 1); });
  });

  function cardOf(id) { return root.querySelector('[data-sh-card][data-product-id="' + id + '"]'); }
  function setQty(id, n) {
    n = Math.max(0, Math.min(MAXQ, n));
    if (n) qty[id] = n; else delete qty[id];
    var card = cardOf(id);
    if (card) {
      setText2(card.querySelector("[data-sh-qty]"), String(n));
      var m = card.querySelector("[data-sh-minus]"), p = card.querySelector("[data-sh-plus]");
      if (m) m.disabled = n <= 0;
      if (p) p.disabled = n >= MAXQ;
      card.classList.toggle("is-in", n > 0);
    }
    updateBar();
    queueQuote();
  }
  function setText2(n, t) { if (n) n.textContent = t; }
  function chosenLines() { return Object.keys(qty).map(function (id) { return { id: id, qty: qty[id] }; }); }

  /* The address, once complete: a saved recipient's, or the one typed in the picker. With the address, the quote stops being an estimate. */
  function address() {
    if (saved) { var r = saved.address; return r.province && r.city && r.barangay ? { province: r.province, city: r.city, barangay: r.barangay, zip: r.zip } : null; }
    var a = { province: val("sh-province"), city: val("sh-city"), barangay: val("sh-barangay"), zip: val("sh-zip") };
    return a.province && a.city && a.barangay ? a : null;
  }
  function addressFull() {
    var a = address(); if (!a) return null;
    return saved ? { line: saved.address.line, barangay: a.barangay, city: a.city, province: a.province, zip: a.zip, landmark: saved.address.landmark }
      : { line: val("sh-line"), barangay: a.barangay, city: a.city, province: a.province, zip: a.zip, landmark: val("sh-landmark") };
  }

  function queueQuote() {
    var n = ++seq;
    show(byId("sh-cart-err"), false);
    if (timer) clearTimeout(timer);
    if (!chosenLines().length) { quote = null; draw(); return; }
    setReview(false);
    timer = setTimeout(function () { requote(n); }, 250);
  }
  function requote(n) {
    var mine = n || ++seq, body = { lines: chosenLines() }, a = address();
    if (a) body.address = a;
    return D.call("POST", "/quote", body).then(function (r) {
      if (mine !== seq) return null;
      if (r.ok && r.data && Array.isArray(r.data.lines) && r.data.shipping) { quote = r.data; draw(); return quote.ok ? quote : null; }
      quote = null; draw();
      var e = byId("sh-cart-err");
      e.textContent = (r.data && r.data.message) || (r.status === 0 ? DOWN : "We could not price your cart. Please try again.");
      show(e, true);
      return null;
    });
  }

  function lineItem(r, removable) {
    var li = el("li", "sh-line"), nm = el("span", "sh-line-n", r.name), pr = el("span", "sh-line-p");
    nm.appendChild(el("small", "", " × " + r.quantity));
    if (r.unit) pr.appendChild(el("span", "sh-now", r.unit));
    if (r.srp) { var s = el("s", "sh-srp", r.srp); pr.appendChild(document.createTextNode(" ")); pr.appendChild(s); }
    li.appendChild(nm); li.appendChild(pr); li.appendChild(el("span", "sh-line-t", r.line));
    if (removable) {
      var rm = el("button", "sh-rm", "Remove"); rm.type = "button"; rm.setAttribute("aria-label", "Remove " + r.name + " from your order");
      rm.addEventListener("click", function () { setQty(r.id, 0); });
      li.appendChild(rm);
    }
    return li;
  }
  function draw() { drawCart(); updateBar(); }
  /* the phone's sticky summary bar: the item count and the server's total, and a button down to the order and the recipient */
  function updateBar() {
    var bar = byId("sh-bar"); if (!bar) return;
    var n = 0; Object.keys(qty).forEach(function (k) { n += qty[k]; });
    bar.hidden = !n; if (!n) return;
    setText("sh-bar-n", n + (n === 1 ? " item · " : " items · "));
    setText("sh-bar-total", quote && quote.ok !== false && typeof quote.total_centavos === "number" ? peso(quote.total_centavos) : "Pricing\u2026");
  }
  var barGo = byId("sh-bar-go");
  if (barGo) barGo.addEventListener("click", function () { var t = byId("sh-cart"); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
  function drawCart() {
    var ul = clear(byId("sh-lines")), rows = cartRows(quote, info);
    if (!rows.length) {
      ul.appendChild(el("li", "sh-empty", chosenLines().length ? "Pricing your order…" : "Your cart is empty. Add a product to start your order."));
      ["sh-subtotal", "sh-shipping", "sh-total"].forEach(function (id) { setText(id, "—"); });
      setText("sh-ship-label", "Shipping"); show(byId("sh-ship-hint"), false); setReview(false);
      var pe = byId("sh-cart-err"), pm = quote ? (quote.errors || []).join(" ") : ""; pe.textContent = pm; pe.hidden = !pm;
      return;
    }
    rows.forEach(function (r) { ul.appendChild(lineItem(r, true)); });
    var sh = quote.shipping || {}, est = sh.estimated === true;
    setText("sh-subtotal", peso(quote.subtotal_centavos));
    setText("sh-shipping", sh.available === false ? "\u2014" : shipText(sh));
    setText("sh-total", peso(quote.total_centavos));
    setText("sh-ship-label", est && sh.charged_centavos > 0 ? "Shipping (estimate)" : "Shipping");
    var hint = byId("sh-ship-hint"), more = typeof sh.more_for_free_centavos === "number" && sh.more_for_free_centavos > 0 ? "Add " + peso(sh.more_for_free_centavos) + " more for free shipping." : "";
    if (hint) { hint.textContent = more || sh.note || "Shipping is an estimate until you choose your delivery address."; hint.hidden = !(more || sh.note || (est && sh.charged_centavos > 0)); }
    var problems = (quote.errors || []).concat(quote.lines.filter(function (l) { return l.available === false && l.error; }).map(function (l) { return l.error; }));
    var ce = byId("sh-cart-err"); ce.textContent = problems.join(" "); ce.hidden = !problems.length;
    setReview(quote.ok === true && !!quote.fingerprint);
    if (quote.ok) say("Your order total is " + peso(quote.total_centavos));
  }
  /* the shipping the server charged: "Free shipping" when it is 0 (the store owner's minimum is reached, or none is set) */
  function shipText(sh) { return sh.charged_centavos === 0 ? "Free shipping" : peso(sh.charged_centavos); }
  function setReview(on) { var b = byId("sh-review"); if (b) b.disabled = !on || busy; }

  /* ---- saved recipients (TWCinc's recipient dropdown): the house dropdown; a saved one fills the name and mobile and brings its own address ---- */
  var sel = byId("sh-saved");
  function localMobile(m) { var d = String(m || "").replace(/\D/g, ""); if (d.indexOf("63") === 0) d = d.slice(2); else if (d.indexOf("0") === 0) d = d.slice(1); return d.length === 10 ? d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6) : d; }
  function pick(id) {
    saved = recipients.filter(function (r) { return r.id === id; })[0] || null;
    var addr = byId("sh-addr"), note = byId("sh-saved-addr"), rm = byId("sh-saved-remove");
    if (addr) addr.hidden = !!saved;
    if (saved) {
      byId("sh-name").value = saved.name; byId("sh-mobile").value = localMobile(saved.mobile);
      var a = saved.address;
      note.textContent = [a.line, a.barangay, a.city, a.province, a.zip].filter(Boolean).join(", ") + (a.landmark ? " (" + a.landmark + ")" : "");
    }
    if (note) note.hidden = !saved;
    if (rm) rm.hidden = !saved;
    clearErrors();
    if (chosenLines().length) queueQuote();
  }
  if (sel && D && D.combo) {
    D.combo(sel, "Saved recipients");
    sel.addEventListener("change", function () { pick(sel.value); });
    var rmBtn = byId("sh-saved-remove");
    if (rmBtn) rmBtn.addEventListener("click", function () {
      if (!saved) return;
      var id = saved.id, e = byId("sh-saved-err"); rmBtn.disabled = true; e.hidden = true;
      D.call("POST", "/recipients/" + encodeURIComponent(id) + "/archive", {}).then(function (r) {
        rmBtn.disabled = false;
        if (!r.ok) { e.textContent = (r.data && r.data.message) || "We could not remove this recipient. Please try again."; e.hidden = false; return; }
        recipients = recipients.filter(function (x) { return x.id !== id; });
        Array.prototype.slice.call(sel.children).forEach(function (o) { if (o.value === id) sel.removeChild(o); });
        sel.value = ""; if (sel.ibSync) sel.ibSync();
        pick("");
        if (!recipients.length) { var box = byId("sh-saved-box"); if (box) box.hidden = true; }
        D.toast("Recipient removed");
      });
    });
  }

  /* ---- the address: a new address reprices the shipping ---- */
  ["sh-province", "sh-city", "sh-barangay"].forEach(function (id) {
    var n = byId(id); if (n) { n.addEventListener("change", function () { if (chosenLines().length) queueQuote(); }); }
  });
  /* the address picker writes the three hidden inputs and fires change on them; a poll covers a script that sets value without the event */
  var lastAddr = "";
  setInterval(function () {
    var a = address(), k = a ? a.province + "|" + a.city + "|" + a.barangay : "";
    if (k !== lastAddr) { lastAddr = k; if (chosenLines().length) queueQuote(); }
  }, 700);

  /* ---- checks before the server's own ---- */
  function errFor(name, text) {
    var n = root.querySelector('[data-sh-err="' + name + '"]');
    if (n) { n.textContent = text || ""; n.hidden = !text; }
    return n;
  }
  function clearErrors() {
    Array.prototype.forEach.call(root.querySelectorAll("[data-sh-err]"), function (n) { n.textContent = ""; n.hidden = true; });
    show(byId("sh-form-err"), false); show(byId("sh-c-err"), false);
  }
  function formError(text) { var e = byId("sh-form-err"); e.textContent = text; show(e, true); }

  function check() {
    clearErrors();
    var bad = [];
    function need(name, id, text) { if (!val(id)) { errFor(name, text); bad.push(name); } }
    need("receiver_name", "sh-name", "Enter the recipient's name.");
    if (!mobileOf(val("sh-mobile"))) { errFor("receiver_mobile", "Enter a mobile number, for example 917 123 4567."); bad.push("receiver_mobile"); }
    var email = val("sh-email");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { errFor("contact_email", "Enter a valid email address."); bad.push("contact_email"); }
    if (!saved) {
      var a = address();
      if (!a) { formError("Choose your province, city and barangay."); bad.push("province"); }
      else if (!/^\d{4}$/.test(val("sh-zip"))) { formError("Enter the 4-digit ZIP code for this address."); bad.push("zip"); }
      need("line", "sh-line", "Enter your street name, building or house number.");
      need("landmark", "sh-landmark", "Enter a landmark near the address.");
    } else if (!address()) { formError("This saved recipient has no complete address. Choose New recipient and enter one."); bad.push("province"); }
    return bad;
  }

  function focusFirst() {
    var e = root.querySelector("[data-sh-err]:not([hidden]), #sh-form-err:not([hidden])");
    if (e && e.scrollIntoView) e.scrollIntoView({ block: "center" });
  }

  /* ---- the confirm modal ---- */
  var modal = byId("sh-confirm");
  function openModal() {
    var ul = clear(byId("sh-confirm-lines"));
    cartRows(quote, info).forEach(function (r) { ul.appendChild(lineItem(r, false)); });
    setText("sh-c-subtotal", peso(quote.subtotal_centavos));
    setText("sh-c-shipping", shipText(quote.shipping) + (quote.shipping.estimated && quote.shipping.charged_centavos > 0 ? " (estimate)" : ""));
    setText("sh-c-total", peso(quote.total_centavos));
    var f = addressFull() || {};
    setText("sh-c-who", val("sh-name") + ", +63 " + val("sh-mobile") + " \u00B7 " + [f.line, f.barangay, f.city, f.province].filter(Boolean).join(", ") + " " + (f.zip || ""));
    lastFocus = document.activeElement;
    modal.hidden = false; document.body.style.overflow = "hidden";
    var go = byId("sh-confirm-go"); if (go) { go.disabled = false; go.focus(); }
    document.addEventListener("keydown", onKey);
  }
  function closeModal() {
    modal.hidden = true; document.body.style.overflow = ""; document.removeEventListener("keydown", onKey);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); if (!busy) closeModal(); return; }
    if (e.key !== "Tab") return;
    var items = Array.prototype.filter.call(modal.querySelectorAll("button"), function (n) { return !n.disabled; });
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  Array.prototype.forEach.call(root.querySelectorAll("[data-sh-close]"), function (n) { n.addEventListener("click", function () { if (!busy) closeModal(); }); });

  byId("sh-review").addEventListener("click", function () {
    if (busy) return;
    var bad = check();
    if (bad.length) { focusFirst(); return; }
    /* a fresh quote with the chosen address: the confirm shows the server's own figures */
    var b = byId("sh-review"); b.disabled = true;
    requote().then(function (q) { b.disabled = false; if (q) openModal(); else focusFirst(); });
  });

  /* Placed: the page goes to Xendit's invoice (by navigation, as the Membership Pack's pay page does); the link is the fallback. With no invoice yet, the order page says so. */
  function placed(order) {
    closeModal();
    show(byId("sh-form"), false);
    setText("sh-placed-no", order.order_number);
    var orderPage = ORDERS + encodeURIComponent(order.order_id) + "/", target = typeof order.invoice_url === "string" && /^https:\/\//.test(order.invoice_url) ? order.invoice_url : orderPage;
    var a = byId("sh-placed-link"); if (a) a.setAttribute("href", target);
    var p = byId("sh-placed"); p.hidden = false;
    var h = byId("sh-placed-h"); if (h) h.focus();
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    var done = false;
    function once() { if (!done) { done = true; window.location.assign(target); } }
    var tick = byId("sh-save");
    if (!saved && tick && tick.checked && D && D.call) {
      /* Save this recipient: best effort, never blocks the payment */
      setTimeout(once, 1800);
      D.call("POST", "/recipients", { name: val("sh-name"), mobile: mobileOf(val("sh-mobile")), address: addressFull() }).then(once, once);
    } else setTimeout(once, 700);
  }

  /* The post: the backend's own field names. The address is one JSON text, the lines another. */
  function formData() {
    var fd = new FormData();
    fd.append("submit_key", IDEM);
    fd.append("fingerprint", quote.fingerprint || "");
    fd.append("lines", JSON.stringify(chosenLines()));
    fd.append("address", JSON.stringify(addressFull()));
    fd.append("receiver_name", val("sh-name"));
    fd.append("receiver_mobile", mobileOf(val("sh-mobile")));
    fd.append("contact_email", val("sh-email"));
    return fd;
  }

  /* The server's refusals: a field message goes under its field (an address field, to the one address line); a changed price reprices and says so. */
  var ADDRESS_KEYS = { province: 1, city: 1, barangay: 1, zip: 1, delivery_address: 1 };
  function refused(status, data) {
    var e = byId("sh-c-err"), fields = (data && data.fields) || {}, shown = false, msg = (data && data.message) || "";
    Object.keys(fields).forEach(function (k) {
      if (ADDRESS_KEYS[k]) { formError(fields[k]); shown = true; }
      else if (errFor(k, fields[k])) shown = true;
    });
    if (shown) { closeModal(); focusFirst(); return; }
    if (status === 409) {
      e.textContent = msg || "Your order changed. Please review it and try again."; show(e, true);
      requote().then(function (q) { if (q) { setText("sh-c-subtotal", peso(q.subtotal_centavos)); setText("sh-c-shipping", shipText(q.shipping)); setText("sh-c-total", peso(q.total_centavos)); } });
      return;
    }
    e.textContent = msg || (status === 0 ? DOWN : "We could not place your order. Please try again.");
    show(e, true);
  }

  byId("sh-confirm-go").addEventListener("click", function () {
    if (busy || !quote) return;
    busy = true; var go = byId("sh-confirm-go"); go.disabled = true; go.setAttribute("aria-busy", "true"); show(byId("sh-c-err"), false);
    fetch(API + "/orders", { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: formData() })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, ok: r.ok, data: d }; }); })
      .catch(function () { return { status: 0, ok: false, data: {} }; })
      .then(function (r) {
        busy = false; go.disabled = false; go.removeAttribute("aria-busy");
        if (r.status === 401) { location.replace("/"); return; }
        if (r.ok && r.data && r.data.order_number && r.data.order_id) { placed(r.data); return; }
        var e = r.data && r.data.error, flat = { message: e && e.message, fields: {} };
        if (e && e.fields) Object.keys(e.fields).forEach(function (k) { var v = e.fields[k]; flat.fields[k] = Array.isArray(v) ? v.join(" ") : String(v); });
        refused(r.status, flat);
      });
  });
})();
