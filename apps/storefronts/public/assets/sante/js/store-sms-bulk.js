/* store-sms-bulk.js: the Bulk SMS tab of the store owner's Store SMS page in the Santé Dashboard (ClickUp z8uq9mpued, S4 of the sales menus). Ported from apps/dash
   inbox-bulk.js ("Text many members", ClickUp z8uq9mbreu), unchanged except for what the member dashboard needs: it asks window.NOOwner (owner-dash.js), so every call
   goes to this storefront's own proxy /dashboard/store/api/ and never to Django; the plain-SMS check is kept in this file (the dash has it in inbox-sms.js); the "Open SMS
   Settings" link is dropped (the sender is set up on the dash; this page links nowhere). Words and rules are the dash's.
   Original header: "Text many members" (store bulk SMS, ClickUp z8uq9mbreu).
   Exposes window.NOStoreSmsBulk { probe(D, site), screen(host, ui), util }. Routes (apps/inquiries store_bulk.py, contract
   store-bulk-sms-be-api-2026-11-23), all under /sites/{id}/inquiries/sms/bulk/: GET status/, POST audience/ {audience}, POST preview/ {text},
   POST test/ {text, idempotency_key}, POST batches/ {text, audience, idempotency_key, confirm, expected_count}, GET batches/,
   GET batches/{id}/, POST batches/{id}/stop/. Every one answers 404 while the feature is off: probe() then says null and the button stays hidden.
   Ruling D1 (Coach Ed, 2026-11-23): "All groups" is the first and default audience; there is NO consent nudge, warning or consent
   wording anywhere on this screen. The page never shows a list of numbers: only counts, and masked mobiles in a batch's recipients.
   The words the API sends (messages, reason_text, end_message, blocked_message) reach the page through textContent only. Plain ES5. */
