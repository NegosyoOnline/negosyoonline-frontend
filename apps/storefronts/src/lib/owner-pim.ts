/* The Command Center's Product Information, the multipart half of its proxy (ClickUp z8uq9m92fv, step 2f). The editor sends an image or a PDF to the media library
   (POST pim/media/) and a marketing resource's file (POST pim/marketing-resources/<id>/file/) as multipart; everything else of the editor is JSON (member-owner.ts pimPlan).
   The proxy checks the size, keeps only the fields the editor sends, and hands the form to Django (member/owner/pim/u/<rest>/) with the host and the member token as data.
   Django answers JSON (the dash's own answers). The site is never taken from the browser. */
import type { Dash } from "./dashboard-flow.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import { PASS } from "./member-owner.ts";

/** The most the proxy takes for one file: a Vercel function takes at most 4.5 MB of request body, so the cap sits just under it. */
export const PIM_UPLOAD_MAX_BYTES = 4_400_000;
const FIELDS = ["kind", "name", "alt", "restricted"] as const;
const TIMEOUT_MS = 55000; // under maxDuration (60 s) of the store api route

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const refusal = (status: number, code: string, message: string): Response => json({ error: { code, message } }, status);

/** True for the two upload paths of the editor (segments after /dashboard/store/api/). */
export function isPimUpload(method: string, segments: readonly string[], contentType: string | null): boolean {
  if (method !== "POST" || !(contentType ?? "").toLowerCase().startsWith("multipart/form-data")) return false;
  const rest = segments.join("/");
  return rest === "pim/media" || /^pim\/marketing-resources\/[A-Za-z0-9_-]{1,64}\/file$/.test(rest);
}

export async function pimUpload(d: Dash, segments: readonly string[]): Promise<Response> {
  const declared = Number(d.call.request.headers.get("content-length") ?? "0");
  if (declared > PIM_UPLOAD_MAX_BYTES + 8192) return refusal(413, "too_large", "That file is too large to upload.");
  let form: FormData;
  try {
    form = await d.call.request.formData();
  } catch {
    return refusal(400, "bad_request", "The request could not be read.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return refusal(422, "invalid_file", "Choose a file.");
  if (file.size > PIM_UPLOAD_MAX_BYTES) return refusal(413, "too_large", "That file is too large to upload.");
  const out = new FormData();
  out.set("host", d.call.host);
  out.set("token", d.call.member_token);
  if (d.call.visitor_ip) out.set("visitor_ip", d.call.visitor_ip);
  for (const k of FIELDS) {
    const v = form.get(k);
    if (typeof v === "string" && v.length <= 400) out.set(k, v);
  }
  out.set("file", file, file.name || "file");
  const env = d.calls.env;
  if (env.secret.length < SECRET_MIN_LENGTH) return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  const fetchImpl = d.calls.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(`${env.apiBase}/storefront/v1/member/owner/pim/u/${segments.slice(1).join("/")}/`, {
      method: "POST", headers: { Authorization: `Bearer ${env.secret}`, Accept: "application/json" }, body: out, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  }
  if (!PASS.has(response.status)) return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  if (response.status === 404) return json({ error: { code: "not_found", message: "Not found." } }, 404);
  return json(body, response.status);
}
