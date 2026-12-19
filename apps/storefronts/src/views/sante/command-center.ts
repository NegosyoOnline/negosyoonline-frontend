/* The Command Center, /dashboard/command-center/ (ClickUp z8uq9m92fv, step 2a; Coach Ed, 2026-12-15, screenshot of the TWC member dash Partnership menu): a main menu for the store owner only,
   so the owner need not log in to a second dashboard (dash.negosyoonline.com) to update the website. It is drawn in the same frame as Partnership (a vertical menu and a body; no rank hero),
   with the six items in Coach Ed's order. In this step only Legacy Subscribers has content (moved here from the Partnership menu); the others say they are coming. Later steps (2b-2f) fill them. */
import { html, type Markup } from "../../lib/html.ts";
import { asset } from "../../lib/assets.ts";
import { I, SVG, cardHead } from "./partnership.ts";
import { PIM_SCRIPTS, PIM_STYLES } from "./command-center-pim.ts";
import { storeOrdersContent } from "./owner.ts";

export { COMMAND_CENTER_PATH } from "./member.ts";
export const COMING_SOON = "Coming soon in your Command Center.";

/** The seven items: Coach Ed's six in his order, and the store Orders (ORDERS-MENU, Coach Ed 2026-12-19: the Orders menu moved under the Command Center) after Overview. Legacy Subscribers shows only for the one account the backend allows. */
export const COMMAND_CENTER_ITEMS = [
  { key: "overview", label: "Overview", icon: "target", sub: "Your store at a glance" },
  { key: "orders", label: "Orders", icon: "orders", sub: "Your store's orders" },
  { key: "training", label: "Academy", icon: "cap", sub: "Your store's Academy" },
  { key: "media", label: "Media Library", icon: "photo", sub: "Your store's photos and videos" },
  { key: "product-information", label: "Product Information", icon: "sliders", sub: "Your store's product details" },
  { key: "legacy", label: "Legacy Subscribers", icon: "users", sub: "A legacy TWC list, not the official distributor list" },
  { key: "store-settings", label: "Store Settings", icon: "sliders", sub: "Your store's settings" },
] as const;
export type CommandCenterKey = (typeof COMMAND_CENTER_ITEMS)[number]["key"];

/** The items this account sees: everything, except Legacy Subscribers unless `legacy`. */
export const commandCenterItems = (legacy: boolean) => COMMAND_CENTER_ITEMS.filter((i) => legacy || i.key !== "legacy");
/** The item the page opens on: always Overview (Coach Ed, 2026-12-16, H69-FIX-1), also for the account that may see Legacy Subscribers; #legacy still deep-links to it. */
export const commandCenterDefault = (_legacy?: boolean): CommandCenterKey => "overview";

/* The screens of steps 2b-2f plug in here, one slot per item (a comment line between the slots keeps parallel edits from conflicting in git). A registered item is drawn as a card holding an empty
   panel, #phq-KEY-panel; js/pack-partnership.js calls window[global].mount(panel, { D: window.NOOwner }) when the item opens and .unmount() when another opens, and the page loads the module's scripts and styles.
   An item with no module keeps the Coming soon card. */
export type CcModule = { global: string; scripts: readonly string[]; styles: readonly string[] };
export const CC_MODULES: Partial<Record<CommandCenterKey, CcModule>> = {
  // 2e Overview
  overview: { global: "NOStoreOverview", scripts: ["js/store-overview.js"], styles: ["css/pack-store-overview.css"] },
  // 2b Academy (key "training" kept)
  training: { global: "NOStoreTraining", scripts: ["js/tus.js", "js/funnel-player.js", "js/store-training.js"], styles: ["css/pack-file.css", "css/pack-store-training.css"] },
  // 2c Media Library
  media: { global: "NOStoreMedia", scripts: ["js/cropper.min.js", "js/store-tus.js", "js/store-media.js"], styles: ["css/cropper.min.css", "css/pack-combo.css", "css/pack-file.css", "css/pack-store-media.css"] },
  // 2f Product Information
  "product-information": { global: "NOStorePim", scripts: PIM_SCRIPTS, styles: PIM_STYLES },
  // 2d Store Settings
  "store-settings": { global: "NOStoreSettings", scripts: ["js/cropper.min.js", "js/store-settings-business.js", "js/store-settings-sante.js", "js/store-settings-shop.js", "js/store-settings-payments.js", "js/store-settings.js"], styles: ["css/cropper.min.css", "css/pack-file.css", "css/pack-store-settings.css"] },
};

