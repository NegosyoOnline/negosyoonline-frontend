/* Command Center 2b (ClickUp z8uq9m92fv): the store owner's Training editor, ported from apps/dash training.js. The proxy allow-list (the dash's paths to the
   owner routes), the pure helpers, and the module drawn in a stand-in browser with Django faked behind the proxy. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { planOf } from "../src/lib/member-owner.ts";
import { CC_MODULES, COMMAND_CENTER_ITEMS, commandCenterContent, ccModuleAssets } from "../src/views/sante/command-center.ts";
import { makeDocument } from "./dom.mjs";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const P = (method: string, rest: string, body: unknown = {}) => planOf(method, rest.split("/"), {}, body);

test("planOf maps every dash Training call to its owner route, and nothing else under training/", () => {
  const cases: [string, string, string][] = [
    ["GET", "training/courses", "training/courses"], ["POST", "training/courses", "training/courses/add"], ["POST", "training/courses/reorder", "training/courses/reorder"],
    ["GET", "training/courses/c1", "training/courses/c1"], ["PATCH", "training/courses/c1", "training/courses/c1/update"], ["DELETE", "training/courses/c1", "training/courses/c1/delete"],
    ["POST", "training/courses/c1/image", "training/courses/c1/image"], ["DELETE", "training/courses/c1/image", "training/courses/c1/image/clear"], ["GET", "training/courses/c1/watch", "training/courses/c1/watch"],
    ["POST", "training/courses/c1/modules", "training/courses/c1/modules/add"], ["POST", "training/courses/c1/modules/reorder", "training/courses/c1/modules/reorder"],
    ["PATCH", "training/modules/m1", "training/modules/m1/update"], ["DELETE", "training/modules/m1", "training/modules/m1/delete"],
    ["POST", "training/modules/m1/lessons", "training/modules/m1/lessons/add"], ["POST", "training/modules/m1/lessons/reorder", "training/modules/m1/lessons/reorder"],
    ["PATCH", "training/lessons/l1", "training/lessons/l1/update"], ["DELETE", "training/lessons/l1", "training/lessons/l1/delete"],
    ["POST", "training/lessons/l1/image", "training/lessons/l1/image"], ["DELETE", "training/lessons/l1/image", "training/lessons/l1/image/clear"],
    ["POST", "training/lessons/l1/video/upload", "training/lessons/l1/video/upload"], ["GET", "training/lessons/l1/video", "training/lessons/l1/video"], ["DELETE", "training/lessons/l1/video", "training/lessons/l1/video/remove"],
    ["GET", "training/live", "training/live"], ["POST", "training/live", "training/live/add"], ["PATCH", "training/live/v1", "training/live/v1/update"], ["DELETE", "training/live/v1", "training/live/v1/delete"],
    ["POST", "training/live/v1/thumbnail", "training/live/v1/thumbnail"], ["DELETE", "training/live/v1/thumbnail", "training/live/v1/thumbnail/clear"],
  ];
  for (const [method, rest, want] of cases) assert.equal(P(method, rest)?.path, want, `${method} ${rest}`);
  assert.deepEqual(P("PATCH", "training/courses/c1", { title: "X", active: true })?.payload, { title: "X", active: true });
  for (const [method, rest] of [["PUT", "training/courses/c1"], ["GET", "training/courses/a b"], ["POST", "training/lessons/l1/update"], ["GET", "training/lessons/l1"], ["POST", "training/lessons/l1/complete"], ["GET", "training"], ["DELETE", "training/courses"], ["POST", "training/live/v1/delete"]] as const) {
    assert.equal(P(method, rest), null, `${method} ${rest}`);
  }
});

type N = { textContent: string; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; tagName: string; attrs: Record<string, string>; fire(t: string, e?: object): void };
const tick = () => new Promise<void>((r) => setImmediate(r));
async function open(answers: Record<string, { status: number; body: unknown }>, extraWindow: Record<string, unknown> = {}) {
  const doc = makeDocument() as unknown as { body: N & { appendChild(n: unknown): void }; createElement(t: string): N & { setAttribute(k: string, v: string): void; appendChild(n: unknown): void; addEventListener(t: string, f: unknown): void }; getElementById(id: string): N | null; querySelector: () => null; querySelectorAll: () => unknown[] };
  doc.querySelector = () => null; doc.querySelectorAll = () => [];
  const panel = doc.createElement("div"); panel.setAttribute("id", "phq-training-panel"); doc.body.appendChild(panel);
  const calls: string[] = [];
  const fetch = (url: string, init: { method: string; body?: string }) => {
    calls.push(`${init.method} ${url}${init.body ? " " + init.body : ""}`);
    const ans = answers[`${init.method} ${url.replace("/dashboard/store/api", "").replace(/\?.*/, "")}`] ?? { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    return Promise.resolve({ ok: ans.status < 300, status: ans.status, json: () => Promise.resolve(ans.body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, scrollTo() {}, ...extraWindow };
  const ctx = vm.createContext({ window, document: doc, fetch, console, Promise, Intl, URL, Date, Math, setTimeout, clearTimeout, setInterval, clearInterval, FormData: class {}, location: { replace() {}, search: "" } });
  for (const f of ["owner-dash.js", "store-training.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), ctx, { filename: f });
  const M = window.NOStoreTraining as { mount(p: unknown, c: unknown): void; unmount(): void; util: Record<string, (...a: unknown[]) => unknown> };
  M.mount(panel, { D: window.NOOwner });
  for (let i = 0; i < 10; i++) await tick();
  return { doc, panel, calls, M, text: () => panel.textContent, all: (f: (n: N) => boolean) => (panel as unknown as N).all(f) };
}
const COURSE = { id: "crs1", slug: "ways", title: "Ways to Earn", description: "Start here", image_url: null, order: 1, active: true, archived_at: null, module_count: 1, lesson_count: 2, shared: false };

test("mount draws the course list with a New course form, from the owner proxy, with the site part dropped", async () => {
  const t = await open({ "GET /training/courses/": { status: 200, body: { courses: [COURSE, { ...COURSE, id: "crs2", title: "Off Course", active: false }] } } });
  assert.deepEqual(t.calls, ["GET /dashboard/store/api/training/courses/"]);
  for (const s of ["Ways to Earn", "Off Course"]) assert.ok(t.text().includes(s), s);
  assert.ok(t.all((n) => n.classList.contains("te-root")).length === 1, "the te-* look, never the member tr-*");
  assert.equal(t.all((n) => /(^| )tr-/.test(n.attrs.class ?? "")).length, 0);
});

test("a course that is gone, or the Academy switched off, says so plainly", async () => {
  assert.match((await open({})).text(), /Academy is not available yet/);
});

test("clicking a course's Edit opens the course editor in place, reading it through the proxy", async () => {
  const t = await open({
    "GET /training/courses/": { status: 200, body: { courses: [COURSE] } },
    "GET /training/courses/crs1/": { status: 200, body: { ...COURSE, modules: [{ id: "m1", title: "Basics", order: 1, active: true, lessons: [{ id: "l1", title: "Lesson 1", duration: "5:00", description: "", video_url: "", video: { kind: "none", status: "none", embed_url: null, needs_video: true }, image_url: null, active: true, order: 1 }] }] } },
    "GET /training/courses/crs1/watch/": { status: 200, body: { course_id: "crs1", lessons: [{ id: "l1", title: "Lesson 1", members: [{ member_id: "m9", name: "Ana Member", percent: 40, completed: false }] }] } },
  });
  const edit = t.all((n) => n.tagName === "A" && n.attrs.href === "/training/course/?id=crs1")[0];
  assert.ok(edit, "an Edit link to the course");
  (t.panel as unknown as N).fire("click", { button: 0, target: edit }); // the stand-in has no bubbling: the click reaches the panel
  for (let i = 0; i < 10; i++) await tick();
  assert.ok(t.text().includes("1 module") && t.text().includes("Lesson 1"), t.text().slice(0, 300) + " :: " + t.calls.join(" | "));
  assert.ok(t.calls.includes("GET /dashboard/store/api/training/courses/crs1/"));
  // H69-FIX-1: Watch progress is not in Training (it moves to Partnership > Contacts): no card, no member names, no call to the watch route.
  assert.ok(!t.text().includes("Watch progress") && !t.text().includes("Ana Member"), "no Watch progress card");
  assert.ok(!t.calls.some((c) => c.includes("/watch")), t.calls.join(" | "));
  assert.equal(t.all((n) => n.attrs.id === "tc-watch").length, 0);
});

test("pure helpers: Philippine time, the course body, the live body, moving a row", async () => {
  const u = (await open({})).M.util;
  assert.equal(u.toIso("2026-11-20T09:30"), "2026-11-20T01:30:00.000Z");
  assert.equal(u.toIso("2026-13-20T09:30"), undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(u.buildCourse({ title: " Hi ", description: "", active: true }))), { body: { title: "Hi", description: "", active: true } });
  assert.ok((u.buildCourse({ title: "" }) as { errors: object }).errors);
  assert.deepEqual(u.moved(["a", "b", "c"], ["a", "b", "c"], "b", -1), ["b", "a", "c"]);
  assert.equal(u.moved(["a", "b"], ["a", "b"], "a", -1), null);
  assert.deepEqual(u.queryId("?id=crs1"), "crs1");
});

test("the Command Center's training item mounts this module: data-cc-mount, its panel, its scripts and sheet", () => {
  assert.deepEqual(CC_MODULES.training, { global: "NOStoreTraining", scripts: ["js/tus.js", "js/funnel-player.js", "js/store-training.js"], styles: ["css/pack-file.css", "css/pack-store-training.css"] });
  const h = commandCenterContent(false).value;
  assert.match(h, /id="phq-sec-training" class="phq-sec" data-phq-sec="training" data-cc-mount="NOStoreTraining"[^>]*>[^]*?<div id="phq-training-panel"><\/div>/);
  const a = ccModuleAssets();
  assert.ok(a.scripts.includes("js/store-training.js") && a.scripts.indexOf("js/tus.js") < a.scripts.indexOf("js/store-training.js") && a.styles.includes("css/pack-store-training.css"));
});

/* ACADEMY-FIX-1 (ClickUp z8uq9mvgjp): "Training" is "Academy" in the Command Center; the lesson has no picture of its own; the lesson video preview is the funnel's player. */
const READY_LESSON = { id: "l1", title: "Lesson 1", duration: "5:00", description: "", video_url: "", video: { kind: "stream", status: "ready", embed_url: "https://iframe.mediadelivery.net/embed/816560/0a1b2c3d-4e5f-6789-abcd-0123456789ab", needs_video: false }, image_url: "https://abc.public.blob.vercel-storage.com/training/old.png", active: true, order: 1 };
const COURSE_ANSWERS = {
  "GET /training/courses/": { status: 200, body: { courses: [COURSE] } },
  "GET /training/courses/crs1/": { status: 200, body: { ...COURSE, image_url: null, modules: [{ id: "m1", title: "Basics", order: 1, active: true, lessons: [READY_LESSON] }] } },
};
async function openLesson(extraWindow: Record<string, unknown> = {}) {
  const t = await open(COURSE_ANSWERS, extraWindow);
  const edit = t.all((n) => n.tagName === "A" && n.attrs.href === "/training/course/?id=crs1")[0];
  (t.panel as unknown as N).fire("click", { button: 0, target: edit });
  for (let i = 0; i < 10; i++) await tick();
  const editLesson = t.all((n) => n.tagName === "BUTTON" && n.attrs["aria-label"] === "Edit Lesson 1")[0];
  assert.ok(editLesson, "the lesson's Edit button");
  editLesson.fire("click");
  for (let i = 0; i < 4; i++) await tick();
  return t;
}

test("the Academy: every store-owner-visible Training label of the module reads Academy; the Live trainings tab stays", async () => {
  const src = readFileSync(path.join(PUBLIC, "js", "store-training.js"), "utf8");
  for (const old of ["We couldn’t load Training", "Training is not available yet", "on their Training page"]) assert.ok(!src.includes(old), old);
  assert.match(src, /We couldn’t load Academy/);
  assert.match(src, /Academy is not available yet/);
  assert.match(src, /nav\.setAttribute\("aria-label", "Academy"\)/);
  const t = await open({ "GET /training/courses/": { status: 200, body: { courses: [COURSE] } } });
  assert.ok(t.all((n) => n.tagName === "NAV" && n.attrs["aria-label"] === "Academy").length === 1);
  assert.ok(t.text().includes("Live trainings"), "the Live trainings tab text stays");
  assert.ok(!(await open({ "GET /training/courses/": { status: 503, body: {} } })).text().includes("Training"));
  const h = commandCenterContent(false).value;
  assert.match(h, /id="phq-sec-training"[^]*?>Academy</);
  const item = COMMAND_CENTER_ITEMS.find((i) => i.key === "training")!; // the internal key stays "training"
  assert.deepEqual([item.label, item.sub], ["Academy", "Your store's Academy"]);
});

test("the lesson editor has no Lesson picture: no field, no upload or remove step, no thumbnail in the row; the course cover picture stays", async () => {
  const t = await openLesson();
  assert.ok(t.text().includes("Edit lesson"), "the lesson form is open");
  assert.ok(!/lesson picture/i.test(t.text()), "no Lesson picture field");
  assert.equal(t.all((n) => /^te-lp/.test(n.attrs.id ?? "")).length, 0);
  const form = t.all((n) => n.classList.contains("te-lesson-title"))[0] as unknown as { parentNode: N };
  assert.deepEqual(form.parentNode.all((n) => n.tagName === "INPUT" && n.attrs.type === "file").map((n) => n.attrs.name), ["video"], "the only file input in the lesson form is the video");
  assert.equal(t.all((n) => n.tagName === "IMG").length, 0, "the old lesson thumbnail is not drawn in the lesson row either");
  // saving the lesson sends the lesson body only: no call to the lesson image route
  const save = t.all((n) => n.tagName === "BUTTON" && n.textContent === "Save lesson")[0];
  assert.ok(save);
  const before = t.calls.length;
  save.fire("click");
  for (let i = 0; i < 6; i++) await tick();
  assert.ok(!t.calls.slice(before).some((c) => /\/image/.test(c)), t.calls.join(" | "));
  // the course editor still has its cover picture field
  const course = await open(COURSE_ANSWERS);
  (course.panel as unknown as N).fire("click", { button: 0, target: course.all((n) => n.tagName === "A" && n.attrs.href === "/training/course/?id=crs1")[0] });
  for (let i = 0; i < 10; i++) await tick();
  course.all((n) => n.tagName === "BUTTON" && n.textContent === "Edit course")[0].fire("click"); // the cover picture is in the Edit course popup
  assert.ok(/cover picture/i.test(course.text()), "the Cover picture field stays");
  assert.ok(/te-cover-file/.test(course.all((n) => n.tagName === "INPUT").map((n) => n.attrs.id ?? "").join(" ")));
});

test("the lesson video preview is the funnel player: muted autoplay with the green button, the restart with sound is the player's; without the script the plain frame is drawn", async () => {
  const mounted: { src: string; title: string; hasButton: boolean; cls: string }[] = [], destroyed: number[] = [];
  const FP = { preview: (box: N & { getAttribute(k: string): string | null; querySelector(s: string): unknown }) => { mounted.push({ src: String(box.getAttribute("data-fp-src")), title: String(box.getAttribute("data-fp-title")), hasButton: !!box.all((n) => n.attrs["data-fp-play"] === "1").length, cls: String(box.attrs.class) }); return { destroy: () => destroyed.push(1) }; } };
  const t = await openLesson({ NOFunnelPlayer: FP });
  assert.equal(mounted.length, 1);
  assert.deepEqual([mounted[0].src, mounted[0].title, mounted[0].hasButton], [READY_LESSON.video.embed_url, "Lesson 1", true]);
  assert.match(mounted[0].cls, /te-fp/);
  assert.equal(t.all((n) => n.tagName === "IFRAME").length, 0, "no plain frame: the player script adds the frame");
  const plain = await openLesson();
  assert.equal(plain.all((n) => n.tagName === "IFRAME").length, 1, "no funnel script: the plain preview");
});

/* ACADEMY-LIKE-TWC-CATALOG (ClickUp z8uq9mwy3v, Coach Ed 2026-12-21): the course editor follows the TWCinc University catalog: a header with the course actions,
   collapsible module rows, numbered lesson rows. No access tier; only the course is archived; modules and lessons are hidden, shown or deleted. */
const LES = (id: string, title: string, extra: object = {}) => ({ ...READY_LESSON, id, title, ...extra });
const MODS = [
  { id: "m1", title: "Basics", order: 1, active: true, lessons: [LES("l1", "Lesson Alpha", { has_progress: true }), LES("l2", "Lesson Beta", { has_progress: false }), LES("l3", "Lesson Gamma", { active: false })] },
  { id: "m2", title: "Advanced", order: 2, active: false, lessons: [LES("l4", "Lesson Delta")] },
  { id: "m3", title: "Wrap up", order: 3, active: true, lessons: [] },
];
async function openEditor(extra: Record<string, { status: number; body: unknown }> = {}, mods: unknown[] = MODS, course: object = {}) {
  const t = await open({
    "GET /training/courses/": { status: 200, body: { courses: [COURSE] } },
    "GET /training/courses/crs1/": { status: 200, body: { ...COURSE, ...course, modules: JSON.parse(JSON.stringify(mods)) } }, // a copy: the page edits what it is given
    ...extra,
  });
  (t.panel as unknown as N).fire("click", { button: 0, target: t.all((n) => n.tagName === "A" && n.attrs.href === "/training/course/?id=crs1")[0] });
  for (let i = 0; i < 10; i++) await tick();
  const byLabel = (s: string) => t.all((n) => n.tagName === "BUTTON" && n.attrs["aria-label"] === s)[0];
  const btnNamed = (s: string) => t.all((n) => n.tagName === "BUTTON" && n.textContent === s);
  const flush = async () => { for (let i = 0; i < 8; i++) await tick(); };
  const mod = (id: string) => t.all((n) => n.attrs["data-module"] === id)[0];
  const les = (id: string) => t.all((n) => n.attrs["data-lesson"] === id)[0];
  const patches = () => t.calls.filter((c) => /^(PATCH|DELETE|POST) /.test(c));
  return { ...t, byLabel, btnNamed, flush, mod, les, patches };
}

test("the editor header: title, counts, Visible or Hidden, and Edit course, Hide, Archive and a delete button; no Basic or Pro pill", async () => {
  const t = await openEditor();
  const head = t.all((n) => n.classList.contains("te-ed-head"))[0];
  assert.equal(head.all((n) => n.tagName === "H2")[0].textContent, "Ways to Earn");
  assert.ok(head.textContent.includes("3 modules · 4 lessons"), head.textContent);
  assert.ok(head.textContent.includes("Visible"));
  assert.deepEqual(head.all((n) => n.tagName === "BUTTON").map((n) => n.textContent || n.attrs["aria-label"]), ["Edit course", "Hide", "Archive", "Delete course"]);
  assert.ok(!/\b(Basic|Pro)\b/.test(t.text()), "no access tier anywhere");
  assert.equal(t.all((n) => /tier/i.test(n.attrs.class ?? "")).length, 0);
  const off = await openEditor({}, MODS, { active: false });
  assert.ok(off.all((n) => n.classList.contains("te-ed-head"))[0].textContent.includes("Hidden"));
  assert.ok(off.btnNamed("Show").length === 1);
});

test("Archive is on the course only: Archive then Unarchive patch `archived`; modules and lessons have no archive button", async () => {
  const t = await openEditor({ "PATCH /training/courses/crs1/": { status: 200, body: { ...COURSE, active: false, archived_at: "2026-12-21T00:00:00Z" } } });
  const archive = () => t.all((n) => n.tagName === "BUTTON" && /archive/i.test(`${n.textContent} ${n.attrs["aria-label"] ?? ""}`));
  assert.equal(archive().length, 1, "one Archive button, in the course header");
  assert.equal(t.all((n) => n.classList.contains("te-cmod") || n.classList.contains("te-clesson")).flatMap((r) => (r as unknown as N).all((n) => /archive/i.test(n.attrs["aria-label"] ?? ""))).length, 0);
  t.btnNamed("Archive")[0].fire("click");
  await t.flush();
  assert.ok(t.calls.includes('PATCH /dashboard/store/api/training/courses/crs1/ {"archived":true}'), t.calls.join(" | "));
  assert.equal(t.btnNamed("Unarchive").length, 1, "archived: the button says Unarchive");
  assert.equal(t.btnNamed("Hide").length + t.btnNamed("Show").length, 0, "no Hide or Show on an archived course");
  assert.ok(t.text().includes("Archived"));
  t.btnNamed("Unarchive")[0].fire("click");
  await t.flush();
  assert.ok(t.calls.includes('PATCH /dashboard/store/api/training/courses/crs1/ {"archived":false}'), t.calls.join(" | "));
});

test("module rows: the first is open, the chevron toggles, Hidden pill, and add lesson, edit, hide or show and delete; no archive", async () => {
  const t = await openEditor();
  const toggles = t.all((n) => n.classList.contains("te-cmod-toggle"));
  assert.deepEqual(toggles.map((n) => n.attrs["aria-expanded"]), ["true", "false", "false"]);
  assert.ok(t.text().includes("Lesson Alpha") && !t.text().includes("Lesson Delta"), "only the open module's lessons are drawn");
  assert.ok(t.mod("m1").textContent.includes("3 lessons") && t.mod("m3").textContent.includes("0 lessons"));
  assert.ok(!t.mod("m1").all((n) => n.classList.contains("te-pill")).some((n) => n.textContent === "Hidden" && (n as unknown as { parentNode: N }).parentNode.classList.contains("te-cmod-head")), "an on module has no Hidden pill");
  assert.ok(t.mod("m2").all((n) => n.classList.contains("te-pill")).some((n) => n.textContent === "Hidden"), "an off module shows Hidden");
  for (const [id, title, hide] of [["m1", "Basics", "Hide"], ["m2", "Advanced", "Show"]]) {
    const labels = t.mod(id).all((n) => n.classList.contains("te-cmod-actions"))[0].all((n) => n.tagName === "BUTTON").map((n) => n.attrs["aria-label"]);
    assert.deepEqual(labels, [`Add lesson to ${title}`, `Edit ${title}`, `${hide} ${title}`, `Delete ${title}`]);
  }
  t.mod("m3").all((n) => n.classList.contains("te-cmod-toggle"))[0].fire("click");
  assert.equal(t.mod("m3").all((n) => n.classList.contains("te-cmod-toggle"))[0].attrs["aria-expanded"], "true");
  assert.ok(t.text().includes("No lessons in this module yet."));
  t.mod("m1").all((n) => n.classList.contains("te-cmod-toggle"))[0].fire("click");
  assert.ok(!t.text().includes("Lesson Alpha"), "collapsed");
});

test("lesson rows: a number, the title, Hidden, Has learner progress only when has_progress is true, and edit, hide or show and delete", async () => {
  const t = await openEditor();
  assert.deepEqual(t.all((n) => n.classList.contains("te-lnum")).map((n) => n.textContent), ["1", "2", "3"]);
  const pills = (id: string) => t.les(id).all((n) => n.classList.contains("te-pill")).map((n) => n.textContent);
  assert.deepEqual(pills("l1"), ["Has learner progress"]);
  assert.deepEqual(pills("l2"), [], "has_progress false: nothing");
  assert.deepEqual(pills("l3"), ["Hidden"]);
  const labels = t.les("l1").all((n) => n.classList.contains("te-clesson-actions"))[0].all((n) => n.tagName === "BUTTON").map((n) => n.attrs["aria-label"]);
  assert.deepEqual(labels, ["Edit Lesson Alpha", "Hide Lesson Alpha", "Delete Lesson Alpha"]);
  assert.equal(t.les("l3").all((n) => n.attrs["aria-label"] === "Show Lesson Gamma").length, 1);
  // the field absent (an older API answer): no pill and no failure
  const old = await openEditor({}, [{ id: "m1", title: "Basics", order: 1, active: true, lessons: [{ ...READY_LESSON }] }]);
  assert.ok(!old.text().includes("Has learner progress"));
});

test("hide and show: modules and lessons patch only `active`", async () => {
  const t = await openEditor({
    "PATCH /training/modules/m1/": { status: 200, body: { id: "m1", title: "Basics", active: false } },
    "PATCH /training/lessons/l1/": { status: 200, body: { ...LES("l1", "Lesson Alpha"), active: false } },
    "PATCH /training/courses/crs1/": { status: 200, body: { ...COURSE, active: false } },
  });
  t.byLabel("Hide Lesson Alpha").fire("click"); await t.flush();
  assert.ok(t.calls.includes('PATCH /dashboard/store/api/training/lessons/l1/ {"active":false}'), t.calls.join(" | "));
  assert.deepEqual(t.les("l1").all((n) => n.classList.contains("te-pill")).map((n) => n.textContent), ["Hidden", "Has learner progress"], "Hidden appears and the progress pill is kept");
  t.byLabel("Hide Basics").fire("click"); await t.flush();
  assert.ok(t.calls.includes('PATCH /dashboard/store/api/training/modules/m1/ {"active":false}'));
  t.btnNamed("Hide")[0].fire("click"); await t.flush();
  assert.ok(t.calls.includes('PATCH /dashboard/store/api/training/courses/crs1/ {"active":false}'));
  assert.ok(t.all((n) => n.classList.contains("te-ed-head"))[0].textContent.includes("Hidden"));
  assert.equal(t.btnNamed("Show").length, 1);
});

test("deleting asks first in a centred popup, then deletes: a lesson, a module, the course", async () => {
  const t = await openEditor({ "DELETE /training/lessons/l2/": { status: 204, body: {} }, "DELETE /training/modules/m3/": { status: 204, body: {} }, "DELETE /training/courses/crs1/": { status: 204, body: {} } });
  t.byLabel("Delete Lesson Beta").fire("click");
  assert.ok(!t.calls.some((c) => c.startsWith("DELETE")), "nothing is deleted by the first click");
  const dlg = () => t.all((n) => n.attrs.role === "dialog")[0];
  assert.ok(dlg() && dlg().attrs["aria-modal"] === "true" && dlg().textContent.includes("Lesson Beta"));
  t.btnNamed("Cancel")[0].fire("click");
  assert.equal(t.all((n) => n.attrs.role === "dialog").length, 0);
  t.byLabel("Delete Lesson Beta").fire("click"); t.btnNamed("Confirm delete")[0].fire("click"); await t.flush();
  assert.ok(t.calls.includes("DELETE /dashboard/store/api/training/lessons/l2/"));
  assert.ok(!t.text().includes("Lesson Beta") && t.text().includes("Lesson Alpha"));
  t.byLabel("Delete Wrap up").fire("click");
  assert.ok(dlg().textContent.includes("0 lessons"));
  t.btnNamed("Confirm delete")[0].fire("click"); await t.flush();
  assert.ok(t.calls.includes("DELETE /dashboard/store/api/training/modules/m3/"));
  assert.ok(!t.text().includes("Wrap up"));
  assert.ok(!(t.doc.body as unknown as N).classList.contains("te-lock"), "the page is unlocked again");
  t.byLabel("Delete course").fire("click"); t.btnNamed("Confirm delete")[0].fire("click"); await t.flush();
  assert.ok(t.calls.includes("DELETE /dashboard/store/api/training/courses/crs1/"));
});

test("reorder: dragging a module or a lesson, or the arrow keys on its handle, posts the whole new order to the existing endpoints", async () => {
  const t = await openEditor({
    "POST /training/courses/crs1/modules/reorder/": { status: 200, body: { modules: [MODS[1], MODS[0], MODS[2]] } },
    "POST /training/modules/m1/lessons/reorder/": { status: 200, body: { lessons: [MODS[0].lessons[1], MODS[0].lessons[0], MODS[0].lessons[2]] } },
  });
  assert.equal(t.mod("m1").attrs.draggable, "true");
  assert.equal(t.les("l1").attrs.draggable, "true");
  t.mod("m1").fire("dragstart"); t.mod("m2").fire("dragover"); t.mod("m2").fire("drop"); await t.flush();
  assert.ok(t.calls.includes('POST /dashboard/store/api/training/courses/crs1/modules/reorder/ {"ids":["m1","m2","m3"]}') === false, "a drop on the upper half puts it before: m1 before m2 changes nothing");
  t.mod("m1").fire("dragstart"); t.mod("m3").fire("dragover"); t.mod("m3").fire("drop"); await t.flush();
  assert.ok(t.calls.includes('POST /dashboard/store/api/training/courses/crs1/modules/reorder/ {"ids":["m2","m1","m3"]}'), t.calls.join(" | "));
  assert.deepEqual(t.all((n) => n.classList.contains("te-cmod-title")).map((n) => n.textContent), ["Advanced", "Basics", "Wrap up"]);
  // a lesson dragged onto a lesson of another module does nothing
  t.les("l1").fire("dragstart"); t.mod("m2").fire("dragover"); t.mod("m2").fire("drop"); t.les("l1").fire("dragend");
  t.byLabel("Reorder Lesson Alpha. Drag, or use the up and down arrow keys.").fire("keydown", { key: "ArrowDown" }); await t.flush();
  assert.ok(t.calls.includes('POST /dashboard/store/api/training/modules/m1/lessons/reorder/ {"ids":["l2","l1","l3"]}'), t.calls.join(" | "));
  assert.deepEqual(t.all((n) => n.classList.contains("te-clesson-title")).map((n) => n.textContent), ["Lesson Beta", "Lesson Alpha", "Lesson Gamma"]);
  const placed = t.M.util.placed as (ids: string[], d: string, t: string, after: boolean) => string[] | null;
  assert.deepEqual(JSON.parse(JSON.stringify([placed(["a", "b", "c"], "a", "c", true), placed(["a", "b", "c"], "c", "a", false), placed(["a", "b"], "a", "b", false)])), [["b", "c", "a"], ["c", "a", "b"], null]);
});

test("Add module opens a popup, the new module appears open; a backdrop click closes nothing, Cancel does; Edit module renames in a popup", async () => {
  const t = await openEditor({
    "POST /training/courses/crs1/modules/": { status: 201, body: { id: "m4", title: "Fresh", order: 4, active: true, lessons: [] } },
    "PATCH /training/modules/m3/": { status: 200, body: { id: "m3", title: "Wrapped", order: 3, active: true } },
  });
  assert.equal(t.btnNamed("Add module").length, 1);
  t.btnNamed("Add module")[0].fire("click");
  const dlg = t.all((n) => n.attrs.role === "dialog")[0];
  assert.ok(dlg && dlg.attrs["aria-modal"] === "true");
  assert.ok(!(t.doc as unknown as { activeElement?: N }).activeElement, "nothing is auto-focused");
  assert.ok((t.doc.body as unknown as N).classList.contains("te-lock"));
  const back = t.all((n) => n.classList.contains("te-modal-back"))[0];
  back.fire("click", { target: back });
  assert.ok(t.all((n) => n.attrs.role === "dialog")[0], "a backdrop click leaves it open");
  (dlg.all((n) => n.tagName === "INPUT")[0] as unknown as { value: string }).value = "Fresh";
  dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Add module")[0].fire("click"); await t.flush();
  assert.ok(t.calls.includes('POST /dashboard/store/api/training/courses/crs1/modules/ {"title":"Fresh"}'), t.calls.join(" | "));
  assert.equal(t.all((n) => n.attrs.role === "dialog").length, 0);
  assert.equal(t.mod("m4").all((n) => n.classList.contains("te-cmod-toggle"))[0].attrs["aria-expanded"], "true");
  t.byLabel("Edit Wrap up").fire("click");
  const ed = t.all((n) => n.attrs.role === "dialog")[0];
  assert.ok(ed.textContent.includes("Edit module"));
  const f = ed.all((n) => n.tagName === "INPUT")[0] as unknown as { value: string };
  assert.equal(f.value, "Wrap up"); f.value = "Wrapped";
  ed.all((n) => n.tagName === "BUTTON" && n.textContent === "Save module")[0].fire("click"); await t.flush();
  assert.ok(t.calls.includes('PATCH /dashboard/store/api/training/modules/m3/ {"title":"Wrapped"}'));
  assert.ok(t.text().includes("Wrapped"));
  t.btnNamed("Add module")[0].fire("click");
  t.btnNamed("Cancel")[0].fire("click");
  assert.equal(t.all((n) => n.attrs.role === "dialog").length, 0, "Cancel closes it");
});

test("Edit course opens a popup with the title, description, always open and the cover picture; saving never changes the on or off switch", async () => {
  const t = await openEditor({ "PATCH /training/courses/crs1/": { status: 200, body: { ...COURSE, title: "Ways" } } });
  t.btnNamed("Edit course")[0].fire("click");
  const dlg = t.all((n) => n.attrs.role === "dialog")[0];
  assert.ok(dlg.textContent.includes("Edit course") && /cover picture/i.test(dlg.textContent));
  assert.equal(dlg.all((n) => n.tagName === "INPUT" && n.attrs.type === "file").length, 1);
  assert.ok(!/show to members/i.test(dlg.textContent), "Hide and Show in the header own the switch");
  const title = dlg.all((n) => n.tagName === "INPUT" && n.attrs.name === "title")[0] as unknown as { value: string };
  title.value = "Ways";
  dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Save course")[0].fire("click"); await t.flush();
  assert.ok(t.calls.includes('PATCH /dashboard/store/api/training/courses/crs1/ {"title":"Ways","description":"Start here","always_open":false}'), t.calls.join(" | "));
  assert.equal(t.all((n) => n.attrs.role === "dialog").length, 0);
  assert.ok(t.all((n) => n.classList.contains("te-ed-head"))[0].textContent.includes("Ways"));
});

test("a lesson opens in a popup from its Edit button and from the module's add lesson button", async () => {
  const t = await openEditor();
  t.byLabel("Add lesson to Basics").fire("click");
  assert.ok(t.all((n) => n.attrs.role === "dialog")[0].textContent.includes("New lesson"));
  t.btnNamed("Cancel")[0].fire("click");
  t.byLabel("Edit Lesson Beta").fire("click");
  assert.ok(t.all((n) => n.attrs.role === "dialog")[0].textContent.includes("Edit lesson"));
  assert.equal(t.all((n) => n.attrs.id === "te-modal-h").length, 1, "one dialog heading");
});

test("no native select, no autofocus, no bottom-sheet CSS: every popup is centred both ways; no module tabs are left; focus shows for the keyboard only", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-training.js"), "utf8");
  assert.ok(!/createElement\("select"\)|D\.el\("select"|<select/.test(js), "no native select");
  assert.ok(!/autofocus\s*[:=]|"autofocus"|\.autofocus/i.test(js));
  assert.ok(!/te-mtab|role", "tab"/.test(js), "the module tabs are replaced by collapsible rows");
  assert.ok(!/archive[^\n]*(lessons|modules)\/|"Archive"[^\n]*(lesson|module)/i.test(js.slice(js.indexOf("function moduleRow"), js.indexOf("function saveModuleOrder"))), "no archive on a module or lesson row");
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-training.css"), "utf8");
  const rules = css.match(/[^{}]*\.te-modal[^{}]*\{[^}]*\}/g) ?? [];
  assert.ok(rules.length >= 2);
  const joined = rules.join("\n");
  assert.ok(!/align-items:\s*flex-end/.test(joined) && !/\bbottom\s*:/.test(joined) && !/\btop\s*:/.test(joined), "no top or bottom anchoring");
  assert.match(joined, /align-items:\s*center/); assert.match(joined, /justify-content:\s*center/);
  assert.match(joined, /max-height:\s*calc\(100dvh - 32px\)/); assert.match(joined, /overflow-y:\s*auto/);
  assert.match(css, /body\.te-lock\s*\{\s*overflow:\s*hidden/);
  assert.match(css, /\.te-ibtn:focus-visible[^{]*\{[^}]*border-color:\s*var\(--text-2\)/, "the light border, never blue or gold");
  assert.ok(!/\.te-(ibtn|grip|cmod-toggle):focus\s*\{[^}]*box-shadow/.test(css), "no ring after a click");
  assert.ok(!/(#[0-9a-f]{3,6}|blue|gold)[^;]*;[^}]*:focus-visible/i.test(css.match(/\.te-ibtn:focus-visible[^}]*\}/)?.[0] ?? ""));
});

test("ACADEMY-CATALOG-FIX-1: the colours of the editor are the reference's: lavender module rows, green Visible, amber Hidden and progress pills, navy icons that go red only on hover or keyboard focus", () => {
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-training.css"), "utf8");
  const tok = css.match(/\.te-root \.te-ed \{ (--te-tint[^}]*)\}/)?.[1] ?? "";
  for (const v of ["--te-tint: #E8EAF6", "--te-navy: #1A237E", "--te-good: #1E8E5A", "--te-good-soft: #E3F5EC", "--te-watch: #B5760A", "--te-watch-soft: #FBF0D9", "--te-bad: #C0392B"]) assert.ok(tok.includes(v), v);
  assert.match(css, /\.te-cmod-head \{[^}]*background: var\(--te-tint\)/, "the module row fill");
  assert.match(css, /\.te-cmod \{[^}]*border: 1px solid var\(--te-tint\)[^}]*border-radius: 12px/);
  assert.match(css, /\.te-clesson \{[^}]*border-top: 1px solid var\(--te-tint\)/);
  assert.match(css, /\.te-pill-ok \{[^}]*var\(--te-good-soft\)[^}]*var\(--te-good\)/);
  assert.match(css, /\.te-pill-warn \{[^}]*var\(--te-watch-soft\)[^}]*var\(--te-watch\)/);
  assert.match(css, /\.te-ibtn \{[^}]*color: var\(--te-navy\)/, "icons are navy at rest");
  assert.ok(!/\.te-ibtn-danger\s*(,[^{]*)?\{[^}]*color:/.test(css.replace(/\.te-ibtn-danger:(hover|focus-visible)[^{]*\{[^}]*\}/g, "")), "a delete button is not red at rest");
  assert.match(css, /\.te-ibtn-danger:hover, \.te-root \.te-ibtn-danger:focus-visible \{[^}]*color: var\(--te-bad\)/);
  assert.match(css, /\.te-ibtn-light \{[^}]*background: #fff[^}]*color: #1A237E/, "the header delete is white with a navy icon");
});
