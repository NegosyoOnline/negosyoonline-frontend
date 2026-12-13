import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { accountAddressPost, accountPage, avatarGet, avatarPost, birthDateOf, contactPost, legalPost, profilePost, retiredStep, santeRefPost } from "../src/lib/account-flow.ts";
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
    membership_agreement: { accepted: true, version: "v2", accepted_at: "2026-11-01T00:00:00Z", current_version: "7", available: true }, // version is a LABEL, never an id; current_version is the active id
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
  assert.match(b, /<h1 class="sr-only">Account Settings<\/h1>/); // an accessible name only: nothing visible
  assert.ok(!b.includes("Manage your profile, contact details and agreements."));
  assert.ok(!b.includes("ac-sub"));
  assert.match(b, /<h2 class="ac-name">Juan Dela Cruz<\/h2>/);
  assert.match(b, /Sant&eacute; ID: <b>SB-12345<\/b>/);
  assert.match(b, /<span class="ac-type distributor">Distributor<\/span>/);
  assert.match(b, /Member since July 2026/);
  assert.match(b, /<b>100%<\/b> complete/);
  assert.match(b, /<h3>You&rsquo;re all set<\/h3>/);
  assert.match(b, /<span aria-hidden="true">JD<\/span>/); // no photo: initials, as the member bar shows them
  assert.equal((b.match(/class="ac-ico"/g) ?? []).length, 4); // an icon left of each card title
  assert.ok(!b.includes("ac-sect") && !/Personal account/i.test(b)); // the PERSONAL ACCOUNT label is gone
  assert.equal((b.match(/class="ac-lg-ico"/g) ?? []).length, 3); // a document icon on each Legal row
  for (const t of ["Profile Details", "Address", "Contact &amp; Security", "Legal &amp; Agreements"]) assert.ok(b.includes(t), t);
  assert.ok(!b.includes("Review agreements")); // no card-header button: each row has its own Accept
  assert.match(b, /<dd>Male<\/dd>/);
  assert.match(b, /<dd>June 22, 1986<\/dd>/);
  assert.match(b, /<dd>B22 L12 Residencia del Rio \(Near the gym\)<\/dd>/); // K4: landmark in parentheses after the line
  assert.doesNotMatch(b, /ZIP code/); // K4: the display shows no ZIP; Country is in its place
  assert.match(b, /<dt>Country<\/dt><dd>Philippines<\/dd>/);
  assert.doesNotMatch(b.slice(b.indexOf('id="ac-dlg-profile"'), b.indexOf('id="ac-dlg-address"')), /Cancel/); // K3
  assert.doesNotMatch(b.slice(b.indexOf('id="ac-dlg-address"'), b.indexOf('id="ac-dlg-contact-mobile"')), /Cancel/); // K5
  assert.match(b.slice(b.indexOf('id="ac-dlg-profile"'), b.indexOf('id="ac-dlg-address"')), /Date of birth[\s\S]*Profile picture/); // K2
  assert.match(b, /One-time code to your mobile or email/);
  assert.match(b, /<button type="button" class="ac-link" data-ac-contact="mobile" aria-haspopup="dialog">Change<\/button>/);
  assert.match(b, /<button type="button" class="ac-link" data-ac-contact="email" aria-haspopup="dialog">Change<\/button>/);
  assert.match(b, /<button type="button" class="ac-link" data-ac-contact="alt_email" aria-haspopup="dialog">Add<\/button>/);
  assert.doesNotMatch(b, /data-ac-mode="verify"/); // the email is verified
  assert.doesNotMatch(b, /Step \d of 3|change-mobile|change-email/); // the step pages are gone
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
  assert.match(b, /<h3>Continue setup<\/h3><p>Verify your email\.<\/p><a class="btn sm inline" href="\/dashboard\/account\/" data-ac-contact="email" data-ac-mode="verify">Continue<\/a>/);
  assert.match(b, /<button type="button" class="ac-link" data-ac-contact="email" data-ac-mode="verify" aria-haspopup="dialog">Verify<\/button>/);
  assert.match(b, /<span class="ac-type member">Member<\/span>/);
  assert.doesNotMatch(b, /Sant&eacute; ID/);
  assert.doesNotMatch(b, /Member since/);
  assert.doesNotMatch(b, /<span class="badge pend">Pending<\/span>/); // no Pending chip: an unaccepted row has its own Accept
  assert.equal((b.match(/data-ac-accept/g) ?? []).length, 2);
  assert.match(b, /name="document" value="terms"><input type="hidden" name="version" value="3"><button class="btn sm" type="submit" data-ac-busy>Accept<\/button>/);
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
  assert.deepEqual(a.membership_agreement, { accepted: true, version: "v2", accepted_at: "2026-11-01T00:00:00Z", current_version: "7", available: true });
  assert.deepEqual(parseAccount({ ...FULL, legal: { ...FULL.legal, membership_agreement: { accepted: false, version: "", accepted_at: null, current_version: "", available: false } } })!.membership_agreement, { accepted: false, version: "", accepted_at: "", current_version: "", available: false });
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
  assert.equal(nextSetup({ ...a, setup: { ...a.setup, mobile: false } })!.contact, "mobile");
  assert.equal(nextSetup({ ...a, setup: { ...a.setup, email: false } })!.contact, "email");
  assert.equal(nextSetup({ ...a, setup: { ...a.setup, agreements: false } })!.href, "#legal");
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
  assert.doesNotMatch(b, /ac-dlg-agreements/); // no agreements modal any more: the card itself is read again
  assert.match(b, /<div class="note bad" role="alert">This agreement was updated\. Read it again, then accept\./);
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
  for (const route of ["/dashboard/account/profile/", "/dashboard/account/address/", "/dashboard/account/legal/", "/dashboard/account/avatar/"]) assert.ok(html.includes(`action="${route}"`), route);
  assert.equal((html.match(/data-ac-open="profile"/g) ?? []).length, 1);
  for (const route of ["/dashboard/account/alt-email/", "/dashboard/account/change-mobile/"]) assert.ok(!html.includes(route), route);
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

