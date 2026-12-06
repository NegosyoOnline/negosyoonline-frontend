/* Payment problems of the store owner's Orders page (ClickUp z8uq9mqbda, subtask of z8uq9mbbkk; Coach Ed 2026-12-06 "Billing P5 remaining: A, owner" and "Billing admin plan OK").
   Xendit payments that need the owner's decision never sit in the Orders list (ORDERS-ONLY-PAID): the page shows a notice above the list only while there are some, and its Review
   button opens the panel drawn here. One card per problem the API sends (GET /sites/<id>/pack/payment-problems/, through the owner shim and proxy):
   a wrong amount, a buyer contact another member already uses, or a payment that arrived late. Each card offers the actions the API lists for it (recheck, accept, contact, close);
   every action asks for a typed reason (10 to 500 characters) and a confirm step, and sends the card's state_version (and event_id for a late payment).
   The page never decides a rule and never moves money: a refund is made in the owner's own Xendit dashboard and only recorded here. Every word from the API reaches the page through textContent only.
   store-pack-orders.js hands this file its helpers (create) and asks it for the notice and the panel. Plain ES5. */
(function () {
  var REASON_MIN = 10, REASON_MAX = 500, REF_MAX = 100;
  var CASES = { amount_mismatch: ["Wrong amount", "warn"], contact_conflict: ["Buyer contact taken", "warn"], late_payment: ["Late payment", "info"] };
  var ACTION_LABEL = { recheck: "Check Xendit again", accept: "Accept as paid", contact: "Fix buyer contact", close: "Close" };
  var OUTCOME_LABEL = { refunded: "Refunded in Xendit", not_collected: "Not collected" };
  var EVENT_LABEL = { placed: "Order placed", xendit_paid: "Paid with Xendit", xendit_expired: "Xendit payment expired", xendit_mismatch: "Xendit amount mismatch", xendit_paid_superseded: "Late Xendit payment",
    problem_rechecked: "Xendit checked again", problem_accepted: "Payment accepted", problem_contact_fixed: "Buyer contact fixed, payment accepted", problem_closed: "Payment closed", problem_late_refunded: "Late payment refunded" };
  var STALE = "This payment problem changed. The list was reloaded.";

  function peso(c) {
    if (typeof c !== "number" || !isFinite(c)) return "";
    var s = (Math.abs(c) / 100).toFixed(2).split("."), whole = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (c < 0 ? "-" : "") + "₱" + whole + "." + s[1];
  }
  function when(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return "";
    var o = {};
    try {
      new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    } catch (e) { return ""; }
    return o.day + " " + String(o.month || "").replace(/\.$/, "") + " " + o.year + ", " + o.hour + ":" + o.minute + " " + String(o.dayPeriod || "").toUpperCase().replace(/\./g, "");
  }
  function str(v) { return typeof v === "string" ? v : ""; }
  function plainKind(k) { var t = str(k).replace(/_/g, " ").trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : "Update"; }

  /* create(ctx): ctx = { D (the owner shim), shell (the page's pop-up), site (function: the site id), changed (function: the Orders list reloads), redraw (function: the page draws its notice again) }. */
  function create(ctx) {
    var D = ctx.D;
    var P = { count: 0, cards: [], state: "idle", flash: "", view: null, sx: null };

    function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
    function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
    function btn(label, cls, fn) { var b = h("button", "no-btn " + cls, label); b.setAttribute("type", "button"); if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
    function msg(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
    function path(tail) { return "/sites/" + ctx.site() + "/pack/payment-problems/" + (tail || ""); }
    function facts(rows) {
      var dl = h("dl", "po-facts");
      rows.forEach(function (r) { add(dl, h("dt", "", r[0]), h("dd", r[2] ? "is-bad" : "", r[1])); });
      return dl;
    }
    function field(label, node, id, err, hint) {
      var w = h("div", "po-field"), l = h("label", "", label); l.setAttribute("for", id); node.setAttribute("id", id);
      add(w, l, node);
      if (hint) add(w, h("p", "po-sub", hint));
      if (err) {
        var e = h("p", "po-error", err); e.setAttribute("id", id + "-err"); e.setAttribute("role", "alert");
        node.classList.add("is-bad"); node.setAttribute("aria-invalid", "true"); node.setAttribute("aria-describedby", id + "-err"); w.appendChild(e);
      }
      return w;
    }
    function alertP(text) { var e = h("p", "po-error", text); e.setAttribute("role", "alert"); return e; }
    function find(id, event) { return P.cards.filter(function (c) { return c.id === id && (event == null || c.event_id === event); })[0] || null; }

    /* ---- load ---- */
    function load() {
      return D.call("GET", path(), null, true).then(function (r) {
        if (r.status === 401) return;
        if (!r.ok || !r.data || !Array.isArray(r.data.cards)) { P.state = "error"; P.count = 0; P.cards = []; ctx.redraw(); paintPanel(); return; }
        P.cards = r.data.cards; P.count = typeof r.data.count === "number" ? r.data.count : r.data.cards.length; P.state = "ok";
        ctx.redraw(); paintPanel();
      });
    }

    /* ---- the notice above the Orders list: only while something needs a decision ---- */
    function notice() {
      if (P.state !== "ok" || !(P.count > 0)) return null;
      var box = h("section", "po-banner is-warn pp-notice"), txt = h("p", "", "");
      box.setAttribute("aria-label", "Payment problems");
      add(txt, h("strong", "", "Payment problems (" + P.count + ")"), document.createTextNode("Xendit payments that need your decision."));
      add(box, txt, btn("Review", "no-btn-primary", function (b) { open(b); }));
      return box;
    }

    /* ---- the panel ---- */
    function open(opener) {
      P.view = { mode: "list", shown: {} }; P.flash = ""; P.scrollKey = null;
      P.sx = ctx.shell(opener).wide();
      P.sx.dlg.classList.add("pp-dialog");
      paintPanel();
      var dlg = P.sx.dlg; dlg.setAttribute("tabindex", "-1"); if (dlg.focus) dlg.focus(); /* the pop-up itself, never a field */
    }
    function closeDlg() { if (P.sx) { P.sx.close(false); } P.sx = null; P.view = null; }
    function alive() { return P.sx && P.view && ctx.isOpen(P.sx.close); }
    function paintPanel() {
      if (!P.sx || !P.view) return;
      if (!ctx.isOpen(P.sx.close)) { P.sx = null; P.view = null; return; }
      var before = P.view;
      if (P.view.mode === "list") listView(); else actionView();
      if (P.view !== before || !P.sx) return; /* actionView sent us back to the list, which painted and reset the scroll itself */
      resetScroll();
    }
    /* a new view (list, action form, confirm step) opens at its top, whatever the last one was scrolled to */
    function resetScroll() {
      if (!P.sx || !P.view) return;
      var key = P.view.mode + ":" + (P.view.st ? P.view.st.step : "");
      if (P.scrollKey === key) return;
      P.scrollKey = key;
      if (P.sx.dlg) P.sx.dlg.scrollTop = 0;
    }

    function chip(c) { var k = CASES[c.case] || [plainKind(c.case), "info"]; return h("span", "pp-chip pp-chip-" + k[1], k[0]); }
    function eventLine(e) {
      var n = e && e.new && typeof e.new === "object" ? e.new : {}, bits = [];
      if (n.reason) bits.push("Reason: " + str(n.reason));
      if (n.xendit_reference) bits.push("Xendit reference: " + str(n.xendit_reference));
      if (!bits.length && typeof n.amount !== "undefined" && n.amount !== null && n.amount !== "") bits.push("Xendit reported " + str(String(n.amount)) + (n.currency ? " " + str(n.currency) : ""));
      return bits.join(" · ");
    }
    function historyList(c) {
      var ol = h("ol", "po-hist"), evs = Array.isArray(c.events) ? c.events : [];
      evs.forEach(function (e) {
        var li = h("li", "is-sent"), tm = h("time", "", when(e.created_at) + (e.actor_label ? " · " + e.actor_label : ""));
        add(li, h("strong", "", EVENT_LABEL[e.kind] || plainKind(e.kind)), h("span", "", eventLine(e)), tm); ol.appendChild(li);
      });
      if (!evs.length) ol.appendChild(h("li", "", "No history yet."));
      return ol;
    }
    function cardKey(c) { return c.id + ":" + (c.event_id == null ? "" : c.event_id); }
    function cardView(c) {
      var box = h("div", "po-card pp-card"), rep = c.reported || {}, head = h("div", "pp-card-head");
      var method = [str(rep.payment_method), str(rep.payment_channel)].filter(function (x) { return x; }).join(" · ");
      add(head, h("h3", "", "Order " + c.order_number), chip(c)); box.appendChild(head);
      add(box, h("p", "pp-problem", c.problem));
      add(box, facts([
        ["Placed", when(c.placed_at)],
        ["Buyer", c.buyer_name || ""],
        ["Mobile", c.buyer_mobile || ""],
        ["Email", c.buyer_email || ""],
        ["Order price", peso(c.price_centavos)],
        ["Xendit reported", typeof rep.amount_centavos === "number" ? peso(rep.amount_centavos) + (rep.currency && rep.currency !== "PHP" ? " " + rep.currency : "") : "not recorded", c.case === "amount_mismatch"],
        ["Paid with", method || "not recorded"],
        ["Xendit invoice", rep.invoice_id || "not recorded"]
      ]));
      var key = cardKey(c), on = !!P.view.shown[key], tg = btn(on ? "Hide history" : "Show history", "no-btn-ghost pp-hist-btn", function () { P.view.shown[key] = !on; paintPanel(); });
      tg.setAttribute("aria-expanded", on ? "true" : "false");
      add(box, tg); if (on) add(box, historyList(c));
      var acts = h("div", "po-actions pp-actions"), list = Array.isArray(c.actions) ? c.actions : [];
      list.forEach(function (a) {
        if (!ACTION_LABEL[a]) return;
        acts.appendChild(btn(ACTION_LABEL[a], a === "accept" ? "no-btn-primary" : "no-btn-ghost", function (b) { begin(c, a, b); }));
      });
      return add(box, acts);
    }
    function listView() {
      var sx = P.sx, dlg = sx.dlg;
      sx.title("Payment problems");
      dlg.classList.add("pp-dialog");
      add(dlg, h("p", "po-sub", "Xendit payments that need your decision. These orders stay out of your Orders list until they are paid."));
      if (P.flash) { var f = h("p", "pp-flash", P.flash); f.setAttribute("role", "status"); dlg.appendChild(f); }
      if (P.state === "error") { add(dlg, alertP("We could not load the payment problems. Try again."), btn("Try again", "no-btn-ghost", function () { load(); })); return; }
      if (!P.cards.length) { add(dlg, h("p", "po-sub", "Nothing needs your decision now.")); return; }
      P.cards.forEach(function (c) { dlg.appendChild(cardView(c)); });
    }

    /* ---- one action: a form, then a confirm step ---- */
    var OC = function () { return window.NOOrderContact || null; };
    function begin(c, action, opener) {
      var st = { id: c.id, event: c.event_id, action: action, step: 1, reason: "", ref: "", outcome: (c.close_outcomes && c.close_outcomes.length === 1) ? c.close_outcomes[0] : "", v: {}, errs: {}, fail: "", busy: false, opener: opener };
      P.view = { mode: "action", st: st, shown: P.view ? P.view.shown : {} }; P.flash = "";
      paintPanel();
    }
    function backToList(flash) { P.view = { mode: "list", shown: P.view ? P.view.shown : {} }; P.flash = flash || ""; paintPanel(); }
    function cleanReason(t) { return String(t || "").trim(); }
    function validate(c, st) {
      var e = {}, r = cleanReason(st.reason);
      if (r.length < REASON_MIN || r.length > REASON_MAX) e.reason = "Write a reason of at least " + REASON_MIN + " characters.";
      if (st.action === "close") {
        if (!st.outcome) e.outcome = "Choose what happened to the payment.";
        var ref = st.ref.trim(); if (!ref || ref.length > REF_MAX) e.xendit_reference = "Enter the Xendit reference.";
      }
      if (st.action === "contact" && st.F) {
        var ce = st.F.check(); delete ce.form;
        if (c.has_member) {
          if (!st.v.new_mobile || !String(st.v.new_mobile).replace(/\D/g, "")) ce.new_mobile = ce.new_mobile || "Enter the buyer's new mobile.";
          if (!st.v.new_email || !String(st.v.new_email).trim()) ce.new_email = ce.new_email || "Enter the buyer's new email.";
        } else if (!Object.keys(ce).length && !String(st.v.new_mobile || "").replace(/\D/g, "") && !String(st.v.new_email || "").trim()) {
          ce.form = "Enter the buyer's new mobile or email.";
        }
        Object.keys(ce).forEach(function (k) { e[k] = ce[k]; });
      }
      return e;
    }
    var INTRO = {
      recheck: "Reads the invoice from Xendit again. Nothing is charged or refunded.",
      accept: "Marks this order as paid although Xendit reported another amount. It then shows in your Orders list and the member can continue.",
      contact: "The buyer paid in full, but their mobile or email belongs to another member. Enter the buyer's correct contact; the order is then accepted as paid.",
      close: "Closes this payment problem. This page never moves money: refund the buyer in your own Xendit dashboard, then record it here."
    };
    function actionView() {
      var st = P.view.st, c = find(st.id, st.event), sx = P.sx, dlg = sx.dlg;
      if (!c) { backToList(STALE); return; }
      sx.title(ACTION_LABEL[st.action] + ", order " + c.order_number);
      dlg.classList.add("pp-dialog");
      if (st.step === 1) {
        add(dlg, h("p", "po-note-line", INTRO[st.action] || ""), facts([["Problem", c.problem]]));
        if (st.errs.form) dlg.appendChild(alertP(st.errs.form));
        if (st.action === "contact") {
          if (!OC()) { dlg.appendChild(alertP("The contact form is not available. Reload the page.")); return; }
          st.F = OC().build({ v: st.v, errs: st.errs, idFor: function (k) { return "pp-" + k; } });
          dlg.appendChild(st.F.node);
          if (c.has_member) add(dlg, h("p", "po-sub", "Both fields are needed: this member's old mobile and email were released."));
        }
        if (st.action === "close") {
          var outs = Array.isArray(c.close_outcomes) && c.close_outcomes.length ? c.close_outcomes : ["refunded"];
          if (outs.length > 1) {
            var sel = D.el("select", {});
            add(sel, D.el("option", { value: "" }, "Choose an outcome"));
            outs.forEach(function (o) { var op = D.el("option", { value: o }, OUTCOME_LABEL[o] || plainKind(o)); sel.appendChild(op); });
            sel.value = st.outcome; sel.addEventListener("change", function () { st.outcome = sel.value; delete st.errs.outcome; });
            add(dlg, field("Outcome", sel, "pp-outcome", st.errs.outcome));
            D.combo(sel, "Outcome", { blankEmpty: true }); /* the house dropdown, never the native select */
          } else add(dlg, facts([["Outcome", OUTCOME_LABEL[outs[0]] || plainKind(outs[0])]]));
          var ri = D.el("input", { type: "text", maxlength: String(REF_MAX), autocomplete: "off" }); ri.value = st.ref; ri.addEventListener("input", function () { st.ref = ri.value; });
          add(dlg, field("Xendit reference", ri, "pp-ref", st.errs.xendit_reference, "The reference of the Xendit refund, or of the payment you did not collect."));
        }
        var w = h("div", "po-other"), lab = h("label", "", "Reason"), ta = D.el("textarea", { id: "pp-reason", maxlength: String(REASON_MAX), rows: "3", "class": st.errs.reason ? "is-bad" : "" }), cnt = h("div", "po-count", st.reason.length + " of " + REASON_MAX);
        lab.setAttribute("for", "pp-reason"); ta.value = st.reason;
        if (st.errs.reason) { ta.setAttribute("aria-invalid", "true"); ta.setAttribute("aria-describedby", "pp-reason-err"); }
        ta.addEventListener("input", function () { st.reason = ta.value; cnt.textContent = st.reason.length + " of " + REASON_MAX; });
        add(w, lab, ta, cnt); dlg.appendChild(w);
        if (st.errs.reason) { var er = h("p", "po-error", st.errs.reason); er.setAttribute("id", "pp-reason-err"); er.setAttribute("role", "alert"); dlg.appendChild(er); }
        add(dlg, add(h("div", "po-actions"),
          btn("Back", "no-btn-ghost", function () { backToList(""); }),
          btn("Continue", "no-btn-primary", function () {
            st.errs = validate(c, st);
            if (!Object.keys(st.errs).length) { st.step = 2; st.fail = ""; }
            paintPanel();
            if (st.step === 1) { var bad = dlg.querySelector("[aria-invalid]"); if (bad && bad.focus) bad.focus(); }
          })));
      } else {
        var rows = [["Order", c.order_number], ["Action", ACTION_LABEL[st.action]]];
        if (st.action === "contact") {
          if (st.v.new_mobile && String(st.v.new_mobile).replace(/\D/g, "")) rows.push(["New mobile", "+63 " + st.v.new_mobile]);
          if (st.v.new_email && String(st.v.new_email).trim()) rows.push(["New email", String(st.v.new_email).trim()]);
        }
        if (st.action === "close") { rows.push(["Outcome", OUTCOME_LABEL[st.outcome] || plainKind(st.outcome)], ["Xendit reference", st.ref.trim()]); }
        rows.push(["Reason", cleanReason(st.reason)]);
        add(dlg, facts(rows));
        var note = st.action === "accept" ? "The order becomes paid and appears in your Orders list." : st.action === "close" ? (c.case === "late_payment" ? "The order itself does not change." : "This is final. The order cannot be reopened.") : st.action === "contact" ? "The order is accepted as paid once the contact is saved." : "Nothing is charged or refunded.";
        add(dlg, h("p", "po-note-line", note));
        if (st.fail) dlg.appendChild(alertP(st.fail));
        var go = btn("Confirm " + ACTION_LABEL[st.action], "no-btn-primary", function () { send(c, st, go); });
        add(dlg, add(h("div", "po-actions"), btn("Back", "no-btn-ghost", function () { st.step = 1; st.fail = ""; paintPanel(); }), go));
        if (st.busy) { go.setAttribute("aria-busy", "true"); go.disabled = true; }
      }
    }
    function bodyOf(c, st) {
      var b = { state_version: c.state_version, reason: cleanReason(st.reason) };
      if (st.action === "contact" && st.F) { var cb = st.F.body(); if (cb.new_mobile) b.new_mobile = cb.new_mobile; if (cb.new_email) b.new_email = cb.new_email; }
      if (st.action === "close") { b.outcome = st.outcome; b.xendit_reference = st.ref.trim(); if (c.event_id != null) b.event_id = c.event_id; }
      return b;
    }
    var DONE = { accept: "Payment accepted. The order is in your Orders list", contact: "Buyer contact saved and payment accepted", close: "Payment problem closed" };
    function toForm(st, errs) { st.errs = errs || {}; st.fail = ""; st.step = 1; }
    function send(c, st) {
      if (st.busy) return;
      st.busy = true; paintPanel();
      D.call("POST", path(encodeURIComponent(c.id) + "/" + st.action + "/"), bodyOf(c, st), true).then(function (r) {
        st.busy = false;
        if (r.status === 401) return;
        var code = r.data && r.data.code, f = (r.data && r.data.fields) || {};
        if (r.ok) {
          var d = r.data || {};
          if (st.action === "recheck" && d.resolved !== true) { D.toast("Nothing changed", "Xendit still reports the same payment."); P.flash = "Xendit still reports the same payment. Nothing changed."; }
          else if (st.action === "recheck") { D.toast("Xendit confirmed the payment. The order is in your Orders list"); P.flash = ""; }
          else { D.toast(DONE[st.action] || "Saved"); P.flash = ""; }
          var flash = P.flash;
          if (alive()) { P.view = { mode: "list", shown: P.view.shown }; P.flash = flash; } /* the list is the view while it reloads, so a card that is gone is no "stale" */
          return load().then(function () { ctx.changed(); if (!P.cards.length) { closeDlg(); return; } if (alive()) { P.flash = flash; paintPanel(); } });
        }
        if (r.status === 409 && code === "stale") {
          return load().then(function () { if (alive()) backToList(STALE); });
        }
        if (r.status === 409 && code === "contact_in_use") {
          toForm(st, { new_mobile: f.new_mobile, new_email: f.new_email, form: !f.new_mobile && !f.new_email ? msg(r, "That mobile or email is used by another member.") : "" }); paintPanel(); return;
        }
        if (r.status === 409) { /* wrong_status, wrong_case, contact_conflict: the server's own sentence, then the list shows the real state */
          var m = msg(r, "That cannot be done now. Reload and try again.");
          return load().then(function () { ctx.changed(); if (alive()) backToList(m); });
        }
        if (r.status === 400 || r.status === 422) {
          var errs = {};
          if (typeof f.reason === "string" && f.reason) errs.reason = f.reason;
          if (typeof f.xendit_reference === "string" && f.xendit_reference) errs.xendit_reference = f.xendit_reference;
          if (typeof f.outcome === "string" && f.outcome) errs.outcome = f.outcome;
          if (typeof f.new_mobile === "string" && f.new_mobile) errs.new_mobile = f.new_mobile;
          if (typeof f.new_email === "string" && f.new_email) errs.new_email = f.new_email;
          if (!Object.keys(errs).length) errs.form = msg(r, "Check the highlighted fields.");
          toForm(st, errs); paintPanel(); return;
        }
        st.fail = r.status === 503 || code === "xendit_unavailable" ? msg(r, "Xendit could not be reached. Try again in a moment.") : r.status === 429 ? "Too many tries. Wait a moment and try again." : msg(r, "We could not save that. Please try again.");
        paintPanel();
      });
    }

    return { load: load, notice: notice, open: open, state: P };
  }

  window.NOPaymentProblems = { create: create };
})();
