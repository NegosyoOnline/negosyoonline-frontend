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

/** The funnel line of a prospect row: "Upgrade Sale" for source upgrade_sale, "Membership Pack page" for pack_page and for anything unknown (PARTNER-UI-UPDATE-1-FIX-1). */
export const sourceLabel = (v: unknown): string => (v === "upgrade_sale" ? "Upgrade Sale" : "Membership Pack page");

/** The chip tone of a stage (the Store Prospect List look: neutral, info, warn). */
export const stageTone = (s: Stage): string => (s === "checked_out" ? "ok" : "neutral");

/** A stage the backend sent, or Landing Page when it is one this page does not know (the visit exists, so it is at least that far). */
export const stageOf = (v: unknown): Stage => STAGES.find((s) => s === v) ?? "landing_page";

/** `mobile` is shown exactly as the backend sends it (full number). */
export type Prospect = { id: string; name: string; source: string; video_percent: number; stage: Stage; last_activity: string; mobile: string };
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

/** The pages on the Referral Links page (ClickUp z8uq9mq94d, Coach Ed: "Referral Links"). Both carry the visitor's `?ref=<username>` (js/pack-visit.js and js/upgrade-sale.js send it with the visit begin),
    so a link is the member's referral link with the page's own path. Sources: src/lib/seo.ts (LANDING_PATH), src/views/sante/upgrade-sale.ts (UPGRADE_SALE_PATH; its FAQ gives the audience). */
export const REFERRAL_PAGES = [
  { key: "membership-pack", name: "Membership Pack", path: "/funnel/membership-pack/", description: "For anyone new to Santé. They get 2 boxes of Santé Barley and unlock a lifetime membership, and they join your team.",
    canisterDescription: "For anyone new to Santé. They get 1 canister of Santé Barley with Stevia and a free shaker, unlock a lifetime membership, and they join your team. While supplies last." },
  { key: "upgrade-sale", name: "Upgrade Sale", path: "/funnel/upgrade-sale/", description: "For TWC affiliates who are not yet Santé Members. They can upgrade to a Santé membership during the limited-time Upgrade Sale.",
    canisterDescription: "For TWC affiliates who are not yet Santé Members. They can upgrade to a Santé membership with 1 canister and a free shaker, while supplies last." },
] as const;

/** A page's personal link: the member's referral link (same host, same `?ref=<username>`) with that page's path. "" when the member has no referral link yet. */
export function referralLinkFor(referral: string, path: string): string {
  if (!referral) return "";
  try { const u = new URL(referral); u.pathname = path; return u.toString(); } catch { return ""; }
}

/* Rank Milestones (Coach Ed, RANK-DESIGN-YES, 2026-12-01): a display-only ladder of eight milestones (Member first, then Distributor, then the six Director ranks; Coach Ed, PARTNER-UI-UPDATE-1-FIX-1 and FIX-3 H1). The member API (member/me, the member object)
   carries `rank`, one of these slugs or null; anything else is read as null. No recruit counts, thresholds, rings or progress bars. */
export const RANKS = [
  { slug: "member", label: "Member" },
  { slug: "distributor", label: "Distributor" },
  { slug: "director", label: "Director" },
  { slug: "senior_director", label: "Senior Director" },
  { slug: "executive_director", label: "Executive Director" },
  { slug: "gold_ed", label: "Gold ED" },
  { slug: "platinum_ed", label: "Platinum ED" },
  { slug: "diamond_ed", label: "Diamond ED" },
] as const;
export type RankSlug = (typeof RANKS)[number]["slug"];
export const NO_RANK = "Not ranked yet";

/** The slug when it is one of the eight, else null (an unknown value is no rank). */
export function rankSlug(value: unknown): RankSlug | null {
  return RANKS.find((r) => r.slug === value)?.slug ?? null;
}

export type RankStep = { slug: RankSlug; label: string; state: "done" | "current" | "future" };
export type RankState = { slug: RankSlug | null; label: string; steps: RankStep[] };

/** Every lower rank is done (checked), the member's own is current ("Your rank"), higher ranks are future (greyed); no rank: all future. */
export function rankState(value: unknown): RankState {
  const slug = rankSlug(value);
  const at = slug ? RANKS.findIndex((r) => r.slug === slug) : -1;
  return {
    slug, label: slug ? RANKS[at].label : NO_RANK,
    steps: RANKS.map((r, i) => ({ slug: r.slug, label: r.label, state: i < at ? "done" : i === at ? "current" : "future" })),
  };
}
