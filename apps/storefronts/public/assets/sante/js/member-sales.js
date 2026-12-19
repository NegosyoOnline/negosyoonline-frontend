/* ORDERS-PAGE-REWORK R-F5 (ClickUp z8uq9mq7zw): a signed-in member's orders from their link (since ORDERS-MENU, z8uq9mwhfr, a section of My Purchases), the sales they closed. The list and the detail come from the backend's
   POST member/sales/ and member/sales/{id}/ (apps/members/api_member_sales.py) through this storefront's proxy /dashboard/sales/api/ (window.NOOwner, owner-dash.js, reads
   the address from data-owner-api). Same table look and the same status cards as the owner's Orders; there is not one control that changes an order: no Approve, Reject, ship
   or register. The two writes are "Add shipping details" (ORDERS-ADD-SHIPPING-WHO, in Show details, for an order of theirs that has no delivery address) and the contact's Update (the member's email or mobile). Show details has the order, the member's details and the full delivery address the backend sends (all unmasked, ORDERS-DIST-FULL-DETAILS), nothing more. Every word from an answer reaches the page through textContent only. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var STAGES3 = [["review", "Under review", "t-review", "Payment being checked"], ["needs_attention", "Needs attention", "t-attn", "Registration or address"], ["verified", "Verified", "t-done", "Payment approved"], ["rejected_rts", "Rejected / RTS", "t-attn", "Rejected payment or returned"]];
  var STAGES5 = [["review", "Under review", "t-review", "Payment being checked"], ["needs_attention", "Needs attention", "t-attn", "Registration or address"], ["ready", "Ready to ship", "t-ready", "Payment approved"], ["shipped", "Shipped", "t-ship", "In transit"], ["delivered", "Delivered", "t-done", "Final"], ["rejected_rts", "Rejected / RTS", "t-attn", "Rejected payment or returned"]];
  var PKG_TEXT = { regular: "Regular · ₱1,488", sale_a: "₱1,388 offer · Package A", sale_b: "₱1,688 offer · Package B" };
  var CHIPS = { review: ["chip chip-warn", "Under review"], rejected: ["chip chip-danger", "Rejected"], returned: ["chip chip-danger", "Returned"], ready: ["chip chip-info", "Ready to ship"], shipped: ["chip chip-teal", "Shipped"], delivered: ["chip chip-ok", "Delivered"] };
  var ICON = { chev: "M6 9l6 6 6-6", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5", receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 9l2 2 4-4" };
  var S, token = 0;

  function fresh() { return { filter: null, q: "", draft: "", rows: [], counts: {}, shipping: false, page: 1, more: false, state: "loading", open: {}, details: {}, addr: {}, contact: {}, busy: false }; }
  S = fresh();

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function btn(label, cls, fn) { var b = h("button", "no-btn " + cls, label); b.setAttribute("type", "button"); if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
  function icon(d, w) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", w || "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    p.setAttribute("d", d); s.appendChild(p); return s;
  }
  function peso(c) {
    if (typeof c !== "number" || !isFinite(c)) return "";
    var s = (Math.abs(c) / 100).toFixed(2).split("."), whole = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (c < 0 ? "-" : "") + "₱" + whole + "." + s[1];
  }
  function placed(iso) {
    var d = new Date(iso), o = {};
    if (isNaN(d.getTime())) return "";
    try {
      new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    } catch (e) { return ""; }
    return String(o.month || "").replace(/\.$/, "") + " " + o.day + ", " + o.year + " · " + o.hour + ":" + o.minute + " " + String(o.dayPeriod || "").toUpperCase().replace(/\./g, "");
  }
  /* The Item column (general, so promo products can sit beside packages later): a short code with no price (the price is in Total); the full name is the hover / screen-reader text. */
  var ITEM = { regular: ["SMP · Regular", "Santé Membership Package, Regular"], sale_a: ["SMP · Offer · Option A", "Santé Membership Package, Upgrade Sale Package A"], sale_b: ["SMP · Offer · Option B", "Santé Membership Package, Upgrade Sale Package B"] };
  function itemCell(o) {
    var it = o && typeof o.package === "string" && Object.prototype.hasOwnProperty.call(ITEM, o.package) ? ITEM[o.package] : null;
    var c = h("div", "c-pkg ol-pkg", it ? it[0] : ""); if (it) { c.setAttribute("title", it[1]); c.setAttribute("aria-label", it[1]); } return c;
  }
  function pkgText(o) { return o && typeof o.package === "string" && Object.prototype.hasOwnProperty.call(PKG_TEXT, o.package) ? PKG_TEXT[o.package] : ""; }
  /* Without shipping, ready, shipped and delivered are all just "Verified" (the owner's page does the same). */
  function keyOf(o) { var s = o && o.status; return !S.shipping && (s === "ready" || s === "shipped" || s === "delivered") ? "verified" : s; }
  /* ORDERS-LOCAL-FEEDBACK-4: Needs attention is for registration and orders with no shipping details; Ready to ship is only what can be booked. A paid, not yet shipped order the
     backend flags (needs_attention, or missing_address) wears the Needs attention chip, the same rule as the card count; once the address is added it is Ready to ship / Verified. */
  function attn(o) { var k = keyOf(o); return !!o && (k === "ready" || k === "verified") && (o.needs_attention === true || o.missing_address === true); }
  function chip(o) {
    var k = keyOf(o);
    if (attn(o)) return h("span", "chip chip-warn", "Needs attention");
    if (k === "verified") return h("span", "chip chip-ok", "Verified");
    var c = CHIPS[k]; return c ? h("span", c[0], c[1]) : null;
  }
  function stages() { return S.shipping ? STAGES5 : STAGES3; }
  function facts(rows) { var dl = h("dl", "po-facts"); rows.forEach(function (r) { add(dl, h("dt", "", r[0]), h("dd", "", r[1] || "Not given")); }); return dl; }
  function card(title) { return add(h("div", "po-card"), h("h3", "", title)); }

  /* ---- loading ---- */
  function query(page) {
    var p = []; if (S.filter) p.push("status=" + encodeURIComponent(S.filter)); if (S.q) p.push("q=" + encodeURIComponent(S.q)); if (page > 1) p.push("page=" + page);
    return p.length ? "?" + p.join("&") : "";
  }
  function load(page) {
    var mine = ++token; S.busy = true; S.open = {}; if (page === 1) { S.state = "loading"; } render();
    return D.call("GET", "/sales/" + query(page), null).then(function (r) {
      if (mine !== token || r.status === 401) return;
      S.busy = false;
      if (!r.ok || !r.data || !Array.isArray(r.data.rows)) { S.state = "error"; render(); return; }
      S.rows = r.data.rows; /* one page of 10 at a time: the server pages (page, has_more) */
      S.counts = r.data.counts && typeof r.data.counts === "object" ? r.data.counts : {};
      S.shipping = r.data.shipping_enabled === true; S.page = page; S.more = r.data.has_more === true; S.state = "ok";
      render();
    });
  }
  /* After a write: the list and the card counts again, keeping the open order open. */
  function refresh() {
    var mine = token;
    return D.call("GET", "/sales/" + query(S.page), null).then(function (r) {
      if (mine !== token || r.status === 401 || !r.ok || !r.data || !Array.isArray(r.data.rows)) return;
      S.rows = r.data.rows; S.counts = r.data.counts && typeof r.data.counts === "object" ? r.data.counts : S.counts; S.more = r.data.has_more === true; render();
    });
  }
  function toggle(id) {
    if (S.open[id]) { delete S.open[id]; render(); return; }
    S.open = {}; S.open[id] = true; /* one open at a time */ delete S.details[id]; render();
    var mine = token;
    D.call("GET", "/sales/" + encodeURIComponent(id) + "/", null).then(function (r) {
      if (mine !== token || r.status === 401 || !S.open[id]) return;
      S.details[id] = r.ok && r.data && r.data.member ? r.data : { error: true };
      render();
    });
  }

  /* The same pager as the owner's Orders (10 a page). The server sends has_more, not a total, so it reads "Page X". */
  function pager() {
    if (S.page < 2 && !S.more) return null;
    var nav = h("nav", "ol-pager"), prev = btn("Previous", "no-btn-ghost", function () { if (!S.busy) load(S.page - 1); }), next = btn("Next", "no-btn-ghost", function () { if (!S.busy) load(S.page + 1); });
    nav.setAttribute("aria-label", "Orders pages");
    prev.disabled = S.busy || S.page <= 1; next.disabled = S.busy || !S.more;
    var t = h("span", "ol-pg", "Page " + S.page); t.setAttribute("aria-live", "polite");
    return add(nav, prev, t, next);
  }

  /* ---- render ---- */
  function skel() {
    var s = h("div", "po-skel"); s.setAttribute("role", "status"); s.setAttribute("aria-label", "Loading orders");
    for (var i = 0; i < 3; i++) { var r = h("div", "po-skel-row"); for (var j = 0; j < 4; j++) r.appendChild(h("i")); s.appendChild(r); }
    return s;
  }
  /* ORDERS-DIST-FULL-DETAILS: the delivery card as the owner's order details show it (store-pack-orders.js deliveryCard): receiver, mobile, the whole address line, landmark. */
  function deliveryCard(d) {
    var a = d.address && typeof d.address === "object" ? d.address : {}, c = card("Delivery");
    if (!a.receiver_name && !a.line) { add(c, h("p", "po-sub", "The buyer hasn't given a delivery address yet.")); return d.missing_address === true && canAddAddress(d, d) ? add(c, addrBlock(d, d)) : c; }
    var line = [a.line, a.barangay, a.city, a.province, a.zip].filter(function (v) { return typeof v === "string" && v.trim(); }).join(", "), rows = [["Receiver name", a.receiver_name || ""], ["Receiver mobile", a.receiver_mobile || ""], ["Address", line]];
    if (a.landmark) rows.push(["Landmark", a.landmark]);
    return add(c, facts(rows));
  }
  /* ---- Add shipping details (ORDERS-ADD-SHIPPING-WHO, ClickUp z8uq9mq7zw): same fields and checks as the owner's form and the buyer's address step. ---- */
  var STALE = "This order changed. Reload it and try again.";
  function OA() { return window.NOOrderAddress || null; } /* order-address.js: the form fields, the Province / City / Barangay picker and the checks (the buyer form's) */
  function canAddAddress(o, d) { return !!d && d.missing_address === true && o.status !== "rejected" && o.status !== "returned" && o.status !== "shipped" && o.status !== "delivered"; }
  function addrState(id) { return S.addr[id] || (S.addr[id] = { open: false, v: {}, errs: {}, form: "", busy: false }); }
  /* A pop-up card for Update and Add shipping details (ORDERS-LOCAL-FEEDBACK-6): an X at the top right (also Esc), no Cancel, one Continue. */
  var closeDlg = null;
  function popup(opener) {
    if (closeDlg) closeDlg(false);
    var host = byId("pp-dash-sales") || document.body, overlay = h("div", "po-overlay"), dlg = h("div", "po-dialog");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "po-dh");
    function close(returnFocus) {
      if (closeDlg !== close) return;
      closeDlg = null; document.removeEventListener("keydown", onKey); if (overlay.parentNode) overlay.parentNode.removeChild(overlay); document.body.style.overflow = "";
      if (returnFocus && opener && opener.focus) opener.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      if (e.key !== "Tab") return;
      var items = Array.prototype.filter.call(dlg.querySelectorAll("input, select, textarea, button"), function (n) { return !n.disabled; });
      var first = items[0], last = items[items.length - 1], now = document.activeElement;
      if (!first) return;
      if (e.shiftKey && (now === first || items.indexOf(now) < 0)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (now === last || items.indexOf(now) < 0)) { e.preventDefault(); first.focus(); }
    }
    closeDlg = close; add(host, add(overlay, dlg)); document.addEventListener("keydown", onKey); document.body.style.overflow = "hidden";
    return { dlg: dlg, close: close, title: function (text) { clear(dlg); var x = h("button", "po-x"); x.setAttribute("type", "button"); x.setAttribute("aria-label", "Close"); x.appendChild(icon("M6 6l12 12M18 6L6 18", "2.2")); x.addEventListener("click", function () { close(true); }); var t = h("h2", "", text); t.setAttribute("id", "po-dh"); add(dlg, add(h("div", "po-dhead"), x, t)); } };
  }
  function addrOpenBtn(o) { var b = btn("Add shipping details", "no-btn-primary", function (x) { addrDialog(o, x); }); b.setAttribute("id", "ad-open-" + o.id); return b; }
  function addrBlock(o, d) { return add(h("div", "po-addr"), add(h("div", "po-actions"), addrOpenBtn(o))); }
  function addrDialog(o, opener) {
    if (!OA()) return;
    var d = S.details[o.id] || o; delete S.addr[o.id]; var st = addrState(o.id), px = popup(opener);
    OA().prefill(st.v, d.address_prefill); /* the buyer's name and mobile and any address on the account, for the owner to check (z8uq9mt5z9) */
    function paint() {
      var dlg = px.dlg; px.title("Add shipping details, order " + (d.number || o.number || ""));
      add(dlg, h("p", "po-note-line", "Enter the delivery address the member gave you."));
      var F = OA().build({ v: st.v, errs: st.errs, idFor: function (k) { return "ad-" + k + "-" + o.id; } });
      dlg.appendChild(F.node);
      var go = btn("Continue", "no-btn-primary", function () {
        if (st.busy) return;
        var e = F.check(); st.errs = e;
        if (Object.keys(e).length) { paint(); F.focusBad(e); return; }
        if (!F.pickerOk()) return; /* the picker shows its own error or the ZIP pop-up */
        var body = F.body(); body.state_version = typeof d.state_version === "number" ? d.state_version : o.state_version;
        st.busy = true; go.setAttribute("aria-busy", "true");
        var mine = token;
        D.call("POST", "/sales/" + encodeURIComponent(o.id) + "/address/", body).then(function (r) {
          st.busy = false;
          if (mine !== token || r.status === 401) return;
          if (r.ok && r.data && r.data.member) { D.toast("Shipping details added"); delete S.addr[o.id]; px.close(false); S.details[o.id] = r.data; var i = S.rows.map(function (x) { return x.id; }).indexOf(o.id); if (i >= 0) S.rows[i] = rowOf(r.data, S.rows[i]); render(); refresh(); return; }
          var code = r.data && r.data.code, f = (r.data && r.data.fields) || {}, m = {};
          OA().FIELDS.forEach(function (k) { var t = f[k] || (k === "zip" ? f.postal_code : ""); if (typeof t === "string" && t) m[k] = t; });
          st.errs = m;
          if (Object.keys(m).length) { /* the messages show under the fields */ }
          else if (r.status === 409 && code === "stale") D.toast(STALE, "", "error");
          else D.toast("That did not work", (r.data && typeof r.data.message === "string" && r.data.message) || "We could not save the shipping details. Try again.", "error");
          if (closeDlg === px.close) { paint(); if (Object.keys(m).length) F.focusBad(m); }
        });
      });
      add(dlg, add(h("div", "po-actions"), go));
    }
    paint(); var f0 = px.dlg.querySelector("input, select"); if (f0 && f0.focus) f0.focus();
  }
  /* ---- the member's contact with its Update action (ORDERS-LOCAL-FEEDBACK-5, ClickUp z8uq9mq7zw): Name, Username, Mobile and the full Email; Update opens a small form (New email, New mobile, at least one) that helps a new member sign in. ---- */
  function OC() { return window.NOOrderContact || null; } /* order-contact.js: the form and its checks */
  function contactState(id) { return S.contact[id] || (S.contact[id] = { open: false, v: {}, errs: {}, form: "", busy: false }); }
  /* The contact can be updated until the order ships: the detail's top-level contact_update_allowed (the list rows do not carry it); only when it is absent does "not shipped, delivered or returned" decide. */
  function canUpdateContact(o, d) {
    if (d && typeof d.contact_update_allowed === "boolean") return d.contact_update_allowed;
    var s = (o && o.status) || (d && d.status);
    return s !== "shipped" && s !== "delivered" && s !== "returned";
  }
  function contactBlock(o, d, m) {
    var wrap = h("div", "po-contact");
    var dl = facts([["Name", m.name], ["Username", m.username], ["Mobile", m.mobile], ["Email", m.email]]), dds = dl.querySelectorAll ? dl.querySelectorAll("dd") : [];
    if (m.mobile_state === "pending" && dds[2]) add(dds[2], h("span", "po-unverified", " (not yet verified)"));
    if (m.email_state === "pending" && dds[3]) add(dds[3], h("span", "po-unverified", " (not yet verified)"));
    add(wrap, dl);
    if (!OC() || !canUpdateContact(o, d)) return wrap;
    var ob = btn("Update", "no-btn-ghost", function (x) { contactDialog(o, x); });
    ob.setAttribute("id", "ct-open-" + o.id); ob.setAttribute("aria-label", "Update the member's email or mobile number");
    return add(wrap, add(h("div", "po-actions"), ob));
  }
  function contactDialog(o, opener) {
    delete S.contact[o.id]; var st = contactState(o.id), px = popup(opener);
    function paint() {
      var dlg = px.dlg; px.title("Update contact, order " + (o.number || ""));
      add(dlg, h("p", "po-note-line", "Change the email address or the mobile number this member registered with. Leave a field empty to keep the current one."));
      var F = OC().build({ v: st.v, errs: st.errs, idFor: function (k) { return "ct-" + k + "-" + o.id; } });
      dlg.appendChild(F.node);
      var go = btn("Continue", "no-btn-primary", function () {
        if (st.busy) return;
        var e = F.check(); st.errs = e;
        if (Object.keys(e).length) { paint(); F.focusBad(e); return; }
        st.busy = true; go.setAttribute("aria-busy", "true");
        var mine = token;
        D.call("POST", "/sales/" + encodeURIComponent(o.id) + "/contact/", F.body()).then(function (r) {
          st.busy = false;
          if (mine !== token || r.status === 401) return;
          if (r.ok) {
            D.toast(r.data && typeof r.data.saved_message === "string" && r.data.saved_message ? r.data.saved_message : "Contact details saved"); delete S.contact[o.id]; px.close(false);
            return D.call("GET", "/sales/" + encodeURIComponent(o.id) + "/", null).then(function (g) { if (mine === token && g.ok && g.data && g.data.member) { S.details[o.id] = g.data; } render(); });
          }
          var f = OC().fieldsOf(r); st.errs = f;
          if (!Object.keys(f).length) D.toast("That did not work", OC().limitText(r) || (r.data && typeof r.data.message === "string" && r.data.message) || (r.status === 404 ? "This order or its member was not found." : "We could not save the contact details. Try again."), "error");
          if (closeDlg === px.close) { paint(); if (Object.keys(f).length) F.focusBad(f); }
        });
      });
      add(dlg, add(h("div", "po-actions"), go));
    }
    paint(); var f0 = px.dlg.querySelector("input"); if (f0 && f0.focus) f0.focus();
  }
  function rowOf(d, old) { var r = {}; Object.keys(old).forEach(function (k) { r[k] = old[k]; }); ["status", "needs_attention", "state_version", "missing_address"].forEach(function (k) { if (d[k] !== undefined) r[k] = d[k]; }); return r; }
  function detail(o) {
    var d = S.details[o.id], g = h("div", "mc-grid"), left = h("div", "mc-col"), right = h("div", "mc-col");
    if (!d) return skel();
    if (d.error) { var e = h("div", "po-err"); e.setAttribute("role", "alert"); return add(e, h("h2", "", "We could not load this order"), h("p", "", "Try again."), btn("Try again", "no-btn-ghost", function () { toggle(o.id); toggle(o.id); })); }
    var m = d.member || {};
    add(left, add(card("Order"), facts([["Order #", d.number], ["Placed", placed(d.placed_at)], ["Membership package", pkgText(d)], ["Total", peso(d.total)], ["Status", chip(d) ? chip(d).textContent : ""]])));
    add(right, add(card("Member"), contactBlock(o, d, m)), deliveryCard(d));
    return add(g, left, right);
  }
  function row(o) {
    var w = h("div", "mc-rowwrap" + (S.open[o.id] ? " is-open" : "")), r = h("div", "ol-row so-srow"), first = h("div", "c-ord"), st = h("div", "c-sta ol-st"), act = h("div", "c-act ol-act"), on = !!S.open[o.id];
    w.setAttribute("role", "row"); w.setAttribute("id", "sl-row-" + o.id);
    add(first, h("span", "ol-no mc-order", o.number), h("span", "ol-dt", placed(o.placed_at)));
    add(st, chip(o));
    var b = h("button", "ol-ib chev" + (on ? " is-open" : "")); b.setAttribute("type", "button"); b.setAttribute("aria-label", on ? "Hide details" : "Show details"); b.setAttribute("data-tip", on ? "Hide details" : "Show details");
    b.setAttribute("aria-expanded", on ? "true" : "false"); b.appendChild(icon(ICON.chev)); b.addEventListener("click", function () { toggle(o.id); });
    add(act, b);
    add(r, first, h("div", "c-cus", o.member_name), itemCell(o), h("div", "c-tot r num", peso(o.total)), st, act);
    add(w, r);
    if (on) add(w, add(h("div", "mc-detail"), detail(o)));
    return w;
  }
  function count(key) { var n = S.counts[key]; return typeof n === "number" ? n : 0; }
  function hero(ok) {
    var sec = h("section", "ol-hero so-hero"), l = h("div", "ol-hero-l"), av = h("div", "ol-av", "S"), box = h("div");
    sec.setAttribute("aria-label", "Orders summary"); av.setAttribute("aria-hidden", "true");
    add(box, h("span", "ol-eyebrow", "Your sales · Santé"), h("p", "ol-title", "Orders"), h("p", "ol-subtitle", "The Membership Packs you sold · " + (ok ? S.rows.length : 0) + " shown"));
    return add(sec, add(l, av, box));
  }
  function tools() {
    var box = h("div", "ol-tools"), wrap = h("div", "ol-search"), lab = h("label", "sr-only", "Search orders"), inp = D.el("input", { id: "sl-q", type: "search", placeholder: "Search order # or member name", autocomplete: "off" }), go = btn("Search", "no-btn-primary");
    lab.setAttribute("for", "sl-q"); inp.value = S.draft;
    function run() { S.draft = inp.value; S.q = inp.value.trim(); S.open = {}; load(1).then(function () { var n = byId("sl-q"); if (n && n.focus) n.focus(); }); }
    inp.addEventListener("input", function () { S.draft = inp.value; if (!inp.value && S.q) run(); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
    go.addEventListener("click", run);
    var si = icon(ICON.search); si.setAttribute("class", "ol-si");
    return add(box, add(wrap, lab, si, inp), go);
  }
  function render() {
    var root = byId("po-body"); if (!root) return;
    clear(root); root.removeAttribute("aria-busy");
    var ok = S.state === "ok";
    /* ORDERS-MENU: this list is the "Orders from your link" section of My Purchases (server-rendered hidden). It opens once the list is read and has an order; a member with none never sees it (a filter or search that matches none keeps it open). */
    var sec = byId("orders-from-your-link");
    if (sec && ok) {
      var none = !S.filter && !S.q && !S.rows.length, was = sec.hidden;
      sec.hidden = none;
      if (was && !none && location.hash === "#orders-from-your-link" && sec.scrollIntoView) { try { sec.scrollIntoView(); } catch (e) { /* the page just stays where it is */ } }
    }
    root.appendChild(hero(ok));
    var pipe = h("div", "ol-tiles" + (S.shipping ? "" : " off"));
    stages().forEach(function (st) {
      var b = h("button", "ol-tile " + st[2] + (S.filter === st[0] ? " active" : ""));
      b.setAttribute("type", "button"); b.setAttribute("aria-pressed", S.filter === st[0] ? "true" : "false");
      add(b, h("span", "n", ok || S.counts[st[0]] !== undefined ? String(count(st[0])) : "—"), h("span", "l", st[1]), h("span", "h", st[3]));
      b.addEventListener("click", function () { S.filter = S.filter === st[0] ? null : st[0]; S.open = {}; load(1); });
      pipe.appendChild(b);
    });
    root.appendChild(pipe);
    root.appendChild(tools());
    if (S.filter) {
      var cl = h("div", "ol-clear"), cb = h("button", "", "× Clear status filter"); cb.setAttribute("type", "button");
      cb.addEventListener("click", function () { S.filter = null; S.open = {}; load(1); }); root.appendChild(add(cl, cb));
    }
    if (S.q) {
      var cl2 = h("div", "ol-clear"), cb2 = h("button", "", "× Clear search"); cb2.setAttribute("type", "button");
      cb2.addEventListener("click", function () { S.q = ""; S.draft = ""; S.open = {}; load(1); }); root.appendChild(add(cl2, cb2));
    }
    if (S.state === "loading") { root.appendChild(skel()); return; }
    if (S.state === "error") {
      var e = h("div", "po-err"); e.setAttribute("role", "alert");
      root.appendChild(add(e, h("h2", "", "We could not load your orders"), h("p", "", "Check your connection, then try again."), btn("Try again", "no-btn-ghost", function () { load(1); })));
      return;
    }
    if (!S.rows.length) {
      var em = h("section", "dash-card ph-card po-empty"), t = h("span", "icon-tile"); em.setAttribute("aria-labelledby", "po-empty-h"); t.setAttribute("aria-hidden", "true"); t.appendChild(icon(ICON.receipt));
      var plain = !S.filter && !S.q, hh = h("h2", "", plain ? "No sales yet." : "No orders match this " + (S.q ? "search" : "filter")); hh.setAttribute("id", "po-empty-h");
      root.appendChild(add(em, t, hh, plain ? null : h("p", "", "Clear the status filter or the search to see every sale.")));
      return;
    }
    var tb = h("div", "ol-table so-stable"), th = h("div", "ol-th so-shead"), body = h("div", "ol-rows");
    tb.setAttribute("role", "table"); tb.setAttribute("aria-label", "Orders"); th.setAttribute("role", "row");
    [["Order #", ""], ["Member", ""], ["Item", ""], ["Total", "r"], ["Status", ""], ["Show details", "r"]].forEach(function (x) { th.appendChild(h("span", x[1], x[0])); });
    S.rows.forEach(function (o) { body.appendChild(row(o)); });
    add(tb, th, body); root.appendChild(tb);
    add(root, pager());
  }

  S = fresh(); load(1);
})();
