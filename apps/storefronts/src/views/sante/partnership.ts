/* The member Partnership page, Partner HQ (ClickUp z8uq9mn1wm, parent z8uq9mn1uq), adapted from TWCinc's partnership hub:
     /Users/edgeronilla/Dev/twcinc/app/partnership/templates/partnership/hub.html and partials/ (_rank_hero, _section_prospects,
     _section_team, _section_academy, _section_media, _section_settings), ranks.py (the rank ladder and ring math), stages.py (the
     eight prospect stages), and app/static/dashboard/subscriber/js/partnership.js + css/partnership.css.
   Different from TWCinc, on purpose: Santé wording and green theme (no TWC navy or gold); inline SVG, not Font Awesome; the tables are
   drawn here from the hub data and filtered by js/pack-partnership.js (no DataTables POST); no Botcake / Pancake / token fields, no
   message drawer, no commission or earnings; Partner Academy and Media Library are this member's own Training and Media Library;
   the SMS Marketing entry shows only for a Distributor. Every server value goes through the `html` tag (escaped). */
import { html, type Markup } from "../../lib/html.ts";
import type { Hub, Prospect, Stage, TeamMember } from "../../lib/partnership-api.ts";
import type { Course } from "../../lib/training-api.ts";
import type { MediaAsset } from "../../lib/media-api.ts";
import { MEDIA_PATH, dateText } from "./media.ts";
import { courseHref } from "./training.ts";
import { safeImage } from "./shop-shell.ts";

export const PARTNERSHIP_PATH = "/dashboard/partnership/";
export const SMS_PATH = "/dashboard/sms/";
export const NO_PROSPECTS = "No prospects yet";
export const NO_TEAM = "No team members yet";
export const NO_LINK = "Your referral link is coming soon.";

/* ---- ranks: TWCinc app/partnership/ranks.py, display math only ---------------------------------------------------- */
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

/* ---- stages: TWCinc stages.py / partnership.js STAGE_BADGES ------------------------------------------------------- */
export const STAGE_LABELS: Record<Stage, string> = {
  new_lead: "New Lead", landing_page: "Landing Page", start_watching: "Start Watching", done_watching: "Done Watching",
  added_to_cart: "Add to Cart", checked_out: "Checked Out", account_setup: "Account Setup", activated: "Activated",
};
const STAGE_CLASS: Record<Stage, string> = {
  new_lead: "b-lead", landing_page: "b-landing", start_watching: "b-watching", done_watching: "b-done",
  added_to_cart: "b-cart", checked_out: "b-checkout", account_setup: "b-setup", activated: "b-member",
};

const SVG = (d: string, size = 16): Markup => html`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d.split("|").map((p) => html`<path d="${p}"/>`)}</svg>`;
const I = {
  crown: "M3 8l4 4 5-7 5 7 4-4-2 11H5z", copy: "M9 9h11v11H9z|M5 15H4V4h11v1", check: "M5 12.5l4.5 4.5L19 7.5", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M21 21l-4.3-4.3",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", users: "M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z|M22 20v-2a4 4 0 0 0-3-3.9|M16 3.1a4 4 0 0 1 0 7.8",
  cap: "M2 9l10-5 10 5-10 5z|M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5", photo: "M3 5h18v14H3z|M3 16l5-5 4 4 3-3 6 6|M8.5 9.5h.01", sliders: "M4 6h10|M18 6h2|M4 12h4|M12 12h8|M4 18h12|M20 18h0|M14 4v4|M8 10v4|M16 16v4",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z", lock: "M5 11h14v9H5z|M8 11V8a4 4 0 0 1 8 0v3", play: "M8 5v14l11-7z",
};

function ringStyle(p: number): string { return `--p:${Math.max(0, Math.min(100, p))}`; }

