/* The store owner's calls to Django (ClickUp z8uq9mpr5g, S0 of the sales menus; backend router apps/storefront owner, branch feat/sante-owner-link-s0).
   The browser never calls Django: the page scripts (public/assets/sante/js/owner-dash.js) call this storefront's own proxy,
   /dashboard/store/api/<rest>. Every contract route is a POST to /storefront/v1/member/owner/<path>/ with {host, token, visitor_ip?}; the member
   session travels as data. Django answers one and the same 404 to everything that is not the owner (unknown host, no or dead session, a member
   who is not the owner, no link), so the proxy turns a 404 into the same 404 and reveals nothing.

   The proxy is an allow-list: planOf() answers null for any browser call it does not know, and nothing reaches Django. S0 had one route (ping); S1 adds
   Orders (Package, Product, Registrations); later slices add their own here. Same rules as src/lib/member-sms.ts. */
import type { StorefrontEnv } from "./env.ts";
import { SECRET_MIN_LENGTH } from "./django.ts";
import type { Calls } from "./pack-api.ts";

const ID = "[A-Za-z0-9_-]{1,64}";
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});

/** One browser call, turned into a contract call. `adapt` turns the contract's answer into the shape the script reads. `file` marks a payment proof:
    Django answers the file's bytes, and the proxy passes the bytes and the content type through (an error is still JSON). */
export type Plan = { path: string; payload: Obj; adapt: (body: unknown) => unknown; file?: boolean; combined?: boolean; image?: boolean };
const same = (b: unknown): unknown => b;

/** The browser's query for the owner routes: plain keys with short values, at most 6; `ids` (a page of order ids, up to 200) may be long, a page `cursor` (the Inbox's, the Contacts') a little. Anything else is dropped. */
export function ownerQuery(search: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of search) {
    if (Object.keys(out).length >= 6) break;
    if (/^[a-z_]{1,32}$/.test(key) && value.length <= (key === "ids" ? 14000 : key === "q" ? 120 : key === "cursor" || key === "stored_cursor" ? 300 : 80)) out[key] = value;
  }
  return out;
}

const FILTER = /^[a-z_]{1,24}$/;
const PACK_KINDS = ["approve", "reject", "shipment", "shipment/correct", "delivery", "return", "address", "contact", "onboarding-link", "registration-entry"];
const PROBLEM_KINDS = ["recheck", "accept", "contact", "close"];
const SHOP_KINDS = ["confirm-receipt", "cancel", "ship", "shipment/correct", "deliver", "return"];

/** The contract call for a browser call, or null when the allow-list does not have it. `segments` are the path after /dashboard/store/api/.
    The browser calls the dash's own paths without the site (pack/orders/..., shop/orders/..., members/..., pack/registrations/...); the contract is
    the same path as a POST, with the query as body fields. A write's body is passed as it is: Django answers 422 for a key it does not know. */
