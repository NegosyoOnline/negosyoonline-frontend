/* The member Training screens, after TWCinc's University (app/university/templates/university/course/home.html, module.html,
   lesson.html and static/dashboard/subscriber/css/university.css), adapted to the Santé member dashboard: the md-card, the boxed
   page, light and dark. Plain markup, no script. Comments, certificates and the 90%-watched rule are not ported.
   The video is an iframe of an allowlisted embed host only (the same rule as the backend's, apps/training/services.py). */
import { html, type Markup } from "../../lib/html.ts";
import type { Course, CourseDetail, Lesson, LessonRow, Live, Resume } from "../../lib/training-api.ts";
import { safeImage } from "./format.ts";

export const TRAINING_PATH = "/dashboard/training/";
/** Where the lesson page returns to (Coach Ed, PARTNER-HQ-FIX-1, 2026-12-01): the Academy tab of Partner HQ, as TWCinc's lesson.html returns to partnership:hub#academy. */
export const ACADEMY_PATH = "/dashboard/partnership/#academy";
export const NO_COURSES = "No courses yet. They will appear here.";
export const LOCKED_LINE = "Finish the lesson before this one first.";
export const COMING_SOON = "Coming Soon";

/** The ids Django makes: nothing else is put in an address. */
export const TRAINING_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The lesson a course opens at: the API's next lesson, else the first lesson not done, else the first. "" when the course has no lessons. */
export function resumeLesson(c: CourseDetail): string {
  const all = c.modules.flatMap((m) => m.lessons).filter((l) => !l.coming_soon); // a Coming soon lesson cannot be opened
  return c.next_lesson?.id ?? all.find((l) => !l.completed && !l.locked)?.id ?? all[0]?.id ?? "";
}

export const courseHref = (id: string): string => `${TRAINING_PATH}${encodeURIComponent(id)}/`;
export function lessonHref(id: string, courseId = ""): string {
  const base = `${TRAINING_PATH}lesson/${encodeURIComponent(id)}/`;
  return TRAINING_ID.test(courseId) ? `${base}?c=${encodeURIComponent(courseId)}` : base;
}

const CHECK: Markup = html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
const LOCK: Markup = html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
const PLAY: Markup = html`<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false"><path d="M8 5v14l11-7z"/></svg>`;

const whenFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila", weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
});

/** "Sat, Nov 14, 2026, 7:00 PM" in Philippine time, "" when the time cannot be read. */
export function liveWhen(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : `${whenFormat.format(new Date(t))} (Philippine time)`;
}