const asScript = (d: Dash): Dash => ({ ...d, call: { ...d.call, request: new Request("http://www.santetest.com/dashboard/account/legal/", { method: "POST", headers: { "x-ac-fetch": "1" } }) } });

test("plan C: the card has no header button and no Pending chip; each unaccepted row has its own Accept, accepted rows keep Accepted and View", () => {
  const a = parseAccount({ ...FULL, legal: { ...FULL.legal, terms: { accepted: false, version: "", accepted_at: "", current_version: "3" } } })!;
  const html = accountContent(a, { termsVersion: 7 }).value;
  const card = html.slice(html.indexOf('id="legal"'), html.indexOf("</section>", html.indexOf('id="legal"')));
  assert.doesNotMatch(card, /Review agreements|ac-btn|badge pend|Pending/);
  const rows = card.split("<li ").slice(1);
  assert.equal(rows.length, 3);
  assert.match(rows[0], /Terms of Use[\s\S]*>Read<\/a>[\s\S]*<form method="post" action="\/dashboard\/account\/legal\/" class="ac-accept" data-ac-accept><input type="hidden" name="document" value="terms"><input type="hidden" name="version" value="3">/);
  assert.doesNotMatch(rows[0], /badge ok/);
  assert.match(rows[1], /Privacy Policy[\s\S]*>View<\/a>[\s\S]*<span class="badge ok">Accepted<\/span>/);
  assert.doesNotMatch(rows[1], /data-ac-accept/);
});

test("plan C: a script's Accept gets JSON (ok), the row's own post sends that document's current_version, and a 409 is reported as stale so the card reloads", async () => {
  const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED),
    "member/account/legal/accept": [ok({ legal: FULL.legal, setup: FULL.setup }), err(409, "version_mismatch", "This version is out of date."), err(401, "member_session_invalid", "x")] });
  const d = asScript(dashOf(f));
  const yes = await legalPost(d, { document: "terms", version: "3" });
  assert.equal(yes.status, 200);
  assert.deepEqual(await yes.json(), { ok: true, document: "terms" });
  assert.equal(f.calls.find((c) => c.path === "member/account/legal/accept")!.body.version, "3");
  const stale = await legalPost(d, { document: "privacy", version: "1" });
  assert.equal(stale.status, 409);
  const sb = await stale.json() as { ok: boolean; stale: boolean; message: string };
  assert.equal(sb.ok, false);
  assert.equal(sb.stale, true);
  assert.match(sb.message, /This agreement was updated/);
  const out = await legalPost(d, { document: "terms", version: "3" });
  assert.equal(out.status, 401);
  assert.equal(((await out.json()) as { signed_out: boolean }).signed_out, true);
});

