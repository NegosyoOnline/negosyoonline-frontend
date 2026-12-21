/* The member Training pages and the one post (backend apps/training/api.py), after TWCinc's University views
   (app/university/views/course.py). Same rules as the Home and My Purchases (src/lib/dashboard-flow.ts): a dead session clears the
   cookie and goes to the store home; a rejected order goes to My Purchases; a 404 is the neutral page; a read that fails shows
   "try again". A locked lesson (409) is a plain message, never the lesson. */
import { appPromptFor } from "./app-prompt.ts";
import { htmlResponse } from "./html.ts";
import { memberCourse, memberCourses, memberLesson, memberLessonWatch, memberLive } from "./training-api.ts";
import { startGate, signedOut, tryAgain, type Dash } from "./dashboard-flow.ts";
import type { PackResult } from "./pack-api.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { redirect } from "./member.ts";
import { PARTNERSHIP_SCRIPT, PARTNERSHIP_STYLE, partnershipFrameData } from "./partnership-flow.ts";
import { academyLessonCard, partnershipFrame } from "../views/sante/partnership.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { ACADEMY_PATH, TRAINING_ID, courseContent, lessonHref, resumeLesson, lessonContent, comingSoonContent, lockedContent, lockedModuleContent, playerSrc, isBunnyEmbed, universityContent } from "../views/sante/training.ts";
import type { Markup } from "./html.ts";

/** The script that posts how far a member has watched a Stream lesson (it loads Player.js itself, like pack-visit.js). */
export const WATCH_SCRIPT = "js/lesson-watch.js";
/** The funnel's player (bunny(), muted autoplay, the green play button; shared with pack-landing.js): a Bunny lesson loads it before the watch script (ACADEMY-FIX-1). */
export const FUNNEL_SCRIPT = "js/funnel-player.js";

/** The Training index and the course module list no longer show (Coach Ed, PARTNER-HQ-FIX-1, 2026-12-01): they go to Academy and the lessons. Flip to true to bring both pages back. */
export const TRAINING_PAGES = { enabled: false };

const args = (d: Dash) => ({ host: d.call.host, token: d.call.member_token });

/** The page for a signed-in member, or the answer that ends the request. */
async function gate(d: Dash): Promise<{ name: string; member: Parameters<typeof partnershipFrameData>[1] } | { response: Response }> {
  const gate0 = startGate(d, { affiliateOk: true }); // an affiliate keeps Products and Academy (AFFILIATE-MENU) // the session and the lock reads start together (src/lib/dashboard-flow.ts)
  const s = await gate0.session;
  if ("response" in s) return s;
  const locked = await gate0.lock;
  return locked ? { response: locked } : { name: s.member.full_name, member: s.member };
}

function document(d: Dash, name: string, title: string, content: Markup, status = 200, scripts: string[] = []): Response {
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { title, member: name, current: "partnership", content, scripts }), status);
}

/** A lesson (or the locked message) inside the Partnership frame: the rank hero and the vertical menu stay, only the Academy card body is the lesson (PARTNER-UI-UPDATE-1-FIX-3 H8). */
async function lessonDocument(d: Dash, member: Parameters<typeof partnershipFrameData>[1], name: string, title: string, lesson: Markup, status = 200, scripts: string[] = []): Promise<Response> {
  const content = partnershipFrame(await partnershipFrameData(d, member), { page: "partnership-lesson", active: "academy", linked: true, body: academyLessonCard(lesson) });
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), { title, member: name, current: "partnership", content, scripts: [PARTNERSHIP_SCRIPT, ...scripts], styles: [PARTNERSHIP_STYLE] }), status);
}

/** What a failed read becomes: signed out, not found, or try again. */
function ended(d: Dash, r: Exclude<PackResult<unknown>, { state: "ok" }>): Response {
  if (r.state === "refused" && r.status === 401) return signedOut(d);
  if (r.state === "unavailable") return neutralNotFound();
  return tryAgain();
}

/** GET /dashboard/training/: the University home. */
export async function trainingPage(d: Dash): Promise<Response> {
  const g = await gate(d);
  if ("response" in g) return g.response;
  if (!TRAINING_PAGES.enabled) return redirect(ACADEMY_PATH);
  const [courses, live] = await Promise.all([memberCourses(args(d), d.calls), memberLive(args(d), d.calls)]);
  if (courses.state !== "ok") return ended(d, courses);
  if (live.state === "refused" && live.status === 401) return signedOut(d);
  return document(d, g.name, "Training", universityContent(live.state === "ok" ? live.live : null, courses.resume, courses.courses, d.now));
}