function rankHero(hub: Hub): Markup {
  const r = rankState(hub.partner_count);
  const link = hub.referral_link;
  return html`<section class="phq-card rank-hero" data-phq="rank">
  <div class="rank-top">
    <div class="rank-id">
      <div class="rank-ring" style="${ringStyle(r.ring_percent)}"><div class="rank-ring-in">${SVG(I.crown, 22)}<b class="tnum">${r.next ? `${r.count} / ${r.next.threshold}` : r.count}</b></div></div>
      <div>
        <div class="rank-eyebrow">Current rank</div>
        <div class="rank-name">${r.current.name}</div>
        <div class="rank-sub"><b>${r.count} Partner${r.count === 1 ? "" : "s"}</b>${r.next ? html` &middot; <b>${r.remaining}</b> to ${r.next.name}` : ""}</div>
      </div>
    </div>
    <div class="ref-bar" data-phq="ref">
      <span class="ref-lbl">Your referral link</span>
      ${link
        ? html`<span class="ref-url tnum" title="${link}">${link.replace(/^https:\/\/(www\.)?/, "")}</span><button class="ref-copy" type="button" data-phq-copy="${link}" data-phq-msg="Referral link copied.">${SVG(I.copy, 14)}<span>Copy</span></button><span class="ref-hint">Everyone who joins through this link becomes part of your team.</span>`
        : html`<span class="ref-url ref-none">${NO_LINK}</span><button class="ref-copy" type="button" disabled>${SVG(I.copy, 14)}<span>Copy</span></button>`}
    </div>
  </div>
  <div class="rank-div" role="separator" aria-label="Rank milestones"><span>Rank Milestones</span></div>
  <div class="rank-rail-wrap"><div class="rank-rail" aria-label="Partner rank ladder">${r.rail.map((t) => html`
    <div class="rr-step ${t.state}">
      <span class="rr-dot">${t.state === "done" ? SVG(I.check, 12) : t.state === "current" ? r.count : t.threshold}</span>
      <span class="rr-lbl">${t.name}</span>
      <span class="rr-req">${t.threshold === 0 ? "Start" : `${t.threshold} Partner${t.threshold === 1 ? "" : "s"}`}</span>
    </div>`)}</div></div>
</section>`;
}

const initials = (name: string): string => name.split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase();
const AV_COLORS = ["#3949AB", "#00695C", "#8E24AA", "#B35400", "#C2185B", "#546E7A"]; // partnership.js: each clears 4.5:1 against white
function avColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AV_COLORS[h % AV_COLORS.length];
}
const who = (name: string, sub: string): Markup => html`<div class="who"><span class="who-av" style="background:${avColor(name)}" aria-hidden="true">${initials(name)}</span><span><span class="who-n">${name}</span>${sub ? html`<span class="who-s">${sub}</span>` : ""}</span></div>`;

function cardHead(icon: string, title: string, sub: string): Markup {
  return html`<div class="fn-head"><div class="card-title-wrap"><span class="card-chip">${SVG(icon, 15)}</span><div><div class="card-title">${title}</div><div class="card-sub">${sub}</div></div></div></div>`;
}

function prospectRow(p: Prospect): Markup {
  return html`<tr data-phq-row data-stage="${p.stage}" data-text="${`${p.name} ${p.source}`.toLowerCase()}">
    <td>${who(p.name, "")}</td><td><span class="src">${p.source || "Referral link"}</span></td>
    <td><div class="wbar"><span class="wbar-t"><span class="wbar-f" style="width:${p.video_percent}%"></span></span><span class="wbar-n tnum">${p.video_percent}%</span></div></td>
    <td><span class="badge ${STAGE_CLASS[p.stage]}">${STAGE_LABELS[p.stage]}</span></td>
    <td class="muted">${dateText(p.last_activity) || "—"}</td></tr>`;
}

function prospectsSection(hub: Hub): Markup {
  const rows = hub.prospects.slice(0, 200);
  return html`<div id="phq-sec-prospects" class="phq-sec" data-phq-sec="prospects">
  <section class="phq-card">
    ${cardHead(I.target, "Prospects", "Everyone who opened your referral link, newest activity first")}
    <div class="tbl-toolbar"><label class="tbl-search">${SVG(I.search, 14)}<input type="search" placeholder="Search prospects…" aria-label="Search prospects" data-phq-search="prospects"></label></div>
    <div class="chipscroll"><div class="chipseg" role="group" aria-label="Filter prospects by stage" data-phq-chips="prospects">
      <button class="chip on" type="button" data-stage="">All</button>
      ${(Object.keys(STAGE_LABELS) as Stage[]).map((s) => html`<button class="chip" type="button" data-stage="${s}">${STAGE_LABELS[s]}</button>`)}
    </div></div>
    ${rows.length === 0
      ? html`<p class="phq-empty" data-phq="empty-prospects">${NO_PROSPECTS}</p>`
      : html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Prospect</th><th>Source</th><th>Video progress</th><th>Stage</th><th>Last activity</th></tr></thead><tbody data-phq-body="prospects">${rows.map(prospectRow)}</tbody></table></div>
    <p class="phq-empty" data-phq-none="prospects" hidden>No prospects match.</p>`}
  </section></div>`;
}

function teamRow(m: TeamMember): Markup {
  return html`<tr data-phq-row data-type="${m.type}" data-text="${m.name.toLowerCase()}"><td>${who(m.name, "")}</td>
    <td><span class="badge ${m.type === "distributor" ? "b-member" : "b-lead"}">${m.type === "distributor" ? "Distributor" : "Member"}</span></td><td class="muted">${dateText(m.joined) || "—"}</td></tr>`;
}

function teamSection(hub: Hub): Markup {
  const rows = hub.team.slice(0, 200);
  return html`<div id="phq-sec-team" class="phq-sec" data-phq-sec="team" hidden>
  <section class="phq-card">
    ${cardHead(I.users, "My Team", "The members who joined through your referral link")}
    <div class="tbl-toolbar">
      <div class="chipseg" role="group" aria-label="Filter team by type" data-phq-chips="team"><button class="chip on" type="button" data-stage="">All</button><button class="chip" type="button" data-stage="member">Members</button><button class="chip" type="button" data-stage="distributor">Distributors</button></div>
      <label class="tbl-search">${SVG(I.search, 14)}<input type="search" placeholder="Search members…" aria-label="Search members" data-phq-search="team"></label>
    </div>
    ${rows.length === 0
      ? html`<p class="phq-empty" data-phq="empty-team">${NO_TEAM}</p>`
      : html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Member</th><th>Type</th><th>Joined</th></tr></thead><tbody data-phq-body="team">${rows.map(teamRow)}</tbody></table></div>
    <p class="phq-empty" data-phq-none="team" hidden>No team members match.</p>`}
  </section></div>`;
}

