/* The store owner's Overview in the Command Center (ClickUp z8uq9m92fv, step 2e; redesigned by z8uq9muqqw, H69-FIX-1, payload v2: 4 KPI tiles, Needs action, Order pipeline, Daily sales, Top products, per-funnel Traffic). Ported from apps/dash/public/assets/js/dashboard.js. The dash has no Overview data API yet (its load() draws from an empty payload), so mount() first draws the same empty figures the dash shows today ("Not yet", "-", 0), then asks POST /overview/ (ClickUp z8uq9muqqw) and render(body, data) redraws from {store, kpis}.
   Left out on purpose: the onboarding popup and setup flow, the trial strip, the referral card, routing, billing-only mode.
   Every word reaches the page through textContent only. Plain ES5, no inline script. */
(function () {
  var ORDERS = "/dashboard/command-center/", INBOX = "/dashboard/partnership/store-inbox/"; /* the owner pages of this member dashboard; the Command Center's Orders item (#orders) opens the card named by ?filter=, the Inbox its unread view by ?unread=1 */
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

  /* ---- Overview cards, payload v2 (ClickUp z8uq9muqqw + z8uq9muqnv, H69-FIX-1). The same text is in the Command Center (storefronts store-overview.js) and the dash (dashboard.js); only `cfg` differs:
     cfg.needs (the four Needs action cards), cfg.upload (true in the Command Center only), cfg.uploadUrl, cfg.listRead() (a promise of {ok, data}), cfg.refresh() (asks the figures again), cfg.toast(title, sub, kind).
     "This is a team site": nothing here shows earnings, withdrawals, COD or money to watch. Every word reaches the page through textContent only. ---- */
  function overviewCards(el, cfg) {
    var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function s(v) { return typeof v === "string" ? v : ""; }
    function dayLabel(iso) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(iso)), i = m ? parseInt(m[2], 10) - 1 : -1;
      return i < 0 || i > 11 ? "" : MONTHS[i] + " " + parseInt(m[3], 10);
    }
    function pct1(v) { v = num(v); return v === null ? "-" : v.toFixed(1) + "%"; }
    function card(cls, labelled) { return el("section", { "class": "dash-card " + cls, "aria-labelledby": labelled }); }

    /* a small pop-up: Escape, the × and a click outside close it; focus goes back to what opened it */
    function dialog(title, opener) {
      var back = el("div", { "class": "ov-modal" });
      var box = el("div", { "class": "ov-modal-box", role: "dialog", "aria-modal": "true", "aria-label": title, tabindex: "-1" });
      var head = el("div", { "class": "ov-modal-head" });
      head.appendChild(el("h2", {}, title));
      var x = el("button", { "class": "ov-modal-x", type: "button", "aria-label": "Close" }, "×");
      head.appendChild(x); box.appendChild(head);
      var body = el("div", { "class": "ov-modal-body" });
      box.appendChild(body); back.appendChild(box);
      function onKey(e) { if (e && e.key === "Escape") close(); }
      function close() {
        if (document.removeEventListener) document.removeEventListener("keydown", onKey);
        if (back.parentNode) back.parentNode.removeChild(back);
        if (opener && opener.focus) opener.focus();
      }
      x.addEventListener("click", close);
      back.addEventListener("click", function (e) { if (e && e.target === back) close(); });
      if (document.addEventListener) document.addEventListener("keydown", onKey);
      /* inside the page's own .sms-app (the Command Center's sheet is scoped to it); one pop-up at a time */
      var host = (opener && opener.closest && opener.closest(".sms-app")) || document.body;
      Array.prototype.slice.call(host.querySelectorAll ? host.querySelectorAll("div") : []).forEach(function (n) { if (n.classList && n.classList.contains("ov-modal") && n.parentNode) n.parentNode.removeChild(n); });
      host.appendChild(back);
      if (box.focus) box.focus();
      return { body: body, close: close };
    }

    function uploadDialog(opener, label) {
      var dlg = dialog("Upload the " + label + " list", opener), body = dlg.body;
      body.appendChild(el("p", { "class": "ov-modal-note" }, "Upload the order report (.xlsx or .csv) from your dashboard. Members whose CV adds up to 15 or more are on the SNS list. It replaces the SNS list."));
      var pick = el("input", { type: "file", accept: ".xlsx,.csv", "class": "ov-file", "aria-label": "Choose the " + label + " list" });
      body.appendChild(pick);
      var status = el("p", { "class": "ov-modal-status", role: "status" });
      var go = el("button", { "class": "no-btn no-btn-primary", type: "button" }, "Choose file");
      var row = el("div", { "class": "ov-modal-actions" });
      row.appendChild(go); body.appendChild(row); body.appendChild(status);
      /* one action: the click opens the chooser at once (nothing before pick.click()); choosing a file uploads it. Cancelling the chooser does nothing. */
      go.addEventListener("click", function () { pick.click(); });
      pick.addEventListener("change", function () {
        var f = pick.files && pick.files[0];
        if (!f) return;
        if (!/\.(xlsx|csv)$/i.test(f.name || "")) { status.textContent = "That is not a .xlsx or .csv file."; pick.value = ""; return; }
        go.disabled = true; go.setAttribute("aria-busy", "true"); status.textContent = "Uploading " + f.name + "…";
        var fd = new FormData(); fd.append("file", f, f.name);
        fetch(cfg.uploadUrl, { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: fd }).then(function (r) {
          if (r.status === 401) { location.replace("/"); return; }
          return r.json().catch(function () { return {}; }).then(function (data) {
            data = obj(data);
            if (r.ok && num(data.matched) !== null) { uploaded(dlg, data, label); cfg.refresh(); return; }
            var e = obj(data.error); /* the server's own sentence, as given */
            status.textContent = s(e.message) || "We could not read that file. Please try again.";
            go.disabled = false; go.removeAttribute("aria-busy"); pick.value = "";
          });
        }, function () { status.textContent = "We could not reach the server. Please check your connection and try again."; go.disabled = false; go.removeAttribute("aria-busy"); pick.value = ""; });
      });
    }
    /* "N members matched · N legacy subscribers matched · N not found." matched_legacy is missing on an older API: read as 0 */
    function snsCounts(data) {
      var m = cnt(data.matched), l = cnt(data.matched_legacy), n = cnt(data.not_found);
      return whole(m) + (m === 1 ? " member" : " members") + " matched · " + whole(l) + (l === 1 ? " legacy subscriber" : " legacy subscribers") + " matched · " + whole(n) + " not found.";
    }
    function uploaded(dlg, data, label) {
      var b = dlg.body; b.textContent = "";
      b.appendChild(el("p", { "class": "ov-modal-note" }, "The " + (s(data.month_label) || label) + " list is saved."));
      b.appendChild(el("p", { "class": "ov-modal-status" }, snsCounts(data)));
      var pr = obj(data.products), prn = Array.isArray(pr.items) ? pr.items.length : num(pr.items), prm = (Array.isArray(pr.months) ? pr.months : []).filter(function (m) { return !!monthName(m); }).sort().pop();
      if (prn > 0 && prm) b.appendChild(el("p", { "class": "ov-modal-status" }, "Top products updated for " + monthName(prm)));
      var rows = Array.isArray(data.unmatched_rows) ? data.unmatched_rows.filter(function (n) { return num(n) !== null; }) : [];
      if (rows.length) b.appendChild(el("p", { "class": "ov-modal-note" }, "Rows not found: " + rows.join(", ") + (num(data.not_found) > rows.length ? " and more." : ".")));
      var done = el("button", { "class": "no-btn no-btn-primary", type: "button" }, "Close");
      done.addEventListener("click", dlg.close);
      var row = el("div", { "class": "ov-modal-actions" }); row.appendChild(done); b.appendChild(row);
    }

    function listDialog(opener, label) {
      var dlg = dialog("Members who SNS last month", opener), body = dlg.body;
      var sub = el("p", { "class": "ov-modal-note" }, label);
      body.appendChild(sub);
      var list = el("div", { "class": "ov-sns-list" }, "Loading…");
      body.appendChild(list);
      var ask; try { ask = cfg.listRead(); } catch (e) { ask = Promise.resolve(null); }
      Promise.resolve(ask).then(function (r) {
        list.textContent = "";
        var d = r && r.ok ? obj(r.data) : null;
        if (!d) { list.textContent = "We could not load the list. Please try again."; return; }
        var up = dayLabel(d.uploaded_at);
        sub.textContent = (s(d.month_label) || label) + (up ? " · Uploaded " + up : "");
        var items = Array.isArray(d.items) ? d.items : [];
        if (!items.length) { list.textContent = "No members on this list."; return; }
        var ul = el("ul", { "class": "ov-sns-ul" });
        items.forEach(function (it) {
          it = obj(it);
          var li = el("li", {});
          var nm = el("strong", {}, s(it.name));
          if (it.legacy === true) nm.appendChild(el("span", { "class": "ov-legacy-tag" }, "Legacy"));
          li.appendChild(nm);
          if (s(it.username)) li.appendChild(el("span", {}, s(it.username)));
          ul.appendChild(li);
        });
        list.appendChild(ul);
      }, function () { list.textContent = "We could not load the list. Please try again."; });
    }

    function snsTile(sns) {
      sns = obj(sns);
      var label = s(sns.month_label) || "last month", count = num(sns.count);
      var c = el("section", { "class": "ov-kpi ov-blue ov-sns" });
      c.appendChild(el("h2", {}, "Members who SNS last month"));
      function link(text, cls, fn) { var b = el("button", { "class": cls, type: "button" }, text); b.addEventListener("click", function () { fn(b); }); return b; }
      if (count === null) {
        c.appendChild(el("p", { "class": "ov-kpi-val ov-kpi-none" }, "Not uploaded"));
        if (cfg.upload) c.appendChild(link("Upload the " + label + " list", "ov-link", function (b) { uploadDialog(b, label); }));
        else c.appendChild(el("p", { "class": "ov-kpi-note" }, label));
        return c;
      }
      var val = el("button", { "class": "ov-kpi-val ov-kpi-btn", type: "button", "aria-label": whole(count) + " members, open the " + label + " list" }, whole(count));
      val.addEventListener("click", function () { listDialog(val, label); });
      c.appendChild(val);
      var note = el("p", { "class": "ov-kpi-note" }, label + " · ");
      note.appendChild(link("View list", "ov-link ov-link-inline", function (b) { listDialog(b, label); }));
      c.appendChild(note);
      if (cfg.upload) c.appendChild(link("Replace list", "ov-link ov-link-sm", function (b) { uploadDialog(b, label); }));
      return c;
    }

    function kpiTiles(k) {
      var sales = obj(k.gross_sales), members = obj(k.new_members), orders = obj(k.total_orders);
      var pct = num(sales.change_pct);
      var pctText = pct === null ? "" : (pct >= 0 ? "+" : "−") + Math.abs(Math.round(pct)) + "% vs last month";
      var tiles = [
        ["green", "Gross Sales", peso(sales.amount), "This month", pctText, pct !== null && pct < 0 ? "down" : "up"],
        ["blue", "New Members", num(members.count) === null ? null : whole(members.count), "This month", "", ""],
        ["amber", "Total Orders", num(orders.count) === null ? null : whole(orders.count), "Placed this month", "", ""]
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
      row.appendChild(snsTile(k.sns_last_month));
      return row;
    }

    function needsAction(k) {
      var n = obj(k.needs_action), items = cfg.needs;
      var total = 0, seen = 0;
      items.forEach(function (it) { var c = num(n[it.key]); if (c !== null) { total += c; seen++; } });
      var box = card("ov-need", "h-need");
      var head = el("div", { "class": "ov-need-head" });
      head.appendChild(el("h2", { id: "h-need" }, "Needs action"));
      if (seen === items.length && total > 0) head.appendChild(el("span", { "class": "ov-pill", "aria-label": total + " items need action" }, String(total)));
      box.appendChild(head);
      box.appendChild(el("p", { "class": "ov-sub" }, "Items that can delay payments, delivery or member service"));
      var grid = el("div", { "class": "ov-need-grid" });
      items.forEach(function (it) {
        var c = num(n[it.key]);
        var attrs = { "class": "ov-need-item ov-" + it.tone, href: it.href };
        Object.keys(it.attrs || {}).forEach(function (a) { attrs[a] = it.attrs[a]; });
        var a = el("a", attrs);
        a.appendChild(el("span", { "class": "ov-need-num" }, c === null ? "-" : String(c)));
        var t = el("span", { "class": "ov-need-txt" });
        t.appendChild(el("strong", {}, it.label));
        t.appendChild(el("span", {}, c === null ? "Not yet" : it.sub));
        a.appendChild(t);
        grid.appendChild(a);
      });
      box.appendChild(grid);
      if (cfg.linked) cfg.linked(grid);
      return box;
    }

    /* Order pipeline · live (port of the TWC Order pipeline card): a bar per stage; gold is the owner's move, blue the courier's */
    function pipelineCard(k) {
      var p = obj(k.pipeline), mon = s(p.month_label) || "This month";
      var rows = [["for_booking", "For booking", true], ["shipping", "Shipping", false],
        ["delivered_month", "Delivered", false], ["rejected_rts_month", "Rejected / RTS", false]];
      var max = Math.max.apply(null, rows.map(function (r) { return cnt(p[r[0]]); }));
      var box = card("ov-pipe-card", "h-pipe");
      box.appendChild(el("h2", { id: "h-pipe", "class": "ov-card-title" }, "Order pipeline · " + mon));
      var list = el("ul", { "class": "ov-pipe" });
      rows.forEach(function (r) {
        var v = num(p[r[0]]), li = el("li", { "class": "ov-pipe-row" });
        li.appendChild(el("span", { "class": "ov-pipe-lab" }, r[1]));
        var track = el("span", { "class": "ov-pipe-bar", "aria-hidden": "true" }), fill = el("i", { "class": r[2] ? "ov-gold-bar" : "" });
        fill.style.width = v !== null && max > 0 && v > 0 ? Math.max(3, Math.round(v / max * 100)) + "%" : "0%";
        track.appendChild(fill); li.appendChild(track);
        li.appendChild(el("strong", { "class": "ov-pipe-n" }, v === null ? "-" : whole(v)));
        list.appendChild(li);
      });
      box.appendChild(list);
      box.appendChild(el("p", { "class": "ov-pipe-legend" }, "Gold = your move (book). Blue = courier."));
      var rate = num(p.return_rate_pct), rr = el("p", { "class": "ov-return-rate" }, "Return / rejection rate this month: ");
      rr.appendChild(el("strong", {}, rate === null ? "—" : rate.toFixed(1) + "%"));
      box.appendChild(rr);
      return box;
    }

    /* Daily sales — last 30 days (port of the TWC bar chart): today gold, days with no sales a faint tint */
    function dailyCard(k) {
      var d = obj(k.daily_sales), days = Array.isArray(d.days) ? d.days : [], total = num(d.total);
      var box = card("ov-daily", "h-daily");
      var head = el("div", { "class": "ov-card-head" });
      head.appendChild(el("h2", { id: "h-daily", "class": "ov-card-title" }, "Daily sales — last 30 days"));
      if (total !== null && total > 0) head.appendChild(el("span", { "class": "ov-total-pill" }, peso(total) + " total"));
      box.appendChild(head);
      if (!(total > 0) || !days.length) { box.appendChild(el("p", { "class": "ov-empty" }, "No sales yet — your last 30 days will chart here.")); return box; }
      var wrap = el("div", { "class": "ov-chart-wrap" });
      var bars = el("div", { "class": "ov-bars", role: "img", "aria-label": "Daily sales for the last " + days.length + " days, " + peso(total) + " in total" });
      /* One tooltip for the whole chart (the native title waits too long): shown at once on hover, on a tap for touch, kept inside the chart's width */
      var tip = el("div", { "class": "ov-tip", "aria-hidden": "true" });
      function showTip(b, text) {
        tip.textContent = text; tip.classList.add("ov-tip-on");
        var w = tip.offsetWidth || 0, max = wrap.clientWidth || 0, left = (b.offsetLeft || 0) + (b.offsetWidth || 0) / 2;
        if (max > 0) left = Math.min(Math.max(left, w / 2), Math.max(max - w / 2, w / 2));
        tip.style.left = left + "px";
        tip.style.bottom = Math.max((wrap.clientHeight || 0) - (b.offsetTop || 0) + 6, 0) + "px";
      }
      function hideTip() { tip.classList.remove("ov-tip-on"); }
      days.forEach(function (x, i) {
        x = obj(x);
        var amt = num(x.amount) || 0, p = num(x.pct) || 0, text = dayLabel(x.date) + " — " + (amt > 0 ? (peso(amt) || "₱0") : "No sales");
        var b = el("i", { "class": i === days.length - 1 ? "ov-today" : amt > 0 ? "ov-hi" : "", "aria-hidden": "true" });
        b.style.height = Math.max(amt > 0 ? 4 : 2, p) + "%";
        ["pointerenter", "pointermove", "pointerdown"].forEach(function (t) { b.addEventListener(t, function () { showTip(b, text); }); });
        b.addEventListener("pointerleave", function (e) { if (!e || e.pointerType !== "touch") hideTip(); });
        bars.appendChild(b);
      });
      wrap.appendChild(bars); wrap.appendChild(tip);
      document.addEventListener("pointerdown", function onAway(e) {
        if (wrap.isConnected === false) { document.removeEventListener("pointerdown", onAway); return; }
        var t = e && e.target;
        if (!(t && t.parentNode === bars)) hideTip();
      });
      box.appendChild(wrap);
      var axis = el("div", { "class": "ov-axis" });
      axis.appendChild(el("span", {}, dayLabel(d.start) || dayLabel(obj(days[0]).date)));
      axis.appendChild(el("span", {}, dayLabel(obj(days[days.length - 1]).date)));
      box.appendChild(axis);
      var lg = el("div", { "class": "ov-legend" });
      [["blue", "Daily sales"], ["gold", "Today"], ["tint", "No sales"]].forEach(function (g) {
        var sp = el("span", {}); sp.appendChild(el("b", { "class": "ov-lg-" + g[0], "aria-hidden": "true" })); sp.appendChild(el("span", {}, g[1])); lg.appendChild(sp);
      });
      box.appendChild(lg);
      return box;
    }

    /* Traffic: one block per funnel from the payload; the names are the payload's own */
    function funnelsCard(k) {
      var fs = Array.isArray(k.funnels) ? k.funnels : [];
      var box = card("ov-money ov-tr", "h-tr");
      box.appendChild(el("h2", { id: "h-tr" }, "Traffic and conversion"));
      box.appendChild(el("p", { "class": "ov-sub" }, "From your public pages this month"));
      if (!fs.length) box.appendChild(el("p", { "class": "ov-tp-none" }, "No visits yet this month."));
      fs.forEach(function (f) {
        f = obj(f);
        var blk = el("div", { "class": "ov-funnel" });
        blk.appendChild(el("h3", {}, s(f.name)));
        var rows = [["Landing", f.landing], ["Checkout", f.checkout], ["Purchased", f.purchased]];
        var max = Math.max.apply(null, rows.map(function (r) { return cnt(r[1]); }));
        var list = el("ul", { "class": "ov-tr-list" });
        rows.forEach(function (r) {
          var v = cnt(r[1]), li = el("li", {});
          li.appendChild(el("span", { "class": "ov-tr-lbl" }, r[0]));
          var track = el("span", { "class": "ov-tr-track", "aria-hidden": "true" }), fill = el("span", { "class": "ov-tr-fill" });
          fill.style.width = max > 0 && v / max >= 0.02 ? (v / max * 100) + "%" : "0%";
          track.appendChild(fill); li.appendChild(track);
          li.appendChild(el("strong", {}, num(r[1]) === null ? "-" : whole(v)));
          list.appendChild(li);
        });
        blk.appendChild(list);
        var conv = el("div", { "class": "ov-tr-conv" });
        [["Landing to purchased", pct1(f.landing_to_purchased_pct)], ["Checkout to purchased", pct1(f.checkout_to_purchased_pct)]].forEach(function (c) {
          var dv = el("div", {}); dv.appendChild(el("span", {}, c[0])); dv.appendChild(el("strong", {}, c[1])); conv.appendChild(dv);
        });
        blk.appendChild(conv);
        box.appendChild(blk);
      });
      box.appendChild(el("p", { "class": "ov-tr-note" }, "Counted once per visitor. Purchased means the visitor placed an order."));
      return box;
    }

    return { kpiTiles: kpiTiles, needsAction: needsAction, pipelineCard: pipelineCard, dailyCard: dailyCard, funnelsCard: funnelsCard, uploadDialog: uploadDialog, listDialog: listDialog };
  }

  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  /* "2026-11" -> "November 2026"; anything else -> "" */
  function monthName(m) {
    var x = typeof m === "string" ? /^(\d{4})-(\d{2})$/.exec(m) : null;
    return x && +x[2] >= 1 && +x[2] <= 12 ? MONTHS[+x[2] - 1] + " " + x[1] : "";
  }
  /* an ISO time -> "Dec 1" on the Manila calendar; "" when unreadable */
  function manilaDay(iso) {
    var d = typeof iso === "string" ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return "";
    try { return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric" }).format(d); } catch (e) { return ""; }
  }

  /* Top products (ClickUp z8uq9mvk4d): source "sns" = the uploaded SNS file's totals for month_label (units + orders; peso only as a flagged estimate);
     anything else (source "orders" or absent on an older API) = today's verified-order figures (units + sales). */
  function topProducts(k) {
    var t = obj(k.top_products), items = Array.isArray(t.items) ? t.items.slice(0, 5) : [];
    var sns = t.source === "sns" && items.length > 0;
    var est = sns && items.some(function (it) { return obj(it).estimate === true; });
    var month = sns ? (typeof t.month_label === "string" && t.month_label ? t.month_label : monthName(t.month)) : "";
    var card = el("section", { "class": "dash-card ov-mon ov-tp", "aria-labelledby": "h-tp" });
    var head = el("div", { "class": "ov-mon-head" });
    var ht = el("div", { "class": "ov-mon-title" });
    ht.appendChild(el("h2", { id: "h-tp" }, sns ? (month ? "Top products · " + month : "Top products") : "Top products this month"));
    ht.appendChild(el("p", {}, sns ? "Your best sellers, one row per SKU." : "Your best sellers by units sold."));
    if (sns) { var day = manilaDay(t.uploaded_at); ht.appendChild(el("p", { "class": "ov-tp-src" }, day ? "From your SNS file, uploaded " + day : "From your SNS file")); }
    head.appendChild(ht);
    card.appendChild(head);
    var table = el("table", { "class": "ov-tp-table" });
    var hr = el("tr", {});
    (sns ? (est ? [["Product", ""], ["Sold", "ov-num"], ["Orders", "ov-num"], ["Sales", "ov-num"]] : [["Product", ""], ["Sold", "ov-num"], ["Orders", "ov-num"]]) : [["Product", ""], ["Units", "ov-num"], ["Sales", "ov-num"]]).forEach(function (c) { hr.appendChild(el("th", { scope: "col", "class": c[1] }, c[0])); });
    var th = el("thead", {}); th.appendChild(hr); table.appendChild(th);
    var tb = el("tbody", {});
    items.forEach(function (it, i) {
      it = obj(it);
      var tr = el("tr", {}), first = el("td", {}), cell = el("div", { "class": "ov-tp-name" });
      cell.appendChild(el("span", { "class": "ov-rank ov-rank-" + (i + 1), "aria-hidden": "true" }, String(i + 1)));
      cell.appendChild(el("span", {}, typeof it.name === "string" ? it.name : ""));
      first.appendChild(cell);
      tr.appendChild(first);
      if (sns) {
        var u = cnt(it.units), o = cnt(it.orders);
        tr.appendChild(el("td", { "class": "ov-num" }, whole(u) + " sold"));
        tr.appendChild(el("td", { "class": "ov-num" }, whole(o) + (o === 1 ? " order" : " orders")));
        if (est) tr.appendChild(el("td", { "class": "ov-num" }, peso(it.sales) ? "≈" + peso(it.sales) : "-"));
      } else {
        tr.appendChild(el("td", { "class": "ov-num" }, whole(it.units)));
        tr.appendChild(el("td", { "class": "ov-num" }, peso(it.sales) || "₱0"));
      }
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    card.appendChild(table);
    if (est) card.appendChild(el("p", { "class": "ov-tp-est" }, "Peso amounts are estimates (split by units)"));
    if (!items.length) card.appendChild(el("p", { "class": "ov-tp-none" }, "No sales yet this month."));
    return card;
  }

  function render(body, data) {
    body.textContent = "";
    /* the eyebrow is "Overview"; with data.store.name (a string) it is "Overview · <name>", set as text only */
    var name = obj(obj(data).store).name;
    if (eyebrowEl) eyebrowEl.textContent = typeof name === "string" && name.trim() ? "Overview · " + name.trim() : "Overview";
    var k = obj(obj(data).kpis), wrap = el("div", { "class": "ov-stack" });
    wrap.appendChild(cards.kpiTiles(k));
    wrap.appendChild(cards.needsAction(k));
    var mid = el("div", { "class": "ov-bottom" });
    mid.appendChild(cards.dailyCard(k));
    mid.appendChild(cards.pipelineCard(k));
    wrap.appendChild(mid);
    var lower = el("div", { "class": "ov-bottom" });
    lower.appendChild(topProducts(k));
    lower.appendChild(cards.funnelsCard(k));
    wrap.appendChild(lower);
    body.appendChild(wrap);
    body.removeAttribute("aria-busy");
  }

  var NEEDS = [
    { key: "payments_to_review", label: "Payments to review", sub: "Verify receipt first", href: ORDERS + "?filter=review#orders", tone: "amber" },
    { key: "member_registrations", label: "Members registration", sub: "Registration still pending", href: ORDERS + "?filter=needs_attention#orders", tone: "blue" },
    { key: "ready_to_book", label: "Ready to book", sub: "Payment checks passed", href: ORDERS + "?filter=ready#orders", tone: "blue" },
    { key: "unread_messages", label: "Unread messages", sub: "Members are waiting for a reply", href: INBOX + "?unread=1", tone: "amber" }
  ];
  var cards = overviewCards(el, { needs: NEEDS, upload: true, uploadUrl: "", listRead: function () { return Promise.resolve(null); }, refresh: function () {} });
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
    function load() {
      var ask;
      try { ask = D.call("POST", "/overview/", {}); } catch (e) { return; }
      Promise.resolve(ask).then(function (r) {
        if (mine !== token || !rootEl || !r || !r.ok || !r.data || typeof r.data.kpis !== "object" || r.data.kpis === null) return;
        render(body, r.data);
      }, function () { /* the empty state stays */ });
    }
    /* the SNS list: the file goes to the proxy as multipart (POST /overview/sns/), the list is read with POST /overview/sns/list/; the tiles are drawn again after an upload */
    cards = overviewCards(el, { needs: NEEDS, upload: true, uploadUrl: typeof D.url === "function" ? D.url("/overview/sns/") : "", refresh: load,
      listRead: function () { return D.call("POST", "/overview/sns/list/", {}); } });
    render(body, {});
    load();
  }

  window.NOStoreOverview = { mount: mount, unmount: unmount, render: render, greeting: greeting };
})();