const maRow = (ma: Record<string, unknown>) => {
  const html = accountContent(parseAccount({ ...FULL, legal: { ...FULL.legal, membership_agreement: ma } })!, { termsVersion: 7 }).value;
  const card = html.slice(html.indexOf('id="legal"'), html.indexOf("</section>", html.indexOf('id="legal"')));
  return card.split("<li ")[3];
};

test("z8uq9mtbr3: Membership Agreement row: Pending with its own Accept (membership_agreement, current_version) when available and not accepted", () => {
  const row = maRow({ accepted: false, version: "", accepted_at: null, current_version: "7", available: true });
  assert.match(row, /Membership Agreement/);
  assert.match(row, /<span class="badge pend">Pending<\/span>/);
  assert.match(row, /<form method="post" action="\/dashboard\/account\/legal\/" class="ac-accept" data-ac-accept><input type="hidden" name="document" value="membership_agreement"><input type="hidden" name="version" value="7"><button class="btn sm" type="submit" data-ac-busy>Accept<\/button><\/form>/);
  assert.doesNotMatch(row, /Not accepted|badge ok/);
  assert.match(row, /<div><b>Membership Agreement<\/b>[\s\S]*<span class="badge pend">Pending<\/span><\/div>/, "Pending sits in the text block, under the title");
  assert.doesNotMatch(row.slice(row.indexOf("</div>")), /badge pend/, "the right side holds only Accept");
});

test("z8uq9mtbr3: Membership Agreement row: Accepted shows the version and View, no Accept", () => {
  const row = maRow({ accepted: true, version: "v1", accepted_at: "2026-12-13T00:00:00Z", current_version: "7", available: true });
  assert.match(row, /<small>Version v1<\/small>/);
  assert.match(row, />View<\/a>/);
  assert.match(row, /<span class="badge ok">Accepted<\/span>/);
  assert.doesNotMatch(row, /data-ac-accept|Pending/);
});

test("z8uq9mtbr3: Membership Agreement row: not available (no qualifying order) shows Pending and no Accept; no id means no Accept either", () => {
  for (const ma of [{ accepted: false, version: "", accepted_at: null, current_version: "", available: false }, { accepted: false, version: "", accepted_at: null, current_version: "", available: true }, { accepted: false, version: "", accepted_at: null, current_version: "7", available: false }]) {
    const row = maRow(ma);
    assert.match(row, /<span class="badge pend">Pending<\/span>/);
    assert.doesNotMatch(row, /data-ac-accept|<form/);
  }
});

test("z8uq9mtbr3: the legal route passes membership_agreement through with the version, and not_available is a plain message (JSON and page)", async () => {
  const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)), pack: many(PACK_AGREEMENT),
    "member/account/legal/accept": [ok({ legal: FULL.legal, setup: FULL.setup }), err(409, "not_available", "No order."), err(422, "version_mismatch", "This version is out of date."), err(409, "not_available", "No order.")] });
  const d = dashOf(f);
  const yes = await legalPost(d, { document: "membership_agreement", version: "7" });
  assert.equal(yes.headers.get("location"), "/dashboard/account/?saved=legal");
  assert.deepEqual(f.calls.find((c) => c.path === "member/account/legal/accept")!.body, { host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43), document: "membership_agreement", version: "7" });
  const page = await legalPost(d, { document: "membership_agreement", version: "7" });
  assert.equal(page.status, 409);
  const text = await page.text();
  assert.match(text, /Membership Agreement is not ready to accept yet/);
  assert.doesNotMatch(text, /This agreement was updated/);
  const stale = await legalPost(asScript(d), { document: "membership_agreement", version: "6" });
  assert.equal(((await stale.json()) as { stale: boolean }).stale, true);
  const na = await legalPost(asScript(d), { document: "membership_agreement", version: "7" });
  const nb = await na.json() as { ok: boolean; stale: boolean; code: string; message: string };
  assert.equal(na.status, 409); assert.equal(nb.ok, false); assert.equal(nb.stale, false); assert.equal(nb.code, "not_available"); assert.match(nb.message, /not ready to accept yet/);
});

