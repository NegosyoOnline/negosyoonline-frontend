/* The member Partnership page, /dashboard/partnership/ (Partner HQ). Same rules as the Training and Media pages: a dead session clears
   the cookie and goes to the store home; a rejected order goes to My Purchases; a 404 on the page itself is the neutral page.
   The referral link, Prospects and My Team come from member/partnership/ (ClickUp z8uq9mnv7f); when that read is none or fails (404, error, bad answer) they draw the
   empty states from EMPTY_HUB (src/views/sante/partnership-config.ts), never an error page. A failed Training or Media read only empties its own tab. The SMS Marketing tab shows when the member's /me answer says capabilities.sms_marketing is
   true (a Distributor); the field is read here from the member object, so it works before and after the claim branch adds it to the type. */
import { appPromptFor } from "./app-prompt.ts";
import { htmlResponse } from "./html.ts";
import { startGate, signedOut, type Dash } from "./dashboard-flow.ts";
import { memberMedia } from "./media-api.ts";
import { mediaFragment, readMedia } from "./media-flow.ts";
import { memberCourse, memberCourses, type Course } from "./training-api.ts";
import type { PackResult } from "./pack-api.ts";
import { chrome, COMMAND_CENTER_PATH, memberDocument } from "../views/sante/member.ts";
import { NO_FILTERS, filtersOf, hasFilter } from "../views/sante/media.ts";
import { EMPTY_HUB, referralLink, type Hub } from "../views/sante/partnership-config.ts";
import { servedHost } from "./seo.ts";
import { redirect } from "./member.ts";
import { canLegacyDistributor, fetchPack, isAffiliate, isStoreOwner, memberOwnerPing, saleOpen } from "./django.ts";
import { PROMO_HREF, PROMO_SALE_HREF } from "../views/sante/affiliate-home.ts";
import { memberOwner } from "./member-owner.ts";
import { CONTACTS_SCRIPTS, CONTACTS_STYLES, PROSPECTS_SCRIPTS, PROSPECTS_STYLES, storeContactsScreen, storeProspectsScreen } from "../views/sante/owner.ts";
import { cleanHost } from "./host.ts";
import { memberHost, memberSiteHost, combinedInboxSwitch } from "./env.ts";
import { memberPartnership } from "./partnership-api.ts";
import { academyCount, partnershipContent, EMPTY_FRAME, PARTNERSHIP_PATH, type AcademyCourse, type AcademyData, type Frame, type MediaData } from "../views/sante/partnership.ts";
import { resumeLesson } from "../views/sante/training.ts";
import { rankSlug } from "../views/sante/partnership-config.ts";

export const PARTNERSHIP_SCRIPT = "js/pack-partnership.js";
export const PARTNERSHIP_STYLE = "css/pack-partnership.css";
/* The Media Library tab is the full library (ClickUp z8uq9mpu2w): its select, script and styles load with the page. */
const SCRIPTS = ["js/pack-select.js", "js/pack-media.js", PARTNERSHIP_SCRIPT];
/* The Prospects tab is in the Store Prospect List design for everyone (css/pack-sms-base.css and css/pack-store-prospects.css); for the verified store owner it is the store-wide list,
   drawn by the owner scripts through the owner shim (PARTNER-UI-UPDATE-1-FIX-1). */
const STYLES = ["css/pack-select.css", "css/pack-media.css", PARTNERSHIP_STYLE, ...PROSPECTS_STYLES];
/* The store owner's My Team tab is the Store Contacts screen (groups, add, import, Legacy Distributor): its own sheets and scripts load for the verified owner only. */
const OWNER_STYLES = CONTACTS_STYLES.filter((c) => !STYLES.includes(c));
const OWNER_SCRIPTS = [...new Set([...CONTACTS_SCRIPTS.slice(0, -1), ...PROSPECTS_SCRIPTS.slice(0, -1), CONTACTS_SCRIPTS[CONTACTS_SCRIPTS.length - 1], PROSPECTS_SCRIPTS[PROSPECTS_SCRIPTS.length - 1]])]; // the shim once, the screens, then both boot scripts

/** Email Marketing (ClickUp z8uq9mrxen): the owner's menu item shows only while the backend says it is open, GET inquiries/email/status/ -> {available: true} (a server-side read, as for the page's own gate).
    Anything else (a 404, a failure, available not true, no owner) is closed: the item stays hidden. */
export async function emailOpen(d: Dash, owner: boolean): Promise<boolean> {
  if (!owner) return false;
  const answer = await memberOwner({ host: d.call.host, token: d.call.member_token, plan: { path: "inquiries/email/status", payload: {}, adapt: (b) => b } }, d.calls);
  const body = answer.state === "ok" && answer.status === 200 && typeof answer.body === "object" && answer.body !== null ? (answer.body as { available?: unknown }) : null;
  return body?.available === true;
}