export function planOf(method: string, segments: readonly string[], query: Record<string, string>, body: unknown): Plan | null {
  if (segments.length === 0 || segments.length > 8) return null;
  const rest = segments.join("/");
  const b = obj(body);
  const GET = method === "GET", POST = method === "POST";
  const to = (path: string, payload: Obj = {}, file = false): Plan => ({ path, payload, adapt: same, ...(file ? { file: true } : {}) });
  const m = (re: string): RegExpExecArray | null => new RegExp(`^${re}$`).exec(rest);
  const filter = (): Obj => (query.filter !== undefined && FILTER.test(query.filter) ? { filter: query.filter } : {});

  if (GET && rest === "ping") return to("ping");
  // Overview figures (ClickUp z8uq9muqqw): the Command Center Overview reads its figures with one POST, no body fields (Django takes the store from the session)
  if (POST && rest === "overview") return to("overview");
  // Members who SNS last month (ClickUp z8uq9muqqw): the list upload is a multipart POST the proxy sends on itself (ownerApi), the list read is a plain POST
  if (POST && rest === "overview/sns") return to("overview/sns");
  if (POST && rest === "overview/sns/list") return to("overview/sns/list");
  // Package orders and Registrations
  // J&T bulk file (ClickUp z8uq9mrmka): one POST, the .xls of every Ready-to-ship order of the store (Django answers 422 when there is none)
  if (POST && rest === "jnt-export") return to("jnt-export", {}, true);
  // J&T area check (ClickUp z8uq9mrxxn): the orders whose province, city or barangay J&T will not recognise, JSON, asked before the download
  if (POST && rest === "jnt-export-check") return to("jnt-export-check");
  // J&T tracking upload (ClickUp z8uq9mrmrc): a multipart POST the proxy sends on itself (ownerApi), never through the JSON body path
  if (POST && rest === "jnt-tracking") return to("jnt-tracking");
  // Delivery status file (ClickUp z8uq9mt6n0): the Shipped orders as one .xlsx (a file download like jnt-export), and the file back as a multipart POST (preview, then apply) the proxy sends on itself
  if (POST && rest === "jnt-status-export") return to("jnt-status-export", {}, true);
  if (POST && rest === "jnt-status-upload") return to("jnt-status-upload");
  if (GET && rest === "pack/orders") return to("pack/orders", filter());
  if (GET && m(`pack/orders/${ID}`)) return to(`pack/orders/${segments[2]}`);
  if (GET && m(`pack/orders/${ID}/proofs/${ID}`)) return to(`pack/orders/${segments[2]}/proofs/${segments[4]}`, {}, true);
  if (POST && m(`pack/orders/${ID}/(${PACK_KINDS.join("|")})`)) return to(rest, b);
  // Payment problems (ClickUp z8uq9mqbda): the dash's GET list and its four POST actions
  if (GET && rest === "pack/payment-problems") return to("pack/payment-problems");
  if (POST && m(`pack/payment-problems/${ID}/(${PROBLEM_KINDS.join("|")})`)) return to(rest, b);
  if (GET && rest === "pack/registrations") return to("pack/registrations", filter());
  if (POST && m(`pack/registrations/${ID}/(start|registered)`)) return to(rest, b);
  // Activation cards (ClickUp z8uq9n2utk): get, set aside or put back a registration's card; the owner's counts list, a card back to free, and the card file (preview, then load)
  if (POST && m(`pack/registrations/${ID}/card(/not-working|/put-back)?`)) return to(rest, b);
  if (GET && rest === "pack/activation-cards") return to("pack/activation-cards");
  if (POST && (rest === "pack/activation-cards/load" || m(`pack/activation-cards/${ID}/restore`))) return to(rest, b);
  // Product orders
  if (GET && rest === "shop/orders") return to("shop/orders", filter());
  if (GET && m(`shop/orders/${ID}`)) return to(`shop/orders/${segments[2]}`);
  if (GET && m(`shop/orders/${ID}/proofs/${ID}`)) return to(`shop/orders/${segments[2]}/proofs/${segments[4]}`, {}, true);
  if (POST && m(`shop/orders/${ID}/(${SHOP_KINDS.join("|")})`)) return to(rest, b);
  // Store Contacts (S2, ClickUp z8uq9mpu7e): the dash's PATCH and DELETE are POST .../update/ and .../delete/, and the dash's create is .../add/ (CONTRACT-s2-store-contacts-routes)
  const CT = `(?!(?:status|groups|upload|add|upline)$)${ID}`;
  const PATCH = method === "PATCH", DELETE = method === "DELETE";
  if (GET && rest === "contacts/status") return to("contacts/status");
  if (GET && rest === "contacts/groups") return to("contacts/groups");
  if (POST && rest === "contacts/groups") return to("contacts/groups/add", b);
  if (PATCH && m(`contacts/groups/${ID}`)) return to(`contacts/groups/${segments[2]}/update`, b);
  if (DELETE && m(`contacts/groups/${ID}`)) return to(`contacts/groups/${segments[2]}/delete`);
  if (POST && m("contacts/upload/(check|save)")) return to(rest, b);
  if (GET && rest === "contacts") {
    const p: Obj = {};
    for (const k of ["group", "q", "cursor"]) if (query[k] !== undefined) p[k] = query[k];
    if (query.referrals === "1" || query.referrals === "true") p.referrals = true; // My referrals (CONTRACT partner-ui-fix1-be F4)
    if (query.kind !== undefined && /^(member|distributor|affiliate)$/.test(query.kind)) p.kind = query.kind; // CONTACTS-FILTER-BAR-2: Member | Distributor; MY-TEAM-AFFILIATE-FILTER: Affiliate
    if (query.rank !== undefined && /^(member|distributor|director|senior_director|executive_director|gold_ed|platinum_ed|diamond_ed)$/.test(query.rank)) p.rank = query.rank;
    if (/^[0-9]{1,3}$/.test(query.limit ?? "") && Number(query.limit) > 0) p.limit = Number(query.limit);
    return to("contacts", p);
  }
  if (POST && rest === "contacts") return to("contacts/add", b);
  if (POST && (rest === "contacts/upline" || rest === "contacts/upline/candidates")) return to(rest, b); // OWNER-TRANSFER-SPONSOR-DIAMOND (z8uq9mtbrq): {member_id | invite_id, field, username} and the picker search {field, q}
  if (GET && m(`contacts/${CT}`)) return to(`contacts/${segments[1]}`);
  if (PATCH && m(`contacts/${CT}`)) return to(`contacts/${segments[1]}/update`, b);
  if (DELETE && m(`contacts/${CT}`)) return to(`contacts/${segments[1]}/delete`);
  if (GET && m(`contacts/${CT}/main-group`)) return to(rest);
  // The Legacy Subscribers page (was Legacy Distributor; ONE list, no type filter: LEGACY-SUBSCRIBERS-ONE-PAGE) (the dash's members/distributors list, add and import); the dash's list and add share one path, so add is .../add/
  if (GET && rest === "members/distributors") {
    const p: Obj = {};
    if (query.state !== undefined && /^(all|claimed|unclaimed)$/.test(query.state)) p.state = query.state;
    if (query.q !== undefined) p.q = query.q;
    if (/^[0-9]{1,5}$/.test(query.page ?? "") && Number(query.page) > 0) p.page = Number(query.page);
    return to("members/distributors", p);
  }
  if (POST && rest === "members/distributors") return to("members/distributors/add", b);
  if (POST && rest === "members/distributors/import") return to(rest, b);
  if (POST && m(`members/distributors/${ID}/rank`)) return to(rest, b); // OWNER-RANK-EDIT (z8uq9mq7x3): {rank: a code | "" | null} -> the updated row
  if (POST && m(`members/distributors/${ID}/edit`)) return to(rest, b); // LEGACY-DIST-EDIT (z8uq9mqbt3): {first_name, last_name, mobile?} -> the updated row (an unclaimed row only)
  if (POST && m(`members/${ID}/username`)) return to(rest, b); // REFLINK-IS-USERNAME (z8uq9mq7x3): {username} -> {member_id, username}
  if (POST && m(`members/${ID}/(inactive|reactivate)`)) return to(rest, b); // OWNER-REMOVE-ANSWERS (z8uq9mtbwh): {} -> {id, inactive, deactivated_at}
  // Store Prospect List (S5, ClickUp z8uq9mpu7g): the dash list's own filters (stage, search, page) become body fields
  if (GET && rest === "pack/journey/prospects") return to("pack/journey/prospects", prospectFilters(query));
  if (GET && rest === "pack/journey") return to("pack/journey", query.period !== undefined && /^(7d|30d|all)$/.test(query.period) ? { period: query.period } : {});
  // Command Center 2d Store Settings (ClickUp z8uq9m92fv): the dash's Settings > Business and Settings > Payments calls without the site (the site is the owner's own store), as POSTs with the dash's fields as body fields.
  // The dash's PATCH and DELETE are POST .../update/ and .../remove/ here, its PUT of the Xendit key is POST .../xendit/save/. The badge image is a file; the badge upload and an account's QR are multipart (src/lib/owner-settings.ts).
  if (GET && rest === "settings/site") return to("settings/site");
  if (PATCH && rest === "settings/site") return to("settings/site/update", b);
  if (GET && rest === "settings/business-profile") return to("settings/business-profile");
  if (PATCH && rest === "settings/business-profile") return to("settings/business-profile/update", b);
  if (GET && rest === "settings/business-profile/seal") return to("settings/business-profile/seal", {}, true);
  if (POST && rest === "settings/business-profile/seal") return to("settings/business-profile/seal/upload");
  if (DELETE && rest === "settings/business-profile/seal") return to("settings/business-profile/seal/remove");
  if (GET && rest === "settings/payment-methods") return to("settings/payment-methods");
  if (PATCH && rest === "settings/payment-methods") return to("settings/payment-methods/update", b);
  if (POST && rest === "settings/payment-methods/accounts") return to("settings/payment-methods/accounts/add");
  if (POST && m(`settings/payment-methods/accounts/${ID}`)) return to(`settings/payment-methods/accounts/${segments[3]}/update`);
  if (DELETE && m(`settings/payment-methods/accounts/${ID}`)) return to(`settings/payment-methods/accounts/${segments[3]}/remove`);
  if (POST && rest === "settings/payment-methods/xendit") return to("settings/payment-methods/xendit/save", b);
  if (DELETE && rest === "settings/payment-methods/xendit") return to("settings/payment-methods/xendit/remove");
  // The Business tab's Santé Username row and Shop settings card (the dash's /sites/{id}/sante/settings/ and /sites/{id}/shop-settings/): GET, and PATCH as POST .../update/.
  if (GET && rest === "settings/sante") return to("settings/sante");
  if (PATCH && rest === "settings/sante") return to("settings/sante/update", b);
  if (GET && rest === "settings/shop") return to("settings/shop");
  if (PATCH && rest === "settings/shop") return to("settings/shop/update", b);
  // Command Center > Training editor (ClickUp z8uq9m92fv, 2b; backend apps/members/api_owner_training.py): the dash's /sites/{id}/training/ paths without the site. As elsewhere the dash's GET/PATCH/DELETE become POSTs with the verb in the path; a body is passed as it is (Django answers 400 for a key it does not know). A picture is a multipart POST the proxy sends on itself (ownerApi); the video goes from the browser to Bunny Stream with the signed upload that training/lessons/<id>/video/upload returns.
  if (segments[0] === "training") {
    const T = (tail: string): string => `training/${tail}`;
    const send = (tail: string): Plan => to(T(tail), b);
    const PATCH = method === "PATCH", DELETE = method === "DELETE";
    if (GET && rest === "training/courses") return to(T("courses"));
    if (POST && rest === "training/courses") return send("courses/add");
    if (POST && rest === "training/courses/reorder") return send("courses/reorder");
    if (GET && m(`training/courses/${ID}`)) return to(rest);
    if (PATCH && m(`training/courses/${ID}`)) return send(`courses/${segments[2]}/update`);
    if (DELETE && m(`training/courses/${ID}`)) return to(T(`courses/${segments[2]}/delete`));
    if (POST && m(`training/courses/${ID}/image`)) return to(rest);
    if (DELETE && m(`training/courses/${ID}/image`)) return to(T(`courses/${segments[2]}/image/clear`));
    if (GET && m(`training/courses/${ID}/watch`)) return to(rest);
    if (POST && m(`training/courses/${ID}/modules`)) return send(`courses/${segments[2]}/modules/add`);
    if (POST && m(`training/courses/${ID}/modules/reorder`)) return send(rest.slice(9));
    if (PATCH && m(`training/modules/${ID}`)) return send(`modules/${segments[2]}/update`);
    if (DELETE && m(`training/modules/${ID}`)) return to(T(`modules/${segments[2]}/delete`));
    if (POST && m(`training/modules/${ID}/lessons`)) return send(`modules/${segments[2]}/lessons/add`);
    if (POST && m(`training/modules/${ID}/lessons/reorder`)) return send(rest.slice(9));
    if (PATCH && m(`training/lessons/${ID}`)) return send(`lessons/${segments[2]}/update`);
    if (DELETE && m(`training/lessons/${ID}`)) return to(T(`lessons/${segments[2]}/delete`));
    if (POST && m(`training/lessons/${ID}/image`)) return to(rest);
    if (DELETE && m(`training/lessons/${ID}/image`)) return to(T(`lessons/${segments[2]}/image/clear`));
    if (POST && m(`training/lessons/${ID}/video/upload`)) return to(rest);
    if (GET && m(`training/lessons/${ID}/video`)) return to(rest);
    if (DELETE && m(`training/lessons/${ID}/video`)) return to(T(`lessons/${segments[2]}/video/remove`));
    if (GET && rest === "training/live") return to(T("live"));
    if (POST && rest === "training/live") return send("live/add");
    if (PATCH && m(`training/live/${ID}`)) return send(`live/${segments[2]}/update`);
    if (DELETE && m(`training/live/${ID}`)) return to(T(`live/${segments[2]}/delete`));
    if (POST && m(`training/live/${ID}/thumbnail`)) return to(rest);
    if (DELETE && m(`training/live/${ID}/thumbnail`)) return to(T(`live/${segments[2]}/thumbnail/clear`));
    return null;
  }
  return messengerPlan(method, segments, query, body) ?? inboxPlan(method, segments, query, body) ?? smsPlan(method, segments, query, body) ?? emailPlan(method, segments, query, body) ?? pimPlan(method, segments, query, body) ?? mediaPlan(method, segments, body); // Store Inbox (S3), Store SMS (S4), Email Marketing, the Command Center's Product Information and its Media Library, each its own block below
}

