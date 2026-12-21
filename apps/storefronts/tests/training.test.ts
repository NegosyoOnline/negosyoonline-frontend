/* The member Training pages (ClickUp z8uq9mezdj): the University home, the course page, the lesson player (a lesson completes by watching, no "Mark complete"),
   and the Home slots. The Django answers are faked with the backend's shapes (apps/training/api.py). */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { homePage, type Dash } from "../src/lib/dashboard-flow.ts";
import { TRAINING_PAGES, WATCH_SCRIPT, coursePage, lessonPage, lessonWatchPost, trainingPage } from "../src/lib/training-flow.ts";
import { durationText, embedUrl, liveWhen, resumeCard, resumeLesson } from "../src/views/sante/training.ts";
import nextConfig from "../next.config.ts";
import { SITE } from "./site.ts";

const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const env = { apiBase: "http://api.test", secret, hostAliases: {} } as unknown as import("../src/lib/env.ts").StorefrontEnv;
const TOKEN = "M".repeat(43);
TRAINING_PAGES.enabled = true; // the tests below draw the old Training pages; the redirect tests turn it off for themselves

type Reply = { status: number; body: unknown };
function fake(replies: Record<string, Reply[]>) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const route = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    calls.push({ path: route, body: init.body === undefined ? {} : JSON.parse(String(init.body)) });
    const next = (replies[route] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${route}`);
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}
function dashOf(f: ReturnType<typeof fake>, token = TOKEN, request = new Request("http://www.santetest.com/dashboard/training/")): Dash {
  return {
    site: SITE, now: new Date("2026-11-14T00:00:00Z"), appUrl: "",
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const err = (status: number, code = "x"): Reply => ({ status, body: { error: { code, message: "x" } } });
const ME = ok({ member: { id: "m1", full_name: "Juan Dela Cruz", email: "j@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true } });
const FREE = ok({ pack: null, registration: null });
const LOCKED = ok({ pack: { order_number: "SP-1", payment_status: "rejected", payment_label: "Needs attention", method_label: "Bank transfer", price_centavos: 100, tone: "att", benefits_off: true, proofs: [],
  lock: { reason_label: "Amount does not match", other_text: "", resubmitted: false, accounts: [] } }, registration: null });
const BLOB = "https://abc123.public.blob.vercel-storage.com/training/a.png";

const COURSE = (over: Record<string, unknown> = {}) => ({ id: "crs_1", slug: "app", title: "How to use the <App>", description: "Start here.", image_url: BLOB, order: 1, coming_soon: false, always_open: false, completed_lessons: 1, total_lessons: 4, percent: 25, module_count: 2, ...over });
const SOON = COURSE({ id: "crs_2", slug: "earn", title: "Ways to Earn", description: "", image_url: null, coming_soon: true, completed_lessons: 0, total_lessons: 0, percent: 0, module_count: 0 });
const RESUME = { course: { id: "crs_1", title: "How to use the <App>" }, id: "lsn_2", title: "Place an order" };
const LIVE = { id: "liv_1", title: "Weekly <Q&A>", starts_at: "2026-11-20T11:00:00Z", duration_minutes: 90, description: "Bring questions.", join_url: "https://meet.example.test/room", thumbnail_url: BLOB };
const YT = "https://www.youtube.com/embed/dQw4w9WgXcQ";
const ROW = (id: string, over: Record<string, unknown> = {}) => ({ id, title: `Lesson ${id}`, duration: "5:00", image_url: null, completed: false, locked: false, ...over });
const DETAIL = COURSE({
  modules: [
    { id: "mdl_1", title: "Basics", order: 1, module_number: 1, completed_lessons: 1, total_lessons: 2, lessons: [ROW("lsn_1", { completed: true }), ROW("lsn_2")] },
    { id: "mdl_2", title: "Orders", order: 2, module_number: 2, completed_lessons: 0, total_lessons: 2, lessons: [ROW("lsn_3", { locked: true }), ROW("lsn_4", { locked: true })] },
  ],
  next_lesson: { id: "lsn_2", title: "Lesson lsn_2" },
});
const LESSON = (over: Record<string, unknown> = {}) => ({
  id: "lsn_2", title: "Place <an> order", duration: "6:30", description: "Watch how.", video_url: YT, image_url: null, completed: false,
  course: { id: "crs_1", title: "How to use the <App>" }, module: { id: "mdl_1", title: "Basics", module_number: 1 },
  lessons: [ROW("lsn_1", { completed: true }), ROW("lsn_2")], previous_lesson: { id: "lsn_1", title: "Lesson lsn_1" },
  next_lesson: { id: "lsn_3", title: "Lesson lsn_3" }, next_lesson_locked: true,
  previous_module: null, next_module: { id: "mdl_2", title: "Orders", first_lesson_id: "lsn_3", module_number: 2 }, ...over,
});
const text = async (r: Response) => r.text();
const mkBase = () => ({ "member/me": [ME], "member/pack": [FREE] });

/* ---- the University home ----------------------------------------------------------------------------------------- */

test("the home lists the courses with progress, the Coming Soon course without a link, the next live card and where to pick up", async () => {
  const f = fake({ ...mkBase(), "member/training/courses": [ok({ courses: [COURSE(), SOON], resume: RESUME })], "member/training/live": [ok({ live: LIVE })] });
  const r = await trainingPage(dashOf(f));
  assert.equal(r.status, 200);
  const body = await text(r);
  assert.match(body, /<h1>Training<\/h1>/);
  assert.match(body, /<h2 id="tr-all-h" class="tr-h2">All Courses<\/h2><span>2 courses<\/span>/);
  assert.match(body, /<a class="tr-card tr-cc" href="\/dashboard\/training\/crs_1\/" data-course="crs_1">/);
  assert.ok(body.includes(`src="${BLOB}"`));
  assert.match(body, /How to use the &lt;App&gt;/);
  assert.match(body, /aria-valuenow="25"/);
  assert.match(body, /<b>25%<\/b>/);
  assert.match(body, /1\/4 lessons/);
  assert.match(body, /<span class="tr-chip">4 lessons<\/span>/);
  assert.match(body, /<span data-modules>2 modules<\/span> &middot; 1\/4 lessons/);
  assert.match(body, /tr-btn-full">Continue<\/span>/);
  const soon = body.slice(body.indexOf('data-course="crs_2"') - 40, body.indexOf("</section>", body.indexOf('data-course="crs_2"')));
  assert.match(soon, /<div class="tr-card tr-cc tr-card-off"/);
  assert.match(soon, /Coming Soon/);
  assert.match(soon, /tr-thumb-title">Ways to Earn/);
  assert.doesNotMatch(soon, /href=|tr-btn/);
  // The resume card: the course's progress and a Continue button on the next lesson.
  assert.match(body, /Pick up where you left off/);
  assert.match(body, /<b>25% complete<\/b> &middot; 1 of 4 lessons/);
  assert.match(body, /<a class="tr-btn tr-btn-go" href="\/dashboard\/training\/lesson\/lsn_2\/\?c=crs_1">[\s\S]*Continue<\/a>/);
  assert.match(body, /Next live training/);
  assert.match(body, /<div class="tr-cal" aria-hidden="true"><b>20<\/b><span>Nov<\/span><\/div>/);
  assert.doesNotMatch(body, /Live now/);
  assert.match(body, /Weekly &lt;Q&amp;A&gt;/);
  assert.match(body, /Fri, Nov 20, 2026, 7:00 PM \(Philippine time\)/);
  assert.match(body, /1 hr 30 min/);
  assert.match(body, /<a class="tr-btn tr-btn-gold" href="https:\/\/meet\.example\.test\/room" rel="noopener noreferrer" target="_blank">Join<\/a>/);
  assert.deepEqual(f.calls.find((c) => c.path === "member/training/courses")!.body, { host: "demo.negosyotest.com", token: TOKEN });
});

test("with no live training the card is not there; with no join link there is no Join button; with no resume there is no resume card", async () => {
  const none = await text(await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [ok({ courses: [COURSE()], resume: null })], "member/training/live": [ok({ live: null })] }))));
  assert.doesNotMatch(none, /Next live training|Pick up where you left off|data-tr="live"/);
  const noJoin = await text(await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [ok({ courses: [], resume: null })], "member/training/live": [ok({ live: { ...LIVE, join_url: null } })] }))));
  assert.match(noJoin, /Next live training/);
  assert.doesNotMatch(noJoin, />Join</);
  assert.match(noJoin, /No courses yet/);
  const unsafe = await text(await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [ok({ courses: [], resume: null })], "member/training/live": [ok({ live: { ...LIVE, join_url: "javascript:alert(1)" } })] }))));
  assert.doesNotMatch(unsafe, /javascript:|>Join</);
});

test("a failed live read leaves the page up; a failed courses read says try again; a dead session goes to the store home; a rejected order to My Purchases", async () => {
  const noLive = await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [ok({ courses: [COURSE()], resume: null })], "member/training/live": [err(500)] })));
  assert.equal(noLive.status, 200);
  assert.equal((await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [err(500)], "member/training/live": [ok({ live: null })] })))).status, 503);
  assert.equal((await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [err(404)], "member/training/live": [ok({ live: null })] })))).status, 404);
  const dead = await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [err(401, "member_session_invalid")], "member/training/live": [ok({ live: null })] })));
  assert.equal(dead.headers.get("location"), "/");
  assert.equal((await trainingPage(dashOf(fake({ "member/me": [ME], "member/pack": [LOCKED] })))).headers.get("location"), "/dashboard/purchases/");
  assert.equal((await trainingPage(dashOf(fake({}), ""))).headers.get("location"), "/");
});

test("a live training that is on right now says Live now, with no date block; a finished course gets Review Course and the Completed chip", async () => {
  const f = fake({ ...mkBase(), "member/training/courses": [ok({ courses: [COURSE({ percent: 100, completed_lessons: 4 }), COURSE({ id: "crs_3", title: "Fresh", percent: 0, completed_lessons: 0, total_lessons: 1 })], resume: null })], "member/training/live": [ok({ live: { ...LIVE, starts_at: "2026-11-13T23:30:00Z" } })] });
  const body = await text(await trainingPage(dashOf(f))); // the fake clock reads 2026-11-14T00:00Z: 30 minutes into a 90 minute session
  assert.match(body, /<span class="tr-badge-live"><span class="tr-live-dot"><\/span>Live now<\/span>/);
  assert.match(body, /Streaming now/);
  assert.match(body, />Join the live</);
  assert.doesNotMatch(body, /tr-cal/);
  assert.match(body, /&#10003; Completed/);
  assert.match(body, /tr-btn-full">Review Course<\/span>/);
  assert.match(body, /<span class="tr-chip">1 lesson<\/span>/);
  assert.match(body, /tr-btn-full">Start Course<\/span>/);
});

/* ---- the course page --------------------------------------------------------------------------------------------- */

test("the course page shows each module with n/m, ticks the done lesson, and links only unlocked lessons", async () => {
  const body = await text(await coursePage(dashOf(fake({ ...mkBase(), "member/training/courses/crs_1": [ok(DETAIL)] })), "crs_1"));
  assert.match(body, /<h1>How to use the &lt;App&gt;<\/h1>/);
  assert.match(body, /Module 1: Basics<\/h2><span class="tr-mod-s">2 lessons<\/span><\/span>\s*<span class="tr-count">1 \/ 2<\/span>/);
  assert.match(body, /Module 2: Orders<\/h2><span class="tr-mod-s">2 lessons<\/span><\/span>\s*<span class="tr-count">0 \/ 2<\/span>/);
  // The accordion is a details element: the module with the next lesson is open, the other is not.
  assert.match(body, /<details class="tr-mod" data-module="mdl_1" open>/);
  assert.match(body, /<details class="tr-mod" data-module="mdl_2">/);
  assert.match(body, /<span class="tr-now">Up next<\/span>/);
  assert.match(body, /<a class="tr-ls tr-ls-done" href="\/dashboard\/training\/lesson\/lsn_1\/\?c=crs_1" data-lesson="lsn_1">/);
  assert.match(body, /<a class="tr-ls tr-ls-open" href="\/dashboard\/training\/lesson\/lsn_2\/\?c=crs_1"/);
  for (const id of ["lsn_3", "lsn_4"]) {
    assert.match(body, new RegExp(`<div class="tr-ls tr-ls-lock" data-lesson="${id}">`));
    assert.doesNotMatch(body, new RegExp(`href="[^"]*${id}`));
  }
  assert.match(body, /Continue: Lesson lsn_2/);
});

test("a bad course id never reaches Django; an unknown course is the neutral page", async () => {
  const f = fake(mkBase());
  assert.equal((await coursePage(dashOf(f), "../x")).status, 404);
  assert.equal(f.calls.length, 0);
  assert.equal((await coursePage(dashOf(fake({ ...mkBase(), "member/training/courses/crs_9": [err(404)] })), "crs_9")).status, 404);
});

/* ---- the lesson player ------------------------------------------------------------------------------------------- */

test("the lesson player frames only the allowlisted embed, sandboxed and fullscreen, with the lesson list, module links, a disabled Next Lesson and the unlock note, and no Mark complete", async () => {
  const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON())] })), "lsn_2"));
  assert.match(body, /<iframe src="https:\/\/www\.youtube\.com\/embed\/dQw4w9WgXcQ"/);
  assert.match(body, /sandbox="allow-scripts allow-same-origin allow-presentation"/);
  assert.match(body, /allowfullscreen/);
  assert.match(body, /<h1>Place &lt;an&gt; order<\/h1>/);
  assert.match(body, /6:30/);
  assert.match(body, /Watch how\./);
  assert.doesNotMatch(body, /Mark complete|Mark this lesson|\/complete\//);
  assert.match(body, /Lessons unlock in order\. Watch at least 90% of this lesson to unlock the next one &mdash; your progress saves automatically\./);
  assert.match(body, /aria-current="page"/);
  assert.match(body, /href="\/dashboard\/training\/lesson\/lsn_3\/\?c=crs_1">Next Module 2 &rarr;<\/a>/);
  assert.match(body, /<div class="tr-eyebrow">How to use the &lt;App&gt;<\/div><h2>Basics<\/h2>/);
  assert.match(body, /<span class="tr-dis">&larr; Prev Module<\/span>/);
  assert.match(body, /Previous Lesson/);
  assert.match(body, /1 of 2 lessons complete/);
  assert.doesNotMatch(body, /tr-ring|tr-lhero|tr-hero-done/);
  assert.match(body, /<span class="tr-now">Now<\/span>/);
  // Next Lesson is off until this lesson is complete.
  assert.match(body, /<span class="tr-btn tr-btn-off" id="tr-next-lesson" aria-disabled="true" data-next-url="\/dashboard\/training\/lesson\/lsn_3\/\?c=crs_1" data-next-id="lsn_3">Next Lesson &rarr; <small>unlocks at 90% watched<\/small><\/span>/);
  assert.doesNotMatch(body, /class="tr-btn tr-btn-go"/);
  assert.match(body, /<a class="tr-crumb" href="\/dashboard\/partnership\/#academy" data-tr="back">&larr; Back to Academy<\/a>/); // as TWCinc lesson.html returns to partnership:hub#academy
  assert.doesNotMatch(body, /href="\/dashboard\/training\/(crs_1\/)?"/);
  assert.match(body, /<a class="mbn-item is-active" href="\/dashboard\/partnership\/"/); // the bar stays on Partnership
});

test("a completed lesson shows Completed, and Next Lesson is a link", async () => {
  const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ completed: true, next_lesson_locked: false }))] })), "lsn_2"));
  assert.match(body, /data-tr="completed"/);
  assert.doesNotMatch(body, /Mark complete/);
  assert.match(body, /<a class="tr-btn tr-btn-go" id="tr-next-lesson" href="\/dashboard\/training\/lesson\/lsn_3\/\?c=crs_1">Next Lesson/);
});

test("a locked row in the lesson list carries its address for the live unlock, and the course page does not", async () => {
  const lessons = [ROW("lsn_1", { completed: true }), ROW("lsn_2"), ROW("lsn_3", { locked: true })];
  const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ lessons }))] })), "lsn_2"));
  assert.match(body, /<div class="tr-ls tr-ls-lock" data-lesson="lsn_3" data-unlock-href="\/dashboard\/training\/lesson\/lsn_3\/\?c=crs_1">/);
});

test("a video from another host is not framed", async () => {
  for (const bad of ["https://evil.test/embed/dQw4w9WgXcQ", "http://www.youtube.com/embed/dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://player.vimeo.com:8443/video/123"]) {
    const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ video_url: bad }))] })), "lsn_2"));
    assert.doesNotMatch(body, /<iframe/, bad);
    assert.match(body, /not available yet/);
  }
  assert.equal(embedUrl("https://player.vimeo.com/video/123456?h=abc"), "https://player.vimeo.com/video/123456");
  assert.equal(embedUrl("https://iframe.mediadelivery.net/embed/12345/0a1b2c3d-4e5f-6789"), "https://iframe.mediadelivery.net/embed/12345/0a1b2c3d-4e5f-6789");
  assert.equal(embedUrl("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
});

test("a locked lesson (409) shows a plain message with the way back, and no player", async () => {
  const f = fake({ ...mkBase(), "member/training/lessons/lsn_3": [err(409, "lesson_locked")] });
  const r = await lessonPage(dashOf(f), "lsn_3");
  assert.equal(r.status, 409);
  const body = await text(r);
  assert.match(body, /Finish the lesson before this one first\./);
  assert.match(body, /<a class="md-app-btn" href="\/dashboard\/partnership\/#academy">Back to Academy<\/a>/);
  assert.doesNotMatch(body, /<iframe/);
  const noHint = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_3": [err(409, "lesson_locked")] })), "lsn_3"));
  assert.match(noHint, /href="\/dashboard\/partnership\/#academy">Back to Academy/);
});

test("H69-FIX-1: Next Module on a locked module lists all of that module's lessons, locked, with no player and the same lesson-list look", async () => {
  const f = fake({ ...mkBase(), "member/training/lessons/lsn_3": [err(409, "lesson_locked")], "member/training/courses/crs_1": [ok(DETAIL)] });
  const r = await lessonPage(dashOf(f, TOKEN, new Request("http://www.santetest.com/dashboard/training/lesson/lsn_3/?c=crs_1")), "lsn_3");
  assert.equal(r.status, 409);
  const body = await text(r);
  assert.match(body, /data-tr="lesson-locked" data-module="mdl_2"/);
  assert.match(body, /<aside class="tr-plist"/);
  for (const id of ["lsn_3", "lsn_4"]) assert.match(body, new RegExp(`<div class="tr-ls tr-ls-lock" data-lesson="${id}"><span class="sr-only">Locked: </span>`));
  assert.doesNotMatch(body, /href="\/dashboard\/training\/lesson\/lsn_[34]\//, "a locked lesson is not a link");
  assert.doesNotMatch(body, /<iframe/);
  assert.match(body, /Module 2: Orders/);
  assert.match(body, /0 of 2 lessons complete/);
  assert.match(body, /<a href="\/dashboard\/training\/lesson\/lsn_1\/\?c=crs_1">&larr; Prev Module 1<\/a>/);
  assert.match(body, /<span class="tr-dis">Next Module &rarr;<\/span>/);
  assert.match(body, /Back to Academy/);
});

test("H69-FIX-1: from the lesson page, Next Module links to the next module's first lesson carrying the course, so the locked module list can show", async () => {
  const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON())] })), "lsn_2"));
  assert.match(body, /<a href="\/dashboard\/training\/lesson\/lsn_3\/\?c=crs_1">Next Module 2 &rarr;<\/a>/);
});

test("H69-FIX-1: a locked lesson with no course in the address, a bad course id, or a course that cannot be read keeps the plain message", async () => {
  for (const [url, extra] of [
    ["http://www.santetest.com/dashboard/training/lesson/lsn_3/", {}],
    ["http://www.santetest.com/dashboard/training/lesson/lsn_3/?c=a%20b", {}],
    ["http://www.santetest.com/dashboard/training/lesson/lsn_3/?c=crs_1", { "member/training/courses/crs_1": [err(500)] }],
    ["http://www.santetest.com/dashboard/training/lesson/lsn_3/?c=crs_9", { "member/training/courses/crs_9": [ok(COURSE({ id: "crs_9", modules: [] }))] }],
  ] as [string, Record<string, Reply[]>][]) {
    const r = await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_3": [err(409, "lesson_locked")], ...extra }), TOKEN, new Request(url)), "lsn_3");
    assert.equal(r.status, 409, url);
    const body = await text(r);
    assert.match(body, /Finish the lesson before this one first\./, url);
    assert.doesNotMatch(body, /<aside class="tr-plist"/, url);
  }
});

test("H8: a lesson opens inside the Partnership frame: rank hero and vertical menu stay, the Academy card body is the lesson, with a way back to the Academy list", async () => {
  const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON())] })), "lsn_2"));
  assert.match(body, /data-md-page="partnership-lesson"/);
  assert.match(body, /data-phq="rank"/);
  assert.match(body, /<a class="sec-tab active" href="\/dashboard\/partnership\/#academy" aria-current="page">/);
  assert.match(body, /<section class="phq-card phq-lesson" data-phq="academy-lesson">[^]*?<a class="tr-crumb" href="\/dashboard\/partnership\/#academy" data-tr="back">&larr; Back to Academy<\/a>[^]*?<iframe/);
  assert.match(body, /css\/pack-partnership\.css/);
  assert.doesNotMatch(body, /data-md-page="lesson"/);
});

/* ---- Stream lessons (R2) ------------------------------------------------------------------------------------------ */

const STREAM_EMBED = "https://iframe.mediadelivery.net/embed/816560/0a1b2c3d-4e5f-6789-abcd-0123456789ab";
const STREAM = (over: Record<string, unknown> = {}) => ({ kind: "stream", status: "ready", embed_url: STREAM_EMBED, needs_video: false, ...over });

test("a ready Stream lesson plays the embed the API returns for the lesson's own library, like the funnel, and loads the funnel player then the watch script", async () => {
  const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ video_url: null, video: STREAM() }))] })), "lsn_2"));
  assert.match(body, new RegExp(`<div class="tr-player" data-lesson-video="lsn_2" data-watch="1" data-fp="1" data-fp-src="${STREAM_EMBED.replace(/[.]/g, "\\.")}" data-fp-title="[^"]*" data-fp-sandbox="1" data-fp-lock="1">`));
  // the funnel's green button (hidden until the script shows it); the frame itself is added by js/funnel-player.js, with the plain iframe kept for no-script
  assert.match(body, /<button type="button" class="pp-reel-play" data-fp-play="1" aria-label="Play video with sound" hidden><span class="pp-reel-icon"><svg viewBox="0 0 24 24" class="pp-reel-tri"/);
  assert.ok(body.includes(`<noscript><iframe src="${STREAM_EMBED}"`));
  assert.doesNotMatch(body.replace(/<noscript>[^]*?<\/noscript>/, ""), /<iframe/);
  const funnel = body.search(/<script src="\/assets\/sante\/js\/funnel-player\.js\?v=[0-9a-f]{8}"><\/script>/), watch = body.search(/<script src="\/assets\/sante\/js\/lesson-watch\.js\?v=[0-9a-f]{8}"><\/script>/);
  assert.ok(funnel > 0 && watch > funnel, "the funnel player loads before the watch script");
  assert.doesNotMatch(body, /Mark complete/);
  // another store's library is simply another embed_url: the page never builds one
  const other = "https://iframe.mediadelivery.net/embed/999001/0a1b2c3d-4e5f-6789-abcd-0123456789ab";
  const b2 = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ video_url: null, video: STREAM({ embed_url: other }) }))] })), "lsn_2"));
  assert.ok(b2.includes(`data-fp-src="${other}"`) && b2.includes(`<noscript><iframe src="${other}"`));
});

