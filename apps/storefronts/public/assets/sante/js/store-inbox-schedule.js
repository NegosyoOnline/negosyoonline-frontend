/* Scheduled Messenger broadcast inside the Inbox card (ClickUp z8uq9n1kk7; SCOPE section 10): the member site's store owner only. The list, the form (no people
   list: it goes to everyone whose 24-hour window is open at that time), Cancel and Stop, on the SMS schedule screen's classes. The list is shown in the server's
   order. The state words are Messenger's own (a stopped one is Sent, part-way), not the SMS screen's. Plain ES5. */
(function () {
  var K = window.NOInboxMsgKit;
  var h = K.h, add = K.add, btn = K.btn;
  var U = window.NOStoreSmsSchedule.util;
  var BASE = "broadcasts/scheduled/";
  var POLL = 5000, SLOW = 15000, LIMITED = 60000; /* past the server's hourly read limit (429) */
  var MIN_AHEAD = 10 * 60000, DAYS = 30, STEP = 15, MAX = 20, REREADS = 5;
  var RULE = "Goes to everyone whose 24-hour window is open at that time. That means people who messaged your Page in the 24 hours before it.";
  var TIME_HINT = "Manila time. At least 10 minutes from now and up to 30 days ahead.";
  var FULL = "You can have at most 20 scheduled messages. Cancel one first.";
  var TOO_SOON = "Choose a time at least 10 minutes from now.", TOO_FAR = "Choose a time within the next 30 days.";
  var FAILED = "We could not save it. Please try again.";
  var UNSURE = "We could not confirm that it was saved. Press the button again: it will not be saved twice.";
  var CHANGED = "We could not confirm that the first one was saved. Check the list before you schedule this changed one.";
  var RULES = ["Text only, up to 1,999 characters.", "Choose a time at least 10 minutes from now and within 30 days.", "It can go out up to 1 hour late.",
    "You can keep up to 20 messages scheduled. Edit or cancel one until it starts. After that you can only stop it."];
  var PIC_RULE = "One picture, a text, or both. Text up to 1,999 characters.";
  var NOT_SENT = {
    empty_audience: "Nobody's 24-hour window was open at that time.", page_disconnected: "Your Facebook Page was not connected.", page_invalid: "Your Facebook Page was not connected.",
    page_changed: "Your Facebook Page was changed after you scheduled this.", missed: "The scheduled time was missed.", broadcast_running: "Another broadcast was still sending.",
    site_held: "This store was on hold.", billing_only: "This store was on hold.", switched_off: "Messenger Broadcast was not available at that time.",
    not_configured: "Messenger Broadcast was not available at that time.", stalled: "Nothing could be sent for 30 minutes.", meta_blocked: "Facebook paused sending from your Page.",
    no_permission: "Facebook did not allow sending from your Page."
  };
  var S = null;

  function num(v) { return typeof v === "number" && v > 0 ? v : 0; }
  /* worth asking again: it is sending, or its time has come */
  function moving(it) { return it.state === "waiting" || it.state === "sending" || it.state === "scheduled" && Date.parse(it.scheduled_at) <= Date.now(); }
  function good(x) { return !!x && typeof x.id === "string" && typeof x.state === "string"; }

  /* ---- reads ---- */
  /* S.view: "loading" | "closed" | "down" | "list" | "form" */
  function load(then, tell) {
    var mine = S, run = ++mine.run, had = mine.items, next = mine.next;
    stopPoll(); stopAgain();
    mine.view = "loading"; mine.items = []; mine.next = null; mine.loadingMore = false; draw(); /* a Load more still out is dropped with the old run */
    K.call("GET", BASE).then(function (res) {
      if (S !== mine || run !== mine.run || res.status === 401) return;
      if (res.status === 404) { mine.view = "closed"; draw(); return; }
      var bad = !res.ok || !res.data || !Array.isArray(res.data.items);
      /* rows were up, so this read follows a save that was answered: whatever fails, they stay with the note, and the list is asked again later.
         A read limit here says nothing about that save: no toast for it, nor for the next quiet re-read (S.hush). */
      if (bad && had.length) {
        /* after a save with no certain answer the rows shown may be missing it: said once, and the quiet re-reads do not repeat it */
        if (tell && window.NOOwner.toast) { window.NOOwner.toast("That did not work", K.msgOf(res, "We could not load your scheduled messages."), "error"); mine.slowed = true; }
        again(then);
        mine.view = "list"; mine.items = had; mine.next = next; mine.hush = res.status === 429; draw(); if (then) then(); poll(LIMITED); return;
      }
      if (res.status === 429) { again(then); mine.view = "down"; mine.why = K.msgOf(res, ""); draw(); return; }
      if (bad) { mine.view = "down"; mine.why = res.status === 403 || res.status === 409 ? K.msgOf(res, "") : ""; draw(); return; }
      mine.view = "list"; mine.slowed = mine.hush = false; mine.items = []; take(res.data); draw();
      if (then) then();
      poll();
    });
  }
  function stopAgain() { if (S && S.later) clearTimeout(S.later); if (S) S.later = null; }
  /* After the read limit the list is asked for again. It has a wait of its own, so the form, Back, a cancel or a stop do not lose it; what is shown stays up,
     and an open form is never closed. An answer asked before a cancel, stop or edit is older than the rows: dropped, and asked again. */
  function again(then) {
    var mine = S, run = mine.run;
    stopAgain();
    mine.later = setTimeout(function () {
      if (S !== mine || run !== mine.run) return;
      var acted = mine.acted;
      K.call("GET", BASE).then(function (res) {
        if (S !== mine || run !== mine.run || res.status === 401) return;
        if (res.status === 404) { mine.view = "closed"; draw(); return; }
        if (acted !== mine.acted) { again(then); return; }
        if (!res.ok || !res.data || !Array.isArray(res.data.items)) {
          if (mine.view === "form" || !mine.items.some(moving)) mine.hush = false; /* no row is read by itself now: this was the next re-read */
          if (mine.view !== "down") { again(then); return; } /* rows or a form are up: they stay */
          mine.why = res.status === 403 || res.status === 409 || res.status === 429 ? K.msgOf(res, "") : ""; draw();
          if (res.status === 429) again(then);
          return;
        }
        var was = mine.view;
        mine.slowed = mine.hush = false;
        /* a row known to be over does not come back to life */
        var over = mine.items.filter(ended);
        /* the list starts again from page 1: a Load more still out is dropped, or its page would land with the ones between missing */
        mine.items = []; mine.loadingMore = false; mine.paged++; take(res.data);
        over.forEach(function (x) { mine.items = mine.items.map(function (y) { return y.id === x.id && !ended(y) ? x : y; }); });
        if (was === "form") return; /* drawn when the owner goes back to the list */
        mine.view = "list";
        if (redraw() && then && was === "down") then();
        poll();
      });
    }, LIMITED);
  }
  function ended(it) { return it.state === "finished" || it.state === "stopped" || it.state === "cancelled" || it.state === "ended"; }
  /* The row the server answered a save with goes into the list at once, so it shows even when the list cannot be read. */
  function put(it) {
    if (S.items.some(function (x) { return x.id === it.id; })) replace(it);
    else S.items = S.items.concat([it]);
  }
  function busyToast(res) {
    if (!S.slowed && window.NOOwner.toast) window.NOOwner.toast("That did not work", K.msgOf(res, "Please try again."), "error");
    S.slowed = true;
  }
  /* A page added under the others. A row seen twice (its state changed between two pages) keeps only the newest copy, where the server now has it. */
  function take(d) {
    var seen = {};
    d.items.filter(good).forEach(function (x) { seen[x.id] = true; });
    S.items = S.items.filter(function (x) { return !seen[x.id]; }).concat(d.items.filter(good));
    S.next = typeof d.next_cursor === "string" && d.next_cursor ? d.next_cursor : null;
    S.max = typeof d.max_text === "number" && d.max_text > 0 ? d.max_text : K.TEXT;
    S.canPic = d.messenger_image_available === true;
  }
  function more() {
    var mine = S, run = mine.run, paged = mine.paged;
    mine.loadingMore = true; draw();
    K.call("GET", BASE + "?cursor=" + encodeURIComponent(mine.next)).then(function (res) {
      if (S !== mine || run !== mine.run || paged !== mine.paged || res.status === 401) return;
      mine.loadingMore = false;
      if (res.ok && res.data && Array.isArray(res.data.items)) take(res.data);
      else if (window.NOOwner.toast) window.NOOwner.toast("That did not work", K.msgOf(res, "We could not load more. Please try again."), "error");
      redraw();
      poll();
    });
  }
  function replace(it) { S.items = S.items.map(function (x) { return x.id === it.id ? it : x; }); }
  /* A row's picture would not load: another window may have replaced it. The list is read once more, so the row shows what it holds now; a picture that still
     fails is left out. Each picture asks once, and a screen asks at most REREADS times, so it cannot loop. */
  function picFailed(it, img) {
    var mine = S, run = mine.run, acted = mine.acted;
    if (mine.tried[it.image_id] || mine.rereads >= REREADS) { mine.broken[it.image_id] = true; if (img.parentNode) img.parentNode.removeChild(img); return; }
    mine.tried[it.image_id] = true;
    if (mine.rereading) return; /* the read on its way answers for this one too */
    mine.rereading = true; mine.rereads++;
    K.call("GET", BASE).then(function (res) {
      if (S !== mine) return;
      mine.rereading = false;
      if (run !== mine.run || acted !== mine.acted || res.status === 401) return; /* read before a cancel or a stop: it is older than the rows */
      if (res.ok && res.data && Array.isArray(res.data.items)) res.data.items.filter(good).forEach(replace); /* in place: the pages already loaded stay */
      redraw();
    });
  }
  /* One broadcast read again (its own route, not the list, so the pages already loaded stay). */
  function refresh(id) {
    var mine = S, run = mine.run, acted = mine.acted;
    return K.call("GET", "broadcasts/" + encodeURIComponent(id) + "/").then(function (res) {
      if (S === mine && acted !== mine.acted) return true; /* asked before a cancel or a stop: dropped */
      if (S !== mine || run !== mine.run) return false;
      var hush = mine.hush;
      mine.hush = false;
      if (res.status === 429) { if (!hush) busyToast(res); return LIMITED; }
      if (!res.ok || !good(res.data)) return false;
      mine.slowed = false;
      var old = mine.items.filter(function (x) { return x.id === id; })[0];
      var changed = JSON.stringify(old) !== JSON.stringify(res.data);
      replace(res.data);
      if (changed) redraw();
      return true;
    });
  }
  /* What answers later draws the list only while no popup is open (a redraw would take the focus off its buttons). Closing the popup draws it all. */
  function redraw() { if (S.view !== "list" || S.confirm) return false; draw(); return true; }
  function stopPoll() { if (S && S.timer) clearTimeout(S.timer); if (S) S.timer = null; }
  function poll(ms) {
    var mine = S;
    stopPoll();
    var due = mine.items.filter(moving);
    var waits = mine.items.filter(function (x) { return x.state === "scheduled"; });
    if (!due.length && !waits.length) return;
    mine.timer = setTimeout(function () {
      if (S !== mine) return;
      var now = mine.items.filter(moving);
      if (!now.length) { poll(); return; }
      var one = now[mine.turn++ % now.length];
      refresh(one.id).then(function (ok) { if (S === mine) poll(ok === true ? POLL : ok || SLOW); });
    }, ms || (due.length ? POLL : SLOW));
  }

  /* ---- the list ---- */
  function chip(it) {
    if (it.state === "scheduled") return ["Scheduled", "is-waiting"];
    if (it.state === "waiting" || it.state === "sending") return ["Sending", "is-sending"];
    if (it.state === "finished") return ["Sent", "is-finished"];
    if (it.state === "stopped") return ["Stopped", "is-stopped"];
    if (it.state === "cancelled") return ["Cancelled", "is-stopped"];
    return neverSent(it) ? ["Not sent", "is-ended"] : ["Sent", "is-ended"];
  }
  function neverSent(it) { return it.state === "ended" && !!it.scheduled_at && !num(it.sent) && !num(it.failed) && !num(it.waiting); }
  /* the numbers have their own column; one that has not started, or never will, has none to show */
  function counts(it) {
    var td = h("td", "ib-bk-nums");
    if (it.state !== "scheduled" && it.state !== "cancelled") { td.textContent = num(it.sent) + " / " + num(it.skipped) + " / " + num(it.failed); return td; }
    return add(td, h("span", "", "-", { "aria-hidden": "true" }), h("span", "bl-sr", it.state === "scheduled" ? "None yet" : "None"));
  }
  function why(it) {
    if (it.waiting_for_broadcast === true) return "Waiting for another broadcast to finish";
    if (it.state === "stopped") return "You stopped it part-way.";
    if (it.state !== "ended") return "";
    var reason = K.PIC_END[it.end_reason] || NOT_SENT[it.end_reason] || "Sending ended early.";
    return neverSent(it) ? "Not sent. " + reason : reason;
  }
  function keep(mk, node) { node.setAttribute("data-mk", mk); S.keys[mk] = node; return node; }
  function focusMk(mk) { if (S && S.keys[mk]) K.focusOn(S.keys[mk]); }
  function list(body, pane) {
    if (S.note) add(body, K.note(S.note));
    var sec = h("section", "ib-bk-dc ib-bk-histsec");
    var go = keep("sc-new", btn("Schedule message", "primary", null, function () {
      if (S.items.filter(function (x) { return x.state === "scheduled"; }).length >= MAX) { S.note = FULL; draw(); focusMk("sc-new"); return; }
      openForm(null);
    }));
    add(sec, add(h("div", "ib-bk-dh"), h("h2", "", "Scheduled Messenger messages"), go)); add(body, sec);
    if (!S.items.length) add(sec, h("p", "pm-meta", "Nothing is scheduled yet."));
    else {
      var box = h("div", "ib-bk-tbox"), tbl = h("table", "ib-bk-table ib-sc-table"), head = h("tr");
      ["Date and time", "Audience", "Sent / Skipped / Failed", "Message", "Status", ""].forEach(function (t, i) {
        var th = h("th", i === 5 ? "ib-bk-th-act" : "", t, { scope: "col" }); if (i === 5) add(th, h("span", "bl-sr", "Actions")); add(head, th);
      });
      add(tbl, add(h("thead"), head));
      var tb = h("tbody");
      S.items.forEach(function (it) {
        var tr = h("tr", "ib-bk-tr ib-sc-tr", null, { "data-sc": it.id });
        var msg = h("td", "ib-bk-rtext", it.image_id ? null : it.text || "");
        if (it.image_id) {
          var img = S.broken[it.image_id] ? null : h("img", "", null, { src: K.imageUrl(it.image_id), alt: "" });
          if (img) img.addEventListener("error", function () { if (S) picFailed(it, img); });
          add(msg, add(h("div", "cb-tn"), img, h("span", "", it.text || "Picture")));
        }
        add(tr, h("td", "ib-bk-when", K.when(it.scheduled_at) + " (Manila)"), h("td", "ib-bk-aud", "Everyone with an open 24-hour window"), counts(it), msg);
        var state = chip(it), cell = h("td", "cb-st"); add(cell, h("span", "ib-bk-chip " + state[1], state[0]));
        var words = why(it); if (words) add(cell, h("span", "ib-sc-why", words));
        if (num(it.partly)) add(cell, h("span", "ib-sc-why", K.partlyLine(it.partly)));
        if (it.state === "ended" && (it.end_reason === "page_disconnected" || it.end_reason === "page_invalid")) {
          var fix = keep("sc-connect-" + it.id, btn("Open Messenger settings", "ghost", null, function () { window.NOInboxScreens.open("messenger-settings"); }));
          fix.classList.add("ib-bk-view"); add(cell, add(h("span", "ib-sc-why"), fix));
        }
        add(tr, cell);
        var ac = h("td", "ib-bk-act"), acts = h("div", "ib-sc-acts");
        var act = function (label, mk, fn) { var x = keep(mk, btn(label, "ghost", null, fn)); x.classList.add("ib-bk-view"); x.disabled = S.busy === it.id; add(acts, x); };
        if (it.state === "scheduled") {
          act("Edit", "sc-edit-" + it.id, function () { openForm(it); });
          act("Cancel", "sc-cancel-" + it.id, function () { S.confirm = { type: "cancel", item: it }; draw(); });
        }
        if (it.state === "waiting" || it.state === "sending") act("Stop", "sc-stop-" + it.id, function () { S.confirm = { type: "stop", item: it }; draw(); });
        if (acts.firstChild) add(ac, acts);
        add(tr, ac); add(tb, tr);
      });
      add(tbl, tb); add(box, tbl); add(sec, box);
    }
    if (S.next) {
      var next = keep("sc-more", btn("Load more", "ghost", null, more)); next.disabled = S.loadingMore; add(sec, next);
    }
    if (!S.confirm) return;
    var q = S.confirm, cancel = q.type === "cancel", opener = "sc-" + q.type + "-" + q.item.id;
    var asked = K.popup(pane, cancel ? "Cancel the message scheduled for " + K.when(q.item.scheduled_at) + "?" : "Stop sending this message?",
      cancel ? [] : [h("p", "ib-bk-dlg-t", "People it has not reached yet will not get it.")], cancel ? "Keep it" : "Keep sending", cancel ? "Yes, cancel it" : "Stop sending",
      function () { S.confirm = null; draw(); focusMk(opener); }, function () { end(q); });
    asked.yes.parentNode.parentNode.parentNode.classList.add(cancel ? "cb-cancel" : "cb-stop");
  }
  /* Cancel (before it starts) or Stop (after). The one that lost the race says so, and the row is read again. */
  function end(q) {
    var mine = S, run = mine.run, id = q.item.id, cancel = q.type === "cancel";
    mine.confirm = null; mine.busy = id; mine.note = ""; mine.hush = false; mine.acted++; draw();
    var path = cancel ? BASE + encodeURIComponent(id) + "/cancel/" : "broadcasts/" + encodeURIComponent(id) + "/stop/";
    K.call("POST", path, {}).then(function (res) {
      if (S !== mine || run !== mine.run || res.status === 401) return;
      mine.busy = ""; mine.acted++; /* also what was asked while this was on its way */
      if (res.ok && good(res.data)) {
        replace(res.data);
        mine.note = cancel ? "The scheduled message was cancelled." : "Stopped. " + num(res.data.sent) + " had been sent.";
        if (redraw()) focusMk("sc-new");
        poll(); return;
      }
      mine.note = K.msgOf(res, cancel ? "We could not cancel it. Please try again." : "We could not stop it. Please try again.");
      if (redraw()) focusMk("sc-new");
      refresh(id).then(function (ok) { if (S === mine) poll(ok === LIMITED ? LIMITED : 0); });
    });
  }

  /* ---- the form ---- */
  function slotProblem(date, time, now) {
    var ms = U.slotMs(date, time);
    if (ms === null) return "";
    return ms < now + MIN_AHEAD ? TOO_SOON : ms > now + DAYS * 86400000 ? TOO_FAR : "";
  }
  /* every hour of the day, unlike SMS: only "not too soon" and "not too far" */
  function timeOptions(now, date) {
    var out = [];
    for (var m = 0; m < 1440; m += STEP) {
      var k = (m < 600 ? "0" : "") + Math.floor(m / 60) + ":" + (m % 60 < 10 ? "0" : "") + (m % 60);
      if (!slotProblem(date, k, now)) out.push([k, U.timeLabel(k)]);
    }
    return out;
  }
  function dateOptions(now) {
    var out = [];
    for (var i = 0; i <= DAYS; i++) {
      var k = U.dateKey(U.manila(now + i * 86400000));
      if (timeOptions(now, k).length) out.push([k, (i === 0 ? "Today, " : i === 1 ? "Tomorrow, " : "") + U.dateLabel(k)]);
    }
    return out;
  }
  function openForm(it) {
    S.view = "form"; S.edit = it; S.note = ""; S.err = ""; S.picErr = ""; S.picBusy = false; S.pic = null; S.msg = ""; S.date = ""; S.time = ""; S.key = null; S.saving = false; S.unconfirmed = false;
    if (it) {
      var p = U.manila(Date.parse(it.scheduled_at));
      S.msg = it.text || ""; S.date = U.dateKey(p); S.time = (p.h < 10 ? "0" : "") + p.h + ":" + (p.mi < 10 ? "0" : "") + p.mi;
      if (it.image_id) S.pic = { url: K.imageUrl(it.image_id), name: "Picture", saved: true };
    }
    S.origDate = S.date; S.origTime = S.time;
    stopPoll(); draw(); focusMk("sc-back");
  }
  function toList(note) { S.view = "list"; S.edit = null; S.note = note || ""; S.pic = null; draw(); focusMk("sc-new"); poll(); }
  function form(body) {
    var cols = h("div", "ib-bk-cols"), main = h("div", "ib-bk-colmain"), aside = h("div", "ib-bk-aside");
    var c = K.card(S.edit ? "Edit scheduled message" : "Schedule a message: write it and choose when"); c.classList.add("ib-bk-formcard");
    var wrap = h("div", "ib-bk-form ib-sc-form"); add(c, wrap);
    add(wrap, K.iconNote(RULE));
    var count = h("span", "ib-count", "", { id: "cb-sc-c" });
    var f = h("div", "pm-field"); add(f, add(h("div", "cb-lab"), h("label", "pm-label", "Message", { "for": "cb-sc-t" }), count));
    var ta = keep("sc-text", h("textarea", "pm-input ib-ta", null, { id: "cb-sc-t", rows: "4", "aria-describedby": "cb-sc-c" })); ta.value = S.msg; add(f, ta); add(wrap, f);
    var tooLong = h("p", "field-err", "Too long. Shorten it to " + S.max.toLocaleString("en-US") + " characters.", { role: "alert" }); add(wrap, tooLong);
    var mine = S;
    var pic = K.picture(wrap, S, S.canPic, function (what) {
      if (S !== mine || S.view !== "form") return;
      dropKey(); S.err = ""; draw();
      if (what) focusMk(what === "chosen" ? S.keys["sc-go"] && !S.keys["sc-go"].disabled ? "sc-go" : "pic-remove" : "pic-attach");
    }, function () { dropKey(); draw(); focusMk(S.keys["pic-attach"] ? "pic-attach" : "sc-text"); });
    if (pic.pick) S.keys["pic-attach"] = pic.pick;
    if (pic.remove) S.keys["pic-remove"] = pic.remove;
    if (!S.canPic && S.pic) add(wrap, h("p", "field-err", K.WORDS.off));
    var now = Date.now(), dates = dateOptions(now);
    /* an edit that keeps its saved time is not checked again, here or by the server */
    var saved = S.edit && S.date === S.origDate && S.time === S.origTime;
    if (saved && !dates.some(function (o) { return o[0] === S.date; })) dates.unshift([S.date, U.dateLabel(S.date)]);
    if (!dates.some(function (o) { return o[0] === S.date; })) S.date = dates[0][0];
    function times() {
      var t = timeOptions(Date.now(), S.date);
      if (S.edit && S.date === S.origDate && !t.some(function (o) { return o[0] === S.origTime; })) { t.push([S.origTime, U.timeLabel(S.origTime)]); t.sort(); }
      if (!t.some(function (o) { return o[0] === S.time; })) S.time = t[0][0];
      return t;
    }
    function options(sel, items, value) { K.clear(sel); items.forEach(function (o) { add(sel, h("option", "", o[1], { value: o[0] })); }); sel.value = value; }
    var row = h("div", "ib-sc-when");
    var fd = h("div", "pm-field"), sd = h("select", "ib-input", null, { id: "cb-sc-date" }); add(fd, h("label", "pm-label", "Date", { "for": "cb-sc-date" }), sd); options(sd, dates, S.date);
    var ft = h("div", "pm-field"), st = h("select", "ib-input", null, { id: "cb-sc-time" }); add(ft, h("label", "pm-label", "Time (Manila)", { "for": "cb-sc-time" }), st); options(st, times(), S.time);
    add(row, fd, ft); add(wrap, row);
    add(wrap, h("p", "ib-bk-will ib-fn-hint", TIME_HINT));
    add(wrap, S.errLine = h("p", "field-err", "", { role: "alert" }), S.warnLine = h("p", "field-err", "", { role: "alert" })); showErr();
    var go = keep("sc-go", btn(S.saving ? "Saving…" : S.edit ? "Save changes" : "Schedule", "primary", null, save));
    /* after a first save with no certain answer the list is read again, so it can be checked */
    var back = keep("sc-back", btn("Back to list", "ghost", null, function () { toList(""); if (S.unconfirmed) load(function () { focusMk("sc-new"); }, true); }));
    add(wrap, add(h("div", "ib-bk-actions"), add(h("div", "ib-bk-btns"), back, go)));
    function sync() {
      var n = K.length(S.msg), over = K.length(S.msg.trim()) > S.max;
      count.textContent = n + " / " + S.max; count.classList.toggle("cb-over", over); tooLong.hidden = !over;
      go.disabled = S.saving || S.picBusy || over || !(S.msg.trim() || S.pic);
    }
    ta.addEventListener("input", function () { S.msg = ta.value; dropKey(); sync(); });
    sd.addEventListener("change", function () { S.date = sd.value; slotPicked(); options(st, times(), S.time); if (st.ibSync) st.ibSync(); });
    st.addEventListener("change", function () { S.time = st.value; slotPicked(); });
    sync(); add(main, c);
    var rules = h("section", "dash-card ib-bk-rules"), ul = h("ul", "ib-bk-left");
    RULES.forEach(function (x, i) { add(ul, h("li", "", i === 0 && S.canPic ? PIC_RULE : x)); });
    add(rules, h("h2", "", "How scheduled sending works"), ul); add(aside, rules); add(cols, main, aside); add(body, cols);
    var combo = window.NOStoreInbox && window.NOStoreInbox.combo;
    if (combo) { combo(sd, "Date", { blankEmpty: true }); combo(st, "Time", { blankEmpty: true }); }
    /* while the save is on its way the form cannot be changed or left, so the answer belongs to what is on the screen */
    if (S.saving) {
      [ta, pic.pick, pic.remove, sd, st, back].forEach(function (x) { if (x) x.disabled = true; });
      if (sd.ibSync) { sd.ibSync(); st.ibSync(); }
      keep("sc-wait", c).setAttribute("tabindex", "-1");
    }
  }
  /* Anything that drops the request_id drops the promise it stood for: after no certain answer, the next save is a new one. */
  function dropKey() { S.key = null; if (S.err === UNSURE) S.err = ""; showErr(); }
  /* The form's error, and, for as long as the first save is unconfirmed and its request_id is gone, the words that say so beside it. */
  function showErr() {
    if (!S.errLine) return;
    [[S.errLine, S.err], [S.warnLine, S.unconfirmed && !S.key ? CHANGED : ""]].forEach(function (x) { x[0].textContent = x[1]; x[0].hidden = !x[1]; });
  }
  /* A new date or time: the form's error goes. */
  function slotPicked() { dropKey(); S.err = ""; showErr(); }
  /* A new one, or only what changed of an edited one. A new picture goes as an upload, with the changed words and time beside it. */
  function save() {
    var mine = S, run = mine.run, it = mine.edit, text = mine.msg.trim(), moved = !it || mine.date !== mine.origDate || mine.time !== mine.origTime;
    var bad = moved ? slotProblem(mine.date, mine.time, Date.now()) : "";
    if (bad) { mine.err = bad; draw(); focusMk("sc-go"); return; }
    var at = U.isoOf(mine.date, mine.time), file = mine.pic && mine.pic.file, request;
    var fields = {};
    if (!it) {
      mine.key = mine.key || K.newKey();
      fields = { request_id: mine.key, scheduled_at: at, text: text };
      request = function () { return file ? K.upload(BASE + "picture/", fields, file) : K.call("POST", BASE, fields); };
    } else {
      var path = BASE + encodeURIComponent(it.id) + "/";
      if (text !== (it.text || "")) fields.text = text;
      if (moved) fields.scheduled_at = at;
      if (file) request = function () { return K.upload(path + "picture/", fields, file); };
      else {
        if (it.image_id && !mine.pic) fields.remove_picture = true;
        if (!Object.keys(fields).length) { toList(""); return; }
        request = function () { return K.call("PATCH", path, fields); };
      }
    }
    mine.saving = true; mine.err = ""; mine.acted++; draw(); focusMk("sc-wait");
    request().then(function (res) {
      if (S !== mine || run !== mine.run || res.status === 401) return;
      mine.saving = false; mine.acted++;
      var code = res.data && res.data.code;
      if (res.ok && good(res.data)) {
        mine.unconfirmed = false;
        var note = it ? "Your changes were saved." : "Scheduled for " + K.when(res.data.scheduled_at) + " (Manila time).";
        mine.edit = null; mine.pic = null; mine.note = note; put(res.data);
        load(function () { focusMk("sc-new"); });
        return;
      }
      if (code === "already_started") { mine.note = K.msgOf(res, ""); mine.edit = null; mine.pic = null; load(function () { focusMk("sc-new"); }); return; }
      var unsure = res.status === 0 || res.ok || res.status >= 500 && code !== "pictures_unavailable"; /* a 200 that cannot be read says nothing */
      if (unsure && !it) mine.unconfirmed = true;
      mine.err = unsure ? it ? "We could not reach the server. Please try again." : UNSURE : K.msgOf(res, FAILED);
      if (code === "pictures_off") { mine.canPic = false; if (mine.pic && !mine.pic.saved) mine.pic = null; dropKey(); }
      if (mine.view === "form") { draw(); focusMk("sc-go"); }
    });
  }

  function draw() {
    if (!S) return;
    var had = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-mk");
    var frame = K.screen(S.root, "Schedule Messenger message"), body = frame.body;
    body.classList.add("cb-sc");
    S.keys = {}; S.errLine = null; S.warnLine = null;
    if (S.view === "list") list(body, frame.pane);
    else if (S.view === "form") form(body);
    else {
      var c = K.card("Scheduled Messenger messages"); add(body, c);
      if (S.view === "loading") { c.setAttribute("aria-busy", "true"); add(c, h("p", "", "Loading…")); }
      else if (S.view === "closed") add(c, h("p", "", K.WORDS.closed));
      else add(c, h("p", "", S.why || "We could not load your scheduled messages." + (S.unconfirmed ? "" : " Nothing was changed.")), keep("sc-retry", btn("Try again", "ghost", null, function () { load(); })));
    }
    if (had && !S.confirm) focusMk(had);
  }

  function show(root) {
    S = { root: root, view: "loading", run: 0, acted: 0, turn: 0, items: [], next: null, loadingMore: false, paged: 0, canPic: false, max: K.TEXT, keys: {}, note: "", why: "", confirm: null, busy: "",
      hush: false, tried: Object.create(null), broken: Object.create(null), rereads: 0, rereading: false, edit: null, msg: "", pic: null, picErr: "", picBusy: false, date: "", time: "", origDate: "", origTime: "", key: null, unconfirmed: false, err: "", errLine: null, warnLine: null, saving: false, timer: null, later: null };
    load();
  }
  function hide() { stopPoll(); stopAgain(); S = null; }

  (window.NOInboxScreenList = window.NOInboxScreenList || {})["msg-schedule"] = { channel: "messenger", needs: "broadcast", look: "so-sms", show: show, hide: hide };
})();