/* The combined Inbox (ClickUp z8uq9n1kk7): Messenger settings, pictures, Broadcast and Schedule. The browser calls the dash's methods and paths without the site
   (contracts: backend API-CONTRACT-SCHEDULE-IMAGE.md and the Messenger settings routes); each becomes the owner's POST. `combined` marks them all: ownerApi
   answers them only for the member site while STOREFRONT_COMBINED_INBOX is on. The four picture uploads are multipart and are sent by ownerApi (PICTURE_ROUTES),
   never from the plan's payload. A fixed word is never read as an id. */
const BID = "(?!(?:latest|audience|picture|scheduled|add|add-picture|list)(?:/|$))[A-Za-z0-9_-]{1,64}";
export function messengerPlan(method: string, segments: readonly string[], query: Record<string, string>, body: unknown): Plan | null {
  const rest = segments.join("/");
  const b = obj(body);
  const GET = method === "GET", POST = method === "POST", PATCH = method === "PATCH";
  const to = (path: string, payload: Obj = {}, extra: Partial<Plan> = {}): Plan => ({ path, payload, adapt: same, combined: true, ...extra });
  const m = (re: string): boolean => new RegExp(`^${re}$`).test(rest);
  if (POST && m(`inquiries/conversations/(?!(?:status|unread|channels|sms)/)${REF}/reply-image`)) return to(rest);
  if (segments[0] !== "inquiries" || segments[1] !== "messenger") return null;
  const M = "inquiries/messenger", B = `${M}/broadcasts`, S = `${B}/scheduled`;
  if (GET && (rest === `${M}/connection` || rest === `${M}/pages`)) return to(rest);
  if (POST && m(`${M}/(start|disconnect)`)) return to(rest);
  if (POST && rest === `${M}/finish`) return to(rest, b);
  if (POST && rest === `${M}/connect`) return to(rest, b);
  if (GET && m(`${M}/images/${ID}`)) return to(rest, {}, { file: true, image: true });
  if (GET && (rest === `${B}/audience` || rest === `${B}/latest`)) return to(rest);
  /* the browser reads a list at its own path; the owner's route for it is a POST .../list/ with the cursor and limit as fields */
  const paged = (): Obj => {
    const p: Obj = {};
    if (query.cursor !== undefined) p.cursor = query.cursor;
    if (/^[0-9]{1,3}$/.test(query.limit ?? "") && Number(query.limit) > 0) p.limit = Number(query.limit);
    return p;
  };
  if (GET && rest === B) return to(`${B}/list`, paged());
  if (POST && rest === B) return to(rest, b);
  if (POST && rest === `${B}/picture`) return to(rest);
  if (GET && m(`${B}/${BID}`)) return to(rest);
  if (POST && m(`${B}/${BID}/stop`)) return to(rest);
  if (GET && rest === S) return to(S, paged());
  if (POST && rest === S) return to(`${S}/add`, b);
  if (POST && rest === `${S}/picture`) return to(`${S}/add-picture`);
  if (PATCH && m(`${S}/${BID}`)) return to(`${rest}/update`, b);
  if (POST && m(`${S}/${BID}/(picture|cancel)`)) return to(rest);
  return null;
}