export type AcademyData = { state: "ok"; courses: Course[] } | { state: "failed" };

/** Courses finished (every lesson done) over all courses; a Coming Soon course counts in the total but cannot be done. */
export function academyCount(courses: Course[]): { done: number; total: number } {
  return { done: courses.filter((c) => !c.coming_soon && c.total_lessons > 0 && c.percent >= 100).length, total: courses.length };
}

function academyCard(c: Course, i: number): Markup {
  const image = safeImage(c.image_url);
  const done = !c.coming_soon && c.total_lessons > 0 && c.percent >= 100;
  const badge = c.coming_soon ? html`<span class="badge b-lead">Coming Soon</span>` : done ? html`<span class="badge b-member">${SVG(I.check, 11)} Completed</span>` : c.percent > 0 ? html`<span class="badge b-watching">${SVG(I.play, 11)} In progress</span>` : html`<span class="badge b-lead">Not started</span>`;
  const inner = html`<div class="course-head"><span class="course-no">Course ${i + 1}</span>${badge}</div>
    <div class="course-media">${image ? html`<img src="${image}" alt="" loading="lazy">` : html`<span class="cm-fallback">${SVG(I.play, 22)}</span>`}</div>
    <div class="course-body"><div class="course-t">${c.title}</div><div class="course-meta">${c.total_lessons} lesson${c.total_lessons === 1 ? "" : "s"}</div>
    ${c.coming_soon ? "" : html`<div class="course-bar" role="progressbar" aria-label="${c.title} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.percent}"><div style="width:${c.percent}%"></div></div>
    <div class="course-foot"><span class="muted tnum">${c.percent}%</span><span class="course-cta">${done ? "Review" : c.percent > 0 ? "Continue" : "Start"}</span></div>`}</div>`;
  return c.coming_soon ? html`<article class="course locked" data-course="${c.id}">${inner}</article>` : html`<a class="course" href="${courseHref(c.id)}" data-course="${c.id}">${inner}</a>`;
}

function academySection(a: AcademyData): Markup {
  const courses = a.state === "ok" ? a.courses : [];
  const n = academyCount(courses);
  return html`<div id="phq-sec-academy" class="phq-sec" data-phq-sec="academy" hidden>
  <section class="phq-card">
    ${cardHead(I.cap, "Partner Academy", "Your Training courses and progress")}
    ${a.state === "failed" ? html`<p class="phq-empty" data-phq="academy-failed">Your courses could not load right now. Please try again shortly.</p>`
      : courses.length === 0 ? html`<p class="phq-empty" data-phq="empty-academy">No courses yet. They will appear here.</p>`
      : html`<div class="acad-sum"><div class="acad-ring" style="${ringStyle(n.total ? Math.round((n.done / n.total) * 100) : 0)}"><b class="tnum">${n.done}/${n.total}</b></div>
      <div class="acad-sum-txt"><div class="acad-sum-t">${n.done} of ${n.total} Course${n.total === 1 ? "" : "s"} Complete</div><div class="acad-sum-s">Finish your Training courses to learn how to share Santé with confidence.</div></div>
      <a class="acad-cta" href="/dashboard/training/">Open Training</a></div>
      <div class="course-grid">${courses.map(academyCard)}</div>`}
  </section></div>`;
}

export type MediaData = { state: "ok"; count: number; items: MediaAsset[] } | { state: "failed" };

