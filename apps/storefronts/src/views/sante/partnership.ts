/* The member Partnership page, Partner HQ (ClickUp z8uq9mn1wm, parent z8uq9mn1uq), adapted from TWCinc's partnership hub:
     /Users/edgeronilla/Dev/twcinc/app/partnership/templates/partnership/hub.html and partials/ (_rank_hero, _section_prospects,
     _section_team, _section_academy, _section_media, _section_settings), ranks.py (the rank idea; now the six Director ranks), stages.py (the
     eight prospect stages), and app/static/dashboard/subscriber/js/partnership.js + css/partnership.css.
   Different from TWCinc, on purpose: Santé wording and green theme (no TWC navy or gold); inline SVG, not Font Awesome; the tables are
   drawn here from the hub data and filtered by js/pack-partnership.js (no DataTables POST); no Botcake / Pancake / token fields, no
   message drawer, no commission or earnings; Academy (course cards go straight to the lesson, as _section_academy.html and progress.get_academy_overview do) and Media Library are this member's own Training and Media Library;
   the SMS Marketing entry shows only for a Distributor. Every server value goes through the `html` tag (escaped). */
import { html, type Markup } from "../../lib/html.ts";
import { PROMO_CTA } from "./affiliate-home.ts";
import { EMPTY_HUB, REFERRAL_PAGES, STAGE_LABELS, rankState, referralLinkFor, sourceLabel, stageTone, type Hub, type Prospect, type Stage, type TeamMember } from "./partnership-config.ts";
import type { Course } from "../../lib/training-api.ts";
import type { MediaAsset, MediaList } from "../../lib/media-api.ts";
import { dateText, mediaLibrary, type Filters } from "./media.ts";
import { ACADEMY_PATH, courseHref, lessonHref } from "./training.ts";
import { safeImage } from "./format.ts";

export const PARTNERSHIP_PATH = "/dashboard/partnership/";
export { ACADEMY_PATH };
export const SMS_PATH = "/dashboard/partnership/sms/"; // a distributor's SMS Marketing: a page of this frame (the old /dashboard/sms/ redirects here)
export const REFERRAL_LINKS_PATH = "/dashboard/partnership/referral-links/"; // the Referral Links page of this frame (ClickUp z8uq9mq94d)
export const STORE_CONTACTS_PATH = "/dashboard/partnership/store-contacts/";
export const NO_PROSPECTS = "No prospects yet";
export const NO_TEAM = "No team members yet";
export const NO_LINK = "Your referral link is coming soon.";
export const STORE_PROSPECTS_PATH = "/dashboard/partnership/store-prospects/"; // Store Prospect List (ClickUp z8uq9mpu7g, S5 of the sales menus)
export const STORE_PROSPECTS_LABEL = "Store Prospect List";
export const STORE_INBOX_PATH = "/dashboard/partnership/store-inbox/"; // Store Inbox (ClickUp z8uq9mpu7f, S3 of the sales menus)
export const STORE_SMS_PATH = "/dashboard/partnership/store-sms/"; // Store SMS (ClickUp z8uq9mpued, S4 of the sales menus)
export const STORE_EMAIL_PATH = "/dashboard/partnership/store-email/"; // Email Marketing (ClickUp z8uq9mrxen, EMAIL-MARKETING-MENU)

export const SVG = (d: string, size = 16): Markup => html`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d.split("|").map((p) => html`<path d="${p}"/>`)}</svg>`;
export const I = {
  crown: "M3 8l4 4 5-7 5 7 4-4-2 11H5z", copy: "M9 9h11v11H9z|M5 15H4V4h11v1", check: "M5 12.5l4.5 4.5L19 7.5", search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M21 21l-4.3-4.3",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", users: "M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z|M22 20v-2a4 4 0 0 0-3-3.9|M16 3.1a4 4 0 0 1 0 7.8",
  cap: "M2 9l10-5 10 5-10 5z|M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5", photo: "M3 5h18v14H3z|M3 16l5-5 4 4 3-3 6 6|M8.5 9.5h.01", sliders: "M4 6h10|M18 6h2|M4 12h4|M12 12h8|M4 18h12|M20 18h0|M14 4v4|M8 10v4|M16 16v4",
  link: "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1|M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1", open: "M14 4h6v6|M20 4l-9 9|M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  orders: "M4 7h16l-1.4 12.2a1 1 0 0 1-1 .8H6.4a1 1 0 0 1-1-.8z|M8.5 7a3.5 3.5 0 0 1 7 0|M9 12h6", chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z", mail: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z|M3 7l9 6 9-6", inbox: "M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z|M3 13h5l1 3h6l1-3h5", lock: "M5 11h14v9H5z|M8 11V8a4 4 0 0 1 8 0v3", play: "M8 5v14l11-7z",
};

