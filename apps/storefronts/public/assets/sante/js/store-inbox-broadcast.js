/* Messenger Broadcast inside the Inbox card (ClickUp z8uq9n1kk7; SCOPE section 10): the member site's store owner only. It opens on the list of broadcasts, as
   Bulk SMS does (INBOX-BROADCAST-LIST-FIRST), with the running one's progress and Stop above it and each row's results under View. New broadcast opens the form:
   one message, a picture, or both, to the people whose 24-hour window is open: write, choose people, Preview, ONE Send. The server sends; leaving this screen
   stops only the asking. A retry of the same send carries the same request_id, so it cannot go out twice. Plain ES5. */
(function () {
  var K = window.NOInboxMsgKit;
  var h = K.h, add = K.add, btn = K.btn;
  var BASE = "broadcasts/";
  var POLL = 4000, SLOW = 15000, LIMITED = 60000; /* the server allows 1,200 of these an hour; past that it answers 429 */
  var UNSURE = "We could not confirm that it was sent. If you press Send again, it will not go out twice.";
  var CHANGED = "We could not confirm that the first one was sent. If you send this changed one, some people may get both.";
  var FAILED = "We could not send it. Please try again.";
  var DONE = "Your last broadcast is done. See how it went in the list below.";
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
  var num = K.num;

  /* Who the owner unticked is kept by ref for as long as this screen is open, so reading the list again never ticks them back. A new person comes ticked. */
  function tick(p, on) { p.on = on; if (on) delete S.off[p.ref]; else S.off[p.ref] = true; if (S.seen) S.seen[p.ref] = true; }

  /* ---- reads ---- */
  /* S.view: "loading" | "closed" | "down" | "list", and the form's "asking" | "blocked" | "nope" | "empty" | "compose".
     S.b is the broadcast being watched: the waiting or sending one (its card), else one that is over with a message still on its way. */
  function good(x) { return !!x && typeof x.id === "string" && typeof x.state === "string"; }
  /* one that is over (stopped, ended or finished) still counts a message that is on its way: read until that is settled */
  function moving(b) { return active(b) || !!b && num(b.waiting) > 0; }
  /* The form is never redrawn by what was read for the list. */
  function redraw() { if (S.view === "list") draw(); }
  function stopAgain() { if (S && S.again) clearTimeout(S.again); if (S) S.again = null; }
  /* The row and the open details of one broadcast say the same. These are what both show. */
  var SHOWN = ["state", "end_reason", "size", "sent", "skipped", "failed", "waiting", "not_sent", "partly"];
  /* A list read brought other numbers for the open one: they go into the details at once, and the details are read again for the names (that also
     drops a details answer still out, which is older). */
  function followRow(rows) {
    var o = S.open;
    var r = o && rows.filter(function (x) { return x.id === o.id; })[0];
    if (!r || o.d && SHOWN.every(function (k) { return o.d[k] === r[k]; })) return;
    if (o.d) {
      var d = {};
      [o.d, r].forEach(function (x) { Object.keys(x).forEach(function (k) { d[k] = x[k]; }); });
      o.d = d; o.stale = true;
    }
    readOpen(o);
  }
  /* The first page read again. Rows loaded by Show more stay under it, and Show more goes on from where it was, as long as the page's last row is one of
     those loaded: else there could be rows missing between them, and only the page is kept. */
  function takeFirst(page, next) {
    var older = [];
    if (S.paged && next && page.length) {
      var ids = {}, at = -1, last = page[page.length - 1].id;
      page.forEach(function (x) { ids[x.id] = true; });
      S.items.forEach(function (x, i) { if (x.id === last) at = i; });
      if (at >= 0) older = S.items.slice(at + 1).filter(function (x) { return !ids[x.id]; });
    }
    S.items = page.concat(older);
    if (!older.length) S.next = next;
  }
  function loadList() {
    var mine = S, run = ++mine.run, stops = mine.stops;
    stopAgain();
    K.call("GET", BASE).then(function (res) {
      if (S !== mine || run !== mine.run || res.status === 401) return;
      if (stops !== mine.stops) { loadList(); return; } /* asked before Stop was answered: older than what is shown */
      if (res.status === 404) {
        stopPoll();
        /* an open form is not taken away: the closed words show when the owner goes back */
        if (mine.view !== "list" && mine.view !== "loading" && mine.view !== "down" && mine.view !== "closed") { mine.off404 = true; return; }
        mine.view = "closed"; draw(); return;
      }
      var d = res.data;
      if (!res.ok || !d || !Array.isArray(d.items)) {
        if (mine.loaded) { /* what is shown stays, and it is asked again */
          if (res.status === 429) sayBusy(res);
          mine.again = setTimeout(function () { if (S === mine) loadList(); }, res.status === 429 ? LIMITED : SLOW);
          return;
        }
        mine.view = "down"; mine.why = res.status === 403 || res.status === 429 ? K.msgOf(res, "") : ""; draw();
        if (res.status === 429) mine.again = setTimeout(function () { if (S === mine) loadList(); }, LIMITED);
        return;
      }
      mine.loaded = true; mine.slowed = mine.off404 = false; mine.canPic = d.messenger_image_available === true;
      if (mine.unread !== null && run > mine.unread) mine.unread = null; /* asked after the send with no certain answer: it has been looked for */
      var page = d.items.filter(good);
      takeFirst(page, typeof d.next_cursor === "string" && d.next_cursor ? d.next_cursor : null);
      followRow(page);
      var was = mine.b, now = good(d.active) && active(d.active) ? d.active : null;
      if (now) { mine.b = now; if (mine.note === DONE) mine.note = ""; }
      else { if (active(was) && was.id !== mine.vanished) mine.note = DONE; mine.b = mine.items.filter(moving)[0] || null; }
      if (mine.view === "loading" || mine.view === "down") mine.view = "list";
      redraw();
      if (mine.b) poll(POLL); else stopPoll();
    });
  }
  function more() {
    var mine = S, from = mine.next;
    var pressed = focused() === "bc-more";
    mine.loadingMore = true; draw();
    K.call("GET", BASE + "?cursor=" + encodeURIComponent(from)).then(function (res) {
      if (S !== mine || res.status === 401) return;
      mine.loadingMore = false;
      var first = null;
      if (mine.next !== from) { redraw(); return; } /* the list was read again meanwhile and goes on from somewhere else */
      if (res.ok && res.data && Array.isArray(res.data.items)) {
        var got = res.data.items.filter(good), seen = {}, had = {};
        mine.items.forEach(function (x) { had[x.id] = true; });
        got.forEach(function (x) { seen[x.id] = true; });
        first = got.filter(function (x) { return !had[x.id]; })[0];
        mine.items = mine.items.filter(function (x) { return !seen[x.id]; }).concat(got);
        mine.next = typeof res.data.next_cursor === "string" && res.data.next_cursor ? res.data.next_cursor : null;
        mine.paged = true;
        K.say("More broadcasts loaded.");
      } else if (window.NOOwner.toast) window.NOOwner.toast("That did not work", K.msgOf(res, "We could not load more. Please try again."), "error");
      var el = document.activeElement, lost = !el || el === document.body || focused() === "bc-more";
      redraw();
      /* pressed by keyboard: the button was off while it loaded, so the focus is given back, or to the first of the new rows when the button is gone */
      if (pressed && lost && mine.view === "list") focusMk(mine.keys["bc-more"] ? "bc-more" : first ? "bc-view-" + first.id : "");
    });
  }
  /* The row the server answered with goes into the list at once. */
  function put(b) {
    var had = false;
    S.items = S.items.map(function (x) { if (x.id !== b.id) return x; had = true; return b; });
    if (!had) S.items = [b].concat(S.items);
    if (S.open && S.open.id === b.id) { S.open.d = b; S.open.ask++; S.open.stale = false; }
  }
  /* View: the details of one broadcast, read when opened. A late answer for one that was closed is dropped, as is one asked before a newer read. */
  function toggle(b) {
    stopRetry(S.open);
    S.open = S.open && S.open.id === b.id ? null : { id: b.id, d: null, why: "", ask: 0, retry: null, stale: false };
    draw();
    if (S.open) readOpen(S.open);
  }
  function stopRetry(o) { if (o && o.retry) clearTimeout(o.retry); if (o) o.retry = null; }
  function readOpen(o) {
    var mine = S, ask = ++o.ask;
    stopRetry(o);
    K.call("GET", BASE + encodeURIComponent(o.id) + "/").then(function (res) {
      if (S !== mine || mine.open !== o || ask !== o.ask || res.status === 401) return;
      if (res.ok && good(res.data)) {
        o.d = res.data; o.why = ""; o.stale = false;
        mine.items = mine.items.map(function (x) { return x.id === o.id ? o.d : x; }); /* the row takes the same numbers and state */
      } else {
        o.why = K.msgOf(res, "Please try again.");
        if (res.status === 429) { stopRetry(o); o.retry = setTimeout(function () { if (S === mine && mine.open === o && (!o.d || o.stale)) readOpen(o); }, LIMITED); }
      }
      redraw();
    });
  }

  /* ---- the form's people ---- */
  function clearRetry() { if (S && S.retry) clearTimeout(S.retry); if (S) S.retry = null; }
  function loadPeople() {
    var mine = S, run = ++mine.formRun;
    clearRetry(); mine.view = "asking"; draw();
    K.call("GET", BASE + "audience/").then(function (res) {
      if (S !== mine || run !== mine.formRun || res.status === 401) return; /* asked by a form that was left */
      if (res.status === 404) { mine.view = "closed"; draw(); return; }
      var d = res.data;
      if (!res.ok || !d || !Array.isArray(d.people)) {
        var code = d && d.code;
        mine.view = code === "page_not_connected" || res.status === 409 || res.status === 403 ? "blocked" : "nope";
        mine.why = res.status === 409 || res.status === 403 || res.status === 429 ? K.msgOf(res, "") : "";
        mine.reconnect = code === "page_not_connected";
        draw();
        if (res.status === 429) mine.retry = setTimeout(function () { if (S === mine && run === mine.formRun && mine.view === "nope") loadPeople(); }, LIMITED);
        return;
      }
      mine.listId = d.list_id; mine.off404 = false;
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
  /* What was typed, the ticks, the request_id and the doubt stay with the screen, so the form shows them again. */
  function openForm() {
    S.note = ""; S.open = null; S.confirm = false;
    loadPeople(); K.showTitle(S.keys["bc-title"]);
  }
  function toList() {
    S.formRun++; clearRetry(); S.confirm = false;
    if (S.off404) { S.view = "closed"; draw(); return; }
    S.view = "list"; draw(); focusMk(active(S.b) ? "bc-stop" : "bc-new");
    loadList(); /* one may have started meanwhile, or the send with no certain answer may be in it */
  }

  /* ---- the running one ---- */
  function stopPoll() { if (S && S.timer) clearTimeout(S.timer); if (S) S.timer = null; }
  function poll(ms) {
    var mine = S;
    stopPoll();
    mine.timer = setTimeout(function () {
      if (S !== mine || !mine.b) return;
      refresh(mine.b.id);
    }, ms);
  }
  /* A read refused for the hourly limit: said once, what is shown stays. */
  function sayBusy(res) {
    if (!S.slowed && window.NOOwner.toast) window.NOOwner.toast("That did not work", K.msgOf(res, "Please try again."), "error");
    S.slowed = true;
  }
  function refresh(id) {
    var mine = S, stops = mine.stops;
    K.call("GET", BASE + encodeURIComponent(id) + "/").then(function (res) {
      if (S !== mine || stops !== mine.stops) return; /* asked before Stop was answered: older than what is shown */
      if (res.status === 401 || !mine.b || mine.b.id !== id) return;
      if (res.status === 404) { mine.vanished = id; loadList(); return; } /* not there any more: the list says what there is */
      if (res.status === 429) { sayBusy(res); poll(LIMITED); return; }
      if (!res.ok || !good(res.data)) { poll(SLOW); return; }
      mine.slowed = false; mine.stopping = false;
      var was = mine.b, b = res.data, changed = JSON.stringify(b) !== JSON.stringify(was);
      if (active(b)) { mine.b = b; if (changed) redraw(); poll(POLL); return; }
      put(b); mine.b = moving(b) ? b : null;
      if (active(was)) { ended(); }
      else if (changed) redraw();
      if (mine.b) poll(POLL);
    });
  }
  /* The one that was sending is over: its card goes and the list is read again, which shows it. */
  function ended() {
    var had = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-mk");
    S.note = DONE; redraw();
    if (had === "bc-stop") focusMk("bc-new");
    loadList();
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
        if (gone && S) loadList(); /* it is in the list of the screen open now */
        if (gone) {
          if (KEPT && holds(KEPT, text, file)) KEPT = null;
          dropSent(text, file);
        } else if (LATEST === mine || !KEPT && !(S && S.unsent)) keepUnsent(mine); /* unless newer text is kept, or the open screen will keep its own */
        if (S && S.doubt === doubt) showErr();
        return;
      }
      mine.sending = false;
      if (gone) { afterSend(res.data); return; }
      if (unsure) mine.unread = mine.run; /* only a list read asked from now on can show whether it went */
      mine.err = unsure ? UNSURE : K.msgOf(res, FAILED);
      if (code === "broadcast_running") { /* the list shows the running one, and why above it */
        mine.note = mine.err; mine.err = ""; mine.view = "list"; draw(); loadList(); return;
      }
      if (code === "list_expired" || code === "page_changed" || code === "empty_audience" || code === "page_not_connected") { loadPeople(); return; }
      if (code === "pictures_off") { mine.canPic = false; takePic(mine); dropKey(); }
      draw(); focusMk("bc-preview");
    });
  }
  /* An accepted send: an empty message and everybody ticked for the next one, and the list with this one's progress. */
  function afterSend(b) {
    fresh(); S.off = Object.create(null); K.say("Sending started.");
    S.run++; stopAgain(); S.loadingMore = false; S.view = "list"; S.open = null; /* a list read still out was asked before this one existed */
    if (active(b)) { S.b = b; draw(); focusMk("bc-stop"); poll(POLL); return; }
    put(b); S.b = moving(b) ? b : null; ended(); focusMk("bc-new");
    if (S.b) poll(POLL);
  }
  function fresh() { S.msg = ""; S.pic = null; S.lost = undefined; S.picErr = ""; S.key = null; S.doubt = newDoubt(); S.line = {}; S.err = ""; S.note = ""; S.unsent = false; S.seen = null; S.unread = null; S.off404 = false; KEPT = null; }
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
  function stopSending() {
    var mine = S, id = mine.b.id;
    mine.stopping = true; stopPoll(); draw();
    K.call("POST", BASE + encodeURIComponent(id) + "/stop/", {}).then(function (res) {
      if (S !== mine || res.status === 401) return;
      mine.stopping = false; mine.stops++;
      if (res.ok && good(res.data)) {
        put(res.data); mine.b = moving(res.data) ? res.data : null;
        if (!active(res.data)) { mine.note = DONE; redraw(); focusMk("bc-new"); loadList(); } else redraw();
        if (mine.b) poll(POLL);
        return;
      }
      if (res.data && res.data.code === "not_running") { refresh(id); return; }
      if (window.NOOwner.toast) window.NOOwner.toast("That did not work", K.msgOf(res, "We could not stop it. Please try again."), "error");
      redraw(); poll(res.status === 429 ? LIMITED : POLL); focusMk("bc-stop");
    });
  }

  /* ---- drawing ---- */
  function focused() { var el = document.activeElement; return el && el.getAttribute ? el.getAttribute("data-mk") : null; }
  function focusMk(mk) { if (S && S.keys[mk]) K.focusOn(S.keys[mk]); }
  function keep(mk, node) { node.setAttribute("data-mk", mk); S.keys[mk] = node; return node; }
  function open(screen) { window.NOInboxScreens.open(screen); }
  function backButton() { return keep("bc-back", btn("Back to list", "ghost", null, toList)); }
  function draw() {
    if (!S) return;
    var had = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-mk");
    var scroll = S.scroller ? S.scroller.scrollTop : 0;
    var frame = K.screen(S.root, "Messenger broadcast"), body = frame.body;
    body.classList.add("cb-bc");
    S.keys = {}; S.scroller = null; S.errLine = null; S.warnLine = null;
    if (S.view === "list") listView(body);
    else {
      var form = S.view !== "loading" && S.view !== "down" && !(S.view === "closed" && !S.loaded);
      var c = K.card(form ? "Broadcast on Messenger" : "Broadcasts on Messenger");
      if (S.view === "closed") unreadLine(body);
      add(body, c);
      if (form) keep("bc-title", K.title(c));
      if (S.view === "loading" || S.view === "asking") { c.setAttribute("aria-busy", "true"); add(c, h("p", "", "Loading…")); }
      else if (S.view === "closed") add(c, h("p", "", K.WORDS.closed));
      else if (S.view === "down" || S.view === "nope") add(c, h("p", "", S.why || "We could not load Messenger Broadcast. Nothing was sent."),
        keep("bc-retry", btn("Try again", "ghost", null, S.view === "nope" ? loadPeople : function () { S.view = "loading"; draw(); loadList(); })));
      else if (S.view === "blocked") add(c, h("p", "", S.why || "Messenger Broadcast cannot send right now.", { role: "alert" }),
        S.reconnect ? keep("bc-settings", btn("Open Messenger settings", "primary", null, function () { open("messenger-settings"); })) : null);
      else if (S.view === "empty") { add(c, h("h3", "cb-h3", "No one to send to right now"),
        h("p", "", "You can broadcast to customers who messaged your Page in the last 24 hours. They will show here when they do.")); errLines(c); }
      else compose(c, frame.pane);
      if (form && S.view !== "compose" && S.view !== "closed") add(c, add(h("div", "cb-ft"), backButton()));
    }
    if (S.scroller) S.scroller.scrollTop = scroll;
    if (had && !S.confirm) focusMk(had);
  }
  function compose(c, pane) {
    c.classList.add("ib-bk-form");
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
    var ul = S.scroller = h("ul", "cb-ppl");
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
    var back = backButton();
    /* while the send is on its way the form cannot be changed or left, so the answer belongs to what is on the screen */
    if (S.sending) {
      [ta, pic.pick, pic.remove, tickAll, back].forEach(function (x) { if (x) x.disabled = true; });
      S.people.forEach(function (p, i) { S.keys["bc-p" + i].disabled = true; });
      keep("bc-wait", c).setAttribute("tabindex", "-1");
    }
    add(c, add(h("div", "cb-ft"), h("p", "", "Sends as a Messenger message from your Page."), add(h("div", "cb-btns"), back, go)));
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
    /* one that never started was for nobody in particular: everybody it counted, skipped or not, did not get it */
    if (K.neverSent(b)) return K.notSent(b) + (total ? " " + K.ppl(total) + " did not get it." : "");
    return (K.PIC_END[b.end_reason] || ENDS[b.end_reason] || "Sending ended early.") + " " + K.ppl(waiting) + " did not get it.";
  }
  /* The line, the bar while it sends, and the numbers. */
  function numbers(c, b, bar) {
    var on = active(b), waiting = on ? num(b.waiting) : num(b.not_sent), total = num(b.size), done = Math.max(0, total - (on ? waiting : 0));
    var lineP = h("p", "ib-bk-prog", null, { role: "status" }); add(lineP, h("strong", "", line(b, total, waiting))); add(c, lineP);
    if (bar) {
      var track = h("div", "ib-bk-bar2", null, { role: "progressbar", "aria-label": "Sending progress", "aria-valuemin": "0", "aria-valuemax": String(total), "aria-valuenow": String(done) }), inner = h("span");
      inner.style.width = (total ? done / total * 100 : 0) + "%"; add(track, inner); add(c, track);
    }
    var dl = h("dl", "cb-nums");
    [["Sent", num(b.sent)], ["Skipped", num(b.skipped)], ["Failed", num(b.failed)], [on ? "Waiting" : "Not sent", waiting]].forEach(function (r) { add(dl, add(h("div"), h("dt", "", r[0]), h("dd", "", String(r[1])))); });
    if (total || !K.neverSent(b)) add(c, dl); /* one that never started, for nobody, has no boxes of zeros */
    if (num(b.partly)) add(c, h("p", "cb-partly", K.partlyLine(b.partly)));
  }
  function progress(b) {
    var c = K.card("Sending now", CHIP[b.state]); c.classList.add("ib-bk-run");
    numbers(c, b, true);
    var stop = keep("bc-stop", btn("Stop sending", "ghost", null, stopSending)); stop.disabled = !!S.stopping;
    add(c, add(h("div", "cb-ft"), h("p", "", "You can leave this page. Sending continues."), stop));
    return c;
  }
  /* The results of one, under its row. */
  function details(box, b) {
    numbers(box, b, false);
    var bad = Array.isArray(b.problems) ? b.problems : [];
    if (bad.length) {
      var list = h("ul", "cb-ppl");
      bad.forEach(function (p) {
        var why = p.reason === "may_have_arrived" && b.image_id && !b.text ? "May have arrived." : WHY[p.reason] || "Not sent";
        add(list, add(h("li"), add(h("div", "cb-r"), h("span", "n", p.display_name || "Messenger customer"), h("span", "why", why))));
      });
      add(box, h("h3", "cb-h3", "Skipped and failed"), list);
    }
    add(box, h("h3", "cb-h3", "Message"), K.asSent(picSrc(b), b.text, function (img) { watchPic(b, img); }));
    if (b.state === "ended" && RECONNECT.indexOf(b.end_reason) >= 0) add(box, add(h("div", "cb-ft"), keep("bc-reconnect", btn("Reconnect Page", "primary", null, function () { open("messenger-settings"); }))));
  }
  /* A picture that did not load is not asked for again on this screen. */
  function picSrc(b) { return b.image_id && !S.broken[b.image_id] ? K.imageUrl(b.image_id) : ""; }
  function watchPic(b, img) {
    var mine = S;
    if (img) img.addEventListener("error", function () { mine.broken[b.image_id] = true; if (img.parentNode) img.parentNode.removeChild(img); });
  }
  function messageCell(b) {
    var td = h("td", "ib-bk-rtext", b.image_id ? null : b.text || "");
    if (!b.image_id) return td;
    var img = picSrc(b) ? h("img", "", null, { src: picSrc(b), alt: "" }) : null;
    watchPic(b, img);
    return add(td, add(h("div", "cb-tn"), img, h("span", "", b.text || "Picture")));
  }
  /* After a send with no certain answer, and until the list has been read since: the list may not show it yet, so it says so. */
  function unreadLine(body) { if (S.unread !== null) add(body, K.note(doubtful(S.doubt, S.key) ? CHANGED : UNSURE)); }
  function listView(body) {
    unreadLine(body);
    if (S.note) add(body, K.note(S.note));
    var running = active(S.b) ? S.b : null;
    if (running) add(body, progress(running));
    var sec = h("section", "ib-bk-dc ib-bk-histsec");
    var go = running ? null : keep("bc-new", btn("New broadcast", "primary", null, openForm));
    add(sec, add(h("div", "ib-bk-dh"), h("h2", "", "Broadcasts on Messenger"), go)); add(body, sec);
    var items = S.items.filter(function (x) { return !running || x.id !== running.id; }); /* the running one has its own card above */
    if (!items.length) add(sec, h("p", "pm-meta", "No broadcasts yet."));
    else {
      var box = h("div", "ib-bk-tbox"), tbl = h("table", "ib-bk-table"), head = h("tr"), tb = h("tbody");
      ["Date", "Audience", "Sent / Skipped / Failed", "Status", "Message", ""].forEach(function (t, i) {
        var th = h("th", i === 5 ? "ib-bk-th-act" : "", t, { scope: "col" }); if (i === 5) add(th, h("span", "bl-sr", "Details")); add(head, th);
      });
      add(tbl, add(h("thead"), head));
      items.forEach(function (b) {
        var o = S.open && S.open.id === b.id ? S.open : null, never = K.neverSent(b), tr = h("tr", "ib-bk-tr" + (o ? " is-open" : "") + (never ? " cb-why" : "")), state = never ? ["Not sent", "is-ended"] : CHIP[b.state] || CHIP.ended;
        var view = keep("bc-view-" + b.id, btn(o ? "Hide" : "View", "ghost", null, function () { toggle(b); }));
        view.classList.add("ib-bk-view"); view.setAttribute("aria-expanded", o ? "true" : "false");
        add(tr, h("td", "ib-bk-when", K.when(b.scheduled_at || b.created_at)), h("td", "ib-bk-aud", K.ppl(num(b.size))),
          K.numsCell(b, ""), add(h("td", "cb-st"), h("span", "ib-bk-chip " + state[1], state[0]), never ? h("span", "ib-sc-why", K.notSent(b)) : null), messageCell(b), add(h("td", "ib-bk-act"), view));
        add(tb, tr);
        if (!o) return;
        var td = h("td", "", null, { colspan: "6" }), dw = h("div", "ib-bk-dwrap"), det = h("div", "cb-det");
        if (o.d) details(det, o.d);
        else if (o.why) add(det, h("p", "pm-meta", o.why), keep("bc-again", btn("Try again", "ghost", null, function () { o.why = ""; draw(); readOpen(o); })));
        else add(det, h("p", "pm-meta", "Loading…"));
        add(tb, add(h("tr", "ib-bk-dr"), add(td, add(dw, det))));
      });
      add(tbl, tb); add(box, tbl); add(sec, box);
    }
    if (S.next) { var next = keep("bc-more", btn("Show more", "ghost", null, more)); next.disabled = S.loadingMore; add(sec, next); }
  }

  function show(root) {
    S = { root: root, view: "loading", loaded: false, run: 0, formRun: 0, items: [], next: null, paged: false, loadingMore: false, open: null, keys: {}, scroller: null, b: null, people: [], off: Object.create(null), listId: "",
      max: K.TEXT, canPic: false, msg: "", pic: null, picErr: "", picBusy: false, key: null, doubt: newDoubt(), line: {}, err: "", warnLine: null, note: "", unsent: false, seen: null, why: "", reconnect: false,
      confirm: false, sending: false, stopping: false, stops: 0, errLine: null, timer: null, again: null, retry: null, slowed: false, unread: null, off404: false, vanished: "", broken: Object.create(null) };
    if (KEPT) { UNSENT.forEach(function (k) { S[k] = KEPT[k]; }); S.unsent = true; KEPT = null; }
    LATEST = S;
    draw(); loadList();
  }
  function hide() { stopPoll(); stopAgain(); clearRetry(); if (S) { stopRetry(S.open); keepUnsent(S); } S = null; }

  (window.NOInboxScreenList = window.NOInboxScreenList || {})["msg-bulk"] = { channel: "messenger", needs: "broadcast", look: "so-sms", show: show, hide: hide };
})();
