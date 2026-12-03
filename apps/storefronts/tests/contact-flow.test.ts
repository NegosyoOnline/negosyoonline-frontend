/* The Contact & Security flow script (public/assets/sante/js/pack-contact.js, ClickUp z8uq9mpqx9), driven with a fake page and a fake clock:
   gate auto-send, no-code skip, reauth_required, new-contact send, six-box verify, the Resend OTP countdown and the success reload. */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

type Reply = { status: number; body: Record<string, unknown> };
type Core = {
  createFlow: (o: unknown) => { typing(pane: string): void; start(): void; gateContinue(c: string): void; gateResend(): void; sendNew(v: string): void; resendNew(): void; verifyNew(c: string): void; stop(): void };
  spread: (v: string[], from: number, text: string) => { values: string[]; next: number; full: boolean };
  clock: (s: number) => string; toastFor: (k: string, had: boolean) => string; SAVING_MS: number; RELOAD_MS: number;
};
const core = createRequire(import.meta.url)("../public/assets/sante/js/pack-contact.js") as Core;

function clock() {
  let now = 0, next = 1;
  const jobs = new Map<number, { at: number; every: number; fn: () => void }>();
  return {
    timers: {
      setTimeout: (fn: () => void, ms: number) => { jobs.set(next, { at: now + ms, every: 0, fn }); return next++; },
      setInterval: (fn: () => void, ms: number) => { jobs.set(next, { at: now + ms, every: ms, fn }); return next++; },
      clearInterval: (id: number) => { jobs.delete(id); },
    },
    tick(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...jobs.entries()].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, j] = due;
        now = j.at;
        if (j.every) j.at += j.every; else jobs.delete(id);
        j.fn();
      }
      now = end;
    },
  };
}

function rig(kind: string, replies: Record<string, Reply[]>, hadValue = false) {
  const c = clock();
  const log: string[] = [];
  const posts: { step: string; data: Record<string, string> }[] = [];
  const timersLeft: Record<string, number> = {};
  const ui = {
    show: (pane: string, info: Record<string, unknown>) => log.push(`show:${pane}:${JSON.stringify(info)}`),
    error: (pane: string, message: string, field: string) => log.push(`error:${pane}:${field}:${message}`),
    clearBoxes: (pane: string) => log.push(`clear:${pane}`),
    timer: (pane: string, left: number) => { timersLeft[pane] = left; },
    clearError: (pane: string) => log.push(`cleared:${pane}`),
    busy: () => undefined,
    toast: (t: string) => log.push(`toast:${t}`),
    reload: () => log.push("reload"),
    signedOut: (to: string) => log.push(`signedOut:${to}`),
  };
  const flow = core.createFlow({
    kind, hadValue, ui, timers: c.timers,
    post: (step: string, data: Record<string, string>) => {
      posts.push({ step, data });
      const r = (replies[step] ?? []).shift();
      if (!r) throw new Error(`unexpected post ${step}`);
      return Promise.resolve(r);
    },
  });
  return { flow, log, posts, c, left: timersLeft };
}
const ok = (body: Record<string, unknown>): Reply => ({ status: 200, body: { ok: true, ...body } });
const bad = (status: number, code: string, message: string, extra: Record<string, unknown> = {}): Reply => ({ status, body: { ok: false, code, message, ...extra } });
const GATE = (extra: Record<string, unknown> = {}) => ok({ step: "gate_code", channel: "email", masked_destination: "j***@example.test", resend_after_seconds: 180, no_code_needed: false, sent: true, ...extra });
const flush = () => new Promise((r) => setImmediate(r));

test("Change sends the Security check code by itself, shows where it went, and starts the 3-minute Resend countdown", async () => {
  const t = rig("mobile", { "gate/send": [GATE()] });
  t.flow.start();
  assert.match(t.log[0], /^show:gate:{"loading":true}$/);
  await flush();
  assert.deepEqual(t.posts.map((p) => p.step), ["gate/send"]); // no extra "Send code" press
  assert.match(t.log[1], /show:gate:.*"masked":"j\*\*\*@example.test"/);
  assert.equal(t.left.gate, 180);
  t.c.tick(1000);
  assert.equal(t.left.gate, 179);
  assert.equal(core.clock(t.left.gate), "2:59");
  t.c.tick(179000);
  assert.equal(t.left.gate, 0); // Resend opens at zero
});

