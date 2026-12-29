/* Payment success, then login (ClickUp z8uq9n1fhm, ruling PACK-SUCCESS-THEN-LOGIN): the result pages of a Xendit order, by the
   checkout cookie or by the signed reference in the return address. A fake Django answers; a fake browser runs pack-return.js. */
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import nextConfig from "../next.config.ts";
import type { ObFlow } from "../src/lib/onboarding-flow.ts";
import { payGet, returnGet, returnPost, returnPostAllowed, returnStatus } from "../src/lib/pack-pay-flow.ts";
import { facebookPageUrl, returnDocument } from "../src/views/sante/pack-pay.ts";
import { packContext } from "../src/views/sante/pack-page.ts";
import { checkoutPost, type Flow } from "../src/lib/checkout-flow.ts";
import type { Pack } from "../src/lib/django.ts";
import { homePanels, type HomePanels } from "../src/views/sante/pack-member.ts";
import type { MemberPack } from "../src/lib/pack-api.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret };
const TOKEN = "T".repeat(43);
const REF = "eyJvIjoicGtvX2FiYzEyMyIsInMiOjF9:1tAbCd:" + "s".repeat(43);
const INVOICE = "https://checkout.xendit.co/web/abc123";
const BASE = "https://www.santetest.com/funnel/membership-pack/checkout/";
const RETURN = "/funnel/membership-pack/checkout/return/";
const ACCEPT = "__Host-no_meta_consent=1";
const SHOP = { ...SITE, meta_pixel_id: "123456789012345", business: { ...SITE.business, contact_mobile: "09171234567", contact_email: "hello@demo.example.test" } };
const PACK: Pack = {
  price_centavos: 148800, currency: "PHP", available: true, agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" },
  payment_accounts: [], methods: { direct: false, xendit: true },
};
const PACKAGES = ["regular", "sale_a", "sale_b"];

type Reply = { status: number; body: unknown };
type Call = { path: string; body: Record<string, unknown> };
function fake(replies: Record<string, Reply[]> = {}) {
  const calls: Call[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const path = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
    calls.push({ path, body: init.body instanceof FormData ? Object.fromEntries(init.body.entries()) : JSON.parse(String(init.body)) });
    const next = (replies[path] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${path}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
type Extra = { via?: string; pay_url?: string | null; package?: string; retry_ok?: boolean };
const status = (payment_status: string, x: Extra = {}): Reply => {
  const via = x.via ?? "token";
  return { status: 200, body: {
    payment_status, via, package: x.package ?? "regular", retry_ok: x.retry_ok ?? false,
    order_number: via === "ref" ? "" : "PK-1001", pay_url: via === "ref" ? null : x.pay_url === undefined ? (payment_status === "waiting" ? INVOICE : null) : x.pay_url,
  } };
};
const refused = (code: string, s = 409): Reply => ({ status: s, body: { error: { code, message: "x" } } });
const one = (r: Reply) => fake({ "checkout/payment-status": [r] });
const PURCHASE: Reply = { status: 200, body: { first: true, event_id: "pur_pko_abc123", value: 1388, currency: "PHP", content_ids: ["membership-pack"] } };

function flow(f: ReturnType<typeof fake>, o: { token?: string; url?: string; cookie?: string; host?: string; site?: typeof SITE; headers?: Record<string, string> } = {}): ObFlow {
  return {
    site: o.site ?? SHOP, pack: PACK, host: o.host ?? "www.santetest.com", visitor_ip: "203.0.113.9", token: o.token ?? TOKEN,
    request: new Request(o.url ?? `${BASE}return/`, { headers: { ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.headers ?? {}) } }),
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} }, now: new Date("2026-12-29T00:00:00Z"),
  };
}
const byRef = (f: ReturnType<typeof fake>, extra = "", o: Parameters<typeof flow>[1] = {}) =>
  flow(f, { token: "", url: `${BASE}return/?o=${encodeURIComponent(REF)}${extra}`, ...o });
const text = async (r: Response | null) => await r!.text();
/** The one pane the page shows. */
const shown = (page: string) => [...page.matchAll(/<div data-state="([a-z_]+)">/g)].map((m) => m[1]);
const pane = (page: string, name: string) => page.match(new RegExp(`<div data-state="${name}"(?: hidden)?>([\\s\\S]*?)</div><!--/${name}-->`))![1];

const WANT: Record<string, string> = { paid: "paid", waiting: "waiting", expired: "expired", mismatch: "mismatch", not_accepted: "not_accepted", no_invoice: "no_invoice", none: "unknown" };

test("matrix: every package and state, by cookie and by reference, never redirects and shows one pane", async () => {
  for (const pkg of PACKAGES) {
    for (const [state, name] of Object.entries(WANT)) {
      for (const via of ["token", "ref"]) {
        for (const failed of ["", "r=failed"]) {
          const f = one(status(state, { via, package: pkg }));
          const r = await returnGet(via === "ref" ? byRef(f, failed && `&${failed}`) : flow(f, { url: `${BASE}return/${failed && `?${failed}`}` }));
          const label = `${pkg} ${state} ${via} ${failed}`;
          assert.equal(r?.status, 200, label);
          assert.equal(r?.headers.get("location"), null, label);
          assert.equal(r?.headers.get("cache-control"), "no-store", label);
          assert.equal(r?.headers.get("x-robots-tag"), "noindex", label);
          const page = await text(r);
          assert.deepEqual(shown(page), [state === "waiting" && failed ? "failed" : name], label);
          assert.ok(!page.includes("\u20B1") && !page.includes("1,488") && !page.includes("1,388") && !page.includes("1,688"), `${label}: no price`);
          assert.ok(!page.includes('href="/funnel/membership-pack/onboarding/') && !page.includes('href="/funnel/membership-pack/checkout/"'), label);
          if (via === "ref") {
            assert.ok(!page.includes("PK-1001") && !page.includes(INVOICE) && !page.includes("pay/\""), `${label}: nothing of the order`);
            assert.ok(!page.includes('id="no-meta') && !page.includes("meta-pixel") && !page.includes("pack-policy-popup") && !/chat/i.test(page), `${label}: only this page's script`);
            assert.equal([...page.matchAll(/<script\b/g)].length, 1, label);
          }
        }
      }
    }
  }
});

