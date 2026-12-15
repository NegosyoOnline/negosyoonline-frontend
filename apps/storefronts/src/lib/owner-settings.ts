/* The multipart calls of Command Center > Store Settings (ClickUp z8uq9m92fv, step 2d): the BIR badge upload and a payment account with its QR image. The browser posts a form to the owner proxy
   (/dashboard/store/api/settings/...); only the fields the dash's own form has are passed on, the one image is size-checked, and Django gets host, token and visitor_ip as form fields next to them
   (the site is the owner's own store, never a field the browser sends). Django answers JSON. Never logs a token. Same rules as memberOwnerUpload in member-owner.ts. */
import { SECRET_MIN_LENGTH } from "./django.ts";
import type { Dash } from "./dashboard-flow.ts";
import { PASS } from "./member-owner.ts";

/** The contract paths (planOf) that are multipart, and the one file field each takes. */
const FILE_FIELD = (path: string): "seal" | "qr" | null =>
  path === "settings/business-profile/seal/upload" ? "seal"
  : path === "settings/payment-methods/accounts/add" || /^settings\/payment-methods\/accounts\/[A-Za-z0-9_-]{1,64}\/update$/.test(path) ? "qr"
  : null;
export const isSettingsUpload = (path: string): boolean => FILE_FIELD(path) !== null;

/** The text fields of a payment account form, as the dash's page sends them. */
const ACCOUNT_FIELDS = ["kind", "account_type", "provider_name", "account_name", "account_number"] as const;
/** The image the backend takes is at most 2 MB (the badge and the QR); a Vercel function takes at most 4.5 MB of body. */
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15000;

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const refusal = (status: number, code: string, message: string): Response => json({ error: { code, message } }, status);

export async function settingsUpload(d: Dash, path: string): Promise<Response> {
  const field = FILE_FIELD(path);
  if (field === null) return refusal(404, "not_found", "Not found.");
  const declared = Number(d.call.request.headers.get("content-length") ?? "0");
  if (declared > IMAGE_MAX_BYTES + 65536) return refusal(413, "too_large", "That file is too large to upload.");
  let form: FormData;
  try {
    form = await d.call.request.formData();
  } catch {
    return refusal(400, "bad_request", "The request could not be read.");
  }
  const file = form.get(field);
  if (file instanceof File && file.size > IMAGE_MAX_BYTES) {
    /* the backend's own words for a file that is too large (apps/sites/seal.py, apps/payments/services.py), as an error on that field */
    return json({ error: { code: "invalid_request", message: "Some values are missing or invalid.", fields: { [field]: ["The file is too large. The limit is 2 MB."] } } }, 400);
  }
  const out = new FormData();
  out.set("host", d.call.host);
  out.set("token", d.call.member_token);
  if (d.call.visitor_ip) out.set("visitor_ip", d.call.visitor_ip);
  if (field === "qr") {
    for (const k of ACCOUNT_FIELDS) {
      const v = form.get(k);
      if (typeof v === "string" && v.length <= 200) out.set(k, v);
    }
  }
  if (file instanceof File && file.size > 0) out.set(field, file, file.name || `${field}.img`);
  const c = d.calls as unknown as { env: { apiBase: string; secret: string }; fetchImpl?: typeof fetch; log?: (reason: string) => void };
  const log = c.log ?? ((reason: string) => console.error(`storefront: owner call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  }
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/member/owner/${path}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.env.secret}`, Accept: "application/json" },
      body: out,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    log("the API could not be reached for an upload");
    return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log(`the API answered ${response.status} without JSON`);
    return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  }
  if (!PASS.has(response.status)) {
    log(`the API answered ${response.status}`);
    return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  }
  if (response.status === 404) return refusal(404, "not_found", "Not found.");
  return json(body, response.status);
}
