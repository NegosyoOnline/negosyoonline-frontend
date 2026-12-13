/* The one contact editor is one file in two apps, and the SMS "Contact" panel button is the same code in the three inboxes (CONTACT-PANEL-EDIT, ClickUp
   z8uq9mtbwh). The dash tests drive both behaviours; these keep the storefront copies equal to it. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const OWN = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const DASH = path.join(import.meta.dirname, "..", "..", "dash", "public", "assets");
const read = (f: string) => readFileSync(f, "utf8");

test("contact-editor.js and contact-editor.css are byte for byte the dash's", () => {
  for (const f of ["js/contact-editor.js", "css/contact-editor.css"]) assert.equal(read(path.join(OWN, f)), read(path.join(DASH, f)), f);
});

test("both storefront inboxes draw the full number and the contact button as the dash does; only the store owner passes upline and rank", () => {
  const part = (src: string) => src.slice(src.indexOf("function contactButton(person)"), src.indexOf("\n  }\n", src.indexOf("function contactButton(person)")));
  const dash = part(read(path.join(DASH, "js", "inbox.js")));
  assert.ok(dash.includes("Save as contact") && dash.includes("Update contact"));
  const owner = read(path.join(OWN, "js", "store-inbox.js")), member = read(path.join(OWN, "js", "sms-inbox.js"));
  assert.equal(part(owner), dash.replace("opener: b,", "opener: b, upline: true, rank: true,"));
  assert.equal(part(member), dash);
  for (const src of [owner, member]) assert.ok(src.includes('line("Mobile", d.person ? phoneText(d.mobile) : d.mobile)') && src.includes("mobile: headMobile(channel, t)"));
});