/** The scripts and sheets of every registered module, each once, in item order. */
export function ccModuleAssets(modules: Partial<Record<CommandCenterKey, CcModule>> = CC_MODULES): { scripts: string[]; styles: string[] } {
  const found = COMMAND_CENTER_ITEMS.map((i) => modules[i.key]).filter((m): m is CcModule => m !== undefined);
  return { scripts: [...new Set(found.flatMap((m) => m.scripts))], styles: [...new Set(found.flatMap((m) => m.styles))] };
}

function moduleSection(key: CommandCenterKey, label: string, icon: string, sub: string, on: boolean, m: CcModule): Markup {
  return html`<div id="phq-sec-${key}" class="phq-sec" data-phq-sec="${key}" data-cc-mount="${m.global}"${on ? "" : html` hidden`}>
  <section class="phq-card phq-store">${cardHead(icon, label, sub)}
  <div class="sms-app" id="pp-dash-${key}"><div id="phq-${key}-panel"></div></div>
  </section></div>`;
}

function comingSoon(key: CommandCenterKey, label: string, icon: string, sub: string, on: boolean): Markup {
  return html`<div id="phq-sec-${key}" class="phq-sec" data-phq-sec="${key}"${on ? "" : html` hidden`}>
  <section class="phq-card">${cardHead(icon, label, sub)}<p class="phq-empty" data-phq="cc-soon">${COMING_SOON}</p></section></div>`;
}

/* Legacy Subscribers (ClickUp z8uq9mq99c; moved here from the Partnership menu): the same screen, drawn by js/store-distributors.js into the panel when the item opens (js/pack-partnership.js). */
function legacySection(on: boolean): Markup {
  return html`<div id="phq-sec-legacy" class="phq-sec" data-phq-sec="legacy"${on ? "" : html` hidden`}>
  <section class="phq-card phq-store">${cardHead(I.users, "Legacy Subscribers", "A legacy TWC list, not the official distributor list")}
  <div class="sms-app so-legacy" id="pp-dash-legacy" data-dist-sample="${asset("data/distributors-sample.csv")}"><div id="phq-legacy-panel"></div></div>
  </section></div>`;
}

/* Orders (ORDERS-MENU, z8uq9mwhfr): the store owner's Orders screen, unchanged (the same markup, scripts and calls as the old /dashboard/store-orders/ page); js/pack-partnership.js
   calls NOPackOrders.show() when the item opens and .hide() when another opens. ?filter= and ?order= on the Command Center address still reach it (store-pack-orders.js reads location.search). */
function ordersSection(on: boolean): Markup {
  return html`<div id="phq-sec-orders" class="phq-sec" data-phq-sec="orders"${on ? "" : html` hidden`}>
  <section class="phq-card phq-store">${storeOrdersContent()}</section></div>`;
}

/** The Command Center page: the vertical menu (buttons that switch the body in place, like Partnership) and the bodies. */
export function commandCenterContent(legacy: boolean, modules: Partial<Record<CommandCenterKey, CcModule>> = CC_MODULES): Markup {
  const items = commandCenterItems(legacy);
  const first = commandCenterDefault(legacy);
  return html`<div class="pd md-plain phq" data-md-page="command-center" data-phq-default="${first}">
  <div class="phq-cols">
    <div class="sec-tabs" aria-label="Command Center sections" role="tablist" aria-orientation="vertical" data-phq-tabs>
      ${items.map((i) => html`<button class="sec-tab${i.key === first ? " active" : ""}" type="button" role="tab" aria-selected="${i.key === first ? "true" : "false"}" data-phq-tab="${i.key}">${SVG(I[i.icon], 15)} <span class="sec-lbl">${i.label}</span></button>`)}
    </div>
    <div class="phq-body">${items.map((i) => (i.key === "legacy" ? legacySection(i.key === first) : i.key === "orders" ? ordersSection(i.key === first) : modules[i.key] ? moduleSection(i.key, i.label, I[i.icon], i.sub, i.key === first, modules[i.key] as CcModule) : comingSoon(i.key, i.label, I[i.icon], i.sub, i.key === first)))}</div>
  </div>
</div>`;
}
