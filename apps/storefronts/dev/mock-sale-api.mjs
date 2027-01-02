/* LOCAL PREVIEW ONLY (ClickUp z8uq9mnkt3). A stand-in for the Django storefront API, for looking at the Upgrade Sale page and the
   checkout's package choice before the backend task (z8uq9mnkt1) is merged. It is not imported by the app, not built, and never
   deployed. It answers just what those pages read:
     GET  /storefront/v1/site/   GET /storefront/v1/pack/   POST visit, checkout/check|contact|state|place
   The sale is open or ended by the SALE env var ("open", the default, or "ended"), or at run time by
     GET /__mock/sale?state=open|ended      and      GET /__mock/last   (the last place form's fields, no files).
   The January 2027 pack change (ClickUp z8uq9mywgt): CONTENTS env ("canister_shaker", "boxes" or "none" for an older API, the default), or
     GET /__mock/contents?is=canister_shaker|boxes|none. A place that says it showed another pack answers 409 offer_changed. The onboarding
     state answers an order of the pack now on offer (open /funnel/membership-pack/onboarding/ after placing).
   Usage:  MOCK_SECRET=<32+ characters> [SALE=ended] [PORT=8032] node dev/mock-sale-api.mjs
   Then run the storefronts with STOREFRONT_API_BASE=http://127.0.0.1:8032 and the same value as STOREFRONT_SERVER_SECRET. */
import http from "node:http";

const SECRET = process.env.MOCK_SECRET || "";
if (SECRET.length < 32) {
  console.error("Set MOCK_SECRET to at least 32 characters (use the same value as STOREFRONT_SERVER_SECRET).");
  process.exit(1);
}
const PORT = Number(process.env.PORT || 8032);
let state = process.env.SALE === "ended" ? "ended" : "open";
let last = {};
let contents = process.env.CONTENTS || "none";
const CANISTER_ITEM = "Santé Membership Package · 1 Canister with Stevia (200g) + FREE Shaker";

const site = {
  id: "site_mock", template: "sante", display_name: "Demo Store", accent_color: "#0a7d3c", facebook_url: "", instagram_url: "", tiktok_url: "",
  business: { registered_name: "Demo Store Trading", tin: "", dti_business_number: "1234567", contact_email: "hello@demo-store.example.test", contact_mobile: "09171234567", has_seal: false },
  distributor: { name: "Demo Store", mobile: "+639171234567", has_photo: false },
  policy_links: [{ label: "Terms & Conditions", path: "/terms-and-conditions/" }, { label: "Privacy & Cookie Policy", path: "/privacy-policy/" }],
  free_shipping_banner: false, meta_pixel_id: "", custom_host: "",
};

function pack() {
  const answer = salePack();
  if (contents === "none") return answer;
  if (contents !== "canister_shaker") return { ...answer, contents };
  const regular = { code: "regular", item: CANISTER_ITEM, price_centavos: 148800, retail_centavos: 280000 };
  return { ...answer, contents, packages: [regular], sale: { open: false, ends_at: "2027-01-01T00:00:00+08:00" } };
}

function salePack() {
  const base = {
    price_centavos: 148800, currency: "PHP", available: true,
    agreement: { id: 7, label: "v1.0", effective_date: "2026-11-03" },
    payment_accounts: [{ id: "acct_1", kind: "bank", account_type: "savings", provider_name: "BDO", account_name: "Demo Store", account_number: "0012 3456", account_number_last4: "3456", has_qr: false }],
    methods: { direct: true, xendit: false },
  };
  const regular = { code: "regular", item: "Santé Membership Package · 2 Boxes With Stevia, 20 Sachets", price_centavos: 148800, retail_centavos: null };
  if (state === "ended") return { ...base, packages: [regular], sale: { open: false, ends_at: "2027-01-01T00:00:00+08:00" } };
  /* Open: the real end instant is fixed; for a countdown that moves, END_IN_SECONDS sets a near one. */
  const ends = process.env.END_IN_SECONDS ? new Date(Date.now() + Number(process.env.END_IN_SECONDS) * 1000).toISOString() : "2027-01-01T00:00:00+08:00";
  return {
    ...base,
    packages: [regular,
      { code: "sale_a", item: "Package A · 3 Boxes Santé Barley 10's", price_centavos: 138800, retail_centavos: 222000 },
      { code: "sale_b", item: "Package B · 1 Canister with Stevia", price_centavos: 168800, retail_centavos: 280000 }],
    sale: { open: true, ends_at: ends },
  };
}

const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/__mock/sale") { state = url.searchParams.get("state") === "ended" ? "ended" : "open"; return json(res, 200, { state }); }
  if (url.pathname === "/__mock/contents") { contents = url.searchParams.get("is") || "none"; return json(res, 200, { contents }); }
  if (url.pathname === "/__mock/last") return json(res, 200, last);
  if (req.headers.authorization !== `Bearer ${SECRET}`) return json(res, 401, {});
  const route = url.pathname.replace("/storefront/v1/", "").replace(/\/$/, "");
  if (req.method === "GET" && route === "site") return json(res, 200, site);
  if (req.method === "GET" && route === "pack") return json(res, 200, pack());
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  if (route === "visit") return json(res, 200, { ref: "mockref0123456789" });
  if (route === "checkout/check") return json(res, 200, { errors: {} });
  if (route === "checkout/contact") return json(res, 200, { token: "T".repeat(43), expires_at: "2026-12-02T12:00:00Z" });
  if (route === "checkout/state") return json(res, 200, { needs_code: false, mobile: "0917 123 4567", verified: true, expires_at: "2026-12-02T12:00:00Z" });
  if (route === "checkout/place") {
    const form = await new Response(raw, { headers: { "content-type": req.headers["content-type"] || "" } }).formData();
    last = {}; for (const [k, v] of form.entries()) last[k] = typeof v === "string" ? v : "(file)";
    if (last.contents && contents !== "none" && last.contents !== contents) return json(res, 409, { error: { code: "offer_changed", message: "The package changed." } });
    const sale = last.package === "sale_a" || last.package === "sale_b";
    if (sale && state === "ended") return json(res, 409, { error: { code: "sale_ended", message: "The Upgrade Sale ended on December 31. The Membership Pack is ₱1,488." } });
    return json(res, 200, { order_number: "MOCK-0001", replay: false, pay_url: "" });
  }
  /* The pay-return page (open /funnel/membership-pack/checkout/return/ after placing): an expired payment of the last order, with its funnel, so "Try again" can be tried. */
  if (route === "checkout/payment-status") {
    return json(res, 200, { payment_status: "expired", order_number: "MOCK-0001", pay_url: null, via: "token", package: last.package || "regular", funnel: last.funnel || "", retry_ok: true, paid: null });
  }
  if (route === "onboarding/state") {
    return json(res, 200, { step: "address", order_number: "MOCK-0001", buyer_first_name: "Juan", package: "regular", price_centavos: 148800,
      item: contents === "canister_shaker" ? CANISTER_ITEM : "Santé Membership Package · 2 Boxes With Stevia, 20 Sachets", contents: contents === "canister_shaker" ? contents : "boxes", payment_method_label: "Bank transfer" });
  }
  return json(res, 404, {});
}).listen(PORT, "127.0.0.1", () => console.log(`mock sale API on http://127.0.0.1:${PORT} (sale ${state})`));
