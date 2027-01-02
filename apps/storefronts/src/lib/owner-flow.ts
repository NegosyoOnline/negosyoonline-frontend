/* The store owner's pages in the Santé Dashboard and their proxy (ClickUp z8uq9mpr5g, S0 of the sales menus). Same rules as the other member pages
   (src/lib/sms-flow.ts): a dead session clears the cookie and goes to the store home; a rejected order goes to My Purchases.
   Anything that is not the verified owner gets the neutral 404, as if the route did not exist: a member whose /me does not say
   capabilities.store_owner, and an owner whose server-side ping (POST /storefront/v1/member/owner/ping/) is not ok. */
import { appPromptFor } from "./app-prompt.ts";
import { html, htmlResponse } from "./html.ts";
import { asset } from "./assets.ts";
import { lockedHome, session, type Dash } from "./dashboard-flow.ts";
import { canLegacyDistributor, isStoreOwner, memberOwnerPing } from "./django.ts";
import { isPimUpload, pimUpload } from "./owner-pim.ts";
import { memberOwner, memberOwnerUpload, ownerQuery, pictureFields, planOf, PICTURE_MAX_BYTES, UPLOAD_MAX_BYTES, XLSX } from "./member-owner.ts";
import { combinedInboxSwitch } from "./env.ts";
import { isSettingsUpload, settingsUpload } from "./owner-settings.ts";
import { PARTNERSHIP_SCRIPT, PARTNERSHIP_STYLE, partnershipFrameData } from "./partnership-flow.ts";
import { redirect } from "./member.ts";
import { PARTNERSHIP_PATH } from "../views/sante/partnership.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { ccModuleAssets, commandCenterContent } from "../views/sante/command-center.ts";
import { chrome, COMMAND_CENTER_PATH, memberDocument } from "../views/sante/member.ts";
import { COMBINED_INBOX_SCRIPTS, COMBINED_INBOX_STYLES, CONTACTS_STYLES, EMAIL_SCRIPTS, EMAIL_STYLES, INBOX_SCRIPTS, INBOX_STYLES, OWNER_SCRIPTS, LEGACY_SCRIPTS, LEGACY_STYLES, OWNER_STYLES, SMS_SCRIPTS, SMS_STYLES, STORE_INBOX_PATH, storeEmailContent, storeInboxContent, storeSmsContent } from "../views/sante/owner.ts";

/** The Orders item's scripts: the Orders page's own, without its boot script (store-boot.js started the screen at load; in the Command Center js/pack-partnership.js starts it when the item opens). */
const ORDERS_SCRIPTS = OWNER_SCRIPTS.filter((s) => s !== "js/store-boot.js");

/** The combined Inbox (ClickUp z8uq9n1kk7) is for the member site only, and only while STOREFRONT_COMBINED_INBOX is on. Decided here, from the site the
    server looked up: never from the address or anything the browser says. A failed member-site lookup leaves `member_site` unset, so it is off. */
export const combinedInbox = (d: Dash): boolean => combinedInboxSwitch() && d.site.member_site === true;

/** The owner's name, or the answer that ends the request (a 404 for anyone who is not the verified owner). */
async function gate(d: Dash): Promise<{ response: Response } | { name: string; member: Parameters<typeof isStoreOwner>[0] }> {
  const s = await session(d);
  if ("response" in s) return s;
  if (!isStoreOwner(s.member)) return { response: neutralNotFound() };
  /* Only for the owner: the ownership ping and the lock read are independent, asked together. */
  const [ping, locked] = await Promise.all([memberOwnerPing({ host: d.call.host, token: d.call.member_token }, d.calls), lockedHome(d)]);
  if (ping.state !== "ok") return { response: neutralNotFound() };
  if (locked) return { response: locked };
  return { name: s.member.full_name, member: s.member };
}

/** GET /dashboard/command-center/ (ClickUp z8uq9m92fv, step 2a): the store owner's Command Center. Anyone who is not the verified owner gets the neutral 404 (the same gate as the other owner pages).
    Only Legacy Subscribers has content in this step; it shows, and is the default item, only for the account the backend allows (capabilities.legacy_distributor). Its screen needs the owner shim and the phone box. */
export async function commandCenterPage(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  const legacy = canLegacyDistributor(g.member);
  const mods = ccModuleAssets(); // the screens of the other items, once each (the owner shim stays first)
  const uniq = (l: string[]) => [...new Set(l)];
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), {
    title: "Command Center", member: g.name, current: "command-center", content: commandCenterContent(legacy),
    scripts: uniq(["js/owner-dash.js", "js/phone-box.js", ...ORDERS_SCRIPTS, ...(legacy ? LEGACY_SCRIPTS : []), ...mods.scripts, PARTNERSHIP_SCRIPT]),
    styles: uniq([PARTNERSHIP_STYLE, ...CONTACTS_STYLES, ...OWNER_STYLES, ...(legacy ? LEGACY_STYLES : []), ...mods.styles]),
  }));
}