/** The multipart routes (by contract path) and the fields each takes beside the picture (`image`). */
const PICTURE_FIELDS: [RegExp, readonly string[]][] = [
  [/^inquiries\/conversations\/[A-Za-z0-9_-]{3,128}\/reply-image$/, ["idempotency_key"]],
  [/^inquiries\/messenger\/broadcasts\/picture$/, ["list_id", "request_id", "text", "all_except", "only"]],
  [/^inquiries\/messenger\/broadcasts\/scheduled\/add-picture$/, ["request_id", "scheduled_at", "text"]],
  [/^inquiries\/messenger\/broadcasts\/scheduled\/[A-Za-z0-9_-]{1,64}\/picture$/, ["text", "scheduled_at"]],
];
export const pictureFields = (path: string): readonly string[] | null => PICTURE_FIELDS.find(([re]) => re.test(path))?.[1] ?? null;
/** The server's limit for one picture (Django checks it again). */
export const PICTURE_MAX_BYTES = 4 * 1024 * 1024;

/* Command Center Media Library (ClickUp z8uq9m92fv, step 2c; backend apps/members/api_owner_media.py): the dash's own paths without the site, as POSTs with the query as body fields
   (its PATCH and DELETE are POST .../update/ and .../delete/, its create is media/add/). The image upload (media/<id>/image) is multipart and goes through jntTrackingUpload's way in
   owner-flow.ts (ownerApi), never the JSON path. The video upload is token (a short-lived client token) -> the browser sends the file to the store -> attach; the Command Center page's CSP allows those upload hosts (next.config.ts). */
