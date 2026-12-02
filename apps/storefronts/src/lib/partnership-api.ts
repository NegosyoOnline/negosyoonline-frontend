/* The member's Partner HQ call to Django (backend apps/members/api_partnership.py, POST /storefront/v1/member/partnership/, with {host, token}).
   Same rules as src/lib/media-api.ts: the member session travels as data; a 404 is "unavailable"; a 401 is "refused"; anything else is
   "failed". Every field is read defensively and a row the page cannot draw is left out. The mobile arrives in full, as stored (Coach Ed, PARTNER-REF-MOBILE-FULL)
   and is shown exactly as given: this module never builds or reformats a number. ClickUp z8uq9mnv7f (parent z8uq9mnumq). */
import { packPost, type Calls, type PackResult } from "./pack-api.ts";
import { stageOf, type Prospect, type TeamMember } from "../views/sante/partnership-config.ts";

export type HubAnswer = { referral_username: string; prospects: Prospect[]; team: TeamMember[] };

const MAX_ROWS = 200;
const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const pct = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 0);

function prospect(v: unknown): Prospect[] {
  if (!record(v) || !str(v.id)) return [];
  return [{ id: str(v.id), name: str(v.name) || "Visitor", source: str(v.source), video_percent: pct(v.video_percent), stage: stageOf(v.stage), last_activity: str(v.last_activity), mobile: str(v.mobile) }];
}
function member(v: unknown): TeamMember[] {
  if (!record(v) || !str(v.id)) return [];
  return [{ id: str(v.id), name: str(v.name) || "Member", type: v.type === "distributor" ? "distributor" : "member", joined: str(v.joined) }];
}

export function memberPartnership(args: { host: string; token: string }, c: Calls): Promise<PackResult<HubAnswer>> {
  return packPost("member/partnership", args, (b) => {
    if (!record(b)) return null;
    return {
      referral_username: str(b.referral_username).trim(),
      prospects: (Array.isArray(b.prospects) ? b.prospects : []).flatMap(prospect).slice(0, MAX_ROWS),
      team: (Array.isArray(b.team) ? b.team : []).flatMap(member).slice(0, MAX_ROWS),
    };
  }, c);
}
