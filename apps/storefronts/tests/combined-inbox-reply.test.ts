/* The combined Inbox (ClickUp z8uq9n1kk7, part 7): the Messenger reply box with quick replies and one picture, run with the real page scripts over a fake
   proxy. All data is made up. */
/* eslint-disable @typescript-eslint/no-explicit-any -- the made-up DOM of tests/dom.mjs has no types */
import assert from "node:assert/strict";
import { test } from "node:test";
import { COMBINED_INBOX_SCRIPTS, INBOX_SCRIPTS } from "../src/views/sante/owner.ts";
import { page, tick } from "./combined-inbox-screen.mjs";

const SCRIPTS = ["owner-dash.js", "quick-reply.js", "store-sms-text.js", "store-email-compose.js", "store-inbox.js", "store-inbox-screens.js", "store-inbox-msg-kit.js", "store-inbox-reply.js", "store-inbox-hub.js"];
const C = "inquiries/conversations";
const T = "inquiries/sms/templates";

const inbound = (id: number, text: string, more: Record<string, unknown> = {}) => ({ id, direction: "in", text, at: `2026-01-01T02:0${id % 10}:00+00:00`, attachments: [], delivery_state: "", ...more });
const outbound = (id: number, text: string, state: string, more: Record<string, unknown> = {}) => ({ ...inbound(id, text), direction: "out", delivery_state: state, ...more });
const thread = (over: Record<string, unknown> = {}) => ({ ref: "fm_1", channel: "messenger", display_name: "Ana Sample", status: "open", unread: false, reply: { open: true, reason: "" },
  reply_window: { open: true, closes_at: "2099-01-01T00:00:00+00:00" }, messenger_image_available: true, messages: [inbound(1, "Hi, I saw your post.")], replies: [], ...over });
const row = (ref: string, channel: string, name: string) => ({ ref, channel, display_name: name, snippet: "hello", updated_at: "2026-01-01T02:00:00Z", unread: false, status: "open" });
const answer = (state: string, code = "") => ({ body: { state, error_code: code, created_at: "2026-01-01T03:00:00+00:00" } });
const stored = (a: { body: Record<string, unknown> }, message_id: number) => ({ body: { ...a.body, message_id } }); /* the row the server stored for it */
const refusal = (status: number, code: string, message: string) => ({ status, body: { error: { code, message } } });
const PIC = (name = "sample.png") => new File([new Uint8Array(100)], name, { type: "image/png" });

class Reader { result = ""; onload: (() => void) | null = null; onerror: (() => void) | null = null;
  readAsDataURL(f: File) { this.result = `data:${f.type};base64,AAAA`; setImmediate(() => this.onload?.()); } }

type Open = { thread?: Record<string, unknown>[]; routes?: Record<string, unknown[]>; name?: string; ref?: string };
async function open(o: Open = {}) {
  const ref = o.ref ?? "fm_1", threads = (o.thread ?? [thread()]).map((body) => ({ body }));
  const routes: Record<string, unknown[]> = {
    "GET inquiries/channels/": [{ body: { sms_available: true, sms_enabled: true, messenger_available: true } }],
    "GET inquiries/email/status/": [{ body: { available: true } }],
    [`GET ${C}/`]: [{ body: { items: [row("fm_1", "messenger", "Ana Sample"), row("fm_2", "messenger", "Ben Sample"), row("sm_1", "sms", "Jose"), row("em_1", "email", "Carla")], stored_next_cursor: null, unread_total: 0 } }],
    "GET inquiries/unread/": [{ body: { count: 0 } }],
    "GET inquiries/sms/status/": [{ status: 404 }],
    [`GET ${C}/${ref}/`]: threads,
    [`POST ${C}/${ref}/read/`]: [{ body: {} }],
    [`GET ${T}/`]: [{ body: { templates: [{ id: "t1", shortcut: "hello", message: "Hello #{FIRST_NAME}, thank you." }], max: 20 } }],
    ...o.routes,
  };
  const p = page({ scripts: SCRIPTS, routes, globals: { FileReader: Reader } });
  p.window.NOStoreInboxHub.show("");
  await tick();
  const root = () => p.byId("ib-root");
  const all = (test: (n: any) => boolean): any[] => root().all(test);
  const byClass = (c: string) => all((n) => n.classList.contains(c));
  const goto = async (r: string) => { all((n) => n.getAttribute("data-ref") === r)[0].fire("click"); await tick(); };
  await goto(ref);
  const find = (label: string) => all((n) => n.tagName === "BUTTON" && !n.hidden && (n.getAttribute("aria-label") || n.textContent) === label)[0];
  const box = () => p.byId("ib-rb");
  const reply = () => byClass("ib-reply")[0];
  const type = async (v: string) => { const t = box(); t.value = v; t.fire("input"); await tick(); };
  const click = async (label: string) => { const b = find(label); assert.ok(b, `button ${label} in: ${root().textContent}`); assert.ok(!b.disabled, `${label} is off`); b.fire("click"); await tick(); };
  const attach = async (file: File = PIC()) => { const i = all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "file")[0]; i.files = [file]; i.fire("change"); await tick(); };
  const send = () => find("Send picture") ?? find("Send");
  const uploads = () => p.calls.filter((c) => c.method === "POST" && c.rest === `${C}/${ref}/reply-image/`);
  const texts = () => p.calls.filter((c) => c.method === "POST" && c.rest === `${C}/${ref}/reply/`);
  const bubbles = () => byClass("ib-msg");
  const shown = () => (byClass("ib-msgs")[0]?.textContent ?? "") as string;
  const errors = () => all((n) => n.classList.contains("field-err") && !n.hidden).map((n) => n.textContent).join(" ");
  return { p, all, byClass, goto, find, box, reply, type, click, attach, send, uploads, texts, bubbles, shown, errors };
}
const UP = `POST ${C}/fm_1/reply-image/`, TX = `POST ${C}/fm_1/reply/`;