/* ---- Contact & Security (z8uq9mpqx9): the modals and the JSON steps behind them ---- */

const CONTACT = (extra: Record<string, unknown> = {}) => ok({ kind: "mobile", step: "gate_code", channel: "email", masked_destination: "j***@example.test", resend_after_seconds: 180, no_code_needed: false, sent: true, ...extra });
const contactFake = (kind: string, steps: Record<string, Reply[]>) => fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), ...Object.fromEntries(Object.entries(steps).map(([k, v]) => [`member/account/contact/${kind}/${k}`, v])) });
const sayJson = async (r: Response) => (await r.json()) as Record<string, unknown>;

test("contact modals: Mobile Change, Email Change/Verify and Alt email Add/Change open in-page; Security check, Send code, six boxes, Resend OTP; no Remove", () => {
  const a = parseAccount({ ...FULL, email_state: "unverified", alt_email_masked: "m***@alt.test", alt_email_verified: true })!;
  const html = accountContent(a, { termsVersion: 7 }).value;
  for (const k of ["mobile", "email", "alt_email"]) {
    assert.match(html, new RegExp(`<dialog class="pk-dlg ac-dlg ac-contact" id="ac-dlg-contact-${k}"`));
    assert.match(html, new RegExp(`data-ac-contact="${k}"`));
  }
  assert.equal((html.match(/<h1 id="ac-c-[a-z_]+-gate-t">Security check<\/h1>/g) ?? []).length, 3);
  assert.equal((html.match(/data-ac-gate-continue[^>]*>Continue<\/button>/g) ?? []).length, 3);
  assert.equal((html.match(/data-ac-send data-ac-busy>Send code<\/button>/g) ?? []).length, 3); // inline, in the new-value modal
  assert.equal((html.match(/data-ac-box>/g) ?? []).length, 36); // six boxes, in the Security check and in Verify Code, for each of the three
  assert.equal((html.match(/data-ac-boxes="verify"/g) ?? []).length, 3);
  assert.equal((html.match(/autocomplete="one-time-code"/g) ?? []).length, 6);
  assert.equal((html.match(/>Resend OTP <span data-ac-resend-timer="verify"/g) ?? []).length, 3);
  assert.equal((html.match(/data-ac-resend="verify" disabled/g) ?? []).length, 3); // a countdown holds it
  assert.equal((html.match(/data-ac-verify data-ac-busy>Verify Code<\/button>/g) ?? []).length, 3);
  for (const t of ["Change mobile number", "Change email address", "Alternative email", "Saving your changes"]) assert.ok(html.includes(t), t);
  assert.match(html, /<button type="button" class="ac-link" data-ac-contact="alt_email" aria-haspopup="dialog">Change<\/button>/);
  assert.match(html, /data-ac-contact="email" data-ac-mode="verify" aria-haspopup="dialog">Verify<\/button>/);
  assert.doesNotMatch(html, /Remove|alt-email\/remove|Step \d of 3/); // no alt-email Remove, no step pages
  assert.doesNotMatch(html, /<script>|onclick=/);
  assert.match(html, /data-ac-value/);
  assert.match(html, /placeholder="9XX XXX XXXX"/);
  const none = accountContent(parseAccount({ ...FULL, email_masked: "" })!, {}).value;
  assert.match(none, /<h1 id="ac-c-email-new-t">Add email address<\/h1>/);
});

test("contact: the page loads the flow script before pack-account.js, and the old OTP and timer scripts are not needed", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], pack: [PACK_AGREEMENT], "member/account": [ok(FULL)] });
  const b = await (await accountPage(dashOf(f))).text();
  assert.ok(b.indexOf("js/pack-contact.js") > 0 && b.indexOf("js/pack-contact.js") < b.indexOf("js/pack-account.js"));
  assert.doesNotMatch(b, /js\/pack-otp\.js|js\/pack-code-timer\.js/);
});

