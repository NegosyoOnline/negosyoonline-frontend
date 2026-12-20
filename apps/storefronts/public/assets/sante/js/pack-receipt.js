/* This storefront's own file: the My Purchases receipt modal (ClickUp z8uq9mpxgr), after TWCinc's _receipt_card.html and the
   "View receipt" opener in purchases.js. A click on [data-mp-receipt="<order_number>"] draws that order's receipt from the page's
   <script type="application/json" id="mp-receipts"> block into the modal shell (src/views/sante/pack-receipt.ts) and opens it.
   Esc, the X and the backdrop close it; Tab stays inside; focus returns to the button. Every value goes in with textContent.
   Nothing is fetched, and no purchase action is offered. Print is window.print() with the print rules of pack-receipt.css.

   The JSON block maps order_number to (money is text like "1,488.00" or "FREE", or a number; dates are ISO or ready text):
   { number, placed_at, payment_status, status, method, received_from,
     items: [{ name, qty, unit_price, line_total }], subtotal, shipping, discount, total,
     ship_to: { name, phone, address }, courier, tracking }   (the names My Purchases emits, src/views/sante/pack-purchases.ts) */
(function () {
  "use strict";
  var OK = { verified: 1, paid: 1 };
  var WARN = { pending: 1, under_review: 1, awaiting_payment: 1 };
  var BAD = { rejected: 1, failed: 1 };
  var TAX_NOTE = "This acknowledgment receipt is not a BIR-registered Official Receipt and is not valid for input tax purposes.";
  var opener = null;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.setAttribute("class", cls);
    if (text !== undefined && text !== null && text !== "") n.textContent = String(text);
    return n;
  }
  function has(v) { return v !== undefined && v !== null && String(v) !== ""; }

  /* "₱1,488.00" from a number or numeric text; text that is not a number ("FREE") is shown as it is. */
  function money(v) {
    if (!has(v)) return "";
    var s = String(v).trim().replace(/^[₱]\s*/, "");
    var n = Number(s.replace(/,/g, ""));
    if (s !== "" && isFinite(n)) return "₱" + n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return s;
  }

  /* "4 December 2026 · 2:00 PM" in Manila time, from ISO text; anything else is shown as given. */
  function when(v) {
    if (!has(v)) return "";
    var d = new Date(v);
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(v)) || isNaN(d.getTime())) return String(v);
    var parts = {};
    new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })
      .formatToParts(d).forEach(function (p) { parts[p.type] = p.value; });
    return parts.day + " " + parts.month + " " + parts.year + " · " + parts.hour + ":" + parts.minute + " " + String(parts.dayPeriod || "").toUpperCase();
  }

  function field(label, value, cls) {
    var f = el("div", "mp-rc-field" + (cls ? " " + cls : ""));
    f.appendChild(el("span", "", label));
    f.appendChild(typeof value === "string" ? el("b", "", value) : value);
    return f;
  }

  function pill(r) {
    var key = String(r.payment_status || "");
    var cls = OK[key] ? "mp-pill-ok" : WARN[key] ? "mp-pill-warn" : BAD[key] ? "mp-pill-rej" : "mp-pill-mut";
    var label = r.status || (OK[key] ? "Paid" : key ? key.replace(/_/g, " ") : "");
    return has(label) ? el("span", "mp-pill " + cls, label) : null;
  }

  function line(label, value, cls) {
    var row = el("div", "mp-rc-line" + (cls ? " " + cls : ""));
    row.appendChild(el("span", "", label));
    row.appendChild(el("b", "", value));
    return row;
  }

  /* The card: head, rule, body (stamp, fields, items, totals), foot with the tax note and Print. */
  function card(r) {
    var paid = !!OK[String(r.payment_status || "")];
    var root = el("div", "mp-receipt");

    var head = el("div", "mp-rc-head");
    var co = el("div", "mp-rc-co");
    co.appendChild(el("b", "", "Santé"));
    co.appendChild(el("span", "", "ACKNOWLEDGMENT RECEIPT"));
    head.appendChild(co);
    var no = el("div", "mp-rc-no");
    no.appendChild(el("span", "", "Order No."));
    no.appendChild(el("b", "", r.number));
    head.appendChild(no);
    root.appendChild(head);
    root.appendChild(el("div", "mp-rc-rule"));

    var body = el("div", "mp-rc-body");
    var grid = el("div", "mp-rc-grid");
    if (has(r.received_from)) grid.appendChild(field("Received from", r.received_from));
    if (has(r.placed_at)) grid.appendChild(field("Date placed", when(r.placed_at)));
    if (has(r.method)) grid.appendChild(field("Payment method", r.method));
    var p = pill(r);
    if (p) {
      var sf = field("Status", p);
      /* the PAID stamp sits in the Status field, beside the Paid pill, so it never covers another value (MYPURCHASES-FIX-4) */
      if (paid) { sf.className += " mp-rc-field-stamped"; sf.appendChild(el("div", "mp-rc-stamp", "PAID")); }
      grid.appendChild(sf);
    } else if (paid) body.appendChild(el("div", "mp-rc-stamp", "PAID"));
    body.appendChild(grid);

    (r.items || []).forEach(function (it) {
      var row = el("div", "mp-rc-item");
      var left = el("div");
      left.appendChild(el("b", "", it.name));
      var sub = [];
      if (has(it.qty)) sub.push("Qty " + it.qty);
      if (has(it.unit_price)) sub.push("× " + money(it.unit_price));
      if (sub.length) left.appendChild(el("span", "", sub.join(" ")));
      row.appendChild(left);
      row.appendChild(el("div", "mp-rc-amt", money(has(it.line_total) ? it.line_total : it.unit_price)));
      body.appendChild(row);
    });

    var sums = el("div", "mp-rc-sums");
    if (has(r.subtotal)) sums.appendChild(line("Subtotal", money(r.subtotal)));
    if (has(r.shipping)) sums.appendChild(line("Shipping", money(r.shipping)));
    if (has(r.discount) && Number(String(r.discount).replace(/[^0-9.]/g, "")) !== 0) sums.appendChild(line("Discount", "\u2212" + money(String(r.discount).replace(/^[-\u2212]\s*/, ""))));
    if (sums.children && sums.children.length) body.appendChild(sums);

    var total = el("div", "mp-rc-total");
    total.appendChild(el("span", "", paid ? "Total paid" : "Total"));
    total.appendChild(el("b", "", money(r.total)));
    body.appendChild(total);

    var st = r.ship_to || {};
    if (has(st.address) || has(st.phone) || has(r.tracking)) {
      var ship = el("div", "mp-rc-ship");
      if (has(st.address)) ship.appendChild(field("Ship to", st.address));
      if (has(st.phone)) ship.appendChild(field("Phone", st.phone));
      if (has(r.tracking)) ship.appendChild(field("Tracking", (has(r.courier) ? r.courier + " · " : "") + r.tracking));
      body.appendChild(ship);
    }
    root.appendChild(body);

    var foot = el("div", "mp-rc-foot");
    var notes = el("div", "mp-rc-notes");
    notes.appendChild(el("p", "mp-rc-taxnote", TAX_NOTE));
    foot.appendChild(notes);
    var print = el("button", "mp-rc-print", "Print");
    print.setAttribute("type", "button");
    print.setAttribute("data-mp-rcm-print", "");
    foot.appendChild(print);
    root.appendChild(foot);
    return root;
  }

  function readData() {
    var tag = document.getElementById("mp-receipts");
    if (!tag) return {};
    try { var d = JSON.parse(tag.textContent); return d && typeof d === "object" ? d : {}; } catch { return {}; }
  }

  function parts() {
    return { root: document.getElementById("mp-rcm"), body: document.getElementById("mp-rcm-body"), x: document.getElementById("mp-rcm-x"), dialog: document.getElementById("mp-rcm-dialog") };
  }
  function isOpen(m) { return !!m.root && !m.root.hidden; }

  function open(number, button) {
    var m = parts();
    if (!m.root || !m.body) return;
    var data = readData();
    var r = Object.prototype.hasOwnProperty.call(data, number) ? data[number] : null;
    while (m.body.firstChild) m.body.removeChild(m.body.firstChild);
    if (r && typeof r === "object") {
      if (!has(r.number)) r.number = number;
      m.body.appendChild(card(r));
    } else {
      m.body.appendChild(el("div", "mp-rcm-error", "Sorry, we couldn’t load this receipt. Please close it and try again."));
    }
    opener = button || null;
    m.root.hidden = false;
    document.body.classList.add("mp-rcm-open");
    if (m.x) m.x.focus();
  }

  function close() {
    var m = parts();
    if (!isOpen(m)) return;
    m.root.hidden = true;
    document.body.classList.remove("mp-rcm-open");
    var back = opener;
    opener = null;
    if (back && typeof back.focus === "function") back.focus();
  }

  /* Tab and Shift+Tab stay on the X and Print (the only two controls of the card). */
  function trap(e, m) {
    var print = null;
    var all = m.dialog && m.dialog.querySelectorAll ? m.dialog.querySelectorAll("[data-mp-rcm-print]") : [];
    if (all && all.length) print = all[0];
    var order = print ? [m.x, print] : [m.x];
    var at = order.indexOf(document.activeElement);
    var next;
    if (at < 0) next = e.shiftKey ? order[order.length - 1] : order[0];
    else if (e.shiftKey) next = order[(at - 1 + order.length) % order.length];
    else next = order[(at + 1) % order.length];
    e.preventDefault();
    if (next && typeof next.focus === "function") next.focus();
  }

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-mp-receipt],[data-mp-rcm-close],[data-mp-rcm-print]") : null;
    if (!t) return;
    if (t.hasAttribute("data-mp-rcm-print")) { window.print(); return; }
    if (t.hasAttribute("data-mp-rcm-close")) { close(); return; }
    e.preventDefault();
    open(t.getAttribute("data-mp-receipt"), t);
  });

  document.addEventListener("keydown", function (e) {
    var m = parts();
    if (!isOpen(m)) return;
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key === "Tab") trap(e, m);
  });
})();
