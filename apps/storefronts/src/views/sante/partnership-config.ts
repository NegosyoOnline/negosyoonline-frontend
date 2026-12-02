/* Partner HQ configuration and data shapes, in one small module so a later backend can feed the page (ClickUp z8uq9mn1wm).
   Option A (Manager, 2026-12-01): no backend route exists for the hub, so the page draws EMPTY_HUB: no referral link,
   no prospects, no team. Adapted from TWCinc app/partnership/ranks.py (the ladder idea, now the six Director ranks) and stages.py (the eight prospect stages). */

/** TWCinc stages.py journey keys, in order. */
export const STAGES = ["new_lead", "landing_page", "start_watching", "done_watching", "added_to_cart", "checked_out", "account_setup", "activated"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  new_lead: "New Lead", landing_page: "Landing Page", start_watching: "Start Watching", done_watching: "Done Watching",
  added_to_cart: "Add to Cart", checked_out: "Checked Out", account_setup: "Account Setup", activated: "Activated",
};
export const STAGE_CLASS: Record<Stage, string> = {
  new_lead: "b-lead", landing_page: "b-landing", start_watching: "b-watching", done_watching: "b-done",
  added_to_cart: "b-cart", checked_out: "b-checkout", account_setup: "b-setup", activated: "b-member",
};

export type Prospect = { id: string; name: string; source: string; video_percent: number; stage: Stage; last_activity: string };
export type TeamMember = { id: string; name: string; type: "member" | "distributor"; joined: string };
export type Hub = { referral_link: string; referral_username: string; prospects: Prospect[]; team: TeamMember[] };

/** What the page draws today: no link, nothing in the lists. */
export const EMPTY_HUB: Hub = { referral_link: "", referral_username: "", prospects: [], team: [] };

/* Rank Milestones (Coach Ed, RANK-DESIGN-YES, 2026-12-01): a display-only ladder of six ranks. The member API (member/me, the member object)
   carries `rank`, one of these slugs or null; anything else is read as null. No recruit counts, thresholds, rings or progress bars. */
export const RANKS = [
  { slug: "director", label: "Director" },
  { slug: "senior_director", label: "Senior Director" },
  { slug: "executive_director", label: "Executive Director" },
  { slug: "gold_ed", label: "Gold ED" },
  { slug: "platinum_ed", label: "Platinum ED" },
  { slug: "diamond_ed", label: "Diamond ED" },
] as const;
export type RankSlug = (typeof RANKS)[number]["slug"];
export const NO_RANK = "Not ranked yet";

/** The slug when it is one of the six, else null (an unknown value is no rank). */
export function rankSlug(value: unknown): RankSlug | null {
  return RANKS.find((r) => r.slug === value)?.slug ?? null;
}

export type RankStep = { slug: RankSlug; label: string; state: "done" | "current" | "future" };
export type RankState = { slug: RankSlug | null; label: string; steps: RankStep[] };

/** Lower ranks are done (checked), the member's own is current ("Your rank"), higher ranks are future (greyed); no rank: all future. */
export function rankState(value: unknown): RankState {
  const slug = rankSlug(value);
  const at = slug ? RANKS.findIndex((r) => r.slug === slug) : -1;
  return {
    slug, label: slug ? RANKS[at].label : NO_RANK,
    steps: RANKS.map((r, i) => ({ slug: r.slug, label: r.label, state: i < at ? "done" : i === at ? "current" : "future" })),
  };
}
