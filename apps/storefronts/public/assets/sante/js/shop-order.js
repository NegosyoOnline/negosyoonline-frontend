/* The Affiliate Shop page (ruling LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B), /dashboard/shop/. Ported from TWCinc static/dashboard/subscriber/js/commerce.js
   (the Order Builder: Add to cart and the cart's - / + steps, search / category / sort, the saved-recipient dropdown with its remove dialog, "+ Register new recipient" with Save and Cancel,
   the shipping quote, Place order, the confirm modal, one idempotency key per checkout), adapted to the Santé dashboard (all products are on the page, so the filters work in the page).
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

  /* The optional recipient email: "" is fine, anything else must look like an address. */
  function emailOk(text) { var t = String(text || "").trim(); return !t || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t); }

  /* The email typed in "Register new recipient" is kept with that recipient in this browser (the saved recipient has no email field on the server), keyed by the recipient's id.
     It goes with the order as contact_email when that recipient is chosen; with none, the order's updates go to the account email, as before. */
  var EMAILS_KEY = "no-shop-recipient-emails";
  function emailBook() {
    try { var b = JSON.parse(window.localStorage.getItem(EMAILS_KEY) || "{}"); return b && typeof b === "object" && !Array.isArray(b) ? b : {}; } catch (e) { return {}; }
  }
  function emailFor(id) { var v = emailBook()[id]; return typeof v === "string" ? v : ""; }
  function keepEmail(id, email) {
    try { var b = emailBook(); if (email) b[id] = email; else delete b[id]; window.localStorage.setItem(EMAILS_KEY, JSON.stringify(b)); } catch (e) { /* storage blocked: the email is not kept */ }
  }

  window.NOShop = { peso: peso, cartRows: cartRows, mobileOf: mobileOf, emailOk: emailOk, emailFor: emailFor, keepEmail: keepEmail };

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
  function say(text) { var n = byId("sh-live"); if (n) n.textContent = text; }
  function show(n, on) { if (n) n.hidden = !on; }
  function setText(id, text) { var n = byId(id); if (n) n.textContent = text; }
  function problem(r, fallback) { var d = r && r.data, e = d && d.error; return (d && d.message) || (e && e.message) || (r && r.status === 0 ? DOWN : fallback); }

  /* ---- products: Add to cart, and the search / category / sort row (TWCinc's catalog controls, here over the cards already on the page) ---- */
  var grid = byId("sh-cards");
  var cards = Array.prototype.slice.call(root.querySelectorAll("[data-sh-card]"));
  cards.forEach(function (card, n) {
    var id = card.getAttribute("data-product-id"), h = card.querySelector(".nm");
    card.sortIndex = n;
    info[id] = { name: h ? h.textContent : "Product", unit: card.getAttribute("data-unit") || "", srp: card.getAttribute("data-srp") || "" };
    var add = card.querySelector("[data-sh-add]");
    if (add) add.addEventListener("click", function () { setQty(id, (qty[id] || 0) + 1); });
  });
  var searchEl = byId("ob-search"), clearEl = byId("ob-search-clear"), catEl = byId("ob-cat"), sortEl = byId("ob-sort");
  function applyFilters() {
    if (!grid) return;
    var q = searchEl ? searchEl.value.trim().toLowerCase() : "", cat = catEl ? catEl.value : "", sort = sortEl ? sortEl.value : "default", shown = 0;
    var ordered = cards.slice().sort(function (a, b) {
      if (sort === "price_low") return (+a.getAttribute("data-price")) - (+b.getAttribute("data-price")) || a.sortIndex - b.sortIndex;
      if (sort === "price_high") return (+b.getAttribute("data-price")) - (+a.getAttribute("data-price")) || a.sortIndex - b.sortIndex;
      return a.sortIndex - b.sortIndex;
    });
    ordered.forEach(function (c) {
      var ok = (!q || (c.getAttribute("data-find") || "").indexOf(q) >= 0) && (!cat || c.getAttribute("data-category") === cat);
      c.hidden = !ok; if (ok) shown++;
      grid.appendChild(c);
    });
    show(byId("sh-nomatch"), !shown);
    show(clearEl, !!q);
  }
  function resetFilters() {
    if (searchEl) searchEl.value = "";
    if (catEl) { catEl.value = ""; if (catEl.ibSync) catEl.ibSync(); }
    applyFilters();
  }
  if (searchEl) searchEl.addEventListener("input", applyFilters);
  if (clearEl) clearEl.addEventListener("click", function () { searchEl.value = ""; applyFilters(); searchEl.focus(); });
  var nmClear = byId("sh-nomatch-clear"); if (nmClear) nmClear.addEventListener("click", resetFilters);
  if (D && D.combo) {
    if (catEl) D.combo(catEl, "Filter by category");
    if (sortEl) D.combo(sortEl, "Sort products");
  }
  if (catEl) catEl.addEventListener("change", applyFilters);
  if (sortEl) sortEl.addEventListener("change", applyFilters);

  function setQty(id, n) {
    n = Math.max(0, Math.min(MAXQ, n));
    if (n) qty[id] = n; else delete qty[id];
    queueQuote();
  }
  function chosenLines() { return Object.keys(qty).map(function (id) { return { id: id, qty: qty[id] }; }); }
  function itemCount() { var n = 0; Object.keys(qty).forEach(function (k) { n += qty[k]; }); return n; }

  /* The address of the chosen saved recipient, once complete. With the address, the quote stops being an estimate. */
  function address() {
    if (!saved) return null;
    var r = saved.address;
    return r.province && r.city && r.barangay ? { province: r.province, city: r.city, barangay: r.barangay, zip: r.zip } : null;
  }
  function addressFull() {
    var a = address(); if (!a) return null;
    return { line: saved.address.line, barangay: a.barangay, city: a.city, province: a.province, zip: a.zip, landmark: saved.address.landmark };
  }

  function queueQuote() {
    var n = ++seq;
    show(byId("sh-cart-err"), false);
    if (timer) clearTimeout(timer);
    if (!chosenLines().length) { quote = null; draw(); return; }
    setReview(false); drawCount();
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
      e.textContent = problem(r, "We could not price your cart. Please try again.");
      show(e, true);
      return null;
    });
  }

  /* a cart line, after TWCinc _cart_items.html: name, - n +, the server's line price; the unit price and the struck SRP sit small under the name */
  function stepBtn(cls, text, label, on) { var b = el("button", cls, text); b.type = "button"; b.setAttribute("aria-label", label); b.addEventListener("click", on); return b; }
  function cartLine(r) {
    var li = el("div", "li"), nm = el("span", "nm", r.name), qb = el("span", "qty"), unit = el("small", "u");
    if (r.unit) { unit.appendChild(document.createTextNode(r.unit)); if (r.srp) { unit.appendChild(document.createTextNode(" ")); unit.appendChild(el("s", "sh-srp", r.srp)); } nm.appendChild(unit); }
    qb.appendChild(stepBtn("ob-dec", "−", "Remove one " + r.name, function () { setQty(r.id, (qty[r.id] || 0) - 1); }));
    qb.appendChild(el("b", "", String(r.quantity)));
    var inc = stepBtn("ob-inc", "+", "Add one " + r.name, function () { setQty(r.id, (qty[r.id] || 0) + 1); });
    inc.disabled = r.quantity >= MAXQ; qb.appendChild(inc);
    li.appendChild(nm); li.appendChild(qb); li.appendChild(el("span", "lp", r.line));
    return li;
  }
  /* the side panel sticks only while it fits the screen; taller, it scrolls with the page (no inner scrollbar) */
  var sideEl = byId("sh-cart");
  function fitSide() { if (sideEl) sideEl.classList.toggle("is-tall", sideEl.offsetHeight > window.innerHeight - 100); }
  if (sideEl) {
    window.addEventListener("resize", fitSide);
    if (window.ResizeObserver) new ResizeObserver(fitSide).observe(sideEl);
  }
  function draw() { drawCart(); drawCount(); fitSide(); }
  function drawCount() { var n = itemCount(); setText("sh-count", n + (n === 1 ? " item" : " items")); }
  function drawCart() {
    var box = clear(byId("sh-lines")), rows = cartRows(quote, info);
    if (!rows.length) {
      box.appendChild(el("div", "ob-cart-empty", chosenLines().length ? "Pricing your order…" : "Cart is empty."));
      ["sh-subtotal", "sh-shipping", "sh-total"].forEach(function (id) { setText(id, "—"); });
      setText("sh-ship-label", "Shipping"); show(byId("sh-ship-hint"), false); setReview(false);
      var pe = byId("sh-cart-err"), pm = quote ? (quote.errors || []).join(" ") : ""; pe.textContent = pm; pe.hidden = !pm;
      return;
    }
    rows.forEach(function (r) { box.appendChild(cartLine(r)); });
    var sh = quote.shipping || {}, est = sh.estimated === true;
    setText("sh-subtotal", peso(quote.subtotal_centavos));
    setText("sh-shipping", sh.available === false ? "—" : shipText(sh));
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
  function formOpen() { var f = byId("sh-rec-form"); return !!f && f.classList.contains("open"); }
  function setReview(on) { var b = byId("sh-place"); if (b) b.disabled = !on || busy || formOpen(); }

  /* ---- the recipient (TWCinc's recipient row): the house dropdown of saved recipients and the remove button; a chosen one brings its own address and reprices the shipping ---- */
  var sel = byId("sh-saved"), delBtn = byId("sh-rec-del"), recErr = byId("sh-rec-err");
  function localMobile(m) { var d = String(m || "").replace(/\D/g, ""); if (d.indexOf("63") === 0) d = d.slice(2); else if (d.indexOf("0") === 0) d = d.slice(1); return d.length === 10 ? d.slice(0, 3) + " " + d.slice(3, 6) + " " + d.slice(6) : d; }
  function addrText(a) { return [a.line, a.barangay, a.city, a.province, a.zip].filter(Boolean).join(", ") + (a.landmark ? " (" + a.landmark + ")" : ""); }
  function pick(id) {
    saved = recipients.filter(function (r) { return r.id === id; })[0] || null;
    var note = byId("sh-saved-addr");
    if (note) { note.textContent = saved ? addrText(saved.address) : ""; note.hidden = !saved; }
    if (delBtn) delBtn.disabled = !saved;
    show(recErr, false);
    if (chosenLines().length) queueQuote();
  }
  if (sel) {
    if (D && D.combo) D.combo(sel, "Saved recipients", { blankEmpty: true });
    sel.addEventListener("change", function () { pick(sel.value); });
  }

  /* remove a saved recipient: TWCinc's confirm dialog, then the backend's archive */
  var delGo = byId("sh-del-go");
  if (delBtn) delBtn.addEventListener("click", function () {
    if (!saved) return;
    setText("sh-del-name", saved.name); setText("sh-del-mobile", "+63 " + localMobile(saved.mobile)); setText("sh-del-address", addrText(saved.address));
    show(byId("sh-del-err"), false);
    openModal("sh-delrec", delGo);
  });
  if (delGo) delGo.addEventListener("click", function () {
    if (!saved || busy) return;
    var id = saved.id, e = byId("sh-del-err"); busy = true; delGo.disabled = true; e.hidden = true;
    D.call("POST", "/recipients/" + encodeURIComponent(id) + "/archive", {}).then(function (r) {
      busy = false; delGo.disabled = false;
      if (!r.ok) { e.textContent = problem(r, "We could not remove this recipient. Please try again."); e.hidden = false; return; }
      recipients = recipients.filter(function (x) { return x.id !== id; });
      keepEmail(id, "");
      Array.prototype.slice.call(sel.children).forEach(function (o) { if (o.value === id) sel.removeChild(o); });
      sel.value = ""; if (sel.ibSync) sel.ibSync();
      pick("");
      closeModal("sh-delrec");
      D.toast("Recipient removed");
    });
  });

  /* "+ Register new recipient": the form slides open, the button becomes "Save recipient", Cancel closes it (TWCinc openRecipientForm / closeRecipientForm / submitRecipient) */
  var form = byId("sh-rec-form"), newBtn = byId("sh-new-recipient"), cancelBtn = byId("sh-cancel-recipient"), row = byId("sh-rec-row");
  function errFor(name, text) {
    var n = root.querySelector('[data-sh-err="' + name + '"]');
    if (n) { n.textContent = text || ""; n.hidden = !text; }
    return n;
  }
  function clearErrors() {
    Array.prototype.forEach.call(root.querySelectorAll("[data-sh-err]"), function (n) { n.textContent = ""; n.hidden = true; });
    show(byId("sh-form-err"), false); show(byId("sh-c-err"), false); show(byId("sh-place-err"), false); show(recErr, false);
  }
  function formError(text) { var e = byId("sh-form-err"); e.textContent = text; show(e, true); }
  function openForm() {
    form.classList.add("open"); newBtn.textContent = "Save recipient"; cancelBtn.hidden = false;
    if (row) row.hidden = true; show(byId("sh-saved-addr"), false); show(recErr, false);
    setReview(!!quote && quote.ok === true && !!quote.fingerprint);
    var n = byId("sh-name"); if (n) n.focus();
  }
  function closeForm() {
    form.classList.remove("open"); newBtn.textContent = "+ Register new recipient"; cancelBtn.hidden = true;
    if (row) row.hidden = false; show(byId("sh-saved-addr"), !!saved);
    clearErrors();
    setReview(!!quote && quote.ok === true && !!quote.fingerprint);
  }
  function checkForm() {
    clearErrors();
    var bad = 0;
    if (!val("sh-name")) { errFor("receiver_name", "Enter the recipient's name."); bad++; }
    if (!mobileOf(val("sh-mobile"))) { errFor("receiver_mobile", "Enter a mobile number, for example 917 123 4567."); bad++; }
    var a = { province: val("sh-province"), city: val("sh-city"), barangay: val("sh-barangay"), zip: val("sh-zip") };
    if (!emailOk(val("sh-rec-email"))) { errFor("receiver_email", "Enter a valid email address."); bad++; }
    if (!a.province || !a.city || !a.barangay) { formError("Choose your province, city and barangay."); bad++; }
    else if (!/^\d{4}$/.test(a.zip)) { formError("Enter the 4-digit ZIP code for this address."); bad++; }
    if (!val("sh-line")) { errFor("line", "Enter your street name, building or house number."); bad++; }
    if (!val("sh-landmark")) { errFor("landmark", "Enter a landmark near the address."); bad++; }
    return bad ? null : a;
  }
  function addOption(r) {
    var o = el("option", "", r.name + " · " + localMobile(r.mobile) + " · " + [r.address.barangay, r.address.city].filter(Boolean).join(", ")); o.value = r.id;
    sel.appendChild(o);
  }
  function saveRecipient() {
    if (busy) return;
    var a = checkForm(); if (!a) { focusFirst(); return; }
    busy = true; newBtn.disabled = true;
    D.call("POST", "/recipients", { name: val("sh-name"), mobile: mobileOf(val("sh-mobile")), address: { line: val("sh-line"), barangay: a.barangay, city: a.city, province: a.province, zip: a.zip, landmark: val("sh-landmark") } }).then(function (r) {
      busy = false; newBtn.disabled = false;
      var d = r.data;
      if (!r.ok || !d || typeof d.id !== "string" || !d.address) { formError(problem(r, "We could not save this recipient. Please try again.")); return; }
      var rec = { id: d.id, name: String(d.name || val("sh-name")), mobile: String(d.mobile || mobileOf(val("sh-mobile"))), address: d.address };
      recipients.push(rec); addOption(rec);
      keepEmail(rec.id, val("sh-rec-email"));
      ["sh-name", "sh-mobile", "sh-rec-email", "sh-line", "sh-landmark"].forEach(function (id) { var n = byId(id); if (n) n.value = ""; });
      closeForm();
      sel.value = rec.id; if (sel.ibSync) sel.ibSync();
      pick(rec.id);
      D.toast("Recipient saved");
    });
  }
  if (newBtn && form) {
    newBtn.addEventListener("click", function () { if (formOpen()) saveRecipient(); else openForm(); });
    cancelBtn.addEventListener("click", closeForm);
    form.addEventListener("submit", function (e) { e.preventDefault(); saveRecipient(); });
  }

  function focusFirst() {
    var e = root.querySelector("[data-sh-err]:not([hidden]), #sh-form-err:not([hidden]), #sh-rec-err:not([hidden]), #sh-place-err:not([hidden])");
    if (e && e.scrollIntoView) e.scrollIntoView({ block: "center" });
  }

  /* ---- the dialogs: the order confirmation and the remove-recipient confirm share one helper (Escape and the backdrop cancel, focus stays inside, restored on close) ---- */
  var openId = "";
  function openModal(id, focus) {
    var m = byId(id); if (!m) return;
    lastFocus = document.activeElement; openId = id;
    m.hidden = false; document.body.style.overflow = "hidden";
    var f = focus || m.querySelector("button"); if (f) { f.disabled = false; f.focus(); }
    document.addEventListener("keydown", onKey);
  }
  function closeModal(id) {
    var m = byId(id || openId); if (m) m.hidden = true;
    openId = ""; document.body.style.overflow = ""; document.removeEventListener("keydown", onKey);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(e) {
    var m = byId(openId); if (!m) return;
    if (e.key === "Escape") { e.preventDefault(); if (!busy) closeModal(); return; }
    if (e.key !== "Tab") return;
    var items = Array.prototype.filter.call(m.querySelectorAll("button"), function (n) { return !n.disabled; });
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  Array.prototype.forEach.call(root.querySelectorAll("[data-sh-close]"), function (n) { n.addEventListener("click", function () { if (!busy) closeModal(); }); });
  Array.prototype.forEach.call(root.querySelectorAll(".ob-modal-backdrop"), function (b) { b.addEventListener("mousedown", function (e) { if (e.target === b && !busy) closeModal(); }); });

  /* ---- Place order: the checks first (a recipient), a fresh quote with the chosen address, then TWCinc's confirm dialog with the server's own figures ---- */
  function openConfirm() {
    var box = clear(byId("sh-confirm-lines"));
    cartRows(quote, info).forEach(function (r) {
      var it = el("div", "ob-cfm-item"); it.appendChild(el("span", "ob-cfm-item-nm", r.name)); it.appendChild(el("span", "ob-cfm-item-qty", "× " + r.quantity + " · " + r.line)); box.appendChild(it);
    });
    setText("sh-c-subtotal", peso(quote.subtotal_centavos));
    setText("sh-c-shipping", shipText(quote.shipping) + (quote.shipping.estimated && quote.shipping.charged_centavos > 0 ? " (estimate)" : ""));
    setText("sh-c-total", peso(quote.total_centavos));
    var f = addressFull() || {};
    setText("sh-c-name", saved.name); setText("sh-c-mobile", "+63 " + localMobile(saved.mobile));
    setText("sh-c-address", [f.line, f.barangay, f.city, f.province].filter(Boolean).join(", ") + (f.zip ? " " + f.zip : "") + (f.landmark ? " (" + f.landmark + ")" : ""));
    show(byId("sh-c-err"), false);
    openModal("sh-confirm", byId("sh-confirm-go"));
  }
  byId("sh-place").addEventListener("click", function () {
    if (busy) return;
    clearErrors();
    var pe = byId("sh-place-err");
    if (!saved) { recErr.textContent = "Choose or register a recipient first."; show(recErr, true); focusFirst(); return; }
    if (!address()) { recErr.textContent = "This saved recipient has no complete address. Register a new recipient."; show(recErr, true); focusFirst(); return; }
    if (!chosenLines().length) { pe.textContent = "Your cart is empty."; show(pe, true); return; }
    var b = byId("sh-place"); b.disabled = true;
    requote().then(function (q) { b.disabled = false; setReview(!!q); if (q) openConfirm(); else focusFirst(); });
  });

  /* Placed: the page goes to Xendit's invoice (by navigation, as the Membership Pack's pay page does); the link is the fallback. With no invoice yet, the order page says so. */
  function placed(order) {
    closeModal("sh-confirm");
    show(byId("sh-form"), false);
    setText("sh-placed-no", order.order_number);
    var orderPage = ORDERS + encodeURIComponent(order.order_id) + "/", target = typeof order.invoice_url === "string" && /^https:\/\//.test(order.invoice_url) ? order.invoice_url : orderPage;
    var a = byId("sh-placed-link"); if (a) a.setAttribute("href", target);
    var p = byId("sh-placed"); p.hidden = false;
    var h = byId("sh-placed-h"); if (h) h.focus();
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    setTimeout(function () { window.location.assign(target); }, 700);
  }

  /* The post: the backend's own field names. The address is one JSON text, the lines another. */
  function formData() {
    var fd = new FormData();
    fd.append("submit_key", IDEM);
    fd.append("fingerprint", quote.fingerprint || "");
    fd.append("lines", JSON.stringify(chosenLines()));
    fd.append("address", JSON.stringify(addressFull()));
    fd.append("receiver_name", saved.name);
    fd.append("receiver_mobile", mobileOf(saved.mobile));
    fd.append("contact_email", emailFor(saved.id));
    return fd;
  }

  /* The server's refusals: any field message shows in the dialog; a changed price reprices and says so. */
  function refused(status, data) {
    var e = byId("sh-c-err"), fields = (data && data.fields) || {}, msgs = [], msg = (data && data.message) || "";
    Object.keys(fields).forEach(function (k) { msgs.push(fields[k]); });
    if (msgs.length) { e.textContent = msgs.join(" "); show(e, true); return; }
    if (status === 409) {
      e.textContent = msg || "Your order changed. Please review it and try again."; show(e, true);
      requote().then(function (q) { if (q) { setText("sh-c-subtotal", peso(q.subtotal_centavos)); setText("sh-c-shipping", shipText(q.shipping)); setText("sh-c-total", peso(q.total_centavos)); } });
      return;
    }
    e.textContent = msg || (status === 0 ? DOWN : "We could not place your order. Please try again.");
    show(e, true);
  }

  byId("sh-confirm-go").addEventListener("click", function () {
    if (busy || !quote || !saved) return;
    busy = true; var go = byId("sh-confirm-go"); go.disabled = true; go.setAttribute("aria-busy", "true"); go.classList.add("is-loading"); show(byId("sh-c-err"), false);
    fetch(API + "/orders", { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: formData() })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, ok: r.ok, data: d }; }); })
      .catch(function () { return { status: 0, ok: false, data: {} }; })
      .then(function (r) {
        busy = false; go.disabled = false; go.removeAttribute("aria-busy"); go.classList.remove("is-loading");
        if (r.status === 401) { location.replace("/"); return; }
        if (r.ok && r.data && r.data.order_number && r.data.order_id) { placed(r.data); return; }
        var e = r.data && r.data.error, flat = { message: e && e.message, fields: {} };
        if (e && e.fields) Object.keys(e.fields).forEach(function (k) { var v = e.fields[k]; flat.fields[k] = Array.isArray(v) ? v.join(" ") : String(v); });
        refused(r.status, flat);
      });
  });
})();
