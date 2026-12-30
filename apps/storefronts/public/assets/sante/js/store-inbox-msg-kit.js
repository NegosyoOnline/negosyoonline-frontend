/* The pieces the Messenger screens of the combined Inbox share (ClickUp z8uq9n1kk7): the member site's store owner only; this file is loaded only for that view.
   Calls go to this storefront's proxy (a picture as multipart), and every word from an answer (names and message texts too) reaches the page through textContent
   only. A chosen photo over 4 MB is made smaller here, in the browser, before it is sent. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var BASE = "/sites/me/inquiries/messenger/";
  var PROXY = "/dashboard/store/api/inquiries/messenger/";
  var TEXT = 1999;
  var IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
  var IMAGE_MAX = 4 * 1024 * 1024;
  var LONG_SIDE = 2048; /* the server rewrites a picture to this long side at most */
  var WORDS = {
    wrong: "Only JPG, PNG or WebP pictures can be sent.", big: "The picture is at most 4 MB.", unread: "We could not read that picture.", off: "Sending pictures is turned off.",
    hint: "Add a picture (optional)", closed: "It is not open for this store right now. Nothing is wrong with your account.", partlyOne: "1 person got the picture but may not have the message.",
    partlyMany: " people got the picture but may not have the message."
  };
  /* the pictures' own reasons a broadcast ended with */
  var PIC_END = { picture_switched_off: "Sending pictures is turned off.", picture_refused: "Facebook did not accept the picture.", picture_missing: "We could not open the picture." };

  function h(tag, cls, text, attrs) {
    var a = {}, k;
    if (cls) a["class"] = cls;
    for (k in attrs || {}) a[k] = attrs[k];
    return D.el(tag, a, text);
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  /* a form's title is put back without moving the page: the reader may have scrolled on */
  function focusOn(node) { if (node && node.focus) node.focus(node.classList && node.classList.contains("cb-title") ? { preventScroll: true } : undefined); }
  function say(text) { var l = document.getElementById("ib-live"); if (l) l.textContent = text; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  /* `mk` names a button so the focus can be put back on it after a redraw. */
  function btn(label, kind, mk, fn) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost"), label, { type: "button" });
    if (mk) b.setAttribute("data-mk", mk);
    b.addEventListener("click", function () { if (!b.disabled) fn(b); });
    return b;
  }
  function num(v) { return typeof v === "number" && v > 0 ? v : 0; }
  /* One rule and one set of words for a scheduled message that never started, so the Broadcast and Schedule screens read the same. */
  var NOT_SENT = {
    empty_audience: "Nobody's 24-hour window was open at that time.", page_disconnected: "Your Facebook Page was not connected.", page_invalid: "Your Facebook Page was not connected.",
    page_changed: "Your Facebook Page was changed after you scheduled this.", missed: "The scheduled time was missed.", broadcast_running: "Another broadcast was still sending.",
    site_held: "This store was on hold.", billing_only: "This store was on hold.", switched_off: "Messenger Broadcast was not available at that time.",
    not_configured: "Messenger Broadcast was not available at that time.", stalled: "Nothing could be sent for 30 minutes.", meta_blocked: "Facebook paused sending from your Page.",
    no_permission: "Facebook did not allow sending from your Page."
  };
  function endWords(it) { return PIC_END[it.end_reason] || NOT_SENT[it.end_reason] || "Sending ended early."; }
  function neverSent(it) { return it.state === "ended" && !!it.scheduled_at && !num(it.sent) && !num(it.failed) && !num(it.waiting); }
  function notSent(it) { return "Not sent. " + endWords(it); }
  /* The Sent / Skipped / Failed cell. `none` are the hidden words of a row with no numbers to show; one that never started and skipped nobody has none either. */
  function numsCell(it, none) {
    var td = h("td", "ib-bk-nums");
    if (!none && neverSent(it) && !num(it.skipped)) none = "None";
    if (!none) { td.textContent = num(it.sent) + " / " + num(it.skipped) + " / " + num(it.failed); return td; }
    return add(td, h("span", "", "-", { "aria-hidden": "true" }), h("span", "bl-sr", none));
  }
  function ppl(n) { return n === 1 ? "1 person" : n + " people"; }
  function partlyLine(n) { return n === 1 ? WORDS.partlyOne : n + WORDS.partlyMany; }
  /* Characters as the server counts them (a pair of UTF-16 halves is one). */
  function length(s) { return String(s).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "_").length; }
  /* An idempotency key the API accepts: letters, digits, "_" and "-", 8 to 64 of them. */
  function newKey() {
    var out = "r";
    try {
      var bytes = new Uint8Array(18);
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i++) out += (bytes[i] + 256).toString(16).slice(1);
    } catch (e) { out += Date.now().toString(36) + Math.random().toString(36).slice(2, 12); }
    return out.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  }
  function when(iso) {
    var ms = Date.parse(iso);
    return isNaN(ms) ? "" : new Date(ms).toLocaleString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function imageUrl(id) { return PROXY + "images/" + encodeURIComponent(id); }
  function call(method, path, body) { return D.call(method, BASE + path, body || null); }
  /* A picture and its fields, as multipart, to a route under the Messenger ones (or, starting "/", to that address). Answers like D.call: {ok, status, data}. */
  function upload(path, fields, file) {
    var form = new FormData();
    form.append("image", file, file.name);
    Object.keys(fields).forEach(function (k) { if (fields[k] !== undefined) form.append(k, fields[k]); });
    return fetch(path.charAt(0) === "/" ? path : PROXY + path, { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: form }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (r.status === 401) location.replace("/");
        var e = data && data.error;
        return { ok: r.ok, status: r.status, data: e && typeof e === "object" ? { code: e.code, message: e.message } : data || {} };
      });
    }).catch(function () { return { ok: false, status: 0, data: {} }; });
  }

  /* ---- the screen's frame, its cards and its popup, on the SMS screens' own classes ---- */
  function screen(root, label) {
    clear(root);
    var wrap = h("div", "ib-wrap ss-wrap", null, { id: "ib-wrap" }), pane = h("section", "ib-pane ib-bulkpane", null, { "aria-label": label }), body = h("div", "ib-bk ib-bk-page");
    add(pane, body); add(wrap, pane); add(root, wrap);
    return { pane: pane, body: body };
  }
  function card(title, chip) {
    var c = h("section", "dash-card ib-bk-dc");
    add(c, add(h("div", "ib-bk-dh"), h("h2", "", title), chip ? h("span", "ib-bk-chip " + chip[1], chip[0]) : null));
    return c;
  }
  /* A form's own title takes the focus when the form opens: a button at its foot would scroll past the message box, and the box opens a phone's keyboard. */
  function title(c) {
    var t = c.firstChild.firstChild;
    t.classList.add("cb-title"); t.setAttribute("tabindex", "-1");
    return t;
  }
  function showTitle(t) {
    if (!t) return;
    focusOn(t);
    if (t.scrollIntoView) t.scrollIntoView({ block: "nearest" });
  }
  function note(text) { return h("p", "ib-note ib-note-info", text, { role: "status" }); }
  /* The same note with the message icon, built as the reply box's notes are. */
  function iconNote(text) {
    var p = note(""), NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), d = document.createElementNS(NS, "path");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]]
      .forEach(function (a) { s.setAttribute(a[0], a[1]); });
    d.setAttribute("d", "M4 5h16v11H9l-5 4z"); s.appendChild(d);
    return add(p, s, h("span", "", text));
  }
  /* A centred popup; Escape, a click outside and the first button answer "no". Focus starts on that button and Tab stays inside. */
  function popup(host, title, extra, noLabel, yesLabel, no, yes) {
    var back = btn(noLabel, "ghost", "dlg-no", no), go = btn(yesLabel, "primary", "dlg-yes", yes);
    var ov = h("div", "ib-bk-dlg", null, { role: "dialog", "aria-modal": "true", "aria-labelledby": "cb-dlg-t" }), box = h("div", "ib-bk-dlg-box");
    add(box, h("p", "ib-bk-dlg-h", title, { id: "cb-dlg-t" }));
    (extra || []).forEach(function (n) { add(box, n); });
    add(box, add(h("div", "ib-bk-dlg-btns"), back, go)); add(ov, box);
    var scroll = null;
    (extra || []).forEach(function (n) { if (n && n.classList && n.classList.contains("cb-dlgscroll")) scroll = n; });
    ov.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); no(); }
      else if (e.key === "Tab") {
        e.preventDefault();
        var q = scroll && scroll.scrollHeight > scroll.clientHeight ? [back, go, scroll] : [back, go];
        focusOn(q[(q.indexOf(document.activeElement) + (e.shiftKey ? q.length - 1 : 1)) % q.length]);
      }
    });
    ov.addEventListener("click", function (e) { if (e.target === ov) no(); });
    add(host, ov); focusOn(back);
    return { no: back, yes: go };
  }

  /* ---- the picture ---- */
  /* A message as it goes out: the picture first, then the text. */
  function asSent(url, text, made) {
    var box = h("div", "cb-sent");
    if (url) { var img = h("img", "", null, { src: url, alt: "Picture to send" }); add(box, add(h("p", "ib-bub cb-pic"), img)); if (made) made(img); }
    if (String(text || "").trim()) add(box, h("p", "ib-bub cb-msgbub", text));
    return box;
  }
  function read(file, done) {
    var r = new FileReader();
    r.onload = function () { done(r.result); };
    r.onerror = function () { done(""); };
    r.readAsDataURL(file);
  }
  /* A photo over the limit, redrawn at most LONG_SIDE long as a JPEG (on white). done(file) or done(null, words). */
  function shrink(file, url, done) {
    var img = new Image();
    img.onerror = function () { done(null, WORDS.unread); };
    img.onload = function () {
      var w = img.width, ht = img.height, k = Math.min(1, LONG_SIDE / Math.max(w, ht)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(ht * k));
      var g = c.getContext("2d");
      if (!g) { done(null, WORDS.big); return; }
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(function (blob) {
        if (!blob || blob.size > IMAGE_MAX) { done(null, WORDS.big); return; }
        done(new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" }));
      }, "image/jpeg", 0.85);
    };
    img.src = url;
  }
  /* A chosen file into holder.pic {file, url, name}, or holder.picErr. holder.picBusy is on while it is read. done() then redraws. */
  function choose(holder, file, done) {
    var token = holder.picToken = (holder.picToken || 0) + 1;
    holder.pic = null; holder.picErr = IMAGE_TYPES.indexOf(file.type) < 0 ? WORDS.wrong : "";
    if (holder.picErr) { holder.picBusy = false; done(); return; }
    holder.picBusy = true; done();
    function finish(chosen, url, words) {
      if (holder.picToken !== token) return;
      holder.picBusy = false;
      if (chosen && url) holder.pic = { file: chosen, url: url, name: chosen.name };
      else holder.picErr = words || WORDS.unread;
      done(holder.pic ? "chosen" : "refused");
    }
    read(file, function (url) {
      if (!url) { finish(null, "", WORDS.unread); return; }
      if (file.size <= IMAGE_MAX) { finish(file, url); return; }
      shrink(file, url, function (small, words) {
        if (!small) { finish(null, "", words); return; }
        read(small, function (u) { finish(small, u); });
      });
    });
  }
  /* The one picture control: the chosen picture with Remove, the too-large and wrong-type words, and (when `canPick`) the button with its file input.
     `removed()` follows Remove; `done(what)` follows a choice. With `foot` (the reply box) the button goes there, without the hint row. Returns {pick, remove} for the focus. */
  function picture(host, holder, canPick, done, removed, foot) {
    var out = { pick: null, remove: null };
    if (holder.pic) {
      var att = h("div", "cb-att");
      out.remove = btn("Remove", "ghost", "pic-remove", function () { holder.pic = null; holder.picToken = (holder.picToken || 0) + 1; removed(); });
      add(att, h("img", "", null, { src: holder.pic.url, alt: "Picture to send" }), h("span", "", holder.pic.name), out.remove);
      add(host, att);
    }
    if (holder.picErr) add(host, h("p", "field-err", holder.picErr, { role: "alert" }));
    if (!canPick) return out;
    var pick = out.pick = h("button", "cb-imgbtn", null, { type: "button", "aria-label": "Attach a picture", title: "Attach a picture", "data-mk": "pic-attach" });
    var NS = "http://www.w3.org/2000/svg", icon = document.createElementNS(NS, "svg");
    [["viewBox", "0 0 24 24"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]]
      .forEach(function (a) { icon.setAttribute(a[0], a[1]); });
    ["M4 5h16v14H4z", "M8.5 9.5h.01", "M4 17l5-5 4 4 3-3 4 4"].forEach(function (d) { var p = document.createElementNS(NS, "path"); p.setAttribute("d", d); icon.appendChild(p); });
    add(pick, icon);
    var input = h("input", "", null, { type: "file", accept: IMAGE_TYPES.join(","), id: "cb-file", tabindex: "-1", "aria-hidden": "true" });
    input.hidden = true;
    pick.addEventListener("click", function () { input.value = ""; if (input.click) input.click(); });
    input.addEventListener("change", function () { var f = input.files && input.files[0]; if (f) choose(holder, f, done); });
    if (foot) add(foot, pick);
    else add(host, add(h("div", "cb-picrow"), pick, holder.pic ? null : h("span", "", holder.picBusy ? "Getting the picture ready…" : WORDS.hint)));
    add(host, input);
    return out;
  }

  window.NOInboxMsgKit = {
    TEXT: TEXT, WORDS: WORDS, PIC_END: PIC_END, h: h, add: add, clear: clear, focusOn: focusOn, say: say, msgOf: msgOf, btn: btn, ppl: ppl, partlyLine: partlyLine,
    num: num, endWords: endWords, neverSent: neverSent, notSent: notSent, numsCell: numsCell, title: title, showTitle: showTitle, length: length, newKey: newKey, when: when, imageUrl: imageUrl, call: call, upload: upload, screen: screen, card: card, note: note, iconNote: iconNote, popup: popup, asSent: asSent, picture: picture
  };
})();
