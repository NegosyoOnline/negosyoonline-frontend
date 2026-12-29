/* The Messenger reply box of the combined Inbox (ClickUp z8uq9n1kk7; SCOPE section 11): the member site's store owner only; this file is loaded only for that
   view, and js/store-inbox.js calls it for a Messenger conversation only. Quick replies (the owner's own templates) and one picture. A picture and a text are two
   presses. What was pressed shows at once as a bubble with its own state. A send with no certain answer reads "May have arrived" and is never sent again; only a
   picture that certainly failed offers "Try again"; a text that certainly failed goes back into the box. Every word reaches the page through textContent only.
   Plain ES5. */
(function () {
  var K = window.NOInboxMsgKit;
  var h = K.h, add = K.add, btn = K.btn;
  var UPLOADS = "/dashboard/store/api/inquiries/conversations/";
  var MAX = K.TEXT, TOO_LONG = "Too long. Shorten it to 1,999 characters.", NEXT = "Your typed text stays here. Send it after the picture.";
  var NAMELESS = "Messenger customer";
  var BOLT = "M13 2L4 14h6l-1 8 9-12h-6z";
  var SURE = ["sent", "delivered", "seen"];
  var CHIPS = { sending: ["neutral", "Sending"], sent: ["ok", "Sent"], maybe: ["warn", "May have arrived"] };
  /* By conversation, for as long as the page is open: the chosen picture, every press in order (`gone` once the thread or the box has it), the rows no press may
     take any more, why a text did not go. */
  var pics = {}, out = {}, spoken = {}, notes = {}, busy = {};
  var keys = {}; /* the buttons of the box on screen, by name, to put the focus back after a redraw */

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function holder(ref) { return has(pics, ref) ? pics[ref] : (pics[ref] = { pic: null, picErr: "", picBusy: false }); }
  function list(ref) { return has(out, ref) ? out[ref] : (out[ref] = []); }
  function taken(ref) { return has(spoken, ref) ? spoken[ref] : (spoken[ref] = {}); }
  function focusKey(mk) { var n = keys[mk]; if (n && !n.disabled) K.focusOn(n); }
  function redraw(C) {
    var had = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute("data-mk");
    C.redraw();
    if (had) focusKey(had);
  }

  /* ---- the states of what was sent ---- */
  /* The failure code of each failed message of ours: the reply made closest to it (within a minute), each used once. A broadcast's and a reply's alike. */
  function codes(t) {
    var pairs = [], used = {}, found = {};
    (t.messages || []).forEach(function (m) {
      if (m.direction !== "out" || m.delivery_state !== "failed") return;
      (t.replies || []).forEach(function (r, i) {
        if (!r || (r.state !== "failed" && r.state !== "blocked_rate" && r.state !== "blocked_window")) return;
        var gap = Math.abs(Date.parse(r.created_at) - Date.parse(m.at));
        if (gap <= 60000) pairs.push({ gap: gap, id: m.id, i: i, code: r.error_code });
      });
    });
    pairs.sort(function (a, b) { return a.gap - b.gap; });
    pairs.forEach(function (p) { if (!used[p.i] && !has(found, p.id)) { used[p.i] = true; found[p.id] = p.code; } });
    /* the message's own code, where the server sends one, wins */
    (t.messages || []).forEach(function (m) { if (m.direction === "out" && m.delivery_state === "failed" && typeof m.error_code === "string" && m.error_code) found[m.id] = m.error_code; });
    return found;
  }
  /* No certain answer yet: still going, or it may have arrived. */
  function unsure(e) { return !e.answered || e.state === "maybe"; }
  /* Could this row be the one this press stored, going by what was answered? */
  function couldOwn(e, m, why) {
    if (unsure(e)) return true;
    if (e.state === "failed") return m.delivery_state === "failed" && why[m.id] !== "provider_down";
    return SURE.indexOf(m.delivery_state) >= 0 || (e.state === "sending" && !m.delivery_state);
  }
  function looksLike(e, m) { return e.file ? !!m.image_id : !m.image_id && m.text === e.text; }
  /* A row for a press with no `message_id`: the newest it could own, never one that a later press of the same kind may have made (not there when that one was
     pressed, and that one has no row of its own yet). */
  function rowFor(log, i, rows, claimed, why) {
    var e = log[i];
    for (var r = rows.length - 1; r >= 0; r--) {
      var m = rows[r];
      if (claimed[m.id] || e.before[m.id] || !looksLike(e, m) || !couldOwn(e, m, why)) continue;
      var later = log.slice(i + 1).some(function (l) {
        return l.row === null && l.mid !== null && !l.before[m.id] && (l.file ? !!e.file : !e.file && l.text === e.text) && couldOwn(l, m, why);
      });
      if (!later) return m;
    }
    return null;
  }
  /* Each thing sent is matched with the message the thread now holds for it: by the answer's `message_id`, else certain answers first, then the rest, the latest
     press first. Returns {message id: entry}; entries the thread settles are marked gone. */
  function match(t, ref, why) {
    var byId = {}, claimed = {}, log = list(ref);
    var rows = (t.messages || []).filter(function (m) { return m.direction === "out"; }).sort(function (a, b) { return Date.parse(a.at) - Date.parse(b.at); });
    rows.forEach(function (m) { byId[m.id] = m; });
    Object.keys(taken(ref)).forEach(function (id) { claimed[id] = true; });
    log.forEach(function (e) {
      if (e.mid !== undefined) e.row = e.mid;
      else if (!e.gone) e.row = null; /* a guess is made anew on every read; one the thread has settled stays */
      if (e.row !== null) claimed[e.row] = true;
    });
    [false, true].forEach(function (guess) {
      for (var i = log.length - 1; i >= 0; i--) {
        var e = log[i];
        if (e.row !== null || e.mid !== undefined || unsure(e) !== guess) continue;
        var m = rowFor(log, i, rows, claimed, why);
        if (m) { e.row = m.id; claimed[m.id] = true; }
      }
    });
    var found = {};
    log.forEach(function (e) {
      var m = e.gone || e.row === null ? null : byId[e.row];
      if (!m) return;
      if (m.delivery_state === "failed" && e.state === "maybe" && why[m.id] && why[m.id] !== "provider_down") e.state = "failed"; /* the server knows now that it did not go */
      if (SURE.indexOf(m.delivery_state) >= 0 || (!e.file && m.delivery_state === "failed" && e.state === "failed")) e.gone = true;
      else found[m.id] = e;
    });
    return found;
  }
  function chip(tone, words) { return h("span", "chip chip-" + tone + " ib-mini ib-long", words); }
  /* "Failed: why". Beside the Try again button the reason does not repeat "Try again.". */
  function failed(why, button) { var w = button ? String(why || "").replace(/\s*Try again\.$/, "") : why; return "Failed" + (w ? ": " + w : ""); }
  /* The bubble's state chip and, for a picture that certainly failed, its Try again. */
  function mark(row, at, chipNode, again) {
    var meta = null;
    Array.prototype.forEach.call(row.childNodes, function (n) { if (n.classList && n.classList.contains("ib-meta")) meta = n; });
    if (!meta) { meta = h("span", "ib-meta", at || ""); add(row, meta); }
    if (chipNode) {
      Array.prototype.slice.call(meta.childNodes).forEach(function (n) { if (n.classList && n.classList.contains("chip")) meta.removeChild(n); });
      add(meta, chipNode);
    }
    if (again) add(meta, again);
  }
  function retryButton(C, ref, t, entry) {
    if (!entry.file || entry.noRetry || busy[ref] || !t.messenger_image_available || (t.reply_window && t.reply_window.open === false) || t.status === "closed") return null;
    var b = h("button", "cb-retry", "Try again", { type: "button" });
    b.addEventListener("click", function () {
      if (busy[ref]) return;
      /* it is now the latest press; the row of the failed try is left to the thread */
      if (entry.row !== null) taken(ref)[entry.row] = true;
      var log = list(ref); log.splice(log.indexOf(entry), 1); log.push(entry);
      entry.state = "sending"; entry.answered = false; entry.mid = undefined; entry.row = null; entry.why = ""; entry.before = seen(t); entry.at = new Date().toISOString();
      busy[ref] = true; C.pressed();
      post(C, ref, entry);
    });
    return b;
  }
  function picture(C, src, alt, bub, words) {
    var img = h("img", "", null, { src: src, alt: alt });
    /* a picture gets its height only when it has loaded: the newest message stays in view */
    img.addEventListener("load", function () { var box = bub.parentNode && bub.parentNode.parentNode; if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 300) box.scrollTop = box.scrollHeight; });
    if (words) img.addEventListener("error", function () { bub.classList.remove("cb-pic"); K.clear(bub).textContent = words; });
    K.clear(bub); bub.classList.add("cb-pic"); add(bub, img);
  }
  /* The thread's own messages get their pictures and states; what it does not hold yet is added under them. */
  function thread(C, msgs, drawn, t) {
    var ref = C.current(), why = codes(t), rows = match(t, ref, why);
    (t.messages || []).forEach(function (m) {
      var d = drawn[m.id];
      if (!d) return;
      if (m.image_id) picture(C, K.imageUrl(m.image_id), m.direction === "out" ? "Picture you sent" : "Picture", d.bub, m.text || C.photo());
      if (m.direction !== "out") return;
      var e = rows[m.id], state = e ? e.state : "", sure = SURE.indexOf(m.delivery_state) >= 0;
      var node = null, again = null;
      if (!sure && state === "maybe") node = chip(CHIPS.maybe[0], CHIPS.maybe[1]);
      else if (m.delivery_state === "failed" && why[m.id] === "provider_down") node = chip(CHIPS.maybe[0], CHIPS.maybe[1]);
      else if (m.delivery_state === "failed") {
        if (state === "failed") again = retryButton(C, ref, t, e);
        if (why[m.id]) node = chip("danger", failed(C.failText(why[m.id]), !!again));
      } else if (!sure && state === "sending") node = chip(CHIPS.sending[0], CHIPS.sending[1]);
      if (node || again) mark(d.row, "", node, again);
    });
    list(ref).forEach(function (e) {
      if (e.gone || (e.row !== null && drawn[e.row])) return;
      var row = h("div", "ib-msg ib-msg-out"), bub = h("p", "ib-bub", e.file ? null : e.text);
      if (e.file) picture(C, e.url, "Picture you sent", bub);
      add(row, bub);
      var again = e.state === "failed" ? retryButton(C, ref, t, e) : null;
      mark(row, C.clock(new Date(e.at)), e.state === "failed" ? chip("danger", failed(e.why, !!again)) : chip(CHIPS[e.state][0], CHIPS[e.state][1]), again);
      add(msgs, row);
    });
  }

  /* ---- sending ---- */
  function seen(t) { var ids = {}; ((t && t.messages) || []).forEach(function (m) { ids[m.id] = true; }); return ids; }
  /* What an answer means: "sent", "sending", "maybe" (no certain answer: it may have arrived) or "failed" with why. Every 5xx is "maybe", whatever its code,
     but pictures_unavailable, which the server answers before anything is sent. */
  function outcome(C, res) {
    var d = res.data || {}, code = typeof d.code === "string" ? d.code : "";
    if (!res.ok) {
      if (res.status === 0 || (res.status >= 500 && code !== "pictures_unavailable")) return { state: "maybe" };
      return { state: "failed", code: code, why: code === "window_closed" || code === "token_invalid" ? C.failText(code) : typeof d.message === "string" && d.message ? d.message : "" };
    }
    if (d.state === "sent" || d.state === "sending") return { state: d.state };
    var reason = typeof d.error_code === "string" ? d.error_code : "";
    if (reason === "provider_down" || typeof d.state !== "string") return { state: "maybe" };
    return { state: "failed", code: reason, why: C.failText(reason) };
  }
  function post(C, ref, entry) {
    var key = K.newKey();
    var request = entry.file
      ? K.upload(UPLOADS + encodeURIComponent(ref) + "/reply-image/", { idempotency_key: key }, entry.file)
      : window.NOOwner.call("POST", C.base() + "conversations/" + encodeURIComponent(ref) + "/reply/", { text: entry.text, idempotency_key: key }, true);
    request.then(function (res) {
      busy[ref] = false;
      if (res.status === 401) return;
      var r = outcome(C, res), mine = C.current() === ref;
      entry.state = r.state; entry.why = r.why || ""; entry.answered = true;
      /* the row the server stored for it: its id, or null for none. A refusal stored nothing. */
      var id = res.ok && res.data ? res.data.message_id : undefined;
      if (id === null || typeof id === "string" || typeof id === "number") entry.mid = id;
      else if (!res.ok && r.state === "failed") entry.mid = null;
      if (r.state === "sent" || r.state === "sending") {
        C.answered(ref, entry.file ? C.photo() : entry.text);
        C.say(entry.state === "sent" ? "Reply sent." : "Your reply is still being sent.");
      } else if (r.state === "maybe") C.say("May have arrived.");
      else {
        if (!entry.file) {
          /* back into the box, never over words typed meanwhile, and only if the box really took it (the owner may be on another screen): else the bubble keeps it */
          var kept = false;
          if (!C.draft(ref)) { C.setDraft(ref, entry.text); kept = C.draft(ref) === entry.text; }
          if (kept) entry.gone = true;
          notes[ref] = { why: r.why, kept: kept };
        }
        if (r.code === "window_closed") entry.noRetry = true; /* the same picture would be refused again */
        if (r.code === "pictures_off") { entry.noRetry = true; var t = C.thread(); if (t && mine) t.messenger_image_available = false; }
        if (r.code === "closed") { entry.noRetry = true; C.closed(ref); }
        C.say(entry.file ? "The picture was not sent." : "Your reply was not sent.");
      }
      if (r.code) C.recheck(r.code);
      if (!mine) return;
      redraw(C);
      C.reload(ref);
    });
  }

  /* ---- the box ---- */
  function bolt() {
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"]]
      .forEach(function (a) { s.setAttribute(a[0], a[1]); });
    p.setAttribute("d", BOLT); s.appendChild(p);
    var b = h("button", "nq-btn", null, { type: "button", "aria-label": "Quick replies" }); b.disabled = true; add(b, s);
    return b;
  }
  /* A note with its icon, built as the page's own notes are. */
  function noted(cls, ic, words, attrs) { var p = h("p", cls, null, attrs); add(p, ic, h("span", "", words)); return p; }
  function box(C, o) {
    var t = o.thread || {}, ref = C.current(), pic = holder(ref), canPic = t.messenger_image_available === true;
    if (!canPic) { pic.pic = null; pic.picErr = ""; }
    keys = {};
    var wrap = h("div", "ib-reply" + (o.windowOff ? " is-closed" : ""));
    var lab = h("label", "pm-label sr-only", "Reply to " + o.name, { "for": "ib-rb" });
    var ta = h("textarea", "pm-input ib-ta", null, { id: "ib-rb", rows: "3", "aria-describedby": "ib-rc", placeholder: "Reply on Messenger" }); /* no maxlength: nothing is ever cut */
    var count = h("span", "ib-count", "0 / " + MAX, { id: "ib-rc" }), foot = h("div", "ib-rfoot cb-mfoot");
    var go = keys.send = btn(pic.pic && !o.windowOff ? "Send picture" : "Send", "primary", "send", function () { press(); });
    add(foot, count);

    if (o.windowOff) {
      ta.disabled = true; ta.setAttribute("aria-describedby", "ib-rn");
      var win = noted("ib-note ib-note-info ib-wclosed", C.icon("chat"), C.note, { id: "ib-rn" });
      if (canPic) { var off = K.picture(wrap, { pic: null, picErr: "" }, true, function () {}, function () {}, foot); off.pick.disabled = true; }
      go.disabled = true;
      add(foot, bolt(), go);
      add(wrap, win, lab, ta, foot);
      return wrap;
    }

    var note = has(notes, ref) ? notes[ref] : null;
    if (note) add(wrap, add(h("div", "ib-fail", null, { role: "alert" }), C.icon("warn"), add(h("div"), h("strong", "", "Your reply was not sent."), h("span", "", (note.why ? " " + note.why : "") + (note.kept ? " Your text is still in the box." : "")))));
    if (o.winNote) add(wrap, noted("ib-note ib-note-info ib-wnote", C.icon("chat"), o.winNote, { role: "status" }));
    var parts = K.picture(wrap, pic, canPic, function (what) {
      if (C.current() !== ref) return;
      C.redraw();
      if (what) focusKey(what === "chosen" ? "send" : "pic-attach");
    }, function () { C.redraw(); focusKey("pic-attach"); }, foot);
    if (parts.pick) keys["pic-attach"] = parts.pick;
    if (parts.remove) keys["pic-remove"] = parts.remove;
    var next = h("p", "cb-next", NEXT), bad = h("p", "field-err", TOO_LONG, { role: "alert" });
    add(foot, go);
    ta.value = C.draft(ref);
    add(wrap, next, lab, ta, bad, foot);

    function sync() {
      var n = K.length(ta.value), over = K.length(ta.value.trim()) > MAX;
      C.setDraft(ref, ta.value);
      count.textContent = n + " / " + MAX; count.classList.toggle("cb-over", over);
      bad.hidden = !over;
      next.hidden = !(pic.pic && ta.value.trim());
      /* a picture goes on its own, whatever is typed */
      go.disabled = !!busy[ref] || !!pic.picBusy || (!pic.pic && (!ta.value.trim() || over));
    }
    function press() {
      if (go.disabled || busy[ref] || C.current() !== ref) return;
      var entry = { state: "sending", answered: false, gone: false, mid: undefined, why: "", row: null, noRetry: false, before: seen(C.thread()), at: new Date().toISOString(), file: null, url: "", text: "" };
      if (pic.pic) { entry.file = pic.pic.file; entry.url = pic.pic.url; pic.pic = null; pic.picErr = ""; }
      else { entry.text = ta.value.trim(); C.setDraft(ref, ""); }
      delete notes[ref];
      list(ref).push(entry);
      busy[ref] = true;
      C.pressed();
      post(C, ref, entry);
    }
    ta.addEventListener("input", function () { pic.picErr = ""; sync(); });
    /* the owner's quick replies, attached before Enter-to-send so the "/" list takes Enter first. A customer with no name is left blank in a template. */
    if (window.NOQuickReply) window.NOQuickReply.attach({ ta: ta, foot: foot, path: C.base() + "sms/templates/", call: window.NOOwner.call,
      firstName: function () { return t.display_name && t.display_name !== NAMELESS ? t.display_name : ""; }, onChange: sync });
    ta.addEventListener("keydown", function (e) {
      if (e.ibTaken || e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229 || C.coarse()) return;
      e.preventDefault();
      press();
    });
    sync();
    if (o.focusBox) setTimeout(function () { ta.focus(); }, 0);
    return wrap;
  }

  window.NOMessengerReply = { box: box, thread: thread };
})();
