/* The store owner's Text (SMS) pieces of SMS Marketing in the Santé Dashboard (ClickUp z8uq9mpxgr, PARTNER-UI-UPDATE-1-FIX-2 G4): ported from apps/dash inbox-sms.js
   (SMS-OWNER FE-1, ClickUp z8uq9mhk1h), the pure helpers and the "New SMS" screen store-inbox.js (the Inbox) uses for the store's own texts to its members and saved
   contacts. It asks window.NOOwner (owner-dash.js), so every call goes to this storefront's own proxy /dashboard/store/api/ and never to Django: GET inquiries/channels/,
   GET inquiries/sms/status/, POST inquiries/sms/compose/ {member_id | contact_id, text, idempotency_key}, GET members/?q= and GET contacts/?q=; a reply uses the normal
   conversation reply route. While the feature is off (sms_available not true, or a 404 from any of these) nothing here shows or does anything. The owner never types a
   number: a text goes to a member or a saved contact picked from the lists (masked) and only its id is sent. The text is only what the owner types (no prefix). The server
   decides who may be texted, and its `message` is what a refusal shows (never the error code). The dash's pointer to its inbox settings is, here, SMS Marketing >
   Settings. Every word from the API reaches the page through textContent only. Plain ES5. */
(function () {
  /* ---------- pure helpers ---------- */

  var OFFLINE = "Your texting phone is offline. Texts can't be sent right now.";
  var NOT_NOW = "Texts can't be sent right now.";
  var OPTED_OUT = "This customer asked not to get texts from your store.";
  var OFF_TEXT = "Text messages are off for your store. Turn them on in SMS Marketing > Settings.";
  var P_LINK = "The text must not contain a web link.", P_PLAIN = "The text must fit one SMS: at most 160 plain characters.";
  /* The characters one SMS can carry as plain text, and a web link in any form a phone could make tappable (the same lists the server checks). */
  var PLAIN = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?" +
    "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
  var LINK = /https?:\/\/|(^|[^a-z0-9])www\.|[a-z0-9-]+\.[a-z]{2,}(?![a-z0-9])|(^|[^0-9])[0-9]{1,3}(\.[0-9]{1,3}){3}(?![0-9])/i;

  /* The feature exists only while GET .../channels/ says so. */
  function available(ch) { return !!ch && ch.sms_available === true; }
  function enabled(ch) { return available(ch) && ch.sms_enabled === true; }
  function isRef(ref) { return typeof ref === "string" && ref.indexOf("sm_") === 0; }
  /* The room for an Inbox text is the server's max_length (INBOX-SMS-306-APP-UPDATE): 306 for the store owner's Inbox, where a text over 160
     goes as 2, and 160 elsewhere; null when the payload gives no usable one. Only what the owner types is counted (no store-name prefix, even
     if old data still carries a prefix key). SMS Marketing, Bulk and Schedule have their own modules. */
  function maxOf(x) { return x && typeof x.max_length === "number" && isFinite(x.max_length) && x.max_length > 0 ? Math.floor(x.max_length) : null; }
  /* The words beside the counter when a text goes as two, or "". */
  function partsNote(length, max) { return length > 160 && length <= max ? "sent as 2 texts" : ""; }
  /* What is wrong with a text before it is sent, or "" (empty is not an error: Send stays off). The server decides in the end. */
  function problem(text, max) {
    var t = String(text || "");
    if (!t.trim()) return "";
    if (max !== null && max !== undefined && t.length > max) return "The message is over " + max + " characters. Shorten it to send.";
    for (var i = 0; i < t.length; i++) if (PLAIN.indexOf(t.charAt(i)) < 0) return max > 160 ? "The text must use plain characters only, up to " + max + "." : P_PLAIN;
    if (LINK.test(t)) return P_LINK;
    return "";
  }
  /* A text's delivery chip in a thread, [colour, words] or null; never a code. */
  function chip(m) {
    if (!m || m.direction !== "out") return null;
    if (m.delivery_state === "failed") return ["danger", "Not sent: " + (typeof m.error_message === "string" && m.error_message ? m.error_message : "The text did not go out.")];
    if (m.delivery_state === "sent") return ["ok", "Sent"];
    return ["info", "Sending"];
  }
  /* Why a thread's reply box is off, in words; "" when open or when the reason is the ordinary "closed" (inbox.js says that one). */
  function offText(reason) {
    if (reason === "opted_out") return OPTED_OUT;
    if (reason === "sms_off") return OFF_TEXT;
    if (reason === "replies_off") return NOT_NOW;
    return "";
  }
  /* The status says the phone is offline (only a clear false counts), or that customers' answers cannot arrive. */
  function phoneOffline(st) { return !!st && st.phone_online === false; }
  function notReady(st) { return !!st && st.incoming_ready === false; }
  /* The members to offer: a verified mobile and an account that is not closed; the id and a label with the masked number. Never a full number. */
  function pickable(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (m) {
      if (!m || typeof m.id !== "string" || !m.id || m.mobile_state !== "verified" || m.closed === true) return;
      var name = typeof m.full_name === "string" && m.full_name.trim() ? m.full_name.trim() : "Member";
      var mob = typeof m.mobile_masked === "string" ? m.mobile_masked : "";
      out.push({ id: m.id, name: name, label: mob ? name + " · " + mob : name });
    });
    return out;
  }
  /* The combined Inbox (ClickUp z8uq9n1kk7) has its own menu for pairing the phone. */
  function here(text) {
    var a = document.getElementById("pp-dash-store-inbox");
    return a && a.getAttribute("data-combined") === "1" ? String(text).replace("Settings → SMS Gateway", "Settings → SMS") : text;
  }
  /* The words for a compose or reply answer that did not go. res: the call's answer. */
  function refusal(res) {
    var d = res && res.data, f = d && d.fields, first = f ? f[Object.keys(f)[0]] : null;
    if (d && typeof d.message === "string" && d.message) return here(d.message);
    if (Array.isArray(first) && typeof first[0] === "string" && first[0]) return first[0];
    if (res && res.status === 0) return "We could not confirm it was sent. Press Try again: it will not be sent twice.";
    if (res && res.status === 404) return "This person cannot be texted.";
    return "The text could not be sent.";
  }

  /* ---------- the New SMS screen ---------- */

  /* The people the picker offers: members (GET .../members/?q=, verified mobile only) and saved contacts (GET .../contacts/?q=, results with the
     masked mobile). Each is { key: "m:<id>" | "c:<id>", kind, id, name, label }; the key is the select option's value. */
  function contactItems(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (c) {
      if (!c || (typeof c.id !== "string" && typeof c.id !== "number") || c.id === "") return;
      var name = [c.first_name, c.last_name].map(function (x) { return typeof x === "string" ? x.trim() : ""; }).filter(Boolean).join(" ") || "Contact";
      var mob = typeof c.mobile_masked === "string" ? c.mobile_masked : "";
      out.push({ key: "c:" + c.id, kind: "contact", id: c.id, name: name, label: mob ? name + " · " + mob : name });
    });
    return out;
  }
  function memberItems(list) {
    return pickable(list).map(function (m) { return { key: "m:" + m.id, kind: "member", id: m.id, name: m.name, label: m.label }; });
  }
  /* A typed Philippine mobile (SMS-NEW-ANY-NUMBER): 09XXXXXXXXX, 9XXXXXXXXX, 639XXXXXXXXX or +639XXXXXXXXX, spaces and dashes allowed; +63900 test numbers are refused.
     Returns the 10 digits after +63 (9XXXXXXXXX), or "". */
  function phNational(raw) {
    var t = String(raw || "").replace(/[\s-]/g, "");
    if (!/^(\+63|63|0)?9\d{9}$/.test(t)) return "";
    var n = t.slice(-10);
    return n.slice(0, 3) === "900" ? "" : n;
  }
  /* The picker's extra first option for a complete, valid typed number: { key: "n:+639...", kind: "number", id: "+639...", name, label: "+63 982 132 1311" }, or null. */
  function numberItem(raw) {
    var n = phNational(raw);
    if (!n) return null;
    var f = "+63 " + n.slice(0, 3) + " " + n.slice(3, 6) + " " + n.slice(6);
    return { key: "n:+63" + n, kind: "number", id: "+63" + n, name: f, label: f };
  }
  /* SMS-NUMBER-FORMAT: text whose first non-space character is a digit or "+" is a mobile number (a letter keeps the name search). */
  function numberLike(raw) { return /^\s*[0-9+]/.test(String(raw || "")); }
  /* The mask for the "Member or contact" box while a number is typed: "+63 9XX XXX XXXX". Takes 09..., 9..., 63... and +63... (spaces, dashes and
     letters dropped), keeps at most 10 digits after +63 (so a longer typing or paste is cut), and puts the caret after the same digit it was after.
     "+", "+6", "+63" and "6", "63" stay as typed until a digit follows (so "+639..." typed by hand, and backspace, both work). Not number-like text is
     returned untouched. caret: the box's selectionStart, or null for the end. Returns { number, value, caret }. */
  function phMask(raw, caret) {
    var s = String(raw || ""), t = s.replace(/^\s+/, "");
    if (!numberLike(s)) return { number: false, value: s, caret: caret };
    var all = t.replace(/\D/g, ""), plus = t.charAt(0) === "+", cut = 0;
    if (all.slice(0, 2) === "63") cut = 2; else if (!plus && all.charAt(0) === "0") cut = 1;
    var rest = all.slice(cut), cut0 = 0;
    if (cut === 2 && rest.charAt(0) === "0") { rest = rest.slice(1); cut0 = 1; } /* +63 09... */
    if (all === "6") { rest = ""; } /* the start of 63 */
    if (!rest && !cut) { var bare = (plus ? "+" : "") + all; return { number: true, value: bare, caret: bare.length }; }
    if (!rest && cut === 2) return { number: true, value: plus ? "+63" : "63", caret: plus ? 3 : 2 };
    var d = rest.slice(0, 10), v = "+63 " + d.slice(0, 3) + (d.length > 3 ? " " + d.slice(3, 6) : "") + (d.length > 6 ? " " + d.slice(6) : "");
    if (typeof caret !== "number" || caret >= s.length) return { number: true, value: v, caret: v.length };
    var before = s.slice(0, caret).replace(/\D/g, "").length - cut - cut0, nd = Math.max(0, Math.min(before, d.length)), pos = 4, c = 0;
    while (c < nd && pos < v.length) { if (/\d/.test(v.charAt(pos))) c++; pos++; }
    return { number: true, value: v, caret: pos };
  }
  /* The compose body: exactly one of member_id, contact_id or mobile. */
  function composeBody(item, text, key) {
    var b = {};
    if (item.kind === "number") b.mobile = item.id; else b[item.kind === "contact" ? "contact_id" : "member_id"] = item.id;
    b.text = text; b.idempotency_key = key;
    return b;
  }

  /* ui: { D, h, add, clear, btn, busy, icon, combo, newKey, site, say, back, done(ref, name), gone() }. host: the thread pane. */
  function compose(host, ui) {
    var D = ui.D, h = ui.h, add = ui.add;
    var st = { state: "loading", status: null, contacts: false, found: [], pick: null, text: "", key: null, sending: false, err: "", timer: null, srun: 0, dead: false, searching: false, q: "" };
    var base = "/sites/" + ui.site + "/inquiries/sms/";
    function stop() { st.dead = true; if (st.timer) { clearTimeout(st.timer); st.timer = null; } }
    function readStatus(then) {
      D.call("GET", base + "status/", null, true).then(function (res) {
        if (st.dead || res.status === 401) return;
        if (res.status === 404) { ui.gone(); return; }
        if (!res.ok || !res.data || typeof res.data !== "object") { st.state = "failed"; draw(); return; }
        st.status = res.data; st.state = "ready";
        if (then) then(); else draw();
      });
    }
    /* Saved contacts exist only while GET .../contacts/status/ says contacts: true. */
    function readContacts() {
      D.call("GET", "/sites/" + ui.site + "/contacts/status/", null, true).then(function (res) {
        if (st.dead || !(res && res.ok && res.data && res.data.contacts === true)) return;
        st.contacts = true; if (st.state === "ready") draw();
      });
    }
    function head() {
      var row = h("div", "ib-thead ib-thead-new"), back = h("button", "ib-back"); back.setAttribute("type", "button"); back.setAttribute("id", "ib-back");
      back.appendChild(ui.icon("M15 6l-6 6 6 6")); back.appendChild(h("span", "", ui.home || "Inbox"));
      back.addEventListener("click", function () { stop(); ui.back(); });
      var nm = h("div", "ib-tname"); nm.appendChild(h("h2", "", "New SMS"));
      nm.appendChild(h("p", "ib-sub", "Text a member, a contact or any mobile number. For orders and member service only. No promotions."));
      add(row, back, nm);
      if (st.contacts && window.NOContacts && window.NOContacts.addDialog) { /* the Add contact popup is the Contacts page's: here only when its script is loaded */
        var acts = h("div", "ib-hacts");
        var ab = ui.btn("Add contact", "ghost", function (b) { openAdd(b); }); ab.setAttribute("id", "ib-addc");
        acts.appendChild(ab); row.appendChild(acts);
      }
      return row;
    }
    function note(text, warn) {
      var n = h("p", "ib-note" + (warn ? "" : " ib-note-info")); n.setAttribute("role", "status");
      n.appendChild(ui.icon(warn ? "M12 3l10 18H2zM12 10v5M12 18h.01" : "M4 5h16v11H9l-5 4z")); n.appendChild(h("span", "", text));
      return n;
    }
    function itemOf(key) {
      if (st.pick && st.pick.key === key) return st.pick;
      return st.found.filter(function (m) { return m.key === key; })[0] || null;
    }
    /* The select behind the one house dropdown: the placeholder, the chosen person (kept even when a new search drops them), then what was found. */
    function fillSelect(sel) {
      while (sel.firstChild) sel.removeChild(sel.firstChild);
      sel.appendChild(D.el("option", { value: "" }, "Choose a member or contact"));
      var list = st.found.slice();
      if (st.pick && !list.some(function (m) { return m.key === st.pick.key; })) list.unshift(st.pick);
      list.forEach(function (m) { sel.appendChild(D.el("option", { value: m.key, "data-tag": m.kind === "contact" ? "Contact" : m.kind === "number" ? "Number" : "Member" }, m.label)); });
      sel.value = st.pick ? st.pick.key : "";
    }
    var selNode = null, readyFn = null;
    function draw() {
      if (st.dead) return;
      ui.clear(host); host.classList.remove("is-hide-phone");
      host.setAttribute("aria-label", "New SMS");
      host.appendChild(head());
      var body = h("div", "ib-msgs ib-sms-new"); body.setAttribute("tabindex", "-1");
      host.appendChild(body);
      selNode = null; readyFn = null;
      if (st.state === "loading") { body.appendChild(h("p", "pm-meta ib-loading", "Opening…")); return; }
      if (st.state === "failed") {
        body.appendChild(h("p", "pm-meta", "We could not open the text screen just now. Nothing was sent."));
        body.appendChild(ui.btn("Try again", "primary", function (b) { ui.busy(b, true); st.state = "loading"; readStatus(); }));
        return;
      }
      var s = st.status;
      if (s.enabled === false) {
        body.appendChild(note(OFF_TEXT, true));
        var l = h("a", "no-btn no-btn-ghost", "Open SMS Settings"); l.setAttribute("href", ui.settingsPath || "/dashboard/partnership/store-sms/?tab=settings"); body.appendChild(l);
        return;
      }
      if (phoneOffline(s)) body.appendChild(note(OFFLINE, true));
      else if (notReady(s)) body.appendChild(note(NOT_NOW, true));
      /* 1. who: ONE house dropdown (type or pick; opening it selects nothing) listing members and contacts */
      var f1 = h("div", "pm-field ib-fld");
      var l1 = h("label", "pm-label", st.contacts ? "Member or contact" : "Member"); l1.setAttribute("for", "ib-sms-pick");
      var sel = D.el("select", { "class": "ib-input", id: "ib-sms-pick" });
      fillSelect(sel);
      sel.addEventListener("change", function () { st.pick = itemOf(sel.value); if (readyFn) readyFn(); });
      add(f1, l1, sel);
      body.appendChild(f1);
      ui.combo(sel, st.contacts ? "Member or contact" : "Member", { blankEmpty: true, remote: function (q) { search(formatBox(sel, q)); }, emptyText: emptyText });
      selNode = sel;
      /* 2. the text: no default words, no prefix; the counter starts at 0 / max */
      var max = maxOf(s);
      var f3 = h("div", "pm-field");
      var l3 = h("label", "pm-label", "Text"); l3.setAttribute("for", "ib-sms-t");
      var ta = h("textarea", "pm-input ib-ta"); ta.setAttribute("id", "ib-sms-t"); ta.setAttribute("rows", "3"); ta.setAttribute("aria-describedby", "ib-sms-c ib-sms-e");
      if (max !== null) ta.setAttribute("maxlength", String(max + 40)); /* a little over, so the counter can say it */
      ta.value = st.text;
      add(f3, l3, ta);
      body.appendChild(f3);
      var count = h("span", "ib-count", ""); count.setAttribute("id", "ib-sms-c");
      var err = h("p", "field-err", ""); err.setAttribute("id", "ib-sms-e"); err.setAttribute("role", "alert");
      var go = ui.btn("Send text", "primary", function (b) { send(b); }); go.setAttribute("id", "ib-sms-go");
      body.appendChild(err);
      var foot = add(h("div", "ib-rfoot"), count, go);
      body.appendChild(foot);
      /* the user's own quick replies (quick-reply.js): a template fills #{FIRST_NAME} from the chosen person, blank for a typed number */
      if (window.NOQuickReply) window.NOQuickReply.attach({ ta: ta, foot: foot, path: base + "templates/", call: D.call,
        firstName: function () { return st.pick && st.pick.kind !== "number" ? st.pick.name : ""; },
        onChange: function () { st.text = ta.value; st.err = ""; ready(); } });
      function ready() {
        var p = problem(ta.value, max), off = max === null || phoneOffline(s) || notReady(s);
        count.textContent = max === null ? "" : ta.value.length + " / " + max;
        if (max !== null && partsNote(ta.value.length, max)) count.appendChild(h("span", "ib-parts", partsNote(ta.value.length, max)));
        err.textContent = st.err || p; err.hidden = !(st.err || p);
        go.disabled = off || !!p || !ta.value.trim() || !st.pick || st.sending;
      }
      readyFn = ready;
      ta.addEventListener("input", function () { st.text = ta.value; st.err = ""; ready(); });
      ready();
    }
    function emptyText(q) {
      if (numberLike(q)) return "Type the full mobile number, like +63 917 123 4567, to text it.";
      if (String(q || "").trim().length < 2) return "Type at least 2 letters of a name or number";
      return st.searching ? "Searching…" : "No members or contacts found. Type a full mobile number, like 0917 123 4567, to text it.";
    }
    /* SMS-NUMBER-FORMAT: the combo's own text box (the only input in the dropdown), found without querySelector. */
    function boxOf(n) {
      var kids = n && n.children ? n.children : [];
      for (var i = 0; i < kids.length; i++) {
        if (kids[i].classList && kids[i].classList.contains("ib-combo-input")) return kids[i];
        var r = boxOf(kids[i]); if (r) return r;
      }
      return null;
    }
    /* Typing a number: the box is rewritten as "+63 9XX XXX XXXX" (the caret kept on its digit); typing a name leaves it alone. Returns the box text. */
    function formatBox(sel, q) {
      var box = boxOf(sel.parentNode);
      if (!box) return q;
      var m = phMask(box.value, typeof box.selectionStart === "number" ? box.selectionStart : null);
      if (m.number && m.value !== box.value) {
        box.value = m.value;
        if (box.setSelectionRange) { try { box.setSelectionRange(m.caret, m.caret); } catch (e) { /* not selectable */ } }
      }
      return String(box.value || "").trim();
    }
    /* The search: at least two characters, 300 ms after the last key; members and (while contacts are on) contacts; only the newest answer is used. */
    function search(raw) {
      if (st.timer) clearTimeout(st.timer);
      var q = String(raw || "").trim(), run = ++st.srun;
      if (q.length < 2) { st.q = q; st.searching = false; st.found = []; if (selNode) { fillSelect(selNode); selNode.ibRedraw(); } return; }
      var num = numberItem(q);
      /* a number: the complete, valid one is offered at once, first; an unfinished one gets no option. The members and contacts are still searched, by the
         digits (09XXXXXXXXX, the form the server's number match reads), never by the "+63 9XX" display. */
      var qs = q;
      if (numberLike(q)) {
        var nat = String(phMask(q, null).value).replace(/\D/g, "").slice(2);
        qs = nat.length >= 2 ? "0" + nat : "";
        if (!qs) { st.q = q; st.searching = false; st.found = []; if (selNode) { fillSelect(selNode); selNode.ibRedraw(); } return; }
      }
      st.found = (num ? [num] : []).concat(st.found.filter(function (m) { return m.kind !== "number"; }));
      if (num && selNode) { fillSelect(selNode); selNode.ibRedraw(); }
      st.searching = true;
      st.timer = setTimeout(function () {
        st.timer = null;
        var calls = [D.call("GET", "/sites/" + ui.site + "/members/?q=" + encodeURIComponent(qs), null, true)];
        if (st.contacts) calls.push(D.call("GET", "/sites/" + ui.site + "/contacts/?q=" + encodeURIComponent(qs), null, true));
        Promise.all(calls).then(function (r) {
          if (st.dead || run !== st.srun) return;
          if (r.some(function (x) { return x.status === 401; })) return;
          var a = r[0] && r[0].ok && r[0].data ? memberItems(r[0].data.members) : [];
          var b = r[1] && r[1].ok && r[1].data ? contactItems(r[1].data.results) : [];
          st.found = (num ? [num] : []).concat(a, b); st.searching = false; st.q = q;
          if (selNode) { fillSelect(selNode); selNode.ibRedraw(); }
        });
      }, 300);
    }
    /* The Add contact popup (contacts.js); the saved contact is picked at once. */
    function openAdd(opener) {
      window.NOContacts.addDialog({ site: ui.site, opener: opener, done: function (c) {
        var it = contactItems([c])[0];
        if (!it) return;
        st.pick = it; st.err = "";
        if (selNode) { fillSelect(selNode); if (selNode.ibSync) selNode.ibSync(); }
        if (readyFn) readyFn();
        ui.say("Contact added.");
      } });
    }
    function send(b) {
      if (st.sending || !st.pick) return;
      var chosen = st.pick;
      var text = st.text.trim(); if (!text) return;
      var key = st.key || ui.newKey(); st.key = key; st.sending = true; st.err = ""; ui.busy(b, true);
      D.call("POST", base + "compose/", composeBody(chosen, text, key), true).then(function (res) {
        st.sending = false;
        if (st.dead || res.status === 401) return;
        if (!res.ok) {
          if (res.status !== 0) st.key = null; /* a text the API never saw can use a new key; a lost answer keeps it so nothing goes twice */
          st.err = refusal(res);
          /* One 404 means a person who cannot be texted or a feature that went away, and the page must not tell them apart: read the status again, which 404s when the feature is gone. */
          if (res.status === 404) { readStatus(); return; }
          draw(); return;
        }
        var d = res.data || {};
        /* A send over a limit (or any refusal) is a 200 with state "failed" and the server's own message; the typed text stays for a retry. */
        if (d.state === "failed") { st.key = null; st.err = typeof d.message === "string" && d.message ? here(d.message) : "The text could not be sent."; readStatus(); return; }
        st.key = null; stop();
        ui.say("Text is being sent.");
        ui.done(typeof d.ref === "string" ? d.ref : "", chosen.name);
      });
    }
    readStatus(); readContacts();
    return { stop: stop };
  }

  window.NOStoreInboxSms = { compose: compose,
    util: { available: available, enabled: enabled, isRef: isRef, maxOf: maxOf, partsNote: partsNote, problem: problem, chip: chip, offText: offText,
      phoneOffline: phoneOffline, notReady: notReady, pickable: pickable, memberItems: memberItems, contactItems: contactItems, numberItem: numberItem, numberLike: numberLike, phMask: phMask, composeBody: composeBody, refusal: refusal, OFFLINE: OFFLINE, OPTED_OUT: OPTED_OUT } };
})();