/** GET /dashboard/store-orders/ (and anything under it): the owner's Orders are now the Orders item of the Command Center (ORDERS-MENU, z8uq9mwhfr). The old address redirects there, keeping
    the query (?filter=, ?order=, ?tab=) so old links, notifications and bookmarks still open the same list. The Command Center does its own sign-in and owner checks. */
export async function storeOrdersPage(d: Dash): Promise<Response> {
  return redirect(`${COMMAND_CENTER_PATH}${new URL(d.call.request.url).search}#orders`, 308);
}

/** GET /dashboard/partnership/store-prospects/: the owner's Prospect List is now the Prospects tab of the Partnership page (one Prospects menu item, PARTNER-UI-UPDATE-1-FIX-1);
    the old address redirects there so old links still land. The Partnership page does its own sign-in and owner checks. */
export async function storeProspectsPage(_d: Dash): Promise<Response> {
  return redirect(`${PARTNERSHIP_PATH}#prospects`, 308);
}

/** The Inbox is shown again (EMAIL-MARKETING-DECISIONS, Coach Ed 2026-12-11): set to false to hide the route (it then answers the neutral 404; its menu item is in views/sante/partnership.ts). */
export const STORE_INBOX_ENABLED = true;

/** GET /dashboard/partnership/store-inbox/: the owner's Inbox, a page of the Partnership frame: the platform tabs SMS | Email over the Inbox screen of store-inbox.js. */
export async function storeInboxPage(d: Dash): Promise<Response> {
  if (!STORE_INBOX_ENABLED) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const combined = combinedInbox(d);
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), {
    title: "Inbox", member: g.name, current: "partnership", content: storeInboxContent(await partnershipFrameData(d, g.member), combined), scripts: [PARTNERSHIP_SCRIPT, ...(combined ? COMBINED_INBOX_SCRIPTS : INBOX_SCRIPTS)], styles: combined ? COMBINED_INBOX_STYLES : INBOX_STYLES,
    ...(combined ? { head: html`<script src="${asset("js/store-inbox-ticket.js")}"></script>` } : {}),
  }));
}

/** For the combined Inbox the two marketing pages are screens of the Inbox page (ClickUp z8uq9n1kk7): the old address goes to the matching one. Temporary, since the switch can be turned back.
    A fragment (the old #inbox) is kept by the browser; js/store-inbox-hub.js reads it. */
function toInboxScreen(d: Dash, channel: "sms" | "email"): Response {
  const tab = new URL(d.call.request.url).searchParams.get("tab");
  return redirect(`${STORE_INBOX_PATH}?screen=${channel}-${tab === "schedule" || tab === "settings" ? tab : "bulk"}`, 307);
}

/** GET /dashboard/partnership/store-sms/: the owner's Store SMS (Bulk SMS, Schedule SMS), a tab of the Partnership page; the screens are drawn by the ported scripts. */
export async function storeSmsPage(d: Dash): Promise<Response> {
  /* the texts' Inbox moved to Partnership > Inbox (EMAIL-MARKETING-DECISIONS): an old Inbox address (?tab=inbox) goes there, on its SMS tab (the old #inbox hash is sent on by store-sms-boot.js) */
  if (new URL(d.call.request.url).searchParams.get("tab") === "inbox") return redirect(`${STORE_INBOX_PATH}?tab=sms`, 308);
  const g = await gate(d);
  if ("response" in g) return g.response;
  if (combinedInbox(d)) return toInboxScreen(d, "sms");
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), {
    title: "SMS Marketing", member: g.name, current: "partnership", content: storeSmsContent(await partnershipFrameData(d, g.member)), scripts: [PARTNERSHIP_SCRIPT, ...SMS_SCRIPTS], styles: SMS_STYLES,
  }));
}

/** GET /dashboard/partnership/store-email/: the owner's Email Marketing (Bulk, Schedule, Setting), a page of the Partnership frame; the screens are drawn by the scripts. The page is the neutral 404 for anyone who is
    not the verified owner; while the backend's email switch is off the menu item is hidden and the page itself says "not available yet" (its own probe of inquiries/email/status/). */
export async function storeEmailPage(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  if (combinedInbox(d)) return toInboxScreen(d, "email");
  const frame = await partnershipFrameData(d, g.member);
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), {
    title: "Email Marketing", member: g.name, current: "partnership", content: storeEmailContent(frame), scripts: [PARTNERSHIP_SCRIPT, ...EMAIL_SCRIPTS], styles: EMAIL_STYLES,
  }));
}

