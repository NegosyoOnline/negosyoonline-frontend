import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  accountAddressPost, accountPage, altEmailPost, avatarGet, avatarPost, birthDateOf, changeGet, changePost, legalPost, profilePost, verifyEmailGet, verifyEmailPost,
} from "../src/lib/account-flow.ts";
import { parseAccount } from "../src/lib/pack-api.ts";
import { accountContent, birthLabel, initialsOf, monthYear, nextSetup } from "../src/views/sante/pack-account.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown>; multipart: boolean; headers: Headers }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\?.*$/, "").replace(/\/$/, "");
    const multipart = init.body instanceof FormData;
    calls.push({ path: route, multipart, headers: new Headers(init.headers), body: multipart ? Object.fromEntries((init.body as FormData).entries()) : init.body ? JSON.parse(String(init.body)) : {} });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
const dashOf = (f: ReturnType<typeof fake>): Dash => ({
  site: SITE, now: new Date("2026-11-12T00:00:00Z"),
  call: { request: new Request("http://www.santetest.com/dashboard/account/"), host: "demo.negosyotest.com", visitor_ip: "", member_token: "M".repeat(43), binding: "", env },
  calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
});
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code: string, message: string, fields?: Record<string, string[]>): Reply => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: false, mobile_verified: true } });
const NOT_LOCKED = ok({ pack: null, registration: null });
const ACCOUNT = { member_name: "Juan", mobile_masked: "+63 917 *** 4567", mobile_state: "verified", email_masked: "j***@example.test", email_state: "unverified", default_channel: "sms", hold_banner: "" };

const many = <T,>(r: T, n = 40): T[] => Array.from({ length: n }, () => r);
const FULL = {
  full_name: "Juan Dela Cruz", gender: "male", birth_date: "1986-06-22", mobile_masked: "+63 917 *** 4567", mobile_state: "verified",
  email_masked: "j***@example.test", email_state: "verified", default_channel: "sms", hold_banner: "", alt_email_masked: "", alt_email_verified: false,
  has_avatar: false, membership_type: "distributor", member_since: "2026-07-03T02:00:00Z", sante_member_id: "SB-12345",
  setup: { mobile: true, email: true, agreements: true, percent: 100 },
  legal: {
    terms: { accepted: true, version: "2", accepted_at: "2026-11-01T00:00:00Z", current_version: "2" },
    privacy: { accepted: true, version: "2", accepted_at: "2026-11-01T00:00:00Z", current_version: "2" },
    membership_agreement: { accepted: true, version: "v2" }, // a LABEL, never an id
  },
  address: { home_address: { line: "B22 L12 Residencia del Rio", barangay: "Catalunan Pequeno", city: "Davao City", province: "Davao del Sur", zip: "8000", landmark: "Near the gym" }, home_address_locked: false },
};
const HOME = FULL.address.home_address;
const LOCKED = { home_address: HOME, home_address_locked: true };
const PACK_AGREEMENT = ok({ price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1", effective_date: "2026-11-01" }, payment_accounts: [] });

test("the Account Settings page: header card, the four cards, the Membership Agreement viewer, and no inline script", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], pack: [PACK_AGREEMENT], "member/account": [ok({ ...FULL, hold_banner: "Your registration is on hold." })] });
  const r = await accountPage(dashOf(f));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const b = await r.text();
  assert.match(b, /<div class="note warn" role="status"><b>Your registration is on hold\.<\/b><\/div>/);
  assert.match(b, /<h1>Account Settings<\/h1>/);
  assert.match(b, /<h2 class="ac-name">Juan Dela Cruz<\/h2>/);
  assert.match(b, /Sant&eacute; ID: <b>SB-12345<\/b>/);
  assert.match(b, /<span class="ac-type distributor">Distributor<\/span>/);
  assert.match(b, /Member since July 2026/);
  assert.match(b, /<b>100%<\/b> complete/);
  assert.match(b, /<h3>You&rsquo;re all set<\/h3>/);
  assert.match(b, /<span aria-hidden="true">JD<\/span>/); // no photo: initials, as the member bar shows them
  assert.equal((b.match(/class="ac-ico"/g) ?? []).length, 4); // an icon left of each card title
  assert.match(b, /<h2 class="ac-sect"><span class="ac-sect-ico"><svg/);
  assert.equal((b.match(/class="ac-lg-ico"/g) ?? []).length, 3); // a document icon on each Legal row
  for (const t of ["Profile Details", "Address", "Contact &amp; Security", "Legal &amp; Agreements", "Review agreements"]) assert.ok(b.includes(t), t);
  assert.match(b, /<dd>Male<\/dd>/);
  assert.match(b, /<dd>June 22, 1986<\/dd>/);
  assert.match(b, /<dd>B22 L12 Residencia del Rio<\/dd>/);
  assert.match(b, /One-time code to your mobile or email/);
  assert.match(b, /href="\/dashboard\/account\/change-mobile\/">Change<\/a>/);
  assert.match(b, /href="\/dashboard\/account\/change-email\/">Change<\/a>/);
  assert.doesNotMatch(b, /Verify<\/a>/); // the email is verified
  assert.match(b, /<b>Membership Agreement<\/b><small>Version v2<\/small><a class="lnk" href="\/funnel\/membership-pack\/membership-terms\.pdf\?v=7"[^>]*data-terms-popup>View<\/a><\/div>\s*<span class="badge ok">Accepted<\/span>/);
  assert.match(b, /id="pp-terms-pages" data-file="\/funnel\/membership-pack\/membership-terms\.pdf\?v=7"/);
  assert.match(b, /<select id="ac-gender" name="gender" data-pk-select/); // the house dropdown, never a bare native select
  assert.match(b, /data-pk-select data-placeholder="Month"/);
  assert.doesNotMatch(b, /<select(?![^>]*data-pk-select)/);
  assert.match(b, /src="\/assets\/sante\/js\/pack-account\.js\?v=[0-9a-f]{8}"/);
  assert.match(b, /href="\/assets\/sante\/css\/pack-account\.css\?v=[0-9a-f]{8}"/);
  assert.doesNotMatch(b, /<script>/);
  for (const nope of ["Tax Details", "Payout Channels", "KYC", "FB ACCOUNT", "Password"]) assert.ok(!b.includes(nope), nope);
});