test("a completed Stream lesson has no lock on the player, so the full controls with the timeline stay (ACADEMY-PLAYER-NO-SEEK)", async () => {
  const done = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ video_url: null, completed: true, video: STREAM() }))] })), "lsn_2"));
  assert.match(done, /data-fp-sandbox="1">/);
  assert.doesNotMatch(done, /data-fp-lock/);
  const open = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ video_url: null, completed: false, video: STREAM() }))] })), "lsn_2"));
  assert.match(open, /data-fp-lock="1"/);
  // round 2 (Coach Ed 2026-12-19): the crop and our own controls are added by js/funnel-player.js only for data-fp-lock; the markup itself stays the plain box,
  // so a completed lesson gets nothing of it and a not-completed one gets the lock attribute that switches it on
  assert.doesNotMatch(done, /fp-stage|fp-shield|fp-ctr/);
  assert.match(open.replace(/<noscript>[^]*?<\/noscript>/, ""), /data-fp-lock="1">\s*<button type="button" class="pp-reel-play"/);
});

test("a Stream lesson that is not ready, or whose embed is off the Stream host, shows no player and no watch script", async () => {
  for (const video of [STREAM({ status: "processing" }), STREAM({ status: "uploading" }), STREAM({ status: "failed" }), STREAM({ embed_url: "https://evil.test/embed/816560/0a1b2c3d-4e5f-6789-abcd-0123456789ab" }), STREAM({ embed_url: "" })]) {
    const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ video_url: null, video }))] })), "lsn_2"));
    assert.doesNotMatch(body, /<iframe|lesson-watch/);
    assert.match(body, /not available yet/);
  }
});

