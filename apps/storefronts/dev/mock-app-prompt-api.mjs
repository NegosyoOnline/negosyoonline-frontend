/* LOCAL PREVIEW ONLY (ClickUp z8uq9mwyub, SANTE-APP-INSTALL-PROMPT). A stand-in for the Django storefront API, to look at the "Get the Santé Mobile App"
   popup (and, ClickUp z8uq9mwzz3, the "Add TWC to your Home Screen" popup that comes before it on a phone) on the member Home before it meets the real backend. Not imported by the app, not built, never deployed. It answers:
     GET  /storefront/v1/site/            the demo Santé site
     POST /storefront/v1/member/me/       a signed-in member whose sante_app_prompt is on until they confirm (the token is any 16+ character cookie value)
     POST /storefront/v1/member/sante-app/confirm/   saves the confirmation: later reads say sante_app_prompt false
     POST /storefront/v1/member/twc-home/confirm/    saves the TWC Home Screen confirmation: later reads say twc_home_prompt false (on a phone the Santé popup follows)
     POST member/pack, orders, notices    empty; everything else 404 (switched off)
   Extra switches:  GET /__mock/state?prompt=on|off  (turn the flag back on or off, so the popup can be seen again)  and  GET /__mock/state?fail=1|0 (make confirm fail),
   GET /__mock/state?twc=on|off|absent  (twc_home_prompt true, false, or left out of the member read like an older backend; starts on).
   On a phone the TWC popup shows first; open the page with a phone user agent (or a phone viewport in the browser's device mode).
   Usage:  MOCK_SECRET=<32+ characters> [PORT=8033] node dev/mock-app-prompt-api.mjs
   Then run the storefronts with STOREFRONT_API_BASE=http://127.0.0.1:8033 and the same value as STOREFRONT_SERVER_SECRET. */
import http from "node:http";

const SECRET = process.env.MOCK_SECRET || "";
if (SECRET.length < 32) {
  console.error("Set MOCK_SECRET to at least 32 characters (use the same value as STOREFRONT_SERVER_SECRET).");
  process.exit(1);
}
const PORT = Number(process.env.PORT || 8033);
let prompt = true;
let twc = "on";
let fail = false;

const site = {
  id: "site_mock", template: "sante", display_name: "Demo Store", accent_color: "#0a7d3c", facebook_url: "", instagram_url: "", tiktok_url: "",
  business: { registered_name: "Demo Store Trading", tin: "", dti_business_number: "1234567", contact_email: "hello@demo-store.example.test", contact_mobile: "09171234567", has_seal: false },
  distributor: { name: "Demo Store", mobile: "+639171234567", has_photo: false },
  policy_links: [{ label: "Terms & Conditions", path: "/terms-and-conditions/" }],
  free_shipping_banner: false, meta_pixel_id: "", custom_host: "",
};
const member = () => ({ id: "mem_mock", full_name: "Ana Reyes", email: "ana@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, membership_type: "member", sante_app_prompt: prompt, ...(twc === "absent" ? {} : { twc_home_prompt: twc === "on" }) });
const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/__mock/state") {
    if (url.searchParams.has("prompt")) prompt = url.searchParams.get("prompt") !== "off";
    if (url.searchParams.has("twc")) twc = ["on", "off", "absent"].includes(url.searchParams.get("twc")) ? url.searchParams.get("twc") : "on";
    if (url.searchParams.has("fail")) fail = url.searchParams.get("fail") === "1";
    return json(res, 200, { prompt, twc, fail });
  }
  if (req.headers.authorization !== `Bearer ${SECRET}`) return json(res, 401, {});
  const route = url.pathname.replace("/storefront/v1/", "").replace(/\/$/, "");
  req.resume();
  if (req.method === "GET" && route === "site") return json(res, 200, site);
  if (route === "member/me") return json(res, 200, { member: member() });
  if (route === "member/sante-app/confirm") {
    if (fail) return json(res, 500, {});
    prompt = false;
    return json(res, 200, { member: member() });
  }
  if (route === "member/twc-home/confirm") {
    if (fail) return json(res, 500, {});
    twc = "off";
    return json(res, 200, { member: member() });
  }
  if (route === "member/pack") return json(res, 200, { pack: null, registration: null });
  if (route === "member/orders") return json(res, 200, { cards: [] });
  if (route === "member/notices") return json(res, 200, { notices: [] });
  return json(res, 404, {});
}).listen(PORT, "127.0.0.1", () => console.log(`mock app-prompt API on http://127.0.0.1:${PORT} (santé prompt ${prompt ? "on" : "off"}, twc ${twc})`));
