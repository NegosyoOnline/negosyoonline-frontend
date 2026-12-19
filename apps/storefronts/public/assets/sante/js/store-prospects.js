/* Ported to the Santé Dashboard (ClickUp z8uq9mpu7g, S5 of the sales menus) from apps/dash/public/assets/js/journey.js: the store owner's Prospect List, at
   /dashboard/partnership/store-prospects/. The call keeps the dash's own shape ("/sites/<id>/..."); window.NOOwner (owner-dash.js) drops the site part and
   the proxy /dashboard/store/api/ passes it on (src/lib/member-owner.ts). The order links go to the store's own Orders item of the Command Center (/dashboard/command-center/?order=...#orders).
   There is no menu to show or hide here (the dash's probe is gone). The dash header below still describes the screen. */
/* Prospect List (ClickUp z8uq9meyqk and z8uq9mfw14; the address is /prospect-list/; /journey/ moves here (MOVED in dashboard.js)): the Santé owner's list of the
   people who visited the Membership Pack page, ordered, or messaged the site, newest activity first. Reads GET /sites/{id}/pack/journey/prospects/
   ?stage=&q=&page= (apps/pack/api_journey.py): this site only (layout adapted from TWCinc partnership.js, _section_prospects.html and partnership.css).
   Coach Ed, 2026-11-16: the Steps reached, Events sent to Meta and Recent orders cards are gone and the page is this list alone.
   A row shows the contact the API already holds (his ruling D2), a phone and an email in full; order and message rows are never matched by name.
   The Action column is icon only: SMS, Email and Receipt open the right-side conversation drawer (PARTNER-UI-UPDATE-1-FIX-2, ported from TWCinc's prospect message drawer); Receipt shows
   the order summary (only what the Orders page already shows) with a link to the full order. While the API answers 404 (not a Santé site, or the
   package is off) the page says it is not available yet and its links stay hidden (probe).
   API strings reach the page through textContent or D.el only. Plain ES5. NOStoreProspects.util holds the pure helpers. */