test("a legacy lesson keeps playing its link, with no watch script", async () => {
  for (const over of [{ video: { kind: "legacy", status: "", embed_url: YT, needs_video: false } }, {}]) {
    const body = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON(over))] })), "lsn_2"));
    assert.match(body, /<iframe src="https:\/\/www\.youtube\.com\/embed\/dQw4w9WgXcQ"/);
    assert.doesNotMatch(body, /lesson-watch|data-watch|data-fp|funnel-player/); // YouTube does not speak the funnel's player.js: no preview, no button
  }
});

const watchPost = (f: ReturnType<typeof fake>, percent: unknown, id = "lsn_2", token = TOKEN) =>
  lessonWatchPost(dashOf(f, token, new Request("http://www.santetest.com/dashboard/training/lesson/lsn_2/watch/", { method: "POST", body: typeof percent === "string" && percent.startsWith("raw:") ? percent.slice(4) : JSON.stringify({ percent }) })), id);

test("the watch post passes host, token and percent to the API and answers JSON; it never reads the session first", async () => {
  const f = fake({ "member/training/lessons/lsn_2/watch": [ok({ percent: 40 })] });
  const r = await watchPost(f, 40);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { percent: 40, completed: false, next_unlocked: false, next_lesson_id: null });
  assert.deepEqual(f.calls, [{ path: "member/training/lessons/lsn_2/watch", body: { host: "demo.negosyotest.com", token: TOKEN, percent: 40 } }]);
});