function ringStyle(p: number): string { return `--p:${Math.max(0, Math.min(100, p))}`; }

/* The hero is only the Rank Milestones rail (ClickUp z8uq9mq94d): the "Current rank" block went (the rank stays on the rail, "Your rank", and in Settings) and the referral link bar
   went to the Referral Links page. */
function rankHero(rank: unknown, upgradeHref = ""): Markup {
  const r = rankState(rank);
  return html`<section class="phq-card rank-hero" data-phq="rank">
  <div class="rank-div" role="separator" aria-label="Rank milestones"><span>Rank Milestones</span></div>
  <div class="rank-rail-wrap"><div class="rank-rail" role="list" aria-label="Partner ranks">${r.steps.map((t, i) => html`
    <div class="rr-step ${t.state}" role="listitem" data-rank="${t.slug}" data-state="${t.state}"${t.state === "current" ? html` aria-current="step"` : ""}>
      <span class="rr-dot">${t.state === "done" || t.state === "current" ? SVG(I.check, 14) : i + 1}</span>
      <span class="rr-lbl">${t.label}</span>
      <span class="rr-you">${t.state === "current" ? "Your rank" : ""}</span>
    </div>`)}</div></div>
  ${upgradeHref ? html`<div class="rank-upgrade" data-phq="rank-upgrade"><a class="rank-up-cta" href="${upgradeHref}" data-phq="rank-upgrade-cta">${PROMO_CTA}</a></div>` : ""}
</section>`;
}

const initials = (name: string): string => name.split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase();
const AV_COLORS = ["#3949AB", "#00695C", "#8E24AA", "#B35400", "#C2185B", "#546E7A"]; // partnership.js: each clears 4.5:1 against white
function avColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AV_COLORS[h % AV_COLORS.length];
}
const who = (name: string, sub: string): Markup => html`<div class="phq-who"><span class="who-av" style="background:${avColor(name)}" aria-hidden="true">${initials(name)}</span><span><span class="who-n">${name}</span>${sub ? html`<span class="who-s">${sub}</span>` : ""}</span></div>`;

export function cardHead(icon: string, title: string, sub: string, tools?: Markup): Markup {
  return html`<div class="fn-head${tools ? " cb-head" : ""}"><div class="card-title-wrap"><span class="card-chip">${SVG(icon, 15)}</span><div><div class="card-title">${title}</div><div class="card-sub">${sub}</div></div></div>${tools ?? ""}</div>`;
}

/* The Prospects body, in the Store Prospect List design (the jr-* look of css/pack-store-prospects.css): search in the card head (right), the stage filter, the table with the funnel line under each name.
   A member or distributor sees only their own referral prospects (the hub rows), drawn here and filtered by js/pack-partnership.js; the store owner gets the store-wide list instead
   (`ownerList`, drawn by js/store-prospects.js). */
const toneOf = (name: string): number => { let n = 0; for (const ch of name) n = (n * 31 + ch.charCodeAt(0)) % 5; return n; };
const MAG = "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M21 21l-4.3-4.3";

