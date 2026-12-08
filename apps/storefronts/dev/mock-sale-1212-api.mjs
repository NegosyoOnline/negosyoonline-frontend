/* LOCAL PREVIEW ONLY (ClickUp z8uq9mr0fk). A stand-in for the Django storefront API, for looking at /12-12-mega-sale/ before the backend branch is available. It is not imported by the app,
   not built and never deployed. It follows the BILLING Supervisor's API-CONTRACT.md: GET site/, POST sale-1212/{state,quote,orders/place,orders/<id>/pay}/.
   Usage:  MOCK_SECRET=<32+ characters> [PHASE=before|during|after] [PORT=8033] node dev/mock-sale-1212-api.mjs
   The Home's reads (member/me, pack, orders, notices) are answered for any member cookie. Who is asking is the member cookie's value: none = signed out, starting "elig" = eligible, "aff" = affiliate, "nomember" = not a member (16+ characters, as the cookie reader needs).
   Run time:  GET /__mock/set?phase=before|during|after&soldout=SALE1212-B  and  GET /__mock/last (the last place form). The storefront then runs with STOREFRONT_API_BASE=http://127.0.0.1:8033
   and the same value as STOREFRONT_SERVER_SECRET. */
import http from "node:http";

const SECRET = process.env.MOCK_SECRET || "";
if (SECRET.length < 32) { console.error("Set MOCK_SECRET to at least 32 characters."); process.exit(1); }
const PORT = Number(process.env.PORT || 8033);
let phase = process.env.PHASE || "during";
let soldOut = new Set();
let last = {};

