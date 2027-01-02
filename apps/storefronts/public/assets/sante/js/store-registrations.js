/* Ported to the Santé Dashboard (ClickUp z8uq9mptz0, S1 of the sales menus) from apps/dash/public/assets/js/registrations.js: the store owner's Orders. The calls keep the dash's own paths
   ("/sites/<id>/..."); window.NOOwner (owner-dash.js) drops the site part and the proxy /dashboard/store/api/ passes them on. Same rules as the dash file below. */
/* ORDERS-PAGE-REWORK (ClickUp z8uq9mq7zw): there is no Registrations tab any more. The order detail carries a "registration" block (the same row shape
   the list used) and section(row, hooks) draws it inside Action > Show details; hooks.reload() reads the order again after a write, hooks.redraw() draws the page again.
   Orders > Registrations (ClickUp z8uq9meyqj): the Subscriber encodes each paid Membership Package member in Santé by hand, presses
   Start, then Mark registered and pick the username Santé assigned. The member is then emailed once, from the store (the API sends it).
   Reads GET /sites/{id}/pack/registrations/?filter=to_register|registered, POST .../{member}/start/ and .../{member}/registered/
   with the row's state_version (backend apps/pack/api_owner.py). The dash decides nothing: every button comes from the row's status,
   and the date of birth, usernames, mobile and address are shown only when the API sends them (never on a registered row).
   API strings reach the page through textContent or D.el only. pack-orders.js asks this file to open and close. */