(function (root) {
  "use strict";

  /* ---------- pure helpers ---------- */

  /* The plain-SMS and no-link check of the dash's inbox-sms.js (the store's own texts), kept here so this page needs no other script. The server decides. */
  var P_LINK = "The text must not contain a web link.", P_PLAIN = "The text must fit one SMS: at most 160 plain characters.";
  var PLAIN = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?" +
    "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
  var LINK = /https?:\/\/|(^|[^a-z0-9])www\.|[a-z0-9-]+\.[a-z]{2,}(?![a-z0-9])|(^|[^0-9])[0-9]{1,3}(\.[0-9]{1,3}){3}(?![0-9])/i;
  function plainProblem(text, max) {
    var t = String(text || "");
    if (!t.trim()) return "";
    if (max !== null && max !== undefined && t.length > max) return "The message is over " + max + " characters. Shorten it to send.";
    for (var i = 0; i < t.length; i++) if (PLAIN.indexOf(t.charAt(i)) < 0) return P_PLAIN;
    if (LINK.test(t)) return P_LINK;
    return "";
  }
  var TEXT = { util: { problem: plainProblem } };

  var AUDIENCES = [["all", "All groups"], ["pick", "Chosen groups and contacts"]];
  /* The plain labels for the groups left out of the count, in the order the API counts them. */
  var LEFT_OUT = [["unverified", "Mobile number not verified"], ["invalid_number", "Test number"], ["opted_out", "Asked for no more texts (STOP)"],
    ["duplicates", "Repeated number"]];
  var STATES = { waiting: "Waiting to start", sending: "Sending", finished: "Finished", stopped: "Stopped", ended: "Ended" };
  var RSTATES = { waiting: "Waiting", queued: "With your phone", sent: "Sent", failed: "Failed", not_sent: "Not sent" };
  var PAUSES = {
    outside_window: "Paused: it is outside sending hours (6:00 am to 10:00 pm, Manila time). It goes on at 6:00 am.",
    daily_cap: "Paused: today's limit is reached. It goes on tomorrow morning.",
    phone_offline: "Paused: your phone is offline. It goes on when your phone is back online."
  };
  var NO_LINE = "Pair your phone in Settings → SMS Gateway to text many members.";
  /* In the combined Inbox (ClickUp z8uq9n1kk7) the phone is paired under this page's own Settings icon > SMS. */
  function noLine() { return words(NO_LINE); }
  /* The server's own sentences name the dashboard's menu too (blocked_message, end_message, reason_text, continue_blocked_message, a refusal's message). */
  function words(text) {
    var a = document.getElementById("pp-dash-store-inbox");
    return a && a.getAttribute("data-combined") === "1" ? String(text).replace("Settings → SMS Gateway", "Settings → SMS") : text;
  }
  var PAGE = 5; /* recipients per View step: the first 5, then 5 more at a time (the server pages with ?limit= and next) */

  function available(st) { return !!st && typeof st === "object" && st.available === true; }
  function num(n) { return typeof n === "number" && isFinite(n) ? Math.max(0, Math.floor(n)) : 0; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  function audienceName(a) { for (var i = 0; i < AUDIENCES.length; i++) if (AUDIENCES[i][0] === a) return AUDIENCES[i][1]; return AUDIENCES[0][1]; }
  /* The Audience cell of a history row (round 11): "All groups", or for a chosen audience the group names then the contact names, comma-separated
     (a contact is first and last name, else its masked number). Until the list endpoints send groups and contacts it is the plain "Chosen groups and contacts". */
  function audienceText(row) {
    var a = row && row.audience;
    if (a !== "pick") return audienceName(a);
    var out = [];
    (Array.isArray(row.groups) ? row.groups : []).forEach(function (g) { var n = g && typeof g.name === "string" ? g.name.trim() : ""; if (n) out.push(n); });
    (Array.isArray(row.contacts) ? row.contacts : []).forEach(function (c) {
      if (!c || typeof c !== "object") return;
      var n = [c.first_name, c.last_name].filter(function (x) { return typeof x === "string" && x.trim(); }).map(function (x) { return x.trim(); }).join(" ");
      if (!n && typeof c.mobile_masked === "string") n = c.mobile_masked.trim();
      if (n) out.push(n);
    });
    return out.length ? out.join(", ") : audienceName("pick");
  }
  /* The cell itself: one line with an ellipsis (like the Message column), the whole list in the title. */
  function audienceCell(h, row) {
    var t = audienceText(row), td = h("td", "ib-bk-aud", t);
    if (row && row.audience === "pick") td.setAttribute("title", t);
    return td;
  }
  /* "Will send to 95 members". */
  /* The groups left out of a count, [label, n] for each non-zero one. */
  function leftOut(lo) {
    var out = [];
    if (!lo || typeof lo !== "object") return out;
    LEFT_OUT.forEach(function (p) { var n = num(lo[p[0]]); if (n > 0) out.push([p[1], n]); });
    return out;
  }
  /* Always 160 and only the typed text (no store-name prefix, even from old data); null when the payload has no usable max_length. */
  function maxOf(x) { return x && typeof x.max_length === "number" && isFinite(x.max_length) && x.max_length > 0 ? 160 : null; }
  /* The counter for the owner's words, the same "N / 160" as New SMS and replies. */
  function roomLeft(len, max) {
    if (max === null || max === undefined) return "";
    return len + " / " + max;
  }
  var BRACE_MSG = "Only {first_name} can go inside { }.";
  function strayBrace(t) { var r = String(t).split("{first_name}").join(""); return r.indexOf("{") !== -1 || r.indexOf("}") !== -1; }
  /* What is wrong with a text before the server sees it, or ""; the same plain-SMS and no-link rules as inbox-sms.js. The server decides. */
  function problem(text, max) {
    var S = TEXT, m = max === undefined ? null : max;
    if (!S || !S.util || !S.util.problem) return "";
    /* The length is the text as typed ({first_name} is 12 characters); the plain-character and link check sees the placeholder as a name. */
    var t = String(text || "");
    if (m !== null && t.length > m) return S.util.problem(t, m);
    /* A { or } anywhere outside an exact {first_name} (lowercase) gets the same words the server sends, before the generic plain-character message. */
    if (strayBrace(t)) return BRACE_MSG;
    return S.util.problem(t.split("{first_name}").join("Maria"), null);
  }
  /* {first_name} (ClickUp z8uq9mjj05): the owner may put it in the text; the server fills in each person's first name at send. The counter counts
     it as typed (12 characters). These helpers are pure so they can be tested; firstNameKit() below builds the button and the example line. */
  var FIRST = "{first_name}";
  function hasFirstName(text) { return typeof text === "string" && text.indexOf(FIRST) !== -1; }
  /* Put `ins` in `text` over the selection start..end (the caret when they are equal). null when the result would be longer than max (null max: no limit). */
  function insertAt(text, start, end, ins, max) {
    var t = typeof text === "string" ? text : "", a = typeof start === "number" && isFinite(start) ? start : t.length, b = typeof end === "number" && isFinite(end) ? end : a;
    a = Math.min(Math.max(0, a), t.length); b = Math.min(Math.max(a, b), t.length);
    var out = t.slice(0, a) + ins + t.slice(b);
    if (typeof max === "number" && out.length > max) return null;
    return { text: out, caret: a + ins.length };
  }
  /* Squeeze runs of spaces to one, drop a space before , . ! ? ; : and trim. */
  function tidy(text) { return String(text).replace(/ {2,}/g, " ").replace(/ +([,.!?;:])/g, "$1").trim(); }
  /* The text with every {first_name} replaced by `name`, then tidied ("" is the no-name case). */
  /* True when the text is only {first_name} (and spaces): the server refuses it, but nothing is asked while the owner is still composing. */
  function onlyFirst(text) { var t = String(text || ""); return !!t.trim() && !t.split(FIRST).join("").trim(); }
  function fillExample(text, name) { return tidy(String(text).split(FIRST).join(name)); }
  /* The "+ First name" button and the two help lines of a message box. `o`: { ui, ta, max, onChange }. Returns { button, help, refresh }.
     The button puts {first_name} at the caret (over a selection), keeps focus with the caret after it, and calls onChange (the same as typing);
     it does nothing when the text would go over max. The help lines are shown only while the text has the placeholder and use textContent only. */
  function firstNameKit(o) {
    var ui = o.ui, ta = o.ta, max = o.max;
    var b = ui.btn("+ First name", "ghost", function () {
      var v = ta.value, a = typeof ta.selectionStart === "number" ? ta.selectionStart : v.length, e = typeof ta.selectionEnd === "number" ? ta.selectionEnd : a;
      var r = insertAt(v, a, e, FIRST, max === undefined ? null : max);
      if (!r) { if (ta.focus) ta.focus(); return; }
      ta.value = r.text;
      if (ta.focus) ta.focus();
      if (ta.setSelectionRange) ta.setSelectionRange(r.caret, r.caret); else { ta.selectionStart = r.caret; ta.selectionEnd = r.caret; }
      o.onChange();
    });
    b.classList.add("ib-fn"); b.setAttribute("title", "Put the person's first name in the text");
    var l2 = ui.h("div", "pm-hint ib-fn-help", ""), lo = ui.h("span", "ib-fn-outl", ""), lq = ui.h("p", "ib-fn-outq", "");
    l2.appendChild(lo); l2.appendChild(lq); l2.hidden = true;
    var help = ui.h("div", "ib-fn-lines", ""); help.setAttribute("aria-live", "polite"); help.appendChild(l2);
    function refresh() {
      var on = hasFirstName(ta.value);
      lo.textContent = on ? "Output:" : ""; lq.textContent = on ? fillExample(ta.value, "Maria") : "";
      l2.hidden = !on;
    }
    refresh();
    return { button: b, help: help, refresh: refresh };
  }
  /* "About 34 minutes left" from the server's seconds_left (an estimate); "" when it is not active. */
  function estimate(sec) {
    var s = num(sec);
    if (s <= 0) return "";
    if (s < 60) return "Less than a minute left";
    var m = Math.round(s / 60);
    if (m < 60) return "About " + plural(m, "minute", "minutes") + " left";
    var hr = Math.floor(m / 60), rest = m % 60;
    return "About " + plural(hr, "hour", "hours") + (rest ? " " + plural(rest, "minute", "minutes") : "") + " left";
  }
  function active(b) { return !!b && (b.state === "waiting" || b.state === "sending"); }
  function pauseText(b) { return b && active(b) && PAUSES[b.paused_reason] ? PAUSES[b.paused_reason] : ""; }
  function stateText(s) { return STATES[s] || "Waiting to start"; }
  function recipientState(s) { return RSTATES[s] || "Waiting"; }
  /* The mobile shown for a recipient: the API sends it masked; anything that is not is masked here so a full number never reaches the page. */
  function maskMobile(m) {
    var s = typeof m === "string" ? m : "";
    if (!s) return "";
    if (s.indexOf("*") >= 0) return s;
    var d = s.replace(/[^0-9+]/g, "");
    return d.length > 8 ? d.slice(0, 6) + "***" + d.slice(-4) : "***";
  }
  /* The words for a 'blocked' status: the server's message, with a safe fallback. */
  function blockedText(st) {
    if (!st || !st.blocked) return "";
    if (typeof st.blocked_message === "string" && st.blocked_message) return words(st.blocked_message);
    return st.blocked === "no_line" ? noLine() : "Texting many members is not available right now.";
  }
  /* The words for a call that did not go: the server's message, a field message, or a plain fallback; never an error code. */
  function refusal(res, fallback) {
    var d = res && res.data, f = d && d.fields, first = f ? f[Object.keys(f)[0]] : null;
    if (d && typeof d.message === "string" && d.message) return words(d.message);
    if (typeof first === "string" && first) return first;
    if (Array.isArray(first) && typeof first[0] === "string" && first[0]) return first[0];
    if (res && res.status === 0) return "We could not reach the server. Please try again.";
    return fallback || "That did not work. Please try again.";
  }
  /* The top line of a batch's View: the icon path and the plain words, by state ("Stopped by you on <date>"). The date is the one the state
     happened (stopped_at, finished_at), else the day it was created. */
  var CIRCLE = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"; /* the round frame of the dash's own state icons (inbox.js ICON.check and ICON.unans) */
  var HEAD_ICON = { stopped: CIRCLE + "M9.5 9.5h5v5h-5z", finished: CIRCLE + "M8 12l3 3 5-6", sending: CIRCLE + "M12 7v5l3 2", waiting: CIRCLE + "M12 7v5l3 2", ended: CIRCLE + "M12 7.5v5M12 16h.01" };
  function headline(b) {
    var st = b && b.state, d = when(st === "stopped" ? b.stopped_at || b.created_at : (st === "finished" || st === "ended") ? b.finished_at || b.stopped_at || b.created_at : b && b.created_at);
    var w = st === "stopped" ? "Stopped by you on " : st === "finished" ? "Finished on " : st === "sending" ? "Sending since " : st === "ended" ? "Ended on " : "Waiting to start since ";
    return w + d + (st === "ended" && typeof b.end_message === "string" && b.end_message ? ": " + words(b.end_message) : "");
  }
  function when(iso) {
    if (!iso) return "";
    try { return new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; }
  }
  function base(site) { return "/sites/" + site + "/inquiries/sms/bulk/"; }
  /* The one place the Continue sending route is named (STORE-BULK-CONTINUE, backend z8uq9mknk1): POST batches/{id}/continue/, the same call style as stop/. */
  var CONTINUE_PATH = "continue/";
  function continuePath(site, id) { return base(site) + "batches/" + encodeURIComponent(id) + "/" + CONTINUE_PATH; }
  /* The Continue sending button shows only on an Ended batch the API says can continue (can_continue: true); continue_count is how many texts it will send. */
  function canContinue(b) { return !!b && b.state === "ended" && b.can_continue === true; }
  /* CONTINUE-246: an Ended batch with texts left but can_continue not true shows the button disabled with the backend's reason under it. */
  var CONTINUE_NOT_NOW = "Continue sending is not possible right now.";
  function blockedContinue(b) { return !!b && b.state === "ended" && num(b.continue_count) > 0 && b.can_continue !== true; }
  function continueWhy(b) { return typeof b.continue_blocked_message === "string" && b.continue_blocked_message ? words(b.continue_blocked_message) : CONTINUE_NOT_NOW; }
  function continueQuestion(b) {
    var n = num(b && b.continue_count);
    return n > 0 ? "Continue sending " + plural(n, "text", "texts") + " from your phone?" : "Continue sending the texts that were not sent, from your phone?";
  }
  /* The ids of a pick (groups or contacts), for the audience and batch bodies. */
  function idsOf(list) { return list.map(function (x) { return x.id; }); }
  /* The contacts the picker offers (GET /sites/{id}/contacts/?q= results): { id, name, label (name and the MASKED mobile), optedOut }. A full number is never shown. */
  function contactItems(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (c) {
      if (!c || (typeof c.id !== "string" && typeof c.id !== "number") || c.id === "") return;
      var name = [c.first_name, c.last_name].map(function (x) { return typeof x === "string" ? x.trim() : ""; }).filter(Boolean).join(" ") || "Contact";
      var mob = maskMobile(c.mobile_masked);
      out.push({ id: c.id, name: name, label: mob ? name + " \u00B7 " + mob : name, optedOut: c.opted_out === true });
    });
    return out;
  }
  /* The groups the picker offers (GET /sites/{id}/contacts/groups/): { id, name, label (name and its count) }. */
  function groupItems(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (g) {
      if (!g || (typeof g.id !== "string" && typeof g.id !== "number") || g.id === "" || typeof g.name !== "string" || !g.name) return;
      out.push({ id: g.id, name: g.name, label: typeof g.count === "number" ? g.name + " (" + num(g.count) + ")" : g.name });
    });
    return out;
  }

  /* The button shows only when this answers a status with available:true. D.call: the host app's fetch. Resolves the status object, or null
     on a 404 (feature off), any error or a status that does not say available. */
  /* isLimited (the combined page only): a read refused for the hourly limit resolves {limited: its answer} instead of "not there". */
  function probe(D, site, isLimited) {
    return D.call("GET", base(site) + "status/", null, true).then(function (res) {
      if (isLimited && isLimited(res)) return { limited: res };
      return res && res.ok && available(res.data) ? res.data : null;
    }, function () { return null; });
  }

  /* ---------- the screen ---------- */

  /* The Bulk SMS tab (Coach Ed 2026-11-24, INBOX-FIX-7). Two views in the tab's own pane:
     "main": while a batch is sending, a progress card on top (the Site readiness card layout: title and state chip, a divider, rows) with Refresh and Stop sending;
             then the History card: a table (date, audience, sent / failed / not sent, status, message, a View button that opens the batch's details under its row),
             with a primary "Send Bulk SMS" button above the table, hidden while a batch is sending.
     "form": the compose form laid out like HQ's Bulk SMS page (the message and who gets it on the left, the rules on the right, then the check and confirm card).
     ui: { D, h, add, clear, btn, busy, icon, combo, newKey, site, say, gone() }. host: the tab's pane. */
  function screen(host, ui) {
    var D = ui.D, h = ui.h, add = ui.add, b0 = base(ui.site);
    var st = { view: "loading", status: null, audience: "all", needPick: true, pickG: [], pickC: [], groups: null, found: [], q: "", dlg: false, csrun: 0, ctimer: null, searching: false, searchErr: false, contactsOn: false, aud: null, audLoading: false, text: "", preview: null, prevErr: "",
      key: null, sure: false, sending: false, testing: false, testNote: "", err: "", note: "", timer: null, poll: null,
      hist: { items: [], next: null, loading: false, failed: false }, open: {}, cont: {}, dead: false, arun: 0, prun: 0 };
    var lim = root.NOInboxLimit && root.NOInboxLimit.keeper(); /* the combined page's read limit; null for every other store */

    function stop() { st.dead = true; if (lim) lim.stop(); closeDialog(false); if (st.timer) clearTimeout(st.timer); if (st.poll) clearTimeout(st.poll); if (st.ctimer) clearTimeout(st.ctimer); st.timer = st.poll = st.ctimer = null; }
    function gone() { stop(); ui.gone(); }
    function aliveRes(res) { return !st.dead && !(res && res.status === 401); }
    /* Results and server errors show as the dash toast (an error style for errors), never as a line under the buttons. */
    function toast(title, sub, kind) { if (D.toast) D.toast(title, sub || "", kind); }

    /* ----- reads ----- */
    function readStatus(then) {
      D.call("GET", b0 + "status/", null, true).then(function (res) {
        if (!aliveRes(res)) return;
        if (res.status === 404) { gone(); return; }
        if (lim && lim.hit(res)) {
          lim.later("status", function () { if (!st.dead) readStatus(then); });
          if (st.view === "loading" || st.view === "limited") { st.view = "limited"; st.why = lim.words(res); draw(); } else lim.say(res);
          return;
        }
        if (!res.ok || !res.data || typeof res.data !== "object" || res.data.available !== true) { if (st.view === "loading" || st.view === "limited") st.view = "failed"; draw(); return; }
        if (lim) lim.ok("status");
        st.status = res.data;
        if (st.view === "loading" || st.view === "failed" || st.view === "limited") st.view = "main";
        if (then) then(); else draw();
        schedulePoll();
        if (st.view === "form" && !active(st.status.active_batch) && !blockedText(st.status) && !st.aud && !st.audLoading) readAudience();
      });
    }
    /* While a batch is active the status is read again every 5 seconds (the progress card); the Refresh button reads it at once. */
    function schedulePoll(ms) {
      if (st.poll) { clearTimeout(st.poll); st.poll = null; }
      if (st.dead || !st.status || !active(st.status.active_batch)) return;
      st.poll = setTimeout(function () {
        st.poll = null;
        var was = st.status && st.status.active_batch;
        D.call("GET", b0 + "status/", null, true).then(function (res) {
          if (!aliveRes(res)) return;
          if (res.status === 404) { gone(); return; }
          if (lim && lim.hit(res)) { lim.say(res); schedulePoll(lim.WAIT); return; }
          if (res.ok && res.data && res.data.available === true) {
            if (lim) lim.ok("status");
            st.status = res.data;
            if (was && !active(res.data.active_batch)) { st.note = "Your last batch is done. See how it went in the history below."; st.aud = null; loadHistory(null, true); }
            if (st.view === "main" || st.view === "form") draw();
          }
          schedulePoll();
        });
      }, ms || 5000);
    }
    function picked() { return st.pickG.length + st.pickC.length > 0; }
    /* The audience body: all, or the chosen groups and contacts (ids only). */
    function audBody() { return st.audience === "pick" ? { audience: "pick", groups: idsOf(st.pickG), contacts: idsOf(st.pickC) } : { audience: "all" }; }
    function readAudience() {
      var run = ++st.arun;
      st.aud = null;
      /* nothing picked: no count, nothing to ask */
      if (st.needPick || (st.audience === "pick" && !picked())) { st.audLoading = false; drawCount(); return; }
      st.audLoading = true; drawCount();
      D.call("POST", b0 + "audience/", audBody(), true).then(function (res) {
        if (!aliveRes(res) || run !== st.arun) return;
        st.audLoading = false;
        if (res.status === 404) { gone(); return; }
        st.aud = res.ok && res.data && typeof res.data === "object" ? res.data : { failed: true };
        if (st.aud.failed) toast(refusal(res, "We could not count your contacts just now."), "", "error");
        if (document.getElementById("ib-bk-chips")) drawCount(); else draw(); /* the form is left as it is, so a dropdown stays open */
      });
    }
    /* Contacts are offered only while GET /sites/{id}/contacts/status/ answers; a 404 (STORE_CONTACTS_ENABLED off) or any error hides the option. */
    function readContacts() {
      D.call("GET", "/sites/" + ui.site + "/contacts/status/", null, true).then(function (res) {
        if (st.dead || !(res && res.ok && res.data && res.data.contacts === true)) return;
        st.contactsOn = true; if (st.view === "form") draw();
      });
    }
    function readGroups() {
      if (st.groups) return;
      st.groups = { list: [], loading: true, failed: false };
      var g0 = st.groups;
      D.call("GET", "/sites/" + ui.site + "/contacts/groups/", null, true).then(function (res) {
        if (st.dead || st.groups !== g0) return;
        g0.loading = false;
        if (res && res.ok && res.data) g0.list = groupItems(Array.isArray(res.data) ? res.data : res.data.results || res.data.items); else g0.failed = true;
        var sel = document.getElementById("ib-bk-to"); if (sel) { fillSend(sel); if (sel.ibRedraw) sel.ibRedraw(); }
        drawChips();
      });
    }
    /* The contact search: at least two characters, 300 ms after the last key, only the newest answer is used. Until that answer is in, the list says
       "Searching..." (INBOX-FIX-9 F7: it used to say "No groups or contacts found" for the 300 ms and the round trip, so a name that exists looked missing);
       a search that failed says so instead of an empty list. */
    function searchContacts(raw) {
      if (st.ctimer) clearTimeout(st.ctimer);
      var q = String(raw || "").trim(), run = ++st.csrun, sel = document.getElementById("ib-bk-to");
      st.searchErr = false;
      if (q.length < 2) { st.found = []; st.searching = false; if (sel) { fillSend(sel); sel.ibRedraw(); } return; }
      st.searching = true; st.found = []; /* the last query's contacts are not shown under the new one */
      if (sel) { fillSend(sel); sel.ibRedraw(); }
      st.ctimer = setTimeout(function () {
        st.ctimer = null;
        D.call("GET", "/sites/" + ui.site + "/contacts/?q=" + encodeURIComponent(q), null, true).then(function (res) {
          if (st.dead || run !== st.csrun || (res && res.status === 401)) return;
          st.searching = false; st.searchErr = !(res && res.ok && res.data);
          st.found = st.searchErr ? [] : contactItems(res.data.results);
          var s2 = document.getElementById("ib-bk-to"); if (s2) { fillSend(s2); s2.ibRedraw(); }
        });
      }, 300);
    }
    function emptyText(q) {
      if (!st.contactsOn) return "No groups or contacts found.";
      if (String(q || "").trim().length < 2) return "Type at least 2 letters of a name or number";
      if (st.searching) return "Searching\u2026";
      return st.searchErr ? "We could not search just now. Please try again." : "No groups or contacts found.";
    }
    /* ONE dropdown for who gets it (Coach Ed 2026-11-24 round 9): "All groups" first and selected by default, then the groups, then the contacts
       found by the search, mixed in one list. The first (blank) option is the grey placeholder shown once something is picked. Values: "all", "g:<id>", "c:<id>". */
    function fillSend(sel) {
      while (sel.firstChild) sel.removeChild(sel.firstChild);
      var q = String(st.q || "").trim().toLowerCase();
      sel.appendChild(D.el("option", { value: "" }, st.needPick ? "Choose who gets it" : "Add a group or contact"));
      if (!q || "all groups".indexOf(q) >= 0) sel.appendChild(D.el("option", { value: "all" }, "All groups"));
      ((st.groups && st.groups.list) || []).forEach(function (g) {
        if (st.pickG.some(function (x) { return x.id === g.id; })) return;
        if (q && g.label.toLowerCase().indexOf(q) < 0) return;
        sel.appendChild(D.el("option", { value: "g:" + g.id, "data-tag": "Group" }, g.label));
      });
      st.found.forEach(function (c) {
        if (st.pickC.some(function (x) { return x.id === c.id; })) return;
        var o = D.el("option", { value: "c:" + c.id, "data-tag": c.optedOut ? "Contact \u00B7 No texts" : "Contact" }, c.label); sel.appendChild(o);
      });
      sel.value = ""; /* All groups shows as a chip under the input, so the input keeps its placeholder */
    }
    /* The picks changed: the audience follows them (none left: All groups), show the chips, ask for the count again and for a new confirm. */
    function pickChanged(explicitAll) {
      st.audience = picked() ? "pick" : "all"; st.needPick = !picked() && explicitAll !== true; st.q = ""; st.key = null; st.err = "";
      var sel = document.getElementById("ib-bk-to"); if (sel) { fillSend(sel); if (sel.ibSync) sel.ibSync(); }
      drawChips(); readAudience(); fieldErr();
    }
    /* The chips under the Send to input. While All groups is chosen: its chip (count, with a remove) then every group as a display-only chip
       (no remove, labelled "Name (count)" from the group's own count; the name alone when the list has none); otherwise the chosen groups and contacts, each with a remove. Group labels carry their count when the list has one. */
    function allChosen() { return !st.needPick && !picked(); }
    function chip(label, onRemove, name) {
      var c = h("span", "ib-bk-pchip"); c.appendChild(h("span", "", label));
      if (onRemove) {
        var x = h("button", "ib-bk-pchip-x", "\u00D7"); x.setAttribute("type", "button"); x.setAttribute("aria-label", "Remove " + name);
        x.addEventListener("click", onRemove); c.appendChild(x);
      }
      return c;
    }
    function drawChips() {
      var box = document.getElementById("ib-bk-chips"); if (!box) return;
      ui.clear(box);
      if (allChosen()) {
        var n = st.aud && !st.aud.failed && typeof st.aud.will_send === "number" ? " (" + num(st.aud.will_send) + ")" : "";
        box.appendChild(chip("All groups" + n, function () { pickChanged(); }, "All groups"));
        ((st.groups && st.groups.list) || []).forEach(function (g) { box.appendChild(chip(g.label || g.name, null)); });
        return;
      }
      st.pickG.map(function (it) { return [it, st.pickG, "group"]; }).concat(st.pickC.map(function (it) { return [it, st.pickC, "contact"]; })).forEach(function (t) {
        var it = t[0];
        box.appendChild(chip(it.label || it.name, function () { var arr = t[1]; arr.splice(arr.indexOf(it), 1); pickChanged(); }, it.name || "this " + t[2]));
      });
    }
    /* The preview and its inline error: 400 ms after the last key. A 422 (a web link, a character, too long) shows on the field. */
    function schedulePreview() {
      if (st.timer) clearTimeout(st.timer);
      st.timer = setTimeout(function () {
        st.timer = null;
        var t = st.text.trim(), run = ++st.prun;
        if (!t || onlyFirst(t)) { st.preview = null; st.prevErr = ""; drawPreview(); return; }
        D.call("POST", b0 + "preview/", { text: t }, true).then(function (res) {
          if (!aliveRes(res) || run !== st.prun) return;
          if (res.status === 404) { gone(); return; }
          if (res.ok && res.data && typeof res.data.text === "string") { st.preview = res.data; st.prevErr = ""; }
          else { st.preview = null; st.prevErr = refusal(res, "This text cannot be sent."); }
          drawPreview();
        });
      }, 400);
    }

    /* ----- pieces ----- */
    function note(text, warn) {
      var n = h("p", "ib-note" + (warn ? "" : " ib-note-info")); n.setAttribute("role", "status");
      n.appendChild(ui.icon(warn ? "M12 3l10 18H2zM12 10v5M12 18h.01" : "M4 5h16v11H9l-5 4z")); n.appendChild(h("span", "", text));
      return n;
    }
    function lines(b) {
      var out = h("div", "ib-bk-lines");
      if (b.text) out.appendChild(h("p", "ib-bk-text", b.text));
      var lo = leftOut(b.left_out);
      if (lo.length) {
        var ul = h("ul", "ib-bk-left");
        lo.forEach(function (p) { ul.appendChild(h("li", "", p[0] + ": " + p[1])); });
        out.appendChild(h("p", "pm-hint", "Left out of this batch:")); out.appendChild(ul);
      }
      return out;
    }
    /* A dash card: the title (and an optional chip or button at its right), a divider, then the body. */
    function dcard(id, title, side) {
      var c = h("section", "dash-card ib-bk-dc"); c.setAttribute("aria-labelledby", id);
      var t = h("h2", "", title); t.setAttribute("id", id);
      c.appendChild(add(h("div", "ib-bk-dh"), t, side || null));
      return c;
    }
    function costLine(s) { return typeof s.cost_note === "string" && s.cost_note ? h("p", "ib-bk-will ib-fn-hint ib-bk-cost", s.cost_note) : h("span", ""); }

    /* ----- drawing ----- */
    function draw() {
      if (st.dead) return;
      if (dlgKey) closeDialog(false); /* a redraw wipes the pane, and the dialog with it */
      ui.clear(host); host.classList.remove("is-hide-phone"); host.setAttribute("aria-label", "Bulk SMS");
      var body = h("div", "ib-bk ib-bk-page"); body.setAttribute("tabindex", "-1"); host.appendChild(body);
      if (st.view === "loading") { body.appendChild(h("p", "pm-meta ib-loading", "Opening…")); return; }
      if (st.view === "limited") {
        body.appendChild(h("p", "pm-meta", st.why));
        body.appendChild(ui.btn("Try again", "primary", function (b) { ui.busy(b, true); st.view = "loading"; readStatus(); }));
        return;
      }
      if (st.view === "failed") {
        body.appendChild(h("p", "pm-meta", "We could not open this screen just now. Nothing was sent."));
        body.appendChild(ui.btn("Try again", "primary", function (b) { ui.busy(b, true); st.view = "loading"; readStatus(); }));
        return;
      }
      if (st.view === "form" && !active(st.status.active_batch)) { drawForm(body); return; }
      st.view = "main";
      drawMain(body);
    }
    function drawMain(body) {
      var s = st.status, running = active(s.active_batch);
      if (st.note) body.appendChild(note(st.note, false));
      var blocked = blockedText(s);
      if (blocked) {
        body.appendChild(note(blocked, true));
      }
      if (running) { body.appendChild(progressCard(s.active_batch)); body.appendChild(costLine(s)); }
      /* the History card; its Send Bulk SMS button is hidden while a batch is sending (and while the line is blocked) */
      var side = null;
      if (!running && !blocked) { side = ui.btn("Send Bulk SMS", "primary", function () { openForm(); }); side.setAttribute("id", "ib-bk-send"); }
      /* B1-B3: no outer card; the title and the button sit above the table, in one row; only the table box is the card */
      var card = h("section", "ib-bk-dc ib-bk-histsec"); card.setAttribute("aria-labelledby", "ib-bk-h-hist");
      var ht = h("h2", "", "Bulk SMS history"); ht.setAttribute("id", "ib-bk-h-hist");
      card.appendChild(add(h("div", "ib-bk-dh"), ht, side || null));
      card.setAttribute("id", "ib-bk-hist");
      body.appendChild(card);
      drawHistory(card, running ? s.active_batch.id : "");
    }

    /* The progress card (the Site readiness card layout): the title and the state chip, a divider, the rows. Refresh instead of View; Stop sending kept. */
    function progressCard(b) {
      var chip = h("span", "ib-bk-chip is-" + (b.state || "waiting"), stateText(b.state));
      var card = dcard("ib-bk-h-run", "Sending now", chip); card.classList.add("ib-bk-run"); card.setAttribute("id", "ib-bk-progress");
      var total = num(b.size), done = num(b.sent) + num(b.failed) + num(b.not_sent);
      var bar = h("div", "ib-bk-bar2"); bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", String(total));
      bar.setAttribute("aria-valuenow", String(Math.min(done, total))); bar.setAttribute("aria-label", "Texts handled so far");
      var fill = h("span", ""); fill.setAttribute("style", "width:" + (total ? Math.min(100, Math.round(done / total * 100)) : 0) + "%"); bar.appendChild(fill);
      card.appendChild(bar);
      var pr = h("p", "ib-bk-prog"); pr.appendChild(h("strong", "ib-bk-sentl", "Sent " + num(b.sent) + " of " + total));
      var e = estimate(b.seconds_left); if (e) pr.appendChild(h("span", "ib-bk-est", e));
      card.appendChild(pr);
      var p = pauseText(b); if (p) { var pn = note(p, true); pn.setAttribute("id", "ib-bk-pause"); card.appendChild(pn); }
      var err = h("p", "field-err", st.err); err.setAttribute("role", "alert"); err.hidden = !st.err; card.appendChild(err);
      var rf = ui.btn("Refresh", "ghost", function (x) { refreshNow(x); }, "M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4"); rf.setAttribute("id", "ib-bk-refresh");
      var stopBtn = ui.btn("Stop sending", "ghost", function (x) { stopBatch(b, x); }); stopBtn.setAttribute("id", "ib-bk-stop");
      card.appendChild(add(h("div", "ib-bk-foot"), rf, stopBtn));
      return card;
    }
    function refreshNow(x) {
      ui.busy(x, true);
      var was = st.status && st.status.active_batch;
      D.call("GET", b0 + "status/", null, true).then(function (res) {
        if (!aliveRes(res)) return;
        if (res.status === 404) { gone(); return; }
        if (res.ok && res.data && res.data.available === true) {
          st.status = res.data;
          if (was && !active(res.data.active_batch)) { st.note = "Your last batch is done. See how it went in the history below."; st.aud = null; }
          loadHistory(null, true, true); draw(); schedulePoll(); return;
        }
        ui.busy(x, false);
        if (lim && lim.hit(res)) { lim.say(res, true); schedulePoll(lim.WAIT); }
      });
    }
    function stopBatch(b, x) {
      ui.busy(x, true); st.err = "";
      D.call("POST", b0 + "batches/" + encodeURIComponent(b.id) + "/stop/", null, true).then(function (res) {
        if (!aliveRes(res)) return;
        if (res.status === 404) { gone(); return; }
        if (!res.ok) { toast(refusal(res, "We could not stop it. Please try again."), "", "error"); /* not_running: it ended on its own; read again */ if (res.status === 409) { st.aud = null; readStatus(); return; } draw(); return; }
        ui.say("Sending stopped.");
        st.note = "Sending was stopped. Texts already with your phone may still go out."; st.aud = null;
        st.status.active_batch = null; answered(Object.assign({}, b, { state: "stopped" }, res.data && res.data.id ? res.data : null)); if (lim) draw();
        readStatus(); loadHistory(null, true);
      });
    }

    /* ----- the compose form (HQ's Bulk SMS layout: the form and the rules side by side, then Check and confirm) ----- */
    function openForm() { st.view = "form"; st.err = ""; st.note = ""; st.aud = null; st.audience = "all"; st.needPick = true; st.pickG = []; st.pickC = []; st.found = []; st.searching = false; st.searchErr = false; st.q = ""; st.dlg = false; draw(); readAudience(); }
    function closeForm() { st.view = "main"; st.err = ""; draw(); }
    function drawForm(body) {
      var s = st.status;
      var cols = h("div", "ib-bk-cols");
      var main = h("div", "ib-bk-colmain"), aside = h("div", "ib-bk-aside");
      var blocked = blockedText(s);
      if (blocked) {
        main.appendChild(note(blocked, true));
        main.appendChild(ui.btn("Back to history", "ghost", function () { closeForm(); }));
        cols.appendChild(main); body.appendChild(cols); return;
      }
      if (s.phone_online === false) main.appendChild(note("Your texting phone is offline. Texts wait until it is back online.", true));
      var card = dcard("ib-bk-h-new", "New batch: write the text and choose who gets it"); card.classList.add("ib-bk-formcard");
      card.appendChild(form(s));
      main.appendChild(card);
      main.appendChild(costLine(s));
      var rules = h("section", "dash-card ib-bk-rules"); rules.setAttribute("aria-labelledby", "ib-bk-h-rules");
      var rh = h("h2", "", "How bulk sending works"); rh.setAttribute("id", "ib-bk-h-rules"); rules.appendChild(rh);
      var ul = h("ul", "ib-bk-left");
      ["One text for every contact in your groups.", "No web links.", "Contacts who replied STOP are skipped.", "Sending runs from 6:00 am to 10:00 pm, Manila time.",
        typeof s.left_today === "number" && typeof s.daily_limit === "number" ? "Bulk texts left today: " + num(s.left_today) + " of " + num(s.daily_limit) + "." : ""].forEach(function (t2) { if (t2) ul.appendChild(h("li", "", t2)); });
      rules.appendChild(ul); aside.appendChild(rules);
      add(cols, main, aside); body.appendChild(cols);
      drawChips(); drawCount(); drawPreview();
      if (st.contactsOn) readGroups();
    }
    function form(s) {
      var wrap = h("div", "ib-bk-form");
      var max = maxOf(s);
      /* 1. who: ONE house dropdown listing All groups, the groups and the contacts; the picks show as chips (Ruling D1: All groups first and the default) */
      var fs = h("div", "pm-field ib-bk-sendto");
      var l1 = h("label", "pm-label", "Send to"); l1.setAttribute("for", "ib-bk-to"); fs.appendChild(l1);
      var sel = D.el("select", { "class": "ib-input", id: "ib-bk-to" });
      fillSend(sel); fs.appendChild(sel);
      var ch = h("div", "ib-bk-chips"); ch.setAttribute("id", "ib-bk-chips"); fs.appendChild(ch);
      wrap.appendChild(fs);
      sel.addEventListener("change", function () {
        var v = sel.value; if (!v) return;
        if (v === "all") { st.pickG = []; st.pickC = []; pickChanged(true); return; }
        var id = v.slice(2), g;
        if (v.indexOf("g:") === 0) { g = ((st.groups && st.groups.list) || []).filter(function (x) { return String(x.id) === id; })[0]; if (g) st.pickG.push(g); }
        else { g = st.found.filter(function (x) { return String(x.id) === id; })[0]; if (g) st.pickC.push(g); }
        if (g) pickChanged();
      });
      ui.combo(sel, "Send to", { blankEmpty: true, remote: function (q) { st.q = String(q || ""); fillSend(sel); sel.ibRedraw(); if (st.contactsOn) searchContacts(q); },
        emptyText: emptyText });
      /* Closing the box after typing without picking shows the current choice again (All groups, or the chips). */
      var wrapEl = sel.parentNode, inEl = wrapEl.all ? wrapEl.all(function (n) { return n.tagName === "INPUT"; })[0] : wrapEl.querySelector("input");
      function resetQ() { if (!st.q) return; st.q = ""; fillSend(sel); if (sel.ibSync) sel.ibSync(); }
      if (inEl) inEl.addEventListener("keydown", function (e) { if (e.key === "Escape" || e.key === "Tab") resetQ(); });
      function onOut(e) {
        if (!document.getElementById("ib-bk-to")) { document.removeEventListener("click", onOut); return; }
        if (wrapEl.contains && wrapEl.contains(e.target)) return;
        resetQ();
      }
      document.addEventListener("click", onOut);
      /* 2. the text */
      var f3 = h("div", "pm-field");
      var l3 = h("label", "pm-label", "Message"); l3.setAttribute("for", "ib-bk-t"); var lrow = h("div", "ib-fn-row"); lrow.appendChild(l3); f3.appendChild(lrow);
      var ta = h("textarea", "pm-input ib-ta"); ta.setAttribute("id", "ib-bk-t"); ta.setAttribute("rows", "4"); ta.setAttribute("aria-describedby", "ib-bk-c ib-bk-e");
      if (max !== null) ta.setAttribute("maxlength", String(max + 40));
      ta.value = st.text; f3.appendChild(ta); wrap.appendChild(f3);
      var count = h("span", "ib-count" + (max !== null && st.text.length > max ? " is-over" : ""), roomLeft(st.text.length, max)); count.setAttribute("id", "ib-bk-c");
      var err = h("p", "field-err", ""); err.setAttribute("id", "ib-bk-e"); err.setAttribute("role", "alert"); err.hidden = true;
      wrap.appendChild(err);
      var kit = firstNameKit({ ui: ui, ta: ta, max: max, onChange: function () { changed(); } });
      lrow.appendChild(kit.button);
      wrap.appendChild(add(h("div", "ib-rfoot"), h("span", "ib-bk-will ib-fn-hint", "Press + First name to greet each person by name"), add(h("span", "ib-cntgrp"), count)));
      wrap.appendChild(kit.help);
      function changed() {
        st.text = ta.value; st.err = ""; st.testNote = ""; st.key = null; st.preview = null; st.prevErr = "";
        count.textContent = roomLeft(ta.value.length, max); count.classList.toggle("is-over", max !== null && ta.value.length > max);
        kit.refresh(); fieldErr(); drawPreview(); schedulePreview();
      }
      ta.addEventListener("input", changed);
      /* 3. exactly two buttons; nothing is written below them (results and errors are toasts) */
      var t = ui.btn("Send Test SMS", "ghost", function (x) { sendTest(x); }); t.setAttribute("id", "ib-bk-test");
      var go = ui.btn("Start Sending", "primary", function () { openDialog(); }); go.setAttribute("id", "ib-bk-go");
      wrap.appendChild(add(h("div", "ib-bk-actions"), add(h("div", "ib-bk-btns"), t, go)));
      return wrap;
    }
    function textProblem() {
      var s = st.status, max = s ? maxOf(s) : null;
      return problem(st.text, max) || st.prevErr;
    }
    function fieldErr() {
      var e = document.getElementById("ib-bk-e"); if (!e) return;
      var p = st.err || textProblem(); e.textContent = p; e.hidden = !p;
    }
    function textOk() { return !!st.text.trim() && !textProblem(); }

    function drawCount() { drawChips(); drawPreview(); } /* the chips carry the counts; there is no "Will send to" line */
    function drawPreview() {
      fieldErr();
      var ok = textOk() && !!st.preview, tb = document.getElementById("ib-bk-test"), go = document.getElementById("ib-bk-go");
      if (tb) tb.disabled = !ok || st.needPick || st.testing;
      if (go) go.disabled = !ok || !readyCount() || st.sending;
    }
    function readyCount() { return !!st.aud && !st.aud.failed && !st.audLoading && num(st.aud.will_send) > 0; }
    /* Start Sending asks once more in a modal (INBOX-FIX-9 F1), built like the Add contact dialog: a scrim over the page, a card with a title, the
       question and exactly two buttons, Back and Yes, send. Escape and a click on the scrim are Back; Tab stays inside; focus goes to Back on open
       and back to Start Sending when it is closed without sending. */
    var dlgKey = null;
    function closeDialog(returnFocus) {
      var d = document.getElementById("ib-bk-dlg"); if (d && d.parentNode) d.parentNode.removeChild(d);
      if (dlgKey) { document.removeEventListener("keydown", dlgKey); dlgKey = null; }
      st.dlg = false;
      if (returnFocus) { var go = document.getElementById(st.dlgRet || "ib-bk-go"); if (go && go.focus) go.focus(); }
      st.dlgRet = null;
    }
    function openDialog() {
      if (st.sending || !readyCount() || !textOk() || !st.preview || document.getElementById("ib-bk-dlg")) return;
      var n = num(st.aud.will_send);
      showDialog("Start sending?", "Send to " + (st.audience === "pick" ? plural(n, "recipient", "recipients") : plural(n, "contact", "contacts")) + " from your phone?", "Yes, send", "ib-bk-go",
        function (x) { confirmSend(x, n); });
    }
    /* The one confirm dialog (Back and the yes button): Start sending and Continue sending both use it. retId is the button focus goes back to on Back. */
    function showDialog(title, question, yesLabel, retId, onYes) {
      if (document.getElementById("ib-bk-dlg")) return;
      st.dlgRet = retId;
      var back = ui.btn("Back", "ghost", function () { closeDialog(true); }); back.setAttribute("id", "ib-bk-dlg-back");
      var yes = ui.btn(yesLabel, "primary", function (x) { closeDialog(false); onYes(x); }); yes.setAttribute("id", "ib-bk-dlg-go");
      var over = h("div", "ib-bk-dlg"); over.setAttribute("id", "ib-bk-dlg");
      var box = h("div", "ib-bk-dlg-box"); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "ib-bk-dlg-h"); box.setAttribute("aria-describedby", "ib-bk-dlg-t");
      var ttl = h("h2", "ib-bk-dlg-h", title); ttl.setAttribute("id", "ib-bk-dlg-h");
      var q = h("p", "ib-bk-dlg-t", question); q.setAttribute("id", "ib-bk-dlg-t");
      add(box, ttl, q, add(h("div", "ib-bk-dlg-btns"), back, yes));
      over.appendChild(box);
      over.addEventListener("click", function (e) { if (e.target === over) closeDialog(true); });
      dlgKey = function (e) {
        if (e.key === "Escape") { e.preventDefault(); closeDialog(true); return; }
        if (e.key !== "Tab") return;
        var items = [back, yes].filter(function (b) { return !b.disabled; }), now = document.activeElement;
        if (!items.length) return;
        var first = items[0], last = items[items.length - 1];
        if (e.shiftKey && (now === first || items.indexOf(now) === -1)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (now === last || items.indexOf(now) === -1)) { e.preventDefault(); first.focus(); }
      };
      document.addEventListener("keydown", dlgKey);
      host.appendChild(over); st.dlg = true; if (back.focus) back.focus();
    }
    /* Continue sending: ask once, POST, say the result in the toast, then read the history, the open detail and the status again so the row's state and counts refresh in place. */
    function continueButton(b) {
      var c = ui.btn("Continue sending", "primary", function () { askContinue(b); });
      c.classList.add("ib-bk-cont"); c.setAttribute("data-batch", b.id); c.setAttribute("id", "ib-bk-cont-" + b.id);
      if (st.cont[b.id]) c.disabled = true;
      return c;
    }
    /* The disabled Continue sending (aria-disabled, not the native attribute, so it keeps focus) and the one muted line saying why; clicking does nothing. */
    function blockedContinueBox(b, cls, id) {
      var c = ui.btn("Continue sending", "primary", function () {});
      c.classList.add("ib-bk-cont-off"); c.setAttribute("data-batch", b.id); c.setAttribute("id", id);
      c.setAttribute("aria-disabled", "true"); c.setAttribute("aria-describedby", id + "-why");
      var why = h("p", "pm-meta ib-bk-why", continueWhy(b)); why.setAttribute("id", id + "-why");
      return [c, why];
    }
    function askContinue(b) {
      if (st.cont[b.id]) return;
      showDialog("Continue sending?", continueQuestion(b), "Yes, continue", "ib-bk-cont-" + b.id, function () { doContinue(b); });
    }
    function doContinue(b) {
      if (st.cont[b.id]) return;
      st.cont[b.id] = true; draw();
      D.call("POST", continuePath(ui.site, b.id), null, true).then(function (res) {
        delete st.cont[b.id];
        if (!aliveRes(res)) return;
        if (res.status === 404 && !(res.data && res.data.code)) { /* the route or the feature is off */ gone(); return; }
        if (!res.ok) {
          toast(refusal(res, "We could not continue sending. Please try again."), "", "error");
          if (res.status === 409) { refreshAll(); return; } /* it already moved on: read the new state */
          draw(); return;
        }
        var n = num(b.continue_count);
        toast("Sending continued.", n > 0 ? plural(n, "text goes", "texts go") + " out from your phone." : "Your texts go out from your phone."); ui.say("Sending continued.");
        st.aud = null;
        if (lim) {
          var on = Object.assign({}, b, { state: "waiting" }, res.data && res.data.id ? res.data : null, { can_continue: false });
          answered(on); if (active(on)) { st.status.active_batch = on; schedulePoll(); }
          draw();
        }
        refreshAll();
      });
    }
    function refreshAll() {
      Object.keys(st.open).forEach(function (id) { var o = st.open[id]; st.open[id] = { batch: o.batch, results: [], next: null, loading: true, failed: false }; loadDetail(id, null); });
      readStatus(); loadHistory(null, true);
    }
    function sendTest(x) {
      if (st.testing || !textOk() || st.needPick) return;
      st.testing = true; st.testNote = ""; ui.busy(x, true);
      D.call("POST", b0 + "test/", { text: st.text.trim(), idempotency_key: ui.newKey() }, true).then(function (res) {
        st.testing = false;
        if (!aliveRes(res)) return;
        if (res.status === 404) { gone(); return; }
        var tb = document.getElementById("ib-bk-test");
        if (tb) ui.busy(tb, false);
        if (res.ok) { toast("A test text is on its way to your phone.", "It counts as one of today's texts."); ui.say("Test text is on its way."); return; }
        toast(refusal(res, "The test text could not be sent."), "", "error");
      });
    }
    function confirmSend(x, n) {
      if (st.sending) return;
      var key = st.key || ui.newKey(); st.key = key; st.sending = true; st.err = ""; ui.busy(x, true);
      D.call("POST", b0 + "batches/", Object.assign(audBody(), { text: st.text.trim(), idempotency_key: key, confirm: true, expected_count: n }), true).then(function (res) {
        st.sending = false;
        if (!aliveRes(res)) return;
        if (res.status === 404) { gone(); return; }
        if (!res.ok) {
          if (res.status !== 0) st.key = null; /* a lost answer keeps the key so nothing is sent twice */
          var code = res.data && res.data.code;
          /* The count moved since the owner looked (D.call keeps only the code and the message): say so, read it again, ask for a new tick. */
          if (res.status === 409 && code === "audience_changed") { toast(refusal(res, "Your contact count changed. Check the new count and send again."), "", "error"); readAudience(); return; }
          if (res.status === 409) { toast(refusal(res), "", "error"); st.view = "main"; readStatus(); return; }
          var ff = res.data && res.data.fields;
          if (ff && ff.text) { st.err = refusal(res, "This text cannot be sent."); draw(); fieldErr(); return; } /* a message error stays on the message field */
          toast(refusal(res, "The batch could not be started."), "", "error"); draw(); return;
        }
        st.key = null; st.text = ""; st.preview = null; st.prevErr = ""; st.testNote = ""; st.note = ""; st.aud = null;
        st.status.active_batch = res.data; st.view = "main"; answered(res.data);
        toast("Sending started.", "Your texts go out from your phone."); ui.say("Sending started.");
        draw(); schedulePoll(); loadHistory(null, true);
      });
    }

    /* ----- history: the table and the details that open under a row ----- */
    /* Combined page only: the batch just sent, stopped or continued is shown in its new state at once, also when the reads that follow are refused. */
    function answered(row) {
      if (!lim) return;
      lim.hush();
      if (row && row.id) st.hist.items = lim.put(st.hist.items, row, function () { return true; });
    }
    function loadHistory(cursor, reset, pressed) {
      var shown = st.hist;
      /* combined page: the rows shown (with what was just answered) stay while the history is read again */
      if (reset) st.hist = { items: lim ? shown.items : [], next: lim ? shown.next : null, loading: true, failed: false };
      var h0 = st.hist; h0.loading = true; h0.failed = false;
      D.call("GET", b0 + "batches/?limit=20" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""), null, true).then(function (res) {
        if (!aliveRes(res) || st.hist !== h0) return;
        if (res.status === 404) { gone(); return; }
        h0.loading = false;
        if (lim && lim.hit(res)) {
          h0.failed = true; h0.why = lim.words(res); h0.reread = reset; if (h0.items.length) lim.say(res, pressed);
          lim.later("history", function () { if (!st.dead && st.hist === h0) loadHistory(cursor, reset); });
        } else if (!res.ok || !res.data) { h0.failed = true; if (lim && reset) { h0.items = []; h0.next = null; } }
        else { if (lim) lim.ok("history"); var got = Array.isArray(res.data.items) ? res.data.items : []; h0.items = lim && reset ? got : h0.items.concat(got); h0.next = res.data.next_cursor || null; }
        if (st.view === "main") draw();
      });
    }
    function drawHistory(card, hideId) {
      var hs = st.hist;
      var items = hs.items.filter(function (b) { return !hideId || b.id !== hideId; }); /* the running batch has its own card above */
      if (hs.failed && !hs.items.length) { card.appendChild(h("p", "pm-meta", hs.why || "We could not load your batches just now.")); card.appendChild(ui.btn("Try again", "primary", function () { loadHistory(null, true); draw(); })); return; }
      if (hs.loading && !hs.items.length) { card.appendChild(h("p", "pm-meta ib-loading", "Loading…")); return; }
      if (!items.length) { card.appendChild(h("p", "pm-meta", "No batches yet.")); return; }
      var box = h("div", "ib-bk-tbox"), tbl = h("table", "ib-bk-table");
      var head = h("tr", "");
      ["Date", "Audience", "Sent / Failed / Not sent", "Status", "Message", ""].forEach(function (t, i) { var th = h("th", i === 5 ? "ib-bk-th-act" : "", t); th.setAttribute("scope", "col"); if (i === 5) th.appendChild(h("span", "bl-sr", "Details")); head.appendChild(th); });
      tbl.appendChild(add(h("thead", ""), head));
      var tb = h("tbody", "");
      items.forEach(function (b) {
        var open = !!st.open[b.id], cont = canContinue(b), tr = h("tr", "ib-bk-tr" + (open ? " is-open" : "") + (cont ? " has-cont" : ""));
        tr.appendChild(h("td", "ib-bk-when", when(b.created_at)));
        tr.appendChild(audienceCell(h, b));
        tr.appendChild(h("td", "ib-bk-nums", num(b.sent) + " / " + num(b.failed) + " / " + num(b.not_sent)));
        var sc = h("td", ""); sc.appendChild(h("span", "ib-bk-chip is-" + (b.state || "waiting"), stateText(b.state))); tr.appendChild(sc);
        tr.appendChild(h("td", "ib-bk-rtext", b.text || ""));
        var ac = h("td", "ib-bk-act"), v = ui.btn(open ? "Hide" : "View", "ghost", function () { toggle(b); });
        v.classList.add("ib-bk-view"); v.setAttribute("aria-expanded", open ? "true" : "false"); v.setAttribute("aria-controls", "ib-bk-d-" + b.id); v.setAttribute("data-batch", b.id);
        if (cont) { var wrap = h("span", "ib-bk-acts"); add(wrap, continueButton(b), v); ac.appendChild(wrap); }
        else if (blockedContinue(b)) { var bc = blockedContinueBox(b, "", "ib-bk-cont-off-" + b.id), wr2 = h("span", "ib-bk-acts"); add(wr2, bc[0], v); ac.appendChild(wr2); ac.appendChild(bc[1]); }
        else ac.appendChild(v);
        tr.appendChild(ac); tb.appendChild(tr);
        if (open) {
          var dr = h("tr", "ib-bk-dr"), td = h("td", ""); td.setAttribute("colspan", "6"); td.setAttribute("id", "ib-bk-d-" + b.id);
          var dw = h("div", "ib-bk-dwrap"); drawDetail(dw, st.open[b.id]); td.appendChild(dw); dr.appendChild(td); tb.appendChild(dr);
        }
      });
      tbl.appendChild(tb); box.appendChild(tbl); card.appendChild(box);
      if (hs.next) card.appendChild(ui.btn("Show more", "ghost", function (x) { ui.busy(x, true); loadHistory(hs.next, false, true); }));
      else if (hs.failed && !hs.reread) card.appendChild(h("p", "pm-meta", "We could not load more.")); /* a refused re-read of the rows shown asked for no more */
    }
    function toggle(b) {
      /* One batch open at a time (round 10): opening another discards the previous detail (a late load of it finds st.open changed and does nothing); Hide closes. */
      if (st.open[b.id]) { st.open = {}; draw(); return; }
      st.open = {};
      st.open[b.id] = { batch: b, results: [], next: null, loading: true, failed: false };
      draw(); loadDetail(b.id, null);
    }
    function loadDetail(id, cursor, pressed) {
      var d0 = st.open[id]; if (!d0) return;
      d0.loading = true; d0.failed = false;
      D.call("GET", b0 + "batches/" + encodeURIComponent(id) + "/?limit=" + PAGE + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""), null, true).then(function (res) {
        if (!aliveRes(res) || st.open[id] !== d0) return;
        if (res.status === 404) { gone(); return; }
        d0.loading = false;
        if (lim && lim.hit(res)) {
          d0.failed = true; d0.why = lim.words(res); if (d0.results.length) lim.say(res, pressed);
          lim.later("detail", function () { if (!st.dead && st.open[id] === d0) loadDetail(id, cursor); });
        } else if (!res.ok || !res.data) d0.failed = true;
        else { if (lim) lim.ok("detail"); d0.failed = false; d0.why = ""; d0.batch = res.data; d0.results = d0.results.concat(Array.isArray(res.data.results) ? res.data.results : []); d0.next = res.data.next || null; }
        if (st.view === "main") draw();
      });
    }
    /* The View detail (Coach Ed 2026-11-24 round 9): a top block of exactly three lines: the icon and the state words with the date, the message,
       and one stat line; then the recipients, 5 at a time (the server pages with ?limit=5 and next), a divider above each row and none under the last. */
    function drawDetail(td, d0) {
      var b = d0.batch, box = h("div", "ib-bk-flat");
      var hd = h("p", "ib-bk-fh"); hd.appendChild(ui.icon(HEAD_ICON[b.state] || HEAD_ICON.waiting, "is-" + (HEAD_ICON[b.state] ? b.state : "waiting"))); hd.appendChild(h("strong", "", headline(b)));
      box.appendChild(hd);
      if (b.text) box.appendChild(h("p", "ib-bk-text", b.text));
      box.appendChild(h("p", "ib-bk-stat", [["Sent", b.sent], ["Failed", b.failed], ["Not sent", b.not_sent], ["Waiting", b.waiting]].map(function (p) { return p[0] + " " + num(p[1]); }).join(" \u00B7 ")));
      if (canContinue(b)) { var cb = continueButton(b); cb.setAttribute("id", "ib-bk-dcont-" + b.id); cb.classList.add("ib-bk-dcont"); box.appendChild(cb); }
      else if (blockedContinue(b)) { var bd = blockedContinueBox(b, "", "ib-bk-dcont-off-" + b.id); bd[0].classList.add("ib-bk-dcont"); box.appendChild(bd[0]); box.appendChild(bd[1]); }
      td.appendChild(box);
      if (d0.failed && !d0.results.length) { td.appendChild(h("p", "pm-meta", d0.why || "We could not load the recipients just now.")); td.appendChild(ui.btn("Try again", "ghost", function () { loadDetail(b.id, null); draw(); })); return; }
      if (d0.loading && !d0.results.length) { td.appendChild(h("p", "pm-meta ib-loading", "Loading…")); return; }
      var ul = h("ul", "ib-bk-rec");
      d0.results.forEach(function (r) {
        var li = h("li", "ib-bk-recrow");
        var l = h("span", "ib-bk-recwho"); l.appendChild(h("strong", "", typeof r.name === "string" && r.name ? r.name : "Member")); l.appendChild(h("span", "ib-bk-mob", maskMobile(r.mobile)));
        var s = h("span", "ib-bk-recst"); s.appendChild(h("span", "ib-bk-chip is-r-" + (r.state || "waiting"), recipientState(r.state)));
        if (typeof r.reason_text === "string" && r.reason_text) s.appendChild(h("span", "ib-bk-reason", words(r.reason_text)));
        add(li, l, s); ul.appendChild(li);
      });
      td.appendChild(ul);
      if (d0.next) { var more = ui.btn("View more", "ghost", function (x) { ui.busy(x, true); loadDetail(b.id, d0.next, true); }); more.classList.add("ib-bk-more"); td.appendChild(more); }
    }

    readContacts(); loadHistory(null, true); readStatus(); /* the Bulk SMS tab: the status (a running batch's card) and the history table */
    return { stop: stop };
  }

  root.NOStoreSmsBulk = { probe: probe, screen: screen,
    util: { available: available, audienceName: audienceName, audienceText: audienceText, audienceCell: audienceCell, leftOut: leftOut, maxOf: maxOf, roomLeft: roomLeft, problem: problem, strayBrace: strayBrace,
      FIRST: FIRST, hasFirstName: hasFirstName, insertAt: insertAt, tidy: tidy, fillExample: fillExample, onlyFirst: onlyFirst, firstNameKit: firstNameKit,
      estimate: estimate, headline: headline, active: active, pauseText: pauseText, stateText: stateText, recipientState: recipientState, maskMobile: maskMobile, blockedText: blockedText,
      contactItems: contactItems, groupItems: groupItems, refusal: refusal, AUDIENCES: AUDIENCES, LEFT_OUT: LEFT_OUT, NO_LINE: NO_LINE, noLine: noLine, words: words, PAGE: PAGE } };
})(typeof window !== "undefined" ? window : globalThis);
