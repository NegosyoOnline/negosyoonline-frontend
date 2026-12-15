/* Upload J&T tracking shows a blocking "uploading" pop-up (Coach Ed, 2026-12-16): the same shell() pop-up, no way to dismiss it while the request runs,
   the result replaces its content in place, an error is shown in it, and the list, cards and KPIs reload. Source-level checks on the script and its CSS. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const pack = readFileSync(path.join(PUBLIC, "js", "store-pack-orders.js"), "utf8");
const css = readFileSync(path.join(PUBLIC, "css", "pack-store-orders.css"), "utf8");
const upload = pack.slice(pack.indexOf("function uploadJnt("), pack.indexOf("/* Delivery status file"));

test("the pop-up opens as soon as a valid file is chosen, after the type and size checks", () => {
  const i = upload.indexOf("var sx = jntBusy(b)");
  assert.ok(i > upload.indexOf("That is not the J&T file") && i > upload.indexOf("That file is too large"));
  assert.ok(upload.indexOf("jntBusy(b)") < upload.indexOf('fetch(D.url("/jnt-tracking/")'));
});

test("the busy pop-up has the wording, a spinner, dialog state and cannot be dismissed", () => {
  assert.match(upload, /Uploading J&T tracking… Updating orders, please don't close this page\./);
  assert.match(upload, /sx\.title\("J&T tracking upload", true\)/);
  assert.match(upload, /"po-spin"/);
  assert.match(upload, /aria-busy/);
  assert.match(upload, /setAttribute\("role", "status"\)/);
  assert.match(upload, /querySelector\("\.po-x"\)/); // the X is removed while busy
  assert.match(upload, /document\.addEventListener\("keydown", keys, true\)/); // capture phase: before shell()'s own Escape handler
  assert.match(upload, /e\.key === "Escape"/);
  assert.match(upload, /stopImmediatePropagation/);
  assert.doesNotMatch(upload, /po-overlay/); // no backdrop click
});

test("the buttons stay disabled while the request runs and are re-enabled when it ends", () => {
  assert.match(upload, /b\.disabled = true;[^\n]*sibs\.forEach\(function \(n\) \{ n\.disabled = true; \}\)/);
  assert.match(upload, /function finish\(\) \{ sx\.unlock\(\); b\.disabled = false;/);
});

test("OK replaces the content of the same pop-up and reloads the list; Close reloads again", () => {
  assert.match(upload, /reloadList\(token, true\); jntResult\(data, b, sx\)/);
  assert.match(upload, /function jntResult\(data, opener, sx0\) \{\s*var sx = sx0 \|\| shell\(opener\)/);
  assert.match(upload, /btn\("Close", "no-btn-primary", function \(\) \{ sx\.close\(true\); reloadList\(token, true\); \}\)/);
  assert.match(upload, /orders marked Shipped/);
});

test("an error is shown in the same pop-up as a red message with a Close button; 401 still goes to /", () => {
  assert.match(upload, /jntFail\(sx, b, e && typeof e\.message === "string"/);
  assert.match(upload, /We could not reach the server\. Please check your connection and try again\./);
  assert.match(upload, /var p = h\("p", "po-error po-jnt-error", message\); p\.setAttribute\("role", "alert"\)/);
  assert.match(upload, /location\.replace\("\/"\)/);
  assert.doesNotMatch(upload, /D\.toast\("That did not work"/);
});

test("the spinner has its own CSS, still under reduced motion", () => {
  assert.match(css, /\.sms-app \.po-spin\{[^}]*animation:po-spin/);
  assert.match(css, /@keyframes po-spin/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.sms-app \.po-spin/);
});

test("the focused busy dialog shows no ring (K6: no ring on containers)", () => {
  assert.match(css, /\.sms-app \.po-dialog\[tabindex="-1"\]:focus,\.sms-app \.po-dialog\[tabindex="-1"\]:focus-visible\{outline:none;box-shadow:none\}/);
});

test("the error message text is red (the page's danger token), scoped to this pop-up", () => {
  assert.match(css, /\.sms-app \.po-dialog p\.po-jnt-error\{color:var\(--err-h\)\}/);
});