function prospectRow(p: Prospect): Markup {
  return html`<tr data-phq-row data-stage="${p.stage}" data-funnel="${p.source === "upgrade_sale" ? "upgrade_sale" : "pack_page"}" data-text="${`${p.name} ${sourceLabel(p.source)} ${p.mobile}`.toLowerCase()}">
    <td class="jr-pr-c-who"><div class="jr-pr-who"><span class="jr-pr-av jr-pr-av-${toneOf(p.name)}" aria-hidden="true">${initials(p.name)}</span><span class="jr-pr-id"><span class="jr-pr-name">${p.name}</span><span class="jr-pr-sub">${sourceLabel(p.source)}</span></span></div></td>
    <td class="jr-pr-c-contact"><div class="jr-pr-contact">${p.mobile ? html`<span class="jr-pr-ct"><span class="jr-pr-ct-t tnum">${p.mobile}</span></span>` : html`<span class="jr-pr-none">–</span>`}</div></td>
    <td class="jr-pr-c-video"><span class="jr-pr-video"><span class="jr-pr-track"><span class="jr-pr-fill" style="width:${p.video_percent}%"></span></span><span class="jr-pr-pct">${p.video_percent}%</span></span></td>
    <td class="jr-pr-c-stage"><div class="jr-pr-stage"><span class="chip chip-${stageTone(p.stage)}">${STAGE_LABELS[p.stage]}</span></div></td>
    <td class="jr-pr-c-when">${dateText(p.last_activity) || "–"}</td></tr>`;
}

function prospectsSection(hub: Hub, ownerList?: Markup): Markup {
  if (ownerList) {
    return html`<div id="phq-sec-prospects" class="phq-sec" data-phq-sec="prospects" hidden>
  <section class="phq-card phq-store">${cardHead(I.target, "Prospects", "Everyone who visited your store, by stage")}${ownerList}</section></div>`;
  }
  const rows = hub.prospects.slice(0, 200);
  return html`<div id="phq-sec-prospects" class="phq-sec" data-phq-sec="prospects" hidden>
  <section class="phq-card phq-store">
    <div class="fn-head"><div class="card-title-wrap"><span class="card-chip">${SVG(I.target, 15)}</span><div><div class="card-title">Prospects</div><div class="card-sub">Everyone who opened your referral link and has not paid yet</div></div></div>
      <label class="jr-pr-tools jr-in-head">${SVG(I.search, 20)}<input class="jr-pr-q" type="search" placeholder="Search prospects…" aria-label="Search prospects" data-phq-search="prospects"></label></div>
    <div class="sms-app jr-page"><div class="jr-root"><section class="jr-card jr-pr-card"><div class="jr-pr-main">
    <div class="jr-pr-bar">
    <div class="jr-pr-chips" role="group" aria-label="Filter prospects by stage" data-phq-chips="prospects">
      <button class="jr-pr-chip is-on on" type="button" aria-pressed="true" data-stage="">All</button>
      ${(Object.keys(STAGE_LABELS) as Stage[]).map((s) => html`<button class="jr-pr-chip" type="button" aria-pressed="false" data-stage="${s}">${STAGE_LABELS[s]}</button>`)}
    </div>
    <div class="jr-fsel"><select id="phq-funnel" data-phq-funnel="prospects" aria-label="Filter prospects by funnel"><option value="" selected>All funnels</option><option value="pack_page">Membership Pack page</option><option value="upgrade_sale">Upgrade Sale</option></select></div>
    </div>
    ${rows.length === 0
      ? html`<p class="jr-empty" data-phq="empty-prospects">${NO_PROSPECTS}</p>`
      : html`<div class="jr-scroll"><table class="jr-table jr-pr-table"><thead><tr><th scope="col">Prospect</th><th scope="col">Contact</th><th scope="col">Video progress</th><th scope="col">Stage</th><th scope="col">Last activity</th></tr></thead><tbody data-phq-body="prospects">${rows.map(prospectRow)}</tbody></table></div>
    <p class="jr-empty" data-phq-none="prospects" hidden>No prospects match.</p>`}
    </div></section></div></div>
  </section></div>`;
}

function teamRow(m: TeamMember): Markup {
  return html`<tr data-phq-row data-type="${m.type}" data-text="${m.name.toLowerCase()}"><td class="tbl-who">${who(m.name, "")}</td>
    <td data-label="Type"><span class="badge b-lead">${m.type === "distributor" ? "Distributor" : "Member"}</span></td><td class="muted" data-label="Joined">${dateText(m.joined) || "—"}</td></tr>`;
}

