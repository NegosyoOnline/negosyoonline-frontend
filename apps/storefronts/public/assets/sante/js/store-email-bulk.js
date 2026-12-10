/* store-email-bulk.js: the Bulk tab of the store owner's Email Marketing page in the Santé Dashboard (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU), and the one composer the Schedule tab
   (store-email-schedule.js) uses too. The look is the Bulk SMS tab's (the same ib-bk-* sheet in pack-sms.css): a progress card while a batch is sending, the History table, a primary
   "Send bulk email" button, and the compose form (From line, Send to, Subject, Message, the count of who gets it, the unsubscribe note). It asks window.NOOwner (owner-dash.js), so every
   call goes to this storefront's own proxy /dashboard/store/api/ and never to Django. Routes (the contract, owner API), all under /sites/{id}/email/bulk/: GET (list), POST preview/ {audience},
   POST create/ {subject, text, audience, scheduled_at?, idempotency_key}, GET {id}/, POST {id}/update/ (a scheduled batch only), POST {id}/cancel/. A batch: id, state (waiting, sending, finished,
   stopped, ended, cancelled, scheduled), end_message (plain text, when stopped or ended), subject, size, sent, failed, left_out, scheduled_at, created_at. The audience is All members (Coach Ed, NEVER-RESTRICT-SUBSCRIBER-AUDIENCE); every bulk email carries an
   unsubscribe link, and the page says so. Subject and body are plain text: every word that came from the API reaches the page through textContent only. Plain ES5.
   Exposes window.NOStoreEmailBulk { screen(host, ui), composer(host, ui, o), util }. ui: { D, h, add, clear, btn, busy, icon, combo, newKey, site, say, gone(), sender(), settingsPath, blocked(why) }. */
