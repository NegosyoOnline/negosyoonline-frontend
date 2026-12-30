import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  accessGet, accessPost, addressPost, completedGet, detailsPost,
  onboardingGo, onboardingPage, zipLookup, type ObFlow,
} from "../src/lib/onboarding-flow.ts";
import type { Pack } from "../src/lib/django.ts";
import { mobileDisplay, paidSummary } from "../src/views/sante/pack-onboarding.ts";
import { SITE, FILLED } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret };
const PACK: Pack = {
  price_centavos: 148800, currency: "PHP", available: true,
  agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" }, payment_accounts: [],
};
const TOKEN = "T".repeat(43);

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    calls.push({ path: route, body: JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function flowOf(f: ReturnType<typeof fake>, over: Partial<ObFlow> = {}): ObFlow {
  return {
    site: SITE, pack: PACK, host: "demo.negosyotest.com", visitor_ip: "", token: TOKEN,
    request: new Request("http://www.santetest.com/funnel/membership-pack/onboarding/verify/"),
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} }, now: new Date("2026-11-12T00:00:00Z"), ...over,
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code: string, message: string, fields?: Record<string, string[]>): Reply => ({ status, body: { error: { code, message, ...(fields ? { fields } : {}) } } });

function state(over: Record<string, unknown> = {}) {
  return {
    step: "address", order_number: "SP-1001", buyer_first_name: "Juan", mobile_masked: "+63 917 *** 4567",
    mobile: { pending: true, code_sent_to: "", resend_in: 0, attempts_left: 5 },
    email: { verified: false, email: "j@example.test", masked: "j***@example.test", code_sent: false, resend_in: 0, attempts_left: 5 },
    address: { country: "Philippines", receiver_name: "Juan Dela Cruz", receiver_mobile: "+639171234567" },
    details_erased: false, registration_held: null, expires_at: "2026-11-12T02:00:00Z", ...over,
  };
}
const cookies = (r: Response) => r.headers.getSetCookie().join("\n");
const text = (r: Response) => r.text();

test("no checkout cookie goes to sign-in", async () => {
  const f = fake({});
  const r = await onboardingGo(flowOf(f, { token: "" }));
  assert.equal(r?.status, 303);
  assert.equal(r?.headers.get("location"), "/dashboard/sign-in/");
  assert.equal(f.calls.length, 0);
});

test("a closed or old token clears the cookie and goes to sign-in; a stale one shows the contacts-replaced page", async () => {
  const f = fake({ "onboarding/state": [err(409, "checkout_closed", "Not signed in."), err(409, "checkout_stale", "This checkout has expired. Please start again.")] });
  const closed = await onboardingPage(flowOf(f), "address");
  assert.equal(closed?.headers.get("location"), "/dashboard/sign-in/");
  assert.match(cookies(closed!), /no_checkout=; .*Max-Age=0/);
  const stale = await onboardingPage(flowOf(f), "address");
  assert.equal(stale?.status, 200);
  const body = await text(stale!);
  assert.match(body, /The store updated your contact details, so this page has closed\./);
  assert.match(cookies(stale!), /Max-Age=0/);
});

test("a step whose earlier step is open goes back to it; a finished onboarding goes to Completed", async () => {
  const f = fake({ "onboarding/state": [ok(state()), ok(state({ step: "done" }))] });
  const early = await onboardingPage(flowOf(f), "details");
  assert.equal(early?.headers.get("location"), "/funnel/membership-pack/onboarding/address/");
  const done = await onboardingPage(flowOf(f), "address");
  assert.equal(done?.headers.get("location"), "/funnel/membership-pack/completed/");
});

test("there is no verify step: /onboarding/verify/ goes to the first open step, or to Completed", async () => {
  const f = fake({ "onboarding/state": [ok(state()), ok(state({ step: "details" })), ok(state({ step: "done" }))] });
  assert.equal((await onboardingGo(flowOf(f)))?.headers.get("location"), "/funnel/membership-pack/onboarding/address/");
  assert.equal((await onboardingGo(flowOf(f)))?.headers.get("location"), "/funnel/membership-pack/onboarding/details/");
  assert.equal((await onboardingGo(flowOf(f)))?.headers.get("location"), "/funnel/membership-pack/completed/");
});

test("the step bar has two steps, Delivery and Santé details, and no code step is offered", async () => {
  const f = fake({ "onboarding/state": [ok(state()), ok(state({ step: "details" }))] });
  const a = await text((await onboardingPage(flowOf(f), "address"))!);
  const d = await text((await onboardingPage(flowOf(f), "details"))!);
  for (const body of [a, d]) {
    assert.match(body, /Delivery/);
    assert.match(body, /Santé details/);
    assert.doesNotMatch(body, /Verify|6-digit|otp-box|pack-otp/);
  }
  assert.ok(a.includes("Step 1 of 2") && d.includes("Step 2 of 2"));
});

test("the address page carries the cascade, the data files and its words; no inline script", async () => {
  const f = fake({ "onboarding/state": [ok(state({ step: "address", mobile: { pending: false }, email: { verified: true } }))] });
  const body = await text((await onboardingPage(flowOf(f), "address"))!);
  for (const word of ["Step 1 of 2", "Delivery address", "Tell us who receives your Membership Pack and where to deliver it.", "Receiver Name *", "Receiver Mobile *", "City / Municipality *", "Landmark *", "Save and continue", "Street name, Building, House no. *", "ZIP Code *"]) assert.ok(body.includes(word), word);
  assert.match(body, /data-pp-pick-mount/);
  assert.match(body, /name="postal_code"/);
  assert.match(body, /<input type="hidden" name="barangay_code" value="">/);
  assert.match(body, /css\/pack-picker\.css\?v=[0-9a-f]{8}/);
  assert.doesNotMatch(body, /<select id="da-/);
  assert.match(body, /data-ph-provinces="\/assets\/sante\/data\/provinces\.json\?v=[0-9a-f]{8}"/);
  assert.match(body, /data-zip-url="\/funnel\/membership-pack\/onboarding\/zip\/"/);
  assert.match(body, /value="917 123 4567"/);
  assert.match(body, /pack-address\.js/);
  assert.doesNotMatch(body, /<script(?![^>]*\bsrc=)(?![^>]*application\/json)[^>]*>/);
});

test("the receiver mobile is pre-filled only from the address: a blank one stays blank when the member's number is overseas", async () => {
  const at = (receiver_mobile: string, mobile: string) => ok(state({ mobile: { pending: true, mobile, code_sent_to: "", resend_in: 0, attempts_left: 5 }, address: { country: "Philippines", receiver_name: "Juan Dela Cruz", receiver_mobile } }));
  const f = fake({ "onboarding/state": [at("", "+6591234567890"), at("+639171234567", "+639171234567")] });
  const box = async () => (await text((await onboardingPage(flowOf(f), "address"))!)).match(/name="receiver_mobile"[^>]*value="([^"]*)"/)?.[1];
  assert.equal(await box(), "");
  assert.equal(await box(), "917 123 4567");
});

test("an address post sends the names the service takes, the mobile as 09...; a refusal shows where", async () => {
  const f = fake({
    "onboarding/state": [ok(state({ step: "address" })), ok(state({ step: "address" }))],
    "onboarding/address": [err(422, "invalid_address", "Check the address.", { line: ["Enter the house number and street."] }), ok(state({ step: "details" }))],
  });
  const bad = await addressPost(flowOf(f), { receiver_name: "Ana", receiver_mobile: "917 123 4567", line: "", province: "METRO MANILA", city: "QUEZON CITY", barangay: "A", landmark: "near", postal_code: "" });
  assert.equal(bad?.status, 200);
  assert.match(await text(bad!), /Enter the house number and street\./);
  const sent = f.calls.find((c) => c.path === "onboarding/address")!.body;
  assert.equal(sent.receiver_mobile, "09171234567");
  assert.equal(sent.token, TOKEN);
});

test("the details page asks only for the date of birth, the names and the terms, with the gate's rules in JSON", async () => {
  const f = fake({ "onboarding/state": [ok(state({ step: "details", mobile: { pending: false }, email: { verified: true } }))] });
  const body = await text((await onboardingPage(flowOf(f), "details"))!);
  for (const word of ["Step 2 of 2", "Your Santé account details", "Preferred Santé username", "Secondary Santé Username", "Submit my details", "8 to 20 lowercase letters or numbers. No spaces or symbols."]) assert.ok(body.includes(word), word);
  assert.match(body, /<script type="application\/json" id="pp-details-gate">\{[^<]*"reserved":\["admin"/);
  assert.match(body, /<option value="2008">2008<\/option>/);
  assert.doesNotMatch(body, /<option value="2009">/);
  assert.match(body, /data-file="\/funnel\/membership-pack\/membership-terms\.pdf\?v=7"/);
  assert.match(body, /<input type="hidden" name="agreement_version_id" value="7">/);
});

test("a stale terms version on the details post shows the backend's message and clears the tick; agreement_required shows the terms error", async () => {
  const stale = fake({ "onboarding/state": [ok(state({ step: "details" })), ok(state({ step: "details" }))], "onboarding/details": [err(409, "agreement_changed", "The Membership Terms were updated. Please review and agree again.", {})] });
  const r = await detailsPost(flowOf(stale), { desired_username: "juan12345", alternate_username: "juan54321", terms: "1", agreement_version_id: "6" });
  const page = await text(r!);
  assert.match(page, /The Membership Terms were updated\. Please review and agree again\./);
  assert.doesNotMatch(page, /name="terms" value="1" checked/);
  const missing = fake({ "onboarding/state": [ok(state({ step: "details" })), ok(state({ step: "details" }))], "onboarding/details": [err(422, "agreement_required", "Please review and agree to the Membership Terms to continue.", { terms: ["Please review and agree to the Membership Terms to continue."] })] });
  const m = await text((await detailsPost(flowOf(missing), { desired_username: "juan12345", alternate_username: "juan54321", agreement_version_id: "7" }))!);
  assert.match(m, /<p class="err pp-ob-terms-err">Please review and agree to the Membership Terms to continue\./);
});

test("a details post sends digits only and the terms as a boolean", async () => {
  const f = fake({ "onboarding/state": [ok(state({ step: "details" }))], "onboarding/details": [ok(state({ step: "done" }))] });
  const r = await detailsPost(flowOf(f), { dob_year: "1990", dob_month: "2", dob_day: "x²", desired_username: "juan12345", alternate_username: "juan54321", terms: "1", agreement_version_id: "7" });
  assert.equal(r?.headers.get("location"), "/funnel/membership-pack/completed/");
  const sent = f.calls.find((c) => c.path === "onboarding/details")!.body;
  assert.deepEqual([sent.dob_year, sent.dob_month, sent.dob_day, sent.terms, sent.agreement_version_id], ["1990", "2", "", true, "7"]);
});

test("Completed: shows Done with a sign-in button, sets no session cookie and has no POST that issues one; an open onboarding goes back", async () => {
  const f = fake({ "onboarding/state": [ok(state({ step: "done" })), ok(state({ step: "details" }))] });
  const page = await completedGet(flowOf(f));
  const body = await text(page!);
  assert.match(body, /Your onboarding is complete/);
  assert.match(body, /We received your order and your details/);
  assert.match(body, /<a class="btn inline pp-done-cta" href="\/dashboard\/sign-in\/">Log in to your dashboard/);
  assert.match(body, /You will sign in with a code we send to your mobile number\./);
  assert.doesNotMatch(body, /Go to my dashboard|<form method="post" action="\/funnel\/membership-pack\/completed/);
  assert.doesNotMatch(cookies(page!), /no_member/);
  assert.equal((await completedGet(flowOf(f)))?.headers.get("location"), "/funnel/membership-pack/onboarding/");
});

test("Completed with a held registration shows its label and line, and the Order Summary omits the payment row", async () => {
  const f = fake({ "onboarding/state": [ok(state({ step: "done", registration_held: { label: "Cancelled", line: "The store cancelled this registration." } }))] });
  const body = await text((await completedGet(flowOf(f)))!);
  assert.match(body, /<h1>Cancelled<\/h1>/);
  assert.match(body, /The store cancelled this registration\./);
  assert.doesNotMatch(body, /What happens next/);
  assert.doesNotMatch(body, /<dt>Payment<\/dt>/);
  assert.match(body, /<dd>₱1,488\.00<\/dd>/);
});

test("the Order Summary payment line follows payment_method_label on Onboarding and Completed, and no row when it is missing", async () => {
  const pay = /<dt>Payment<\/dt><dd>([^<]*)<\/dd>/;
  const f = fake({
    "onboarding/state": [
      ok(state({ payment_method_label: "Credit / Debit Card / GCash / Maya" })),
      ok(state({ step: "done", payment_method_label: "Credit / Debit Card / GCash / Maya" })),
      ok(state({ payment_method_label: "Bank or e-wallet transfer" })),
      ok(state({ step: "done", payment_method_label: "Bank or e-wallet transfer" })),
      ok(state()),
      ok(state({ step: "done" })),
      ok(state({ payment_method_label: 5 })),
    ],
  });
  const seen: (string | undefined)[] = [];
  seen.push((await text((await onboardingPage(flowOf(f), "address"))!)).match(pay)?.[1]);
  seen.push((await text((await completedGet(flowOf(f)))!)).match(pay)?.[1]);
  seen.push((await text((await onboardingPage(flowOf(f), "address"))!)).match(pay)?.[1]);
  seen.push((await text((await completedGet(flowOf(f)))!)).match(pay)?.[1]);
  seen.push((await text((await onboardingPage(flowOf(f), "address"))!)).match(pay)?.[1]);
  seen.push((await text((await completedGet(flowOf(f)))!)).match(pay)?.[1]);
  seen.push((await text((await onboardingPage(flowOf(f), "address"))!)).match(pay)?.[1]);
  const x = "Credit / Debit Card / GCash / Maya", t = "Bank or e-wallet transfer";
  assert.deepEqual(seen, [x, x, t, t, undefined, undefined, undefined]);
});

test("Completed wording follows payment_verified, with the unverified text when it is false or missing", async () => {
  const f = fake({ "onboarding/state": [ok(state({ step: "done", payment_verified: true })), ok(state({ step: "done", payment_verified: false })), ok(state({ step: "done" }))] });
  const paid = await text((await completedGet(flowOf(f)))!);
  assert.match(paid, /<h3>Your payment is verified<\/h3><p>Your Lifetime Membership is on, with 40% member savings on eligible Santé products\.<\/p>/);
  assert.match(paid, /It ships once your membership is registered\./);
  assert.doesNotMatch(paid, /The store verifies your payment|and your payment is verified/);
  for (let i = 0; i < 2; i++) {
    const unpaid = await text((await completedGet(flowOf(f)))!);
    assert.match(unpaid, /<h3>The store verifies your payment<\/h3><p>Your Lifetime Membership then turns on, with 40% member savings on eligible Santé products\.<\/p>/);
    assert.match(unpaid, /It ships once your membership is registered and your payment is verified\./);
  }
});

test("the access page: open, spent, renewable, and the redeem POST starts a fresh checkout cookie", async () => {
  const f = fake({
    "access/read": [ok({ link_open: true, renewable: true }), ok({ link_open: false, renewable: true }), ok({ link_open: false, renewable: false })],
    "access/redeem": [ok({ redeemed: true, token: "R".repeat(43), expires_at: "2026-11-12T02:00:00Z" })],
    "access/renew": [ok({ sent: true, link_open: false, renewable: true })],
  });
  const open = await accessGet(flowOf(f), "link12345");
  assert.match(await text(open!), /Tap the button to continue your order\./);
  assert.equal(open?.headers.get("referrer-policy"), "no-referrer");
  assert.match(await text((await accessGet(flowOf(f), "link12345"))!), /Each link works once and lasts 7 days\. We can email you a new one\./);
  assert.match(await text((await accessGet(flowOf(f), "link12345"))!), /This link is no longer needed/);
  const redeemed = await accessPost(flowOf(f), "link12345", { action: "continue" });
  assert.equal(redeemed?.headers.get("location"), "/funnel/membership-pack/onboarding/");
  assert.match(cookies(redeemed!), /no_checkout=R{43}; Path=\/; Max-Age=7200/);
  const renewed = await accessPost(flowOf(f), "link12345", { action: "renew" });
  assert.match(await text(renewed!), /Check your email for a new secure link\./);
});

test("an unknown access link is the neutral 404 answer (null)", async () => {
  const f = fake({ "access/read": [{ status: 404, body: { error: { code: "not_found", message: "" } } }] });
  assert.equal(await accessGet(flowOf(f), "nolink123"), null);
});

test("the ZIP lookup answers the shape pack-address.js reads", async () => {
  const f = fake({ "address/zip": [ok({ ok: true, zip_code: "1100", zip_precision: "barangay", error_field: "", error_message: "" })] });
  const r = await zipLookup(flowOf(f), new URLSearchParams("province=A&city=B&barangay=C"));
  assert.deepEqual(await r.json(), { success: true, zip: "1100", zip_precision: "barangay" });
  assert.equal((await zipLookup(flowOf(f), new URLSearchParams("province=A"))).status, 400);
});

test("the mobile box shows the ten digits after +63", () => {
  assert.equal(mobileDisplay("+639171234567"), "917 123 4567");
  assert.equal(mobileDisplay("09171234567"), "917 123 4567");
  assert.equal(mobileDisplay(""), "");
});

test("the order summary shows the payment row only when the order names its method (no bank claim as a fallback)", () => {
  const c = { price: "P1,488.00", total: "P1,488.00" } as never;
  const named = paidSummary(c, "Credit / Debit Card / GCash / Maya").value;
  assert.match(named, /<dt>Payment<\/dt><dd>Credit \/ Debit Card \/ GCash \/ Maya<\/dd>/);
  const missing = paidSummary(c, "").value;
  assert.doesNotMatch(missing, /Payment<\/dt>/);
  assert.doesNotMatch(missing, /[Bb]ank|e-wallet/);
  assert.match(missing, /Total/);
});

test("the onboarding details post lowercases both usernames (Santé usernames are lowercase only)", async () => {
  const f = fake({ "onboarding/state": [ok(state({ step: "details" }))], "onboarding/details": [ok(state({ step: "done" }))] });
  await detailsPost(flowOf(f), { dob_year: "1990", dob_month: "2", dob_day: "3", desired_username: "ESaron11", alternate_username: "EmmanuelSaron11", terms: "1", agreement_version_id: "7" });
  const sent = f.calls.find((c) => c.path === "onboarding/details")!.body;
  assert.deepEqual([sent.desired_username, sent.alternate_username], ["esaron11", "emmanuelsaron11"]);
});
test("the onboarding details post keeps a-z and 0-9 only in both usernames", async () => {
  const f = fake({ "onboarding/state": [ok(state({ step: "details" }))], "onboarding/details": [ok(state({ step: "done" }))] });
  await detailsPost(flowOf(f), { dob_year: "1990", dob_month: "2", dob_day: "3", desired_username: "Radfadfasf23123!!!!!", alternate_username: "E Saron.11", terms: "1", agreement_version_id: "7" });
  const sent = f.calls.find((c) => c.path === "onboarding/details")!.body;
  assert.deepEqual([sent.desired_username, sent.alternate_username], ["radfadfasf23123", "esaron11"]);
});