test("contact gate/send: the code is sent automatically to the channel the API picks, and its masked destination and timer come back", async () => {
  const f = contactFake("mobile", { "gate/send": [CONTACT()] });
  const r = await contactPost(dashOf(f), { kind: "mobile", step: "gate/send" });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const b = await sayJson(r);
  assert.equal(b.ok, true);
  assert.equal(b.step, "gate_code");
  assert.equal(b.masked_destination, "j***@example.test");
  assert.equal(b.resend_after_seconds, 180);
  assert.equal(b.no_code_needed, false);
  assert.deepEqual(f.calls.find((c) => c.path === "member/account/contact/mobile/gate/send")!.body, { host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43) });
});

test("contact gate/send: a recent sign-in needs no code, and the answer skips straight to the new value", async () => {
  const f = contactFake("alt_email", { "gate/send": [CONTACT({ kind: "alt_email", step: "new_value", channel: "", masked_destination: "", resend_after_seconds: 0, no_code_needed: true, sent: false })] });
  const b = await sayJson(await contactPost(dashOf(f), { kind: "alt_email", step: "gate/send" }));
  assert.equal(b.step, "new_value");
  assert.equal(b.no_code_needed, true);
});

test("contact gate/send: reauth_required says Sign out and sign back in to continue", async () => {
  const f = contactFake("email", { "gate/send": [err(403, "reauth_required", "backend words")] });
  const r = await contactPost(dashOf(f), { kind: "email", step: "gate/send" });
  assert.equal(r.status, 403);
  const b = await sayJson(r);
  assert.equal(b.code, "reauth_required");
  assert.equal(b.message, "Sign out and sign back in to continue.");
});

test("contact gate/verify and new/verify: a wrong code is a field error on the code; a short one is refused here with no call", async () => {
  const f = contactFake("mobile", { "gate/verify": [err(400, "wrong_code", "x", { code: ["x"] })] });
  const d = dashOf(f);
  const short = await contactPost(d, { kind: "mobile", step: "gate/verify", code: "12" });
  assert.equal(short.status, 400);
  assert.equal((await sayJson(short)).field, "code");
  assert.ok(!f.calls.some((c) => c.path.includes("gate/verify")));
  const wrong = await contactPost(d, { kind: "mobile", step: "gate/verify", code: " 000000 " });
  assert.equal(wrong.status, 400);
  const b = await sayJson(wrong);
  assert.deepEqual([b.code, b.field, b.message], ["wrong_code", "code", "That code did not work. Please try again."]);
  assert.equal(f.calls.find((c) => c.path.includes("gate/verify"))!.body.code, "000000");
});

test("contact new/send: the code goes to the NEW contact (value posted), whose masked destination and 3-minute timer come back", async () => {
  const f = contactFake("email", { "new/send": [ok({ kind: "email", step: "new_code", channel: "email", masked_destination: "n***@new.test", resend_after_seconds: 180, sent: true })] });
  const b = await sayJson(await contactPost(dashOf(f), { kind: "email", step: "new/send", value: " new@new.test " }));
  assert.equal(b.step, "new_code");
  assert.equal(b.masked_destination, "n***@new.test");
  assert.equal(b.resend_after_seconds, 180);
  assert.equal(f.calls.find((c) => c.path.endsWith("new/send"))!.body.value, "new@new.test");
});

test("contact new/send errors: same_contact, contact_in_use, invalid, current_proof_required, and a cooldown 429 carries retry_after", async () => {
  const run = async (kind: string, reply: Reply) => {
    const f = contactFake(kind, { "new/send": [reply] });
    const r = await contactPost(dashOf(f), { kind, step: "new/send", value: "x@x.test" });
    return { status: r.status, b: await sayJson(r) };
  };
  const same = await run("alt_email", err(400, "same_contact", "", { value: ["This is already your alternative email."] }));
  assert.deepEqual([same.status, same.b.field, same.b.message], [400, "value", "This is already your alternative email."]);
  const used = await run("mobile", err(409, "contact_in_use", "backend", { value: ["backend"] }));
  assert.deepEqual([used.status, used.b.field, used.b.message], [409, "value", "That mobile number is already used by another member."]);
  const bad = await run("email", err(400, "invalid_request", "backend", { value: ["Enter a valid email address."] }));
  assert.deepEqual([bad.b.field, bad.b.message], ["value", "Enter a valid email address."]);
  const proof = await run("email", err(403, "current_proof_required", "backend"));
  assert.deepEqual([proof.status, proof.b.code], [403, "current_proof_required"]);
  const wait = await run("email", { status: 429, body: { error: { code: "rate_limited", message: "Please wait 120 seconds before requesting a new code.", retry_after: 120 } } });
  assert.equal(wait.status, 429);
  assert.equal(wait.b.retry_after, 120);
  assert.match(String(wait.b.message), /Please wait 120 seconds/);
  const cap = await run("email", err(429, "rate_limited", "daily cap"));
  assert.equal(cap.b.retry_after, undefined);
  assert.match(String(cap.b.message), /Too many attempts/);
  const mail = await run("email", err(503, "mail_failed", "x"));
  assert.equal(mail.status, 503);
  assert.match(String(mail.b.message), /could not send the email/);
});

