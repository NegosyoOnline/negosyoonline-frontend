/* Local-only harness (fake data, no network): serves the real Account Settings page, its real scripts and the real
   profile/avatar post handlers over a stateful FAKE backend, so the Edit profile + photo flow can be tried in a browser.
   Run:  node dev/account-photo-harness.ts   then open http://127.0.0.1:3055/dashboard/account/
   Env:  PORT (3055), FAIL_PHOTO=too_large|store_unavailable|rate_limited|invalid_image (backend answers that for the photo). */
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { accountPage, avatarGet, avatarPost, profilePost } from "../src/lib/account-flow.ts";
import { textOf } from "../src/lib/dashboard-route.ts";
import { postIsSameOrigin } from "../src/lib/member.ts";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import { SITE } from "../tests/site.ts";

const PORT = Number(process.env.PORT ?? 3055);
const env = { apiBase: "http://api.test", secret: "x".repeat(48), hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const acct = {
  full_name: "Juan Dela Cruz", gender: "", birth_date: "", mobile_masked: "+63 917 *** 4567", mobile_state: "verified",
  email_masked: "j***@example.test", email_state: "verified", default_channel: "sms", hold_banner: "", alt_email_masked: "", alt_email_verified: false,
  has_avatar: false, membership_type: "distributor", member_since: "2026-07-03T02:00:00Z", sante_member_id: "SB-12345", member_name: "Juan Dela Cruz",
  setup: { mobile: true, email: true, agreements: true, percent: 100 },
  legal: { terms: { accepted: true, version: "2", accepted_at: "2026-11-01T00:00:00Z", current_version: "2" }, privacy: { accepted: true, version: "2", accepted_at: "2026-11-01T00:00:00Z", current_version: "2" }, membership_agreement: { accepted: true, version: "v2", accepted_at: "2026-11-01T00:00:00Z", current_version: "7", available: true } },
  address: { home_address: { line: "B22 L12 Residencia del Rio", barangay: "Catalunan Pequeno", city: "Davao City", province: "Davao del Sur", zip: "8000", landmark: "" }, home_address_locked: false },
};
let photo: Buffer | null = null;
const log: string[] = [];
const fetchImpl = async (url: string, init: RequestInit): Promise<Response> => {
  const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/$/, "");
  const j = (b: unknown, status = 200) => Response.json(b, { status });
  if (route === "member/me") return j({ member: { id: "m1", full_name: acct.full_name, email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });
  if (route === "member/pack") return j({ pack: null, registration: null });
  if (route === "member/account") return j(acct);
  if (route === "member/account/profile") {
    const b = JSON.parse(String(init.body)); acct.full_name = acct.member_name = b.full_name; acct.gender = b.gender; acct.birth_date = b.birth_date ?? "";
    log.push(`profile saved: ${JSON.stringify({ n: b.full_name, g: b.gender, d: b.birth_date })}`); return j({ ok: true });
  }
  if (route === "member/account/avatar") {
    const f = (init.body as FormData).get("image") as File;
    const fail = process.env.FAIL_PHOTO;
    if (fail) { log.push(`photo refused: ${fail}`); return j({ error: { code: fail, message: "backend" } }, fail === "rate_limited" ? 429 : fail === "store_unavailable" ? 503 : 400); }
    photo = Buffer.from(await f.arrayBuffer()); acct.has_avatar = true; log.push(`photo saved: ${f.size} bytes`); return j({ has_avatar: true });
  }
  if (route === "member/account/avatar/read") return photo ? new Response(photo as unknown as BodyInit, { headers: { "content-type": "image/jpeg" } }) : j({}, 404);
  throw new Error(`unexpected ${route}`);
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (url.pathname === "/__log") { res.end(JSON.stringify(log)); return; }
  if (url.pathname.startsWith("/assets/")) {
    const f = path.join(import.meta.dirname, "..", "public", url.pathname);
    if (existsSync(f)) { res.setHeader("content-type", f.endsWith(".css") ? "text/css" : f.endsWith(".js") ? "text/javascript" : "application/octet-stream"); res.end(readFileSync(f)); return; }
    res.statusCode = 404; res.end(); return;
  }
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const hasBody = req.method === "POST";
  const request = new Request(url, { method: req.method, headers: req.headers as Record<string, string>, body: hasBody ? Buffer.concat(chunks) : undefined });
  const d: Dash = { site: SITE, now: new Date(), call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: "M".repeat(43), binding: "", env }, calls: { env, fetchImpl: fetchImpl as never, log: () => {} } };
  let out: Response;
  try {
    if (url.pathname === "/dashboard/account/avatar/") out = req.method === "POST" ? (postIsSameOrigin(request) ? await avatarPost(d, await request.formData()) : new Response("no", { status: 403 })) : await avatarGet(d);
    else if (url.pathname === "/dashboard/account/profile/" && req.method === "POST") out = await profilePost(d, textOf(await request.formData()));
    else if (url.pathname === "/dashboard/account/") out = await accountPage(d);
    else out = new Response("not here", { status: 404 });
  } catch (e) { out = new Response(String(e), { status: 500 }); }
  res.statusCode = out.status; out.headers.forEach((v, k) => { if (k !== "set-cookie") res.setHeader(k, v); });
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(PORT, "127.0.0.1", () => console.log(`account photo harness on http://127.0.0.1:${PORT}/dashboard/account/`));
