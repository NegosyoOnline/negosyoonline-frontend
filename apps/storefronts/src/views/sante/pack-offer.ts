/* The January 2027 offer: 1 canister of Santé Barley with Stevia and a free shaker (ClickUp z8uq9mywgt), while supplies last. The server says
   which pack is on offer (GET pack `contents`); every page reads that answer, so the 2-box texts come back with no release when the canisters
   run out. The canister words are written here once; the 2-box words stay where they always were, beside each use. No end date and no number
   left is ever shown. The picture shows both: Santé's own canister product shot (the one Upgrade Sale Package B showed) and a photo of the real shaker beside it.
   The 2-box pack never shows it. */
import { html, type Markup } from "../../lib/html.ts";
import { asset } from "../../lib/assets.ts";

export const BEST_BEFORE = "Best before July 2027";
export const WHILE_SUPPLIES = "While supplies last";
export const CANISTER = "1 canister of Santé Barley with Stevia (200g)";
/** The short form, as the checkout names the pack. */
export const CANISTER_SHORT = "1 Canister with Stevia (200g) + FREE Shaker";
export const CANISTER_ALT = "A 200g canister of Santé Barley Powder with Stevia and a Santé Barley shaker";
export const CANISTER_PACK = "1 canister of Santé Barley with Stevia and a free shaker";
export const CANISTER_CTA = "Get My Canister & Unlock My Discount";
export const CANISTER_HEADLINE = "Get 1 Canister + FREE Shaker.";
export const CANISTER_SHARE_IMAGE = "img/sante-canister-shaker-share-1200x630.jpg";

export function canisterImage(cls: string, sizes: string, alt: string = CANISTER_ALT, attrs: Markup = html``): Markup {
  return html`<img class="${cls}" src="${asset("img/sante-canister-shaker-640.webp")}" srcset="${asset("img/sante-canister-shaker-640.webp")} 640w, ${asset("img/sante-canister-shaker-960.webp")} 960w" sizes="${sizes}" alt="${alt}" width="640" height="640"${attrs}>`;
}
