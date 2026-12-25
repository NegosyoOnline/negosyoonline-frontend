/* SMS-INBOX-SCROLL (ClickUp z8uq9mq7yj): the Inbox conversation list could not scroll to its last rows because an unterminated comment in pack-sms.css
   ("/* U6: ... inside their pane." with no closing mark) swallowed the rules under it, so .ib-listbody was never a flex column and the list grew to its
   full height inside the clipped pane. These tests read the sheets as text. */
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const CSS = path.join(import.meta.dirname, "..", "public", "assets", "sante", "css");
const read = (f: string) => readFileSync(path.join(CSS, f), "utf8");
const lineOf = (s: string, at: number) => s.slice(0, at).split("\n").length;

test("no sheet has an unterminated or nested block comment (it would silently drop the rules after it)", () => {
  for (const f of readdirSync(CSS).filter((n) => n.endsWith(".css"))) {
    const s = read(f);
    let i = 0;
    for (;;) {
      const a = s.indexOf("/*", i);
      if (a < 0) break;
      const b = s.indexOf("*/", a + 2);
      assert.ok(b >= 0, `${f}: comment opened at line ${lineOf(s, a)} is never closed`);
      assert.ok(!s.slice(a + 2, b).includes("/*"), `${f}: comment at line ${lineOf(s, a)} swallows another opening mark before it closes`);
      i = b + 2;
    }
  }
});

test("the Inbox list column is a bounded flex column whose list scrolls and whose load-more row stays under it (the rules once swallowed by the comment)", () => {
  const live = read("pack-sms.css").replace(/\/\*[^]*?\*\//g, ""); // what the browser actually applies
  assert.match(live, /#view-inbox \.ib-listbody \{[^}]*display: flex;[^}]*flex-direction: column;[^}]*flex: 1 1 0;[^}]*min-height: 0;/);
  assert.match(live, /#view-inbox \.ib-listbody > \.ib-list \{ flex: 1 1 0; \}/);
  assert.match(live, /#view-inbox \.ib-list \{[^}]*overflow-y: auto;[^}]*min-height: 0;/);
  assert.match(live, /#view-inbox \.ib-listbody > \* \{ flex: none; \}/); // the load-more row keeps its size under the scrolling list
});

/* QUICK-REPLY-SAVE-FIX (ClickUp z8uq9mxvyn): under 900px the quick reply popup was pinned to the top while a field had the focus. Pressing Save took the focus off
   the field, the card went back to the middle from under the pointer, and the click was never made. Popups are centred at every width (MODAL-VERTICAL-CENTER). */
test("the quick reply popup stays centred whether or not a field has the focus, and scrolls inside itself", () => {
  const live = read("pack-sms.css").replace(/\/\*[^]*?\*\//g, "");
  const rules = [...live.matchAll(/([^{}]*\.nq-(?:ov|card|body)\b[^{}]*)\{([^}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
  for (const r of rules) assert.doesNotMatch(r.sel, /:has\(|:focus-within/, `the popup must not move with the focus: ${r.sel}`);
  assert.doesNotMatch(rules.map((r) => r.body).join(" "), /align-items: flex-start/);
  assert.match(live, /#view-inbox \.nq-ov \{[^}]*align-items: center;[^}]*justify-content: center;/);
  assert.match(live, /#view-inbox \.nq-card \{[^}]*max-height: 100%;/);
  assert.match(live, /#view-inbox \.nq-body \{[^}]*min-height: 0;[^}]*overflow-y: auto;/);
  /* above the page's header and phone bottom bar (.mbn 110, its sheet 130): centred on a short screen, neither may cover the popup's buttons */
  assert.ok(Number(/#view-inbox \.nq-ov \{[^}]*z-index: (\d+);/.exec(live)?.[1]) > 130);
});