export function mediaPlan(method: string, segments: readonly string[], body: unknown): Plan | null {
  const rest = segments.join("/");
  if (segments[0] !== "media") return null;
  const b = obj(body);
  const GET = method === "GET", POST = method === "POST", PATCH = method === "PATCH", DELETE = method === "DELETE";
  const to = (path: string, payload: Obj = {}): Plan => ({ path, payload, adapt: same });
  const m = (re: string): boolean => new RegExp(`^${re}$`).test(rest);
  const AID = "(?!(?:reorder|add)(?:/|$))[A-Za-z0-9_-]{1,64}";
  if (GET && rest === "media") return to("media");
  if (POST && rest === "media") return to("media/add", b);
  if (POST && rest === "media/reorder") return to("media/reorder", b);
  if (PATCH && m(`media/${AID}`)) return to(`media/${segments[1]}/update`, b);
  if (DELETE && m(`media/${AID}`)) return to(`media/${segments[1]}/delete`);
  if (POST && m(`media/${AID}/(publish|unpublish)`)) return to(rest, b);
  if (POST && m(`media/${AID}/image`)) return to(rest); // multipart: sent by ownerApi, never from this plan
  if (DELETE && m(`media/${AID}/image`)) return to(`media/${segments[1]}/image/clear`);
  if (POST && m(`media/${AID}/image/(token|attach)`)) return to(rest, b); // an image or poster straight to the media store (up to 10 MB): the token, then the attach call; the file itself never comes through here
  if (POST && m(`media/${AID}/video/(token|attach)`)) return to(rest, b); // the short-lived upload token (never a provider key) and the attach call; the file itself goes browser -> media store / Bunny, never through here
  return null;
}

/* Store Inbox (S3, ClickUp z8uq9mpu7f; CONTRACT-s3-store-inbox-routes): the dash's own paths without the site, as POSTs with the query as body fields. Only the
   routes the ported Inbox scripts call are here; the contract's unread/, comments/status/, sms/*, members/ and contacts routes are not called by the Inbox page
   and are left off. A ref is the dash's (wc_..., em_..., fm_..., cm_... and a hex tail); the static segments are never read as one. */
const REF = `(?!(?:status|unread|channels|sms)$)[A-Za-z0-9_-]{3,128}`;
const INBOX_KEYS = ["stored_cursor", "q", "status", "unread", "answered", "channel", "contact_mobile", "contact_email"]; // the last two: the Prospects drawer's lookup of one contact's thread (CONTRACT partner-ui-fix1-be F6.7)
const COMMENT_KEYS = ["scope", "answered", "unread", "q", "cursor"];
export function inboxPlan(method: string, segments: readonly string[], query: Record<string, string>, body: unknown): Plan | null {
  const rest = segments.join("/");
  const b = obj(body);
  const GET = method === "GET", POST = method === "POST", PATCH = method === "PATCH", DELETE = method === "DELETE";
  const to = (path: string, payload: Obj = {}): Plan => ({ path, payload, adapt: same });
  const m = (re: string): boolean => new RegExp(`^${re}$`).test(rest);
  const pick = (keys: readonly string[]): Obj => {
    const out: Obj = {};
    for (const k of keys) if (query[k] !== undefined) out[k] = query[k];
    return out;
  };
  if (GET && rest === "inquiries/channels") return to("inquiries/channels");
  if (PATCH && rest === "inquiries/channels") return to("inquiries/channels/update", b); // the SMS on/off switch of SMS Marketing > Settings (CONTRACT partner-ui-fix1-be F5): the dash PUT is a POST .../update/ here
  if (GET && rest === "inquiries/unread") return to("inquiries/unread", pick(["channel"])); // the unread count; channel "sms" is the SMS Marketing Inbox count (CONTRACT partner-ui-fix1-be F5)
  // The store's own SMS gateway phone (F6.2-6): the dash's sms-gateway/ paths without the site, as POSTs
  if (GET && rest === "sms-gateway") return to("sms-gateway");
  if (POST && m("sms-gateway/(register|rotate|disable|step-up)")) return to(rest, b);
  if (GET && rest === "inquiries/sms/status") return to("inquiries/sms/status"); // SMS Marketing: the text composer's status (PARTNER-UI-UPDATE-1-FIX-2 G4)
  if (POST && rest === "inquiries/sms/compose") return to("inquiries/sms/compose", b); // SMS Marketing: start a new text, {member_id | contact_id | prospect_mobile, text, idempotency_key} (G4; prospect_mobile: the Prospects drawer, z8uq9mq80f)
  // SMS quick reply templates (QUICK-REPLY-TEMPLATES, ClickUp z8uq9mtbu8): the dash's GET/POST .../sms/templates/ and PATCH/DELETE .../sms/templates/{id}/ are the proxy's POST sub-paths
  // inquiries/sms/templates/, .../templates/add/, .../templates/{id}/update/ and .../templates/{id}/delete/ (the dash's PATCH and DELETE answers are the update and delete answers)
  const TID = "[A-Za-z0-9_-]{1,64}";
  if (GET && rest === "inquiries/sms/templates") return to("inquiries/sms/templates");
  if (POST && rest === "inquiries/sms/templates") return to("inquiries/sms/templates/add", b);
  if (PATCH && m(`inquiries/sms/templates/${TID}`)) return to(`inquiries/sms/templates/${segments[3]}/update`, b);
  if (DELETE && m(`inquiries/sms/templates/${TID}`)) return to(`inquiries/sms/templates/${segments[3]}/delete`);
  if (GET && rest === "members") return to("members", pick(["q"])); // the plain member search of the New SMS picker (G4)
  if (GET && rest === "inquiries/conversations") return to("inquiries/conversations", pick(INBOX_KEYS));
  if (GET && m(`inquiries/conversations/${REF}`)) return to(rest);
  if (POST && m(`inquiries/conversations/${REF}/(reply|close|reopen|read)`)) return to(rest, b);
  if (POST && rest === "inquiries/bulk-close") return to("inquiries/bulk-close", b); // SMS Marketing Inbox: close many texts at once, {refs: [1..100]} -> {closed, skipped} (ClickUp z8uq9mrkhp)
  if (GET && rest === "inquiries/comments") return to("inquiries/comments", pick(COMMENT_KEYS));
  if (GET && m(`inquiries/comments/${REF}`)) return to(rest);
  if (POST && m(`inquiries/comments/${REF}/(read|reply|private-reply|hide)`)) return to(rest, b);
  return null;
}