test("the agreed words, on their own panes", async () => {
  const page = await text(await returnGet(flow(one(status("paid")))));
  const paid = pane(page, "paid");
  for (const words of ["<h1>Payment successful</h1>", "Thank you! We&#x27;ve received your payment.", "Next steps", "Payment received", "Add your delivery address and membership details",
    "Use the mobile number you entered at checkout. We&#x27;ll text you a code.", "Wrong mobile number or no code?", '<a class="btn ghost" href="#store-contact">Contact the store</a>']) assert.ok(paid.includes(words), words);
  assert.ok(!/do not pay again/i.test(paid) && !paid.includes("Sant\u00E9"), "no warning, no accent on this pane");
  assert.match(paid, /<a class="btn" href="\/dashboard\/sign-in\/">Log in to your dashboard<\/a>/);
  assert.match(paid, /<li class="done">[\s\S]*?Payment received[\s\S]*?\(done\)/);
  assert.match(paid, /<li class="now" aria-current="step">[\s\S]*?Log in to your dashboard[\s\S]*?\(current step\)/);
  assert.match(paid, /membership details[\s\S]*?\(to do\)/);
  assert.ok(page.includes('id="store-contact"'), "the anchor is in the footer");
  const waiting = pane(page, "waiting");
  for (const words of ["We are confirming your payment. Please do not pay again.", "You can log in once your payment is confirmed. This page updates by itself.", "Log in to your dashboard", "Contact the store"]) assert.ok(waiting.includes(words), words);
  const failed = pane(page, "failed");
  assert.ok(failed.includes("<h1>Your payment did not go through</h1>") && failed.includes("If money left your account, do not pay again. Contact the store."));
  const expired = pane(page, "expired");
  assert.ok(expired.includes("<h1>Your payment was not completed</h1>") && expired.includes("The payment page expired before we received a payment. If money left your account, do not pay again. Contact the store."));
  assert.ok(expired.includes('name="action" value="again"') && expired.includes(">Try again with the same package</button>"));
  const unknown = pane(page, "unknown");
  assert.ok(unknown.includes("<h1>We could not find your payment on this page</h1>") && unknown.includes("If you already paid, do not pay again. Log in with the mobile number you entered at checkout."));
  assert.ok(unknown.includes("Log in to your dashboard") && unknown.includes("Contact the store"));
  const review = pane(page, "mismatch");
  assert.ok(review.includes("<h1>We received your payment and are checking it</h1>") && review.includes("Please do not pay again. If you have questions, contact the store."));
  assert.ok(!review.includes("Log in"), "no login on this pane");
  const besideContact = review.replace(/<div class="pp-pay-help">[\s\S]*?<\/div>/, "");
  for (const tag of ["<a ", "<form", "<button"]) assert.ok(!besideContact.includes(tag), `only the contact button on this pane: ${tag}`);
  assert.ok(pane(page, "not_accepted").includes("This payment was not accepted. Please contact the store."));
  assert.ok(pane(page, "no_invoice").includes("Payment is not available right now.") && pane(page, "no_invoice").includes("Your order is saved. Try again in a moment."));
});

test("a site with no contact says Contact the store in plain text", async () => {
  const page = await text(await returnGet(flow(one(status("paid")), { site: SITE })));
  assert.ok(pane(page, "paid").includes("Contact the store") && !page.includes("#store-contact") && !page.includes('id="store-contact"'));
});

test("failed: Continue to payment opens the same invoice, only by cookie and only when the server gives one", async () => {
  const with_ = await text(await returnGet(flow(one(status("waiting")), { url: `${BASE}return/?r=failed` })));
  assert.match(pane(with_, "failed"), /<a class="btn" data-continue href="\/funnel\/membership-pack\/checkout\/pay\/">Continue to payment<\/a>/);
  const without = await text(await returnGet(flow(one(status("waiting", { pay_url: null })), { url: `${BASE}return/?r=failed` })));
  assert.match(pane(without, "failed"), /data-continue href="[^"]*" hidden>/);
  const ref = await text(await returnGet(byRef(one(status("waiting", { via: "ref" })), "&r=failed")));
  assert.ok(!pane(ref, "failed").includes("Continue to payment"));
});

test("no cookie and no reference, a tampered one, another site's or an expired token: the unknown page, never the checkout", async () => {
  const none = fake();
  for (const url of [`${BASE}return/`, `${BASE}return/?o=<script>`, `${BASE}return/?o=${"a".repeat(600)}`, `${BASE}return/?o=short`]) {
    const r = await returnGet(flow(none, { token: "", url }));
    assert.equal(r?.status, 200, url);
    const page = await text(r);
    assert.deepEqual(shown(page), ["unknown"], url);
    assert.ok(!page.includes("<script>") && !page.includes("aaaaaaaaaa"), url);
  }
  assert.equal(none.calls.length, 0, "a malformed reference is never sent on");
  for (const reply of [refused("checkout_expired"), status("none", { via: "ref" })]) {
    assert.deepEqual(shown(await text(await returnGet(byRef(one(reply))))), ["unknown"]);
    assert.deepEqual(shown(await text(await returnGet(flow(one(reply))))), ["unknown"]);
  }
});

test("the reference goes to Django as data beside the cookie's token", async () => {
  const f = one(status("waiting", { via: "ref" }));
  await returnGet(byRef(f));
  assert.deepEqual(f.calls[0].body, { host: "www.santetest.com", visitor_ip: "203.0.113.9", token: "", order_ref: REF });
});

test("cookie and reference name one order: a 303 to the clean address, keeping r=failed, whatever the state", async () => {
  for (const state of ["paid", "waiting", "expired", "under_review"]) {
    const r = await returnGet(flow(one(status(state)), { url: `${BASE}return/?o=${encodeURIComponent(REF)}` }));
    assert.equal(r?.status, 303, state);
    assert.equal(r?.headers.get("location"), RETURN, state);
  }
  const r = await returnGet(flow(one(status("waiting")), { url: `${BASE}return/?o=${encodeURIComponent(REF)}&r=failed` }));
  assert.equal(r?.headers.get("location"), `${RETURN}?r=failed`);
});

test("cookie names another order (via ref): rendered by reference, no redirect, even a bank state", async () => {
  const url = `${BASE}return/?o=${encodeURIComponent(REF)}`;
  const r = await returnGet(flow(one(status("under_review", { via: "ref" })), { url, cookie: ACCEPT }));
  assert.equal(r?.status, 200);
  assert.deepEqual(shown(await text(r)), ["mismatch"]);
});

test("an older backend (no via, package or retry_ok) does not break the page or claim the reference", async () => {
  const old: Reply = { status: 200, body: { payment_status: "paid", order_number: "PK-1001", pay_url: null } };
  const page = await text(await returnGet(flow(one(old), { url: `${BASE}return/?o=${encodeURIComponent(REF)}`, cookie: ACCEPT })));
  assert.deepEqual(shown(page), ["paid"]);
  assert.ok(!page.includes("meta-pixel"));
  assert.deepEqual(shown(await text(await returnGet(flow(one(old))))), ["paid"]);
  const again = await returnPost(flow(one({ status: 200, body: { payment_status: "expired", order_number: "PK-1001", pay_url: null } })), { action: "again" });
  assert.equal(again?.headers.get("location"), null);
});

test("bank transfer states with a cookie still go to onboarding", async () => {
  for (const state of ["under_review", "needs_attention"]) {
    assert.equal((await returnGet(flow(one(status(state)))))?.headers.get("location"), "/funnel/membership-pack/onboarding/", state);
  }
});

test("API busy: the confirming page, which keeps checking", async () => {
  for (const f of [flow(one({ status: 500, body: {} })), byRef(one(refused("rate_limited", 429)))]) {
    const page = await text(await returnGet(f));
    assert.deepEqual(shown(page), ["waiting"]);
    assert.ok(page.includes('data-poll="1"'));
  }
});