(function () {
  var D = window.NOOwner;
  var R = { busy: false, form: null, hooks: null, chips: {} };
  var STALE = "This registration changed. It was reloaded, try again.";
  var CARD_STALE = "This card or registration changed. It was reloaded, check the card before you save.";
  var CHIPS = { ready_to_register: ["chip chip-info", "Ready to register"], in_registration: ["chip chip-warn", "In registration"], registered: ["chip chip-ok", "Registered"] };
  var ERR_TEXT = { no_verified_email: "The member's email is not verified.", email_not_sent: "The email service did not accept it.", site_closed: "The store is closed.", bad_sender: "The store's sender address is not valid.", error: "Something went wrong." };

  function CARDS() { return window.NOCards || null; } /* store-activation-cards.js: the activation card box (ClickUp z8uq9n2utk) */
  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function an(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]/g, ""); } /* a Santé username is a-z and 0-9 only */
  function btn(label, cls, fn) { var b = h("button", "no-btn " + cls, label); b.setAttribute("type", "button"); if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
  function msg(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function base() { return "/sites/me/pack/registrations/"; }
  function stamp(iso) {
    var d = new Date(iso), o = {};
    if (isNaN(d.getTime())) return "";
    try { new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; }); } catch (e) { return ""; }
    return String(o.month || "").replace(/\.$/, "") + " " + o.day + ", " + o.year + ", " + o.hour + ":" + o.minute + " " + String(o.dayPeriod || "").toUpperCase().replace(/\./g, "");
  }
  function dob(v) {
    var m = typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(v) : null, M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return m ? M[+m[2] - 1] + " " + (+m[3]) + ", " + m[1] : "";
  }
  function place(a) {
    if (!a || typeof a !== "object") return "";
    return [a.line, a.barangay, a.city, a.province, a.zip].filter(function (x) { return typeof x === "string" && x; }).join(", ");
  }

  /* Santé registration form formats (ClickUp z8uq9mrmcz, REG-POPUP-MATCH-SANTE-FORM). */
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  /* Phone Number in the Philippine 09 format, as the backend's registered_notice.format_mobile: +639XXXXXXXXX, 639XXXXXXXXX, 9XXXXXXXXX or 09XXXXXXXXX all show as 09XXXXXXXXX (11 digits, no +); an overseas number stays digits only. */
  function phone(v) {
    var d = typeof v === "string" ? v.replace(/\D/g, "") : "";
    if (/^639\d{9}$/.test(d)) return "0" + d.slice(2);
    if (/^9\d{9}$/.test(d)) return "0" + d;
    return d;
  }
  /* Date of Birth as Month | Day | Year, in Santé's dropdown terms (November | 23 | 1982). */
  function dobParts(v) {
    var m = typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(v) : null;
    return m && MONTHS[+m[2] - 1] ? [MONTHS[+m[2] - 1], String(+m[3]), m[1]] : null;
  }
  function legacyCopy(text) {
    var ta = document.createElement("textarea"), ok = false;
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  function copyBtn(label, text) {
    var b = btn("Copy", "rg-copy", null), t = 0;
    b.setAttribute("aria-label", "Copy " + label);
    function done(ok) { b.textContent = ok ? "Copied" : "Copy failed"; if (t) clearTimeout(t); t = setTimeout(function () { b.textContent = "Copy"; t = 0; }, 1800); }
    b.addEventListener("click", function () {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(legacyCopy(text)); });
      else done(legacyCopy(text));
    });
    return b;
  }
  /* One Santé form row: label, value and a Copy button on the value. A missing value shows the none text and no button. */
  /* Santé usernames are lowercase only (ClickUp z8uq9m92fv): an older row saved as ESaron11 is shown, copied and marked as esaron11. */
  function lc(s) { return typeof s === "string" ? s.toLowerCase() : ""; }
  function copyRow(dl, k, v, none) {
    var dd = h("dd", "rg-val" + (v ? "" : " rg-none"));
    if (v) add(dd, h("span", "rg-v", v), copyBtn(k, v)); else dd.textContent = none || "Erased or not given";
    add(dl, h("dt", "", k), dd);
  }
  function dobRow(dl, iso) {
    var p = dobParts(iso), dd = h("dd", "rg-val rg-dob" + (p ? "" : " rg-none"));
    if (p) ["Month", "Day", "Year"].forEach(function (n, i) { add(dd, add(h("span", "rg-dobp"), h("span", "rg-v", p[i]), copyBtn("Date of Birth " + n, p[i]))); });
    else dd.textContent = "Erased or not given";
    add(dl, h("dt", "", "Date of Birth"), dd);
  }

  function reload() { return R.hooks && R.hooks.reload ? R.hooks.reload() : undefined; }
  function redraw() { if (R.hooks && R.hooks.redraw) R.hooks.redraw(); }

  /* ---- writes ---- */
  function write(row, kind, body, onInvalid, ui) {
    ui = ui || {};
    if (R.busy) return;
    R.busy = true;
    var payload = body || {}; payload.state_version = row.state_version;
    return D.call("POST", base() + encodeURIComponent(row.id) + "/" + kind + "/", payload, true).then(function (r) {
      R.busy = false;
      if (r.status === 401) return;
      if (r.ok) { R.form = null; if (ui.done) ui.done(); D.toast(kind === "start" ? "Registration started" : "Marked as registered", kind === "start" ? "" : "The member is being emailed."); if (ui.ok) { ui.ok(r); return; } return reload(); }
      if (r.status === 409) { /* "stale" = an old state_version; any other 409 code is a different conflict, so show the server's own message */
        R.form = null; if (ui.done) ui.done();
        var stale = !!r.data && r.data.code === "stale", carded = kind === "registered" && !!row.activation_card;
        if (stale) D.toast(carded ? CARD_STALE : STALE, "", "error"); else D.toast("That did not work", msg(r, "That cannot be done now. Reload and try again."), "error");
        /* a changed card: read the order again and open it again, so the new card is seen before saving */
        var back = stale && carded && R.hooks && R.hooks.back;
        return back ? Promise.resolve(reload()).then(back) : reload();
      }
      if (r.status === 422 && onInvalid) { onInvalid(r); if (ui.again) ui.again(); else redraw(); return; }
      D.toast("That did not work", msg(r, "We could not save this. Please try again."), "error");
      if (ui.again) ui.again(); else redraw();
    });
  }

  /* ---- render ---- */
  function fact(dl, k, v) { add(dl, h("dt", "", k), h("dd", v ? "" : "rg-none", v || "Erased or not given")); }
  function emailLine(row) {
    var e = row.email, p = h("p", "rg-email");
    if (!e) { p.textContent = "No email yet."; return p; }
    var chip, text = "";
    if (e.state === "sent") { chip = h("span", "chip chip-ok", "Email sent"); text = e.sent_at ? "Sent " + stamp(e.sent_at) + "." : ""; }
    else if (e.state === "sending") { chip = h("span", "chip chip-info", "Email sending"); text = "It goes out in a moment."; }
    else if (e.state === "retrying") { chip = h("span", "chip chip-warn", "Email failed, trying again"); text = (ERR_TEXT[e.last_error_code] || "") + " Tried " + e.attempts + (e.attempts === 1 ? " time." : " times."); }
    else { chip = h("span", "chip chip-danger", "Email not sent"); text = "We gave up after " + e.attempts + " tries. " + (ERR_TEXT[e.last_error_code] || "") + " Contact the member yourself."; }
    return add(p, chip, document.createTextNode(" " + text));
  }
  /* Start registration and Mark registered each open their own pop-up (ORDERS-LOCAL-FEEDBACK-6): the pop-up shell comes from the caller (hooks.shell, store-pack-orders.js), which closes the
     pop-up that was open. X top right, no Cancel, one Continue; on success it closes, toasts and the order is read again. */
  /* ONBOARD-QUEUE-UNVERIFIED-A (display only): "Email not verified" / "Mobile not verified" chips on a row whose buyer has not
     verified, only when the API says false; an absent field (an older API) shows nothing. Start stays allowed. */
  function unverified(row) {
    var w = h("p", "rg-unverified");
    if (row.email_verified === false) add(w, h("span", "chip chip-warn", "Email not verified"), document.createTextNode(" "));
    if (row.mobile_verified === false) add(w, h("span", "chip chip-warn", "Mobile not verified"));
    return w.childNodes.length ? w : null;
  }
  function openDialog(row, kind, opener) {
    var shell = R.hooks && R.hooks.shell;
    if (!shell) { if (kind === "start") write(row, "start"); return; }
    if (kind !== "start" && CARDS() && CARDS().unreadable(row.activation_card)) return;
    var sx = shell(opener), f = { value: "", err: "", choice: "desired", choiceErr: "", other: "", otherErr: "", without: false, withoutErr: "" }, busy = false, ui = { done: function () { sx.close(false); }, again: function () { busy = false; paint(); } };
    var d = row.details || {};
    /* The username choice is radios only: the first and second choice the member sent (when there are some) and "Another username"; the input shows only when that third radio is picked. */
    var opts = [];
    if (typeof d.desired_username === "string" && d.desired_username !== "") opts.push(["desired", lc(d.desired_username) + " (first choice)"]);
    if (typeof d.alternate_username === "string" && d.alternate_username !== "") opts.push(["alternate", lc(d.alternate_username) + " (second choice)"]);
    opts.push(["other", "Another username"]);
    function paint() {
      var dlg = sx.dlg, box = h("div", "rg-form");
      sx.title(kind === "start" ? "Start registration, order " + row.order_number : row.order_number + " - Mark as Registered", kind !== "start"); /* no package badge on the Mark as Registered header */
      if (kind !== "start") add(dlg, h("hr", "rg-rule rg-rule-head")); /* the divider under the header block (title and package badge) */
      if (kind === "start") {
        add(dlg, h("p", "rg-hint", "Start the Santé registration of " + row.name + ". Then register the member in Santé and come back to mark it done."));
        var uv = unverified(row); if (uv) add(dlg, uv);
        var go0 = btn("Continue", "no-btn-primary", function () { if (busy) return; busy = true; go0.setAttribute("aria-busy", "true"); write(row, "start", null, null, ui); });
        add(dlg, add(h("div", "rg-actions"), go0)); return;
      }
      if (!opts.some(function (o) { return o[0] === f.choice; })) f.choice = opts[0][0];
      function submit() {
        if (busy || (CARDS() && CARDS().unreadable(row.activation_card))) return;
        f.err = ""; f.choiceErr = ""; f.otherErr = ""; f.withoutErr = "";
        /* activation cards on, one needed and none held: the owner must say the account was made without a card from the list */
        var noCard = !!CARDS() && CARDS().wanted(row.activation_card);
        if (noCard && !f.without) { f.withoutErr = "Tick the box to save without a card."; paint(); return; }
        busy = true;
        var body = { assigned_username: f.choice };
        if (noCard) body.without_card = true;
        var shown = row.activation_card; if (shown && shown.state === "held") body.card_id = shown.card_id; /* the card on the screen, never another one */
        if (f.choice === "other") body.other_username = an(f.other);
        write(row, "registered", body, function (r) {
          var fl = r.data.fields || {};
          f.choiceErr = fl.assigned_username || "";
          f.otherErr = fl.other_username || "";
          f.withoutErr = fl.without_card || "";
          f.err = f.choiceErr || f.otherErr || (noCard && f.withoutErr) ? "" : msg(r, "We could not save this. Please try again.");
        }, ui);
      }
      var grp = h("div", "rg-radios"), gl = h("p", "rg-radio-title", "Username Santé assigned"), ow = h("div", "rg-other");
      gl.setAttribute("id", "rg-un-t"); grp.setAttribute("role", "radiogroup"); grp.setAttribute("aria-labelledby", "rg-un-t");
      if (f.choiceErr) grp.setAttribute("aria-describedby", "rg-un-err");
      /* the Another username input: drawn only while that radio is picked */
      function drawOther(focus) {
        clear(ow);
        if (f.choice !== "other") return;
        var ol = h("label", "", "Type the username Santé assigned"), oi = D.el("input", { "class": "rg-input" + (f.otherErr ? " is-bad" : ""), type: "text", id: "rg-other", name: "other_username", maxlength: "20", autocomplete: "off", autocapitalize: "none" });
        ol.setAttribute("for", "rg-other"); oi.value = f.other;
        if (f.otherErr) { oi.setAttribute("aria-invalid", "true"); oi.setAttribute("aria-describedby", "rg-other-err"); }
        oi.addEventListener("input", function () {
          var v = oi.value, n = an(v);
          if (v !== n) { var a = oi.selectionStart, b = oi.selectionEnd; oi.value = n; try { oi.setSelectionRange(an(v.slice(0, a)).length, an(v.slice(0, b)).length); } catch (e) { /* no caret */ } }
          f.other = oi.value;
        });
        oi.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submit(); } });
        add(ow, ol, oi);
        if (f.otherErr) { var oe = h("p", "rg-err", f.otherErr); oe.setAttribute("id", "rg-other-err"); oe.setAttribute("role", "alert"); ow.appendChild(oe); }
        else add(ow, h("p", "rg-hint", "8 to 20 lowercase letters or numbers."));
        if (focus && oi.focus) oi.focus();
      }
      opts.forEach(function (o) {
        var line = h("div", "rg-radio"), rid = "rg-un-" + o[0], ri = D.el("input", { type: "radio", name: "rg-un", id: rid, value: o[0] }), rl = h("label", "", o[1]);
        rl.setAttribute("for", rid); ri.checked = f.choice === o[0];
        ri.addEventListener("change", function () { if (ri.checked) { f.choice = o[0]; drawOther(true); } });
        add(line, ri, rl); grp.appendChild(line);
      });
      var card = row.activation_card;
      if (card && card.state === "held") add(box, add(h("div", "ac ac-used"), h("h4", "", "Card used: " + card.id_number), h("p", "ac-note", "Saving marks this card as used by " + row.name + ". The PIN is then hidden.")));
      add(box, gl, grp);
      if (f.choiceErr) { var ce = h("p", "rg-err", f.choiceErr); ce.setAttribute("id", "rg-un-err"); ce.setAttribute("role", "alert"); box.appendChild(ce); }
      drawOther(false); box.appendChild(ow);
      if (CARDS() && CARDS().wanted(card)) {
        var wl = h("label", "ac-check"), wi = D.el("input", { type: "checkbox", id: "rg-nocard" });
        wi.checked = f.without; wi.addEventListener("change", function () { f.without = wi.checked; });
        add(box, add(wl, wi, h("span", "", "Registered without a card from the list")));
        if (f.withoutErr) { var we = h("p", "rg-err", f.withoutErr); we.setAttribute("role", "alert"); box.appendChild(we); }
      }
      add(box, h("p", "rg-hint", "The member gets one email from your store when you save."));
      if (f.err) { var er = h("p", "rg-err", f.err); er.setAttribute("id", "rg-form-err"); er.setAttribute("role", "alert"); box.appendChild(er); }
      var go = btn("Continue", "no-btn-primary", submit);
      add(dlg, box, add(h("div", "rg-actions rg-actions-c"), go));
      var fo = f.choice === "other" ? byId("rg-other") : byId("rg-un-" + f.choice); if (fo && fo.focus) fo.focus(); /* Another username: its box; otherwise the checked radio */
    }
    paint();
  }
  /* The button that opens the registration pop-up for this row (null when the row has nothing to do). */
  /* Start registration (ClickUp z8uq9mqwt1, ORDER-REG-NAMES-AND-START-LINK): the click opens the Diamond's Santé partner page in a new tab, straight from the click handler (never after an await, or a pop-up
     blocker stops it), and starts the registration. With no Diamond on record it opens the partner site's home. About 5 seconds later the button turns into Mark registered in place, with no reload. */
  var PARTNER = "https://partner.mysante.com/", SWITCH_MS = 5000;
  function startUrl(row) { var u = typeof row.diamond_username === "string" ? row.diamond_username.trim() : ""; return PARTNER + (u ? encodeURIComponent(u) : ""); }
  function startNow(row, b) {
    if (R.busy) return;
    try { window.open(startUrl(row), "_blank", "noopener"); } catch (e) { /* the status step still runs */ }
    b.setAttribute("aria-busy", "true");
    write(row, "start", null, null, {
      again: function () { b.removeAttribute("aria-busy"); },
      ok: function (r) {
        var v = r && r.data && typeof r.data.state_version === "number" ? r.data.state_version : row.state_version + 1;
        row.status = "in_registration"; row.state_version = v;
        if (CARDS() && r && r.data && r.data.activation_card) { row.activation_card = r.data.activation_card; CARDS().refresh(row); }
        setTimeout(function () { var cs = R.chips[row.id], ch = CHIPS.in_registration; if (cs) { cs.setAttribute("class", ch[0]); cs.textContent = ch[1]; } var m = openBtn(row); if (m && b.parentNode) { b.parentNode.insertBefore(m, b); b.parentNode.removeChild(b); } }, SWITCH_MS);
      }
    });
  }
  function openBtn(row, hooks) {
    if (!row || typeof row !== "object") return null;
    R.hooks = hooks || R.hooks;
    if (row.status === "ready_to_register") return btn("Start registration", "no-btn-primary", function (b) { startNow(row, b); });
    if (row.status === "in_registration") { var m = btn("Mark registered", "no-btn-primary", function (b) { openDialog(row, "registered", b); }); m.setAttribute("id", "rg-open");
      if (CARDS() && CARDS().unreadable(row.activation_card)) { m.disabled = true; m.setAttribute("disabled", "disabled"); } /* off while a card with an unreadable PIN is held */
      return m;
    }
    return null;
  }
  /* The Diamond this member's account goes under (ClickUp z8uq9mqwt1, ORDER-REG-SHOW-DIAMOND); owner-only, display only. Names the API did not find stay out; nothing is guessed. */
  function who(u, n) { return [u, n].filter(function (v) { return typeof v === "string" && v.trim(); }).join(" - "); }
  function diamondBlock(row) {
    var dia = who(row.diamond_username, row.diamond_name), spo = who(row.sponsor_username, row.sponsor_name), b = h("div", "rg-diamond");
    add(b, h("p", dia ? "rg-diamond-line" : "rg-diamond-line rg-none", dia ? "Diamond: " + dia : "No Diamond on record"));
    return b;
  }
  /* The Santé form block (ClickUp z8uq9mrmcz): First Name, Last Name, Email Address, Phone Number, Desired Username with the Second choice under it, Password (the temporary one the API sends), Date of Birth. Every value has a Copy button. */
  function formFacts(row, d) {
    var dl = h("dl", "rg-facts rg-form-facts"), pw = d && typeof d.temp_password === "string" ? d.temp_password : "";
    copyRow(dl, "First Name", typeof row.first_name === "string" ? row.first_name.trim() : "", "Not given");
    copyRow(dl, "Last Name", typeof row.last_name === "string" ? row.last_name.trim() : "", "Not given");
    if (!d) return dl; /* a registered row: names only; the API sends the email and the other details only while the row is ready_to_register or in_registration (data minimisation) */
    copyRow(dl, "Email Address", typeof row.buyer_email === "string" ? row.buyer_email.trim() : "", "Not given");
    copyRow(dl, "Phone Number", phone(d.mobile));
    copyRow(dl, "Desired Username", lc(d.desired_username));
    copyRow(dl, "Second choice", lc(d.alternate_username));
    copyRow(dl, "Password", pw, "Not available");
    dobRow(dl, d.date_of_birth);
    return dl;
  }
  /* Below the divider, unchanged (ORDER-REG-NAME-DIST-EMAIL, ORDER-REG-SHOW-SOURCE): Distributor username (the sponsor the API chose), the Diamond, Source, Delivery address, Receiver. Nothing is guessed: the API words the source. */
  function restFacts(row, d) {
    var box = h("div", "rg-rest"), top = h("dl", "rg-facts"), low = h("dl", "rg-facts"), spo = who(row.sponsor_username, row.sponsor_name);
    add(top, h("dt", "", "Distributor username"), h("dd", spo ? "" : "rg-none", spo || "No distributor on record"));
    add(box, top, diamondBlock(row));
    if (row.source && typeof row.source.label === "string" && row.source.label) add(low, h("dt", "", "Source"), h("dd", "", row.source.label));
    if (d) {
      fact(low, "Delivery address", place(d.delivery_address));
      if (d.delivery_address && d.delivery_address.receiver_name) fact(low, "Receiver", d.delivery_address.receiver_name);
    }
    if (low.childNodes.length) box.appendChild(low);
    return box;
  }
  function card(row, noActions) {
    var c = h("article", "rg-card"), head = h("div", "rg-head"), chip = CHIPS[row.status];
    c.setAttribute("aria-label", "Registration, " + row.name + ", order " + row.order_number);
    add(head, add(h("div", "rg-who"), h("h3", "", "Registration"), h("p", "rg-sub", "Santé account set-up for " + row.name)), (R.chips[row.id] = chip ? h("span", chip[0], chip[1]) : null));
    c.appendChild(head);
    if (row.status !== "registered") { var uv = unverified(row); if (uv) c.appendChild(uv); }
    var ac = CARDS() ? CARDS().box(row, R.hooks, copyBtn) : null; if (ac) c.appendChild(ac);
    var d = row.status === "registered" ? null : row.details; /* sent only while the row is ready_to_register or in_registration */
    if (d || row.status === "registered") { c.appendChild(formFacts(row, d)); c.appendChild(h("hr", "rg-rule")); }
    c.appendChild(restFacts(row, d));
    if (row.status === "registered") {
      var dl = h("dl", "rg-facts");
      add(dl, row.sante_member_id ? h("dt", "", "Santé member ID") : null, row.sante_member_id ? h("dd", "", row.sante_member_id) : null, h("dt", "", "Registered"), h("dd", "", stamp(row.registered_at)));
      add(c, dl, emailLine(row));
      return c;
    }
    if (!noActions) { var ob = openBtn(row), acts = h("div", "rg-actions po-pair"); if (ob) c.appendChild(add(acts, ob)); }
    return c;
  }
  /* The card for the order detail's "registration" block; null when the API sent none (an older API, or no registration for this order). */
  function section(row, hooks, noActions) {
    if (!row || typeof row !== "object" || !CHIPS[row.status]) return null;
    R.hooks = hooks || null;
    return card(row, noActions);
  }

  window.NORegistrations = { section: section, button: openBtn, reset: function () { R.form = null; R.busy = false; R.hooks = null; if (CARDS()) CARDS().reset(); } };
})();
