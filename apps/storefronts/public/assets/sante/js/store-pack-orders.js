/* Ported to the Santé Dashboard (ClickUp z8uq9mptz0, S1 of the sales menus) from apps/dash/public/assets/js/pack-orders.js: the store owner's Orders. The calls keep the dash's own paths
   ("/sites/<id>/..."); window.NOOwner (owner-dash.js) drops the site part and the proxy /dashboard/store/api/ passes them on. Same rules as the dash file below. */
/* ONE-ORDERS-LIST (ClickUp z8uq9mqquh, Coach Ed 2026-12-08): the Affiliate Shop's product orders (store-shop-orders.js, a data and dialogs module without a section of its own) are rows of this one table, merged by date with the
   package orders and counted by the same hero, status cards and search. A shop row is the API's row with _shop = true; its Item column is the product names (the list row's lines), its status
   card is the mapping at the top of store-shop-orders.js, and its buttons (confirm payment, cancel, ship, deliver, edit shipment, return) are in the opened row (the first Action icon is the next step).
   ORDERS-PAGE-REWORK (ClickUp z8uq9mq7zw): one list of orders, no tabs. Columns: Order # | Member | Membership package | Payment | Total | Status | Action.
   Show details (the down arrow) holds the order's details, the payment proof, the Registration card (the detail's "registration" block, drawn by store-registrations.js)
   and the buyer's contact with its Update action (ORDERS-LOCAL-FEEDBACK-5). The status cards filter the table; there is no payment review queue. This page is the
   store owner's. ORDERS-LOCAL-FEEDBACK-5 (ClickUp z8uq9m92fv): Action is exactly two slots, centred: slot 1 is the order's current-stage icon (Review payment, Needs attention, Book to courier, Mark delivered; an empty placeholder when there is none) and slot 2 the Show details arrow. Review payment opens a pop-up with the payment details and Approve / Reject…; Needs attention opens a pop-up with what is missing (the Registration card and / or the buyer's contact for the missing address). The table shows 10 orders a page.
   Orders > Package Order (ClickUp z8uq9me9qw, PK10; design z8uq9me7x9 revision 4): the Subscriber reviews the bank-transfer
   proofs of Membership Package orders. Reads GET /sites/ and GET /sites/{id}/pack/orders/ (one read of everything, the three
   pipeline tiles filter it here), GET .../{order}/ for the detail, GET .../{order}/proofs/{proof}/ as a blob (the file
   never has a URL in the page), POST .../approve/ and .../reject/ with the order's state_version. Every status, name and
   amount comes from the API; API strings reach the page through textContent or D.el only. No per-order billing figure.
   Shipment (ClickUp z8uq9mek5x, PK-SHIP): when the API says shipping_enabled, a verified order is Ready to ship, Shipped or Delivered
   (shipment_status); the Subscriber adds, corrects and marks delivered through POST .../shipment/, .../shipment/correct/ and
   .../delivery/. The dash never decides the rules: every button comes from shipping_enabled and shipment_status. */