/* Store SMS (S4, ClickUp z8uq9mpued; CONTRACT-s4-store-sms-routes): Bulk SMS and Schedule SMS, the dash's own paths without the site, as POSTs with the query as body fields.
   Exactly the routes the ported screens call (store-sms-bulk.js, store-sms-schedule.js) and nothing else. The dash's list and create share one path (batches, scheduled), and
   its PATCH is a POST .../update/: create is .../create/ and update is .../{id}/update/ on the contract side. The group and contact pickers are the S2 routes above
   (contacts/status, contacts/groups, contacts). A batch id is the dash's; the static words (create, update) are never read as one. */
const BATCH = "(?!(?:create|update)$)[A-Za-z0-9_-]{1,64}";
export function smsPlan(method: string, segments: readonly string[], query: Record<string, string>, body: unknown): Plan | null {
  const rest = segments.join("/");
  const b = obj(body);
  const GET = method === "GET", POST = method === "POST", PATCH = method === "PATCH";
  const to = (path: string, payload: Obj = {}): Plan => ({ path, payload, adapt: same });
  const m = (re: string): boolean => new RegExp(`^${re}$`).test(rest);
  const paged = (): Obj => {
    const out: Obj = {};
    if (query.cursor !== undefined) out.cursor = query.cursor;
    if (/^[0-9]{1,3}$/.test(query.limit ?? "") && Number(query.limit) > 0) out.limit = Number(query.limit);
    return out;
  };
  const B = "inquiries/sms/bulk";
  if (GET && rest === `${B}/status`) return to(rest);
  if (POST && m(`${B}/(audience|preview|test)`)) return to(rest, b);
  if (GET && rest === `${B}/batches`) return to(rest, paged());
  if (POST && rest === `${B}/batches`) return to(`${B}/batches/create`, b);
  if (GET && m(`${B}/batches/${BATCH}`)) return to(rest, paged());
  if (POST && m(`${B}/batches/${BATCH}/(stop|continue)`)) return to(rest, b);
  if (GET && rest === `${B}/scheduled`) return to(rest, paged());
  if (POST && rest === `${B}/scheduled`) return to(`${B}/scheduled/create`, b);
  if (GET && m(`${B}/scheduled/${BATCH}`)) return to(rest);
  if (PATCH && m(`${B}/scheduled/${BATCH}`)) return to(`${rest}/update`, b);
  if (POST && m(`${B}/scheduled/${BATCH}/cancel`)) return to(rest, b);
  return null;
}

/* Email Marketing (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU and EMAIL-MARKETING-DECISIONS): the same dash-shaped paths without the site, as POSTs with the query as body fields. The inbox routes
   of the email channel are the Inbox's own (inquiries/conversations/ with channel "email", unread/, bulk-close/, members/ above); these are the email-only ones: the status (is it open for this store),
   the sender's settings (read, and update as a POST .../update/), compose (a new email to a member or an address), and bulk email: list, preview, create, one batch, update (a scheduled batch only)
   and cancel. The static words (preview, create, update) are never read as a batch id. Exactly the routes store-email*.js and store-inbox.js call, and nothing else. */