test("pending states: setup percent, Continue setup leads to the first open item, Verify email, Pending agreements, no photo remove", async () => {
  const pending = { ...FULL, email_state: "unverified", membership_type: "member", sante_member_id: "", member_since: "",
    setup: { mobile: true, email: false, agreements: false, percent: 33 },
    legal: { ...FULL.legal, terms: { accepted: false, version: "", accepted_at: "", current_version: "3" }, privacy: { accepted: false, version: "", accepted_at: "", current_version: "3" } } };
  const f = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], "member/account": [ok(pending)] });
  const b = await (await accountPage(dashOf(f))).text();
  assert.match(b, /<b>33%<\/b> complete/);
  assert.match(b, /<h3>Continue setup<\/h3><p>Verify your email\.<\/p><a class="btn sm inline" href="\/dashboard\/account\/verify-email\/">Continue<\/a>/);
  assert.match(b, /href="\/dashboard\/account\/verify-email\/">Verify<\/a>/);
  assert.match(b, /<span class="ac-type member">Member<\/span>/);
  assert.doesNotMatch(b, /Sant&eacute; ID/);
  assert.doesNotMatch(b, /Member since/);
  assert.equal((b.match(/<span class="badge pend">Pending<\/span>/g) ?? []).length, 2);
  assert.match(b, /name="document" value="terms"><input type="hidden" name="version" value="3"><button class="btn sm"/);
  assert.doesNotMatch(b, /Remove photo/);
});

test("a bare backend answer (no settings fields) renders safely: nothing is read as done, no address, no alt email", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], "member/account": [ok(ACCOUNT)] });
  const b = await (await accountPage(dashOf(f))).text();
  assert.match(b, /<h2 class="ac-name">Juan<\/h2>/);
  assert.match(b, /<b>0%<\/b> complete/); // the backend's setup is the only source
  assert.match(b, /No address saved yet\./);
  assert.match(b, /Not added/);
});

test("gap 3 the parser reads the backend answer exactly: full_name, alt_email_masked, address {home_address, home_address_locked}, setup, legal", () => {
  const a = parseAccount({ ...FULL, alt_email_masked: "m***@alt.test", alt_email_verified: true, gender: "robot", birth_date: "June 22", address: LOCKED })!;
  assert.equal(a.member_name, "Juan Dela Cruz"); // full_name wins over member_name
  assert.equal(parseAccount({ ...ACCOUNT, full_name: "" })!.member_name, "Juan");
  assert.equal(a.alt_email_masked, "m***@alt.test");
  assert.equal(a.alt_email_verified, true);
  assert.equal(a.gender, "");
  assert.equal(a.birth_date, "");
  assert.equal(a.address?.zip, "8000");
  assert.equal(a.address_locked, true);
  assert.equal(a.terms.current_version, "2");
  assert.deepEqual(a.membership_agreement, { accepted: true, version: "v2" });
  assert.equal(parseAccount({ ...FULL, setup: { mobile: true, email: false, agreements: false, percent: 250 } })!.setup.percent, 100);
  assert.equal(parseAccount({ ...FULL, address: { home_address: {}, home_address_locked: false } })!.address, null); // none saved: {}
  assert.equal(parseAccount({ ...FULL, address: HOME })!.address, null); // the old flat guess is not read
  assert.equal(parseAccount({ ...FULL, birth_date: null, sante_member_id: null, legal: { ...FULL.legal, terms: { accepted: false, version: "", accepted_at: null, current_version: "1" } } })!.sante_member_id, "");
  assert.equal(parseAccount(null), null);
  assert.equal(parseAccount({})!.setup.percent, 0);
});