/** True only for a member whose /me answer carries capabilities.sms_marketing === true. Anything else is a Member. */
export function canSmsMarketing(member: unknown): boolean {
  const caps = typeof member === "object" && member !== null ? (member as { capabilities?: unknown }).capabilities : null;
  return typeof caps === "object" && caps !== null && (caps as { sms_marketing?: unknown }).sms_marketing === true;
}

/** The member's rank: the slug from /me's `rank` when it is one of the milestones; a distributor with no rank is at Distributor; a plain Santé member is at the first milestone, Member (Coach Ed, FIX-3 H1: "the first rank milestone is basically the member"); anyone else is null. */
export function memberRank(member: unknown) {
  const m = typeof member === "object" && member !== null ? (member as { rank?: unknown; membership_type?: unknown }) : null;
  return rankSlug(m?.rank) ?? (m?.membership_type === "distributor" ? rankSlug("distributor") : m?.membership_type === "member" ? rankSlug("member") : null);
}

/** The host the member is on, for the referral link: the Host header (as every other page address), else the request address. */
export function linkHost(request: Request, source: Record<string, string | undefined> = process.env): string {
  const h = servedHost(request) || (() => { try { return cleanHost(new URL(request.url).host); } catch { return ""; } })();
  /* PACK-LINK-WWW (ClickUp z8uq9mtv8m): on the member host the link is the public site host (the funnel lives there), port dropped; every other host keeps its own. */
  const member = memberHost(source);
  const site = memberSiteHost(source);
  if (member && site && h.replace(/:\d+$/, "") === member) return site;
  return h;
}

const dead = (r: PackResult<unknown>): boolean => r.state === "refused" && r.status === 401;

/** Each open course's lesson to go to, from that course's own detail (site-scoped, same token; the list does not carry it). A read that fails leaves the course without one: its button then uses the course address, which redirects to a lesson. */
async function withLessons(a: { host: string; token: string }, d: Dash, list: Course[]): Promise<AcademyCourse[]> {
  return Promise.all(list.map(async (c): Promise<AcademyCourse> => {
    if (!c.always_open && (c.coming_soon || c.total_lessons === 0)) return { ...c, resume: "", first: "" };
    const r = await memberCourse({ ...a, id: c.id }, d.calls);
    if (r.state !== "ok") return { ...c, resume: "", first: "" };
    /* an always-open course (how-to videos) opens even with no playable lesson: its first lesson then shows the Coming soon page */
    const every = r.course.modules.flatMap((m) => m.lessons);
    const first = every.find((l) => !l.coming_soon)?.id ?? (c.always_open ? every[0]?.id ?? "" : "");
    return { ...c, resume: c.always_open ? resumeLesson(r.course) || first : resumeLesson(r.course), first };
  }));
}