test("contact new/verify: success is passed on (changed, masked value) and the session stays signed in (no cookie is cleared)", async () => {
  const f = contactFake("alt_email", { "new/verify": [ok({ kind: "alt_email", changed: true, masked_value: "a***@buyer.test", verified: true, other_sessions_signed_out: 0 })] });
  const r = await contactPost(dashOf(f), { kind: "alt_email", step: "new/verify", code: "123456" });
  assert.equal(r.status, 200);
  assert.equal(r.headers.getSetCookie().length, 0);
  const b = await sayJson(r);
  assert.deepEqual([b.ok, b.changed, b.masked_value, b.verified], [true, true, "a***@buyer.test", true]);
});

test("contact: an unknown kind or step is 404 and asks the backend nothing; a dead session is 401 signed out with the cookie cleared", async () => {
  const f = fake({});
  assert.equal((await contactPost(dashOf(f), { kind: "password", step: "gate/send" })).status, 404);
  assert.equal((await contactPost(dashOf(f), { kind: "mobile", step: "drop" })).status, 404);
  assert.equal(f.calls.length, 0);
  const g = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account/contact/mobile/gate/send": [err(401, "member_session_invalid", "x")] });
  const r = await contactPost(dashOf(g), { kind: "mobile", step: "gate/send" });
  assert.equal(r.status, 401);
  assert.equal((await sayJson(r)).signed_out, true);
  assert.match(r.headers.getSetCookie().join("\n"), /no_member=;/);
  const none = dashOf(fake({}));
  none.call.member_token = "";
  const nr = await contactPost(none, { kind: "mobile", step: "gate/send" });
  assert.equal(nr.status, 401);
});

test("the retired step pages redirect to /dashboard/account/", () => {
  const r = retiredStep();
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/dashboard/account/");
});

/* ---- the Santé referral code card (SANTE-REF-PER-MEMBER) ---- */
const LINK = "https://partner.mysante.com/p/storefront-sphv01023?ref=MjE5Njc0&country=PH&cart=premium";

