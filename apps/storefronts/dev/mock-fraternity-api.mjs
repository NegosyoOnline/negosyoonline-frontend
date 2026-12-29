/* LOCAL PREVIEW AND TESTS ONLY (ClickUp z8uq9n1f7z). A stand-in for the Django fraternity API (/storefront/v1/fraternity/), after
   API-CONTRACT.md. It is not imported by the app, not built and never deployed. Every person, announcement and event in it is made up.

   Usage:  MOCK_SECRET=<32+ characters> [PORT=3752] [EMPTY=1] node dev/mock-fraternity-api.mjs
   Then run the storefronts with STOREFRONT_API_BASE=http://127.0.0.1:3752, the same value as STOREFRONT_SERVER_SECRET,
   STOREFRONT_FRATERNITY_HOSTS=<the preview host> (set it for the build too) and STOREFRONT_HOST_ALIASES if the host is an alias.
   Sign in with any email and the made-up MOCK_PASSWORD below (or the one set since the start); an email holding "admin" is the
   fraternity admin, "suspended" is refused and "limited" has tried too often. Every emailed code is 123456. */
import http from "node:http";
import { pathToFileURL } from "node:url";

const TOKENS = { member: "mock-member-token-0000000000", admin: "mock-admin-token-00000000000" };
export const MOCK_PASSWORD = "made-up-preview-pass";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

