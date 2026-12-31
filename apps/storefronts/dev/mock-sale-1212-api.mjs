/* LOCAL PREVIEW ONLY (ClickUp z8uq9mr0fk). A stand-in for the Django storefront API, for looking at /12-12-mega-sale/ before the backend branch is available. It is not imported by the app,
   not built and never deployed. It follows the BILLING Supervisor's API-CONTRACT.md: GET site/, POST sale-1212/{state,quote,orders/place,orders/<id>/pay}/.
   Usage:  MOCK_SECRET=<32+ characters> [PHASE=before|during|after] [XMAS_PHASE=before|during|after] [YE_PHASE=before|during|after] [JAN_PHASE=before|during|after] [PORT=8033] node dev/mock-sale-1212-api.mjs
   The Christmas Wellness Gift Sale (ClickUp z8uq9mu87d) is the same mock under sale-xmas/ (bundles XMAS-A/B/C with gifts, window Dec 16 to Dec 26, 2026 +08:00). Its phase is XMAS_PHASE (default "before") or at run time /__mock/set?xmas=before|during|after.
   The Year-End Mega Clearance Sale (ClickUp z8uq9mykg1) is the same mock under sale-year-end/ (bundles YE-A6/YE-B3/YE-C, no gifts; the replaced YE-A/YE-B get 409 bundle_updated, window Dec 26, 2026 to Jan 1, 2027 +08:00). Its phase is YE_PHASE (default "during") or /__mock/set?ye=before|during|after.
     To see it alone, as after Christmas: PHASE=after XMAS_PHASE=after YE_PHASE=during.
   The January Stock-Up Sale is the same mock under sale-january/ (bundles JAN-A/B/C with the gifts the bundles carry, window January 1 to 31, 2027 +08:00). Its phase is JAN_PHASE (default "before") or /__mock/set?jan=before|during|after.
     To see it: PHASE=after XMAS_PHASE=after YE_PHASE=after JAN_PHASE=during.
   All campaigns answer orders/ and orders/<id>/ (the last placed order, with GIFT- lines for xmas), so the return page and My Purchases can be looked at.
   The Home's reads (member/me, pack, orders, notices) are answered for any member cookie. Who is asking is the member cookie's value: none = signed out, starting "elig" = eligible, "aff" = affiliate, "nomember" = not a member (16+ characters, as the cookie reader needs).
   Run time:  GET /__mock/set?phase=before|during|after&soldout=SALE1212-B&earlier=paid|open (January; empty clears it; also EARLIER at start), &nogift=cart|all (January free gifts run out: "cart" = the cart is quoted without them, with gifts_out; "all" = state/ lists none either; also NOGIFT at start)  and  GET /__mock/last (the last place form). The storefront then runs with STOREFRONT_API_BASE=http://127.0.0.1:8033
   and the same value as STOREFRONT_SERVER_SECRET. */
import http from "node:http";