const site = {
  id: "site_mock", template: "sante", display_name: "Santé", accent_color: "#0a7d3c", facebook_url: "", instagram_url: "", tiktok_url: "",
  business: { registered_name: "Demo Store Trading", tin: "", dti_business_number: "1234567", contact_email: "hello@demo-store.example.test", contact_mobile: "09171234567", has_seal: false },
  distributor: { name: "Demo Store", mobile: "+639171234567", has_photo: false },
  policy_links: [{ label: "Terms & Conditions", path: "/terms-and-conditions/" }, { label: "Privacy & Cookie Policy", path: "/privacy-policy/" }],
  free_shipping_banner: false, meta_pixel_id: process.env.PIXEL || "", custom_host: "", owner_username: "",
};
const CAN = { code: "SPHN01005", name: "Santé Barley Canister with Stevia (200g)", image_url: "/assets/sante/img/upgrade-package-b-640.webp" };
const BOX = { code: "SPHN01001", name: "Santé Barley Powder 10's", image_url: "/assets/sante/img/upgrade-package-a-640.webp" };
const BUNDLES = [
  { id: "SALE1212-A", label: "Bundle A", name: "Canister Duo Pack", description: "2 Canisters (200g each)", components: [{ ...CAN, qty: 2 }], retail_centavos: 560000, price_centavos: 168000, savings_centavos: 392000 },
  { id: "SALE1212-B", label: "Bundle B", name: "SB 10's Value Pack", description: "8 Boxes of SB 10's", components: [{ ...BOX, qty: 8 }], retail_centavos: 592000, price_centavos: 177600, savings_centavos: 414400 },
  { id: "SALE1212-C", label: "Bundle C", name: "Canister + SB 10's Pack", description: "1 Canister + 4 Boxes of SB 10's", components: [{ ...CAN, qty: 1 }, { ...BOX, qty: 4 }], retail_centavos: 576000, price_centavos: 172800, savings_centavos: 403200 },
];
const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
const err = (res, status, code, message, extra = {}) => json(res, status, { error: { code, message, ...extra } });
const who = (token) => (token.startsWith("elig") ? null : token.startsWith("aff") ? "affiliate" : token.startsWith("nomember") ? "not_member" : "signed_out");

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/__mock/set") {
    if (url.searchParams.get("phase")) phase = url.searchParams.get("phase");
    soldOut = new Set((url.searchParams.get("soldout") || "").split(",").filter(Boolean));
    return json(res, 200, { phase, soldOut: [...soldOut] });
  }
  if (url.pathname === "/__mock/last") return json(res, 200, last);
  if (req.headers.authorization !== `Bearer ${SECRET}`) return json(res, 401, {});
  const route = url.pathname.replace("/storefront/v1/", "").replace(/\/$/, "");
  if (req.method === "GET" && route === "site") return json(res, 200, site);
  if (req.method === "GET" && route === "pack") return json(res, 404, {});
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const ctype = req.headers["content-type"] || "";
  let body = {};
  if (ctype.startsWith("multipart/")) { const f = await new Response(raw, { headers: { "content-type": ctype } }).formData(); for (const [k, v] of f.entries()) body[k] = String(v); }
  else { try { body = JSON.parse(raw.toString() || "{}"); } catch { body = {}; } }
  /* the Home's own reads, as the dashboard asks them */
  if (route === "member/me") return json(res, 200, { member: { id: "m1", full_name: "Juan Dela Cruz", email: "juan@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, membership_type: "member" } });
  if (route === "member/pack") return json(res, 200, { pack: null, registration: null });
  if (route === "member/orders") return json(res, 200, { cards: [] });
  if (route === "member/notices") return json(res, 200, { notices: [] });
  if (!route.startsWith("sale-1212/")) return json(res, 404, {});
  const reason = who(body.token || "");
  const now = new Date(phase === "before" ? "2026-12-10T08:00:00Z" : phase === "after" ? "2026-12-16T04:00:00+08:00" : Date.now()).toISOString();
  if (route === "sale-1212/state") {
    return json(res, 200, {
      state: phase, starts_at: "2026-12-11T00:00:00+08:00", ends_at: phase === "during" && process.env.END_IN_SECONDS ? new Date(Date.now() + Number(process.env.END_IN_SECONDS) * 1000).toISOString() : "2026-12-16T00:00:00+08:00", server_now: now,
      eligible: reason === null, reason, bundles: BUNDLES.map((b) => ({ ...b, sold_out: soldOut.has(b.id) })), payment_methods: ["xendit"],
    });
  }
  if (phase !== "during") return err(res, 409, phase === "before" ? "sale_not_started" : "sale_ended", "The sale is not open.");
  if (reason !== null) return err(res, 403, "not_eligible", "This promotion is exclusive to eligible Santé members and distributors.", { reason });
  if (route === "sale-1212/quote") {
    const lines = body.lines || [];
    if (!lines.length) return err(res, 422, "empty_cart", "Your cart is empty.");
    let retail = 0, price = 0; const req2 = {}; const out = [];
    for (const l of lines) {
      const b = BUNDLES.find((x) => x.id === l.id);
      if (!b) return err(res, 422, "invalid_line", "That bundle is not part of the sale.");
      if (soldOut.has(b.id)) return err(res, 409, "sold_out", `${b.name} is sold out.`, { bundles: [b.id] });
      retail += b.retail_centavos * l.qty; price += b.price_centavos * l.qty;
      for (const c of b.components) req2[c.code] = (req2[c.code] || 0) + c.qty * l.qty;
      out.push({ id: b.id, name: b.name, description: b.description, qty: l.qty, unit_price_centavos: b.price_centavos, line_retail_centavos: b.retail_centavos * l.qty, line_total_centavos: b.price_centavos * l.qty });
    }
    return json(res, 200, { lines: out, retail_total_centavos: retail, discount_centavos: retail - price, subtotal_centavos: price, shipping_centavos: 0, total_centavos: price, components_required: req2, fingerprint: "fp_" + price });
  }
  if (route === "sale-1212/orders/place") { last = body; return json(res, 200, { order_id: "ord_mock1", order_number: "S12-0001", replay: false, invoice_url: "https://checkout.xendit.co/web/mock" }); }
  return json(res, 404, {});
}).listen(PORT, "127.0.0.1", () => console.log(`mock sale-1212 API on http://127.0.0.1:${PORT} (phase ${phase})`));
