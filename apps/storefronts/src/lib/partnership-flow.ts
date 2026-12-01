/* The member Partnership page, /dashboard/partnership/ (Partner HQ). Same rules as the Training and Media pages: a dead session clears
   the cookie and goes to the store home; a rejected order goes to My Purchases; a 404 on the page itself is the neutral page.
   The hub read is the exception: a 404 there means "not built yet" and the page draws its zero and empty states; a failed Training or
   Media read only empties its own tab. The SMS Marketing tab shows when the member's /me answer says capabilities.sms_marketing is
   true (a Distributor); the field is read here from the member object, so it works before and after the claim branch adds it to the type. */
import { htmlResponse } from "./html.ts";
import { lockedHome, session, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import { memberMedia } from "./media-api.ts";
import { EMPTY_HUB, memberPartnership } from "./partnership-api.ts";
import { memberCourses } from "./training-api.ts";
import type { PackResult } from "./pack-api.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { NO_FILTERS } from "../views/sante/media.ts";
import { partnershipContent, type AcademyData, type MediaData } from "../views/sante/partnership.ts";

export const PARTNERSHIP_SCRIPT = "js/pack-partnership.js";
export const PARTNERSHIP_STYLE = "css/pack-partnership.css";

/** True only for a member whose /me answer carries capabilities.sms_marketing === true. Anything else is a Member. */
export function canSmsMarketing(member: unknown): boolean {
  const caps = typeof member === "object" && member !== null ? (member as { capabilities?: unknown }).capabilities : null;
  return typeof caps === "object" && caps !== null && (caps as { sms_marketing?: unknown }).sms_marketing === true;
}

const dead = (r: PackResult<unknown>): boolean => r.state === "refused" && r.status === 401;

/** GET /dashboard/partnership/ */
export async function partnershipPage(d: Dash): Promise<Response> {
  const s = await session(d);
  if ("response" in s) return s.response;
  const locked = await lockedHome(d);
  if (locked) return locked;
  const a = { host: d.call.host, token: d.call.member_token };
  const [hub, courses, media] = await Promise.all([
    memberPartnership(a, d.calls), memberCourses(a, d.calls), memberMedia({ ...a, ...NO_FILTERS, offset: 0 }, d.calls),
  ]);
  if (dead(hub) || dead(courses) || dead(media)) return signedOut(d);
  const academy: AcademyData = courses.state === "ok" ? { state: "ok", courses: courses.courses } : { state: "failed" };
  const mediaData: MediaData = media.state === "ok" ? { state: "ok", count: media.count, items: media.items } : { state: "failed" };
  if (academy.state === "failed" && courses.state === "failed" && hub.state === "failed" && media.state === "failed") return tryAgain();
  const content = partnershipContent({ hub: hub.state === "ok" ? hub.hub : EMPTY_HUB, academy, media: mediaData, sms: canSmsMarketing(s.member) });
  return htmlResponse(memberDocument(chrome(d.site, d.now), {
    title: "Partnership", member: s.member.full_name, current: "partnership", content, scripts: [PARTNERSHIP_SCRIPT], styles: [PARTNERSHIP_STYLE],
  }));
}
