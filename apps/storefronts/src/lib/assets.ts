/* Links to the approved Santé files in public/assets/sante. Each link carries ?v=<the first 8
   characters of the file's SHA-256>, so a changed file gets a new address and a browser never
   keeps the old one. The values are written here, not read from disk on a request, because a
   deployed server function does not hold the public folder. tests/assets.test.ts fails when a
   file and its value here disagree: change a file, then update its line.

   Only files a page links by name are listed. Images the stylesheets load (../img/...) are not. */

const VERSIONS: Record<string, string> = {
  "js/store-inbox-msg-kit.js": "d112cb4b", // the combined Inbox (ClickUp z8uq9n1kk7)
  "js/store-inbox-reply.js": "4f173a26", // the combined Inbox (ClickUp z8uq9n1kk7)
  "js/store-inbox-broadcast.js": "068a2036", // the combined Inbox (ClickUp z8uq9n1kk7)
  "js/store-inbox-schedule.js": "9b1b3772", // the combined Inbox (ClickUp z8uq9n1kk7)
  "js/store-inbox-marketing.js": "bdc05a81", // the combined Inbox (ClickUp z8uq9n1kk7)
  "js/store-inbox-messenger.js": "0bc4a07d", // the combined Inbox (ClickUp z8uq9n1kk7)
  "js/store-inbox-screens.js": "afca5edb", // the combined Inbox (ClickUp z8uq9n1kk7)
  "css/pack-store-inbox-all.css": "0dc572fb", // the combined Inbox (ClickUp z8uq9n1kk7)
  "js/store-inbox-ticket.js": "7f72dbfc", // the combined Inbox (ClickUp z8uq9n1kk7)
  "img/twc-share-1200x630.jpg": "a7230a87", // TWC share image (ClickUp z8uq9mte7t)
  "img/twc-touch-180.png": "e039027f", // TWC touch icon (ClickUp z8uq9mte7t)
  "img/twc-favicon-32.png": "5e4ee32b", // TWC favicon (ClickUp z8uq9mte7t)
  "img/twc-logo.webp": "7dbccd62", // TWC logo without the tagline, from Coach Ed's primary logo (ClickUp z8uq9mte7t)
  "js/twc-nav.js": "5bd74b99", // this storefront's own file: the TWC team site menu button (ClickUp z8uq9mte7t)
  "js/twc-home.js": "e6947a31", // the TWC team home pillar tabs
  "img/twc-logo-horizontal-light.svg": "d340e93a", // Coach Ed's secondary logo, white background removed and recoloured for the navy header (ClickUp z8uq9mte7t)
  "img/twc-logo-stacked-light.svg": "b766f2a4", // Coach Ed's primary logo, white background removed and recoloured for navy (ClickUp z8uq9mte7t)
  "img/twc-about.webp": "3e090884", // TWC Inc team photo, from the TWC Inc site's twc-about-photo.jpg (ClickUp z8uq9mte7t)
  "img/twc-why.webp": "2b87a253", // TWC live training photo, from the TWC Inc site's twc-why-photo.jpg (ClickUp z8uq9mte7t)
  "img/twc-founder-ed.webp": "b2596687", // TWC Inc founder photo, from the TWC Inc site (ClickUp z8uq9mte7t)
  "img/twc-founder-kent.webp": "f8ed9c05", // TWC Inc founder photo, from the TWC Inc site (ClickUp z8uq9mte7t)
  "img/twc-founder-jimsimon.webp": "bca66ddf", // TWC Inc founder photo, from the TWC Inc site (ClickUp z8uq9mte7t)
  "img/twc-founder-elijah.webp": "de7679df", // TWC Inc founder photo, from the TWC Inc site (ClickUp z8uq9mte7t)
  "img/twc-founder-jaymie.webp": "0400d656", // TWC Inc founder photo, from the TWC Inc site (ClickUp z8uq9mte7t)
  "img/twc-primary-logo.svg": "887a242b", // Coach Ed's primary logo, tagline and white background removed, cropped, original colours (ClickUp z8uq9mte7t, TWC-LAUNCH-PRIMARY-LOGO)
  "css/member-twc.css": "99c8e645", // this storefront's own file: the TWC brand on the member sign-in and dashboard chrome (ClickUp z8uq9mte7t, round 2)
  "css/twc.css": "658bb296", // this storefront's own file: the TWC team site (ClickUp z8uq9mte7t)
  "img/sale-1212/bundle-c-canister-plus-4-sb10.webp": "7a135fae", // Coach Ed's own composed bundle packshot, 12.12 Mega Sale (ClickUp z8uq9mr0fk), 3:2, shown as is
  "img/sale-1212/bundle-b-8x-sb10.webp": "2d18b811", // Coach Ed's own composed bundle packshot, 12.12 Mega Sale (ClickUp z8uq9mr0fk), 3:2, shown as is
  "img/sale-1212/bundle-a-canister-duo.webp": "637518a0", // Coach Ed's own composed bundle packshot, 12.12 Mega Sale (ClickUp z8uq9mr0fk), 3:2, shown as is
  "img/12-12-membership-upgrade-hero-2000x667.webp": "38c7b4fa", // Coach Ed's approved 2000x667 banner, 12.12 Membership Upgrade (ClickUp z8uq9mrcv8), shown as is
  "css/upgrade-1212.css": "516d24b4", // this storefront's own file: the 12.12 Membership Upgrade link tweaks (ClickUp z8uq9mrcv8)
  "js/upgrade-1212.js": "a3041f02", // this storefront's own file: the 12.12 Membership Upgrade countdown (ClickUp z8uq9mrcv8)
  "img/sale-xmas/hero-banner-2000x667.webp": "e8b9fd89", // Coach Ed's supplied Christmas Wellness Gift Sale art (ClickUp z8uq9mu87d), shown as is
  "img/sale-xmas/bundle-a.webp": "5a8b578b", // Coach Ed's supplied Christmas Wellness Gift Sale art (ClickUp z8uq9mu87d), shown as is
  "img/sale-xmas/bundle-b.webp": "747ea677", // Coach Ed's supplied Christmas Wellness Gift Sale art (ClickUp z8uq9mu87d), shown as is
  "img/sale-xmas/bundle-c.webp": "2e3de505", // Coach Ed's supplied Christmas Wellness Gift Sale art (ClickUp z8uq9mu87d), shown as is
  "img/sale-year-end/hero-banner-2000x667.webp": "ece4a755", // Coach Ed's supplied Year-End Mega Clearance Sale art (ClickUp z8uq9mykg1), shown as is
  "img/sale-year-end/bundle-a.webp": "63df6b39", // Coach Ed's supplied Year-End Mega Clearance Sale art (ClickUp z8uq9mykg1), shown as is
  "img/sale-year-end/bundle-b.webp": "14a7cd21", // Coach Ed's supplied Year-End Mega Clearance Sale art (ClickUp z8uq9mykg1), shown as is
  "img/sale-year-end/bundle-c.webp": "7fb592df", // Coach Ed's supplied Year-End Mega Clearance Sale art (ClickUp z8uq9mykg1), shown as is
  "img/sale-january/hero-banner-2000x667.webp": "48282d61", // January Stock-Up Sale banner: Coach Ed's own Year-End banner art with the new name and dates, no percent (parent task z8uq9mywgt)
  "img/sale-january/hero-banner-b-2000x667.webp": "404fa6dd", // the same banner with the second part's dates (JANUARY-SALE-DATES-BY-PART)
  "img/sale-january/shaker.webp": "8b49924f", // the real free shaker, beside the gift words on the January cards (z8uq9mywgt)
  "img/sale-year-end/bundle-a6.webp": "81e64040", // Year-End bundle picture made from Coach Ed's own art for the new bundle (ClickUp z8uq9mywgv)
  "img/sale-year-end/bundle-b3.webp": "46a0a674", // Year-End bundle picture made from Coach Ed's own art for the new bundle (ClickUp z8uq9mywgv)
  "img/12-12-mega-sale-hero-2000x667.webp": "24084386", // Coach Ed's supplied 2000x667 hero banner, 12.12 Mega Sale (ClickUp z8uq9mr0fk), shown as is
  "js/sale-1212.js": "b756144c", // this storefront's own file: the 12.12 Mega Sale cart, countdown and checkout script (ClickUp z8uq9mr0fk)
  "css/sale-1212.css": "e68b572c", // this storefront's own file: the 12.12 Mega Sale page (ClickUp z8uq9mr0fk)
  "css/twc-home-prompt.css": "00acd838", // this storefront's own file: the "Add TWC to your Home Screen" popup (ClickUp z8uq9mwzz3)
  "js/hls.min.js": "257fe640", // hls.js 1.5.20 (pinned in package.json, copied from its dist/), self-hosted for the TWC popup video (ClickUp z8uq9mwzz3, TWC-HOME-FIX-8): iPhone plays HLS only through MediaSource, and its native HLS gets no Referer from the video CDN
  "js/twc-home-prompt.js": "6eef35c9", // this storefront's own file: its behaviour, Android "Install app" with the appinstalled confirm, the X for this visit, "I already added it" and the silent confirm from the Home Screen app (ClickUp z8uq9mwzz3)
  "css/install-notice.css": "1c3b21e3", // this storefront's own file: the "Install TWC and the Santé app on your phone" notice of a tablet or computer (ClickUp z8uq9mwzz3, TWC-HOME-FIX-2)
  "js/install-notice.js": "85f54218", // this storefront's own file: its behaviour, an "I already did this" button per item, the X for this visit (ClickUp z8uq9mwzz3, TWC-HOME-FIX-2)
  "css/sante-app-prompt.css": "96965283", // this storefront's own file: the "Get the Santé Mobile App" popup (ClickUp z8uq9mwyub)
  "js/sante-app-prompt.js": "c1ad0664", // this storefront's own file: its behaviour, the X for this visit and "I already have the app" (ClickUp z8uq9mwyub)
  "css/sante-toast.css": "c5ec5754", // this storefront's own file: the one dashboard toast, a card at the top right (ClickUp z8uq9m92fv, TOAST-MATCH-DASH)
  "js/sante-toast.js": "1d48dd1e", // this storefront's own file: window.NOToast(title, sub, kind), the dash toast in Santé green
  "css/pic-detail.css": "f1e5ff48", // this storefront's own file (ClickUp z8uq9mq1uk, PIC FE-2 product detail page)
  "js/pic-detail.js": "4d3e4444", // this storefront's own file (ClickUp z8uq9mq1uk, PIC FE-2 product detail page)
  "css/pack-offer.css": "5111bd11", // this storefront's own file: the canister offer in the Membership Pack hero (ClickUp z8uq9mywgt)
  "css/upgrade-sale.css": "3e3d1b5a", // this storefront's own file (ClickUp z8uq9mnkt3, Upgrade Sale)
  "js/upgrade-sale.js": "f8d430b7", // this storefront's own file (ClickUp z8uq9mnkt3, Upgrade Sale)
  "img/sante-membership-hero-960.webp": "0c5a6f41", // Coach Ed's supplied hero photograph, converted to WebP, trimmed of white margin only (ClickUp z8uq9mnkt3, light redesign)
  "img/sante-membership-hero-1536.webp": "2a88fb27", // Coach Ed's supplied hero photograph, converted to WebP, trimmed of white margin only (ClickUp z8uq9mnkt3, light redesign)
  "img/upgrade-package-a-640.webp": "7eabe949", // Santé product shot (ClickUp z8uq9mnkt3, Upgrade Sale)
  "img/upgrade-package-a-960.webp": "8363aebf", // Santé product shot (ClickUp z8uq9mnkt3, Upgrade Sale)
  "img/upgrade-package-b-640.webp": "e5519e39", // Santé product shot (ClickUp z8uq9mnkt3, Upgrade Sale)
  "img/sante-canister-share-1200x630.jpg": "cdbee545", // the canister product shot centred on white, the share image while the canister pack is on offer (ClickUp z8uq9mywgt)
  "img/sante-canister-shaker-share-1200x630.jpg": "6cfb566b", // the canister and the real shaker centred on white, the share image while the canister pack is on offer (ClickUp z8uq9mywgt)
  "img/upgrade-package-b-960.webp": "1addaa8b", // Santé product shot (ClickUp z8uq9mnkt3, Upgrade Sale)
  "img/sante-canister-shaker-640.webp": "cc8881b8", // the canister product shot and the real shaker photo side by side: the January canister pack (ClickUp z8uq9mywgt)
  "img/sante-canister-shaker-960.webp": "c717e9f0", // the canister product shot and the real shaker photo side by side: the January canister pack (ClickUp z8uq9mywgt)
  "css/pack-home.css": "b9c80a11",
  "css/pack-storefront.css": "808c9f45",
  "js/pack-home.js": "db367a6b",
  "js/contact-form.js": "e1bebee9", // this storefront's own file, not one of the approved TWCinc files
  "css/sante-tokens.css": "0fcc908b", // this storefront's own file: the one Santé green (--sante-green and its hover, dark, tint, ink and highlight tokens), loaded first on every Santé document
  "css/sante-overrides.css": "4c8b036c", // this storefront's own file: the Santé green over the byte-identical TWCinc sheets, loaded after them
  "css/pack-landing.min.css": "e84ee767",
  "css/pack-footer.min.css": "717c64da",
  "css/pack-registration.css": "488877e1",
  "css/pack-dashboard-shell.css": "189c31cc",
  "css/pack-dashboard.css": "877a70b1",
  "css/pack-reviews.css": "92894373", // this storefront's own file: the stars, the order review form and the product page reviews
  "css/pack-shop-orders.css": "ad99690f", // this storefront's own file: the shop order card's photo, unit price and savings row
  "css/pack-focus.css": "ed3a124a", // this storefront's own file: Coach Ed's light-blue focus rule, over the TWCinc sheets
  "css/pack-member-bar.css": "ad95b4bf", // this storefront's own file: the member bar's boxed width, bell, name dropdown, notices panel and dark theme
  "js/pack-member-bar.js": "e1eeecc9", // this storefront's own file: the member bar's dropdowns (user, bell, Earn with Santé), theme switch and bell (loaded in the head)
  "css/pack-member-home.css": "50ee9a51", // this storefront's own file: the Home (v3 redesign), My Membership, Help, the My Purchases list and the More menu
  "js/pack-member-home.js": "fcaf50cc", // this storefront's own file: the Home's Copy button for the tracking number
  "js/pack-phone.js": "8f9f894d",
  "js/signin-country.js": "0282e01f", // the sign-in mobile box's country picker (SIGNIN-COUNTRY-DROPDOWN, ClickUp z8uq9mrr6p)
  "css/signin-country.css": "1f6a6a48", // its colours and layout
  "css/contact-editor.css": "7a271f0f", // the one contact editor's look, the same file as the dash's (CONTACT-PANEL-EDIT, ClickUp z8uq9mtbwh)
  "js/contact-editor.js": "9e2373ab", // the one contact editor, the same file as the dash's (ClickUp z8uq9mtbwh)
  "js/phone-box.js": "6c8d9e3e", // this storefront's own file: the +63 mobile box for forms a script builds (window.NOPhone) and for input[data-pp-phone] (ClickUp z8uq9mqb9a, MOBILE-INPUTS); pack-phone.js stays the TWCinc copy
  "js/pack-otp.js": "08e878d8",
  "js/pack-busy.js": "a96789c9",
  "js/pack-code-timer.js": "b2ed15b7",
  "js/pack-dashboard.js": "582e7cca",
  "js/pack-lock.js": "ca426504", // this storefront's own file: the rejection dialog's script, inline in TWCinc
  "js/pack-nav-toggle.js": "8178357d", // this storefront's own file: the menu button the TWCinc shell wrote as an inline script
  "css/pack-forms.css": "28a3ee6f",
  "css/pack-select.css": "1a6e420f",
  "css/pack-picker.css": "a70e4796", // this storefront's own file: the delivery address picker's field, tabbed panel and ZIP (ClickUp z8uq9mkmwb)
  "img/bg-package.avif": "50416d1b",
  "img/bundle-1.webp": "72508fd0",
  "img/bundle-2.webp": "26805437",
  "img/bundle-3.webp": "e38eb488",
  "img/certifications/biogro-certified-organic.png": "147c9dfc",
  "img/certifications/halal-idcp.png": "b6a42b13",
  "img/certifications/superbrands-philippines-choice.png": "03f8b26e",
  "img/hero-nz-clean-1400.webp": "934eb4d9",
  "img/hero-nz-clean-2000.webp": "6c73488a",
  "img/iqvia-seal.webp": "fd45835a",
  "img/sante-logo-white.webp": "095eff6a",
  "js/pack-select.js": "95c3df0b",
  "js/pack-pay.js": "90cd387b", // the pay page opens the Xendit invoice (ClickUp z8uq9mgkp1)
  "js/pack-return.js": "6f280557", // the return page polls the payment (ClickUp z8uq9mgkp1, z8uq9n1fhm)
  "js/pack-checkout.js": "c384c267", // this storefront's own file: the checkout's inline scripts, moved out (the policy allows none)
  "css/pack-verify.css": "010f10a2",
  "js/pack-address.js": "3ee78ea9",
  "js/pack-username-lc.js": "7e44f05f", // lowercases the Santé username fields as typed (ClickUp z8uq9m92fv)
  "js/pack-details-gate.js": "548fddcf",
  "js/pack-terms-popup.js": "7484a35f", // this storefront's own file: the TWCinc terms popup framed the PDF; this one draws it with PDF.js
  "data/provinces.json": "1926a7f7",
  "data/city-mun.json": "06b39d0d",
  "data/barangays.json": "4f4439a8",
  "css/pack-sms-base.css": "0fcd3c23", // this storefront's own file: the dash tokens and shared pieces under .sms-app (distributor SMS Marketing, ClickUp z8uq9mn1rd)
  "css/pack-sms.css": "0337f98b", // this storefront's own file: the ported dash Inbox, Bulk SMS and Schedule SMS look (inbox.css)
  "css/pack-contacts.css": "4d244dd0", // this storefront's own file: the ported dash Contacts look (contacts.css)
  "js/sms-dash.js": "a5a0d3f1", // this storefront's own file: the NODash the ported scripts call (proxy, toast)
  "js/quick-reply.js": "d837a66d", // the same file as apps/dash inbox-sms-quick.js: the SMS quick reply templates (ClickUp z8uq9mtbu8)
  "js/sms-compose.js": "4a7b11f8", // ported from apps/dash inbox-sms.js: New SMS to a contact
  "js/sms-bulk.js": "baca350d", // ported from apps/dash inbox-bulk.js
  "js/sms-schedule.js": "0eea93db", // ported from apps/dash inbox-schedule.js
  "js/sms-contacts.js": "81bee158", // ported from apps/dash contacts.js
  "js/sms-inbox.js": "556091cd", // ported from apps/dash inbox.js, SMS Marketing mode only
  "js/sms-boot.js": "027d485f", // this storefront's own file: opens the screen the page carries
  "css/pack-education.css": "f135d7db", // this storefront's own file: the member Product education pages (ClickUp z8uq9mn2c9)
  "css/pack-store-orders.css": "7092a2da", // this storefront's own file: the ported dash Orders look (pack-orders.css, shop-orders.css, registrations.css) under .sms-app (ClickUp z8uq9mptz0, S1 of the sales menus)
  "css/pack-combo.css": "8db64a36", // the house dropdown (select()+combo()) moved out of pack-store-orders.css, shared by the owner pages and the Command Center (ClickUp z8uq9m92fv, media form fix round)
  "css/pack-file.css": "19f4775e", // the dash upload button (file-selector-button) for the Command Center file inputs (ClickUp z8uq9m92fv, media form fix round)
  "css/pack-store-media.css": "4b964ac6", // ported from apps/dash media.css, scoped to .ml-root: the Command Center Media Library (ClickUp z8uq9m92fv, step 2c)
  "js/store-tus.js": "9d785e0c", // ported from apps/dash tus.js: the TUS upload to Bunny Stream, for the Command Center Media Library (ClickUp z8uq9m92fv, step 2c)
  "js/store-media.js": "ce1ada92", // ported from apps/dash media.js: window.NOStoreMedia, the Command Center Media Library (ClickUp z8uq9m92fv, step 2c)
  "js/store-boot.js": "70fcebfd", // this storefront's own file: the Orders page start (ClickUp z8uq9mptz0)
  "js/store-payment-problems.js": "1e95552b", // this storefront's own file: the owner's Payment problems notice and panel on the Orders page (ClickUp z8uq9mqbda)
  "js/store-pack-orders.js": "6ec00d4e", // ported from apps/dash pack-orders.js: the owner's Package Orders (ClickUp z8uq9mptz0)
  "js/store-shop-orders.js": "6425c1d1", // ported from apps/dash shop-orders.js: the owner's Product Orders (ClickUp z8uq9mptz0)
  "css/pack-store-contacts.css": "0075420e", // this storefront's own file: the ported dash Contacts look (contacts.css) under .sms-app, for the store owner's Store Contacts (ClickUp z8uq9mpu7e, S2 of the sales menus)
  "js/store-contacts.js": "2e767299", // ported from apps/dash contacts.js: the store owner's Store Contacts (ClickUp z8uq9mpu7e)
  "js/store-contacts-boot.js": "3ad72177", // this storefront's own file: starts Store Contacts (ClickUp z8uq9mpu7e)
  "css/pack-store-distributors.css": "0e3415a5", // ported from apps/dash distributors.css: the Legacy Distributor tab of Store Contacts (ClickUp z8uq9mpu7e)
  "js/store-distributors.js": "974d799e", // ported from apps/dash distributors.js: the Legacy Distributor menu item of the Partnership page (ClickUp z8uq9mpu7e; z8uq9mq99c)
  "data/distributors-sample.csv": "98454dcb", // the sample CSV of the Legacy Distributor upload (apps/dash samples/distributors-sample.csv)
  "js/store-activation-cards.js": "e5b70776", // the activation card box and the Activation cards pop-up (ClickUp z8uq9n2utk)
  "js/store-registrations.js": "2225663c", // ported from apps/dash registrations.js: Registrations (ClickUp z8uq9mptz0)
  "js/store-training.js": "406f4a6d", // ported from apps/dash training.js: the store owner's Training editor in the Command Center (ClickUp z8uq9m92fv, 2b)
  "css/pack-store-training.css": "671b5068", // ported from apps/dash training.css (tr-* renamed te-*): the Training editor look (ClickUp z8uq9m92fv, 2b)
  "js/tus.js": "9d785e0c", // the same file as apps/dash tus.js: the TUS upload client for a lesson video (ClickUp z8uq9m92fv, 2b)
  "css/pack-store-inbox.css": "d1c9ee6b", // this storefront's own file: the room for the Partnership tab strip above the Inbox (ClickUp z8uq9mpu7f, S3 of the sales menus)
  "js/store-inbox.js": "855a4b06", // ported from apps/dash inbox.js: the store owner's Store Inbox (ClickUp z8uq9mpu7f); + the "email" mode of Email Marketing (ClickUp z8uq9mrxen) and the "messenger" mode (ClickUp z8uq9myugw)
  "js/store-inbox-comments.js": "7d801c1f", // ported from apps/dash inbox-comments.js: the Facebook comment detail of the Store Inbox (ClickUp z8uq9mpu7f)
  "js/store-inbox-boot.js": "b18ac509", // this storefront's own file: starts the Inbox, through the platform tabs of store-inbox-hub.js (ClickUp z8uq9mpu7f, z8uq9mrxen)
  "js/store-inbox-hub.js": "c4260180", // this storefront's own file: the owner's Inbox, the platform tabs SMS | Email | Messenger over store-inbox.js (ClickUp z8uq9mrxen, EMAIL-MARKETING-DECISIONS, z8uq9myugw)
  "js/store-email-compose.js": "d42607a6", // this storefront's own file: the New email screen of the email Inbox (ClickUp z8uq9mrxen)
  "js/store-email-bulk.js": "b8ea7f1d", // this storefront's own file: the Bulk tab of Email Marketing and the compose form it shares with Schedule (ClickUp z8uq9mrxen)
  "js/store-email-schedule.js": "5f856adf", // this storefront's own file: the Schedule tab of Email Marketing (ClickUp z8uq9mrxen)
  "js/store-email.js": "bb5a7f7a", // this storefront's own file: the Email Marketing page shell (tabs, probe, sender, Setting) (ClickUp z8uq9mrxen)
  "js/store-email-boot.js": "3d82679a", // this storefront's own file: starts Email Marketing (ClickUp z8uq9mrxen)
  "css/pack-store-email.css": "bf81cdbb", // this storefront's own file: the subject, From line, Setting form and tab strip of Email Marketing and the Inbox (ClickUp z8uq9mrxen)
  "js/store-sms-boot.js": "fd4d458f", // this storefront's own file: starts Store SMS; an old Inbox address goes to the Inbox page (ClickUp z8uq9mpued, z8uq9mrxen)
  "js/store-sms.js": "08cef0db", // this storefront's own file: the Store SMS page shell (tabs Bulk, Schedule, Setting, probe, helpers) around the two ported screens (ClickUp z8uq9mpued, z8uq9mrxen)
  "js/store-sms-schedule.js": "fcb0a417", // ported from apps/dash inbox-schedule.js: the Schedule SMS screen of the store owner's Store SMS (ClickUp z8uq9mpued)
  "js/store-sms-bulk.js": "a2f3ce26", // ported from apps/dash inbox-bulk.js: the Bulk SMS screen of the store owner's Store SMS (ClickUp z8uq9mpued)
  "js/store-sms-text.js": "715fe75d", // ported from apps/dash inbox-sms.js: the Text (SMS) pieces and the New SMS screen of the store owner's SMS Marketing (ClickUp z8uq9mpxgr, FIX-2 G4)
  "js/sms-settings.js": "8d1a6ef7", // this storefront's own file: the distributor's SMS Marketing Settings tab, their own phone card (ClickUp z8uq9mqqqe, DIST-OWN-PHONE)
  "css/pack-store-sms.css": "773ac9fa", // this storefront's own file: the room for the Partnership tab strip above Store SMS and its SMS Settings line (ClickUp z8uq9mpued, S4 of the sales menus)
  "css/pack-store-prospects.css": "03713754", // this storefront's own file: the ported dash Prospect List look (journey.css) under .sms-app (ClickUp z8uq9mpu7g, S5 of the sales menus)
  "js/store-prospects.js": "858a2759", // ported from apps/dash journey.js: the owner's Prospect List (ClickUp z8uq9mpu7g)
  "js/store-prospects-boot.js": "30426bdc", // this storefront's own file: starts the Prospect List (ClickUp z8uq9mpu7g)
  "js/order-address.js": "b8e992be", // this storefront's own file: the Add shipping details form of the store Orders and the member's Sales, built on the address picker (ClickUp z8uq9mq7zw)
  "js/order-contact.js": "121aea0f", // this storefront's own file: the Update form for an order's buyer email and mobile (ClickUp z8uq9mq7zw, ORDERS-LOCAL-FEEDBACK-5)
  "js/member-sales.js": "2ee28aff", // this storefront's own file: a member's read-only Orders, the sales they closed (ClickUp z8uq9mq7zw, R-F5)
  "js/store-settings-business.js": "3ced2001", // this storefront's own file: Command Center > Store Settings > Business, ported from the dash's business.js (ClickUp z8uq9m92fv, step 2d)
  "js/store-settings-payments.js": "faeea31d", // this storefront's own file: Command Center > Store Settings > Payments, ported from the dash's payments.js (ClickUp z8uq9m92fv, step 2d)
  "js/store-settings-sante.js": "e49156a6", // this storefront's own file: Command Center > Store Settings > Business, the Santé Username row, ported from the dash's sante.js (ClickUp z8uq9m92fv, step 2d)
  "js/store-settings-shop.js": "da1edde4", // this storefront's own file: Command Center > Store Settings > Business, the Shop settings card, ported from the dash's shop-settings.js (ClickUp z8uq9m92fv, step 2d)
  "js/cropper.min.js": "6290a3fa", // Cropper.js v1.6.2 (MIT), the copy the dash self-hosts, for the payment account QR crop (ClickUp z8uq9m92fv, step 2d), self-hosted so script-src stays 'self'
  "css/cropper.min.css": "23679f55", // Cropper.js v1.6.2 stylesheet, the dash's copy (ClickUp z8uq9m92fv, step 2d)
  "js/store-settings.js": "59811378", // this storefront's own file: Command Center > Store Settings, the Business and Payments tabs (ClickUp z8uq9m92fv, step 2d)
  "css/pack-store-settings.css": "0de4be29", // this storefront's own file: the dash's Business and Payments settings look under .sms-app (ClickUp z8uq9m92fv, step 2d)
  "js/owner-dash.js": "c192958f", // this storefront's own file: the NOOwner shim the owner screens call (ClickUp z8uq9mpr5g, S0 of the sales menus)
  "data/contacts-sample.csv": "4dd3ccbe", // the sample CSV of the Contacts upload
  // Member Home v3 corrections 1 (ClickUp z8uq9mgmjg): Coach Ed's four category photos (800px) and the brown parcel (400px, with alpha)
  "img/dash-category-barley-essentials.webp": "66454c47",
  "img/dash-category-daily-wellness.webp": "8dd1531f",
  "img/dash-category-coffee-beverages.webp": "2e3449e4",
  "img/dash-category-explore-range.webp": "520a5c1f",
  "img/dash-parcel-brown-box.webp": "ee40c908",
  "img/order-summary-pack-640.webp": "66a9cf4a",
  "img/order-summary-pack-960.webp": "46396612",
  "img/about/about-1.webp": "7bebaeeb",
  "img/about/about-2.webp": "8d3ec232",
  "img/about/about-3.webp": "f4e28038",
  "img/about/about-4.webp": "bc975708",
  "img/reels/reel-d49a0f2e.jpg": "b34a294d",
  "img/reels/reel-d7e40dca.jpg": "373da1c2",
  "img/reels/reel-41271ba0.jpg": "f77bdf0e",
  "img/reels/reel-d9de4a51.jpg": "69a5a925",
  "img/reels/reel-54990aa4.jpg": "3b642baf",
  "img/reels/reel-1.jpg": "cf79141a",
  "js/pack-visit.js": "88a1f790", // this storefront's own file: the landing page visitor ref and the video marks (ClickUp z8uq9mfw14)
  "js/lesson-watch.js": "f5096291", // this storefront's own file: the member lesson page's watch progress and live completion (ClickUp z8uq9mhbhd, CP-1 R2)
  "js/player.min.js": "48c4f991", // Player.js v0.0.11 (embedly, MIT), the copy TWCinc ships, self-hosted so script-src stays 'self'
  "js/funnel-player.js": "9bd18b27", // this storefront's own file: the funnel's video player (bunny(), muted autoplay + green play button) shared by the landing page, the Academy lesson player and the Command Center lesson preview (ClickUp z8uq9mvgjp)
  "js/pack-landing.js": "8672e0a3", // this storefront's own file: the landing page's inline script, moved out (the policy allows none)
  "js/pack-policy-popup.js": "9d957133",
  "img/navbar-logo.webp": "c9c6702a",
  "img/sante-share-1200x630.jpg": "d576a824", // this storefront's own file: the share image (og:image, twitter:image) of the home and the landing page (ClickUp z8uq9mh8n9)
  "img/live4more-share-1200x630.jpg": "6bbeb550", // this storefront's own file: Coach Ed's own share image for the Live4More stores only (ClickUp z8uq9mhbcq, ruling 1100430000604741)
  "img/twc-dashboard-share-1200x630.jpg": "cf64c542", // this storefront's own file: Coach Ed's own dashboard link preview image, scaled to 1200 wide with 1 edge row repeated above and below, the share image of the TWC member site's sign-in page (ClickUp z8uq9myu5g)
  "img/upgrade-sale-share-1200x630.jpg": "d3fda744", // this storefront's own file: Coach Ed's Upgrade Sale banner padded to 1.91:1 with its own edge colours, the share image of /funnel/upgrade-sale/ on every host (ClickUp z8uq9mpjx8)
  "img/sante-apple-touch-icon-180.png": "b7f52c18", // this storefront's own file: the apple-touch-icon, the Santé S on white
  "img/sante-app-store-icon.png": "bd21c338", // this storefront's own file: the Santé Mobile App icon cropped from Coach Ed's App Store listing screenshot (corners transparent), on the Santé app popup's app card (ClickUp z8uq9mwzz3, TWC-HOME-FIX-7)
  "img/app-icon-192.png": "e3f71ce1", // this storefront's own file: the installable app icon 192, made from the TWC team icon (ClickUp z8uq9mte70, TWCAKO-TEAM-SITE)
  "img/app-icon-512.png": "a2408237", // this storefront's own file: the installable app icon 512, made from the TWC team icon (ClickUp z8uq9mte70, TWCAKO-TEAM-SITE)
  "img/app-icon-maskable-512.png": "482e6e37", // this storefront's own file: the maskable app icon, art inside the 80% safe zone on white, made from the TWC team icon (ClickUp z8uq9mte70, TWCAKO-TEAM-SITE)
  "img/app-icon-180.png": "ba8507d5", // this storefront's own file: the app's apple-touch icon, made from the TWC team icon (ClickUp z8uq9mte70, TWCAKO-TEAM-SITE)
  "css/pwa-offline.css": "7a1207e0", // this storefront's own file: the offline page (ClickUp z8uq9mte70)
  "css/pwa.css": "d67153eb", // this storefront's own file: the install menu item and update notice (ClickUp z8uq9mte70)
  "js/pwa.js": "ddaf53ae", // this storefront's own file: worker registration, update notice, install prompt (ClickUp z8uq9mte70)
  "img/app-launch-1125x2436.png": "1348fc81", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-1170x2532.png": "ddd4ee23", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-1179x2556.png": "a407f8bc", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-1206x2622.png": "cab8587e", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-1242x2688.png": "3a157ef1", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-1284x2778.png": "1402e63a", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-1290x2796.png": "b6282bfa", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-1320x2868.png": "1e3cdfea", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-750x1334.png": "378bd865", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/app-launch-828x1792.png": "52b0dded", // this storefront's own file: the iPhone launch image, the TWC primary logo centred on white (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "js/app-loader.js": "1d5b62a5", // this storefront's own file: the installed app's loading screen (ClickUp z8uq9mte70, TWC-APP-LOADING-SCREEN)
  "img/sante-favicon-32.png": "c417ab3c", // this storefront's own file: the favicon, the Santé S on white
  "img/fda-philippines.png": "ee97c331",
  "img/category_barley.png": "595b18ab",
  "img/category_drinks.png": "4f45e145",
  "img/category_essential.png": "7d7a7947",
  "img/category_beauty.png": "13a6b0f0",
  "img/about_1.png": "0157eac1",
  "img/about_2.png": "ad6f62ec",
  "img/about_3.png": "034252eb",
  "img/about_4.png": "4f6fcb39",
  "img/blog_1.png": "c2362ffc",
  "img/blog_2.png": "559075d2",
  "img/blog_3.png": "ba6adeb3",
  "img/category_barley.webp": "1913a511",
  "img/category_drinks.webp": "6659b3a5",
  "img/category_essential.webp": "032d1772",
  "img/category_beauty.webp": "e50e284a",
  "img/about_1.webp": "789fd579",
  "img/about_2.webp": "eb05a0ce",
  "img/about_3.webp": "07f4632f",
  "img/about_4.webp": "a903b606",
  "img/about_bg.webp": "6d5189a8",
  "img/blog_1.webp": "99d5623c",
  "img/blog_2.webp": "6870f46a",
  "img/blog_3.webp": "cc22ea9b",
  "css/pack-media.css": "4b7c0d27", // this storefront's own file: the member Media Library (filter rail, grid, drawer, preview popup)
  "js/pack-media.js": "1ceff7c8", // this storefront's own file: the Media Library's drawer, Copy caption, preview popup and in-place "Load 12 more"
  "css/pack-partnership.css": "b0e1b1b1", // this storefront's own file: Partner HQ (rank hero, tabs, tables, academy, media strip), after TWCinc partnership.css
  "js/pack-partnership.js": "d4fcf354", // this storefront's own file: Partner HQ tabs, table search and chips, Copy link, after TWCinc partnership.js
  "css/pic-base.css": "4f16140c", // this storefront's own file: the Product Information Center shared tokens, cards and focus (ClickUp z8uq9mq1uj, PIC FE-1)
  "css/pic-shell.css": "6ffa6f83", // this storefront's own file: the PIC-local copy of the Partnership shell (hero, menu, card head, filter row), scoped under .pic-ps (ClickUp z8uq9mq4uw, PIC FE-5)
  "css/pic-catalog.css": "6d5c7c5e", // this storefront's own file: the Product Information Center catalog page (ClickUp z8uq9mq1uj, PIC FE-1)
  "js/pic-catalog.js": "3415dd2d", // this storefront's own file: the catalog's sort dropdown submit and loading state (ClickUp z8uq9mq1uj, PIC FE-1)
  "css/chat-widget.css": "dfbc96cc", // this storefront's own file: the website chat launcher and panel (G3 PR3)
  "js/chat-widget.js": "149e34b6", // this storefront's own file: the website chat widget (G3 PR3; src/lib/chat-flow.ts)
  "css/pack-purchases.css": "41c6a35d", // this storefront's own file: My Purchases, the membership card and the purchase timeline (TWCinc purchases.css, Santé theme)
  "css/pack-account.css": "d8caab32", // this storefront's own file: the member Account Settings page (ClickUp z8uq9mpgyw)
  "js/pack-contact.js": "af962ae1", // this storefront's own file: the Contact & Security flow of Account Settings, testable without a browser (ClickUp z8uq9mpqx9)
  "js/pack-account.js": "bca7aa31", // this storefront's own file: the Account Settings modals and photo crop (ClickUp z8uq9mpgyw)
  "css/pack-receipt.css": "fced60f2", // this storefront's own file: the My Purchases receipt modal, after TWCinc purchases.css mp-rc (ClickUp z8uq9mpxgr)
  "js/pack-purchases.js": "011b497c", // this storefront's own file: My Purchases (one View Details open, no ring after a click, Pay buttons, the unpaid orders' refresh; MYPURCHASES-ORDER-CARDS, ClickUp z8uq9mwhfr)
  "js/pack-receipt.js": "ec29e8c9", // this storefront's own file: the My Purchases receipt modal script, after TWCinc purchases.js (ClickUp z8uq9mpxgr)
  "js/meta-pixel.js": "1f1c4d5c", // this storefront's own file: the tracking notice and the Meta Pixel (home, landing, checkout; src/lib/meta.ts)
  "js/shop-order.js": "daddffa5", // this storefront's own file: the Affiliate Shop one-page order builder (after TWCinc commerce.js)
  "css/shop.css": "b2e98ee2", // this storefront's own file: the Affiliate Shop and My orders (LEGACY-AFFILIATES-AND-AFFILIATE-SHOP part B)
  "css/store-pim.css": "35ebc158", // ported from apps/dash pim.css: the Product Information editor look (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-api.js": "8ae2eceb", // ported from apps/dash pim/pim-api.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-app.js": "9db84d57", // ported from apps/dash pim/pim-app.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-controls.js": "16989778", // ported from apps/dash pim/pim-controls.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-dash.js": "2864ab14", // this storefront's own file: the bridge and the Command Center module contract of Product Information (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-editor.js": "e7bb6a3f", // ported from apps/dash pim/pim-editor.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-fields.js": "687e5b6d", // ported from apps/dash pim/pim-fields.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-groups.js": "9efdb3fa", // ported from apps/dash pim/pim-groups.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-kit.js": "ccd1bf8b", // ported from apps/dash pim/pim-kit.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-lib-links.js": "578f2070", // ported from apps/dash pim/pim-lib-links.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-lib-media.js": "4494b4dc", // ported from apps/dash pim/pim-lib-media.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-video.js": "e7f0d933", // ported from apps/dash pim-video.js: the Add a video file upload (tus to the store's Bunny Stream library), Command Center 2f (ClickUp z8uq9m92fv)
  "js/store-pim-lib-schema.js": "9b0f5623", // ported from apps/dash pim/pim-lib-schema.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-lib-screens.js": "0896dd5a", // ported from apps/dash pim/pim-lib-screens.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-lib-thumbs.js": "eb5bf264", // ported from apps/dash pim/pim-lib-thumbs.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-lists.js": "89139c01", // ported from apps/dash pim/pim-lists.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-preview.js": "73f31edc", // ported from apps/dash pim/pim-preview.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-review.js": "41f97ad8", // ported from apps/dash pim/pim-review.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-screens.js": "de10b261", // ported from apps/dash pim/pim-screens.js (Command Center 2f, ClickUp z8uq9m92fv)
  "js/store-pim-wire.js": "a11f2de2", // ported from apps/dash pim/pim-wire.js (Command Center 2f, ClickUp z8uq9m92fv)
  "css/pack-store-overview.css": "be4b40cd", // this storefront's own file: the ported dash Overview look (ov-* rules) under .sms-app (ClickUp z8uq9m92fv, Command Center step 2e)
  "js/store-overview.js": "374198f5", // ported from apps/dash dashboard.js: the owner's Overview in the Command Center (ClickUp z8uq9m92fv, step 2e)
};

export const ASSET_BASE = "/assets/sante/";

export function assetVersions(): Readonly<Record<string, string>> {
  return VERSIONS;
}

/** The address picker's barangay address: one small file per city, "/assets/sante/data/barangays/{code}.json?v=...". The script swaps {code}
    for the city's slug (its mun_code with every run of other characters as "_"). The files are cut from data/barangays.json by
    scripts/split-barangays.mjs before dev, test and build, and the version is that source file's, so a data change busts them all. */
export function barangaysUrl(): string {
  return asset("data/barangays.json").replace("data/barangays.json?v=", "data/barangays/{code}.json?v=");
}

/** "/assets/sante/css/pack-home.css?v=1a2b3c4d". An unlisted path is a programming error. */
export function asset(path: string): string {
  const version = VERSIONS[path];
  if (!version) throw new Error(`No such storefront asset: ${path}`);
  return `${ASSET_BASE}${path}?v=${version}`;
}
