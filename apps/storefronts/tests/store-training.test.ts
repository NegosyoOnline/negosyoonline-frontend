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
  assert.ok(t.text().includes("Modules and lessons") && t.text().includes("Lesson 1"), t.text().slice(0, 300) + " :: " + t.calls.join(" | "));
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
  const editLesson = t.all((n) => n.tagName === "BUTTON" && n.textContent === "Edit")[0];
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

/* ACADEMY-EDITOR-TABS (ClickUp z8uq9mwc3p): the course editor draws one tab per module, one module open at a time; Add module sits in Course details. */
const LES = (id: string, title: string) => ({ ...READY_LESSON, id, title });
const MODS = [
  { id: "m1", title: "Basics", order: 1, active: true, lessons: [LES("l1", "Lesson Alpha")] },
  { id: "m2", title: "Advanced", order: 2, active: true, lessons: [LES("l2", "Lesson Beta")] },
  { id: "m3", title: "Wrap up", order: 3, active: true, lessons: [LES("l3", "Lesson Gamma")] },
];
async function openTabs(extra: Record<string, { status: number; body: unknown }> = {}, mods: unknown[] = MODS) {
  const t = await open({
    "GET /training/courses/": { status: 200, body: { courses: [COURSE] } },
    "GET /training/courses/crs1/": { status: 200, body: { ...COURSE, modules: mods } },
    ...extra,
  });
  (t.panel as unknown as N).fire("click", { button: 0, target: t.all((n) => n.tagName === "A" && n.attrs.href === "/training/course/?id=crs1")[0] });
  for (let i = 0; i < 10; i++) await tick();
  const tabs = () => t.all((n) => n.attrs.role === "tab");
  const btnNamed = (s: string) => t.all((n) => n.tagName === "BUTTON" && n.textContent === s);
  const flush = async () => { for (let i = 0; i < 8; i++) await tick(); };
  return { ...t, tabs, btnNamed, flush };
}

test("the module tabs: one role=tab button per module in order, in a role=tablist, only the open module drawn", async () => {
  const t = await openTabs();
  assert.deepEqual(t.tabs().map((n) => n.textContent), ["Basics", "Advanced", "Wrap up"]);
  assert.ok(t.tabs().every((n) => n.tagName === "BUTTON" && n.attrs.type === "button"));
  assert.equal(t.all((n) => n.attrs.role === "tablist").length, 1);
  assert.deepEqual(t.tabs().map((n) => n.attrs["aria-selected"]), ["true", "false", "false"]);
  assert.deepEqual(t.tabs().map((n) => n.attrs.tabindex), ["0", "-1", "-1"]);
  assert.equal(t.all((n) => n.classList.contains("te-module")).length, 1, "modules are not stacked");
  assert.ok(t.text().includes("Lesson Alpha") && !t.text().includes("Lesson Beta") && !t.text().includes("Lesson Gamma"));
});

test("clicking a tab shows only that module's lessons; the arrow keys move between the tabs", async () => {
  const t = await openTabs();
  t.tabs()[1].fire("click");
  assert.ok(t.text().includes("Lesson Beta") && !t.text().includes("Lesson Alpha"));
  assert.equal(t.tabs()[1].attrs["aria-selected"], "true");
  t.tabs()[1].fire("keydown", { key: "ArrowRight" });
  assert.ok(t.text().includes("Lesson Gamma") && !t.text().includes("Lesson Beta"));
  assert.equal((t.doc as unknown as { activeElement: N }).activeElement.attrs.id, "te-mtab-m3", "the focus follows the arrow key");
  t.tabs()[2].fire("keydown", { key: "ArrowRight" });
  assert.equal(t.tabs()[0].attrs["aria-selected"], "true", "wraps to the first");
  t.tabs()[0].fire("keydown", { key: "End" });
  assert.equal(t.tabs()[2].attrs["aria-selected"], "true");
});

