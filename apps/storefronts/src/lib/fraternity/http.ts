/* What the fraternity pages share: the request's host, address and cookies, the answers, and the posted form. */
import { cleanHost } from "../host.ts";
import { requestHost } from "../site.ts";
import { visitorIp } from "../visitor.ts";
import { cookieName, clearCookie, isSecure, MEMBER, MEMBER_PRE, readMemberCookie, setCookie, MEMBER_MAX_AGE, MEMBER_PRE_MAX_AGE } from "../cookies.ts";
import { fraternityHosts } from "./hosts.ts";

export type Ctx = {
  request: Request;
  url: URL;
  /** The public path, without slashes at the ends: "", "login", "admin/members". */
  path: string;
  host: string;
  visitor_ip: string;
  token: string;
  binding: string;
  site: { display_name: string; privacy_contact: string };
};

/** True when the Host of this request is one of the fraternity hosts. */
export function isFraternityHost(request: Request): boolean {
  const host = cleanHost(request.headers.get("host")).replace(/:\d+$/, "").replace(/\.+$/, "");
  return host !== "" && fraternityHosts().includes(host);
}

export function baseCall(request: Request) {
  return { host: requestHost(request), visitor_ip: visitorIp(request.headers) };
}

export const readToken = (request: Request) => readMemberCookie(request, MEMBER);
export const readBinding = (request: Request) => readMemberCookie(request, MEMBER_PRE);

/** The fields every private call carries. */
export const auth = (ctx: Ctx) => ({ host: ctx.host, visitor_ip: ctx.visitor_ip, token: ctx.token });

const NOSTORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export function redirect(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location, ...NOSTORE } });
}

export function toLogin(ctx: Ctx): Response {
  const response = redirect("/login");
  if (ctx.token) clearCookie(response, ctx.request, MEMBER);
  return response;
}

/** The signed-in cookie. "Keep me signed in" unticked: no Max-Age, so the browser drops it when it closes. */
export function setSession(response: Response, request: Request, token: string, keep: boolean): void {
  if (keep) return setCookie(response, request, MEMBER, token, MEMBER_MAX_AGE);
  const secure = isSecure(request);
  response.headers.append("Set-Cookie", [`${cookieName(MEMBER, secure)}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax", ...(secure ? ["Secure"] : [])].join("; "));
}

export const clearSession = (response: Response, request: Request) => clearCookie(response, request, MEMBER);
export const setBinding = (response: Response, request: Request, value: string) => setCookie(response, request, MEMBER_PRE, value, MEMBER_PRE_MAX_AGE);
export const clearBinding = (response: Response, request: Request) => clearCookie(response, request, MEMBER_PRE);

/* Vercel accepts no more than 4.5 MB for one request. */
export const MAX_BODY = 4_500_000;
export const MAX_FILE = 4 * 1024 * 1024;

/** The body, read piece by piece; "too_large" as soon as it passes the limit, so no more of it is taken into memory. */
async function limitedBody(request: Request): Promise<Uint8Array<ArrayBuffer> | "too_large"> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return "too_large";
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      reader.cancel().catch(() => {});
      return "too_large";
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

/** The posted form (urlencoded or multipart), "too_large" past the limit, or null when it is not a form. */
export async function postedForm(request: Request): Promise<FormData | "too_large" | null> {
  const type = request.headers.get("content-type") ?? "";
  if (!/^(application\/x-www-form-urlencoded|multipart\/form-data)/i.test(type)) return null;
  try {
    const bytes = await limitedBody(request);
    if (bytes === "too_large") return bytes;
    return await new Response(bytes, { headers: { "Content-Type": type } }).formData();
  } catch {
    return null;
  }
}

export function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** A password as typed: never trimmed, never cut. */
export function secretField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** The longest password the API takes, counted in characters as the API counts them. */
export const tooLongPassword = (value: string) => [...value].length > 128;
export const LONG_PASSWORD = "Use at most 128 characters.";

/** A new password typed twice: the field errors to show before the API is asked, or null. The rules themselves are the API's. */
export function newPasswordFaults(form: FormData, name: string): Record<string, string> | null {
  const password = secretField(form, name);
  if (!password) return { [name]: "Enter a password." };
  if (tooLongPassword(password)) return { [name]: LONG_PASSWORD };
  if (password !== secretField(form, `${name}_again`)) return { [`${name}_again`]: "The two passwords do not match." };
  return null;
}

export function fileOf(form: FormData, name: string): File | null {
  const value = form.get(name);
  return value && typeof value !== "string" && value.size > 0 ? value : null;
}

/** A whole number from 1, or undefined. */
export function whole(value: string | null | undefined): number | undefined {
  const text = (value ?? "").trim();
  return /^[1-9]\d{0,5}$/.test(text) ? Number(text) : undefined;
}

export const pageNumber = (ctx: Ctx) => whole(ctx.url.searchParams.get("page")) ?? 1;
export const query = (ctx: Ctx, name: string) => (ctx.url.searchParams.get(name) ?? "").trim().slice(0, 100);