test("confirming, failed and expired keep checking; the others do not", async () => {
  for (const [state, poll] of [["waiting", "1"], ["expired", "1"], ["paid", "0"], ["mismatch", "0"], ["not_accepted", "0"], ["no_invoice", "0"], ["none", "0"]]) {
    assert.ok((await text(await returnGet(flow(one(status(state)))))).includes(`data-poll="${poll}"`), state);
  }
});

/* ---- Try again ---------------------------------------------------------------------------------------------------- */

test("Try again: recheck, and only retry_ok opens the checkout, with the same package", async () => {
  for (const pkg of PACKAGES) {
    const want = `/funnel/membership-pack/checkout/${pkg === "regular" ? "" : `?package=${pkg}`}`;
    for (const via of ["token", "ref"]) {
      const f = one(status("expired", { via, package: pkg, retry_ok: true }));
      const r = await returnPost(via === "ref" ? byRef(f) : flow(f), { action: "again" });
      assert.equal(r?.status, 303, `${pkg} ${via}`);
      assert.equal(r?.headers.get("location"), want, `${pkg} ${via}`);
      assert.equal(f.calls[0].body.recheck, true);
      assert.equal(f.calls[0].body.retry, undefined);
      if (via === "token") assert.match(r!.headers.get("set-cookie") ?? "", /no_checkout=;.*Max-Age=0/, "the used token is dropped");
    }
  }
});

test("Try again never opens a checkout on an unconfirmed answer", async () => {
  const stays = await returnPost(byRef(one(status("expired", { via: "ref" }))), { action: "again" });
  assert.equal(stays?.headers.get("location"), null);
  const page = await text(stays);
  assert.deepEqual(shown(page), ["expired"]);
  assert.ok(page.includes("Please try again shortly."));
  for (const state of ["paid", "waiting", "mismatch"]) {
    const r = await returnPost(byRef(one(status(state, { via: "ref", retry_ok: true }))), { action: "again" });
    assert.equal(r?.headers.get("location"), null, state);
    assert.deepEqual(shown(await text(r)), [WANT[state]], state);
    assert.equal((await returnPost(flow(one(status(state, { retry_ok: true }))), { action: "again" }))?.headers.get("location"), RETURN, state);
  }
  const busy = await returnPost(flow(one(refused("rate_limited", 429))), { action: "again" });
  assert.equal(busy?.status, 429);
  assert.ok((await text(busy)).includes("Please try again shortly."));
  const none = fake();
  assert.equal((await returnPost(flow(none, { token: "" }), { action: "again" }))?.headers.get("location"), RETURN);
  assert.equal((await returnPost(flow(none, { token: "" }), { action: "retry" }))?.headers.get("location"), RETURN);
  assert.equal(none.calls.length, 0);
  assert.equal((await returnPost(flow(one(refused("checkout_expired"))), { action: "retry" }))?.headers.get("location"), RETURN);
});

/* The answer came by reference and the browser also holds the checkout cookie of ANOTHER order. */
const REFERENCED = status("expired", { via: "ref", package: "sale_a", retry_ok: true });
const againWithCookie = async (own: Reply) => {
  const f = fake({ "checkout/payment-status": [REFERENCED, own] });
  const r = await returnPost(byRef(f, "", { token: TOKEN }), { action: "again" });
  assert.equal(f.calls.length, 2);
  assert.deepEqual(f.calls[1].body, { host: "www.santetest.com", visitor_ip: "203.0.113.9", token: TOKEN, recheck: true }, "the cookie's own order, no reference");
  return r!;
};

test("Try again by reference with another order's cookie: a finished or unknown cookie order opens the checkout and drops it", async () => {
  for (const own of [refused("checkout_expired"), status("none"), status("expired", { retry_ok: true, package: "sale_b" })]) {
    const r = await againWithCookie(own);
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), "/funnel/membership-pack/checkout/?package=sale_a", "the referenced order's package");
    assert.match(r.headers.get("set-cookie") ?? "", /no_checkout=;.*Max-Age=0/);
  }
});

test("Try again by reference with another order's cookie: any other cookie order is shown at the clean address and kept", async () => {
  /* "closed" is not a state of its own to this server: it arrives as expired without retry_ok, or as not_accepted. */
  for (const state of ["paid", "waiting", "no_invoice", "under_review", "needs_attention", "mismatch", "not_accepted", "expired"]) {
    const r = await againWithCookie(status(state));
    assert.equal(r.status, 303, state);
    assert.equal(r.headers.get("location"), RETURN, state);
    assert.equal(r.headers.get("set-cookie"), null, state);
  }
});

test("Try again by reference: the cookie's order cannot be read: the waiting pane, no checkout, the cookie kept", async () => {
  for (const [own, code] of [[{ status: 500, body: {} }, 200], [refused("rate_limited", 429), 429], [{ status: 404, body: {} }, 200]] as const) {
    const r = await againWithCookie(own);
    assert.equal(r.status, code);
    assert.equal(r.headers.get("location"), null);
    assert.equal(r.headers.get("set-cookie"), null);
    const page = await text(r);
    assert.deepEqual(shown(page), ["waiting"]);
    assert.ok(page.includes("Please try again shortly."));
    assert.ok(!page.includes('href="/funnel/membership-pack/checkout/"') && !page.includes("checkout/?package="));
  }
});

test("Try again by reference: the cookie's order is not read before the referenced one is expired with retry_ok", async () => {
  for (const reply of [status("expired", { via: "ref" }), status("paid", { via: "ref", retry_ok: true })]) {
    const f = one(reply);
    const r = await returnPost(byRef(f, "", { token: TOKEN }), { action: "again" });
    assert.equal(r?.headers.get("location"), null);
    assert.equal(r?.headers.get("set-cookie"), null);
    assert.equal(f.calls.length, 1);
  }
});

test("a form posted from the reference page (Origin null under no-referrer) is taken; another site's is not", () => {
  const req = (headers: Record<string, string>, o = `?o=${encodeURIComponent(REF)}`) => new Request(`${BASE}return/${o}`, { method: "POST", headers: { host: "www.santetest.com", ...headers } });
  assert.equal(returnPostAllowed(req({ origin: "null", "sec-fetch-site": "same-origin" })), true);
  assert.equal(returnPostAllowed(req({ origin: "null" })), true);
  assert.equal(returnPostAllowed(req({ origin: "https://www.santetest.com" }, "")), true);
  assert.equal(returnPostAllowed(req({ origin: "null", "sec-fetch-site": "cross-site" })), false);
  assert.equal(returnPostAllowed(req({ origin: "null" }, "")), false);
  assert.equal(returnPostAllowed(req({ origin: "https://evil.example" })), false);
  assert.equal(returnPostAllowed(req({})), false);
});

/* ---- pay/ --------------------------------------------------------------------------------------------------------- */

