/* The member Partner HQ hub read (POST /storefront/v1/member/partnership/, with {host, token}). The backend route is not built yet:
   a 404 is "unavailable" and the page draws its zero and empty states (the dash journey.js precedent). The shape below is this
   page's own reading of what the route will send; every field is optional and read defensively, a row the page cannot draw is
   left out. Adapted from TWCinc app/partnership/ (services/hub.py data: partner count, referral link, prospects, team).
   Same rules as src/lib/training-api.ts: the member session travels as data; 401 is "refused"; anything else is "failed". */
import { packPost, type Calls, type PackResult } from "./pack-api.ts";

/** TWCinc stages.py journey keys, in order. */
export const STAGES = ["new_lead", "landing_page", "start_watching", "done_watching", "added_to_cart", "checked_out", "account_setup", "activated"] as const;
export type Stage = (typeof STAGES)[number];

export type Prospect = { id: string; name: string; source: string; video_percent: number; stage: Stage; last_activity: string };
export type TeamMember = { id: string; name: string; type: "member" | "distributor"; joined: string };
export type Hub = { referral_link: string; referral_username: string; partner_count: number; prospects: Prospect[]; team: TeamMember[] };

/** What the page draws while the route is not built: no link, zero partners, nothing in the lists. */
export const EMPTY_HUB: Hub = { referral_link: "", referral_username: "", partner_count: 0, prospects: [], team: [] };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.trunc(v) : 0);
const isStage = (v: unknown): v is Stage => typeof v === "string" && (STAGES as readonly string[]).includes(v);
/** The link is shown and copied only when it is a plain https address. */
const linkOf = (v: unknown): string => {
  const raw = str(v).trim();
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !/[\s"'<>]/.test(raw) ? u.toString() : "";
  } catch {
    return "";
  }
};

function prospect(v: unknown): Prospect[] {
  if (!record(v) || !str(v.name)) return [];
  return [{ id: str(v.id), name: str(v.name), source: str(v.source), video_percent: Math.min(100, num(v.video_percent)), stage: isStage(v.stage) ? v.stage : "new_lead", last_activity: str(v.last_activity) }];
}
function member(v: unknown): TeamMember[] {
  if (!record(v) || !str(v.name)) return [];
  return [{ id: str(v.id), name: str(v.name), type: v.type === "distributor" ? "distributor" : "member", joined: str(v.joined) }];
}

export function memberPartnership(args: { host: string; token: string }, c: Calls): Promise<PackResult<{ hub: Hub }>> {
  return packPost("member/partnership", args, (b) => {
    if (!record(b)) return null;
    return {
      hub: {
        referral_link: linkOf(b.referral_link), referral_username: str(b.referral_username).slice(0, 60), partner_count: num(b.partner_count),
        prospects: Array.isArray(b.prospects) ? b.prospects.flatMap(prospect) : [], team: Array.isArray(b.team) ? b.team.flatMap(member) : [],
      },
    };
  }, c);
}
