/* The distributor's SMS Marketing > Settings tab (ClickUp z8uq9mqqqe, DIST-OWN-PHONE; Coach Ed 2026-12-08, DISTRIBUTOR-OWN-PHONE-AND-GROUPS: "distributors must setup its own phone for its sms marketing").
   A distributor's texts and replies go only through THEIR OWN Android phone and SIM; nothing falls back to the Santé store's phone, so without a connected phone they cannot send.
   This is the owner's phone card (store-sms.js phoneCard/appCard, which is NOT edited) adapted to the distributor's own routes, through the shim (sms-dash.js):
     GET  sms/gateway/           -> { server_address, device | null { name, enabled, forwards_incoming, last_poll_at, app_version, battery, charging, connection }, step_up { channel, masked_destination } }
     POST sms/gateway/register/  -> { server_address, device, token }   (the token is shown once; only a one-way hash is kept)
     POST sms/gateway/step-up/   (no body) -> { channel, masked_destination, resend_after_seconds, no_code_needed, sent }
     POST sms/gateway/rotate/    { step_up_code } (none when no code is needed) -> { server_address, device, token }
     POST sms/gateway/disable/  { step_up_code } (always needs the step-up)
     POST sms/gateway/register/ takes { step_up_code } too when the member had an earlier phone (403 step_up_required)
   The token is held in memory only while its screen is open, never stored, never in an address. A 404 is "not available". Every word that came from the API reaches the page through
   textContent only. Plain ES5. NOSmsSettings.util holds the pure helpers (tests/sms.test.ts). */
