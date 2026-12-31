/* A member's orders from their link are cards of My Purchases' own timeline, drawn on the server (src/views/sante/pack-purchases.ts, ORDERS-MENU-MYPURCHASES-LAYOUT, Coach Ed 2026-12-20). This script does the three things the page cannot:
   it loads the buyer's contact and the full delivery address into a card's Details when they open (the backend's POST member/sales/{id}/, apps/members/api_member_sales.py, through this storefront's proxy /dashboard/sales/api/,
   window.NOOwner, owner-dash.js, reads the address from data-owner-api), and it runs the two writes in the Details: "Add shipping details" (ORDERS-ADD-SHIPPING-WHO, for an order that has no delivery address) and the contact's
   Update (the member's email or mobile). There is not one control that changes an order's status: no Approve, Reject, ship or register. The details have the order, the member's details and the full delivery address the backend sends
   (all unmasked, ORDERS-DIST-FULL-DETAILS), nothing more. Every word from an answer reaches the page through textContent only. Plain ES5. */
(function () {
  var D = window.NOOwner;
  if (!D) return;
  var ICON = { close: "M6 6l12 12M18 6L6 18" };
  var S = { rows: {}, addr: {}, contact: {} }, token = 0;

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  /* The no-btn classes are the pop-ups' own (the dialogs sit in the .sms-app host). */
  function btn(label, cls, fn) { var b = h("button", "no-btn " + cls, label); b.setAttribute("type", "button"); if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
  function icon(d, w) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", w || "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    p.setAttribute("d", d); s.appendChild(p); return s;
  }
  /* One row of a details list: <div><dt>label</dt><dd>value</dd></div> (the My Purchases fold's own list). */
  function dd(label, value) { var r = h("div"), v = h("dd", "", value || "Not given"); add(r, h("dt", "", label), v); r.dd = v; return r; }

  /* ---- Add shipping details (ORDERS-ADD-SHIPPING-WHO, ClickUp z8uq9mq7zw): same fields and checks as the owner's form and the buyer's address step. ---- */
  var STALE = "This order changed. Reload it and try again.";
  function OA() { return window.NOOrderAddress || null; } /* order-address.js: the form fields, the Province / City / Barangay picker and the checks (the buyer form's) */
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
    var d = o.detail || o; delete S.addr[o.id]; var st = addrState(o.id), px = popup(opener);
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
          if (r.ok && r.data && r.data.member) { D.toast("Shipping details added"); delete S.addr[o.id]; px.close(false); addressAdded(o, r.data); return; }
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
      var F = OC().build({ v: st.v, errs: st.errs, idFor: function (k) { return "ct-" + k + "-" + o.id; }, D: D });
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
            return D.call("GET", "/sales/" + encodeURIComponent(o.id) + "/", null).then(function (g) { if (mine === token && g.ok && g.data && g.data.member) fill(o, g.data); });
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


  /* ---- the cards ---- */
  var NO_ADDRESS_NOTE = /^This order has no shipping details yet/;
  function peekAll(sel) { return document.querySelectorAll(sel) || []; }
  function setPill(o, cls, label) { var p = o.el.querySelector(".mp-pill"); if (!p) return; p.setAttribute("class", "mp-pill mp-pill-" + cls); p.textContent = label; }
  /* The buyer's contact and the whole delivery address the backend sends, added to the card's Details list (replaced on every load). */
  function fill(o, d) {
    var dl = o.el.querySelector(".mp-dl"), note = o.el.querySelector("[data-sl-load]"), m = d.member || {}, a = d.address && typeof d.address === "object" ? d.address : {};
    o.detail = d; o.loaded = true;
    if (typeof d.state_version === "number") o.state_version = d.state_version;
    if (note) { note.hidden = true; }
    (o.extra || []).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    o.extra = [];
    if (dl) {
      var mob = dd("Mobile", m.mobile), em = dd("Email", m.email), rows = [dd("Username", m.username), mob, em];
      if (m.mobile_state === "pending") add(mob.dd, h("span", "", " (not yet verified)"));
      if (m.email_state === "pending") add(em.dd, h("span", "", " (not yet verified)"));
      /* ORDERS-DIST-FULL-DETAILS: the whole delivery address the backend sends: receiver, mobile, the address line, landmark. */
      if (!a.receiver_name && !a.line) rows.push(dd("Deliver to", "The buyer hasn't given a delivery address yet."));
      else {
        var line = [a.line, a.barangay, a.city, a.province, a.zip].filter(function (v) { return typeof v === "string" && v.trim(); }).join(", ");
        rows.push(dd("Deliver to", [a.receiver_name, a.receiver_mobile, line, a.landmark].filter(function (v) { return v; }).join(" \u00b7 ")));
      }
      rows.forEach(function (r) { add(dl, r); o.extra.push(r); });
    }
    /* The actions follow what the backend says now: an address on file ends Add shipping details; the contact Update follows contact_update_allowed (else the status). */
    var addB = o.el.querySelector("[data-sl-add]"), upB = o.el.querySelector("[data-sl-update]");
    if (addB && d.missing_address !== true && addB.parentNode) addB.parentNode.removeChild(addB);
    if (upB && !canUpdateContact(o, d) && upB.parentNode) upB.parentNode.removeChild(upB);
  }
  function loadDetail(o) {
    var note = o.el.querySelector("[data-sl-load]"), mine = token;
    if (note) { note.textContent = "Loading the buyer's contact and delivery address\u2026"; note.hidden = false; }
    D.call("GET", "/sales/" + encodeURIComponent(o.id) + "/", null).then(function (r) {
      if (mine !== token || r.status === 401) return;
      if (r.ok && r.data && r.data.member) { fill(o, r.data); return; }
      if (note) { note.textContent = "We could not load the buyer's details. Close Details and open them again to retry."; note.hidden = false; }
    });
  }
  /* Add shipping details saved: the Details show the address, and the card stops saying it needs shipping details. */
  function addressAdded(o, d) {
    fill(o, d);
    if (d.needs_attention !== true) {
      var p = o.el.querySelector(".mp-pill");
      if (p && p.textContent === "Needs attention" && p.parentNode) p.parentNode.removeChild(p); /* paid orders show no pill (MYPURCHASES-FIX-4) */
    }
    var n = o.el.querySelector(".mp-note");
    if (n && NO_ADDRESS_NOTE.test(n.textContent) && n.parentNode) n.parentNode.removeChild(n);
  }
  function wire(el) {
    var o = { el: el, id: el.getAttribute("data-sl-id"), number: el.getAttribute("data-sl-number") || "", status: el.getAttribute("data-sl-status") || "", state_version: Number(el.getAttribute("data-sl-state")), loaded: false, detail: null, extra: [] };
    if (!o.id) return;
    if (isNaN(o.state_version) || el.getAttribute("data-sl-state") === "") o.state_version = undefined;
    S.rows[o.id] = o;
    var fold = el.querySelector(".mp-fold"), addB = el.querySelector("[data-sl-add]"), upB = el.querySelector("[data-sl-update]");
    if (fold) fold.addEventListener("toggle", function () { if (fold.open && !o.loaded) loadDetail(o); });
    if (addB) addB.addEventListener("click", function () { addrDialog(o, addB); });
    if (upB) upB.addEventListener("click", function () { if (OC()) contactDialog(o, upB); });
    if (fold && fold.open) loadDetail(o);
  }
  var cards = peekAll("article[data-sl-id]");
  for (var i = 0; i < cards.length; i++) wire(cards[i]);
})();
