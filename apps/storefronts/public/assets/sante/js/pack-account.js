/* This storefront's own file: the member Account Settings page (ClickUp z8uq9mpgyw), after TWCinc's account-settings.js.
   Opens and closes the modals (every one is a <dialog> holding a server-posted form, so this file only shows them), opens the one a
   post left open, marks a submit busy, and runs the photo: pick a file, crop a square in a canvas (drag, zoom), and post it as a
   JPEG file in the photo form's `image` field. Contact & Security (z8uq9mpqx9) runs its three modals here on top of pack-contact.js, and
   a Legal row's Accept posts the existing form and flips the row in place. The Santé referral code row of Profile Details (#sante-ref) opens an inline form and saves through this site's own /dashboard/account/sante-ref/. No library, no inline script. */
(function () {
  "use strict";
  var root = document.querySelector("[data-ac]");
  if (!root) return;
  var MAX = 5 * 1024 * 1024, OUT = 512, VIEW = 280;
  var TYPES = ["image/jpeg", "image/png", "image/webp"];

  function dialogOf(name) { return document.getElementById("ac-dlg-" + name); }
  function show(dlg) {
    if (!dlg) return;
    if (typeof dlg.showModal !== "function") { dlg.setAttribute("open", ""); return; }
    if (dlg.open) dlg.close(); // a server-rendered open dialog is reopened as a modal (showModal on an open dialog throws)
    dlg.showModal();
    var box = dlg.querySelector(".otp-box");
    if (box) box.focus();
    else { var f = dlg.querySelector("input:not([type=hidden]),select,button.btn"); if (f && f.tagName !== "SELECT") f.focus(); }
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-ac-open],[data-ac-close],[data-ac-file]") : null;
    if (!t) return;
    if (t.hasAttribute("data-ac-close")) { var d = t.closest("dialog"); if (d) d.close(); return; }
    if (t.hasAttribute("data-ac-file")) { var file = document.getElementById("ac-file"); if (file) file.click(); return; }
    var name = t.getAttribute("data-ac-open");
    if (!dialogOf(name)) return;
    e.preventDefault();
    show(dialogOf(name));
  });
  document.querySelectorAll("dialog[data-ac-dlg]").forEach(function (dlg) {
    dlg.addEventListener("click", function (e) { if (e.target === dlg && !dlg.hasAttribute("data-ac-saving")) dlg.close(); }); // the backdrop
  });
  document.querySelectorAll("dialog[data-ac-auto]").forEach(show);

  document.querySelectorAll("form").forEach(function (form) {
    form.addEventListener("submit", function () {
      var b = form.querySelector("[data-ac-busy]");
      if (!b || b.getAttribute("aria-busy") === "true") return;
      setTimeout(function () { b.setAttribute("aria-busy", "true"); }, 0);
    });
  });


  /* ---- toast: the shared Santé toast (js/sante-toast.js), a card at the top right ---- */
  function toast(text, bad) { if (window.NOToast) window.NOToast(text, "", bad ? "error" : ""); }

  function fetchJson(url, body) {
    var headers = { "Content-Type": "application/x-www-form-urlencoded", "X-Ac-Fetch": "1", Accept: "application/json" };
    return fetch(url, { method: "POST", credentials: "same-origin", headers: headers, body: new URLSearchParams(body).toString(), redirect: "manual", cache: "no-store" })
      .then(function (res) { return res.json().then(function (b) { return { status: res.status, body: b }; }, function () { return { status: res.status, body: {} }; }); });
  }

  /* ---- Contact & Security: Security check, new contact, Verify Code, Saving ---- */
  var Core = window.AcContact;
  var CONTACT_URL = "/dashboard/account/contact/";
  var contactState = null; // { dlg, flow }

  function q(el, sel) { return el.querySelector(sel); }
  function qa(el, sel) { return Array.prototype.slice.call(el.querySelectorAll(sel)); }
  function setText(el, text) { if (el) el.textContent = text; }

  function boxesOf(dlg, pane) { return qa(dlg, '[data-ac-boxes="' + pane + '"] [data-ac-box]'); }
  function valueOf(dlg, pane) { return boxesOf(dlg, pane).map(function (b) { return b.value; }).join(""); }

  function wireBoxes(dlg, pane, onEnter) {
    var boxes = boxesOf(dlg, pane);
    function values() { return boxes.map(function (b) { return b.value; }); }
    function put(from, text) {
      var r = Core.spread(values(), from, text);
      r.values.forEach(function (v, i) { boxes[i].value = v; });
      boxes[r.next].focus();
    }
    boxes.forEach(function (box, i) {
      box.addEventListener("input", function () {
        var d = Core.digits(box.value);
        box.value = "";
        if (d) put(i, d);
        boxes.forEach(function (b) { b.classList.remove("is-invalid"); });
      });
      box.addEventListener("keydown", function (e) {
        if (e.key === "Backspace" && !box.value && i > 0) { boxes[i - 1].value = ""; boxes[i - 1].focus(); }
        else if (e.key === "Enter") { e.preventDefault(); onEnter(); }
      });
      box.addEventListener("paste", function (e) {
        var text = Core.digits((e.clipboardData || window.clipboardData).getData("text"));
        if (!text) return;
        e.preventDefault();
        put(i, text);
      });
    });
  }

  function makeUi(dlg, kind, mode) {
    function pane(name) { return q(dlg, '[data-ac-pane="' + name + '"]'); }
    function err(name) { return q(dlg, '[data-ac-error="' + name + '"]'); }
    function say(name, text) { var e = err(name); if (!e) return; e.textContent = text || ""; e.hidden = !text; }
    function markBoxes(name, bad) { boxesOf(dlg, name).forEach(function (b) { b.classList.toggle("is-invalid", !!bad); if (bad) b.setAttribute("aria-invalid", "true"); else b.removeAttribute("aria-invalid"); }); }
    function primary(name) { return q(pane(name), "[data-ac-busy]"); }
    function gateParts(state) {
      q(dlg, "[data-ac-loading]").hidden = state !== "loading";
      q(dlg, "[data-ac-gate-code]").hidden = state !== "code";
      q(dlg, "[data-ac-gate-continue]").hidden = state !== "code";
    }
    return {
      show: function (name, info) {
        info = info || {};
        qa(dlg, "[data-ac-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-ac-pane") !== name; });
        dlg.toggleAttribute("data-ac-saving", name === "saving");
        say(name, "");
        if (name === "gate") {
          if (info.loading) { gateParts("loading"); say("gate", ""); return; }
          if (info.reauth) { gateParts("none"); say("gate", info.message); return; }
          gateParts("code");
          setText(q(dlg, "[data-ac-gate-sent]"), info.masked ? (info.sent === false ? "A code was just sent to " + info.masked + "." : "We sent a code to " + info.masked + ".") : "");
          var first = boxesOf(dlg, "gate")[0]; if (first) first.focus();
        } else if (name === "new") {
          var title = q(pane("new"), "h1");
          setText(title, mode === "verify" ? dlg.getAttribute("data-title-verify") : dlg.getAttribute("data-title"));
          dlg.setAttribute("aria-label", title.textContent);
          var input = q(dlg, "[data-ac-value]"); if (input) input.focus();
        } else if (name === "verify") {
          setText(q(dlg, "[data-ac-verify-msg]"), info.masked ? "Enter the 6-digit code sent to " + info.masked + "." : "Enter the 6-digit code we sent you.");
          boxesOf(dlg, "verify").forEach(function (b) { b.value = ""; });
          var v = boxesOf(dlg, "verify")[0]; if (v) v.focus();
        }
      },
      error: function (name, message, field) {
        if (name === "gate" && !q(dlg, "[data-ac-loading]").hidden) gateParts("code"); // the first send failed: Resend code is the way on
        say(name, message);
        if (field === "code" || name === "verify" || name === "gate") markBoxes(name, field === "code");
        if (field === "value") { var i = q(dlg, "[data-ac-value]"); if (i) { i.classList.add("bad"); i.setAttribute("aria-invalid", "true"); i.setAttribute("aria-describedby", "ac-c-" + kind + "-value-msg"); i.focus(); } }
      },
      clearError: function (name) {
        say(name, ""); markBoxes(name, false);
        var i = q(dlg, "[data-ac-value]"); if (i && name === "new") { i.classList.remove("bad"); i.removeAttribute("aria-invalid"); i.removeAttribute("aria-describedby"); }
      },
      clearBoxes: function (name) { boxesOf(dlg, name).forEach(function (b) { b.value = ""; }); var f = boxesOf(dlg, name)[0]; if (f) f.focus(); },
      timer: function (name, left) {
        var btn = q(dlg, '[data-ac-resend="' + name + '"]'), t = q(dlg, '[data-ac-resend-timer="' + name + '"]');
        if (btn) btn.disabled = left > 0;
        setText(t, left > 0 ? "(" + Core.clock(left) + ")" : "");
      },
      busy: function (name, on) {
        var b = primary(name);
        if (on) { say(name, ""); markBoxes(name, false); var i = q(dlg, "[data-ac-value]"); if (i && name === "new") { i.classList.remove("bad"); i.removeAttribute("aria-invalid"); } }
        if (b) { if (on) b.setAttribute("aria-busy", "true"); else b.removeAttribute("aria-busy"); }
      },
      toast: function (text) { dlg.close(); toast(text); },
      reload: function () { window.location.reload(); },
      signedOut: function (to) { window.location.assign(to || "/"); }
    };
  }

  function openContact(kind, mode) {
    var dlg = dialogOf("contact-" + kind);
    if (!dlg || !Core) return;
    if (contactState) contactState.flow.stop();
    var flow = Core.createFlow({
      kind: kind, hadValue: dlg.getAttribute("data-had-value") === "1",
      post: function (step, data) { var body = { kind: kind, step: step }; for (var k in data) body[k] = data[k]; return fetchJson(CONTACT_URL, body); },
      ui: makeUi(dlg, kind, mode)
    });
    contactState = { dlg: dlg, flow: flow };
    qa(dlg, "input").forEach(function (i) { if (i.type !== "hidden") i.value = ""; });
    qa(dlg, "[data-ac-error]").forEach(function (e) { e.hidden = true; e.textContent = ""; });
    if (dlg.open) dlg.close();
    dlg.showModal();
    flow.start();
  }

  qa(document, "dialog[data-ac-contact-dlg]").forEach(function (dlg) {
    var kind = dlg.getAttribute("data-ac-contact-dlg");
    function flow() { return contactState && contactState.dlg === dlg ? contactState.flow : null; }
    wireBoxes(dlg, "gate", function () { if (flow()) flow().gateContinue(valueOf(dlg, "gate")); });
    wireBoxes(dlg, "verify", function () { if (flow()) flow().verifyNew(valueOf(dlg, "verify")); });
    q(dlg, "[data-ac-gate-continue]").addEventListener("click", function () { if (flow()) flow().gateContinue(valueOf(dlg, "gate")); });
    q(dlg, "[data-ac-send]").addEventListener("click", function () { if (flow()) flow().sendNew(q(dlg, "[data-ac-value]").value); });
    q(dlg, "[data-ac-value]").addEventListener("input", function () { if (flow()) flow().typing("new"); });
    q(dlg, "[data-ac-value]").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (flow()) flow().sendNew(e.target.value); } });
    q(dlg, "[data-ac-verify]").addEventListener("click", function () { if (flow()) flow().verifyNew(valueOf(dlg, "verify")); });
    q(dlg, '[data-ac-resend="gate"]').addEventListener("click", function () { if (flow()) flow().gateResend(); });
    q(dlg, '[data-ac-resend="verify"]').addEventListener("click", function () { if (flow()) flow().resendNew(); });
    dlg.addEventListener("cancel", function (e) { if (dlg.hasAttribute("data-ac-saving")) e.preventDefault(); }); // Esc waits for the save
    dlg.addEventListener("close", function () { if (flow()) { flow().stop(); contactState = null; } dlg.removeAttribute("data-ac-saving"); });
    void kind;
  });

  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-ac-contact]") : null;
    if (!t) return;
    e.preventDefault();
    openContact(t.getAttribute("data-ac-contact"), t.getAttribute("data-ac-mode") || "");
  });

  /* ---- Legal & Agreements: a row's own Accept flips it in place ---- */
  document.querySelectorAll("form[data-ac-accept]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var li = form.closest("[data-ac-lg]"), msg = document.querySelector("[data-ac-lg-err]"), btn = form.querySelector("[data-ac-busy]");
      if (msg) { msg.hidden = true; msg.textContent = ""; }
      if (btn) btn.setAttribute("aria-busy", "true");
      fetchJson(form.getAttribute("action"), { document: form.elements.document.value, version: form.elements.version.value }).then(function (r) {
        if (r.body && r.body.ok) {
          var chip = document.createElement("span");
          chip.className = "badge ok"; chip.textContent = "Accepted";
          var row = form.closest("li"), pend = row && row.querySelector(".badge.pend"); if (pend) pend.parentNode.removeChild(pend); // the Membership Agreement row carries a Pending badge
          form.parentNode.replaceChild(chip, form);
          var link = li && li.querySelector("[data-ac-lg-link]"); if (link) link.textContent = "View";
          if (!document.querySelector("form[data-ac-accept]")) setTimeout(function () { window.location.reload(); }, 700); // the last one: the setup progress catches up
          return;
        }
        if (r.status === 409 || (r.body && r.body.stale)) { window.location.reload(); return; } // a newer version: the card is read again
        if (r.body && r.body.signed_out) { window.location.assign(r.body.redirect || "/"); return; }
        if (btn) btn.removeAttribute("aria-busy");
        if (msg) { msg.textContent = (r.body && r.body.message) || "We could not record that. Please try again."; msg.hidden = false; }
      }, function () {
        if (btn) btn.removeAttribute("aria-busy");
        if (msg) { msg.textContent = "We could not record that. Please try again."; msg.hidden = false; }
      });
    });
  });

  /* ---- Santé referral code: Edit/Add opens an inline form; Save posts to this site, Django decides what a code may be ---- */
  var refCard = document.querySelector("[data-ac-ref]");
  if (refCard) {
    var refVal = refCard.querySelector("[data-ac-ref-val]"), refBtn = refCard.querySelector("[data-ac-ref-edit]");
    var refForm = refCard.querySelector("[data-ac-ref-form]"), refHelp = refCard.querySelector("[data-ac-ref-help]");
    var refCode = refCard.getAttribute("data-ac-ref-code") || "", refPath = refCard.getAttribute("data-ac-ref-path") || "";
    var refHelpText = refHelp ? refHelp.textContent : "", refBusy = false;
    /* display only: what a pasted link holds after ref= (Django is the authority on what is saved) */
    var refPreview = function (raw) { var m = /(?:^|[?&#\/])ref=([^&#\s]*)/i.exec(raw); return m ? m[1] : ""; };
    var refPaint = function () {
      refVal.textContent = "";
      if (refCode) refVal.textContent = refCode;
      else { var n = document.createElement("span"); n.className = "ac-none"; n.textContent = "Not added yet"; refVal.appendChild(n); }
      refBtn.textContent = refCode ? "Edit" : "Add"; refBtn.setAttribute("aria-label", (refCode ? "Edit" : "Add") + " Santé referral code");
    };
    var refClose = function () { refForm.hidden = true; refForm.textContent = ""; refBtn.hidden = false; refVal.closest(".ac-ref-line").hidden = false; };
    var refOpen = function () {
      refForm.textContent = "";
      var input = document.createElement("input");
      input.type = "text"; input.id = "ac-ref-input"; input.className = "inp"; input.name = "sante_ref_code";
      input.placeholder = "Paste your Santé code or link"; input.value = refCode; input.maxLength = 500;
      input.autocomplete = "off"; input.spellcheck = false; input.setAttribute("autocapitalize", "off");
      input.setAttribute("aria-describedby", "ac-ref-msg"); input.setAttribute("aria-label", "Santé referral code");
      var msg = document.createElement("p");
      msg.id = "ac-ref-msg"; msg.className = "ac-ref-msg"; msg.setAttribute("role", "alert"); msg.hidden = true;
      var btns = document.createElement("div");
      btns.className = "ac-ref-btns";
      var save = document.createElement("button");
      save.type = "button"; save.className = "btn sm"; save.textContent = "Save";
      var cancel = document.createElement("button");
      cancel.type = "button"; cancel.className = "pk-linkbtn"; cancel.textContent = "Cancel";
      btns.appendChild(save); btns.appendChild(cancel);
      [input, msg, btns].forEach(function (n) { refForm.appendChild(n); });
      refForm.hidden = false; refBtn.hidden = true; refVal.closest(".ac-ref-line").hidden = true;
      var note = function (text, bad) { msg.textContent = text; msg.hidden = !text; msg.className = "ac-ref-msg" + (bad ? " bad" : ""); if (bad) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid"); };
      input.addEventListener("input", function () {
        var found = refPreview(input.value);
        note(found ? "Code found in the link: " + found : "", false);
      });
      var submit = function () {
        if (refBusy) return;
        refBusy = true; save.setAttribute("aria-busy", "true"); note("", false);
        fetchJson(refPath, { sante_ref_code: input.value.trim() }).then(function (r) {
          refBusy = false; save.removeAttribute("aria-busy");
          var b = r.body || {};
          if (b.ok === true && typeof b.sante_ref_code === "string") {
            refCode = b.sante_ref_code; refCard.setAttribute("data-ac-ref-code", refCode);
            refClose(); refPaint();
            toast(refCode ? "Santé referral code saved." : "Santé referral code removed.");
          } else if (b.signed_out) window.location.assign(b.redirect || "/");
          else note(b.message || "We could not save it. Please try again shortly.", true);
        }, function () { refBusy = false; save.removeAttribute("aria-busy"); note("We could not save it. Please check your connection and try again.", true); });
      };
      save.addEventListener("click", submit);
      cancel.addEventListener("click", function () { refClose(); refPaint(); refBtn.focus(); });
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); submit(); }
        else if (e.key === "Escape") { refClose(); refPaint(); refBtn.focus(); }
      });
      /* no autofocus: the member taps into the field */
    };
    refBtn.addEventListener("click", refOpen);
    /* the hint link /dashboard/account/#sante-ref: bring the card into view once the page has settled (a phone's address bar and the member bar move the layout) */
    var toRef = function () { if (location.hash === "#sante-ref") { try { refCard.scrollIntoView({ block: "start" }); } catch (e) { refCard.scrollIntoView(); } } };
    if (location.hash === "#sante-ref") { toRef(); window.addEventListener("load", function () { setTimeout(toRef, 150); }); }
  }

  /* ---- photo ---- */
  var input = document.getElementById("ac-file"), canvas = document.getElementById("ac-crop");
  if (!input || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d"), zoom = document.getElementById("ac-zoom"), err = document.getElementById("ac-photo-err");
  var form = document.getElementById("ac-photo-form"), dlg = dialogOf("photo");
  var img = null, scale = 1, minScale = 1, ox = 0, oy = 0, drag = null;

  function say(text) {
    err.textContent = text; err.hidden = !text;
    var b = form.querySelector("[data-ac-busy]"); if (text && b) setTimeout(function () { b.removeAttribute("aria-busy"); }, 0);
  }
  function clamp() {
    var w = img.width * scale, h = img.height * scale;
    ox = Math.min(0, Math.max(VIEW - w, ox));
    oy = Math.min(0, Math.max(VIEW - h, oy));
  }
  function draw() {
    ctx.clearRect(0, 0, VIEW, VIEW);
    ctx.drawImage(img, ox, oy, img.width * scale, img.height * scale);
  }
  function setScale(next) {
    var cx = (VIEW / 2 - ox) / scale, cy = (VIEW / 2 - oy) / scale; // keep the centre where it is
    scale = next;
    ox = VIEW / 2 - cx * scale; oy = VIEW / 2 - cy * scale;
    clamp(); draw();
  }

  input.addEventListener("change", function () {
    var f = input.files && input.files[0];
    input.value = "";
    if (!f) return;
    say("");
    show(dlg);
    if (TYPES.indexOf(f.type) === -1) { img = null; say("Choose a JPEG, PNG or WebP photo."); ctx.clearRect(0, 0, VIEW, VIEW); return; }
    if (f.size > MAX) { img = null; say("That photo is over 5 MB. Choose a smaller one."); ctx.clearRect(0, 0, VIEW, VIEW); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var image = new Image();
      image.onload = function () {
        img = image;
        minScale = Math.max(VIEW / image.width, VIEW / image.height);
        scale = minScale;
        ox = (VIEW - image.width * scale) / 2; oy = (VIEW - image.height * scale) / 2;
        zoom.value = "1";
        draw();
      };
      image.onerror = function () { img = null; say("We could not read that photo. Try another."); };
      image.src = reader.result;
    };
    reader.onerror = function () { say("We could not read that photo. Try another."); };
    reader.readAsDataURL(f);
  });

  zoom.addEventListener("input", function () { if (img) setScale(minScale * parseFloat(zoom.value)); });
  function point(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * VIEW / r.width, y: (e.clientY - r.top) * VIEW / r.height }; }
  canvas.addEventListener("pointerdown", function (e) {
    if (!img) return;
    var p = point(e); drag = { x: p.x, y: p.y, ox: ox, oy: oy };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not supported */ }
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var p = point(e); ox = drag.ox + (p.x - drag.x); oy = drag.oy + (p.y - drag.y); clamp(); draw();
  });
  function end() { drag = null; }
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);

  /* The cropped square is posted as a real file in the form's `image` field (multipart), not as text. */
  var sending = false;
  form.addEventListener("submit", function (e) {
    if (sending) return;
    e.preventDefault();
    if (!img) { say("Choose a photo first."); return; }
    var out = document.createElement("canvas");
    out.width = OUT; out.height = OUT;
    var k = OUT / VIEW, c = out.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, OUT, OUT);
    c.drawImage(img, ox * k, oy * k, img.width * scale * k, img.height * scale * k);
    out.toBlob(function (blob) {
      if (!blob) { say("We could not prepare that photo. Try another."); return; }
      var data = new FormData();
      data.append("action", "save");
      data.append("image", blob, "photo.jpg");
      var busy = form.querySelector("[data-ac-busy]");
      if (typeof fetch !== "function" || typeof FormData !== "function") { sendPlain(blob); return; }
      /* a fetch, not a page post: the Edit profile modal underneath keeps what was typed in it; "Save profile" saves the rest */
      sending = true;
      if (busy) busy.setAttribute("aria-busy", "true");
      fetch(form.getAttribute("action"), { method: "POST", credentials: "same-origin", headers: { "X-Ac-Fetch": "1", Accept: "application/json" }, body: data, redirect: "manual", cache: "no-store" })
        .then(function (res) { return res.json().then(function (b) { return { status: res.status, body: b || {} }; }, function () { return { status: res.status, body: {} }; }); })
        .then(function (r) {
          sending = false; if (busy) busy.removeAttribute("aria-busy");
          var b = r.body;
          if (r.status === 200 && b.ok) { photoSaved(); }
          else if (b.signed_out) window.location.assign(b.redirect || "/");
          else say(b.message || "We could not save that photo. Please try again shortly.");
        }, function () { sending = false; if (busy) busy.removeAttribute("aria-busy"); say("We could not save that photo. Please check your connection and try again."); });
    }, "image/jpeg", 0.9);
  });

  /* The page-post fallback (no fetch): the cropped file goes in the form's own `image` field and the form posts as it always did. */
  function sendPlain(blob) {
    var target = document.getElementById("ac-photo-image");
    try {
      var dt = new DataTransfer();
      dt.items.add(new File([blob], "photo.jpg", { type: "image/jpeg" }));
      target.files = dt.files;
    } catch { say("We could not prepare that photo. Try another."); return; }
    sending = true;
    form.submit();
  }

  /* Saved: the small avatar in the Edit profile modal and the header one change in place, the crop dialog closes, the profile modal stays open. */
  function photoSaved() {
    var src = "/dashboard/account/avatar/?v=" + Date.now();
    document.querySelectorAll(".ac-av").forEach(function (box) {
      var size = box.classList.contains("ac-av-sm") ? 56 : 88;
      var pic = box.querySelector("img");
      if (!pic) { box.textContent = ""; pic = document.createElement("img"); pic.alt = ""; pic.width = size; pic.height = size; box.appendChild(pic); }
      pic.src = src;
    });
    document.querySelectorAll("[data-ac-file]").forEach(function (btn) {
      var node = btn.lastChild;
      if (node && node.nodeType === 3) node.nodeValue = " Change photo";
    });
    say(""); img = null; ctx.clearRect(0, 0, VIEW, VIEW);
    if (dlg && dlg.open && typeof dlg.close === "function") dlg.close(); else if (dlg) dlg.removeAttribute("open");
  }
})();
