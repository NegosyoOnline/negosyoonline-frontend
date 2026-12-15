/* Command Center 2b (ClickUp z8uq9m92fv): the store owner's Training editor, ported from apps/dash training.js. The proxy allow-list (the dash's paths to the
   owner routes), the pure helpers, and the module drawn in a stand-in browser with Django faked behind the proxy. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { planOf } from "../src/lib/member-owner.ts";
import { CC_MODULES, commandCenterContent, ccModuleAssets } from "../src/views/sante/command-center.ts";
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
async function open(answers: Record<string, { status: number; body: unknown }>) {
  const doc = makeDocument() as unknown as { body: N & { appendChild(n: unknown): void }; createElement(t: string): N & { setAttribute(k: string, v: string): void; appendChild(n: unknown): void; addEventListener(t: string, f: unknown): void }; getElementById(id: string): N | null; querySelector: () => null; querySelectorAll: () => unknown[] };
  doc.querySelector = () => null; doc.querySelectorAll = () => [];
  const panel = doc.createElement("div"); panel.setAttribute("id", "phq-training-panel"); doc.body.appendChild(panel);
  const calls: string[] = [];
  const fetch = (url: string, init: { method: string; body?: string }) => {
    calls.push(`${init.method} ${url}${init.body ? " " + init.body : ""}`);
    const ans = answers[`${init.method} ${url.replace("/dashboard/store/api", "").replace(/\?.*/, "")}`] ?? { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    return Promise.resolve({ ok: ans.status < 300, status: ans.status, json: () => Promise.resolve(ans.body) });
  };
  const window: Record<string, unknown> = { addEventListener() {}, scrollTo() {} };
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

test("a course that is gone, or Training switched off, says so plainly", async () => {
  assert.match((await open({})).text(), /Training is not available yet/);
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
  assert.deepEqual(CC_MODULES.training, { global: "NOStoreTraining", scripts: ["js/tus.js", "js/store-training.js"], styles: ["css/pack-store-training.css"] });
  const h = commandCenterContent(false).value;
  assert.match(h, /id="phq-sec-training" class="phq-sec" data-phq-sec="training" data-cc-mount="NOStoreTraining"[^>]*>[^]*?<div id="phq-training-panel"><\/div>/);
  const a = ccModuleAssets();
  assert.ok(a.scripts.includes("js/store-training.js") && a.scripts.indexOf("js/tus.js") < a.scripts.indexOf("js/store-training.js") && a.styles.includes("css/pack-store-training.css"));
});