test("when no code is needed (a recent sign-in) the Security check is skipped to the new-value modal", async () => {
  const t = rig("alt_email", { "gate/send": [ok({ step: "new_value", channel: "", masked_destination: "", resend_after_seconds: 0, no_code_needed: true, sent: false })] });
  t.flow.start();
  await flush();
  assert.match(t.log[1], /^show:new:/);
  assert.ok(!t.log.some((l) => l.startsWith("show:gate:") && !l.includes("loading")));
});

test("reauth_required shows Sign out and sign back in to continue, with no way on", async () => {
  const t = rig("email", { "gate/send": [bad(403, "reauth_required", "Sign out and sign back in to continue.")] });
  t.flow.start();
  await flush();
  assert.match(t.log[1], /^show:gate:{"reauth":true,"message":"Sign out and sign back in to continue\."}/);
  assert.ok(!t.log.some((l) => l.startsWith("show:new")));
});

test("Security check: Continue posts the six digits and opens the new-value modal; a wrong code clears the boxes and says so; a short code is not posted", async () => {
  const t = rig("mobile", { "gate/send": [GATE()], "gate/verify": [bad(400, "wrong_code", "That code did not work. Please try again.", { field: "code" }), ok({ step: "new_value" })] });
  t.flow.start();
  await flush();
  t.flow.gateContinue("12 34");
  assert.equal(t.posts.length, 1); // checked first
  assert.match(t.log.at(-1)!, /^error:gate:code:Enter the 6-digit code\./);
  t.flow.gateContinue("000000");
  await flush();
  assert.match(t.log.at(-2)!, /^error:gate:code:That code did not work/);
  assert.equal(t.log.at(-1), "clear:gate");
  t.flow.gateContinue("123 456");
  await flush();
  assert.deepEqual(t.posts.at(-1), { step: "gate/verify", data: { code: "123456" } });
  assert.match(t.log.at(-1)!, /^show:new:/);
});

test("Security check: Resend code posts gate/resend; a 429 puts the server's retry_after on the countdown", async () => {
  const t = rig("email", { "gate/send": [GATE()], "gate/resend": [bad(429, "rate_limited", "Please wait 120 seconds before requesting a new code.", { retry_after: 120 }), GATE({ resend_after_seconds: 180 })] });
  t.flow.start();
  await flush();
  t.c.tick(60000);
  t.flow.gateResend();
  await flush();
  assert.equal(t.left.gate, 120);
  assert.match(t.log.at(-1)!, /^error:gate::Please wait 120 seconds/);
  t.c.tick(120000);
  t.flow.gateResend();
  await flush();
  assert.equal(t.left.gate, 180);
  assert.equal(t.log.filter((l) => l === "clear:gate").length, 1);
});