test("the helpers: dates in words, initials, the next open setup item", () => {
  assert.equal(birthLabel("1986-06-22"), "June 22, 1986");
  assert.equal(birthLabel("1986-13-01"), "");
  assert.equal(monthYear("2026-12-31T20:00:00Z"), "January 2027"); // Manila is UTC+8
  assert.equal(monthYear("nope"), "");
  assert.equal(initialsOf("ed vincent geronilla"), "EV"); // the member bar's rule: the first two words
  assert.equal(initialsOf("Pia Test Member"), "PT");
  assert.equal(initialsOf("  "), "?");
  const a = parseAccount(FULL)!;
  assert.equal(nextSetup(a), null);
  assert.equal(nextSetup({ ...a, setup: { ...a.setup, mobile: false } })!.href, "/dashboard/account/change-mobile/");
  assert.equal(nextSetup({ ...a, setup: { ...a.setup, agreements: false } })!.open, "agreements");
  assert.equal(birthDateOf("", "", ""), "");
  assert.equal(birthDateOf("6", "22", "1986"), "1986-06-22");
  assert.equal(birthDateOf("2", "30", "1990"), null);
  assert.equal(birthDateOf("6", "", "1986"), null);
  assert.equal(birthDateOf("6", "22", "2999"), null);
});

test("a saved redirect shows its notice once; a locked address has no Edit; an avatar shows the photo and Remove", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], "member/account": [ok({ ...FULL, has_avatar: true, address: LOCKED })] });
  const d = dashOf(f);
  d.call = { ...d.call, request: new Request("http://www.santetest.com/dashboard/account/?saved=profile") };
  const b = await (await accountPage(d)).text();
  assert.match(b, /<div class="note info" role="status">Your profile was saved\.<\/div>/);
  assert.match(b, /<img src="\/dashboard\/account\/avatar\/\?v=[^"]+"/);
  assert.match(b, /Remove photo/);
  assert.match(b, /Your address cannot be changed right now\./);
  assert.doesNotMatch(b, /data-ac-open="address"/);
  const g = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], "member/account": [ok(FULL)] });
  const e = dashOf(g);
  e.call = { ...e.call, request: new Request("http://www.santetest.com/dashboard/account/?saved=<script>") };
  assert.doesNotMatch(await (await accountPage(e)).text(), /note info/);
});

test("profile post: checked here first, then the API; success redirects, a refusal reopens the modal with what was typed", async () => {
  const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)),
    "member/account/profile": [ok({ ok: true }), err(422, "invalid", "Check your name.", { full_name: ["Check your name."] })] });
  const d = dashOf(f);
  const bad = await profilePost(d, { full_name: " ", gender: "x", dob_month: "2", dob_day: "30", dob_year: "1990" });
  assert.equal(bad.status, 400);
  const html1 = await bad.text();
  assert.match(html1, /id="ac-dlg-profile"[^>]* open data-ac-auto/);
  assert.match(html1, /Enter your full name\./);
  assert.match(html1, /Choose a full, real date of birth\./);
  assert.ok(!f.calls.some((c) => c.path === "member/account/profile")); // nothing sent while invalid
  const good = await profilePost(d, { full_name: "  Juan   Dela Cruz ", gender: "male", dob_month: "6", dob_day: "22", dob_year: "1986" });
  assert.equal(good.status, 303);
  assert.equal(good.headers.get("location"), "/dashboard/account/?saved=profile");
  assert.deepEqual(f.calls.find((c) => c.path === "member/account/profile")!.body, {
    host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43), full_name: "Juan Dela Cruz", gender: "male", birth_date: "1986-06-22",
  });
  const refused = await profilePost(d, { full_name: "J", gender: "", dob_month: "", dob_day: "", dob_year: "" });
  assert.equal(refused.status, 400);
  assert.match(await refused.text(), /id="ac-name-msg" role="alert">Check your name\./);
  assert.equal(f.calls.filter((c) => c.path === "member/account/profile").at(-1)!.body.birth_date, null); // no date is null, not ""
});

