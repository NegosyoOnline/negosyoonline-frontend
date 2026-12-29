/* Messenger Broadcast inside the Inbox card (ClickUp z8uq9n1kk7; SCOPE section 10): the member site's store owner only. One message, a picture, or both, to the
   people whose 24-hour window is open: write, choose people, Preview, ONE Send, progress with Stop, results. The server sends; leaving this screen stops only the
   asking. A retry of the same send carries the same request_id, so it cannot go out twice. Plain ES5. */
(function () {
  var K = window.NOInboxMsgKit;
  var h = K.h, add = K.add, btn = K.btn;
  var BASE = "broadcasts/";
  var POLL = 4000, SLOW = 15000, LIMITED = 60000; /* the server allows 1,200 of these an hour; past that it answers 429 */
  var UNSURE = "We could not confirm that it was sent. If you press Send again, it will not go out twice.";
  var CHANGED = "We could not confirm that the first one was sent. If you send this changed one, some people may get both.";
  var FAILED = "We could not send it. Please try again.";
  var ENDS = {
    page_disconnected: "Your Facebook Page was disconnected.", page_invalid: "Your Facebook Page was disconnected.", page_changed: "Your Facebook Page was changed.",
    empty_audience: "Nobody's 24-hour window was open at that time.", site_held: "This store was on hold.", billing_only: "This store was on hold.",
    switched_off: "Messenger Broadcast was not available at that time.", not_configured: "Messenger Broadcast was not available at that time.",
    missed: "The scheduled time was missed.", broadcast_running: "Another broadcast was still sending.", stalled: "Nothing could be sent for 30 minutes.",
    meta_blocked: "Facebook paused sending from your Page.", no_permission: "Facebook did not allow sending from your Page."
  };
  var RECONNECT = ["page_disconnected", "page_invalid", "page_changed"];
  var WHY = {
    window_closed: "24-hour window closed", conversation_removed: "Conversation removed", page_changed: "Facebook Page changed", may_have_arrived: "May have arrived. Not sent again.",
    no_permission: "Facebook did not allow it", unreachable: "Could not be reached", refused: "Facebook did not accept it", text_not_sent: "Picture sent. Message not sent.",
    text_unknown: "Picture sent. The message may have arrived.", picture_unknown: "The picture may have arrived. Message not sent."
  };
  var CHIP = { waiting: ["Sending", "is-sending"], sending: ["Sending", "is-sending"], finished: ["Finished", "is-finished"], stopped: ["Stopped", "is-stopped"], ended: ["Ended", "is-ended"] };
  var S = null;
  /* What a refusal left unsent (another broadcast was running): kept for as long as the page is open, which is one store's. */
  var UNSENT = ["msg", "pic", "lost", "off", "seen", "key", "doubt", "line"], KEPT = null, LATEST = null; /* LATEST: the screen opened last */
  var GONE = Object.create(null); /* request_ids certainly answered as gone: what went under one is never kept or offered again */
  /* `doubt` says which earlier sends may have gone out, by request_id: `open` of them are still on their way, `unsure` once one got no certain answer. A
     request_id stops counting only when its own sends are answered: known as sent (GONE), or certainly not sent. Another one being accepted changes nothing.
     It travels with the unsent text (and with `line`, which tells a screen holding that text from another one), until the owner starts a new empty message. */
  function newDoubt() { return Object.create(null); }
  /* any but the request_id the form holds: pressing Send again for that one cannot go out twice */
  function doubtful(doubt, held) { return Object.keys(doubt).some(function (k) { return k !== held && !GONE[k] && (doubt[k].open > 0 || doubt[k].unsure); }); }
  /* Anything that drops the request_id drops the promise it stood for: after no certain answer, the next send is a new one. */
  function dropKey() { S.key = null; if (S.err === UNSURE) S.err = ""; showErr(); }
  /* The form's error, and beside it the warning about the first one while it is unconfirmed and its request_id is gone. */
  function showErr() {
    if (!S.errLine) return;
    [[S.errLine, S.err], [S.warnLine, doubtful(S.doubt, S.key) ? CHANGED : ""]].forEach(function (x) { x[0].textContent = x[1]; x[0].hidden = !x[1]; });
  }
  function errLines(c) { add(c, S.errLine = h("p", "field-err", "", { role: "alert" }), S.warnLine = h("p", "field-err", "", { role: "alert" })); showErr(); }
  function keepUnsent(s) { if (!s.unsent || GONE[s.key]) return; KEPT = {}; UNSENT.forEach(function (k) { KEPT[k] = s[k]; }); }

  function active(b) { return !!b && (b.state === "waiting" || b.state === "sending"); }
  function num(v) { return typeof v === "number" && v > 0 ? v : 0; }

  /* Who the owner unticked is kept by ref for as long as this screen is open, so reading the list again never ticks them back. A new person comes ticked. */
  function tick(p, on) { p.on = on; if (on) delete S.off[p.ref]; else S.off[p.ref] = true; if (S.seen) S.seen[p.ref] = true; }

  /* ---- reads ---- */
  /* S.view: "loading" | "closed" | "down" | "blocked" | "empty" | "compose" | "results" */
  function load() {
    var mine = S;
    stopPoll(); mine.view = "loading"; draw();
    K.call("GET", BASE + "latest/").then(function (res) {
      if (S !== mine || res.status === 401) return;
      if (res.status === 404) { mine.view = "closed"; draw(); return; }
      if (!res.ok || !res.data || res.data.broadcast === undefined) { mine.view = "down"; mine.why = res.status === 403 || res.status === 429 ? K.msgOf(res, "") : ""; draw(); if (res.status === 429) later(load); return; }
      mine.canPic = res.data.messenger_image_available === true;
      var b = res.data.broadcast;
      if (active(b)) { showResults(b); return; }
      mine.last = b || null;
      loadPeople();
    });
  }
  function loadPeople() {
    var mine = S;
    mine.view = "loading"; draw();
    K.call("GET", BASE + "audience/").then(function (res) {
      if (S !== mine || res.status === 401) return;
      if (res.status === 404) { mine.view = "closed"; draw(); return; }
      var d = res.data;
      if (!res.ok || !d || !Array.isArray(d.people)) {
        var code = d && d.code;
        mine.view = code === "page_not_connected" || res.status === 409 || res.status === 403 ? "blocked" : "down";
        mine.why = res.status === 409 || res.status === 403 || res.status === 429 ? K.msgOf(res, "") : "";
        mine.reconnect = code === "page_not_connected";
        draw(); if (res.status === 429) later(loadPeople); return;
      }
      mine.listId = d.list_id;
      mine.max = typeof d.max_text === "number" && d.max_text > 0 ? d.max_text : K.TEXT;
      mine.canPic = d.messenger_image_available === true;
      if (!mine.canPic) takePic(mine);
      mine.people = d.people.filter(function (p) { return p && typeof p.ref === "string"; }).map(function (p) {
        /* only some were ticked for what was not sent: somebody new comes unticked */
        if (mine.seen && !mine.seen[p.ref]) { mine.seen[p.ref] = true; mine.off[p.ref] = true; }
        return { ref: p.ref, name: p.display_name || "Messenger customer", minutes: Math.floor(num(p.seconds_left) / 60), on: !mine.off[p.ref] };
      });
      mine.view = mine.people.length ? "compose" : "empty";
      draw();
    });
  }
  /* a stopped one still counts the message that was already on its way when Stop was pressed */
  function moving(b) { return active(b) || num(b.waiting) > 0; }
  function showResults(b) {
    S.b = b; S.view = "results"; draw();
    if (moving(b)) poll(POLL);
  }
  function stopPoll() { if (S && S.timer) clearTimeout(S.timer); if (S) S.timer = null; }
  function poll(ms) {
    var mine = S;
    stopPoll();
    mine.timer = setTimeout(function () {
      if (S !== mine) return;
      refresh(mine.b.id);
    }, ms);
  }
  /* A read refused for the hourly limit: the screen says so and asks again by itself. */
  function later(fn) {
    var mine = S;
    stopPoll();
    mine.timer = setTimeout(function () { if (S === mine && mine.view === "down") fn(); }, LIMITED);
  }
  /* A poll refused for it: said once, what is shown stays, and the next ask is slower. */
  function busyPoll(res) {
    if (!S.slowed && window.NOOwner.toast) window.NOOwner.toast("That did not work", K.msgOf(res, "Please try again."), "error");
    S.slowed = true;
    poll(LIMITED);
  }
  function refresh(id) {
    var mine = S, stops = mine.stops;
    K.call("GET", BASE + encodeURIComponent(id) + "/").then(function (res) {
      if (S !== mine || stops !== mine.stops) return; /* asked before Stop was answered: older than what is shown */
      if (res.status === 401 || !mine.b || mine.b.id !== id || mine.view !== "results") return;
      if (res.status === 404) return;
      if (res.status === 429) { busyPoll(res); return; }
      if (!res.ok || !res.data || typeof res.data.state !== "string") { poll(SLOW); return; }
      mine.slowed = false;
      var changed = JSON.stringify(res.data) !== JSON.stringify(mine.b);
      mine.b = res.data; mine.stopping = false;
      if (changed) draw();
      if (moving(mine.b)) poll(POLL);
    });
  }

  /* ---- the send ---- */
  function chosen() { return S.people.filter(function (p) { return p.on; }); }
  function send() {
    var mine = S, on = chosen(), off = mine.people.filter(function (p) { return !p.on; });
    var refs = function (list) { return list.map(function (p) { return p.ref; }); };
    var text = mine.msg.trim(), pic = mine.pic, doubt = mine.doubt, file = pic ? pic.file : undefined;
    mine.confirm = false; mine.sending = true; mine.err = ""; var key = mine.key = mine.key || K.newKey();
    var sent = doubt[key] || (doubt[key] = { open: 0, unsure: false }); sent.open++;
    draw(); focusMk("bc-wait");
    var which = off.length <= on.length ? "all_except" : "only", list = refs(which === "all_except" ? off : on), request;
    if (pic) {
      var fields = { list_id: mine.listId, request_id: mine.key, text: text };
      fields[which] = JSON.stringify(list);
      request = K.upload(BASE + "picture/", fields, pic.file);
    } else {
      var body = { list_id: mine.listId, request_id: mine.key, text: text };
      body[which] = list;
      request = K.call("POST", BASE, body);
    }
    request.then(function (res) {
      if (res.status === 401) return;
      var code = res.data && res.data.code, gone = res.ok && res.data && typeof res.data.id === "string";
      var unsure = res.status === 0 || res.ok && !gone || res.status >= 500 && code !== "pictures_unavailable"; /* a 200 that cannot be read says nothing */
      sent.open--; if (unsure) sent.unsure = true;
      if (gone) { GONE[key] = true; if (KEPT && KEPT.key === key) KEPT = null; }
      if (code === "broadcast_running") {
        mine.unsent = true;
        if (on.length < mine.people.length) { mine.seen = Object.create(null); mine.people.forEach(function (p) { mine.seen[p.ref] = true; }); }
      }
      if (S !== mine) { /* the screen was left while it was being sent: newer kept text is never taken out or written over */
        if (gone) {
          if (KEPT && holds(KEPT, text, file)) KEPT = null;
          dropSent(text, file);
        } else if (LATEST === mine || !KEPT && !(S && S.unsent)) keepUnsent(mine); /* unless newer text is kept, or the open screen will keep its own */
        if (S && S.doubt === doubt) showErr();
        return;
      }
      mine.sending = false;
      if (gone) {
        fresh(); K.say("Sending started."); showResults(res.data); focusMk("bc-stop"); return;
      }
      mine.err = unsure ? UNSURE : K.msgOf(res, FAILED);
      if (code === "broadcast_running") { mine.note = mine.err; load(); return; } /* the running one is shown: its refusal goes with it */
      if (code === "list_expired" || code === "page_changed" || code === "empty_audience" || code === "page_not_connected") { loadPeople(); return; }
      if (code === "pictures_off") { mine.canPic = false; takePic(mine); dropKey(); }
      draw(); focusMk("bc-preview");
    });
  }
  function fresh() { S.msg = ""; S.pic = null; S.lost = undefined; S.picErr = ""; S.key = null; S.doubt = newDoubt(); S.line = {}; S.err = ""; S.note = ""; S.unsent = false; S.seen = null; KEPT = null; }
  /* The page took the picture away (pictures were turned off): that is not the owner changing what was written. */
  function takePic(s) { if (s.pic) { s.lost = s.pic.file; s.pic = null; } }
  /* `s` still holds what went: the same words and the same picture, or none because the page took it away. */
  function holds(s, text, file) { return s.msg.trim() === text && ((s.pic ? s.pic.file : undefined) === file || !s.pic && s.lost === file); }
  /* It went after all, and the screen opened since still holds it as unsent: not offered again. The doubt about other sends stays. */
  function dropSent(text, file) {
    if (!S || !S.unsent || !holds(S, text, file)) return;
    var doubt = S.doubt;
    fresh(); S.doubt = doubt; S.off = Object.create(null); S.confirm = false;
    S.people.forEach(function (p) { p.on = true; });
    if (S.view === "compose") draw();
  }
  /* After one that was really sent: an empty message and everybody ticked. After a refusal because another was running: what was not sent is still there. */
  function another() {
    if (S.unsent) S.err = "";
    else { fresh(); S.off = Object.create(null); }
    S.last = S.b; loadPeople();
  }
  function stopSending() {
    var mine = S, id = mine.b.id;
    mine.stopping = true; stopPoll(); draw();
    K.call("POST", BASE + encodeURIComponent(id) + "/stop/", {}).then(function (res) {
      if (S !== mine || res.status === 401) return;
      mine.stopping = false; mine.stops++;
      if (res.ok && res.data && typeof res.data.state === "string") { showResults(res.data); focusMk("bc-new"); return; }
      if (res.data && res.data.code === "not_running") { refresh(id); return; }
      if (window.NOOwner.toast) window.NOOwner.toast("That did not work", K.msgOf(res, "We could not stop it. Please try again."), "error");
      draw(); poll(res.status === 429 ? LIMITED : POLL); focusMk("bc-stop");
    });
  }

  /* ---- drawing ---- */
  function focusMk(mk) { if (S && S.keys[mk]) K.focusOn(S.keys[mk]); }
  function keep(mk, node) { node.setAttribute("data-mk", mk); S.keys[mk] = node; return node; }
  function open(screen) { window.NOInboxScreens.open(screen); }
  function lastLine() {
    var b = S.last;
    if (!b) return null;
    var p = h("p", "pm-meta", "Last broadcast: " + num(b.sent) + " sent, " + num(b.skipped) + " skipped, " + num(b.failed) + " failed. ");
    var view = keep("bc-results", h("button", "cb-link", "View", { type: "button" }));
    view.addEventListener("click", function () { S.b = b; S.view = "results"; draw(); focusMk("bc-new"); });
    return add(p, view);
  }
  function draw() {
    if (!S) return;
    var had = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-mk");
    var scroll = S.list ? S.list.scrollTop : 0;
    var frame = K.screen(S.root, "Messenger broadcast"), body = frame.body;
    body.classList.add("cb-bc");
    S.keys = {}; S.list = null; S.errLine = null; S.warnLine = null;
    var c = K.card("Broadcast on Messenger", S.view === "results" ? CHIP[S.b.state] : null);
    add(body, c);
    if (S.view === "loading") { c.setAttribute("aria-busy", "true"); add(c, h("p", "", "Loading…")); }
    else if (S.view === "closed") add(c, h("p", "", K.WORDS.closed));
    else if (S.view === "down") add(c, h("p", "", S.why || "We could not load Messenger Broadcast. Nothing was sent."), keep("bc-retry", btn("Try again", "ghost", null, load)));
    else if (S.view === "blocked") add(c, h("p", "", S.why || "Messenger Broadcast cannot send right now.", { role: "alert" }),
      S.reconnect ? keep("bc-settings", btn("Open Messenger settings", "primary", null, function () { open("messenger-settings"); })) : null, lastLine());
    else if (S.view === "empty") { add(c, lastLine(), h("h3", "cb-h3", "No one to send to right now"),
      h("p", "", "You can broadcast to customers who messaged your Page in the last 24 hours. They will show here when they do.")); errLines(c); }
    else if (S.view === "compose") compose(c, frame.pane);
    else results(c);
    if (S.list) S.list.scrollTop = scroll;
    if (had && !S.confirm) focusMk(had);
  }
  function compose(c, pane) {
    c.classList.add("ib-bk-form");
    add(c, lastLine());
    var count = h("span", "ib-count", "", { id: "cb-bc-c" });
    var f = h("div", "pm-field"); add(f, add(h("div", "cb-lab"), h("label", "pm-label", "Message", { "for": "cb-bc-t" }), count));
    /* no maxlength: a pasted text is never cut; the count says it is too long */
    var ta = keep("bc-text", h("textarea", "pm-input ib-ta", null, { id: "cb-bc-t", rows: "4", placeholder: "Type your message", "aria-describedby": "cb-bc-c" }));
    ta.value = S.msg; add(f, ta); add(c, f);
    var tooLong = h("p", "field-err", "Too long. Shorten it to " + S.max.toLocaleString("en-US") + " characters.", { role: "alert" }); add(c, tooLong);
    var mine = S;
    var pic = K.picture(c, S, S.canPic, function (what) {
      if (S !== mine) return;
      if (what === "chosen") S.lost = undefined;
      dropKey(); S.err = ""; draw();
      if (what) focusMk(what === "chosen" ? S.keys["bc-preview"] && !S.keys["bc-preview"].disabled ? "bc-preview" : "pic-remove" : "pic-attach");
    }, function () { S.lost = undefined; dropKey(); draw(); focusMk("pic-attach"); });
    if (pic.pick) S.keys["pic-attach"] = pic.pick;
    if (pic.remove) S.keys["pic-remove"] = pic.remove;
    var on = chosen().length, all = on === S.people.length;
    var tickAll = keep("bc-all", h("button", "cb-link", all ? "Untick all" : "Select all", { type: "button" }));
    tickAll.addEventListener("click", function () { S.people.forEach(function (p) { tick(p, !all); }); dropKey(); draw(); focusMk("bc-all"); });
    add(c, add(h("div", "cb-who"), h("p", "", on + " of " + S.people.length + " people selected", { id: "cb-bc-n" }), tickAll), h("p", "pm-meta", "Customers who messaged your Page in the last 24 hours."));
    var ul = S.list = h("ul", "cb-ppl");
    S.people.forEach(function (p, i) {
      var box = keep("bc-p" + i, h("input", "", null, { type: "checkbox" })); box.checked = p.on;
      box.addEventListener("change", function () { tick(p, box.checked); dropKey(); draw(); focusMk("bc-p" + i); });
      var soon = p.minutes < 60;
      var left = soon ? "Closes soon: " + p.minutes + " min left" : Math.floor(p.minutes / 60) + " hr left";
      add(ul, add(h("li"), add(h("label"), box, h("span", "n", p.name), h("span", "t" + (soon ? " soon" : ""), left))));
    });
    add(c, ul);
    errLines(c);
    var go = keep("bc-preview", btn(S.sending ? "Sending…" : "Preview", "primary", null, function () { S.confirm = true; draw(); }));
    function sync() {
      var n = K.length(S.msg), over = K.length(S.msg.trim()) > S.max;
      count.textContent = n + " / " + S.max; count.classList.toggle("cb-over", over); tooLong.hidden = !over;
      go.disabled = S.sending || S.picBusy || !on || over || !(S.msg.trim() || S.pic);
    }
    ta.addEventListener("input", function () { S.msg = ta.value; dropKey(); sync(); });
    sync();
    /* while the send is on its way the form cannot be changed (or left for the last results), so the answer belongs to what is on the screen */
    if (S.sending) {
      [ta, pic.pick, pic.remove, tickAll, S.keys["bc-results"]].forEach(function (x) { if (x) x.disabled = true; });
      S.people.forEach(function (p, i) { S.keys["bc-p" + i].disabled = true; });
      keep("bc-wait", c).setAttribute("tabindex", "-1");
    }
    add(c, add(h("div", "cb-ft"), h("p", "", "Sends as a Messenger message from your Page."), go));
    if (S.confirm) {
      var scroll = h("div", "cb-dlgscroll", null, { tabindex: "-1", role: "group", "aria-label": "Preview" });
      add(scroll, K.asSent(S.pic && S.pic.url, S.msg));
      K.popup(pane, "Send to " + K.ppl(on) + " now?",
        [h("p", "ib-bk-dlg-t cb-lead", "This is how your message will look."), S.pic && S.msg.trim() ? h("p", "ib-bk-dlg-t", "The picture goes first, then the text.") : null, scroll],
        "Back", "Send now", function () { S.confirm = false; draw(); focusMk("bc-preview"); }, send);
    }
  }
  /* The one line above the bar. */
  function line(b, total, waiting) {
    if (active(b)) return (total - waiting) + " of " + total + " done";
    if (b.state === "finished") {
      var at = K.when(b.finished_at), today = K.when(new Date().toISOString());
      /* "Jan 1, 2026, 10:32 AM": today's date is not repeated */
      var day = function (s) { return s.slice(0, s.lastIndexOf(",")); };
      return !at ? "Finished" : day(at) === day(today) ? "Finished today, " + at.slice(at.lastIndexOf(",") + 2) : "Finished " + at;
    }
    if (b.state === "stopped") return "You stopped this broadcast. " + K.ppl(waiting) + " did not get it.";
    var why = K.PIC_END[b.end_reason] || ENDS[b.end_reason] || "Sending ended early.";
    var never = b.scheduled_at && !num(b.sent) && !num(b.failed) && !num(b.waiting);
    return (never ? "Not sent. " : "") + why + " " + K.ppl(waiting) + " did not get it.";
  }
  function results(c) {
    if (!active(S.b)) S.note = "";
    else if (S.note) add(c, K.note(S.note));
    var b = S.b, on = active(b), waiting = on ? num(b.waiting) : num(b.not_sent), total = num(b.size), done = Math.max(0, total - (on ? waiting : 0));
    var lineP = h("p", "ib-bk-prog", null, { role: "status" }); add(lineP, h("strong", "", line(b, total, waiting))); add(c, lineP);
    var bar = h("div", "ib-bk-bar2", null, { role: "progressbar", "aria-label": "Sending progress", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-valuenow": String(done) }), inner = h("span");
    inner.style.width = (total ? done / total * 100 : 0) + "%"; add(bar, inner); add(c, bar);
    var dl = h("dl", "cb-nums");
    [["Sent", num(b.sent)], ["Skipped", num(b.skipped)], ["Failed", num(b.failed)], [on ? "Waiting" : "Not sent", waiting]].forEach(function (r) { add(dl, add(h("div"), h("dt", "", r[0]), h("dd", "", String(r[1])))); });
    add(c, dl);
    if (num(b.partly)) add(c, h("p", "cb-partly", K.partlyLine(b.partly)));
    var bad = Array.isArray(b.problems) ? b.problems : [];
    if (bad.length) {
      var list = S.list = h("ul", "cb-ppl");
      bad.forEach(function (p) {
        var why = p.reason === "may_have_arrived" && b.image_id && !b.text ? "May have arrived." : WHY[p.reason] || "Not sent";
        add(list, add(h("li"), add(h("div", "cb-r"), h("span", "n", p.display_name || "Messenger customer"), h("span", "why", why))));
      });
      add(c, h("h3", "cb-h3", "Skipped and failed"), list);
    }
    add(c, h("h3", "cb-h3", "Message"), K.asSent(b.image_id ? K.imageUrl(b.image_id) : "", b.text));
    var ft = h("div", "cb-ft");
    if (on) {
      var stop = keep("bc-stop", btn("Stop sending", "ghost", null, stopSending)); stop.disabled = !!S.stopping;
      add(ft, h("p", "", "You can leave this page. Sending continues."), stop);
    } else if (b.state === "ended" && RECONNECT.indexOf(b.end_reason) >= 0) add(ft, keep("bc-reconnect", btn("Reconnect Page", "primary", null, function () { open("messenger-settings"); })));
    else add(ft, keep("bc-new", btn("New broadcast", "primary", null, another)));
    add(c, ft);
  }

  function show(root) {
    S = { root: root, view: "loading", keys: {}, list: null, b: null, last: null, people: [], off: Object.create(null), listId: "", max: K.TEXT, canPic: false, msg: "", pic: null, picErr: "", picBusy: false,
      key: null, doubt: newDoubt(), line: {}, err: "", warnLine: null, note: "", unsent: false, seen: null, why: "", reconnect: false, confirm: false, sending: false, stopping: false, stops: 0, errLine: null, timer: null };
    if (KEPT) { UNSENT.forEach(function (k) { S[k] = KEPT[k]; }); S.unsent = true; KEPT = null; }
    LATEST = S;
    load();
  }
  function hide() { stopPoll(); if (S) keepUnsent(S); S = null; }

  (window.NOInboxScreenList = window.NOInboxScreenList || {})["msg-bulk"] = { channel: "messenger", needs: "broadcast", look: "so-sms", show: show, hide: hide };
})();
