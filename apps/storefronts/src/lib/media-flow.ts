/* The member Media Library (backend apps/media_library/api.py), drawn inside the Partnership > Media Library tab (ClickUp z8uq9mpu2w);
   /dashboard/media/ only redirects there (src/app/dashboard/media). This file reads the cards for the tab: the partnership page
   (src/lib/partnership-flow.ts) calls mediaFragment for "Load 12 more" and readMedia for the tab. A dead session clears the cookie
   and goes to the store home; a failed read empties only the tab. The filters come from the address and are cleaned before they
   are sent. "Load 12 more" without a script is the same page with a larger `shown`; with the script it asks for `fragment=1`
   and one page at `offset`. */
import { htmlResponse } from "./html.ts";
import { signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import { memberMedia, type MediaList } from "./media-api.ts";
import type { PackResult } from "./pack-api.ts";
import { MAX_SHOWN, PAGE_SIZE, filtersOf, fragment, type Filters } from "../views/sante/media.ts";

const whole = (text: string | null, max: number): number => {
  const n = text !== null && /^\d{1,6}$/.test(text) ? Number(text) : 0;
  return Math.min(n, max);
};

/** The cards the address asks for: the first `shown` (rounded up to whole pages) of the filters in the address. */
export async function readMedia(d: Dash, params: URLSearchParams): Promise<{ f: Filters; reads: PackResult<MediaList>[]; list: MediaList | null }> {
  const f = filtersOf(params);
  const base = { host: d.call.host, token: d.call.member_token, ...f };
  const pages = Math.max(1, Math.ceil(whole(params.get("shown"), MAX_SHOWN) / PAGE_SIZE));
  const reads = await Promise.all(Array.from({ length: pages }, (_, i) => memberMedia({ ...base, offset: i * PAGE_SIZE }, d.calls)));
  const ok: Extract<(typeof reads)[number], { state: "ok" }>[] = [];
  for (const r of reads) if (r.state === "ok") ok.push(r);
  if (ok.length !== reads.length) return { f, reads, list: null };
  const first = ok[0];
  const last = ok[ok.length - 1];
  return { f, reads, list: { items: ok.flatMap((r) => r.items), count: first.count, offset: 0, next_offset: last.next_offset, options: first.options } };
}

/** The in-place answer of "Load 12 more" (?fragment=1&offset=N on the partnership address); null when the address is not one. */
export async function mediaFragment(d: Dash, params: URLSearchParams): Promise<Response | null> {
  if (params.get("fragment") !== "1") return null;
  const f = filtersOf(params);
  const offset = Math.floor(whole(params.get("offset"), MAX_SHOWN) / PAGE_SIZE) * PAGE_SIZE;
  const r = await memberMedia({ host: d.call.host, token: d.call.member_token, ...f, offset }, d.calls);
  if (r.state === "ok") return htmlResponse(fragment(f, r.items, offset + r.items.length, r.count, r.next_offset));
  return r.state === "refused" && r.status === 401 ? signedOut(d) : tryAgain();
}