test("address post: the checkout editor's save, then back with a notice; a refusal reopens the Address modal", async () => {
  const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": [ok(FULL)],
    "member/address": [ok({ home_address: HOME }), err(400, "invalid_address", "x", { barangay: ["Choose a barangay."] })] });
  const d = dashOf(f);
  const typed = { line: "1 Rizal St", landmark: "Plaza", province: "Metro Manila", city: "Quezon City", barangay: "Batasan", zip: "1126" };
  const r = await accountAddressPost(d, typed);
  assert.equal(r.headers.get("location"), "/dashboard/account/?saved=address");
  assert.equal(f.calls.find((c) => c.path === "member/address")!.body.line, "1 Rizal St");
  const bad = await accountAddressPost(d, typed);
  assert.equal(bad.status, 400);
  const b = await bad.text();
  assert.match(b, /id="ac-dlg-address"[^>]* open data-ac-auto/);
  assert.match(b, /Choose a barangay\./);
  assert.match(b, /value="1 Rizal St"/);
});

const ALT_OUT = (over = {}) => ({ alt_email_masked: "", alt_email_verified: false, pending_masked: "", ...over });

test("gap 4 alternative email: body key alt_email, pending_masked shown on the code step, verify and remove redirect", async () => {
  const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)),
    "member/account/alt-email/send": [ok(ALT_OUT({ pending_masked: "m***@alt.test" }))],
    "member/account/alt-email/verify": [err(400, "wrong_code", "That code did not work. Please try again.", { code: ["That code did not work. Please try again."] }), ok(ALT_OUT({ alt_email_masked: "m***@alt.test", alt_email_verified: true }))],
    "member/account/alt-email/remove": [ok(ALT_OUT())] });
  const d = dashOf(f);
  const bad = await altEmailPost(d, { action: "send", alt_email: "nope" });
  assert.equal(bad.status, 400);
  assert.match(await bad.text(), /Enter a valid email address\./);
  const sent = await altEmailPost(d, { action: "send", alt_email: " me@alt.test " });
  assert.equal(sent.status, 200);
  const b = await sent.text();
  assert.match(b, /sent to <strong>m\*\*\*@alt\.test<\/strong>/);
  assert.match(b, /data-pp-otp/);
  assert.match(b, /data-pp-count="60" disabled/);
  assert.match(b, /name="alt_email" value="me@alt\.test"/);
  const sentBody = f.calls.find((c) => c.path.endsWith("alt-email/send"))!.body;
  assert.equal(sentBody.alt_email, "me@alt.test");
  assert.ok(!("email" in sentBody));
  assert.equal((await altEmailPost(d, { action: "verify", alt_email: "me@alt.test", code: "12" })).status, 400); // checked here
  const wrong = await altEmailPost(d, { action: "verify", alt_email: "me@alt.test", pending_masked: "m***@alt.test", code: "000000" });
  assert.equal(wrong.status, 400);
  const wb = await wrong.text();
  assert.match(wb, /That code did not work\. Please try again\./);
  assert.match(wb, /sent to <strong>m\*\*\*@alt\.test<\/strong>/); // still on the code step
  assert.equal((await altEmailPost(d, { action: "verify", alt_email: "me@alt.test", code: "123456" })).headers.get("location"), "/dashboard/account/?saved=alt");
  assert.equal((await altEmailPost(d, { action: "remove" })).headers.get("location"), "/dashboard/account/?saved=alt_removed");
  assert.equal((await altEmailPost(d, { action: "drop" })).status, 404);
});