test("Account page: Profile Details carries the read-only Santé username and the Santé referral code row (#sante-ref) after Date of birth; no separate card, no input until the script opens it", async () => {
  const empty = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], pack: [PACK_AGREEMENT], "member/account": [ok(FULL)] });
  const h = await (await accountPage(dashOf(empty))).text();
  assert.doesNotMatch(h, /aria-labelledby="ac-t-sante-ref"|Used in your Santé Barley order links/);
  const profile = h.slice(h.indexOf('aria-labelledby="ac-t-profile"'), h.indexOf('aria-labelledby="ac-t-address"'));
  assert.ok(profile.indexOf("Date of birth") < profile.indexOf("Santé username") && profile.indexOf("Santé username") < profile.indexOf("Santé referral code"));
  assert.match(profile, /<dt><label for="ac-username-in">Santé username<\/label><\/dt>/); // blank: a box and Save (REFLINK-IS-USERNAME)
  assert.match(profile, /<form method="post" action="\/dashboard\/account\/username\/"[^>]*>[\s\S]*name="referral_username" value=""/);
  assert.match(profile, /<button type="submit" class="btn sm inline">Save<\/button>/);
  assert.match(profile, /Your referral link uses your username\./);
  assert.doesNotMatch(profile, /To change your username, contact your store owner\./);
  assert.match(profile, /id="sante-ref" data-ac-ref data-ac-ref-code="" data-ac-ref-path="\/dashboard\/account\/sante-ref\/"/);
  assert.match(profile, /class="ac-none">Not added yet</);
  assert.match(profile, /data-ac-ref-edit aria-label="Add Santé referral code">Add<\/button>/);
  assert.match(profile, /Find it in your Santé link after ref=, e\.g\. MjE5Njc0\. Pasting the whole link works too\./);
  assert.equal((profile.match(/<input/gi) ?? []).length, 1); // only the username box; the referral code box opens from the script
  assert.equal((h.match(/id="sante-ref"/g) ?? []).length, 1);
  assert.match(profile, /data-ac-open="profile"/); // the header Edit (name, gender, date of birth) stays
  const saved = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], pack: [PACK_AGREEMENT], "member/account": [ok({ ...FULL, referral_username: "twc_joy", sante_ref_code: ' Mj"E5< ' })] });
  const h2 = await (await accountPage(dashOf(saved))).text();
  const p2 = h2.slice(h2.indexOf('aria-labelledby="ac-t-profile"'), h2.indexOf('aria-labelledby="ac-t-address"'));
  assert.match(p2, /<dt>Santé username<\/dt><dd>twc_joy<p class="ac-ref-help">To change your username, contact your store owner\.<\/p><\/dd>/); // set: read-only
  assert.doesNotMatch(p2, /name="referral_username"|Your referral link uses your username\./);
  assert.match(p2, /data-ac-ref-code="Mj&quot;E5&lt;"/);
  assert.match(p2, /data-ac-ref-edit aria-label="Edit Santé referral code">Edit<\/button>/);
  assert.doesNotMatch(p2, /Not added yet/);
  assert.doesNotMatch(p2, /Mj"E5</);
});

test("santeRefPost: a code or pasted link goes to Django's sante-ref route with the session as data; the saved code comes back as JSON", async () => {
  const f = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], "member/account/sante-ref": [ok({ sante_ref_code: "MjE5Njc0" })] });
  const r = await santeRefPost(dashOf(f), { sante_ref_code: `  ${LINK} ` });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(await r.json(), { ok: true, sante_ref_code: "MjE5Njc0" });
  const call = f.calls.find((c) => c.path === "member/account/sante-ref")!;
  assert.deepEqual(call.body, { host: "demo.negosyotest.com", visitor_ip: "", token: "M".repeat(43), sante_ref_code: LINK });
  const clear = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], "member/account/sante-ref": [ok({ sante_ref_code: "" })] });
  assert.deepEqual(await (await santeRefPost(dashOf(clear), {})).json(), { ok: true, sante_ref_code: "" });
  assert.equal(clear.calls.find((c) => c.path === "member/account/sante-ref")!.body.sante_ref_code, "");
});

test("santeRefPost: Django's message for the field reaches the card with a 400; a 401, an outage and a wall of text are JSON too", async () => {
  const bad = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], "member/account/sante-ref": [err(400, "invalid_request", "Some values are missing or invalid.", { sante_ref_code: ["Enter the code Santé gave you."] })] });
  const r = await santeRefPost(dashOf(bad), { sante_ref_code: "bad code!" });
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { ok: false, message: "Enter the code Santé gave you." });
  const out = fake({ "member/me": [err(401, "member_session_invalid", "Not signed in.")] });
  const o = await santeRefPost(dashOf(out), { sante_ref_code: "X1" });
  assert.equal(o.status, 401);
  assert.equal((await o.json()).signed_out, true);
  const down = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED], "member/account/sante-ref": [{ status: 502, body: {} }] });
  assert.equal((await santeRefPost(dashOf(down), { sante_ref_code: "X1" })).status, 503);
  const big = fake({ "member/me": [ME], "member/pack": [NOT_LOCKED] });
  assert.equal((await santeRefPost(dashOf(big), { sante_ref_code: "x".repeat(2001) })).status, 400);
  assert.equal(big.calls.some((c) => c.path === "member/account/sante-ref"), false);
});

/* z8uq9mq7yp: the crop save is a fetch (x-ac-fetch), so the Edit profile modal keeps what was typed in it; a plain form post still redirects. */
const asPhotoScript = (d: Dash): Dash => ({ ...d, call: { ...d.call, request: new Request("http://www.santetest.com/dashboard/account/avatar/", { method: "POST", headers: { "x-ac-fetch": "1" } }) } });

