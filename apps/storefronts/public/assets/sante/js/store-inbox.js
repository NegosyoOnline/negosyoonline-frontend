/* The store owner's Inbox in the Santé Dashboard (ClickUp z8uq9mpu7f, S3 of the sales menus; Partnership > Store Inbox). Ported from apps/dash inbox.js (the
   Unified Inbox: website chat, email, FB Messenger and FB Comments; list, thread, reply, close, reopen, read), unchanged except for what the member dashboard
   needs: it asks window.NOOwner (owner-dash.js) instead of the dash's own helper object, so every call goes to this storefront's own proxy /dashboard/store/api/ and never to
   Django; the page root is .sms-app, not the body; there is no live stream (the proxy answers JSON only), so the open conversation and the list are read again
   every 15 s while the tab is visible and not at all while it is hidden; and the Inbox Settings tab, the unread count on the dash menus, and the Text (SMS) pieces
   (Store SMS is another page) are not part of this page. Inbox and Messenger connection settings stay on the dash. Plain ES5. Every word that came from the API
   or a visitor reaches the page through textContent only. */
(function () {
  var D = window.NOOwner;
  var SMS = window.NOStoreInboxSms || null; /* store-sms-text.js (SMS Marketing loads it before this file): the Text (SMS) pieces, as the dash's inbox-sms.js. Without it (the Store Inbox page) there is no Text (SMS) channel */
  var EMAIL = window.NOStoreInboxEmail || null; /* store-email-compose.js (Email Marketing loads it before this file): the New email screen. Without it there is no New email button */
  var SCHED = null; /* no "Schedule SMS" tab */
  var BULK = null; /* no "Bulk SMS" button */
  var TZ = "Asia/Manila", MAX = 2000;
  var token = 0, tload = 0, closeEditor = null;
  /* Combined page: the three reads of a conversation can overtake each other; one asked before an answer already landed is older, and dropped. */
  var asked = 0, landed = 0;
  function overtaken(n) { return !!COMB && n < landed; }
  var S = null; /* the screen's state; null while the page is not open */
  /* One module, two pages (Coach Ed 2026-11-24, SMS-MENU): "inbox" (/inbox/: website chat, email, FB Messenger, FB Comments) and "sms" (/sms/, "SMS Marketing":
     New SMS, Bulk SMS and the text conversations). The mode is set by show(mode); it picks the channel param, the client-side safety filter and the toolbar. */
  var MODE = "inbox";
  /* The combined Inbox (ClickUp z8uq9n1kk7; the member site's store owner only): {channels: the open ones in cycle order, onChannel(mode)}, null on every other
     page. MODE "all" is SMS, email and Messenger in one list; with one channel open the page is that channel's own mode and there is no channel button.
     KEPT holds the list's filters while another screen is in the card. */
  var COMB = null, KEPT = null;
  /* EMAIL-MARKETING (ClickUp z8uq9mrxen): a third mode, "email" (Partnership > Email Marketing > Inbox: the stored email conversations only, channel=email). It runs as the SMS mode does
     (no channel tabs, no comments, select and close many) with its own gate, GET inquiries/email/status/ (available), its own unread count and a New email screen. */
  /* A fourth mode, "messenger" (z8uq9myugw, the Inbox page's Messenger tab, only where the server says messenger_available): the stored Messenger conversations only (channel=messenger). It runs as the email
     mode does (no channel tabs, no comments) with its own unread count, and with no New message and no select and close many. */
  function isMkt(mode) { return mode === "sms" || mode === "email" || mode === "messenger" || mode === "all"; }
  function emailAvail(st) { return !!st && st.available === true; }

  function byId(id) { return document.getElementById(id); }
  /* PARTNER-UI-UPDATE-1-FIX-1 F5: SMS Marketing > Inbox runs this screen in "sms" mode (channel=sms, texts only) inside store-sms.js, which draws the page's tabs; the text switch is
     the store's sms_available on GET inquiries/channels. There is no New SMS or text-chip module here: a text is read and answered like any conversation (reply route). */
  function smsAvail(ch) { return !!ch && ch.sms_available === true; }
  /* The page root (.sms-app): the classes that were on the dash body, the tooltips and the toasts live here, inside the member page. */
  function APP() { return byId("pp-dash-store-inbox") || document.querySelector(".sms-app") || document.body; } /* by id first: the combined Inbox's header icons wear .sms-app too */
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function say(text) { var l = byId("ib-live"); if (l) l.textContent = text; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function codeOf(res) { return res && res.data && typeof res.data.code === "string" ? res.data.code : ""; }
  function base() { return "/sites/" + S.site + "/inquiries/"; }
  function icon(d, cls) {
    var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ["viewBox:0 0 24 24", "fill:none", "stroke:currentColor", "stroke-width:2", "stroke-linecap:round", "stroke-linejoin:round", "aria-hidden:true", "focusable:false"].forEach(function (kv) {
      var i = kv.indexOf(":"); s.setAttribute(kv.slice(0, i), kv.slice(i + 1));
    });
    if (cls) s.setAttribute("class", cls);
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); s.appendChild(p);
    return s;
  }
  var ICON = {
    chat: "M4 5h16v11H9l-5 4z",
    warn: "M12 3l10 18H2zM12 10v5M12 18h.01",
    refresh: "M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4",
    back: "M15 6l-6 6 6 6",
    sms: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2M9 7h6M9 10h4",
    globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18",
    mail: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 7l9 6 9-6",
    x: "M6 6l12 12M18 6L6 18",
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.3-4.3",
    mailOpen: "M3 10l9-6 9 6v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10l9 6 9-6",
    stack: "M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 13h5l1 3h6l1-3h5",
    comment: "M4 4h16v12H9l-5 4zM8 8.5h8M8 11.5h5",
    check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
    unans: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5v5M12 16h.01",
    reopen: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5",
    panel: "M4 5h16v14H4zM15 5v14",
    lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
    unlock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.7-1.4",
    folder: "M3 6h6l2 2h10v11H3z",
    select: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 12l3 3 5-6",
    users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14a6.5 6.5 0 0 1 3 6"
  };
  function btn(label, kind, fn, iconPath) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost"));
    b.setAttribute("type", "button");
    if (iconPath) b.appendChild(icon(iconPath));
    b.appendChild(document.createTextNode(label));
    if (fn) b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function busy(b, on) { if (!b) return; if (on) { b.setAttribute("aria-busy", "true"); b.disabled = true; } else { b.removeAttribute("aria-busy"); b.disabled = false; } }

  /* ---------- pure helpers ---------- */

  function validDate(iso) { if (!iso) return null; var d = new Date(iso); return isNaN(d.getTime()) ? null : d; }
  /* The calendar day in Manila as "2026-11-14". */
  function dayKey(d) { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d); }
  function clock(d) { return new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d); }
  function monthDay(d, withYear) {
    var o = { timeZone: TZ, month: "short", day: "numeric" };
    if (withYear) o.year = "numeric";
    return new Intl.DateTimeFormat("en-US", o).format(d);
  }
  function yearOf(d) { return new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric" }).format(d); }
  function shift(now, days) { return new Date(now.getTime() + days * 86400000); }
  /* Which day an instant falls on, as a word: today, yesterday, tomorrow, or null. */
  function relDay(d, now) {
    var k = dayKey(d);
    if (k === dayKey(now)) return "today";
    if (k === dayKey(shift(now, -1))) return "yesterday";
    if (k === dayKey(shift(now, 1))) return "tomorrow";
    return null;
  }
  /* A list row's time: "10:38 AM" today, "Yesterday", the weekday within the last week, else "Nov 8". */
  function listTime(iso, now) {
    var d = validDate(iso); if (!d) return "";
    var rel = relDay(d, now);
    if (rel === "today") return clock(d);
    if (rel === "yesterday") return "Yesterday";
    var age = now.getTime() - d.getTime();
    if (age > 0 && age < 6 * 86400000) return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(d);
    return monthDay(d, yearOf(d) !== yearOf(now));
  }
  /* A day heading in a thread: "Today", "Yesterday", "Nov 12". */
  function dayLabel(iso, now) {
    var d = validDate(iso); if (!d) return "";
    var rel = relDay(d, now);
    if (rel) return rel.charAt(0).toUpperCase() + rel.slice(1);
    return monthDay(d, yearOf(d) !== yearOf(now));
  }
  /* "today, 10:42 AM", "tomorrow, 10:38 AM", "Nov 12, 3:05 PM". */
  function whenText(iso, now) {
    var d = validDate(iso); if (!d) return "";
    var rel = relDay(d, now);
    return (rel || monthDay(d, yearOf(d) !== yearOf(now))) + ", " + clock(d);
  }
  function initialsOf(name) {
    var w = String(name || "").trim().split(/\s+/).filter(Boolean);
    var named = w.filter(function (x) { return /^[A-Za-z0-9\u00C0-\uFFFF]/.test(x); }); /* "Ana Reyes (test)" is AR, not A( */
    if (named.length) w = named;
    if (!w.length) return "?";
    var a = Array.from(w[0])[0], b = w.length > 1 ? Array.from(w[w.length - 1])[0] : "";
    return (a + b).toUpperCase();
  }
  function nameOf(name) { var t = String(name || "").trim(); return t || "Customer"; }
  /* Oldest first; if any message has no time the order given is kept. */
  function ordered(messages) {
    var rows = messages.map(function (m, i) { var d = validDate(m.at); return { m: m, i: i, t: d ? d.getTime() : null }; });
    if (rows.some(function (r) { return r.t === null; })) return messages.slice();
    rows.sort(function (a, b) { return a.t - b.t || a.i - b.i; });
    return rows.map(function (r) { return r.m; });
  }
  function attachmentLine(types) {
    return types.map(function (t) { return t === "image" || t === "photo" ? "[Photo]" : "[Attachment]"; }).join(" ");
  }
  /* An email attachment is shown by its file name only (no link, no download, v1): an item that is an object carries filename (or name); a plain type word keeps the old [Photo] / [Attachment]. */
  function attachmentName(a) {
    var n = a && typeof a === "object" ? (typeof a.filename === "string" && a.filename ? a.filename : typeof a.name === "string" ? a.name : "") : "";
    return n ? "[Attachment: " + n.slice(0, 120) + "]" : "";
  }
  function bubbleText(m) {
    var parts = [];
    if (m.text) parts.push(m.text);
    if (m.attachments && m.attachments.length) {
      var named = m.attachments.map(attachmentName).filter(Boolean), types = m.attachments.filter(function (a) { return typeof a === "string"; });
      if (named.length) parts.push(named.join(" "));
      if (types.length) parts.push(attachmentLine(types));
      if (!named.length && !types.length) parts.push(attachmentLine(m.attachments.map(function () { return ""; })));
    }
    return parts.join("\n") || "[Message]";
  }
  /* ---------- the channels ---------- */

  var CHANNEL = {
    webchat: { label: "Website chat", icon: "globe" },
    email: { label: "Email", icon: "mail" },
    messenger: { label: "FB Messenger", full: "Facebook Messenger", icon: "chat" },
    fbcomment: { label: "FB Comment", full: "Facebook comment", icon: "comment" },
    sms: { label: "Text (SMS)", full: "Text messages (SMS)", icon: "sms" }
  };
  /* The channel tabs across the top (they set the same filter value the Channel dropdown used to). Text (SMS) only while the API says the feature
     is there (GET .../channels/ sms_available). No Instagram or WhatsApp. */
  var TABS = [["all", "All messages"], ["webchat", "Website chat"], ["email", "Email"], ["messenger", "FB Messenger"], ["fbcomment", "FB Comments"]];
  /* The Inbox has no Text (SMS) tab any more: texts live on the SMS Marketing page (SMS-MENU). */
  function tabsFor() { return TABS; }
  /* Which page a conversation belongs on. The server is asked with ?channel=sms or ?channel=nosms; this is the safety net for a server that ignores it. */
  function chanParam(mode) { return isMkt(mode) ? mode : "nosms"; }
  function inMode(item, mode) { if (mode === "all") return /^(sms|email|messenger)$/.test(channelOf(item)); return isMkt(mode) ? channelOf(item) === mode : channelOf(item) !== "sms"; }
  function modeItems(items, mode) { return Array.isArray(items) ? items.filter(function (i) { return i && inMode(i, mode); }) : []; }
  /* Texts and emails are both read in the owner's one Inbox (EMAIL-MARKETING-DECISIONS), so every mode's page is "Inbox". */
  function pageName() { return "Inbox"; }
  /* The combined Inbox's channel shapes: the same on the channel button, the row badges, the conversation head, New message and New email. */
  var COMB_ICON = {
    all: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    messenger: "M12 3c-5 0-9 3.6-9 8.3 0 2.6 1.2 4.8 3.2 6.4V21l3-1.7c.9.2 1.8.3 2.8.3 5 0 9-3.6 9-8.3S17 3 12 3zM7 14l3.5-4.5 3 3L17 9",
    email: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.9 7.9"
  };
  function chIcon(channel, plain) { return COMB && has(COMB_ICON, channel) ? COMB_ICON[channel] : plain; }
  var CHANNEL_NAME = { all: "Showing all channels", sms: "SMS only", messenger: "Messenger only", email: "Email only" };
  function multi() { return !!COMB && COMB.channels.length > 1; }
  /* All, SMS, Messenger, Email, All: the closed ones are not in the list. */
  function channelSteps() { return ["all"].concat(COMB.channels); }
  function channelButton() {
    var b = h("button", "ib-fbtn" + (S.mode !== "all" ? " cb-on is-on" : "")); b.setAttribute("type", "button"); b.setAttribute("id", "ib-b-channel");
    b.setAttribute("aria-label", CHANNEL_NAME[S.mode]); b.appendChild(icon(chIcon(S.mode, ICON.sms)));
    b.addEventListener("click", function () {
      if (!S || !COMB) return;
      var steps = channelSteps(), next = steps[(steps.indexOf(S.mode) + 1) % steps.length];
      COMB.onChannel(next);
    });
    return b;
  }
  /* Another channel on the same list: the open conversation closes, the rows are read again, and the filters and the search stay. */
  function setMode(next) {
    if (!S || !COMB || next === S.mode) return;
    MODE = next; S.mode = next; tload++;
    closeCompose(); if (S.sel && window.NOInboxComments) window.NOInboxComments.deselect();
    S.sel = null; S.thread = null; S.tstate = ""; S.notice = null; S.key = null; S.pick = null; S.hold = {}; S.settle = [];
    S.switching = true; S.lsig = "";
    load(false);
    var b = byId("ib-b-channel"); if (b && b.focus) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }
    say(CHANNEL_NAME[next] + ".");
  }
  /* The line under the filter row: the channel joined with Unread or Read; under SMS only and Email only it carries Select at its right end. */
  function lineText() {
    var only = [];
    if (S.mode !== "all") only.push(CHANNEL_NAME[S.mode]);
    if (S.unread === "1") only.push(only.length ? "unread only" : "Unread only");
    if (S.unread === "0") only.push(only.length ? "read only" : "Read only");
    return only.join(", ");
  }
  function paintLine() {
    var line = byId("cb-only"); if (!line) return;
    var shown = multi(), text = shown ? lineText() : "";
    var select = !!text && pickAllowed() && S.state === "ready";
    var key = text + "|" + (select ? "s" : "") + (S.pick ? "p" : "");
    line.hidden = !text;
    if (line.getAttribute("data-key") === key) return;
    purgeTips("ib-b-select-tip");
    clear(line); line.setAttribute("data-key", key);
    if (!text) return;
    line.appendChild(h("span", "", text));
    if (select) { var kb = selectButton(); line.appendChild(kb); attachTip(kb, line); }
  }
  /* The filter buttons of the list (Coach Ed 2026-11-24; Read/Unread before Answered, 2026-11-27): three icon buttons, each cycling one EXISTING filter: all -> first -> second -> all.
     `dim` is the S field it sets (answered, unread, status), `order` its values in turn, `by` the icon and words of each. Nothing new is asked of the API. */
  var CYCLES = [
    { dim: "unread", id: "ib-b-read", order: ["", "1", "0"], by: {
      "": { icon: "stack", text: "Showing read and unread" }, "1": { icon: "mail", text: "Unread only" }, "0": { icon: "mailOpen", text: "Read only" } } },
    { dim: "answered", id: "ib-b-answered", order: ["", "unanswered", "answered"], by: {
      "": { icon: "comment", text: "Showing answered and unanswered" }, answered: { icon: "check", text: "Answered only" }, unanswered: { icon: "unans", text: "Unanswered only" } } },
    { dim: "status", id: "ib-b-status", order: ["open", "closed"], by: {
      open: { icon: "unlock", text: "Showing open" }, closed: { icon: "lock", text: "Showing closed" } } }
  ];
  function cycleOf(dim) { for (var i = 0; i < CYCLES.length; i++) if (CYCLES[i].dim === dim) return CYCLES[i]; return null; }
  /* The value after `v` in the dimension's turn (an unknown value goes back to all). */
  function cycleNext(dim, v) {
    var c = cycleOf(dim); if (!c) return "";
    var i = c.order.indexOf(v || ""); return c.order[i < 0 ? 0 : (i + 1) % c.order.length];
  }
  /* The icon and words for a value of a dimension. */
  function cycleLook(dim, v) { var c = cycleOf(dim); if (!c) return null; return has(c.by, v || "") ? c.by[v || ""] : c.by[c.order[0]]; }
  /* The state the page loads with (the first of its turn): answered and read "" (all), status "open". INBOX-FIX-7: Open/Closed has no "all" state. */
  function cycleDefault(dim) { var c = cycleOf(dim); return c ? c.order[0] : ""; }
  /* The query that pressing the dimension's button leads to: the current one with that dimension moved on one step. */
  function filterNext(q, dim) {
    var n = { q: q.q || "", status: q.status || "open", unread: q.unread || "", answered: q.answered || "", filter: q.filter || "all" };
    n[dim] = cycleNext(dim, q[dim]);
    return n;
  }
  /* The reply box's grey words, by the thread's channel. */
  var PLACEHOLDER = { messenger: "Reply in Messenger\u2026", email: "Reply by email\u2026", webchat: "Reply in website chat\u2026", sms: "Reply by text\u2026", fbcomment: "Reply to comment\u2026" };
  function placeholderFor(channel) { return has(PLACEHOLDER, channel) ? PLACEHOLDER[channel] : "Write a reply\u2026"; }
  /* The contact panel's lines, from the data the thread already has and by the same rules as the line under the name:
     an email thread its address, a text its (server-masked) mobile number, a website chat whatever of the two the visitor left. */
  function contactOf(channel, t) {
    var email = t && typeof t.contact_email === "string" && t.contact_email ? t.contact_email : "";
    var mobile = t && typeof t.contact_mobile === "string" && t.contact_mobile ? t.contact_mobile : "";
    if (channel === "email") return { email: email, mobile: "" };
    if (channel === "sms") return { email: "", mobile: mobile };
    if (channel === "webchat") return { email: email, mobile: mobile };
    return { email: "", mobile: "" };
  }
  /* The head of a text conversation keeps the masked number (STORE-INBOX-MASKED-NUMBER), even where the thread now carries the full one for its owner. */
  function headMobile(channel, t) { var masked = t && typeof t.contact_mobile_masked === "string" ? t.contact_mobile_masked : ""; return channel === "sms" && masked ? masked : contactOf(channel, t).mobile; }
  function phoneText(m) { var x = /^(?:\+?63|0)(9\d{9})$/.exec(String(m).replace(/[\s-]/g, "")); return x ? "+63 " + x[1].slice(0, 3) + " " + x[1].slice(3, 6) + " " + x[1].slice(6) : m; }
  /* A row's channel: what the API says, else what its ref says (cm_ is a Facebook comment); "" when neither names one. */
  function channelOf(x) {
    var c = x && x.channel;
    if (c === "webchat" || c === "email" || c === "messenger" || c === "sms") return c;
    if (x && x.provider === "messenger") return "messenger";
    if (x && x.provider === "sms") return "sms";
    var ref = x && typeof x.ref === "string" ? x.ref : "";
    return ref.indexOf("wc_") === 0 ? "webchat" : ref.indexOf("em_") === 0 ? "email" : ref.indexOf("fm_") === 0 ? "messenger" : ref.indexOf("cm_") === 0 ? "fbcomment" : ref.indexOf("sm_") === 0 ? "sms" : "";
  }
  function isCommentRef(ref) { return typeof ref === "string" && ref.indexOf("cm_") === 0; }
  function isStored(x) { var c = channelOf(x); return c === "webchat" || c === "email" || c === "messenger" || c === "sms"; }
  function isComment(x) { return channelOf(x) === "fbcomment"; }
  function srcOf(x) { return isComment(x) ? "cm" : "conv"; }
  /* ---------- one list from two newest-first sources (ClickUp z8uq9mg9ph) ----------
     The conversations API (stored_cursor) and the comments API (cursor) each give their items newest first. The page merges them by time.
     A source that has a next page may still hold items older than its last loaded one, so nothing older than the NEWER of the two last
     loaded items is shown while both have a next page: it is held back until the lagging source loads its next page. A source with no
     next page does not limit. A later page therefore never puts a row above rows already shown, and the shown list has no gap. */
  function timeOf(x) { var d = validDate(x && (isComment(x) ? x.created_at : x.updated_at)); return d ? d.getTime() : 0; }
  function sortNewest(items) {
    var rows = items.map(function (m, i) { return { m: m, i: i, t: timeOf(m) }; });
    rows.sort(function (a, b) { return b.t - a.t || a.i - b.i; });
    return rows.map(function (r) { return r.m; });
  }
  /* The oldest loaded time of a source, or null when it has none loaded. */
  function oldestOf(pool, src) {
    var t = null;
    pool.forEach(function (i) { if (srcOf(i) === src) { var x = timeOf(i); if (t === null || x < t) t = x; } });
    return t;
  }
  /* more: { conv: bool, cm: bool }, whether that source has a next page. Items older than the returned time are held back. */
  function horizonOf(pool, more) {
    var hz = -Infinity;
    ["conv", "cm"].forEach(function (src) { if (more && more[src]) { var o = oldestOf(pool, src); if (o !== null && o > hz) hz = o; } });
    return hz;
  }
  function visibleOf(pool, more) {
    var hz = horizonOf(pool, more);
    return sortNewest(pool).filter(function (i) { return timeOf(i) >= hz; });
  }
  /* Which source's next page to read: of the sources that have one, the one whose oldest loaded item is newer (it lags; one with nothing loaded first). */
  function nextSource(pool, more) {
    var best = "", bt = null;
    ["conv", "cm"].forEach(function (src) {
      if (!more || !more[src]) return;
      var o = oldestOf(pool, src), t = o === null ? Infinity : o;
      if (best === "" || t > bt) { best = src; bt = t; }
    });
    return best;
  }
  /* A fresh page of one source into the pool: replaces the source's items, or (keepOld) only updates and adds to them. */
  function mergeSource(pool, src, fresh, keepOld) {
    var seen = {}, out = [];
    fresh.forEach(function (i) { seen[i.ref] = true; out.push(i); });
    pool.forEach(function (i) { if (srcOf(i) !== src || (keepOld && !seen[i.ref])) out.push(i); });
    return out;
  }
  /* The sources a filter combination reads: Channel "FB Comment" reads only comments, the other channels only conversations, All both.
     Comments have no closed state, so Closed reads no comments. */
  function sourcesFor(filter, status, mode) {
    if (isMkt(mode)) return { conv: true, cm: false }; /* texts and emails have no comments */
    return { conv: filter !== "fbcomment", cm: (!filter || filter === "all" || filter === "fbcomment") && status !== "closed" };
  }
  /* The comments list address: search text, Read/Unread (unread=1 or 0), cursor. */
  function commentQuery(q, unread, cursor, answered) {
    var qs = [];
    if (q) qs.push("q=" + encodeURIComponent(q));
    if (unread === "1" || unread === "0") qs.push("unread=" + unread);
    if (answered === "answered" || answered === "unanswered") qs.push("answered=" + answered);
    if (cursor) qs.push("cursor=" + encodeURIComponent(cursor));
    return qs.length ? "?" + qs.join("&") : "";
  }
  /* The Inbox unread total: conversations plus comments. */
  function unreadSum(a, b) {
    function ok(n) { return typeof n === "number" && isFinite(n) && n > 0 ? Math.floor(n) : 0; }
    return ok(a) + ok(b);
  }
  /* A Messenger thread's 24-hour reply window (reply_window.open); only a Messenger thread can have it closed. */
  var NOTE_WINDOW = "You can reply within 24 hours of the customer's last message.";
  function windowClosed(channel, t) { return channel === "messenger" && !!t && !!t.reply_window && t.reply_window.open === false; }
  /* Instant hide on close (ClickUp z8uq9mrkhp): a ref in `hold` is a conversation whose close (or reopen) request is still running. The list leaves it out at once, and a background
     read that lands meanwhile cannot bring it back (rebuild() applies this). leavesList: does the change take the row out of the list the status filter shows? */
  function withoutHeld(items, hold) { return hold ? items.filter(function (i) { return !has(hold, i.ref); }) : items; }
  function leavesList(filterStatus, to) { return (filterStatus === "open" && to === "closed") || (filterStatus === "closed" && to === "open"); }
  function filterItems(items, filter) {
    return filter && filter !== "all" ? items.filter(function (i) { return channelOf(i) === filter; }) : items;
  }
  /* The fixed owner texts of a reply that did not go (mockup d7). Never the mail server's words. */
  var FAIL = {
    sender_not_ready: "Email replies are not set up for this store.",
    no_recipient: "This conversation has no email address to reply to.",
    email_failed: "The email could not be sent. Please try again shortly.",
    rate_limited: "Too many emails have been sent from this store. Please wait and try again.",
    window_closed: NOTE_WINDOW,
    token_invalid: "The connection to your Facebook Page stopped working. Connect it again to receive and answer Messenger messages."
  };
  /* A Facebook Messenger reply that did not go: the existing sentences (the 24-hour note, the reconnect line, and the
     wording of inbox-settings.js and inbox-comments.js), never the email texts. Codes are the shared provider outcomes. */
  var M_DOWN = "Facebook did not answer. Try again.", M_LIMIT = "Facebook is limiting replies right now. Try again in a few minutes.";
  var M_FAIL = {
    window_closed: NOTE_WINDOW,
    token_invalid: FAIL.token_invalid, invalid_credentials: FAIL.token_invalid, expired_credentials: FAIL.token_invalid,
    not_configured: "Connect your Facebook Page to reply.",
    forbidden_page: "Messenger needs all the permissions it asks for. Please connect again and allow them.",
    rate_limited: M_LIMIT, blocked_rate: M_LIMIT, provider_down: M_DOWN, bad_response: M_DOWN, not_found: M_DOWN
  };
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /* `channel` is the thread's (webchat, email, messenger, fbcomment); without one the email and chat texts apply, as before. */
  function failTextOf(code, channel) {
    if (channel === "messenger") return has(M_FAIL, code) ? M_FAIL[code] : M_DOWN;
    if (channel === "fbcomment") {
      var cm = window.NOInboxComments && window.NOInboxComments.util;
      return cm && cm.failTextOf ? cm.failTextOf(code) : M_DOWN;
    }
    return has(FAIL, code) ? FAIL[code] : FAIL.email_failed;
  }
  var CHIP_CHAT = "Delivered to chat when the visitor is online", CHIP_MAIL = "Sent to the mail server";
  var NOTE_NO_EMAIL = "No email address was given. Your reply shows in the chat only while the visitor's browser keeps it.";
  var NOTE_UNVERIFIED = "The sender of this email is not confirmed. Check before you share order or account details.";
  var BANNER_LIMIT = ["Today's chat limit was reached.", " Visitors see that chat is not available. Website chat opens again tomorrow."];
  /* The delivery chip of an owner message in a stored thread: [colour, text] or null. `code` is the failure code paired to it. */
  function chipFor(channel, m, code, latestSeen) {
    if (!m || m.direction !== "out") return null;
    if (channel === "sms") return SMS ? SMS.util.chip(m) : null; /* Sending, Sent, or Not sent with the server's own words */
    if (m.delivery_state === "failed") return ["danger", "Failed: " + failTextOf(code, channel)];
    if (channel === "messenger") {
      /* INBOX-UI U2: Sent, Delivered, and Seen on the latest seen message only (Messenger style); an older seen one shows nothing. */
      if (m.delivery_state === "seen") return latestSeen === true ? ["info", "Seen"] : null;
      if (m.delivery_state === "delivered") return ["ok", "Delivered"];
      return m.delivery_state === "sent" ? ["ok", "Sent"] : null;
    }
    if (m.delivery_state !== "sent") return null;
    return channel === "email" ? ["ok", CHIP_MAIL] : ["info", CHIP_CHAT];
  }
  /* INBOX-UI U4: two bubbles belong to one group when the same side sent both, on the same day, at most 5 minutes apart. */
  function grouped(a, b) {
    if (!a || !b || a.out !== b.out) return false;
    var x = validDate(a.at), y = validDate(b.at);
    return !!x && !!y && dayKey(x) === dayKey(y) && y.getTime() >= x.getTime() && y.getTime() - x.getTime() <= 300000;
  }
  /* INBOX-UI U3: with less than 2 hours left of a Messenger thread's 24-hour window, "You can reply until 3:05 PM, today."; else "". */
  function windowNotice(t, now) {
    var rw = t && t.reply_window;
    if (!rw || rw.open === false) return "";
    var d = validDate(rw.closes_at); if (!d) return "";
    var left = d.getTime() - now.getTime();
    if (left <= 0 || left >= 7200000) return "";
    return "You can reply until " + clock(d) + ", " + (relDay(d, now) || monthDay(d, yearOf(d) !== yearOf(now))) + ".";
  }
  /* The Inbox count in the nav: nothing at 0, "99+" above 99. */
  function badgeText(n) { return typeof n !== "number" || !isFinite(n) || n <= 0 ? "" : n > 99 ? "99+" : String(Math.floor(n)); }
  function coarse() { try { return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches); } catch (e) { return false; } }
  /* The thread's messages do not carry the failure code; the replies list does (newest first). The failed owner messages, newest
     first, are matched to the failed replies in the same order. A message with no match gets the generic email_failed text. */
  function failCodes(messages, replies) {
    var failedReplies = (Array.isArray(replies) ? replies : []).filter(function (r) { return r && (r.state === "failed" || r.state === "blocked_rate"); });
    var out = {}, n = 0;
    for (var i = messages.length - 1; i >= 0; i--) {
      var m = messages[i];
      if (m.direction === "out" && m.delivery_state === "failed") { var r = failedReplies[n++]; out[m.id] = r && typeof r.error_code === "string" ? r.error_code : ""; }
    }
    return out;
  }
  /* The banner the list shows for the chat, from GET .../channels/: the daily limit first, else a pause, else none. */
  function chatBanner(ch, now) {
    if (!ch || ch.webchat_enabled !== true || ch.webchat_available === false) return null;
    if (ch.chat_limit_reached === true) return { kind: "limit" };
    var until = ch.paused_until ? validDate(ch.paused_until) : null;
    if (until && until.getTime() > now.getTime()) return { kind: "paused", until: ch.paused_until };
    return null;
  }
  /* An idempotency key the API accepts: letters, digits, "_" and "-", 8 to 64 of them. */
  function newKey() {
    var out = "r";
    try {
      var bytes = new Uint8Array(18);
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i++) out += (bytes[i] + 256).toString(16).slice(1);
    } catch (e) {
      out += Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    }
    return out.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  }
  /* What a failed read means for the screen, from the API's status and error code. */
  /* The server's hourly read limit, on the combined page: keep what is shown, say the server's words and come back slowly. */
  var LIMITED = 60000;
  function limited(res) { return !!COMB && !!res && res.status === 429; }
  function failure(res) {
    var st = res && res.status;
    if (limited(res)) return { kind: "busy", message: msgOf(res, "") };
    if (st === 404) return { kind: "gone" };
    if (st === 403) return { kind: "limited", message: msgOf(res, "This part of your account is not open right now.") };
    return { kind: "down" };
  }

  /* The house dropdown, ported from products.js combo() (the pr-combo; payments.js has the original pm-combo): the same box, panel below
     it (above when there is no room), typing filters, textContent only. The native select stays in the page, hidden, as the source of
     truth. With o.blankEmpty the empty option is not typed into the box: the box stays empty and shows that option's text as its grey
     placeholder, so nothing is selected when it opens (the "Pause for" field). Without it the box shows the chosen option ("All
     channels"). select.ibSync() redraws the box after the code sets select.value; select.ibFocus() puts the cursor in the box.
     o.remote(q) (INBOX-FIX-8, the New SMS picker): typing asks the page for new options instead of filtering the ones there; the page
     rewrites the select and calls select.ibRedraw(); o.emptyText(q) is the words of an empty list; an option's data-tag shows as a small
     tag on its row. Focus is the light blue (--link), never gold. */
  function combo(select, label, o) {
    o = o || {};
    var wrap = h("div", "ib-combo"), box = h("div", "ib-combo-box"), panel = h("div", "ib-combo-panel"), rows = [], active = -1, lastQ = "";
    var input = D.el("input", { "class": "ib-combo-input", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-label": label, "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": select.id + "-list" });
    if (o.describedby) input.setAttribute("aria-describedby", o.describedby);
    panel.setAttribute("id", select.id + "-list"); panel.setAttribute("role", "listbox");
    select.parentNode.insertBefore(wrap, select);
    select.classList.add("ib-combo-native"); select.setAttribute("tabindex", "-1"); select.setAttribute("aria-hidden", "true");
    wrap.appendChild(select); box.appendChild(input); box.appendChild(h("span", "ib-combo-caret")); wrap.appendChild(box); wrap.appendChild(panel);
    function opts() { return Array.prototype.slice.call(select.children); }
    function chosen() {
      var all = opts(), t = all.length ? all[0].textContent : "";
      for (var i = 0; i < all.length; i++) if (all[i].value === select.value) { t = all[i].textContent; if (o.blankEmpty && all[i].value === "") t = ""; break; }
      if (o.blankEmpty && all.length && all[0].value === "" && !all.some(function (x) { return x.value === select.value; })) t = "";
      return t;
    }
    function isOpen() { return wrap.classList.contains("is-open"); }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].id); else input.removeAttribute("aria-activedescendant");
    }
    function announce() { if (typeof Event === "function" && select.dispatchEvent) select.dispatchEvent(new Event("change", { bubbles: true })); }
    function draw(q) {
      clear(panel); rows = []; lastQ = q;
      opts().forEach(function (op) {
        if (o.blankEmpty && op.value === "") return; /* the placeholder is not a choice */
        if (q && !o.remote && op.textContent.toLowerCase().indexOf(q) < 0) return;
        var on = op.value === select.value && !(o.blankEmpty && op.value === "");
        var row = h("div", "ib-combo-opt" + (on ? " is-selected" : ""), op.textContent), tag = op.getAttribute ? op.getAttribute("data-tag") : "";
        if (tag) row.appendChild(h("span", "ib-combo-tag", tag));
        row.setAttribute("id", select.id + "-opt-" + rows.length); row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(on));
        row.addEventListener("click", function () { select.value = op.value; input.value = chosen(); announce(); shut(); picked(); });
        rows.push(row); panel.appendChild(row);
      });
      if (!rows.length) panel.appendChild(h("div", "ib-combo-opt is-disabled", o.remote && o.emptyText ? o.emptyText(q) : "No matches"));
      mark(-1);
    }
    /* Fixed, so the page's scrolling cannot clip it; opens upward only when there is no room below. */
    function place() {
      if (!box.getBoundingClientRect) return;
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 160 && r.top > below;
      panel.style.left = r.left + "px"; panel.style.width = r.width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(320, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onScroll(e) { if (!panel.contains || !panel.contains(e.target)) shut(); }
    function onDoc(e) { if (!wrap.contains || !wrap.contains(e.target)) shut(); }
    function show() {
      if (isOpen() || select.disabled) return;
      wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true");
      draw(""); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.value = chosen(); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    box.addEventListener("click", function () { show(); input.focus(); });
    select.addEventListener("focus", function () { input.focus(); });
    select.addEventListener("change", function () { input.value = chosen(); });
    /* the placeholder follows the select's blank option (it changes with the state: "Choose who gets it", then "Add a group or contact") */
    function ph() { if (o.blankEmpty && select.firstChild && select.firstChild.value === "") input.setAttribute("placeholder", select.firstChild.textContent); }
    select.ibSync = function () { ph(); input.value = chosen(); input.disabled = !!select.disabled; };
    select.ibRedraw = function () { ph(); if (isOpen()) { draw(lastQ); place(); } else input.value = chosen(); };
    select.ibFocus = function () { input.focus(); };
    /* The text is never highlighted: focus puts the caret at the end. The first printable key typed while the box still shows the chosen label
       starts a fresh query (the label is cleared before the key lands), so it never appends to "Website chat". */
    function caretEnd() { var n = input.value.length; if (input.setSelectionRange) { try { input.setSelectionRange(n, n); } catch (e) { /* not selectable */ } } }
    function picked() { input.focus(); caretEnd(); } /* after a pick the focus stays on the combo that was used */
    input.addEventListener("focus", caretEnd);
    input.addEventListener("input", function () { show(); var q = input.value.trim().toLowerCase(); draw(q); if (o.remote) o.remote(input.value.trim()); });
    input.addEventListener("keydown", function (e) {
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && input.value !== "" && input.value === chosen()) input.value = "";
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (e.key === "Enter") { e.preventDefault(); if (active >= 0) { if (rows[active].fire) rows[active].fire("click"); else rows[active].click(); } else show(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { show(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, n = rows.length;
      if (n) mark(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    });
    if (o.blankEmpty && select.firstChild && select.firstChild.value === "") input.setAttribute("placeholder", select.firstChild.textContent);
    input.value = chosen();
  }

  /* INBOX-UI U1: the initials circle, with the customer's photo over it when the API gave an https address. A photo that does not load
     is taken away, so the initials show. The address is only ever an img src (no-referrer); nothing else is read from it. */
  function avatarNode(name, url) {
    var av = h("span", "ib-av", initialsOf(name)); av.setAttribute("aria-hidden", "true");
    if (typeof url === "string" && /^https:\/\//.test(url)) {
      var img = D.el("img", { "class": "ib-av-img", src: url, alt: "", referrerpolicy: "no-referrer", loading: "lazy", decoding: "async" });
      img.addEventListener("error", function () { if (img.parentNode) img.parentNode.removeChild(img); });
      av.appendChild(img);
    }
    return av;
  }
  function avatarOfRef(ref) { var u = null; if (S) S.items.forEach(function (i) { if (i.ref === ref && typeof i.avatar_url === "string") u = i.avatar_url; }); return u; }

  /* ---------- the unread badge on the Inbox nav links (INBOX-UI U5) ----------
     Inbox reads carry unread_total; on every other view GET .../inquiries/unread/ is read every 60 s while the tab is visible. */
  var NB = { site: null, t: null, n: 0, seq: 0, cn: 0, cm: 0, cmOff: false, sms: 0, email: 0, sOn: false, st: null, sseq: 0 }; /* cn: unread conversations, cm: unread comments; the badge is their sum */
  function badgeFree() { return !S || isMkt(S.mode); } /* the SMS Marketing page does not carry the Inbox's own list, so the Inbox count keeps being read there */
  function setBadge(n) {
    if (typeof n !== "number" || !isFinite(n) || n < 0) return;
    n = Math.floor(n); NB.n = n;
    Array.prototype.forEach.call(document.querySelectorAll("[data-inbox-nav]"), function (a) {
      if (a.getAttribute("data-route") !== "inbox") return;
      var b = a.querySelector ? a.querySelector(".ib-nb") : null;
      if (!b) { b = h("span", "ib-nb"); b.setAttribute("aria-hidden", "true"); a.appendChild(b); }
      b.hidden = n <= 0; b.textContent = badgeText(n);
      if (n > 0) a.setAttribute("aria-label", "Inbox, " + n + " unread"); else a.removeAttribute("aria-label");
    });
  }
  function badgeSum() { setBadge(unreadSum(NB.cn, NB.cm)); }
  /* The unread count on the SMS Marketing nav link (z8uq9mkfb7): same bubble and rules as the Inbox one, its own count (?channel=sms), read on every
     view while the SMS nav is shown (sms_available), because the Inbox page and the SMS page each carry only their own list. */
  function setSmsBadge(n) {
    if (typeof n !== "number" || !isFinite(n) || n < 0) return;
    n = Math.floor(n); NB.sms = n;
    /* the Santé frame's menu item: a distributor's SMS Marketing (data-phq sms-tab) carries the text count; the owner's Inbox (store-inbox-tab) the sum of the platforms it holds (EMAIL-MARKETING-DECISIONS) */
    Array.prototype.forEach.call(document.querySelectorAll('a[data-phq="sms-tab"]'), function (a) { paintCount(a, n, "SMS Marketing"); });
    var p = PU(); if (p) p.set("sms", n);
  }
  function paintCount(a, n, name) {
    var b = a.querySelector ? a.querySelector(".sec-count") : null;
    if (!b) { b = h("span", "sec-count tnum"); a.appendChild(document.createTextNode(" ")); a.appendChild(b); }
    b.hidden = n <= 0; b.textContent = n > 99 ? "99+" : String(n);
    if (n > 0) a.setAttribute("aria-label", name + ", " + n + " unread"); else a.removeAttribute("aria-label");
  }
  /* The owner's Inbox menu item and the Inbox page's SMS | Email tab bubbles: the counts live in pack-partnership.js (window.NOPartnerUnread), which paints the menu bubble (texts plus emails)
     on every Partnership page and announces a change to the tabs. This file only feeds it what a list read or an action shows, and asks it to re-read. */
  function PU() { return window.NOPartnerUnread || null; }
  function unreadNow(ch) { var p = PU(); return p ? p.get()[ch] : NB[ch] || 0; }
  function unreadSync() { var p = PU(); if (p && p.refresh) p.refresh(); }
  /* The email list's unread_total feeds the email part of the Inbox count. */
  function setEmailBadge(n) {
    if (typeof n !== "number" || !isFinite(n) || n < 0) return;
    n = Math.floor(n); NB.email = n;
    var p = PU(); if (p) p.set("email", n);
  }
  function setMessengerBadge(n) {
    if (typeof n !== "number" || !isFinite(n) || n < 0) return;
    var p = PU(); if (p) p.set("messenger", Math.floor(n));
  }
  function smsStop() { NB.sseq++; if (NB.st !== null) { clearTimeout(NB.st); NB.st = null; } }
  function smsOnNow() { return false; }
  function smsArm() { if (NB.st !== null) { clearTimeout(NB.st); NB.st = null; } } /* the 60 s read is pack-partnership.js's (window.NOPartnerUnread), the same for the menu and the tabs */
  function smsRead() { unreadSync(); }
  function badgeStop() { NB.seq++; if (NB.t !== null) { clearTimeout(NB.t); NB.t = null; } }
  function badgeOn() { return false; } /* no dash menu here, so no unread count to keep */
  function badgeArm() {
    if (NB.t !== null) { clearTimeout(NB.t); NB.t = null; }
    if (!badgeOn()) return;
    NB.t = setTimeout(function () { NB.t = null; badgeRead(); }, 60000);
  }
  function badgeRead() {
    if (!badgeOn()) return;
    var seq = ++NB.seq;
    D.call("GET", "/sites/" + NB.site + "/inquiries/unread/?channel=nosms", null, true).then(function (res) {
      if (seq !== NB.seq || res.status === 401) return;
      if (res.ok && res.data && typeof res.data.count === "number") NB.cn = Math.max(0, Math.floor(res.data.count));
      else if (res.status === 404) NB.cn = 0;
      if (NB.cmOff || !window.NOInboxComments) { badgeSum(); badgeArm(); return; }
      /* there is no count route for comments: their list says unread_total, whatever the filter (one unread page, read quietly) */
      D.call("GET", "/sites/" + NB.site + "/inquiries/comments/" + commentQuery("", "1", ""), null, true).then(function (r2) {
        if (seq !== NB.seq || r2.status === 401) return;
        if (r2.status === 404) { NB.cmOff = true; NB.cm = 0; }
        else if (r2.ok && r2.data && typeof r2.data.unread_total === "number") NB.cm = Math.max(0, Math.floor(r2.data.unread_total));
        badgeSum(); badgeArm();
      });
    });
  }
  /* The unread_total of a list read (never of a search, an Open/Closed or a Read/Unread filter, which may count only their matches). Old answers without it leave the badge alone. */
  function takeUnread(data) { if (S && !isMkt(S.mode) && !S.q && S.status !== "closed" && !S.unread && data && typeof data.unread_total === "number") { NB.cn = Math.max(0, Math.floor(data.unread_total)); badgeSum(); } }
  /* The comments list's unread_total is the site's whole count and is never filtered, so every comments read may feed the badge. */
  /* On the SMS Marketing page its list's unread_total feeds the SMS count, under the same conditions as takeUnread. */
  function takeSmsUnread(data) {
    if (!S || !isMkt(S.mode) || S.mode === "all" || S.q || S.status === "closed" || S.unread || !data || typeof data.unread_total !== "number") return; /* All's total is the three together: the menu keeps its own per channel */
    var n = Math.max(0, Math.floor(data.unread_total));
    if (S.mode === "email") setEmailBadge(n); else if (S.mode === "messenger") setMessengerBadge(n); else setSmsBadge(n);
  }
  function takeCmUnread(data) { if (data && typeof data.unread_total === "number") { NB.cm = Math.max(0, Math.floor(data.unread_total)); badgeSum(); } }

  /* ---------- state ---------- */

  function fresh() {
    return { site: null, state: "loading", fail: null, items: [], filter: "all", stNext: null, chat: null,
      closing: false, pick: null, hold: {}, settle: [], sel: null, selName: "", thread: null, tstate: "", tfail: null, drafts: {}, notice: null, key: null, sending: false,
      mode: MODE, tab: "", setOn: "", bulkTab: null, schedTab: null, q: "", qText: "", qTimer: null, status: "open", unread: /[?&]unread=1(?:&|$)/.test(location.search || "") ? "1" : "", answered: "", pool: [], cmNext: null, more: { conv: false, cm: false }, ex: { conv: false, cm: false } };
  }
  function reveal(on) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-inbox-nav]"), function (n) { n.hidden = !on; });
    if (!on) revealSms(false);
  }
  /* The SMS Marketing links show only while the Inbox is open AND the API says sms_available (the same gate the New SMS button had). */
  function revealSms(on) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-sms-nav]"), function (n) { n.hidden = !on; });
    NB.sOn = !!on; if (!on) smsStop();
  }
  function withSite(then, mine) {
    if (S.site) { then(); return; }
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== token || res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!sites.length) { S.state = "failed"; S.fail = { kind: res.ok ? "gone" : "down" }; redraw(); return; }
      S.site = D.siteFromQuery(sites.map(function (s) { return s.id; })); NB.site = NB.site || S.site;
      then();
    });
  }

  /* The nav links stay hidden until the API shows the inbox is open for this site (a 404 means the switch is off). */
  function probe() {
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!sites.length) return;
      var site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      D.call("GET", "/sites/" + site + "/inquiries/channels/", null, true).then(function (r) { if (r.ok) { reveal(true); revealSms(!!SMS && SMS.util.available(r.data)); NB.site = site; badgeRead(); smsRead(); } });
    });
  }

  /* The page's own tabs (Coach Ed 2026-11-24, INBOX-FIX-6). Inbox page: the channel tabs, then Settings ("" is the list, "settings" the Inbox settings card).
     SMS Marketing page: Inbox | Bulk SMS | Schedule SMS | Settings ("" the texts, "bulk" the Bulk SMS sends, "schedule" the Schedule SMS list, "settings" the SMS Gateway card). Each tab has its own address. */
  var PAGE_PATHS = { inbox: { "": "/dashboard/partnership/store-inbox/" }, sms: { "": "/dashboard/partnership/store-inbox/" } }; /* one page; Inbox Settings stay on the dash */
  function normTab() { return ""; } /* no Settings, Bulk SMS or Schedule SMS tab on this page */
  function pathOf(mode, tab) { return PAGE_PATHS[mode === "sms" ? "sms" : "inbox"][normTab(mode, tab)]; }
  /* The tab list of a page: [key, label]; "" is the main tab. */
  function pageTabs(mode) {
    return TABS; /* the channel tabs only: Inbox Settings stay on the dash */
  }
  function show(mode, tab, comb) {
    COMB = comb || null;
    MODE = isMkt(mode) ? mode : "inbox"; /* "sms": SMS Marketing > Inbox (texts only); "email": Email Marketing > Inbox (emails only); anything else the Store Inbox */
    S = fresh(); S.mode = MODE; S.tab = normTab(MODE, tab); token++; tload++;
    if (COMB && KEPT) { S.q = KEPT.q; S.qText = KEPT.qText; S.status = KEPT.status; S.unread = KEPT.unread; S.answered = KEPT.answered; S.sOpen = KEPT.sOpen; }
    if (!isMkt(MODE)) badgeStop();
    var hh = byId("h-inbox"); if (hh) hh.textContent = pageName(MODE);
    fixedSync();
    draw();
    load(false);
    L.noRetry = false;
    pollStart();
  }
  /* The page does not scroll on the list tab (the list and thread scroll inside their panes); the other tabs are ordinary pages. */
  function fixedSync() { var a = APP(); if (a && a.classList) a.classList.toggle("ib-fixed", !!S && S.tab === ""); fitRoot(); }
  /* The settings cards (inbox-settings.js, sms-gateway-settings.js) draw into #ib-settings, which stays in the page across redraws. */
  function settingsNode() { return byId("ib-settings"); }
  function stashSettings() { var n = settingsNode(), v = byId("view-inbox"); if (n && v && n.parentNode !== v) v.appendChild(n); }
  function startSettings() {
    if (!S || S.tab !== "settings") return;
    var want = S.mode === "sms" ? "sms" : "inbox";
    if (S.setOn === want) return;
    stopSettings();
    var n = settingsNode(), ib = byId("ibs-root"), is = byId("ibs-sms-root"), sg = byId("sg-root"), IS = window.NOInboxSettings, SG = window.NOSmsGateway;
    if (n) n.hidden = false;
    if (ib) ib.hidden = want !== "inbox"; if (is) is.hidden = want !== "sms"; if (sg) sg.hidden = want !== "sms";
    S.setOn = want;
    /* SMS Marketing Settings: the Text messages (SMS) on/off card (inbox-settings.js, moved from the Inbox Settings tab) above the SMS Gateway card. */
    if (want === "sms") { if (IS) IS.show("sms"); if (SG) SG.show(); } else if (IS) IS.show();
  }
  function stopSettings() {
    var was = S && S.setOn, n = settingsNode();
    if (S) S.setOn = "";
    if (was === "sms" && window.NOSmsGateway) window.NOSmsGateway.hide();
    if (was && window.NOInboxSettings) window.NOInboxSettings.hide();
    if (n) n.hidden = true;
  }
  /* Another tab of the same page was chosen (the address changed). */
  function setTab(tab) {
    if (!S) return;
    var next = normTab(S.mode, tab);
    if (next === S.tab) return;
    S.tab = next;
    closeCompose(); if (S.bulkTab) { S.bulkTab.stop(); S.bulkTab = null; } if (S.schedTab) { S.schedTab.stop(); S.schedTab = null; }
    if (S.sel) { S.sel = null; S.thread = null; S.tstate = ""; tload++; if (window.NOInboxComments) window.NOInboxComments.deselect(); }
    if (next !== "settings") stopSettings();
    fixedSync();
    if (APP().classList) APP().classList.remove("ib-thread");
    if (byId("ib-wrap")) drawBody();
  }
  /* A tab was pressed: the address changes (the router calls setTab); without the router the tab is set directly. */
  function goTab(tab) {
    if (!S) return;
    var to = normTab(S.mode, tab), path = PAGE_PATHS[S.mode === "sms" ? "sms" : "inbox"][to];
    if (D.go) D.go(path); else setTab(to);
  }
  function hide() {
    if (COMB && S) KEPT = { q: S.q, qText: S.qText, status: S.status, unread: S.unread, answered: S.answered, sOpen: !!S.sOpen };
    stopSettings(); stashSettings(); if (S && S.bulkTab) { S.bulkTab.stop(); S.bulkTab = null; } if (S && S.schedTab) { S.schedTab.stop(); S.schedTab = null; }
    closeCompose(); streamClose(); pollStop(); if (closeEditor) { closeEditor(false); closeEditor = null; } token++; tload++; S = null; say("");
    if (window.NOInboxComments) window.NOInboxComments.stop();
    if (APP().classList) { APP().classList.remove("ib-fixed"); APP().classList.remove("ib-thread"); }
    var root = byId("ib-root"); if (root) clear(root);
    MODE = "inbox"; var hh = byId("h-inbox"); if (hh) hh.textContent = "Inbox";
    badgeRead(); smsRead();
  }

  /* ---------- load ---------- */

  /* The conversations address: the stored cursor, the search text (INBOX-UI U5) and the Open/Closed filter when there are any.
     o: { q, status, unread } (default: the screen's own). */
  function listUrl(cursor, o) {
    o = o || S;
    var qs = ["channel=" + chanParam(MODE)]; /* "sms": texts only; "nosms": everything but texts. A server that ignores it is covered by modeItems() in ingest() and loadMore(). */
    if (cursor) qs.push("stored_cursor=" + encodeURIComponent(cursor));
    if (o.q) qs.push("q=" + encodeURIComponent(o.q));
    if (o.status) qs.push("status=" + o.status); /* "open" (the default) or "closed" */
    if (o.unread) qs.push("unread=" + o.unread); /* "1" unread only, "0" read only; All messages sends nothing */
    if (o.answered === "answered" || o.answered === "unanswered") qs.push("answered=" + o.answered); /* the same filter as the comments list */
    return base() + "conversations/?" + qs.join("&");
  }
  function commentsUrl(cursor, o) { o = o || S; return base() + "comments/" + commentQuery(o.q, o.unread, cursor, o.answered); }
  function stateFor(items) { return items.length || S.q || S.status === "closed" || S.unread || S.answered || S.filter !== "all" ? "ready" : "empty"; }
  function cursorOf(data, key) { return data && typeof data[key] === "string" && data[key] ? data[key] : null; }
  /* Reads the first page of each source a filter combination needs, both at once. Resolves { unauth, ok, fail, conv, cm, src }:
     conv and cm are the answers' data (null when that source was not read or gave nothing). A comments 404 means the switch is off:
     no comments, no error, and they are not asked for again. Any other comments failure is no comments this time, unless they are the
     only source read. `fail` is the answer that failed the read. */
  function readFirst(src, o) {
    var useCm = src.cm && !NB.cmOff && !!window.NOInboxComments;
    var pc = src.conv ? D.call("GET", listUrl("", o), null, true) : Promise.resolve(null);
    var pm = useCm ? D.call("GET", commentsUrl("", o), null, true) : Promise.resolve(null);
    return Promise.all([pc, pm]).then(function (rr) {
      var c = rr[0], m = rr[1], out = { unauth: false, ok: true, fail: null, conv: null, cm: null, src: { conv: !!src.conv, cm: useCm } };
      if ((c && c.status === 401) || (m && m.status === 401)) { out.unauth = true; return out; }
      if (m && m.status === 404) { NB.cmOff = true; NB.cm = 0; out.src.cm = false; m = null; badgeSum(); }
      if (c) { if (c.ok && c.data) out.conv = c.data; else { out.ok = false; out.fail = c; } }
      if (m) { if (m.ok && m.data) out.cm = m.data; else if (!src.conv) { out.ok = false; out.fail = m; } }
      return out;
    });
  }
  /* Puts a first-page answer into the pool. keep: a background read, which updates and adds to the pages already loaded. */
  function ingest(r, keep) {
    var pool = keep ? S.pool : [];
    if (!keep) { S.stNext = null; S.cmNext = null; S.ex = { conv: false, cm: false }; }
    if (r.conv) {
      var keepC = keep && S.ex.conv;
      pool = mergeSource(pool, "conv", modeItems(r.conv.items, MODE), keepC);
      if (!keepC) S.stNext = cursorOf(r.conv, "stored_next_cursor");
    }
    if (r.cm) {
      var keepM = keep && S.ex.cm;
      pool = mergeSource(pool, "cm", Array.isArray(r.cm.items) ? r.cm.items : [], keepM);
      if (!keepM) S.cmNext = cursorOf(r.cm, "next_cursor");
      takeCmUnread(r.cm);
    }
    S.pool = pool; rebuild();
  }
  function sigNow() { return sigOf([S.pool, S.stNext, S.cmNext]); }
  /* S.items is what the list shows: the pool, newest first, without what is held back. */
  function rebuild() {
    S.more = { conv: !!S.stNext, cm: !!S.cmNext };
    S.items = withoutHeld(visibleOf(S.pool, S.more), S.hold);
  }
  function load(refresh) {
    var mine = ++token;
    if (!refresh) { S.listTop = 0; S.state = "loading"; S.fail = null; S.items = []; S.pool = []; S.stNext = null; S.cmNext = null; redraw(); }
    withSite(function () {
      if (S.tab === "bulk" && !S.bulkTab) mountBulk(); /* a deep link to /sms/bulk/: the site is known now */
      if (S.tab === "schedule" && !S.schedTab) mountSchedule();
      streamOpen();
      /* SMS Marketing: GET .../channels/ comes first. When the store's texts are off or unavailable the page is locked exactly like the 404 page
         (same gate as the New SMS button had: sms_available), and no conversation is read. */
      if (S.mode === "sms" && S.chat === null) { smsGate(mine, function () { go(mine); }); return; }
      if (S.mode === "email" && !emailAvail(S.emailSt)) { emailGate(mine, function () { go(mine); }); return; }
      if (S.mode === "messenger") { connGate(mine, function () { go(mine); }); return; }
      if (S.mode === "all") { allGate(mine, function () { go(mine); }); return; }
      go(mine);
    }, mine);
  }
  /* The Messenger tab's connection notice (z8uq9myugw). GET .../channels/ is read with every load of the list (opening the tab, Refresh, Try again, a reload), so a Page
     connected on the dashboard clears it. messenger_connection "unset" or "invalid" shows it, with the dashboard's own words; anything else or a missing key
     shows nothing. A failed read changes nothing: the last known answer stays. The button's address is the server's messenger_connect_url (sent only to a user who may connect), and only an http(s) one. */
  var CONN = {
    unset: ["Connect your Facebook Page to receive and answer Messenger messages in your Inbox.", "Connect Facebook Page"],
    invalid: ["The connection to your Facebook Page stopped working. Connect it again to receive and answer Messenger messages.", "Reconnect"]
  };
  function connOf(data) {
    var s = data ? data.messenger_connection : "";
    if (s !== "unset" && s !== "invalid") return null;
    var url = data.messenger_connect_url;
    return { text: CONN[s][0], label: CONN[s][1], url: typeof url === "string" && /^https?:\/\/\S+$/i.test(url) ? url : "" };
  }
  var connSeen = null; /* the last successful answer, kept across tab changes */
  /* On the combined page the server may say messenger_connect_here instead of an address: the settings screen is in this card. */
  function connHere(data) { var c = connOf(data); if (c && COMB && data.messenger_connect_here === true) { c.url = ""; c.here = true; } return c; }
  /* All reads what its parts read, and neither answer can hold the list back: texts and emails show when Messenger does not. */
  function allGate(mine, done) {
    var sms = COMB.channels.indexOf("sms") >= 0, msgr = COMB.channels.indexOf("messenger") >= 0, email = COMB.channels.indexOf("email") >= 0;
    Promise.all([sms || msgr ? D.call("GET", base() + "channels/", null, true) : null, email ? D.call("GET", base() + "email/status/", null, true) : null]).then(function (r) {
      if (mine !== token || !S || (r[0] && r[0].status === 401) || (r[1] && r[1].status === 401)) return;
      if (r[0] && r[0].ok && r[0].data && typeof r[0].data === "object") { S.chat = r[0].data; connSeen = connHere(r[0].data); }
      S.conn = msgr ? connSeen : null;
      if (r[1] && r[1].ok && r[1].data && typeof r[1].data === "object") S.emailSt = r[1].data;
      done();
    });
  }
  function connGate(mine, done) {
    D.call("GET", base() + "channels/", null, true).then(function (res) {
      if (mine !== token || !S || res.status === 401) return;
      if (res.ok && res.data && typeof res.data === "object") connSeen = connHere(res.data);
      S.conn = connSeen;
      done();
    });
  }
  /* A Messenger reply refused because the connection is broken: the connection is read once more, so the notice and its button show above the list. Only the list is drawn again. */
  function connRecheck(code) {
    if (!S || (S.mode !== "messenger" && S.mode !== "all") || !has(M_FAIL, code) || M_FAIL[code] !== FAIL.token_invalid) return;
    connGate(token, function () { if (byId("ib-listbody")) drawList(); });
  }
  function connLink() {
    if (S.conn.here) {
      var b = h("button", "no-btn no-btn-primary", S.conn.label); b.setAttribute("type", "button");
      b.addEventListener("click", function () { if (window.NOInboxScreens) window.NOInboxScreens.open("messenger-settings"); });
      return b;
    }
    if (!S.conn.url) return null;
    var a = h("a", "no-btn no-btn-primary", S.conn.label); a.setAttribute("href", S.conn.url);
    return a;
  }
  /* A gate read refused for the hourly limit (combined page): asked again later, like the list itself. */
  function gateAgain(res, mine) {
    var st = S;
    if (limited(res)) setTimeout(function () { if (S === st && mine === token) load(true); }, LIMITED);
  }
  /* Email Marketing: GET .../email/status/ comes first; {available:true} opens the page, a 404 or available false locks it like the 404 page. No conversation is read before. */
  function emailGate(mine, go) {
    D.call("GET", base() + "email/status/", null, true).then(function (res) {
      if (mine !== token || !S || res.status === 401) return;
      if (res.status === 404) { S.emailSt = null; S.state = "failed"; S.fail = { kind: "gone" }; redraw(); return; }
      if (!res.ok || !res.data || typeof res.data !== "object") { S.state = "failed"; S.fail = failure(res); redraw(); gateAgain(res, mine); return; }
      S.emailSt = res.data;
      if (!emailAvail(S.emailSt)) { S.state = "failed"; S.fail = { kind: "gone" }; redraw(); return; }
      go();
    });
  }
  function smsGate(mine, go) {
    D.call("GET", base() + "channels/", null, true).then(function (res) {
      if (mine !== token || !S || res.status === 401) return;
      if (!res.ok || !res.data || typeof res.data !== "object") { reveal404(res); S.state = "failed"; S.fail = failure(res); redraw(); gateAgain(res, mine); return; }
      S.chat = res.data; S.chatFresh = true;
      if (!smsAvail(S.chat)) { revealSms(false); S.state = "failed"; S.fail = { kind: "gone" }; redraw(); return; }
      revealSms(true);
      go();
    });
  }
  function go(mine) {
    readFirst(sourcesFor(S.filter, S.status, MODE)).then(function (r) {
      if (mine !== token || !S || r.unauth) return;
      S.switching = false;
      var before = S.before; S.before = null;
      if (!r.ok) {
        if (limited(r.fail)) {
          var st = S;
          setTimeout(function () { if (S === st && mine === token) load(true); }, LIMITED);
          if (before && before.token === mine) { /* Refresh: the rows and the filters they were read with */
            Object.keys(before.rows).forEach(function (k) { S[k] = before.rows[k]; });
            rebuild(); S.state = "ready"; S.fail = null; var th = byId("ib-tools-host"); if (th) th.removeAttribute("data-mode"); drawBody(); syncTabs();
          }
          if (S.state === "ready" && S.items.length) { D.toast("That did not work", msgOf(r.fail, "Please try again."), "error"); return; }
        }
        reveal404(r.fail); S.state = "failed"; S.fail = failure(r.fail); redraw(); return;
      }
      ingest(r, false); holdFlush(); S.lsig = sigNow();
      S.state = stateFor(S.items); S.fail = null;
      if (r.conv) { takeUnread(r.conv); takeSmsUnread(r.conv); }
      reveal(true);
      redraw();
      say(S.items.length ? "Conversations loaded." : "No conversations yet.");
      if (r.src.conv) { if (S.chatFresh) { S.chatFresh = false; probeBulk(mine); } else loadChat(mine); }
    });
  }
  /* The open conversation or New message screen goes with its channel: on a phone it would hide the channel button. */
  function closeOpen() {
    closeCompose(); if (S.sel && window.NOInboxComments) window.NOInboxComments.deselect();
    S.sel = null; S.thread = null; S.tstate = ""; tload++; resetPane();
  }
  function reveal404(res) { if (res && res.status === 404) reveal(false); }
  /* The chat's pause and limit, for the two banners. A site without the stored channels answers 404: no banner, nothing wrong. */
  function loadChat(mine) {
    if (S && (S.mode === "email" || S.mode === "messenger" || S.mode === "all")) return; /* email and Messenger have no chat banners and no texting switch; All has just read them (allGate) */
    D.call("GET", base() + "channels/", null, true).then(function (res) {
      if (mine !== token || !S || res.status === 401 || limited(res)) return;
      var was = smsAvail(S.chat);
      S.chat = res.ok && res.data && typeof res.data === "object" ? res.data : null;
      /* the Channel filter and the New text button depend on sms_available: the toolbar is built again when that changed */
      var now = smsAvail(S.chat);
      if (now !== was) { var th = byId("ib-tools-host"); if (th) th.removeAttribute("data-mode"); }
      if (S.mode === "sms" && res.ok && !now) { revealSms(false); S.state = "failed"; S.fail = { kind: "gone" }; if (multi()) closeOpen(); redraw(); return; } /* the texts went away while the page was open: locked */
      if (now) revealSms(true);
      if (byId("ib-listbody")) drawList();
      probeBulk(mine);
    });
  }
  /* "Text many members": GET .../sms/bulk/status/ once, only after sms_available is true. S.bulk is the status (available:true) or false;
     a 404 or any error leaves the button hidden. */
  function probeBulk(mine) {
    if (!BULK || !S || S.bulk !== undefined || S.bulkAsked || !SMS || !SMS.util.available(S.chat)) return;
    var st = S; st.bulkAsked = true;
    BULK.probe(D, st.site).then(function (r) {
      if (mine !== token || S !== st) return;
      st.bulk = r || false;
      var th = byId("ib-tools-host"); if (th) th.removeAttribute("data-mode");
      if (!r && (st.tab === "bulk" || st.tab === "schedule")) { try { history.replaceState(null, "", PAGE_PATHS.sms[""] + location.search); } catch (e) { /* the address stays */ } setTab(""); return; } /* the Bulk SMS tab is not there for this store */
      if (r && byId("ib-listbody")) drawList(); else if (byId("ib-listbody")) syncTools();
    });
  }
  /* Show more: reads the next page of the source that lags (the one whose last loaded item is newer), and again while that shows nothing new. */
  function loadMore(b) {
    if (!nextSource(S.pool, S.more)) return;
    var mine = token, st = S; busy(b, true);
    function step(n) {
      var src = nextSource(S.pool, S.more), before = S.items.length;
      if (!src) { done(); return; }
      var url = src === "cm" ? commentsUrl(S.cmNext) : listUrl(S.stNext);
      D.call("GET", url, null, true).then(function (res) {
        if (mine !== token || S !== st || res.status === 401) return;
        if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not load more. Please try again."), "error"); return; }
        var items = src === "cm" ? (Array.isArray(res.data.items) ? res.data.items : []) : modeItems(res.data.items, MODE);
        S.pool = mergeSource(S.pool, src, items, true);
        if (src === "cm") { S.cmNext = cursorOf(res.data, "next_cursor"); takeCmUnread(res.data); } else S.stNext = cursorOf(res.data, "stored_next_cursor");
        S.ex[src] = true; rebuild();
        if (S.items.length <= before && nextSource(S.pool, S.more) && n < 4) { step(n + 1); return; }
        done();
      });
    }
    function done() { busy(b, false); S.lsig = ""; drawList(); }
    step(0);
  }
  function itemOf(ref) { var f = null; S.pool.forEach(function (i) { if (i.ref === ref) f = i; }); return f; }
  function cmHooks() {
    return { site: function () { return S ? S.site : ""; }, pane: function () { return byId("ib-threadpane"); }, item: itemOf,
      head: function (name, chips, action, avatar) { return threadHead(name, { channel: "fbcomment", chips: chips, action: action, avatar: avatar }); }, listChanged: function () { if (S) drawList(); } };
  }
  function openThread(ref, name) {
    if (S.sel === ref && S.tstate === "ready") return;
    if (S.composing) { closeCompose(); }
    var CM = window.NOInboxComments, it = itemOf(ref);
    if (it && isComment(it) && CM) {
      if (S.sel === ref && CM.isOpen(ref)) return;
      S.sel = ref; S.selName = name || ""; S.thread = null; S.tstate = ""; S.tfail = null; S.notice = null; S.key = null; tload++;
      drawList();
      CM.select(cmHooks(), it);
      markRead(ref);
      return;
    }
    if (CM) CM.deselect();
    S.sel = ref; S.selName = name || ""; S.thread = null; S.tstate = "loading"; S.tfail = null; S.notice = null; S.key = null;
    drawList(); drawThread();
    fetchThread(false);
    markRead(ref);
    var back = byId("ib-back"); if (back) { try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); } }
  }
  /* Opening an unread conversation or comment marks it read; the dot goes at once, the count drops, and the server has the record. */
  function markRead(ref) {
    var item = itemOf(ref);
    if (!item || item.unread !== true) return;
    if (isComment(item)) {
      item.unread = false; NB.cm = Math.max(0, NB.cm - 1); badgeSum(); drawList();
      D.call("POST", base() + "comments/" + encodeURIComponent(ref) + "/read/", null, true);
      return;
    }
    if (!isStored(item)) return;
    item.unread = false; if (!isMkt(S.mode)) { NB.cn = Math.max(0, NB.cn - 1); badgeSum(); } if (channelOf(item) === "sms") setSmsBadge(Math.max(0, unreadNow("sms") - 1)); if (channelOf(item) === "email" && isMkt(S.mode)) setEmailBadge(Math.max(0, unreadNow("email") - 1)); if (channelOf(item) === "messenger" && isMkt(S.mode)) setMessengerBadge(Math.max(0, unreadNow("messenger") - 1)); drawList();
    D.call("POST", base() + "conversations/" + encodeURIComponent(ref) + "/read/", null, true).then(unreadSync, unreadSync); /* the server's own count settles the bubbles */
  }
  function fetchThread(silent) {
    var mine = ++tload, ref = S.sel, n = ++asked;
    D.call("GET", base() + "conversations/" + encodeURIComponent(ref) + "/", null, true).then(function (res) {
      if (mine !== tload || !S || res.status === 401 || overtaken(n)) return;
      if (res.ok) landed = n;
      if (!res.ok) {
        if (silent && S.thread) { D.toast("That did not work", msgOf(res, "We could not refresh this conversation."), "error"); return; }
        S.tstate = "failed"; S.tfail = failure(res); drawThread();
        if (limited(res)) { var st = S; setTimeout(function () { if (S === st && mine === tload && S.tstate === "failed") fetchThread(false); }, LIMITED); }
        return;
      }
      S.thread = res.data; S.tstate = "ready"; S.tfail = null; S.tsig = sigOf(res.data);
      drawThread();
      if (!silent && SMS && channelOf(res.data.channel ? res.data : { ref: ref }) === "sms") smsStatus(ref);
    });
  }
  /* The texting phone's state and this store's counts, read when a text conversation is opened (and after a send): for the offline note and "Texts left". */
  function smsStatus(ref) {
    D.call("GET", base() + "sms/status/", null, true).then(function (res) {
      if (!S || res.status === 401 || S.sel !== ref) return;
      S.smsStatus = res.ok && res.data && typeof res.data === "object" ? res.data : null;
      drawThread(false, true);
    });
  }

  /* ---------- auto-refresh (ClickUp z8uq9mg799) ----------
     While the Inbox view is shown and the tab is visible, the open conversation is read again every 5 s and the list every 15 s, so a
     customer's new message shows without pressing Refresh. Plain polling: one timer per kind (P.thread, P.list), armed only after the
     last request of that kind has ended, so two never overlap. Hidden tab or leaving the view stops both; coming back (visibilitychange,
     window focus) reads at once and starts them again. An error doubles the wait (5, 10, 20, 40, 60 s at most; the list 15, 30, 60) and a
     success resets it. A background read is silent: no loading state, no error banner, no toast. It redraws only when the data changed,
     and then keeps the reply box's text, the focus, the thread's scroll (the bottom only if it was at the bottom) and the list's scroll.
     The selection, the Channel filter and the pages of "Show more" are never reset (the list read merges the first page into them). */
  var EVERY = { thread: 15000, list: 15000 }, CAP = 60000; /* the store dashboard polls through the proxy: 15 s while the tab is visible */
  var P = { epoch: 0, thread: { t: null, fails: 0, busy: false }, list: { t: null, fails: 0, busy: false } };
  function sigOf(x) { try { return JSON.stringify(x); } catch (e) { return ""; } }
  function tabHidden() { return !!document.hidden || document.visibilityState === "hidden"; }
  function pollOn() { return !!S && !tabHidden(); }
  function pollClear(kind) { var p = P[kind]; if (p.t !== null) { clearTimeout(p.t); p.t = null; } }
  function pollArm(kind) {
    var p = P[kind]; pollClear(kind);
    if (!pollOn()) return;
    var wait = Math.min(CAP, (L.live ? HEALTHY : EVERY[kind]) * Math.pow(2, p.fails));
    if (p.slow) wait = Math.max(LIMITED, wait);
    p.t = setTimeout(function () { p.t = null; pollRun(kind); }, wait);
  }
  function pollStart() { P.epoch++; ["thread", "list"].forEach(function (k) { pollClear(k); P[k].fails = 0; P[k].busy = false; pollArm(k); }); }
  function pollStop() { P.epoch++; ["thread", "list"].forEach(function (k) { pollClear(k); P[k].busy = false; }); }
  /* Read at once (the tab came back); a request already running will arm the next one itself. */
  function pollKick() {
    if (!pollOn()) return;
    ["thread", "list"].forEach(function (k) { pollClear(k); P[k].fails = 0; pollRun(k); });
  }
  function pollRun(kind) {
    var p = P[kind];
    if (!pollOn()) return;
    if (p.busy) return;
    var epoch = P.epoch, started = false;
    function done(result) {
      if (epoch !== P.epoch) return; /* the view was left or opened again meanwhile */
      p.busy = false;
      if (result && result.status === 429) { /* the read limit: said once, then asked slowly */
        if (!P.thread.slow && !P.list.slow) D.toast("That did not work", msgOf(result, "Please try again."), "error");
        p.slow = true; p.again = false;
      } else if (result === "ok") { p.fails = 0; p.slow = false; } else if (result === "fail") p.fails++;
      if (p.again) { p.again = false; pollClear(kind); pollRun(kind); return; } /* a push came while this read ran: read once more */
      pollArm(kind);
    }
    p.busy = true;
    started = kind === "thread" ? pollThread(done) : pollList(done);
    if (started === false) done("skip");
  }
  /* The open conversation. Returns false when there is nothing to read. */
  function pollThread(done) {
    if (!S.sel || S.tstate !== "ready" || !S.thread || S.sending) return false;
    var st = S, ref = S.sel, seq = tload, n = ++asked;
    D.call("GET", base() + "conversations/" + encodeURIComponent(ref) + "/", null, true).then(function (res) {
      if (S !== st || seq !== tload || S.sel !== ref || res.status === 401 || overtaken(n)) { done("skip"); return; }
      if (!res.ok) { done(limited(res) ? res : "fail"); return; }
      landed = n;
      var sig = sigOf(res.data);
      if (sig !== S.tsig) {
        S.thread = res.data; S.tfail = null; S.tsig = sig;
        drawThread(false, true);
      }
      done("ok");
    });
    return true;
  }
  /* The list. A first page that comes back replaces a source's first page only when no "Show more" page of that source is loaded; otherwise it is merged in. */
  function pollList(done) {
    if (S.state !== "ready" && S.state !== "empty") return false;
    var st = S, mine = token;
    readFirst(sourcesFor(S.filter, S.status, MODE)).then(function (r) {
      if (S !== st || mine !== token || r.unauth) { done("skip"); return; }
      if (!r.ok) { done(limited(r.fail) ? r.fail : "fail"); return; }
      if (r.conv) { takeUnread(r.conv); takeSmsUnread(r.conv); }
      var wasPool = S.pool, wasSt = S.stNext, wasCm = S.cmNext;
      ingest(r, true);
      var sig = sigNow();
      if (sig !== S.lsig) {
        var keep = listKeep();
        if (keep === null) { S.pool = wasPool; S.stNext = wasSt; S.cmNext = wasCm; rebuild(); done("skip"); return; } /* the Channel filter is in use: apply it on the next read */
        S.lsig = sig; S.state = stateFor(S.items); S.fail = null;
        redraw(); listRestore(keep);
        if (S.sel && S.tstate === "ready") markRead(S.sel);
      }
      done("ok");
    });
    return true;
  }
  /* What the list redraw must give back: its scroll, and the focused conversation or Show more button. null: do not redraw now. */
  function within(root, node) { for (var n = node; n; n = n.parentNode) { if (n === root) return true; } return false; }
  function listKeep() {
    var body = byId("ib-listbody"), ul = body && body.querySelector ? body.querySelector(".ib-list") : null, ae = document.activeElement, keep = { top: ul ? ul.scrollTop : 0, ref: "", more: false };
    if (!ae || !body || !within(body, ae)) return keep;
    if (ae.closest && ae.closest(".ib-tools")) return null;
    if (ae.hasAttribute && ae.hasAttribute("data-ref")) keep.ref = ae.getAttribute("data-ref");
    else if (ae.classList && ae.classList.contains("ib-more")) keep.more = true;
    return keep;
  }
  function listRestore(keep) {
    var body = byId("ib-listbody"); if (!body) return;
    var ul = body.querySelector ? body.querySelector(".ib-list") : null;
    if (ul && keep.top) ul.scrollTop = keep.top;
    var target = null;
    if (keep.ref) { var rows = body.querySelectorAll ? body.querySelectorAll("button, input") : []; for (var i = 0; i < rows.length; i++) { if (rows[i].getAttribute("data-ref") === keep.ref) target = rows[i]; } }
    else if (keep.more) target = body.querySelector(".ib-more");
    if (target && target.focus) { try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); } }
  }
  /* ---------- live push (ClickUp z8uq9mg7ak) ----------
     On top of the polls: an EventSource to .../sites/{site}/inquiries/stream/ (the session cookie rides along). While it is live
     ("ready" came, no error since) the polls slow to HEALTHY (60 s) and a pushed event reads what changed at once: the open thread when the
     event is for it, the list always (debounced 300 ms). Any error puts the 5 s / 15 s polls back until the next "ready". A stream the
     browser gave up on (readyState CLOSED: 401, 403, 404, 429, 503, a dead proxy) leaves polling only and is tried again every 60 s,
     never after a 401. EventSource cannot read the status, so on CLOSED one ordinary read of the list tells: a 401 there stops all retries
     (the dashboard's own call also sends the user to sign in). The stream is closed when the tab is hidden or the view is left. */
  var HEALTHY = 60000, RETRY = 60000, DEBOUNCE = 300;
  var L = { es: null, live: false, retry: null, deb: null, noRetry: false };
  function streamReads() { /* the polls re-armed from now with the current interval */
    ["thread", "list"].forEach(function (k) { if (!P[k].busy) pollArm(k); else pollClear(k); });
  }
  /* Read one kind now; if one is running already, once more when it ends. */
  function streamRead(kind) {
    if (!pollOn()) return;
    var p = P[kind];
    if (p.busy) { p.again = true; return; }
    pollClear(kind); p.fails = 0; pollRun(kind);
  }
  function streamClose() {
    if (L.es) { try { L.es.close(); } catch (e) { /* closing a dead stream */ } }
    L.es = null; L.live = false;
    if (L.retry !== null) { clearTimeout(L.retry); L.retry = null; }
    if (L.deb !== null) { clearTimeout(L.deb); L.deb = null; }
  }
  function streamOpen() {
    return; /* The storefront has no live stream (its proxy answers JSON only): the list and thread polls carry the page. */
    if (L.es || L.retry !== null || L.noRetry || !pollOn() || !S.site || typeof EventSource === "undefined") return;
    var es;
    try { es = new EventSource(D.cfg.apiBase + base() + "stream/", { withCredentials: true }); } catch (e) { return; }
    L.es = es; L.live = false;
    es.addEventListener("ready", function () {
      if (L.es !== es) return;
      L.live = true;
      streamRead("list"); streamRead("thread"); /* no replay: whatever came while the stream was down is read now */
    });
    function pushed(ev) {
      if (L.es !== es || !pollOn()) return;
      var ref = "";
      try { var d = JSON.parse(ev && ev.data); ref = d && typeof d.ref === "string" ? d.ref : ""; } catch (e) { ref = ""; }
      if (ref && S.sel === ref) streamRead("thread");
      if (L.deb === null) L.deb = setTimeout(function () { L.deb = null; if (L.es === es) { streamRead("list"); smsRead(); } }, DEBOUNCE);
    }
    es.addEventListener("conversation_updated", pushed);
    es.addEventListener("message_status", pushed);
    es.addEventListener("error", function () {
      if (L.es !== es) return;
      L.live = false; streamReads(); /* the fast polls again until the next "ready" */
      if (es.readyState !== 2) return; /* still CONNECTING: the browser retries by itself */
      streamClose(); streamGaveUp();
    });
  }
  /* The browser gave up: find out whether it was a 401, else try again in 60 s. Polling carries on meanwhile. */
  function streamGaveUp() {
    var epoch = P.epoch;
    L.retry = -1; /* blocks an early reopen while the check runs */
    D.call("GET", base() + "conversations/", null, true).then(function (res) {
      if (epoch !== P.epoch || !S) return;
      if (res.status === 401) { L.noRetry = true; L.retry = null; return; }
      L.retry = setTimeout(function () { L.retry = null; streamOpen(); }, RETRY);
    });
  }
  function onVisible() { if (tabHidden()) { streamClose(); pollStop(); } else { pollKick(); streamOpen(); } }
  /* Refresh (Coach Ed 2026-11-24, INBOX-FIX-7): the same as opening the page afresh, without reloading it: every filter back to its default (Answered and Read all,
     Open, the All channel tab), the search closed and empty, no conversation chosen (the right pane back to its empty state, a phone back to the list), and
     the list read again from the API. Drafts typed into a reply box stay in memory, as they do when the page is not reloaded. */
  function refreshAll(b) {
    busy(b, true);
    var st = S;
    /* Combined page: what is shown now comes back if the read limit refuses the new read. */
    if (COMB && st.state === "ready" && st.items.length) st.before = { rows: { pool: st.pool, stNext: st.stNext, cmNext: st.cmNext, ex: st.ex, q: st.q, qText: st.qText, sOpen: st.sOpen,
      status: st.status, unread: st.unread, answered: st.answered, filter: st.filter } };
    st.pick = null; /* SMS-BULK-CLOSE (ClickUp z8uq9mrkhp): Refresh leaves select mode */
    if (st.qTimer !== null) { clearTimeout(st.qTimer); st.qTimer = null; }
    closeCompose();
    if (st.sel || st.thread) { st.sel = null; st.selName = ""; st.thread = null; st.tstate = ""; tload++; if (window.NOInboxComments) window.NOInboxComments.deselect(); }
    st.q = ""; st.qText = ""; st.sOpen = false; st.status = cycleDefault("status"); st.unread = cycleDefault("unread"); st.answered = cycleDefault("answered"); st.filter = "all"; st.listTop = 0;
    resetPane();
    var th = byId("ib-tools-host"); if (th) th.removeAttribute("data-mode"); /* the filter row is built again, with the search closed */
    if (st.state !== "ready" && st.state !== "loading") st.before = null; /* a failed screen has nothing to put back */
    load(false);
    if (st.before) st.before.token = token; /* only for the read this Refresh asked */
    syncTabs();
    setTimeout(function () { busy(b, false); }, 600);
  }

  /* ---------- reply ---------- */

  /* The box is kept per conversation, in memory only. */
  function draftOf() { return S.sel && Object.prototype.hasOwnProperty.call(S.drafts, S.sel) ? S.drafts[S.sel] : ""; }
  /* An accepted reply also shows in the row at once (INBOX-FIX-9 F4): the preview becomes the reply's words and the time is now; the next list read confirms both. */
  function markAnswered(ref, text) {
    var at = new Date().toISOString();
    S.items.forEach(function (i) {
      if (i.ref !== ref) return;
      if (typeof i.answered === "boolean") i.answered = true;
      if (typeof text === "string" && text) { i.snippet = text; i.updated_at = at; }
    });
    if (S.thread && S.thread.ref === ref && typeof S.thread.answered === "boolean") S.thread.answered = true;
    if (byId("ib-listbody")) drawList();
  }
  function send(b, box) {
    if (S.sending) return;
    var text = box.value.trim(), isSms = !!SMS && channelOf(S.thread || { ref: S.sel }) === "sms", limit = isSms ? SMS.util.maxOf(S.thread) : MAX;
    if (!text || limit === null || text.length > limit || (isSms && SMS.util.problem(text, limit))) return;
    var mine = tload, ref = S.sel, key = S.key || newKey();
    var st = S; S.key = key; S.sending = true; busy(b, true);
    D.call("POST", base() + "conversations/" + encodeURIComponent(ref) + "/reply/", { text: text, idempotency_key: key }, true).then(function (res) {
      st.sending = false;
      if (res.status === 401) return;
      if (S !== st || mine !== tload || S.sel !== ref) return; /* another conversation was opened meanwhile; the API has the record */
      if (!res.ok) {
        if (res.status !== 0) S.key = null; /* a reply the API never saw can use a new key; a lost answer keeps the old one so nothing goes twice */
        if (res.status === 409 && codeOf(res) === "closed") {
          if (S.thread) { S.thread.status = "closed"; S.thread.reply = { open: false, reason: "closed" }; }
          S.items.forEach(function (i) { if (i.ref === ref) i.status = "closed"; });
          S.notice = null; drawList(); drawThread(); return;
        }
        var bad = codeOf(res);
        if (isSms) {
          /* the text's own refusals (switch off, answers cannot arrive, opted out) turn the box off with the server's words; anything else is a note */
          if (res.status === 409 && (bad === "sms_off" || bad === "replies_off" || bad === "opted_out") && S.thread) S.thread.reply = { open: false, reason: bad };
          S.notice = SMS.util.refusal(res); drawThread(true); return;
        }
        S.notice = res.status === 0
          ? "We could not confirm it was sent. Press Try again: it will not be sent twice."
          : bad === "window_closed" || bad === "token_invalid" ? failTextOf(bad, channelOf(S.thread || { ref: ref })) : msgOf(res, "The reply could not be sent.");
        drawThread(true); connRecheck(bad); return;
      }
      S.key = null;
      var state = res.data && res.data.state;
      /* INBOX-FIX-9: an accepted reply answers the conversation at once: its row turns from the "!" to the check without a list read (the next list read confirms it). A refused or failed reply changes nothing. */
      if (state !== "failed") markAnswered(ref, text);
      /* The thread now holds the owner's message with its delivery state, sent or failed: read it again. */
      var code = res.data && typeof res.data.error_code === "string" ? res.data.error_code : "";
      if (isSms) {
        /* never "sent" at once: Sending until a thread read says Sent or Not sent; a 200 can be a failure, with the server's own words */
        if (state === "failed") { S.notice = typeof res.data.message === "string" && res.data.message ? res.data.message : "The text could not be sent."; S.drafts[ref] = text; }
        else { S.drafts[ref] = ""; S.notice = null; say("Text is being sent."); }
        drawThread(true); fetchThread(true); smsStatus(ref);
        return;
      }
      if (state === "sent") { S.drafts[ref] = ""; S.notice = null; say("Reply sent."); }
      else if (state === "sending") { S.notice = "Your reply is still being sent. Refresh in a moment to see it."; }
      else { S.notice = failTextOf(code, channelOf(S.thread || { ref: ref })); S.drafts[ref] = text; connRecheck(code); }
      drawThread(true);
      fetchThread(true);
    });
  }

  /* What the combined Inbox's Messenger reply box (js/store-inbox-reply.js) asks of this page. Every answer is taken for the conversation it was sent on. */
  var replyHooks = {
    base: base, icon: function (name) { return icon(ICON[name]); }, note: NOTE_WINDOW, coarse: coarse, say: say, clock: clock, photo: function () { return bubbleText({ attachments: ["image"] }); },
    failText: function (code) { return failTextOf(code, "messenger"); },
    current: function () { return S ? S.sel : null; },
    thread: function () { return S ? S.thread : null; },
    draft: function (ref) { return S && has(S.drafts, ref) ? S.drafts[ref] : ""; },
    setDraft: function (ref, v) { if (S) S.drafts[ref] = v; },
    redraw: function () { if (S && S.sel) drawThread(false, true); },
    pressed: function () { if (S && S.sel) drawThread(!coarse()); },
    answered: function (ref, text) { if (S) markAnswered(ref, text); },
    recheck: function (code) { if (S) connRecheck(code); },
    closed: function (ref) {
      if (!S) return;
      S.items.forEach(function (i) { if (i.ref === ref) i.status = "closed"; });
      if (S.thread && S.thread.ref === ref) { S.thread.status = "closed"; S.thread.reply = { open: false, reason: "closed" }; }
      drawList();
    },
    /* the conversation is read again without taking the box, its text or the focus away */
    reload: function (ref) {
      var st = S, seq = tload, n = ++asked;
      if (!st || st.sel !== ref) return;
      D.call("GET", base() + "conversations/" + encodeURIComponent(ref) + "/", null, true).then(function (res) {
        if (S !== st || seq !== tload || S.sel !== ref || !res.ok || overtaken(n)) return;
        landed = n;
        S.thread = res.data; S.tstate = "ready"; S.tfail = null; S.tsig = sigOf(res.data);
        drawThread(false, true);
      });
    }
  };

  /* ---------- draw ---------- */

  function draw() {
    stashSettings();
    var root = clear(byId("ib-root"));
    var wrap = h("div", "ib-wrap"); wrap.setAttribute("id", "ib-wrap");
    root.appendChild(wrap);
    drawBody();
  }
  function singlePane() {
    return !multi() && S.state === "failed" && lockedOut(S.fail); /* with a channel button the card stays as it is, so another channel can be chosen */
  }
  function lockedOut(f) { return !!f && (f.kind === "gone" || f.kind === "limited"); }
  function lockedBox(f) {
    if (f.kind === "limited") return stateBox(ICON.warn, "The inbox is not open for you", f.message, null, true);
    return stateBox(S.mode === "sms" ? ICON.sms : S.mode === "email" ? ICON.mail : ICON.chat, isMkt(S.mode) && S.mode !== "all" ? (S.mode === "email" ? "Email" : S.mode === "messenger" ? "Messenger" : "SMS") + " is not available yet" : "The inbox is not available yet", "It is not open for this site right now. Nothing is wrong with your account.");
  }
  /* After a list read: redraw only the list when the two panes are up, the whole body when the layout changes. */
  function redraw() { if (byId("ib-listbody") && !singlePane()) drawList(); else drawBody(); }
  function stateBox(iconPath, title, text, actions, err) {
    var box = h("div", "ib-state" + (err ? " ib-err" : "")); if (err) box.setAttribute("role", "alert");
    var tile = h("span", err ? "ib-tile ib-tile-err" : "icon-tile ib-tile"); tile.setAttribute("aria-hidden", "true"); tile.appendChild(icon(iconPath));
    add(box, tile, h("h2", "", title), h("p", "", text));
    if (actions && actions.length) { var a = h("div", "ib-actions"); actions.forEach(function (x) { a.appendChild(x); }); box.appendChild(a); }
    return box;
  }
  /* A conversation or the New text screen fills the right pane (on a phone the list gives way to it). */
  function paneOpen() { return !!(S && (S.sel || S.composing)); }
  function pane(label, cls) { var p = h("section", "ib-pane " + cls); p.setAttribute("aria-label", label); return p; }

  function drawBody() {
    var wrap = byId("ib-wrap"); if (!wrap || !S) return;
    stashSettings(); if (S.bulkTab) { S.bulkTab.stop(); S.bulkTab = null; } if (S.schedTab) { S.schedTab.stop(); S.schedTab = null; }
    clear(wrap);
    var f = S.fail;
    if (singlePane()) {
      var one = pane(pageName(S.mode), ""), pb = h("div", "ib-pane-head"); pb.appendChild(h("h2", "ib-h", "Conversations"));
      add(one, pb);
      one.appendChild(lockedBox(f));
      wrap.appendChild(one); return;
    }
    var thost = h("div", "ib-tabs-host" + (paneOpen() ? " is-hide-phone" : "")); thost.setAttribute("id", "ib-tabs-host"); /* the channel tabs: the top of the page, beside the top-bar icons */
    var host = h("div", "ib-tools-host" + (paneOpen() ? " is-hide-phone" : "")); host.setAttribute("id", "ib-tools-host");
    var split = h("div", "ib-split" + (cpOpen() ? "" : " ib-cp-off"));
    split.setAttribute("id", "ib-split");
    add(split, listPane(), threadPane(), contactPane());
    var bp = pane("Bulk SMS", "ib-bulkpane"); bp.setAttribute("id", "ib-bulkpane");
    var sp = pane("Schedule SMS", "ib-bulkpane ib-schedpane"); sp.setAttribute("id", "ib-schedpane");
    add(wrap, thost, host, split, bp, sp);
    var sn = settingsNode(); if (sn) wrap.appendChild(sn);
    syncPanels();
    syncTools();
    if (S.sel) { drawContact(); drawThread(); } else if (S.composing) { if (S.mode === "email" || (S.mode === "all" && S.composeKind === "email")) emailCompose(true); else smsCompose(true); }
    if (S.tab === "settings") startSettings(); else if (S.tab === "bulk" && S.site) mountBulk(); else if (S.tab === "schedule" && S.site) mountSchedule();
  }
  /* Only the panel of the chosen tab is visible: the list and thread (main), the Bulk SMS sends, or the settings card. */
  function syncPanels() {
    var main = !S || S.tab === "";
    [["ib-split", main], ["ib-tools-host", main], ["ib-bulkpane", !!S && S.tab === "bulk"], ["ib-schedpane", !!S && S.tab === "schedule"], ["ib-settings", !!S && S.tab === "settings"]].forEach(function (p) { var n = byId(p[0]); if (n) n.hidden = !p[1]; });
  }
  /* The Bulk SMS tab: the screen of inbox-bulk.js in the tab's own pane: the progress card while a batch is sending, the History table, and the Send Bulk SMS button
     that opens the composer inside the same pane (INBOX-FIX-7). */
  function mountBulk() {
    if (!S || !BULK || S.tab !== "bulk") return;
    var host = byId("ib-bulkpane"); if (!host || !S.site) return;
    if (S.bulkTab) { S.bulkTab.stop(); S.bulkTab = null; }
    S.bulkTab = BULK.screen(host, {
      D: D, h: h, add: add, clear: clear, btn: btn, busy: busy, icon: icon, combo: combo, newKey: newKey, site: S.site, say: say,
      gone: function () { if (S) S.bulk = false; try { history.replaceState(null, "", PAGE_PATHS.sms[""] + location.search); } catch (e) { /* the address stays */ } setTab(""); }
    });
  }
  /* The Schedule SMS tab (INBOX-FIX-9): the screen of inbox-schedule.js in its own pane: the scheduled list and the schedule form. It sits behind the same
     bulk switch as the Bulk SMS tab. */
  function mountSchedule() {
    if (!S || !SCHED || S.tab !== "schedule") return;
    var host = byId("ib-schedpane"); if (!host || !S.site) return;
    if (S.schedTab) { S.schedTab.stop(); S.schedTab = null; }
    S.schedTab = SCHED.screen(host, {
      D: D, h: h, add: add, clear: clear, btn: btn, busy: busy, icon: icon, combo: combo, newKey: newKey, site: S.site, say: say,
      gone: function () { if (S) S.bulk = false; try { history.replaceState(null, "", PAGE_PATHS.sms[""] + location.search); } catch (e) { /* the address stays */ } setTab(""); }
    });
  }
  /* The left column: the row of filter buttons (built by syncTools() once there is something to filter), then the list. */
  function listPane() {
    var p = pane("Conversations", "ib-listpane" + (paneOpen() ? " is-hide-phone" : "")); p.setAttribute("id", "ib-listpane");
    p.appendChild(h("h2", "sr-only", "Conversations"));
    var head = h("div", "ib-lhead"); head.setAttribute("id", "ib-lhead"); p.appendChild(head);
    if (multi()) { var line = h("p", "cb-only"); line.setAttribute("id", "cb-only"); line.hidden = true; p.appendChild(line); }
    var body = h("div", "ib-listbody"); body.setAttribute("id", "ib-listbody"); p.appendChild(body);
    fillList(body);
    return p;
  }
  function fillList(body) {
    clear(body);
    body.classList.toggle("ib-picking", !!S.pick && pickAllowed()); /* SMS-BULK-CLOSE: room under the list for the bar on a phone */
    syncTools();
    if (S.state === "loading") { body.appendChild(h("p", "pm-meta ib-loading", "Loading your conversations…")); return; }
    paintLine();
    if (S.state === "empty" && S.mode === "all") {
      if (S.conn) body.appendChild(banner("", S.conn.text, connLink()));
      body.appendChild(stateBox(ICON.chat, "No messages yet", "When a customer messages your store, the conversation will show up here. Press Refresh to check again.")); return;
    }
    if (S.state === "empty" && S.mode === "email") { body.appendChild(stateBox(ICON.mail, "No emails yet", "When a customer emails your store, the conversation will show up here. Press Refresh to check again.")); return; }
    if (S.state === "empty" && S.mode === "messenger" && S.conn) { var link = connLink(); body.appendChild(stateBox(ICON.chat, "Facebook Messenger", S.conn.text, link ? [link] : null)); return; }
    if (S.state === "empty" && S.mode === "messenger") { body.appendChild(stateBox(ICON.chat, "No messages yet", "When a customer messages your Facebook Page, the conversation will show up here. Press Refresh to check again.")); return; }
    if (S.state === "empty" && S.mode === "sms") { body.appendChild(stateBox(ICON.sms, "No messages yet", "When a customer replies to your text, the conversation will show up here. Press Refresh to check again.")); return; }
    if (S.state === "empty") { body.appendChild(stateBox(ICON.chat, "No messages yet", "When a customer messages your Facebook Page, writes in your website chat or sends your contact form, the conversation will show up here. Press Refresh to check again.")); return; }
    if (S.state === "failed" && lockedOut(S.fail)) { body.appendChild(lockedBox(S.fail)); return; } /* a channel of the combined list that closed */
    if (S.state === "failed") {
      body.appendChild(stateBox(ICON.warn, "We couldn't load your conversations",
        (S.fail && S.fail.kind === "busy" && S.fail.message) || "Your messages are safe. The inbox did not answer just now. Wait a moment, then press Refresh.",
        [btn("Try again", "primary", function (b) { busy(b, true); load(false); }, ICON.refresh)], true));
      return;
    }
    var banners = bannerBox(); if (banners) body.appendChild(banners);
    var shown = filterItems(S.items, S.filter), canMore = !!nextSource(S.pool, S.more);
    if (!shown.length) {
      if (S.pick) { S.pick = null; pickPaint(); } /* nothing left to select */
      var none = h("p", "ib-empty-filter", S.q ? "No conversations match \u201C" + S.q + "\u201D." : COMB && S.unread === "1" && !S.answered && S.status !== "closed" ? "No unread conversations." : S.status === "closed" || S.unread || S.answered ? "No conversations match." : S.filter === "fbcomment" ? "No comments yet." : "No conversations in this channel yet."); none.setAttribute("role", "status");
      body.appendChild(none);
      if (canMore) { var moreEmpty = btn("Show more conversations", "ghost", loadMore); moreEmpty.classList.add("ib-more"); body.appendChild(moreEmpty); }
      return;
    }
    var picking = !!S.pick && pickAllowed();
    if (picking) { pickPrune(); body.appendChild(pickHead()); }
    var ul = h("ul", "ib-list"); ul.setAttribute("id", "ib-list");
    /* The list's scroll is remembered as it moves (a hidden phone list reads 0, so it is not trusted then); drawList() gives it back. */
    ul.addEventListener("scroll", function () { if (ul.clientHeight === 0) return; if (S) S.listTop = ul.scrollTop || 0; });
    var now = new Date();
    shown.forEach(function (it) {
      var li = h("li", ""), sel = !picking && S.sel === it.ref, unread = it.unread === true;
      var can = picking && pickable(it), on = can && !!S.pick.refs[it.ref];
      /* select mode (SMS-BULK-CLOSE): the row is a label around a real checkbox, so a click anywhere on it toggles it and nothing opens the thread */
      var b = h(picking ? "label" : "button", "ib-item" + (sel ? " is-sel" : "") + (unread ? " ib-unread" : "") + (picking ? " ib-pickitem" + (on ? " is-picked" : "") + (can ? "" : " is-nopick") : ""));
      if (!picking) b.setAttribute("type", "button");
      if (sel) b.setAttribute("aria-current", "true");
      /* a Facebook comment is one row like the others; its post line and chips come from inbox-comments.js */
      var cmRow = isComment(it) && window.NOInboxComments ? window.NOInboxComments.row(it) : null;
      var rowName = cmRow ? cmRow.name : nameOf(it.display_name);
      var av = cmRow ? avatarNode(rowName, it.avatar_url) : avatarNode(it.display_name, it.avatar_url);
      /* Meta style: the round avatar with a small channel badge at its bottom-right; the channel's name stays for screen readers and the tooltip */
      var avw = h("span", "ib-avw"); avw.appendChild(av); var cdot = channelDot(channelOf(it)); if (cdot) avw.appendChild(cdot);
      var text = h("span", "ib-it"), top = h("span", "ib-top"), nm = h("span", "ib-name");
      nm.appendChild(document.createTextNode(rowName));
      var side = h("span", "ib-side"), rs = h("span", "ib-rs " + (unread ? "ib-rs-u" : "ib-rs-r")); /* the time, and under it the read state: a blue dot when unread */
      rs.setAttribute("role", "img"); rs.setAttribute("aria-label", unread ? "Unread" : "Read"); rs.setAttribute("title", unread ? "Unread" : "Read");
      rs.appendChild(icon(unread ? ICON.mail : ICON.mailOpen));
      add(side, h("span", "ib-time", listTime(cmRow ? it.created_at : it.updated_at, now)), rs);
      top.appendChild(nm);
      /* the answered state icon, right after the name, on every channel: a comment has its own state, a conversation its item.answered (none when the API does not send it) */
      var stIcon = cmRow ? cmRow.status : window.NOInboxComments ? window.NOInboxComments.statusIcon(it) : null;
      if (stIcon) { top.classList.add("ib-top-cm"); nm.classList.add("ib-name-cm"); top.appendChild(stIcon); }
      var badges = h("span", "ib-badges"), extra = false;
      if (cmRow) cmRow.chips.forEach(function (c) { badges.appendChild(c); extra = true; });
      if (it.status === "closed") { badges.appendChild(h("span", "chip chip-neutral ib-mini", "Closed")); extra = true; }
      add(text, top, h("span", "ib-snip", cmRow ? it.text || "" : it.snippet || ""), cmRow ? cmRow.line : null, extra ? badges : null);
      if (picking) {
        var cb = document.createElement("input"); cb.type = "checkbox"; cb.className = "ib-pickbox"; cb.checked = on; cb.disabled = !can;
        cb.setAttribute("data-ref", it.ref); cb.setAttribute("aria-label", can ? "Select " + rowName : rowName + " is closed and cannot be selected");
        cb.addEventListener("change", function () { pickToggle(it.ref, cb); });
        add(b, cb, avw, text, side);
      } else {
        add(b, avw, text, side);
        b.setAttribute("data-ref", it.ref);
        b.addEventListener("click", function () { openThread(it.ref, rowName); });
      }
      li.appendChild(b); ul.appendChild(li);
    });
    body.appendChild(ul);
    if (canMore) { var more = btn("Show more conversations", "ghost", loadMore); more.classList.add("ib-more"); body.appendChild(more); }
    if (picking) { body.appendChild(pickBar()); pickSync(); }
  }
  /* A neutral outlined pill with an icon and words, so the channel never depends on colour (P2). */
  function channelBadge(channel) {
    var c = CHANNEL[channel]; if (!c) return null;
    var b = h("span", "ib-ch");
    b.appendChild(icon(chIcon(channel, ICON[c.icon])));
    b.appendChild(document.createTextNode(c.label));
    if (c.full) { b.setAttribute("aria-label", c.full); b.setAttribute("title", c.full); } /* the short label is shown; the full name stays for screen readers and the tooltip */
    return b;
  }
  /* The small round channel badge on a row's avatar: an icon only (the words are for screen readers and the tooltip). */
  function channelDot(channel) {
    var c = CHANNEL[channel]; if (!c) return null;
    var d = h("span", "ib-cdot ib-cdot-" + channel); d.setAttribute("title", c.full || c.label);
    d.appendChild(icon(chIcon(channel, ICON[c.icon]))); d.appendChild(h("span", "sr-only", c.label));
    return d;
  }
  /* The toolbar above the card (Meta Business Inbox layout, ClickUp z8uq9mj6ch): the channel TABS at the left, New SMS and Bulk SMS at the
     right. The five icon buttons (search, answered, read, open/closed, Refresh; Coach Ed 2026-11-24) are the head of the list column (#ib-lhead). Both are built by syncTools()
     only when the mode changes (full: something to filter; lite: Refresh alone in the list head, plus the SMS buttons), so the cursor stays in the search box
     while the rows change. The toolbar goes while a conversation is open on a phone. */
  function syncTools() {
    var host = byId("ib-tools-host"); if (!host || !S) return;
    var mode = S.state === "ready" || (S.switching && S.state === "loading") ? "full" : S.state === "empty" || (S.state === "failed" && multi()) ? "lite" : "none"; /* lite keeps the channel button: a failed channel must still be left */
    var key = (COMB ? S.mode + "|" : "") + mode + "|" + S.tab + "|" + (S.bulk ? "b" : "") + "|" + (SMS && SMS.util.available(S.chat) ? "s" : "") + (S.mode === "email" && emailAvail(S.emailSt) ? "e" : "");
    if (host.getAttribute("data-mode") === mode && host.getAttribute("data-key") === key) return;
    clear(host); host.setAttribute("data-mode", mode); host.setAttribute("data-key", key); purgeTips();
    /* SMS Marketing on a phone: the right pane is hidden until something is chosen, so Send New SMS also sits at the top of the list (it hides from 900 px up). */
    if (isMkt(S.mode) && S.tab === "") { var nb = newTextButton("ib-newtext-phone"); if (nb) { nb.classList.add("ib-nt-phone"); host.appendChild(nb); } }
    /* The page's top line: the tabs at the left and, on the SMS Marketing page, New SMS and Bulk SMS at the right of the same row, beside the
       search, theme and bell buttons. The Inbox page's tabs wait for the list to be there (nothing to choose while it loads). */
    var th = byId("ib-tabs-host");
    if (th) {
      clear(th);
      if (!isMkt(S.mode) && (S.state !== "loading" || S.tab !== "")) { /* in SMS Marketing the page's own tabs (store-sms.js) are above this screen */
        var row = h("div", "ib-toprow"); row.appendChild(tabBar());
        th.appendChild(row);
      }
    }
    var lh = byId("ib-lhead");
    if (lh) {
      var held = document.activeElement && document.activeElement.id === "ib-b-channel";
      clear(lh); if (mode === "full") add(lh, filterBar()); else if (mode === "lite") add(lh, liteBar());
      var cb = held ? byId("ib-b-channel") : null; if (cb && cb.focus) { try { cb.focus({ preventScroll: true }); } catch (e) { cb.focus(); } } /* a press keeps the focus on the button */
    }
  }
  /* The page's tabs. Inbox page: one tab per channel (tabsFor, the same filter value the Channel dropdown set), then Settings. SMS Marketing page:
     Inbox | Bulk SMS | Settings (Bulk SMS only while the bulk probe says it is there). */
  function tabKey(mode, k) { return mode === "sms" && k === "" ? "inbox" : k; }
  function visibleTabs() {
    return pageTabs(S.mode).filter(function (t) {
      if (t[0] === "schedule" && !SCHED) return false;
      return (t[0] !== "bulk" && t[0] !== "schedule") || (!!BULK && (S.bulk ? S.bulk.available === true : S.tab === t[0] && S.bulk === undefined));
    });
  }
  function tabOn(k) { return S.mode === "sms" ? k === (S.tab === "" ? "inbox" : S.tab) : S.tab === "settings" ? k === "settings" : k === S.filter; }
  function tabBar() {
    var bar = h("div", "set-tabs ib-tabs"); bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", S.mode === "sms" ? "SMS Marketing" : "Channel");
    var tabs = [];
    visibleTabs().forEach(function (t) {
      var k = tabKey(S.mode, t[0]);
      var b = h("button", "ib-tab", t[1]); b.setAttribute("type", "button"); b.setAttribute("role", "tab"); b.setAttribute("data-ch", k); b.setAttribute("id", "ib-tab-" + k);
      b.addEventListener("click", function () {
        if (!S) return;
        if (S.mode === "sms") { goTab(t[0]); return; }
        if (k === "settings") { goTab("settings"); return; }
        if (S.tab !== "") goTab("");
        setChannel(k);
      });
      b.addEventListener("keydown", function (e) {
        var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, i = tabs.indexOf(b);
        if (e.key === "Home") { d = -i; } else if (e.key === "End") { d = tabs.length - 1 - i; }
        if (!d) return;
        e.preventDefault();
        var to = tabs[(i + d + tabs.length) % tabs.length]; if (to) to.focus();
      });
      tabs.push(b); bar.appendChild(b);
    });
    paintTabs(tabs);
    return bar;
  }
  function paintTabs(tabs) {
    var any = tabs.some(function (b) { return tabOn(b.getAttribute("data-ch")); });
    tabs.forEach(function (b, i) {
      var on = tabOn(b.getAttribute("data-ch"));
      b.classList.toggle("is-on", on); b.setAttribute("aria-selected", on ? "true" : "false"); b.setAttribute("tabindex", on || (!any && i === 0) ? "0" : "-1");
    });
  }
  function syncTabs() {
    if (!S) return;
    paintTabs(visibleTabs().map(function (t) { return byId("ib-tab-" + tabKey(S.mode, t[0])); }).filter(Boolean));
  }
  /* A tab was chosen: the filter changes at once when the same sources serve it; FB Comments reads only comments, the other channels only
     conversations, All both, so a change between those asks the APIs again (applyQuery puts the tab back when that read fails). */
  function setChannel(v) {
    if (!S || v === S.filter) return;
    var a = sourcesFor(S.filter, S.status, MODE), b = sourcesFor(v, S.status, MODE), live = !NB.cmOff && !!window.NOInboxComments; /* no comments to read: nothing to ask again */
    if (a.conv === b.conv && (a.cm === b.cm || !live)) { S.filter = v; S.listTop = 0; fillList(byId("ib-listbody")); syncTabs(); return; }
    applyQuery({ q: S.q, status: S.status, unread: S.unread, answered: S.answered, filter: v }, null, "");
  }
  /* The house tooltip for an icon button: dark, fixed under the button (so no scroll box clips it), opens on hover at once (no delay), at once
     on focus, and on tap (a touch tap toggles it from what it was before the tap, like the other Inbox tooltips). Its words are the button's
     aria-label, read when it opens and again by ibTipRefresh(). One tooltip is open at a time (window.NOInboxTip). */
  var TIP = window.NOInboxTip = window.NOInboxTip || { close: null };
  /* Removes the tips of buttons that were replaced (the toolbar is rebuilt), so none leak onto the body. */
  function purgeTips(id) {
    var b = APP(); if (!b || !b.children) return;
    Array.prototype.slice.call(b.children).forEach(function (n) { if (n.classList && n.classList.contains("ib-ftip") && (id ? n.id === id : String(n.id).indexOf("cb-h-") !== 0)) { if (TIP.close) { var c = TIP.close; TIP.close = null; c(); } b.removeChild(n); } });
  }
  /* opts (the combined Inbox's header icons, ClickUp z8uq9n1kk7): quiet() keeps the tip shut while their menu or a popup is open, and the clamp leaves out a classic scrollbar. */
  function attachTip(btnEl, host, opts) {
    var tip = h("span", "cm-tip cm-tip-b ib-ftip"), id = (btnEl.getAttribute("id") || "ib-t") + "-tip", timer = null, touchTap = false, wasOpen = false, held = false, heldT = null;
    tip.setAttribute("id", id); tip.setAttribute("role", "tooltip"); btnEl.setAttribute("aria-describedby", id);
    /* The tip lives on the body, never inside the filter row: that row has a transform (so position: fixed would resolve against it) and clips its overflow. */
    purgeTips(id); (APP() || host).appendChild(tip);
    function refresh() { tip.textContent = btnEl.getAttribute("aria-label") || ""; }
    function place() {
      if (!btnEl.getBoundingClientRect) return;
      /* Centred on the button, above it with the arrow pointing down; below it with the arrow pointing up when there is no room above. A clamp to
         the viewport moves the bubble, never the arrow: the arrow (--ax) stays over the button's centre. */
      var r = btnEl.getBoundingClientRect(), w = tip.offsetWidth || 160, hg = tip.offsetHeight || 34, vw = (opts && document.documentElement && document.documentElement.clientWidth) || window.innerWidth || 375;
      var cx = r.left + (r.width || 0) / 2, left = Math.round(Math.max(8, Math.min(cx - w / 2, vw - w - 8))), above = r.top - hg - 10 >= 8;
      tip.style.top = Math.round(above ? r.top - hg - 10 : r.bottom + 10) + "px"; tip.style.left = left + "px";
      tip.classList.toggle("is-above", above); tip.classList.toggle("is-below", !above);
      var ax = Math.round(Math.max(14, Math.min(cx - left, w - 14)));
      if (tip.style.setProperty) tip.style.setProperty("--ax", ax + "px"); else tip.style["--ax"] = ax + "px";
    }
    function shut() {
      if (timer) { clearTimeout(timer); timer = null; }
      tip.classList.remove("is-open"); if (TIP.close === shut) TIP.close = null;
      if (document.removeEventListener) { document.removeEventListener("click", outside); document.removeEventListener("scroll", onScroll, true); }
    }
    /* A toggle repaints its icon inside its own click, so the click target is already out of the page when the click reaches the document: that
       is not an outside click. The list reload and its scroll reset (held by ibTipHold) are not a user scroll either. */
    function outside(e) { var t = e && e.target; if (t && (t === btnEl || (btnEl.contains && btnEl.contains(t)))) return; if (t && document.contains && !document.contains(t)) return; shut(); }
    function onScroll(e) { var t = e && e.target; if (held || (t && t.id === "ib-listbody")) return; shut(); } /* the list reload resets the list scroll: not a user scroll, the tip stays */
    function open() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (opts && opts.quiet && opts.quiet()) return;
      if (TIP.close && TIP.close !== shut) TIP.close();
      refresh(); tip.classList.add("is-open"); TIP.close = shut; place();
      if (document.addEventListener) { document.addEventListener("click", outside); document.addEventListener("scroll", onScroll, true); }
    }
    btnEl.ibTipHold = function (on) { if (heldT) { clearTimeout(heldT); heldT = null; } if (on) held = true; else heldT = setTimeout(function () { held = false; heldT = null; }, 250); };
    btnEl.addEventListener("pointerdown", function (e) { touchTap = !!e && (e.pointerType === "touch" || e.pointerType === "pen"); wasOpen = tip.classList.contains("is-open"); });
    btnEl.addEventListener("mouseenter", function () { if (touchTap || tip.classList.contains("is-open")) return; open(); });
    btnEl.addEventListener("mouseleave", function () { if (timer) { clearTimeout(timer); timer = null; } if (!document.activeElement || document.activeElement !== btnEl) shut(); });
    btnEl.addEventListener("focus", open);
    btnEl.addEventListener("blur", shut);
    btnEl.addEventListener("keydown", function (e) { if (e.key === "Escape") shut(); });
    btnEl.addEventListener("click", function () { if (touchTap) { if (wasOpen) shut(); else open(); touchTap = false; } else if (tip.classList.contains("is-open")) refresh(); else open(); });
    btnEl.ibTipShut = shut;
    btnEl.ibTipRefresh = function () { if (tip.classList.contains("is-open")) { refresh(); place(); } };
  }
  /* The cycle buttons: Answered, Read, Open/Closed. Pressing one shows its next state at once; applyQuery puts it back when the read fails. */
  function cycleButton(c) {
    var b = h("button", "ib-fbtn"); b.setAttribute("type", "button"); b.setAttribute("id", c.id); b.setAttribute("data-dim", c.dim);
    b.addEventListener("click", function () {
      if (!S) return;
      var next = filterNext(S, c.dim);
      paintCycle(b, c, next[c.dim]);
      if (b.ibTipHold) b.ibTipHold(true);
      applyQuery(next, null, "");
    });
    paintCycle(b, c, S[c.dim] || "");
    return b;
  }
  function paintCycle(b, c, v) {
    var r = cycleLook(c.dim, v);
    clear(b); b.appendChild(icon(ICON[r.icon]));
    b.setAttribute("aria-label", r.text); b.removeAttribute("title"); b.setAttribute("data-v", v || "");
    var on = (v || "") !== cycleDefault(c.dim); /* lit only while the filter is off its default (Open is the default) */
    b.setAttribute("aria-pressed", on ? "true" : "false"); b.classList.toggle("is-on", on); if (b.ibTipRefresh) b.ibTipRefresh();
  }
  function paintSearchBtn(b) {
    var t = S && S.qText ? S.qText.trim() : "", words = t ? "Search: " + t : "Search";
    b.setAttribute("aria-label", words); b.removeAttribute("title"); b.setAttribute("aria-pressed", t ? "true" : "false"); b.classList.toggle("is-on", !!t); if (b.ibTipRefresh) b.ibTipRefresh();
  }
  /* Shows the cycle buttons for q (a query), or the real S when q is left out; the Search button follows the text typed. */
  function syncFilters(q) {
    if (!S) return; q = q || S;
    CYCLES.forEach(function (c) { var b = byId(c.id); if (b) paintCycle(b, c, q[c.dim] || ""); });
    var sb = byId("ib-b-search"); if (sb) paintSearchBtn(sb);
  }
  /* "Send New SMS" (SMS Marketing page, Coach Ed 2026-11-24): the call to action of the empty right pane, and on a phone also at the top of the list (the right pane is
     hidden there until something is chosen). Only while the API says the Text (SMS) feature is there. The top-right New SMS and Bulk SMS buttons are gone. */
  function canSms() { return !!SMS && !!S && SMS.util.available(S.chat) && (!COMB || COMB.channels.indexOf("sms") >= 0); }
  function canEmail() { return !!EMAIL && !!S && emailAvail(S.emailSt) && (!COMB || COMB.channels.indexOf("email") >= 0); }
  /* All: "New message" with SMS and Email, or the one of them that is open. Messenger starts no conversation. */
  function newMessageButton(id) {
    var wrap = h("span", "ib-combo cb-menu"), b = h("button", "no-btn no-btn-primary ib-nt", "New message"), panel = null;
    b.setAttribute("type", "button"); b.setAttribute("id", id); b.setAttribute("aria-haspopup", "menu"); b.setAttribute("aria-expanded", "false");
    b.appendChild(icon("M6 9l6 6 6-6")); wrap.appendChild(b);
    function outside(e) { if (e && e.target && wrap.contains && wrap.contains(e.target)) return; shut(); }
    function shut(back) {
      if (!panel) return;
      wrap.removeChild(panel); panel = null; wrap.classList.remove("is-open"); b.setAttribute("aria-expanded", "false");
      if (document.removeEventListener) document.removeEventListener("click", outside);
      if (back && b.focus) b.focus();
    }
    b.addEventListener("click", function () {
      if (panel) { shut(); return; }
      panel = h("div", "ib-combo-panel"); panel.setAttribute("role", "menu"); panel.setAttribute("id", id + "-menu");
      var items = [["SMS", ICON.sms, smsCompose], ["Email", COMB_ICON.email, emailCompose]].map(function (r) {
        var o = h("button", "ib-combo-opt"); o.setAttribute("type", "button"); o.setAttribute("role", "menuitem");
        o.appendChild(icon(r[1])); o.appendChild(document.createTextNode(r[0]));
        o.addEventListener("click", function () { shut(); if (S) r[2](false); });
        panel.appendChild(o); return o;
      });
      wrap.appendChild(panel); wrap.classList.add("is-open"); b.setAttribute("aria-expanded", "true");
      if (document.addEventListener) document.addEventListener("click", outside);
      items[0].focus();
    });
    wrap.addEventListener("keydown", function (e) {
      if (!panel) return;
      if (e.key === "Escape") { e.preventDefault(); shut(true); return; }
      if (e.key === "Tab") { shut(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      var items = Array.prototype.slice.call(panel.children), i = items.indexOf(document.activeElement), n = items.length;
      items[(i + (e.key === "ArrowDown" ? 1 : n - 1) + n) % n].focus();
    });
    return wrap;
  }
  function newTextButton(id) {
    if (S && S.mode === "all" && canSms() && canEmail()) return newMessageButton(id || "ib-newtext-btn");
    if (S && (S.mode === "email" || (S.mode === "all" && canEmail()))) {
      if (!EMAIL || !emailAvail(S.emailSt)) return null;
      var e = h("button", "no-btn no-btn-primary ib-nt"); e.setAttribute("type", "button"); e.setAttribute("id", id || "ib-newtext-btn");
      e.appendChild(icon(chIcon("email", ICON.mail))); e.appendChild(document.createTextNode("New email"));
      e.addEventListener("click", function () { if (!S) return; if (S.tab !== "") goTab(""); if (S) emailCompose(false); });
      return e;
    }
    if (!SMS || !S || (S.mode !== "sms" && S.mode !== "all") || !SMS.util.available(S.chat) || (S.mode === "all" && !canSms())) return null;
    var b = h("button", "no-btn no-btn-primary ib-nt"); b.setAttribute("type", "button"); b.setAttribute("id", id || "ib-newtext-btn");
    b.appendChild(icon(ICON.sms)); b.appendChild(document.createTextNode("Send New SMS"));
    b.addEventListener("click", function () { if (!S) return; if (S.tab !== "") goTab(""); if (S) smsCompose(false); });
    return b;
  }
  /* What the right pane shows when nothing is chosen: the SMS page invites a new text, the Inbox says to choose a conversation. */
  function emptyBox() {
    if (S && S.mode === "all") {
      var nb = newTextButton("ib-newtext-btn");
      var start = !S.items.length && S.state === "empty" && canSms() && canEmail();
      var all = start ? stateBox(ICON.chat, "Start a conversation", "Send a new SMS or email.", [nb])
        : stateBox(ICON.chat, "Choose a conversation", "Pick a customer on the left to read the messages and reply.", nb ? [nb] : null);
      all.setAttribute("data-empty", allEmpty());
      return all;
    }
    if (S && S.mode === "email") {
      var eb = newTextButton("ib-newtext-btn");
      var ebox = stateBox(ICON.mail, "Email your members", "Pick a conversation on the left to read and reply.", eb ? [eb] : null);
      ebox.setAttribute("data-empty", eb ? "email-cta" : "email");
      return ebox;
    }
    if (S && S.mode === "sms") {
      var b = newTextButton("ib-newtext-btn");
      var box = stateBox(ICON.sms, "Text your members", "Pick a conversation on the left to read and reply.", b ? [b] : null);
      box.setAttribute("data-empty", b ? "sms-cta" : "sms");
      return box;
    }
    var one = stateBox(ICON.chat, "Choose a conversation", "Pick a customer on the left to read the messages and reply.");
    one.setAttribute("data-empty", "inbox");
    return one;
  }
  function allEmpty() { return "all-" + (canSms() ? "s" : "") + (canEmail() ? "e" : "") + (!S.items.length && S.state === "empty" ? "0" : ""); }
  /* The empty right pane is drawn before the channels answer; once they say whether texts are there, the call to action is added (or taken away). */
  function syncEmptyPane() {
    var t = byId("ib-threadpane");
    if (!t || !S || S.tab !== "" || paneOpen() || !t.firstChild || !t.firstChild.getAttribute) return;
    var have = t.firstChild.getAttribute("data-empty");
    if (!have) return;
    var want = S.mode === "all" ? allEmpty() : S.mode === "email" ? (EMAIL && emailAvail(S.emailSt) ? "email-cta" : "email") : S.mode !== "sms" ? "inbox" : SMS && SMS.util.available(S.chat) ? "sms-cta" : "sms";
    if (have !== want) resetPane();
  }
  /* The New text screen (inbox-sms.js) in the right pane; closeCompose() puts the pane back. */
  function closeCompose() { if (S && S.composing) { if (S.composing.stop) S.composing.stop(); S.composing = null; } }
  function smsCompose(again) {
    if (!S || !SMS || !SMS.util.available(S.chat)) return;
    var host = byId("ib-threadpane"); if (!host) return;
    if (again && S.composing && S.composing.stop) S.composing.stop();
    if (!again) { closeCompose(); if (S.sel) { S.sel = null; S.thread = null; S.tstate = ""; tload++; if (window.NOInboxComments) window.NOInboxComments.deselect(); } }
    S.composing = true; S.composeKind = "sms";
    var handle = SMS.compose(host, {
      D: D, h: h, add: add, clear: clear, btn: btn, busy: busy, icon: icon, combo: combo, newKey: newKey, site: S.site, say: say, home: pageName(S.mode),
      back: function () { closeCompose(); resetPane(); drawList(); },
      gone: function () { closeCompose(); if (S && S.chat) { S.chat.sms_available = false; S.chat.sms_enabled = false; } resetPane(); load(true); },
      done: function (ref, name) { closeCompose(); resetPane(); if (ref) { openThread(ref, name); load(true); } else drawList(); }
    });
    S.composing = handle;
    drawList();
  }
  /* The New email screen (store-email-compose.js) in the right pane, as the New text screen is; closeCompose() puts the pane back. */
  function emailCompose(again) {
    if (!S || !EMAIL || !emailAvail(S.emailSt)) return;
    var host = byId("ib-threadpane"); if (!host) return;
    if (again && S.composing && S.composing.stop) S.composing.stop();
    if (!again) { closeCompose(); if (S.sel) { S.sel = null; S.thread = null; S.tstate = ""; tload++; if (window.NOInboxComments) window.NOInboxComments.deselect(); } }
    S.composing = true; S.composeKind = "email";
    var handle = EMAIL.compose(host, {
      D: D, h: h, add: add, clear: clear, btn: btn, busy: busy, icon: icon, combo: combo, newKey: newKey, site: S.site, say: say, home: pageName(S.mode),
      back: function () { closeCompose(); resetPane(); drawList(); },
      gone: function () { closeCompose(); if (S) S.emailSt = undefined; resetPane(); load(true); },
      done: function (ref, name) { closeCompose(); resetPane(); if (ref) { openThread(ref, name); load(true); } else drawList(); }
    });
    S.composing = handle;
    drawList();
  }
  function resetPane() {
    var t = byId("ib-threadpane");
    if (!t) return;
    clear(t); t.setAttribute("aria-label", "Conversation");
    t.appendChild(emptyBox());
  }
  /* Refresh: the fifth square icon button of the filter row (same handler as the old toolbar button). */
  function refreshButton() {
    var b = h("button", "ib-fbtn"); b.setAttribute("type", "button"); b.setAttribute("id", "ib-refresh-btn");
    b.setAttribute("aria-label", "Refresh"); b.appendChild(icon(ICON.refresh));
    b.addEventListener("click", function () { if (S) refreshAll(b); });
    return b;
  }
  /* The list head while there is nothing to filter: Refresh alone, right-aligned (the empty text says "Press Refresh"). */
  function liteBar() {
    var wrap = h("div", "ib-fbar"), row = h("div", "ib-frow");
    row.setAttribute("role", "group"); row.setAttribute("aria-label", "Refresh");
    if (multi()) { var mb = channelButton(); row.appendChild(mb); attachTip(mb, row); } /* an empty channel must still be left */
    var lb = refreshButton(); row.appendChild(lb); attachTip(lb, row); wrap.appendChild(row);
    return wrap;
  }
  /* The head of the list column (Coach Ed 2026-11-24): ONE row of five square icon buttons: Search, Answered, Read, Open/Closed, Refresh. Pressing Search
     hides the row and shows the search box at the full width, focused, with a close button at its end; Esc or that button closes it again
     (and empties it, as emptying the box always did). INBOX-UI U5 behaviour kept: 300 ms after the last key, fewer than 2 characters is the
     normal list, the Channel tab only narrows the rows shown. The light-blue focus border (inbox.css). */
  function filterBar() {
    var st = S, wrap = h("div", "ib-fbar"), row = h("div", "ib-frow"), open = !!st.sOpen;
    row.setAttribute("role", "group"); row.setAttribute("aria-label", "Filters"); row.setAttribute("id", "ib-frow");
    var sb = h("button", "ib-fbtn"); sb.setAttribute("type", "button"); sb.setAttribute("id", "ib-b-search"); sb.setAttribute("aria-expanded", "false"); sb.appendChild(icon(ICON.search));
    paintSearchBtn(sb); row.appendChild(sb); attachTip(sb, row);
    if (multi()) { var mb = channelButton(); row.appendChild(mb); attachTip(mb, row); }
    CYCLES.forEach(function (c) { var b = cycleButton(c); row.appendChild(b); attachTip(b, row); });
    if (!multi() && pickAllowed()) { row.classList.add("ib-has-select"); var kb = selectButton(); row.appendChild(kb); attachTip(kb, row); } /* SMS-BULK-CLOSE */
    var rb = refreshButton(); row.appendChild(rb); attachTip(rb, row);
    var field = h("div", "ib-search"), lab = h("label", "pm-label sr-only", "Search"); lab.setAttribute("for", "ib-q");
    var box = h("div", "ib-sbox ib-qs"), mag = icon(ICON.search, "ib-si"); /* the Products search box: the magnifier inside */
    var inp = D.el("input", { "class": "ib-sin", id: "ib-q", type: "search", maxlength: "80", autocomplete: "off", spellcheck: "false", placeholder: "Name, email or message" });
    inp.value = st.qText;
    var x = h("button", "ib-sclear"); x.setAttribute("type", "button"); x.setAttribute("id", "ib-sclose"); x.setAttribute("aria-label", "Close search"); x.setAttribute("title", "Close search"); x.appendChild(icon(ICON.x));
    var tm = null;
    function reduced() { try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; } }
    /* The CSS does the motion (.is-search on the bar). The part that is leaving gets inert at once and `hidden` after the transition (260 ms, or at once
       with reduced motion), so nobody tabs into a hidden button or the closed box. */
    function show(on, still) {
      st.sOpen = on; if (sb.ibTipShut) sb.ibTipShut(); sb.setAttribute("aria-expanded", on ? "true" : "false");
      if (tm !== null) { clearTimeout(tm); tm = null; }
      var fast = still || reduced(), gone = on ? row : field, back = on ? field : row;
      back.hidden = false; back.removeAttribute("inert"); gone.setAttribute("inert", "");
      if (!fast) { try { void wrap.offsetWidth; } catch (e) { /* no layout */ } }
      wrap.classList.toggle("is-search", on);
      if (fast) gone.hidden = true; else tm = setTimeout(function () { tm = null; gone.hidden = true; }, 260);
    }
    function later() { if (st.qTimer !== null) clearTimeout(st.qTimer); st.qTimer = setTimeout(function () { st.qTimer = null; if (S === st) searchNow(); }, 300); }
    function close() {
      show(false);
      if (st.qText) { st.qText = ""; inp.value = ""; }
      if (S === st) { searchNow(); paintSearchBtn(sb); }
      try { sb.focus(); } catch (e) { /* gone */ }
    }
    sb.addEventListener("click", function () { show(true); try { inp.focus(); } catch (e) { /* gone */ } });
    inp.addEventListener("input", function () { st.qText = inp.value; later(); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); searchNow(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    });
    x.addEventListener("click", close);
    add(box, mag, inp, x); add(field, lab, box); add(wrap, row, field);
    show(open, true);
    return wrap;
  }
  function searchNow() {
    if (!S) return;
    if (S.qTimer !== null) { clearTimeout(S.qTimer); S.qTimer = null; }
    var v = S.qText.trim(), q = v.length >= 2 ? v.slice(0, 80) : "";
    if (q === S.q) return;
    applyQuery({ q: q, status: S.status, unread: S.unread, answered: S.answered, filter: S.filter }, null, "");
  }
  /* A new search text, status, Read/Unread, Answered or Channel (tab): one read of the first page of the sources it needs; S changes only when the read worked
     (else `box`, the dropdown, goes back to `revert`). The search goes to both APIs, Read/Unread maps to the comments' unread=1/0, and
     Closed reads no comments (they have no closed state). */
  function applyQuery(next, box, revert) {
    var mine = ++token, st = S;
    readFirst(sourcesFor(next.filter, next.status, MODE), next).then(function (r) {
      if (mine !== token || S !== st || r.unauth) return;
      if (!r.ok) {
        D.toast("That did not work", msgOf(r.fail, "We could not search. Please try again."), "error");
        if (box) { box.value = revert || "all"; if (box.ibSync) box.ibSync(); }
        syncFilters(); syncTabs();
        return;
      }
      S.pick = null; /* SMS-BULK-CLOSE: a new filter or search leaves select mode */
      S.listTop = 0; S.q = next.q; S.status = next.status; S.unread = next.unread; S.answered = next.answered || ""; S.filter = next.filter;
      ingest(r, false); S.lsig = sigNow();
      S.state = stateFor(S.items); S.fail = null;
      if (r.conv) { takeUnread(r.conv); takeSmsUnread(r.conv); }
      fillList(byId("ib-listbody")); syncFilters(); syncTabs();
      if (box && box.ibFocus) box.ibFocus();
      say(!next.q && next.status !== "closed" && !next.unread && !next.answered && next.filter === "all" ? "Conversations loaded." : S.items.length ? "Search results loaded." : "No conversations match.");
    });
  }
  /* The banner above the list: at most one chat banner (the daily limit first, else a pause); on the Messenger tab, the connection notice. */
  function bannerBox() {
    var rows = [], cb = chatBanner(S.chat, new Date());
    if (cb && cb.kind === "limit") rows.push(banner(BANNER_LIMIT[0], BANNER_LIMIT[1], null));
    else if (cb) {
      rows.push(banner("Website chat is paused until " + whenText(cb.until, new Date()) + ".", " Visitors see that chat is not available and are pointed to the contact form.", null)); /* resuming is a setting: it stays on the dash */
    }
    if ((S.mode === "messenger" || S.mode === "all") && S.conn) rows.push(banner("", S.conn.text, connLink()));
    if (!rows.length) return null;
    var wrap = h("div", "ib-banners");
    rows.forEach(function (r) { wrap.appendChild(r); });
    return wrap;
  }
  function banner(strong, rest, action) {
    var b = h("div", "ib-banner"); b.setAttribute("role", "status");
    b.appendChild(icon(ICON.warn));
    var body = h("div", "ib-bbody"), text = h("div", "");
    add(text, h("strong", "", strong), document.createTextNode(rest));
    add(body, text, action);
    b.appendChild(body);
    return b;
  }
  function drawList() {
    var body = byId("ib-listbody"), p = byId("ib-listpane");
    if (!body || !S) return;
    var top = S.listTop || 0; /* a click, a read mark, a poll or a filter change redraws the rows, never moves the list */
    fillList(body);
    if (APP().classList) APP().classList.toggle("ib-thread", paneOpen()); /* phone: the page heading gives its room to the open thread */
    if (p) { if (paneOpen()) p.classList.add("is-hide-phone"); else p.classList.remove("is-hide-phone"); }
    ["ib-tools-host", "ib-tabs-host"].forEach(function (id) { var th = byId(id); if (th) { if (paneOpen()) th.classList.add("is-hide-phone"); else th.classList.remove("is-hide-phone"); } });
    var t = byId("ib-threadpane");
    if (t) { if (paneOpen()) t.classList.remove("is-hide-phone"); else t.classList.add("is-hide-phone"); }
    drawContact(); syncEmptyPane();
    var nul = body.querySelector ? body.querySelector(".ib-list") : null;
    if (nul && top) nul.scrollTop = top; /* on the phone the list is hidden while a thread is open: its drawList on "< Inbox" restores it */
  }
  function threadPane() {
    var p = pane(S.sel ? "Conversation with " + (S.selName || "customer") : "Conversation", "ib-threadpane" + (paneOpen() ? "" : " is-hide-phone"));
    p.setAttribute("id", "ib-threadpane");
    if (!S.sel && !S.composing) p.appendChild(emptyBox());
    return p;
  }

  /* ---------- the contact panel (right column) ----------
     Built only from what the open conversation already has loaded: name, photo, channel, status, and the email / mobile as the head
     shows them (masked by the server). Collapsible; the state is kept in localStorage (a convenience: it works without it). Not shown on a phone. */
  var CP_KEY = "no-ib-contact";
  var CP = null;
  function cpOpen() {
    if (CP === null) { CP = true; try { if (window.localStorage && window.localStorage.getItem(CP_KEY) === "0") CP = false; } catch (e) { CP = true; } }
    return CP;
  }
  function cpToggle() {
    CP = !cpOpen();
    try { if (window.localStorage) window.localStorage.setItem(CP_KEY, CP ? "1" : "0"); } catch (e) { /* storage is off: the choice lasts until the page is left */ }
    var sp = byId("ib-split"); if (sp) sp.classList.toggle("ib-cp-off", !CP);
    var b = byId("ib-ctog"); if (b) paintCtog(b);
    drawContact();
    var after = CP ? byId("ib-cclose") : byId("ib-ctog"); if (after && after.focus) { try { after.focus({ preventScroll: true }); } catch (e2) { after.focus(); } }
  }
  function paintCtog(b) {
    var on = cpOpen(), label = on ? "Hide contact details" : "Show contact details";
    b.setAttribute("aria-expanded", on ? "true" : "false"); b.setAttribute("aria-label", label); b.setAttribute("title", label);
    b.classList.toggle("is-on", on);
  }
  function contactPane() {
    var p = h("aside", "ib-cpane"); p.setAttribute("id", "ib-cpane"); p.setAttribute("aria-label", "Contact details");
    return p;
  }
  /* What the panel shows for the open conversation, or null. A comment has no thread read: its row's data is used. */
  function contactSource() {
    if (!S || !S.sel) return null;
    var it = itemOf(S.sel), t = S.tstate === "ready" && S.thread ? S.thread : null;
    var channel = channelOf(t && t.channel ? t : it || { ref: S.sel }), c = contactOf(channel, t);
    var status = t ? t.status : it && typeof it.status === "string" ? it.status : "";
    return { name: nameOf((t && t.display_name) || S.selName || (it && it.display_name)), channel: channel, status: status === "closed" || status === "open" ? status : "", email: c.email, mobile: c.mobile,
      avatar: t && typeof t.avatar_url === "string" ? t.avatar_url : avatarOfRef(S.sel), person: channel === "sms" && t && t.contact && t.contact.contacts_available === true ? t.contact : null };
  }
  /* "Update contact" / "Save as contact" (CONTACT-PANEL-EDIT, z8uq9mtbwh): only where the API says this conversation's contacts are the signed-in user's own.
     The shared editor opens over the Inbox; the conversation is read again afterwards, so the panel shows what was saved. */
  function contactButton(person) {
    var known = person.contact_id != null && person.contact_id !== "";
    return btn(known ? "Update contact" : "Save as contact", "primary", function (b) {
      var mine = S, ref = S.sel, mobile = S.thread && typeof S.thread.contact_mobile === "string" ? S.thread.contact_mobile : "";
      function again(message) { if (S !== mine || S.sel !== ref) return; if (message) say(message); fetchThread(true); }
      closeEditor = window.NOContactEditor.open({
        D: D, base: "/sites/" + S.site + "/contacts/", site: S.site, contactId: known ? person.contact_id : null, opener: b, rank: true,
        prefill: { first_name: person.first_name, last_name: person.last_name, mobile: mobile, main_group: person.main_group }, displayName: S.thread && S.thread.display_name,
        onSaved: function (row, message) { again(message); },
        onGone: function () { again("That contact is no longer available."); }
      });
    });
  }
  /* MAIN GROUP and GROUPS (CONTACT-PANEL-GROUP, z8uq9mxvz6): only for a saved contact of the signed-in user. The main group is the Update
     contact editor's: the API's kind label (a rank reads Distributor; none reads Prospect); no row while the API knows no main groups. */
  function groupRows(person) {
    if (!person || person.contact_id == null || person.contact_id === "") return [];
    var mg = person.main_group, label = person.main_group_label || (mg ? mg.kind_label || "Prospect" : ""), rows = label ? [["Main group", label]] : [];
    if (Array.isArray(person.groups)) rows.push(["Groups", person.groups.map(function (g) { return g.name; }).join(", ") || "None"]);
    return rows;
  }
  function drawContact() {
    var p = byId("ib-cpane"); if (!p || !S) return;
    clear(p);
    var d = contactSource();
    p.hidden = !d || !cpOpen();
    if (!d || !cpOpen()) return;
    var head = h("div", "ib-chead"), close = h("button", "ib-ibtn ib-cclose"); close.setAttribute("type", "button"); close.setAttribute("id", "ib-cclose");
    close.setAttribute("aria-label", "Hide contact details"); close.setAttribute("title", "Hide contact details"); close.setAttribute("aria-expanded", "true"); close.appendChild(icon(ICON.x));
    close.addEventListener("click", cpToggle);
    add(head, h("h3", "ib-ch3", "Contact"), close);
    var who = h("div", "ib-cwho"), av = avatarNode(d.name, d.avatar); av.classList.add("ib-av-lg");
    add(who, av, h("p", "ib-cname", d.name));
    var row = h("div", "ib-chrow"); add(row, channelBadge(d.channel));
    if (d.status) row.appendChild(h("span", "chip ib-mini " + (d.status === "closed" ? "chip-neutral" : "chip-ok"), d.status === "closed" ? "Closed" : "Open"));
    who.appendChild(row);
    var dl = h("dl", "ib-cdl");
    function line(label, value) { if (value) add(dl, h("dt", "", label), h("dd", "", value)); }
    line("Email", d.email); line("Mobile", d.person ? phoneText(d.mobile) : d.mobile);
    if (d.person && window.NOContactEditor) groupRows(d.person).forEach(function (r) { line(r[0], r[1]); });
    var ch = CHANNEL[d.channel]; line("Channel", ch ? ch.full || ch.label : "");
    add(p, head, who, dl.firstChild ? dl : null, d.person && window.NOContactEditor ? contactButton(d.person) : null);
  }

  /* The thread's head: back (phone), avatar, name with its channel badge and state chip, an optional address, and the actions as icon
     buttons (Close or Reopen conversation; the contact panel toggle on a wide screen) (mockups d2 to d4). */
  function threadHead(name, o) {
    o = o || {};
    var head = h("div", "ib-thead");
    var back = h("button", "ib-back"); back.setAttribute("type", "button"); back.setAttribute("id", "ib-back");
    back.appendChild(icon(ICON.back)); back.appendChild(h("span", "", pageName(S.mode)));
    back.addEventListener("click", function () { S.sel = null; S.thread = null; S.tstate = ""; tload++; if (window.NOInboxComments) window.NOInboxComments.deselect(); drawList(); var t = byId("ib-threadpane"); if (t) { clear(t); t.setAttribute("aria-label", "Conversation"); t.appendChild(emptyBox()); } });
    var av = avatarNode(name, o.avatar);
    var nm = h("div", "ib-tname"); nm.appendChild(h("h2", "", nameOf(name)));
    if (o.channel) {
      var row = h("div", "ib-chrow");
      /* STORE-INBOX-MASKED-NUMBER (z8uq9mknf6): a text thread's head says the contact's server-masked mobile where the channel chip would be (nothing when the API gave none). */
      if (o.channel === "sms") { if (o.mobile) row.appendChild(h("span", "ib-hmobile", o.mobile)); }
      /* EM-INBOX-HEADER-2LINE (z8uq9mt8b6): an email thread's head is two lines, the name, then the address and the state chip on one row (no channel chip, no third line). */
      else if (o.channel === "email") { row.classList.add("ib-chrow-em"); if (o.email) { var em = h("span", "ib-hmobile ib-hemail", o.email); em.setAttribute("title", o.email); row.appendChild(em); } } else add(row, channelBadge(o.channel));
      if (o.status) row.appendChild(h("span", "chip ib-mini " + (o.status === "closed" ? "chip-neutral" : "chip-ok"), o.status === "closed" ? "Closed" : "Open"));
      if (o.chip) row.appendChild(o.chip);
      (o.chips || []).forEach(function (c) { row.appendChild(c); });
      nm.appendChild(row);
    } else if (o.chip) nm.appendChild(o.chip);
    if (o.sub) nm.appendChild(h("p", "ib-sub", o.sub));
    add(head, back, av, nm);
    var acts = h("div", "ib-hacts");
    if (o.action) acts.appendChild(o.action);
    var tg = h("button", "ib-ibtn ib-ctog"); tg.setAttribute("type", "button"); tg.setAttribute("id", "ib-ctog"); tg.appendChild(icon(ICON.panel)); paintCtog(tg);
    tg.addEventListener("click", cpToggle);
    acts.appendChild(tg);
    head.appendChild(acts);
    return head;
  }
  /* ---------- close and reopen ---------- */

  /* Refs held out of the list while their request runs (see withoutHeld). holdLater keeps them out until the next full list read has settled (or 20 s), so a read that began before the
     server answered cannot bring them back; holdFlush ends that. */
  function holdAdd(refs) { refs.forEach(function (r) { S.hold[r] = true; }); rebuild(); }
  function holdDrop(refs) { refs.forEach(function (r) { delete S.hold[r]; }); rebuild(); }
  function holdLater(refs) {
    var st = S; refs.forEach(function (r) { st.settle.push(r); });
    setTimeout(function () { if (S === st) { holdFlush(); if (byId("ib-listbody")) drawList(); } }, 20000);
  }
  function holdFlush() { if (!S || !S.settle.length) return; var refs = S.settle; S.settle = []; holdDrop(refs); }
  function setStatus(b, to) {
    if (S.closing || !S.sel) return;
    var mine = tload, ref = S.sel, st = S, gone = leavesList(S.status, to);
    var was = S.thread ? { status: S.thread.status, reply: S.thread.reply } : null, wasNotice = S.notice;
    S.closing = true; busy(b, true);
    /* at once, before the server answers: the row leaves the list and the thread shows its new state; both are put back if the request fails */
    if (gone) holdAdd([ref]);
    if (S.thread) { S.thread.status = to; S.thread.reply = { open: to === "open", reason: to === "open" ? "" : "closed" }; }
    S.notice = null;
    drawList(); drawThread(to === "open");
    var nb = byId("ib-threadpane") && byId("ib-threadpane").querySelector ? byId("ib-threadpane").querySelector(".ib-open") : null; busy(nb, true);
    function undo() {
      if (gone) holdDrop([ref]);
      if (S.thread && was) { S.thread.status = was.status; S.thread.reply = was.reply; }
      S.notice = wasNotice; drawList(); drawThread(to !== "open");
    }
    D.call("POST", base() + "conversations/" + encodeURIComponent(ref) + "/" + (to === "closed" ? "close" : "reopen") + "/", null, true).then(function (res) {
      st.closing = false;
      if (res.status === 401) return;
      if (S !== st) return;
      if (!res.ok) {
        if (mine === tload && S.sel === ref) undo(); else if (gone) { holdDrop([ref]); drawList(); }
        D.toast("That did not work", res.status === 409 ? msgOf(res, "That visitor already has another open conversation.") : msgOf(res, "We could not change this conversation. Please try again."), "error");
        return;
      }
      var status = res.data && res.data.status === "closed" ? "closed" : "open";
      unreadSync(); /* the counts are of open conversations only: a close lowers them, a reopen raises them */
      S.pool.forEach(function (i) { if (i.ref === ref) i.status = status; });
      if (gone) { S.pool = S.pool.filter(function (i) { return i.ref !== ref; }); holdLater([ref]); rebuild(); }
      if (mine !== tload || S.sel !== ref) { drawList(); return; }
      busy(b, false);
      if (S.thread) { S.thread.status = status; S.thread.reply = { open: status === "open", reason: status === "open" ? "" : "closed" }; }
      S.notice = null;
      drawList(); drawThread(status === "open");
      say(status === "closed" ? "Conversation closed." : "Conversation reopened.");
    });
  }
  /* Close / Reopen conversation as one icon button: its name is the aria-label and the tooltip. */
  function statusButton(closed) {
    var label = closed ? "Reopen conversation" : "Close conversation";
    var b = h("button", "ib-ibtn ib-open" + (closed ? " is-primary" : "")); b.setAttribute("type", "button");
    b.setAttribute("aria-label", label); b.setAttribute("title", label);
    b.appendChild(icon(closed ? ICON.reopen : ICON.check));
    b.addEventListener("click", function () { setStatus(b, closed ? "open" : "closed"); });
    return b;
  }

  /* ---------- select and close many (ClickUp z8uq9mrkhp, SMS-BULK-CLOSE) ----------
     Only on the owner's SMS Marketing > Inbox tab (this file is the owner's; the distributor's sms-inbox.js has none of it). A square Select button in the list head turns the
     rows into checkboxes; a bar at the bottom of the list reads "N selected", Close, Cancel. Close sends the chosen refs (at most 100) to POST .../inquiries/bulk-close/ {refs}
     -> {closed, skipped}. Closed conversations cannot be chosen. No bulk reopen and no delete. Refresh, a new filter or search, Cancel and Esc all leave select mode. */
  var PICK_MAX = 100;
  function pickAllowed() { return !!S && S.tab === "" && ((S.mode === "sms" && !!SMS) || S.mode === "email"); }
  function pickable(it) { return !!it && channelOf(it) === (S.mode === "email" ? "email" : "sms") && !isComment(it) && it.status !== "closed"; }
  function pickShown() { return filterItems(S.items, S.filter).filter(pickable); }
  function pickRefs() { return S && S.pick ? Object.keys(S.pick.refs) : []; }
  /* a background read may have closed or removed what was chosen */
  function pickPrune() { var ok = {}; pickShown().forEach(function (i) { ok[i.ref] = true; }); Object.keys(S.pick.refs).forEach(function (r) { if (!ok[r]) delete S.pick.refs[r]; }); }
  function selectButton() {
    var b = h("button", "ib-fbtn ib-selbtn"); b.setAttribute("type", "button"); b.setAttribute("id", "ib-b-select");
    b.setAttribute("aria-label", "Select"); b.appendChild(icon(ICON.select));
    b.setAttribute("aria-pressed", S.pick ? "true" : "false"); b.classList.toggle("is-on", !!S.pick);
    b.addEventListener("click", function () { if (S && S.pick) pickEnd(true); else pickStart(); });
    return b;
  }
  function pickPaint() { var b = byId("ib-b-select"); if (b) { b.setAttribute("aria-pressed", S && S.pick ? "true" : "false"); b.classList.toggle("is-on", !!(S && S.pick)); } }
  function pickStart() {
    if (!S || S.pick || !pickAllowed()) return;
    S.pick = { refs: {}, busy: false, note: "" };
    drawList(); pickPaint();
    var a = byId("ib-pick-all"); if (a && a.focus && !a.disabled) { try { a.focus({ preventScroll: true }); } catch (e) { a.focus(); } }
    say("Select mode. Choose the conversations to close.");
  }
  function pickEnd(focusBtn) {
    if (!S || !S.pick || S.pick.busy) return;
    S.pick = null; drawList(); pickPaint();
    if (focusBtn) { var b = byId("ib-b-select"); if (b && b.focus) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } } }
    say("Select mode closed.");
  }
  /* "Select all shown": every loaded row that is not closed (up to 100) */
  function pickHead() {
    var wrap = h("label", "ib-pickall"), cb = document.createElement("input");
    cb.type = "checkbox"; cb.className = "ib-pickbox"; cb.setAttribute("id", "ib-pick-all");
    cb.addEventListener("change", function () { pickAll(cb.checked); });
    add(wrap, cb, h("span", "", "Select all shown"));
    return wrap;
  }
  function pickBar() {
    var bar = h("div", "ib-pickbar"); bar.setAttribute("id", "ib-pickbar"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Close the selected conversations");
    var n = h("span", "ib-pickn", "0 selected"); n.setAttribute("id", "ib-pick-n");
    var note = h("span", "ib-picknote"); note.setAttribute("id", "ib-pick-note"); note.setAttribute("role", "status");
    var go = btn("Close", "primary", pickClose); go.setAttribute("id", "ib-pick-close"); go.classList.add("ib-pickgo");
    var no = btn("Cancel", "ghost", function () { pickEnd(true); }); no.setAttribute("id", "ib-pick-cancel");
    add(bar, n, note, go, no);
    return bar;
  }
  /* The counts, the bar and the boxes, from S.pick, without drawing the list again (keeps the scroll and the focus). */
  function pickSync() {
    if (!S || !S.pick) return;
    var refs = pickRefs(), n = refs.length, shown = pickShown(), body = byId("ib-listbody"), pk = S.pick;
    var nEl = byId("ib-pick-n"); if (nEl) nEl.textContent = pk.busy ? "Closing " + n + "\u2026" : n + " selected";
    var note = byId("ib-pick-note"); if (note) { note.textContent = pk.note || ""; note.hidden = !pk.note; }
    var go = byId("ib-pick-close"); if (go) { go.disabled = pk.busy || n === 0; if (pk.busy) go.setAttribute("aria-busy", "true"); else go.removeAttribute("aria-busy"); }
    var no = byId("ib-pick-cancel"); if (no) no.disabled = pk.busy;
    var all = byId("ib-pick-all");
    if (all) {
      var every = shown.length > 0 && shown.every(function (i) { return !!pk.refs[i.ref]; });
      all.checked = every; all.indeterminate = n > 0 && !every; all.disabled = pk.busy || !shown.length;
    }
    if (body && body.querySelectorAll) Array.prototype.forEach.call(body.querySelectorAll("input.ib-pickbox[data-ref]"), function (cb) {
      var r = cb.getAttribute("data-ref"), on = !!pk.refs[r]; cb.checked = on; if (pk.busy) cb.disabled = true;
      if (cb.parentNode && cb.parentNode.classList) cb.parentNode.classList.toggle("is-picked", on);
    });
  }
  function pickToggle(ref, cb) {
    var pk = S && S.pick; if (!pk || pk.busy) return;
    if (cb.checked) {
      if (pickRefs().length >= PICK_MAX) { cb.checked = false; pk.note = "Up to " + PICK_MAX + " at a time."; pickSync(); say(pk.note); return; }
      pk.refs[ref] = true; pk.note = "";
    } else { delete pk.refs[ref]; pk.note = ""; }
    pickSync();
  }
  function pickAll(on) {
    var pk = S && S.pick; if (!pk || pk.busy) return;
    var shown = pickShown(); pk.note = "";
    if (on) {
      shown.forEach(function (i) { if (!pk.refs[i.ref] && pickRefs().length < PICK_MAX) pk.refs[i.ref] = true; });
      if (shown.some(function (i) { return !pk.refs[i.ref]; })) { pk.note = "Only " + PICK_MAX + " at a time. Close these, then select more."; say(pk.note); }
    } else shown.forEach(function (i) { delete pk.refs[i.ref]; });
    pickSync();
  }
  function pickClose() {
    var pk = S && S.pick; if (!pk || pk.busy) return;
    var refs = pickRefs().slice(0, PICK_MAX); if (!refs.length) return;
    var st = S, openRef = S.sel && refs.indexOf(S.sel) >= 0 ? S.sel : "";
    /* at once: the chosen rows leave the list and select mode ends; they come back if the request fails */
    S.pick = null; holdAdd(refs); drawList(); pickPaint();
    D.call("POST", base() + "bulk-close/", { refs: refs }, true).then(function (res) {
      if (res.status === 401) return;
      if (S !== st) return;
      if (!res.ok) { holdDrop(refs); drawList(); D.toast("That did not work", msgOf(res, "We could not close those conversations. Please try again."), "error"); return; }
      var d = res.data && typeof res.data === "object" ? res.data : {};
      var closed = typeof d.closed === "number" ? Math.max(0, Math.floor(d.closed)) : 0, skipped = typeof d.skipped === "number" ? Math.max(0, Math.floor(d.skipped)) : 0;
      var line = closed + " closed" + (skipped ? " (" + skipped + " skipped)" : "");
      D.toast(line, "", "success"); say(line + "."); unreadSync();
      holdLater(refs); /* kept out until the re-read below has landed: the closed ones are gone from it, a skipped one comes back */
      load(true);
      if (openRef && S.sel === openRef) fetchThread(true);
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !S || !S.pick || S.pick.busy) return;
    var ae = document.activeElement; if (ae && ae.id === "ib-q") return; /* the search box has its own Esc */
    e.preventDefault(); pickEnd(true);
  });

  /* z8uq9mq8a4 (reopened): the card is sized from where it really starts on the page (the rank card and the Partnership strip above it vary), so its bottom, with the
     reply box in it, is inside the visible screen with the page at the top and no scrolling. --ib-top is the card's distance from the top of the page; the stylesheet turns it into the height.
     It is measured at the top of the page (scroll position added back) and again on resize, rotation and on every thread draw, including the background refresh. */
  /* On a phone the card is not sized from its place on the page (it sits far down, under the rank card and the side menu): it fills the screen between the top header and the bottom bar. */
  function isPhone() { return typeof window.matchMedia === "function" && window.matchMedia("(max-width: 899px)").matches; }
  function headBottom() {
    var hd = document.querySelector ? document.querySelector(".pdn") : null;
    var b = hd && hd.getBoundingClientRect ? Math.round(hd.getBoundingClientRect().bottom) : 0;
    return b > 0 && b < 160 ? b : 56;
  }
  var fitBound = false;
  function fitRoot() {
    var root = byId("ib-root"); if (!root || !root.getBoundingClientRect || !root.style) return;
    var top = Math.round(root.getBoundingClientRect().top + (window.pageYOffset || 0));
    var hd = headBottom(); if (root.getAttribute("data-ib-head") !== String(hd)) { root.setAttribute("data-ib-head", String(hd)); root.style.setProperty("--ib-head", hd + "px"); }
    if (top >= 0 && root.getAttribute("data-ib-top") !== String(top)) { root.setAttribute("data-ib-top", String(top)); root.style.setProperty("--ib-top", top + "px"); }
    if (!fitBound && window.addEventListener) {
      fitBound = true;
      var again = function () { fitRoot(); };
      window.addEventListener("resize", again); window.addEventListener("orientationchange", again); window.addEventListener("load", again);
      if (typeof window.ResizeObserver === "function" && root.parentNode) { try { new window.ResizeObserver(again).observe(root.parentNode); } catch (e) { /* no observer */ } }
    }
  }
  /* Composer at the bottom of the visible screen (ClickUp z8uq9mq8a4): the card is sized to the viewport in the stylesheet; when a conversation opens below the fold
     (the rank card above pushes the card down) the page moves just far enough for the card's bottom, with the reply box and the offline note, to be on screen.
     On a phone the bottom bar (.mbn) is kept clear. The page only ever moves down by what is missing. */
  function revealComposer() {
    var run = function () {
      var root = byId("ib-root"); if (!root || !root.getBoundingClientRect || typeof window.scrollBy !== "function") return;
      var r = root.getBoundingClientRect();
      /* combined Inbox: on a phone the card's top, header icons included, goes under the page header */
      var card = isPhone() && COMB && document.querySelector ? document.querySelector(".phq-store") : null;
      if (card) { var cy = card.getBoundingClientRect().top - headBottom() - 4; if (Math.abs(cy) > 1) window.scrollBy(0, cy); return; }
      if (isPhone()) { var dy = r.top - headBottom() - 4; if (Math.abs(dy) > 1) window.scrollBy(0, dy); return; }
      var bar = document.querySelector ? document.querySelector(".mbn") : null, vv = window.visualViewport;
      var viewH = (vv && vv.height) || window.innerHeight || 0, barH = bar && bar.getBoundingClientRect ? bar.getBoundingClientRect().height : 0;
      var room = viewH - barH - 8;
      if (viewH && r.bottom > room) window.scrollBy(0, Math.min(r.bottom - room, Math.max(0, r.top)));
    };
    if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(run); else run();
  }
  /* keepView: a background read. Gives back the text of the reply box (it lives in S.drafts), the focus and the scroll. */
  function drawThread(focusBox, keepView) {
    var p = byId("ib-threadpane"); if (!p || !S || !S.sel) return;
    if (isCommentRef(S.sel)) { if (window.NOInboxComments) window.NOInboxComments.draw(); return; }
    drawContact();
    var keep = null;
    if (keepView) {
      var om = p.querySelector ? p.querySelector(".ib-msgs") : null, ae = document.activeElement;
      keep = { top: om ? om.scrollTop : 0, bottom: !om || om.scrollHeight - om.scrollTop - om.clientHeight <= 24, ta: !!ae && ae.id === "ib-rb", msgs: !!om && ae === om, s: null, e: null };
      if (keep.ta) { keep.s = ae.selectionStart; keep.e = ae.selectionEnd; }
    }
    clear(p);
    var t = S.thread;
    p.setAttribute("aria-label", "Conversation with " + (t && t.display_name ? t.display_name : S.selName || "customer"));
    p.classList.remove("is-hide-phone");
    if (S.tstate === "loading" || !t) {
      p.appendChild(threadHead(S.selName, { channel: channelOf({ ref: S.sel }), avatar: avatarOfRef(S.sel) }));
      if (S.tstate === "failed") {
        var f = S.tfail || { kind: "down" }, text = f.kind === "gone" ? "This conversation is no longer available." : f.kind === "down" ? "We could not load this conversation just now. Wait a moment, then try again." : f.message || "Please try again.";
        p.appendChild(stateBox(ICON.warn, "We couldn't open this conversation", text, [btn("Try again", "primary", function (b) { busy(b, true); S.tstate = "loading"; drawThread(); fetchThread(false); }, ICON.refresh)], true));
      } else p.appendChild(h("p", "pm-meta ib-loading", "Opening the conversation…"));
      return;
    }
    var name = nameOf(t.display_name || S.selName), now = new Date();
    var channel = channelOf(t.channel ? t : { ref: S.sel });
    var closed = t.status === "closed";
    p.appendChild(threadHead(name, { channel: channel, status: closed ? "closed" : "open", sub: subOf(channel, t), mobile: headMobile(channel, t), email: contactOf(channel, t).email, action: statusButton(closed), avatar: typeof t.avatar_url === "string" ? t.avatar_url : avatarOfRef(S.sel) }));
    var note = noteFor(channel, t);
    if (note) p.appendChild(note);
    /* messages */
    var msgs = h("div", "ib-msgs"); msgs.setAttribute("tabindex", "0"); msgs.setAttribute("aria-label", "Messages");
    var codes = failCodes(Array.isArray(t.messages) ? t.messages : [], t.replies);
    var ord = ordered(Array.isArray(t.messages) ? t.messages : []), seenMsg = null;
    ord.forEach(function (m) { if (m.direction === "out" && m.delivery_state === "seen") seenMsg = m; });
    var list = ord.map(function (m) {
      return { id: m.id, out: m.direction === "out", text: bubbleText(m), subject: channel === "email" && typeof m.subject === "string" ? m.subject.trim().slice(0, 300) : "", at: m.at, chip: chipFor(channel, m, codes[m.id], m === seenMsg), tag: channel === "email" && m.direction === "in" && /^Subject: /.test(m.text || "") ? "Contact form" : "" };
    });
    var lastDay = "", drawn = {};
    var mr = COMB && channel === "messenger" ? window.NOMessengerReply : null; /* combined Inbox: pictures, states and the reply box of a Messenger conversation */
    list.forEach(function (m, idx) {
      var d = validDate(m.at), key = d ? dayKey(d) : "";
      if (key && key !== lastDay) { lastDay = key; msgs.appendChild(h("div", "ib-day", dayLabel(m.at, now))); }
      /* U4: bubbles of one sender within 5 minutes make a group: tight spacing, and the time only under the last of them */
      var same = grouped(m, list[idx + 1]);
      var row = h("div", "ib-msg " + (m.out ? "ib-msg-out" : "ib-msg-in") + (same ? " ib-grp" : ""));
      var meta = h("span", "ib-meta", d && !same ? clock(d) : "");
      if (m.tag) { meta.appendChild(document.createTextNode(" ")); var tag = h("span", "ib-ch"); tag.appendChild(icon(ICON.mail)); tag.appendChild(document.createTextNode(m.tag)); meta.appendChild(tag); }
      if (m.chip) meta.appendChild(h("span", "chip chip-" + m.chip[0] + " ib-mini ib-long", m.chip[1]));
      var bub = h("p", "ib-bub");
      if (m.subject) bub.appendChild(h("span", "ib-subj", m.subject)); /* an email's subject, plain text (textContent), above its body */
      bub.appendChild(document.createTextNode(m.text));
      add(row, bub, same && !m.tag && !m.chip ? null : meta);
      msgs.appendChild(row);
      drawn[m.id] = { row: row, bub: bub };
    });
    if (mr) mr.thread(replyHooks, msgs, drawn, t);
    if (!msgs.childNodes.length) msgs.appendChild(h("p", "pm-meta", "No messages to show."));
    p.appendChild(msgs);
    var smsInfo = channel === "sms" && SMS ? smsInfoOf(t) : null;
    p.appendChild(replyBox(name, !closed && !(smsInfo && smsInfo.off), focusBox, windowClosed(channel, t), channel === "messenger" ? windowNotice(t, now) : "", smsInfo, channel));
    if (keep && !keep.bottom) msgs.scrollTop = keep.top; else msgs.scrollTop = msgs.scrollHeight;
    fitRoot();
    if (!keepView) revealComposer();
    if (keep) {
      var back = null;
      if (keep.ta) { back = byId("ib-rb"); if (back && back.disabled) back = null; }
      else if (keep.msgs) back = msgs;
      if (back) {
        try { back.focus({ preventScroll: true }); } catch (e1) { back.focus(); }
        if (keep.ta && keep.s !== null && back.setSelectionRange) { try { back.setSelectionRange(keep.s, keep.e); } catch (e2) { /* not a text box now */ } }
        if (!keep.bottom) msgs.scrollTop = keep.top;
      }
    }
  }
  /* What a text conversation's reply box needs: the room for the text (the server's max_length, no prefix), the words when
     the box is off (opted out, switch off, answers cannot arrive, no usable prefix) and the phone line. */
  function smsInfoOf(t) {
    var u = SMS.util, max = u.maxOf(t), reason = t.reply && t.reply.open === false && typeof t.reply.reason === "string" ? t.reply.reason : "";
    var off = t.status === "closed" ? "" : reason && reason !== "closed" ? u.offText(reason) || "Texts can't be sent right now." : max === null && t.status !== "closed" ? "Texts can't be sent right now." : "";
    return { max: max, off: off, offline: u.phoneOffline(S.smsStatus) };
  }
  /* The line under the name: an email thread's address; a chat visitor's email and mobile number, as far as they left them (the chat's contact ask). */
  function subOf(channel, t) {
    if (channel === "email") return ""; /* EM-INBOX-HEADER-2LINE (z8uq9mt8b6): the address sits on the head's second line, beside the state chip */
    if (channel === "sms") return ""; /* INBOX-FIX-8: a text thread's head shows no mobile (the Contact panel keeps it), so its line aligns with the list's */
    var c = contactOf(channel, t), parts = [];
    if (c.email) parts.push(c.email);
    if (c.mobile) parts.push(c.mobile);
    return parts.join(" \u00B7 ");
  }
  /* The note under a stored thread's head: no email given (chat), or the contact-form address nobody confirmed (email). A note only (P1). */
  function noteFor(channel, t) {
    if (channel === "webchat" && !t.contact_email) return noteBox(NOTE_NO_EMAIL, true);
    if (channel === "email" && t.auth_flag === "unverified_sender") return noteBox(NOTE_UNVERIFIED, false);
    return null;
  }
  function noteBox(text, info) {
    var n = h("p", "ib-note" + (info ? " ib-note-info" : "")); n.appendChild(icon(info ? ICON.chat : ICON.warn)); n.appendChild(h("span", "", text));
    return n;
  }
  function replyBox(name, open, focusBox, windowOff, winNote, sms, channel) {
    if (open && COMB && channel === "messenger" && window.NOMessengerReply) return window.NOMessengerReply.box(replyHooks, { name: name, thread: S.thread, windowOff: windowOff, winNote: winNote, focusBox: focusBox });
    var MAXL = sms && sms.max ? sms.max : MAX; /* a text's room is the server's max_length (SMS.util), no prefix */
    var wrap = h("div", "ib-reply" + (open ? "" : " is-closed"));
    var lab = h("label", "pm-label sr-only", open ? "Reply to " + name : "Reply"); lab.setAttribute("for", "ib-rb");
    var ta = h("textarea", "pm-input ib-ta"); ta.setAttribute("id", "ib-rb"); ta.setAttribute("rows", open ? "3" : "2"); ta.setAttribute("aria-describedby", "ib-rc"); ta.setAttribute("placeholder", placeholderFor(channel));
    var count = h("span", "ib-count", "0 / " + MAXL); count.setAttribute("id", "ib-rc");
    var foot = h("div", "ib-rfoot");
    if (open && windowOff) {
      /* Messenger: the 24-hour window is over. The box is off and the reason is said (the account's plain rule, not an error). */
      ta.disabled = true; ta.setAttribute("aria-describedby", "ib-rn");
      /* Finding 2: the sentence sits above the box, like the open-window notice (U3). */
      var win = h("p", "ib-note ib-note-info ib-wclosed"); win.setAttribute("id", "ib-rn"); win.appendChild(icon(ICON.chat)); win.appendChild(h("span", "", NOTE_WINDOW));
      var sendOff1 = btn("Send", "primary"); sendOff1.disabled = true; sendOff1.setAttribute("aria-disabled", "true");
      add(wrap, win, lab, ta, add(foot, count, sendOff1));
      wrap.classList.add("is-closed");
      return wrap;
    }
    if (!open) {
      /* d4: a closed conversation. The box is off and the reason is said. */
      ta.disabled = true; ta.setAttribute("aria-describedby", "ib-rn");
      var why = h("p", "ib-closed-t"); why.setAttribute("id", "ib-rn");
      if (sms && sms.off) add(why, h("strong", "", sms.off)); else add(why, h("strong", "", "This conversation is closed."), document.createTextNode(" Reopen it to reply."));
      var sendOff0 = btn("Send", "primary"); sendOff0.disabled = true; sendOff0.setAttribute("aria-disabled", "true");
      add(wrap, lab, ta, why, add(foot, count, sendOff0));
      return wrap;
    }
    if (S.notice) {
      var fail = h("div", "ib-fail"); fail.setAttribute("role", "alert"); fail.appendChild(icon(ICON.warn));
      var body = h("div", "");
      add(body, h("strong", "", "Your reply was not sent."), document.createTextNode(" " + S.notice + " Your text is still in the box."));
      fail.appendChild(body); wrap.appendChild(fail);
    }
    if (sms) {
      /* the phone's state and this store's counts above the box, and the words every text starts with */
      if (sms.offline) { var of = h("p", "ib-note ib-wnote"); of.setAttribute("role", "status"); of.appendChild(icon(ICON.warn)); of.appendChild(h("span", "", SMS.util.OFFLINE)); wrap.appendChild(of); }
    }
    ta.setAttribute("maxlength", String(sms ? MAXL + 40 : MAX)); /* a text may run a little over so the counter and the words can say so */
    ta.value = draftOf();
    var go = btn(S.notice ? "Try again" : "Send", "primary", function (b) { send(b, ta); });
    add(foot, count, go);
    /* the user's own quick replies (QUICK-REPLY-TEMPLATES), in a text reply only; attached before Enter-to-send so the "/" list takes Enter first */
    if (sms && window.NOQuickReply) window.NOQuickReply.attach({ ta: ta, foot: foot, path: base() + "sms/templates/", call: D.call,
      firstName: function () { return name; }, onChange: sync });
    /* U4: Enter sends, Shift+Enter is a new line, never while an IME is composing; on a phone Enter is a new line and Send is the button */
    ta.addEventListener("keydown", function (e) {
      if (e.ibTaken || e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229 || coarse()) return;
      e.preventDefault();
      if (!go.disabled) send(go, ta);
    });
    function sync() {
      S.drafts[S.sel] = ta.value;
      count.textContent = ta.value.length + " / " + MAXL;
      if (sms && SMS.util.partsNote(ta.value.length, MAXL)) count.appendChild(h("span", "ib-parts", SMS.util.partsNote(ta.value.length, MAXL)));
      var bad = sms ? SMS.util.problem(ta.value, MAXL) : "";
      if (sms) { var ep = byId("ib-rp"); if (ep) { ep.textContent = bad; ep.hidden = !bad; } }
      go.disabled = !ta.value.trim() || S.sending || !!bad || (!!sms && !!sms.offline);
    }
    ta.addEventListener("input", sync);
    if (winNote) { var wn = h("p", "ib-note ib-note-info ib-wnote"); wn.setAttribute("role", "status"); wn.appendChild(icon(ICON.chat)); wn.appendChild(h("span", "", winNote)); wrap.insertBefore ? wrap.insertBefore(wn, wrap.firstChild) : wrap.appendChild(wn); }
    if (sms) { var pe = h("p", "field-err", ""); pe.setAttribute("id", "ib-rp"); pe.setAttribute("role", "alert"); pe.hidden = true; add(wrap, lab, ta, pe, foot); }
    else add(wrap, lab, ta, foot);
    sync();
    if (focusBox) setTimeout(function () { ta.focus(); }, 0);
    return wrap;
  }

  /* The Refresh button is part of the filter row (refreshButton). */
  (function wire() {
    if (document.addEventListener) document.addEventListener("visibilitychange", onVisible);
    if (document.addEventListener) document.addEventListener("visibilitychange", function () { if (tabHidden()) { badgeStop(); smsStop(); } else { if (badgeFree()) badgeRead(); smsRead(); } });
    if (window.addEventListener) window.addEventListener("focus", function () { pollKick(); if (S) streamOpen(); });
  })();

  window.NOStoreInbox = { show: show, hide: hide, probe: probe, setTab: setTab, setMode: setMode, tip: attachTip,
    util: { dayKey: dayKey, listTime: listTime, dayLabel: dayLabel, whenText: whenText, initialsOf: initialsOf, ordered: ordered, bubbleText: bubbleText,
      newKey: newKey, failure: failure, channelOf: channelOf, filterItems: filterItems, withoutHeld: withoutHeld, leavesList: leavesList, chipFor: chipFor,
      failCodes: failCodes, failTextOf: failTextOf, chatBanner: chatBanner, windowClosed: windowClosed,
      grouped: grouped, windowNotice: windowNotice, badgeText: badgeText,
      timeOf: timeOf, sortNewest: sortNewest, horizonOf: horizonOf, visibleOf: visibleOf, nextSource: nextSource, mergeSource: mergeSource,
      sourcesFor: sourcesFor, commentQuery: commentQuery, unreadSum: unreadSum,
      tabsFor: tabsFor, pageTabs: pageTabs, pathOf: pathOf, normTab: normTab, chanParam: chanParam, inMode: inMode, modeItems: modeItems, pageName: pageName, cycles: CYCLES, cycleNext: cycleNext, cycleDefault: cycleDefault, cycleLook: cycleLook, filterNext: filterNext, placeholderFor: placeholderFor, contactOf: contactOf },
    combo: combo };
})();