/** The referral sign-ups table: the members who joined through the member's link (chips, search, Member / Type / Joined). */
function referralsCard(hub: Hub, title: string, sub: string): Markup {
  const rows = hub.team.slice(0, 200);
  return html`<section class="phq-card">
    ${cardHead(I.users, title, sub)}
    <div class="tbl-toolbar">
      <div class="chipseg" role="group" aria-label="Filter team by type" data-phq-chips="team"><button class="chip on" type="button" data-stage="">All</button><button class="chip" type="button" data-stage="member">Members</button><button class="chip" type="button" data-stage="distributor">Distributors</button></div>
      <label class="tbl-search">${SVG(I.search, 14)}<input type="search" placeholder="Search members…" aria-label="Search members" data-phq-search="team"></label>
    </div>
    ${rows.length === 0
      ? html`<p class="phq-empty" data-phq="empty-team">${NO_TEAM}</p>`
      : html`<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Member</th><th>Type</th><th>Joined</th></tr></thead><tbody data-phq-body="team">${rows.map(teamRow)}</tbody></table></div>
    <p class="phq-empty" data-phq-none="team" hidden>No team members match.</p>`}
  </section>`;
}

/** My Team. The store owner: the store's contacts screen. A distributor (`ownTeam`): the SAME screen and card (DIST-MY-TEAM-EXACT-COPY, ClickUp z8uq9mqqqe), her own contacts and paid
    referrals behind it; only the subtitle differs. Anyone else: the referral sign-ups only. */
function teamSection(hub: Hub, ownerTeam?: Markup, ownTeam?: Markup): Markup {
  const screen = ownerTeam ?? ownTeam;
  if (screen) {
    return html`<div id="phq-sec-team" class="phq-sec" data-phq-sec="team" hidden>
  <section class="phq-card phq-store">${cardHead(I.users, "Contacts", ownerTeam ? "Your store's contacts and distributors" : "Your contacts and distributors")}${screen}</section></div>`;
  }
  return html`<div id="phq-sec-team" class="phq-sec" data-phq-sec="team" hidden>
  ${referralsCard(hub, "Contacts", "The members who joined through your referral link")}</div>`;
}

/** A course with the lessons its card goes to (from the member's course detail): `resume` is the first unfinished lesson, `first` the first lesson. */
export type AcademyCourse = Course & { resume: string; first: string };
export type AcademyData = { state: "ok"; courses: AcademyCourse[] } | { state: "failed" };

const isDone = (c: Course): boolean => !c.coming_soon && c.total_lessons > 0 && c.percent >= 100;

/** Courses finished (every lesson done) over all courses; a Coming Soon course counts in the total but cannot be done. */
export function academyCount(courses: Course[]): { done: number; total: number } {
  return { done: courses.filter(isDone).length, total: courses.length };
}

/** TWCinc get_academy_overview: the next course is the first one that is open and not finished. */
export const nextCourse = (courses: AcademyCourse[]): AcademyCourse | undefined => courses.find((c) => !c.coming_soon && !isDone(c) && c.total_lessons > 0);

/** Where a course's button goes: straight to a lesson, never the module list. The course address only when the detail could not be read (it redirects to a lesson). */
const lessonLink = (c: AcademyCourse, id: string): string => (id ? lessonHref(id, c.id) : courseHref(c.id));