test("gap 4 alternative email errors: same_contact, contact_in_use, wrong_code, code_expired, code_burned, rate_limited, mail_failed", async () => {
  const run = async (action: string, code: string, status: number, replies: Reply[]) => {
    const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)), [`member/account/alt-email/${action}`]: replies });
    const r = await altEmailPost(dashOf(f), action === "send" ? { action, alt_email: "x@alt.test" } : { action, alt_email: "x@alt.test", code: "123456" });
    return { r, b: await r.text(), status, code };
  };
  for (const code of ["same_contact", "contact_in_use"]) {
    const { r, b } = await run("send", code, 400, [err(code === "same_contact" ? 400 : 409, code, "backend words", { alt_email: ["backend words"] })]);
    assert.equal(r.status, 400);
    assert.match(b, new RegExp(`id="ac-alt-email-msg" role="alert">${code === "same_contact" ? "That is already one of your emails" : "That email is already used by another member"}`));
    assert.match(b, /name="action" value="send"/); // back on the address step
  }
  for (const code of ["wrong_code", "code_expired", "code_burned"]) {
    const { r, b } = await run("verify", code, 400, [err(400, code, "backend words", { code: ["backend words"] })]);
    assert.equal(r.status, 400);
    assert.match(b, /data-pp-otp/);
    assert.match(b, new RegExp(`role="alert">${{ wrong_code: "That code did not work", code_expired: "This code has expired", code_burned: "Too many wrong codes" }[code]}`));
  }
  const limited = await run("send", "rate_limited", 429, [err(429, "rate_limited", "Too many attempts. Please wait and try again.")]);
  assert.equal(limited.r.status, 429);
  assert.match(limited.b, /<div class="note bad" role="alert">Too many attempts\. Please wait a few minutes/);
  const mail = await run("send", "mail_failed", 503, [err(503, "mail_failed", "mail down")]);
  assert.match(mail.b, /<div class="note bad" role="alert">We could not send the email\./);
});

test("gap 6 legal accept: sends the backend's current_version; success redirects; version_mismatch reopens the modal with the refreshed version", async () => {
  const stale = { ...FULL, legal: { ...FULL.legal, terms: { accepted: false, version: "", accepted_at: null, current_version: "2" } }, setup: { ...FULL.setup, agreements: false, percent: 67 } };
  const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": [ok(stale)],
    "member/account/legal/accept": [ok({ legal: FULL.legal, setup: FULL.setup }), err(400, "version_mismatch", "This version is out of date.", { version: ["This version is out of date."] })] });
  const d = dashOf(f);
  assert.equal((await legalPost(d, { document: "other", version: "1" })).status, 404);
  assert.equal((await legalPost(d, { document: "terms", version: "" })).status, 404);
  const r = await legalPost(d, { document: "privacy", version: "1" });
  assert.equal(r.headers.get("location"), "/dashboard/account/?saved=legal");
  assert.deepEqual(f.calls.find((c) => c.path === "member/account/legal/accept")!.body, { host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43), document: "privacy", version: "1" });
  const old = await legalPost(d, { document: "terms", version: "1" });
  assert.equal(old.status, 409);
  const b = await old.text();
  assert.match(b, /id="ac-dlg-agreements"[^>]* open data-ac-auto/);
  assert.match(b, /This agreement was updated\. Read it again, then accept\./);
  assert.match(b, /name="document" value="terms"><input type="hidden" name="version" value="2"><button class="btn sm"/); // the version now current
});

const jpeg = (size = 10, type = "image/jpeg") => new File([new Uint8Array(size)], "photo.jpg", { type });
const photoForm = (file?: File | string) => { const x = new FormData(); x.set("action", "save"); if (file !== undefined) x.set("image", file); return x; };

test("gap 1 photo post: multipart with host, token, visitor_ip and the file field image; checked here first; delete is its own call; a dead session signs out", async () => {
  const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)),
    "member/account/avatar": [ok({ has_avatar: true })], "member/account/avatar/delete": [ok({ has_avatar: false })] });
  const d = dashOf(f);
  assert.equal((await avatarPost(d, photoForm())).status, 400); // no file
  assert.equal((await avatarPost(d, photoForm("data:image/jpeg;base64,/9j/4AAQ"))).status, 400); // text is not a file: the old data URL is refused
  const svg = await avatarPost(d, photoForm(jpeg(10, "image/svg+xml")));
  assert.equal(svg.status, 400);
  assert.match(await svg.text(), /<div class="note bad" role="alert">Choose a JPEG, PNG or WebP photo\./);
  assert.equal((await avatarPost(d, photoForm(jpeg(5 * 1024 * 1024 + 1)))).status, 400);
  assert.ok(!f.calls.some((c) => c.path === "member/account/avatar")); // nothing sent while invalid
  const ok1 = await avatarPost(d, photoForm(jpeg(2048)));
  assert.equal(ok1.headers.get("location"), "/dashboard/account/?saved=photo");
  const sent = f.calls.find((c) => c.path === "member/account/avatar")!;
  assert.equal(sent.multipart, true);
  assert.equal(sent.headers.get("content-type"), null); // fetch sets the multipart boundary itself
  assert.deepEqual(Object.keys(sent.body).sort(), ["host", "image", "token", "visitor_ip"]);
  assert.equal(sent.body.host, "demo.negosyotest.com");
  assert.equal(sent.body.token, "M".repeat(43));
  assert.ok(sent.body.image instanceof File);
  assert.equal((sent.body.image as File).size, 2048);
  assert.ok(!("data_url" in sent.body));
  const del = new FormData(); del.set("action", "delete");
  assert.equal((await avatarPost(d, del)).headers.get("location"), "/dashboard/account/?saved=photo_removed");
  const dead = await avatarPost(dashOf(fake({ "member/me": [err(401, "unauthorized", "x")] })), photoForm(jpeg()));
  assert.equal(dead.headers.get("location"), "/");
});