test("the combined page loads the reply box after the shared picture control; the plain Inbox page does not load it", () => {
  const at = (f: string) => COMBINED_INBOX_SCRIPTS.indexOf("js/" + f);
  assert.ok(at("store-inbox-reply.js") > at("store-inbox-msg-kit.js") && at("store-inbox-reply.js") < at("store-inbox-hub.js"));
  assert.ok(!INBOX_SCRIPTS.includes("js/store-inbox-reply.js"));
});

test("Messenger box: one picture button, quick replies, Send, a 1,999 counter and no maxlength", async () => {
  const t = await open();
  assert.ok(t.find("Attach a picture"));
  assert.ok(t.find("Quick replies"));
  assert.equal(t.box().getAttribute("maxlength"), null);
  assert.match(t.reply().textContent, /0 \/ 1999/);
  assert.equal(t.send().textContent, "Send");
  assert.equal(t.send().disabled, true);
});

test("no picture button when the server does not say pictures are on, and never on SMS or Email", async () => {
  for (const flag of [false, undefined]) {
    const t = await open({ thread: [thread({ messenger_image_available: flag })] });
    assert.ok(t.box(), "the box is there");
    assert.equal(t.find("Attach a picture"), undefined, String(flag));
  }
  const sms = await open({ ref: "sm_1", thread: [thread({ ref: "sm_1", channel: "sms", display_name: "Jose", max_length: 306, messenger_image_available: undefined, reply_window: undefined })] });
  assert.ok(sms.box());
  assert.equal(sms.find("Attach a picture"), undefined);
  const email = await open({ ref: "em_1", thread: [thread({ ref: "em_1", channel: "email", display_name: "Carla", messenger_image_available: undefined, reply_window: undefined })] });
  assert.equal(email.find("Attach a picture"), undefined);
  assert.equal(email.find("Quick replies"), undefined);
});

test("over the limit: the text is kept whole, the counter shows it and Send is off", async () => {
  const t = await open();
  await t.type("x".repeat(2000));
  assert.equal(t.box().value.length, 2000);
  assert.match(t.reply().textContent, /2000 \/ 1999/);
  assert.match(t.errors(), /Too long\. Shorten it to 1,999 characters\./);
  assert.equal(t.send().disabled, true);
  t.box().fire("keydown", { key: "Enter" });
  await tick();
  assert.equal(t.texts().length, 0);
  await t.type("x".repeat(1999));
  assert.equal(t.send().disabled, false);
});

test("past 24 hours the whole box is off, the picture and quick reply buttons too", async () => {
  const t = await open({ thread: [thread({ reply_window: { open: false, closes_at: "2026-01-01T00:00:00+00:00" } })] });
  assert.equal(t.box().disabled, true);
  assert.equal(t.find("Attach a picture").disabled, true);
  assert.equal(t.find("Quick replies").disabled, true);
  assert.equal(t.send().disabled, true);
  assert.match(t.reply().textContent, /You can reply within 24 hours/);
});