/** "45 min", "1 hr", "1 hr 30 min". */
export function durationText(minutes: number): string {
  if (minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

const progressBar = (percent: number, label: string): Markup =>
  html`<div class="tr-bar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><i style="width:${percent}%"></i></div>`;

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;
/** The picture-less thumbnail: one of four Santé gradients, by position. */
const gradient = (i: number): string => `tr-g${(i % 4) + 1}`;
const dayFormat = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", day: "numeric" });
const monthFormat = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short" });

/** The next live training banner (TWCinc's .uni-bcb); nothing at all when there is none. "Live now" while it is on. */
export function liveCard(live: Live | null, now: Date = new Date()): Markup {
  if (!live) return html``;
  const start = Date.parse(live.starts_at);
  const image = safeImage(live.thumbnail_url);
  const when = liveWhen(live.starts_at);
  const length = durationText(live.duration_minutes);
  const join = /^https:\/\/[^\s"'<>]+$/.test(live.join_url) ? live.join_url : "";
  const isLive = !Number.isNaN(start) && start <= now.getTime() && now.getTime() < start + Math.max(live.duration_minutes, 1) * 60000;
  const button = join ? html`<a class="tr-btn tr-btn-gold" href="${join}" rel="noopener noreferrer" target="_blank">${isLive ? "Join the live" : "Join"}</a>` : "";
  const date = !Number.isNaN(start) && !isLive
    ? html`<div class="tr-cal" aria-hidden="true"><b>${dayFormat.format(new Date(start))}</b><span>${monthFormat.format(new Date(start))}</span></div>` : "";
  return html`<section class="tr-bcb" data-tr="live" aria-labelledby="tr-live-h">
  ${date}
  <div class="tr-bcb-tx">
    ${isLive ? html`<span class="tr-badge-live"><span class="tr-live-dot"></span>Live now</span>` : html`<div class="tr-eyebrow">Next live training</div>`}
    <h2 id="tr-live-h">${live.title}</h2>
    ${isLive ? html`<p class="tr-when">Streaming now &mdash; join the session</p>` : when ? html`<p class="tr-when">${when}${length ? html` &middot; ${length}` : ""}</p>` : ""}
    ${live.description ? html`<p class="tr-bcb-desc">${live.description}</p>` : ""}
  </div>
  ${image ? html`<img class="tr-bcb-img" src="${image}" alt="" loading="lazy">` : ""}
  ${button}
</section>`;
}

/** "Pick up where you left off": the next lesson to take, with the course's progress when the list has it; nothing when none. */
export function resumeCard(resume: Resume | null, courses: Course[] = []): Markup {
  if (!resume) return html``;
  const course = courses.find((c) => c.id === resume.course.id);
  const image = course ? safeImage(course.image_url) : "";
  const index = Math.max(0, courses.findIndex((c) => c.id === resume.course.id));
  return html`<section class="tr-card tr-resume" data-tr="resume" aria-labelledby="tr-resume-h">
  <div class="tr-thumb tr-resume-thumb ${gradient(index)}">${image ? html`<img src="${image}" alt="" loading="lazy">` : html`<span class="tr-thumb-title">${resume.course.title}</span>`}</div>
  <div class="tr-resume-tx">
    <div class="tr-eyebrow tr-eyebrow-gold">Pick up where you left off</div>
    <h2 id="tr-resume-h">${resume.course.title}</h2>
    <p class="tr-meta">Next: ${resume.title}</p>
    ${course ? html`${progressBar(course.percent, "Course progress")}<p class="tr-meta"><b>${course.percent}% complete</b> &middot; ${course.completed_lessons} of ${plural(course.total_lessons, "lesson")}</p>` : ""}
  </div>
  <a class="tr-btn tr-btn-go" href="${lessonHref(resume.id, resume.course.id)}">${PLAY} Continue</a>
</section>`;
}

/** The two slots of the Home. Each keeps its marker; each is empty when there is nothing to show. */
export function homeSlots(live: Live | null, resume: Resume | null, courses: Course[] = [], now: Date = new Date()): Markup {
  return html`<div data-slot="next-live-training">${liveCard(live, now)}</div><div data-slot="pick-up-where-you-left-off">${resumeCard(resume, courses)}</div>`;
}

function courseCard(c: Course, i: number): Markup {
  const image = safeImage(c.image_url);
  const done = c.total_lessons > 0 && c.percent >= 100;
  const thumb = html`<div class="tr-thumb ${gradient(i)}">${image ? html`<img src="${image}" alt="" loading="lazy">` : html`<span class="tr-thumb-title">${c.title}</span>`}
    ${c.coming_soon ? html`<span class="tr-chip tr-chip-soon">${COMING_SOON}</span>` : done ? html`<span class="tr-chip tr-chip-done">&#10003; Completed</span>` : html`<span class="tr-chip">${plural(c.total_lessons, "lesson")}</span>`}</div>`;
  if (c.coming_soon) {
    return html`<div class="tr-card tr-cc tr-card-off" data-course="${c.id}">${thumb}<div class="tr-cc-bd"><h3 class="tr-card-title">${c.title}</h3>${c.description ? html`<p class="tr-card-desc">${c.description}</p>` : ""}</div></div>`;
  }
  const label = done ? "Review Course" : c.percent > 0 ? "Continue" : "Start Course";
  return html`<a class="tr-card tr-cc" href="${courseHref(c.id)}" data-course="${c.id}">${thumb}<div class="tr-cc-bd">
    <h3 class="tr-card-title">${c.title}</h3>
    ${c.description ? html`<p class="tr-card-desc">${c.description}</p>` : ""}
    <div class="tr-prog">${progressBar(c.percent, `${c.title} progress`)}<b>${c.percent}%</b></div>
    <p class="tr-meta">${c.module_count > 0 ? html`<span data-modules>${plural(c.module_count, "module")}</span> &middot; ` : ""}${c.completed_lessons}/${plural(c.total_lessons, "lesson")}</p>
    <span class="tr-btn tr-btn-go tr-btn-full">${label}</span></div></a>`;
}

/** /dashboard/training/: the University home. */
export function universityContent(live: Live | null, resume: Resume | null, courses: Course[], now: Date = new Date()): Markup {
  return html`<div class="pd md-plain tr-page" data-md-page="training">
  <header class="tr-ph"><h1>Training</h1><p>Courses and live trainings to help you learn and grow.</p></header>
  ${liveCard(live, now)}${resumeCard(resume, courses)}
  <section aria-labelledby="tr-all-h"><div class="tr-sect"><h2 id="tr-all-h" class="tr-h2">All Courses</h2><span>${plural(courses.length, "course")}</span></div>
  ${courses.length ? html`<div class="tr-grid">${courses.map(courseCard)}</div>` : html`<section class="md-card" data-tr="no-courses"><p>${NO_COURSES}</p></section>`}
  </section>
</div>`;
}

function lessonRowMarkup(l: LessonRow, courseId: string, current = "", next = ""): Markup {
  const soon = l.coming_soon;
  const icon = l.completed ? CHECK : l.locked || soon ? LOCK : PLAY;
  const state = l.completed ? "done" : l.locked || soon ? "lock" : "open";
  const tag = l.id === current ? html`<span class="tr-now">Now</span>` : l.id === next && !l.completed ? html`<span class="tr-now">Up next</span>` : "";
  const inner = html`<span class="tr-ic" aria-hidden="true">${icon}</span><span class="tr-lt">${l.title}</span>${tag}${soon ? html`<span class="tr-ld" data-tr="coming-soon">${COMING_SOON}</span>` : l.duration ? html`<span class="tr-ld">${l.duration}</span>` : ""}`;
  const cls = `tr-ls tr-ls-${state}${l.id === current ? " tr-ls-cur" : ""}`;
  if (soon) return html`<div class="${cls}" data-lesson="${l.id}" data-coming-soon="1"><span class="sr-only">Coming soon: </span>${inner}</div>`;
  if (l.locked) return html`<div class="${cls}" data-lesson="${l.id}"${current ? html` data-unlock-href="${lessonHref(l.id, courseId)}"` : ""}><span class="sr-only">Locked: </span>${inner}</div>`;
  return html`<a class="${cls}" href="${lessonHref(l.id, courseId)}" data-lesson="${l.id}"${l.id === current ? html` aria-current="page"` : ""}>${l.completed ? html`<span class="sr-only">Completed: </span>` : ""}${inner}</a>`;
}

/** /dashboard/training/<course>/: the hero, then the modules as accordions (a details element, no script). Locked lessons have no link. */
export function courseContent(c: CourseDetail): Markup {
  const image = safeImage(c.image_url);
  const nextId = c.next_lesson?.id ?? "";
  // The module to read first stays open: the one holding the next lesson, else the first.
  const openAt = Math.max(0, c.modules.findIndex((m) => m.lessons.some((l) => l.id === nextId)));
  return html`<div class="pd md-plain tr-page" data-md-page="course">
  <a class="tr-crumb" href="${TRAINING_PATH}">&larr; Back to Training</a>
  <section class="tr-hero">
    <div class="tr-hero-tx">
      <div class="tr-eyebrow">Course</div>
      <h1>${c.title}</h1>
      ${c.description ? html`<p class="tr-hero-desc">${c.description}</p>` : ""}
      <div class="tr-hero-prog">${progressBar(c.percent, "Course progress")}<p class="tr-hero-meta"><b>${c.percent}% complete</b> &middot; ${c.completed_lessons} of ${plural(c.total_lessons, "lesson")}</p></div>
      ${c.next_lesson ? html`<p><a class="tr-btn tr-btn-gold" href="${lessonHref(c.next_lesson.id, c.id)}">${c.completed_lessons > 0 ? "Continue" : "Start"}: ${c.next_lesson.title}</a></p>` : ""}
    </div>
    ${image ? html`<div class="tr-hero-side"><div class="tr-thumb tr-g1"><img src="${image}" alt="" loading="lazy"></div></div>` : ""}
  </section>
  ${c.modules.length ? c.modules.map((m, i) => {
    const full = m.total_lessons > 0 && m.completed_lessons >= m.total_lessons;
    return html`<details class="tr-mod${full ? " tr-mod-done" : ""}" data-module="${m.id}"${i === openAt ? html` open` : ""}>
    <summary class="tr-mod-h"><span class="tr-mod-n">${full ? CHECK : String(m.module_number || i + 1)}</span>
      <span class="tr-mod-tx"><h2 id="tr-m-${m.id}">Module ${m.module_number || i + 1}: ${m.title}</h2><span class="tr-mod-s">${m.coming_soon ? COMING_SOON : plural(m.total_lessons, "lesson")}</span></span>
      ${m.coming_soon ? html`<span class="tr-count" data-tr="module-coming-soon">${COMING_SOON}</span>` : html`<span class="tr-count${full ? " tr-count-full" : ""}">${m.completed_lessons} / ${m.total_lessons}${full ? " \u2713" : ""}</span>`}<span class="tr-chev" aria-hidden="true"></span></summary>
    <div class="tr-mod-b">${m.lessons.map((l) => lessonRowMarkup(l, c.id, "", nextId))}</div>
  </details>`;
  }) : html`<section class="md-card"><p>No lessons here yet.</p></section>`}
</div>`;
}

const YOUTUBE_HOSTS = new Set(["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"]);

/** The embed address the player may frame, or "": https, no port, user, query secret or fragment, on YouTube, Vimeo or Bunny
    Stream embed paths only (backend apps/training/services.py video_url_ok). The query string is kept off. */
export function embedUrl(value: string): string {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return "";
  }
  if (u.protocol !== "https:" || u.port || u.username || u.password || u.hash) return "";
  const host = u.hostname.toLowerCase();
  const ok = YOUTUBE_HOSTS.has(host) ? /^\/embed\/[A-Za-z0-9_-]{11}$/.test(u.pathname)
    : host === "player.vimeo.com" ? /^\/video\/[0-9]{1,15}$/.test(u.pathname)
    : host === "iframe.mediadelivery.net" ? /^\/(embed|play)\/[0-9]{1,10}\/[A-Za-z0-9-]{8,64}$/.test(u.pathname)
    : false;
  return ok ? `https://${host}${u.pathname}` : "";
}

/** The CSP frame-src list for the lesson page (next.config.ts uses the same hosts). */
export const VIDEO_FRAME_HOSTS = ["https://www.youtube.com", "https://youtube.com", "https://www.youtube-nocookie.com", "https://youtube-nocookie.com", "https://player.vimeo.com", "https://iframe.mediadelivery.net"];

/** What the player frames: a Stream lesson plays the embed address the API returns for the lesson's own library (never built here, and only once the
    video is ready); a legacy lesson keeps playing its allowlisted link. "" when there is nothing to play. */
export function playerSrc(l: Lesson): string {
  if (l.video.kind === "stream") return l.video.status === "ready" ? embedUrl(l.video.embed_url) : "";
  return embedUrl(l.video.kind === "legacy" && l.video.embed_url ? l.video.embed_url : l.video_url);
}

/** The funnel's play icon (pack-landing.ts, .pp-reel-icon), the same SVG; js/funnel-player.js fills it in when the button is empty. */
const FUNNEL_PLAY = html`<span class="pp-reel-icon"><svg viewBox="0 0 24 24" class="pp-reel-tri" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.2-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg></span>`;

/** A Bunny Stream address (the only host whose embed speaks player.js, so the only one the funnel player drives). */
export function isBunnyEmbed(src: string): boolean {
  try { return new URL(src).hostname === "iframe.mediadelivery.net"; } catch { return false; }
}

function player(l: Lesson): Markup {
  const src = playerSrc(l);
  if (!src) return html`<div class="tr-player tr-player-msg"><p>The video for this lesson is not available yet.</p></div>`;
  const watch = l.video.kind === "stream" ? html` data-watch="1"` : "";
  // ACADEMY-PLAYER-NO-SEEK: until the lesson is completed the member cannot seek forward (js/lesson-watch.js) and the speed menu is off (js/funnel-player.js).
  const lock = l.video.kind === "stream" && !l.completed ? html` data-fp-lock="1"` : "";
  const frame = (extra: Markup) => html`<iframe src="${src}" title="${l.title}" loading="lazy" allowfullscreen
    allow="fullscreen; picture-in-picture; encrypted-media" sandbox="allow-scripts allow-same-origin allow-presentation"
    referrerpolicy="strict-origin-when-cross-origin"></iframe>${extra}`;
  // A Bunny lesson plays like the funnel's reels (ACADEMY-FIX-1): js/funnel-player.js adds the iframe, muted autoplay, with the green play button on top that
  // restarts it from 0:00 with sound; under reduced motion only the button. The plain iframe stays for a browser without script.
  if (isBunnyEmbed(src)) {
    return html`<div class="tr-player" data-lesson-video="${l.id}"${watch} data-fp="1" data-fp-src="${src}" data-fp-title="${l.title}" data-fp-sandbox="1"${lock}>
  <button type="button" class="pp-reel-play" data-fp-play="1" aria-label="Play video with sound" hidden>${FUNNEL_PLAY}</button>
  <noscript>${frame(html``)}</noscript></div>`;
  }
  return html`<div class="tr-player" data-lesson-video="${l.id}"${watch}>${frame(html``)}</div>`;
}

/** /dashboard/training/lesson/<id>/: the player, the lesson list (sticky), previous/next module and Next Lesson. */
export function lessonContent(l: Lesson): Markup {
  const total = l.lessons.length;
  const done = l.lessons.filter((x) => x.completed).length;
  const percent = total ? Math.round((done / total) * 100) : 0;
    // TWCinc's Next Lesson: off, with "unlocks at 90% watched", until the lesson is complete; the watch script turns it into the link when the answer says completed.
  const nextHref = l.next_lesson ? lessonHref(l.next_lesson.id, l.course.id) : "";
  const nextLesson = l.next_lesson
    ? (!l.completed
      ? html`<span class="tr-btn tr-btn-off" id="tr-next-lesson" aria-disabled="true" data-next-url="${nextHref}" data-next-id="${l.next_lesson.id}">Next Lesson &rarr; <small>unlocks at 90% watched</small></span>`
      : l.next_lesson_locked
        ? html`<span class="tr-btn tr-btn-off" id="tr-next-lesson" aria-disabled="true">Next Lesson &rarr;</span>`
        : html`<a class="tr-btn tr-btn-go" id="tr-next-lesson" href="${nextHref}">Next Lesson &rarr;</a>`)
    : "";
  /* The lesson is the body of the Partnership frame's Academy card (PARTNER-UI-UPDATE-1-FIX-3 H8): no page wrapper of its own, a way back to the Academy list at the top of the card. */
  return html`<div class="tr-page tr-in-phq" data-tr="lesson">
  <a class="tr-crumb" href="${ACADEMY_PATH}" data-tr="back">&larr; Back to Academy</a>
  <div class="tr-lgrid">
    <div>
      ${player(l)}
      <section class="tr-lmeta">
        <h1>${l.title}</h1>
        <p class="tr-meta">${l.module.title}${l.duration ? html` &middot; ${l.duration}` : ""}</p>
        ${l.description ? html`<p class="tr-desc">${l.description}</p>` : ""}
        <div class="tr-lnav">
          ${l.previous_lesson ? html`<a class="tr-btn" href="${lessonHref(l.previous_lesson.id, l.course.id)}">&larr; Previous Lesson</a>` : ""}
          ${l.completed ? html`<span class="tr-done" data-tr="completed">${CHECK} Completed</span>` : ""}
          ${nextLesson}
        </div>
        <p class="tr-unlock"><span aria-hidden="true">&#128275;</span><span>Lessons unlock in order. Watch at least 90% of this lesson to unlock the next one &mdash; your progress saves automatically.</span></p>
      </section>
    </div>
    <aside class="tr-plist" aria-label="Lessons in this module">
      <div class="tr-plist-head"><div class="tr-eyebrow">${l.course.title}</div><h2>${l.module.title}</h2>${progressBar(percent, "Module progress")}<p class="tr-hero-meta" id="tr-plist-done" data-done="${done}" data-total="${total}">${done} of ${total} lessons complete</p></div>
      ${l.lessons.map((x) => lessonRowMarkup(x, l.course.id, l.id))}
      <div class="tr-plist-foot">
        ${l.previous_module ? html`<a href="${lessonHref(l.previous_module.first_lesson_id, l.course.id)}">&larr; Prev Module${l.previous_module.module_number > 0 ? html` ${l.previous_module.module_number}` : ""}</a>` : html`<span class="tr-dis">&larr; Prev Module</span>`}
        ${l.next_module ? html`<a href="${lessonHref(l.next_module.first_lesson_id, l.course.id)}">Next Module${l.next_module.module_number > 0 ? html` ${l.next_module.module_number}` : ""} &rarr;</a>` : html`<span class="tr-dis">Next Module &rarr;</span>`}
      </div>
    </aside>
  </div>
</div>`;
}

/** A locked lesson reached from a module link (?c=<course>): the page keeps the lesson page's look, with no player, and lists every lesson of
    that lesson's module, locked rows included, plus Prev/Next Module. null when the course holds no such lesson (the plain message is used). */
export function lockedModuleContent(c: CourseDetail, lessonId: string): Markup | null {
  const at = c.modules.findIndex((m) => m.lessons.some((l) => l.id === lessonId));
  if (at < 0) return null;
  const m = c.modules[at];
  const soon = m.lessons.find((l) => l.id === lessonId)?.coming_soon === true; // ACADEMY-STRUCTURE: no video yet, not a lock
  const first = (x: CourseDetail["modules"][number] | undefined): string => x?.lessons[0]?.id ?? "";
  const prev = c.modules[at - 1];
  const next = c.modules[at + 1];
  const number = (x: CourseDetail["modules"][number], i: number): number => x.module_number || i + 1;
  const done = m.lessons.filter((x) => x.completed).length;
  const total = m.lessons.length;
  const percent = total ? Math.round((done / total) * 100) : 0;
  return html`<div class="tr-page tr-in-phq" data-tr="${soon ? "lesson-coming-soon" : "lesson-locked"}" data-module="${m.id}">
  <a class="tr-crumb" href="${ACADEMY_PATH}" data-tr="back">&larr; Back to Academy</a>
  <div class="tr-lgrid">
    <div>
      <div class="tr-player tr-player-msg"><p>${LOCK} ${soon ? html`${COMING_SOON}: Module ${number(m, at)}: ${m.title}` : html`Module ${number(m, at)}: ${m.title} is locked.`}</p></div>
      <section class="tr-lmeta">
        <h1>Module ${number(m, at)}: ${m.title}</h1>
        <p class="tr-meta">${plural(total, "lesson")}</p>
        ${soon ? "" : html`<p class="tr-unlock"><span aria-hidden="true">&#128275;</span><span>${LOCKED_LINE} Lessons unlock in order: watch at least 90% of a lesson to unlock the next one.</span></p>`}
      </section>
    </div>
    <aside class="tr-plist" aria-label="Lessons in this module">
      <div class="tr-plist-head"><div class="tr-eyebrow">${c.title}</div><h2>${m.title}</h2>${progressBar(percent, "Module progress")}<p class="tr-hero-meta" id="tr-plist-done" data-done="${done}" data-total="${total}">${done} of ${total} lessons complete</p></div>
      ${m.lessons.map((x) => lessonRowMarkup(x, c.id))}
      <div class="tr-plist-foot">
        ${prev && first(prev) ? html`<a href="${lessonHref(first(prev), c.id)}">&larr; Prev Module ${number(prev, at - 1)}</a>` : html`<span class="tr-dis">&larr; Prev Module</span>`}
        ${next && first(next) ? html`<a href="${lessonHref(first(next), c.id)}">Next Module ${number(next, at + 1)} &rarr;</a>` : html`<span class="tr-dis">Next Module &rarr;</span>`}
      </div>
    </aside>
  </div>
</div>`;
}

/** A Coming soon lesson (409 coming_soon) when the course cannot be read: a plain message and the way back. */
export function comingSoonContent(): Markup {
  return html`<div class="tr-page tr-in-phq" data-tr="lesson-coming-soon"><h2 class="tr-h2">${COMING_SOON}</h2>
  <p>This lesson is coming soon.</p><p><a class="md-app-btn" href="${ACADEMY_PATH}">Back to Academy</a></p>
</div>`;
}

/** A locked lesson (409): a plain message and the way back. */
export function lockedContent(): Markup {
  return html`<div class="tr-page tr-in-phq" data-tr="lesson-locked"><h2 class="tr-h2">Lesson locked</h2>
  <p>${LOCKED_LINE}</p><p><a class="md-app-btn" href="${ACADEMY_PATH}">Back to Academy</a></p>
</div>`;
}
