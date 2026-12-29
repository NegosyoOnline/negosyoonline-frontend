/* ClickUp z8uq9n1kk7, fix round 6 (G4): the SMS and Email Marketing screens are shared with every other store. On their own pages (no data-combined, no
   store-inbox-screens.js) they must behave as before, also when the server's read limit answers 429. These passed before round 6. All data is made up. */
/* eslint-disable @typescript-eslint/no-explicit-any -- the made-up DOM of tests/dom.mjs has no types */
import assert from "node:assert/strict";
import { test } from "node:test";
import { page, tick } from "./combined-inbox-screen.mjs";

const SCRIPTS = ["owner-dash.js", "quick-reply.js", "store-sms-text.js", "store-email-compose.js", "store-inbox.js", "store-sms-bulk.js", "store-sms-schedule.js", "store-sms.js",
  "store-email-bulk.js", "store-email-schedule.js", "store-email.js"];
const WORDS = "Too many requests. Please wait and try again.";
const LIMIT = { status: 429, body: { error: { code: "rate_limited", message: WORDS } } };
const SENDING = { id: "b1", state: "sending", size: 9, sent: 1, failed: 0, not_sent: 0, left_out: 0, text: "T", subject: "Subj", created_at: "2026-01-01T02:00:00Z" };

async function open(module: "NOStoreSms" | "NOStoreEmail", tab: string, routes: Record<string, unknown[]>) {
  const timers: { fn: () => void; ms: number; on: boolean }[] = [];
  const globals = { setTimeout: (fn: () => void, ms: number) => { timers.push({ fn, ms, on: true }); return timers.length; }, clearTimeout: (id: number) => { if (timers[id - 1]) timers[id - 1].on = false; } };
  const p = page({ scripts: SCRIPTS, combined: false, globals, routes: {
    "GET inquiries/channels/": [{ body: { sms_available: true, sms_enabled: true } }], "GET inquiries/email/status/": [{ body: { available: true } }],
    "GET inquiries/email/settings/": [{ body: {} }], "GET sms-gateway/": [{ status: 404 }], "GET contacts/status/": [{ status: 404 }],
    "GET inquiries/sms/bulk/status/": [{ body: { available: true, active_batch: null } }], "GET inquiries/sms/bulk/batches/": [{ body: { items: [] } }],
    "GET inquiries/sms/bulk/scheduled/": [{ body: { items: [] } }], "GET email/bulk/": [{ body: { items: [] } }], ...routes } } as any);
  const toasts: string[] = [];
  p.window.NOToast = (a: string, b: string) => toasts.push(`${a}|${b}`);
  p.window[module].show(tab);
  await tick();
  const shown = () => p.byId("ib-root").textContent as string;
  const waits = () => timers.filter((t) => t.on && t.ms >= 3000 && t.ms <= 60000).map((t) => t.ms).sort((a, b) => a - b);
  const pass = async () => { timers.filter((t) => t.on && t.ms >= 3000 && t.ms <= 60000).forEach((t) => { t.on = false; t.fn(); }); await tick(); };
  return { p, shown, waits, pass, toasts };
}

const NOT_OPEN = "It is not open for this store right now. Nothing is wrong with your account.";

test("another store: first loads that get a 429 look and wait as they did", async () => {
  const cases: [("NOStoreSms" | "NOStoreEmail"), string, Record<string, unknown[]>, string][] = [
    ["NOStoreSms", "bulk", { "GET inquiries/sms/bulk/status/": [LIMIT] }, `Bulk SMS is not available yet${NOT_OPEN}`],
    ["NOStoreSms", "schedule", { "GET inquiries/sms/bulk/scheduled/": [LIMIT] }, "We could not load your scheduled texts just now."],
    ["NOStoreSms", "settings", { "GET inquiries/channels/": [LIMIT] }, "We could not open Settings"],
    ["NOStoreEmail", "bulk", { "GET email/bulk/": [LIMIT] }, "We could not load your emails just now."],
    ["NOStoreEmail", "schedule", { "GET email/bulk/": [LIMIT] }, "We could not load your scheduled emails just now."],
    ["NOStoreEmail", "bulk", { "GET inquiries/email/status/": [LIMIT] }, "We could not open Bulk email"],
  ];
  for (const [module, tab, routes, words] of cases) {
    const t = await open(module, tab, routes);
    assert.ok(t.shown().includes(words), `${module} ${tab}: ${t.shown()}`);
    assert.ok(!t.shown().includes(WORDS), `${module} ${tab}`);
    assert.deepEqual(t.waits(), [], `${module} ${tab} waits`);
  }
  const settings = await open("NOStoreEmail", "settings", { "GET inquiries/email/settings/": [LIMIT] });
  assert.match(settings.shown(), /Email sender/);
  assert.deepEqual(settings.waits(), []);
});

test("another store: a running SMS broadcast is asked every 5 s through a 429, silently", async () => {
  const running = { body: { available: true, active_batch: SENDING } };
  const t = await open("NOStoreSms", "bulk", { "GET inquiries/sms/bulk/status/": [running, running, LIMIT], "GET inquiries/sms/bulk/batches/": [{ body: { items: [SENDING] } }] });
  await t.pass();
  assert.deepEqual(t.waits(), [5000]);
  assert.match(t.shown(), /Stop sending/);
  assert.deepEqual(t.toasts, []);
});

test("another store: a running email broadcast that gets a 429 keeps the card and does not ask again", async () => {
  const t = await open("NOStoreEmail", "bulk", { "GET email/bulk/": [{ body: { items: [SENDING] } }, LIMIT] });
  await t.pass();
  assert.match(t.shown(), /Subj/);
  assert.deepEqual(t.waits(), []);
  assert.deepEqual(t.toasts, []);
});