/** GET /dashboard/partnership/ */
export async function partnershipPage(d: Dash): Promise<Response> {
  const gate0 = startGate(d, { affiliateOk: true }); // an affiliate opens Partnership with Academy only (AFFILIATE-MENU) // the session and the lock reads start together (src/lib/dashboard-flow.ts)
  const s = await gate0.session;
  if ("response" in s) return s.response;
  const locked = await gate0.lock;
  if (locked) return locked;
  const params = new URL(d.call.request.url).searchParams;
  /* A legacy affiliate (AFFILIATE-MENU): Academy only. The hub and the Media Library are refused to them (403 affiliate_not_allowed), so they are never asked; the empty defaults stand in. */
  if (isAffiliate(s.member)) {
    const a = { host: d.call.host, token: d.call.member_token };
    const [courses, pack] = await Promise.all([memberCourses(a, d.calls), fetchPack(d.call.host, d.calls.env, d.calls.fetchImpl, d.calls.log)]);
    if (dead(courses)) return signedOut(d);
    const academy: AcademyData = courses.state === "ok" ? { state: "ok", courses: await withLessons(a, d, courses.courses) } : { state: "failed" };
    const content = partnershipContent({ affiliate: true, upgradeHref: pack !== null && saleOpen(pack) ? PROMO_SALE_HREF : PROMO_HREF, hub: EMPTY_HUB, rank: null, academy, media: { state: "failed" }, sms: false });
    return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { title: "Partnership", member: s.member.full_name, current: "partnership", content, scripts: [PARTNERSHIP_SCRIPT], styles: [PARTNERSHIP_STYLE] }));
  }
  /* the old My Team ?tab=legacy address: Legacy Subscribers now lives in the Command Center (store owner only); an account that has it goes there, else the plain page (nothing extra) */
  if (params.get("tab") === "legacy") return redirect(isStoreOwner(s.member) && canLegacyDistributor(s.member) ? `${COMMAND_CENTER_PATH}#legacy` : PARTNERSHIP_PATH, 308);
  const more = await mediaFragment(d, params); // "Load 12 more", in place
  if (more) return more;
  const a = { host: d.call.host, token: d.call.member_token };
  /* The verified owner's ping (the store-wide list) is independent of these reads too: asked together. */
  const owner = isStoreOwner(s.member);
  /* the tab's count is the whole library, whatever the filters; with filters in the address it is read on its own, beside the others */
  const filtered = hasFilter(filtersOf(params));
  const [courses, library, hubRead, ping, email, whole] = await Promise.all([
    memberCourses(a, d.calls), readMedia(d, params), memberPartnership(a, d.calls), owner ? memberOwnerPing(a, d.calls) : null, emailOpen(d, owner),
    filtered ? memberMedia({ ...a, ...NO_FILTERS, offset: 0 }, d.calls) : null,
  ]);
  if (dead(courses) || library.reads.some(dead) || dead(hubRead) || (whole && dead(whole))) return signedOut(d);
  const hub: Hub = hubRead.state === "ok"
    ? { referral_username: hubRead.referral_username, referral_link: referralLink(linkHost(d.call.request), hubRead.referral_username), prospects: hubRead.prospects, team: hubRead.team }
    : EMPTY_HUB;
  const academy: AcademyData = courses.state === "ok" ? { state: "ok", courses: await withLessons(a, d, courses.courses) } : { state: "failed" };
  const total = whole ?? library.reads[0];
  const mediaData: MediaData = library.list && total.state === "ok"
    ? { state: "ok", total: total.count, f: library.f, list: library.list, items: library.list.items }
    : { state: "failed" };
  /* the store-wide list only for the verified owner (the same /me capability and server-side ping as the store pages); anyone else sees their own referral prospects */
  const storeList = ping !== null && ping.state === "ok";
  /* a distributor (not the owner): their own contacts, groups and CSV upload are the top of My Team, the referral sign-ups stay under them (DIST-CONTACTS-IN-MY-TEAM, ClickUp z8uq9mqqqe) */
  const ownContacts = !storeList && canSmsMarketing(s.member);
  const content = partnershipContent({ hub, rank: memberRank(s.member), academy, media: mediaData, sms: canSmsMarketing(s.member), owner, email: email && ping !== null && ping.state === "ok", combined: combinedMenu(d), ...(storeList ? { ownerProspects: storeProspectsScreen(d.site.display_name), ownerTeam: storeContactsScreen() } : ownContacts ? { ownTeam: storeContactsScreen(true) } : {}) });
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), {
    title: "Partnership", member: s.member.full_name, current: "partnership", content, scripts: storeList ? [...OWNER_SCRIPTS, ...SCRIPTS] : ownContacts ? [...CONTACTS_SCRIPTS, ...SCRIPTS] : SCRIPTS, styles: storeList ? [...STYLES, ...OWNER_STYLES] : ownContacts ? [...STYLES, ...OWNER_STYLES] : STYLES,
  }));
}

/** The combined Inbox's menu (ClickUp z8uq9n1kk7): the member site with the switch on; only the owner's items differ (views/sante/partnership.ts). */
const combinedMenu = (d: Dash): boolean => combinedInboxSwitch() && d.site.member_site === true;

/** The Partnership hero and menu for a store page (the same frame as the Partnership page): the referral link, the Prospects and My Team counts, the rank and the Academy and
    Media Library counts. Three plain reads with the member's token; a read that fails only leaves its count at 0 (EMPTY_HUB for the hub), never an error page. */
export async function partnershipFrameData(d: Dash, member: Parameters<typeof isStoreOwner>[0]): Promise<Frame> {
  const a = { host: d.call.host, token: d.call.member_token };
  if (isAffiliate(member)) { // Academy only: the hub and the Media Library are refused to an affiliate, so they are not asked
    const [courses, pack] = await Promise.all([memberCourses(a, d.calls), fetchPack(d.call.host, d.calls.env, d.calls.fetchImpl, d.calls.log)]);
    return { ...EMPTY_FRAME, owner: false, affiliate: true, upgradeHref: pack !== null && saleOpen(pack) ? PROMO_SALE_HREF : PROMO_HREF, academy: courses.state === "ok" ? academyCount(courses.courses) : { done: 0, total: 0 } };
  }
  const [hubRead, courses, media, email] = await Promise.all([
    memberPartnership(a, d.calls), memberCourses(a, d.calls), memberMedia({ ...a, ...NO_FILTERS, offset: 0 }, d.calls), emailOpen(d, isStoreOwner(member)),
  ]);
  const hub: Hub = hubRead.state === "ok"
    ? { referral_username: hubRead.referral_username, referral_link: referralLink(linkHost(d.call.request), hubRead.referral_username), prospects: hubRead.prospects, team: hubRead.team }
    : EMPTY_HUB;
  return { ...EMPTY_FRAME, hub, rank: memberRank(member), academy: courses.state === "ok" ? academyCount(courses.courses) : { done: 0, total: 0 }, media: media.state === "ok" ? media.count : 0, sms: canSmsMarketing(member), owner: isStoreOwner(member), email, ...(combinedMenu(d) ? { combined: true } : {}), storeList: isStoreOwner(member), storeTeam: isStoreOwner(member) || canSmsMarketing(member) };
}
