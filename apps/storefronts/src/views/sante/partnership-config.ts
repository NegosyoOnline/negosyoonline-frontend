/* Partner HQ configuration and data shapes, in one small module so a later backend can feed the page (ClickUp z8uq9mn1wm).
   Option A (Manager, 2026-12-01): no backend route exists for the hub, so the page draws EMPTY_HUB: Warrior, 0 partners, no referral link,
   no prospects, no team. Adapted from TWCinc app/partnership/ranks.py (the ladder and ring math) and stages.py (the eight prospect stages). */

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
export type Hub = { referral_link: string; referral_username: string; partner_count: number; prospects: Prospect[]; team: TeamMember[] };

/** What the page draws today: no link, zero partners, nothing in the lists. */
export const EMPTY_HUB: Hub = { referral_link: "", referral_username: "", partner_count: 0, prospects: [], team: [] };

/* ranks: TWCinc app/partnership/ranks.py, display math only */
export const RANK_LADDER = [
  { slug: "warrior", name: "Warrior", threshold: 0 },
  { slug: "elite", name: "Elite", threshold: 2 },
  { slug: "master", name: "Master", threshold: 10 },
  { slug: "grandmaster", name: "Grandmaster", threshold: 25 },
  { slug: "epic", name: "Epic", threshold: 50 },
  { slug: "legend", name: "Legend", threshold: 100 },
] as const;

export type RankState = {
  count: number; current: (typeof RANK_LADDER)[number]; next: (typeof RANK_LADDER)[number] | null; remaining: number; ring_percent: number;
  rail: { slug: string; name: string; threshold: number; state: "done" | "current" | "future" }[];
};

export function rankState(count: number): RankState {
  let idx = 0;
  RANK_LADDER.forEach((r, i) => { if (count >= r.threshold) idx = i; });
  const current = RANK_LADDER[idx];
  const next = idx + 1 < RANK_LADDER.length ? RANK_LADDER[idx + 1] : null;
  const remaining = next ? Math.max(0, next.threshold - count) : 0;
  const span = next ? next.threshold - current.threshold : 0;
  const ring = next ? (span ? Math.floor(((count - current.threshold) / span) * 100 + 0.5) : 0) : 100; // half up, as ranks.py
  return { count, current, next, remaining, ring_percent: ring, rail: RANK_LADDER.map((r, i) => ({ ...r, state: i < idx ? "done" : i === idx ? "current" : "future" })) };
}

