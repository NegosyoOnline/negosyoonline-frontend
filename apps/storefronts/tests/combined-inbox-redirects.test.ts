/* The combined Inbox (ClickUp z8uq9n1kk7, part 5): the two old marketing pages and menu items, for the member site's store owner only. All data is made up. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { storeEmailPage, storeInboxPage, storeSmsPage } from "../src/lib/owner-flow.ts";
import { partnershipPage } from "../src/lib/partnership-flow.ts";
import { EMPTY_FRAME, partnershipMenu } from "../src/views/sante/partnership.ts";
import { OFF, ON, TWC, dashOf, fake, withEnv } from "./combined-inbox-kit.ts";
import { SITE } from "./site.ts";

const member = (owner: boolean, more: Record<string, unknown> = {}) => ({ status: 200, body: { member: { id: "m1", full_name: "Ana Santos", email: "a@example.test", mobile: "+639171234567", email_verified: true, mobile_verified: true, capabilities: { store_owner: owner, ...more } } } });
const replies = (owner = true) => ({ "member/me": [member(owner)], "member/owner/ping": [{ status: 200, body: { ok: true } }], "member/pack": [{ status: 200, body: { pack: null, registration: null } }] });
const run = (handler: typeof storeSmsPage, url: string, vars: Record<string, string | undefined> = ON, site = TWC, owner = true) =>
  withEnv({ STOREFRONT_MEMBER_HOST: undefined, ...vars }, () => handler(dashOf(fake(replies(owner)), "http://www.santetest.com/dashboard/partnership/" + url, {}, site)));

test("the old SMS and Email Marketing addresses go to the matching screen of the Inbox with a temporary redirect", async () => {
  for (const [handler, url, screen] of [
    [storeSmsPage, "store-sms/", "sms-bulk"], [storeSmsPage, "store-sms/?tab=schedule", "sms-schedule"], [storeSmsPage, "store-sms/?tab=settings", "sms-settings"], [storeSmsPage, "store-sms/?tab=zzz", "sms-bulk"],
    [storeEmailPage, "store-email/", "email-bulk"], [storeEmailPage, "store-email/?tab=schedule", "email-schedule"], [storeEmailPage, "store-email/?tab=settings", "email-settings"], [storeEmailPage, "store-email/?tab=%2F%2Fevil.test", "email-bulk"],
  ] as const) {
    const res = await run(handler, url);
    assert.equal(res.status, 307, url);
    assert.equal(res.headers.get("location"), "/dashboard/partnership/store-inbox/?screen=" + screen, url);
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
  const inbox = await run(storeSmsPage, "store-sms/?tab=inbox");
  assert.equal(inbox.status, 308);
  assert.equal(inbox.headers.get("location"), "/dashboard/partnership/store-inbox/?tab=sms");
});

test("switch off or another store: both pages as before; anyone but the owner is still not found", async () => {
  for (const handler of [storeSmsPage, storeEmailPage]) {
    for (const [vars, site] of [[OFF, TWC], [ON, SITE]] as const) {
      const res = await run(handler, "store-sms/?tab=schedule", vars, site);
      assert.equal(res.status, 200);
      const page = await res.text();
      assert.match(page, /data-phq="store-sms-tab"/);
      assert.doesNotMatch(page, /store-inbox-all|cb-tools|data-combined/);
    }
    assert.equal((await run(handler, "store-sms/", ON, TWC, false)).status, 404);
  }
});

const items = (html: string) => [...html.matchAll(/data-phq="(store-[a-z]+-tab|sms-tab)"/g)].map((m) => m[1]);

test("the menu loses SMS Marketing and Email Marketing for the combined Inbox only; a distributor keeps theirs", () => {
  const owner = { ...EMPTY_FRAME, owner: true, email: true };
  assert.deepEqual(items(partnershipMenu(owner, "inbox", true).value), ["store-inbox-tab", "store-sms-tab", "store-email-tab"]);
  for (const linked of [true, false]) assert.deepEqual(items(String(partnershipMenu({ ...owner, combined: true }, "inbox", linked).value)), ["store-inbox-tab"]);
  assert.deepEqual(items(String(partnershipMenu({ ...EMPTY_FRAME, owner: false, sms: true, combined: true }, "sms", true).value)), ["sms-tab"]);
});

test("the Inbox page and the Partnership page draw the menu that way only with the switch on and the member site", async () => {
  for (const [vars, site, gone] of [[ON, TWC, true], [OFF, TWC, false], [ON, SITE, false]] as const) {
    for (const [handler, url] of [[storeInboxPage, "store-inbox/"], [partnershipPage, ""]] as const) {
      const res = await run(handler, url, vars, site);
      assert.equal(res.status, 200);
      const found = items(await res.text());
      assert.ok(found.includes("store-inbox-tab"));
      assert.equal(found.includes("store-sms-tab"), !gone, `${url} ${gone}`);
    }
  }
});
