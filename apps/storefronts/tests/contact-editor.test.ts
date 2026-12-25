/* The one contact editor is one file in two apps, and the SMS "Contact" panel button is the same code in the three inboxes (CONTACT-PANEL-EDIT, ClickUp
   z8uq9mtbwh). The dash tests drive both behaviours; these keep the storefront copies equal to it. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const OWN = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const DASH = path.join(import.meta.dirname, "..", "..", "dash", "public", "assets");
const read = (f: string) => readFileSync(f, "utf8");

test("contact-editor.js and contact-editor.css: the storefront copy has the close X and no Cancel (A4 fix 4, POPUP-CLOSE-X); the dash copy is untouched and still exists", () => {
  for (const f of ["js/contact-editor.js", "css/contact-editor.css"]) assert.ok(read(path.join(DASH, f)).length > 0, f);
  const js = read(path.join(OWN, "js", "contact-editor.js")), css = read(path.join(OWN, "css", "contact-editor.css"));
  assert.ok(js.includes('x.setAttribute("aria-label", "Close")') && js.includes('x.setAttribute("type", "button")') && !js.includes('btn("Cancel")'));
  assert.match(css, /\.ce-x \{[^}]*width: 44px; height: 44px/);
  assert.match(css, /\.ce-foot \{ display: flex; justify-content: center;/);
});

test("both storefront inboxes draw the full number and the contact button as the dash does; only the store owner passes rank", () => {
  const part = (src: string) => src.slice(src.indexOf("function contactButton(person)"), src.indexOf("\n  }\n", src.indexOf("function contactButton(person)")));
  const dash = part(read(path.join(DASH, "js", "inbox.js")));
  assert.ok(dash.includes("Save as contact") && dash.includes("Update contact"));
  const owner = read(path.join(OWN, "js", "store-inbox.js")), member = read(path.join(OWN, "js", "sms-inbox.js"));
  assert.equal(part(owner), dash.replace("opener: b,", "opener: b, rank: true,"));
  assert.equal(part(member), dash);
  for (const src of [owner, member]) assert.ok(src.includes('line("Mobile", d.person ? phoneText(d.mobile) : d.mobile)') && src.includes("mobile: headMobile(channel, t)"));
});

test("both storefront inboxes draw Main group and Groups under Mobile as the dash does (CONTACT-PANEL-GROUP, z8uq9mxvz6)", () => {
  const part = (src: string) => src.slice(src.indexOf("function groupRows(person)"), src.indexOf("\n  }\n", src.indexOf("function groupRows(person)")));
  const dash = part(read(path.join(DASH, "js", "inbox.js")));
  assert.ok(dash.includes('"Main group"') && dash.includes('"Groups"'));
  const call = 'line("Mobile", d.person ? phoneText(d.mobile) : d.mobile);\n    if (d.person && window.NOContactEditor) groupRows(d.person).forEach(function (r) { line(r[0], r[1]); });';
  for (const f of ["store-inbox.js", "sms-inbox.js"]) {
    const src = read(path.join(OWN, "js", f));
    assert.equal(part(src), dash, f);
    assert.ok(src.includes(call), f);
  }
});