export function emailPlan(method: string, segments: readonly string[], query: Record<string, string>, body: unknown): Plan | null {
  const rest = segments.join("/");
  const b = obj(body);
  const GET = method === "GET", POST = method === "POST";
  const to = (path: string, payload: Obj = {}): Plan => ({ path, payload, adapt: same });
  const m = (re: string): boolean => new RegExp(`^${re}$`).test(rest);
  if (GET && rest === "inquiries/email/status") return to(rest);
  if (GET && rest === "inquiries/email/settings") return to(rest);
  if (POST && rest === "inquiries/email/settings/update") return to(rest, b);
  if (POST && rest === "inquiries/email/compose") return to(rest, b);
  if (GET && rest === "email/bulk") {
    const out: Obj = {};
    if (query.cursor !== undefined) out.cursor = query.cursor;
    if (/^[0-9]{1,3}$/.test(query.limit ?? "") && Number(query.limit) > 0) out.limit = Number(query.limit);
    return to(rest, out);
  }
  if (POST && m("email/bulk/(preview|create)")) return to(rest, b);
  const ID_ = "(?!(?:preview|create|update)$)[A-Za-z0-9_-]{1,64}";
  if (GET && m(`email/bulk/${ID_}`)) return to(rest);
  if (POST && m(`email/bulk/${ID_}/(update|cancel)`)) return to(rest, b);
  return null;
}

// Command Center 2f Product Information (ClickUp z8uq9m92fv)
/* The dash's Product Information editor (the HQ staff paths of apps/education/staff_pim.py without /staff/v1/, `me/` as pim/me/), as POSTs to
   member/owner/pim/c/<rest>/ with {method, query, data}: Django runs the SAME staff_pim routing the dash route uses, behind the owner gate and the catalog_owner rule.
   Exactly the routes the ported editor calls (js/store-pim-*.js) and nothing else. A file upload (an image or a PDF, a marketing resource's file) is a multipart POST the
   proxy sends on itself (ownerApi) to pim/u/..., and a media file is read through the one file route (`file`). The site is never taken from the browser. */
export const PIM_KINDS = ["categories", "families", "variants", "groups", "ingredients", "topics", "research", "faqs", "distributor-items", "marketing-resources", "certifications", "product-topics", "product-research"];
const PIM_KEYS = ["q", "status", "category", "family", "topic", "research", "ingredient", "year", "study_type", "type", "scope", "kind", "cursor"];
export function pimPlan(method: string, segments: readonly string[], query: Record<string, string>, body: unknown): Plan | null {
  if (segments[0] !== "pim") return null;
  const rest = segments.slice(1).join("/");
  const b = obj(body);
  const GET = method === "GET", POST = method === "POST", PATCH = method === "PATCH";
  const K = `(?:${PIM_KINDS.join("|")})`;
  const m = (re: string): boolean => new RegExp(`^${re}$`).test(rest);
  const call = (verb: string, payload: Obj = {}, file = false): Plan => ({ path: `pim/c/${rest}`, payload: { method: verb, ...payload }, adapt: same, ...(file ? { file: true } : {}) });
  const read = (): Plan => {
    const q: Obj = {};
    for (const k of PIM_KEYS) if (query[k] !== undefined) q[k] = query[k];
    return call("GET", { query: q });
  };
  if (GET && rest === "me") return read();
  if (GET && (m(K) || m(`${K}/${ID}`) || m(`variants/${ID}/preview`) || rest === "media" || m(`media/${ID}`))) return read();
  if (GET && m(`media/${ID}/file`)) return call("GET", {}, true);
  if (GET && m(`media/${ID}/video/status`)) return read(); // a video file's processing state, polled while Bunny encodes (the dash's pim-video.js)
  if (POST && rest === "media/video/upload") return call("POST", { data: b }); // {name, size, alt}: Django makes the video in the store's own Stream library and answers the signed tus upload (no provider key)
  if (POST && (m(K) || rest === "media" || rest === "bulk-assign" || m(`${K}/${ID}/status`) || m(`families/${ID}/new-variant`) || m(`variants/${ID}/duplicate`))) return call("POST", { data: b });
  if (PATCH && (m(`${K}/${ID}`) || m(`media/${ID}`))) return call("PATCH", { data: b });
  if (POST && m(`marketing-resources/${ID}/file`)) return { path: `pim/u/${rest}`, payload: {}, adapt: same }; // multipart: sent by ownerApi, never through the JSON body path
  return null;
}

/** The Prospect List's filters: a stage (a code), a search text, a funnel (pack_page or upgrade_sale) and a page number; anything that does not fit is left out, never sent. */
function prospectFilters(query: Record<string, string>): Obj {
  const out: Obj = {};
  if (query.stage !== undefined && FILTER.test(query.stage)) out.stage = query.stage;
  if (query.q !== undefined && query.q.trim() !== "") out.q = query.q.trim();
  if (query.page !== undefined && /^[0-9]{1,6}$/.test(query.page)) out.page = Number(query.page);
  if (query.funnel === "pack_page" || query.funnel === "upgrade_sale") out.funnel = query.funnel; // PARTNERSHIP-UI (z8uq9mqbcd): only the two funnels; All funnels sends nothing
  return out;
}

/** The statuses Django may answer that the page scripts understand; the body is passed on. Anything else is "failed". */
export const PASS = new Set([200, 201, 204, 400, 403, 404, 409, 410, 413, 422, 429, 503]);

/** A payment proof: the image types the backend stores, and a PDF. Any other type is sent as an opaque download. */
export const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const FILE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "application/vnd.ms-excel", XLSX]);
const FILE_MAX = 12_000_000;

const TIMEOUT_MS = 10000;
/** The two CSV writes (the Legacy Distributor list import and the Store Contacts upload save) walk a whole file on the backend and can take longer than
    10 s; they alone wait up to this long. It must stay under maxDuration of the store api route (60 s). contacts/upload/check stays at TIMEOUT_MS. */
