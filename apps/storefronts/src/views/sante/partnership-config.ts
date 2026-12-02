/* Partner HQ configuration and data shapes, in one small module so the backend hub feeds the page (ClickUp z8uq9mn1wm, z8uq9mnv7f).
   Adapted from TWCinc app/partnership/ranks.py (the ladder idea, now the six Director ranks) and stages.py (the prospect stages, five of the eight). */

/** The five prospect stages the backend reports (member/partnership/, ClickUp z8uq9mnumq). TWCinc's New Lead, Account Setup and Activated are dropped: a prospect has no paid order yet. */
export const STAGES = ["landing_page", "start_watching", "done_watching", "added_to_cart", "checked_out"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  landing_page: "Landing Page", start_watching: "Start Watching", done_watching: "Done Watching", added_to_cart: "Add to Cart", checked_out: "Checked Out",
};
export const STAGE_CLASS: Record<Stage, string> = {
  landing_page: "b-landing", start_watching: "b-watching", done_watching: "b-done", added_to_cart: "b-cart", checked_out: "b-checkout",
};

/** A stage the backend sent, or Landing Page when it is one this page does not know (the visit exists, so it is at least that far). */
export const stageOf = (v: unknown): Stage => STAGES.find((s) => s === v) ?? "landing_page";

/** `mobile_masked` is shown exactly as the backend sends it (last four digits only); the page never sees a full number. */
export type Prospect = { id: string; name: string; source: string; video_percent: number; stage: Stage; last_activity: string; mobile_masked: string };
export type TeamMember = { id: string; name: string; type: "member" | "distributor"; joined: string };
export type Hub = { referral_link: string; referral_username: string; prospects: Prospect[]; team: TeamMember[] };

/** What the page draws when the member has no hub answer (none or failed): no link, nothing in the lists. */
export const EMPTY_HUB: Hub = { referral_link: "", referral_username: "", prospects: [], team: [] };

/** The member's referral link: https://<store host>/funnel/upgrade-sale/?ref=<username> (Coach Ed, PARTNER-REF-B-ANSWER). "" without a username or host. */
export function referralLink(host: string, username: string): string {
  const u = username.trim();
  const h = host.trim();
  return u && h ? `https://${h}/funnel/upgrade-sale/?ref=${encodeURIComponent(u)}` : "";
}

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