test("gap 1 photo errors: invalid_image, invalid_image_type, image_too_large, store_unavailable, rate_limited each say something a member can act on", async () => {
  const cases: [string, number, number, RegExp][] = [
    ["invalid_image", 400, 400, /We could not read that photo\./],
    ["invalid_image_type", 400, 400, /Choose a JPEG, PNG or WebP photo\./],
    ["image_too_large", 400, 400, /over 5 MB/],
    ["store_unavailable", 503, 503, /could not save your photo right now/],
    ["rate_limited", 429, 429, /changed your photo too many times/],
  ];
  for (const [code, apiStatus, status, words] of cases) {
    const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)), "member/account/avatar": [err(apiStatus, code, "backend words", { image: ["backend words"] })] });
    const r = await avatarPost(dashOf(f), photoForm(jpeg()));
    assert.equal(r.status, status, code);
    const b = await r.text();
    assert.match(b, words, code);
    assert.ok(!b.includes("backend words"), code);
  }
});

test("gap 2 the photo is streamed from POST account/avatar/read/ to its owner only, as an image, private no-store, never a blob URL; anything else is the neutral 404", async () => {
  const jpg = new Uint8Array([255, 216, 255, 224]);
  const seen: { url: string; method: string; body: unknown }[] = [];
  const mk = (status: number, type: string) => (url: string, init: RequestInit) => {
    seen.push({ url, method: String(init.method), body: init.body });
    return Promise.resolve(new Response(status === 200 ? jpg : "x", { status, headers: { "content-type": type } }));
  };
  const dash = (fetchImpl: (u: string, i: RequestInit) => Promise<Response>, token = "M".repeat(43)): Dash => ({
    ...dashOf(fake({})), call: { ...dashOf(fake({})).call, member_token: token }, calls: { env, fetchImpl, log: () => {} },
  });
  const r = await avatarGet(dash(mk(200, "image/jpeg")));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/jpeg");
  assert.equal(r.headers.get("cache-control"), "private, no-store");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.ok(r.body instanceof ReadableStream);
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), jpg);
  assert.equal(seen[0]!.url, "http://api.test/storefront/v1/member/account/avatar/read/");
  assert.equal(seen[0]!.method, "POST");
  assert.deepEqual(JSON.parse(String(seen[0]!.body)), { host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43) });
  assert.equal(r.headers.get("location"), null); // no redirect to a storage URL
  assert.equal((await avatarGet(dash(mk(200, "text/html")))).status, 404); // not an image: never passed on
  assert.equal((await avatarGet(dash(mk(404, "application/json")))).status, 404);
  assert.equal((await avatarGet(dash(mk(200, "image/jpeg"), ""))).status, 404); // no session
});

test("accountContent alone: Edit buttons open dialogs and every dialog is a form posting to its own route", () => {
  const html = accountContent(parseAccount({ ...FULL, legal: { ...FULL.legal, terms: { accepted: false, current_version: "3" } } })!, { termsVersion: 7 }).value;
  assert.match(html, /name="version" value="3"/);
  for (const route of ["/dashboard/account/profile/", "/dashboard/account/address/", "/dashboard/account/alt-email/", "/dashboard/account/legal/", "/dashboard/account/avatar/"]) assert.ok(html.includes(`action="${route}"`), route);
  assert.equal((html.match(/data-ac-open="profile"/g) ?? []).length, 1);
  assert.match(html, /<input type="file" id="ac-file" accept="image\/jpeg,image\/png,image\/webp" hidden>/);
  assert.match(html, /id="ac-photo-form" enctype="multipart\/form-data"[^>]*>\s*<input type="hidden" name="action" value="save"><input type="file" name="image"/); // the file field the backend reads
  assert.doesNotMatch(html, /data_url/);
  assert.doesNotMatch(html, / open data-ac-auto/); // nothing opens by itself
});

