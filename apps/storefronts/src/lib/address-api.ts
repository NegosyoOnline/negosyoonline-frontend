/* The member's own saved home address calls to Django (/storefront/v1/member/address/ and /read/), with the server credential.
   Same rules as src/lib/pack-api.ts: a missing secret, a timeout or an answer of the wrong shape is "failed"; 404 is "unavailable".
   Nothing a visitor typed and no token is ever logged. */
import { addressZip, packPost, type Calls, type PackResult } from "./pack-api.ts";

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export type Address = { line: string; barangay: string; city: string; province: string; zip: string; landmark: string };

/** An address with a street line, or null (absent, null, not an object or no line). */
function parseAddress(v: unknown): Address | null {
  if (!record(v) || str(v.line).trim() === "") return null;
  return { line: str(v.line), barangay: str(v.barangay), city: str(v.city), province: str(v.province), zip: str(v.zip), landmark: str(v.landmark) };
}

/* ---- the member's own saved address ---------------------------------------------------------------------------- */

/** POST /storefront/v1/member/address/: the six address keys of the signed-in member. The member is Django's verified session for this
    host, never a field of this body. 422 invalid_address carries the field messages, 423 address_locked a recovery hold, 429 the throttle. */
export function saveHomeAddress(args: { host: string; visitor_ip: string; member_token: string; address: Address }, c: Calls) {
  const { line, barangay, city, province, zip, landmark } = args.address;
  return packPost(
    "member/address",
    { host: args.host, visitor_ip: args.visitor_ip, member_token: args.member_token, line, barangay, city, province, zip, landmark },
    (b) => {
      const address = record(b) ? parseAddress(b.home_address) : null;
      return address ? { address } : null;
    },
    c,
  );
}

/** POST /storefront/v1/member/address/read/: the signed-in member's own saved address and whether a recovery hold locks it. Needs no
    catalog and no member price. The address is null when none is saved. "unavailable"/"failed" (older backend, passing fault) are the
    caller's to treat as unreadable. */
export function readHomeAddress(args: { host: string; visitor_ip: string; member_token: string }, c: Calls) {
  return packPost(
    "member/address/read",
    { host: args.host, visitor_ip: args.visitor_ip, member_token: args.member_token },
    (b) => (record(b) ? { address: parseAddress(b.home_address), locked: b.home_address_locked === true } : null),
    c,
  );
}

/** The ZIP of an address posted without one. The checkout's address form hides the ZIP row while the barangay lookup is the authority
    (pack-address.js clears it), and orders get the ZIP from Django's lookup; the saved address is stored as posted, so the ZIP is filled
    here: the lookup's ZIP when it is exact for the barangay, learned or exact for the city, else the saved ZIP when province, city and barangay are
    unchanged, else left empty. A typed ZIP is never replaced. */
export async function withZip(
  a: Address, saved: Address | null, who: { host: string; visitor_ip: string }, c: Calls,
): Promise<Address> {
  if (a.zip || !a.province || !a.city || !a.barangay) return a;
  const r = await addressZip({ host: who.host, visitor_ip: who.visitor_ip, province: a.province, city: a.city, barangay: a.barangay }, c);
  if (r.state === "ok" && r.ok && /^\d{4}$/.test(r.zip_code) && (r.zip_precision === "barangay" || r.zip_precision === "learned" || r.zip_precision === "city_unique")) return { ...a, zip: r.zip_code };
  const same = (x: string, y: string) => x.trim().toLowerCase() === y.trim().toLowerCase();
  if (saved && saved.zip && same(saved.province, a.province) && same(saved.city, a.city) && same(saved.barangay, a.barangay)) return { ...a, zip: saved.zip };
  return a;
}

export type { Calls, PackResult };