test("pay/ never goes to the checkout or, for a Xendit order, to onboarding", async () => {
  assert.equal((await payGet(flow(fake(), { token: "" })))?.headers.get("location"), RETURN);
  for (const reply of [status("paid"), status("expired"), status("mismatch"), refused("checkout_expired"), status("waiting", { pay_url: null })]) {
    assert.equal((await payGet(flow(one(reply))))?.headers.get("location"), RETURN);
  }
});

/* ---- the poll ------------------------------------------------------------------------------------------------------ */

test("the poll by reference: the token and reference go as data; no pay address, order or price comes back", async () => {
  const f = one(status("waiting", { via: "ref" }));
  const r = await returnStatus(flow(f, { token: "" }), REF);
  assert.equal(f.calls[0].body.order_ref, REF);
  assert.deepEqual(await r.json(), { state: "waiting", pay_url: "" });
  assert.deepEqual(await (await returnStatus(flow(one(status("under_review", { via: "ref" })), { token: "" }), REF)).json(), { state: "mismatch", pay_url: "" });
  assert.deepEqual(await (await returnStatus(flow(one(status("paid"))), REF)).json(), { state: "paid", pay_url: "", clean: true });
  const none = fake();
  assert.deepEqual(await (await returnStatus(flow(none, { token: "" }), "bad")).json(), { state: "none" });
  assert.equal(none.calls.length, 0);
});

/* ---- Meta Purchase ------------------------------------------------------------------------------------------------- */

const events = (page: string) => JSON.parse(page.match(/<script type="application\/json" id="no-meta">(.*?)<\/script>/)![1]).events;

test("Purchase on the success page: by cookie, paid, with consent, once per order by the server's answer", async () => {
  const f = fake({ "checkout/payment-status": [status("paid")], "meta/purchase": [PURCHASE] });
  const page = await text(await returnGet(flow(f, { cookie: ACCEPT })));
  assert.deepEqual(events(page), [{ name: "Purchase", id: "pur_pko_abc123", data: { value: 1388, currency: "PHP", content_ids: ["membership-pack"] } }]);
  assert.deepEqual(f.calls[1].body, { host: "www.santetest.com", visitor_ip: "203.0.113.9", token: TOKEN, consent: true });
  const again = fake({ "checkout/payment-status": [status("paid")], "meta/purchase": [{ status: 200, body: { first: false } }] });
  assert.ok(!(await text(await returnGet(flow(again, { cookie: ACCEPT })))).includes("no-meta"));
});

test("no Purchase by reference, without consent or before paid", async () => {
  for (const f of [
    byRef(one(status("paid", { via: "ref" })), "", { cookie: ACCEPT }),
    flow(one(status("paid"))), flow(one(status("waiting")), { cookie: ACCEPT }), flow(one(status("paid")), { cookie: ACCEPT, site: SITE }),
  ]) assert.ok(!(await text(await returnGet(f))).includes("no-meta"));
});

test("a page that can send a Purchase reloads once paid; others only switch", async () => {
  assert.ok((await text(await returnGet(flow(one(status("waiting")), { cookie: ACCEPT })))).includes('data-reload="1"'));
  assert.ok((await text(await returnGet(flow(one(status("waiting")))))).includes('data-reload="0"'));
  assert.ok((await text(await returnGet(byRef(one(status("waiting", { via: "ref" })), "", { cookie: ACCEPT })))).includes('data-reload="0"'));
});

test("busy on the first load: only a page that can send a Purchase reloads once paid", async () => {
  const busy = () => one({ status: 500, body: {} });
  const page = async (o: ObFlow) => { const p = await text(await returnGet(o)); assert.deepEqual(shown(p), ["waiting"]); return p; };
  assert.ok((await page(flow(busy(), { cookie: ACCEPT }))).includes('data-reload="1"'));
  for (const o of [flow(busy()), flow(busy(), { cookie: ACCEPT, site: SITE }), flow(busy(), { token: "", cookie: ACCEPT, url: `${BASE}return/?o=${encodeURIComponent(REF)}` }),
    byRef(busy(), "", { cookie: ACCEPT }), flow(busy(), { cookie: ACCEPT, url: `${BASE}return/?o=${encodeURIComponent(REF)}` }),
    flow(busy(), { cookie: ACCEPT, url: `${BASE}return/?o=bad` })]) {
    assert.ok((await page(o)).includes('data-reload="0"'));
  }
});

/* ---- headers ------------------------------------------------------------------------------------------------------- */

type Rule = { source: string; has?: { type: string; key: string }[]; headers: { key: string; value: string }[] };
const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };

test("next.config: the Pixel policy on the return path only; no-referrer when the address carries a reference", async () => {
  const rules = (await nextConfig.headers!()) as Rule[];
  const effective = (path: string, query: boolean, key: string) =>
    rules.filter((r) => pathToRegexp(r.source).test(path) && (!r.has || query)).flatMap((r) => r.headers).filter((h) => h.key === key).map((h) => h.value).at(-1);
  for (const path of [RETURN, RETURN.slice(0, -1)]) {
    assert.match(effective(path, false, "Content-Security-Policy")!, /script-src 'self' https:\/\/connect\.facebook\.net/);
    assert.equal(effective(path, false, "Referrer-Policy"), "strict-origin-when-cross-origin");
    assert.equal(effective(path, true, "Referrer-Policy"), "no-referrer");
    assert.equal(effective(path, true, "X-Frame-Options"), "DENY");
  }
  for (const path of [`${RETURN}status/`, "/funnel/membership-pack/checkout/pay/"]) assert.doesNotMatch(effective(path, false, "Content-Security-Policy")!, /facebook/);
});

/* ---- two hosts ----------------------------------------------------------------------------------------------------- */

test("a signed-in affiliate starts on the dash host and returns on the apex with no cookie: success by reference", async () => {
  const start = fake({
    "checkout/contact": [{ status: 200, body: { token: TOKEN, expires_at: "x" } }],
    "checkout/state": [{ status: 200, body: { needs_code: false, mobile: "09171234567", verified: false, expires_at: "x" } }],
    "checkout/place": [{ status: 200, body: { order_number: "PK-1001", replay: false, pay_url: INVOICE } }],
  });
  const asked: Flow = {
    site: SHOP, pack: PACK, host: "dash.twcako.com", visitor_ip: "", token: "", calls: { env, fetchImpl: start.fetchImpl, log: () => {} },
    request: new Request("https://dash.twcako.com/funnel/membership-pack/checkout/"),
    affiliate: { full_name: "Ana Reyes", mobile: "09171234567", email: "ana@example.test", member_token: "M".repeat(43) },
  } as unknown as Flow;
  const placed = await checkoutPost(asked, { action: "contact", submit_key: "k".repeat(16), pay_method: "xendit", enrollment_authorized: "1", agree: "1" }, null);
  assert.equal(placed?.headers.get("location"), "/funnel/membership-pack/checkout/pay/");
  const back = one(status("paid", { via: "ref", package: "sale_a" }));
  const r = await returnGet(flow(back, { token: "", host: "twcako.com", url: `https://twcako.com${RETURN}?o=${encodeURIComponent(REF)}` }));
  assert.equal(r?.status, 200);
  const page = await text(r);
  assert.deepEqual(shown(page), ["paid"]);
  for (const own of ["Ana", "Reyes", "09171234567".slice(2) + "\"", "ana@example.test", "PK-1001"]) assert.ok(!pane(page, "paid").includes(own), own);
  assert.ok(!page.includes("ana@example.test") && !page.includes("Ana Reyes") && !page.includes("PK-1001"));
});

