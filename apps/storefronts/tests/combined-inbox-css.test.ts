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

/* The page's `.phq .sms-app :focus-visible:not(…)` rule (green) weighs four classes and one element: the header menus' own rule must weigh more. */
test("the header menu options show the light blue (--link) keyboard ring, strong enough to beat the page's green one", () => {
  assert.match(CSS, /\.phq \.cb-head \.cb-tools\.sms-app button\.ib-combo-opt:focus-visible\{outline:2px solid var\(--link\);outline-offset:-2px\}/);
});

test("with the Contact panel open on a narrow desktop, the conversation head's chips wrap under each other instead of running under the buttons", () => {
  const block = CSS.match(/@media \(min-width:1260px\) and \(max-width:1399px\)\{([\s\S]*?)\n\}/)?.[1] ?? "";
  const head = String.raw`\.sms-app #view-inbox \.ib-split:not\(\.ib-cp-off\) \.ib-thead:not\(\.ib-thead-new\)`;
  assert.match(block, new RegExp(head + String.raw` \.ib-chrow:not\(\.ib-chrow-em\)\{flex-wrap:wrap;row-gap:1px\}`));
  assert.match(block, new RegExp(head + String.raw` \.ib-tname h2\{[^}]*text-overflow:ellipsis`));
});

test("the cancel popup's buttons never wrap on a phone", () => {
  assert.match(CSS, /@media \(width < 480px\)\{#view-inbox \.ib-bk-dlg\.cb-cancel \.ib-bk-dlg-btns \.no-btn\{padding-left:8px;padding-right:8px;white-space:nowrap\}/);
});
