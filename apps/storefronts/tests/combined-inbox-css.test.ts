/* Layout rules of the combined Inbox sheet found wrong in a browser (ClickUp z8uq9n1kk7). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const CSS = readFileSync(new URL("../public/assets/sante/css/pack-store-inbox-all.css", import.meta.url), "utf8");

test("the six list buttons break into three and three by the room the row has, not the screen width (a scrollbar takes room)", () => {
  assert.match(CSS, /\.ib-fbar\{[^}]*container-type:inline-size/);
  assert.match(CSS, /@container \(max-width:279px\)\{[^}]*\.ib-frow\{max-width:144px\}/);
  assert.doesNotMatch(CSS, /max-width:374px/);
});

test("the header menus keep the place their script gives them; the New message menu hangs under its button", () => {
  const rules = CSS.match(/[^{}]*\.ib-combo-panel\s*\{[^}]*\}/g) ?? [];
  const moved = rules.filter((r) => /transform:\s*translateX/.test(r));
  assert.equal(moved.length, 1);
  assert.match(moved[0], /\.cb-menu:not\(\.cb-hmenu\) \.ib-combo-panel/);
  assert.match(moved[0], /position:\s*absolute/);
  assert.match(moved[0], /top:\s*calc\(100% \+ 6px\)/);
});