test("no session goes to the store home; a dead one clears the cookie; a locked order goes to My Purchases", async () => {
  const none = dashOf(fake({}));
  none.call.member_token = "";
  assert.equal((await accountPage(none)).headers.get("location"), "/");
  const dead = await accountPage(dashOf(fake({ "member/me": [err(401, "unauthorized", "x")] })));
  assert.equal(dead.headers.get("location"), "/");
  assert.match(dead.headers.getSetCookie().join("\n"), /no_member=;/);
  const lock = ok({ pack: { order_number: "SP-1", payment_status: "rejected", payment_label: "Rejected", method_label: "Bank transfer", price_centavos: 100, tone: "bad", benefits_off: true, lock: { reason_label: "x", other_text: "", resubmitted: false, accounts: [] }, proofs: [] }, registration: null });
  const locked = await accountPage(dashOf(fake({ "member/me": [ME], "member/pack": [lock] })));
  assert.equal(locked.headers.get("location"), "/dashboard/purchases/");
});

test("verify email: send step, code step with its error under the field, done with the backend's message", async () => {
  const f = fake({
    "member/me": many(ME), "member/pack": many(NOT_LOCKED),
    "member/account/verify-email": [ok({ step: "send", email_masked: "j***@example.test", message: "" }), ok({ step: "code", email_masked: "j***@example.test", message: "" })],
    "member/account/verify-email/send": [ok({ step: "code", email_masked: "j***@example.test", message: "" })],
    "member/account/verify-email/verify": [err(422, "invalid_code", "That code is not right.", { code: ["That code is not right."] })],
  });
  const d = dashOf(f);
  let b = await (await verifyEmailGet(d)).text();
  assert.match(b, /<h1>Verify your email<\/h1>[\s\S]*We will send a code to j\*\*\*@example\.test\./);
  b = await (await verifyEmailPost(d, { action: "send" })).text();
  assert.match(b, /<h1>Enter your code<\/h1>/);
  assert.match(b, /Send a new code/);
  const bad = await verifyEmailPost(d, { action: "verify", code: " 000000 " });
  assert.equal(bad.status, 400);
  const html = await bad.text();
  assert.match(html, /<p class="err" id="code-msg" role="alert">That code is not right\.<\/p>/);
  assert.doesNotMatch(html, /note bad/); // a field message goes under its field, not in an alert
  assert.deepEqual(f.calls.find((c) => c.path.endsWith("/verify"))!.body, { host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43), code: "000000" });
  const g = fake({
    "member/me": [ME], "member/pack": [NOT_LOCKED],
    "member/account/verify-email/verify": [ok({ step: "done", email_masked: "j***@example.test", message: "Your email is verified." })],
  });
  const done = await (await verifyEmailPost(dashOf(g), { action: "verify", code: "123456" })).text();
  assert.match(done, /<b>Your email is verified\.<\/b> Sign-in codes now go to your email\./);
});

test("an unknown action is the neutral 404 and asks the backend nothing", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED] });
  assert.equal((await verifyEmailPost(dashOf(f), { action: "drop" })).status, 404);
  const g = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED] });
  assert.equal((await changePost(dashOf(g), "mobile", { action: "drop" })).status, 404);
});

test("change mobile: step 1 to 3 pages follow the backend step", async () => {
  const S = (step: string, over = {}) => ok({ field: "mobile", current_masked: "+63 917 *** 4567", proof_channel: "sms", proof_masked: "+63 917 *** 4567", step, ...over });
  const f = fake({
    "member/me": many(ME), "member/pack": many(NOT_LOCKED),
    "member/account/change/mobile": [S("current"), S("current_code"), S("replacement")],
  });
  const d = dashOf(f);
  let b = await (await changeGet(d, "mobile")).text();
  assert.match(b, /<p class="step">Step 1 of 3<\/p>[\s\S]*<h1>Confirm your current mobile<\/h1>[\s\S]*We will text a code to \+63 917 \*\*\* 4567\./);
  f.calls.length = 0;
  b = await (await changeGet(d, "mobile")).text();
  assert.match(b, /We sent a code to \+63 917 \*\*\* 4567\./);
  assert.match(b, /name="action" value="verify_current"/);
  b = await (await changeGet(d, "mobile")).text();
  assert.match(b, /<p class="step">Step 2 of 3<\/p>[\s\S]*Enter your new mobile/);
  assert.match(b, /type="tel" inputmode="numeric" placeholder="09XX XXX XXXX"/);
});

