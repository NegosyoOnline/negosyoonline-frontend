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

test("with the Contact panel open, 1100 to 1399 wide, the conversation head is the name alone on one line; to 1259 the avatar goes too", () => {
  const head = String.raw`\.sms-app #view-inbox \.ib-split:not\(\.ib-cp-off\) \.ib-thead:not\(\.ib-thead-new\)`;
  const block = (from: number, to: number) => CSS.match(new RegExp(String.raw`@media \(min-width:${from}px\) and \(max-width:${to}px\)\{([\s\S]*?)\n\}`))?.[1] ?? "";
  const wide = block(1100, 1399);
  assert.match(wide, new RegExp(head + String.raw` \.ib-chrow\{display:none\}`));
  assert.match(wide, new RegExp(head + String.raw` \.ib-tname h2\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis\}`));
  assert.doesNotMatch(wide, /padding|flex-wrap|ib-av/);
  assert.match(block(1100, 1259), new RegExp(head + String.raw` \.ib-av\{display:none\}`));
});

test("the cancel and the Stop popups' buttons never wrap on a phone", () => {
  assert.match(CSS, /@media \(width < 480px\)\{#view-inbox \.ib-bk-dlg:is\(\.cb-cancel,\.cb-stop\) \.ib-bk-dlg-btns \.no-btn\{padding-left:8px;padding-right:8px;white-space:nowrap\}/);
});

/* 360 wide with a 15px scrollbar left 175px for the date; the longest label the list can offer, "Tomorrow, Mon, May 10", is 182px at 16px Open Sans. The box's side padding (48px) gives up 12px. */
test("on a phone the schedule forms' Date and Time boxes give their side padding to the text, so the whole date shows", () => {
  const narrow = [...CSS.matchAll(/@media \(width < 600px\)\{([\s\S]*?)\n\}/g)].map((m) => m[1]).join("");
  assert.match(narrow, /\.sms-app #view-inbox \.ib-sc-when \.ib-combo-box\{padding:0 26px 0 10px\}/);
  assert.match(narrow, /\.sms-app #view-inbox \.ib-sc-when \.ib-combo-caret\{right:10px\}/);
});