function academyCard(c: AcademyCourse, i: number): Markup {
  const image = safeImage(c.image_url);
  const done = isDone(c);
  const bare = c.always_open && c.total_lessons === 0; // how-to course whose lessons have no video yet: open, no progress to show
  const badge = bare ? html`<span class="badge b-lead">Open</span>` : c.coming_soon ? html`<span class="badge b-lead">${SVG(I.lock, 11)} Coming Soon</span>` : done ? html`<span class="badge b-member">${SVG(I.check, 11)} Completed</span>` : c.percent > 0 ? html`<span class="badge b-watching">${SVG(I.play, 11)} In progress</span>` : html`<span class="badge b-lead">Not started</span>`;
  const foot = bare ? html`<span class="muted">Open any time</span><a class="course-cta" href="${lessonLink(c, c.resume || c.first)}" data-academy="open">Open</a>`
    : c.coming_soon ? html`<span class="course-locknote">${SVG(I.lock, 12)} Coming soon</span>`
    : done ? html`<span class="muted tnum">100%</span><a class="course-cta-ghost" href="${lessonLink(c, c.first)}" data-academy="review">Review</a>`
    : html`<span class="muted">Lesson ${Math.min(c.completed_lessons + 1, Math.max(c.total_lessons, 1))} of ${c.total_lessons}</span><a class="course-cta" href="${lessonLink(c, c.resume)}" data-academy="${c.percent > 0 ? "continue" : "start"}">${c.percent > 0 ? "Continue" : "Start"}</a>`;
  return html`<article class="course${c.coming_soon && !c.always_open ? " locked" : ""}" data-course="${c.id}">
    <div class="course-head"><span class="course-no">Course ${i + 1}</span>${badge}</div>
    <div class="course-media">${image ? html`<img src="${image}" alt="" loading="lazy">` : html`<span class="cm-fallback">${SVG(I.play, 22)}</span>`}</div>
    <div class="course-body"><div class="course-t">${c.title}</div><div class="course-meta">${bare ? `${c.module_count} module${c.module_count === 1 ? "" : "s"}` : `${c.total_lessons} lesson${c.total_lessons === 1 ? "" : "s"}`}</div>
    ${c.coming_soon || bare ? "" : html`<div class="course-bar" role="progressbar" aria-label="${c.title} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${c.percent}"><div style="width:${c.percent}%"></div></div>`}
    <div class="course-foot">${foot}</div></div></article>`;
}

function academySection(a: AcademyData): Markup {
  const courses = a.state === "ok" ? a.courses : [];
  const n = academyCount(courses);
  const next = nextCourse(courses);
  return html`<div id="phq-sec-academy" class="phq-sec" data-phq-sec="academy">
  <section class="phq-card">
    ${cardHead(I.cap, "Academy", "Your courses and progress")}
    ${a.state === "failed" ? html`<p class="phq-empty" data-phq="academy-failed">Your courses could not load right now. Please try again shortly.</p>`
      : courses.length === 0 ? html`<p class="phq-empty" data-phq="empty-academy">No courses yet. They will appear here.</p>`
      : html`<div class="acad-sum"><div class="acad-ring" style="${ringStyle(n.total ? Math.round((n.done / n.total) * 100) : 0)}"><b class="tnum">${n.done}/${n.total}</b></div>
      <div class="acad-sum-txt"><div class="acad-sum-t">${n.done} of ${n.total} Course${n.total === 1 ? "" : "s"} Complete${next ? html` <span class="nx">&middot; Next: ${next.title}</span>` : ""}</div><div class="acad-sum-s">Finish your courses to learn how to share Sant&eacute; with confidence.</div></div>
      ${next ? html`<a class="acad-cta" href="${lessonLink(next, next.resume)}" data-academy="continue-course">${SVG(I.play, 13)}&nbsp;Continue Course</a>` : ""}</div>
      <div class="course-grid">${courses.map(academyCard)}</div>`}
  </section></div>`;
}

export type MediaData = { state: "ok"; total: number; f: Filters; list: MediaList; items: MediaAsset[] } | { state: "failed" };

/* The full Media Library (ClickUp z8uq9mpu2w): the former /dashboard/media/ page, drawn here (src/views/sante/media.ts). One card, like Prospects: the green head, then the search and sort,
   the filter pills and the grid; no heading block and no filter column, so the page is two columns, the vertical menu and this card (PARTNER-UI-UPDATE-1-FIX-2 G6). */
