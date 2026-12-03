/* This storefront's own file: the Contact & Security flow of Account Settings (ClickUp z8uq9mpqx9), after TWCinc's account-settings.js
   (the mobile, email and alternative email modals: Security check, new value with an inline Send code, six-box Verify Code with a
   Resend OTP countdown, a 2-second "Saving your changes..." beat, a toast, then a reload). This file holds the flow only: no page, no
   network of its own. pack-account.js gives it the page (`ui`) and the post to this host (`post`), and tests/contact-flow.test.ts gives
   it fakes, so every step is checked without a browser. No library, no inline script. */
(function (root) {
  "use strict";

  var REAUTH = "Sign out and sign back in to continue.";
  var TRY_AGAIN = "Please try again shortly.";
  var SAVING_MS = 2000; // TWC UPDATE_SUCCESS_LOADING_MS
  var RELOAD_MS = 700; // TWC: the toast shows, then the page reloads
  var DEFAULT_RESEND = 180; // the backend's wait before a new code (3 minutes)

  function digits(text) { return String(text == null ? "" : text).replace(/\D/g, ""); }

  /** 179 -> "2:59". */
  function clock(seconds) {
    var s = Math.max(0, Math.floor(Number(seconds) || 0));
    var r = s % 60;
    return Math.floor(s / 60) + ":" + (r < 10 ? "0" : "") + r;
  }

  /** The six boxes after `text` is typed or pasted into box `from`: the digits spread to the right, and the box to focus next. */
  function spread(values, from, text) {
    var out = values.slice();
    var d = digits(text);
    for (var i = 0; i < d.length && from + i < out.length; i++) out[from + i] = d.charAt(i);
    return { values: out, next: Math.min(from + d.length, out.length - 1), full: out.every(function (v) { return v !== ""; }) };
  }

  /** TWC's toast copy for a saved contact. */
  function toastFor(kind, hadValue) {
    if (kind === "mobile") return "Your mobile number has been updated.";
    if (kind === "email") return "Your email address has been updated.";
    return hadValue ? "Your alternative email has been updated." : "Your alternative email has been added.";
  }

  /** A countdown that ticks `tick(secondsLeft)` each second and calls `done()` at zero. */
  function countdown(seconds, tick, done, timers) {
    var left = Math.max(0, Math.ceil(Number(seconds) || 0));
    var id = null;
    function stop() { if (id !== null) { timers.clearInterval(id); id = null; } }
    tick(left);
    if (left <= 0) { done(); return { stop: stop }; }
    id = timers.setInterval(function () {
      left -= 1;
      if (left <= 0) { stop(); tick(0); done(); return; }
      tick(left);
    }, 1000);
    return { stop: stop };
  }

  /**
   * One contact change. o = {
   *   kind: "mobile" | "email" | "alt_email", hadValue: boolean,
   *   post(step, data) -> Promise<{status, body}>   // body: {ok, step, masked_destination, resend_after_seconds, no_code_needed, ...}
   *                                                  //       or {ok:false, code, message, field, retry_after, signed_out}
   *   ui: { show(pane, info), clearError(pane), error(pane, message, field), clearBoxes(pane), timer(pane, secondsLeft), busy(pane, on), toast(text), reload(), signedOut(redirect) },
   *   timers: {setTimeout, setInterval, clearInterval} }
   * Panes: "gate" (Security check), "new" (the new contact), "verify" (Verify Code), "saving".
   */
  function createFlow(o) {
    var ui = o.ui, post = o.post;
    var timers = o.timers || { setTimeout: root.setTimeout.bind(root), setInterval: root.setInterval.bind(root), clearInterval: root.clearInterval.bind(root) };
    var running = { gate: null, verify: null };
    var pending = "";
    var busy = false;
    var dead = false;

    function stopTimer(pane) { if (running[pane]) { running[pane].stop(); running[pane] = null; } }
    function startTimer(pane, seconds) {
      stopTimer(pane);
      running[pane] = countdown(seconds, function (left) { ui.timer(pane, left); }, function () { running[pane] = null; }, timers);
    }
    function stop() { dead = true; stopTimer("gate"); stopTimer("verify"); }

    /** Run one call; `then(body)` on success, the shared failure handling otherwise. */
    function call(pane, step, data, then) {
      if (busy || dead) return;
      busy = true;
      ui.busy(pane, true);
      post(step, data).then(function (r) {
        busy = false;
        ui.busy(pane, false);
        if (dead) return;
        var b = (r && r.body) || {};
        if (r && r.status >= 200 && r.status < 300 && b.ok !== false) { then(b); return; }
        fail(pane, r && r.status, b);
      }, function () {
        busy = false;
        ui.busy(pane, false);
        if (!dead) ui.error(pane, TRY_AGAIN, "");
      });
    }

    function fail(pane, status, b) {
      if (status === 401 || b.signed_out) { ui.signedOut(b.redirect || "/"); return; }
      var wait = Number(b.retry_after) || 0;
      if (b.code === "reauth_required") { stopTimer("gate"); ui.show("gate", { reauth: true, message: b.message || REAUTH }); return; }
      if (wait > 0 && (pane === "gate" || pane === "verify")) startTimer(pane, wait);
      ui.error(pane, b.message || TRY_AGAIN, b.field || "");
      if (b.code === "wrong_code" || b.code === "code_expired" || b.code === "code_burned") ui.clearBoxes(pane);
      if (b.code === "current_proof_required") { // the 10-minute proof ran out: back to the Security check
        timers.setTimeout(function () { if (!dead) start(); }, 0);
      }
    }

    function afterGate(b) {
      if (b.step === "new_value" || b.no_code_needed) { stopTimer("gate"); ui.show("new", {}); return; }
      ui.show("gate", { masked: b.masked_destination || "", channel: b.channel || "", sent: b.sent !== false });
      startTimer("gate", b.resend_after_seconds > 0 ? b.resend_after_seconds : 0);
    }

    /** Change / Add / Verify was clicked: the Security check opens and its code goes out by itself. */
    function start() {
      if (dead) return;
      ui.show("gate", { loading: true });
      call("gate", "gate/send", {}, afterGate);
    }

    function gateContinue(code) {
      var c = digits(code);
      if (c.length !== 6) { ui.error("gate", "Enter the 6-digit code.", "code"); return; }
      call("gate", "gate/verify", { code: c }, function () { stopTimer("gate"); ui.show("new", {}); });
    }

    function gateResend() {
      call("gate", "gate/resend", {}, function (b) { ui.clearBoxes("gate"); afterGate(b); });
    }

    function sendNew(value) {
      var v = String(value == null ? "" : value).trim();
      if (!v) { ui.error("new", o.kind === "mobile" ? "Enter your mobile number." : "Enter an email address.", "value"); return; }
      call("new", "new/send", { value: v }, function (b) {
        pending = v;
        ui.show("verify", { masked: b.masked_destination || "", channel: b.channel || "" });
        startTimer("verify", b.resend_after_seconds > 0 ? b.resend_after_seconds : DEFAULT_RESEND);
      });
    }

    function resendNew() {
      if (!pending) return;
      call("verify", "new/send", { value: pending }, function (b) {
        ui.clearBoxes("verify");
        startTimer("verify", b.resend_after_seconds > 0 ? b.resend_after_seconds : DEFAULT_RESEND);
      });
    }

    function verifyNew(code) {
      var c = digits(code);
      if (c.length !== 6) { ui.error("verify", "Enter the 6-digit code.", "code"); return; }
      call("verify", "new/verify", { code: c }, function () {
        stopTimer("verify");
        ui.show("saving", {});
        timers.setTimeout(function () {
          ui.toast(toastFor(o.kind, o.hadValue));
          timers.setTimeout(function () { ui.reload(); }, RELOAD_MS);
        }, SAVING_MS);
      });
    }

    /** The member is typing again: the last refusal (message and red field) goes away until the next Send. */
    function typing(pane) { if (!dead) ui.clearError(pane); }

    return { typing: typing, start: start, gateContinue: gateContinue, gateResend: gateResend, sendNew: sendNew, resendNew: resendNew, verifyNew: verifyNew, stop: stop };
  }

  var api = { createFlow: createFlow, countdown: countdown, spread: spread, clock: clock, digits: digits, toastFor: toastFor, SAVING_MS: SAVING_MS, RELOAD_MS: RELOAD_MS, DEFAULT_RESEND: DEFAULT_RESEND };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AcContact = api;
})(typeof window !== "undefined" ? window : globalThis);
