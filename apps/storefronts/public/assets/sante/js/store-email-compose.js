/* The store owner's New email screen of Email Marketing in the Santé Dashboard (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU): the pieces store-inbox.js (the Inbox, in its "email" mode)
   uses to start an email to a member, as store-sms-text.js does for a text. It asks window.NOOwner (owner-dash.js), so every call goes to this storefront's own proxy
   /dashboard/store/api/ and never to Django: GET inquiries/email/status/, POST inquiries/email/compose/ {email, subject, text, idempotency_key} and GET members/?q= for the picker.
   While the feature is off (available not true, or a 404 from any of these) nothing here shows or does anything. The person is picked from the members list (the one house dropdown),
   or an address typed into it; the subject and the body are plain text only, no HTML, no attachment. The server's own `message` is what a refusal shows (never the error code).
   Every word from the API reaches the page through textContent only. Plain ES5. */
(function () {
  var SUBJECT_MAX = 200, BODY_MAX = 5000;
  var ADDRESS = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}$/;

  /* The feature exists only while GET .../email/status/ says so. */
  function available(st) { return !!st && st.available === true; }
  function validAddress(a) { return typeof a === "string" && a.length <= 254 && ADDRESS.test(a.trim()); }
  /* What is wrong with an email before it is sent, or "" (empty is not an error: Send stays off). The server decides in the end. */
  function problem(subject, body) {
    if (String(subject || "").length > SUBJECT_MAX) return "The subject is over " + SUBJECT_MAX + " characters. Shorten it to send.";
    if (String(body || "").length > BODY_MAX) return "The message is over " + BODY_MAX + " characters. Shorten it to send.";
    return "";
  }
  /* The members to offer: an email address on file and an account that is not closed. Each is { key: "m:<id>", id, name, email, label }; the key is the select option's value. */
  function memberItems(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (m) {
      if (!m || typeof m.id !== "string" || !m.id || m.closed === true || !validAddress(m.email)) return;
      var name = typeof m.full_name === "string" && m.full_name.trim() ? m.full_name.trim() : "Member";
      out.push({ key: "m:" + m.id, id: m.id, name: name, email: m.email.trim(), label: name + " · " + m.email.trim() });
    });
    return out;
  }
  /* An address typed into the box that no member matched: offered as its own row. */
  function typedItem(q) {
    var a = String(q || "").trim();
    return validAddress(a) ? { key: "a:" + a.toLowerCase(), id: "", name: a, email: a, label: "Send to " + a } : null;
  }
  /* The compose body: exactly what the contract takes. */
  function composeBody(item, subject, text, key) { return { email: item.email, subject: subject, text: text, idempotency_key: key }; }
  /* The words for a compose answer that did not go. res: the call's answer. */
  function refusal(res) {
    var d = res && res.data, f = d && d.fields, first = f ? f[Object.keys(f)[0]] : null;
    if (d && typeof d.message === "string" && d.message) return d.message;
    if (Array.isArray(first) && typeof first[0] === "string" && first[0]) return first[0];
    if (res && res.status === 0) return "We could not confirm it was sent. Press Try again: it will not be sent twice.";
    if (res && res.status === 429) return "Too many emails have been sent from this store. Please wait and try again.";
    if (res && res.status === 404) return "This person cannot be emailed.";
    return "The email could not be sent.";
  }

  /* ui: { D, h, add, clear, btn, busy, icon, combo, newKey, site, say, home, back, done(ref, name), gone() }. host: the thread pane. */
  function compose(host, ui) {
    var D = ui.D, h = ui.h, add = ui.add;
    var st = { state: "loading", status: null, found: [], pick: null, subject: "", text: "", key: null, sending: false, err: "", timer: null, srun: 0, dead: false, searching: false, q: "" };
    var base = "/sites/" + ui.site + "/inquiries/email/";
    function stop() { st.dead = true; if (st.timer) { clearTimeout(st.timer); st.timer = null; } }
    function readStatus(then) {
      D.call("GET", base + "status/", null, true).then(function (res) {
        if (st.dead || res.status === 401) return;
        if (res.status === 404) { ui.gone(); return; }
        if (!res.ok || !res.data || typeof res.data !== "object") { st.state = "failed"; draw(); return; }
        if (!available(res.data)) { ui.gone(); return; }
        st.status = res.data; st.state = "ready";
        if (then) then(); else draw();
      });
    }
    function head() {
      var row = h("div", "ib-thead ib-thead-new"), back = h("button", "ib-back"); back.setAttribute("type", "button"); back.setAttribute("id", "ib-back");
      back.appendChild(ui.icon("M15 6l-6 6 6 6")); back.appendChild(h("span", "", ui.home || "Inbox"));
      back.addEventListener("click", function () { stop(); ui.back(); });
      var nm = h("div", "ib-tname"); nm.appendChild(h("h2", "", "New email"));
      nm.appendChild(h("p", "ib-sub", "Email one of your members. Plain text only."));
      add(row, back, nm);
      return row;
    }
    function itemOf(key) {
      if (st.pick && st.pick.key === key) return st.pick;
      var all = st.found.slice(), typed = typedItem(st.q);
      if (typed) all.push(typed);
      return all.filter(function (m) { return m.key === key; })[0] || null;
    }
    /* The select behind the one house dropdown: the placeholder, the chosen person (kept even when a new search drops them), then what was found. */
    function fillSelect(sel) {
      while (sel.firstChild) sel.removeChild(sel.firstChild);
      sel.appendChild(D.el("option", { value: "" }, "Choose a member"));
      var list = st.found.slice(), typed = typedItem(st.q);
      if (typed && !list.some(function (m) { return m.email.toLowerCase() === typed.email.toLowerCase(); })) list.push(typed);
      if (st.pick && !list.some(function (m) { return m.key === st.pick.key; })) list.unshift(st.pick);
      list.forEach(function (m) { sel.appendChild(D.el("option", { value: m.key, "data-tag": m.id ? "Member" : "Address" }, m.label)); });
      sel.value = st.pick ? st.pick.key : "";
    }
    var selNode = null, readyFn = null;
    function field(labelText, node, id) {
      var f = h("div", "pm-field ib-fld"), l = h("label", "pm-label", labelText); l.setAttribute("for", id);
      return add(f, l, node);
    }
    function draw() {
      if (st.dead) return;
      ui.clear(host); host.classList.remove("is-hide-phone");
      host.setAttribute("aria-label", "New email");
      host.appendChild(head());
      var body = h("div", "ib-msgs ib-sms-new ib-email-new"); body.setAttribute("tabindex", "-1");
      host.appendChild(body);
      selNode = null; readyFn = null;
      if (st.state === "loading") { body.appendChild(h("p", "pm-meta ib-loading", "Opening…")); return; }
      if (st.state === "failed") {
        body.appendChild(h("p", "pm-meta", "We could not open the email screen just now. Nothing was sent."));
        body.appendChild(ui.btn("Try again", "primary", function (b) { ui.busy(b, true); st.state = "loading"; readStatus(); }));
        return;
      }
      /* 1. who: ONE house dropdown (type or pick; opening it selects nothing) listing members, and an address typed into it */
      var sel = D.el("select", { "class": "ib-input", id: "ib-em-pick" });
      fillSelect(sel);
      sel.addEventListener("change", function () { st.pick = itemOf(sel.value); if (readyFn) readyFn(); });
      body.appendChild(field("Member", sel, "ib-em-pick"));
      ui.combo(sel, "Member", { blankEmpty: true, remote: function (q) { search(q); }, emptyText: emptyText });
      selNode = sel;
      /* 2. the subject, 3. the message: no default words */
      var subj = D.el("input", { "class": "pm-input ib-input", id: "ib-em-s", type: "text", autocomplete: "off", maxlength: String(SUBJECT_MAX + 40) });
      subj.value = st.subject;
      body.appendChild(field("Subject", subj, "ib-em-s"));
      var ta = h("textarea", "pm-input ib-ta"); ta.setAttribute("id", "ib-em-t"); ta.setAttribute("rows", "6"); ta.setAttribute("aria-describedby", "ib-em-c ib-em-e"); ta.setAttribute("maxlength", String(BODY_MAX + 40));
      ta.value = st.text;
      body.appendChild(field("Message", ta, "ib-em-t"));
      var count = h("span", "ib-count", ""); count.setAttribute("id", "ib-em-c");
      var err = h("p", "field-err", ""); err.setAttribute("id", "ib-em-e"); err.setAttribute("role", "alert");
      var go = ui.btn("Send email", "primary", function (b) { send(b); }); go.setAttribute("id", "ib-em-go");
      body.appendChild(err);
      body.appendChild(add(h("div", "ib-rfoot"), count, go));
      function ready() {
        var p = problem(subj.value, ta.value);
        count.textContent = ta.value.length + " / " + BODY_MAX;
        err.textContent = st.err || p; err.hidden = !(st.err || p);
        go.disabled = !!p || !subj.value.trim() || !ta.value.trim() || !st.pick || st.sending;
      }
      readyFn = ready;
      subj.addEventListener("input", function () { st.subject = subj.value; st.err = ""; ready(); });
      ta.addEventListener("input", function () { st.text = ta.value; st.err = ""; ready(); });
      ready();
    }
    function emptyText(q) {
      if (String(q || "").trim().length < 2) return "Type at least 2 letters of a name or an email address";
      return st.searching ? "Searching…" : "No members found. Type a full email address to send to it.";
    }
    /* The search: at least two characters, 300 ms after the last key; only the newest answer is used. */
    function search(raw) {
      if (st.timer) clearTimeout(st.timer);
      var q = String(raw || "").trim(), run = ++st.srun;
      st.q = q;
      if (q.length < 2) { st.searching = false; st.found = []; if (selNode) { fillSelect(selNode); selNode.ibRedraw(); } return; }
      if (selNode) { fillSelect(selNode); selNode.ibRedraw(); } /* an address typed in full is offered at once */
      st.searching = true;
      st.timer = setTimeout(function () {
        st.timer = null;
        D.call("GET", "/sites/" + ui.site + "/members/?q=" + encodeURIComponent(q), null, true).then(function (r) {
          if (st.dead || run !== st.srun || r.status === 401) return;
          st.found = r.ok && r.data ? memberItems(r.data.members) : []; st.searching = false;
          if (selNode) { fillSelect(selNode); selNode.ibRedraw(); }
        });
      }, 300);
    }
    function send(b) {
      if (st.sending || !st.pick) return;
      var chosen = st.pick, subject = st.subject.trim(), text = st.text.trim();
      if (!subject || !text) return;
      var key = st.key || ui.newKey(); st.key = key; st.sending = true; st.err = ""; ui.busy(b, true);
      D.call("POST", base + "compose/", composeBody(chosen, subject, text, key), true).then(function (res) {
        st.sending = false;
        if (st.dead || res.status === 401) return;
        if (!res.ok) {
          if (res.status !== 0) st.key = null; /* an email the API never saw can use a new key; a lost answer keeps it so nothing goes twice */
          st.err = refusal(res);
          if (res.status === 404) { readStatus(); return; } /* one 404 is a person who cannot be emailed or a feature that went away: read the status again, which says which */
          draw(); return;
        }
        var d = res.data || {};
        if (d.state === "failed") { st.key = null; st.err = typeof d.message === "string" && d.message ? d.message : "The email could not be sent."; draw(); return; }
        st.key = null; stop();
        ui.say("Email is being sent.");
        ui.done(typeof d.ref === "string" ? d.ref : "", chosen.name);
      });
    }
    readStatus();
    return { stop: stop };
  }

  window.NOStoreInboxEmail = { compose: compose,
    util: { available: available, validAddress: validAddress, problem: problem, memberItems: memberItems, typedItem: typedItem, composeBody: composeBody, refusal: refusal, SUBJECT_MAX: SUBJECT_MAX, BODY_MAX: BODY_MAX } };
})();