test("photo fetch path: JSON ok on success, no redirect; the plain form post still redirects", async () => {
  const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)), "member/account/avatar": [ok({ has_avatar: true }), ok({ has_avatar: true })] });
  const d = dashOf(f);
  const j = await avatarPost(asPhotoScript(d), photoForm(jpeg(2048)));
  assert.equal(j.status, 200);
  assert.equal(j.headers.get("location"), null);
  assert.deepEqual(await j.json(), { ok: true, has_avatar: true });
  assert.equal(f.calls.filter((c) => c.path === "member/account/avatar").length, 1);
  const plain = await avatarPost(d, photoForm(jpeg(2048)));
  assert.equal(plain.headers.get("location"), "/dashboard/account/?saved=photo");
});

test("photo fetch path: each refusal is JSON with the existing message, never the page", async () => {
  const f0 = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)) });
  const d0 = asPhotoScript(dashOf(f0));
  const none = await avatarPost(d0, photoForm());
  assert.equal(none.status, 400);
  assert.deepEqual(await none.json(), { ok: false, message: "We could not read that photo. Choose another one." });
  const type = await avatarPost(d0, photoForm(jpeg(10, "image/svg+xml")));
  assert.equal(type.status, 400);
  assert.equal((await type.json() as { message: string }).message, "Choose a JPEG, PNG or WebP photo.");
  const big = await avatarPost(d0, photoForm(jpeg(5 * 1024 * 1024 + 1)));
  assert.equal(big.status, 400);
  assert.match((await big.json() as { message: string }).message, /over 5 MB/);
  assert.ok(!f0.calls.some((c) => c.path === "member/account/avatar"));
  const cases: [string, number, number, RegExp][] = [
    ["invalid_image", 400, 400, /We could not read that photo\./],
    ["store_unavailable", 503, 503, /could not save your photo right now/],
    ["rate_limited", 429, 429, /changed your photo too many times/],
    ["something_else", 400, 400, /We could not save that photo\./],
  ];
  for (const [code, apiStatus, status, words] of cases) {
    const f = fake({ "member/me": many(ME), "member/pack": many(NOT_LOCKED), "member/account": many(ok(FULL)), "member/account/avatar": [err(apiStatus, code, "backend words")] });
    const r = await avatarPost(asPhotoScript(dashOf(f)), photoForm(jpeg()));
    assert.equal(r.status, status, code);
    assert.match(r.headers.get("content-type") ?? "", /application\/json/);
    const b = await r.json() as { ok: boolean; message: string };
    assert.equal(b.ok, false);
    assert.match(b.message, words, code);
    assert.ok(!b.message.includes("backend words"), code);
  }
});

test("photo fetch path: a dead session answers JSON signed_out; the script and the form agree on the route", async () => {
  const dead = await avatarPost(asPhotoScript(dashOf(fake({ "member/me": [err(401, "unauthorized", "x")] }))), photoForm(jpeg()));
  assert.equal(dead.status, 401);
  const b = await dead.json() as { signed_out: boolean; redirect: string };
  assert.equal(b.signed_out, true);
  assert.equal(b.redirect, "/");
  const { readFileSync } = await import("node:fs");
  const js = readFileSync(new URL("../public/assets/sante/js/pack-account.js", import.meta.url), "utf8");
  assert.doesNotThrow(() => new Function(js), "pack-account.js parses");
  assert.match(js, /"X-Ac-Fetch": "1"/);
  assert.doesNotMatch(js, /\n\s+form\.submit\(\);\n\s+\}, "image\/jpeg"/); // the crop save no longer navigates the page
});

test("z8uq9mtbr3: an in-place Accept removes the row's own Pending badge before the Accepted chip goes in", async () => {
  const { readFileSync } = await import("node:fs");
  const js = readFileSync(new URL("../public/assets/sante/js/pack-account.js", import.meta.url), "utf8");
  const at = js.indexOf('form.closest("li")');
  assert.ok(at > 0 && js.indexOf('.badge.pend', at) > at, "the form's own li is searched for .badge.pend");
  assert.ok(at < js.indexOf("replaceChild(chip, form)"), "the Pending badge goes before the chip replaces the form");
});