(function (root) {
  "use strict";

  var SUBJECT_MAX = 150, BODY_MAX = 5000, POLL = 5000;
  var STATES = { waiting: "Waiting to start", sending: "Sending", finished: "Sent", stopped: "Stopped", ended: "Ended", cancelled: "Cancelled", scheduled: "Scheduled" };
  var CHIP = { waiting: "waiting", sending: "sending", finished: "finished", stopped: "stopped", ended: "ended", cancelled: "stopped", scheduled: "waiting" };
  var NOT_SET_UP = "Set up your sender in Setting before you send email.";
  var FALLBACK = {
    email_not_set_up: NOT_SET_UP, sender_not_ready: NOT_SET_UP, empty_audience: "There is nobody to send to.", daily_cap: "Today's limit of bulk emails for your store is reached. Try again tomorrow.",
    batch_running: "Another bulk email is still sending. Wait until it is done.", already_started: "That email has already started or was cancelled, so it cannot be changed.",
    too_soon: "Choose a time at least 10 minutes from now.", too_far: "Choose a time within the next 30 days.", invalid: "Choose a date and time."
  };
  FALLBACK.not_running = FALLBACK.already_started;
  var NO_SENDER = { email_not_set_up: 1, sender_not_ready: 1 };

  function num(n) { return typeof n === "number" && isFinite(n) ? Math.max(0, Math.floor(n)) : 0; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function stateText(s) { return STATES[s] || "Waiting to start"; }
  function chipOf(s) { return CHIP[s] || "waiting"; }
  function active(b) { return !!b && (b.state === "waiting" || b.state === "sending"); }
  /* left_out is a number, or an object of counts by reason: the total either way. */
  function leftN(lo) {
    if (typeof lo === "number") return num(lo);
    if (!lo || typeof lo !== "object") return 0;
    return Object.keys(lo).reduce(function (a, k) { return a + num(lo[k]); }, 0);
  }
  /* The batches of a list answer: an array, or an object with items / batches / results. */
  function itemsOf(d) {
    var a = Array.isArray(d) ? d : d && typeof d === "object" ? (Array.isArray(d.items) ? d.items : Array.isArray(d.batches) ? d.batches : Array.isArray(d.results) ? d.results : []) : [];
    return a.filter(function (b) { return b && typeof b === "object" && (typeof b.id === "string" || typeof b.id === "number"); });
  }
  function batchOf(d) { return d && typeof d === "object" && d.batch && typeof d.batch === "object" ? d.batch : d; }
  function when(iso) {
    if (!iso) return "";
    try { return new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; }
  }
  function base(site) { return "/sites/" + site + "/email/bulk/"; }
  /* The sender line: "From: Santé Barley <support@example.com>", or the address alone; "" when the sender is not known. */
  function fromLine(s) {
    var a = s && typeof s.address === "string" ? s.address.trim() : "", n = s && typeof s.name === "string" ? s.name.trim() : "";
    return a ? "From: " + (n ? n + " <" + a + ">" : a) : "";
  }
  /* The words for a refusal: the server's message, else its first field error, else the plain words for its code, else the fallback. */
  function refusal(res, fallback) {
    var d = res && res.data;
    if (d && typeof d.message === "string" && d.message) return d.message;
    var f = d && d.fields, first = f ? f[Object.keys(f)[0]] : null;
    if (Array.isArray(first)) first = first[0];
    if (typeof first === "string" && first) return first;
    var code = d && (typeof d.code === "string" ? d.code : d.error && typeof d.error.code === "string" ? d.error.code : "");
    if (code && FALLBACK[code]) return FALLBACK[code];
    if (res && res.status === 0) return "We could not reach the server. Nothing was sent. Please try again.";
    if (res && res.status === 429) return "Too many tries. Please wait a little and try again.";
    return fallback;
  }
  function codeOf(res) { var d = res && res.data; return d && (typeof d.code === "string" ? d.code : d.error && typeof d.error.code === "string" ? d.error.code : ""); }
  function problem(subject, body) {
    if (String(subject || "").length > SUBJECT_MAX) return "The subject is over " + SUBJECT_MAX + " characters. Shorten it to send.";
    if (String(body || "").length > BODY_MAX) return "The message is over " + BODY_MAX + " characters. Shorten it to send.";
    return "";
  }

  /* ---------- the schedule slot (Manila, UTC+8, no daylight time) ---------- */
  var STEP = 15, MIN_AHEAD = 10 * 60000, DAYS = 30;
  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function manila(ms) { var t = new Date(ms + 8 * 3600000); return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes() }; }
  function dateKey(p) { return p.y + "-" + pad(p.mo) + "-" + pad(p.d); }
  function timeKey(p) { return pad(p.h) + ":" + pad(p.mi); }
  function dateLabel(key) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || ""); if (!m) return "";
    return DOW[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()] + ", " + MON[+m[2] - 1] + " " + (+m[3]);
  }
  function timeLabel(key) {
    var m = /^(\d{2}):(\d{2})$/.exec(key || ""); if (!m) return "";
    var hr = +m[1]; return (hr % 12 === 0 ? 12 : hr % 12) + ":" + m[2] + " " + (hr < 12 ? "am" : "pm");
  }
  function slotMs(date, time) {
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ""), t = /^(\d{2}):(\d{2})$/.exec(time || "");
    return d && t ? Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]) - 8 * 3600000 : null;
  }
  function isoOf(date, time) { return slotMs(date, time) === null ? "" : date + "T" + time + ":00+08:00"; }
  /* The client-side hint for a chosen slot: { code, text } or null (at least 10 minutes ahead, at most 30 days). The server has the last word. */
  function slotProblem(date, time, now) {
    var ms = slotMs(date, time); if (ms === null) return null;
    if (ms < now + MIN_AHEAD) return { code: "too_soon", text: FALLBACK.too_soon };
    if (ms > now + DAYS * 86400000) return { code: "too_far", text: FALLBACK.too_far };
    return null;
  }
  function timeOptions(now, date) {
    var out = [];
    for (var m = 0; m < 24 * 60; m += STEP) { var k = pad(Math.floor(m / 60)) + ":" + pad(m % 60); if (date && slotProblem(date, k, now)) continue; out.push([k, timeLabel(k)]); }
    return out;
  }
  function dateOptions(now) {
    var out = [];
    for (var i = 0; i <= DAYS; i++) { var k = dateKey(manila(now + i * 86400000)); if (timeOptions(now, k).length) out.push([k, (i === 0 ? "Today, " : i === 1 ? "Tomorrow, " : "") + dateLabel(k)]); }
    return out;
  }
  /* A saved instant back into the Manila date and time keys. */
  function slotOfIso(iso) { var ms = iso ? new Date(iso).getTime() : NaN; if (isNaN(ms)) return { date: "", time: "" }; var p = manila(ms); return { date: dateKey(p), time: timeKey(p) }; }

  /* ---------- the compose form (Bulk and Schedule) ----------
     o: { schedule: bool, edit: batch | null, done(batch), cancel() }. The form reads the preview count once, then sends with one idempotency key until it is accepted. */
  function composer(host, ui, o) {
    var D = ui.D, h = ui.h, add = ui.add, b0 = base(ui.site);
    var ed = o.edit || null;
    var st = { subject: ed ? String(ed.subject || "") : "", text: ed && typeof ed.text === "string" ? ed.text : "", preview: null, prevErr: "", prevLoading: true, key: null, saving: false, dead: false, err: "", date: "", time: "", origDate: "", origTime: "", stimer: null };
    if (ed) { var sl = slotOfIso(ed.scheduled_at); st.date = sl.date; st.time = sl.time; st.origDate = sl.date; st.origTime = sl.time; }
    function stop() { st.dead = true; if (st.stimer) { clearTimeout(st.stimer); st.stimer = null; } }
    function el(id) { return document.getElementById(id); }
    function toast(title, sub, kind) { if (D.toast) D.toast(title, sub || "", kind); }
    var sender = ui.sender ? ui.sender() : null;
    function blocked() { return !!sender && sender.ready === false; }

    function readPreview() {
      D.call("POST", b0 + "preview/", { audience: "all" }, true).then(function (res) {
        if (st.dead || (res && res.status === 401)) return;
        if (res.status === 404) { stop(); ui.gone(); return; }
        st.prevLoading = false;
        if (res.ok && res.data && typeof res.data === "object") { st.preview = res.data; st.prevErr = ""; }
        else { st.preview = null; st.prevErr = refusal(res, "We could not count your members just now."); }
        drawCount(); sync();
      });
    }
    function drawCount() {
      var box = el("ib-em-count"); if (!box) return;
      ui.clear(box);
      if (st.prevLoading) { box.appendChild(document.createTextNode("Counting your members…")); return; }
      if (st.prevErr) { box.appendChild(document.createTextNode(st.prevErr)); return; }
      var p = st.preview, n = num(p && p.size), lo = leftN(p && p.left_out);
      box.appendChild(document.createTextNode("Will send to " + plural(n, "member", "members") + "." + (lo ? " " + plural(lo, "address is", "addresses are") + " left out (unsubscribed, invalid or bounced)." : "")));
    }
    function slotOk() { return !o.schedule || (!!st.date && !!st.time && ((ed && st.date === st.origDate && st.time === st.origTime) || !slotProblem(st.date, st.time, Date.now()))); }
    function ready() {
      var pr = problem(st.subject, st.text);
      return !pr && !!st.subject.trim() && !!st.text.trim() && !blocked() && !!st.preview && num(st.preview.size) > 0 && slotOk() && !st.saving;
    }
    function fieldErr() {
      var e = el("ib-em-err"); if (!e) return;
      var t = st.err || problem(st.subject, st.text);
      e.textContent = t; e.hidden = !t;
    }
    function sync() { var go = el("ib-em-go"); if (go) go.disabled = !ready(); fieldErr(); }

    function setOptions(sel, opts, ph, chosen) {
      while (sel.firstChild) sel.removeChild(sel.firstChild);
      sel.appendChild(D.el("option", { value: "" }, ph));
      var has = false;
      opts.forEach(function (x) { if (x[0] === chosen) has = true; sel.appendChild(D.el("option", { value: x[0] }, x[1])); });
      sel.value = has ? chosen : "";
    }
    function fixSlot(userDate) {
      if (ed && st.date === st.origDate && st.time === st.origTime) return;
      var now = Date.now();
      if (!userDate) { var dopts = dateOptions(now); if (!dopts.some(function (x) { return x[0] === st.date; })) st.date = dopts.length ? dopts[0][0] : ""; }
      if (st.date) { var topts = timeOptions(now, st.date); if (topts.length && !topts.some(function (x) { return x[0] === st.time; })) st.time = topts[0][0]; }
    }
    function refreshSlot(userDate) {
      var sd = el("ib-em-date"), stm = el("ib-em-time"); if (!sd || !stm) return;
      if (userDate !== true) { st.date = sd.value || st.date; st.time = stm.value || st.time; } else st.date = sd.value;
      fixSlot(userDate === true);
      setOptions(sd, dateOptions(Date.now()), "Choose a date", st.date); setOptions(stm, timeOptions(Date.now(), st.date), "Choose a time", st.time);
      if (sd.ibSync) sd.ibSync(); if (stm.ibSync) stm.ibSync();
      sync();
    }
    function tickSlot() {
      if (st.stimer) clearTimeout(st.stimer);
      st.stimer = setTimeout(function () { st.stimer = null; if (st.dead || !el("ib-em-date")) return; refreshSlot(false); tickSlot(); }, 30000);
      if (st.stimer && typeof st.stimer.unref === "function") st.stimer.unref();
    }
    function field(label, node, id) { var f = h("div", "pm-field"), l = h("label", "pm-label", label); l.setAttribute("for", id); return add(f, l, node); }

    function draw() {
      ui.clear(host);
      var wrap = h("div", "ib-bk-form ib-em-form");
      var card = h("section", "dash-card ib-bk-dc ib-bk-formcard"); card.setAttribute("aria-labelledby", "ib-em-h-new");
      var title = h("h2", "", o.schedule ? (ed ? "Edit scheduled email" : "Schedule an email") : "New bulk email"); title.setAttribute("id", "ib-em-h-new");
      card.appendChild(add(h("div", "ib-bk-dh"), title));
      if (blocked()) {
        var n = h("p", "ib-note"); n.setAttribute("role", "status"); n.appendChild(ui.icon("M12 3l10 18H2zM12 10v5M12 18h.01"));
        var sp = h("span", "", NOT_SET_UP + " "), a = h("a", "ib-em-link", "Open Setting"); a.setAttribute("href", ui.settingsPath || "?tab=settings"); sp.appendChild(a); n.appendChild(sp); card.appendChild(n);
      }
      var fl = sender ? fromLine(sender) : ""; if (fl) { var f0 = h("p", "ib-em-from", fl); f0.setAttribute("id", "ib-em-from"); card.appendChild(f0); }
      /* who: the one house dropdown, with the one audience there is */
      var sel = D.el("select", { "class": "ib-input", id: "ib-em-to" }); sel.appendChild(D.el("option", { value: "all" }, "All members")); sel.value = "all";
      var fs = field("Send to", sel, "ib-em-to"); wrap.appendChild(fs);
      var subj = D.el("input", { "class": "pm-input ib-input", id: "ib-em-subject", type: "text", autocomplete: "off", maxlength: String(SUBJECT_MAX + 40) }); subj.value = st.subject;
      wrap.appendChild(field("Subject", subj, "ib-em-subject"));
      var ta = h("textarea", "pm-input ib-ta"); ta.setAttribute("id", "ib-em-body"); ta.setAttribute("rows", "8"); ta.setAttribute("maxlength", String(BODY_MAX + 40)); ta.setAttribute("aria-describedby", "ib-em-bc ib-em-err"); ta.value = st.text;
      wrap.appendChild(field("Message", ta, "ib-em-body"));
      var bc = h("span", "ib-count", st.text.length + " / " + BODY_MAX); bc.setAttribute("id", "ib-em-bc"); wrap.appendChild(bc);
      if (o.schedule) {
        var row = h("div", "ib-sc-when");
        fixSlot(false);
        var sd = D.el("select", { "class": "ib-input", id: "ib-em-date" }); setOptions(sd, dateOptions(Date.now()), "Choose a date", st.date);
        var stm = D.el("select", { "class": "ib-input", id: "ib-em-time" }); setOptions(stm, timeOptions(Date.now(), st.date), "Choose a time", st.time);
        add(row, field("Date", sd, "ib-em-date"), field("Time (Manila)", stm, "ib-em-time")); wrap.appendChild(row);
        ui.combo(sd, "Date", { blankEmpty: true }); ui.combo(stm, "Time", { blankEmpty: true });
        wrap.appendChild(h("p", "ib-bk-will ib-fn-hint", "Manila time. At least 10 minutes from now and up to 30 days ahead."));
        sd.addEventListener("change", function () { st.err = ""; st.key = null; refreshSlot(true); });
        stm.addEventListener("change", function () { st.date = sd.value; st.time = stm.value; st.err = ""; st.key = null; sync(); });
        ["focusin", "mousedown", "touchstart"].forEach(function (ev) { row.addEventListener(ev, function () { refreshSlot(false); }); });
        tickSlot();
      }
      ui.combo(sel, "Send to", {});
      var cnt = h("p", "ib-bk-will ib-fn-hint"); cnt.setAttribute("id", "ib-em-count"); cnt.setAttribute("aria-live", "polite"); wrap.appendChild(cnt);
      wrap.appendChild(h("p", "ib-bk-will ib-fn-hint", "Every bulk email carries an unsubscribe link. Plain text only."));
      var err = h("p", "field-err", ""); err.setAttribute("id", "ib-em-err"); err.setAttribute("role", "alert"); err.hidden = true; wrap.appendChild(err);
      var go = ui.btn(o.schedule ? (ed ? "Save changes" : "Schedule") : "Send email", "primary", function (b) { save(b); }); go.setAttribute("id", "ib-em-go");
      var back = ui.btn("Cancel", "ghost", function () { stop(); o.cancel(); }); back.setAttribute("id", "ib-em-back");
      wrap.appendChild(add(h("div", "ib-bk-actions"), add(h("div", "ib-bk-btns"), back, go)));
      card.appendChild(wrap); host.appendChild(card);
      subj.addEventListener("input", function () { st.subject = subj.value; st.err = ""; st.key = null; sync(); });
      ta.addEventListener("input", function () { st.text = ta.value; st.err = ""; st.key = null; bc.textContent = ta.value.length + " / " + BODY_MAX; bc.classList.toggle("is-over", ta.value.length > BODY_MAX); sync(); });
      drawCount(); sync();
    }
    function save(b) {
      if (!ready()) return;
      var body = { subject: st.subject.trim(), text: st.text.trim() }, path;
      if (o.schedule) {
        var hint = ed && st.date === st.origDate && st.time === st.origTime ? null : slotProblem(st.date, st.time, Date.now());
        if (hint) { st.err = hint.text; fieldErr(); return; }
        if (!(ed && st.date === st.origDate && st.time === st.origTime)) body.scheduled_at = isoOf(st.date, st.time); /* the server checks the time only when it is sent */
      }
      if (ed) path = b0 + encodeURIComponent(ed.id) + "/update/";
      else { body.audience = "all"; st.key = st.key || ui.newKey(); body.idempotency_key = st.key; path = b0 + "create/"; }
      st.saving = true; st.err = ""; ui.busy(b, true);
      D.call("POST", path, body, true).then(function (res) {
        st.saving = false;
        if (st.dead || (res && res.status === 401)) return;
        if (res.status === 404) { stop(); ui.gone(); return; }
        if (!res.ok) {
          if (res.status !== 0) st.key = null; /* a request the API never saw can use a new key; a lost answer keeps it so nothing goes twice */
          ui.busy(b, false);
          var code = codeOf(res);
          if (NO_SENDER[code] && ui.blocked) { ui.blocked(refusal(res, NOT_SET_UP)); sender = ui.sender ? ui.sender() : sender; draw(); drawCount(); return; }
          if (res.status === 409 && (code === "already_started" || code === "not_running")) { toast(refusal(res, FALLBACK.already_started), "", "error"); stop(); o.done(null); return; }
          st.err = refusal(res, "The email could not be sent. Please try again."); fieldErr(); sync();
          return;
        }
        st.key = null; stop();
        toast(o.schedule ? (ed ? "Your changes were saved." : "Scheduled for " + when(body.scheduled_at || (ed && ed.scheduled_at)) + " (Manila time).") : "Your email is on its way to your members.");
        ui.say(o.schedule ? "Email scheduled." : "Bulk email started.");
        o.done(batchOf(res.data));
      });
    }
    draw(); readPreview();
    return { stop: stop };
  }

  /* ---------- the Bulk tab ---------- */
  function screen(host, ui) {
    var D = ui.D, h = ui.h, add = ui.add, b0 = base(ui.site);
    var st = { view: "main", items: [], next: null, loading: true, failed: false, dead: false, poll: null, note: "", form: null };
    function stop() { st.dead = true; if (st.poll) { clearTimeout(st.poll); st.poll = null; } if (st.form) { st.form.stop(); st.form = null; } }
    function aliveRes(res) { return !st.dead && !(res && res.status === 401); }
    function blocked() { var s = ui.sender ? ui.sender() : null; return !!s && s.ready === false; }
    function load(cursor, reset) {
      if (reset) { st.loading = true; st.failed = false; }
      D.call("GET", b0 + (cursor ? "?cursor=" + encodeURIComponent(cursor) : "?limit=20"), null, true).then(function (res) {
        if (!aliveRes(res)) return;
        if (res.status === 404) { stop(); ui.gone(); return; }
        st.loading = false;
        if (!res.ok) { st.failed = true; if (st.view === "main") draw(); return; }
        st.failed = false;
        var got = itemsOf(res.data).filter(function (b) { return b.state !== "scheduled"; });
        st.items = cursor ? st.items.concat(got) : got;
        st.next = res.data && typeof res.data.next === "string" && res.data.next ? res.data.next : res.data && typeof res.data.next_cursor === "string" && res.data.next_cursor ? res.data.next_cursor : null;
        if (st.view === "main") draw();
        arm();
      });
    }
    /* While a batch is sending the list is read again every 5 seconds (the progress card); the Refresh button reads it at once. */
    function arm() {
      if (st.poll) { clearTimeout(st.poll); st.poll = null; }
      if (st.dead || !st.items.some(active)) return;
      st.poll = setTimeout(function () { st.poll = null; if (!st.dead && st.view === "main") load(null, false); }, POLL);
    }
    function note(text, warn, extra) {
      var n = h("p", "ib-note" + (warn ? "" : " ib-note-info")); n.setAttribute("role", "status");
      var sp = h("span", "", text); if (extra) sp.appendChild(extra);
      n.appendChild(ui.icon(warn ? "M12 3l10 18H2zM12 10v5M12 18h.01" : "M4 5h16v11H9l-5 4z")); n.appendChild(sp);
      return n;
    }
    function draw() {
      if (st.dead || st.view !== "main") return;
      ui.clear(host); host.classList.remove("is-hide-phone"); host.setAttribute("aria-label", "Bulk email");
      var body = h("div", "ib-bk ib-bk-page"); body.setAttribute("tabindex", "-1"); host.appendChild(body);
      if (st.note) body.appendChild(note(st.note, false));
      var running = st.items.filter(active)[0] || null;
      if (blocked()) { var a = h("a", "ib-em-link", "Open Setting"); a.setAttribute("href", ui.settingsPath || "?tab=settings"); body.appendChild(note(NOT_SET_UP + " ", true, a)); }
      var fl = fromLine(ui.sender ? ui.sender() : null); if (fl) body.appendChild(h("p", "ib-em-from", fl));
      if (running) body.appendChild(progressCard(running));
      var side = null;
      if (!running) { side = ui.btn("Send bulk email", "primary", function () { openForm(); }); side.setAttribute("id", "ib-em-new"); if (blocked()) side.disabled = true; }
      var card = h("section", "ib-bk-dc ib-bk-histsec"); card.setAttribute("aria-labelledby", "ib-em-h-hist"); card.setAttribute("id", "ib-em-hist");
      var ht = h("h2", "", "Bulk email history"); ht.setAttribute("id", "ib-em-h-hist");
      card.appendChild(add(h("div", "ib-bk-dh"), ht, side));
      body.appendChild(card);
      history(card, running ? running.id : "");
      body.appendChild(h("p", "ib-bk-will ib-fn-hint", "Every bulk email carries an unsubscribe link. Members who unsubscribed are left out."));
    }
    function progressCard(b) {
      var card = h("section", "dash-card ib-bk-dc ib-bk-run"); card.setAttribute("aria-labelledby", "ib-em-h-run"); card.setAttribute("id", "ib-em-progress");
      var t = h("h2", "", "Sending now"); t.setAttribute("id", "ib-em-h-run");
      card.appendChild(add(h("div", "ib-bk-dh"), t, h("span", "ib-bk-chip is-" + chipOf(b.state), stateText(b.state))));
      card.appendChild(h("p", "ib-em-subj", String(b.subject || "")));
      var total = num(b.size), done = num(b.sent) + num(b.failed);
      var bar = h("div", "ib-bk-bar2"); bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", String(total));
      bar.setAttribute("aria-valuenow", String(Math.min(done, total))); bar.setAttribute("aria-label", "Emails handled so far");
      var fill = h("span", ""); fill.setAttribute("style", "width:" + (total ? Math.min(100, Math.round(done / total * 100)) : 0) + "%"); bar.appendChild(fill);
      card.appendChild(bar);
      var pr = h("p", "ib-bk-prog"); pr.appendChild(h("strong", "ib-bk-sentl", "Sent " + num(b.sent) + " of " + total));
      pr.appendChild(h("span", "ib-bk-est", "Failed " + num(b.failed) + ". Left out " + leftN(b.left_out) + "."));
      card.appendChild(pr);
      var rf = ui.btn("Refresh", "ghost", function (x) { ui.busy(x, true); load(null, false); }, "M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4"); rf.setAttribute("id", "ib-em-refresh");
      card.appendChild(add(h("div", "ib-bk-foot"), rf));
      return card;
    }
    function history(card, hideId) {
      var items = st.items.filter(function (b) { return !hideId || b.id !== hideId; });
      if (st.failed && !st.items.length) { card.appendChild(h("p", "pm-meta", "We could not load your emails just now.")); card.appendChild(ui.btn("Try again", "primary", function () { load(null, true); draw(); })); return; }
      if (st.loading && !st.items.length) { card.appendChild(h("p", "pm-meta ib-loading", "Loading…")); return; }
      if (!items.length) { card.appendChild(h("p", "pm-meta", "No bulk emails yet.")); return; }
      var box = h("div", "ib-bk-tbox"), tbl = h("table", "ib-bk-table"), head = h("tr", "");
      ["Date", "Subject", "Sent / Failed / Left out", "Status"].forEach(function (t) { var th = h("th", "", t); th.setAttribute("scope", "col"); head.appendChild(th); });
      tbl.appendChild(add(h("thead", ""), head));
      var tb = h("tbody", "");
      items.forEach(function (b) {
        var tr = h("tr", "ib-bk-tr");
        tr.appendChild(h("td", "ib-bk-when", when(b.created_at)));
        var subjTd = h("td", "ib-bk-rtext", String(b.subject || ""));
        if (typeof b.end_message === "string" && b.end_message) subjTd.appendChild(h("div", "ib-bk-est", b.end_message));
        tr.appendChild(subjTd);
        tr.appendChild(h("td", "ib-bk-nums", num(b.sent) + " / " + num(b.failed) + " / " + leftN(b.left_out)));
        var sc = h("td", ""); sc.appendChild(h("span", "ib-bk-chip is-" + chipOf(b.state), stateText(b.state))); tr.appendChild(sc);
        tb.appendChild(tr);
      });
      tbl.appendChild(tb); box.appendChild(tbl); card.appendChild(box);
      if (st.next) card.appendChild(ui.btn("Show more", "ghost", function (x) { ui.busy(x, true); load(st.next, false); }));
    }
    function openForm() {
      if (st.poll) { clearTimeout(st.poll); st.poll = null; }
      st.view = "form"; ui.clear(host); host.setAttribute("aria-label", "New bulk email");
      var body = h("div", "ib-bk ib-bk-page"); host.appendChild(body);
      st.form = composer(body, ui, { schedule: false, edit: null,
        cancel: function () { st.form = null; st.view = "main"; draw(); arm(); },
        done: function (b) { st.form = null; st.view = "main"; st.note = ""; load(null, true); draw(); } });
    }
    draw(); load(null, true);
    return { stop: stop };
  }

  root.NOStoreEmailBulk = { screen: screen, composer: composer,
    util: { num: num, leftN: leftN, itemsOf: itemsOf, batchOf: batchOf, stateText: stateText, chipOf: chipOf, active: active, when: when, fromLine: fromLine, refusal: refusal, codeOf: codeOf, problem: problem,
      slotProblem: slotProblem, slotMs: slotMs, isoOf: isoOf, slotOfIso: slotOfIso, dateOptions: dateOptions, timeOptions: timeOptions, dateLabel: dateLabel, timeLabel: timeLabel,
      STATES: STATES, FALLBACK: FALLBACK, NOT_SET_UP: NOT_SET_UP, SUBJECT_MAX: SUBJECT_MAX, BODY_MAX: BODY_MAX } };
})(typeof window !== "undefined" ? window : globalThis);