export function createStub({ empty = false } = {}) {
  const person = (over) => ({
    id: "p_alex", first_name: "Alex", last_name: "Sample", full_name: "Alex Sample", batch: 21, role: "member", status: "active", city: "Sample City",
    profession: "Engineer", business: "", link: "", email: "alex@example.test", email_verified: true, mobile: "+639170000001", mobile_verified: true,
    has_photo: false, share_contact: false, sms_opt_in: true, completion: 75, pending_batch: null, ...over,
  });
  const me = { member: person({}), admin: person({ id: "p_admin", first_name: "Ada", full_name: "Ada Sample", role: "admin" }) };
  const cards = empty ? [] : [
    { id: "p_one", full_name: "Maria Sample", batch: 12, city: "Sample City", profession: "Educator", business: "", link: "", has_photo: false },
    { id: "p_two", full_name: "James Sample", batch: 21, city: "Other City", profession: "Entrepreneur", business: "Sample Trading", link: "https://example.test/james", has_photo: false, email: "james@example.test", mobile: "+639170000002" },
  ];
  const announcements = empty ? [] : [
    { id: "a_one", title: "Sample announcement", body: "A made-up announcement for the preview.", state: "published", published_at: "2026-12-20T09:00:00+08:00", author_name: "Ada Sample" },
    { id: "a_two", title: "Second sample announcement", body: "Another line of preview text.\nWith a second line.", state: "published", published_at: "2026-12-18T09:00:00+08:00", author_name: "Ada Sample" },
  ];
  const event = { id: "e_one", title: "Sample gathering", description: "A made-up event for the preview.", starts_at: "2027-02-06T18:00:00+08:00", ends_at: null, location: "Sample Hall", state: "published", my_answer: null, counts: { going: 2, maybe: 1, not_going: 0 } };
  const events = empty ? [] : [event];
  const heritage = [];
  const claim = { id: "c_one", first_name: "Casey", last_name: "Sample", batch: 7, email: "casey@example.test", mobile: "+639170000003", proved: "email", note: "Sample note.", created_at: "2026-12-28T10:00:00+08:00", state: "pending", match: { id: "r_one", name: "Casey Sample", batch: 7, same: ["email", "batch"] } };
  const roster = { id: "r_one", first_name: "Casey", last_name: "Sample", batch: 7, email: "casey@example.test", mobile: "", linked: false };
  const campaign = { id: "s_one", text: "Sample reminder", audience: "all", batches: [], mode: "test", state: "recorded", counts: { test_not_sent: 2 }, author_name: "Ada Sample", created_at: "2026-12-28T11:00:00+08:00" };
  const page = (items) => ({ items: empty ? [] : items, page: 1, pages: 1, total: empty ? 0 : items.length });
  const fail = (status, code, message, fields) => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
  const ok = (body) => ({ status: 200, body });

  let password = MOCK_PASSWORD;
  /* The platform's validators, in small: enough to draw each refusal. */
  const weak = (value) => (String(value).length < 8 ? "This password is too short. It must contain at least 8 characters." : String(value).length > 128 ? "This password is too long." : /^\d+$/.test(value) ? "This password is entirely numeric." : value === "password" || value === "password123" ? "This password is too common." : "");
  const refused = (field, reason) => fail(400, "invalid_request", "Check the form.", { [field]: [reason] });
  /* Unknown body fields are refused, as the platform refuses them. */
  const extra = (body, allowed) => Object.keys(body).find((key) => !["host", "visitor_ip", ...allowed].includes(key));
  const sentCode = () => ok({ step: "code", message: "If that email is registered, we sent it a code.", resend_after_seconds: 30 });

  /** One call: the route after /storefront/v1/fraternity/ without the last slash, and the fields sent. */
  return function handle(route, body) {
    if (route === "site") return ok({ display_name: "Broadsword Clan", privacy_contact: "" });
    const shape = {
      signin: ["email", "password"], "password/forgot": ["binding", "email"], "password/resend": ["binding"], "password/reset": ["binding", "code", "password"],
      "claim/start": ["binding", "first_name", "last_name", "batch", "email", "mobile", "note", "password"], "me/password": ["token", "current_password", "new_password"],
    }[route];
    if (shape && extra(body, shape)) return refused(extra(body, shape), "Unknown field.");
    if (route === "signin") {
      const email = String(body.email).toLowerCase();
      if (email.includes("limited")) return fail(429, "rate_limited", "Too many tries. Please wait a few minutes and try again.");
      if (body.password !== password) return fail(400, "wrong_credentials", "That email and password do not match.");
      if (email.includes("suspended")) return fail(403, "account_suspended", "This membership is suspended.");
      const who = email.includes("admin") ? "admin" : "member";
      return ok({ token: TOKENS[who], me: me[who] });
    }
    if (route === "password/forgot") {
      return sentCode();
    }
    if (route === "password/resend") return sentCode();
    if (route === "password/reset") {
      if (weak(body.password)) return refused("password", weak(body.password));
      if (body.code !== "123456") return fail(400, "wrong_code", "That code is not right.", { code: ["That code is not right."] });
      password = body.password;
      return ok({ reset: true });
    }
    if (route === "claim/start" || route === "claim/resend") {
      if (route === "claim/start") {
        if (!(body.batch >= 1 && body.batch <= 35)) return refused("batch", "Choose a batch from 1 to 35.");
        if (weak(body.password)) return refused("password", weak(body.password));
      }
      return ok({ step: "code", channel: "email", masked: "s***@example.test", resend_after_seconds: 30 });
    }
    if (route === "claim/finish") return body.code === "123456" ? ok({ received: true }) : fail(400, "wrong_code", "That code is not right.");

    const who = body.token === TOKENS.admin ? "admin" : body.token === TOKENS.member ? "member" : "";
    if (!who) return fail(401, "signed_out", "Please sign in again.");
    const mine = me[who];
    if (route.startsWith("admin/") && who !== "admin") return fail(404, "not_found", "Not found.");

    if (route === "me") return ok({ me: mine });
    if (route === "me/password") {
      if (body.current_password !== password) return fail(400, "wrong_password", "That is not your current password.", { current_password: ["That is not your current password."] });
      if (weak(body.new_password)) return refused("new_password", weak(body.new_password));
      password = body.new_password;
      return ok({ ended: 1 });
    }
    if (route === "me/update" || route === "me/preferences") {
      for (const [key, value] of Object.entries(body)) if (key in mine && key !== "token") mine[key] = value;
      mine.full_name = `${mine.first_name} ${mine.last_name}`;
      return ok({ me: mine });
    }
    if (route === "me/batch") { mine.pending_batch = body.batch; return ok({ me: mine }); }
    if (route === "me/batch/cancel") { mine.pending_batch = null; return ok({ me: mine }); }
    if (route === "me/photo" || route === "me/photo/delete") { mine.has_photo = route === "me/photo"; return ok({ me: mine }); }
    if (route.startsWith("me/contact/")) {
      const gate = (step) => ok({ kind: body.kind, step, channel: "email", masked_destination: "a***@example.test", resend_after_seconds: step === "new_value" ? 0 : 30, no_code_needed: false, sent: step !== "new_value" });
      if (route.endsWith("gate-send")) return gate("gate_code");
      if (route.endsWith("gate-verify")) return body.code === "123456" ? gate("new_value") : fail(400, "wrong_code", "That code is not right.");
      if (route.endsWith("new-send")) return gate("new_code");
      return body.code === "123456" ? ok({ kind: body.kind, changed: true, masked_value: "n***", verified: true, other_sessions_signed_out: 0, me: mine }) : fail(400, "wrong_code", "That code is not right.");
    }
    if (route === "signout") return ok({ ok: true });
    if (route === "signout-others") return ok({ ended: 1 });
    if (route === "dashboard") return ok({ me: mine, batches: 35, announcements: announcements.slice(0, 3), next_event: events[0] ?? null, members: cards.slice(0, 3) });
    if (route === "members") {
      const found = cards.filter((c) => (!body.q || c.full_name.toLowerCase().includes(String(body.q).toLowerCase())) && (!body.batch || c.batch === body.batch));
      return ok({ items: found, page: 1, pages: 1, total: found.length });
    }
    if (route === "members/photo" || route === "heritage/file") return { status: 200, bytes: PNG, type: "image/png" };
    if (route === "announcements") return ok(page(announcements));
    if (route === "events") return ok(body.when === "past" ? page([]) : page(events));
    if (route === "events/rsvp") { event.my_answer = body.answer; return ok({ event }); }
    if (route === "heritage") return ok({ items: heritage.filter((h) => h.state === "published") });

    if (route === "admin/summary") return ok({ pending_claims: empty ? 0 : 1, pending_batches: empty ? 0 : 1, active: empty ? 1 : 3, suspended: 0, roster: empty ? 0 : 1 });
    if (route === "admin/members") return ok(page([me.member, me.admin]));
    if (/^admin\/members\/(update|role|suspend|restore)$/.test(route)) return ok({ member: me.member });
    if (route === "admin/members/export" || route === "admin/events/export") return { status: 200, bytes: Buffer.from("name,batch\nAlex Sample,21\n"), type: "text/csv" };
    if (route === "admin/roster") return ok(page([roster]));
    if (route === "admin/roster/save") return ok({ entry: roster });
    if (route === "admin/roster/remove") return ok({ ok: true });
    if (route === "admin/roster/import/preview") return ok({ digest: "mock-digest", new: 1, duplicate: 1, refused: 1, lines: [{ line: 2, result: "new", reason: "", name: "Drew Sample", batch: 3 }, { line: 3, result: "duplicate", reason: "Already on the roster.", name: "Casey Sample", batch: 7 }, { line: 4, result: "refused", reason: "Batch must be 1 to 35.", name: "Elle Sample", batch: "36" }] });
    if (route === "admin/roster/import/confirm") return ok({ added: 1 });
    if (route === "admin/claims") return ok(page(body.state ? [] : [claim]));
    if (route === "admin/claims/approve") return ok({ member: me.member });
    if (route === "admin/claims/reject") return ok({ claim });
    if (route === "admin/batches") return ok(page([{ id: "b_one", member: "Alex Sample", from: 21, to: 22, created_at: "2026-12-28T12:00:00+08:00" }]));
    if (route === "admin/batches/decide") return ok({ ok: true });
    if (route === "admin/audit") return ok(page([{ at: "2026-12-28T12:00:00+08:00", actor: "Ada Sample", action: "claim.approve", target: "Alex Sample" }]));
    if (route === "admin/announcements") return ok(page(announcements));
    if (route === "admin/announcements/save" || route === "admin/announcements/state") return ok({ announcement: announcements[0] ?? { id: "a_new" } });
    if (route === "admin/events") return ok(page(events));
    if (route === "admin/events/save" || route === "admin/events/state") return ok({ event });
    if (route === "admin/events/rsvps") return ok(page([{ member_id: "p_alex", name: "Alex Sample", batch: 21, answer: "going", at: "2026-12-28T12:00:00+08:00" }]));
    if (route === "admin/heritage") return ok({ items: heritage });
    if (route === "admin/heritage/save") {
      let item = heritage.find((h) => h.id === body.id);
      if (!item) heritage.push((item = { id: `h_${heritage.length + 1}`, kind: body.kind, title: "", body: "", position: heritage.length + 1, state: "draft", has_file: false, content_type: "", size: 0 }));
      item.title = body.title; item.body = body.body; if (body.file) item.has_file = true;
      return ok({ item });
    }
    if (route === "admin/heritage/state" || route === "admin/heritage/move") {
      const item = heritage.find((h) => h.id === body.id);
      if (!item) return fail(404, "not_found", "Not found.");
      if (body.state) item.state = body.state;
      return ok({ item });
    }
    if (route === "admin/sms/status") return ok({ mode: "test", can_live: false, reason: "Live sending is not switched on." });
    if (route === "admin/sms/preview") {
      if (/https?:|www\./i.test(body.text)) return fail(400, "invalid_request", "A message cannot hold a link.", { text: ["A message cannot hold a link."] });
      return ok({ will_send: empty ? 0 : 2, left_out: { suspended: 0, not_opted_in: 1, no_confirmed_mobile: 0, not_philippine: 0, opted_out: 0, duplicate: 0 }, text: body.text, length: String(body.text).length });
    }
    if (route === "admin/sms/send") return body.expected_count === 2 ? ok({ campaign }) : fail(409, "count_changed", "The number of recipients changed. Check it and confirm again.");
    if (route === "admin/sms/campaigns") return ok(page([campaign]));
    if (route === "admin/sms/campaigns/open") return ok({ campaign, recipients: page([{ name: "Alex Sample", number: "+63917•••0001", state: "test_not_sent", reason: "" }]) });
    return fail(404, "not_found", "Not found.");
  };
}