const SECRET = process.env.MOCK_SECRET || "";
if (SECRET.length < 32) { console.error("Set MOCK_SECRET to at least 32 characters."); process.exit(1); }
const PORT = Number(process.env.PORT || 8033);
let phase = process.env.PHASE || "during";
let xphase = process.env.XMAS_PHASE || "before";
let yphase = process.env.YE_PHASE || "during";
let jphase = process.env.JAN_PHASE || "before";
let earlier = process.env.EARLIER || ""; /* January: "paid" or "open" makes orders/place answer with the buyer's earlier order instead of a new one */
let noGift = process.env.NOGIFT || ""; /* January: "cart" or "all" sells without the free gifts */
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
const GIFTS = { mixer: { code: "GIFT-MIXER", name: "Electric Mixer", qty: 1 }, shaker: { code: "GIFT-SHAKER", name: "Shaker", qty: 1 } };
const XBUNDLES = [
  { id: "XMAS-A", label: "BUNDLE A", name: "Christmas Gift Pack", description: "4 Boxes of SB 10's", components: [{ ...BOX, qty: 4 }], gifts: [GIFTS.mixer], retail_centavos: 296000, price_centavos: 118400, savings_centavos: 177600 },
  { id: "XMAS-B", label: "BUNDLE B", name: "Premium Gift Pack", description: "2 SB Canisters", components: [{ ...CAN, qty: 2 }], gifts: [GIFTS.shaker, GIFTS.mixer], retail_centavos: 560000, price_centavos: 224000, savings_centavos: 336000 },
  { id: "XMAS-C", label: "BUNDLE C", name: "Christmas Combo Pack", description: "1 SB Canister + 2 Boxes of SB 10's", components: [{ ...CAN, qty: 1 }, { ...BOX, qty: 2 }], gifts: [GIFTS.mixer], retail_centavos: 428000, price_centavos: 171200, savings_centavos: 256800 },
];
const YBUNDLES = [
  { id: "YE-A6", label: "Bundle A", name: "Barley 10's Stock-Up Pack", description: "6 Boxes of SB 10's", components: [{ ...BOX, qty: 6 }], gifts: [], retail_centavos: 444000, price_centavos: 111000, savings_centavos: 333000 },
  { id: "YE-B3", label: "Bundle B", name: "Barley Combo Pack", description: "1 SB Canister + 3 Boxes of SB 10's", components: [{ ...CAN, qty: 1 }, { ...BOX, qty: 3 }], gifts: [], retail_centavos: 502000, price_centavos: 125500, savings_centavos: 376500 },
  { id: "YE-C", label: "Bundle C", name: "Canister Duo Pack", description: "2 SB Canisters", components: [{ ...CAN, qty: 2 }], gifts: [], retail_centavos: 560000, price_centavos: 140000, savings_centavos: 420000 },
];
const JBUNDLES = [
  { id: "JAN-A", label: "Bundle A", name: "Barley 10's Stock-Up Pack", description: "6 Boxes of SB 10's", components: [{ ...BOX, qty: 6 }], gifts: [GIFTS.shaker], retail_centavos: 444000, price_centavos: 177600, savings_centavos: 266400 },
  { id: "JAN-B", label: "Bundle B", name: "Barley Combo Pack", description: "1 SB Canister + 3 Boxes of SB 10's", components: [{ ...CAN, qty: 1 }, { ...BOX, qty: 3 }], gifts: [GIFTS.shaker], retail_centavos: 502000, price_centavos: 200800, savings_centavos: 301200 },
  { id: "JAN-C", label: "Bundle C", name: "Canister Duo Pack", description: "2 SB Canisters", components: [{ ...CAN, qty: 2 }], gifts: [GIFTS.shaker], retail_centavos: 560000, price_centavos: 224000, savings_centavos: 336000 },
];
/* Year-End bundles no longer sold (ClickUp z8uq9mywgv): not listed; quote and place refuse them. Old orders keep their lines. */
const REPLACED = new Set(["YE-A", "YE-B"]);
const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
const err = (res, status, code, message, extra = {}) => json(res, status, { error: { code, message, ...extra } });
const who = (token) => (token.startsWith("elig") ? null : token.startsWith("aff") ? "affiliate" : token.startsWith("nomember") ? "not_member" : "signed_out");

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/__mock/set") {
    if (url.searchParams.get("phase")) phase = url.searchParams.get("phase");
    if (url.searchParams.get("xmas")) xphase = url.searchParams.get("xmas");
    if (url.searchParams.get("ye")) yphase = url.searchParams.get("ye");
    if (url.searchParams.get("jan")) jphase = url.searchParams.get("jan");
    if (url.searchParams.has("earlier")) earlier = url.searchParams.get("earlier");
    if (url.searchParams.has("nogift")) noGift = url.searchParams.get("nogift");
    soldOut = new Set((url.searchParams.get("soldout") || "").split(",").filter(Boolean));
    return json(res, 200, { phase, xmas: xphase, ye: yphase, jan: jphase, soldOut: [...soldOut], earlier, noGift });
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
  const xmas = route.startsWith("sale-xmas/");
  const ye = route.startsWith("sale-year-end/");
  const jan = route.startsWith("sale-january/");
  if (!xmas && !ye && !jan && !route.startsWith("sale-1212/")) return json(res, 404, {});
  const slug = jan ? "sale-january" : ye ? "sale-year-end" : xmas ? "sale-xmas" : "sale-1212";
  const ph = jan ? jphase : ye ? yphase : xmas ? xphase : phase;
  const BUN = jan ? JBUNDLES : ye ? YBUNDLES : xmas ? XBUNDLES : BUNDLES;
  const orderId = jan ? "ord_jan1" : ye ? "ord_ye1" : "ord_mock1", orderNo = jan ? "JAN-0001" : ye ? "YE-0001" : xmas ? "XM-0001" : "S12-0001";
  const reason = who(body.token || "");
  const nowIso = jan ? (ph === "before" ? "2026-12-31T20:00:00+08:00" : ph === "after" ? "2027-02-01T09:00:00+08:00" : "2027-01-05T10:00:00+08:00") : ye ? (ph === "before" ? "2026-12-25T20:00:00+08:00" : ph === "after" ? "2027-01-01T09:00:00+08:00" : "2026-12-27T10:00:00+08:00") : xmas ? (ph === "before" ? "2026-12-15T08:00:00+08:00" : ph === "after" ? "2026-12-27T09:00:00+08:00" : "2026-12-20T10:00:00+08:00") : (ph === "before" ? "2026-12-10T08:00:00Z" : ph === "after" ? "2026-12-16T04:00:00+08:00" : new Date().toISOString());
  const now = new Date(nowIso).toISOString();
  if (route === `${slug}/state`) {
    const ends = jan ? "2027-02-01T00:00:00+08:00" : ye ? "2027-01-01T00:00:00+08:00" : xmas ? "2026-12-26T00:00:00+08:00" : "2026-12-16T00:00:00+08:00";
    return json(res, 200, {
      ...(jan ? { campaign: "january_2027", title: "January Stock-Up Sale" } : ye ? { campaign: "year_end_2026", title: "Year-End Mega Clearance Sale" } : xmas ? { campaign: "xmas_gift_2026", title: "Christmas Wellness Gift Sale" } : {}),
      state: ph, starts_at: jan ? "2027-01-01T00:00:00+08:00" : ye ? "2026-12-26T00:00:00+08:00" : xmas ? "2026-12-16T00:00:00+08:00" : "2026-12-11T00:00:00+08:00", ends_at: ph === "during" && process.env.END_IN_SECONDS ? new Date(Date.now() + Number(process.env.END_IN_SECONDS) * 1000).toISOString() : ends, server_now: now,
      eligible: reason === null, reason, bundles: BUN.map((b) => ({ ...b, ...(jan && noGift === "all" ? { gifts: [] } : {}), sold_out: soldOut.has(b.id) })), payment_methods: ["xendit"],
    });
  }
  if (route === `${slug}/orders` || route.startsWith(`${slug}/orders/ord_`)) {
    /* Year-End has two orders: one of the new Bundle A and one placed before the change. */
    const old = route.endsWith("/ord_ye0");
    const lines = jan
      ? [{ code: "JAN-A-S", name: "Barley 10's Stock-Up Pack (6 Boxes of SB 10's)", quantity: 1, srp_centavos: 444000, line_srp_total_centavos: 444000, line_charged_centavos: 177600 }, { code: "GIFT-SHAKER", name: "FREE Shaker", quantity: 1, srp_centavos: 0, line_srp_total_centavos: 0, line_charged_centavos: 0 }]
      : ye
      ? [old ? { code: "YE-A", name: "Barley 10's Stock-Up Pack", quantity: 1, srp_centavos: 296000, line_srp_total_centavos: 296000, line_charged_centavos: 74000 }
        : { code: "YE-A6", name: "Barley 10's Stock-Up Pack (6 Boxes of SB 10's)", quantity: 1, srp_centavos: 444000, line_srp_total_centavos: 444000, line_charged_centavos: 111000 }]
      : xmas
      ? [{ code: "XMAS-B", name: "Premium Gift Pack", quantity: 1, srp_centavos: 560000, line_srp_total_centavos: 560000, line_charged_centavos: 224000 }, { code: "GIFT-SHAKER", name: "FREE Shaker", quantity: 1, srp_centavos: 0, line_srp_total_centavos: 0, line_charged_centavos: 0 }, { code: "GIFT-MIXER", name: "FREE Electric Mixer", quantity: 1, srp_centavos: 0, line_srp_total_centavos: 0, line_charged_centavos: 0 }]
      : [{ code: "SALE1212-A", name: "Canister Duo Pack", quantity: 1, srp_centavos: 560000, line_srp_total_centavos: 560000, line_charged_centavos: 168000 }];
    const total = jan ? 177600 : ye ? (old ? 74000 : 111000) : xmas ? 224000 : 168000;
    const row = { id: old ? "ord_ye0" : orderId, order_number: old ? "YE-0000" : orderNo, status: "confirmed", payment_status: "paid", payment_state: "verified", subtotal_centavos: total, shipping_charged_centavos: 0, total_centavos: total, created_at: jan ? "2027-01-05T02:00:00Z" : ye ? "2026-12-26T02:00:00Z" : "2026-12-20T02:00:00Z" };
    if (route === `${slug}/orders`) return json(res, 200, { orders: ye ? [row, { ...row, id: "ord_ye0", order_number: "YE-0000", subtotal_centavos: 74000, total_centavos: 74000, created_at: "2026-12-26T01:00:00Z" }] : [row] });
    return json(res, 200, { ...row, receiver_name: "Juan Dela Cruz", receiver_mobile: "+639171234567", delivery_address: "1 Mabini St, Poblacion, Makati, Metro Manila, 1210", courier: "", tracking_no: "", shipped_on: "", delivered_on: "", cancel_note: "", invoice_url: "", can_pay_again: false, returned: false, lines });
  }
  if (ph !== "during") return err(res, 409, ph === "before" ? "sale_not_started" : "sale_ended", "The sale is not open.");
  if (reason !== null) return err(res, 403, "not_eligible", "This promotion is exclusive to eligible Santé members and distributors.", { reason });
  if (route === `${slug}/quote` || route === `${slug}/orders/place`) {
    let asked = body.lines || [];
    if (typeof asked === "string") { try { asked = JSON.parse(asked); } catch { asked = []; } }
    const gone = ye ? asked.filter((l) => REPLACED.has(l.id)).map((l) => l.id) : [];
    if (gone.length) return err(res, 409, "bundle_updated", "This bundle has been updated. Refresh the page to see the new bundle.", { fields: { bundles: gone } });
  }
  if (route === `${slug}/quote`) {
    const lines = body.lines || [];
    if (!lines.length) return err(res, 422, "empty_cart", "Your cart is empty.");
    let retail = 0, price = 0; const req2 = {}; const out = [];
    for (const l of lines) {
      const b = BUN.find((x) => x.id === l.id);
      if (!b) return err(res, 422, "invalid_line", "That bundle is not part of the sale.");
      if (soldOut.has(b.id)) return err(res, 409, "sold_out", `${b.name} is sold out.`, { bundles: [b.id] });
      retail += b.retail_centavos * l.qty; price += b.price_centavos * l.qty;
      for (const c of b.components) req2[c.code] = (req2[c.code] || 0) + c.qty * l.qty;
      out.push({ id: b.id, name: b.name, description: b.description, qty: l.qty, gifts: jan && noGift ? [] : b.gifts || [], unit_price_centavos: b.price_centavos, line_retail_centavos: b.retail_centavos * l.qty, line_total_centavos: b.price_centavos * l.qty });
    }
    return json(res, 200, { lines: out, retail_total_centavos: retail, discount_centavos: retail - price, subtotal_centavos: price, shipping_centavos: 0, total_centavos: price, components_required: req2, fingerprint: "fp_" + price + (jan && noGift ? "_nogift" : ""), ...(jan && noGift ? { gifts_out: [{ code: GIFTS.shaker.code, name: GIFTS.shaker.name }] } : {}) });
  }
  if (route === `${slug}/orders/place`) { last = body; if (jan && noGift && !String(body.fingerprint).endsWith("_nogift")) return err(res, 409, "prices_changed", "The prices changed."); if (jan && earlier) return json(res, 200, { order_id: orderId, order_number: orderNo, replay: true, invoice_url: null, earlier }); return json(res, 200, { order_id: orderId, order_number: orderNo, replay: false, invoice_url: "https://checkout.xendit.co/web/mock" }); }
  return json(res, 404, {});
}).listen(PORT, "127.0.0.1", () => console.log(`mock sale-1212 + sale-xmas + sale-year-end + sale-january API on http://127.0.0.1:${PORT} (12.12 ${phase}, xmas ${xphase}, year-end ${yphase}, january ${jphase})`));