(function () {
  var D = window.NOOwner;
  var STAGES3 = [["review", "Under review", "t-review", "Action needed"], ["needs_attention", "Needs attention", "t-attn", "Registration or address"], ["verified", "Verified", "t-done", "Payment approved"], ["rejected_rts", "Rejected / RTS", "t-attn", "Rejected, cancelled or returned"]];
  var STAGES5 = [["review", "Under review", "t-review", "Action needed"], ["needs_attention", "Needs attention", "t-attn", "Registration or address"], ["ready", "Ready to ship", "t-ready", "Add the tracking number"], ["shipped", "Shipped", "t-ship", "In transit"], ["delivered", "Delivered", "t-done", "Final"], ["rejected_rts", "Rejected / RTS", "t-attn", "Rejected, cancelled or returned"]];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var COURIERS = [["lbc", "LBC"], ["jnt", "J&T Express"], ["flash", "Flash Express"], ["ninjavan", "Ninja Van"], ["2go", "2GO"], ["grab", "Grab"], ["lalamove", "Lalamove"], ["other", "Other"]];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var STATUS_KEY = { pending_review: "review", rejected: "rejected", verified: "verified" };
  var REASONS = [["amount_mismatch", null], ["payment_not_found", "Payment not found in the receiving account."], ["proof_unreadable", "Proof is unreadable or incomplete."],
    ["reference_mismatch", "Reference number is missing or does not match."], ["wrong_account", "Payment was sent to the wrong account."], ["other", "Other, with a mandatory written explanation."]];
  var STALE = "This order changed. Reload it and try again.";
  var S, token = 0, urls = {}, closeDlg = null, PP = null;
  function SH() { return window.NOShopOrders || null; } /* store-shop-orders.js: the Affiliate Shop's product orders, merged into this table */
  function REG() { return window.NORegistrations || null; } /* registrations.js: the Registration card of the order detail (ORDERS-PAGE-REWORK, ClickUp z8uq9mq7zw) */

  function AC() { return window.NOCards || null; } /* store-activation-cards.js (ClickUp z8uq9n2utk) */
  function fresh() { return { site: null, scrollReg: "", filter: null, q: "", draft: "", rows: [], listState: "loading", listMsg: "", open: {}, details: {}, proofSel: {}, proofErr: {}, addr: {}, contact: {}, price: {}, dlg: null, modal: null, page: 1, busy: false }; }
  S = fresh();

  function an(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); } /* a Santé username is a-z and 0-9 only */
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
  var PAGE = 10;
  var ICON = { pay: "M3 6h18v12H3zM3 10h18M7 15h4", attn: "M12 3l10 18H2zM12 10v5M12 18h.01", deliver: "M3 11l9-8 9 8M5 10v10h14V10M9 15l2 2 4-4", truck: "M2 6h11v10H2zM13 9h4l3 3v4h-7M7 16a2 2 0 1 0 .01 0M17 16a2 2 0 1 0 .01 0", check: "M12 3a9 9 0 1 0 .01 0M8 12.5l3 3 5-6", chev: "M6 9l6 6 6-6", doc: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6", receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 9l2 2 4-4", undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3", leaf: "M5 19c0-8 5-13.5 14-14-.5 9-6 14-14 14zM5 19 13 11" };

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
    if (k === "verified" && o.shipping_enabled === true) return o.shipment_status === "returned" ? "returned" : o.shipment_status === "shipped" ? "shipped" : o.shipment_status === "delivered" ? "delivered" : "ready";
    return k;
  }
  /* every order of the table: the package orders and the shop's, newest first */
  function shopRows() { return SH() ? SH().rows() : []; }
  function all() {
    var sr = shopRows(); if (!sr.length) return S.rows;
    return S.rows.concat(sr).sort(function (a, b) { return Date.parse(b.created_at) - Date.parse(a.created_at) || 0; });
  }
  function shipOn() { return shopRows().length > 0 || S.rows.some(function (r) { return r.shipping_enabled === true; }); }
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
    /* ClickUp z8uq9m92fv: a row that shows gold reason pills (For user registration, address...) drops the green "Verified" pill; the reasons say what is left. */
    if ((k === "verified" || (k === "ready" && o.can_book === false)) && reasonsOf(o).length) return null;
    return k === "review" ? h("span", "chip chip-warn", "Under review") : k === "rejected" ? h("span", "chip chip-danger", "Rejected") : k === "returned" ? h("span", "chip chip-danger", "Returned") : k === "verified" ? h("span", "chip chip-ok", "Verified")
      : k === "ready" ? (o.can_book === false ? h("span", "chip chip-ok", "Verified") : h("span", "chip chip-info", "Ready to ship")) : k === "shipped" ? h("span", "chip chip-teal", "Shipped") : k === "delivered" ? h("span", "chip chip-ok", "Delivered") : null;
  }

  /* Needs attention reasons: the API's attention_reasons, [{code, label}], in its order; [] (or none) = the order is not Needs attention. */
  function reasonsOf(o) { return Array.isArray(o.attention_reasons) ? o.attention_reasons.filter(function (r) { return r && r.label; }) : []; }
  function reasonLabel(o, code, fallback) { var r = reasonsOf(o).filter(function (x) { return x.code === code; })[0]; return r ? r.label : fallback; }
  function reasonChips(o) {
    var rs = reasonsOf(o); if (!rs.length) return null;
    var w = h("div", "po-reasons"); rs.forEach(function (r) { var c = h("span", "chip chip-warn po-reason", r.label); c.setAttribute("data-reason", r.code); w.appendChild(c); });
    return w;
  }

  /* ---- load ---- */
  /* Payment problems (ClickUp z8uq9mqbda): Xendit payments that need the owner's decision, drawn by store-payment-problems.js. The notice shows above the list only while there are some;
     an accepted order joins the list through changed(). */
  function problems() {
    return window.NOPaymentProblems ? window.NOPaymentProblems.create({ D: D, shell: shell, site: function () { return S.site; }, redraw: function () { render(); }, isOpen: function (c) { return closeDlg === c; },
      changed: function () { return reloadList(token, true); } }) : null;
  }
  function show() { token++; S = fresh(); jntBad = []; wanted = null; PP = problems(); revokeAll(); if (SH()) SH().reset(function () { render(); }, function () { return reloadList(token, true); }); load(); }
  function hide() { token++; if (closeDlg) closeDlg(false); revokeAll(); if (SH()) SH().hide(); if (REG()) REG().reset(); }
  function revokeAll() { Object.keys(urls).forEach(function (k) { try { URL.revokeObjectURL(urls[k]); } catch (e) { /* ignore */ } }); urls = {}; }
  function load() {
    var mine = ++token; S.listState = "loading"; render();
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== token || res.status === 401) return;
      if (!res.ok) { S.listState = "error"; render(); return; }
      var sites = D.sitesOf(res);
      if (!sites.length) { S.rows = []; S.listState = "empty"; render(); return; }
      S.site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      reloadList(mine, false);
      if (PP) PP.load();
      if (AC()) AC().available().then(function (on) { if (mine === token && on) { S.cardsOn = true; render(); } }); /* the Activation cards button shows only when the store has them */
    });
  }
  function reloadList(mine, quiet) {
    var sh = SH() ? SH().reload(S.site) : Promise.resolve({ ok: true });
    return Promise.all([D.call("GET", base() + "?filter=all", null, true), sh]).then(function (a) {
      var r = a[0], shop = a[1];
      if (mine !== token || r.status === 401 || (shop && shop.stale)) return;
      if (r.status === 404) S.rows = []; /* not a Santé site, or the package is off: no package orders (the shop's rows may still be there) */
      else if (!r.ok) { if (!quiet) { S.listState = "error"; S.listMsg = r.status === 403 ? msg(r, "") : ""; render(); } return; } /* 403 billing_only: the API's own sentence */
      else S.rows = Array.isArray(r.data.orders) ? r.data.orders : [];
      if (shop && !shop.ok && !quiet) D.toast("Product orders did not load", shop.message || "Reload the page to try again.", "error");
      S.listState = all().length ? "ok" : "empty"; render();
      checkJnt(); /* J&T area check (z8uq9mrxxn): flag unrecognised addresses as the page opens and after every reload (status change, upload, address fix), not only on download */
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
  var wanted = null, filterRead = false;
  function deepLink() {
    /* The Overview's Needs action cards (ClickUp z8uq9muqqw) link here with ?filter=review|ready|needs_attention: the card is selected once, after the first load. */
    if (!filterRead) { filterRead = true; var fm = /[?&]filter=(review|ready|needs_attention)(?:&|$)/.exec(location.search || ""); if (fm) { S.filter = fm[1]; resetPage(); render(); } }
    if (wanted === null) { var m = /[?&]order=([A-Za-z0-9_-]{1,64})(?:&|$)/.exec(location.search || ""); wanted = m ? m[1] : ""; }
    var id = wanted; wanted = "";
    if (!id || !find(id)) return;
    var at = shown().map(function (r) { return r._shop ? "" : r.id; }).indexOf(id); if (at >= 0) S.page = Math.floor(at / PAGE) + 1;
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
    if (SH()) SH().closeAll(); S.open = {}; S.open[id] = true; /* one open at a time */ delete S.proofErr[id];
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
    return fetch(D.url(base()) + encodeURIComponent(id) + "/proofs/" + encodeURIComponent(sub.id) + "/", { credentials: "same-origin" }).then(function (r) {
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

  /* ---- Add shipping details (ORDERS rework, ClickUp z8uq9mq7zw): the owner enters the address the buyer has not given, the same fields and checks as the buyer's onboarding address step. ---- */
  function OA() { return window.NOOrderAddress || null; } /* order-address.js: the form fields, the Province / City / Barangay picker and the checks (the buyer form's) */
  function canAddAddress(o) { return o.payment_status === "verified" && o.missing_address === true && o.shipment_status !== "shipped" && o.shipment_status !== "delivered" && o.shipment_status !== "returned"; }
  function addrState(id) { return S.addr[id] || (S.addr[id] = { open: false, v: {}, errs: {}, form: "", busy: false }); }
  function addrOpenBtn(o, where) { var b = btn("Add shipping details", "no-btn-primary", function (x) { addrDialog(o.id, x); }); b.setAttribute("id", "ad-open-" + where + "-" + o.id); return b; }
  function addrBlock(o, where) { return add(h("div", "po-addr"), add(h("div", "po-actions"), addrOpenBtn(o, where))); }
  /* Add shipping details opens its own pop-up (X top right, one Continue); on success it closes, toasts and the order reloads. */
  function addrDialog(id, opener) {
    var o = find(id); if (!o || !OA()) return;
    delete S.addr[id]; var st = addrState(id), sx = shell(opener);
    OA().prefill(st.v, (S.details[id] || o).address_prefill); /* the buyer's name and mobile and any address on the account, for the owner to check (z8uq9mt5z9) */
    function paint() {
      var dlg = sx.dlg; sx.title("Add shipping details, order " + o.order_number);
      add(dlg, h("p", "po-note-line", "Enter the delivery address the member gave you. The order stays as it is until you add the shipment."));
      var F = OA().build({ v: st.v, errs: st.errs, idFor: function (k) { return "ad-dlg-" + k + "-" + o.id; } });
      dlg.appendChild(F.node);
      var go = btn("Continue", "no-btn-primary", function () {
        var e = F.check(); st.errs = e;
        if (Object.keys(e).length) { paint(); F.focusBad(e); return; }
        if (!F.pickerOk()) return; /* the picker shows its own error or the ZIP pop-up */
        go.setAttribute("aria-busy", "true");
        Promise.resolve(decide(o.id, "address", F.body(), null, function (r) {
          var f = (r.data && r.data.fields) || {}, m = {}; OA().FIELDS.forEach(function (k) { var t = f[k] || (k === "zip" ? f.postal_code : ""); if (typeof t === "string" && t) m[k] = t; });
          st.errs = m; if (!Object.keys(m).length) D.toast("That did not work", msg(r, "Check the highlighted fields."), "error"); st.focus = true;
        }, null)).then(function () { if (closeDlg === sx.close) { paint(); if (st.focus) { st.focus = false; F.focusBad(st.errs); } } });
      });
      add(dlg, add(h("div", "po-actions"), go));
    }
    paint(); var f0 = sx.dlg.querySelector("input, select, button.no-btn"); if (f0 && f0.focus) f0.focus();
  }


  /* ---- Fill in registration (OWNER-REG-ENTRY, ClickUp z8uq9mtbpw): the owner types the Santé registration details a member sent them directly. The same fields and labels as the member's
     form (date of birth, preferred and secondary username, and the delivery address only while the API asks for it); the owner records no Membership Agreement consent (the member accepts it in Account settings, ClickUp z8uq9mtbr3). ---- */
  var REG_ENTRY_PATH = "registration-entry/";
  var DOB_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function regEntryOf(d) { var e = d && d.registration_entry; return e && typeof e === "object" ? e : null; }
  function regEntryBtn(id) { var b = btn("Fill in registration", "no-btn-primary", function (x) { regEntryDialog(id, x); }); b.setAttribute("id", "re-open-" + id); return b; }
  function dobParts(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(typeof s === "string" ? s : ""); return m ? { y: String(+m[1]), m: String(+m[2]), d: String(+m[3]) } : { y: "", m: "", d: "" }; }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function realDate(y, m, d) { var dt = new Date(Date.UTC(y, m - 1, d)); return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d; }
  function errText(r, key) { var f = (r && r.data && (r.data.fields || r.data.errors)) || {}, t = f[key]; return Array.isArray(t) ? t.join(" ") : typeof t === "string" ? t : ""; }
  function regEntryDialog(id, opener) {
    var o = find(id), re = regEntryOf(S.details[id]); if (!o || !re) return;
    var sx = shell(opener), pre = re.prefill || {}, dob = dobParts(pre.date_of_birth), needs = re.needs_address === true && !!OA(), F = null, ver = re.state_version;
    var st = { m: dob.m, d: dob.d, y: dob.y, u1: "", u2: "", addr: {}, errs: {}, note: "", busy: false };
    if (needs) OA().prefill(st.addr, pre.delivery_address);
    function selectOf(name, label, list, cur) {
      var sel = D.el("select", {}); sel.setAttribute("id", "re-dob-" + name); sel.setAttribute("aria-label", label + " of birth");
      add(sel, D.el("option", { value: "" }, label));
      list.forEach(function (it) { var op = D.el("option", { value: it[0] }, it[1]); if (cur === it[0]) op.setAttribute("selected", "selected"); sel.appendChild(op); });
      sel.value = cur; sel.addEventListener("change", function () { st[name === "month" ? "m" : name === "day" ? "d" : "y"] = sel.value; if (st.m && st.d && st.y) clearDob(); });
      return sel;
    }
    /* the date message goes as soon as Month, Day and Year are all picked, as the username messages go while typing */
    function clearDob() {
      delete st.errs.date_of_birth;
      var e = byId("re-dob-err"); if (e && e.parentNode) e.parentNode.removeChild(e);
      var r = byId("re-dob-row"); if (r) r.classList.remove("is-bad");
    }
    function text(key, label, hint) {
      var i = D.el("input", { type: "text", maxlength: "20", autocomplete: "off", autocapitalize: "none" }); i.value = st[key === "desired_username" ? "u1" : "u2"];
      i.addEventListener("input", function () { var v = i.value, n = v.toLowerCase().replace(/[^a-z0-9]/g, ""); if (v !== n) { var a = i.selectionStart, b = i.selectionEnd; i.value = n; try { i.setSelectionRange(v.slice(0, a).toLowerCase().replace(/[^a-z0-9]/g, "").length, v.slice(0, b).toLowerCase().replace(/[^a-z0-9]/g, "").length); } catch (e) { /* no caret */ } } st[key === "desired_username" ? "u1" : "u2"] = i.value; delete st.errs[key]; });
      var w = field(label, i, "re-" + key, st.errs[key]); if (!st.errs[key]) add(w, h("p", "po-sub", hint)); return w;
    }
    function paint() {
      var dlg = sx.dlg; sx.title("Fill in registration, order " + o.order_number);
      add(dlg, h("p", "po-note-line", "Enter the details this member sent you. They are saved as if the member had filled in the form."));
      if (st.note) { var nn = h("p", "po-error", st.note); nn.setAttribute("role", "alert"); nn.setAttribute("id", "re-note"); add(dlg, nn); }
      var dw = h("div", "po-field re-dob"), dl = h("label", "", "Date of birth"); dl.setAttribute("for", "re-dob-month"); add(dw, dl);
      var row = h("div", "re-dob-row"); row.setAttribute("id", "re-dob-row"); add(dw, row);
      var years = []; for (var y = new Date().getUTCFullYear() - 18, n = 0; n < 82; n++, y--) years.push([String(y), String(y)]);
      var days = []; for (var k = 1; k <= 31; k++) days.push([String(k), String(k)]);
      var sm = selectOf("month", "Month", DOB_MONTHS.map(function (t, i) { return [String(i + 1), t]; }), st.m), sd = selectOf("day", "Day", days, st.d), sy = selectOf("year", "Year", years, st.y);
      [sm, sd, sy].forEach(function (s2) { add(row, s2); });
      if (st.errs.date_of_birth) { var de = h("p", "po-error", st.errs.date_of_birth); de.setAttribute("id", "re-dob-err"); de.setAttribute("role", "alert"); add(dw, de); row.classList.add("is-bad"); }
      add(dlg, dw);
      D.combo(sm, "Month of birth"); D.combo(sd, "Day of birth"); D.combo(sy, "Year of birth"); /* the house dropdown, never the native select */
      add(dlg, text("desired_username", "Preferred Santé username", "8 to 20 lowercase letters or numbers."));
      add(dlg, text("alternate_username", "Secondary Santé Username", "Used if the first choice is taken."));
      F = null;
      if (needs) {
        add(dlg, h("p", "po-note-line", "Delivery details: who receives the Membership Pack and where."));
        if (st.errs.delivery_address) { var ae = h("p", "po-error", st.errs.delivery_address); ae.setAttribute("role", "alert"); add(dlg, ae); }
        F = OA().build({ v: st.addr, errs: st.errs, idFor: function (kk) { return "re-dlg-" + kk + "-" + o.id; } }); dlg.appendChild(F.node);
      }
      var go = btn("Save details", "no-btn-primary", function () { save(go); });
      add(dlg, add(h("div", "po-actions"), go));
    }
    function save(go) {
      if (st.busy) return;
      var e = {}, mm = +st.m, dd = +st.d, yy = +st.y;
      if (!st.m || !st.d || !st.y) e.date_of_birth = "Enter the date of birth."; else if (!realDate(yy, mm, dd)) e.date_of_birth = "Enter a real date of birth.";
      if (!st.u1.trim()) e.desired_username = "Enter the preferred username.";
      if (!st.u2.trim()) e.alternate_username = "Enter the secondary username.";
      if (F) { var ae2 = F.check(); Object.keys(ae2).forEach(function (kk) { e[kk] = ae2[kk]; }); }
      st.errs = e; st.note = "";
      if (Object.keys(e).length) { paint(); focusFirst(e); return; }
      if (F && !F.pickerOk()) return; /* the picker shows its own error or the ZIP pop-up */
      var body = { date_of_birth: yy + "-" + pad2(mm) + "-" + pad2(dd), desired_username: an(st.u1), alternate_username: an(st.u2), };
      if (typeof ver === "number") body.state_version = ver;
      if (F) { body.delivery_address = F.body(); delete body.delivery_address.zip; } /* the contract takes the seven keys of the member form; the server derives the ZIP */
      st.busy = true; go.setAttribute("aria-busy", "true");
      var mine = token;
      D.call("POST", base() + encodeURIComponent(id) + "/" + REG_ENTRY_PATH, body, true).then(function (r) {
        st.busy = false;
        if (mine !== token || r.status === 401) return;
        if (r.ok) { D.toast("Registration details saved"); S.details[id] = r.data; reloadList(token, true).then(function () { attnDialog(id, opener); }); return; } /* the Needs attention modal again, now with Start registration */
        var code = r.data && r.data.code;
        if (r.status === 422) {
          var m = {}; ["date_of_birth", "desired_username", "alternate_username", "delivery_address"].concat(OA() ? OA().FIELDS : []).forEach(function (kk) { var t = errText(r, kk) || (kk === "date_of_birth" ? errText(r, "dob") : "") || (kk === "zip" ? errText(r, "postal_code") : ""); if (t) m[kk] = t; });
          st.errs = m; if (!Object.keys(m).length) st.note = msg(r, "Check the highlighted fields.");
        } else if (r.status === 409) {
          var dt = r.data && (r.data.detail || r.data.message);
          st.note = code === "stale" ? "This registration changed. It was reloaded, try again." : (typeof dt === "string" && dt ? dt : "That cannot be done now. Reload the order and try again.");
          reloadList(token, true); loadDetail(id).then(function () { var ne = regEntryOf(S.details[id]); if (ne) ver = ne.state_version; });
        } else st.note = r.status === 429 ? "Too many tries. Wait a little and try again." : msg(r, "We could not save the details. Try again.");
        if (closeDlg === sx.close) { paint(); focusFirst(st.errs); }
      });
    }
    function focusFirst(e) {
      if (F && OA().FIELDS.some(function (kk) { return e[kk]; }) && !e.date_of_birth && !e.desired_username && !e.alternate_username) { F.focusBad(e); return; }
      var first = e.date_of_birth ? "re-dob-month" : e.desired_username ? "re-desired_username" : e.alternate_username ? "re-alternate_username" : "";
      var n = first ? byId(first) : null; if (n && n.focus) { var vis = n.parentNode && n.parentNode.querySelector ? n.parentNode.querySelector(".ib-combo-input") : null; (vis || n).focus(); }
    }
    paint();
  }


  /* ---- the buyer's contact, with its Update action (ORDERS-LOCAL-FEEDBACK-5, ClickUp z8uq9m92fv): Name, Mobile and the full Email; Update opens a small form (New email, New mobile, at least one) that helps a new member sign in. ---- */
  function OC() { return window.NOOrderContact || null; } /* order-contact.js: the form and its checks */
  /* The detail's member_contact ({name, email, mobile, email_state, mobile_state, has_signed_in}) is null when the order has no member; its mobile is the one on file now (contact_mobile is what was typed on the order and can go stale after an Update). */
  function memberContact(d) { return d && d.member_contact && typeof d.member_contact === "object" ? d.member_contact : null; }
  function hasMember(d) { return memberContact(d) !== null; }
  function pendingNote(dd, state) { if (state === "pending") add(dd, h("span", "po-unverified", " (not yet verified)")); }
  function contactFacts(o, d) {
    var mc = memberContact(d) || {}, dl = facts([["Name", mc.name || d.buyer_name || o.buyer_name], ["Mobile", mc.mobile || d.contact_mobile || d.mobile_masked || o.mobile_masked || ""], ["Email", mc.email || ""]]);
    var dds = dl.querySelectorAll ? dl.querySelectorAll("dd") : [];
    pendingNote(dds[1], mc.mobile ? mc.mobile_state : ""); pendingNote(dds[2], mc.email ? mc.email_state : "");
    return dl;
  }
  function contactState(id) { return S.contact[id] || (S.contact[id] = { open: false, v: {}, errs: {}, form: "", busy: false }); }
  function refreshDetail(id) {
    var mine = token;
    return D.call("GET", base() + encodeURIComponent(id) + "/", null, true).then(function (r) {
      if (mine !== token || r.status === 401 || !r.ok) return;
      S.details[id] = r.data; render();
    });
  }
  /* The buyer's contact can be updated until the order ships. The API says so: the detail's top-level contact_update_allowed and, when there is a member, member_contact.can_update
     (both must be true when sent). Only when neither field is there does "not shipped, delivered or returned" decide. */
  function canUpdateContact(o, d) {
    var mc = memberContact(d), flags = [d && d.contact_update_allowed, mc && mc.can_update].filter(function (x) { return typeof x === "boolean"; });
    if (flags.length) return flags.every(function (x) { return x; });
    var s = (o && o.shipment_status) || (d && d.shipment_status) || (d && d.shipment ? "shipped" : "");
    return s !== "shipped" && s !== "delivered" && s !== "returned";
  }
  function contactOpenBtn(o, where) {
    var ob = btn("Update", "no-btn-ghost", function (x) { contactDialog(o.id, x); });
    ob.setAttribute("id", "ct-open-" + where + "-" + o.id); ob.setAttribute("aria-label", "Update the member's email or mobile number"); return ob;
  }
  /* Sponsor and Source of the order (PACK-ORDER-SHOW-SPONSOR, ClickUp z8uq9n1fh5), worded as the registration card words them, so the store can tell the sponsor about a payment.
     An API that sends neither field gets no rows. */
  function sponsorFacts(d) {
    var rows = [], sp = d.sponsor, src = d.source && d.source.label;
    if (sp !== undefined) {
      var who = sp ? [sp.username, sp.name].filter(function (v) { return typeof v === "string" && v.trim(); }).join(" - ") : "";
      rows.push(["Sponsor", who || "No distributor on record"]);
      if (sp && sp.mobile) rows.push(["Sponsor mobile", sp.mobile]);
      if (sp && sp.email) rows.push(["Sponsor email", sp.email]);
    }
    if (typeof src === "string" && src) rows.push(["Source", src]);
    return rows.length ? facts(rows) : null;
  }
  function contactBlock(o, d, where, noBtn) {
    var wrap = h("div", "po-contact");
    add(wrap, contactFacts(o, d), sponsorFacts(d));
    if (noBtn || !hasMember(d) || !OC() || !canUpdateContact(o, d)) return wrap;
    return add(wrap, add(h("div", "po-actions"), contactOpenBtn(o, where)));
  }
  /* Update opens its own pop-up (X top right, one Continue); on success it closes, toasts and the order reloads. */
  function contactDialog(id, opener) {
    var o = find(id); if (!o || !OC()) return;
    delete S.contact[id]; var st = contactState(id), sx = shell(opener);
    function paint() {
      var dlg = sx.dlg; sx.title("Update contact, order " + o.order_number);
      add(dlg, h("p", "po-note-line", "Change the email address or the mobile number this member registered with. Leave a field empty to keep the current one."));
      var F = OC().build({ v: st.v, errs: st.errs, idFor: function (k) { return "ct-dlg-" + k + "-" + o.id; }, D: D });
      dlg.appendChild(F.node);
      var go = btn("Continue", "no-btn-primary", function () {
        if (st.busy) return;
        var e = F.check(); st.errs = e;
        if (Object.keys(e).length) { paint(); F.focusBad(e); return; }
        st.busy = true; go.setAttribute("aria-busy", "true");
        var mine = token;
        D.call("POST", base() + encodeURIComponent(o.id) + "/contact/", F.body(), true).then(function (r) {
          st.busy = false;
          if (mine !== token || r.status === 401) return;
          if (r.ok) { D.toast(r.data && typeof r.data.saved_message === "string" && r.data.saved_message ? r.data.saved_message : "Contact details saved"); delete S.contact[o.id]; sx.close(false); refreshDetail(o.id).then(function () { return reloadList(token, true); }); return; }
          var m = OC().fieldsOf(r); st.errs = m;
          if (!Object.keys(m).length) D.toast("That did not work", OC().limitText(r) || msg(r, r.status === 404 ? "This order or its member was not found." : r.status === 409 ? "The contact cannot be changed now. Reload the order and try again." : "We could not save the contact details. Try again."), "error");
          if (closeDlg === sx.close) { paint(); if (Object.keys(m).length) F.focusBad(m); }
        });
      });
      add(dlg, add(h("div", "po-actions"), go));
    }
    paint(); var f0 = sx.dlg.querySelector("input"); if (f0 && f0.focus) f0.focus();
  }

  /* ---- decisions ---- */
  var DONE = { approve: "Payment approved", reject: "Payment rejected", "shipment": "Shipment added", "shipment/correct": "Shipment updated", "delivery": "Marked as delivered", "return": "Marked returned to sender", address: "Shipping details added" };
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
        delete S.details[id]; delete S.proofErr[id]; if (kind === "address") delete S.addr[id];
        return reloadList(token, true).then(function () { if (S.open[id]) return loadDetail(id).then(function () { return loadProof(id); }); });
      }
      if (r.status === 409) { /* the API uses 409 for an old state_version ("stale") and for other conflicts (wrong_status, not_rejected, ...): only a stale one says "changed"; the rest show the server's own message. Either way reload so the row shows the real state. */
        if (r.data && r.data.code === "stale") { if (onStale) onStale(); else D.toast(STALE, "", "error"); }
        else if (onFail) onFail(msg(r, "That cannot be done now. Reload the order and try again."));
        else D.toast("That did not work", msg(r, "That cannot be done now. Reload the order and try again."), "error");
        return reloadList(token, true).then(function () { if (S.open[id]) return loadDetail(id); });
      }
      if (r.status === 422 && onInvalid) { onInvalid(r); return; }
      var fallback = "We could not save the decision. Please try again.";
      if (onFail) { onFail(msg(r, fallback)); return; } /* a dialog shows it inside itself */
      D.toast("That did not work", msg(r, fallback), "error");
    });
  }

  /* ---- render ---- */
  /* Which cards an order is in. Cards are filters, not a partition: Needs attention (the member's Santé registration is still pending, or the unshipped order has no delivery address) can overlap Ready to ship, Shipped and Delivered,
     because shipping and registration are two separate jobs; Rejected / RTS holds rejected payments and orders returned to sender. The counts and the table use this one rule. */
  function inCard(o, k) {
    if (o._shop) return k !== "needs_attention" && SH().card(o) === k;
    if (k === "needs_attention") return o.needs_attention === true;
    if (k === "rejected_rts") return o.payment_status === "rejected" || o.shipment_status === "returned";
    if (k === "review") return keyOf(o) === "review";
    if (k === "ready") return keyOf(o) === "ready" && o.can_book !== false; /* Ready to ship: registered and with a delivery address; the rest wait under Needs attention */
    return keyOf(o) === k;
  }
  function counts() { var rs = all(), c = { all: rs.length }; stages().forEach(function (st) { c[st[0]] = rs.filter(function (o) { return inCard(o, st[0]); }).length; }); return c; }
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
        if (r.ok) { sx.close(false); D.toast("Onboarding link sent to " + (r.data && typeof r.data.sent_to === "string" && r.data.sent_to ? r.data.sent_to : to)); refreshDetail(id); return; }
        D.toast("That did not work", msg(r, r.status === 429 ? "The onboarding link was sent too often. Please wait and try again." : "We could not send the onboarding link. Try again."), "error");
        if (r.status === 409) { sx.close(false); refreshDetail(id); }
      });
    });
    add(sx.dlg, add(h("div", "po-actions"), go));
    if (go.focus) go.focus();
  }
  function deliveryCard(d, o) {
    var a = d.delivery_address && typeof d.delivery_address === "object" ? d.delivery_address : {}, c = card("Delivery");
    if (!a.receiver_name && !a.line) {
      add(c, h("p", "po-sub", "The buyer hasn't given a delivery address yet. It's collected after payment, at the onboarding address step."));
      if (o && canAddAddress(o)) add(c, addrBlock(o, "d"));
      return o ? add(c, onbBlock(o, d)) : c;
    }
    var line = [a.line, a.barangay, a.city, a.province, a.zip || a.postal_code].filter(function (v) { return typeof v === "string" && v.trim(); }).join(", "), rows = [["Receiver name", a.receiver_name || ""], ["Receiver mobile", a.receiver_mobile || ""], ["Address", line]];
    if (a.landmark) rows.push(["Landmark", a.landmark]);
    return o ? add(c, facts(rows), onbBlock(o, d)) : add(c, facts(rows));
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
    if (st === "returned") { add(c, facts([["Returned to sender", when(sh.returned_at)], ["Marked by", sh.returned_by || ""]])); return c; }
    if (st === "delivered") { add(c, facts([["Delivered on", dayLong(sh.delivered_on)], ["Confirmed by", sh.delivery_confirmed_by || ""]])); return c; }
    return add(c, add(h("div", "po-actions"), btn("Edit shipment", "no-btn-ghost", function (b) { shipDialog(o.id, "edit", b); }), btn("Mark returned to sender", "no-btn-ghost po-btn-danger", function (b) { returnDialog(o.id, b); }), btn("Mark delivered", "no-btn-primary", function (b) { deliverDialog(o.id, b); })));
  }
  function detailGrid(o) {
    var id = o.id, d = S.details[id];
    if (!d) return skel(2, 3);
    if (d.error) return errBox("We could not load this order", d.error, function () { loadDetail(id).then(function () { loadProof(id); }); });
    var sub = proofOf(id), g = h("div", "mc-grid"), left = h("div", "mc-col"), right = h("div", "mc-col"), kind = sub && sub.account_kind === "ewallet" ? "E-wallet" : "Bank";
    if (d.shipping_enabled === true && d.payment_status === "verified") add(left, shipmentCard(o, d));
    var rg = REG() && d.registration ? REG().section(d.registration, { reload: function () { return loadDetail(id).then(function () { return reloadList(token, true); }); }, redraw: render, shell: shell }) : null;
    if (rg) { var rw = h("div", "pk-reg"); rw.setAttribute("id", "pk-reg-" + id); add(left, add(rw, rg)); }
    add(left, isXen(d.method ? d : o) ? paymentCard(d, o) : proofCard(id, d), historyCard(id, d));
    add(right, add(card("Buyer"), contactBlock(o, d, "d")), packageCard(d, o), deliveryCard(d, o));
    if (sub) {
      add(right, add(card("Paid to", "The account the buyer chose, as it was when they paid."), facts([["Account", sub.account_provider_name + " · " + kind], ["Account name", sub.account_name], ["Account number", "ending " + sub.account_number_last4]])));
      add(right, add(card("Payment details from the buyer"), facts([["Order total", peso(d.price_centavos)], ["Amount sent", peso(sub.amount_sent_centavos)], ["Reference number", sub.reference_number],
        ["Sent from", sub.sender_bank], ["Sender name", sub.sender_name], ["Sender account", sub.sender_account_number], ["Sent on", when(sub.transferred_at)]])));
    }
    return add(g, left, right);
  }
  /* Upgrade Sale orders (ClickUp z8uq9mnkt3): the package and the buyer's Santé member ID, read when the API sends them. An older API sends neither,
     and a regular order shows nothing extra, so those rows look as before. */
  function isSale(o) { return o && (o.package === "sale_a" || o.package === "sale_b"); }
  function saleLabel(o) { return typeof o.package_label === "string" && o.package_label ? o.package_label : o.package === "sale_a" ? "Upgrade Sale, Package A" : "Upgrade Sale, Package B"; }
  /* The Membership package column: the exact package this order bought, from the order's own package field; anything else stays blank. */
  var PKG_TEXT = { regular: "Regular · ₱1,488", sale_a: "₱1,388 offer · Package A", sale_b: "₱1,688 offer · Package B" };
  /* The Item column (general, so promo products can sit beside packages later): a short code with no price (the price is in Total); the full name is the hover / screen-reader text. */
  var ITEM = { regular: ["SMP · Regular", "Santé Membership Package, Regular"], sale_a: ["SMP · Offer · Option A", "Santé Membership Package, Upgrade Sale Package A"], sale_b: ["SMP · Offer · Option B", "Santé Membership Package, Upgrade Sale Package B"] };
  /* A January 2027 canister order is still the regular package; its `contents` tells it, and its item line tells the packer what goes in the parcel. */
  function isCanister(o) { return !!o && o.package === "regular" && o.contents === "canister_shaker"; }
  var CANISTER_ITEM = ["SMP · Canister + Shaker", "Santé Membership Package, 1 Canister + FREE Shaker"];
  function itemCell(o) {
    var it = isCanister(o) ? CANISTER_ITEM : o && typeof o.package === "string" && Object.prototype.hasOwnProperty.call(ITEM, o.package) ? ITEM[o.package] : null;
    var c = h("div", "c-pkg ol-pkg", it ? it[0] : ""); if (it) { c.setAttribute("title", it[1]); c.setAttribute("aria-label", it[1]); } return c;
  }
  function pkgText(o) { return isCanister(o) ? "Canister + Shaker · ₱1,488" : o && typeof o.package === "string" && Object.prototype.hasOwnProperty.call(PKG_TEXT, o.package) ? PKG_TEXT[o.package] : ""; }
  function packageCard(d, o) {
    var rows = [], src = isSale(d) ? d : o, member = typeof d.sante_member_id === "string" && d.sante_member_id ? d.sante_member_id : typeof o.sante_member_id === "string" ? o.sante_member_id : "";
    if (isSale(src)) { rows.push(["Package", saleLabel(src)]); if (typeof src.item === "string" && src.item) rows.push(["Item", src.item]); }
    if (isCanister(src)) rows.push(["Item", src.item]);
    if (member) rows.push(["Santé member ID", member]);
    return rows.length ? add(card("Package"), facts(rows)) : null;
  }
  function amountLine(o) { var p = priceOf(o); return p === null ? "" : peso(p); }
  function subline(o) {
    var k = keyOf(o), t = k === "shipped" ? [o.courier, day(o.shipped_on)] : k === "delivered" ? ["Delivered", day(o.delivered_on)] : null;
    return t ? h("div", "mc-sub", t.filter(Boolean).join(" · ")) : null;
  }
  function ib(cls, label, d, fn) {
    var b = h("button", "ol-ib " + cls); b.setAttribute("type", "button"); b.setAttribute("aria-label", label); b.setAttribute("data-tip", label);
    b.appendChild(icon(d)); b.addEventListener("click", function () { fn(b); }); return b;
  }
  function placedLong(iso) { var p = parts(iso); return p ? p.month.replace(/\.$/, "") + " " + p.day + ", " + p.year + " · " + p.hour + ":" + p.minute + " " + p.dayPeriod : ""; }
  /* Why Book to courier is off for a verified, unshipped order (the list says: registration_pending, missing_address); "" when it can be booked. */
  function bookWhy(o) {
    var why = [];
    if (o.registration_pending === true) why.push("Register the member first");
    if (o.missing_address === true) why.push(why.length ? "no delivery address yet" : "No delivery address yet");
    return why.join("; ");
  }
  /* A disabled slot stays visible and greyed, with the reason as its tooltip and in its aria-label. */
  function ibOff(cls, label, d, why) {
    var b = ib(cls, label + ": " + why, d, function () {}); b.setAttribute("data-tip", why); b.disabled = true; b.setAttribute("aria-disabled", "true"); b.classList.add("is-off"); return b;
  }
  /* Exactly two slots on every row (ORDERS-LOCAL-FEEDBACK-5): slot 1 is the order's current-stage icon, slot 2 the Show details arrow.
     Under review (and a rejected payment the owner may still approve) = Review payment; Needs attention (shipped or not) = Needs attention, and a shipped order's Mark delivered is then in Show details; Shipped = Mark delivered;
     Ready to ship = Book to courier (greyed with the reason only if some other state keeps it from booking); Delivered, Returned and anything else = an empty placeholder. */
  function stageIcon(o) {
    var k = keyOf(o);
    if (k === "review" || k === "rejected") return ib("pay", "Review payment", ICON.pay, function (b) { payDialog(o.id, b); });
    if (k === "shipped" && o.needs_attention !== true) return ib("deliver", "Mark delivered", ICON.deliver, function (b) { var dd = S.details[o.id]; if (dd && dd.shipment) deliverDialog(o.id, b); else loadDetail(o.id).then(function () { deliverDialog(o.id, b); }); });
    if (k === "delivered" || k === "returned") return null;
    if (o.needs_attention === true) return ib("attn", "Needs attention", ICON.attn, function (b) { attnDialog(o.id, b); });
    if (k === "ready") return o.can_book === false ? ibOff("truck", "Book to courier", ICON.truck, bookWhy(o) || "Not ready to book yet") : ib("truck", "Book to courier", ICON.truck, function (b) { shipDialog(o.id, "add", b); });
    return null;
  }
  function rowActions(o) {
    var on = !!S.open[o.id], s1 = stageIcon(o);
    if (!s1) { s1 = h("span", "ol-ph"); s1.setAttribute("aria-hidden", "true"); }
    var d = ib("chev" + (on ? " is-open" : ""), on ? "Hide details" : "Show details", ICON.chev, function () { toggle(o.id); });
    d.setAttribute("aria-expanded", on ? "true" : "false");
    return [s1, d];
  }
  function payCell(o) { var c = h("div", "c-pay ol-pay", payLabel(o)); if (payTitle(o)) c.setAttribute("title", payTitle(o)); return c; }
  /* A shop order's row (ONE-ORDERS-LIST): the same seven columns. Item = the product names (the list row's lines; "Product order" when a row has none). Action = the next step's icon, then Show details;
     the order's buttons are at the top of the opened row. */
  function shopItemCell(o) {
    var t = SH().itemText(o), c = h("div", "c-pkg ol-pkg", t || "Product order");
    var full = SH().itemTitle(o); if (full) { c.setAttribute("title", full); c.setAttribute("aria-label", full); }
    return c;
  }
  function shopRow(o) {
    var on = SH().isOpen(o.id), w = h("div", "mc-rowwrap" + (on ? " is-open" : "")), r = h("div", "ol-row"), first = h("div", "c-ord"), act = h("div", "c-act ol-act"), st = h("div", "c-sta ol-st");
    var q = SH().quick(o), s1, sub = SH().subline(o);
    w.setAttribute("role", "row"); w.setAttribute("id", "sh-row-" + o.id);
    if (q) s1 = ib(q.icon, q.label, ICON[q.icon], function (b) { S.open = {}; q.run(b); });
    else { s1 = h("span", "ol-ph"); s1.setAttribute("aria-hidden", "true"); }
    var d = ib("chev" + (on ? " is-open" : ""), on ? "Hide details" : "Show details", ICON.chev, function () { if (S.open) S.open = {}; SH().toggle(o.id); });
    d.setAttribute("aria-expanded", on ? "true" : "false");
    add(act, s1, d);
    add(first, h("span", "ol-no mc-order", o.order_number), h("span", "ol-dt", placedLong(o.created_at)));
    add(st, SH().chip(o), sub ? h("div", "mc-sub", sub) : null);
    add(r, first, h("div", "c-cus", o.receiver_name), shopItemCell(o), h("div", "c-pay ol-pay", SH().payShort(o)), h("div", "c-tot r num", peso(o.total_centavos)), st, act);
    add(w, r);
    if (on) add(w, add(h("div", "mc-detail"), SH().actionsBar(o), SH().detailGrid(o)));
    return w;
  }
  function tableRow(o) {
    if (o._shop) return shopRow(o);
    var w = h("div", "mc-rowwrap" + (S.open[o.id] ? " is-open" : "")), r = h("div", "ol-row"), first = h("div", "c-ord"), act = h("div", "c-act ol-act"), amt = amountLine(o), st = h("div", "c-sta ol-st"), sl = subline(o);
    w.setAttribute("role", "row"); w.setAttribute("id", "pk-row-" + o.id);
    add(first, h("span", "ol-no mc-order", o.order_number), h("span", "ol-dt", placedLong(o.created_at)));
    rowActions(o).forEach(function (b) { act.appendChild(b); });
    add(st, chipsOf(o), reasonChips(o), sl);
    add(r, first, h("div", "c-cus", o.buyer_name), itemCell(o), payCell(o), h("div", "c-tot r num", amt), st, act);
    add(w, r);
    if (S.open[o.id]) add(w, add(h("div", "mc-detail"), detailGrid(o)));
    return w;
  }
  /* ---- hero numbers: one read of the rows, this month in Manila time; Sales counts verified payments only ---- */
  function ymd(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return "";
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(d); } catch (e) { return ""; }
  }
  function stats() {
    var now = today(), ym = now.slice(0, 7), r = { sales: 0, orders: 0, delivered: 0, action: 0, label: now ? MONTHS_LONG[+now.slice(5, 7) - 1] + " " + now.slice(0, 4) : "" };
    all().forEach(function (o) {
      if (o._shop) { /* a shop order: Sales is its total once the payment is confirmed (not cancelled); Delivered by its delivery day */
        var sm = ymd(o.created_at).slice(0, 7) === ym;
        if (sm) { r.orders++; if (o.payment_status === "verified" && o.status !== "cancelled" && typeof o.total_centavos === "number") r.sales += o.total_centavos; }
        if (o.status === "delivered" && SH().deliveredOn(o).slice(0, 7) === ym) r.delivered++;
        if (SH().needsAction(o)) r.action++;
        return;
      }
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
    add(box, h("span", "ol-eyebrow", "Store owner · Santé"), h("p", "ol-title", "Orders"), h("p", "ol-subtitle", "Track every order from approval to delivery · " + (ok ? rows.length : 0) + " under current filters"));
    add(l, av, box);
    add(ss, heroStat("sales", "Sales this month", ok ? peso(st.sales) : "—", st.label + " · verified payments"), heroStat("", "Orders", ok ? String(st.orders) : "—", "Placed this month"),
      heroStat("", "Delivered", ok ? String(st.delivered) : "—", "This month"), heroStat("", "Needs action", ok ? String(st.action) : "—", "Payments to review"));
    return add(sec, l, ss);
  }
  function matches(o, q) {
    var n = String(q || "").trim().toLowerCase(); if (!n) return true;
    var hay = o._shop ? [o.order_number, o.receiver_name].concat(SH().searchText(o)) : [o.order_number, o.tracking_number, o.buyer_name];
    return hay.some(function (v) { return typeof v === "string" && v.toLowerCase().indexOf(n) >= 0; });
  }
  function shown() { return all().filter(function (o) { return (!S.filter || inCard(o, S.filter)) && matches(o, S.q); }); }
  function pages(n) { return Math.max(1, Math.ceil(n / PAGE)); }
  /* 10 orders a page, paged here over the list the API sent (it sends the newest 200 in one read). The pager is the same markup as the member's Sales page. */
  function pager(n) {
    var total = pages(n); if (total < 2) return null;
    var nav = h("nav", "ol-pager"), prev = btn("Previous", "no-btn-ghost", function () { goPage(S.page - 1); }), next = btn("Next", "no-btn-ghost", function () { goPage(S.page + 1); });
    nav.setAttribute("aria-label", "Orders pages");
    prev.disabled = S.page <= 1; next.disabled = S.page >= total;
    var t = h("span", "ol-pg", "Page " + S.page + " of " + total); t.setAttribute("aria-live", "polite");
    return add(nav, prev, t, next);
  }
  function goPage(p) { S.page = p; S.open = {}; if (SH()) SH().closeAll(); render(); }
  function resetPage() { S.page = 1; S.open = {}; if (SH()) SH().closeAll(); }
  function tools() {
    var box = h("div", "ol-tools"), wrap = h("div", "ol-search"), lab = h("label", "sr-only", "Search orders"), inp = D.el("input", { id: "po-q", type: "search", placeholder: "Search order #, tracking #, member, or product", autocomplete: "off" }), go = btn("Search", "no-btn-primary");
    lab.setAttribute("for", "po-q"); inp.value = S.draft;
    function run() { S.draft = inp.value; S.q = inp.value.trim(); resetPage(); render(); var n = byId("po-q"); if (n && n.focus) n.focus(); }
    inp.addEventListener("input", function () { S.draft = inp.value; if (!inp.value && S.q) run(); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
    go.addEventListener("click", run);
    return add.apply(null, [box, add(wrap, lab, attr(icon("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5"), { "class": "ol-si" }), inp), go].concat(S.filter === "shipped" ? [btn("Download shipped orders", "no-btn-ghost", downloadStatus), btn("Upload delivery status", "no-btn-ghost", uploadStatus)] : [btn("Download J&T file", "no-btn-ghost", downloadJnt), btn("Upload J&T tracking", "no-btn-ghost", uploadJnt)]).concat(S.cardsOn ? [btn("Activation cards", "no-btn-ghost ac-open", function (b) { AC().open(shell, b); })] : []));
  }
  /* The J&T bulk file (ClickUp z8uq9mrmka): the .xls of every Ready-to-ship order, to upload in the J&T dashboard. Nothing ready answers 422 with a message, shown as a toast, never an empty file. */
  /* Upload J&T tracking (ClickUp z8uq9mrmrc): the exported file with a tracking column added, as multipart to the proxy (the one place the browser sends a file here).
     The answer {updated, skipped} is shown in a pop-up: how many are now Shipped, and each skipped row with its reason; the list is reloaded behind it. */
  var JNT_MAX = 4400000, JNT_MIN_BUSY_MS = 2000;
  /* Settles with the work's outcome only once ms have passed too (the timer runs alongside the work, never after it). */
  function jntHold(ms, work) {
    var wait = new Promise(function (res) { setTimeout(res, ms); });
    return work.then(function (v) { return wait.then(function () { return v; }); }, function (e) { return wait.then(function () { throw e; }); });
  }
  function uploadJnt(b) {
    if (b.disabled) return;
    var pick = D.el("input", { type: "file", hidden: "hidden", "aria-hidden": "true", tabindex: "-1" });
    pick.addEventListener("change", function () {
      var f = pick.files && pick.files[0]; if (pick.parentNode) pick.parentNode.removeChild(pick);
      if (!f) return;
      if (!/\.xlsx?$/i.test(f.name || "")) { D.toast("That is not the J&T file", "Choose the J&T file you downloaded (.xls or .xlsx), with the tracking column added.", "error"); return; }
      if (f.size > JNT_MAX) { D.toast("That file is too large", "Upload the J&T file you downloaded, with the tracking column added.", "error"); return; }
      var sibs = Array.prototype.slice.call(b.parentNode ? b.parentNode.querySelectorAll("button") : []).filter(function (n) { return n !== b && n.classList.contains("no-btn-ghost"); });
      b.disabled = true; b.setAttribute("aria-busy", "true"); sibs.forEach(function (n) { n.disabled = true; });
      var sx = jntBusy(b), fd = new FormData(); fd.append("file", f, f.name);
      function finish() { sx.unlock(); b.disabled = false; b.removeAttribute("aria-busy"); sibs.forEach(function (n) { n.disabled = false; }); }
      /* The pop-up shows for at least JNT_MIN_BUSY_MS from now (the timer starts with the request), then switches when the server's answer is also in: whichever is later (Coach Ed, 2026-12-16). */
      var answer = fetch(D.url("/jnt-tracking/"), { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: fd }).then(function (r) {
        if (r.status === 401) { location.replace("/"); return { gone: true }; }
        return r.json().catch(function () { return {}; }).then(function (data) { return { ok: r.ok, data: data }; });
      });
      jntHold(JNT_MIN_BUSY_MS, answer).then(function (a) {
        finish();
        if (a.gone) { sx.close(false); return; }
        var data = a.data;
        if (a.ok && data && Array.isArray(data.updated)) { reloadList(token, true); jntResult(data, b, sx); return; }
        var e = data && data.error;
        jntFail(sx, b, e && typeof e.message === "string" && e.message ? e.message : "We could not read that file. Please try again.");
      }, function () { finish(); jntFail(sx, b, "We could not reach the server. Please check your connection and try again."); });
    });
    document.body.appendChild(pick); pick.click();
  }
  /* The blocking pop-up while the file is processed (Coach Ed, 2026-12-16): the same shell() pop-up the result uses, so the result replaces its content in place. It cannot be dismissed while the
     request runs: no X, Escape and Tab are swallowed in the capture phase before shell()'s own key handler, and the overlay has no click handler. */
  function jntBusy(opener) {
    var sx = shell(opener), locked = true;
    function keys(e) { if (locked && (e.key === "Escape" || e.key === "Tab")) { e.preventDefault(); e.stopImmediatePropagation(); } }
    document.addEventListener("keydown", keys, true);
    sx.title("J&T tracking upload", true);
    var head = sx.dlg.firstChild, x = head && head.querySelector(".po-x"); if (x) x.parentNode.removeChild(x);
    var line = h("p", "po-working", "Uploading J&T tracking… Updating orders, please don't close this page."), sp = h("span", "po-spin"); sp.setAttribute("aria-hidden", "true");
    line.insertBefore(sp, line.firstChild); line.setAttribute("role", "status"); line.setAttribute("aria-live", "polite");
    sx.dlg.setAttribute("aria-busy", "true"); sx.dlg.setAttribute("tabindex", "-1"); add(sx.dlg, line);
    if (sx.dlg.focus) sx.dlg.focus();
    sx.unlock = function () { locked = false; document.removeEventListener("keydown", keys, true); sx.dlg.removeAttribute("aria-busy"); };
    var close = sx.close; sx.close = function (rf) { sx.unlock(); close(rf); };
    return sx;
  }
  function jntFail(sx, opener, message) {
    sx.title("J&T tracking upload", true);
    var p = h("p", "po-error po-jnt-error", message); p.setAttribute("role", "alert");
    var done = btn("Close", "no-btn-primary", function () { sx.close(true); });
    add(sx.dlg, p, add(h("div", "po-actions"), done));
    if (done.focus) done.focus();
  }
  function jntResult(data, opener, sx0) {
    var sx = sx0 || shell(opener), n = data.updated.length, skipped = Array.isArray(data.skipped) ? data.skipped : [];
    sx.title("J&T tracking upload", true); /* no package chip: this pop-up is about the file, not one package order */
    add(sx.dlg, h("p", "po-note-line", n + (n === 1 ? " order marked Shipped" : " orders marked Shipped") + (skipped.length ? ", " + skipped.length + " skipped." : ".")));
    if (skipped.length) {
      var ul = h("ul", "po-jnt-list");
      skipped.forEach(function (x) { ul.appendChild(h("li", "", "Row " + x.row + (x.order ? " · " + x.order : "") + ": " + x.reason)); });
      add(sx.dlg, h("p", "po-sub", "These rows were not changed:"), ul);
    }
    var done = btn("Close", "no-btn-primary", function () { sx.close(true); reloadList(token, true); }); /* refreshed again on Close, so the cards and KPIs are current */
    add(sx.dlg, add(h("div", "po-actions"), done));
    if (done.focus) done.focus();
  }
  /* Delivery status file (ClickUp z8uq9mt6n0), only while the Shipped card is the filter: download the Shipped orders as one .xlsx, fill "New status" (Delivered or RTS) and upload it back.
     The upload is a preview first (apply=false, writes nothing), then Apply posts the same file with apply=true. Same proxy and file picker as the J&T tracking upload. */
  function downloadStatus(b) {
    if (b.disabled) return; b.disabled = true;
    fetch(D.url("/jnt-status-export/"), { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: "{}" }).then(function (r) {
      if (r.status === 401) { location.replace("/"); return; }
      if (r.ok && (r.headers.get("content-type") || "").indexOf("json") < 0) {
        var m = /filename="?([^";\r\n]+)"?/i.exec(r.headers.get("content-disposition") || ""), name = m && /^[\w.\- ]{1,200}$/.test(m[1]) ? m[1] : "shipped-orders.xlsx";
        return r.blob().then(function (f) {
          var u = URL.createObjectURL(f), a = D.el("a", { href: u, download: name });
          document.body.appendChild(a); a.click(); a.parentNode.removeChild(a); setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
          D.toast("Shipped orders downloaded", "Fill in the New status column (Delivered or RTS), then upload it with Upload delivery status.");
        });
      }
      return r.json().catch(function () { return {}; }).then(function (data) {
        var e = data && data.error, none = r.status === 422 && e && typeof e.message === "string" && e.message;
        D.toast(none ? "Nothing to export" : "That did not work", none ? e.message : "We could not make the shipped orders file. Please try again.", "error");
      });
    }).catch(function () { D.toast("That did not work", "We could not reach the server. Please check your connection and try again.", "error"); }).then(function () { b.disabled = false; });
  }
  /* The preview (apply=false) answers the data or null, with a toast on failure. Apply (apply=true) never toasts: it answers {data} on success, {gone} on 401, {message} when the server said no
     (a real answer, shown in the dialog), or {unsure: true} when no usable answer came back (timeout, dropped connection, gateway error): the update may still have run, so the caller re-reads the list (DELIVERY-STATUS-UPLOAD-UX, 2026-12-27). */
  function postStatus(f, apply) {
    var fd = new FormData(); fd.append("file", f, f.name); fd.append("apply", apply ? "true" : "false");
    return fetch(D.url("/jnt-status-upload/"), { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: fd }).then(function (r) {
      if (r.status === 401) { location.replace("/"); return apply ? { gone: true } : null; }
      return r.json().catch(function () { return null; }).then(function (data) {
        if (r.ok && data && Array.isArray(data.delivered) && Array.isArray(data.returned)) return apply ? { data: data } : data;
        var e = data && data.error, said = e && typeof e.message === "string" && e.message ? e.message : "";
        if (apply) return r.status >= 500 || !data ? { unsure: true } : { message: said || "We could not apply that file. Please try again." };
        D.toast("That did not work", said || "We could not read that file. Please try again.", "error");
        return null;
      });
    }).catch(function () {
      if (apply) return { unsure: true };
      D.toast("That did not work", "We could not check that file. Please try again.", "error"); return null;
    });
  }
  function uploadStatus(b) {
    if (b.disabled) return;
    var pick = D.el("input", { type: "file", hidden: "hidden", "aria-hidden": "true", tabindex: "-1" });
    pick.addEventListener("change", function () {
      var f = pick.files && pick.files[0]; if (pick.parentNode) pick.parentNode.removeChild(pick);
      if (!f) return;
      if (!/\.xlsx?$/i.test(f.name || "")) { D.toast("That is not the shipped orders file", "Choose the shipped orders file you downloaded (.xlsx), with the New status column filled in.", "error"); return; }
      if (f.size > JNT_MAX) { D.toast("That file is too large", "Upload the shipped orders file you downloaded.", "error"); return; }
      b.disabled = true; b.setAttribute("aria-busy", "true");
      postStatus(f, false).then(function (data) { if (data) statusDialog(data, f, b, false); }).then(function () { b.disabled = false; b.removeAttribute("aria-busy"); });
    });
    document.body.appendChild(pick); pick.click();
  }
  /* How many of the previewed orders have left Shipped, read from the freshly reloaded list (package and shop rows alike). */
  function statusMoved(listed) {
    var by = {}; all().forEach(function (o) { if (o.order_number) by[o.order_number] = o; });
    var moved = 0; listed.forEach(function (x) { var o = x && by[x.order]; if (o && !inCard(o, "shipped")) moved++; });
    return moved;
  }
  function statusDialog(data, file, opener, applied) {
    var sx = shell(opener), n = { d: data.delivered.length, r: data.returned.length, u: Array.isArray(data.unchanged) ? data.unchanged.length : 0 }, skipped = Array.isArray(data.skipped) ? data.skipped : [];
    var listed = data.delivered.concat(data.returned);
    function lockKeys() { /* capture phase, before shell()'s own Escape handler: the dialog cannot be dismissed while Apply runs */
      function keys(e) { if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); } }
      document.addEventListener("keydown", keys, true);
      return function () { document.removeEventListener("keydown", keys, true); };
    }
    function working(total) {
      var unlock = lockKeys();
      sx.title("Updating delivery status", true);
      var head = sx.dlg.firstChild, x = head && head.querySelector(".po-x"); if (x) x.parentNode.removeChild(x); /* no close button while busy */
      var line = h("p", "po-working", "Updating " + total + (total === 1 ? " order" : " orders") + "… Please don't close this page."), sp = h("span", "po-spin"); sp.setAttribute("aria-hidden", "true");
      line.insertBefore(sp, line.firstChild); line.setAttribute("role", "status"); line.setAttribute("aria-live", "polite");
      var cancel = btn("Cancel", "no-btn-ghost"), apply = btn("Apply", "no-btn-primary"); cancel.disabled = true; apply.disabled = true; apply.setAttribute("aria-busy", "true");
      sx.dlg.setAttribute("aria-busy", "true"); sx.dlg.setAttribute("tabindex", "-1");
      add(sx.dlg, line, add(h("div", "po-actions"), cancel, apply));
      sx.dlg.style.outline = "none"; /* focus moves here for screen readers, with no ring round the whole dialog; inline because the Command Center's .phq ring outranks the stylesheet's rule */
      if (sx.dlg.focus) sx.dlg.focus();
      return function () { unlock(); sx.dlg.removeAttribute("aria-busy"); sx.dlg.removeAttribute("tabindex"); sx.dlg.style.outline = ""; };
    }
    function closeOnly(title, message, isErr) {
      sx.title(title, true);
      var p = h("p", isErr ? "po-error po-jnt-error" : "po-note-line", message); if (isErr) p.setAttribute("role", "alert");
      var done = btn("Close", "no-btn-primary", function () { sx.close(true); reloadList(token, true); });
      add(sx.dlg, p, add(h("div", "po-actions"), done));
      if (done.focus) done.focus();
    }
    /* No usable answer (the 55 s limit, a dropped connection): never a "no connection" message. Reload the list and say what actually changed; if the list cannot be read either, say it may still be finishing. */
    function unsure(total) {
      return reloadList(token, true).then(function () { return true; }, function () { return false; }).then(function () {
        var moved = statusMoved(listed);
        if (moved >= total) return closeOnly("Delivery status applied", "All " + total + (total === 1 ? " order is" : " orders are") + " now updated. The list is up to date.", false);
        if (moved > 0) return closeOnly("Delivery status partly applied", moved + " of " + total + " orders are updated so far. The rest may still be finishing. Reload in a moment, or apply the same file again: orders already updated stay as they are.", false);
        closeOnly("The update may still be finishing", "We could not confirm the update yet, and none of the " + total + (total === 1 ? " order shows" : " orders show") + " as changed so far. It may still be finishing: reload the page in a moment. Applying the same file again is safe: orders already updated stay as they are.", false);
      });
    }
    function paint(applied2) {
      var busy = false;
      sx.title(applied2 ? "Delivery status applied" : "Check the delivery status file", true);
      var line = applied2
        ? n.d + " marked Delivered, " + n.r + " marked RTS, " + n.u + " unchanged, " + skipped.length + " skipped."
        : n.d + " to mark Delivered, " + n.r + " to mark RTS, " + n.u + " unchanged, " + skipped.length + " skipped.";
      add(sx.dlg, h("p", "po-note-line", line));
      if (!applied2) add(sx.dlg, h("p", "po-sub", "Nothing has changed yet. Apply to update these orders."));
      if (skipped.length) {
        var ul = h("ul", "po-jnt-list");
        skipped.forEach(function (x) { ul.appendChild(h("li", "", "Row " + x.row + (x.order ? " · " + x.order : "") + ": " + x.reason)); });
        add(sx.dlg, h("p", "po-sub", applied2 ? "These rows were not changed:" : "These rows will be skipped:"), ul);
      }
      if (applied2) {
        var done = btn("Close", "no-btn-primary", function () { sx.close(true); });
        add(sx.dlg, add(h("div", "po-actions"), done));
        if (done.focus) done.focus();
        return;
      }
      var cancel = btn("Cancel", "no-btn-ghost", function () { if (!busy) sx.close(true); });
      var apply = btn("Apply", "no-btn-primary", function () {
        if (busy || apply.disabled) return; busy = true;
        var total = n.d + n.r, unlock = working(total);
        postStatus(file, true).then(function (res2) {
          busy = false; unlock();
          if (res2.gone) { sx.close(false); return; }
          if (res2.unsure) return unsure(total);
          if (res2.message) { /* the server answered no: nothing was applied, so the preview comes back and Apply can be tried again */
            clear(sx.dlg); paint(false); add(sx.dlg, (function () { var p = h("p", "po-error po-jnt-error", res2.message); p.setAttribute("role", "alert"); return p; })()); return;
          }
          var d2 = res2.data;
          data = d2; n = { d: d2.delivered.length, r: d2.returned.length, u: Array.isArray(d2.unchanged) ? d2.unchanged.length : 0 }; skipped = Array.isArray(d2.skipped) ? d2.skipped : [];
          clear(sx.dlg); paint(true); reloadList(token, true);
        });
      });
      if (!n.d && !n.r) { apply.disabled = true; add(sx.dlg, h("p", "po-sub", "There is nothing to apply. Fill in the New status column (Delivered or RTS) and upload the file again.")); }
      add(sx.dlg, add(h("div", "po-actions"), cancel, apply));
      var first = apply.disabled ? cancel : apply; if (first.focus) first.focus();
    }
    paint(applied);
  }
  /* J&T area check (ClickUp z8uq9mrxxn): before the file is made, ask which Ready-to-ship orders have a province, city or barangay J&T will not recognise.
     They are listed in a notice above the buttons so the owner fixes those addresses; the download is never blocked and those rows carry the address as typed. Nothing unmatched: no notice. */
  var JNT_FIELD = { province_not_found: "province", city_not_found: "city", barangay_not_found: "barangay" };
  var jntBad = [];
  function jntNoticeSlot() { var slot = h("div", ""); slot.setAttribute("id", "po-jnt-notice"); paintJntNotice(slot); return slot; }
  function paintJntNotice(slot) {
    slot = slot || byId("po-jnt-notice"); if (!slot) return;
    clear(slot);
    if (S.filter === "shipped") return; /* the Shipped card offers the delivery-status file instead of the J&T booking file: the notice does not apply (ClickUp z8uq9mt6n0); jntBad is kept for the other filters */
    if (!jntBad.length) return;
    var box = h("section", "po-banner is-warn pp-notice jnt-notice"), txt = h("p", ""), ul = h("ul", "po-jnt-list");
    box.setAttribute("aria-label", "J&T address check");
    add(txt, h("strong", "", "J&T will not recognise " + (jntBad.length === 1 ? "this order's address" : "these " + jntBad.length + " orders' addresses")), document.createTextNode("Fix the address of each order below, then download the J&T file again."));
    jntBad.forEach(function (x) {
      var f = JNT_FIELD[x.reason] || "address", val = x[f] || "";
      ul.appendChild(h("li", "", x.order_number + " · " + f + (val ? ": " + val : " is missing")));
    });
    add(box, add(txt, ul));
    slot.appendChild(box);
  }
  function checkJnt() {
    return fetch(D.url("/jnt-export-check/"), { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: "{}" }).then(function (r) {
      if (!r.ok) return null;
      return r.json().catch(function () { return null; });
    }).then(function (data) {
      jntBad = data && Array.isArray(data.unmatched) ? data.unmatched : [];
      paintJntNotice();
    }).catch(function () { /* the check never blocks the download */ });
  }
  function downloadJnt(b) {
    if (b.disabled) return; b.disabled = true;
    checkJnt().then(function () { return exportJnt(b); });
  }
  function exportJnt(b) {
    return fetch(D.url("/jnt-export/"), { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: "{}" }).then(function (r) {
      if (r.ok && (r.headers.get("content-type") || "").indexOf("json") < 0) {
        return r.blob().then(function (f) {
          var u = URL.createObjectURL(f), a = D.el("a", { href: u, download: "jnt-bulk-orders.xls" });
          document.body.appendChild(a); a.click(); a.parentNode.removeChild(a); setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
          D.toast("J&T file downloaded", "Upload it in the J&T dashboard.");
        });
      }
      return r.json().catch(function () { return {}; }).then(function (data) {
        var e = data && data.error, none = r.status === 422 && e && e.code === "no_ready_orders";
        D.toast(none ? "Nothing to export" : "That did not work", none ? "There are no Ready-to-ship orders to put in a J&T file." : "We could not make the J&T file. Please try again.", "error");
      });
    }).catch(function () { D.toast("That did not work", "We could not reach the server. Please check your connection and try again.", "error"); }).then(function () { b.disabled = false; });
  }
  function listView(root) {
    var c = counts(), rows = shown(), ok = S.listState === "ok", sub = byId("po-sub");
    var vw = byId("view-pack-orders"); if (vw) vw.classList.add("po-hero-on");
    sub.hidden = false;
    sub.textContent = "Track every order from approval to delivery · " + (ok ? rows.length : 0) + " under current filters";
    root.appendChild(hero(rows, ok));
    add(root, PP ? PP.notice() : null);
    var pipe = h("div", "ol-tiles" + (shipOn() ? "" : " off"));
    stages().forEach(function (st) {
      var b = h("button", "ol-tile " + st[2] + (S.filter === st[0] ? " active" : ""));
      b.setAttribute("type", "button"); b.setAttribute("aria-pressed", S.filter === st[0] ? "true" : "false");
      add(b, h("span", "n", ok ? String(c[st[0]]) : "—"), h("span", "l", st[1]), h("span", "h", st[3]));
      b.addEventListener("click", function () { S.filter = S.filter === st[0] ? null : st[0]; resetPage(); render(); });
      pipe.appendChild(b);
    });
    root.appendChild(pipe);
    root.appendChild(jntNoticeSlot());
    root.appendChild(tools());
    if (S.filter) {
      var cl = h("div", "ol-clear"), cb = h("button", "", "× Clear status filter — show all " + c.all + " orders"); cb.setAttribute("type", "button");
      cb.addEventListener("click", function () { S.filter = null; resetPage(); render(); }); root.appendChild(add(cl, cb));
    }
    if (S.q) {
      var cl2 = h("div", "ol-clear"), cb2 = h("button", "", "× Clear search — show all " + c.all + " orders"); cb2.setAttribute("type", "button");
      cb2.addEventListener("click", function () { S.q = ""; S.draft = ""; resetPage(); render(); }); root.appendChild(add(cl2, cb2));
    }
    if (S.listState === "loading") { root.appendChild(skel(3, 4)); return; }
    if (S.listState === "error") { root.appendChild(errBox("We could not load your orders", S.listMsg || "Check your connection, then try again.", load)); return; }
    if (!rows.length) {
      var e = h("section", "dash-card ph-card po-empty"), t = h("span", "icon-tile"); e.setAttribute("aria-labelledby", "po-empty-h"); t.setAttribute("aria-hidden", "true"); t.appendChild(icon(ICON.receipt));
      var hh = h("h2", "", S.listState === "empty" ? "No orders yet" : S.q ? "No orders match this search" : "No orders match this filter"); hh.setAttribute("id", "po-empty-h");
      root.appendChild(add(e, t, hh, h("p", "", S.listState === "empty" ? "Orders show here when someone buys the Membership Pack or a product from your store." : "Clear the status filter or the search to see every order.")));
      return;
    }
    if (S.page > pages(rows.length)) S.page = pages(rows.length);
    var tb = h("div", "ol-table"), th = h("div", "ol-th"), body = h("div", "ol-rows");
    tb.setAttribute("role", "table"); tb.setAttribute("aria-label", "Orders"); th.setAttribute("role", "row");
    [["Order #", ""], ["Member", ""], ["Item", ""], ["Payment", ""], ["Total", "r"], ["Status", ""], ["Action", "c"]].forEach(function (x) { th.appendChild(h("span", x[1], x[0])); });
    var onPage = rows.slice((S.page - 1) * PAGE, S.page * PAGE);
    onPage.forEach(function (o) { body.appendChild(tableRow(o)); });
    add(tb, th, body); root.appendChild(tb);
    add(root, pager(rows.length));
  }
  function render() {
    var root = byId("po-body"); if (!root) return;
    clear(root); root.removeAttribute("aria-busy");
    listView(root);
    if (S.modal) S.modal.paint(); /* a pop-up that is open follows the order as it reloads */
    if (S.scrollReg) {
      var rg = byId("pk-reg-" + S.scrollReg);
      if (rg) {
        S.scrollReg = "";
        var calm = false; try { calm = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { /* ignore */ }
        if (rg.scrollIntoView) rg.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
      }
    }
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
      closeDlg = null; document.removeEventListener("keydown", onKey); clear(slot); S.dlg = null; S.modal = null; document.body.style.overflow = "";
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
    return { dlg: dlg, close: close, wide: function () { dlg.classList.add("po-wide"); return this; }, title: function (text, noChip) { clear(dlg); var t = h("h2", "", text); t.setAttribute("id", "po-dh"); if (!noChip) add(t, add(h("span", "mc-mpp"), pill())); dlg.appendChild(add(h("div", "po-dhead"), xBtn(function () { close(true); }), t)); } };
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
  /* The date fields of the two shipment pop-ups use the house date picker, PK Date (pack-select.js, the buyer's transfer sheet uses it too): an <input type="date" data-pk-date> that it turns into
     the calendar box; the input stays the source of truth (ISO yyyy-mm-dd), min and max grey out the days that cannot be picked. Without pack-select.js the plain date input stands in. */
  function dateInput(name, value, min, max, onChange) {
    var di = D.el("input", { type: "date", "data-pk-date": "", "aria-label": name, tabindex: "-1" });
    if (max) di.setAttribute("max", max); if (min) di.setAttribute("min", min);
    di.value = value; di.addEventListener("input", function () { onChange(di.value); }); di.addEventListener("change", function () { onChange(di.value); });
    return di;
  }
  function enhanceDates(root) { if (window.PKDate && window.PKDate.init) { try { window.PKDate.init(root); } catch (e) { /* the plain date input stays */ } } }
  function focusFirst(dlg, bad) {
    var f = (bad && dlg.querySelector("[aria-invalid]")) || dlg.querySelector("select") || dlg.querySelector("button");
    if (f && f.parentNode && f.parentNode.classList && f.parentNode.classList.contains("pk-date")) f = f.parentNode.querySelector(".pk-date-box") || f;
    if (f && f.focus) f.focus();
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
        D.combo(sel, "Courier", { blankEmpty: true }); /* the house dropdown, never the native select */
        if (st.courier === "other") {
          var oi = D.el("input", { type: "text", maxlength: "60" }); oi.value = st.other; oi.addEventListener("input", function () { st.other = oi.value; });
          add(dlg, field("Courier name", oi, "po-courier-other", st.errs.other));
        }
        var ti = D.el("input", { type: "text", maxlength: "64", autocomplete: "off" }); ti.value = st.tracking; ti.addEventListener("input", function () { st.tracking = ti.value; });
        add(dlg, field("Tracking number", ti, "po-tracking", st.errs.tracking));
        var di = dateInput("Shipped date", st.date, "", today(), function (v) { st.date = v; });
        add(dlg, field("Shipped date", di, "po-shipped", st.errs.date)); enhanceDates(dlg);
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
          }, function (m) { st.errs = { form: m }; st.step = 1; });
          Promise.resolve(run).then(function () { if (closeDlg === sx.close && (st.stale || st.step === 1)) paint(); });
        });
        add(dlg, add(h("div", "po-actions"), go));
      }
      /* After a failed Continue, focus the first field with an error; otherwise the first field. */
      focusFirst(dlg, st.step === 1);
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
        var di = dateInput("Delivered date", st.date, isoDate(sh.shipped_on), today(), function (v) { st.date = v; });
        var w = field("Delivered date", di, "po-delivered", st.err); w.style.marginTop = "14px"; dlg.appendChild(w); enhanceDates(dlg);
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
          var run = decide(id, "delivery", { delivered_on: st.date }, function () { st.stale = true; }, function (r) { st.err = (r.data && r.data.fields && r.data.fields.delivered_on) || msg(r, "Check the delivered date."); st.step = 1; }, function (m) { st.err = m; st.step = 1; });
          Promise.resolve(run).then(function () { if (closeDlg === dl.close && (st.stale || st.step === 1)) paint(); });
        });
        add(dlg, add(h("div", "po-actions"), go));
      }
      var f = dlg.querySelector(".pk-date-box") || dlg.querySelector("input") || dlg.querySelector("button"); if (f && f.focus) f.focus();
    }
    paint();
  }

  /* ---- the two stage pop-ups of the Action column (ORDERS-LOCAL-FEEDBACK-5, ClickUp z8uq9m92fv) ---- */
  /* Review payment: the order's payment details and the proof (read through the same authenticated proof route as Show details), then Approve / Reject…, the same flows as before. */
  function payDialog(id, opener) {
    var sx = shell(opener).wide();
    function paint() {
      var o = find(id), d = S.details[id], dlg = sx.dlg; if (!o) { sx.close(false); return; }
      sx.title("Review payment, order " + o.order_number);
      var k = keyOf(o);
      if (!d) { dlg.appendChild(skel(2, 3)); }
      else if (d.error) { dlg.appendChild(errBox("We could not load this order", d.error, function () { loadDetail(id).then(function () { return loadProof(id); }); })); }
      else {
        var sub = proofOf(id), xen = isXen(d.method ? d : o);
        var rows = [["Order", o.order_number], ["Buyer", d.buyer_name || o.buyer_name], ["Order total", peso(d.price_centavos)], ["Paid by", payLabel(xen ? d : o)]];
        if (sub) rows.push(["Amount sent", peso(sub.amount_sent_centavos)], ["Reference number", sub.reference_number], ["Sent from", sub.sender_bank], ["Sender name", sub.sender_name], ["Sent on", when(sub.transferred_at)]);
        add(dlg, facts(rows), xen ? paymentCard(d, o) : proofCard(id, d));
        if (sub) add(dlg, add(card("Paid to"), facts([["Account", sub.account_provider_name + " · " + (sub.account_kind === "ewallet" ? "E-wallet" : "Bank")], ["Account name", sub.account_name], ["Account number", "ending " + sub.account_number_last4]])));
      }
      var acts = h("div", "po-actions"), approve = btn("Approve", "no-btn-primary", function () { decide(id, "approve"); });
      if (k === "review") acts.appendChild(btn("Reject…", "no-btn-ghost po-btn-danger", function () { rejectDialog(id, opener); }));
      if (k === "review" || k === "rejected") acts.appendChild(approve);
      dlg.appendChild(acts);
    }
    S.modal = { id: id, paint: paint }; paint(); var f0 = sx.dlg.querySelector("button"); if (f0 && f0.focus) f0.focus();
    toggleFree(id);
  }
  /* The proof and the detail load without opening Show details (so the table keeps its one open order). */
  function toggleFree(id) { return loadDetail(id).then(function () { return loadProof(id); }); }

  /* Needs attention: what is missing. Registration pending = the Registration card Show details uses (REG().section, the same code); a missing delivery address = the buyer's contact. */
  function attnDialog(id, opener) {
    var sx = shell(opener).wide();
    function paint() {
      var o = find(id), d = S.details[id], dlg = sx.dlg; if (!o) { sx.close(false); return; }
      sx.title("Needs attention, order " + o.order_number);
      if (!d) { dlg.appendChild(skel(2, 3)); }
      else if (d.error) { dlg.appendChild(errBox("We could not load this order", d.error, function () { loadDetail(id); })); }
      else {
        var any = false, two = [];
        if (o.registration_pending === true) {
          any = true; add(dlg, h("h3", "po-reason-h", reasonLabel(o, "registration", "For user registration")));
          var rg = REG() && d.registration ? REG().section(d.registration, { reload: function () { return loadDetail(id).then(function () { return reloadList(token, true); }); }, redraw: render, shell: shell, back: function () { delete S.details[id]; attnDialog(id, opener); } }, true) : null;
          var ent = regEntryOf(d); /* OWNER-REG-ENTRY (z8uq9mtbpw): the API says when the owner may fill in the member's registration */
          if (rg) { var rw = h("div", "pk-reg"); add(dlg, add(rw, rg)); var rb = REG().button(d.registration, { reload: function () { return loadDetail(id).then(function () { return reloadList(token, true); }); }, redraw: render, shell: shell, back: function () { delete S.details[id]; attnDialog(id, opener); } }); if (rb) two.push(rb); if (ent) two.push(regEntryBtn(id)); }
          else if (ent) { add(dlg, card("Registration", "This member is not registered in Santé yet.")); two.push(regEntryBtn(id)); }
          else add(dlg, add(card("Registration", "This member is not registered in Santé yet."), h("p", "po-sub", "The registration form is not available for this order.")));
        }
        if (o.missing_address === true) {
          any = true; add(dlg, h("h3", "po-reason-h", reasonLabel(o, "address", "No delivery address")));
          var ac = add(card("Delivery address", "The buyer hasn't given a delivery address yet."), contactBlock(o, d, "a", true));
          if (hasMember(d) && OC() && canUpdateContact(o, d)) two.push(contactOpenBtn(o, "a"));
          if (canAddAddress(o) && OA()) two.push(addrOpenBtn(o, "a"));
          add(dlg, ac);
        }
        if (two.length) { var row = h("div", "po-actions po-pair"); two.forEach(function (b2) { row.appendChild(b2); }); add(dlg, row); } /* Start registration / Mark registered, Update, Add shipping details: one row, wrapping */
        if (!any) add(dlg, h("p", "po-sub", "Nothing is missing for this order now."));
      }
    }
    S.modal = { id: id, paint: paint }; paint(); var f0 = sx.dlg.querySelector("button"); if (f0 && f0.focus) f0.focus();
    toggleFree(id);
  }

  /* Mark returned to sender: one way, so it asks first. The order is shipped and not delivered; nothing else changes (no refund, no stock, no registration). */
  function returnDialog(id, opener) {
    var o = find(id); if (!o) return;
    var st = { stale: false }, dl = shell(opener);
    function paint() {
      var dlg = dl.dlg; dl.title("Mark order " + o.order_number + " returned to sender");
      add(dlg, facts([["Order", o.order_number], ["Member", o.buyer_name], ["Courier", o.courier], ["Tracking number", o.tracking_number]]), h("p", "po-note-line", "This is final. The order moves to Rejected / RTS and cannot be marked delivered afterwards."));
      if (st.stale) { var e = h("p", "po-error", STALE); e.setAttribute("role", "alert"); dlg.appendChild(e); }
      var go = btn("Mark returned to sender", "no-btn-primary", function () {
        go.setAttribute("aria-busy", "true");
        Promise.resolve(decide(id, "return", {}, function () { st.stale = true; }, null, function (m) { st.stale = false; st.failed = true; D.toast("That did not work", m, "error"); })).then(function () { if (closeDlg === dl.close && (st.stale || st.failed)) { st.failed = false; paint(); } });
      });
      add(dlg, add(h("div", "po-actions"), go));
      var f = dlg.querySelector("button"); if (f && f.focus) f.focus();
    }
    paint();
  }

  window.NOPackOrders = { show: show, hide: hide };
})();