test("Add module sits in Course details, opens a popup and then the new module's tab; no per-module button is left in the details card", async () => {
  const t = await openTabs({ "POST /training/courses/crs1/modules/": { status: 201, body: { id: "m4", title: "Fresh", order: 4, active: true, lessons: [] } } });
  const details = t.all((n) => n.tagName === "SECTION" && n.attrs["aria-labelledby"] === "te-h-course")[0];
  assert.equal(details.all((n) => n.tagName === "BUTTON" && /module|video/i.test(n.textContent)).length, 0, "Course details holds no module or per-lesson buttons");
  assert.equal(details.all((n) => n.classList.contains("te-vneed")).length, 0);
  const plus = t.all((n) => n.tagName === "BUTTON" && n.textContent === "Add module");
  assert.equal(plus.length, 1, "Add module sits in the Modules and lessons card header");
  assert.notEqual(plus[0].attrs.role, "tab", "not a tab");
  assert.ok((plus[0] as unknown as { closest(s: string): unknown }).closest(".te-head"), "in the card header, right of the title");
  assert.ok(!(plus[0] as unknown as { closest(s: string): unknown }).closest(".te-mtabrow"), "not in the tab row");
  assert.ok(plus[0].classList.contains("no-btn-primary"), "the same primary CTA as New course and Add media");
  assert.ok(plus[0].classList.contains("te-head-cta"), "the header button carries the right-align class");
  const cssT = readFileSync(path.join(PUBLIC, "css", "pack-store-training.css"), "utf8");
  assert.match(cssT, /\.te-head \.te-head-cta\s*\{[^}]*margin-left:\s*auto/, "stays at the right end at every width");
  assert.match(cssT, /\.te-head\.te-head-has-cta\s*\{\s*flex-wrap:\s*nowrap/, "title and button share one row, only on this card");
  assert.equal(t.all((n) => n.classList.contains("te-mtabrow"))[0].all((n) => n.tagName === "BUTTON" && n.attrs.role !== "tab" && !n.classList.contains("te-mscroll")).length, 0, "only the two scroll chevrons besides the tabs");
  assert.equal(t.all((n) => n.classList.contains("te-modal")).length, 0, "no popup until it is asked for");
  plus[0].fire("click");
  const dlg = t.all((n) => n.attrs.role === "dialog")[0];
  assert.ok(dlg && dlg.attrs["aria-modal"] === "true");
  assert.ok(!(t.doc as unknown as { activeElement?: N }).activeElement, "nothing is auto-focused");
  assert.ok((t.doc.body as unknown as N).classList.contains("te-lock"), "the page behind is locked");
  const field = dlg.all((n) => n.tagName === "INPUT")[0] as unknown as { value: string }; field.value = "Fresh";
  dlg.all((n) => n.tagName === "BUTTON" && n.textContent === "Add module")[0].fire("click");
  await t.flush();
  assert.deepEqual(t.tabs().map((n) => n.textContent), ["Basics", "Advanced", "Wrap up", "Fresh"]);
  assert.equal(t.tabs()[3].attrs["aria-selected"], "true", "the new module's tab is open");
  assert.equal(t.all((n) => n.attrs.role === "dialog").length, 0, "the popup closed");
  assert.ok(!(t.doc.body as unknown as N).classList.contains("te-lock"));
  assert.ok(t.text().includes("No lessons in this module yet."));
});

test("a tab label is cut at 18 characters plus an ellipsis; the full title is the hover text and the accessible name", async () => {
  const long = "Team Onboarding & Culture Basics";
  const mods = [
    { id: "m1", title: long, order: 1, active: true, lessons: [] },
    { id: "m2", title: "Exactly 18 chars!!", order: 2, active: true, lessons: [] },
    { id: "m3", title: "Short", order: 3, active: true, lessons: [] },
  ];
  const t = await openTabs({}, mods);
  assert.deepEqual(t.tabs().map((n) => n.textContent), ["Team Onboarding &\u2026", "Exactly 18 chars!!", "Short"]);
  assert.equal(t.tabs()[0].attrs.title, long);
  assert.equal(t.tabs()[0].attrs["aria-label"], long);
  assert.equal(t.tabs()[1].attrs.title, "Exactly 18 chars!!");
});

test("deleting a module opens the next tab, else the previous one, and with none left shows the empty state with Add module", async () => {
  const t = await openTabs({ "DELETE /training/modules/m2/": { status: 204, body: {} }, "DELETE /training/modules/m3/": { status: 204, body: {} }, "DELETE /training/modules/m1/": { status: 204, body: {} } });
  const del = async () => { t.btnNamed("Delete module")[0].fire("click"); t.btnNamed("Confirm delete")[0].fire("click"); await t.flush(); };
  t.tabs()[1].fire("click"); await del();
  assert.deepEqual(t.tabs().map((n) => n.textContent), ["Basics", "Wrap up"]);
  assert.equal(t.tabs()[1].attrs["aria-selected"], "true", "the next tab opened");
  assert.ok(t.text().includes("Lesson Gamma"));
  await del();
  assert.deepEqual(t.tabs().map((n) => n.textContent), ["Basics"]);
  assert.equal(t.tabs()[0].attrs["aria-selected"], "true", "no next one: the previous tab opened");
  await del();
  assert.equal(t.tabs().length, 0);
  assert.ok(t.text().includes("No modules yet."));
  assert.ok(t.all((n) => n.classList.contains("te-empty"))[0].all((n) => n.tagName === "BUTTON" && n.textContent === "Add module").length === 1);
});

test("the tab you are on stays open after a lesson is edited or deleted", async () => {
  const t = await openTabs({ "DELETE /training/lessons/l2/": { status: 204, body: {} } });
  t.tabs()[1].fire("click");
  t.btnNamed("Edit")[0].fire("click");
  assert.equal(t.tabs()[1].attrs["aria-selected"], "true");
  assert.ok(t.text().includes("Edit lesson"));
  t.btnNamed("Cancel")[0]?.fire("click");
  t.btnNamed("Delete")[0].fire("click"); t.btnNamed("Confirm delete")[0].fire("click");
  await t.flush();
  assert.equal(t.tabs()[1].attrs["aria-selected"], "true", "still on the Advanced tab");
  assert.ok(t.text().includes("No lessons in this module yet."));
});

test("no native select, no autofocus, no bottom-sheet CSS: the editor's popup is centred both ways", () => {
  const js = readFileSync(path.join(PUBLIC, "js", "store-training.js"), "utf8");
  assert.ok(!/createElement\("select"\)|D\.el\("select"|<select/.test(js), "no native select");
  assert.ok(!/autofocus\s*[:=]|"autofocus"|\.autofocus/i.test(js));
  assert.ok(!/\bvar t = byId\("te-lt"\); if \(t\) t\.focus\(\)/.test(js), "opening a lesson form moves no focus");
  const css = readFileSync(path.join(PUBLIC, "css", "pack-store-training.css"), "utf8");
  const rules = css.match(/[^{}]*\.te-modal[^{}]*\{[^}]*\}/g) ?? [];
  assert.ok(rules.length >= 2);
  const joined = rules.join("\n");
  assert.ok(!/align-items:\s*flex-end/.test(joined) && !/\bbottom\s*:/.test(joined) && !/\btop\s*:/.test(joined), "no top or bottom anchoring");
  assert.match(joined, /align-items:\s*center/); assert.match(joined, /justify-content:\s*center/);
  assert.match(joined, /max-height:\s*calc\(100dvh - 32px\)/); assert.match(joined, /overflow-y:\s*auto/);
  assert.match(css, /body\.te-lock\s*\{\s*overflow:\s*hidden/);
  assert.match(css, /\.te-mtabs\s*\{[^}]*overflow-x:\s*auto/, "the tab row scrolls sideways on a phone");
  assert.match(css, /\.te-mtabs\s*\{[^}]*overflow-y:\s*hidden/, "never a vertical scrollbar");
});

test("the Add module popup does not close on a backdrop click; Cancel closes it", async () => {
  const t = await openTabs();
  const plus = t.all((n) => n.tagName === "BUTTON" && n.textContent === "Add module")[0];
  plus.fire("click");
  const back = () => t.all((n) => n.classList.contains("te-modal-back"))[0];
  assert.ok(back());
  back().fire("click", { target: back() });
  assert.ok(back(), "a click on the backdrop leaves the popup open");
  assert.ok(!/addEventListener\("click", function \(e\) \{ if \(e && e\.target === back\)/.test(readFileSync(path.join(PUBLIC, "js", "store-training.js"), "utf8")));
  t.all((n) => n.tagName === "BUTTON" && n.textContent === "Cancel")[0].fire("click");
  assert.equal(t.all((n) => n.attrs.role === "dialog").length, 0, "Cancel closes it");
});

test("the tab row: scroll chevrons show only when there is more to scroll that way, and buttons are real, labelled buttons", async () => {
  const t = await openTabs();
  const list = t.all((n) => n.attrs.role === "tablist")[0] as unknown as N & Record<string, number | { hidden: boolean }>;
  const row = (list as unknown as { parentNode: N }).parentNode;
  const l = t.all((n) => n.attrs["aria-label"] === "Scroll tabs left")[0] as unknown as N & { hidden: boolean };
  const r = t.all((n) => n.attrs["aria-label"] === "Scroll tabs right")[0] as unknown as N & { hidden: boolean };
  assert.ok(l && r && l.tagName === "BUTTON" && l.attrs.type === "button" && r.attrs.type === "button");
  const setPos = (sl: number, cw: number, sw: number) => { Object.assign(list, { scrollLeft: sl, clientWidth: cw, scrollWidth: sw }); list.fire("scroll"); };
  setPos(0, 300, 300); assert.ok(l.hidden && r.hidden, "everything fits: no chevrons");
  setPos(0, 300, 900); assert.ok(l.hidden && !r.hidden, "at the start: only the right one");
  assert.ok(row.classList.contains("te-fade-r") && !row.classList.contains("te-fade-l"));
  setPos(300, 300, 900); assert.ok(!l.hidden && !r.hidden, "in the middle: both");
  setPos(600, 300, 900); assert.ok(!l.hidden && r.hidden, "at the end: the right one hides");
  assert.ok(row.classList.contains("te-fade-l") && !row.classList.contains("te-fade-r"));
  let moved = 0; (list as unknown as { scrollBy: (o: { left: number; behavior: string }) => void }).scrollBy = (o) => { moved = o.left; assert.equal(o.behavior, "smooth"); };
  l.fire("click"); assert.ok(moved < 0); r.fire("click"); assert.ok(moved > 0);
  const cssT = readFileSync(path.join(PUBLIC, "css", "pack-store-training.css"), "utf8");
  assert.match(cssT, /\.te-mtabs\s*\{[^}]*scrollbar-width:\s*none/); assert.match(cssT, /\.te-mtabs::-webkit-scrollbar\s*\{\s*display:\s*none/);
  assert.match(cssT, /\.te-mscroll\s*\{[^}]*width:\s*36px[^}]*height:\s*36px[^}]*border-radius:\s*50%/);
  assert.match(cssT, /max-width:\s*640px\)\s*\{\s*\.te-root \.te-mscroll\s*\{[^}]*width:\s*40px/, "a phone keeps a 40px hit area");
  assert.match(cssT, /\.te-mtab\.te-mtab-on[^{]*\{[^}]*border-bottom-color:\s*#499e3c/, "the open tab is underlined");
});

test("selecting a tab marks it open and scrolls it into view inside the row", async () => {
  const t = await openTabs();
  const doc = t.doc as unknown as { scrolled?: { id: string; o: { inline: string; block: string } }[] };
  t.tabs()[1].fire("click");
  assert.ok(t.tabs()[1].classList.contains("te-mtab-on") && !t.tabs()[0].classList.contains("te-mtab-on"));
  assert.deepEqual(JSON.parse(JSON.stringify(doc.scrolled?.at(-1))), { id: "te-mtab-m2", o: { block: "nearest", inline: "nearest" } });
  t.tabs()[1].fire("keydown", { key: "ArrowRight" });
  assert.deepEqual(JSON.parse(JSON.stringify(doc.scrolled?.at(-1))), { id: "te-mtab-m3", o: { block: "nearest", inline: "nearest" } });
});