test("the watch post sends ended on and answers completed, next_unlocked and next_lesson_id as the API gave them", async () => {
  const f = fake({ "member/training/lessons/lsn_2/watch": [ok({ percent: 100, completed: true, next_unlocked: true, next_lesson_id: "lsn_3" })] });
  const r = await lessonWatchPost(dashOf(f, TOKEN, new Request("http://www.santetest.com/dashboard/training/lesson/lsn_2/watch/", { method: "POST", body: JSON.stringify({ percent: 100, ended: true }) })), "lsn_2");
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { percent: 100, completed: true, next_unlocked: true, next_lesson_id: "lsn_3" });
  assert.deepEqual(f.calls[0].body, { host: "demo.negosyotest.com", token: TOKEN, percent: 100, ended: true });
  // an id that is not an id is never passed to the page script, and a bad ended is refused before Django
  const odd = fake({ "member/training/lessons/lsn_2/watch": [ok({ percent: 95, completed: true, next_unlocked: true, next_lesson_id: "a/b" })] });
  assert.deepEqual(await (await watchPost(odd, 95)).json(), { percent: 95, completed: true, next_unlocked: false, next_lesson_id: null });
  const bad = fake({});
  const rb = await lessonWatchPost(dashOf(bad, TOKEN, new Request("http://www.santetest.com/x", { method: "POST", body: JSON.stringify({ percent: 100, ended: "yes" }) })), "lsn_2");
  assert.equal(rb.status, 400);
  assert.equal(bad.calls.length, 0);
});

test("the old complete address answers 404 to every method and sends nothing to the API", async () => {
  const route = await import("../src/app/dashboard/training/lesson/[id]/complete/route.ts");
  for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const) assert.equal((await route[m]()).status, 404, m);
});

