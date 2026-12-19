/* ORDERS-PAGE-REWORK R-F5 (ClickUp z8uq9mq7zw): a signed-in member's orders from their link, the sales they closed. Since ORDERS-MENU (z8uq9mwhfr) they are a section of My Purchases, and (ORDERS-MENU-MYPURCHASES-LAYOUT, Coach Ed 2026-12-20)
   drawn in My Purchases' own design: one card per order (article.mp-event, the pill, the amount, a Details fold), not the Orders page (no banner, status cards, search or table). The list and the detail come from the backend's
   POST member/sales/ and member/sales/{id}/ (apps/members/api_member_sales.py) through this storefront's proxy /dashboard/sales/api/ (window.NOOwner, owner-dash.js, reads the address from data-owner-api). There is not one control that
   changes an order: no Approve, Reject, ship or register. The two writes are "Add shipping details" (ORDERS-ADD-SHIPPING-WHO, in the details, for an order of theirs that has no delivery address) and the contact's Update (the member's email or mobile).
   The details have the order, the member's details and the full delivery address the backend sends (all unmasked, ORDERS-DIST-FULL-DETAILS), nothing more. The server pages 10 a page: a plain "Show more" adds the next page.
   Every word from an answer reaches the page through textContent only. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var PKG_TEXT = { regular: "Regular · ₱1,488", sale_a: "₱1,388 offer · Package A", sale_b: "₱1,688 offer · Package B" };
  var ICON = { close: "M6 6l12 12M18 6L6 18" };
  var S, token = 0;

  function fresh() { return { rows: [], shipping: false, page: 1, more: false, state: "loading", open: {}, details: {}, addr: {}, contact: {}, busy: false }; }
  S = fresh();

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  /* The no-btn classes are the pop-ups' own (the dialogs sit in the .sms-app host); the card actions are My Purchases' mp-rcpt links. */
  function btn(label, cls, fn) { var b = h("button", "no-btn " + cls, label); b.setAttribute("type", "button"); if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
  function act(label, fn) { var b = h("button", "mp-rcpt", label); b.setAttribute("type", "button"); b.addEventListener("click", function () { fn(b); }); return b; }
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
  function manila(iso, long) {
    var d = new Date(iso), o = {};
    if (isNaN(d.getTime())) return "";
    try {
      var f = { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric" };
      if (long) { f.hour = "numeric"; f.minute = "2-digit"; f.hour12 = true; }
      new Intl.DateTimeFormat("en-PH", f).formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    } catch (e) { return ""; }
    var day = String(o.month || "").replace(/\.$/, "") + " " + o.day + ", " + o.year;
    return long ? day + " · " + o.hour + ":" + o.minute + " " + String(o.dayPeriod || "").toUpperCase().replace(/\./g, "") : day;
  }
  function placed(iso) { return manila(iso, true); }
  /* The card's headline: the package, in words (no price: the price is the amount). */
  var ITEM = { regular: ["SMP · Regular", "Santé Membership Package, Regular"], sale_a: ["SMP · Offer · Option A", "Santé Membership Package, Upgrade Sale Package A"], sale_b: ["SMP · Offer · Option B", "Santé Membership Package, Upgrade Sale Package B"] };
  function itemOf(o) { return o && typeof o.package === "string" && Object.prototype.hasOwnProperty.call(ITEM, o.package) ? ITEM[o.package] : null; }
  function pkgText(o) { return o && typeof o.package === "string" && Object.prototype.hasOwnProperty.call(PKG_TEXT, o.package) ? PKG_TEXT[o.package] : ""; }
  /* Without shipping, ready, shipped and delivered are all just "Verified" (the owner's page does the same). */
  function keyOf(o) { var s = o && o.status; return !S.shipping && (s === "ready" || s === "shipped" || s === "delivered") ? "verified" : s; }
  /* ORDERS-LOCAL-FEEDBACK-4: Needs attention is for registration and orders with no shipping details; a paid, not yet shipped order the backend flags (needs_attention, or missing_address) wears it; once the address is added it is Ready to ship / Verified. */
  function attn(o) { var k = keyOf(o); return !!o && (k === "ready" || k === "verified") && (o.needs_attention === true || o.missing_address === true); }
  /* The status pill, in My Purchases' pill set (ok, warn, mut, rej). */
  var PILLS = { review: ["warn", "Under review"], rejected: ["rej", "Rejected"], returned: ["rej", "Returned"], ready: ["ok", "Ready to ship"], shipped: ["ok", "Shipped"], delivered: ["ok", "Delivered"], verified: ["ok", "Verified"] };
  function pill(o) {
    if (attn(o)) return ["warn", "Needs attention"];
    return PILLS[keyOf(o)] || ["mut", ""];
  }
  /* One row of a details list: <div><dt>label</dt><dd>value</dd></div> (the My Purchases fold's own list). */
  function dd(label, value) { var r = h("div"), v = h("dd", "", value || "Not given"); add(r, h("dt", "", label), v); r.dd = v; return r; }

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
    return { dlg: dlg, close: close, title: function (text) { clear(dlg); var x = h("button", "po-x"); x.setAttribute("type", "button"); x.setAttribute("aria-label", "Close"); x.appendChild(icon(ICON.close, "2.2")); x.addEventListener("click", function () { close(true); }); var t = h("h2", "", text); t.setAttribute("id", "po-dh"); add(dlg, add(h("div", "po-dhead"), x, t)); } };
  }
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
          if (r.ok && r.data && r.data.member) { D.toast("Shipping details added"); delete S.addr[o.id]; px.close(false); S.details[o.id] = r.data; var i = S.rows.map(function (x) { return x.id; }).indexOf(o.id); if (i >= 0) S.rows[i] = rowOf(r.data, S.rows[i]); render(); return; }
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

  /* ---- loading ---- */
  function load(page, more) {
    var mine = ++token; S.busy = true; if (!more) { S.state = "loading"; S.open = {}; } render();
    return D.call("GET", "/sales/" + (page > 1 ? "?page=" + page : ""), null).then(function (r) {
      if (mine !== token || r.status === 401) return;
      S.busy = false;
      if (!r.ok || !r.data || !Array.isArray(r.data.rows)) { if (!more) S.state = "error"; render(); return; }
      S.rows = more ? S.rows.concat(r.data.rows) : r.data.rows; /* the server pages 10 at a time (page, has_more) */
      S.shipping = r.data.shipping_enabled === true; S.page = page; S.more = r.data.has_more === true; S.state = "ok";
      render();
    });
  }
  function toggle(id) {
    if (S.open[id]) { delete S.open[id]; render(); return; }
    S.open[id] = true; delete S.details[id]; render();
    var mine = token;
    D.call("GET", "/sales/" + encodeURIComponent(id) + "/", null).then(function (r) {
      if (mine !== token || r.status === 401 || !S.open[id]) return;
      S.details[id] = r.ok && r.data && r.data.member ? r.data : { error: true };
      render();
    });
  }

  /* ---- the card: My Purchases' own (article.mp-event, as pack-purchases.ts draws a purchase) ---- */
  function fold(o) {
    var d = S.details[o.id], box = h("div", "mp-fold");
    if (!d) { add(box, h("p", "mp-note", "Loading…")); return box; }
    if (d.error) { add(box, h("p", "mp-note", "We could not load this order. Try again."), act("Try again", function () { toggle(o.id); toggle(o.id); })); return box; }
    var m = d.member || {}, a = d.address && typeof d.address === "object" ? d.address : {}, dl = h("dl", "mp-dl"), p = pill(d), acts = h("div", "mp-event-bot");
    add(dl, dd("Order", d.number), dd("Placed", placed(d.placed_at)), dd("Package", pkgText(d)), dd("Total", peso(d.total)), dd("Status", p[1]));
    var mob = dd("Mobile", m.mobile), em = dd("Email", m.email);
    if (m.mobile_state === "pending") add(mob.dd, h("span", "", " (not yet verified)"));
    if (m.email_state === "pending") add(em.dd, h("span", "", " (not yet verified)"));
    add(dl, dd("Buyer", m.name), dd("Username", m.username), mob, em);
    /* ORDERS-DIST-FULL-DETAILS: the whole delivery address the backend sends: receiver, mobile, the address line, landmark. */
    if (!a.receiver_name && !a.line) add(dl, dd("Deliver to", "The buyer hasn't given a delivery address yet."));
    else {
      var line = [a.line, a.barangay, a.city, a.province, a.zip].filter(function (v) { return typeof v === "string" && v.trim(); }).join(", ");
      add(dl, dd("Deliver to", [a.receiver_name, a.receiver_mobile, line, a.landmark].filter(function (v) { return v; }).join(" · ")));
    }
    add(box, dl);
    if (d.missing_address === true && canAddAddress(o, d)) { var ab = act("Add shipping details", function (x) { addrDialog(o, x); }); ab.setAttribute("id", "ad-open-" + o.id); add(acts, ab); }
    if (OC() && canUpdateContact(o, d)) { var ob = act("Update", function (x) { contactDialog(o, x); }); ob.setAttribute("id", "ct-open-" + o.id); ob.setAttribute("aria-label", "Update the member's email or mobile number"); add(acts, ob); }
    if (acts.firstChild) add(box, acts);
    return box;
  }
  function card(o) {
    var p = pill(o), it = itemOf(o), on = !!S.open[o.id], a = h("article", "mp-event" + (p[0] === "rej" ? " mp-event-rej" : "")), top = h("div", "mp-event-top"), pl = h("span", "mp-pill mp-pill-" + p[0], p[1]), bot = h("div", "mp-event-bot");
    a.setAttribute("id", "sl-row-" + o.id);
    add(top, h("b", "", it ? it[1] : "Order"), pl, h("span", "mp-event-date", manila(o.placed_at, false)));
    add(a, top, h("div", "mp-event-mid", [o.number, o.member_name].filter(function (v) { return v; }).join(" · ")));
    if (attn(o) && o.missing_address === true) add(a, h("p", "mp-note", "This order has no shipping details yet. Open it to add them."));
    var tg = act(on ? "Hide details" : "View order", function () { toggle(o.id); });
    tg.setAttribute("aria-expanded", on ? "true" : "false");
    add(bot, h("span", "mp-amt", peso(o.total)), h("span", "mp-flex"), tg);
    add(a, bot);
    if (on) add(a, fold(o));
    return a;
  }

  /* ---- render ---- */
  function render() {
    var root = byId("po-body"); if (!root) return;
    clear(root); root.removeAttribute("aria-busy");
    /* ORDERS-MENU: this is the "Orders from your link" section of My Purchases (server-rendered hidden). It opens once the list is read and has an order; a member with none never sees it. */
    var sec = byId("orders-from-your-link");
    if (sec && S.state === "ok") {
      var none = !S.rows.length, was = sec.hidden;
      sec.hidden = none;
      if (was && !none && location.hash === "#orders-from-your-link" && sec.scrollIntoView) { try { sec.scrollIntoView(); } catch (e) { /* the page just stays where it is */ } }
    }
    if (S.state !== "ok") return; /* loading or failed: the section stays hidden */
    S.rows.forEach(function (o) { root.appendChild(card(o)); });
    if (S.more) {
      var more = act("Show more", function () { if (!S.busy) load(S.page + 1, true); });
      more.disabled = S.busy; root.appendChild(add(h("div", "mp-event-bot"), more));
    }
  }

  S = fresh(); load(1, false);
})();
