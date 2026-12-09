/* The 12.12 Santé Membership Upgrade promo of the affiliate Home (ClickUp z8uq9mrcv8; Coach Ed, 2026-12-09 spec). ONE config object holds the window, the copy and the banner; nothing else repeats them.
   The phase comes from the server clock; the browser script gets server_now and ticks from an offset. Before the start nothing shows in production; the dev override STOREFRONT_UPGRADE_1212_TEST_NOW
   (an ISO instant, honoured only when NODE_ENV is not production) lets a developer preview before/during/after. After the end nothing is rendered (no empty container). */
export const UPGRADE_1212 = {
  campaign_id: "12_12_membership_upgrade_2026",
  title: "12.12 Membership Upgrade",
  period_label: "December 10–15, 2026 Only!",
  starts_at: "2026-12-10T00:00:00+08:00",
  ends_at: "2026-12-16T00:00:00+08:00", // exclusive: shown until 23:59:59 on December 15 (Manila)
  banner: { file: "img/12-12-membership-upgrade-hero-2000x667.webp", width: 2000, height: 667 },
  alt: "12.12 Santé Membership Upgrade Extended. Increase your potential retail profit from 20% to 40%.",
  cta_label: "UPGRADE NOW",
  cta_url: "https://go.twcako.com/upgrade",
  cta_note_price: "₱1,388",
  cta_note_rest: " · Free Shipping Nationwide",
} as const;

export type UpgradePhase = "before" | "during" | "after";
export const UPGRADE_TEST_NOW_ENV = "STOREFRONT_UPGRADE_1212_TEST_NOW";

export function upgradePhase(nowMs: number): UpgradePhase {
  return nowMs < Date.parse(UPGRADE_1212.starts_at) ? "before" : nowMs < Date.parse(UPGRADE_1212.ends_at) ? "during" : "after";
}

/** The instant the promo is judged at, and whether it is a developer preview. The override is read only outside production (every Vercel build, previews included, is production). */
export function upgradeClock(real: Date, env: Record<string, string | undefined> = process.env): { now: Date; preview: boolean } {
  if (env.NODE_ENV !== "production") {
    const raw = env[UPGRADE_TEST_NOW_ENV];
    const t = raw ? Date.parse(raw) : NaN;
    if (!Number.isNaN(t)) return { now: new Date(t), preview: true };
  }
  return { now: real, preview: false };
}

/** The phase to draw: "during" in production, "before" only under the dev preview, "after" never; null draws nothing. */
export function upgradeVisible(real: Date, env: Record<string, string | undefined> = process.env): { phase: "before" | "during"; now: Date } | null {
  const { now, preview } = upgradeClock(real, env);
  const phase = upgradePhase(now.getTime());
  if (phase === "during" || (phase === "before" && preview)) return { phase, now };
  return null;
}
