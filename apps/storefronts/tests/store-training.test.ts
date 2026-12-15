/* Command Center 2b (ClickUp z8uq9m92fv): the store owner's Training. The proxy allow-list, the pure helpers of
   store-training.js and the screen drawn in a stand-in browser with Django faked behind the proxy. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { planOf } from "../src/lib/member-owner.ts";
import { makeDocument } from "./dom.mjs";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");

/* ---- the proxy allow-list ---- */
test("planOf passes the five Training calls, to the owner routes, and nothing else under training/", () => {
  assert.deepEqual(planOf("GET", ["training", "courses"], {}, null)?.path, "training/courses");
  assert.deepEqual(planOf("GET", ["training", "courses", "crs_1"], {}, null)?.path, "training/courses/crs_1");
  assert.deepEqual(planOf("GET", ["training", "lessons", "les-1"], {}, null)?.path, "training/lessons/les-1");
  assert.deepEqual(planOf("GET", ["training", "live"], {}, null)?.path, "training/live");
  const watch = planOf("POST", ["training", "lessons", "les-1", "watch"], {}, { percent: 40, ended: true, site: "x", host: "evil" });
  assert.equal(watch?.path, "training/lessons/les-1/watch");
  assert.deepEqual(watch?.payload, { percent: 40, ended: true }, "only percent and ended are passed");
  assert.deepEqual(planOf("POST", ["training", "lessons", "les-1", "watch"], {}, { percent: "x" })?.payload, { percent: null });
  for (const [method, segs] of [["POST", ["training", "courses"]], ["DELETE", ["training", "courses", "a"]], ["GET", ["training", "lessons", "a", "watch"]], ["POST", ["training", "lessons", "a", "complete"]], ["GET", ["training", "courses", "a b"]], ["GET", ["training"]], ["POST", ["training", "live"]]] as const) {
    assert.equal(planOf(method, segs, {}, {}), null, `${method} ${segs.join("/")}`);
  }
});