(function () {
  var run = 0, token = "";

  /* The download address of the Android app: the SAME file as the store owner's card (store-sms.js GATEWAY_APP_URL; Coach Ed, GATEWAY-APP-LIVE, 2026-12-05). */
  var GATEWAY_APP_URL = "https://qwas8x6ypjvemymt.public.blob.vercel-storage.com/negosyoonline-sms-gateway-0.2.0.apk";

  var STATES = {
    no_phone: ["neutral", "No phone", "No phone is connected yet. Without a connected phone you cannot send texts."],
    waiting: ["info", "Waiting", "Enter the server address and the code in the Android app. This turns to Connected after its first check-in."],
    connected: ["ok", "Connected", ""],
    offline: ["warn", "Offline", ""],
    disabled: ["neutral", "Disabled", "This phone is switched off. Set up your phone again to send texts."]
  };
  var REFUSED = {
    phone_exists: "You already have a phone. Use Replace phone to change it.", no_phone: "No phone is connected yet.", phone_disabled: "This phone is switched off. Set up your phone again.",
    step_up_required: "Enter the 6-digit code we sent you.", reauth_required: "Sign out and sign in again, then replace the phone within 10 minutes.",
    wrong_code: "That code did not work. Please try again.", code_expired: "This code has expired. Send a new code.", code_burned: "Too many wrong codes. Send a new code.",
    rate_limited: "Too many tries. Wait a little and try again."
  };
  var BEFORE = [
    "An Android phone, Android 8.0 or later, that stays with you.",
    "Your own SIM, on a plan with texts to all networks, and no SIM PIN, so it works by itself after a restart.",
    "Keep the phone switched on, online and on its charger."
  ];
  var STEPS = [
    ["Download the app", "Download the NegosyoOnline SMS Gateway app on the phone.", "download"],
    ["Install it", "Open the downloaded file and tap Install. If Android asks you to allow installs from this source, allow it for this one app."],
    ["Get your server address and code", "Tap Set up your phone on this page. It shows the Server address and a one-time Code. They are shown once, so keep them until the app says Connected."],
    ["Open the app and sign in", "The first screen is Sign in. Type the Server address (it starts with https:// and has nothing after it) and the Code in the Token box. Tap Log in. It moves on only when it says Connected."],
    ["Turn the gateway on", "On the Gateway screen, switch Gateway on. When the phone asks, allow the permission to send text messages and the permission to show notifications."],
    ["Let it run in the background", "In the phone's settings, set the app's battery use to Unrestricted, and keep the phone on its charger."],
    ["Check that it works", "Come back here. The status turns Connected within a minute."]
  ];

  function num(x) { return typeof x === "number" && isFinite(x) ? x : null; }
  function stateKey(device) {
    var c = device && device.connection;
    if (c && Object.prototype.hasOwnProperty.call(STATES, c)) return c;
    return device && device.enabled === false ? "disabled" : device ? "waiting" : "no_phone";
  }
  function ago(iso) {
    var t = iso ? new Date(iso).getTime() : NaN; if (isNaN(t)) return "";
    var sec = Math.max(0, Math.round((Date.now() - t) / 1000)), m = Math.floor(sec / 60), hr = Math.floor(m / 60);
    return sec < 60 ? "just now" : m < 60 ? m + (m === 1 ? " minute ago" : " minutes ago") : hr < 48 ? hr + (hr === 1 ? " hour ago" : " hours ago") : Math.floor(hr / 24) + " days ago";
  }
  function address(d) { var a = d && typeof d.server_address === "string" ? d.server_address.trim() : ""; return /^https?:\/\/[^\s]+$/.test(a) ? a : ""; }
  function refusedText(res, fallback) {
    var c = res && res.data && res.data.code;
    if (c && Object.prototype.hasOwnProperty.call(REFUSED, c)) return REFUSED[c];
    return res && res.status === 429 ? REFUSED.rate_limited : fallback;
  }
  function downloadUrl() { return /^https:\/\/[^\s]+$/.test(GATEWAY_APP_URL) ? GATEWAY_APP_URL : ""; }

  function show(host, ui) {
    var mine = ++run, D = ui.D, h = ui.h, add = ui.add, clear = ui.clear, btn = ui.btn, busy = ui.busy;
    var SITE = ui.site;
    function say(t) { if (ui.say) ui.say(t); }
    ui.clear(host);

    function card(title, chipText) {
      var c = h("section", "ss-card"); c.setAttribute("aria-label", title);
      var head = h("div", "ss-head"); head.appendChild(h("h2", "ss-h2", title));
      var chip = null;
      if (chipText) { chip = h("span", "chip chip-" + chipText[0], chipText[1]); head.appendChild(chip); }
      c.appendChild(head);
      return { card: c, chip: chip };
    }
    function dialog(titleText, fill) {
      var slot = document.getElementById("ss-dialog");
      if (!slot) { slot = h("div"); slot.setAttribute("id", "ss-dialog"); (document.getElementById("view-inbox") || document.body).appendChild(slot); }
      clear(slot);
      var overlay = h("div", "ss-overlay"), dlg = h("div", "ss-dialog");
      dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-label", titleText);
      function close() { token = ""; clear(slot); document.removeEventListener("keydown", onKey); }
      function onKey(e) { if (e.key === "Escape" && !dlg.getAttribute("data-modal")) { e.preventDefault(); close(); } }
      dlg.appendChild(h("h2", "ss-h2", titleText)); fill(dlg, close); overlay.appendChild(dlg); slot.appendChild(overlay);
      document.addEventListener("keydown", onKey);
      var first = dlg.querySelector("button, input"); if (first && first.focus) first.focus();
      return close;
    }
    function errBox() { var e = h("p", "ss-error"); e.setAttribute("role", "alert"); e.hidden = true; return e; }
    function showErr(e, text) { e.textContent = text; e.hidden = !text; }
    function copy(text, b) {
      function ok() { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 2500); }
      if (typeof navigator !== "undefined" && navigator.clipboard) navigator.clipboard.writeText(text).then(ok, function () {});
    }

    /* The server address and the one-time code, shown once. */
    function codeScreen(data, again) {
      token = typeof data.token === "string" ? data.token : "";
      var addr = address(data);
      dialog("Your phone's address and code", function (dlg, close) {
        dlg.setAttribute("data-modal", "1");
        var warn = h("p", "ss-lead ss-warn", "Shown once, and not shown again. We keep only a one-way hash. If you lose the code, use Replace phone to make a new one.");
        warn.setAttribute("role", "alert"); dlg.appendChild(warn);
        var alab = h("label", "ss-label", "Server address"); alab.setAttribute("for", "ss-addr");
        var ain = D.el("input", { id: "ss-addr", "class": "ss-input ss-mono", type: "text", readonly: "readonly", autocomplete: "off", spellcheck: "false" }); ain.value = addr;
        add(dlg, alab, ain);
        if (addr) dlg.appendChild(btn("Copy", "ghost", function (b) { copy(addr, b); })); else dlg.appendChild(h("p", "ss-meta", "The server address is not set. Do not enter the code yet."));
        var lab = h("label", "ss-label", "One-time code"); lab.setAttribute("for", "ss-token");
        var input = D.el("input", { id: "ss-token", "class": "ss-input ss-mono", type: "text", readonly: "readonly", autocomplete: "off", spellcheck: "false" }); input.value = token;
        add(dlg, lab, input, btn("Copy", "ghost", function (b) { copy(token, b); }));
        var ol = h("ol", "ss-list");
        add(ol, h("li", "", "Open the NegosyoOnline SMS Gateway app. On the Sign in screen type the server address and the code (in the Token box)."), h("li", "", "Tap Log in. It moves on when it says Connected."), h("li", "", "Switch Gateway on."), h("li", "", "Come back here. The status turns Connected within a minute."));
        dlg.appendChild(ol);
        dlg.appendChild(btn("Done", "primary", function () { input.value = ""; ain.value = ""; close(); again(); }));
        say("Your phone's address and code are on screen. They are shown once.");
      });
    }
    function setUp(step, again) {
      dialog("Set up your phone?", function (dlg, close) {
        var err = errBox(), go = btn("Set up my phone", "primary", null);
        dlg.appendChild(h("p", "ss-lead", "This makes a one-time code for your own Android phone. The server address and the code are shown once."));
        go.addEventListener("click", function () {
          showErr(err, ""); busy(go, true);
          D.call("POST", "/sites/" + SITE + "/sms/gateway/register/", {}).then(function (res) {
            busy(go, false);
            if (res.ok && res.data && typeof res.data.token === "string") { close(); codeScreen(res.data, again); return; }
            if (res.status === 404) { close(); again(); return; }
            /* an earlier phone: a one-time code first, then the same call again with it */
            if (res.status === 403 && res.data && (res.data.code === "step_up_required" || res.data.code === "reauth_required")) { close(); stepDialog(step, { title: "Set up your phone", lead: "Because you had a phone before, we first check it is you. Then your new address and code are shown once.", label: "Set up my phone", path: "register", token: true, fail: "We could not set up the phone. Please try again." }, again); return; }
            showErr(err, refusedText(res, "We could not set up the phone. Please try again."));
          });
        });
        add(dlg, err, go, btn("Cancel", "ghost", close));
      });
    }
    function disable(step, again) {
      stepDialog(step, { title: "Disable this phone?", lead: "You cannot send texts until you set up your phone again, and replies to your texts stop arriving. We first check it is you.", label: "Disable phone", path: "disable", token: false, fail: "We could not disable the phone. Please try again." }, again);
    }
    /* Replace phone: a one-time code to the masked destination first (step_up.channel), then a new address and code (the old one stops working).
       With no verified destination only a sign-in by code in the last 10 minutes counts, and no code is typed. A step-up answer with no_code_needed also needs none. */
    function replace(step, again) {
      stepDialog(step, { title: "Replace your phone?", lead: "The old phone stops working. Switch the gateway off in the app, then sign in with the new address and code.", label: "Replace phone", path: "rotate", token: true, fail: "We could not replace the phone. Please try again." }, again);
    }
    function stepDialog(step, cfg, again) {
      dialog(cfg.title, function (dlg, close) {
        var channel = step && (step.channel === "email" || step.channel === "sms") ? step.channel : "", masked = step && typeof step.masked_destination === "string" ? step.masked_destination : "";
        var err = errBox(), noCode = !channel, code = null, send = null, timer = 0, left = 0;
        var go = btn(cfg.label, "primary", null);
        add(dlg, h("p", "ss-lead", cfg.lead));
        if (!channel) add(dlg, h("p", "ss-meta", "Sign out and sign in again, then replace the phone within 10 minutes."));
        else {
          add(dlg, h("p", "ss-meta", "We'll send a code to " + masked));
          var clab = h("label", "ss-label", "6-digit code"); clab.setAttribute("for", "ss-code");
          code = D.el("input", { id: "ss-code", "class": "ss-input", type: "text", inputmode: "numeric", maxlength: "6", autocomplete: "one-time-code" });
          send = btn("Send code", "ghost", null);
          var label = function () { send.textContent = left > 0 ? "Send code again in " + left + "s" : "Send code"; send.disabled = left > 0; };
          var tick = function () { left = Math.max(0, left - 1); label(); if (left > 0) timer = setTimeout(tick, 1000); };
          send.addEventListener("click", function () {
            showErr(err, ""); busy(send, true);
            D.call("POST", "/sites/" + SITE + "/sms/gateway/step-up/", null).then(function (res) {
              busy(send, false);
              if (res.ok && res.data) {
                var w = typeof res.data.resend_after_seconds === "number" && res.data.resend_after_seconds > 0 ? Math.floor(res.data.resend_after_seconds) : 0;
                if (res.data.no_code_needed === true) { noCode = true; code.hidden = true; clab.hidden = true; send.hidden = true; say("No code is needed. Press Replace phone."); return; }
                if (w) { left = w; label(); timer = setTimeout(tick, 1000); }
                say("Code sent."); code.focus(); return;
              }
              showErr(err, refusedText(res, "We could not send the code. Please try again."));
            });
          });
          add(dlg, send, clab, code);
        }
        go.addEventListener("click", function () {
          var v = code ? String(code.value).trim() : "";
          if (!noCode && !/^\d{6}$/.test(v)) { showErr(err, "Enter the 6-digit code."); return; }
          showErr(err, ""); busy(go, true);
          D.call("POST", "/sites/" + SITE + "/sms/gateway/" + cfg.path + "/", noCode ? {} : { step_up_code: v }).then(function (res) {
            busy(go, false);
            if (cfg.token && res.ok && res.data && typeof res.data.token === "string") { clearTimeout(timer); close(); codeScreen(res.data, again); return; }
            if (!cfg.token && (res.ok || res.status === 404)) { clearTimeout(timer); close(); again(); return; }
            showErr(err, refusedText(res, cfg.fail));
          });
        });
        add(dlg, err, go, btn("Cancel", "ghost", function () { clearTimeout(timer); close(); }));
      });
    }

    function phoneCard() {
      var t = card("Your phone", ["neutral", "Loading"]), c = t.card, body = h("div", "ss-phone-body");
      c.appendChild(body);
      function setChip(kind, text) { if (t.chip) { t.chip.className = "chip chip-" + kind; t.chip.textContent = text; } }
      function load() {
        clear(body); setChip("neutral", "Loading"); body.appendChild(h("p", "ss-meta", "Loading your phone…"));
        D.call("GET", "/sites/" + SITE + "/sms/gateway/", null, true).then(function (res) {
          if (mine !== run || res.status === 401) return;
          clear(body);
          if (res.status === 404) { setChip("neutral", "Not available"); body.appendChild(h("p", "ss-meta", "SMS Marketing is not open for you right now. Nothing is wrong with your account.")); return; }
          if (!res.ok || !res.data || typeof res.data !== "object") {
            setChip("neutral", "Not available");
            body.appendChild(h("p", "ss-meta", "We could not load your phone. Nothing was changed."));
            body.appendChild(btn("Try again", "ghost", load));
            return;
          }
          var d = res.data, device = d.device && typeof d.device === "object" ? d.device : null, key = stateKey(device), st = STATES[key], when = device ? ago(device.last_poll_at) : "";
          setChip(st[0], st[1]);
          body.appendChild(h("p", "ss-lead", "Your texts and the replies to them go only through your own Android phone and SIM. Install the NegosyoOnline SMS Gateway app (the steps are below), set up your phone here, and keep it on and online."));
          body.appendChild(h("p", "ss-meta", "Texts use your own SIM and load, so they are at your own cost. Without a connected phone you cannot send texts."));
          if (key === "connected") body.appendChild(h("p", "ss-meta", "Last seen " + (when || "just now") + "."));
          else if (key === "offline") body.appendChild(h("p", "ss-meta", (when ? "Last seen " + when + ". " : "") + "You cannot send texts until your phone is back online."));
          else if (st[2]) body.appendChild(h("p", "ss-meta", st[2]));
          var dl = h("dl", "ss-facts");
          function fact(l, v) { if (v) dl.appendChild(add(h("div", "ss-fact"), h("dt", "", l), h("dd", "", v))); }
          if (device && key !== "no_phone" && key !== "disabled") {
            fact("Last seen", key === "waiting" ? "" : when);
            fact("Battery", num(device.battery) !== null ? device.battery + "%" + (device.charging === true ? ", charging" : "") : "");
            fact("App version", typeof device.app_version === "string" ? device.app_version : "");
          }
          if (dl.firstChild) body.appendChild(dl);
          var acts = h("div", "ss-actions");
          if (key === "no_phone" || key === "disabled") { var go = btn("Set up your phone", "primary", function () { setUp(d.step_up, load); }); go.setAttribute("id", "ss-setup"); acts.appendChild(go); }
          else {
            var rep = btn("Replace phone", "ghost", function () { replace(d.step_up, load); }); rep.setAttribute("id", "ss-replace");
            var dis = btn("Disable phone", "ghost", function () { disable(d.step_up, load); }); dis.setAttribute("id", "ss-disable");
            add(acts, rep, dis);
          }
          acts.appendChild(btn("Refresh", "ghost", function (b) { busy(b, true); load(); }));
          body.appendChild(acts);
        });
      }
      load();
      return c;
    }
    function downloadLine() {
      var url = downloadUrl();
      if (!url) { var p = h("p", "ss-download ss-soon", "Download link coming soon."); p.setAttribute("id", "ss-download"); return p; }
      var a = h("a", "no-btn no-btn-primary", "Download"); a.setAttribute("href", url); a.setAttribute("rel", "noopener noreferrer"); a.setAttribute("id", "ss-download");
      return a;
    }
    function appCard() {
      var t = card("Set up the SMS Gateway app"), c = t.card;
      c.setAttribute("id", "ss-app");
      c.appendChild(h("p", "ss-lead", "Follow these steps once, on the phone you will use to send and receive your texts."));
      c.appendChild(h("h3", "ss-h3", "Before you start"));
      var ul = h("ul", "ss-list"); BEFORE.forEach(function (x) { ul.appendChild(h("li", "", x)); }); c.appendChild(ul);
      c.appendChild(h("h3", "ss-h3", "Steps"));
      var ol = h("ol", "ss-steps");
      STEPS.forEach(function (st) {
        var li = h("li", "ss-step"); li.appendChild(h("strong", "", st[0])); li.appendChild(h("span", "", st[1]));
        if (st[2] === "download") li.appendChild(downloadLine());
        ol.appendChild(li);
      });
      c.appendChild(ol);
      c.appendChild(h("p", "ss-meta", "To sign out or change the server, switch Gateway off in the app first; signing out forgets the code on that phone."));
      return c;
    }
    host.appendChild(phoneCard());
    host.appendChild(appCard());
  }
  function hide(host) { run++; token = ""; if (host) { while (host.firstChild) host.removeChild(host.firstChild); } var s = document.getElementById("ss-dialog"); if (s) { while (s.firstChild) s.removeChild(s.firstChild); } }

  window.NOSmsSettings = { show: show, hide: hide, util: { stateKey: stateKey, ago: ago, address: address, refusedText: refusedText, downloadUrl: downloadUrl, GATEWAY_APP_URL: GATEWAY_APP_URL } };
})();