test("the watch post refuses a bad percent, a bad body and a bad id before Django, and maps the API's refusals", async () => {
  const f = fake({});
  for (const bad of [-1, 101, 12.5, "50", null, "raw:not json", "raw:[]"]) assert.equal((await watchPost(f, bad)).status, 400, String(bad));
  assert.equal((await watchPost(f, 50, "a/b")).status, 404);
  assert.equal((await watchPost(f, 50, "lsn_2", "")).status, 401);
  assert.equal(f.calls.length, 0);
  assert.equal((await watchPost(fake({ "member/training/lessons/lsn_2/watch": [err(401)] }), 50)).status, 401);
  assert.equal((await watchPost(fake({ "member/training/lessons/lsn_2/watch": [err(409, "lesson_locked")] }), 50)).status, 409);
  assert.equal((await watchPost(fake({ "member/training/lessons/lsn_2/watch": [err(429)] }), 50)).status, 429);
  assert.equal((await watchPost(fake({ "member/training/lessons/lsn_2/watch": [err(404)] }), 50)).status, 404);
  assert.equal((await watchPost(fake({ "member/training/lessons/lsn_2/watch": [err(500)] }), 50)).status, 503);
});

const WATCH_JS = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "lesson-watch.js"), "utf8");

/** The watch box: the funnel player (js/funnel-player.js) fires "nofp:mount" and "nofp:sound" on it; `fire` plays those events to the script. */
function mkBox(lock = false) {
  const on: Record<string, (e: { detail: unknown }) => void> = {};
  const attrs: Record<string, string> = { "data-fp-lock": lock ? "1" : "" };
  return { unlocked: 0, _fp: undefined as { unlock(): void } | undefined, querySelector: () => ({}), getAttribute: (k: string) => (k === "data-fp-lock" ? attrs[k] || null : "lsn_2"), removeAttribute: (k: string) => { delete attrs[k]; }, lockOn: () => !!attrs["data-fp-lock"], addEventListener: (n: string, f: (e: { detail: unknown }) => void) => { on[n] = f; }, fire: (n: string, detail: unknown = {}) => on[n]?.({ detail }) };
}

/** Runs the watch script against a fake Player.js and a fake fetch (`ok` decides whether the server takes a post, `answer` is what it says). */
function runWatch(opts: { lock?: boolean; stream?: boolean; ok?: () => boolean; answer?: (percent: number) => Record<string, unknown>; doc?: Record<string, unknown> } = {}) {
  const posts: { url: string; percent: number; ended?: boolean }[] = [];
  const handlers: Record<string, (d?: unknown) => void> = {};
  const seeks: number[] = [];
  const player = { on: (n: string, f: (d?: unknown) => void) => { handlers[n] = f; }, setCurrentTime: (v: number) => { seeks.push(v); }, getDuration: (cb: (d: number) => void) => cb(200) };
  const box = mkBox(opts.lock);
  const doc = opts.doc ?? { querySelector: (sel: string) => (opts.stream === false || sel !== '[data-watch="1"]' ? null : box), getElementById: () => null, head: { appendChild: (s: { onload: () => void }) => s.onload() }, createElement: () => ({}) };
  const fetchStub = (url: string, init: { body: string }) => {
    const sent = JSON.parse(init.body);
    posts.push({ url, percent: sent.percent, ...(sent.ended ? { ended: true } : {}) });
    const good = opts.ok ? opts.ok() : true;
    return Promise.resolve({ ok: good, json: () => Promise.resolve(opts.answer ? opts.answer(sent.percent) : { percent: sent.percent, completed: false, next_unlocked: false, next_lesson_id: null }) });
  };
  let made = 0;
  new Function("document", "fetch", "playerjs", "setTimeout", WATCH_JS)(doc, fetchStub, { Player: function () { made += 1; return player; } }, () => 0);
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const watchBox = ((doc as { querySelector(s: string): unknown }).querySelector('[data-watch="1"]') ?? null) as ReturnType<typeof mkBox> | null;
  return {
    posts, settle, made: () => made, seeks, box: watchBox,
    ready: () => handlers.ready?.(),
    /** The member pressed the green button: it restarts from 0:00 with sound, and the player's first reading comes from the start. `stale` readings come first. */
    sound: (stale: number[] = [], reloaded = false) => { watchBox?.fire("nofp:sound", { reloaded }); for (const pct of stale) handlers.timeupdate?.({ seconds: pct * 2, duration: 200 }); handlers.timeupdate?.({ seconds: 0, duration: 200 }); },
    at: async (pct: number) => { handlers.timeupdate?.({ seconds: pct * 2, duration: 200 }); await settle(); },
    ended: async () => { handlers.ended?.(); await settle(); },
  };
}

test("the watch script posts the furthest percent at each 10% step and at the end, only ever upward", async () => {
  assert.equal(WATCH_SCRIPT, "js/lesson-watch.js");
  const w = runWatch();
  w.ready();
  w.sound();
  for (const p of [3, 9.9]) await w.at(p);
  assert.equal(w.posts.length, 0, "nothing below the first step");
  await w.at(10);
  await w.at(14);
  await w.at(31); // a jump forward posts the step it reached
  await w.at(20); // seeking back sends nothing
  await w.at(5);
  await w.at(31.5);
  await w.at(59.9);
  await w.at(95);
  await w.ended();
  assert.deepEqual(w.posts.map((p) => p.percent), [10, 30, 50, 90, 100]);
  assert.ok(w.posts.every((p) => p.url === "/dashboard/training/lesson/lsn_2/watch/"));
  assert.deepEqual(w.posts.map((p) => p.ended === true), [false, false, false, false, true], "only the end carries ended: true");
  await w.ended();
  assert.equal(w.posts.length, 5, "the end is sent once");
});