(function () {
  var D = window.NOOwner;
  var token = 0, S = null, dwClose = null;
  var PAY = { pending_review: ["warn", "Under review"], rejected: ["danger", "Needs attention"], verified: ["ok", "Verified"] };
  var REG = { ready_to_register: "Ready to register", in_registration: "In registration", registered: "Registered" };

  /* The six prospect stages, in funnel order: a row reports the furthest it reached (Coach Ed, 2026-11-21). */
  var PR_STAGES = [["landing_page", "Landing Page"], ["start_watching", "Start Watching"], ["done_watching", "Done Watching"],
    ["checked_out", "Checked Out"], ["purchased", "Purchased"], ["activated", "Activated"]];
  /* The filter pills: the watching stages stay in the Stage column and under All, but are not filters (Coach Ed, 2026-12-06). */
  var PR_FILTERS = PR_STAGES.filter(function (st) { return st[0] !== "start_watching" && st[0] !== "done_watching"; });
  /* the funnel line: Upgrade Sale, else the Membership Pack page (PARTNER-UI-UPDATE-1-FIX-1) */
  /* the funnel filter: sent as &funnel= (pack_page | upgrade_sale); All funnels sends nothing. Labels are the funnel line's own (PR_SOURCES). */
  var PR_FUNNELS = [["", "All funnels"], ["pack_page", "Membership Pack page"], ["upgrade_sale", "Upgrade Sale"]];
  var PR_SOURCES = { pack_page: "Membership Pack page", upgrade_sale: "Upgrade Sale" };
  var PR_TONE = { landing_page: "neutral", start_watching: "neutral", done_watching: "neutral", checked_out: "ok", purchased: "ok", activated: "ok" };
  var NO_NAME = "No name";
  var LOOK_MAX = 25; /* conversations opened to find a prospect's thread */
  var ICONS = {
    phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
    mail: "M3 6h18v12H3zM3 7l9 7 9-7",
    sms: "M4 5h16v11H9l-5 4z",
    order: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
    close: "M6 6l12 12M18 6L6 18",
    arrow: "M5 12h14M13 6l6 6-6 6",
    search: "M11 4a7 7 0 1 0 .01 0zM20 20l-3.5-3.5"
  };

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function root() { return byId("jr-root"); }
  function say(text) { var l = byId("jr-live"); if (l) l.textContent = text; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }

  /* ---------- pure helpers ---------- */

  function num(v) { return typeof v === "number" && isFinite(v) && v >= 0 ? Math.floor(v) : 0; }
  function count(v) { return String(num(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function labelOf(list, value) { for (var i = 0; i < list.length; i++) { if (list[i][0] === value) return list[i][1]; } return ""; }
  function human(code) { var t = String(code || "").replace(/_/g, " ").trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ""; }
  function parts(iso) {
    var d = new Date(iso), o = {};
    if (isNaN(d.getTime())) return null;
    try { new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; }); } catch (e) { return null; }
    return o;
  }
  function stamp(iso) { var p = parts(iso); return p ? String(p.month || "").replace(/\.$/, "") + " " + p.day + ", " + p.year + ", " + p.hour + ":" + p.minute + " " + String(p.dayPeriod || "").toUpperCase().replace(/\./g, "") : ""; }
  function orderLink(id) { return typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? "/dashboard/command-center/?order=" + encodeURIComponent(id) + "#orders" : "/dashboard/command-center/#orders"; }
  function peso(c) {
    if (typeof c !== "number" || !isFinite(c)) return "";
    var s = (Math.abs(c) / 100).toFixed(2).split("."), whole = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (c < 0 ? "-" : "") + "₱" + whole + "." + s[1];
  }
  /* A member's mobile is stored as +639XXXXXXXXX; it shows the way it is dialled here, 09XXXXXXXXX. Anything else shows as it is. */
  function mobileText(m) { var t = typeof m === "string" ? m.trim() : ""; return /^\+639\d{9}$/.test(t) ? "0" + t.slice(3) : t; }
  function emailText(m) { return typeof m === "string" ? m.trim() : ""; }

  function prStage(key) { return labelOf(PR_STAGES, key) || human(key); }
  function prSource(key) { return PR_SOURCES[key] || "Membership Pack page"; }
  /* The avatar: the first letters of the first two words of the name, "?" for a blank name. */
  function initials(name) {
    var w = String(name || "").trim().split(/\s+/).filter(Boolean);
    return w.length ? (w[0].charAt(0) + (w.length > 1 ? w[1].charAt(0) : "")).toUpperCase() : "?";
  }
  function tone(name) { var n = 0, t = String(name || ""); for (var i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 5; return n; }
  function prPath(site, pr) {
    var q = "?page=" + pr.page + (pr.stage ? "&stage=" + encodeURIComponent(pr.stage) : "") + (pr.q ? "&q=" + encodeURIComponent(pr.q) : "") + (pr.funnel ? "&funnel=" + encodeURIComponent(pr.funnel) : "");
    return "/sites/" + site + "/pack/journey/prospects/" + q;
  }
  /* An inline icon, decorative: the text or the button's label beside it says what it is. */
  function icon(name) {
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "jr-ic"); p.setAttribute("d", ICONS[name] || ""); svg.appendChild(p);
    return svg;
  }

  /* ---------- the conversation drawer ---------- */
  /* Ported for PARTNER-UI-UPDATE-1-FIX-2 (G1) from TWCinc app/partnership/templates/partnership/partials/_section_prospects.html ("Prospect message drawer", the
     phq-dw markup) and its .sf-drawer geometry (storefront.css:670-742): one drawer on the right with the contact header, the message thread, the reply box and Send.
     SMS and Email read this store's own conversation with the person (GET .../inquiries/conversations/?q=, then .../conversations/<ref>/) and Send posts to
     .../conversations/<ref>/reply/ (the inbox's own routes; no new route). With no stored conversation yet the thread is empty and Send opens the owner's own phone or email
     app, prefilled, as before (nothing is sent by us). The receipt button shows the order summary in the same drawer. TWCinc's robot toggle and reply-window pill are not ported. */
  function closeDrawer(returnFocus) { if (dwClose) dwClose(returnFocus); }
  function newKey() {
    var out = "r";
    try { var bytes = new Uint8Array(18); window.crypto.getRandomValues(bytes); for (var i = 0; i < bytes.length; i++) out += (bytes[i] + 256).toString(16).slice(1); }
    catch (e) { out += String(Date.now()) + String(Math.floor(Math.random() * 1e9)); }
    return out;
  }
  /* The API shows a stored contact with its middle hidden (+63917***0001, j***@example.test): a value matches when every shown character is the same and the length is the same. */
  function maskedEq(shown, full) {
    var a = String(shown || "").trim().toLowerCase(), b = String(full || "").trim().toLowerCase();
    if (!a || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) { if (a.charAt(i) !== "*" && a.charAt(i) !== b.charAt(i)) return false; }
    return true;
  }
  function intl(mobile) { var t = String(mobile || "").trim(); return /^09\d{9}$/.test(t) ? "+63" + t.slice(1) : t; }
  /* The people-matching rule: the same mobile or the same email, never the name. */
  function sameContact(item, mobile, email) {
    if (!item || typeof item !== "object") return false;
    if (mobile && maskedEq(item.contact_mobile, intl(mobile))) return true;
    return !!email && maskedEq(item.contact_email, email);
  }
  function bubbleTime(iso) { var p = parts(iso); return p ? String(p.month || "").replace(/\.$/, "") + " " + p.day + ", " + p.hour + ":" + p.minute + " " + String(p.dayPeriod || "").toUpperCase().replace(/\./g, "") : ""; }
  function drawThread(box, msgs) {
    clear(box);
    var list = Array.isArray(msgs) ? msgs.filter(function (m) { return m && typeof m === "object" && typeof m.text === "string"; }) : [];
    list.sort(function (a, b) { return new Date(a.at).getTime() - new Date(b.at).getTime(); });
    if (!list.length) { add(box, h("p", "jr-dw-empty", "No messages yet. Write the first one below.")); return; }
    list.forEach(function (m) {
      var out = m.direction === "out", row = h("div", "jr-dw-row" + (out ? " is-out" : ""));
      add(row, h("p", "jr-dw-bub", m.text), h("span", "jr-dw-time", bubbleTime(m.at)));
      add(box, row);
    });
    box.scrollTop = box.scrollHeight;
  }
  /* The room for a reply: a text takes the server's max_length from the stored conversation (306 for the store owner, no prefix), and 160 until one is read (a new one is
     composed before any answer gives a limit); the other channels keep 900. */
  var SMS_MAX = 160, MSG_MAX = 900;
  /* kind: "sms", "email" or "order". The three switches under the name (SMS, Email, Receipt) move between the views inside the open drawer; a switch is disabled when the person has
     no mobile, no email or no order (PARTNER-UI-UPDATE-1-FIX-3 H5). Focus is kept in the drawer, Esc, the arrow and the backdrop close it, focus goes back to the button that opened it. */
  var VIEWS = [["sms", "SMS", "sms", "No mobile number"], ["email", "Email", "mail", "No email address"], ["order", "Receipt", "order", "No order yet"]];
  function drawer(kind, r, opener) {
    closeDrawer(false);
    var host = root(); if (!host) return;
    var name = typeof r.name === "string" ? r.name.trim() : "", mobile = mobileText(r.mobile), email = emailText(r.email), siteName = S && S.siteName || "";
    var usable = { sms: !!mobile, email: !!email, order: r.kind === "order" };
    var back = h("div", "jr-dw-backdrop"), dw = h("aside", "jr-dw"), head = h("div", "jr-dw-head"), x = h("button", "jr-dw-x"), av = h("span", "jr-dw-av jr-pr-av-" + tone(name), initials(name));
    var idn = h("span", "jr-dw-id"), nm = h("span", "jr-dw-name", name || NO_NAME);
    dw.setAttribute("role", "dialog"); dw.setAttribute("aria-modal", "true"); dw.setAttribute("aria-labelledby", "jr-dw-name"); nm.setAttribute("id", "jr-dw-name");
    x.setAttribute("type", "button"); x.setAttribute("aria-label", "Close"); x.setAttribute("title", "Close"); add(x, icon("arrow")); av.setAttribute("aria-hidden", "true");
    add(idn, nm, h("span", "jr-dw-sub", mobile || "No mobile number"), email ? h("span", "jr-dw-sub", email) : null); add(head, x, av, idn);
    var sw = h("div", "jr-dw-sws"), switches = {};
    sw.setAttribute("role", "group"); sw.setAttribute("aria-label", "Switch between SMS, Email and Receipt");
    VIEWS.forEach(function (v) {
      var b = h("button", "jr-dw-sw"); b.setAttribute("type", "button"); b.setAttribute("data-view", v[0]); add(b, icon(v[2]), h("span", "", v[1]));
      if (usable[v[0]]) b.addEventListener("click", function () { if (cur !== v[0]) openView(v[0]); });
      else { b.disabled = true; b.setAttribute("aria-disabled", "true"); b.setAttribute("title", v[3]); }
      switches[v[0]] = b; add(sw, b);
    });
    var body = h("div", "jr-dw-body"), foot = h("div", "jr-dw-foot"), cur = "", viewTok = 0;
    function alive(vt) { return dwClose === close && vt === viewTok; }
    function close(returnFocus) {
      if (dwClose !== close) return;
      dwClose = null; document.removeEventListener("keydown", onKey); dw.classList.remove("is-open"); back.classList.remove("is-open"); document.body.style.overflow = "";
      setTimeout(function () { back.remove(); dw.remove(); }, 200);
      if (returnFocus && opener && opener.focus) opener.focus();
    }
    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); close(true); return; }
      if (e.key !== "Tab") return;
      var items = Array.prototype.filter.call(dw.querySelectorAll("button, textarea, a"), function (n) { return !n.disabled && !n.hidden && n.getAttribute("aria-disabled") !== "true"; });
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1], now = document.activeElement;
      if (e.shiftKey && (now === first || items.indexOf(now) < 0)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (now === last || items.indexOf(now) < 0)) { e.preventDefault(); first.focus(); }
    }
    x.addEventListener("click", function () { close(true); });
    back.addEventListener("click", function () { close(true); });
    add(dw, head, sw, body, foot); add(host, back, dw);
    dwClose = close; document.addEventListener("keydown", onKey); document.body.style.overflow = "hidden";
    setTimeout(function () { back.classList.add("is-open"); dw.classList.add("is-open"); }, 0);

    /* One view of the drawer: the receipt (the order summary) or a message thread with its reply box. Switching builds the next view in place, so nothing closes. */
    function openView(k) {
      var vt = ++viewTok, first = cur === "";
      cur = k; clear(body); clear(foot);
      Object.keys(switches).forEach(function (key) { var on = key === k; switches[key].classList.toggle("is-on", on); switches[key].setAttribute("aria-pressed", String(on)); });
      if (!first) say(labelOf(VIEWS.map(function (v) { return [v[0], v[1]]; }), k));
      if (k === "order") {
        foot.hidden = true;
        var list = h("dl", "jr-facts"), pay = PAY[r.payment_status];
        fact(list, "Order number", r.order_number || ""); fact(list, "Customer", name); fact(list, "Placed", stamp(r.placed_at));
        if (pay) fact(list, "Payment", h("span", "chip chip-" + pay[0], pay[1]));
        fact(list, "Amount", peso(r.price_centavos));
        fact(list, "Registration", r.registration_status ? (REG[r.registration_status] || human(r.registration_status)) : "No registration yet");
        add(body, list, add(h("div", "jr-dw-actions"), D.el("a", { "class": "no-btn no-btn-primary", href: orderLink(r.order_id) }, "View full order")));
        if (first) x.focus();
        return;
      }
      foot.hidden = false;
      var sms = k === "sms", MAXL = sms ? SMS_MAX : MSG_MAX, to = sms ? mobile : email, thread = { ref: "", key: null, busy: false };
      var errBox = h("p", "jr-dw-err"), cnt = h("span", "jr-dw-count", "0 / " + MAXL); errBox.hidden = true;
      var ta = D.el("textarea", { "class": "jr-dw-ta", rows: "3", maxlength: String(MAXL), placeholder: "Type your message...", "aria-label": "Your message" });
      var send = h("button", "no-btn no-btn-primary jr-dw-send", "Send"); send.setAttribute("type", "button"); send.disabled = true;
      add(foot, ta, errBox, add(h("div", "jr-dw-frow"), cnt, send));
      add(body, h("p", "jr-meta", "Loading…"));
      function fail(t) { errBox.textContent = t; errBox.hidden = !t; }
      function sync() { var n = ta.value.length; cnt.textContent = n + " / " + MAXL + (sms && n > SMS_MAX && n <= MAXL ? " \u00b7 sent as 2 texts" : ""); send.disabled = thread.busy || !ta.value.trim() || n > MAXL; }
      function room(data) { if (!sms || !data || typeof data.max_length !== "number" || !isFinite(data.max_length) || data.max_length <= 0) return; MAXL = Math.floor(data.max_length); ta.setAttribute("maxlength", String(MAXL)); sync(); }
      ta.addEventListener("input", function () { fail(""); sync(); });
      function readThread(ref) {
        D.call("GET", "/sites/" + S.site + "/inquiries/conversations/" + encodeURIComponent(ref) + "/", null, true).then(function (res) {
          if (!alive(vt) || res.status === 401) return;
          if (res.ok && res.data && typeof res.data === "object") { room(res.data); drawThread(body, res.data.messages); }
        });
      }
      /* Find this person's stored conversation: the list is asked for exactly this mobile (texts) or email (the other channels), so the server matches the contact and at most
         the newest one is opened (CONTRACT partner-ui-fix1-be F6.7). No conversation: the thread stays empty; a text Send starts one through the store's SMS line, an email Send opens the owner's mail app. */
      function found(hit) {
        if (!alive(vt)) return;
        if (!hit) { drawThread(body, []); return; }
        thread.ref = hit.ref;
        drawThread(body, hit.messages);
      }
      function look() {
        var url = "/sites/" + S.site + "/inquiries/conversations/?channel=" + (sms ? "sms&contact_mobile=" + encodeURIComponent(intl(mobile)) : "nosms&contact_email=" + encodeURIComponent(email));
        D.call("GET", url, null, true).then(function (res) {
          if (!alive(vt) || res.status === 401) return;
          var items = (res.ok && res.data && Array.isArray(res.data.items) ? res.data.items : []).filter(function (i) { return i && typeof i.ref === "string"; });
          if (!items.length) { found(null); return; }
          D.call("GET", "/sites/" + S.site + "/inquiries/conversations/" + encodeURIComponent(items[0].ref) + "/", null, true).then(function (t) {
            if (!alive(vt)) return;
            if (t && t.ok) room(t.data);
            found(t && t.ok && t.data && Array.isArray(t.data.messages) ? { ref: items[0].ref, messages: t.data.messages } : null);
          });
        });
      }
      if (!S || !S.site || (sms ? !/^(\+63|0)9\d{9}$/.test(mobile) : email.length < 2)) drawThread(body, []); else look();
      send.addEventListener("click", function () {
        var text = ta.value.trim(); if (!text || thread.busy) return;
        /* No stored conversation: a text goes out through the store's own SMS line as a new one for this number (compose by prospect_mobile); the other channels have no in-app
           new-message route, so Send opens the owner's mail app, prefilled (nothing is sent by us). */
        if (!thread.ref && !sms) { window.location.href = mailHref(to, siteName, text); setTimeout(function () { close(true); }, 0); return; }
        var starting = !thread.ref;
        thread.busy = true; thread.key = thread.key || newKey(); sync(); fail("");
        D.call("POST", starting ? "/sites/" + S.site + "/inquiries/sms/compose/" : "/sites/" + S.site + "/inquiries/conversations/" + encodeURIComponent(thread.ref) + "/reply/",
          starting ? { prospect_mobile: intl(mobile), text: text, idempotency_key: thread.key } : { text: text, idempotency_key: thread.key }, true).then(function (res) {
          thread.busy = false;
          if (!alive(vt) || res.status === 401) return;
          if (!res.ok || (res.data && res.data.state === "failed")) {
            if (res.status !== 0) thread.key = null; /* a lost answer keeps the key so nothing goes twice */
            fail(msgOf(res, "") || (res.data && typeof res.data.message === "string" && res.data.message) || "The message could not be sent."); sync(); return;
          }
          if (starting && res.data && typeof res.data.ref === "string") thread.ref = res.data.ref;
          thread.key = null; ta.value = ""; sync(); if (thread.ref) readThread(thread.ref); say("Message sent");
        });
      });
      if (first) ta.focus();
    }
    openView(usable[kind] ? kind : usable.sms ? "sms" : usable.email ? "email" : "order");
  }
  function fact(list, label, value) {
    if (value === "" || value == null) return;
    add(list, h("dt", "", label), typeof value === "string" ? h("dd", "", value) : add(h("dd", ""), value));
  }
  /* The link Email Send opens when there is no stored conversation (Coach Ed, 2026-11-16, option A): the owner's own mail app, prefilled. NegosyoOnline sends nothing,
     makes no request, and stores or logs neither the message nor the recipient. encodeURIComponent (never "+") keeps spaces, &, newlines and emoji intact.
     mailto:<address>?subject=...&body=..., the subject only when the site name is known. Texts never use a phone link: they go through the store's SMS line. */
  function mailHref(address, siteName, msg) {
    var q = (siteName ? "subject=" + encodeURIComponent("From " + siteName) + "&" : "") + "body=" + encodeURIComponent(msg);
    return "mailto:" + address + "?" + q;
  }

  /* ---------- load ---------- */

  function show() {
    var mine = ++token, r = clear(root());
    S = { site: null, pr: { stage: "", q: "", funnel: "", page: 1, data: null, state: "loading", req: 0, timer: null } };
    r.setAttribute("aria-busy", "true");
    add(r, h("p", "jr-meta", "Loading…"));
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== token || res.status === 401) return;
      if (!res.ok) { failed(msgOf(res, "")); return; }
      var sites = D.sitesOf(res);
      S.site = sites.length ? D.siteFromQuery(sites.map(function (s) { return s.id; })) : null;
      if (!S.site) { unavailable(); return; }
      S.siteName = (root().getAttribute("data-store-name") || "").trim(); /* the store's name, from the page: the shim's site has none */
      var r2 = clear(root()); r2.removeAttribute("aria-busy");
      add(r2, prospectsCard()); prRead();
    });
  }
  function hide() { token++; closeDrawer(false); if (S && S.pr && S.pr.timer) clearTimeout(S.pr.timer); S = null; say(""); var r = root(); if (r) { r.removeAttribute("aria-busy"); clear(r); } }
  /* ---------- screens ---------- */

  function plain(title, text, retry) {
    var r = clear(root()); r.removeAttribute("aria-busy");
    var c = h("section", "jr-card jr-note-card"), t = h("h2", "jr-h2", title);
    add(c, t, text ? h("p", "jr-lead", text) : null);
    if (retry) { var b = h("button", "no-btn no-btn-ghost", "Try again"); b.setAttribute("type", "button"); b.addEventListener("click", function () { show(); }); add(c, b); }
    add(r, c); say(title);
  }
  function unavailable() { plain("The Prospect List is not available yet", "It shows for Santé stores once the Membership Pack is on. There is nothing to set up here for now."); }
  function failed(m) { plain("We could not load the Prospect List", m || "Please check your connection and try again.", true); }

  /* ---------- the prospects card ---------- */

  /* HEADER-FILTER-UNIFORM (Coach Ed, 2026-12-06): the filter row is My Team's (pack-store-contacts.css .ct-bar): the search on the left, then the segmented pills (.ct-seg, with the stage counts).
     The title and the one-line description are the card head of the Partnership frame; the search no longer moves into it. */
  function prospectsCard() {
    var c = h("section", "jr-card jr-pr-card"), t = h("h2", "jr-pr-title jr-sr", "Store Prospect List"), main = h("div", "jr-pr-main");
    c.setAttribute("aria-labelledby", "jr-h-prospects"); t.setAttribute("id", "jr-h-prospects");
    var search = h("label", "ct-qpill ct-search"), lab = D.el("span", { "class": "jr-sr" }, "Search by name, order number, mobile or email");
    var inp = D.el("input", { id: "jr-pr-q", type: "search", "class": "ct-qinput", placeholder: "Search prospects\u2026", autocomplete: "off", maxlength: "120" });
    inp.addEventListener("input", function () {
      var pr = S && S.pr; if (!pr) return;
      if (pr.timer) clearTimeout(pr.timer);
      pr.timer = setTimeout(function () { pr.timer = null; var v = inp.value.trim(); if (v !== pr.q) { pr.q = v; pr.page = 1; prRead(); } }, 300);
    });
    /* 1200-1439px: the search is its 140px minimum, so the placeholder is the short "Search\u2026" there (the full wording from 1440px up and on the phone) */
    if (window.matchMedia) { var mq = window.matchMedia("(min-width: 1200px) and (max-width: 1439px)"), ph = function () { inp.placeholder = mq.matches ? "Search\u2026" : "Search prospects\u2026"; }; ph(); if (mq.addEventListener) mq.addEventListener("change", ph); }
    add(search, icon("search"), lab, inp);
    var chips = h("div", "ct-seg ct-seg-scroll"); chips.setAttribute("id", "jr-pr-chips"); chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Filter prospects by stage");
    /* The funnel dropdown (the house dropdown, never native): All funnels (default), Membership Pack page, Upgrade Sale. It combines with the search and the stage pills; a change goes back to page 1. */
    var fsel = h("div", "jr-fsel"), sel = D.el("select", { id: "jr-pr-funnel", "class": "jr-fsel-select" });
    PR_FUNNELS.forEach(function (f) { var o = D.el("option", { value: f[0] }, f[1]); if (f[0] === "") o.selected = true; sel.appendChild(o); });
    if (S && S.pr.funnel) sel.value = S.pr.funnel;
    add(fsel, sel);
    var bar = h("div", "ct-bar ct-bar-fixed ct-bar-funnel"); add(bar, search, chips, fsel);
    D.combo(sel, "Funnel");
    sel.addEventListener("change", function () {
      var pr = S && S.pr; if (!pr || sel.value === pr.funnel) return;
      pr.funnel = sel.value; pr.page = 1; prRead();
    });
    var body = h("div", "jr-pr-body"); body.setAttribute("id", "jr-pr-body");
    add(main, t, bar, body); add(c, main);
    prChips(); prBody();
    return c;
  }
  function prRead() {
    var mine = token, pr = S.pr, req = ++pr.req;
    pr.state = "loading"; prBody();
    D.call("GET", prPath(S.site, pr), null, true).then(function (res) {
      if (mine !== token || !S || req !== pr.req || res.status === 401) return;
      if (res.status === 404) { unavailable(); return; }
      if (!res.ok) { pr.state = "error"; pr.err = msgOf(res, ""); prBody(); return; }
      pr.data = res.data || {}; pr.state = "ok";
      if (typeof pr.data.page === "number" && pr.data.page !== pr.page) pr.page = pr.data.page;
      prChips(); prBody(); say("Prospects updated");
    });
  }
  /* One segmented bar, My Team's pills: All and the six stages, each with its count from stage_counts (a pill shows no number until the list has loaded). */
  function prChips() {
    var box = byId("jr-pr-chips"); if (!box || !S) return;
    var pr = S.pr, counts = pr.data && pr.data.stage_counts || {};
    clear(box);
    [["", "All"]].concat(PR_FILTERS).forEach(function (st) {
      var n = counts[st[0] === "" ? "all" : st[0]], on = pr.stage === st[0];
      var b = h("button", "ct-seg-b" + (on ? " is-on" : ""));
      b.setAttribute("type", "button"); b.setAttribute("aria-pressed", String(on));
      add(b, h("span", "ct-chip-name", st[1]));
      if (typeof n === "number") { add(b, h("span", "ct-chip-n tnum", count(n))); var lbl = st[1] + ", " + count(n) + (n === 1 ? " person" : " people"); b.setAttribute("aria-label", lbl); b.setAttribute("title", lbl); }
      b.addEventListener("click", function () { if (pr.stage === st[0]) return; pr.stage = st[0]; pr.page = 1; prChips(); prRead(); });
      add(box, b);
    });
  }
  function contactLine(kind, text) {
    return add(h("span", "jr-pr-ct"), icon(kind), h("span", "jr-pr-ct-t", text));
  }
  function actBtn(kind, label, onClick) {
    var b = h("button", "jr-act"); b.setAttribute("type", "button"); b.setAttribute("aria-label", label); b.setAttribute("title", label);
    add(b, icon(kind)); b.addEventListener("click", function () { onClick(b); });
    return b;
  }
  function prRow(r) {
    var tr = h("tr"), name = typeof r.name === "string" ? r.name.trim() : "", order = r.kind === "order", mobile = mobileText(r.mobile), email = emailText(r.email);
    var who = h("div", "jr-pr-who"), av = h("span", "jr-pr-av jr-pr-av-" + tone(name), initials(name)); av.setAttribute("aria-hidden", "true");
    var txt = h("span", "jr-pr-id");
    add(txt, h("span", "jr-pr-name" + (name ? "" : " is-blank"), name || NO_NAME), h("span", "jr-pr-sub", prSource(r.source)));
    add(who, av, txt);
    var contact = h("div", "jr-pr-contact");
    if (mobile) add(contact, contactLine("phone", mobile));
    if (email) add(contact, contactLine("mail", email));
    if (!mobile && !email) add(contact, h("span", "jr-pr-none", "–"));
    var st = prStage(r.stage), stage = h("span", "chip chip-" + (PR_TONE[r.stage] || "neutral"), st);
    var reg = r.registration_status ? h("span", "jr-pr-reg", REG[r.registration_status] || human(r.registration_status)) : null;
    var who2 = name ? " " + name : "", acts = h("div", "jr-acts");
    /* Three fixed slots (SMS, Email, Receipt) so each icon lines up down the column on a desktop; an absent action leaves an empty slot (hidden on a phone card). */
    function slot(btn) { var s = h("span", "jr-act-slot" + (btn ? "" : " is-empty")); if (btn) add(s, btn); else s.setAttribute("aria-hidden", "true"); return s; }
    add(acts, slot(mobile ? actBtn("sms", "SMS" + who2, function (b) { drawer("sms", r, b); }) : null),
      slot(email ? actBtn("mail", "Email" + who2, function (b) { drawer("email", r, b); }) : null),
      slot(order ? actBtn("order", "Open order " + (r.order_number || ""), function (b) { drawer("order", r, b); }) : null));
    [["jr-pr-c-who", who], ["jr-pr-c-contact", contact], ["jr-pr-c-video", videoBar(r.video_percent)], ["jr-pr-c-stage", add(h("div", "jr-pr-stage"), stage, reg)],
      ["jr-pr-c-when", h("span", "", stamp(r.last_activity))], ["jr-pr-c-act", acts]].forEach(function (x) { add(tr, add(h("td", x[0]), x[1])); });
    return tr;
  }
  /* The video progress: a bar and the percent, never blanked: a row with no video data (an order with no linked visit, a message) shows 0% (PARTNER-UI-UPDATE-1-FIX-3 H3). */
  function videoBar(v) {
    var pct = Math.max(0, Math.min(100, typeof v === "number" && isFinite(v) ? Math.floor(v) : 0)), w = h("span", "jr-pr-video"), track = h("span", "jr-pr-track"), fill = h("span", "jr-pr-fill");
    fill.style.width = pct + "%"; add(track, fill);
    add(w, track, h("span", "jr-pr-pct", pct + "%"));
    return w;
  }
  function prBody() {
    var box = byId("jr-pr-body"); if (!box || !S) return;
    var pr = S.pr, d = pr.data; clear(box);
    if (pr.state === "loading" && !d) { add(box, h("p", "jr-meta", "Loading…")); return; }
    if (pr.state === "error") {
      var b = h("button", "no-btn no-btn-ghost", "Try again"); b.setAttribute("type", "button"); b.addEventListener("click", function () { prRead(); });
      add(box, h("p", "jr-state", "We could not load the prospects."), h("p", "jr-hint", pr.err || "Please check your connection and try again."), b); return;
    }
    var rows = d && Array.isArray(d.results) ? d.results.filter(function (r) { return r && typeof r === "object"; }) : [];
    box.setAttribute("aria-busy", pr.state === "loading" ? "true" : "false");
    if (!rows.length) {
      var all = d && d.stage_counts && num(d.stage_counts.all) > 0;
      add(box, h("p", "jr-empty", all ? "No one matches this search or stage." : "No prospects yet.")); return;
    }
    var t = h("table", "jr-table jr-pr-table"), hd = h("thead"), tr = h("tr"), tbd = h("tbody");
    ["Prospect", "Contact", "Video progress", "Stage", "Last activity", "Action"].forEach(function (x, i) {
      var th = h("th", i === 5 ? "jr-pr-th-act" : "", x); th.setAttribute("scope", "col"); add(tr, th);
    });
    rows.forEach(function (r) { add(tbd, prRow(r)); });
    add(t, add(hd, tr), tbd); add(box, add(h("div", "jr-scroll"), t));
    var pages = num(d.pages) || 1, page = num(d.page) || 1, total = num(d.total), foot = h("div", "jr-pr-foot");
    add(foot, h("span", "jr-pr-count", count(total) + (total === 1 ? " person" : " people")));
    if (pages > 1) {
      var nav = h("div", "jr-pr-pager"), prev = h("button", "no-btn no-btn-ghost", "Previous"), next = h("button", "no-btn no-btn-ghost", "Next");
      prev.setAttribute("type", "button"); next.setAttribute("type", "button");
      prev.disabled = page <= 1; next.disabled = page >= pages;
      prev.addEventListener("click", function () { if (pr.page > 1) { pr.page -= 1; prRead(); } });
      next.addEventListener("click", function () { if (pr.page < pages) { pr.page += 1; prRead(); } });
      add(nav, prev, h("span", "jr-pr-page", "Page " + count(page) + " of " + count(pages)), next); add(foot, nav);
    }
    add(box, foot);
  }

  window.NOStoreProspects = { show: show, hide: hide, util: { initials: initials, videoBar: videoBar, prPath: prPath, count: count, human: human, orderLink: orderLink, mobileText: mobileText, peso: peso, mailHref: mailHref } };
})();