/** GET /dashboard/partnership/store-contacts/: the owner's Store Contacts are now the My Team tab of the Partnership page (one My Team item, PARTNER-UI-UPDATE-1-FIX-1 F4); the old
    address redirects there so old links still land. No data moves. */
export async function storeContactsPage(d: Dash): Promise<Response> {
  /* the old ?tab=legacy link goes to the Partnership page, which sends the one allowed account to the Legacy Distributor item and everyone else to the plain page */
  if (new URL(d.call.request.url).searchParams.get("tab") === "legacy") return redirect(`${PARTNERSHIP_PATH}?tab=legacy`, 308);
  return redirect(`${PARTNERSHIP_PATH}#team`, 308);
}

const json = (body: unknown, status: number): Response =>
  status === 204 ? new Response(null, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } }) :
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const refusal = (status: number, code: string, message: string): Response => json({ error: { code, message } }, status);

/** The download name: the J&T bulk file keeps its fixed name; the status file takes Django's own (shipped-orders-YYYY-MM-DD.xlsx) when it is a plain safe name. */
const SAFE_DISPOSITION = /^attachment; filename="[\w.-]{1,120}\.xlsx"$/;
function disposition(a: { type: string; disposition?: string }): string {
  if (a.type === "application/vnd.ms-excel") return 'attachment; filename="jnt-bulk-orders.xls"';
  if (a.type === XLSX) return a.disposition !== undefined && SAFE_DISPOSITION.test(a.disposition) ? a.disposition : 'attachment; filename="shipped-orders.xlsx"';
  return "attachment";
}

/** The J&T tracking upload (ClickUp z8uq9mrmrc): the browser posts the one file as multipart; it is size-checked here and handed to Django as multipart. */
async function jntTrackingUpload(d: Dash, path = "jnt-tracking"): Promise<Response> {
  const declared = Number(d.call.request.headers.get("content-length") ?? "0");
  if (declared > UPLOAD_MAX_BYTES + 4096) return refusal(413, "too_large", "That file is too large to upload.");
  let file: FormDataEntryValue | null;
  let apply: FormDataEntryValue | null = null;
  try {
    const form = await d.call.request.formData();
    file = form.get("file");
    apply = form.get("apply");
  } catch {
    return refusal(400, "bad_request", "The request could not be read.");
  }
  if (!(file instanceof File) || file.size === 0) return refusal(422, "invalid_file", path === "overview/sns" ? "Choose the .xlsx or .csv list to upload." : "Choose the J&T file with your tracking numbers.");
  if (file.size > UPLOAD_MAX_BYTES) return refusal(413, "too_large", "That file is too large to upload.");
  const answer = await memberOwnerUpload({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, path, file, ...(path === "jnt-status-upload" ? { apply: apply === "true" } : {}) }, d.calls);
  if (answer.state !== "ok") return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  return json(answer.body, answer.status);
}

/** The Media Library image (ClickUp z8uq9m92fv, 2c): the browser posts `file` and `kind` (file | poster | thumb) as multipart; size-checked here (the proxy's 4.4 MB), handed to Django as multipart. */
async function mediaImageUpload(d: Dash, path: string): Promise<Response> {
  const declared = Number(d.call.request.headers.get("content-length") ?? "0");
  if (declared > UPLOAD_MAX_BYTES + 4096) return refusal(413, "too_large", "That picture is too large to upload.");
  let file: FormDataEntryValue | null;
  let kind: FormDataEntryValue | null;
  try {
    const form = await d.call.request.formData();
    file = form.get("file");
    kind = form.get("kind");
  } catch {
    return refusal(400, "bad_request", "The request could not be read.");
  }
  if (!(file instanceof File) || file.size === 0) return refusal(422, "invalid_file", "Choose a picture first.");
  if (file.size > UPLOAD_MAX_BYTES) return refusal(413, "too_large", "That picture is too large to upload.");
  if (kind !== "file" && kind !== "poster" && kind !== "thumb") return refusal(422, "invalid_kind", "Choose file, thumb or poster.");
  const answer = await memberOwnerUpload({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, path, file, fields: { kind } }, d.calls);
  if (answer.state !== "ok") return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  return json(answer.body, answer.status);
}

/** A Messenger picture (reply, Broadcast, Schedule): the browser posts `image` and the route's own fields as multipart; nothing else is passed on. A picture over the
    backend's 4 MB is refused here with the backend's own words (a Vercel function takes at most 4.5 MB of body, so a larger one never gets this far). */