test("change email by SMS proof says it is to confirm it is you; an SMS pause is a warning with Try again", async () => {
  const S = ok({ field: "email", current_masked: "j***@example.test", proof_channel: "sms", proof_masked: "+63 917 *** 4567", step: "current" });
  const f = fake({
    "member/me": many(ME), "member/pack": many(NOT_LOCKED),
    "member/account/change/email": [S, S],
    "member/account/change/email/act": [err(503, "sms_paused", "Texts are paused right now.")],
  });
  const d = dashOf(f);
  assert.match(await (await changeGet(d, "email")).text(), /<h1>Confirm your mobile<\/h1>[\s\S]*to confirm it is you\./);
  const r = await changePost(d, "email", { action: "send_current" });
  const b = await r.text();
  assert.match(b, /<div class="note warn" role="alert"><b>Texts are paused right now\.<\/b><\/div>/);
  assert.match(b, />Try again<\/button>/);
});

test("the replacement confirmed ends every session: shown signed out, the cookie cleared, sign-in link", async () => {
  const f = fake({
    "member/me": [ME], "member/pack": [NOT_LOCKED],
    "member/account/change/mobile/act": [ok({ state: "done", changed: true })],
  });
  const r = await changePost(dashOf(f), "mobile", { action: "verify_replacement", code: "123456" });
  assert.equal(r.status, 200);
  assert.match(r.headers.getSetCookie().join("\n"), /no_member=;/);
  const b = await r.text();
  assert.match(b, /<h1>Your mobile number was changed<\/h1>/);
  assert.match(b, /signed out on all devices\. Sign in again with your new number\./);
  assert.match(b, /href="\/dashboard\/sign-in\/">Sign in again<\/a>/);
  assert.doesNotMatch(b, /pdn-out/); // no signed-in menu
  assert.deepEqual(f.calls.find((c) => c.path.endsWith("/act"))!.body.action, "verify_replacement");
});

test("change step 1 (confirm code): a wrong code is announced and focus goes to the code field, for email and mobile", async () => {
  for (const field of ["email", "mobile"] as const) {
    const S = ok({ field, current_masked: "x***", proof_channel: "sms", proof_masked: "+63 917 *** 4567", step: "current_code" });
    const f = fake({
      "member/me": [ME], "member/pack": [NOT_LOCKED], [`member/account/change/${field}`]: [S],
      [`member/account/change/${field}/act`]: [err(400, "wrong_code", "That code did not work. Please try again.", { code: ["That code did not work. Please try again."] })],
    });
    const b = await (await changePost(dashOf(f), field, { action: "verify_current", code: "000000" })).text();
    assert.match(b, /<p class="err" id="code-msg" role="alert">That code did not work\. Please try again\.<\/p>/);
    assert.match(b, /<input id="code"[^>]* autofocus aria-invalid="true" aria-describedby="code-msg">/);
  }
});

test("change step 1: an empty submit gets a visible, announced message, with no call to the API", async () => {
  for (const field of ["email", "mobile"] as const) {
    const S = ok({ field, current_masked: "x***", proof_channel: "sms", proof_masked: "+63 917 *** 4567", step: "current_code" });
    const f = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], [`member/account/change/${field}`]: [S] });
    const b = await (await changePost(dashOf(f), field, { action: "verify_current", code: "  " })).text();
    assert.match(b, /<p class="err" id="code-msg" role="alert">Enter the 6-digit code we sent you\.<\/p>/);
    assert.match(b, / autofocus aria-invalid="true"/);
    assert.match(b, /<form method="post" action="[^"]+" novalidate>\s*<input type="hidden" name="action" value="verify_current">/);
    assert.ok(!f.calls.some((c) => c.path.endsWith("/act")));
  }
});

test("change step 2 (new value): a refused value is announced and focus goes to the new-value field, for email and mobile", async () => {
  for (const field of ["email", "mobile"] as const) {
    const msg = field === "mobile" ? "Enter a valid Philippine mobile number." : "Enter a valid email address.";
    const S = ok({ field, current_masked: "x***", proof_channel: "sms", proof_masked: "+63 917 *** 4567", step: "replacement" });
    const f = fake({
      "member/me": [ME], "member/pack": [NOT_LOCKED], [`member/account/change/${field}`]: [S],
      [`member/account/change/${field}/act`]: [err(400, "invalid", msg, { new_value: [msg] })],
    });
    const b = await (await changePost(dashOf(f), field, { action: "send_replacement", new_value: "12345" })).text();
    assert.match(b, /<p class="err" id="new-msg" role="alert">Enter a valid [^<]+<\/p>/);
    assert.match(b, /<input id="new_value"[^>]* required autofocus aria-invalid="true" aria-describedby="new-msg">/);
    assert.equal((b.match(/role="alert"/g) ?? []).length, 1);
  }
});