/** GET /dashboard/training/<course>/. */
export async function coursePage(d: Dash, id: string): Promise<Response> {
  if (!TRAINING_ID.test(id)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const r = await memberCourse({ ...args(d), id }, d.calls);
  if (!TRAINING_PAGES.enabled) {
    // Straight to the lesson: the course's next unfinished lesson, else its first; the Academy tab when there is none or the read failed.
    if (r.state === "refused" && r.status === 401) return signedOut(d);
    if (r.state !== "ok") return redirect(ACADEMY_PATH);
    const lesson = resumeLesson(r.course);
    return redirect(lesson ? lessonHref(lesson, r.course.id) : ACADEMY_PATH);
  }
  if (r.state !== "ok") return ended(d, r);
  return document(d, g.name, r.course.title, courseContent(r.course));
}

/** A locked lesson (409). Reached from Next Module (?c=<course>), it shows that module's lessons, locked, instead of a bare message. */
async function lockedLessonPage(d: Dash, g: { name: string; member: Parameters<typeof partnershipFrameData>[1] }, id: string, soon = false): Promise<Response> {
  /* ACADEMY-STRUCTURE: a 409 coming_soon (no video yet) is a normal Coming soon page (200), never an error page; same look as the locked one. */
  const status = soon ? 200 : 409;
  const heading = soon ? "Coming soon" : "Lesson locked";
  const courseId = new URL(d.call.request.url).searchParams.get("c") ?? "";
  if (TRAINING_ID.test(courseId)) {
    const r = await memberCourse({ ...args(d), id: courseId }, d.calls);
    const content = r.state === "ok" ? lockedModuleContent(r.course, id) : null;
    if (content) return lessonDocument(d, g.member, g.name, heading, content, status);
  }
  return lessonDocument(d, g.member, g.name, heading, soon ? comingSoonContent() : lockedContent(), status);
}

/** GET /dashboard/training/lesson/<id>/. */
export async function lessonPage(d: Dash, id: string): Promise<Response> {
  if (!TRAINING_ID.test(id)) return neutralNotFound();
  const g = await gate(d);
  if ("response" in g) return g.response;
  const r = await memberLesson({ ...args(d), id }, d.calls);
  if (r.state === "refused" && r.status === 409) return lockedLessonPage(d, g, id, r.code === "coming_soon");
  if (r.state !== "ok") return ended(d, r);
  const src = playerSrc(r.lesson);
  const watched = r.lesson.video.kind === "stream" && src !== "";
  const scripts = [...(isBunnyEmbed(src) ? [FUNNEL_SCRIPT] : []), ...(watched ? [WATCH_SCRIPT] : [])];
  return lessonDocument(d, g.member, g.name, r.lesson.title, lessonContent(r.lesson), 200, scripts);
}

const json = (body: Record<string, unknown>, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

/** POST /dashboard/training/lesson/<id>/watch/: the player script's `{percent}` (a whole number, 0 to 100) and, at the end of the video, `ended: true`,
    passed on to the API, which keeps the highest and completes the lesson itself at 90 or more (or on `ended`). The answer is JSON for the script:
    200 {percent, completed, next_unlocked, next_lesson_id}, 401 signed out, 409 locked, 429 slow down, 400 a bad body, 503 try again. */
export async function lessonWatchPost(d: Dash, id: string): Promise<Response> {
  if (!TRAINING_ID.test(id)) return neutralNotFound();
  if (!d.call.member_token) return json({ error: "signed_out" }, 401);
  let percent: unknown;
  let ended: unknown;
  try {
    const body: unknown = await d.call.request.json();
    const o = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    percent = o.percent;
    ended = o.ended;
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  if (typeof percent !== "number" || !Number.isInteger(percent) || percent < 0 || percent > 100) return json({ error: "bad_request" }, 400);
  if (ended !== undefined && typeof ended !== "boolean") return json({ error: "bad_request" }, 400);
  const r = await memberLessonWatch({ ...args(d), id, percent, ...(ended === true ? { ended: true } : {}) }, d.calls);
  if (r.state === "ok") return json({ percent: r.percent, completed: r.completed, next_unlocked: r.next_unlocked, next_lesson_id: r.next_lesson_id || null }, 200);
  if (r.state === "unavailable") return neutralNotFound();
  if (r.state === "refused") return json({ error: "refused" }, [401, 409, 429].includes(r.status) ? r.status : 400);
  return json({ error: "failed" }, 503);
}