/* ---- the member Home ------------------------------------------------------------------------------------------------ */

test("member Home: Try again on an unpaid order keeps its package", () => {
  const panels = (pkg?: string): string => homePanels({
    pack: { order_number: "PK-1", payment_status: "xendit_expired", payment_label: "Not paid", method_label: "Xendit", price_centavos: 138800, tone: "bad", benefits_off: true, pay_url: "", lock: null, proofs: [], ...(pkg ? { package: pkg } : {}) } as MemberPack,
    registration: null, card: null, errors: { error_message: "", field_errors: {} }, posted: {},
  } as unknown as HomePanels).value;
  assert.ok(panels("sale_a").includes('href="/funnel/membership-pack/checkout/?package=sale_a">Try again'));
  assert.ok(panels("sale_b").includes('href="/funnel/membership-pack/checkout/?package=sale_b">Try again'));
  assert.ok(panels("regular").includes('href="/funnel/membership-pack/checkout/">Try again'));
  assert.ok(panels().includes('href="/funnel/membership-pack/checkout/">Try again'));
});

/* ---- js/pack-return.js in a fake browser ---------------------------------------------------------------------------- */

const SCRIPT = readFileSync(new URL("../public/assets/sante/js/pack-return.js", import.meta.url), "utf8");

function browser(attrs: Record<string, string>, start: string) {
  /* The order box's skeleton. Setting innerHTML fails the test: values go in as text only. */
  const rows = ["package", "amount", "order", "when"].map((key) => {
    const value = { textContent: "", set innerHTML(_: string) { throw new Error("innerHTML"); } };
    return { key, hidden: true, value, getAttribute: () => key, querySelector: () => value };
  });
  const box = { hidden: true, querySelectorAll: () => rows };
  const note = { hidden: false };
  const panes = ["waiting", "paid", "failed", "expired", "mismatch", "not_accepted", "no_invoice", "unknown"].map((n) => ({ name: n, hidden: n !== start, getAttribute: () => n }));
  const link = { hidden: false };
  const all: Record<string, string> = { "data-status-path": `${RETURN}status/`, "data-onboarding-path": "/funnel/membership-pack/onboarding/", "data-return-path": RETURN, "data-poll": "1", "data-failed": "0", "data-reload": "0", ...attrs };
  const root = { getAttribute: (n: string) => all[n] ?? null, querySelectorAll: () => panes, querySelector: (s: string) => (s === "[data-paid-box]" ? box : s === "[data-error]" ? note : link) };
  const sent: { method: string; url: string; body: string | null }[] = [];
  const queue: unknown[] = [];
  const delays: number[] = [];
  let timer: (() => void) | null = null;
  const moves: string[] = [];
  const listeners: Record<string, () => void> = {};
  const document = { visibilityState: "visible", getElementById: () => root, addEventListener: (n: string, fn: () => void) => { listeners[n] = fn; } };
  class XHR {
    method = ""; url = ""; responseText = ""; onload = () => {}; onerror = () => {}; ontimeout = () => {};
    open(m: string, u: string) { this.method = m; this.url = u; }
    setRequestHeader() {}
    send(body: string | null = null) {
      sent.push({ method: this.method, url: this.url, body });
      const answer = queue.shift();
      if (answer === undefined) { this.onerror(); return; }
      this.responseText = JSON.stringify(answer); this.onload();
    }
  }
  const location = { set href(v: string) { moves.push(v); }, replace: (v: string) => moves.push(v) };
  vm.runInNewContext(SCRIPT, {
    document, window: { location }, XMLHttpRequest: XHR, encodeURIComponent,
    setTimeout: (fn: () => void, ms: number) => { delays.push(ms); timer = fn; return 1; }, clearTimeout: () => { timer = null; },
  });
  return {
    sent, delays, moves, link, listeners, queue, document, box, note,
    filled: () => Object.fromEntries(rows.filter((r) => !r.hidden).map((r) => [r.key, r.value.textContent])),
    shown: () => panes.filter((p) => !p.hidden).map((p) => p.name),
    tick(answer?: unknown) { if (timer && answer !== undefined) queue.push(answer); const fn = timer; timer = null; fn?.(); return !!fn; },
  };
}

test("script: polls every 3 seconds at first, then slower, and stops", () => {
  const b = browser({}, "waiting");
  let n = 0;
  while (b.tick({ state: "waiting", pay_url: INVOICE }) && n < 500) n += 1;
  assert.ok(n > 10 && n < 100, `bounded: ${n}`);
  assert.equal(b.delays[0], 3000);
  assert.ok(b.delays.at(-1)! >= 30000);
  assert.deepEqual(b.shown(), ["waiting"]);
  b.queue.push({ state: "paid" });
  b.listeners.visibilitychange();
  assert.deepEqual(b.shown(), ["paid"], "checks again when the tab is seen");
});

test("script: failed stays while waiting and turns to success by itself, without leaving the page", () => {
  const b = browser({ "data-failed": "1" }, "failed");
  b.tick({ state: "waiting", pay_url: INVOICE });
  assert.deepEqual(b.shown(), ["failed"]);
  b.tick({ state: "paid" });
  assert.deepEqual(b.shown(), ["paid"]);
  assert.deepEqual(b.moves, []);
  assert.equal(b.tick(), false, "no more checks");
});

test("script: expired turns to success when a payment lands", () => {
  const b = browser({}, "expired");
  b.tick({ state: "expired" });
  assert.deepEqual(b.shown(), ["expired"]);
  b.tick({});
  b.tick();
  assert.deepEqual(b.shown(), ["expired"], "no answer keeps the pane");
  b.tick({ state: "paid" });
  assert.deepEqual(b.shown(), ["paid"]);
});

test("script: a Pixel page reloads the clean address once when paid", () => {
  const b = browser({ "data-reload": "1" }, "waiting");
  b.tick({ state: "paid" });
  assert.deepEqual(b.moves, [RETURN]);
  assert.equal(b.tick(), false);
});

test("script: by reference it posts the reference in the body, never in the address", () => {
  const b = browser({ "data-o": REF }, "waiting");
  b.tick({ state: "waiting" });
  assert.deepEqual(b.sent[0], { method: "POST", url: `${RETURN}status/`, body: `o=${encodeURIComponent(REF)}` });
  b.tick({ state: "paid", clean: true });
  assert.deepEqual(b.moves, [RETURN]);
});

test("script: a bank state goes to onboarding, as before", () => {
  const b = browser({}, "waiting");
  b.tick({ state: "under_review" });
  assert.deepEqual(b.moves, ["/funnel/membership-pack/onboarding/"]);
});