function mediaSection(m: MediaData): Markup {
  return html`<div id="phq-sec-media" class="phq-sec" data-phq-sec="media" hidden>
  <section class="phq-card phq-store">${cardHead(I.photo, "Media Library", "Photos and videos you can share.")}
  ${m.state === "failed"
    ? html`<p class="phq-empty" data-phq="media-failed">The Media Library could not load right now. Please try again shortly.</p>`
    : mediaLibrary(m.f, m.list, m.items, m.items.length)}
  </section></div>`;
}

/* Settings and Legacy Subscribers left this menu (Coach Ed, 2026-12-15, PARTNERSHIP-MENU): Settings is gone; Legacy Subscribers is in the Command Center (src/views/sante/command-center.ts). */

export type PartnershipInput = { affiliate?: boolean; upgradeHref?: string; hub: Hub; rank: unknown; academy: AcademyData; media: MediaData; sms: boolean; owner?: boolean; combined?: boolean; email?: boolean; ownerProspects?: Markup; ownerTeam?: Markup; ownTeam?: Markup };

/** What the shell (hero and menu) needs from the member: the hub (referral link, Prospects and My Team counts), the rank, the Academy and Media Library counts.
    `storeList` and `storeTeam` are true when the Prospects / My Team body is the store-wide one (the owner), whose count the menu does not show. */
export type Frame = { hub: Hub; rank: unknown; academy: { done: number; total: number }; media: number; sms: boolean; owner: boolean; email?: boolean; storeList?: boolean; storeTeam?: boolean; affiliate?: boolean; upgradeHref?: string; combined?: boolean };
/** A frame with nothing read yet (the store pages when a read fails, and the tests). */
export const EMPTY_FRAME: Frame = { hub: EMPTY_HUB, rank: null, academy: { done: 0, total: 0 }, media: 0, sms: false, owner: true };
export type StoreKey = "contacts" | "sms" | "inbox" | "email";
export type MenuKey = "prospects" | "team" | "academy" | "media" | "referral-links" | StoreKey;

/** The vertical menu (column 1): one list for every page that draws the Partnership tabs. On the Partnership page the own items are buttons that switch the body in place
    (`linked` false); on a store page they are links back to it (#key), and the store item for that page is the current one. SMS Marketing sits below My Team and is never shown twice:
    the store owner gets the store's (Bulk SMS and Schedule SMS, /dashboard/partnership/store-sms/); otherwise a distributor with capabilities.sms_marketing gets their own (/dashboard/partnership/sms/, also inside this frame).
    There is no Store Prospect List item (the owner's list is the Prospects body), no Store Contacts item (the owner's contacts are the My Team body) and no Store Inbox item (hidden for now), PARTNER-UI-UPDATE-1-FIX-1. */
