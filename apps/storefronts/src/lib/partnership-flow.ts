/* The member Partnership page, /dashboard/partnership/ (Partner HQ). Same rules as the Training and Media pages: a dead session clears
   the cookie and goes to the store home; a rejected order goes to My Purchases; a 404 on the page itself is the neutral page.
   Option A (Manager, 2026-12-01): no hub route exists, so none is called; the rank, referral link, Prospects and My Team draw their
   zero and empty states from EMPTY_HUB (src/views/sante/partnership-config.ts). A failed Training or Media read only empties its own tab. The SMS Marketing tab shows when the member's /me answer says capabilities.sms_marketing is
   true (a Distributor); the field is read here from the member object, so it works before and after the claim branch adds it to the type. */
import { htmlResponse } from "./html.ts";
import { lockedHome, session, signedOut, type Dash } from "./dashboard-flow.ts";
import { memberMedia } from "./media-api.ts";
import { memberCourses } from "./training-api.ts";
import type { PackResult } from "./pack-api.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { NO_FILTERS } from "../views/sante/media.ts";
import { EMPTY_HUB } from "../views/sante/partnership-config.ts";
import { partnershipContent, type AcademyData, type MediaData } from "../views/sante/partnership.ts";

export const PARTNERSHIP_SCRIPT = "js/pack-partnership.js";
export const PARTNERSHIP_STYLE = "css/pack-partnership.css";

/** True only for a member whose /me answer carries capabilities.sms_marketing === true. Anything else is a Member. */
export function canSmsMarketing(member: unknown): boolean {
  const caps = typeof member === "object" && member !== null ? (member as { capabilities?: unknown }).capabilities : null;
  return typeof caps === "object" && caps !== null && (caps as { sms_marketing?: unknown }).sms_marketing === true;
}

/** "Distributor" only when /me says membership_type is "distributor"; anything else is "Member". Same defensive read as canSmsMarketing. */
export function membershipLabel(member: unknown): "Member" | "Distributor" {
  return typeof member === "object" && member !== null && (member as { membership_type?: unknown }).membership_type === "distributor" ? "Distributor" : "Member";
}

const dead = (r: PackResult<unknown>): boolean => r.state === "refused" && r.status === 401;

/** GET /dashboard/partnership/ */
export async function partnershipPage(d: Dash): Promise<Response> {
  const s = await session(d);
  if ("response" in s) return s.response;
  const locked = await lockedHome(d);
  if (locked) return locked;
  const a = { host: d.call.host, token: d.call.member_token };
  const [courses, media] = await Promise.all([
    memberCourses(a, d.calls), memberMedia({ ...a, ...NO_FILTERS, offset: 0 }, d.calls),
  ]);
  if (dead(courses) || dead(media)) return signedOut(d);
  const academy: AcademyData = courses.state === "ok" ? { state: "ok", courses: courses.courses } : { state: "failed" };
  const mediaData: MediaData = media.state === "ok" ? { state: "ok", count: media.count, items: media.items } : { state: "failed" };
  const content = partnershipContent({ hub: EMPTY_HUB, academy, media: mediaData, sms: canSmsMarketing(s.member), label: membershipLabel(s.member) });
  return htmlResponse(memberDocument(chrome(d.site, d.now), {
    title: "Partnership", member: s.member.full_name, current: "partnership", content, scripts: [PARTNERSHIP_SCRIPT], styles: [PARTNERSHIP_STYLE],
  }));
}