/* ---- the order box of the success page (PROMO-SUCCESS-PAGE-REDESIGN) ----------------------------------------------- */

const ORDER = "PK-20261229-0042";
const paidInfo = (o: Record<string, unknown> = {}) => ({ package_name: "Package A \u00B7 3 Boxes Sant\u00E9 Barley 10's", amount_centavos: 138800, order_number: ORDER, paid_at: "2026-12-29T07:45:10.123456+00:00", ...o });
const withPaid = (state: string, paid: unknown, x: Extra = {}): Reply => {
  const reply = status(state, x);
  (reply.body as Record<string, unknown>).paid = paid;
  return reply;
};
const PACKS = [
  ["regular", "Sant\u00E9 Membership Package \u00B7 2 Boxes With Stevia, 20 Sachets", 148800, "Sante Membership Package \u00B7 2 Boxes With Stevia, 20 Sachets", "\u20B11,488.00"],
  ["sale_a", "Package A \u00B7 3 Boxes Sant\u00E9 Barley 10's", 138800, "Package A \u00B7 3 Boxes Sante Barley 10&#x27;s", "\u20B11,388.00"],
  ["sale_b", "Package B \u00B7 1 Canister with Stevia", 168800, "Package B \u00B7 1 Canister with Stevia", "\u20B11,688.00"],
] as const;
/** The box's rows as the page shows them: label and value. */
const boxRows = (page: string) => Object.fromEntries([...pane(page, "paid").matchAll(/<div data-paid-row="[a-z]+"><dt>([^<]*)<\/dt><dd>([^<]*)<\/dd><\/div>/g)].map((m) => [m[1], m[2]]));
const pages = (reply: Reply, via: "token" | "ref", o: Parameters<typeof flow>[1] = {}) => returnGet(via === "ref" ? byRef(one(reply), "", o) : flow(one(reply), o));

test("box: every package, by cookie and by reference, four rows from the server's answer", async () => {
  for (const [pkg, name, centavos, shownName, amount] of PACKS) {
    for (const via of ["token", "ref"] as const) {
      const page = await text(await pages(withPaid("paid", paidInfo({ package_name: name, amount_centavos: centavos }), { via, package: pkg }), via));
      assert.deepEqual(boxRows(page), { Package: shownName, "Amount paid": amount, "Order no.": ORDER, "Date and time paid": "December 29, 2026, 3:45 PM" }, `${pkg} ${via}`);
      assert.ok(!pane(page, "paid").includes(" hidden"), `${pkg} ${via}: nothing hidden on a filled box`);
    }
  }
});

test("box: nothing from the address or a cookie", async () => {
  const page = await text(await returnGet(flow(one(status("paid")), { url: `${BASE}return/?amount=1&order_number=PK-EVIL&package_name=Evil`, cookie: "paid=PK-EVIL" })));
  assert.ok(!page.includes("PK-EVIL") && !page.includes("Evil") && !page.includes("data-paid-box"));
});

test("box: an old backend or a malformed answer gives no box at all, never empty rows", async () => {
  const bad = [undefined, null, "x", 5, [], {}, paidInfo({ package_name: "" }), paidInfo({ package_name: 7 }), paidInfo({ amount_centavos: "138800" }),
    paidInfo({ amount_centavos: 1.5 }), paidInfo({ amount_centavos: -1 }), paidInfo({ order_number: null }), paidInfo({ order_number: "  " })];
  for (const paid of bad) {
    for (const via of ["token", "ref"] as const) {
      const page = await text(await pages(withPaid("paid", paid, { via }), via));
      assert.deepEqual(shown(page), ["paid"], JSON.stringify(paid));
      assert.ok(!page.includes("data-paid") && !page.includes("Order no.") && !page.includes("Amount paid"), JSON.stringify(paid));
    }
    const json = await (await returnStatus(flow(one(withPaid("paid", paid))))).json();
    assert.deepEqual(json, { state: "paid", pay_url: "" }, JSON.stringify(paid));
  }
});

test("box: a missing or invalid paid_at leaves out only that row", async () => {
  for (const paid_at of [null, undefined, "", "yesterday", "2026-12-29", "2026-13-45T99:00:00Z", 1798530000]) {
    const page = await text(await returnGet(flow(one(withPaid("paid", paidInfo({ paid_at }))))));
    assert.deepEqual(Object.keys(boxRows(page)), ["Package", "Amount paid", "Order no."], String(paid_at));
    assert.ok(!page.includes("Date and time paid"), String(paid_at));
    const json = await (await returnStatus(flow(one(withPaid("paid", paidInfo({ paid_at })))))).json() as { paid: { when: string; order: string } };
    assert.equal(json.paid.when, "", String(paid_at));
    assert.equal(json.paid.order, ORDER);
  }
});

test("box: no value of it on any state that is not paid, even hidden or if the server sends one; the old words stay", async () => {
  const values = [ORDER, "1,388", "Barley", "December 29", "3:45"];
  for (const state of Object.keys(WANT).filter((s) => s !== "paid")) {
    for (const via of ["token", "ref"] as const) {
      const page = await text(await pages(withPaid(state, paidInfo(), { via }), via));
      for (const value of values) assert.ok(!page.includes(value), `${state} ${via} ${value}`);
      const json = JSON.stringify(await (await returnStatus(flow(one(withPaid(state, paidInfo(), { via }))), via === "ref" ? REF : undefined)).json());
      assert.ok(!json.includes("paid\":{"), `${state} ${via}`);
      for (const value of values) assert.ok(!json.includes(value), `${state} ${via} ${value}`);
      /* The skeleton the poll fills is empty and hidden. */
      assert.match(pane(page, "paid"), /data-paid-box hidden>/);
      assert.deepEqual(Object.values(boxRows(page)), []);
      assert.ok(!pane(page, "paid").includes("<dd></dd></div>") || pane(page, "paid").includes('data-paid-row="package" hidden'));
    }
  }
});

test("status answer: paid carries the same display strings as the page, by cookie and by reference", async () => {
  const want = { package: "Package A \u00B7 3 Boxes Sante Barley 10's", amount: "\u20B11,388.00", order: ORDER, when: "December 29, 2026, 3:45 PM" };
  assert.deepEqual(await (await returnStatus(flow(one(withPaid("paid", paidInfo()))))).json(), { state: "paid", pay_url: "", paid: want });
  assert.deepEqual(await (await returnStatus(flow(one(withPaid("paid", paidInfo(), { via: "ref" })), { token: "" }), REF)).json(), { state: "paid", pay_url: "", paid: want });
  assert.deepEqual(await (await returnStatus(flow(one(withPaid("paid", paidInfo()))), REF)).json(), { state: "paid", pay_url: "", paid: want, clean: true });
});