/* ---- the script ---- */
type N = { textContent: string; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; tagName: string; attrs: Record<string, string> };
const tick = () => new Promise<void>((r) => setImmediate(r));
async function open(answers: Record<string, { status: number; body: unknown }>, hash = "") {
  const doc = makeDocument() as unknown as { body: N & { appendChild(n: unknown): void }; createElement(t: string): N & { setAttribute(k: string, v: string): void; appendChild(n: unknown): void }; getElementById(id: string): N | null; querySelector: () => null; querySelectorAll: () => unknown[]; head: { appendChild(n: unknown): void } };
  doc.querySelector = () => null; doc.querySelectorAll = () => [];
  doc.head = { appendChild() {} };
  const panel = doc.createElement("div"); panel.setAttribute("id", "phq-training-panel"); doc.body.appendChild(panel);
  const calls: string[] = [];
  const fetch = (url: string, init: { method: string; body?: string }) => {
    calls.push(`${init.method} ${url}${init.body ? " " + init.body : ""}`);
    const ans = answers[url.replace("/dashboard/store/api", "").replace(/\?.*/, "")] ?? { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    return Promise.resolve({ ok: ans.status < 300, status: ans.status, json: () => Promise.resolve(ans.body) });
  };
  const window: Record<string, unknown> = { location: { hash: "" }, addEventListener() {}, scrollTo() {} };
  const ctx = vm.createContext({ window, document: doc, fetch, console, Promise, Intl, URL, Date, Math, setTimeout, location: { replace() {} } });
  for (const f of ["owner-dash.js", "store-training.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), ctx, { filename: f });
  const D = window.NOOwner;
  const M = window.NOStoreTraining as { mount(p: unknown, c: unknown): void; unmount(): void };
  M.mount(panel, { D, hash });
  for (let i = 0; i < 10; i++) await tick();
  return { doc, calls, window, text: () => doc.getElementById("phq-training-panel")!.textContent };
}
const COURSE = { id: "crs1", slug: "ways", title: "Ways to Earn", description: "Start here", image_url: null, order: 1, coming_soon: false, module_count: 2, completed_lessons: 1, total_lessons: 4, percent: 25 };

test("the list draws the courses with progress, the resume card and the next live training", async () => {
  const t = await open({
    "/training/courses/": { status: 200, body: { courses: [COURSE, { ...COURSE, id: "crs2", title: "Soon Course", coming_soon: true }], resume: { course: { id: "crs1", title: "Ways to Earn" }, id: "les2", title: "Lesson 2" } } },
    "/training/live/": { status: 200, body: { live: { id: "lv1", title: "Friday Q and A", starts_at: "2026-12-18T11:00:00Z", duration_minutes: 90, description: "", join_url: "https://zoom.example/j/1", thumbnail_url: null } } },
  });
  const text = t.text();
  for (const s of ["Training", "Ways to Earn", "25%", "Soon Course", "Coming Soon", "Pick up where you left off", "Next: Lesson 2", "Next live training", "Friday Q and A", "1 hr 30 min"]) assert.ok(text.includes(s), s);
  assert.deepEqual(t.calls.sort(), ["GET /dashboard/store/api/training/courses/", "GET /dashboard/store/api/training/live/"].sort());
});

test("an unknown course is a plain message, and a lesson that is locked says so", async () => {
  assert.match((await open({}, "#/course/nope")).text(), /find that course/);
  assert.match((await open({ "/training/lessons/les3/": { status: 409, body: { error: { code: "lesson_locked", message: "Locked." } } } }, "#/lesson/les3")).text(), /Finish the lesson before/);
});

test("a course lists its modules and lessons, locked ones without a link", async () => {
  const t = await open({ "/training/courses/crs1/": { status: 200, body: { ...COURSE, next_lesson: { id: "les2", title: "Lesson 2" }, modules: [{ id: "m1", title: "Basics", order: 1, module_number: 1, completed_lessons: 1, total_lessons: 2, lessons: [
    { id: "les1", title: "Lesson 1", duration: "5:00", image_url: null, completed: true, locked: false }, { id: "les2", title: "Lesson 2", duration: "", image_url: null, completed: false, locked: false }] }, { id: "m2", title: "More", order: 2, module_number: 2, completed_lessons: 0, total_lessons: 1, lessons: [{ id: "les3", title: "Lesson 3", duration: "", image_url: null, completed: false, locked: true }] }] } } }, "#/course/crs1");
  const root = t.doc.getElementById("phq-training-panel")!;
  const rows = root.all((n) => n.classList.contains("tr-ls"));
  assert.deepEqual(rows.map((r) => [r.tagName, r.attrs.href ?? ""]), [["A", "#/lesson/les1"], ["A", "#/lesson/les2"], ["DIV", ""]]);
  assert.ok(root.textContent.includes("Continue: Lesson 2"));
});

test("pure helpers: the embed rule, the route, the resume lesson", async () => {
  const t = await open({});
  const u = (t.window.NOTraining as { util: Record<string, (...a: unknown[]) => unknown> }).util;
  assert.equal(u.embedUrl("https://iframe.mediadelivery.net/embed/123/abcdef12-3456"), "https://iframe.mediadelivery.net/embed/123/abcdef12-3456");
  assert.equal(u.embedUrl("https://iframe.mediadelivery.net/embed/123/abcdef12-3456?x=1"), "https://iframe.mediadelivery.net/embed/123/abcdef12-3456");
  assert.equal(u.embedUrl("http://www.youtube.com/embed/dQw4w9WgXcQ"), "");
  assert.equal(u.embedUrl("https://evil.example/embed/dQw4w9WgXcQ"), "");
  assert.equal(u.embedUrl("https://www.youtube.com:444/embed/dQw4w9WgXcQ"), "");
  assert.deepEqual(JSON.parse(JSON.stringify(u.route("#/lesson/abc_1"))), { view: "lesson", id: "abc_1" });
  assert.deepEqual(JSON.parse(JSON.stringify(u.route("#/lesson/a b"))), { view: "list" });
  assert.equal(u.minutesText(60), "1 hr");
});
