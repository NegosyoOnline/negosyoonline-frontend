/* The store owner's Overview in the Command Center (ClickUp z8uq9m92fv, step 2e). Ported from apps/dash/public/assets/js/dashboard.js (the Overview only: greeting header, kpiTiles,
   needsAction, monitoring, moneyToWatch, topProducts, traffic). The dash has no Overview data API yet (its load() draws from an empty payload), so mount() first draws the same empty figures the dash shows today ("Not yet", "-", 0), then asks POST /overview/ (ClickUp z8uq9muqqw) and render(body, data) redraws from {store, kpis}.
   Left out on purpose: the onboarding popup and setup flow, the trial strip, the referral card, routing, billing-only mode.
   Every word reaches the page through textContent only. Plain ES5, no inline script. */
(function () {
  var NEEDS_LINK = "/dashboard/store-orders/"; /* the store's Orders page of this member dashboard (the dash's /orders/ card) */
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function num(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function peso(v) { v = num(v); return v === null ? null : "₱" + v.toLocaleString("en-PH", { maximumFractionDigits: 0 }); }
  function obj(v) { return v && typeof v === "object" ? v : {}; }
  function cnt(v) { v = num(v); return v === null ? 0 : v; }
  function whole(v) { return cnt(v).toLocaleString("en-PH", { maximumFractionDigits: 0 }); }
  function rate(a, b) { if (num(a) === null || num(b) === null) return "-"; return (b > 0 ? a / b * 100 : 0).toFixed(1) + "%"; }

  function greeting(first) {
    var word;
    try {
      var hour = parseInt(new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", hourCycle: "h23" }).format(new Date()), 10);
      if (isNaN(hour)) throw new Error("hour");
      word = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    } catch (e) { word = "Welcome"; }
    first = String(first || "").trim();
    return first ? word + ", " + first : word;
  }

  function needsAction(k) {
    var n = obj(k.needs_action);
    var items = [
      ["payments_to_review", "Payments to review", "Verify receipt first", NEEDS_LINK, "amber"],
      ["ready_to_fulfill", "Ready to book", "Payment checks passed", NEEDS_LINK, "blue"],
      ["withdrawals_to_pay", "Pending Withdrawal", "Send disbursement", "", "red"],
      ["member_registrations", "Member registrations", "Registration still pending", "", "blue"]
    ];
    var total = 0, seen = 0;
    items.forEach(function (it) { var c = num(n[it[0]]); if (c !== null) { total += c; seen++; } });
    var card = el("section", { "class": "dash-card ov-need", "aria-labelledby": "h-need" });
    var head = el("div", { "class": "ov-need-head" });
    head.appendChild(el("h2", { id: "h-need" }, "Needs action"));
    if (seen === items.length && total > 0) head.appendChild(el("span", { "class": "ov-pill", "aria-label": total + " items need action" }, String(total)));
    card.appendChild(head);
    card.appendChild(el("p", { "class": "ov-sub" }, "Items that can delay payments, delivery or member service"));
    var grid = el("div", { "class": "ov-need-grid" });
    items.forEach(function (it) {
      var c = num(n[it[0]]);
      var a = it[3] ? el("a", { "class": "ov-need-item ov-" + it[4], href: it[3] }) : el("div", { "class": "ov-need-item ov-" + it[4] });
      a.appendChild(el("span", { "class": "ov-need-num" }, c === null ? "-" : String(c)));
      var t = el("span", { "class": "ov-need-txt" });
      t.appendChild(el("strong", {}, it[1]));
      t.appendChild(el("span", {}, c === null ? "Not yet" : it[2]));
      a.appendChild(t);
      grid.appendChild(a);
    });
    card.appendChild(grid);
    return card;
  }

  function kpiTiles(k) {
    var sales = obj(k.verified_sales), placed = obj(k.orders_placed), back = obj(k.fulfillment_backlog), owed = obj(k.member_earnings_owed);
    var pct = num(sales.change_pct);
    var pctText = pct === null ? "" : (pct >= 0 ? "+" : "−") + Math.abs(Math.round(pct)) + "% vs last month";
    var tiles = [
      ["green", "Verified sales", peso(sales.amount), "This month", pctText, pct !== null && pct < 0 ? "down" : "up"],
      ["blue", "Orders placed", num(placed.month) === null ? "0" : String(placed.month), "This month", num(placed.today) > 0 ? "+" + placed.today + " today" : "", "up"],
      ["amber", "Fulfillment backlog", num(back.count) === null ? "0" : String(back.count), "Orders eligible to ship now", "", ""],
      ["red", "Member earnings owed", peso(owed.amount), "Available and unpaid", "", ""]
    ];
    var row = el("div", { "class": "ov-kpis" });
    tiles.forEach(function (t) {
      var c = el("section", { "class": "ov-kpi ov-" + t[0] });
      c.appendChild(el("h2", {}, t[1]));
      c.appendChild(el("p", { "class": "ov-kpi-val" + (t[2] === null ? " ov-kpi-none" : "") }, t[2] === null ? "Not yet" : t[2]));
      if (t[2] !== null) {
        var note = el("p", { "class": "ov-kpi-note" }, t[3]);
        if (t[4]) { note.appendChild(el("span", { "aria-hidden": "true" }, " · ")); note.appendChild(el("span", { "class": "ov-" + (t[5] || "muted") }, t[4])); }
        c.appendChild(note);
      }
      row.appendChild(c);
    });
    return row;
  }

  function monitoring(k) {
    var m = obj(k.monitoring), weekly = Array.isArray(m.weekly) && m.weekly.length === 7 ? m.weekly.map(num) : null;
    var total = num(m.week_total);
    var card = el("section", { "class": "dash-card ov-mon", "aria-labelledby": "h-mon" });
    var head = el("div", { "class": "ov-mon-head" });
    var tile = el("span", { "class": "ov-mon-ico", "aria-hidden": "true" });
    var ht = el("div", { "class": "ov-mon-title" });
    ht.appendChild(el("h2", { id: "h-mon" }, "Order Monitoring"));
    ht.appendChild(el("p", {}, "Track your weekly customer order activity."));
    head.appendChild(tile); head.appendChild(ht);
    head.appendChild(el("p", { "class": "ov-mon-total" }, total === null ? "Not yet" : total + (total === 1 ? " order this week" : " orders this week")));
    card.appendChild(head);
    var chips = el("div", { "class": "ov-chips" });
    [["for_booking", "For Booking", "amber"], ["for_pickup", "For Pickup", "violet"], ["shipping", "Shipping", "blue"], ["delivered", "Delivered", "grey"]].forEach(function (c) {
      var v = num(m[c[0]]);
      var chipEl = el("div", { "class": "ov-chip" });
      chipEl.appendChild(el("span", { "class": "ov-dot ov-" + c[2], "aria-hidden": "true" }));
      var t = el("span", { "class": "ov-chip-txt" });
      t.appendChild(el("strong", {}, v === null ? "-" : String(v)));
      t.appendChild(el("span", {}, c[1]));
      chipEl.appendChild(t);
      chips.appendChild(chipEl);
    });
    card.appendChild(chips);
    card.appendChild(el("p", { "class": "ov-week-label" }, "Weekly Orders · Sun to Sat"));
    var chart = el("div", { "class": "ov-chart" });
    if (!weekly) {
      chart.appendChild(el("p", { "class": "ov-chart-none" }, "Not yet"));
    } else {
      var max = Math.max.apply(null, weekly.map(function (x) { return x || 0; }));
      chart.setAttribute("role", "img");
      chart.setAttribute("aria-label", "Orders per day this week: " + DAYS.map(function (d, i) { return d + " " + (weekly[i] || 0); }).join(", "));
      DAYS.forEach(function (d, i) {
        var v = weekly[i] || 0, col = el("div", { "class": "ov-bar-col", "aria-hidden": "true" });
        col.appendChild(el("span", { "class": "ov-bar-n" }, v > 0 ? String(v) : ""));
        var bar = el("span", { "class": "ov-bar" + (v > 0 ? "" : " ov-bar-zero") });
        if (v > 0) bar.style.height = Math.max(8, Math.round(v / max * 64)) + "px";
        col.appendChild(bar);
        col.appendChild(el("span", { "class": "ov-bar-d" }, d));
        chart.appendChild(col);
      });
    }
    card.appendChild(chart);
    return card;
  }

  function moneyToWatch(k) {
    var m = obj(k.money_to_watch), pay = obj(m.payment_proofs), cod = obj(m.cod_remittance), pend = obj(m.pending_member_earnings);
    function orders(o, tail) { var c = num(o.orders); return c === null ? "" : c + (c === 1 ? " order" : " orders") + tail; }
    var rows = [
      ["Payment proofs awaiting review", (num(pay.orders) === null ? "0 orders · Not verified" : orders(pay, " · Not verified")), peso(pay.amount), "amber"],
      ["COD remittance to confirm", (num(cod.amount) === null ? "Not yet" : num(cod.orders) === null ? "" : cod.orders + " delivered product " + (cod.orders === 1 ? "order" : "orders")), peso(cod.amount), "amber", true],
      ["Pending member earnings", (num(pend.amount) === null ? "Not yet" : "Not yet available for withdrawal"), peso(pend.amount), "blue", true]
    ];
    var card = el("section", { "class": "dash-card ov-money", "aria-labelledby": "h-money" });
    card.appendChild(el("h2", { id: "h-money" }, "Money to watch"));
    card.appendChild(el("p", { "class": "ov-sub" }, "Amounts still needing a separate step"));
    var list = el("ul", { "class": "ov-money-list" });
    rows.forEach(function (r) {
      var li = el("li", {});
      var l = el("div", {});
      l.appendChild(el("strong", {}, r[0]));
      if (r[1]) l.appendChild(el("span", {}, r[1]));
      li.appendChild(l);
      li.appendChild(el("span", { "class": "ov-amt ov-" + r[3] }, r[2] === null ? (r[4] ? "-" : "₱0") : r[2])); /* a null COD or pending amount has no source yet: "-", never ₱0 (r[4]); zero stays ₱0 */
      list.appendChild(li);
    });
    card.appendChild(list);
    return card;
  }

  function topProducts(k) {
    var t = obj(k.top_products), items = Array.isArray(t.items) ? t.items.slice(0, 5) : [];
    var card = el("section", { "class": "dash-card ov-mon ov-tp", "aria-labelledby": "h-tp" });
    var head = el("div", { "class": "ov-mon-head" });
    var ht = el("div", { "class": "ov-mon-title" });
    ht.appendChild(el("h2", { id: "h-tp" }, "Top products this month"));
    ht.appendChild(el("p", {}, "Your best sellers by units sold."));
    head.appendChild(ht);
    card.appendChild(head);
    var table = el("table", { "class": "ov-tp-table" });
    var hr = el("tr", {});
    [["Product", ""], ["Units", "ov-num"], ["Sales", "ov-num"]].forEach(function (c) { hr.appendChild(el("th", { scope: "col", "class": c[1] }, c[0])); });
    var th = el("thead", {}); th.appendChild(hr); table.appendChild(th);
    var tb = el("tbody", {});
    items.forEach(function (it, i) {
      it = obj(it);
      var tr = el("tr", {}), first = el("td", {}), cell = el("div", { "class": "ov-tp-name" });
      cell.appendChild(el("span", { "class": "ov-rank ov-rank-" + (i + 1), "aria-hidden": "true" }, String(i + 1)));
      cell.appendChild(el("span", {}, typeof it.name === "string" ? it.name : ""));
      first.appendChild(cell);
      tr.appendChild(first);
      tr.appendChild(el("td", { "class": "ov-num" }, whole(it.units)));
      tr.appendChild(el("td", { "class": "ov-num" }, peso(it.sales) || "₱0"));
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    card.appendChild(table);
    if (!items.length) card.appendChild(el("p", { "class": "ov-tp-none" }, "No sales yet this month."));
    return card;
  }

  function traffic(k) {
    var t = obj(k.traffic);
    var rows = [["Store visits", t.store_visits], ["Product views", t.product_views], ["Reached checkout", t.reached_checkout], ["Orders", t.orders]];
    var max = Math.max.apply(null, rows.map(function (r) { return cnt(r[1]); }));
    var card = el("section", { "class": "dash-card ov-money ov-tr", "aria-labelledby": "h-tr" });
    card.appendChild(el("h2", { id: "h-tr" }, "Traffic and conversion"));
    card.appendChild(el("p", { "class": "ov-sub" }, "From your public storefront this month"));
    var list = el("ul", { "class": "ov-tr-list" });
    rows.forEach(function (r) {
      var v = cnt(r[1]), li = el("li", {});
      li.appendChild(el("span", { "class": "ov-tr-lbl" }, r[0]));
      var track = el("span", { "class": "ov-tr-track", "aria-hidden": "true" }), fill = el("span", { "class": "ov-tr-fill" });
      fill.style.width = max > 0 && v / max >= 0.02 ? (v / max * 100) + "%" : "0%"; /* under 2% a bar is only a dot, so the number alone carries it */
      track.appendChild(fill); li.appendChild(track);
      li.appendChild(el("strong", {}, num(r[1]) === null ? "-" : whole(v))); /* a null figure has no source: "-" and an empty bar; only a server number shows as a number */
      list.appendChild(li);
    });
    card.appendChild(list);
    var conv = el("div", { "class": "ov-tr-conv" });
    [["Visit to order", rate(t.orders, t.store_visits)], ["Checkout to order", rate(t.orders, t.reached_checkout)]].forEach(function (c) {
      var d = el("div", {});
      d.appendChild(el("span", {}, c[0]));
      d.appendChild(el("strong", {}, c[1]));
      conv.appendChild(d);
    });
    card.appendChild(conv);
    card.appendChild(el("p", { "class": "ov-tr-note" }, "Checkout means a visitor reached the Shipping Address step. Visits are counted once per visitor each day."));
    return card;
  }

  function render(body, data) {
    body.textContent = "";
    /* the eyebrow is "Overview"; with data.store.name (a string) it is "Overview · <name>", set as text only */
    var name = obj(obj(data).store).name;
    if (eyebrowEl) eyebrowEl.textContent = typeof name === "string" && name.trim() ? "Overview · " + name.trim() : "Overview";
    var k = obj(obj(data).kpis), wrap = el("div", { "class": "ov-stack" });
    wrap.appendChild(kpiTiles(k));
    wrap.appendChild(needsAction(k));
    var bottom = el("div", { "class": "ov-bottom" });
    bottom.appendChild(monitoring(k));
    bottom.appendChild(moneyToWatch(k));
    wrap.appendChild(bottom);
    var lower = el("div", { "class": "ov-bottom" });
    lower.appendChild(topProducts(k));
    lower.appendChild(traffic(k));
    wrap.appendChild(lower);
    body.appendChild(wrap);
    body.removeAttribute("aria-busy");
  }

  var rootEl = null;
  var eyebrowEl = null;
  function unmount() {
    token++;
    if (rootEl && rootEl.parentNode) rootEl.parentNode.removeChild(rootEl);
    rootEl = null; eyebrowEl = null;
  }
  var token = 0; /* each mount and unmount bumps it, so a late answer of an older mount is dropped */
  /* mount(panel, { D }): draws into the Command Center's #phq-overview-panel at once from the empty payload, then asks the owner API (POST /overview/ through D.call, the storefront
     proxy) and redraws from the whole answer {store, kpis}. Any failure, or no D.call, keeps the empty state. Safe to call again (it unmounts first). */
  function mount(panel, ctx) {
    unmount();
    if (!panel) return;
    var mine = token;
    rootEl = el("div", { "class": "co-ov", id: "co-ov-root" });
    var head = el("header", { "class": "view-head" });
    eyebrowEl = el("p", { "class": "dash-eyebrow" }, "Overview");
    head.appendChild(eyebrowEl);
    head.appendChild(el("h2", { id: "h-overview" }, greeting("")));
    rootEl.appendChild(head);
    var body = el("div", { id: "ov-body" });
    rootEl.appendChild(body);
    panel.appendChild(rootEl);
    render(body, {});
    var D = ctx && ctx.D;
    if (!D || typeof D.call !== "function") return;
    var ask;
    try { ask = D.call("POST", "/overview/", {}); } catch (e) { return; }
    Promise.resolve(ask).then(function (r) {
      if (mine !== token || !rootEl || !r || !r.ok || !r.data || typeof r.data.kpis !== "object" || r.data.kpis === null) return;
      render(body, r.data);
    }, function () { /* the empty state stays */ });
  }

  window.NOStoreOverview = { mount: mount, unmount: unmount, render: render, greeting: greeting };
})();
