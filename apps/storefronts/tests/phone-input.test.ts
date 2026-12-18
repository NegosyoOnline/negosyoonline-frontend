/* MOBILE-INPUTS (ClickUp z8uq9mqb9a): every Santé mobile field outside Orders uses the house +63 box of Add shipping details. The shared binder
   (phone-box.js, NOPhone) must behave as pack-address.js's bindPhone; the contact forms send "0" + the ten digits; the server-drawn fields carry the box. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { CONTACTS_SCRIPTS } from "../src/views/sante/owner.ts";
import { SMS_SCRIPTS } from "../src/views/sante/sms.ts";
import { ACCOUNT_SCRIPTS } from "../src/views/sante/pack-account.ts";
import { mobileConfirm } from "../src/views/sante/pack-member.ts";

const JS = path.join(import.meta.dirname, "..", "public", "assets", "sante", "js");
const read = (f: string) => readFileSync(path.join(JS, f), "utf8");

type FakeInput = { value: string; selectionStart: number | null; listeners: Array<() => void>; addEventListener(t: string, f: () => void): void; setSelectionRange(a: number): void; getAttribute(): null };
function fakeInput(value: string): FakeInput {
  const i: FakeInput = {
    value, selectionStart: value.length, listeners: [],
    addEventListener(_t, f) { i.listeners.push(f); },
    setSelectionRange(a) { i.selectionStart = a; },
    getAttribute() { return null; },
  };
  return i;
}
function binders() {
  const document = { querySelectorAll: () => [], activeElement: null };
  const phoneWin: Record<string, any> = {}; // eslint-disable-line @typescript-eslint/no-explicit-any
  vm.runInNewContext(read("phone-box.js"), { window: phoneWin, document });
  const addrWin: Record<string, any> = {}; // eslint-disable-line @typescript-eslint/no-explicit-any
  vm.runInNewContext(read("pack-address.js"), { window: addrWin, document, fetch: () => Promise.reject(new Error("no")) });
  return { phone: phoneWin.NOPhone, address: addrWin.NOAddressPicker };
}

test("NOPhone groups as bindPhone of pack-address.js does: typing, pasting +63 / 63 / 0 / bare, and a prefilled value", () => {
  const { phone, address } = binders();
  for (const raw of ["9", "917", "9171", "917123", "9171234", "91712345678", "0917 123 4567", "+63 917 123 4567", "639171234567", "+639171234567", "917-123-4567", "09171234567", "917 123 4567"]) {
    const a = fakeInput(raw), b = fakeInput(raw);
    phone.bind(a); address.bindPhone(b);
    // a prefilled value on load: the complete numbers are regrouped by both
    if (/^9\d{9}$/.test(phone.digits(raw))) assert.equal(a.value, b.value, `load ${raw}`);
    a.value = b.value = raw; a.selectionStart = b.selectionStart = raw.length;
    a.listeners.forEach((f) => f()); b.listeners.forEach((f) => f());
    assert.equal(a.value, b.value, `typed ${raw}`);
    assert.equal(a.selectionStart, b.selectionStart, `caret ${raw}`);
  }
  assert.equal(phone.format("+639171234567"), "917 123 4567");
  assert.equal(phone.format("09171234567"), "917 123 4567");
  assert.equal(phone.digits("0917 123 4567 99"), "9171234567");
});

test("NOPhone.body is 0 + the ten digits, or nothing", () => {
  const { phone } = binders();
  assert.equal(phone.body("917 123 4567"), "09171234567");
  assert.equal(phone.body("+63 917 123 4567"), "09171234567");
  assert.equal(phone.body("09171234567"), "09171234567");
  assert.equal(phone.body("917"), "0917");
  assert.equal(phone.body(""), "");
  assert.equal(phone.body("  "), "");
});

for (const file of ["store-contacts.js", "sms-contacts.js"]) {
  test(`${file}: the contact body is 0 + ten digits; an unchanged number is not sent again; a bare box is "Enter a mobile number."`, () => {
    const { phone } = binders();
    const win: Record<string, any> = { NOPhone: phone, addEventListener() {} }; // eslint-disable-line @typescript-eslint/no-explicit-any
    vm.runInNewContext(read(file), { window: win, document: { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] } });
    const u = (Object.values(win) as { util?: Record<string, (...a: unknown[]) => any> }[]).find((v) => v && typeof v === "object" && v.util && v.util.contactBody)!.util!; // eslint-disable-line @typescript-eslint/no-explicit-any
    assert.deepEqual(JSON.parse(JSON.stringify(u.contactBody({ first: " Ana ", last: "", mobile: "917 123 4567", groups: ["g1"] }))), { first_name: "Ana", last_name: "", mobile: "09171234567", groups: ["g1"] });
    if (file === "sms-contacts.js") { // the store contacts edit is the shared contact editor (z8uq9mtbwh)
    const c = { first_name: "Ana", last_name: "", mobile: "+639171234567", groups: [] };
    assert.deepEqual(JSON.parse(JSON.stringify(u.changedBody(c, { first: "Ana", last: "", mobile: "917 123 4567", groups: [] }))), {}, "the stored +63 form and the box's digits are the same number");
    assert.deepEqual(JSON.parse(JSON.stringify(u.changedBody(c, { first: "Ana", last: "", mobile: "918 123 4567", groups: [] }))), { mobile: "09181234567" });
    }
    assert.equal(u.mobileError({ mobile: "" }), "Enter a mobile number.");
    assert.equal(u.mobileError({ mobile: "917 123 4567" }), "");
  });
}

test("the contact and distributor scripts wrap their field in the house +63 box and the pages load phone-box.js", () => {
  for (const file of ["store-contacts.js", "sms-contacts.js"]) assert.match(read(file), /window\.NOContactEditor\.mobileBox\(D, mobile, ""\)/, file); // "+ Add contact" has the country picker (CONTACT-UPDATE-FIXES-2)
  { // the SMS script's own edit form keeps the +63 box; the store owner's edit is the shared contact editor
    const src = read("sms-contacts.js");
    assert.equal((src.match(/phoneBox\(mobile\)/g) ?? []).length, 1);
    assert.match(src, /h\("div", "po-phone"\)/);
    assert.match(src, /h\("span", "po-phone-prefix", "\+63"\)/);
  }
  const dist = read("store-distributors.js");
  assert.match(dist, /mobileField\(f\.mobile, "ds-add", ""\)/); // LEGACY-CONTACT (z8uq9mw4py): Add and Edit put a country dropdown before the number; Philippines +63 is the default
  assert.match(dist, /mobileField\(f\.mobile, "ds-edit", fullMobile\)/);
  assert.match(dist, /if \(window\.NOPhone\) return window\.NOPhone\.digits\(raw\)/); // a Philippine number is still formatted and cut by phone-box.js (9XX XXX XXXX, ten digits, +63 / 63 / 0 dropped)
  assert.match(dist, /"0" \+ n/); // and still sent as 0 + the ten digits
  assert.ok(CONTACTS_SCRIPTS.includes("js/phone-box.js") && SMS_SCRIPTS.includes("js/phone-box.js") && ACCOUNT_SCRIPTS.includes("js/phone-box.js"));
  for (const sheet of ["pack-store-contacts.css", "pack-contacts.css", "pack-store-distributors.css"]) assert.match(readFileSync(path.join(JS, "..", "css", sheet), "utf8"), /\.po-phone-prefix/, sheet);
});

test("My Purchases mobile check: the number sits after a fixed +63 and takes the house binder", () => {
  const out = mobileConfirm("reg", { pending: true, locked: false, mobile: "+639171234567", code_sent_to: "" } as never, { error_message: "", field_errors: {} } as never).value;
  assert.match(out, /<span class="sc-phone-prefix">\+63<\/span><input id="reg-mobile" class="sc-phone-input"[^>]*data-pp-phone[^>]*value="\+639171234567">/);
  assert.match(out, /placeholder="9XX XXX XXXX"/);
  const bad = mobileConfirm("reg", { pending: true, locked: false, mobile: "", code_sent_to: "" } as never, { error_message: "", field_errors: { mobile: "Enter a valid number." } } as never).value;
  assert.match(bad, /class="sc-phone bad"/);
  assert.match(bad, /Enter a valid number\./);
});
