/* The proxy routes of the combined Inbox (ClickUp z8uq9n1kk7): Messenger settings, pictures, Broadcast and Schedule, for the member site only and
   only while STOREFRONT_COMBINED_INBOX is on. */
import test from "node:test";
import assert from "node:assert/strict";
import { PASS, UPLOAD_MAX_BYTES, planOf, timeoutFor } from "../src/lib/member-owner.ts";
import { ownerApi } from "../src/lib/owner-flow.ts";
import { combinedInboxSwitch } from "../src/lib/env.ts";
import { OFF, ON, TWC, dashOf, fake, withEnv, type Reply } from "./combined-inbox-kit.ts";
import { SITE } from "./site.ts";

const M = "inquiries/messenger";
const B = `${M}/broadcasts`;
const ID = "ibc_0123456789abcdef";
const plan = (method: string, path: string, query: Record<string, string> = {}, body: unknown = {}) => planOf(method, path.split("/"), query, body);
const base = "http://www.santetest.com/dashboard/store/api/";
const owner = "member/owner/";
const OK: Reply = { status: 200, body: { ok: true } };
const PICTURE_MAX = 4 * 1024 * 1024;

test("the switch is off unless it says 1 or true", () => {
  for (const v of [undefined, "", "0", "false", "off", "yes please"]) assert.equal(combinedInboxSwitch({ STOREFRONT_COMBINED_INBOX: v }), false, String(v));
  for (const v of ["1", "true", " TRUE "]) assert.equal(combinedInboxSwitch({ STOREFRONT_COMBINED_INBOX: v }), true, v);
});

test("each new browser call is planned with the contract's owner path", () => {
  const rows: [string, string, string][] = [
    ["POST", `${M}/start`, `${M}/start`], ["POST", `${M}/finish`, `${M}/finish`], ["GET", `${M}/connection`, `${M}/connection`], ["GET", `${M}/pages`, `${M}/pages`],
    ["POST", `${M}/connect`, `${M}/connect`], ["POST", `${M}/disconnect`, `${M}/disconnect`],
    ["GET", `${B}/audience`, `${B}/audience`], ["GET", `${B}/latest`, `${B}/latest`], ["GET", B, `${B}/list`], ["POST", B, B], ["POST", `${B}/picture`, `${B}/picture`],
    ["GET", `${B}/${ID}`, `${B}/${ID}`], ["POST", `${B}/${ID}/stop`, `${B}/${ID}/stop`],
    ["GET", `${B}/scheduled`, `${B}/scheduled`], ["POST", `${B}/scheduled`, `${B}/scheduled/add`], ["POST", `${B}/scheduled/picture`, `${B}/scheduled/add-picture`],
    ["PATCH", `${B}/scheduled/${ID}`, `${B}/scheduled/${ID}/update`], ["POST", `${B}/scheduled/${ID}/picture`, `${B}/scheduled/${ID}/picture`],
    ["POST", `${B}/scheduled/${ID}/cancel`, `${B}/scheduled/${ID}/cancel`],
    ["POST", "inquiries/conversations/fm_0123abcd/reply-image", "inquiries/conversations/fm_0123abcd/reply-image"],
    ["GET", `${M}/images/imi_0123abcd`, `${M}/images/imi_0123abcd`],
  ];
  for (const [method, from, to] of rows) {
    const p = plan(method, from);
    assert.equal(p?.path, to, `${method} ${from}`);
    assert.equal(p?.combined, true, `${from} is for the combined Inbox only`);
  }
});

test("a fixed word is never read as a broadcast id, and nothing else gets through", () => {
  for (const word of ["latest", "audience", "picture", "scheduled", "add", "add-picture", "list"]) {
    assert.equal(plan("POST", `${B}/${word}/stop`), null, `${word}/stop`);
    assert.equal(plan("PATCH", `${B}/scheduled/${word}`), null, `scheduled/${word}`);
    assert.equal(plan("POST", `${B}/scheduled/${word}/cancel`), null, `scheduled/${word}/cancel`);
    if (!["latest", "audience", "scheduled"].includes(word)) assert.equal(plan("GET", `${B}/${word}`), null, `GET ${word}`);
  }
  for (const [m, p] of [["GET", `${M}/start`], ["POST", `${M}/connection/extra`], ["DELETE", `${B}/scheduled/${ID}`], ["GET", `${M}/images`], ["GET", `${M}/images/a/b`], ["POST", `${B}/audience`], ["GET", `${B}/${ID}/stop`], ["POST", "inquiries/conversations/channels/reply-image"]]) {
    assert.equal(plan(m, p), null, `${m} ${p}`);
  }
});