test("the first crossing of 90% is always posted, and the end is posted even when 100 was already sent; a completed answer does not stop the later steps", async () => {
  const w = runWatch();
  w.ready();
  w.sound();
  await w.at(89.9);
  assert.deepEqual(w.posts.map((p) => p.percent), [80]);
  await w.at(90);
  assert.deepEqual(w.posts.map((p) => p.percent), [80, 90]);
  await w.at(100);
  await w.ended();
  assert.deepEqual(w.posts.map((p) => [p.percent, p.ended === true]), [[80, false], [90, false], [100, false], [100, true]]);
  // a server that says completed at 90: later steps and the end are still posted, so the furthest percent stays true
  const done = runWatch({ answer: (p) => ({ percent: p, completed: p >= 90, next_unlocked: p >= 90, next_lesson_id: p >= 90 ? "lsn_3" : null }) });
  done.ready();
  done.sound();
  await done.at(95);
  await done.at(100);
  await done.ended();
  assert.deepEqual(done.posts.map((p) => [p.percent, p.ended === true]), [[90, false], [100, false], [100, true]]);
  const full = runWatch({ answer: (p) => ({ percent: p, completed: p >= 90, next_unlocked: p >= 90, next_lesson_id: p >= 90 ? "lsn_3" : null }) });
  full.ready();
  full.sound();
  for (const p of [10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100]) await full.at(p);
  await full.ended();
  await full.ended();
  assert.deepEqual(full.posts.map((p) => [p.percent, p.ended === true]), [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((n) => [n, false]).concat([[100, true]]));
  // a jump straight to the end posts one 100 with ended
  const jump = runWatch();
  jump.ready();
  jump.sound();
  await jump.ended();
  assert.deepEqual(jump.posts.map((p) => [p.percent, p.ended === true]), [[100, true]]);
});

/** ACADEMY-PLAYER-NO-SEEK: while the lesson is not completed a reading more than 2 s past the furthest second really played is a jump: not counted, and the player is put back. */
test("a locked lesson pulls a forward jump back to the furthest second played and never counts it; going back and normal play are fine", async () => {
  const w = runWatch({ lock: true });
  w.ready();
  w.sound();
  for (let p = 1; p <= 10; p += 1) await w.at(p); // 2 s of video per percent: real play, small steps
  assert.deepEqual(w.seeks, []);
  const before = w.posts.length;
  await w.at(95); // a drag to 95%
  assert.deepEqual(w.seeks, [20], "put back at the furthest second played (10% of 200 s)");
  assert.equal(w.posts.length, before, "the jump posted nothing");
  await w.at(40); // another jump
  assert.deepEqual(w.seeks, [20, 20]);
  await w.at(2); // back is fine
  assert.equal(w.seeks.length, 2);
  await w.at(11);
  assert.deepEqual(w.posts.map((p) => p.percent), [10]);
  // a jump to the end is not an ending
  await w.ended();
  assert.equal(w.posts.some((p) => p.ended), false);
});

test("a locked lesson ignores a muted-preview seek and starts clean from the restart; the unlocked one (completed earlier) follows every jump as before", async () => {
  const w = runWatch({ lock: true });
  w.ready();
  w.sound([30]); // a stale reading from the muted run
  await w.at(1);
  assert.deepEqual(w.seeks, [], "the stale reading came before the restart reading and is not a jump");
  const free = runWatch();
  free.ready();
  free.sound();
  await free.at(90);
  assert.deepEqual(free.seeks, []);
  assert.deepEqual(free.posts.map((p) => p.percent), [90]);
});

test("a real watch to the end still completes a locked lesson, and the lock is lifted live the moment completion is answered", async () => {
  const w = runWatch({ lock: true, answer: (p) => ({ percent: p, completed: p >= 90, next_unlocked: false, next_lesson_id: null }) });
  w.box!._fp = { unlock: () => { w.box!.unlocked += 1; } };
  w.ready();
  w.sound();
  for (let p = 1; p <= 100; p += 1) await w.at(p);
  assert.deepEqual(w.seeks, []);
  assert.equal(w.posts.some((p) => p.percent >= 90), true);
  assert.equal(w.box!.lockOn(), false, "the lock attribute is gone once completed");
  assert.equal(w.box!.unlocked, 1, "round 2: the funnel player is told to drop the crop, the shield and its own row (once), so Bunny's full bar shows");
  await w.at(20); // after completion the member may scrub anywhere
  await w.at(80);
  assert.deepEqual(w.seeks, []);
});

/** A small page for the live update: elements with the attributes, classes and children the script touches. `q` answers an element's own querySelector. */
class El {
  tagName: string; attrs: Record<string, string> = {}; classes = new Set<string>(); innerHTML = ""; textContent = ""; style: Record<string, string> & { setProperty?: (k: string, v: string) => void } = {};
  parentNode: El | null = null; kids: El[] = []; q: Record<string, El | null> = {};
  constructor(tag: string, init: { cls?: string; attrs?: Record<string, string>; html?: string; text?: string } = {}) {
    this.tagName = tag.toUpperCase();
    for (const c of (init.cls ?? "").split(" ").filter(Boolean)) this.classes.add(c);
    Object.assign(this.attrs, init.attrs ?? {}); this.innerHTML = init.html ?? ""; this.textContent = init.text ?? "";
    this.style.setProperty = (k, v) => { this.style[k] = v; };
  }
  get classList() { return { add: (c: string) => this.classes.add(c), remove: (c: string) => this.classes.delete(c), contains: (c: string) => this.classes.has(c) }; }
  get className() { return [...this.classes].join(" "); }
  set className(v: string) { this.classes = new Set(v.split(" ").filter(Boolean)); }
  set id(v: string) { this.attrs.id = v; }
  getAttribute(k: string) { return this.attrs[k] ?? null; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  querySelector(sel: string) { return this.q[sel] ?? null; }
  add(e: El) { e.parentNode = this; this.kids.push(e); return e; }
  appendChild(e: El) { return this.add(e); }
  insertBefore(e: El, ref: El) { e.parentNode = this; this.kids.splice(this.kids.indexOf(ref), 0, e); return e; }
  replaceChild(n: El, o: El) { n.parentNode = this; this.kids[this.kids.indexOf(o)] = n; return o; }
  removeChild(e: El) { this.kids = this.kids.filter((k) => k !== e); return e; }
}
function livePage() {
  const nav = new El("div");
  const nextBtn = nav.add(new El("span", { cls: "tr-btn tr-btn-off", attrs: { "data-next-url": "/dashboard/training/lesson/lsn_3/?c=crs_1", "data-next-id": "lsn_3" } }));
  const list = new El("aside");
  const cur = list.add(new El("a", { cls: "tr-ls tr-ls-open tr-ls-cur" }));
  const curIc = new El("span", { html: "PLAY" }); cur.q[".tr-ic"] = curIc;
  const lock = list.add(new El("div", { cls: "tr-ls tr-ls-lock", attrs: { "data-lesson": "lsn_3", "data-unlock-href": "/dashboard/training/lesson/lsn_3/?c=crs_1" }, html: '<span class="sr-only">Locked: </span><span class="tr-ic">LOCK</span>' }));
  lock.q[".tr-ic"] = new El("span"); lock.q[".sr-only"] = new El("span"); lock.q[".sr-only"]!.parentNode = new El("div");
  const plistDone = new El("p", { text: "1 of 2 lessons complete", attrs: { "data-done": "1", "data-total": "2" } });
  const barI = new El("i"); const track = new El("div");
  const box = mkBox();
  const known: Record<string, El> = {
    ".tr-plist .tr-ls-cur": cur, ".tr-lnav": nav, "#tr-next-lesson": nextBtn, "#tr-plist-done": plistDone,
    ".tr-plist-head .tr-bar i": barI, ".tr-plist-head .tr-bar": track, '.tr-plist .tr-ls-lock[data-lesson="lsn_3"]': lock,
  };
  nav.q['[data-tr="completed"]'] = null;
  const doc = {
    querySelector: (sel: string) => (sel === '[data-watch="1"]' ? box : known[sel] ?? null),
    getElementById: (id: string) => known["#" + id] ?? null,
    head: { appendChild: (s: { onload: () => void }) => s.onload() },
    createElement: (tag: string) => new El(tag),
  };
  return { doc, nav, nextBtn, cur, curIc, lock, list, plistDone, barI };
}

test("when the answer says completed the page updates live: Next Lesson turns on, the lesson is ticked, the next lesson opens, the counts go up", async () => {
  const p = livePage();
  const w = runWatch({ doc: p.doc, answer: (pc) => ({ percent: pc, completed: pc >= 90, next_unlocked: pc >= 90, next_lesson_id: "lsn_3" }) });
  w.ready();
  w.sound();
  await w.at(95);
  await w.at(100);
  await w.ended();
  assert.deepEqual(w.posts.map((x) => [x.percent, x.ended === true]), [[90, false], [100, false], [100, true]]);
  assert.ok(p.cur.classes.has("tr-ls-done") && !p.cur.classes.has("tr-ls-open"));
  assert.match(p.curIc.innerHTML, /<path d="M5 12\.5l4\.5 4\.5L19 7\.5"\/>/);
  const anchor = p.nav.kids.find((k) => k.tagName === "A")!;
  assert.equal(anchor.attrs.id, "tr-next-lesson");
  assert.equal(anchor.attrs.href, "/dashboard/training/lesson/lsn_3/?c=crs_1");
  assert.equal(anchor.className, "tr-btn tr-btn-go");
  assert.equal(anchor.innerHTML, "Next Lesson &rarr;");
  assert.ok(p.nav.kids.some((k) => k.attrs["data-tr"] === "completed" && /Completed$/.test(k.innerHTML)));
  assert.equal(p.plistDone.textContent, "2 of 2 lessons complete");
  assert.equal(p.barI.style.width, "100%");
  const opened = p.list.kids[1];
  assert.equal(opened.tagName, "A");
  assert.equal(opened.attrs.href, "/dashboard/training/lesson/lsn_3/?c=crs_1");
  assert.equal(opened.className, "tr-ls tr-ls-open");
});

test("a completed answer with no next lesson ticks the lesson and the counts but leaves Next Lesson alone", async () => {
  const p = livePage();
  const w = runWatch({ doc: p.doc, answer: (pc) => ({ percent: pc, completed: true, next_unlocked: false, next_lesson_id: null }) });
  w.ready();
  w.sound();
  await w.at(95);
  assert.ok(p.cur.classes.has("tr-ls-done"));
  assert.equal(p.nav.kids.find((k) => k.attrs["data-next-id"] === "lsn_3"), p.nextBtn);
  assert.equal(p.list.kids[1], p.lock);
});

test("ACADEMY-FIX-1: the muted preview posts no progress and completes nothing; progress counts only from the restart with sound, and a stale muted reading is not taken for it", async () => {
  // the lesson opens in the funnel player's muted autoplay: readings and the end of that muted run are not the member watching
  const muted = runWatch({ answer: (p) => ({ percent: p, completed: p >= 90, next_unlocked: p >= 90, next_lesson_id: "lsn_3" }) });
  muted.ready();
  for (const p of [10, 30, 60, 95, 100]) await muted.at(p);
  await muted.ended();
  assert.equal(muted.posts.length, 0, "a muted preview, even one that plays to the end, posts nothing");
  // the member presses the green button: the video restarts from 0:00 with sound ("nofp:sound"); readings left over from the muted run (before it landed at 0:00) are ignored
  muted.sound([60, 95]);
  await muted.settle();
  assert.equal(muted.posts.length, 0, "the restart itself posts nothing, and a stale 95% from the preview does not complete the lesson");
  await muted.at(5);
  assert.equal(muted.posts.length, 0);
  await muted.at(10);
  assert.deepEqual(muted.posts.map((p) => p.percent), [10]);
  await muted.at(95);
  await muted.ended();
  assert.deepEqual(muted.posts.map((p) => [p.percent, p.ended === true]), [[10, false], [90, false], [100, true]]);
  // a muted run that ends BEFORE the member presses anything (a short lesson) does not complete it either, even after the button
  const short = runWatch();
  short.ready();
  await short.ended();
  short.sound();
  await short.settle();
  assert.equal(short.posts.length, 0);
  await short.ended();
  assert.deepEqual(short.posts.map((p) => [p.percent, p.ended === true]), [[100, true]], "the end counts once the member has started it with sound");
});

test("ACADEMY-FIX-1: when the restart had to reload the frame (the funnel's fallback) the script links a new player to it, and still counts only from the sound start", async () => {
  const w = runWatch();
  w.ready();
  assert.equal(w.made(), 1);
  await w.at(40);
  assert.equal(w.posts.length, 0);
  w.sound([], true);
  assert.equal(w.made(), 2, "a new player.js link after the reload");
  await w.at(10);
  assert.deepEqual(w.posts.map((p) => p.percent), [10]);
});

test("a step the server did not take is tried again at the next step; a page with no watch box does nothing", async () => {
  let up = false;
  const w = runWatch({ ok: () => up });
  w.ready();
  w.sound();
  await w.at(10);
  up = true;
  await w.at(25);
  assert.deepEqual(w.posts.map((p) => p.percent), [10, 20]);
  const none = runWatch({ stream: false });
  assert.equal(none.posts.length, 0);
});

/* ---- the Home slots ---------------------------------------------------------------------------------------------- */

test("the customer-first Home draws no training cards; Training is linked from no menu or page the member sees (2026-12-01)", async () => {
  const f = fake({ ...mkBase(), "member/notices": [ok({ notices: [] })], "member/training/live": [ok({ live: LIVE })], "member/training/courses": [ok({ courses: [COURSE()], resume: RESUME })] });
  const page = await text(await homePage(dashOf(f)));
  assert.doesNotMatch(page, /data-slot=|tr-bcb|tr-resume|Start your training/);
  assert.doesNotMatch(page, /href="\/dashboard\/training\/"/);
});

/* ---- small helpers and the page policy --------------------------------------------------------------------------- */

test("durations and times read in plain words, in Philippine time", () => {
  assert.equal(durationText(45), "45 min");
  assert.equal(durationText(60), "1 hr");
  assert.equal(durationText(90), "1 hr 30 min");
  assert.equal(durationText(0), "");
  assert.equal(liveWhen("not a time"), "");
  assert.match(liveWhen("2026-11-20T23:30:00Z"), /Sat, Nov 21, 2026, 7:30 AM/);
});

test("only the lesson player may frame the video hosts; every other path, the training pages included, keeps the strict policy", async () => {
  type Rule = { source: string; headers: { key: string; value: string }[] };
  const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as { pathToRegexp: (s: string) => RegExp };
  const rules = (await nextConfig.headers!()) as Rule[];
  const policyFor = (path: string) => rules.filter((r) => r.headers.some((h) => h.key === "Content-Security-Policy")).filter((r) => pathToRegexp(r.source).test(path))
    .map((r) => r.headers.find((h) => h.key === "Content-Security-Policy")!.value);
  for (const path of ["/dashboard/training/lesson/lsn_2/", "/dashboard/training/lesson/lsn_2"]) {
    const hit = policyFor(path);
    assert.equal(hit.length, 1, path);
    assert.match(hit[0], /frame-src https:\/\/www\.youtube\.com https:\/\/youtube\.com https:\/\/www\.youtube-nocookie\.com https:\/\/youtube-nocookie\.com https:\/\/player\.vimeo\.com https:\/\/iframe\.mediadelivery\.net$/);
  }
  for (const path of ["/dashboard/training/", "/dashboard/training/crs_1/", "/dashboard/", "/dashboard/training/lesson/lsn_2/complete/x"]) {
    const hit = policyFor(path);
    assert.equal(hit.length, 1, path);
    if (!path.includes("/lesson/")) assert.doesNotMatch(hit[0], /youtube|vimeo/, path); // the member pages frame only iframe.mediadelivery.net (TWC Home Screen how-to video, ClickUp z8uq9mwzz3)
  }
});

test("module numbers come from the API's module_number, not the array position; one module is '1 module'", async () => {
  const mods = (DETAIL as unknown as { modules: Record<string, unknown>[] }).modules;
  const detail = { ...DETAIL, modules: [{ ...mods[0], module_number: 4 }, { ...mods[1], module_number: 5 }] };
  const course = await text(await coursePage(dashOf(fake({ ...mkBase(), "member/training/courses/crs_1": [ok(detail)] })), "crs_1"));
  const one = await text(await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [ok({ courses: [COURSE({ module_count: 1 })], resume: null })], "member/training/live": [ok({ live: null })] }))));
  assert.match(one, /<span data-modules>1 module<\/span>/);
  assert.match(course, /<span class="tr-mod-n">4<\/span>/);
  assert.match(course, /Module 4: Basics<\/h2>/);
  assert.match(course, /Module 5: Orders<\/h2>/);
  assert.doesNotMatch(course, /Module 1: Basics/);
  const lesson = await text(await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_2": [ok(LESSON({ module: { id: "mdl_1", title: "Basics", module_number: 4 }, previous_module: { id: "mdl_0", title: "Intro", first_lesson_id: "lsn_0", module_number: 3 }, next_module: { id: "mdl_2", title: "Orders", first_lesson_id: "lsn_3", module_number: 5 } }))] })), "lsn_2"));
  assert.match(lesson, /&larr; Prev Module 3<\/a>/);
  assert.match(lesson, /Next Module 5 &rarr;<\/a>/);
});

