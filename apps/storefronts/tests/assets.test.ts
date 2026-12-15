import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { asset, ASSET_BASE, assetVersions } from "../src/lib/assets.ts";
import { homeDocument } from "../src/views/sante/home.ts";
import { homeModel } from "../src/views/sante/model.ts";
import { SITE } from "./site.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public");

test("every listed file exists, and its version is the start of its SHA-256", () => {
  const versions = assetVersions();
  assert.equal(Object.keys(versions).length, 267); // COMMAND CENTER 2e (ClickUp z8uq9m92fv): + pack-store-overview.css and store-overview.js; USERNAME-LC (from main): + pack-username-lc.js; COMMAND CENTER 2b (ClickUp z8uq9m92fv): + store-training.js, pack-store-training.css and tus.js; COMMAND CENTER 2c (ClickUp z8uq9m92fv): + pack-store-media.css, store-media.js and store-tus.js; 2f: + store-pim-video.js, the Add a video file upload; COMMAND CENTER 2f (ClickUp z8uq9m92fv): + the Product Information editor, 17 ported scripts, the bridge store-pim-dash.js and store-pim.css; CHRISTMAS GIFT SALE (ClickUp z8uq9mu87d): + the hero banner and three bundle packshots; TWC launch logo (ClickUp z8uq9mte7t, round 3): + twc-primary-logo.svg; TWC member brand (ClickUp z8uq9mte7t, round 2): + member-twc.css; PWA-INSTALL (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN): + app-loader.js and ten app-launch-*.png iPhone launch images; + app-icon-192/512/180, app-icon-maskable-512, pwa-offline.css, pwa.css, pwa.js; TWC team site (ClickUp z8uq9mte7t): + twc.css, twc-nav.js, the TWC logos (2), mark, favicon, touch icon and share image; QUICK-REPLY-TEMPLATES (ClickUp z8uq9mtbu8): + quick-reply.js; CONTACT-PANEL-EDIT (ClickUp z8uq9mtbwh): + contact-editor.js and contact-editor.css; EMAIL-MARKETING (ClickUp z8uq9mrxen): + pack-store-email.css and store-email.js, store-email-bulk.js, store-email-schedule.js, store-email-compose.js, store-email-boot.js, store-inbox-hub.js; SIGNIN-COUNTRY-DROPDOWN (ClickUp z8uq9mrr6p): + signin-country.js and signin-country.css; 12.12 MEGA SALE hero banner (ClickUp z8uq9mr0fk): + 12-12-mega-sale-hero-1040x600.webp; 12.12 MEGA SALE: + the three bundle packshots; 12.12 MEGA SALE (ClickUp z8uq9mr0fk): + sale-1212.css and sale-1212.js; ONE-ORDERS-LIST (ClickUp z8uq9mqquh): the Shop settings card, its script and sheet are gone (the dash owns them); PAYMENT-PROBLEMS (ClickUp z8uq9mqbda): + store-payment-problems.js; MOBILE-INPUTS (ClickUp z8uq9mqb9a): + phone-box.js; TOAST-MATCH-DASH: + sante-toast.css and sante-toast.js (the one dashboard toast); ROPD FE-1 (ClickUp z8uq9mq892): - pack-store.js, pack-shop.js and pack-shop.css; + the Add shipping details form script order-address.js (ClickUp z8uq9mq7zw); + the member Orders script member-sales.js (ClickUp z8uq9mq7zw, R-F5); + the PIC-local shell copy: pic-shell.css (ClickUp z8uq9mq4uw, PIC FE-5); + the PIC detail pages: pic-detail.css and pic-detail.js (ClickUp z8uq9mq1uk, PIC FE-2); + the PIC catalog: pic-base.css, pic-catalog.css and pic-catalog.js (ClickUp z8uq9mq1uj, FE-1); + Store SMS: pack-store-sms.css and store-sms/-bulk/-schedule/-boot.js (ClickUp z8uq9mpued, S4); + Store Prospect List: pack-store-prospects.css and store-prospects.js and store-prospects-boot.js (ClickUp z8uq9mpu7g, S5); + Store Inbox: pack-store-inbox.css and store-inbox/-comments/-boot.js (ClickUp z8uq9mpu7f, S3); + Store Contacts: pack-store-contacts.css, store-contacts.js, store-contacts-boot.js, and the Legacy Distributor tab: pack-store-distributors.css, store-distributors.js, distributors-sample.csv (ClickUp z8uq9mpu7e, S2); + the store owner's Orders: pack-store-orders.css and store-boot/-pack-orders/-shop-orders/-recovery/-registrations.js (ClickUp z8uq9mptz0, S1 of the sales menus); + the owner shim owner-dash.js (ClickUp z8uq9mpr5g, S0 of the sales menus); + the Contact & Security flow script (ClickUp z8uq9mpqx9); + the Upgrade Sale share image (ClickUp z8uq9mpjx8); + the Upgrade Sale sheet, script and product images (ClickUp z8uq9mnkt3, 8 files);  preview: main 108 + FE-2's member SMS files + Partner HQ's two; + the Partner HQ page script and stylesheet (ClickUp z8uq9mn1wm); 96 + the four Home category photos and the parcel (ClickUp z8uq9mgmjg, corrections 1) + the share image and the two icons (ClickUp z8uq9mh8n9) + Live4More's own share image (ClickUp z8uq9mhbcq) + the lesson watch script (ClickUp z8uq9mhbhd) + the address picker sheet (ClickUp z8uq9mkmwb) ; and, from the Partner UI branch (feat/partner-ui-u3u4-fe), merged in with it: + the My Purchases receipt modal: pack-receipt.css and pack-receipt.js (ClickUp z8uq9mpxgr, FIX-3); + My Purchases pack-purchases.css (ClickUp z8uq9mpxgr, FIX-3); + SMS Marketing parity (ClickUp z8uq9mpxgr, FIX-2 G4): store-sms-text.js and sms-settings.js; + Store SMS: pack-store-sms.css and store-sms/-bulk/-schedule/-boot.js (ClickUp z8uq9mpued, S4); + Store Prospect List: pack-store-prospects.css and store-prospects.js and store-prospects-boot.js (ClickUp z8uq9mpu7g, S5); + Store Inbox: pack-store-inbox.css and store-inbox/-comments/-boot.js (ClickUp z8uq9mpu7f, S3); + Store Contacts: pack-store-contacts.css, store-contacts.js, store-contacts-boot.js, and the Legacy Distributor tab: pack-store-distributors.css, store-distributors.js, distributors-sample.csv (ClickUp z8uq9mpu7e, S2); + the store owner's Orders: pack-store-orders.css and store-boot/-pack-orders/-shop-orders/-recovery/-registrations.js (ClickUp z8uq9mptz0, S1 of the sales menus); + the owner shim owner-dash.js (ClickUp z8uq9mpr5g, S0 of the sales menus); + the Contact & Security flow script (ClickUp z8uq9mpqx9); + the Upgrade Sale share image (ClickUp z8uq9mpjx8); + the Upgrade Sale sheet, script and product images (ClickUp z8uq9mnkt3, 8 files);  preview: main 108 + FE-2's member SMS files + Partner HQ's two; + the Partner HQ page script and stylesheet (ClickUp z8uq9mn1wm); 96 + the four Home category photos and the parcel (ClickUp z8uq9mgmjg, corrections 1) + the share image and the two icons (ClickUp z8uq9mh8n9) + Live4More's own share image (ClickUp z8uq9mhbcq) + the lesson watch script (ClickUp z8uq9mhbhd) + the address picker sheet (ClickUp z8uq9mkmwb)
  for (const [file, version] of Object.entries(versions)) {
    const bytes = readFileSync(path.join(PUBLIC, ASSET_BASE, file));
    assert.equal(version, createHash("sha256").update(bytes).digest("hex").slice(0, 8), file);
    assert.equal(asset(file), `/assets/sante/${file}?v=${version}`);
  }
});

test("an unlisted file is an error, not a silent link", () => {
  assert.throws(() => asset("img/nope.png"), /No such storefront asset/);
});

test("every file the home and its stylesheets name is in public/", () => {
  const page = homeDocument(homeModel(SITE)).value;
  const linked = [...page.matchAll(/(?:src|href)="(\/assets\/[^"?]+)\?v=[0-9a-f]{8}"/g)].map((m) => m[1]);
  assert.equal(new Set(linked).size, 20);
  for (const file of linked) assert.ok(existsSync(path.join(PUBLIC, file)), file);
  for (const sheet of ["pack-home.css", "pack-storefront.css"]) {
    const css = readFileSync(path.join(PUBLIC, ASSET_BASE, "css", sheet), "utf8");
    for (const match of css.matchAll(/url\(\s*['"]?(?!data:)([^'")]+)['"]?\s*\)/g)) {
      assert.ok(existsSync(path.join(PUBLIC, ASSET_BASE, "css", match[1])), `${sheet}: ${match[1]}`);
    }
  }
});