test("bodies and the scheduled list's paging go on as fields", () => {
  assert.deepEqual(plan("POST", `${M}/finish`, {}, { ticket: "t".repeat(40) })?.payload, { ticket: "t".repeat(40) });
  assert.deepEqual(plan("POST", `${M}/connect`, {}, { page_id: "123" })?.payload, { page_id: "123" });
  const send = { list_id: "a1", request_id: "r_123456789", text: "Hi", only: ["111"] };
  assert.deepEqual(plan("POST", B, {}, send)?.payload, send);
  assert.deepEqual(plan("GET", `${B}/scheduled`, { cursor: "c".repeat(120), limit: "30" })?.payload, { cursor: "c".repeat(120), limit: 30 });
  assert.deepEqual(plan("GET", `${B}/scheduled`, { limit: "x" })?.payload, {});
});

test("410 (list_expired) is passed on to the screen; connect, disconnect wait longer than a read", async () => {
  assert.ok(PASS.has(410));
  for (const p of [`${M}/connect`, `${M}/disconnect`]) assert.ok(timeoutFor(p) > 30000 && timeoutFor(p) < 60000, p);
  assert.equal(timeoutFor(`${B}/audience`), 10000);
  await withEnv(ON, async () => {
    const f = fake({ [owner + B]: [{ status: 410, body: { error: { code: "list_expired", message: "That list is too old. Open the list again." } } }] });
    const res = await ownerApi(dashOf(f, base + B, { method: "POST", body: JSON.stringify({ list_id: "a1", request_id: "r_123456789", text: "Hi", all_except: [] }) }), B.split("/"));
    assert.equal(res.status, 410);
    assert.equal((await res.json()).error.code, "list_expired");
  });
});

test("switch off, or a site that is not the member site: every new route is the unknown route's 404 and nothing reaches Django", async () => {
  const calls: [string, string, BodyInit | undefined][] = [["GET", `${M}/connection`, undefined], ["POST", `${M}/start`, "{}"], ["GET", `${B}/latest`, undefined], ["GET", `${M}/images/imi_0123abcd`, undefined], ["POST", `${B}/scheduled/add-picture`, "{}"]];
  for (const [vars, site] of [[OFF, TWC], [ON, SITE], [OFF, SITE]] as const) {
    await withEnv(vars, async () => {
      for (const [method, path, body] of calls) {
        const f = fake();
        const res = await ownerApi(dashOf(f, base + path, { method, body }, site), path.split("/"));
        assert.equal(res.status, 404, `${method} ${path}`);
        assert.deepEqual(await res.json(), { error: { code: "not_found", message: "Not found." } });
        assert.deepEqual(f.calls, []);
      }
    });
  }
  /* the routes of today are not touched by the switch */
  await withEnv(OFF, async () => {
    const f = fake({ [owner + "inquiries/channels"]: [OK] });
    assert.equal((await ownerApi(dashOf(f, base + "inquiries/channels", {}, SITE), ["inquiries", "channels"])).status, 200);
  });
});

const picture = (size: number, type = "image/jpeg") => new File([new Uint8Array(size)], "photo.jpg", { type });
function upload(path: string, fields: Record<string, string>, file: File | null) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  if (file) form.set("image", file);
  return { url: base + path, init: { method: "POST", body: form } as RequestInit, segments: path.split("/") };
}
const UPLOADS: [string, Record<string, string>][] = [
  ["inquiries/conversations/fm_0123abcd/reply-image", { idempotency_key: "k_123456789" }],
  [`${B}/picture`, { list_id: "a1", request_id: "r_123456789", text: "Hi", all_except: JSON.stringify(Array.from({ length: 500 }, (_, i) => `100000000000${i}`)) }],
  [`${B}/scheduled/add-picture`, { request_id: "r_123456789", scheduled_at: "2027-01-05T09:00", text: "Hi" }],
  [`${B}/scheduled/${ID}/picture`, { text: "Hi", scheduled_at: "2027-01-05T09:00" }],
];
const browserPath = (p: string) => p.replace("/add-picture", "/picture");