export function partnershipMenu(f: Frame, active: MenuKey, linked: boolean): Markup {
  const body = (icon: string, label: string, count: string | number | null): Markup => html`${SVG(icon, 15)} <span class="sec-lbl">${label}</span>${count === null ? "" : html` <span class="sec-count tnum">${count}</span>`}`;
  const own = (key: Exclude<MenuKey, StoreKey | "referral-links">, icon: string, label: string, count: string | number | null): Markup => {
    const on = key === active;
    return linked
      ? html`<a class="sec-tab${on ? " active" : ""}" href="${PARTNERSHIP_PATH}#${key}"${on ? html` aria-current="page"` : ""}>${body(icon, label, count)}</a>`
      : html`<button class="sec-tab${on ? " active" : ""}" type="button" role="tab" aria-selected="${on ? "true" : "false"}" data-phq-tab="${key}">${body(icon, label, count)}</button>`;
  };
  /* Referral Links: a page of this frame for everyone (Member, Distributor and the store owner); a link, like the SMS Marketing item. */
  /* A legacy affiliate (AFFILIATE-MENU-FIX-1, Coach Ed 2026-12-20) sees every item a member sees, so they know what they miss without the upgrade: all are disabled (no address, not focusable, no count) except Academy, which stays the default. */
  if (f.affiliate) {
    const off = (icon: string, label: string): Markup => html`<span class="sec-tab is-disabled" role="${linked ? "link" : "tab"}" aria-disabled="true" tabindex="-1" data-phq="locked-tab">${SVG(icon, 15)} <span class="sec-lbl">${label}</span> <span class="sec-lock" aria-hidden="true">${SVG(I.lock, 13)}</span></span>`;
    return html`<div class="sec-tabs" aria-label="Partnership sections"${linked ? "" : html` role="tablist" aria-orientation="vertical" data-phq-tabs`}>
    ${own("academy", I.cap, "Academy", `${f.academy.done}/${f.academy.total}`)}${off(I.link, "Referral Links")}${off(I.target, "Prospects")}${off(I.users, "Contacts")}${off(I.chat, "SMS Marketing")}${off(I.photo, "Media Library")}
  </div>`;
  }
  const links = html`<a class="sec-tab${active === "referral-links" ? " active" : ""}" href="${REFERRAL_LINKS_PATH}"${active === "referral-links" ? html` aria-current="page"` : ""} data-phq="referral-links-tab">${body(I.link, "Referral Links", null)}</a>`;
  /* The combined Inbox (ClickUp z8uq9n1kk7): its header icons replace the owner's SMS Marketing and Email Marketing items. */
  const sms = f.owner && f.combined ? "" : f.owner
    ? (active === "sms"
      ? html`<a class="sec-tab active" href="${STORE_SMS_PATH}" aria-current="page" data-phq="store-sms-tab">${body(I.chat, "SMS Marketing", null)}</a>`
      : html`<a class="sec-tab" href="${STORE_SMS_PATH}" data-phq="store-sms-tab">${body(I.chat, "SMS Marketing", null)}</a>`)
    : f.sms ? html`<a class="sec-tab${active === "sms" ? " active" : ""}" href="${SMS_PATH}"${active === "sms" ? html` aria-current="page"` : ""} data-phq="sms-tab">${body(I.chat, "SMS Marketing", null)}</a>` : "";
  /* The owner's Inbox (SMS | Email tabs, one shared inbox; EMAIL-MARKETING-DECISIONS, Coach Ed 2026-12-11) sits above SMS Marketing, and Email Marketing below it, only while the backend says it is open (frame.email). */
  const inbox = f.owner
    ? html`<a class="sec-tab${active === "inbox" ? " active" : ""}" href="${STORE_INBOX_PATH}"${active === "inbox" ? html` aria-current="page"` : ""} data-phq="store-inbox-tab">${body(I.inbox, "Inbox", null)}</a>`
    : "";
  const email = f.owner && f.email === true && !f.combined
    ? html`<a class="sec-tab${active === "email" ? " active" : ""}" href="${STORE_EMAIL_PATH}"${active === "email" ? html` aria-current="page"` : ""} data-phq="store-email-tab">${body(I.mail, "Email Marketing", null)}</a>`
    : "";
  return html`<div class="sec-tabs" aria-label="Partnership sections"${linked ? "" : html` role="tablist" aria-orientation="vertical" data-phq-tabs`}>
    ${own("academy", I.cap, "Academy", `${f.academy.done}/${f.academy.total}`)}${links}${own("prospects", I.target, "Prospects", f.storeList ? null : f.hub.prospects.length)}${own("team", I.users, "Contacts", f.storeTeam ? null : f.hub.team.length)}${inbox}${sms}${email}${own("media", I.photo, "Media Library", f.media)}
  </div>`;
}

/** The one Partnership frame: the rank hero, then two columns, the menu and the body. `page` is the wrapper's data-md-page. */
export function partnershipFrame(f: Frame, o: { page: string; active: MenuKey; linked: boolean; body: Markup }): Markup {
  /* Academy is the default item (Coach Ed, 2026-12-15); the owner's frame also says where Legacy Subscribers went (js/pack-partnership.js sends an old #legacy there) */
  return html`<div class="pd md-plain phq" data-md-page="${o.page}" data-phq-default="academy"${f.owner ? html` data-phq-cc="1"` : ""}>
  ${f.affiliate ? rankHero(null, f.upgradeHref ?? "") : rankHero(f.rank)}
  <div class="phq-cols">
    ${partnershipMenu(f, o.active, o.linked)}
    <div class="phq-body">${o.body}</div>
  </div>
</div>`;
}