test("two presses: Send picture sends only the picture and the typed text stays for the next press", async () => {
  const sent = outbound(2, "", "sent", { attachments: ["image"], image_id: "imi_1" });
  const t = await open({ thread: [thread(), thread({ messages: [inbound(1, "Hi, I saw your post."), sent] }), thread({ messages: [inbound(1, "Hi, I saw your post."), sent, outbound(3, "Here it is", "sent")] })],
    routes: { [UP]: [stored(answer("sent"), 2)], [TX]: [stored(answer("sent"), 3)] } });
  await t.type("Here it is");
  await t.attach();
  assert.equal(t.send().textContent, "Send picture");
  assert.match(t.reply().textContent, /Your typed text stays here\. Send it after the picture\./);
  await t.click("Send picture");
  assert.equal(t.uploads().length, 1);
  assert.equal(t.texts().length, 0);
  const form = t.uploads()[0].body as any as FormData;
  assert.deepEqual([...form.keys()].sort(), ["idempotency_key", "image"]);
  assert.match(String(form.get("idempotency_key")), /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(t.box().value, "Here it is");
  assert.equal(t.find("Remove"), undefined);
  assert.equal(t.send().textContent, "Send");
  const pictures = t.all((n) => n.tagName === "IMG" && String(n.getAttribute("src")).endsWith("/inquiries/messenger/images/imi_1"));
  assert.equal(pictures.length, 1, "the server's picture is shown, once");
  assert.equal(t.bubbles().length, 2);
  await t.click("Send");
  assert.equal(t.texts().length, 1);
  assert.equal((t.texts()[0].body as any).text, "Here it is");
  assert.equal(t.uploads().length, 1);
  assert.equal(t.box().value, "");
  assert.equal(t.bubbles().length, 3);
});

test("a picture that certainly failed offers Try again, which sends the same picture under a new key", async () => {
  for (const reply of [answer("failed", "forbidden_page"), answer("blocked_rate", "rate_limited"), refusal(503, "pictures_unavailable", "We could not save the picture. Try again."), refusal(429, "rate_limited", "Too many attempts. Please wait and try again.")]) {
    const t = await open({ routes: { [UP]: [reply, answer("sent")] } });
    await t.type("Keep me");
    await t.attach();
    await t.click("Send picture");
    assert.match(t.shown(), /Failed/);
    assert.equal(t.box().value, "Keep me");
    assert.equal(t.send().textContent, "Send");
    await t.click("Try again");
    assert.equal(t.uploads().length, 2);
    const keys = t.uploads().map((c) => (c.body as any).get("idempotency_key"));
    assert.notEqual(keys[0], keys[1]);
    assert.equal((t.uploads()[1].body as any).get("image").name, "sample.png");
    assert.equal(!!t.find("Try again"), false);
  }
});

test("a failed picture the server kept in the thread gets Try again on that bubble, not a second bubble", async () => {
  const failed = outbound(2, "", "failed", { attachments: ["image"], image_id: "imi_9" });
  const t = await open({ thread: [thread(), thread({ messages: [inbound(1, "Hi"), failed], replies: [{ state: "failed", error_code: "forbidden_page", created_at: failed.at }] })], routes: { [UP]: [stored(answer("failed", "forbidden_page"), 2)] } });
  await t.attach();
  await t.click("Send picture");
  assert.equal(t.bubbles().length, 2);
  assert.match(t.shown(), /Failed: Messenger needs all the permissions/);
  assert.ok(t.find("Try again"));
});

test("a failed text goes back into the box, with no Try again button", async () => {
  for (const reply of [answer("failed", "forbidden_page"), refusal(429, "rate_limited", "Too many attempts. Please wait and try again.")]) {
    const t = await open({ routes: { [TX]: [reply] } });
    await t.type("Sample text");
    await t.click("Send");
    assert.equal(t.box().value, "Sample text");
    assert.equal(!!t.find("Try again"), false);
    assert.equal(t.send().textContent, "Send");
    assert.equal(t.send().disabled, false);
    assert.match(t.reply().textContent, /Your reply was not sent\./);
  }
});

test("a failed text never overwrites words typed meanwhile; both are kept", async () => {
  let release: (() => void) | null = null;
  const t = await open({ routes: { [TX]: [answer("failed", "forbidden_page")] } });
  const real = t.p.window.NOOwner.call;
  t.p.window.NOOwner.call = (m: string, path: string, body: unknown) => m === "POST" && /\/reply\/$/.test(path) ? new Promise((done) => { release = () => real(m, path, body).then(done); }) : real(m, path, body);
  await t.goto("fm_2").catch(() => {});
  await t.goto("fm_1");
  await t.type("First words");
  await t.click("Send");
  await t.type("Second words");
  release!();
  await tick();
  assert.equal(t.box().value, "Second words");
  assert.match(t.shown(), /First words/);
  assert.match(t.shown(), /Failed/);
});

test("no certain answer shows May have arrived, keeps nothing to resend and never sends again", async () => {
  const unsure = ["offline", refusal(503, "unavailable", "We could not reach the server. Please try again shortly."), { status: 504, body: {} }, answer("failed", "provider_down")];
  for (const reply of unsure) {
    for (const what of ["picture", "text"]) {
      const t = await open({ routes: { [what === "picture" ? UP : TX]: [reply, answer("sent")] } });
      if (what === "picture") await t.attach(); else await t.type("Sample text");
      await t.click(what === "picture" ? "Send picture" : "Send");
      const label = `${what} ${JSON.stringify(reply)}`;
      assert.match(t.shown(), /May have arrived/, label);
      assert.ok(!/Failed/.test(t.shown()), label);
      assert.equal(!!t.find("Try again"), false, label);
      assert.equal(t.box().value, "", label);
      assert.equal(t.find("Remove"), undefined, label);
      assert.equal(t.send().textContent, "Send", label);
      assert.equal(t.send().disabled, true, label);
      t.box().fire("keydown", { key: "Enter" });
      await tick();
      await t.goto("fm_2").catch(() => {});
      await t.goto("fm_1");
      assert.equal(what === "picture" ? t.uploads().length : t.texts().length, 1, label);
      assert.match(t.shown(), /May have arrived/, label + " (opened again)");
    }
  }
});

test("a thread read again: a no-answer row from the server reads May have arrived, never Failed or Try again", async () => {
  const lost = outbound(2, "Sample text", "failed");
  const picture = outbound(3, "", "failed", { attachments: ["image"], image_id: "imi_2" });
  const t = await open({ thread: [thread({ messages: [inbound(1, "Hi"), lost, picture],
    replies: [{ state: "failed", error_code: "provider_down", created_at: picture.at }, { state: "blocked_rate", error_code: "rate_limited", created_at: "2026-01-01T09:00:00+00:00" }, { state: "failed", error_code: "provider_down", created_at: lost.at }] })] });
  assert.equal((t.shown().match(/May have arrived/g) ?? []).length, 2);
  assert.ok(!/Failed|Try again/.test(t.shown()));
});

test("pictures customers send stay a line of text", async () => {
  const t = await open({ thread: [thread({ messages: [inbound(1, "", { attachments: ["image"] })] })] });
  assert.equal(t.all((n) => n.tagName === "IMG" && n.getAttribute("alt") === "Picture you sent").length, 0);
  assert.match(t.shown(), /Photo|image/i);
});

test("quick replies on Messenger: the owner's templates, an unknown name left blank, and nothing cut at the limit", async () => {
  const named = await open();
  await named.click("Quick replies");
  named.p.byId("view-inbox").all((n: any) => n.classList.contains("nq-pick"))[0].fire("click"); await tick();
  assert.equal(named.box().value, "Hello Ana, thank you.");
  const unknown = await open({ thread: [thread({ display_name: "Messenger customer" })] });
  await unknown.type("x".repeat(1995));
  unknown.box().selectionStart = unknown.box().selectionEnd = 0;
  await unknown.click("Quick replies");
  unknown.p.byId("view-inbox").all((n: any) => n.classList.contains("nq-pick"))[0].fire("click"); await tick();
  assert.ok(unknown.box().value.startsWith("Hello, thank you."), unknown.box().value.slice(0, 40));
  assert.equal(unknown.box().value.length, "Hello, thank you.".length + 1995);
  assert.equal(unknown.send().disabled, true);
});

test("an answer that comes after another conversation was opened still lands on its own conversation", async () => {
  let release: (() => void) | null = null;
  const t = await open({ routes: { [TX]: ["offline"], [`GET ${C}/fm_2/`]: [{ body: thread({ ref: "fm_2", display_name: "Ben Sample" }) }], [`POST ${C}/fm_2/read/`]: [{ body: {} }] } });
  const real = t.p.window.NOOwner.call;
  t.p.window.NOOwner.call = (m: string, path: string, body: unknown) => m === "POST" && /\/reply\/$/.test(path) ? new Promise((done) => { release = () => real(m, path, body).then(done); }) : real(m, path, body);
  await t.type("For Ana");
  await t.click("Send");
  await t.goto("fm_2");
  assert.ok(!/For Ana/.test(t.shown()));
  await t.type("For Ben");
  assert.equal(t.send().disabled, false, "the other conversation is not held up");
  release!();
  await tick();
  assert.equal(t.box().value, "For Ben");
  assert.ok(!/May have arrived/.test(t.shown()));
  await t.goto("fm_1");
  assert.match(t.shown(), /For Ana[\s\S]*May have arrived/);
});

/* Found in the browser against the real backend: a reply refused for the 24-hour window is stored as state "blocked_window". */
test("a reply blocked for the 24-hour window says so on its bubble and offers no Try again", async () => {
  const at = "2026-01-01T03:00:00+00:00";
  const failed = outbound(2, "", "failed", { attachments: ["image"], image_id: "imi_1", at });
  const t = await open({ thread: [thread(), thread({ messages: [inbound(1, "Hi, I saw your post."), failed], replies: [{ state: "blocked_window", error_code: "window_closed", created_at: at }] })],
    routes: { [UP]: [answer("blocked_window", "window_closed")] } });
  await t.attach();
  await t.click("Send picture");
  assert.match(t.shown(), /Failed: You can reply within 24 hours/);
  assert.doesNotMatch(t.shown(), /Facebook did not answer/);
  assert.equal(!!t.find("Try again"), false);
});

test("beside the Try again button the reason does not say 'Try again.' a second time", async () => {
  const t = await open({ routes: { [UP]: [answer("failed", "bad_response")] } });
  await t.attach();
  await t.click("Send picture");
  assert.ok(t.find("Try again"));
  const chips = t.byClass("chip").map((n) => n.textContent).filter((v) => v.startsWith("Failed"));
  assert.deepEqual(chips, ["Failed: Facebook did not answer."]);
});

/* ---- fix round 5: "never sent twice, uncertain is not failed" ---- */

/* The POST of one kind waits until `release()`. */
function hold(t: Awaited<ReturnType<typeof open>>, path = /\/reply\/$/) {
  const real = t.p.window.NOOwner.call, held: (() => void)[] = [];
  t.p.window.NOOwner.call = (m: string, p: string, body: unknown) => m === "POST" && path.test(p) ? new Promise((done) => { held.push(() => real(m, p, body).then(done)); }) : real(m, p, body);
  return { release: async () => { held.splice(0).forEach((fn) => fn()); await tick(); }, count: () => held.length };
}

test("M1: a 5xx with any code but pictures_unavailable is May have arrived, for a picture and for a text", async () => {
  for (const reply of [refusal(504, "gateway_timeout", "The server took too long."), refusal(500, "server_error", "Something went wrong."), refusal(502, "bad_gateway", "Bad gateway.")]) {
    for (const what of ["picture", "text"]) {
      const t = await open({ routes: { [what === "picture" ? UP : TX]: [reply] } });
      if (what === "picture") await t.attach(); else await t.type("Sample text");
      await t.click(what === "picture" ? "Send picture" : "Send");
      const label = `${what} ${JSON.stringify(reply)}`;
      assert.match(t.shown(), /May have arrived/, label);
      assert.ok(!/Failed/.test(t.shown()), label);
      assert.equal(!!t.find("Try again"), false, label);
      assert.equal(t.box().value, "", label);
    }
  }
});

const at = (s: number) => `2026-01-01T03:00:${String(s).padStart(2, "0")}+00:00`;
test("M2: a message_id of null stored nothing, so no row is taken for it", async () => {
  const other = outbound(3, "Sample text", "sent", { at: at(20) });
  const t = await open({ thread: [thread(), thread({ messages: [inbound(1, "Hi"), other] })], routes: { [TX]: [{ body: { state: "sending", error_code: "", created_at: at(20), message_id: null } }] } });
  await t.type("Sample text"); await t.click("Send");
  assert.equal(t.bubbles().length, 3);
});

test("L1: a text that fails while the owner is on another screen is kept on its bubble", async () => {
  const t = await open({ routes: { [TX]: [refusal(429, "rate_limited", "Too many attempts. Please wait and try again.")] } });
  const held = hold(t);
  await t.type("Sample text");
  await t.click("Send");
  t.p.window.NOStoreInboxHub.hide();
  await held.release();
  t.p.window.NOStoreInboxHub.show("");
  await tick();
  await t.goto("fm_1");
  assert.match(t.shown(), /Sample text/);
  assert.match(t.shown(), /Failed/);
  assert.match(t.reply().textContent, /Your reply was not sent\./);
  assert.ok(!t.reply().textContent.includes("Your text is still in the box."), t.reply().textContent);
});

test("L2: the message's own error_code wins over the matched reply record", async () => {
  const failed = outbound(2, "Sample text", "failed", { error_code: "forbidden_page" });
  const unsure = outbound(3, "Other text", "failed", { error_code: "provider_down" });
  const t = await open({ thread: [thread({ messages: [inbound(1, "Hi"), failed, unsure],
    replies: [{ state: "failed", error_code: "bad_response", created_at: failed.at }, { state: "failed", error_code: "bad_response", created_at: unsure.at }] })] });
  const bubbles = t.bubbles().map((n) => n.textContent as string);
  assert.match(bubbles[1], /Failed: Messenger needs all the permissions/);
  assert.match(bubbles[2], /May have arrived/);
});

test("N1: a second press while the first is still going sends nothing", async () => {
  const t = await open({ routes: { [TX]: [answer("sent")] } });
  const held = hold(t);
  await t.type("Sample text");
  const old = t.box();
  old.fire("keydown", { key: "Enter" });
  old.value = "Sample text";
  old.fire("keydown", { key: "Enter" });
  await tick();
  assert.equal(held.count(), 1);
});

/* ---- contract 3: a press is bound to a row only by the server's `reply_key` (or the answer's `message_id`) ---- */

/* The real page over a made-up server: every POST waits for `ans`; a read of fm_1 gives `s.cur` at once, or waits while `holdGet`. The server's rows carry
   reply_key = the key the page sent with that press (`key(i)`). */
async function server() {
  const s = { cur: thr(), holdGet: false };
  const gets: (() => Promise<void>)[] = [], posts: { key: () => string; file: () => string; ans: (status: number | "off", body?: unknown) => Promise<void> }[] = [];
  const t = await open();
  const reply = (status: number | "off", body: any) => status === "off" ? { ok: false, status: 0, data: {} } : { ok: status < 300, status, data: status < 300 ? body : body.error };
  const wait = (key: () => string, file: () => string) => new Promise((ok) => posts.push({ key, file, ans: async (status, b = {}) => { ok(reply(status, b)); await tick(); } }));
  const real = t.p.window.NOOwner.call;
  t.p.window.NOOwner.call = (m: string, path: string, body: any) => {
    if (m === "GET" && path.endsWith("/conversations/fm_1/")) {
      const now = () => ({ ok: true, status: 200, data: JSON.parse(JSON.stringify(s.cur)) });
      return s.holdGet ? new Promise((ok) => gets.push(async () => { ok(now()); await tick(); })) : Promise.resolve(now());
    }
    if (m === "POST" && /\/reply\/$/.test(path)) return wait(() => body.idempotency_key, () => "");
    return real(m, path, body);
  };
  t.p.window.NOInboxMsgKit.upload = (_path: string, fields: any, file: File) => wait(() => fields.idempotency_key, () => file.name);
  await t.goto("fm_2");
  await t.goto("fm_1");
  const text = async (v: string) => { await t.type(v); await t.click("Send"); };
  const picture = async (n: string) => { await t.attach(PIC(n)); await t.click("Send picture"); };
  const read = async (cur: ReturnType<typeof thread>) => { s.cur = cur; await t.goto("fm_2"); await t.goto("fm_1"); };
  const flush = async () => { for (const g of gets.splice(0)) await g(); };
  /* what each bubble of ours reads: <picture> words | chip */
  const bubbles = () => t.byClass("ib-msg-out").map((n) => { const i = n.all((x: any) => x.tagName === "IMG")[0]; const src = i ? String(i.getAttribute("src")) : ""; return (i ? `<${src.startsWith("data:") ? "own" : src.split("/").pop()}>` : "") + n.textContent.replace(/\d+:\d+\s?[AP]M/, "|"); }) as string[];
  const key = (i: number) => posts[i].key();
  return { ...t, s, gets, posts, key, text, picture, read, flush, bubbles };
}
const when = (s: number) => `2026-01-01T03:00:${String(s).padStart(2, "0")}+00:00`;
const thr = (messages: unknown[] = [], replies: unknown[] = [], over: Record<string, unknown> = {}) => thread({ messages: [inbound(1, "Hi"), ...messages], replies, ...over });
const msg = (id: number, text: string, state: string, more: Record<string, unknown> = {}) => outbound(id, text, state, { at: when(id * 5), ...more });
const pic = (id: number, state: string, more: Record<string, unknown> = {}) => msg(id, "", state, { attachments: ["image"], image_id: `imi_${id}`, ...more });
const rec = (state: string, code: string, s: number) => ({ state, error_code: code, created_at: when(s) });
const ok = (id?: number) => ({ state: "sent", error_code: "", created_at: when(30), ...(id ? { message_id: id } : {}) });
const bad = (code: string, id?: number) => ({ state: "failed", error_code: code, created_at: when(30), ...(id ? { message_id: id } : {}) });
const err = (code: string, message = "No.") => ({ error: { code, message } });
const of = (list: string[], re: RegExp) => list.filter((v) => re.test(v));

test("S1: a sent 'ok', the same word pressed before the reload, then offline: the second stays its own May have arrived", async () => {
  const t = await server(); t.s.holdGet = true;
  await t.text("ok"); await t.posts[0].ans(200, ok(2));
  await t.text("ok");
  t.s.cur = thr([msg(2, "ok", "sent", { reply_key: t.key(0) })]);
  await t.gets.shift()!();
  assert.equal(of(t.bubbles(), /Sending/).length, 1, t.bubbles().join(" / "));
  await t.posts[1].ans("off"); await t.flush();
  assert.deepEqual(t.bubbles().map((v) => /May have arrived/.test(v)), [false, true], t.bubbles().join(" / "));
});

test("S2: a sent picture's row is never taken by the next picture, which fails for certain and keeps its Try again", async () => {
  const t = await server(); t.s.holdGet = true;
  await t.picture("a.png"); await t.posts[0].ans(200, ok(2));
  await t.picture("b.png");
  t.s.cur = thr([pic(2, "sent", { reply_key: t.key(0) })]);
  await t.gets.shift()!();
  await t.posts[1].ans(429, err("rate_limited", "Too many attempts.")); await t.flush();
  assert.equal(of(t.bubbles(), /<imi_2>/).length, 1);
  assert.ok(!/Failed/.test(of(t.bubbles(), /<imi_2>/)[0]));
  assert.equal(of(t.bubbles(), /Failed/).length, 1, t.bubbles().join(" / "));
  await t.click("Try again");
  assert.equal(t.posts[2].file(), "b.png");
});

test("S3: an unanswered picture that did arrive is never turned into the next one's failure", async () => {
  for (const how of ["429", "200failed"]) {
    const t = await server();
    await t.picture("a.png"); await t.posts[0].ans("off");
    await t.picture("b.png");
    const a = pic(2, "sent", { reply_key: t.key(0) });
    await t.read(thr([a]));
    t.s.cur = how === "429" ? thr([a]) : thr([a, pic(3, "failed", { error_code: "forbidden_page", reply_key: t.key(1) })], [rec("failed", "forbidden_page", 15)]);
    await (how === "429" ? t.posts[1].ans(429, err("rate_limited", "Too many.")) : t.posts[1].ans(200, bad("forbidden_page", 3)));
    const first = of(t.bubbles(), /<imi_2>/);
    assert.equal(first.length, 1, how); assert.ok(!/Failed|May have arrived/.test(first[0]), `${how}: ${first[0]}`);
    assert.equal(of(t.bubbles(), /Failed/).length, 1, `${how}: ${t.bubbles().join(" / ")}`);
    await t.click("Try again");
    assert.equal(t.posts[2].file(), "b.png", how);
  }
});

test("S4: an unanswered text that arrived, the same text refused while other words are typed: one sent, one failed", async () => {
  const t = await server();
  await t.text("Same"); await t.posts[0].ans("off");
  await t.text("Same"); await t.type("other");
  await t.read(thr([msg(2, "Same", "sent", { reply_key: t.key(0) })]));
  await t.posts[1].ans(429, err("rate_limited", "Too many."));
  assert.equal(t.bubbles().length, 2, t.bubbles().join(" / "));
  assert.equal(of(t.bubbles(), /Failed/).length, 1);
  assert.ok(!/May have arrived/.test(t.bubbles().join()));
  assert.equal(t.box().value, "other");
});

test("S5: a certain failure then an offline send: the first keeps its Try again with its own picture, the second May have arrived", async () => {
  const t = await server(); t.s.holdGet = true;
  await t.picture("a.png"); await t.posts[0].ans(200, bad("forbidden_page", 2));
  await t.picture("b.png");
  t.s.cur = thr([pic(2, "failed", { error_code: "forbidden_page", reply_key: t.key(0) })], [rec("failed", "forbidden_page", 10)]);
  await t.gets.shift()!();
  await t.posts[1].ans("off"); await t.flush();
  assert.equal(of(t.bubbles(), /Failed/).length, 1, t.bubbles().join(" / "));
  assert.match(of(t.bubbles(), /<imi_2>/)[0], /Failed/);
  assert.equal(of(t.bubbles(), /May have arrived/).length, 1);
  await t.click("Try again");
  assert.equal(t.posts[2].file(), "a.png");
});

test("S6: Try again before the failed row is read, then offline: the retry is May have arrived and offers nothing", async () => {
  const t = await server(); t.s.holdGet = true;
  await t.picture("a.png"); await t.posts[0].ans(200, bad("bad_response", 2));
  await t.click("Try again");
  assert.notEqual(t.key(0), t.key(1), "each Try again has its own key");
  t.s.cur = thr([pic(2, "failed", { error_code: "bad_response", reply_key: t.key(0) })], [rec("failed", "bad_response", 10)]);
  await t.gets.shift()!();
  await t.posts[1].ans("off"); await t.flush();
  assert.equal(of(t.bubbles(), /May have arrived/).length, 1, t.bubbles().join(" / "));
  assert.equal(!!t.find("Try again"), false);
});

test("S7: a failed text sent again at once, then offline: May have arrived, not the old row's Failed", async () => {
  const t = await server(); t.s.holdGet = true;
  await t.text("Hello"); await t.posts[0].ans(200, bad("forbidden_page", 2));
  await t.click("Send");
  t.s.cur = thr([msg(2, "Hello", "failed", { error_code: "forbidden_page", reply_key: t.key(0) })], [rec("failed", "forbidden_page", 10)]);
  await t.gets.shift()!();
  await t.posts[1].ans("off"); await t.flush();
  assert.equal(t.bubbles().length, 2, t.bubbles().join(" / "));
  assert.match(t.bubbles()[0], /Failed/);
  assert.match(t.bubbles()[1], /May have arrived/);
});

test("S8: an offline picture is not given a newer failure of another window or a broadcast", async () => {
  const t = await server();
  await t.picture("a.png");
  t.s.cur = thr([pic(2, "failed", { error_code: "provider_down", reply_key: t.key(0) }), pic(6, "failed", { error_code: "forbidden_page", reply_key: null })], [rec("failed", "forbidden_page", 30), rec("failed", "provider_down", 10)]);
  await t.posts[0].ans("off");
  assert.match(of(t.bubbles(), /<imi_2>/)[0], /May have arrived/);
  assert.equal(!!t.find("Try again"), false);
});

const SHUT: [number, unknown, Record<string, unknown>][] = [
  [200, { state: "blocked_window", error_code: "window_closed", created_at: when(30) }, { reply_window: { open: false, closes_at: when(1) } }],
  [409, err("closed", "This conversation is closed."), { status: "closed", reply: { open: false, reason: "closed" } }],
];
test("S10: a text refused because the window or the conversation is closed stays on its bubble", async () => {
  for (const [status, body, over] of SHUT) {
    const t = await server();
    await t.text("Precious"); t.s.cur = thr([], [], over);
    await t.posts[0].ans(status, body);
    assert.equal(of(t.bubbles(), /Precious[\s\S]*Failed/).length, 1, `${status}: ${t.bubbles().join(" / ")}`);
    assert.ok(!t.reply().textContent.includes("Your text is still in the box."));
  }
});

test("R3: a failed text in the box shows on a bubble while the box is off, and the box says so only while it holds it", async () => {
  const t = await server();
  await t.text("Precious"); await t.posts[0].ans(429, err("rate_limited", "Too many."));
  assert.equal(t.box().value, "Precious");
  assert.match(t.reply().textContent, /Your text is still in the box\./);
  assert.equal(t.bubbles().length, 0);
  await t.read(thr([], [], { reply_window: { open: false, closes_at: when(1) } }));
  assert.equal(of(t.bubbles(), /Precious[\s\S]*Failed/).length, 1, t.bubbles().join(" / "));
  await t.read(thr());
  assert.equal(t.box().value, "Precious");
  await t.type("");
  assert.ok(!t.reply().textContent.includes("Your text is still in the box."), t.reply().textContent);
  assert.equal(t.bubbles().length, 0, "the owner cleared it");
});

test("S11: a failed text is still there after the Inbox is left and opened again", async () => {
  for (const elsewhere of [false, true]) {
    const t = await server();
    await t.text("Precious");
    if (elsewhere) await t.goto("fm_2");
    await t.posts[0].ans(429, err("rate_limited", "Too many."));
    t.p.window.NOStoreInboxHub.hide(); t.p.window.NOStoreInboxHub.show(""); await tick(); await t.goto("fm_1");
    assert.equal(t.box().value, "Precious", String(elsewhere));
    assert.match(t.reply().textContent, /Your text is still in the box\./);
  }
});

test("S15: another message's row (a broadcast's picture) never answers for a press", async () => {
  for (const how of ["429", "off"] as const) {
    const t = await server();
    await t.picture("a.png");
    await t.read(thr([pic(7, "sent", { reply_key: null })]));
    await (how === "off" ? t.posts[0].ans("off") : t.posts[0].ans(429, err("rate_limited", "Too many.")));
    assert.equal(t.bubbles().length, 2, `${how}: ${t.bubbles().join(" / ")}`);
    assert.equal(of(t.bubbles(), how === "off" ? /May have arrived/ : /Failed/).length, 1, how);
  }
});

test("S16: a later broadcast failure never gives an unanswered picture a Try again", async () => {
  const t = await server();
  await t.picture("a.png");
  const a = pic(2, "failed", { error_code: "provider_down", reply_key: t.key(0) });
  t.s.cur = thr([a], [rec("failed", "provider_down", 10)]);
  await t.posts[0].ans("off");
  await t.read(thr([a, pic(9, "failed", { error_code: "forbidden_page", reply_key: null })], [rec("failed", "forbidden_page", 45), rec("failed", "provider_down", 10)]));
  assert.match(of(t.bubbles(), /<imi_2>/)[0], /May have arrived/);
  assert.equal(!!t.find("Try again"), false);
});

test("S20: two sent pictures never answer for a third that went offline", async () => {
  const t = await server(); t.s.holdGet = true;
  await t.picture("a.png"); await t.posts[0].ans(200, ok(2));
  await t.picture("b.png"); await t.posts[1].ans(200, ok(3));
  await t.picture("c.png"); await t.posts[2].ans("off");
  t.s.cur = thr([pic(2, "sent", { reply_key: t.key(0) }), pic(3, "sent", { reply_key: t.key(1) })]);
  await t.flush();
  assert.equal(t.bubbles().length, 3, t.bubbles().join(" / "));
  assert.equal(of(t.bubbles(), /May have arrived/).length, 1);
});

test("R1: an unanswered press's own row turns it into Sent, or Failed with a certain code, found by reply_key", async () => {
  for (const [state, code, want] of [["delivered", null, /Delivered/], ["failed", "forbidden_page", /Failed: Messenger needs all the permissions/], ["failed", "provider_down", /May have arrived/]] as const) {
    const t = await server();
    await t.picture("a.png"); await t.posts[0].ans("off");
    await t.read(thr([pic(2, state, { error_code: code, reply_key: t.key(0) })]));
    assert.equal(t.bubbles().length, 1, `${state} ${code}: ${t.bubbles().join(" / ")}`);
    assert.match(t.bubbles()[0], want);
    assert.equal(!!t.find("Try again"), code === "forbidden_page", `${state} ${code}`);
  }
});

/* a backend that sends neither `reply_key` nor `message_id`: a message may be drawn twice, never with a wrong state or a wrong Try again */
test("old backend: no row is taken for a press; each keeps the state of its own answer", async () => {
  const t = await server();
  await t.picture("a.png"); await t.posts[0].ans("off");
  await t.picture("b.png"); await t.posts[1].ans(200, ok());
  await t.read(thr([pic(2, "failed"), pic(3, "sent")], [rec("failed", "provider_down", 10)]));
  const own = of(t.bubbles(), /<own>/);
  assert.equal(own.length, 2, t.bubbles().join(" / "));
  assert.match(own[0], /May have arrived/); assert.ok(!/Failed|May have arrived/.test(own[1]), own[1]);
  assert.equal(!!t.find("Try again"), false);
});

test("old backend: a certain failure and then no answer keep their own states, and Try again sends the failed picture", async () => {
  const t = await server();
  await t.picture("a.png"); await t.posts[0].ans(200, bad("forbidden_page"));
  await t.picture("b.png");
  t.s.cur = thr([pic(2, "failed")], [rec("failed", "forbidden_page", 10)]);
  await t.posts[1].ans("off");
  const own = of(t.bubbles(), /<own>/);
  assert.equal(own.length, 2, t.bubbles().join(" / "));
  assert.match(own[0], /Failed/); assert.match(own[1], /May have arrived/);
  await t.click("Try again");
  assert.equal(t.posts[2].file(), "a.png");
});

test("a row the server is still sending stays May have arrived, and turns into the server's word once it is sure", async () => {
  const t = await server();
  await t.text("Sample text"); await t.posts[0].ans("off");
  const pending = msg(2, "Sample text", "", { reply_key: t.key(0) });
  await t.read(thr([pending]));
  assert.equal(t.bubbles().length, 1);
  assert.match(t.bubbles()[0], /May have arrived/);
  await t.read(thr([{ ...pending, delivery_state: "delivered" }]));
  assert.equal(t.bubbles().length, 1);
  assert.match(t.bubbles()[0], /Delivered/);
  assert.ok(!/May have arrived/.test(t.bubbles()[0]));
});