test("a picture upload of exactly 4 MB with its fields goes on as `image`, with the owner's session and only the route's own fields", async () => {
  await withEnv(ON, async () => {
    for (const [to, fields] of UPLOADS) {
      const from = browserPath(to);
      const f = fake({ [owner + to]: [{ status: 200, body: { state: "sent" } }] });
      const u = upload(from, { ...fields, host: "evil.example", token: "x", extra: "1" }, picture(PICTURE_MAX));
      const res = await ownerApi(dashOf(f, u.url, u.init), u.segments);
      assert.equal(res.status, 200, to);
      const form = f.calls[0].form!;
      assert.equal(f.calls[0].path, owner + to);
      assert.equal((form.get("image") as File).size, PICTURE_MAX);
      assert.equal(form.get("file"), null);
      assert.equal(form.get("host"), "demo.negosyotest.com");
      assert.equal(form.get("token"), "M".repeat(43));
      assert.equal(form.get("extra"), null);
      for (const [k, v] of Object.entries(fields)) assert.equal(form.get(k), v, `${to} ${k}`);
    }
  });
  assert.ok(PICTURE_MAX < UPLOAD_MAX_BYTES);
});

test("a picture over 4 MB, or no picture, is refused here with the server's words", async () => {
  await withEnv(ON, async () => {
    const [to, fields] = UPLOADS[0];
    for (const [file, message] of [[picture(PICTURE_MAX + 1), "The picture is at most 4 MB."], [picture(5_000_000), "The picture is at most 4 MB."], [null, "Choose a picture."], [picture(0), "Choose a picture."]] as const) {
      const f = fake();
      const u = upload(to, fields, file);
      const res = await ownerApi(dashOf(f, u.url, u.init), u.segments);
      assert.equal(res.status, 422);
      assert.deepEqual((await res.json()).error, { code: "invalid", message, fields: { image: [message] } });
      assert.deepEqual(f.calls, []);
    }
  });
});

test("an upload that gets no answer is 503 unavailable (the screen then says it may have arrived), and the log holds no token", async () => {
  await withEnv(ON, async () => {
    const logs: string[] = [];
    const [to, fields] = UPLOADS[0];
    const u = upload(to, fields, picture(10));
    const d = dashOf(fake(), u.url, u.init);
    d.calls = { ...d.calls, fetchImpl: () => Promise.reject(Object.assign(new Error("late"), { name: "TimeoutError" })), log: (r: string) => logs.push(r) };
    const res = await ownerApi(d, u.segments);
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error.code, "unavailable");
    assert.ok(logs.length === 1 && !logs[0].includes("MMMM") && !logs[0].includes("?"));
  });
});

test("a stored picture's bytes pass through inline, never cached, never sniffed; anything else is a download", async () => {
  await withEnv(ON, async () => {
    const path = `${M}/images/imi_0123abcd`;
    for (const [type, sent, disposition] of [["image/jpeg", "image/jpeg", "inline"], ["image/png", "image/png", "inline"], ["text/html", "application/octet-stream", "attachment"]]) {
      const f = fake({ [owner + path]: [{ status: 200, bytes: new Uint8Array([1, 2, 3]), type }] });
      const res = await ownerApi(dashOf(f, base + path), path.split("/"));
      assert.equal(res.headers.get("content-type"), sent);
      assert.equal(res.headers.get("content-disposition"), disposition);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    }
    const f = fake({ [owner + path]: [{ status: 503, body: { error: { code: "pictures_unavailable", message: "We could not load the picture. Try again." } } }] });
    assert.equal((await ownerApi(dashOf(f, base + path), path.split("/"))).status, 503);
  });
});

test("disconnect answers 204", async () => {
  await withEnv(ON, async () => {
    const f = fake({ [owner + `${M}/disconnect`]: [{ status: 204 }] });
    const res = await ownerApi(dashOf(f, base + `${M}/disconnect`, { method: "POST", body: "{}" }), `${M}/disconnect`.split("/"));
    assert.equal(res.status, 204);
  });
});

test("Django's own 502 (Facebook did not answer) reaches the combined screens; any other 502 stays the general failure", async () => {
  const down = { error: { code: "provider_down", message: "Facebook could not be reached. Try again." } };
  const connect = `${M}/connect`;
  const call = (f: ReturnType<typeof fake>) => ownerApi(dashOf(f, base + connect, { method: "POST", body: JSON.stringify({ page_id: "123" }) }), connect.split("/"));
  await withEnv(ON, async () => {
    const res = await call(fake({ [owner + connect]: [{ status: 502, body: down }] }));
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), down);
    for (const body of [{}, { error: "Bad Gateway" }, { error: { message: "x" } }, null]) {
      const other = await call(fake({ [owner + connect]: [{ status: 502, body }] }));
      assert.equal(other.status, 503, JSON.stringify(body));
      assert.equal((await other.json()).error.code, "unavailable");
    }
    /* a route of today keeps today's answer */
    const old = await ownerApi(dashOf(fake({ [owner + "inquiries/channels"]: [{ status: 502, body: down }] }), base + "inquiries/channels"), ["inquiries", "channels"]);
    assert.equal(old.status, 503);
  });
});
