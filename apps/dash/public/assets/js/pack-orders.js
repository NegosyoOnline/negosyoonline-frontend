/* Orders > Package Order (ClickUp z8uq9me9qw, PK10; design z8uq9me7x9 revision 4): the Subscriber reviews the bank-transfer
   proofs of Membership Package orders. Reads GET /sites/ and GET /sites/{id}/pack/orders/ (one read of everything, the three
   pipeline tiles filter it here), GET .../{order}/ for the detail, GET .../{order}/proofs/{proof}/ as a blob (the file
   never has a URL in the page), POST .../approve/ and .../reject/ with the order's state_version. Every status, name and
   amount comes from the API; API strings reach the page through textContent or D.el only. No per-order billing figure.
   Shipment (ClickUp z8uq9mek5x, PK-SHIP): when the API says shipping_enabled, a verified order is Ready to ship, Shipped or Delivered
   (shipment_status); the Subscriber adds, corrects and marks delivered through POST .../shipment/, .../shipment/correct/ and
   .../delivery/. The dash never decides the rules: every button comes from shipping_enabled and shipment_status. */
(function () {
  var D = window.NODash;
  var STAGES3 = [["review", "Under review", "t-review", "Action needed"], ["rejected", "Needs attention", "t-attn", "Proof rejected · waiting on buyer"], ["verified", "Verified", "t-done", "Payment approved"]];
  var STAGES5 = [["review", "Under review", "t-review", "Action needed"], ["rejected", "Needs attention", "t-attn", "Proof rejected · waiting on buyer"], ["ready", "Ready to ship", "t-ready", "Add the tracking number"], ["shipped", "Shipped", "t-ship", "In transit"], ["delivered", "Delivered", "t-done", "Final"]];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var COURIERS = [["lbc", "LBC"], ["jnt", "J&T Express"], ["flash", "Flash Express"], ["ninjavan", "Ninja Van"], ["2go", "2GO"], ["grab", "Grab"], ["lalamove", "Lalamove"], ["other", "Other"]];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var STATUS_KEY = { pending_review: "review", rejected: "rejected", verified: "verified" };
  var REASONS = [["amount_mismatch", null], ["payment_not_found", "Payment not found in the receiving account."], ["proof_unreadable", "Proof is unreadable or incomplete."],
    ["reference_mismatch", "Reference number is missing or does not match."], ["wrong_account", "Payment was sent to the wrong account."], ["other", "Other, with a mandatory written explanation."]];
  var STALE = "This order changed. Reload it and try again.";
  var S, token = 0, urls = {}, closeDlg = null, regShown = false;
  function REG() { return window.NORegistrations || null; } /* registrations.js (ClickUp z8uq9meyqj) */

  function fresh() { return { site: null, tab: "pack", filter: null, q: "", draft: "", rows: [], listState: "loading", listMsg: "", open: {}, details: {}, proofSel: {}, proofErr: {}, price: {}, dlg: null, busy: false }; }
  S = fresh();

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function attr(n, o) { Object.keys(o).forEach(function (k) { n.setAttribute(k, o[k]); }); return n; }
  function btn(label, cls, fn) { var b = h("button", "no-btn " + cls, label); b.setAttribute("type", "button"); if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
  /* The X at the top right of every pop-up card (ORDERS-LOCAL-FEEDBACK-6): the only way to close besides Esc; no Close or Cancel button. */
  function xBtn(fn) { var b = h("button", "po-x", ""); b.setAttribute("type", "button"); b.setAttribute("aria-label", "Close"); b.appendChild(icon("M6 6l12 12M18 6L6 18", "2.2")); b.addEventListener("click", function () { fn(); }); return b; }
  function icon(d, w) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", w || "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    p.setAttribute("d", d); s.appendChild(p); return s;
  }
  var ICON = { truck: "M2 6h11v10H2zM13 9h4l3 3v4h-7M7 16a2 2 0 1 0 .01 0M17 16a2 2 0 1 0 .01 0", check: "M12 3a9 9 0 1 0 .01 0M8 12.5l3 3 5-6", chev: "M6 9l6 6 6-6", doc: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6", receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 9l2 2 4-4", leaf: "M5 19c0-8 5-13.5 14-14-.5 9-6 14-14 14zM5 19 13 11" };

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
  function msg(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function keyOf(o) {
    var k = STATUS_KEY[o.payment_status] || "";
    if (k === "verified" && o.shipping_enabled === true) return o.shipment_status === "shipped" ? "shipped" : o.shipment_status === "delivered" ? "delivered" : "ready";
    return k;
  }
  function shipOn() { return S.rows.some(function (r) { return r.shipping_enabled === true; }); }
  function stages() { return shipOn() ? STAGES5 : STAGES3; }
  function today() { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch (e) { return ""; } }
  function isoDate(v) { return typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : ""; }
  function day(v) { var d = isoDate(v); return d ? MONTHS[+d.slice(5, 7) - 1] + " " + (+d.slice(8, 10)) : ""; }
  function dayLong(v) { var d = isoDate(v); return d ? (+d.slice(8, 10)) + " " + MONTHS[+d.slice(5, 7) - 1] + " " + d.slice(0, 4) : ""; }
  function courierLabel(code, other) { var c = COURIERS.filter(function (x) { return x[0] === code; })[0]; return code === "other" && other ? other : c ? c[1] : ""; }
  function priceOf(o) { var c = typeof o.price_centavos === "number" ? o.price_centavos : S.price[o.id]; return typeof c === "number" ? c : null; }
  function reasonLabel(code, o) {
    if (code !== "amount_mismatch") return REASONS.filter(function (r) { return r[0] === code; })[0][1];
    var p = priceOf(o); return p === null ? "Amount does not match the order total." : "Amount does not match " + peso(p) + ".";
  }

  /* ---- paths ---- */
  function base() { return "/sites/" + S.site + "/pack/orders/"; }
  function find(id) { return S.rows.filter(function (r) { return r.id === id; })[0] || null; }
  function pill() {
    var s = h("span", "md-pp");
    add(s, attr(icon(ICON.leaf, "1.9"), { width: "12", height: "12" }), document.createTextNode("Santé Membership Package"));
    return s;
  }
  function chipsOf(o) {
    var k = keyOf(o);
    return k === "review" ? h("span", "chip chip-warn", "Under review") : k === "rejected" ? h("span", "chip chip-danger", "Needs attention") : k === "verified" ? h("span", "chip chip-ok", "Verified")
      : k === "ready" ? h("span", "chip chip-info", "Ready to ship") : k === "shipped" ? h("span", "chip chip-teal", "Shipped") : k === "delivered" ? h("span", "chip chip-ok", "Delivered") : null;
  }

  /* ---- load ---- */
  function show() { token++; S = fresh(); wanted = null; revokeAll(); tabsInit(); load(); }
  function hide() { token++; if (closeDlg) closeDlg(false); revokeAll(); if (REG()) REG().close(); }
  function revokeAll() { Object.keys(urls).forEach(function (k) { try { URL.revokeObjectURL(urls[k]); } catch (e) { /* ignore */ } }); urls = {}; }
  function load() {
    var mine = ++token; S.listState = "loading"; render();
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== token || res.status === 401) return;
      if (!res.ok) { S.listState = "error"; render(); return; }
      var sites = D.sitesOf(res);
      if (!sites.length) { S.rows = []; S.listState = "empty"; render(); return; }
      if (window.NOOrdersMoved && window.NOOrdersMoved.take(sites, "pack")) return; /* a Santé site: Orders moved to the Santé Dashboard (orders-moved.js, ClickUp z8uq9mptz0) */
      S.site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      reloadList(mine, false);
    });
  }
  function reloadList(mine, quiet) {
    return D.call("GET", base() + "?filter=all", null, true).then(function (r) {
      if (mine !== token || r.status === 401) return;
      if (r.status === 404) { S.rows = []; S.listState = "empty"; render(); return; } /* not a Santé site, or the package is off: nothing to review */
      if (!r.ok) { if (!quiet) { S.listState = "error"; S.listMsg = r.status === 403 ? msg(r, "") : ""; render(); } return; } /* 403 billing_only: the API's own sentence */
      S.rows = Array.isArray(r.data.orders) ? r.data.orders : [];
      S.listState = S.rows.length ? "ok" : "empty"; render();
      deepLink();
    });
  }
  function loadDetail(id) {
    var mine = token;
    delete S.details[id]; render();
    return D.call("GET", base() + encodeURIComponent(id) + "/", null, true).then(function (r) {
      if (mine !== token || r.status === 401) return;
      if (!r.ok) { S.details[id] = { error: msg(r, "We could not load this order. Try again.") }; render(); return; }
      S.details[id] = r.data;
      if (typeof r.data.price_centavos === "number") S.price[id] = r.data.price_centavos;
      render();
    });
  }
  /* The Journey (journey.js) links here with ?order=<id>: open that order once, after the first load of the list. */
  var wanted = null;
  function deepLink() {
    if (wanted === null) { var m = /[?&]order=([A-Za-z0-9_-]{1,64})(?:&|$)/.exec(location.search || ""); wanted = m ? m[1] : ""; }
    var id = wanted; wanted = "";
    if (!id || !find(id)) return;
    if (S.open[id]) reveal(id); else toggle(id).then(function () { reveal(id); });
  }
  /* Scroll the linked order into view and put focus on its Details button (the page re-renders while the order loads, so this runs last). */
  function reveal(id) {
    var el = byId("pk-tk-" + id) || byId("pk-row-" + id); if (!el) return;
    var calm = false; try { calm = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { /* ignore */ }
    if (el.scrollIntoView) el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    var b = el.querySelectorAll("button[aria-expanded]")[0]; if (b && b.focus) b.focus();
  }
  function toggle(id) {
    if (S.open[id]) { delete S.open[id]; render(); return Promise.resolve(); }
    S.open[id] = true; delete S.proofErr[id];
    return loadDetail(id).then(function () { return loadProof(id); });
  }

  /* ---- proof: the stream is fetched with the session cookie and shown from a blob ---- */
  function proofOf(id) {
    var d = S.details[id]; if (!d || !d.submissions || !d.submissions.length) return null;
    var want = S.proofSel[id];
    var subs = d.submissions.slice().sort(function (a, b) { return a.seq - b.seq; });
    return subs.filter(function (s) { return s.id === want; })[0] || subs[subs.length - 1];
  }
  function loadProof(id) {
    var sub = proofOf(id); if (!sub || urls[sub.id]) return Promise.resolve();
    var mine = token;
    delete S.proofErr[id];
    return fetch(D.cfg.apiBase + base() + encodeURIComponent(id) + "/proofs/" + encodeURIComponent(sub.id) + "/", { credentials: "include" }).then(function (r) {
      if (!r.ok) throw new Error("proof " + r.status);
      return r.blob();
    }).then(function (b) {
      if (mine !== token) return;
      urls[sub.id] = URL.createObjectURL(b); render();
    }).catch(function () { if (mine !== token) return; S.proofErr[id] = true; render(); });
  }
  function openProof(id) { var s = proofOf(id); if (s && urls[s.id]) window.open(urls[s.id], "_blank", "noopener"); }
  function downloadProof(id) {
    var s = proofOf(id); if (!s || !urls[s.id]) return;
    var d = S.details[id], a = D.el("a", { href: urls[s.id], download: "proof-" + (d.order_number || id) + (s.content_type === "application/pdf" ? ".pdf" : "") });
    document.body.appendChild(a); a.click(); a.parentNode.removeChild(a);
  }

  /* ---- decisions ---- */
  var DONE = { approve: "Payment approved", reject: "Payment rejected", "shipment": "Shipment added", "shipment/correct": "Shipment updated", "delivery": "Marked as delivered" };
  function decide(id, kind, body, onStale, onInvalid, onFail) {
    var o = find(id); if (!o || S.busy) return;
    S.busy = true;
    var payload = body || {}; payload.state_version = o.state_version;
    return D.call("POST", base() + encodeURIComponent(id) + "/" + kind + "/", payload, true).then(function (r) {
      S.busy = false;
      if (r.status === 401) return;
      if (r.ok) {
        S.dlg = null; if (closeDlg) closeDlg(false);
        D.toast(DONE[kind] || "Saved");
        delete S.details[id]; delete S.proofErr[id];
        return reloadList(token, true).then(function () { if (S.open[id]) return loadDetail(id).then(function () { return loadProof(id); }); });
      }
      if (r.status === 409) { /* an old state_version, or the status moved: reload and say so */
        if (onStale) onStale(); else D.toast(STALE, "", "error");
        return reloadList(token, true).then(function () { if (S.open[id]) return loadDetail(id); });
      }
      if (r.status === 422 && onInvalid) { onInvalid(r); return; }
      var fallback = "We could not save the decision. Please try again.";
      if (onFail) { onFail(msg(r, fallback)); return; } /* a dialog shows it inside itself */
      D.toast("That did not work", msg(r, fallback), "error");
    });
  }

  /* ---- render ---- */
  function counts() { var c = { review: 0, rejected: 0, verified: 0, ready: 0, shipped: 0, delivered: 0, all: S.rows.length }; S.rows.forEach(function (o) { if (c[keyOf(o)] !== undefined) c[keyOf(o)]++; }); return c; }
  function fact(dl, k, v, bad) { add(dl, h("dt", "", k), h("dd", bad ? "is-bad" : "", v)); }
  function facts(rows) { var dl = h("dl", "po-facts"); rows.forEach(function (r) { fact(dl, r[0], r[1]); }); return dl; }
  function card(title, sub) { var c = h("div", "po-card"); add(c, h("h3", "", title), sub ? h("p", "po-sub", sub) : null); return c; }
  function errBox(title, text, retry) { var e = h("div", "po-err"); e.setAttribute("role", "alert"); add(e, h("h2", "", title), h("p", "", text), btn("Try again", "no-btn-ghost", retry)); return e; }
  function skel(rows, cols) {
    var s = h("div", "po-skel"); s.setAttribute("role", "status"); s.setAttribute("aria-label", rows === 2 ? "Loading this order" : "Loading orders");
    for (var i = 0; i < rows; i++) { var r = h("div", "po-skel-row"); for (var j = 0; j < cols; j++) r.appendChild(h("i")); s.appendChild(r); }
    return s;
  }

  function proofCard(id, d) {
    var sub = proofOf(id), c = card("Payment proof"), n = d.submissions.length;
    if (!sub) { add(c, h("p", "po-sub", "No proof has been sent.")); return c; }
    add(c, h("p", "po-sub", (n > 1 ? "Proof " + sub.seq + ". " : "") + "Sent " + when(sub.submitted_at) + "."));
    if (S.proofErr[id]) { add(c, errBox("The proof did not load", "Try again.", function () { loadProof(id); })); return c; }
    var url = urls[sub.id];
    if (!url) { var w = h("div", "po-proof"); w.setAttribute("aria-busy", "true"); add(w, h("p", "po-note", "Loading the proof…")); return add(c, w); }
    if (sub.content_type === "application/pdf") {
      var t = h("span", "icon-tile"); t.setAttribute("aria-hidden", "true"); t.appendChild(icon(ICON.doc));
      add(c, add(h("div", "po-pdf"), t, add(h("div"), h("strong", "", "proof-" + (d.order_number || id) + ".pdf"), h("span", "", "PDF"))));
    } else {
      var img = D.el("img", { src: url, alt: "Payment proof, sent " + when(sub.submitted_at) });
      img.style.maxWidth = "100%"; img.style.maxHeight = "456px"; img.style.objectFit = "contain";
      add(c, add(h("div", "po-proof"), img));
    }
    return add(c, add(h("div", "po-actions"), btn("Open", "no-btn-ghost", function () { openProof(id); }), btn("Download", "no-btn-ghost", function () { downloadProof(id); })));
  }
  function isXen(o) { return !!o && o.method === "xendit"; }
  function chan(o) { return o && typeof o.payment_channel_label === "string" ? o.payment_channel_label : ""; } /* card or e-wallet, from the API (may be empty) */
  function payLabel(o) { return isXen(o) ? chan(o) || "Card / GCash / Maya" : "Bank transfer"; }
  function payTitle(o) { return chan(o) || (typeof o.payment_method_label === "string" && o.payment_method_label ? o.payment_method_label : ""); }
  /* Xendit orders: the Payment card stands where the proof card is (there is no proof to review). */
  function paymentCard(d, o) {
    var st = d.payment_status || o.payment_status, label = st === "verified" ? "Paid" : "", rows = [["Paid with", chan(d) || chan(o) || payTitle(d) || payTitle(o) || "Credit / Debit Card / GCash / Maya"], ["Status", label]];
    if (d.paid_at) rows.push(["Paid at", when(d.paid_at)]);
    return add(card("Payment"), facts(rows));
  }

  /* Email onboarding link (ClickUp z8uq9mqc4b): for a paid order whose buyer has not finished onboarding the API says detail.onboarding_link.available; the owner confirms the email it goes to, then POST .../onboarding-link/. */
  function onbLink(d) { return d && d.onboarding_link && typeof d.onboarding_link === "object" ? d.onboarding_link : null; }
  function onbEmail(d) { var mc = d && d.member_contact && typeof d.member_contact === "object" ? d.member_contact : null; return mc && typeof mc.email === "string" ? mc.email : ""; }
  function onbBlock(o, d) {
    var ol = onbLink(d); if (!ol) return null;
    if (ol.available === true && onbEmail(d)) {
      var b = btn("Email onboarding link", "no-btn-ghost", function (x) { onbDialog(o.id, x); });
      b.setAttribute("id", "ob-open-" + o.id); return add(h("div", "po-actions"), b);
    }
    if (ol.reason === "mobile_confirmed" && typeof ol.message === "string" && ol.message) return h("p", "po-sub", ol.message);
    return null;
  }
  function onbDialog(id, opener) {
    var o = find(id), d = S.details[id], to = onbEmail(d); if (!o || !to) return;
    var st = { busy: false }, sx = shell(opener);
    sx.title("Email onboarding link, order " + o.order_number);
    add(sx.dlg, h("p", "po-note-line", "Send the onboarding link to " + to + "?"), h("p", "po-sub", "The buyer can continue with the delivery address and Santé registration details. The link works once and expires in 7 days. A new link replaces the previous one."));
    var go = btn("Send link", "no-btn-primary", function () {
      if (st.busy) return;
      st.busy = true; go.setAttribute("aria-busy", "true");
      var mine = token;
      D.call("POST", base() + encodeURIComponent(id) + "/onboarding-link/", {}, true).then(function (r) {
        st.busy = false; go.removeAttribute("aria-busy");
        if (mine !== token || r.status === 401) return;
        if (r.ok) { sx.close(false); D.toast("Onboarding link sent to " + (r.data && typeof r.data.sent_to === "string" && r.data.sent_to ? r.data.sent_to : to)); loadDetail(id); return; }
        D.toast("That did not work", msg(r, r.status === 429 ? "The onboarding link was sent too often. Please wait and try again." : "We could not send the onboarding link. Try again."), "error");
        if (r.status === 409) { sx.close(false); loadDetail(id); }
      });
    });
    add(sx.dlg, add(h("div", "po-actions"), go));
    if (go.focus) go.focus();
  }
  function deliveryCard(d, o) {
    var a = d.delivery_address && typeof d.delivery_address === "object" ? d.delivery_address : {}, c = card("Delivery");
    if (!a.receiver_name && !a.line) return add(c, h("p", "po-sub", "The buyer hasn't given a delivery address yet. It's collected after payment, at the onboarding address step."), o ? onbBlock(o, d) : null);
    var line = [a.line, a.barangay, a.city, a.province, a.zip || a.postal_code].filter(function (v) { return typeof v === "string" && v.trim(); }).join(", "), rows = [["Receiver name", a.receiver_name || ""], ["Receiver mobile", a.receiver_mobile || ""], ["Address", line]];
    if (a.landmark) rows.push(["Landmark", a.landmark]);
    return add(c, facts(rows), o ? onbBlock(o, d) : null);
  }
  function historyItems(d) {
    var subs = d.submissions || [], items = [], n = subs.length;
    subs.forEach(function (s) {
      items.push({ k: "sent", t: n > 1 ? "Proof " + s.seq + " sent" : "Proof sent", s: (s.sender_name || "The buyer") + " sent " + peso(s.amount_sent_centavos) + ". Reference " + s.reference_number + ".", at: s.submitted_at, sub: s.id });
      (s.decisions || []).forEach(function (x) {
        var no = x.decision === "rejected" || x.decision === "reject";
        var text = no ? (x.reason_code === "other" ? x.other_text : x.reason_label) : "";
        items.push({ k: no ? "no" : "yes", t: no ? "Rejected" : "Approved", s: text || "", at: x.decided_at, actor: x.actor_label });
      });
    });
    (d.events || []).forEach(function (e) {
      var n = e.new || {}, line = courierLabel(n.courier, n.courier_other_name) + (n.tracking_number ? " · Tracking " + n.tracking_number : "") + (n.shipped_on ? " · Shipped " + dayLong(n.shipped_on) : "");
      if (e.kind === "shipment_recorded") items.push({ k: "yes", t: "Shipment recorded", s: line, at: e.created_at, actor: e.actor_label });
      else if (e.kind === "shipment_corrected") items.push({ k: "sent", t: "Shipment corrected", s: line, at: e.created_at, actor: e.actor_label });
      else if (e.kind === "delivered") items.push({ k: "yes", t: "Marked delivered", s: n.delivered_on ? "Delivered " + dayLong(n.delivered_on) + "." : "", at: e.created_at, actor: e.actor_label });
      else if (e.kind === "onboarding_link_sent") items.push({ k: "sent", t: "Onboarding link emailed", s: n.to ? "Sent to " + n.to + "." : "", at: e.created_at, actor: e.actor_label });
    });
    return items.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
  }
  function historyCard(id, d) {
    var c = card("History"), ol = h("ol", "po-hist");
    historyItems(d).forEach(function (x) {
      var li = h("li", "is-" + x.k), tm = h("time", "", when(x.at) + (x.actor ? " · " + x.actor : ""));
      add(li, h("strong", "", x.t), h("span", "", x.s), tm);
      if (x.sub) add(li, h("br"), btn("View this proof", "no-btn-ghost", function () { S.proofSel[id] = x.sub; render(); loadProof(id); }));
      ol.appendChild(li);
    });
    return add(c, ol);
  }
  function shipmentCard(o, d) {
    var sh = d.shipment, st = d.shipment_status, c = card("Shipment");
    if (!sh || st === "not_shipped") {
      add(c, h("p", "po-sub", "Not yet added. The buyer sees the courier and tracking number once you add them."));
      return add(c, add(h("div", "po-actions"), btn("Add shipment", "no-btn-primary", function (b) { shipDialog(o.id, "add", b); })));
    }
    add(c, facts([["Courier", sh.courier_label || courierLabel(sh.courier, sh.courier_other_name)], ["Tracking number", sh.tracking_number], ["Shipped on", dayLong(sh.shipped_on)], ["Recorded by", sh.recorded_by || ""]]));
    if (st === "delivered") { add(c, facts([["Delivered on", dayLong(sh.delivered_on)], ["Confirmed by", sh.delivery_confirmed_by || ""]])); return c; }
    return add(c, add(h("div", "po-actions"), btn("Edit shipment", "no-btn-ghost", function (b) { shipDialog(o.id, "edit", b); }), btn("Mark delivered", "no-btn-primary", function (b) { deliverDialog(o.id, b); })));
  }
  function detailGrid(o) {
    var id = o.id, d = S.details[id];
    if (!d) return skel(2, 3);
    if (d.error) return errBox("We could not load this order", d.error, function () { loadDetail(id).then(function () { loadProof(id); }); });
    var sub = proofOf(id), g = h("div", "mc-grid"), left = h("div", "mc-col"), right = h("div", "mc-col"), kind = sub && sub.account_kind === "ewallet" ? "E-wallet" : "Bank";
    if (d.shipping_enabled === true && d.payment_status === "verified") add(left, shipmentCard(o, d));
    add(left, isXen(d.method ? d : o) ? paymentCard(d, o) : proofCard(id, d), historyCard(id, d));
    add(right, add(card("Buyer"), facts([["Name", d.buyer_name], ["Mobile", d.mobile_masked]])), packageCard(d, o), deliveryCard(d, o));
    if (sub) {
      add(right, add(card("Paid to", "The account the buyer chose, as it was when they paid."), facts([["Account", sub.account_provider_name + " · " + kind], ["Account name", sub.account_name], ["Account number", "ending " + sub.account_number_last4]])));
      add(right, add(card("Payment details from the buyer"), facts([["Order total", peso(d.price_centavos)], ["Amount sent", peso(sub.amount_sent_centavos)], ["Reference number", sub.reference_number],
        ["Sent from", sub.sender_bank], ["Sender name", sub.sender_name], ["Sender account", sub.sender_account_number], ["Sent on", when(sub.transferred_at)]])));
    }
    return add(g, left, right);
  }
  function actions(o) {
    var k = keyOf(o), box = [];
    if (k === "review" || k === "rejected") box.push(btn("Approve", "no-btn-primary", function () { decide(o.id, "approve"); }));
    if (k === "ready") box.push(btn("Add shipment", "no-btn-primary", function (b) { shipDialog(o.id, "add", b); }));
    if (k === "review") box.push(btn("Reject…", "no-btn-ghost po-btn-danger", function (b) { rejectDialog(o.id, b); }));
    return box;
  }
  function toggler(o) {
    var on = !!S.open[o.id], b = btn("", "no-btn-ghost mc-toggle", function () { toggle(o.id); });
    b.setAttribute("aria-expanded", on ? "true" : "false"); b.setAttribute("aria-label", "Toggle order details");
    var arrow = h("span", "", on ? "▴" : "▾"); arrow.setAttribute("aria-hidden", "true");
    add(b, document.createTextNode("Details "), arrow);
    return b;
  }
  /* Upgrade Sale orders (ClickUp z8uq9mnkt3): the package and the buyer's Santé member ID, read when the API sends them. An older API sends neither,
     and a regular order shows nothing extra, so those rows look as before. */
  function isSale(o) { return o && (o.package === "sale_a" || o.package === "sale_b"); }
  function saleLabel(o) { return typeof o.package_label === "string" && o.package_label ? o.package_label : o.package === "sale_a" ? "Upgrade Sale, Package A" : "Upgrade Sale, Package B"; }
  function pkgChip(o, short) {
    if (!isSale(o)) return null;
    var c = h("span", "chip chip-info po-pkg", short ? (o.package === "sale_a" ? "Sale A" : "Sale B") : saleLabel(o));
    if (short) c.setAttribute("title", saleLabel(o));
    return c;
  }
  /* A January 2027 order carries its own contents (ClickUp z8uq9mywgt): 1 canister and a free shaker, never to be packed as 2 boxes. */
  function isCanister(o) { return !!o && o.package === "regular" && o.contents === "canister_shaker"; }
  function packageCard(d, o) {
    var rows = [], src = isSale(d) ? d : o, member = typeof d.sante_member_id === "string" && d.sante_member_id ? d.sante_member_id : typeof o.sante_member_id === "string" ? o.sante_member_id : "";
    if (isSale(src)) { rows.push(["Package", saleLabel(src)]); if (typeof src.item === "string" && src.item) rows.push(["Item", src.item]); }
    if (isCanister(src)) rows.push(["Item", src.item]);
    if (member) rows.push(["Santé member ID", member]);
    return rows.length ? add(card("Package"), facts(rows)) : null;
  }
  function amountLine(o) { var p = priceOf(o); return p === null ? "" : peso(p); }
  function ticket(o) {
    var t = h("div", "mc-ticket"), stub = h("div", "mc-stub"), body = h("div", "mc-body"), meta = h("div", "mc-meta"), acts = h("div", "mc-actions"), amt = amountLine(o), pay = h("span", "", isXen(o) ? payTitle(o) || "Credit / Debit Card / GCash / Maya" : "Bank or e-wallet transfer");
    add(stub, h("div", "mc-order", o.order_number), add(h("div"), pill()));
    if (amt) { add(pay, document.createTextNode(" · "), h("b", "", amt)); }
    add(meta, pay, h("span", "", "Placed " + placed(o.created_at)), pkgChip(o));
    add(body, h("div", "mc-cust", o.buyer_name), h("div", "mc-items", "[1x] Membership Pack"), meta);
    actions(o).forEach(function (b) { acts.appendChild(b); }); acts.appendChild(toggler(o));
    t.setAttribute("id", "pk-tk-" + o.id);
    add(t, stub, body, acts);
    if (S.open[o.id]) add(t, add(h("div", "mc-detail"), detailGrid(o)));
    return t;
  }
  function subline(o) {
    var k = keyOf(o), t = k === "shipped" ? [o.courier, day(o.shipped_on)] : k === "delivered" ? ["Delivered", day(o.delivered_on)] : null;
    return t ? h("div", "mc-sub", t.filter(Boolean).join(" · ")) : null;
  }
  function ib(cls, label, d, fn) {
    var b = h("button", "ol-ib " + cls); b.setAttribute("type", "button"); b.setAttribute("aria-label", label); b.setAttribute("data-tip", label);
    b.appendChild(icon(d)); b.addEventListener("click", function () { fn(b); }); return b;
  }
  function placedLong(iso) { var p = parts(iso); return p ? p.month.replace(/\.$/, "") + " " + p.day + ", " + p.year + " · " + p.hour + ":" + p.minute + " " + p.dayPeriod : ""; }
  function rowActions(o) {
    var k = keyOf(o), box = [], on = !!S.open[o.id];
    if (k === "rejected") box.push(btn("Approve", "no-btn-primary", function () { decide(o.id, "approve"); }));
    if (k === "ready") box.push(ib("truck", "Add shipment", ICON.truck, function (b) { shipDialog(o.id, "add", b); }));
    if (k === "shipped") box.push(ib("check", "Mark delivered", ICON.check, function (b) { var dd = S.details[o.id]; if (dd && dd.shipment) deliverDialog(o.id, b); else loadDetail(o.id).then(function () { deliverDialog(o.id, b); }); }));
    var d = ib("chev" + (on ? " is-open" : ""), on ? "Hide details" : "Show details", ICON.chev, function () { toggle(o.id); });
    d.setAttribute("aria-expanded", on ? "true" : "false"); box.push(d);
    return box;
  }
  function payCell(o) { var c = h("div", "c-pay ol-pay", payLabel(o)); if (payTitle(o)) c.setAttribute("title", payTitle(o)); return c; }
  function tableRow(o) {
    var w = h("div", "mc-rowwrap"), r = h("div", "ol-row"), first = h("div", "c-ord"), act = h("div", "c-act ol-act"), k = keyOf(o), amt = amountLine(o), st = h("div", "c-sta ol-st"), sl = subline(o);
    w.setAttribute("role", "row"); w.setAttribute("id", "pk-row-" + o.id);
    add(first, h("span", "ol-no mc-order", o.order_number), h("span", "ol-dt", placedLong(o.created_at)), pill());
    rowActions(o).forEach(function (b) { act.appendChild(b); });
    add(st, chipsOf(o), sl);
    add(r, first, h("div", "c-cus", o.buyer_name), payCell(o), add(h("div", "c-tot r num", amt), pkgChip(o, true)), st, act);
    add(w, r);
    if (S.open[o.id] && k !== "review") add(w, add(h("div", "mc-detail"), detailGrid(o)));
    return w;
  }
  /* ---- hero numbers: one read of the rows, this month in Manila time; Sales counts verified payments only ---- */
  function ymd(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return "";
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(d); } catch (e) { return ""; }
  }
  function stats() {
    var now = today(), ym = now.slice(0, 7), r = { sales: 0, orders: 0, delivered: 0, action: 0, label: now ? MONTHS_LONG[+now.slice(5, 7) - 1] + " " + now.slice(0, 4) : "" };
    S.rows.forEach(function (o) {
      var k = keyOf(o), mine = ymd(o.created_at).slice(0, 7) === ym;
      if (mine) { r.orders++; if (o.payment_status === "verified") { var p = priceOf(o); if (p !== null) r.sales += p; } }
      if (k === "delivered" && isoDate(o.delivered_on).slice(0, 7) === ym) r.delivered++;
      if (k === "review" || k === "rejected") r.action++;
    });
    return r;
  }
  function heroStat(cls, label, value, hint) { return add(h("div", "ol-stat " + cls), h("b", "", label), h("strong", "", value), h("small", "", hint)); }
  function hero(rows, ok) {
    var st = stats(), sec = h("section", "ol-hero"), l = h("div", "ol-hero-l"), av = h("div", "ol-av", "S"), box = h("div"), ss = h("div", "ol-stats");
    sec.setAttribute("aria-label", "Orders summary"); av.setAttribute("aria-hidden", "true");
    add(box, h("span", "ol-eyebrow", "Subscriber · Santé"), h("p", "ol-title", "Orders"), h("p", "ol-subtitle", "Track every order from approval to delivery · " + (ok ? rows.length : 0) + " under current filters"));
    add(l, av, box);
    add(ss, heroStat("sales", "Sales this month", ok ? peso(st.sales) : "—", st.label + " · verified payments"), heroStat("", "Orders", ok ? String(st.orders) : "—", "Placed this month"),
      heroStat("", "Delivered", ok ? String(st.delivered) : "—", "This month"), heroStat("", "Needs action", ok ? String(st.action) : "—", "Proofs to review"));
    return add(sec, l, ss);
  }
  function matches(o, q) {
    var n = String(q || "").trim().toLowerCase(); if (!n) return true;
    return [o.order_number, o.tracking_number, o.buyer_name].some(function (v) { return typeof v === "string" && v.toLowerCase().indexOf(n) >= 0; });
  }
  function shown() { return S.rows.filter(function (o) { return (!S.filter || keyOf(o) === S.filter) && matches(o, S.q); }); }
  function tools() {
    var box = h("div", "ol-tools"), wrap = h("div", "ol-search"), lab = h("label", "sr-only", "Search orders"), inp = D.el("input", { id: "po-q", type: "search", placeholder: "Search order #, tracking #, or customer name", autocomplete: "off" }), go = btn("Search", "no-btn-primary");
    lab.setAttribute("for", "po-q"); inp.value = S.draft;
    function run() { S.draft = inp.value; S.q = inp.value.trim(); render(); var n = byId("po-q"); if (n && n.focus) n.focus(); }
    inp.addEventListener("input", function () { S.draft = inp.value; if (!inp.value && S.q) run(); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
    go.addEventListener("click", run);
    return add(box, add(wrap, lab, attr(icon("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5"), { "class": "ol-si" }), inp), go);
  }
  function listView(root) {
    var c = counts(), rows = shown(), ok = S.listState === "ok", sub = byId("po-sub");
    var vw = byId("view-pack-orders"); if (vw) vw.classList.add("po-hero-on");
    sub.hidden = false;
    sub.textContent = "Track every order from approval to delivery · " + (ok ? rows.length : 0) + " under current filters";
    root.appendChild(hero(rows, ok));
    var pipe = h("div", "ol-tiles" + (shipOn() ? "" : " off"));
    stages().forEach(function (st) {
      var b = h("button", "ol-tile " + st[2] + (S.filter === st[0] ? " active" : ""));
      b.setAttribute("type", "button"); b.setAttribute("aria-pressed", S.filter === st[0] ? "true" : "false");
      add(b, h("span", "n", ok ? String(c[st[0]]) : "—"), h("span", "l", st[1]), h("span", "h", st[3]));
      b.addEventListener("click", function () { S.filter = S.filter === st[0] ? null : st[0]; render(); });
      pipe.appendChild(b);
    });
    root.appendChild(pipe);
    root.appendChild(tools());
    if (S.filter) {
      var cl = h("div", "ol-clear"), cb = h("button", "", "× Clear status filter — showing all " + c.all + " orders"); cb.setAttribute("type", "button");
      cb.addEventListener("click", function () { S.filter = null; render(); }); root.appendChild(add(cl, cb));
    }
    if (S.q) {
      var cl2 = h("div", "ol-clear"), cb2 = h("button", "", "× Clear search — showing all " + c.all + " orders"); cb2.setAttribute("type", "button");
      cb2.addEventListener("click", function () { S.q = ""; S.draft = ""; render(); }); root.appendChild(add(cl2, cb2));
    }
    if (S.listState === "loading") { root.appendChild(skel(3, 4)); return; }
    if (S.listState === "error") { root.appendChild(errBox("We could not load your orders", S.listMsg || "Check your connection, then try again.", load)); return; }
    var queue = ok ? S.rows.filter(function (o) { return keyOf(o) === "review" && matches(o, S.q); }) : [];
    if (queue.length) {
      root.appendChild(add(h("div", "mc-queue-head"), h("span", "mc-queue-title", "Payment review queue"), h("span", "mc-queue-sub", "newest proof first")));
      queue.forEach(function (o) { root.appendChild(ticket(o)); });
    }
    if (!rows.length) {
      var e = h("section", "dash-card ph-card po-empty"), t = h("span", "icon-tile"); e.setAttribute("aria-labelledby", "po-empty-h"); t.setAttribute("aria-hidden", "true"); t.appendChild(icon(ICON.receipt));
      var hh = h("h2", "", S.listState === "empty" ? "No orders yet" : S.q ? "No orders match this search" : "No orders match this filter"); hh.setAttribute("id", "po-empty-h");
      root.appendChild(add(e, t, hh, h("p", "", S.listState === "empty" ? "Orders show here when someone buys the Membership Pack from your store." : "Clear the status filter or the search to see every order.")));
      return;
    }
    var tb = h("div", "ol-table"), th = h("div", "ol-th"), body = h("div", "ol-rows");
    tb.setAttribute("role", "table"); tb.setAttribute("aria-label", "Orders"); th.setAttribute("role", "row");
    [["Order #", ""], ["Customer", ""], ["Payment", ""], ["Total", "r"], ["Status", ""], ["Action", "r"]].forEach(function (x) { th.appendChild(h("span", x[1], x[0])); });
    rows.forEach(function (o) { body.appendChild(tableRow(o)); });
    add(tb, th, body); root.appendChild(tb);
  }
  function placeholder(root) {
    var sub = byId("po-sub"), vw = byId("view-pack-orders"); if (vw) vw.classList.remove("po-hero-on"); sub.hidden = true; sub.textContent = "";
    var name = S.tab === "overview" ? "Overview" : "Product Orders", s = h("section", "dash-card ph-card po-empty"), t = h("span", "icon-tile"), hh = h("h2", "", name), p = h("p"), chip = h("span", "chip chip-warn", "Placeholder");
    s.setAttribute("aria-labelledby", "po-ph-h"); hh.setAttribute("id", "po-ph-h"); t.setAttribute("aria-hidden", "true"); t.appendChild(icon(ICON.receipt));
    root.appendChild(add(s, t, hh, add(p, chip), h("p", "", "This tab is a placeholder. Its content has not been designed yet.")));
  }
  function render() {
    var root = byId("po-body"); if (!root) return;
    clear(root); root.removeAttribute("aria-busy");
    var pv = byId("view-pack-orders"), regOn = S.tab === "registrations" && !!REG();
    if (pv && regOn) { pv.hidden = true; regShown = true; } /* the Registrations tab has its own panel (#reg-root) */
    else if (pv && regShown) { pv.hidden = false; regShown = false; } /* only undo what this tab did: the sign-in flow hides the panel too */
    if (regOn) { if (S.site) REG().open(S.site); }
    else { if (REG()) REG().close(); if (S.tab !== "pack") placeholder(root); else listView(root); }
    Array.prototype.forEach.call(byId("orders-tabs").querySelectorAll("a"), function (a) {
      if (a.getAttribute("data-tab") === S.tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }
  var wired = false;
  function tabsInit() {
    if (wired) return; wired = true;
    Array.prototype.forEach.call(byId("orders-tabs").querySelectorAll("a"), function (a) {
      a.addEventListener("click", function (e) { e.preventDefault(); S.tab = a.getAttribute("data-tab"); S.filter = null; S.q = ""; S.draft = ""; S.open = {}; render(); });
    });
  }

  /* ---- the reject dialog: reason, then a confirm step (the one task-required addition to TWCinc's flow) ---- */
  function rejectDialog(id, opener) {
    var o = find(id); if (!o) return;
    if (closeDlg) closeDlg(false);
    var slot = byId("po-dlg-slot"), overlay = h("div", "po-overlay"), dlg = h("div", "po-dialog"), st = { step: 1, reason: "", text: "", err: "", stale: false, fail: "" };
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "po-dh");
    function close(returnFocus) {
      if (closeDlg !== close) return;
      closeDlg = null; document.removeEventListener("keydown", onKey); clear(slot); S.dlg = null; document.body.style.overflow = "";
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
    function paint(focusSel) {
      clear(dlg);
      var title = h("h2", "", "Reject order " + o.order_number); title.setAttribute("id", "po-dh"); add(title, add(h("span", "mc-mpp"), pill())); dlg.appendChild(add(h("div", "po-dhead"), xBtn(function () { close(true); }), title));
      if (st.step === 1) {
        var fs = h("fieldset", "po-reasons"); fs.appendChild(h("legend", "", "Reason for rejection"));
        if (st.err === "reason") fs.setAttribute("aria-describedby", "po-reason-err");
        REASONS.forEach(function (r) {
          var lab = h("label"), inp = D.el("input", { type: "radio", name: "po-reason", value: r[0] });
          inp.checked = st.reason === r[0];
          if (st.err === "reason") { inp.setAttribute("aria-invalid", "true"); inp.setAttribute("aria-describedby", "po-reason-err"); }
          inp.addEventListener("change", function () { st.reason = r[0]; st.err = ""; paint("radio"); });
          add(lab, inp, h("span", "", reasonLabel(r[0], o))); fs.appendChild(lab);
        });
        dlg.appendChild(fs);
        if (st.reason === "other") {
          var w = h("div", "po-other"), lab2 = h("label", "", "Explanation (required for Other)"), ta = D.el("textarea", { id: "po-other", maxlength: "500", rows: "3", "class": st.err === "text" ? "is-bad" : "" }), cnt = h("div", "po-count", st.text.length + " of 500");
          lab2.setAttribute("for", "po-other"); ta.value = st.text;
          if (st.err === "text") { ta.setAttribute("aria-invalid", "true"); ta.setAttribute("aria-describedby", "po-other-err"); }
          ta.addEventListener("input", function () { st.text = ta.value; cnt.textContent = st.text.length + " of 500"; });
          add(w, lab2, ta, cnt); dlg.appendChild(w);
        }
        if (st.err === "text") { var e1 = h("p", "po-error", "Explain the reason."); e1.setAttribute("id", "po-other-err"); e1.setAttribute("role", "alert"); dlg.appendChild(e1); }
        if (st.err === "reason") { var e2 = h("p", "po-error", "Choose a reason."); e2.setAttribute("id", "po-reason-err"); e2.setAttribute("role", "alert"); dlg.appendChild(e2); }
        add(dlg, add(h("div", "po-actions"), btn("Continue", "no-btn-primary", function () {
          if (!st.reason) st.err = "reason"; else if (st.reason === "other" && !st.text.trim()) st.err = "text"; else { st.err = ""; st.step = 2; }
          paint(st.step === 2 ? "back" : st.err === "text" ? "text" : "radio");
        })));
      } else {
        var rows = [["Order", o.order_number], ["Customer", o.buyer_name], ["Reason", reasonLabel(st.reason, o)]];
        if (st.reason === "other") rows.push(["Explanation", st.text.trim()]);
        var p = h("p", "", "The buyer is told their payment for order " + o.order_number + " needs attention. They see your reason when they sign in and can send a new proof.");
        p.style.marginTop = "14px"; add(dlg, facts(rows), p);
        if (st.stale) { var e3 = h("p", "po-error", STALE); e3.setAttribute("role", "alert"); dlg.appendChild(e3); }
        if (st.fail) { var e4 = h("p", "po-error", st.fail); e4.setAttribute("role", "alert"); dlg.appendChild(e4); }
        var go = btn("Confirm Reject", "no-btn-ghost po-btn-danger", function () {
          var body = { reason_code: st.reason }; if (st.reason === "other") body.other_text = st.text.trim();
          st.fail = ""; go.setAttribute("aria-busy", "true");
          var run = decide(id, "reject", body, function () { st.stale = true; }, null, function (m) { st.fail = m; });
          /* Repaint on a failure too: the new Confirm button is not busy, and the error shows inside the dialog. */
          Promise.resolve(run).then(function () { if (closeDlg === close && (st.stale || st.fail)) paint(st.fail ? "confirm" : "back"); });
        });
        add(dlg, add(h("div", "po-actions"), go));
      }
      var f = focusSel === "back" ? dlg.querySelector("button")
        : focusSel === "confirm" ? Array.prototype.slice.call(dlg.querySelectorAll("button")).pop()
        : focusSel === "text" ? dlg.querySelector("textarea") : (dlg.querySelector("input") || dlg.querySelector("button"));
      if (f && f.focus) f.focus();
    }
    closeDlg = close; S.dlg = true;
    add(slot, add(overlay, dlg)); document.addEventListener("keydown", onKey); document.body.style.overflow = "hidden";
    paint("radio");
  }

  /* ---- the shipment dialogs (ClickUp z8uq9mek5x): a form, then a confirm step, as the Reject dialog has ---- */
  function shell(opener) {
    if (closeDlg) closeDlg(false);
    var slot = byId("po-dlg-slot"), overlay = h("div", "po-overlay"), dlg = h("div", "po-dialog");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "po-dh");
    function close(returnFocus) {
      if (closeDlg !== close) return;
      closeDlg = null; document.removeEventListener("keydown", onKey); clear(slot); S.dlg = null; document.body.style.overflow = "";
      if (returnFocus && opener && opener.focus) opener.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      if (e.key !== "Tab") return;
      var items = Array.prototype.filter.call(dlg.querySelectorAll("input, select, textarea, button"), function (n) { return !n.disabled; });
      var first = items[0], last = items[items.length - 1], now = document.activeElement;
      if (e.shiftKey && (now === first || items.indexOf(now) < 0)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (now === last || items.indexOf(now) < 0)) { e.preventDefault(); first.focus(); }
    }
    closeDlg = close; S.dlg = true;
    add(slot, add(overlay, dlg)); document.addEventListener("keydown", onKey); document.body.style.overflow = "hidden";
    return { dlg: dlg, close: close, title: function (text) { clear(dlg); var t = h("h2", "", text); t.setAttribute("id", "po-dh"); add(t, add(h("span", "mc-mpp"), pill())); dlg.appendChild(add(h("div", "po-dhead"), xBtn(function () { close(true); }), t)); } };
  }
  function field(label, node, id, err) {
    var w = h("div", "po-field"), l = h("label", "", label); l.setAttribute("for", id); node.setAttribute("id", id);
    var e = null;
    if (err) { e = h("p", "po-error", err); e.setAttribute("id", id + "-err"); e.setAttribute("role", "alert"); node.classList.add("is-bad"); node.setAttribute("aria-invalid", "true"); node.setAttribute("aria-describedby", id + "-err"); }
    add(w, l, node);
    if (e) {
      w.appendChild(e);
      /* The message clears with the fix: the field drops its flag and its link to the message. */
      var fixed = function () { if (!e) return; if (e.parentNode) e.parentNode.removeChild(e); e = null; node.classList.remove("is-bad"); node.removeAttribute("aria-invalid"); node.removeAttribute("aria-describedby"); };
      node.addEventListener("input", fixed); node.addEventListener("change", fixed);
    }
    return w;
  }
  function shipDialog(id, mode, opener) {
    var o = find(id), d = S.details[id]; if (!o) return;
    var sh = mode === "edit" && d && d.shipment ? d.shipment : null;
    var st = { step: 1, courier: sh ? sh.courier : "", other: sh ? sh.courier_other_name || "" : "", tracking: sh ? sh.tracking_number : "", date: sh ? isoDate(sh.shipped_on) : today(), errs: {}, stale: false };
    var sx = shell(opener);
    function validate() {
      var e = {};
      if (!st.courier) e.courier = "Choose the courier.";
      if (st.courier === "other" && !st.other.trim()) e.other = "Enter the courier name.";
      if (!st.tracking.trim()) e.tracking = "Enter the tracking number.";
      if (!st.date || (today() && st.date > today())) e.date = "Enter a shipped date that is not in the future.";
      return e;
    }
    function paint() {
      var dlg = sx.dlg; sx.title((mode === "edit" ? "Edit shipment for order " : "Add shipment for order ") + o.order_number);
      if (st.step === 1) {
        var sel = D.el("select", {});
        add(sel, D.el("option", { value: "" }, "Choose the courier"));
        COURIERS.forEach(function (c) { var op = D.el("option", { value: c[0] }, c[1]); if (st.courier === c[0]) op.setAttribute("selected", "selected"); sel.appendChild(op); });
        sel.value = st.courier; sel.addEventListener("change", function () { st.courier = sel.value; st.errs = {}; paint(); });
        add(dlg, field("Courier", sel, "po-courier", st.errs.courier));
        if (st.courier === "other") {
          var oi = D.el("input", { type: "text", maxlength: "60" }); oi.value = st.other; oi.addEventListener("input", function () { st.other = oi.value; });
          add(dlg, field("Courier name", oi, "po-courier-other", st.errs.other));
        }
        var ti = D.el("input", { type: "text", maxlength: "64", autocomplete: "off" }); ti.value = st.tracking; ti.addEventListener("input", function () { st.tracking = ti.value; });
        add(dlg, field("Tracking number", ti, "po-tracking", st.errs.tracking));
        var di = D.el("input", { type: "date" }); if (today()) di.setAttribute("max", today()); di.value = st.date; di.addEventListener("input", function () { st.date = di.value; });
        add(dlg, field("Shipped date", di, "po-shipped", st.errs.date));
        if (st.errs.form) { var ef = h("p", "po-error", st.errs.form); ef.setAttribute("role", "alert"); dlg.appendChild(ef); }
        add(dlg, add(h("div", "po-actions"), btn("Continue", "no-btn-primary", function () {
          st.errs = validate(); if (!Object.keys(st.errs).length) st.step = 2; paint();
        })));
      } else {
        var rows = [["Order", o.order_number], ["Courier", courierLabel(st.courier, st.other.trim())], ["Tracking number", st.tracking.trim()], ["Shipped on", dayLong(st.date)]];
        add(dlg, facts(rows), h("p", "po-note-line", mode === "edit" ? "The buyer is not emailed about a correction." : "The buyer is emailed that order " + o.order_number + " has shipped, with the courier and tracking number."));
        if (st.stale) { var e3 = h("p", "po-error", STALE); e3.setAttribute("role", "alert"); dlg.appendChild(e3); }
        var go = btn(mode === "edit" ? "Save changes" : "Confirm shipment", "no-btn-primary", function () {
          var body = { courier: st.courier, tracking_number: st.tracking.trim(), shipped_on: st.date };
          if (st.courier === "other") body.courier_other_name = st.other.trim();
          go.setAttribute("aria-busy", "true");
          var run = decide(id, mode === "edit" ? "shipment/correct" : "shipment", body, function () { st.stale = true; }, function (r) {
            var f = (r.data && r.data.fields) || {}; st.errs = { courier: f.courier, other: f.courier_other_name, tracking: f.tracking_number, date: f.shipped_on, form: msg(r, "Check the highlighted fields.") };
            st.step = 1;
          });
          Promise.resolve(run).then(function () { if (closeDlg === sx.close && (st.stale || st.step === 1)) paint(); });
        });
        add(dlg, add(h("div", "po-actions"), go));
      }
      /* After a failed Continue, focus the first field with an error; otherwise the first field. */
      var f = (st.step === 1 && dlg.querySelector("[aria-invalid]")) || dlg.querySelector("select") || dlg.querySelector("button"); if (f && f.focus) f.focus();
    }
    paint();
  }
  function deliverDialog(id, opener) {
    var o = find(id), d = S.details[id]; if (!o || !d || !d.shipment) return;
    var sh = d.shipment, st = { step: 1, date: today(), err: "", stale: false }, dl = shell(opener);
    function paint() {
      var dlg = dl.dlg; dl.title("Mark order " + o.order_number + " delivered");
      var rows = [["Order", o.order_number], ["Courier", sh.courier_label || courierLabel(sh.courier, sh.courier_other_name)], ["Shipped on", dayLong(sh.shipped_on)]];
      if (st.step === 1) {
        add(dlg, facts(rows));
        var di = D.el("input", { type: "date" }); if (today()) di.setAttribute("max", today()); di.setAttribute("min", isoDate(sh.shipped_on)); di.value = st.date; di.addEventListener("input", function () { st.date = di.value; });
        var w = field("Delivered date", di, "po-delivered", st.err); w.style.marginTop = "14px"; dlg.appendChild(w);
        add(dlg, add(h("div", "po-actions"), btn("Continue", "no-btn-primary", function () {
          var min = isoDate(sh.shipped_on);
          st.err = !st.date || st.date < min || (today() && st.date > today()) ? "Enter a delivery date on or after the shipped date and not in the future." : "";
          if (!st.err) st.step = 2; paint();
        })));
      } else {
        rows.push(["Delivered on", dayLong(st.date)]);
        add(dlg, facts(rows), h("p", "po-note-line", "This is final. You cannot change the delivery date afterwards. The buyer is emailed that order " + o.order_number + " was delivered."));
        if (st.stale) { var e3 = h("p", "po-error", STALE); e3.setAttribute("role", "alert"); dlg.appendChild(e3); }
        var go = btn("Confirm delivered", "no-btn-primary", function () {
          go.setAttribute("aria-busy", "true");
          var run = decide(id, "delivery", { delivered_on: st.date }, function () { st.stale = true; }, function (r) { st.err = (r.data && r.data.fields && r.data.fields.delivered_on) || msg(r, "Check the delivered date."); st.step = 1; });
          Promise.resolve(run).then(function () { if (closeDlg === dl.close && (st.stale || st.step === 1)) paint(); });
        });
        add(dlg, add(h("div", "po-actions"), go));
      }
      var f = dlg.querySelector("input") || dlg.querySelector("button"); if (f && f.focus) f.focus();
    }
    paint();
  }

  window.NOPackOrders = { show: show, hide: hide };
})();