async function fieldsOf(req, raw) {
  const type = req.headers["content-type"] ?? "";
  if (type.startsWith("application/json")) return JSON.parse(raw.toString() || "{}");
  const form = await new Response(raw, { headers: { "Content-Type": type } }).formData();
  return Object.fromEntries(form);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const secret = process.env.MOCK_SECRET || "";
  if (secret.length < 32) {
    console.error("Set MOCK_SECRET to at least 32 characters (use the same value as STOREFRONT_SERVER_SECRET).");
    process.exit(1);
  }
  const handle = createStub({ empty: process.env.EMPTY === "1" });
  const prefix = "/storefront/v1/fraternity/";
  http.createServer(async (req, res) => {
    const json = (status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
    const path = new URL(req.url, "http://x").pathname;
    if (req.headers.authorization !== `Bearer ${secret}`) return json(401, {});
    /* The store's own site lookup (the proxy asks it for www hosts): no store is served here. */
    if (req.method !== "POST" || !path.startsWith(prefix)) return json(404, { error: { code: "not_found", message: "Not found." } });
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const answer = handle(path.slice(prefix.length).replace(/\/$/, ""), await fieldsOf(req, Buffer.concat(chunks)));
    if (answer.bytes) { res.writeHead(answer.status, { "Content-Type": answer.type }); return res.end(answer.bytes); }
    json(answer.status, answer.body);
  }).listen(Number(process.env.PORT || 3752), "127.0.0.1", () => console.log(`fraternity mock on 127.0.0.1:${process.env.PORT || 3752}`));
}