async function pictureUpload(d: Dash, path: string, names: readonly string[]): Promise<Response> {
  const invalid = (message: string): Response => json({ error: { code: "invalid", message, fields: { image: [message] } } }, 422);
  const TOO_LARGE = "The picture is at most 4 MB.";
  if (Number(d.call.request.headers.get("content-length") ?? "0") > 4_500_000) return invalid(TOO_LARGE);
  let form: FormData;
  try {
    form = await d.call.request.formData();
  } catch {
    return refusal(400, "invalid_request", "We could not read that upload.");
  }
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return invalid("Choose a picture.");
  if (file.size > PICTURE_MAX_BYTES) return invalid(TOO_LARGE);
  const fields: Record<string, string> = {};
  for (const name of names) {
    const value = form.get(name);
    if (typeof value === "string") fields[name] = value;
  }
  const answer = await memberOwnerUpload({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, path, file, field: "image", fields }, d.calls);
  if (answer.state !== "ok") return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  return json(answer.body, answer.status);
}

/** /dashboard/store/api/<rest>: the owner scripts' calls, passed to Django when the allow-list has them. The cookie is the session; the browser sees
    only Django's own JSON. A signed-out browser is a 401 (the script then goes to the store home). */
export async function ownerApi(d: Dash, segments: readonly string[]): Promise<Response> {
  const method = d.call.request.method.toUpperCase();
  const query = ownerQuery(new URL(d.call.request.url).searchParams);
  const allowed = planOf(method, segments, query, {});
  if (allowed === null || (allowed.combined && !combinedInbox(d))) return refusal(404, "not_found", "Not found.");
  if (!d.call.member_token) return refusal(401, "signed_out", "Please sign in again.");
  if (method === "POST" && segments.join("/") === "jnt-tracking") return jntTrackingUpload(d);
  if (method === "POST" && isSettingsUpload(allowed.path)) return settingsUpload(d, allowed.path); // Command Center 2d Store Settings: the badge and a payment account's QR (multipart)
  if (method === "POST" && segments.join("/") === "jnt-status-upload") return jntTrackingUpload(d, "jnt-status-upload");
  if (method === "POST" && /^training\/(courses|lessons)\/[A-Za-z0-9_-]{1,64}\/image$|^training\/live\/[A-Za-z0-9_-]{1,64}\/thumbnail$/.test(segments.join("/"))) return jntTrackingUpload(d, segments.join("/")); // Command Center Training pictures (ClickUp z8uq9m92fv, 2b): the same single-file multipart post
  if (isPimUpload(method, segments, d.call.request.headers.get("content-type"))) return pimUpload(d, segments); // Command Center 2f: the Product Information editor's image, PDF and resource-file uploads (src/lib/owner-pim.ts)
  if (method === "POST" && /^media\/[A-Za-z0-9_-]{1,64}\/image$/.test(segments.join("/"))) return mediaImageUpload(d, segments.join("/")); // Command Center Media Library (z8uq9m92fv, 2c)
  if (method === "POST" && segments.join("/") === "overview/sns") return jntTrackingUpload(d, "overview/sns");
  const picture = method === "POST" && allowed.combined ? pictureFields(allowed.path) : null;
  if (picture) return pictureUpload(d, allowed.path, picture);
  let body: unknown = null;
  if (method === "POST" || method === "PATCH") {
    try {
      const text = await d.call.request.text();
      /* a Contacts CSV (up to 1 MB of text, sent as one field) is the one large body */
      /* so is a Broadcast's list of the people ticked or unticked, and the activation card file (up to 5,000 rows) */
      if (text.length > (/^(contacts\/upload|members\/distributors\/import|inquiries\/messenger\/broadcasts|pack\/activation-cards\/load)\//.test(segments.join("/") + "/") ? 1_300_000 : 100_000)) return refusal(413, "too_large", "That is too large to send.");
      if (text.trim()) body = JSON.parse(text);
    } catch {
      return refusal(400, "bad_request", "The request could not be read.");
    }
    if (body !== null && (typeof body !== "object" || Array.isArray(body))) return refusal(400, "bad_request", "The request could not be read.");
  }
  const plan = planOf(method, segments, query, body);
  if (plan === null) return refusal(404, "not_found", "Not found.");
  const answer = await memberOwner({ host: d.call.host, token: d.call.member_token, visitor_ip: d.call.visitor_ip, plan }, d.calls);
  if (answer.state === "file") {
    /* a stored Messenger picture is shown inside the page */
    const shown = plan.image === true && (answer.type === "image/jpeg" || answer.type === "image/png") ? "inline" : disposition(answer);
    return new Response(answer.bytes, { status: 200, headers: { "Content-Type": answer.type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex", "Content-Disposition": shown } });
  }
  if (answer.state !== "ok") return refusal(503, "unavailable", "We could not reach the server. Please try again shortly.");
  return json(answer.body, answer.status);
}