test("new contact: Send code posts the NEW value, opens Verify Code, and starts a 3-minute Resend OTP countdown", async () => {
  const t = rig("email", {
    "gate/send": [ok({ step: "new_value", no_code_needed: true })],
    "new/send": [bad(409, "contact_in_use", "That email is already used by another member.", { field: "value" }), ok({ step: "new_code", channel: "email", masked_destination: "n***@new.test", resend_after_seconds: 180, sent: true })],
  });
  t.flow.start();
  await flush();
  t.flow.sendNew("  ");
  assert.match(t.log.at(-1)!, /^error:new:value:Enter an email address\./);
  assert.equal(t.posts.length, 1);
  t.flow.sendNew("used@x.test");
  await flush();
  assert.match(t.log.at(-1)!, /^error:new:value:That email is already used/);
  t.flow.sendNew(" n@new.test ");
  await flush();
  assert.deepEqual(t.posts.at(-1), { step: "new/send", data: { value: "n@new.test" } });
  assert.match(t.log.at(-1)!, /^show:verify:{"masked":"n\*\*\*@new.test"/);
  assert.equal(t.left.verify, 180);
});

test("six boxes: typing and pasting spread across them, a pasted code fills all six", () => {
  assert.deepEqual(core.spread(["", "", "", "", "", ""], 0, "7"), { values: ["7", "", "", "", "", ""], next: 1, full: false });
  const pasted = core.spread(["", "", "", "", "", ""], 0, "12-34 56");
  assert.deepEqual(pasted.values, ["1", "2", "3", "4", "5", "6"]);
  assert.equal(pasted.full, true);
  assert.equal(pasted.next, 5);
  assert.deepEqual(core.spread(["1", "2", "", "", "", ""], 2, "34567890").values, ["1", "2", "3", "4", "5", "6"]); // extra digits are dropped
});

test("Resend OTP: stays disabled during the countdown, resends the same new value once it ends, and a 429 shows the wait", async () => {
  const t = rig("mobile", {
    "gate/send": [ok({ step: "new_value", no_code_needed: true })],
    "new/send": [ok({ step: "new_code", masked_destination: "09*****4567", resend_after_seconds: 180 }), bad(429, "rate_limited", "Please wait 30 seconds.", { retry_after: 30 }), ok({ step: "new_code", masked_destination: "09*****4567", resend_after_seconds: 180 })],
  });
  t.flow.start();
  await flush();
  t.flow.sendNew("09171234567");
  await flush();
  assert.equal(t.left.verify, 180);
  t.c.tick(150000);
  assert.equal(t.left.verify, 30);
  t.flow.resendNew();
  await flush();
  assert.equal(t.left.verify, 30); // the server says 30 seconds: the timer follows it
  assert.deepEqual(t.posts.at(-1), { step: "new/send", data: { value: "09171234567" } });
  t.c.tick(30000);
  assert.equal(t.left.verify, 0);
  t.flow.resendNew();
  await flush();
  assert.equal(t.left.verify, 180);
  assert.ok(t.log.includes("clear:verify"));
});

test("Verify Code: the right code shows Saving your changes for 2 seconds, then TWC's toast, then reloads (the member stays signed in)", async () => {
  const t = rig("alt_email", {
    "gate/send": [ok({ step: "new_value", no_code_needed: true })],
    "new/send": [ok({ step: "new_code", masked_destination: "a***@x.test", resend_after_seconds: 180 })],
    "new/verify": [bad(400, "wrong_code", "That code did not work. Please try again.", { field: "code" }), ok({ changed: true, verified: true })],
  });
  t.flow.start();
  await flush();
  t.flow.sendNew("a@x.test");
  await flush();
  t.flow.verifyNew("111");
  assert.equal(t.posts.at(-1)!.step, "new/send"); // short: not posted
  t.flow.verifyNew("000000");
  await flush();
  assert.equal(t.log.at(-1), "clear:verify");
  t.flow.verifyNew("123456");
  await flush();
  assert.match(t.log.at(-1)!, /^show:saving:/);
  assert.ok(!t.log.some((l) => l.startsWith("toast:")));
  t.c.tick(core.SAVING_MS - 1);
  assert.ok(!t.log.some((l) => l.startsWith("toast:")));
  t.c.tick(1);
  assert.equal(t.log.at(-1), "toast:Your alternative email has been added.");
  assert.ok(!t.log.includes("reload"));
  t.c.tick(core.RELOAD_MS);
  assert.equal(t.log.at(-1), "reload");
  assert.equal(core.SAVING_MS, 2000);
});

test("TWC's toast copy for each contact", () => {
  assert.equal(core.toastFor("mobile", true), "Your mobile number has been updated.");
  assert.equal(core.toastFor("email", true), "Your email address has been updated.");
  assert.equal(core.toastFor("alt_email", false), "Your alternative email has been added.");
  assert.equal(core.toastFor("alt_email", true), "Your alternative email has been updated.");
});

test("an expired proof (current_proof_required) goes back to the Security check; a signed-out answer leaves the page", async () => {
  const t = rig("email", {
    "gate/send": [ok({ step: "new_value", no_code_needed: true }), GATE()],
    "new/send": [bad(403, "current_proof_required", "Your security check has expired.")],
  });
  t.flow.start();
  await flush();
  t.flow.sendNew("a@x.test");
  await flush();
  assert.match(t.log.at(-1)!, /^error:new::Your security check has expired/);
  t.c.tick(1);
  await flush();
  assert.deepEqual(t.posts.map((p) => p.step), ["gate/send", "new/send", "gate/send"]);
  const u = rig("mobile", { "gate/send": [{ status: 401, body: { ok: false, signed_out: true, redirect: "/" } }] });
  u.flow.start();
  await flush();
  assert.equal(u.log.at(-1), "signedOut:/");
});

test("typing a new value after a send error clears the error and the red field until the next Send", async () => {
  const t = rig("email", {
    "gate/send": [ok({ step: "new_value", no_code_needed: true })],
    "new/send": [bad(409, "contact_in_use", "That email is already used by another member.", { field: "value" })],
  });
  t.flow.start();
  await flush();
  t.flow.sendNew("used@x.test");
  await flush();
  assert.match(t.log.at(-1)!, /^error:new:value:/);
  t.flow.typing("new");
  assert.equal(t.log.at(-1), "cleared:new");
  t.flow.stop();
  t.flow.typing("new");
  assert.equal(t.log.filter((l) => l === "cleared:new").length, 1); // a closed modal is left alone
});
