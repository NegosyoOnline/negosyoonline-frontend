/* "Link your Santé Dashboard" (ClickUp z8uq9mpr5g, S0 of the sales menus): a card in Account Settings for an Account that has a Santé site.
   The owner types the email of their member account on their own store, presses Send code, types the code and is linked; the
   Santé Dashboard on the store then shows the owner's store menus. Unlink is in the same card, behind a confirm.
   account.js draws the Account Settings page and calls NOOwnerLink.card() while it does; this file reads GET /sites/ itself (the card is the
   only place on that page that is about one site; account.js reads no site) and picks the Santé site the way the other dash pages do
   (D.siteFromQuery over the Santé sites). It makes no request until the card is drawn. The card is hidden when there is no Santé site and
   when the link routes answer 404 (a site that is not a Santé site, or members switched off) or 403 (a billing-only account).
   Routes (the backend contract, /v1/sites/{id}/owner-link/): GET, POST send {email}, POST verify {email, code}, POST unlink {}.
   The send step never says whether the email exists: its answer is the same neutral line either way, and this file shows its own copy.
   Tenant safety as in the other dash pages: the site id comes only from GET /sites/, an answer for an older card is dropped, nothing is
   stored in the browser, and an email or a code only travels in a JSON body, never in an address, a toast or a log. Plain ES5. API strings reach the
   page through D.el, textContent or input.value only. */