test("box: values are escaped", async () => {
  const page = await text(await returnGet(flow(one(withPaid("paid", paidInfo({ package_name: '<img src=x onerror="a()">', order_number: "<script>b</script>" }))))));
  assert.ok(!page.includes("<img src=x") && !page.includes("<script>b"));
  assert.ok(page.includes("&lt;img src=x onerror=&quot;a()&quot;&gt;") && page.includes("&lt;script&gt;b&lt;/script&gt;"));
});

test("box: its values are in no Meta event", async () => {
  const f = fake({ "checkout/payment-status": [withPaid("paid", paidInfo())], "meta/purchase": [PURCHASE] });
  const page = await text(await returnGet(flow(f, { cookie: ACCEPT })));
  const meta = page.match(/<script type="application\/json" id="no-meta">(.*?)<\/script>/)![1];
  for (const value of [ORDER, "Barley", "December"]) assert.ok(!meta.includes(value) && !JSON.stringify(f.calls[1].body).includes(value), value);
});

test("script: waiting to paid fills the box as text and hides a row without a value", () => {
  const b = browser({}, "waiting");
  b.tick({ state: "waiting", pay_url: INVOICE });
  assert.equal(b.box.hidden, true);
  b.tick({ state: "paid", paid: { package: "<b>P</b>", amount: "\u20B11,388.00", order: ORDER, when: "" } });
  assert.deepEqual(b.shown(), ["paid"]);
  assert.equal(b.box.hidden, false);
  assert.deepEqual(b.filled(), { package: "<b>P</b>", amount: "\u20B11,388.00", order: ORDER });
});

test("script: a paid answer without a box (old backend) shows success with the box hidden", () => {
  const b = browser({}, "waiting");
  b.tick({ state: "paid" });
  assert.deepEqual(b.shown(), ["paid"]);
  assert.equal(b.box.hidden, true);
  assert.deepEqual(b.filled(), {});
});

/* ---- Contact the store goes to the store's Facebook page (z8uq9n1hun, ruling CONTACT-BUTTON-TO-FACEBOOK) ----------- */

const FB = "https://www.facebook.com/technowealthcreators";
const OTHER_FB = "https://m.facebook.com/AnaStore-PH/";
const toPage = (url: string) => `href="${url}" target="_blank" rel="noopener noreferrer">Contact the store</a>`;
/** Every pane that says "Contact the store": the server's answer and the address that show it. */
const CONTACT_PANES = [["paid", "paid", ""], ["waiting", "waiting", ""], ["failed", "waiting", "?r=failed"], ["expired", "expired", ""], ["unknown", "none", ""], ["mismatch", "mismatch", ""], ["not_accepted", "not_accepted", ""]] as const;
/** The page's "Contact the store" links, as their attributes. */
const contactLinks = (html: string) => [...html.matchAll(/<a ([^>]*)>Contact the store<\/a>/g)].map((m) => m[1].replace(/^class="btn ghost" /, ""));

const BAD_LINKS = ["", "facebook.com/anas", "http://facebook.com/anas", "https://fb.com/anas", "https://web.facebook.com/anas", "https://facebook.com.evil.test/anas", "https://evil.test/facebook.com/anas",
    "https://user@facebook.com/anas", "https://facebook.com@evil.test/anas", "https://facebook.com:443/anas", "https://facebook.com/anas?ref=x", "https://facebook.com/anas#x", "https://facebook.com/",
    "https://facebook.com/anas//", "https://facebook.com/anas/about", "https://facebook.com/..", "https://facebook.com/.", "https://facebook.com/-", "https://facebook.com/ana_s", "https://facebook.com/ana%20s",
    "https://facebook.com/anas\n", " https://facebook.com/anas", "https://facebook.com/profile.php?id=1", "https://facebook.com/profile.php", "https://facebook.com/groups/1", "https://facebook.com/groups",
    "https://facebook.com/pages/Ana/1", "https://facebook.com/Pages", "https://facebook.com/people/Ana/1", "https://facebook.com/share/abc", "https://facebook.com/share", "https://facebook.com/sharer",
    "https://facebook.com/sharer.php", "https://facebook.com/story.php", "https://facebook.com/permalink.php", "https://facebook.com/watch", "https://facebook.com/events",
    ...["messages", "dialog", "business", "settings", "home", "ads", "policies", "policy", "notifications", "friends", "bookmarks", "legal", "privacy", "plugins", "tr", "l",
      "about", "terms", "me", "recover", "checkpoint", "saved", "games", "Messages"].map((path) => `https://facebook.com/${path}`),
  "javascript:alert(1)", "javascript://facebook.com/anas", "https://www.facebook.com/anas/?ref=x", "https://facebook.com/anas/posts/1", "http://www.facebook.com/technowealthcreators"];

test("facebookPageUrl: the saved address itself, only for a plain Page address on a Facebook host", () => {
  for (const link of [FB, OTHER_FB, "https://facebook.com/anas.store", "https://www.facebook.com/123456789"]) assert.equal(facebookPageUrl(link), link);
  for (const link of BAD_LINKS) assert.equal(facebookPageUrl(link), "", link);
});

test("Contact the store: every one of the seven panes links the saved Facebook page, in a new tab", async () => {
  for (const [name, state, query] of CONTACT_PANES) {
    const page = await retPage(state, { ...SHOP, facebook_url: FB }, `${BASE}return/${query}`);
    assert.deepEqual(shown(page), [name]);
    const body = pane(page, name);
    assert.ok(body.includes(toPage(FB)), name);
    assert.equal(contactLinks(body).length, 1, name);
    assert.deepEqual([...new Set(contactLinks(page))], [`href="${FB}" target="_blank" rel="noopener noreferrer"`], `${name}: and in every hidden pane`);
    assert.equal(contactLinks(page).length, 7, name);
    assert.ok(!page.includes("m.me") && !page.includes("Message the store") && !page.includes("#store-contact"), name);
  }
});

test("Contact the store: another store's page shows that store's address only", async () => {
  const page = await retPage("paid", { ...SHOP, facebook_url: OTHER_FB });
  assert.ok(pane(page, "paid").includes(toPage(OTHER_FB)));
  assert.equal(contactLinks(page).length, 7);
  assert.ok(!page.includes("technowealthcreators"));
});

test("Contact the store: a Facebook page counts with no email or mobile", async () => {
  for (const [name, state, query] of CONTACT_PANES) {
    const page = await retPage(state, { ...SITE, facebook_url: FB }, `${BASE}return/${query}`);
    assert.ok(pane(page, name).includes(toPage(FB)), name);
    assert.ok(!pane(page, name).includes("<p>Contact the store.</p>"), name);
  }
});

test("Contact the store: a bad saved link is as no link: the footer jump, or words only", async () => {
  for (const link of ["", ...BAD_LINKS]) {
    const page = await retPage("paid", { ...SHOP, facebook_url: link });
    assert.deepEqual([...new Set(contactLinks(page))], ['href="#store-contact"'], link);
    assert.equal(contactLinks(page).length, 7, link);
    const bare = await retPage("paid", { ...SITE, facebook_url: link });
    assert.equal(contactLinks(bare).length, 0, link);
    assert.ok(pane(bare, "paid").includes("<p>Contact the store.</p>") && pane(bare, "waiting").includes("no code? Contact the store."), link);
  }
});

