import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

// H69-FIX-1 (ClickUp z8uq9murb5): the owner's Contacts table has one column per Academy course instead of Groups.
const SRC = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "js", "store-contacts.js"), "utf8");
const CSS = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "sante", "css", "pack-store-contacts.css"), "utf8");

test("the Groups column is gone and the headers follow the courses of the answer", () => {
  assert.doesNotMatch(SRC, /\["Member", "Mobile", "Ranks", "Groups", "Action"\]/);
  assert.match(SRC, /S\.hasCourses \? cols\.map\(/);
  assert.match(SRC, /S\.hasCourses = Array\.isArray\(d\.courses\)/);
  assert.match(SRC, /: \["Groups"\], \["Action"\]/); // no `courses` (the member page): Groups stays
});

test("a cell reads the row's progress for its course, an empty bar and 0% for a non-member", () => {
  assert.match(SRC, /c\.progress\[String\(k\.id\)\]/);
  // fix round 2: the same bar as the Prospects page, no chips
  for (const t of ["Completed", "Not started", "% watched"]) assert.ok(!SRC.includes(t), t);
  assert.match(SRC, /h\("span", "jr-pr-video"\), track = h\("span", "jr-pr-track"\), fill = h\("span", "jr-pr-fill"\)/);
  assert.match(SRC, /fill\.style\.width = pct \+ "%"/);
  assert.match(SRC, /h\("span", "jr-pr-pct", pct \+ "%"\)/);
  assert.match(SRC, /p\.state === "completed" \? 100 : p\.state === "in_progress" \? Math\.max\(0, Math\.min\(100, Math\.floor\(num\(p\.percent\)\)\)\) : 0/);
  assert.match(CSS, /td\.ct-c-course \.jr-pr-pct \{ font-weight: 700; color: var\(--link\); \}/); // bold navy percent, Contacts only
  for (const sel of ["jr-pr-video", "jr-pr-track", "jr-pr-fill", "jr-pr-pct"]) assert.match(CSS, new RegExp("\\.jr-root \\." + sel + " \\{"), sel);
  // fix round 3: never a dash in a course cell, an empty bar and 0% instead
  const cell = SRC.slice(SRC.indexOf("function courseCell"), SRC.indexOf("function rowOf"));
  assert.ok(!cell.includes("jr-pr-none") && !cell.includes("ct-none") && !cell.includes("\\u2014"));
  assert.match(cell, /var pct = !p \|\| typeof p !== "object" \? 0 : p\.state/);
});

test("group filtering and editing stay on the page", () => {
  assert.match(SRC, /loadGroups\(mine/);
  assert.match(SRC, /function groupsOf\(/);
});

test("the table scrolls inside its card and a phone card labels each course", () => {
  assert.match(SRC, /h\("div", "jr-scroll ct-scroll"\)/);
  assert.match(CSS, /\.ct-scroll \{ max-width: 100%; overflow-x: auto; \}/);
  assert.match(CSS, /td\.ct-c-course::before \{ content: attr\(data-label\)/);
});