export const CSV_WRITE_TIMEOUT_MS = 55000;
const CSV_WRITES = new Set(["members/distributors/import", "contacts/upload/save", "pack/activation-cards/load"]);
/** Connect and disconnect wait on Facebook (up to two 10 s calls of the backend's own), so they get the long wait too; so do the picture uploads (memberOwnerUpload). */
const PROVIDER_WRITES = new Set(["inquiries/messenger/connect", "inquiries/messenger/disconnect"]);
export const timeoutFor = (path: string): number => (CSV_WRITES.has(path) || PROVIDER_WRITES.has(path) ? CSV_WRITE_TIMEOUT_MS : TIMEOUT_MS);

export type OwnerArgs = { host: string; token: string; visitor_ip?: string; plan: Plan };
export type OwnerAnswer = { state: "ok"; status: number; body: unknown } | { state: "file"; type: string; bytes: ArrayBuffer; disposition?: string } | { state: "failed" };

type Env = Pick<StorefrontEnv, "apiBase" | "secret">;

/** One call to Django for the browser. Never logs a token. */
export async function memberOwner(a: OwnerArgs, c: Calls & { env: Env }): Promise<OwnerAnswer> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: owner call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return { state: "failed" };
  }
  const payload = { ...a.plan.payload, host: a.host, token: a.token, visitor_ip: a.visitor_ip || undefined }; // always the server's: JSON drops undefined, so a browser-sent one never goes on
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/member/owner/${a.plan.path}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.env.secret}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutFor(a.plan.path)),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    log(name === "TimeoutError" || name === "AbortError" ? "the API did not answer in time" : "the API could not be reached");
    return { state: "failed" };
  }
  if (a.plan.file && response.status === 200 && !(response.headers.get("content-type") ?? "").includes("json")) {
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    try {
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength === 0 || bytes.byteLength > FILE_MAX) {
        log("the proof file was empty or too large");
        return { state: "failed" };
      }
      const disposition = (response.headers.get("content-disposition") ?? "").trim();
      return { state: "file", type: FILE_TYPES.has(type) ? type : "application/octet-stream", bytes, ...(disposition ? { disposition } : {}) };
    } catch {
      log("the proof file could not be read");
      return { state: "failed" };
    }
  }
  if (response.status === 204) return { state: "ok", status: 204, body: null };
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log(`the API answered ${response.status} without JSON`);
    return { state: "failed" };
  }
  /* Django's own 502 (Facebook did not answer) is a plain answer for the combined screens; a gateway's 502 has no such body. */
  const providerDown = response.status === 502 && a.plan.combined === true && typeof (body as { error?: { code?: unknown } } | null)?.error?.code === "string";
  if (!PASS.has(response.status) && !providerDown) {
    log(`the API answered ${response.status}`);
    return { state: "failed" };
  }
  if (response.status === 404) return { state: "ok", status: 404, body: { error: { code: "not_found", message: "Not found." } } };
  return { state: "ok", status: response.status, body: response.status === 200 || response.status === 201 ? a.plan.adapt(body) : body };
}

/** The most the proxy takes for the J&T tracking file. The exported .xls is about 4 MB (the Addressing guide sheet is most of it) and a Vercel function
    takes at most 4.5 MB of request body, so the cap sits just under that; Django's own limit is 8 MB. */
export const UPLOAD_MAX_BYTES = 4_400_000;

/** One multipart call to Django for the browser (the J&T tracking file): host, token, visitor_ip and the file field `file` (`field` names another: the Inbox's pictures are `image`). Django answers JSON. Never logs a token. */
export async function memberOwnerUpload(a: { host: string; token: string; visitor_ip?: string; path: string; file: File; field?: string; apply?: boolean; fields?: Record<string, string> }, c: Calls & { env: Env }): Promise<OwnerAnswer> {
  const log = c.log ?? ((reason: string) => console.error(`storefront: owner call failed: ${reason}`));
  if (c.env.secret.length < SECRET_MIN_LENGTH) {
    log("STOREFRONT_SERVER_SECRET is not set");
    return { state: "failed" };
  }
  const form = new FormData();
  form.set("host", a.host);
  form.set("token", a.token);
  if (a.visitor_ip) form.set("visitor_ip", a.visitor_ip);
  for (const [k, v] of Object.entries(a.fields ?? {})) form.set(k, v);
  form.set(a.field ?? "file", a.file, a.file.name || (a.field ? "picture" : "jnt.xls"));
  if (a.apply !== undefined) form.set("apply", a.apply ? "true" : "false");
  let response: Response;
  try {
    response = await (c.fetchImpl ?? fetch)(`${c.env.apiBase}/storefront/v1/member/owner/${a.path}/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.env.secret}`, Accept: "application/json" },
      body: form,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(CSV_WRITE_TIMEOUT_MS),
    });
  } catch {
    log("the API could not be reached for an upload");
    return { state: "failed" };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    log(`the API answered ${response.status} without JSON`);
    return { state: "failed" };
  }
  if (!PASS.has(response.status)) {
    log(`the API answered ${response.status}`);
    return { state: "failed" };
  }
  if (response.status === 404) return { state: "ok", status: 404, body: { error: { code: "not_found", message: "Not found." } } };
  return { state: "ok", status: response.status, body };
}