test("the resume card shows the course title on the gradient when the course has no cover, and the cover when it has one", () => {
  const bare = String(resumeCard(RESUME, [COURSE({ image_url: "" })]));
  assert.match(bare, /tr-resume-thumb[^"]*"><span class="tr-thumb-title">How to use the &lt;App&gt;<\/span>/);
  assert.doesNotMatch(bare, /<img/);
  const covered = String(resumeCard(RESUME, [COURSE()]));
  assert.match(covered, /<img src=/);
  assert.doesNotMatch(covered, /tr-thumb-title/);
});

/* ---- PARTNER-HQ-FIX-1: the Training index and the course page are gone; they go to the Academy and to a lesson --------------------- */

async function withPagesOff<T>(run: () => Promise<T>): Promise<T> {
  TRAINING_PAGES.enabled = false;
  try { return await run(); } finally { TRAINING_PAGES.enabled = true; }
}

test("the Training index redirects (303) to the Academy tab, after the session check, and shows no Training page", async () => {
  const r = await withPagesOff(() => trainingPage(dashOf(fake(mkBase()))));
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/dashboard/partnership/#academy");
  const out = await withPagesOff(() => trainingPage(dashOf(fake(mkBase()), "")));
  assert.equal(out.status, 303);
  assert.equal(out.headers.get("location"), "/"); // signed out: the store home, not the Academy
});

test("the course page redirects to that course's next unfinished lesson (carrying ?c=), else its first lesson, else the Academy tab", async () => {
  const to = async (reply: Reply) => { const r = await withPagesOff(() => coursePage(dashOf(fake({ ...mkBase(), "member/training/courses/crs_1": [reply] })), "crs_1")); return [r.status, r.headers.get("location")]; };
  assert.deepEqual(await to(ok(DETAIL)), [303, "/dashboard/training/lesson/lsn_2/?c=crs_1"]);
  const allDone = COURSE({ modules: [{ id: "m", title: "M", order: 1, module_number: 1, completed_lessons: 2, total_lessons: 2, lessons: [ROW("lsn_1", { completed: true }), ROW("lsn_2", { completed: true })] }], next_lesson: null });
  assert.deepEqual(await to(ok(allDone)), [303, "/dashboard/training/lesson/lsn_1/?c=crs_1"]);
  assert.deepEqual(await to(ok(COURSE({ modules: [], next_lesson: null }))), [303, "/dashboard/partnership/#academy"]);
  assert.deepEqual(await to(err(500)), [303, "/dashboard/partnership/#academy"]);
  const gone = await withPagesOff(() => coursePage(dashOf(fake(mkBase())), "bad id!"));
  assert.equal(gone.status, 404); // a bad id never reaches Django
});

test("the redirects are reversible: with the flag on, both pages draw again", async () => {
  const r = await trainingPage(dashOf(fake({ ...mkBase(), "member/training/courses": [ok({ courses: [COURSE()], resume: null })], "member/training/live": [ok({ live: null })] })));
  assert.equal(r.status, 200);
});

test("no menu, page or script of the member dashboard links to the removed Training pages (lesson player excepted)", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const src = (f: string) => readFileSync(path.join(root, f), "utf8");
  for (const f of ["src/views/sante/partnership.ts", "src/views/sante/member-home.ts", "public/assets/sante/js/pack-partnership.js"]) {
    assert.doesNotMatch(src(f).replace(/EARN_ENTRY_PATH/g, ""), /href="\/dashboard\/training\/"|\$\{TRAINING_PATH\}/, f);
  }
});