test("Contact the store: by reference, no order reference in the link, and no referrer leaves the page", async () => {
  const page = await text(await returnGet(byRef(one(status("expired", { via: "ref" })), "", { site: { ...SHOP, facebook_url: FB } })));
  assert.deepEqual([...new Set(contactLinks(page))], [`href="${FB}" target="_blank" rel="noopener noreferrer"`]);
  assert.ok(pane(page, "expired").includes(toPage(FB)));
  for (const link of contactLinks(page)) assert.ok(!link.includes(REF.slice(0, 20)) && link.includes("noreferrer"));
  const rules = (await nextConfig.headers!()) as Rule[];
  assert.ok(rules.some((r) => r.has && pathToRegexp(r.source).test(RETURN) && r.headers.some((h) => h.key === "Referrer-Policy" && h.value === "no-referrer")));
});

test("Contact the store: the pane the poll opens holds the right link", async () => {
  const page = await retPage("waiting", { ...SHOP, facebook_url: FB });
  assert.deepEqual(shown(page), ["waiting"]);
  for (const state of ["paid", "expired", "mismatch", "not_accepted"]) {
    const b = browser({}, "waiting");
    b.tick({ state });
    assert.deepEqual(b.shown(), [state]);
    assert.ok(pane(page, b.shown()[0]).includes(toPage(FB)), state);
  }
});

/* ---- the contact button on the failed, expired and checking panes (z8uq9n1hun) --------------------------------------- */

const BUTTON_PANES = ["failed", "expired", "mismatch", "not_accepted"] as const;
const OTHER_PANES = ["waiting", "unknown", "no_invoice"] as const;
const paidHelp = (page: string) => pane(page, "paid").match(/<div class="pp-paid-help">\s*<p>[^<]*<\/p>\s*([\s\S]*?)\s*<\/div>\s*<\/div>\s*$/)![1];
const retPage = async (state: string, site: typeof SITE, url = `${BASE}return/`) => text(await returnGet(flow(one(status(state)), { site, url })));
const STORES = [
  ["Facebook", { ...SHOP, facebook_url: FB }, /<a class="btn ghost" href="https:\/\/www\.facebook\.com\/technowealthcreators" target="_blank" rel="noopener noreferrer">Contact the store<\/a>/],
  ["contacts only", { ...SHOP, facebook_url: "" }, /<a class="btn ghost" href="#store-contact">Contact the store<\/a>/],
] as const;

for (const [label, site, button] of STORES) {
  test(`${label}: failed, expired, checking and not accepted carry the success page's button, under the main one`, async () => {
    const page = await retPage("paid", site);
    for (const name of BUTTON_PANES) {
      const body = pane(page, name);
      const wrapped = body.match(/<div class="pp-pay-help">([\s\S]*?)<\/div>/);
      assert.ok(wrapped, name);
      assert.match(wrapped[1], button, name);
      assert.equal(wrapped[1], paidHelp(page), `${name}: the same button as the success page`);
      assert.equal(body.split('class="btn ghost"').length, 2, `${name}: one button`);
      assert.ok(body.trimEnd().endsWith(wrapped[0]), `${name}: the button is last`);
    }
    assert.ok(pane(page, "failed").indexOf("data-continue") < pane(page, "failed").indexOf("pp-pay-help"));
    assert.ok(pane(page, "expired").indexOf("Try again with the same package") < pane(page, "expired").indexOf("pp-pay-help"));
  });
}

test("neither Facebook nor contacts: no button, no wrapper, no repeated sentence; the success page is as before", async () => {
  const page = await retPage("paid", { ...SITE, facebook_url: "" });
  for (const name of BUTTON_PANES) {
    const body = pane(page, name);
    assert.ok(!body.includes("pp-pay-help") && !body.includes("btn ghost") && !body.includes("<p>Contact the store.</p>"), name);
    assert.equal(body.match(/contact the store/gi)?.length, 1, `${name}: the words once`);
  }
  assert.equal(paidHelp(page), "<p>Contact the store.</p>");
});

test("the button leaves every existing word of those panes as it was", async () => {
  const bare = await retPage("paid", { ...SITE, facebook_url: "" });
  for (const [, site] of STORES) {
    const page = await retPage("paid", site);
    for (const name of BUTTON_PANES) {
      assert.equal(pane(page, name).replace(/\s*<div class="pp-pay-help">[\s\S]*?<\/div>/, "").trim(), pane(bare, name).trim(), name);
    }
  }
});

test("a waiting page already holds the button in the hidden panes the poll can open", async () => {
  const page = await retPage("waiting", STORES[0][1]);
  assert.deepEqual(shown(page), ["waiting"]);
  for (const name of BUTTON_PANES) {
    assert.match(page, new RegExp(`<div data-state="${name}" hidden>`), name);
    assert.ok(pane(page, name).includes(toPage(FB)), name);
  }
});

test("by reference: those panes carry the button too", async () => {
  const page = await text(await returnGet(byRef(one(status("expired", { via: "ref" })), "", { site: STORES[0][1] })));
  for (const name of BUTTON_PANES) assert.ok(pane(page, name).includes(toPage(FB)), name);
});

test("the waiting, not found and not available panes get no button", async () => {
  for (const [, site] of STORES) {
    const page = await retPage("paid", site);
    for (const name of OTHER_PANES) {
      const body = pane(page, name);
      assert.ok(!body.includes("pp-pay-help") && !body.includes("btn ghost"), name);
    }
  }
});

test("the not accepted pane holds no link, form or button beside the contact button", async () => {
  for (const [, site] of STORES) {
    const beside = pane(await retPage("not_accepted", site), "not_accepted").replace(/<div class="pp-pay-help">[\s\S]*?<\/div>/, "");
    for (const tag of ["<a ", "<form", "<button"]) assert.ok(!beside.includes(tag), tag);
  }
});

/* ---- the error note above the panes -------------------------------------------------------------------------------- */

test("script: the poll turning to success hides the error note; every other state leaves it", () => {
  for (const state of ["waiting", "expired", "mismatch", "not_accepted", "no_invoice"]) {
    const b = browser({}, "waiting");
    b.tick({ state });
    assert.equal(b.note.hidden, false, state);
  }
  const b = browser({}, "waiting");
  b.tick({ state: "paid" });
  assert.equal(b.note.hidden, true);
});

test("the error note: on the server's other panes as before, never on a paid page", async () => {
  const busy = await text(await returnPost(flow(one(refused("rate_limited", 429))), { action: "again" }));
  assert.ok(busy.includes('<div class="note bad" role="alert" data-error>Please try again shortly.</div>'));
  const model = { pane: "paid" as const, error_message: "Please try again shortly.", failed: false, ref: "", byRef: false, canPay: false, reload: false };
  const page = returnDocument(packContext(SHOP, PACK, new Date("2026-12-29T00:00:00Z")), model).value;
  assert.ok(!page.includes("Please try again shortly.") && !page.includes("data-error"));
});
