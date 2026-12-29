/* store-email-schedule.js: the Schedule tab of the store owner's Email Marketing page in the Santé Dashboard (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU). The look is the Schedule SMS tab's:
   the list of scheduled emails (date and time in Manila time, subject, status) with Edit and Cancel until the start, and a primary "Schedule email" button above it that opens the same compose form
   as the Bulk tab (store-email-bulk.js, with a date and a time, house dropdowns, Manila time, at most 30 days ahead). Routes: GET email/bulk/ (the scheduled ones are those with state "scheduled"),
   GET email/bulk/{id}/ (the saved subject and message for Edit), POST email/bulk/{id}/update/ and POST email/bulk/{id}/cancel/, both for a scheduled batch only. It asks window.NOOwner, so every
   call goes to this storefront's own proxy and never to Django. Every word from the API reaches the page through textContent only. Plain ES5.
   Exposes window.NOStoreEmailSchedule { screen(host, ui) }. */
(function (root) {
  "use strict";

  var BU = root.NOStoreEmailBulk && root.NOStoreEmailBulk.util;
  function base(site) { return "/sites/" + site + "/email/bulk/"; }

  function screen(host, ui) {
    var D = ui.D, h = ui.h, add = ui.add, b0 = base(ui.site), NB = root.NOStoreEmailBulk;
    var st = { view: "list", items: [], next: null, loading: true, failed: false, dead: false, confirm: null, note: "", form: null, acted: 0 };
    var lim = root.NOInboxLimit && root.NOInboxLimit.keeper(); /* the combined page's read limit; null for every other store */
    function stop() { st.dead = true; if (lim) lim.stop(); if (st.form) { st.form.stop(); st.form = null; } }
    function aliveRes(res) { return !st.dead && !(res && res.status === 401); }
    function toast(title, sub, kind) { if (D.toast) D.toast(title, sub || "", kind); }
    function blocked() { var s = ui.sender ? ui.sender() : null; return !!s && s.ready === false; }
    /* The list holds scheduled and past batches together, so read pages (100 at a time) and follow next_cursor until it ends or 20 scheduled emails are found (the most a store can have). */
    function load(cursor, reset) {
      if (reset) { st.loading = true; st.failed = false; }
      var found = [], pages = 0, acted = st.acted;
      function page(cur) {
        D.call("GET", b0 + (cur ? "?limit=100&cursor=" + encodeURIComponent(cur) : "?limit=100"), null, true).then(function (res) {
          if (!aliveRes(res) || acted !== st.acted) return; /* asked before a change was answered: older than what is shown */
          if (res.status === 404) { stop(); ui.gone(); return; }
          if (lim && lim.hit(res)) {
            st.loading = false; st.failed = true; st.why = lim.words(res); if (st.items.length) lim.say(res);
            lim.later("list", function () { if (!st.dead) load(null, true); });
            if (st.view === "list") draw();
            return;
          }
          if (!res.ok) { st.loading = false; st.failed = true; if (st.view === "list") draw(); return; }
          if (lim) lim.ok("list");
          st.why = "";
          pages++;
          found = found.concat(BU.itemsOf(res.data).filter(function (b) { return b.state === "scheduled"; }));
          var nx = res.data && typeof res.data.next === "string" && res.data.next ? res.data.next : res.data && typeof res.data.next_cursor === "string" && res.data.next_cursor ? res.data.next_cursor : null;
          if (nx && found.length < 20 && pages < 50) { page(nx); return; }
          found.sort(function (a, c) { return String(a.scheduled_at || "") < String(c.scheduled_at || "") ? -1 : 1; });
          st.loading = false; st.failed = false; st.items = found; st.next = null;
          if (st.view === "list") draw();
        });
      }
      page(cursor || null);
    }
    /* Combined page only: what was just answered shows at once, also when the list cannot be read. `row` null: it is no longer scheduled. */
    function answered(id, row) {
      if (!lim) return;
      lim.hush(); st.acted++;
      var old = st.items.filter(function (x) { return x.id === id; })[0];
      if (!row || (row.state && row.state !== "scheduled")) { st.items = st.items.filter(function (x) { return x.id !== id; }); return; }
      var next = Object.assign({ state: "scheduled" }, old || {}, row);
      if (next.id) st.items = lim.put(st.items, next, function (x) { return String(x.scheduled_at || "") > String(next.scheduled_at || ""); });
    }
    function draw() {
      if (st.dead || st.view !== "list") return;
      ui.clear(host); host.classList.remove("is-hide-phone"); host.setAttribute("aria-label", "Schedule email");
      var body = h("div", "ib-bk ib-bk-page"); body.setAttribute("tabindex", "-1"); host.appendChild(body);
      if (st.note) { var n = h("p", "ib-note ib-note-info", ""); n.setAttribute("role", "status"); n.appendChild(h("span", "", st.note)); body.appendChild(n); }
      if (blocked()) {
        var w = h("p", "ib-note"); w.setAttribute("role", "status"); var sp = h("span", "", BU.NOT_SET_UP + " "), a = h("a", "ib-em-link", "Open Setting");
        a.setAttribute("href", ui.settingsPath || "?tab=settings"); sp.appendChild(a); w.appendChild(sp); body.appendChild(w);
      }
      var fl = BU.fromLine(ui.sender ? ui.sender() : null); if (fl) body.appendChild(h("p", "ib-em-from", fl));
      var sec = h("section", "ib-bk-dc ib-bk-histsec"); sec.setAttribute("aria-labelledby", "ib-em-h-sched"); sec.setAttribute("id", "ib-em-sched");
      var t = h("h2", "", "Scheduled emails"); t.setAttribute("id", "ib-em-h-sched");
      var go = ui.btn("Schedule email", "primary", function () { openForm(null); }); go.setAttribute("id", "ib-em-newsched"); if (blocked()) go.disabled = true;
      sec.appendChild(add(h("div", "ib-bk-dh"), t, go));
      body.appendChild(sec);
      if (st.failed && !st.items.length) { sec.appendChild(h("p", "pm-meta", st.why || "We could not load your scheduled emails just now.")); sec.appendChild(ui.btn("Try again", "primary", function () { load(null, true); draw(); })); return; }
      if (st.loading && !st.items.length) { sec.appendChild(h("p", "pm-meta ib-loading", "Loading…")); return; }
      if (!st.items.length) { sec.appendChild(h("p", "pm-meta", "Nothing is scheduled.")); }
      else {
        var box = h("div", "ib-bk-tbox"), tbl = h("table", "ib-bk-table"), head = h("tr", "");
        ["Date and time", "Subject", "Audience", "Status", ""].forEach(function (c, i) { var th = h("th", i === 4 ? "ib-bk-th-act" : "", c); th.setAttribute("scope", "col"); if (i === 4) th.appendChild(h("span", "bl-sr", "Actions")); head.appendChild(th); });
        tbl.appendChild(add(h("thead", ""), head));
        var tb = h("tbody", "");
        st.items.forEach(function (b) {
          var tr = h("tr", "ib-bk-tr");
          tr.appendChild(h("td", "ib-bk-when", BU.when(b.scheduled_at) + " (Manila)"));
          tr.appendChild(h("td", "ib-bk-rtext", String(b.subject || "")));
          tr.appendChild(BU.audienceCell(h, b));
          var sc = h("td", ""); sc.appendChild(h("span", "ib-bk-chip is-" + BU.chipOf(b.state), BU.stateText(b.state))); tr.appendChild(sc);
          var ac = h("td", "ib-bk-act"), acts = h("span", "ib-bk-acts");
          var e = ui.btn("Edit", "ghost", function () { startEdit(b, e); }); e.classList.add("ib-bk-view"); e.classList.add("ib-em-edit"); e.setAttribute("data-sched", b.id);
          var c = ui.btn("Cancel", "ghost", function () { st.confirm = b; draw(); drawConfirm(); }); c.classList.add("ib-bk-view"); c.classList.add("ib-em-cancel"); c.setAttribute("data-sched", b.id);
          add(acts, e, c); ac.appendChild(acts); tr.appendChild(ac); tb.appendChild(tr);
        });
        tbl.appendChild(tb); box.appendChild(tbl); sec.appendChild(box);
        if (st.next) sec.appendChild(ui.btn("Show more", "ghost", function (x) { ui.busy(x, true); load(st.next, false); }));
      }
      sec.appendChild(h("p", "ib-bk-will ib-fn-hint", "Edit or cancel a scheduled email until it starts. Every bulk email carries an unsubscribe link."));
      if (st.confirm) drawConfirm();
    }
    /* "Cancel this email?": a small dialog, as the Schedule SMS tab has. */
    function drawConfirm() {
      var b = st.confirm; if (!b || st.dead) return;
      var old = document.getElementById("ib-em-dlg"); if (old && old.parentNode) old.parentNode.removeChild(old);
      var overlay = h("div", "ss-overlay"), dlg = h("div", "ss-dialog"); overlay.setAttribute("id", "ib-em-dlg");
      dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-label", "Cancel this scheduled email?");
      var back = ui.btn("Keep it", "ghost", function () { st.confirm = null; if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }); back.setAttribute("id", "ib-em-dlg-back");
      var yes = ui.btn("Yes, cancel it", "primary", function (x) { cancelOne(b, x, overlay); }); yes.setAttribute("id", "ib-em-dlg-go");
      add(dlg, h("h2", "ss-h2", "Cancel this scheduled email?"), h("p", "ss-lead", "“" + String(b.subject || "") + "” will not be sent. This cannot be undone."), back, yes);
      overlay.appendChild(dlg);
      dlg.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); st.confirm = null; if (overlay.parentNode) overlay.parentNode.removeChild(overlay); } });
      host.appendChild(overlay);
      if (back.focus) back.focus();
    }
    function cancelOne(b, x, overlay) {
      ui.busy(x, true);
      D.call("POST", b0 + encodeURIComponent(b.id) + "/cancel/", {}, true).then(function (res) {
        if (!aliveRes(res)) return;
        st.confirm = null; if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
        if (res.status === 404) { stop(); ui.gone(); return; }
        if (res.ok || (res.status === 409 && (BU.codeOf(res) === "already_started" || BU.codeOf(res) === "not_running"))) {
          st.note = res.ok ? "" : BU.refusal(res, BU.FALLBACK.already_started);
          if (res.ok) { toast("The scheduled email was cancelled."); ui.say("Scheduled email cancelled."); }
          answered(b.id, null);
          load(null, true); draw(); return;
        }
        toast(BU.refusal(res, "We could not cancel it. Please try again."), "", "error");
      });
    }
    function startEdit(b, x) {
      ui.busy(x, true);
      D.call("GET", b0 + encodeURIComponent(b.id) + "/", null, true).then(function (res) {
        if (!aliveRes(res)) return;
        ui.busy(x, false);
        if (lim && lim.hit(res)) { toast(lim.words(res), "", "error"); return; } /* never a form without the saved message */
        if (res.status === 404) { st.note = "That scheduled email is no longer there."; load(null, true); draw(); return; }
        var d = res.ok && res.data ? BU.batchOf(res.data) : null;
        if (!d || typeof d !== "object") { openForm(b); return; }
        var src = d.audience !== undefined ? d : b; /* the audience and its picks come from the detail, else from the list row */
        openForm({ id: b.id, subject: d.subject !== undefined ? d.subject : b.subject, text: typeof d.text === "string" ? d.text : "", scheduled_at: d.scheduled_at || b.scheduled_at,
          audience: src.audience, groups: src.groups, group_names: src.group_names, contacts: src.contacts });
      });
    }
    function openForm(edit) {
      st.view = "form"; ui.clear(host); host.setAttribute("aria-label", edit ? "Edit scheduled email" : "Schedule email");
      var body = h("div", "ib-bk ib-bk-page"); host.appendChild(body);
      st.form = NB.composer(body, ui, { schedule: true, edit: edit,
        cancel: function () { st.form = null; st.view = "list"; draw(); },
        done: function (b) {
          st.form = null; st.view = "list"; st.note = "";
          if (b) answered(b.id, b); else if (edit) answered(edit.id, null); /* none back: it had already started */
          load(null, true); draw(); } });
    }
    draw(); load(null, true);
    return { stop: stop };
  }

  root.NOStoreEmailSchedule = { screen: screen };
})(typeof window !== "undefined" ? window : globalThis);
