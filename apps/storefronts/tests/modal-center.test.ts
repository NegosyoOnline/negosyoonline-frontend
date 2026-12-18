import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

/* MODAL-VERTICAL-CENTER (Coach Ed, 2026-12-18, task z8uq9mw4py): every popup is centred, vertically and horizontally, at every width. No bottom sheets. */
const APPS = path.join(import.meta.dirname, "..", "..");
const FILES = [
  "storefronts/public/assets/sante/css/pack-store-distributors.css", "storefronts/public/assets/sante/css/contact-editor.css", "storefronts/public/assets/sante/css/pack-store-contacts.css",
  "storefronts/public/assets/sante/css/pack-storefront.css", "storefronts/public/assets/sante/css/pack-receipt.css", "storefronts/public/assets/sante/css/pack-forms.css",
  "storefronts/public/assets/sante/css/pack-sms-base.css", "storefronts/public/assets/sante/css/shop.css",
  "dash/public/assets/css/distributors.css", "dash/public/assets/css/contact-editor.css", "dash/public/assets/css/contacts.css", "dash/public/assets/css/journey.css", "dash/public/assets/css/dash.css",
];
const css = (f: string) => readFileSync(path.join(APPS, f), "utf8");

test("no popup is a bottom sheet: no flex-end overlay, no 16px 16px 0 0 dialog, no slide-up", () => {
  const sheetRules = [
    /\.ds-dlg-back\s*\{[^}]*(align-items:\s*flex-end|padding:\s*0)/,
    /\.ce-overlay\s*\{[^}]*align-items:\s*flex-end/,
    /\.ce-sheet\s*\{[^}]*0 0;/,
    /\.ct-overlay\.ct-sheet\s*\{[^}]*place-items:\s*end/,
    /\.sf-addr-modal\s*\{[^}]*align-items:\s*flex-end/,
    /\.sf-addr-card\s*\{[^}]*16px 16px 0 0/,
    /\.sf-addr-handle\s*\{\s*display:\s*block/,
    /\.jr-overlay\s*\{[^}]*align-items:\s*flex-end/,
    /\.ds-dlg\s*\{[^}]*16px 16px 0 0/,
    /dialog\.sheet\s*\{[^}]*bottom:\s*0/,
    /sheet-up/,
    /\.mp-rcm-dialog\s*\{[^}]*[;{ ]height:\s*100%/,
    /\.ce-overlay\s*\{[^}]*align-items:\s*flex-start/,
    /\.ob-modal-backdrop\s*\{[^}]*align-items:\s*flex-start/,
    /\.ct-overlay[^{]*\{[^}]*place-items:\s*start center/,
    /\.ce-body\s*\{[^}]*overflow:\s*visible/,
    /\.pp-agr-dlg\s*\{[^}]*100dvh;\s*margin:\s*0/,
  ];
  for (const f of FILES) for (const re of sheetRules) assert.doesNotMatch(css(f), re, `${f}: ${re}`);
});

test("at phone width the popups keep full rounded corners, a 16px overlay padding and scroll inside", () => {
  for (const f of ["storefronts/public/assets/sante/css/pack-store-distributors.css", "dash/public/assets/css/distributors.css"]) {
    assert.match(css(f), /\.ds-dlg-back \{ padding: 16px; \}/, f);
    assert.match(css(f), /\.ds-dlg \{ width: 100%; max-height: calc\(100vh - 32px\); max-height: calc\(100dvh - 32px\); border-radius: 16px; overflow-y: auto; \}/, f);
  }
  assert.match(css("storefronts/public/assets/sante/css/pack-storefront.css"), /\.sf-addr-modal \{ padding: 16px; \}[^]*\.sf-addr-card \{ max-width: none; max-height: calc\(100dvh - 32px\); border-radius: 16px; \}/);
  assert.match(css("dash/public/assets/css/journey.css"), /\.jr-overlay \{ padding: 16px; \}/);
  assert.match(css("dash/public/assets/css/dash.css"), /dialog\.sheet \{ position: fixed; inset: 0;[^}]*margin: auto;[^}]*border-radius: 16px;/);
  for (const f of ["storefronts/public/assets/sante/css/contact-editor.css", "dash/public/assets/css/contact-editor.css"]) assert.match(css(f), /\.ce-sheet \{ max-height: calc\(100dvh - 32px\); \}/, f);
});
