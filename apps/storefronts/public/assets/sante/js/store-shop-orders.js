/* Ported to the Santé Dashboard (ClickUp z8uq9mptz0, S1 of the sales menus) from apps/dash/public/assets/js/shop-orders.js: the store owner's Orders. The calls keep the dash's own paths
   ("/sites/<id>/..."); window.NOOwner (owner-dash.js) drops the site part and the proxy /dashboard/store/api/ passes them on. Same rules as the dash file below. */
/* Orders > Product Orders (ClickUp z8uq9mekuw, plan z8uq9mek5v section 10): the Subscriber reviews the bank-transfer proofs of
   Santé shop orders, confirms the payment or cancels with a note, then marks the order shipped and delivered. Same layout as
   Orders > Package Order (pack-orders.js, which this file does not touch). Reads GET /sites/ and GET /sites/{id}/shop/orders/
   (one read of everything, the three stage tiles filter it here), GET .../{order}/ for the detail, GET .../{order}/proofs/{proof}/
   as a blob (the file never has a URL in the page), POST .../confirm-receipt/, .../cancel/, .../ship/ and .../deliver/ with the
   order's state_version. Every status, name and amount comes from the API; API strings reach the page through textContent or
   D.el only. No per-order billing figure. */
(function () {
  var D = window.NOOwner;
  /* ONE-ORDERS-LIST (ClickUp z8uq9mqquh, Coach Ed 2026-12-08): this file no longer draws a section of its own. store-pack-orders.js merges these rows into its one Orders table and calls the API at the
     bottom (reload, chip, card, quick, actionsBar, detailGrid, ...); the order dialogs below (cancel, deliver, return, add / edit shipment) still open in #so-dlg-slot.
     Shop status -> the main status card (the one rule store-pack-orders.js counts and filters with):
       placed, bank / e-wallet transfer (the owner must confirm the payment)  -> review          (Under review; counts in "Needs action")
       placed, Xendit (waiting for Xendit, nothing for the owner to do)        -> review          (chip "Awaiting payment"; not in "Needs action")
       confirmed (paid, not shipped)                                           -> ready           (Ready to ship)
       shipped                                                                 -> shipped
       delivered                                                               -> delivered
       returned (to sender)                                                    -> rejected_rts    (Rejected / RTS)
       cancelled (by the owner)                                                -> rejected_rts    (chip "Cancelled")
     A shop order is never in Needs attention (that card is the pack's registration / delivery address). */
  var CARD_OF = { placed: "review", confirmed: "ready", shipped: "shipped", delivered: "delivered", returned: "rejected_rts", cancelled: "rejected_rts" };
  /* the shared courier list (the Package orders' Add shipment dialog uses the same one; backend apps/pack/constants.py COURIERS) */
  var COURIERS = [["lbc", "LBC"], ["jnt", "J&T Express"], ["flash", "Flash Express"], ["ninjavan", "Ninja Van"], ["2go", "2GO"], ["grab", "Grab"], ["lalamove", "Lalamove"], ["other", "Other"]];
  /* the stored courier as the dialog needs it: a code of the list, or a stored label ("LBC", "J&T Express") mapped to its code, else Other with the text as the name */
  function courierCode(v, otherName) {
    var t = String(v || "").trim(); if (!t) return { code: "", other: "" };
    var hit = COURIERS.filter(function (c) { return c[0] === t || c[1].toLowerCase() === t.toLowerCase(); })[0];
    if (hit) return { code: hit[0], other: hit[0] === "other" ? String(otherName || "") : "" };
    return { code: "other", other: String(otherName || t) };
  }
  function courierLabel(code, other) { var c = COURIERS.filter(function (x) { return x[0] === code; })[0]; return code === "other" && other ? other : c ? c[1] : (code || ""); }
  function viaXendit(o) { return o.payment_method === "xendit"; }
  var SHIP_MODE = { guest: "Address entered at checkout", home: "Member's saved address", different: "Another address" };
  var EVENT_LABEL = { placed: "Order placed", verified: "Payment confirmed", cancelled: "Order cancelled", shipped: "Marked shipped", delivered: "Marked delivered" };
  var STALE = "This order changed. Reload it and try again.";
  var PAYMENT = "Bank or e-wallet transfer", PAYMENT_XENDIT = "Xendit (GCash, Maya, card, bank)";
  function payLabel(o) { return viaXendit(o) ? PAYMENT_XENDIT : PAYMENT; }
  var S, token = 0, urls = {}, closeDlg = null;

  function fresh() { return { site: null, rows: [], open: {}, details: {}, asking: {}, failed: {}, proofErr: {}, busy: false }; }
  S = fresh();
  var redrawFn = function () {};
  var changedFn = function () { return Promise.resolve(); };
  function render() { redrawFn(); }

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function attr(n, o) { Object.keys(o).forEach(function (k) { n.setAttribute(k, o[k]); }); return n; }
  function btn(label, cls, fn) { var b = h("button", "no-btn " + cls, label); b.setAttribute("type", "button"); if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
  function icon(d, w) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", w || "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    p.setAttribute("d", d); s.appendChild(p); return s;
  }
  var ICON = { doc: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6", receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 9l2 2 4-4", bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2" };

  /* ---- formats: centavos to pesos, Manila time ---- */
  function peso(c) {
    if (typeof c !== "number" || !isFinite(c)) return "";
    var s = (Math.abs(c) / 100).toFixed(2).split("."), whole = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (c < 0 ? "-" : "") + "₱" + whole + "." + s[1];
  }
  function parts(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    var o = {};
    try {
      new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d)
        .forEach(function (p) { o[p.type] = p.value; });
    } catch (e) { return null; }
    o.dayPeriod = String(o.dayPeriod || "").toUpperCase().replace(/\./g, "");
    return o;
  }
  function when(iso) { var p = parts(iso); return p ? p.day + " " + p.month.replace(/\.$/, "") + " " + p.year + ", " + p.hour + ":" + p.minute + " " + p.dayPeriod : ""; }
  function placed(iso) { var p = parts(iso); return p ? p.month.replace(/\.$/, "") + " " + p.day + ", " + p.hour + ":" + p.minute + " " + p.dayPeriod : ""; }
  /* A calendar day "YYYY-MM-DD" from the API, shown as "12 Nov 2026" without any time-zone shift. */
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function day(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? parseInt(m[3], 10) + " " + MONTHS[parseInt(m[2], 10) - 1] + " " + m[1] : ""; }
  function manilaToday() {
    try {
      var o = {}; new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
      return o.year + "-" + o.month + "-" + o.day;
    } catch (e) { return ""; }
  }
  function msg(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function fieldMsg(res, name) { var f = res && res.data && res.data.fields; return f && typeof f[name] === "string" ? f[name] : ""; }
  function cardOf(o) { return CARD_OF[o.status] || ""; }

  /* ---- paths ---- */
  function base() { return "/sites/" + S.site + "/shop/orders/"; }
  function find(id) { return S.rows.filter(function (r) { return r.id === id; })[0] || null; }
  function chipOf(o) {
    var s = o.status;
    return s === "placed" ? h("span", "chip chip-warn", viaXendit(o) ? "Awaiting payment" : "Under review") : s === "returned" ? h("span", "chip chip-danger", "Returned to sender") : s === "confirmed" ? h("span", "chip chip-info", "Ready to ship") : s === "shipped" ? h("span", "chip chip-info", "Shipped")
      : s === "delivered" ? h("span", "chip chip-ok", "Delivered") : s === "cancelled" ? h("span", "chip chip-danger", "Cancelled") : null;
  }
  function shipLine(o) { return (o.buyer_kind === "member" && !viaXendit(o) ? "Member" : o.buyer_kind === "member" ? "Affiliate" : "Guest") + " · " + (SHIP_MODE[o.ship_mode] || "Delivery address"); }

  /* ---- load ---- */
  /* The owner page hands over its redraw; the site comes from its own /sites/ read. */
  function reset(redraw, changed) { token++; S = fresh(); redrawFn = typeof redraw === "function" ? redraw : function () {}; changedFn = typeof changed === "function" ? changed : function () { return Promise.resolve(); }; if (closeDlg) closeDlg(false); revokeAll(); }
  function hide() { token++; if (closeDlg) closeDlg(false); revokeAll(); }
  function revokeAll() { Object.keys(urls).forEach(function (k) { try { URL.revokeObjectURL(urls[k]); } catch (e) { /* ignore */ } }); urls = {}; }
  /* Reads every shop order of the site: resolves {ok, message}. 404 (not a Santé site, or the shop is off) is "ok, nothing"; any other failure leaves the rows as they were and says why. */
  function reload(site) {
    var mine = token; S.site = site;
    return D.call("GET", base() + "?filter=all", null, true).then(function (r) {
      if (mine !== token) return { ok: true, stale: true };
      if (r.status === 401) return { ok: true, stale: true };
      if (r.status === 404) { S.rows = []; return { ok: true }; }
      if (!r.ok) return { ok: false, message: r.status === 403 ? msg(r, "") : "" };
      S.rows = Array.isArray(r.data.orders) ? r.data.orders : [];
      S.rows.forEach(function (o) { o._shop = true; });
      return { ok: true };
    });
  }
  function loadDetail(id) {
    var mine = token;
    delete S.details[id]; render();
    return D.call("GET", base() + encodeURIComponent(id) + "/", null, true).then(function (r) {
      if (mine !== token || r.status === 401) return;
      if (!r.ok) { S.details[id] = { error: msg(r, "We could not load this order. Try again.") }; render(); return; }
      S.details[id] = r.data; render();
    });
  }
  /* The Item column needs the product names, which only the detail has: the rows of the page on show are read quietly, once each (a failed read is not retried). */
  function want(ids) {
    ids.forEach(function (id) {
      if (S.details[id] || S.asking[id] || S.failed[id] || !find(id)) return;
      var mine = token; S.asking[id] = true;
      D.call("GET", base() + encodeURIComponent(id) + "/", null, true).then(function (r) {
        if (mine !== token) return;
        delete S.asking[id];
        if (r.status === 401) return;
        if (r.ok) { if (!S.details[id]) S.details[id] = r.data; } else S.failed[id] = true;
        render();
      });
    });
  }
  function detailOf(id) { var d = S.details[id]; return d && !d.error ? d : null; }
  function isOpen(id) { return !!S.open[id]; }
  function closeAll() { S.open = {}; }
  function toggle(id) {
    if (S.open[id]) { delete S.open[id]; render(); return Promise.resolve(); }
    S.open = {}; S.open[id] = true; delete S.proofErr[id];
    return loadDetail(id).then(function () { return loadProof(id); });
  }

  /* ---- proof: the stream is fetched with the session cookie and shown from a blob ---- */
  function proofOf(id) { var d = S.details[id]; return d && d.proof ? d.proof : null; }
  function loadProof(id) {
    var p = proofOf(id); if (!p || urls[p.id]) return Promise.resolve();
    var mine = token;
    delete S.proofErr[id];
    return fetch(D.url(base()) + encodeURIComponent(id) + "/proofs/" + encodeURIComponent(p.id) + "/", { credentials: "same-origin" }).then(function (r) {
      if (!r.ok) throw new Error("proof " + r.status);
      return r.blob();
    }).then(function (b) {
      if (mine !== token) return;
      urls[p.id] = URL.createObjectURL(b); render();
    }).catch(function () { if (mine !== token) return; S.proofErr[id] = true; render(); });
  }
  function openProof(id) { var p = proofOf(id); if (p && urls[p.id]) window.open(urls[p.id], "_blank", "noopener"); }
  function downloadProof(id) {
    var p = proofOf(id); if (!p || !urls[p.id]) return;
    var d = S.details[id], a = D.el("a", { href: urls[p.id], download: "proof-" + (d.order_number || id) + (p.content_type === "application/pdf" ? ".pdf" : "") });
    document.body.appendChild(a); a.click(); a.parentNode.removeChild(a);
  }

  /* ---- actions: every one carries the order's state_version; an old one answers 409 and reloads ---- */
  var DONE = { "confirm-receipt": "Payment confirmed", cancel: "Order cancelled", ship: "Shipment added", "shipment/correct": "Shipment updated", deliver: "Order marked as delivered", "return": "Order returned to sender" };
  function decide(id, kind, body, hooks) {
    var o = find(id); if (!o || S.busy) return Promise.resolve(null);
    S.busy = true; hooks = hooks || {};
    var payload = body || {}; payload.state_version = o.state_version;
    return D.call("POST", base() + encodeURIComponent(id) + "/" + kind + "/", payload, true).then(function (r) {
      S.busy = false;
      if (r.status === 401) return r;
      if (r.ok) {
        if (closeDlg) closeDlg(false);
        D.toast(DONE[kind]);
        delete S.details[id]; delete S.proofErr[id];
        return changedFn().then(function () { if (S.open[id]) return loadDetail(id).then(function () { return loadProof(id); }); }).then(function () { return r; });
      }
      if (r.status === 409) { /* an old state_version, or the status moved: reload and say so */
        if (hooks.onError) hooks.onError(r.data && r.data.code === "stale" ? STALE : msg(r, STALE)); else D.toast(r.data && r.data.code === "stale" ? STALE : msg(r, STALE), "", "error");
        return changedFn().then(function () { if (S.open[id]) return loadDetail(id); }).then(function () { return r; });
      }
      if (hooks.onError) hooks.onError(msg(r, "We could not save this. Please try again."), r);
      else D.toast("That did not work", msg(r, "We could not save this. Please try again."), "error");
      return r;
    });
  }

  /* ---- render ---- */
  function fact(dl, k, v) { add(dl, h("dt", "", k), h("dd", "", v)); }
  function facts(rows) { var dl = h("dl", "po-facts"); rows.forEach(function (r) { if (r[1] !== "" && r[1] != null) fact(dl, r[0], r[1]); }); return dl; }
  function card(title, sub) { var c = h("div", "po-card"); add(c, h("h3", "", title), sub ? h("p", "po-sub", sub) : null); return c; }
  function errBox(title, text, retry) { var e = h("div", "po-err"); e.setAttribute("role", "alert"); add(e, h("h2", "", title), h("p", "", text), btn("Try again", "no-btn-ghost", retry)); return e; }
  function skel(rows, cols) {
    var s = h("div", "po-skel"); s.setAttribute("role", "status"); s.setAttribute("aria-label", rows === 2 ? "Loading this order" : "Loading orders");
    for (var i = 0; i < rows; i++) { var r = h("div", "po-skel-row"); for (var j = 0; j < cols; j++) r.appendChild(h("i")); s.appendChild(r); }
    return s;
  }

  function proofCard(id, d) {
    var p = d.proof, c = card("Payment proof");
    if (!p) { add(c, h("p", "po-sub", "No proof has been sent.")); return c; }
    add(c, h("p", "po-sub", "Sent " + when(p.submitted_at) + "."));
    if (S.proofErr[id]) { add(c, errBox("The proof did not load", "Try again.", function () { loadProof(id); })); return c; }
    var url = urls[p.id];
    if (!url) { var w = h("div", "po-proof"); w.setAttribute("aria-busy", "true"); add(w, h("p", "po-note", "Loading the proof…")); return add(c, w); }
    if (p.content_type === "application/pdf") {
      var t = h("span", "icon-tile"); t.setAttribute("aria-hidden", "true"); t.appendChild(icon(ICON.doc));
      add(c, add(h("div", "po-pdf"), t, add(h("div"), h("strong", "", "proof-" + (d.order_number || id) + ".pdf"), h("span", "", "PDF"))));
    } else {
      var img = D.el("img", { src: url, alt: "Payment proof, sent " + when(p.submitted_at) });
      img.style.maxWidth = "100%"; img.style.maxHeight = "456px"; img.style.objectFit = "contain";
      add(c, add(h("div", "po-proof"), img));
    }
    return add(c, add(h("div", "po-actions"), btn("Open", "no-btn-ghost", function () { openProof(id); }), btn("Download", "no-btn-ghost", function () { downloadProof(id); })));
  }
  function historyCard(d) {
    var c = card("History"), ol = h("ol", "po-hist");
    (d.events || []).forEach(function (e) {
      var kind = e.kind === "cancelled" ? "no" : e.kind === "placed" ? "sent" : "yes";
      var li = h("li", "is-" + kind), who = e.actor_type === "buyer" ? "The buyer" : e.actor_label;
      add(li, h("strong", "", EVENT_LABEL[e.kind] || e.kind), h("span", "", e.note || ""), h("time", "", when(e.created_at) + (who ? " · " + who : "")));
      ol.appendChild(li);
    });
    return add(c, ol);
  }
  function linesCard(d) {
    var c = card("Items"), ul = h("ul", "so-lines");
    (d.lines || []).forEach(function (l) {
      var li = h("li");
      add(li, add(h("span", "so-line-name"), h("strong", "", l.name), h("span", "", l.quantity + " × " + peso(l.srp_centavos))), h("span", "num", peso(l.line_charged_centavos)));
      ul.appendChild(li);
    });
    add(c, ul, facts([["Subtotal", peso(d.subtotal_centavos)], ["Shipping", d.shipping_charged_centavos ? peso(d.shipping_charged_centavos) : "None charged"], ["Order total", peso(d.total_centavos)]]));
    return c;
  }
  function addressText(a) {
    a = a && typeof a === "object" ? a : {};
    return [a.line, a.barangay, a.city, a.province, a.zip].filter(function (x) { return typeof x === "string" && x.trim(); }).join(", ");
  }
  function deliveryCard(d) {
    var a = d.delivery_address && typeof d.delivery_address === "object" ? d.delivery_address : {};
    return add(card("Delivery"), facts([["Receiver", d.receiver_name], ["Mobile", d.receiver_mobile], ["Email", d.contact_email], ["Ship mode", SHIP_MODE[d.ship_mode] || ""],
      ["Address", addressText(a)], ["Landmark", typeof a.landmark === "string" ? a.landmark : ""]]));
  }
  function fulfilmentCard(d) {
    if (!d.shipped_on && !d.delivered_on && !d.cancel_note && !d.returned_at) return null;
    var rows = d.cancel_note ? [["Cancel note", d.cancel_note]] : [["Courier", courierLabel(d.courier, d.courier_other_name)], ["Tracking number", d.tracking_no], ["Shipped on", day(d.shipped_on)], ["Delivered on", day(d.delivered_on)], ["Returned to sender", d.returned_at ? when(d.returned_at) : ""]];
    return add(card(d.cancel_note ? "Cancellation" : "Shipment"), facts(rows));
  }
  function paymentCard(d) {
    var p = d.proof; if (!p) return null;
    var kind = p.account_kind === "ewallet" ? "E-wallet" : "Bank";
    return add(card("Payment details", "The account the buyer chose, as it was when they paid."), facts([["Paid to", p.account_provider_name + " · " + kind], ["Account name", p.account_name], ["Account number", "ending " + p.account_number_last4],
      ["Order total", peso(d.total_centavos)], ["Amount sent", peso(p.amount_sent_centavos)], ["Reference number", p.reference_number]]));
  }
  function detailGrid(o) {
    var id = o.id, d = S.details[id];
    if (!d) return skel(2, 3);
    if (d.error) return errBox("We could not load this order", d.error, function () { loadDetail(id).then(function () { loadProof(id); }); });
    var g = h("div", "mc-grid"), left = h("div", "mc-col"), right = h("div", "mc-col");
    add(left, proofCard(id, d), historyCard(d));
    add(right, linesCard(d), deliveryCard(d), fulfilmentCard(d), paymentCard(d));
    return add(g, left, right);
  }
  function actions(o) {
    var s = o.status, box = [];
    if (s === "placed") {
      if (!viaXendit(o)) box.push(btn("Confirm payment received", "no-btn-primary", function () { decide(o.id, "confirm-receipt"); }));
      box.push(btn("Cancel order…", "no-btn-ghost po-btn-danger", function (b) { formDialog(o.id, "cancel", b); }));
    } else if (s === "confirmed") box.push(btn("Add shipment…", "no-btn-primary", function (b) { shipDialog(o.id, "add", b); }));
    else if (s === "shipped") {
      box.push(btn("Mark delivered…", "no-btn-primary", function (b) { formDialog(o.id, "deliver", b); }));
      box.push(btn("Edit shipment…", "no-btn-ghost", function (b) { shipDialog(o.id, "edit", b); }));
      box.push(btn("Return to sender…", "no-btn-ghost po-btn-danger", function (b) { formDialog(o.id, "return", b); }));
    }
    return box;
  }
  /* ---- what the one Orders table asks of this file ---- */
  function rows() { return S.rows; }
  /* the Payment column, short like the package rows' */
  function payShort(o) { return viaXendit(o) ? "Card / GCash / Maya" : "Bank transfer"; }
  /* the status chip; a Xendit order that has not been paid yet is "Awaiting payment", a transfer order under the owner's review is "Under review" */
  function chip(o) { return chipOf(o); }
  /* the main status card this order is counted and filtered under (the table at the top of this file) */
  function card_(o) { return cardOf(o); }
  /* needs the owner's action: only a transfer order whose payment is still to be confirmed */
  function needsAction(o) { return o.status === "placed" && !viaXendit(o); }
  /* the Item column: the product names of the lines ("Name × 2", and "+ n more"); "" until the order's detail is read */
  function itemText(o) {
    var d = detailOf(o.id), ls = d && Array.isArray(d.lines) ? d.lines : [];
    if (!ls.length) return "";
    var first = String(ls[0].name || "") + (ls[0].quantity > 1 ? " × " + ls[0].quantity : "");
    return ls.length > 1 ? first + " + " + (ls.length - 1) + " more" : first;
  }
  function itemTitle(o) {
    var d = detailOf(o.id), ls = d && Array.isArray(d.lines) ? d.lines : [];
    return ls.map(function (l) { return String(l.name || "") + " × " + l.quantity; }).join(", ");
  }
  /* what the search looks in besides the order number and the receiver: the tracking number and the product names (from the detail, once read) */
  function searchText(o) {
    var d = detailOf(o.id), t = [];
    if (d) { if (d.tracking_no) t.push(d.tracking_no); (d.lines || []).forEach(function (l) { if (l.name) t.push(l.name); }); }
    return t;
  }
  /* "Delivered on" for the hero's Delivered count: the detail's date when read, else the row's own day is not known (the list has no delivery date) */
  function deliveredOn(o) { var d = detailOf(o.id); return d && typeof d.delivered_on === "string" ? d.delivered_on : ""; }
  /* the second line of the status cell: courier and ship day / delivery day, once the detail is read */
  function subline(o) {
    var d = detailOf(o.id); if (!d) return "";
    if (o.status === "shipped") return [courierLabel(d.courier, d.courier_other_name), d.shipped_on ? day(d.shipped_on) : ""].filter(Boolean).join(" · ");
    if (o.status === "delivered") return "Delivered" + (d.delivered_on ? " · " + day(d.delivered_on) : "");
    return "";
  }
  /* The row's first Action slot: the order's next step as one icon, or null. A transfer order's step (confirm or cancel) lives in the opened details, so its icon opens them. */
  function quick(o) {
    if (o.status === "placed" && !viaXendit(o)) return { icon: "pay", label: "Review payment", run: function () { if (!S.open[o.id]) toggle(o.id); } };
    if (o.status === "confirmed") return { icon: "truck", label: "Add shipment", run: function (b) { shipDialog(o.id, "add", b); } };
    if (o.status === "shipped") return { icon: "deliver", label: "Mark delivered", run: function (b) { formDialog(o.id, "deliver", b); } };
    return null;
  }
  /* the opened row: its buttons (confirm, cancel, ship, deliver, edit, return) above the details */
  function actionsBar(o) {
    var box = actions(o), bar = h("div", "po-actions so-bar");
    if (o.status === "placed" && viaXendit(o)) add(bar, h("span", "mc-pointer", "Waiting for Xendit"));
    box.forEach(function (b) { bar.appendChild(b); });
    return bar.childNodes.length ? bar : null;
  }

  /* ---- the action dialogs: cancel (note required), ship (courier, tracking, date), deliver (date) ---- */
  var FORMS = {
    cancel: { title: "Cancel order", go: "Confirm cancel", danger: true, text: "The buyer is emailed that the order was cancelled, with your note. A cancelled order cannot be reopened.",
      fields: [{ key: "note", label: "Note to the buyer (required)", type: "textarea", max: 500, required: "Write a note of 1 to 500 characters." }] },
    "return": { title: "Return to sender", go: "Confirm return", danger: true, text: "This is final. The order moves to Returned and cannot be marked delivered afterwards.", fields: [] },
    deliver: { title: "Mark order delivered", go: "Mark delivered", text: "The buyer is emailed that the order was delivered.",
      fields: [{ key: "delivered_on", label: "Delivered on", type: "date" }] }
  };
  function formDialog(id, kind, opener) {
    var o = find(id), spec = FORMS[kind]; if (!o) return;
    if (closeDlg) closeDlg(false);
    var slot = byId("so-dlg-slot"), overlay = h("div", "po-overlay"), dlg = h("div", "po-dialog"), inputs = {}, errs = {}, topErr = h("p", "po-error"), today = manilaToday();
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "so-dh");
    function close(returnFocus) {
      if (closeDlg !== close) return;
      closeDlg = null; document.removeEventListener("keydown", onKey); clear(slot); document.body.style.overflow = "";
      if (returnFocus && opener && opener.focus) opener.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      if (e.key !== "Tab") return;
      var items = Array.prototype.filter.call(dlg.querySelectorAll("input, textarea, button"), function (n) { return !n.disabled; });
      var first = items[0], last = items[items.length - 1], now = document.activeElement;
      if (e.shiftKey && (now === first || items.indexOf(now) < 0)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (now === last || items.indexOf(now) < 0)) { e.preventDefault(); first.focus(); }
    }
    function setErr(key, text) {
      var n = errs[key]; if (!n) return;
      n.textContent = text || ""; n.hidden = !text;
      if (text) { inputs[key].setAttribute("aria-invalid", "true"); inputs[key].setAttribute("aria-describedby", n.id); } else { inputs[key].removeAttribute("aria-invalid"); inputs[key].removeAttribute("aria-describedby"); }
    }
    var title = h("h2", "", spec.title + " " + o.order_number); title.setAttribute("id", "so-dh");
    add(dlg, title, facts([["Order", o.order_number], ["Customer", o.receiver_name], ["Total", peso(o.total_centavos)]]));
    var intro = h("p", "", spec.text); intro.style.marginTop = "14px"; dlg.appendChild(intro);
    spec.fields.forEach(function (f) {
      var wrap = h("div", "so-field"), lab = h("label", "", f.label), fid = "so-f-" + f.key, inp, cnt = null;
      lab.setAttribute("for", fid);
      if (f.type === "textarea") { inp = D.el("textarea", { id: fid, maxlength: String(f.max), rows: "3", "class": "so-input so-text" }); cnt = h("div", "po-count", "0 of " + f.max); }
      else if (f.type === "date") { inp = D.el("input", { id: fid, type: "date", "class": "so-input" }); if (today) { inp.value = today; inp.setAttribute("max", today); } }
      else inp = D.el("input", { id: fid, type: "text", maxlength: String(f.max), autocomplete: "off", "class": "so-input" });
      inp.addEventListener("input", function () { setErr(f.key, ""); if (cnt) cnt.textContent = inp.value.length + " of " + f.max; });
      var er = h("p", "po-error"); er.setAttribute("id", fid + "-err"); er.setAttribute("role", "alert"); er.hidden = true;
      inputs[f.key] = inp; errs[f.key] = er; add(wrap, lab, inp, cnt, er); dlg.appendChild(wrap);
    });
    topErr.setAttribute("role", "alert"); topErr.hidden = true; dlg.appendChild(topErr);
    function failTop(text) { topErr.textContent = text; topErr.hidden = !text; }
    var go = btn(spec.go, spec.danger ? "no-btn-ghost po-btn-danger" : "no-btn-primary", function () {
      var body = {}, bad = false; failTop("");
      spec.fields.forEach(function (f) {
        var v = inputs[f.key].value.trim(); setErr(f.key, "");
        if (f.required && !v) { setErr(f.key, f.required); bad = true; return; }
        if (f.type === "date" && v && today && v > today) { setErr(f.key, "Enter a valid date that is not in the future."); bad = true; return; }
        if (v || f.key === "note") body[f.key] = v;
      });
      if (bad) { var first = dlg.querySelector("[aria-invalid]"); if (first && first.focus) first.focus(); return; }
      go.setAttribute("aria-busy", "true"); go.disabled = true;
      Promise.resolve(decide(id, kind, body, {
        onError: function (text, r) {
          var shown = false;
          spec.fields.forEach(function (f) { var m = r && fieldMsg(r, f.key); if (m) { setErr(f.key, m); shown = true; } });
          if (!shown) failTop(text);
        }
      })).then(function () { go.removeAttribute("aria-busy"); go.disabled = false; });
    });
    add(dlg, add(h("div", "po-actions"), btn("Back", "no-btn-ghost", function () { close(true); }), go));
    closeDlg = close;
    add(slot, add(overlay, dlg)); document.addEventListener("keydown", onKey); document.body.style.overflow = "hidden";
    var f0 = dlg.querySelector("input, textarea"); if (f0 && f0.focus) f0.focus();
  }

  /* ---- Add shipment / Edit shipment: the Package orders' dialog (store-pack-orders.js shipDialog), for a Product order. The courier is a code of the shared list in the house
     dropdown (never the native select), "Other" asks for the name, the tracking number is required, the shipped date is the house date picker. Add posts ship/, Edit posts
     shipment/correct/ (the backend's names: courier, courier_other_name, tracking_no, shipped_on). ---- */
  function isoDay(v) { return typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : ""; }
  function shipDialog(id, mode, opener, loaded) {
    var o = find(id), d = S.details[id]; if (!o) return;
    /* Edit from the row, before Details was ever opened: read the order first so the dialog opens with the current courier, tracking number and date */
    if (mode === "edit" && !loaded && (!d || d.error)) { loadDetail(id).then(function () { shipDialog(id, mode, null, true); }); return; }
    if (closeDlg) closeDlg(false);
    var cc = mode === "edit" && d ? courierCode(d.courier, d.courier_other_name) : { code: "", other: "" };
    var st = { courier: cc.code, other: cc.other, tracking: mode === "edit" && d ? d.tracking_no || "" : "", date: mode === "edit" && d && isoDay(d.shipped_on) ? isoDay(d.shipped_on) : manilaToday(), errs: {}, go: null };
    var slot = byId("so-dlg-slot"), overlay = h("div", "po-overlay"), dlg = h("div", "po-dialog");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "so-dh");
    function close(returnFocus) {
      if (closeDlg !== close) return;
      closeDlg = null; document.removeEventListener("keydown", onKey); clear(slot); document.body.style.overflow = "";
      if (returnFocus && opener && opener.focus) opener.focus();
    }
    function onKey(e) { if (e.key === "Escape") { e.preventDefault(); close(true); } }
    function field(label, node, id2, err) {
      var w = h("div", "so-field"), l = h("label", "", label); l.setAttribute("for", id2); node.setAttribute("id", id2);
      add(w, l, node);
      if (err) { var e = h("p", "po-error", err); e.setAttribute("id", id2 + "-err"); e.setAttribute("role", "alert"); node.setAttribute("aria-invalid", "true"); node.setAttribute("aria-describedby", id2 + "-err"); w.appendChild(e); }
      return w;
    }
    function validate() {
      var e = {}, today = manilaToday();
      if (!st.courier) e.courier = "Choose the courier.";
      if (st.courier === "other" && !st.other.trim()) e.other = "Enter the courier name.";
      if (!st.tracking.trim()) e.tracking = "Enter the tracking number.";
      if (!st.date || (today && st.date > today)) e.date = "Enter a shipped date that is not in the future.";
      return e;
    }
    function paint() {
      clear(dlg);
      var title = h("h2", "", (mode === "edit" ? "Edit shipment for order " : "Add shipment for order ") + o.order_number); title.setAttribute("id", "so-dh"); dlg.appendChild(title);
      var wrap = h("div"), sel = D.el("select", {});
      add(sel, D.el("option", { value: "" }, "Choose the courier"));
      COURIERS.forEach(function (c) { var op = D.el("option", { value: c[0] }, c[1]); if (st.courier === c[0]) op.setAttribute("selected", "selected"); sel.appendChild(op); });
      sel.value = st.courier; sel.addEventListener("change", function () { st.courier = sel.value; st.errs = {}; paint(); });
      add(wrap, field("Courier", sel, "so-courier", st.errs.courier)); dlg.appendChild(wrap);
      D.combo(sel, "Courier", { blankEmpty: true }); /* the house dropdown, never the native select */
      if (st.courier === "other") { var oi = D.el("input", { type: "text", maxlength: "60", "class": "so-input" }); oi.value = st.other; oi.addEventListener("input", function () { st.other = oi.value; }); dlg.appendChild(field("Courier name", oi, "so-courier-other", st.errs.other)); }
      var ti = D.el("input", { type: "text", maxlength: "64", autocomplete: "off", "class": "so-input" }); ti.value = st.tracking; ti.addEventListener("input", function () { st.tracking = ti.value; });
      dlg.appendChild(field("Tracking number", ti, "so-tracking", st.errs.tracking));
      var di = D.el("input", { type: "date", "data-pk-date": "", "aria-label": "Shipped date", tabindex: "-1", "class": "so-input" });
      if (manilaToday()) di.setAttribute("max", manilaToday());
      di.value = st.date; di.addEventListener("input", function () { st.date = di.value; }); di.addEventListener("change", function () { st.date = di.value; });
      dlg.appendChild(field("Shipped date", di, "so-shipped", st.errs.date));
      if (window.PKDate && window.PKDate.init) { try { window.PKDate.init(dlg); } catch (e) { /* the plain date input stays */ } }
      dlg.appendChild(h("p", "po-sub", mode === "edit" ? "The buyer is not emailed about a correction." : "The buyer is emailed that order " + o.order_number + " has shipped, with the courier and tracking number."));
      if (st.errs.form) { var ef = h("p", "po-error", st.errs.form); ef.setAttribute("role", "alert"); dlg.appendChild(ef); }
      var go = btn(mode === "edit" ? "Save changes" : "Confirm shipment", "no-btn-primary", function () {
        st.errs = validate();
        if (Object.keys(st.errs).length) { paint(); var bad = dlg.querySelector("[aria-invalid]"); if (bad && bad.focus) bad.focus(); return; }
        var body = { courier: st.courier, tracking_no: st.tracking.trim(), shipped_on: st.date };
        if (st.courier === "other") body.courier_other_name = st.other.trim();
        go.setAttribute("aria-busy", "true"); go.disabled = true;
        Promise.resolve(decide(id, mode === "edit" ? "shipment/correct" : "ship", body, { onError: function (text, r) {
          var f = (r && r.data && r.data.fields) || {};
          st.errs = { courier: f.courier, other: f.courier_other_name, tracking: f.tracking_no, date: f.shipped_on, form: text }; paint();
        } })).then(function () { go.removeAttribute("aria-busy"); go.disabled = false; });
      });
      add(dlg, add(h("div", "po-actions"), btn("Back", "no-btn-ghost", function () { close(true); }), go));
    }
    closeDlg = close; paint();
    add(slot, add(overlay, dlg)); document.addEventListener("keydown", onKey); document.body.style.overflow = "hidden";
    var f0 = dlg.querySelector("input, button"); if (f0 && f0.focus) f0.focus();
  }

  window.NOShopOrders = { reset: reset, hide: hide, reload: reload, rows: rows, find: find, want: want, isOpen: isOpen, closeAll: closeAll, toggle: toggle, chip: chip, card: card_, needsAction: needsAction, payShort: payShort,
    itemText: itemText, itemTitle: itemTitle, searchText: searchText, deliveredOn: deliveredOn, subline: subline, quick: quick, actionsBar: actionsBar, detailGrid: detailGrid, courierLabel: courierLabel };
})();