/* ---- ACADEMY-STRUCTURE (16 Dec 2026): Coming soon lessons and modules ------------------------------------------------ */

const SOON_DETAIL = COURSE({
  completed_lessons: 0, total_lessons: 1, percent: 0, module_count: 2,
  modules: [
    { id: "mdl_1", title: "Welcome to TWC", order: 1, module_number: 1, coming_soon: true, completed_lessons: 0, total_lessons: 0, lessons: [ROW("lsn_1", { coming_soon: true, duration: "" })] },
    { id: "mdl_2", title: "Page Setup", order: 2, module_number: 2, coming_soon: false, completed_lessons: 0, total_lessons: 1, lessons: [ROW("lsn_2"), ROW("lsn_3", { coming_soon: true, duration: "" })] },
  ],
  next_lesson: { id: "lsn_2", title: "Lesson lsn_2" },
});

test("the course page shows a Coming soon module and lesson rows without a link, and uses the API totals", async () => {
  const body = await text(await coursePage(dashOf(fake({ ...mkBase(), "member/training/courses/crs_1": [ok(SOON_DETAIL)] })), "crs_1"));
  assert.match(body, /data-tr="module-coming-soon">Coming Soon<\/span>/);
  assert.match(body, /0 of 1 lesson/);
  for (const id of ["lsn_1", "lsn_3"]) {
    assert.match(body, new RegExp(`<div class="tr-ls tr-ls-lock" data-lesson="${id}" data-coming-soon="1"><span class="sr-only">Coming soon: </span>`));
    assert.doesNotMatch(body, new RegExp(`href="/dashboard/training/lesson/${id}/`));
  }
  assert.match(body, /href="\/dashboard\/training\/lesson\/lsn_2\/\?c=crs_1"/);
  assert.equal(resumeLesson(SOON_DETAIL as never), "lsn_2");
  assert.equal(resumeLesson({ ...SOON_DETAIL, next_lesson: null, modules: [(SOON_DETAIL as unknown as { modules: unknown[] }).modules[0]] } as never), "");
});

test("a lesson answering 409 coming_soon shows the Coming soon page (200, not an error page), with the module list when the course is in the address", async () => {
  const url = "http://www.santetest.com/dashboard/training/lesson/lsn_3/?c=crs_1";
  const r = await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_3": [err(409, "coming_soon")], "member/training/courses/crs_1": [ok(SOON_DETAIL)] }), TOKEN, new Request(url)), "lsn_3");
  assert.equal(r.status, 200);
  const body = await text(r);
  assert.match(body, /data-tr="lesson-coming-soon" data-module="mdl_2"/);
  assert.match(body, /Coming Soon: Module 2: Page Setup/);
  assert.doesNotMatch(body, /<iframe|Lesson locked|Finish the lesson/);
  const plain = await lessonPage(dashOf(fake({ ...mkBase(), "member/training/lessons/lsn_3": [err(409, "coming_soon")] })), "lsn_3");
  assert.equal(plain.status, 200);
  const plainBody = await text(plain);
  assert.match(plainBody, /data-tr="lesson-coming-soon"/);
  assert.match(plainBody, /Back to Academy/);
});