function mediaSection(m: MediaData): Markup {
  const items = m.state === "ok" ? m.items.slice(0, 6) : [];
  return html`<div id="phq-sec-media" class="phq-sec" data-phq-sec="media" hidden>
  <section class="phq-card">
    ${cardHead(I.photo, "Media Library", "Ready-to-post photos and videos for promoting Santé")}
    ${m.state === "failed" ? html`<p class="phq-empty" data-phq="media-failed">The Media Library could not load right now. Please try again shortly.</p>`
      : m.count === 0 ? html`<p class="phq-empty" data-phq="empty-media">No media yet. New media will appear here.</p>`
      : html`<div class="media-strip" data-phq="media-strip">${items.map((a) => {
          const thumb = safeImage(a.thumb_url) || safeImage(a.poster_url) || (a.asset_type === "image" ? safeImage(a.file_url) : "");
          return html`<a class="media-tile" href="${MEDIA_PATH}" aria-label="${a.title}">${thumb ? html`<img src="${thumb}" alt="" loading="lazy">` : html`<span class="cm-fallback">${SVG(I.photo, 22)}</span>`}</a>`;
        })}</div>
      <p class="media-foot"><a class="phq-btn" href="${MEDIA_PATH}">Open the Media Library (${m.count})</a></p>`}
  </section></div>`;
}

/* Settings is a shell: the member's referral username and link. No Botcake, Pancake or token fields (parent z8uq9mn1uq). */
function settingsSection(hub: Hub): Markup {
  return html`<div id="phq-sec-settings" class="phq-sec" data-phq-sec="settings" hidden>
  <section class="phq-card">
    ${cardHead(I.sliders, "Settings", "Your referral details")}
    <dl class="set-list" data-phq="settings">
      <div><dt>Referral username</dt><dd>${hub.referral_username || html`<span class="muted">Coming soon</span>`}</dd></div>
      <div><dt>Referral link</dt><dd>${hub.referral_link
        ? html`<span class="set-link tnum" title="${hub.referral_link}">${hub.referral_link}</span> <button class="phq-btn phq-btn-sm" type="button" data-phq-copy="${hub.referral_link}" data-phq-msg="Referral link copied.">Copy</button>`
        : html`<span class="muted">${NO_LINK}</span>`}</dd></div>
    </dl>
    <p class="card-sub">More partner settings will be added here later.</p>
  </section></div>`;
}

export type PartnershipInput = { hub: Hub; academy: AcademyData; media: MediaData; sms: boolean };

/** /dashboard/partnership/. `sms` (a Distributor, capabilities.sms_marketing) adds the SMS Marketing tab. */
export function partnershipContent(v: PartnershipInput): Markup {
  const n = v.academy.state === "ok" ? academyCount(v.academy.courses) : { done: 0, total: 0 };
  const mediaCount = v.media.state === "ok" ? v.media.count : 0;
  const tab = (key: string, icon: string, label: string, count: string | number | null, on = false) =>
    html`<button class="sec-tab${on ? " active" : ""}" type="button" role="tab" aria-selected="${on ? "true" : "false"}" data-phq-tab="${key}">${SVG(icon, 15)} ${label}${count === null ? "" : html` <span class="sec-count tnum">${count}</span>`}</button>`;
  return html`<div class="pd md-plain phq" data-md-page="partnership">
  <div class="ph-head"><div>
    <div class="ph-eyebrow">Partnership Program</div>
    <h1 class="ph-title">Partner HQ</h1>
    <div class="ph-sub">Grow your team, guide your members, and climb the partner ranks. Everything you need to build your Santé business in one place.</div>
  </div></div>
  ${rankHero(v.hub)}
  <div class="sec-tabs" role="tablist" aria-label="Partner HQ sections">
    ${tab("prospects", I.target, "Prospects", v.hub.prospects.length, true)}${tab("team", I.users, "My Team", v.hub.team.length)}${tab("academy", I.cap, "Partner Academy", `${n.done}/${n.total}`)}${tab("media", I.photo, "Media Library", mediaCount)}${tab("settings", I.sliders, "Settings", null)}
    ${v.sms ? html`<a class="sec-tab sec-tab-link" href="${SMS_PATH}" data-phq="sms-tab">${SVG(I.chat, 15)} SMS Marketing</a>` : ""}
  </div>
  ${prospectsSection(v.hub)}${teamSection(v.hub)}${academySection(v.academy)}${mediaSection(v.media)}${settingsSection(v.hub)}
  <div class="phq-toast" id="phq-toast" role="status" aria-live="polite"><span id="phq-toast-msg"></span></div>
</div>`;
}