(function () {
  var D = window.NODash, A = window.NOAccount, U = A && A.ui;
  var PATH = "/owner-link/";
  var TITLE = "Link your Santé Dashboard";
  var SENT = "If that email belongs to a member of your store, we sent a code.";
  var NO_MEMBER = "No member account on your store yet? Buy or claim on your store first, then come back here to link it.";
  var WAIT = 60; /* the backend allows one send a minute per email */
  var TOO_MANY = "Too many tries. Please wait a few minutes, then try again.";
  var WRONG = "That code is not right. Check it and try again.";
  var EXPIRED = "That code has expired. Send a new code.";
  var BURNED = "Too many wrong tries on that code. Send a new code.";
  var DOWN = "That did not work. Please try again.";
  /* memory only, never stored: step is "email" (unlinked, asking for the email), "code" (sent) or "linked" */
  var S = { seq: 0, site: null, link: null, step: "email", email: "", node: null, busy: false, timer: null };

  function el(tag, attrs, text) { return D.el(tag, attrs || {}, text); }
  function str(v) { return typeof v === "string" ? v : ""; }
  function plainEmail(v) { return String(v || "").trim(); }
  function pathFor(site, tail) { return "/sites/" + site.id + PATH + (tail ? tail + "/" : ""); }
  function messageOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function codeOf(res) { return res && res.data && typeof res.data.code === "string" ? res.data.code : ""; }
  function isLink(d) { return !!d && typeof d === "object" && typeof d.linked === "boolean"; }
  function stopTimer() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }
  function santeSites(res) { return D.sitesOf(res).filter(function (s) { return s && s.template === "sante" && typeof s.id === "string"; }); }
  function storeName(site) { return str(site && (site.display_name || site.business_name)) || "your store"; }
  function mine() { return S.node && S.node.isConnected !== false ? S.node : null; }

  /* The wording for a refusal. 429 is the same line whichever step it came from; a wrong code is never a lock-out message. */
  function refusal(res, step) {
    if (res.status === 429 || codeOf(res) === "rate_limited") return TOO_MANY;
    if (step === "verify") {
      var c = codeOf(res);
      if (c === "wrong_code") return WRONG;
      if (c === "code_expired") return EXPIRED;
      if (c === "code_burned") return BURNED;
    }
    if (res.status === 422 && res.data && typeof res.data.fields === "object" && res.data.fields && res.data.fields.email) return str(res.data.fields.email) || "Enter a valid email address.";
    return messageOf(res, DOWN);
  }
  /* "since 3 December 2026" in Philippine time, or nothing when the date cannot be read. */
  function sinceText(iso) { var d = D.date(iso); return d ? " since " + d : ""; }

  /* ---- the card's skeleton and its states ---- */
  function shell() {
    var c = el("section", { "class": "dash-card acct-card acct-card-owner", "aria-labelledby": "h-acct-owner", id: "acct-owner-card" });
    c.hidden = true;
    c.appendChild(el("h2", { id: "h-acct-owner" }, TITLE));
    c.appendChild(el("div", { id: "acct-owner-body" }));
    return c;
  }
  function body() { var n = mine(); return n ? n.querySelector("#acct-owner-body") : null; }
  function clear(n) { n.textContent = ""; }
  function intro(site) {
    return el("p", { "class": "dash-copy" }, "Link your member account on " + storeName(site) + " to open your store tools inside your Santé Dashboard. Only you, the Account owner, can link it.");
  }
  function errLine(id) { var p = el("p", { "class": "ob-err", id: id, role: "alert" }); p.hidden = true; return p; }
  function showErr(p, text) { p.textContent = text; p.hidden = !text; }
  function focusId(id) { var n = document.getElementById(id); if (n && n.focus) n.focus(); }

  function render(focus) {
    var n = mine(), b = body();
    if (!n || !b || !S.site) return;
    stopTimer();
    clear(b);
    n.hidden = false;
    if (S.step === "linked" && S.link) drawLinked(b);
    else if (S.step === "code") drawCode(b);
    else drawEmail(b);
    if (focus) focusId(focus);
  }
  function drawLoading(b) { clear(b); var p = el("p", { "class": "dash-copy", role: "status" }, "Loading…"); b.appendChild(p); }
  function drawLoadError() {
    var b = body(), n = mine();
    if (!b || !n) return;
    n.hidden = false;
    clear(b);
    var box = el("div", { "class": "err-box", role: "alert" });
    box.appendChild(el("p", {}, "We could not load this. Check your connection and try again."));
    var again = el("button", { type: "button", "class": "no-btn no-btn-primary", id: "acct-owner-retry" }, "Try again");
    again.addEventListener("click", function () { start(); });
    box.appendChild(again);
    b.appendChild(box);
  }

  /* Unlinked: the email of the member account, then Send code. */
  function drawEmail(b) {
    b.appendChild(intro(S.site));
    var f = U.field({ id: "acct-owner-email", name: "owner_email", label: "Email of your member account", kind: "email", value: S.email });
    var form = el("form", { "class": "acct-owner-form", novalidate: "" });
    form.appendChild(f.box);
    var send = el("button", { type: "submit", "class": "no-btn no-btn-primary acct-full", id: "acct-owner-send" }, "Send code");
    form.appendChild(send);
    form.addEventListener("submit", function (e) { e.preventDefault(); sendCode(f, send); });
    b.appendChild(form);
    b.appendChild(el("p", { "class": "dash-copy acct-note" }, NO_MEMBER));
  }
  function sendCode(f, btn, again) {
    var email = plainEmail(f ? f.input.value : S.email), site = S.site, my = S.seq;
    if (f) U.setErrors({ email: f }, null);
    if (!email) { if (f) U.setErrors({ email: f }, { email: "Enter the email of your member account." }); return Promise.resolve(); }
    if (S.busy) return Promise.resolve();
    S.busy = true;
    if (btn) btn.disabled = true;
    return D.call("POST", pathFor(site, "send"), { email: email }, true).then(function (res) {
      S.busy = false;
      if (my !== S.seq || !mine()) return;
      if (btn) btn.disabled = false;
      if (res.status === 401) return;
      if (res.ok) { S.email = email; S.step = "code"; render("acct-owner-code"); startWait(); return; }
      if (res.status === 404 || res.status === 403) { hide(); return; }
      var text = refusal(res, "send");
      if (again) { var live = document.getElementById("acct-owner-code-note"); if (live) showErr(live, text); return; }
      if (f) U.setErrors({ email: f }, { email: text });
    });
  }

  /* Sent: the neutral line, the six boxes, Verify, a new code, a different email. */
  function drawCode(b) {
    b.appendChild(el("p", { "class": "dash-copy", id: "acct-owner-sent", role: "status" }, SENT));
    var f = U.field({ id: "acct-owner-code", name: "owner_code", label: "Code", kind: "code" });
    var form = el("form", { "class": "acct-owner-form", novalidate: "" });
    form.appendChild(f.box);
    var line = errLine("acct-owner-code-note");
    form.appendChild(line);
    var go = el("button", { type: "submit", "class": "no-btn no-btn-primary acct-full", id: "acct-owner-verify" }, "Link my account");
    form.appendChild(go);
    form.addEventListener("submit", function (e) { e.preventDefault(); verify(f, line, go); });
    b.appendChild(form);
    var hint = el("p", { "class": "dash-copy acct-note" }, "Didn’t get it? ");
    var wait = el("span", { id: "acct-owner-wait" }, "");
    var resend = el("button", { type: "button", "class": "acct-code-resend", id: "acct-owner-resend" }, "Send a new code");
    resend.hidden = true;
    hint.appendChild(wait);
    hint.appendChild(resend);
    resend.addEventListener("click", function () {
      showErr(line, "");
      resend.disabled = true;
      sendCode(null, null, true).then(function () { resend.disabled = false; if (S.step === "code") { f.input.value = ""; if (typeof Event === "function" && f.input.dispatchEvent) f.input.dispatchEvent(new Event("input")); startWait(); } });
    });
    b.appendChild(hint);
    var back = el("button", { type: "button", "class": "acct-code-back", id: "acct-owner-back" }, "← Use a different email");
    back.addEventListener("click", function () { S.step = "email"; render("acct-owner-email"); });
    b.appendChild(back);
  }
  /* The resend line: a countdown, then the button. */
  function startWait() {
    var left = WAIT, wait = document.getElementById("acct-owner-wait"), resend = document.getElementById("acct-owner-resend");
    if (!wait || !resend) return;
    stopTimer();
    function paint() {
      wait.hidden = left <= 0; resend.hidden = left > 0;
      wait.textContent = left > 0 ? "You can ask for another in " + left + "s." : "";
    }
    paint();
    S.timer = setInterval(function () { left -= 1; paint(); if (left <= 0) stopTimer(); }, 1000);
  }
  function verify(f, line, btn) {
    var code = String(f.input.value || "").replace(/\D/g, ""), site = S.site, my = S.seq;
    U.setErrors({ code: f }, null);
    showErr(line, "");
    if (!/^\d{6}$/.test(code)) { U.setErrors({ code: f }, { code: "Enter all 6 digits of the code." }); return; }
    if (S.busy) return;
    S.busy = true;
    btn.disabled = true;
    D.call("POST", pathFor(site, "verify"), { email: S.email, code: code }, true).then(function (res) {
      S.busy = false;
      if (my !== S.seq || !mine()) return;
      btn.disabled = false;
      if (res.status === 401) return;
      if (res.ok && isLink(res.data) && res.data.linked) {
        S.link = res.data; S.step = "linked"; S.email = "";
        render("acct-owner-unlink");
        D.toast("Linked", "Your Santé Dashboard is linked to " + str(res.data.member_email_masked) + ".");
        return;
      }
      if (res.status === 404 || res.status === 403) { hide(); return; }
      var c = codeOf(res), text = refusal(res, "verify");
      if (c === "wrong_code") { U.setErrors({ code: f }, { code: text }); return; }
      showErr(line, text); /* expired, burned and too many leave the boxes alone and say what to do */
    });
  }

  /* Linked: who, since when, and Unlink behind a confirm. */
  function drawLinked(b) {
    var l = S.link;
    b.appendChild(el("p", { "class": "dash-copy" }, "Your Santé Dashboard on " + storeName(S.site) + " shows your store tools."));
    var row = el("div", { "class": "acct-set-row", id: "acct-owner-row" });
    row.appendChild(el("div", { "class": "acct-set-label" }, "Linked"));
    var value = el("div", { "class": "acct-set-value" });
    value.appendChild(el("span", { id: "acct-owner-linked" }, "Linked to " + str(l.member_email_masked) + sinceText(l.linked_at)));
    value.appendChild(el("span", { "class": "chip chip-ok" }, "Linked"));
    row.appendChild(value);
    var act = el("div", { "class": "acct-set-action" });
    var un = el("button", { type: "button", "class": "no-btn no-btn-ghost", id: "acct-owner-unlink" }, "Unlink");
    un.addEventListener("click", function () { openUnlink(un); });
    act.appendChild(un);
    row.appendChild(act);
    b.appendChild(row);
  }
  function openUnlink(opener) {
    var site = S.site, my = S.seq, dlg = U.openDialog(opener, "Unlink your Santé Dashboard?");
    dlg.appendChild(el("p", { "class": "dash-copy" }, "Your store tools will stop showing in your Santé Dashboard. Your store, your orders and your member account are not changed. You can link again at any time with a new code."));
    var err = errLine("acct-owner-unlink-err");
    dlg.appendChild(err);
    var go = U.btn("Unlink", true, function (b) {
      b.disabled = true; showErr(err, "");
      D.call("POST", pathFor(site, "unlink"), {}, true).then(function (res) {
        b.disabled = false;
        if (my !== S.seq || !mine()) return;
        if (res.ok && isLink(res.data) && !res.data.linked) {
          S.link = null; S.step = "email"; S.email = "";
          U.closeDialog();
          render("acct-owner-email");
          D.toast("Unlinked", "Your Santé Dashboard is no longer linked.");
          return;
        }
        if (res.status === 404 || res.status === 403) { U.closeDialog(); hide(); return; }
        showErr(err, refusal(res, "unlink"));
        b.focus();
      });
    }, "acct-owner-unlink-go");
    U.footer(dlg, [go]);
    if (U.dialogX) U.dialogX().focus(); /* destructive-safe default: the close button */
  }

  /* ---- reading the site and the link ---- */
  function hide() { var n = mine(); if (n) n.hidden = true; S.step = "email"; stopTimer(); }
  function start() {
    var my = ++S.seq, b = body();
    if (!mine() || !b) return;
    drawLoading(b);
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (my !== S.seq || res.status === 401) return;
      if (!res.ok) { drawLoadError(); return; }
      var sites = santeSites(res);
      if (!sites.length) { hide(); return; }
      var id = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      S.site = sites.filter(function (s) { return s.id === id; })[0] || sites[0];
      D.call("GET", pathFor(S.site), null, true).then(function (r) {
        if (my !== S.seq || r.status === 401) return;
        if (r.status === 404 || r.status === 403) { hide(); return; } /* not a Santé site, members off, or a billing-only account: no card */
        if (!r.ok || !isLink(r.data)) { drawLoadError(); return; }
        S.link = r.data.linked ? r.data : null;
        S.step = r.data.linked ? "linked" : "email";
        render();
      });
    });
  }

  /* account.js calls this each time it draws the page. A new card replaces the old one; an answer for the old one is dropped. */
  function card() {
    var n = shell();
    S.node = n; S.busy = false; S.seq++; stopTimer();
    /* the page is built before it is attached: read once it is in the document */
    setTimeout(start, 0);
    return n;
  }
  function reset() { S.seq++; S.site = null; S.link = null; S.step = "email"; S.email = ""; S.busy = false; S.node = null; stopTimer(); }

  window.NOOwnerLink = { card: card, reset: reset, util: { refusal: refusal, sinceText: sinceText, santeSites: santeSites } };
})();
