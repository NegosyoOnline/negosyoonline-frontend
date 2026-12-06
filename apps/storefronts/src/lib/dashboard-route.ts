/* What the dashboard post routes share: a served Santé site, the call of the request, and the post guard. A post from
   another site, or from nowhere, is refused before anything is read. */
import type { Dash } from "./dashboard-flow.ts";
import { callFor, forbidden, postIsSameOrigin } from "./member.ts";
import { siteLookup } from "./site.ts";
import { neutralNotFound, siteUnavailable } from "../views/neutral.ts";

/** The page to answer instead of the dashboard: the 503 try-again page while the API is down (GET retries the same path and
    query; a POST can only retry its path), the neutral 404 for a site that is not served. */
export function noDash(request: Request, down: boolean): Response {
  if (!down) return neutralNotFound();
  const url = new URL(request.url);
  return siteUnavailable(request.method === "GET" ? url.pathname + url.search : url.pathname);
}

async function dashLookup(request: Request): Promise<{ d: Dash } | { down: boolean }> {
  const found = await siteLookup(request);
  if (!found || !("site" in found)) return { down: found !== null };
  const call = callFor(request);
  return { d: { site: found.site, call, calls: { env: call.env } } };
}

/** The other dashboard routes (the proxies, the bell) keep this: any lookup failure is the neutral 404. */
export async function dashFor(request: Request): Promise<Dash | null> {
  const found = await dashLookup(request);
  return "d" in found ? found.d : null;
}

export async function dashGet(request: Request, run: (d: Dash) => Promise<Response>): Promise<Response> {
  const found = await dashLookup(request);
  return "d" in found ? run(found.d) : noDash(request, found.down);
}

export async function dashPost(request: Request, run: (d: Dash, form: FormData) => Promise<Response>): Promise<Response> {
  const found = await dashLookup(request);
  if (!("d" in found)) return noDash(request, found.down);
  const d = found.d;
  if (!postIsSameOrigin(request)) return forbidden();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return neutralNotFound();
  }
  return run(d, form);
}

export function textOf(form: FormData): Record<string, string> {
  const text: Record<string, string> = {};
  for (const [key, value] of form.entries()) if (typeof value === "string") text[key] = value;
  return text;
}

export const others = { PUT: neutralNotFound, PATCH: neutralNotFound, DELETE: neutralNotFound, OPTIONS: neutralNotFound };