/* Referral Links (ClickUp z8uq9mq94d; compact, ClickUp z8uq9m92fv REFERRAL-LINKS-COMPACT): each shareable page of Santé with this member's own link (the hub's referral link, same host and ?ref=<username>).
   The name and description (may wrap) on the left; on the right one input group: the full URL (https://..., one line, ellipsis, in its title too) with the icon-only Copy and Open buttons attached to its right end (no Share: it did the same as Copy, Coach Ed).
   Without a link the card says NO_LINK and no row has buttons. Wired by js/pack-partnership.js (data-phq-copy). */
function referralRow(page: (typeof REFERRAL_PAGES)[number], base: string, canister: boolean): Markup {
  const link = referralLinkFor(base, page.path);
  const description = canister ? page.canisterDescription : page.description;
  return html`<li class="rl-row" data-referral="${page.key}">
    <div class="rl-info"><div class="rl-name">${page.name}</div><p class="rl-desc" title="${description}">${description}</p></div>
    ${link
      ? html`<div class="rl-group"><div class="rl-link tnum" title="${link}">${link}</div><button class="phq-btn phq-btn-sm rl-icon" type="button" data-phq-copy="${link}" data-phq-msg="Link copied." aria-label="Copy link" title="Copy link">${SVG(I.copy, 16)}</button><a class="phq-btn phq-btn-sm phq-btn-ghost rl-icon" href="${link}" target="_blank" rel="noopener" aria-label="Open page" title="Open page">${SVG(I.open, 16)}</a></div>`
      : html`<div class="rl-link rl-none">${NO_LINK}</div>`}
  </li>`;
}

/** The body of /dashboard/partnership/referral-links/: one row per page in REFERRAL_PAGES. */
export function referralLinksContent(hub: Hub, canister = false): Markup {
  return html`<section class="phq-card phq-store">${cardHead(I.link, "Referral Links", "Your personal links to share")}<ul class="rl-list" data-phq="referral-links">${REFERRAL_PAGES.map((p) => referralRow(p, hub.referral_link, canister))}</ul></section>`;
}

/** The Academy card holding one lesson (PARTNER-UI-UPDATE-1-FIX-3 H8): the same frame as the Academy tab (hero and menu stay), only the card body is the lesson. */
export function academyLessonCard(lesson: Markup): Markup {
  return html`<section class="phq-card phq-lesson" data-phq="academy-lesson">${cardHead(I.cap, "Academy", "Your courses and progress")}<div class="phq-lesson-body">${lesson}</div></section>`;
}

/** A store screen's card: the Partnership card head (title and one line) over the screen, which keeps its own ids. */
export function storeCard(icon: "users" | "chat" | "target" | "mail", title: string, sub: string, screen: Markup, tools?: Markup): Markup {
  return html`<section class="phq-card phq-store">${cardHead(I[icon], title, sub, tools)}${screen}</section>`;
}

/** /dashboard/partnership/. `sms` (a Distributor, capabilities.sms_marketing) adds the SMS Marketing item. `rank` is the member's rank slug (anything else is no rank). */
export function partnershipContent(v: PartnershipInput): Markup {
  const n = v.academy.state === "ok" ? academyCount(v.academy.courses) : { done: 0, total: 0 };
  const frame: Frame = { hub: v.hub, rank: v.rank, academy: n, media: v.media.state === "ok" ? v.media.total : 0, sms: v.sms, owner: v.owner === true, email: v.email === true, combined: v.combined === true, ...(v.affiliate ? { affiliate: true, upgradeHref: v.upgradeHref ?? "" } : {}), storeList: v.ownerProspects !== undefined, storeTeam: v.ownerTeam !== undefined || v.ownTeam !== undefined };
  return partnershipFrame(frame, {
    page: "partnership", active: "academy", linked: false,
    body: v.affiliate ? academySection(v.academy) : html`${prospectsSection(v.hub, v.ownerProspects)}${teamSection(v.hub, v.ownerTeam, v.ownTeam)}${academySection(v.academy)}${mediaSection(v.media)}`,
  });
}
