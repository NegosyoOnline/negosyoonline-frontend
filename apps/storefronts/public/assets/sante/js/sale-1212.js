/* The 12.12 Mega Sale script (ClickUp z8uq9mr0fk), for the block at the top of the member Home (/dashboard/). The cart drawer is the slide-in basket of TWCinc's Sante merchant site (storefront.js, cart drawer section), adapted. Plain ES5, no inline code. The page's JSON block #s12-data holds what the server read from state/: the phase, the
   clock (server_now), eligibility and the three bundles with their prices. This script only draws it, ticks the countdown from the server's clock (an offset, so a refresh never resets it),
   keeps the sale-only cart in localStorage, asks the server for the quote through the same-origin proxy (/12-12-mega-sale/api/quote) and places the order the same way (the Affiliate Shop's
   flow, one multipart post), then goes to Xendit's invoice. Every word from an answer reaches the page through textContent only. window.NOSale1212 holds the pure helpers for the tests. */
(function () {
  "use strict";

  /* centavos -> "₱1,680" (a display of a number, not a calculation) */
  function peso(c) {
    if (typeof c !== "number" || !isFinite(c)) return "";
    var whole = Math.floor(Math.abs(c) / 100), cents = Math.abs(c) % 100;
    return (c < 0 ? "-" : "") + "₱" + String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (cents ? "." + (cents < 10 ? "0" : "") + cents : "");
  }
  function bundleOf(bundles, id) { for (var i = 0; i < bundles.length; i++) if (bundles[i].id === id) return bundles[i]; return null; }
  /* What the cart shows before the server's quote answers: sums of the server's own bundle prices. */
  function cartTotals(bundles, lines) {
    var retail = 0, price = 0, count = 0, required = {};
    for (var i = 0; i < lines.length; i++) {
      var b = bundleOf(bundles, lines[i].id), q = lines[i].qty;
      if (!b || !(q >= 1)) continue;
      retail += b.retail_centavos * q; price += b.price_centavos * q; count += q;
      for (var j = 0; j < b.components.length; j++) { var c = b.components[j]; required[c.code] = (required[c.code] || 0) + c.qty * q; }
    }
    return { retail: retail, discount: retail - price, subtotal: price, shipping: 0, total: price, required: required, count: count };
  }
  function countdownParts(targetIso, nowMs) {
    var left = Math.max(0, Math.floor((Date.parse(targetIso) - nowMs) / 1000));
    return { d: Math.floor(left / 86400), h: Math.floor((left % 86400) / 3600), m: Math.floor((left % 3600) / 60), s: left % 60, left: left };
  }
  /* The saved cart text -> the lines still valid: known bundles only, whole quantities 1..max. A bad text is an empty cart. */
  function readCart(raw, bundles, max) {
    var out = [], o = null;
    try { o = JSON.parse(raw || "{}"); } catch (e) { o = null; }
    if (!o || typeof o !== "object" || o instanceof Array) return out;
    for (var i = 0; i < bundles.length; i++) {
      var n = Math.floor(Number(o[bundles[i].id]));
      if (n >= 1) out.push({ id: bundles[i].id, qty: Math.min(max, n) });
    }
    return out;
  }
  /* Whether the saved cart holds a bundle the server no longer lists (one was replaced, under a new id): it is dropped, never swapped, and the buyer is told. An empty list says nothing about any bundle. */
  function lostLine(raw, bundles) {
    var o = null;
    try { o = JSON.parse(raw || "{}"); } catch (e) { o = null; }
    if (!o || typeof o !== "object" || o instanceof Array || !bundles.length) return false;
    return Object.keys(o).some(function (id) { return Math.floor(Number(o[id])) >= 1 && !bundleOf(bundles, id); });
  }
  function giftText(gifts) {
    if (!Array.isArray(gifts) || !gifts.length) return "";
    return "FREE " + gifts.map(function (g) { return (g.qty > 1 ? g.qty + " x " : "") + g.name; }).join(" + ");
  }
  function mobileOf(text) {
    var d = String(text || "").replace(/\D/g, "");
    if (d.indexOf("63") === 0) d = d.slice(2); else if (d.indexOf("0") === 0) d = d.slice(1);
    return /^9\d{9}$/.test(d) ? "+63" + d : "";
  }
  /* The percent off every bundle shares, or 0 (mirrors salePercent in src/lib/sale-1212.ts). */
  function salePercent(bundles) {
    var all = bundles.map(function (b) { return b.retail_centavos > 0 ? Math.round(b.savings_centavos / b.retail_centavos * 100) : 0; });
    return all.length && all.every(function (p) { return p === all[0]; }) ? all[0] : 0;
  }
  function giftSig(gifts) { return (Array.isArray(gifts) ? gifts : []).map(function (g) { return g.code + ":" + g.name + ":" + g.qty; }).sort().join("|"); }
  /* How the server's quote differs from the bundles the page shows: "gifts" (what comes with a bundle), "price", or "". With "gifts_out" (noGifts), a line without gifts is an answer, not a difference. */
  function quoteDiff(bundles, lines, noGifts) {
    var found = "";
    (Array.isArray(lines) ? lines : []).forEach(function (l) {
      var b = bundleOf(bundles, l.id);
      if (!b) return;
      if (Array.isArray(l.gifts) && !(noGifts && !l.gifts.length) && giftSig(l.gifts) !== giftSig(b.gifts)) found = "gifts";
      else if (!found && typeof l.unit_price_centavos === "number" && l.unit_price_centavos !== b.price_centavos) found = "price";
    });
    return found;
  }
  /* What a quote charges: its total and each line's price. Two quotes of one cart with the same figures differ only in what comes with it. */
  function charged(q) { return q.total_centavos + "|" + (q.lines || []).map(function (l) { return l.id + ":" + l.qty + ":" + l.unit_price_centavos; }).sort().join("|"); }
  /* A bundle's best-before lines, one for each product in it (mirrors bestBeforeLines in src/views/sante/sale-1212.ts). */
  function bestBefore(b, dates) {
    return (b.components || []).reduce(function (out, c) { if (dates && Object.prototype.hasOwnProperty.call(dates, c.code)) out.push(dates[c.code]); return out; }, []);
  }
  window.NOSale1212 = { giftText: giftText, peso: peso, cartTotals: cartTotals, countdownParts: countdownParts, readCart: readCart, mobileOf: mobileOf };

  if (typeof document === "undefined") return;
  var dataEl = document.getElementById("s12-data");
  if (!dataEl) return;
  var D;
  try { D = JSON.parse(dataEl.textContent || ""); } catch (e) { return; }
  if (!D || !(D.bundles instanceof Array)) return;

  var KEY = D.key || "no_sale1212_cart_v1", MAX = D.max || 99, API = D.api || "/dashboard/sale-1212/api";
  var phase = D.phase, offset = Date.parse(D.server_now) - Date.now();
  var canBuy = phase === "during" && D.eligible;
  var cart = []; /* [{id, qty}] */
  /* Two messages that outlive the quote's own clearing, until the buyer changes the cart: "updated" (a saved line was dropped) and "refused" (the server answered bundle_updated: no checkout). */
  var updated = "", refused = "", said = "";
  try {
    var raw = window.localStorage.getItem(KEY);
    cart = readCart(raw, D.bundles, MAX);
    if (lostLine(raw, D.bundles)) updated = "A bundle in your cart has been updated. Please add the new bundle to your cart.";
  } catch (e) { cart = []; }
  var review = "", redrawing = false, misses = 0; /* a live campaign: the line asking to review, whether the page is being redrawn, quotes in a row that still differ */
  var CHANGED = "This bundle has changed. Please check what is included and your total before paying.";
  /* A live campaign: the quote's "gifts_out" says the free gifts left are not enough for this cart, so it is sold without them. It stands until a later quote answers without it. */
  var NO_GIFT = "Not enough free shakers are left for this order, so it comes without one. The bundle price is the same.";
  var giftsOut = false, held = null; /* held: the review line of a refused order, waiting for the new quote to say whether only the gifts changed */
  function outOf(d) { return !!(D.live && d && Array.isArray(d.gifts_out) && d.gifts_out.length); }
  function giftsOf(b) { return giftsOut ? [] : b.gifts; }
  /* The page was loaded again because the offer changed: the request to review survives that load, once. */
  if (D.live) { try { if (window.sessionStorage.getItem(KEY + "_review")) { window.sessionStorage.removeItem(KEY + "_review"); review = CHANGED; } } catch (e) { /* storage may be blocked */ } }
  var quote = null, quoteKey = "", pending = false, seq = 0, timer = null, busy = false, drawerOpen = false, lastFocus = null, locked = {};
  var leaving = false, reloadDue = false; /* a placed order's page is on its way to payment; a countdown's reload that is waiting */

  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  function set(sel, text) { qa(sel).forEach(function (n) { n.textContent = text; }); }
  function show(n, on) { if (n) n.hidden = !on; }
  function save() { try { window.localStorage.setItem(KEY, JSON.stringify(cart.reduce(function (o, l) { o[l.id] = l.qty; return o; }, {}))); } catch (e) { /* storage may be blocked: the cart then lasts for this page only */ } }
  function qtyOf(id) { for (var i = 0; i < cart.length; i++) if (cart[i].id === id) return cart[i].qty; return 0; }
  function setQty(id, n) {
    n = Math.max(0, Math.min(MAX, n));
    cart = cart.filter(function (l) { return l.id !== id; });
    if (n) cart.push({ id: id, qty: n });
    cart.sort(function (a, b) { return D.bundles.indexOf(bundleOf(D.bundles, a.id)) - D.bundles.indexOf(bundleOf(D.bundles, b.id)); });
    changed(); save(); invalidate(); render();
  }
  function changed() { updated = ""; refused = ""; review = ""; held = null; dropEarlier(); if (paidCart && cartKey() !== paidCart) renewKey(submitKey); }
  function count() { return cart.reduce(function (n, l) { return n + l.qty; }, 0); }
  function cartKey() { return JSON.stringify(cart); }

  /* ---- Meta Pixel: only when the visitor accepted (window.fbq exists then); never anything else is sent from here ---- */
  function rid(p) { var s = ""; for (var i = 0; i < 16; i++) s += Math.floor(Math.random() * 16).toString(16); return p + "_" + s; }
  function track(name, data, pre) { try { if (window.fbq) window.fbq("track", name, data, { eventID: rid(pre) }); } catch (e) { /* tracking never breaks the page */ } }

  /* ---- the countdown, from the server's clock ---- */
  var cells = { d: q("[data-s12-d]"), h: q("[data-s12-h]"), m: q("[data-s12-m]"), s: q("[data-s12-s]") };
  var target = phase === "before" ? D.starts_at : phase === "during" ? D.ends_at : "";
  function two(n) { return n < 10 ? "0" + n : String(n); }
  /* The countdown's reload. A live campaign never loads the page again under an order being placed, on its way to payment, or under the server's answer about an earlier order: it waits, and
     tick() asks again. A cart kept across that load is to be reviewed (its offer may be another one now). */
  function reloadPage() {
    reloadDue = !!D.live && (busy || leaving || earlierShown);
    if (reloadDue) return;
    if (D.live && phase === "during" && cart.length) askReview();
    window.location.reload();
  }
  function askReview() { try { window.sessionStorage.setItem(KEY + "_review", "1"); } catch (e) { /* storage may be blocked */ } }
  function tick() {
    if (reloadDue) reloadPage();
    if (!target || !cells.s) return;
    var p = countdownParts(target, Date.now() + offset);
    cells.d.textContent = two(p.d); cells.h.textContent = two(p.h); cells.m.textContent = two(p.m); cells.s.textContent = two(p.s);
    if (p.left <= 0) {
      /* the phase changes at this instant: load the page again (at most once in 15 seconds) so the server says what is true now */
      var last = 0;
      try { last = Number(window.sessionStorage.getItem("no_s12_reload") || 0); window.sessionStorage.setItem("no_s12_reload", String(Date.now())); } catch (e) { last = 0; }
      target = "";
      /* a live campaign's second zero inside that time waits it out rather than being dropped */
      var soon = Date.now() - last <= 15000;
      if (!soon || D.live) setTimeout(reloadPage, soon ? 15000 : 1200);
    }
  }
  var labelEl = q("[data-s12-label]");
  if (labelEl) labelEl.textContent = phase === "before" ? "SALE STARTS IN:" : phase === "during" ? "SALE ENDS IN:" : "PROMOTION HAS ENDED";
  if (target) { tick(); setInterval(tick, 1000); document.addEventListener("visibilitychange", tick); }

  /* ---- cart: header count, sticky bar, drawer ---- */
  var drawer = q("#s12-drawer"), scrim = q("#s12-overlay"), sticky = q("[data-s12-sticky]");
  var views = { cart: q('[data-s12-view="cart"]'), checkout: q('[data-s12-view="checkout"]'), placed: q("[data-s12-placed]") };
  var msg = q("[data-s12-msg]"), proceed = q("[data-s12-proceed]");

  function figures() {
    var local = cartTotals(D.bundles, cart);
    if (quote && quoteKey === cartKey()) return { retail: quote.retail_total_centavos, discount: quote.discount_centavos, total: quote.total_centavos, required: quote.components_required || local.required, local: false };
    return { retail: local.retail, discount: local.discount, total: local.total, required: local.required, local: true };
  }
  function lineNode(l) {
    var b = bundleOf(D.bundles, l.id), li = el("div", "s12-line"), pic = el("span", "s12-line-pic");
    var photo = b.packshot || (b.components.length && b.components[0].image_url);
    if (photo) { var im = el("img"); im.src = photo; im.alt = ""; im.width = 60; im.height = 40; pic.appendChild(im); }
    li.appendChild(pic);
    var info = el("div"); info.appendChild(el("div", "s12-line-name", b.name)); info.appendChild(el("div", "s12-line-desc", b.description));
    bestBefore(b, D.bestBefore).forEach(function (t) { info.appendChild(el("div", "s12-line-bb", t)); });
    var gt = giftText(giftsOf(b)); if (gt) info.appendChild(el("div", "s12-line-gift", gt));
    info.appendChild(el("div", "s12-line-unit", peso(b.price_centavos)));
    li.appendChild(info);
    var qty = el("div", "s12-qty"), dec = el("button", "", "−"), inc = el("button", "", "+");
    dec.type = inc.type = "button"; dec.setAttribute("aria-label", "Remove one " + b.name); inc.setAttribute("aria-label", "Add one " + b.name);
    dec.addEventListener("click", function () { setQty(l.id, l.qty - 1); });
    inc.addEventListener("click", function () { setQty(l.id, l.qty + 1); });
    inc.disabled = l.qty >= MAX || b.sold_out;
    var n = el("b", "", String(l.qty)); n.setAttribute("aria-live", "off");
    qty.appendChild(dec); qty.appendChild(n); qty.appendChild(inc); li.appendChild(qty);
    var sub = el("div", "s12-line-sub"), rm = el("button", "s12-rm", "Remove"), st = el("span", "", "Subtotal: " + peso(b.price_centavos * l.qty));
    rm.type = "button"; rm.setAttribute("aria-label", "Remove " + b.name + " from the cart"); rm.addEventListener("click", function () { setQty(l.id, 0); });
    sub.appendChild(rm); sub.appendChild(st); li.appendChild(sub);
    return li;
  }
  function render() {
    var n = count(), empty = n === 0, f = figures();
    if (empty) giftsOut = false;
    var note = q("[data-s12-nogift]"); if (note) { note.textContent = giftsOut ? NO_GIFT : ""; note.hidden = !giftsOut; }
    set("[data-s12-count-badge]", "(" + n + ")");
    qa(".s12-cartbtn").forEach(function (b) { b.setAttribute("aria-label", "Shopping cart, " + n + (n === 1 ? " bundle" : " bundles")); });
    var label = n + (n === 1 ? " item" : " items");
    set("[data-s12-meta]", label); set("[data-s12-pill]", label);
    show(sticky, n > 0 && !drawerOpen && phase === "during");
    set("[data-s12-sticky-n]", n + (n === 1 ? " Bundle" : " Bundles") + " in Cart"); set("[data-s12-sticky-total]", peso(f.total));
    var lines = clear(q("[data-s12-lines]"));
    cart.forEach(function (l) { lines.appendChild(lineNode(l)); });
    show(q("[data-s12-empty]"), empty); show(q("[data-s12-sum]"), !empty);
    set("[data-s12-retail]", peso(f.retail)); set("[data-s12-discount]", "-" + peso(f.discount)); set("[data-s12-total]", peso(f.total)); set("[data-s12-co-total]", peso(f.total)); set("[data-s12-co-items]", n + (n === 1 ? " bundle" : " bundles"));
    renderReview();
    var save = q("[data-s12-save]"); save.textContent = !empty && f.discount > 0 ? "YOU SAVE " + peso(f.discount) + "!" : "";
    var blocked = !D.eligible;
    var needsQuote = D.eligible && phase === "during";
    proceed.disabled = empty || !!refused || phase !== "during" || blocked || (needsQuote && !(quote && quoteKey === cartKey() && quote.fingerprint)) || busy;
    if (blocked && !empty) say("This promotion is exclusive to eligible Santé members and distributors.");
    else if (phase !== "during" && !empty) say(phase === "before" ? "The sale has not started yet." : (D.ended || "The 12.12 Mega Sale has ended."));
  }
  /* What is being paid for, above the pay button (only a campaign with best-before dates has the holder). */
  function renderReview() {
    var box = D.bestBefore && q("[data-s12-review]");
    if (!box) return;
    clear(box);
    cart.forEach(function (l) {
      var b = bundleOf(D.bundles, l.id), item = el("div", "s12-review-line");
      item.appendChild(el("div", "s12-line-name", l.qty + " x " + b.name));
      item.appendChild(el("div", "s12-line-desc", b.description));
      bestBefore(b, D.bestBefore).forEach(function (t) { item.appendChild(el("div", "s12-line-bb", t)); });
      var gt = giftText(giftsOf(b).map(function (g) { return { name: g.name, qty: g.qty * l.qty }; }));
      if (gt) item.appendChild(el("div", "s12-line-gift", gt));
      box.appendChild(item);
    });
    if (giftsOut) box.appendChild(el("div", "s12-line-desc", NO_GIFT));
    var total = el("div", "s12-review-total");
    total.appendChild(el("span", "", "Total to pay")); total.appendChild(el("strong", "", peso(figures().total)));
    box.appendChild(total);
  }
  function say(text) {
    said = text || "";
    if (!msg) return;
    var all = [updated, refused, review, said].filter(Boolean).join(" "); msg.textContent = all; msg.hidden = !all;
  }
  /* 409 bundle_updated, from the quote or the placement: the server's words stay in the cart and nothing is asked again until the buyer changes it. Its bundles are not sold out. */
  function refuse(e) { refused = e.message || "This bundle has been updated. Refresh the page to see the new bundle."; updated = ""; quote = null; quoteKey = ""; say(""); render(); }

  /* ---- the quote: the server's figures and the fingerprint the order is placed with ---- */
  function invalidate() { quote = null; quoteKey = ""; say(""); if (timer) clearTimeout(timer); if (redrawing || refused || !cart.length || !D.eligible || phase !== "during") return; pending = true; var mine = ++seq; timer = setTimeout(function () { requote(mine); }, 250); }
  /* The server names the bundles that ran out (error.fields.bundles): they show Sold Out from now on, without a reload. */
  function markSoldOut(e) {
    var ids = e && e.fields && e.fields.bundles; if (!(ids instanceof Array)) return;
    ids.forEach(function (id) {
      var b = bundleOf(D.bundles, id); if (b) b.sold_out = true;
      var btn = q('[data-s12-add="' + id + '"]'); if (btn) { btn.disabled = true; btn.textContent = "Sold Out"; }
      var out = q('[data-s12-pick-n="' + id + '"]'); if (out) qa("[data-s12-pick]", out.parentNode).forEach(function (p) { p.disabled = true; });
    });
  }
  function errOf(r) { var e = r && r.data && r.data.error; return e || {}; }
  function requote(mine) {
    var lines = cart.map(function (l) { return { id: l.id, qty: l.qty }; }), key = cartKey();
    return post("/quote", { lines: lines }).then(function (r) {
      if (mine !== undefined && mine !== seq) return null;
      pending = false;
      if (r.status === 401) { window.location.assign("/"); return null; }
      var out = r.ok && outOf(r.data);
      var diff = D.live && r.ok && r.data ? quoteDiff(D.bundles, r.data.lines, out) : "";
      if (diff) {
        /* never held as a quote: an order can only be placed with figures the page has shown */
        if (++misses > 2) { say("We could not price your cart. Please refresh the page."); render(); return null; }
        redraw(diff);
        return null;
      }
      misses = 0;
      var priced = r.ok && r.data && typeof r.data.total_centavos === "number";
      if (held && priced) { review = out && charged(r.data) === charged(held.sent) ? "" : held.line; held = null; } /* a failed quote leaves it waiting */
      if (priced) { giftsOut = out; quote = r.data; quoteKey = key; say(""); render(); return quote; }
      var e = errOf(r);
      if (e.code === "bundle_updated") { refuse(e); return null; }
      markSoldOut(e);
      say(e.message || (e.code === "sold_out" ? "Some bundles are no longer available in the quantity you chose." : "We could not price your cart. Please try again.")); render();
      return null;
    });
  }
  /* ---- a live campaign: the server's answer differs from the page. Read state/ again, redraw the cards, the percent and the cart, and ask for a review before anything can be paid.
     "sent" is the quote a refused order was placed with: if it had its gifts, the review line waits for the new quote, and is not shown when only the gifts ran out. ---- */
  function redraw(why, sent) {
    if (redrawing) return;
    redrawing = true; quote = null; quoteKey = ""; seq++; if (timer) clearTimeout(timer);
    view("cart"); render();
    post("/state", {}).then(function (r) {
      if (r.status === 401) { window.location.assign("/"); return; }
      var fresh = r.ok && r.data && r.data.state === "during" && Array.isArray(r.data.bundles) ? r.data.bundles : null;
      /* an answer from after this page's end belongs to a page drawn differently: the server draws it */
      var stale = !fresh || Date.parse(r.data.server_now) >= Date.parse(D.ends_at) || D.bundles.some(function (b) { var n = bundleOf(fresh, b.id); return !n || typeof n.price_centavos !== "number" || (b.sold_out && !n.sold_out); });
      if (stale) { /* the server draws the whole page again; the cart is kept */
        askReview();
        reloadPage(); return; /* held like the countdown's: `redrawing` stays set while it waits, so nothing is paid at the old figures */
      }
      var gifts = why === "gifts", out = [];
      D.bundles.forEach(function (b) {
        var n = bundleOf(fresh, b.id);
        if (giftSig(n.gifts) !== giftSig(b.gifts)) gifts = true;
        b.price_centavos = n.price_centavos; b.retail_centavos = n.retail_centavos; b.savings_centavos = n.savings_centavos;
        b.gifts = Array.isArray(n.gifts) ? n.gifts : [];
        if (n.sold_out) out.push(b.id);
      });
      markSoldOut({ fields: { bundles: out } });
      redrawCards();
      review = gifts ? CHANGED : "Prices have changed. Please review your new total before paying.";
      held = sent && !outOf(sent) ? { sent: sent, line: review } : null;
      if (held) review = "";
      redrawing = false;
      invalidate(); render();
    });
  }
  function redrawCards() {
    D.bundles.forEach(function (b) {
      function at(part) { return q("[data-s12-" + part + '="' + b.id + '"]'); }
      var n = at("srp"); if (n) { n.textContent = peso(b.retail_centavos); n.setAttribute("aria-label", "Retail value " + peso(b.retail_centavos)); }
      n = at("price"); if (n) n.textContent = peso(b.price_centavos);
      n = at("off"); if (n) n.textContent = "SAVE " + peso(b.savings_centavos);
      var pct = salePercent([b]);
      n = at("badge"); if (n) { n.hidden = !pct; n.setAttribute("aria-label", pct + " percent off"); var t = q("b", n); if (t) t.textContent = pct + "%"; }
      var words = giftText(b.gifts);
      n = at("gift"); if (n) n.hidden = !words;
      n = at("gift-text"); if (n) n.textContent = words;
      /* the gift with a picture: shown only while the server sends that very gift; otherwise the gift icon stands (css) */
      n = at("gift-pic"); if (n) n.hidden = !(b.gifts || []).some(function (g) { return g.code === D.giftPic; });
    });
    var p = salePercent(D.bundles);
    function live(t) { return p ? t[0].split("{p}").join(String(p)) : t[1]; }
    set('[data-s12-live="discount"]', live(D.live.discount));
    set('[data-s12-live="trust"]', live(D.live.trust));
    set('[data-s12-live="pct"]', p ? p + "%" : "");
    show(q("[data-s12-hero-pct]"), !!p);
    var img = q(".s12-hero-img"); if (img) img.setAttribute("alt", live(D.live.alt));
    set("#s12-h", live(D.live.heading));
  }
  function post(path, body) {
    var opts = { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" } };
    if (body instanceof FormData) opts.body = body; else { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(API + path, opts).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, ok: r.ok, data: d }; }); }).catch(function () { return { status: 0, ok: false, data: {} }; });
  }

  /* ---- a card's quantity selector: 1..max, read when its button is pressed ---- */
  function setPick(out, n) {
    n = Math.max(1, Math.min(MAX, n));
    out.textContent = String(n);
    qa("[data-s12-pick]", out.parentNode).forEach(function (b) { b.disabled = b.getAttribute("data-s12-pick") === "-1" ? n <= 1 : n >= MAX; });
  }
  qa("[data-s12-pick]").forEach(function (btn) {
    btn.addEventListener("click", function () { var out = q("[data-s12-pick-n]", btn.parentNode); if (out) setPick(out, Math.floor(Number(out.textContent)) + Number(btn.getAttribute("data-s12-pick"))); });
  });

  /* ---- add to cart: debounced against rapid clicks, never a redirect ---- */
  qa("[data-s12-add]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-s12-add"), b = bundleOf(D.bundles, id);
      if (!canBuy || !b || b.sold_out || locked[id]) return;
      locked[id] = true; setTimeout(function () { locked[id] = false; }, 500);
      var picked = q('[data-s12-pick-n="' + id + '"]'), n = picked ? Math.max(1, Math.min(MAX, Math.floor(Number(picked.textContent)) || 1)) : 1; /* a card with a quantity selector adds that many */
      setQty(id, qtyOf(id) + n);
      if (picked) setPick(picked, 1);
      track("AddToCart", { content_type: "product", content_ids: [id], content_name: b.name, quantity: n, value: b.price_centavos * n / 100, currency: "PHP" }, "atc");
      openDrawer(); /* TWCinc's Sante merchant flow: every Add to Cart opens the slide-in basket at once, showing the line just added */
    });
  });

  /* ---- the drawer: focus stays inside, Escape closes, focus returns to what opened it ---- */
  function view(name) {
    show(views.cart, name === "cart"); show(views.checkout, name === "checkout"); show(views.placed, name === "placed");
    show(q("[data-s12-foot]"), name === "cart");
    set("[data-s12-title]", name === "checkout" ? "Checkout" : name === "placed" ? "Order placed" : "Continue Shopping");
  }
  function openDrawer() {
    lastFocus = document.activeElement; drawerOpen = true;
    scrim.hidden = false; drawer.classList.add("open"); drawer.setAttribute("aria-hidden", "false"); document.documentElement.classList.add("s12-lock");
    view("cart"); render();
    if (D.eligible && phase === "during" && cart.length && !(quote && quoteKey === cartKey())) invalidate();
    var f = q("[data-s12-close]", drawer); if (f) f.focus();
  }
  function closeDrawer() {
    if (reloadDue) dropEarlier(); /* closing puts the earlier-order message away, so a reload waiting on it can go */
    drawerOpen = false; drawer.classList.remove("open"); drawer.setAttribute("aria-hidden", "true"); scrim.hidden = true; document.documentElement.classList.remove("s12-lock"); render();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  var clearBtn = q("[data-s12-clear]"); if (clearBtn) clearBtn.addEventListener("click", function () { cart = []; changed(); save(); invalidate(); render(); });
  qa("[data-s12-open]").forEach(function (b) { b.addEventListener("click", openDrawer); });
  qa("[data-s12-close]").forEach(function (b) { b.addEventListener("click", closeDrawer); });
  if (scrim) scrim.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { if (drawerOpen && !busy) { e.preventDefault(); closeDrawer(); } return; }
    if (e.key !== "Tab" || !drawerOpen) return;
    var items = qa("button, input, a[href], select, textarea, [tabindex]:not([tabindex='-1'])", drawer).filter(function (n) { return !n.disabled && n.offsetParent !== null; });
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === drawer)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  var viewBtn = q("#s12-view"), details = q("#s12-details");
  var reduce = function () { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; };
  /* The sticky app header's height, measured (the member shell's bar is position: sticky): the scroll lands just below it. */
  function stickyOffset() {
    var h = 0;
    qa("header, nav, .pdn").forEach(function (n) {
      var cs = window.getComputedStyle(n);
      if (cs.position !== "sticky" && cs.position !== "fixed") return;
      var r = n.getBoundingClientRect();
      if (r.top <= 1 && r.bottom > h) h = r.bottom;
    });
    return h;
  }
  if (viewBtn && details) viewBtn.addEventListener("click", function () {
    if (viewBtn.disabled || phase !== "during") return;
    var open = viewBtn.getAttribute("aria-expanded") !== "true";
    viewBtn.setAttribute("aria-expanded", open ? "true" : "false"); details.hidden = !open;
    if (!open) return;
    window.requestAnimationFrame(function () {
      var top = details.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0) - stickyOffset() - 8;
      window.scrollTo({ top: Math.max(0, top), behavior: reduce() ? "auto" : "smooth" });
    });
  });
  qa("[data-s12-scroll]").forEach(function (a) { a.addEventListener("click", function (e) { var t = document.getElementById("s12-bundles"); if (t && t.scrollIntoView) { e.preventDefault(); t.scrollIntoView({ behavior: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); } }); });

  /* ---- checkout: signed out goes to the sign-in and comes back here with the cart kept ---- */
  proceed.addEventListener("click", function () {
    if (!cart.length || busy) return;
    if (!D.eligible || !quote || quoteKey !== cartKey()) return;
    track("InitiateCheckout", { content_type: "product", content_ids: cart.map(function (l) { return l.id; }), num_items: count(), value: quote.total_centavos / 100, currency: "PHP" }, "ic");
    view("checkout"); var nm = q("#s12-name"); if (nm) nm.focus();
  });
  var back = q("[data-s12-back]"); if (back) back.addEventListener("click", function () { view("cart"); });
  var form = views.checkout;
  /* A live campaign: the submit_key names the buyer's current order, so it is kept beside the cart and a reload or a second tab names the same one. The page keeps the key it loaded with, whatever
     another tab has stored since. It takes a new one after a placed order, or when the cart changes after the server said that order is paid. Blocked storage: data-idem, for this page view. */
  var SLOT = KEY + "_submit", submitKey = "", paidCart = "";
  function storedKey() { try { var k = window.localStorage.getItem(SLOT); return /^[A-Za-z0-9_-]{1,64}$/.test(k || "") ? k : ""; } catch (e) { return ""; } }
  function keepKey(k) { try { window.localStorage.setItem(SLOT, k); } catch (e) { /* storage may be blocked */ } }
  /* The stored key is removed or replaced only while it is still the one used; another tab's newer key is left, and taken. */
  function dropKey(used) { if (storedKey() === used) try { window.localStorage.removeItem(SLOT); } catch (e) { /* storage may be blocked */ } }
  function renewKey(used) {
    var other = storedKey(); paidCart = "";
    if (other && other !== used) { submitKey = other; return; }
    submitKey = Array.prototype.map.call(window.crypto.getRandomValues(new Uint8Array(24)), function (n) { return (n + 256).toString(16).slice(1); }).join("");
    keepKey(submitKey);
  }
  if (D.live) {
    submitKey = storedKey();
    if (!submitKey) { submitKey = form.getAttribute("data-idem") || ""; keepKey(submitKey); }
  }
  function val(id) { var n = document.getElementById(id); return n ? String(n.value || "").trim() : ""; }
  function errFor(name, text) { var n = q('[data-s12-err="' + name + '"]', form); if (n) { n.textContent = text || ""; n.hidden = !text; } }
  function clearErrors() { earlierShown = false; qa("[data-s12-err]", form).forEach(function (n) { n.textContent = ""; n.hidden = true; }); var c = q("[data-s12-co-err]", form); c.textContent = ""; c.hidden = true; }
  function formError(text) { var c = q("[data-s12-co-err]", form); c.textContent = text; c.hidden = false; }
  /* A live campaign: the server placed no new order because the buyer's earlier one is paid or still open ("earlier" on the placement's answer). The cart stays, nothing redirects, and the
     message stands until the cart changes or the buyer tries again. */
  var earlierShown = false;
  function earlierOrder(o) {
    var box = q("[data-s12-co-err]", form), paid = o.earlier === "paid", no = String(o.order_number);
    var link = el("a", "s12-link", paid ? "See your earlier order" : "see your earlier order");
    link.setAttribute("href", "/dashboard/purchases/#order-" + encodeURIComponent(String(o.order_id)));
    clear(box);
    box.appendChild(el("span", "", paid
      ? "Your earlier order " + no + " is already paid. We did not place a second order. "
      : "Your earlier order " + no + " is still open, so we did not place a new one. Please try again in a moment, or "));
    box.appendChild(link); box.appendChild(el("span", "", "."));
    box.hidden = false; earlierShown = true;
    if (box.scrollIntoView) box.scrollIntoView({ block: "center" });
  }
  function dropEarlier() {
    if (!earlierShown) return;
    earlierShown = false;
    var box = q("[data-s12-co-err]", form); box.textContent = ""; box.hidden = true;
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy || !quote || quoteKey !== cartKey()) return;
    clearErrors();
    var bad = 0, a = { province: val("s12-province"), city: val("s12-city"), barangay: val("s12-barangay"), zip: val("s12-zip") };
    if (!val("s12-name")) { errFor("receiver_name", "Enter the recipient's name."); bad++; }
    if (!mobileOf(val("s12-mobile"))) { errFor("receiver_mobile", "Enter a mobile number, for example 917 123 4567."); bad++; }
    if (!a.province || !a.city || !a.barangay) { formError("Choose your province, city and barangay."); bad++; }
    else if (!/^\d{4}$/.test(a.zip)) { formError("Enter the 4-digit ZIP code for this address."); bad++; }
    if (!val("s12-line")) { errFor("line", "Enter your street name, building or house number."); bad++; }
    if (!val("s12-landmark")) { errFor("landmark", "Enter a landmark near the address."); bad++; }
    if (bad) { var first = q("[data-s12-err]:not([hidden]), [data-s12-co-err]:not([hidden])", form); if (first && first.scrollIntoView) first.scrollIntoView({ block: "center" }); return; }
    var sentQuote = quote;
    var fd = new FormData(), used = D.live ? submitKey : form.getAttribute("data-idem") || "", sentCart = cartKey();
    fd.append("submit_key", used);
    fd.append("fingerprint", quote.fingerprint || "");
    fd.append("lines", JSON.stringify(cart.map(function (l) { return { id: l.id, qty: l.qty }; })));
    fd.append("address", JSON.stringify({ line: val("s12-line"), barangay: a.barangay, city: a.city, province: a.province, zip: a.zip, landmark: val("s12-landmark") }));
    fd.append("receiver_name", val("s12-name")); fd.append("receiver_mobile", mobileOf(val("s12-mobile")));
    var go = q("[data-s12-place]", form); busy = true; go.disabled = true; go.classList.add("is-busy"); go.setAttribute("aria-busy", "true");
    post("/orders/place", fd).then(function (r) {
      busy = false; go.disabled = false; go.classList.remove("is-busy"); go.removeAttribute("aria-busy");
      if (r.status === 401) { save(); window.location.assign("/"); return; }
      var d = r.data || {};
      if (r.ok && d.order_id && d.order_number) {
        if (D.live && d.earlier === "paid") { dropKey(used); paidCart = sentCart; if (cartKey() !== sentCart) renewKey(used); }
        if (D.live && (d.earlier === "paid" || d.earlier === "open")) earlierOrder(d); else { if (D.live) renewKey(used); placed(d); }
        return;
      }
      var e = errOf(r), fields = e.fields || {}, shown = 0;
      if (e.code === "bundle_updated") { view("cart"); refuse(e); return; }
      markSoldOut(e);
      Object.keys(fields).forEach(function (k) { var v = fields[k]; errFor(k, v instanceof Array ? v.join(" ") : String(v)); shown++; });
      if (e.code === "prices_changed" && D.live) { redraw("price", sentQuote); return; }
      if (e.code === "prices_changed") { formError(e.message || "The prices changed. Please review your order and try again."); requote(); view("cart"); return; }
      if (e.code === "sold_out" || e.code === "sale_ended" || e.code === "not_eligible" || e.code === "sale_not_started") { say(e.message || "This order can no longer be placed."); view("cart"); invalidate(); return; }
      if (!shown) formError(e.message || (r.status === 0 ? "We could not reach the server. Please check your connection and try again." : "We could not place your order. Please try again."));
    });
  });
  function placed(o) {
    cart = []; save(); quote = null; quoteKey = ""; render();
    view("placed"); set("[data-s12-placed-no]", String(o.order_number));
    var target = typeof o.invoice_url === "string" && /^https:\/\//.test(o.invoice_url) ? o.invoice_url : "/dashboard/purchases/#order-" + encodeURIComponent(String(o.order_id)); /* My Purchases at the order's card (MYPURCHASES-ORDER-CARDS) */
    var a = q("[data-s12-placed-link]"); if (a) a.setAttribute("href", target);
    leaving = true;
    setTimeout(function () { window.location.assign(target); }, 700);
  }

  /* Back from the payment page with this one restored as it was: it is no longer on its way anywhere. */
  if (window.addEventListener) window.addEventListener("pageshow", function (e) { if (e.persisted) { leaving = false; tick(); } });
  render();
  if (updated) { save(); say(""); } /* the cleaned cart is kept, so the notice does not come back on a later load */
  if (D.eligible && phase === "during" && cart.length) invalidate();
})();
