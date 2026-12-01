# Product education design (ClickUp z8uq9mn1t0, parent z8uq9mn1r6)

Design only. Nothing here is built in product code. All text is sample text; no health or medical claims (LEGAL-BARE: the store owner writes the real text).

## Open the mockups
```
python3 -m http.server 8765 --directory <this folder>
```
then http://127.0.0.1:8765/index.html. Opening the files directly also works (fonts load from Google Fonts online; offline falls back to system fonts). `?theme=dark|light` sets the theme (mock helper only). Test at 1280 and 375 wide.

## Pages
| File | Shows |
|---|---|
| `member/member-index.html` | (a) Products index in the member dashboard: title and intro, App CTA once under the intro, category chips (working filter), 3-column grid of article cards (cover, product name, title, summary, Read), 2 columns at tablet, 1 on phone. |
| `member/member-article.html` | (b) One article: back link, product and title, cover, "What it is" / "What it is for" / "How to use it" with a picture and a numbered list, sticky CTA card plus "On this page" on desktop (above the article on phone), an ending CTA, "More articles". |
| `dash/dash-list.html` | (c) Owner list in the subscriber dash: new sidebar item "Product education" under "For your members", Add article, house-dropdown filters (product, status), rows with cover, status and product chips, order, Edit / move up / move down / Delete. |
| `dash/dash-editor.html` | (c) Owner editor: product (house dropdown), title, cover image (preview, remove, replace), summary, body as blocks (heading, text, picture; add, reorder, remove, all clickable), status (house dropdown), order, Save / Preview as member / Cancel. |

No basket, no price, no ordering button anywhere on the member pages. The only action is the App CTA: "Order in the Santé Mobile App", "Members order through the Santé Mobile App.", and "App Store" / "Google Play" buttons (same words and the same `md-app-btn` button the member dash uses for the app, as in `shop-app-notice.ts` / `app-links.ts`). The links are `#` here; the real ones come from the store's configured app links (`src/lib/env.ts`), and with none set the buttons are not drawn.

## Where each component comes from (copied from origin/main 1d237a7)
- Member chrome (bar, menu, bell, name dropdown, Light/Dark switch, bottom navigation, More sheet, footer): `apps/storefronts/src/views/sante/member.ts` markup, with the real `pack-member-bar.js` and `pack-nav-toggle.js`. "Products" is the existing menu item. CSS files are copied unchanged into `member/css/` from `apps/storefronts/public/assets/sante/css/`, plus the member base CSS from `member-base-css.ts` (inlined, as in the app). Focus ring is the real light blue.
- Page heading, grid and cards: Training page (`training.ts`): `.tr-page`, `.tr-ph`, `.tr-grid`, `.tr-card`, `.tr-cc`, `.tr-thumb`, `.tr-btn`. App button: `.md-app-btn`.
- Owner chrome (sidebar, top bar, tab bar, More sheet): `apps/dash/public/index.html`, with unchanged `dash.css`, `training.css`, `notices.css`, `media.css`, `products.css`, `theme.js` in `dash/`. List and editor use the Training / notices authoring classes (`tr-root`, `tr-card`, `tr-row`, `tr-field`, `tr-input`, `tr-pic`, `no-btn`, `chip`).
- House dropdown: `combo()` copied from `products.js` (`dash/js/mock-combo.js`) and its `pr-combo` CSS, no native selects. Light-blue focus border, no gold.
- New, small CSS only: `member/css/education.css` (CTA card, chips, article layout, dark rules) and `dash/css/education.css` (block editor, filters, plus the pr-combo rules re-scoped to `#view-edu`). Everything else is the existing CSS.
- Photos are the store's existing category images, as sample covers only.

## Menu alignment (fix round, 2026-12-01)
- Member pages follow today's rulings (MEMBER-MENU-FINAL, MEMBER-MENU-NO-EARN, REMOVE-MEMBERSHIP-MENU, REMOVE-HELP-MENU): top bar and phone bar show Home, Products (current), My Purchases, Partnership. No Membership, Help, More, Training, Media Library or Affiliate Hub in any menu. The name dropdown keeps Santé App Order Log, Account Settings, Help Center, the Light/Dark switch, then Privacy Policy and Terms at the end, then Logout. Focus ring light blue (no gold) in light and dark.
- Owner pages: sidebar, phone bar and More sheet copied from `apps/dash/public/index.html` on origin/main (Overview, Orders, Products, Inbox, SMS Marketing, Contacts, Training, Media Library, Prospect List, Settings, Billing; More sheet with the same groups), with "Product education" added as the one new item. All gated items are drawn visible, as an owner with every feature on would see them.

## Content model proposal (backend, for the Supervisor to decide)
New site-scoped model, e.g. `ProductArticle` (every query filtered by site; owner CRUD in the subscriber dash only, never HQ; members read-only):
- `site` (FK), `product` (FK to the site's catalog product; many articles per product allowed), `title` (max 120), `summary` (max 200), `cover` (image, JPEG/PNG/WebP up to 2 MB, same upload path as notice pictures), `body` (ordered list of blocks `{type: heading|text|image, text|asset, alt, caption}`, validated; plain text only, no raw HTML), `status` (draft|published), `sort_order` (int, 1 first), `created_at`, `updated_at`.
- API: owner `GET/POST /sites/{id}/product-articles/`, `PATCH/DELETE .../{article}/`, image upload endpoints like notices; member read `GET` published only, ordered by `sort_order`, with the product name and category for the chips. Browser never gets drafts or other sites' articles.
- Why this shape: the same authoring pattern as Training / notices (list, editor, picture upload), blocks instead of rich HTML so the member page renders safely with the existing escaping helpers.

## Could not match / open points
- Dash phone and desktop pages are static copies of the dash chrome; the real dash is script-driven, so pixels may differ by a few px when built. The pr-combo CSS is scoped to `#view-products` in the app; the build must widen it.
- "Badges" for the App Store and Google Play: `shop-app-notice.ts` draws text buttons, not store-badge images, so the mockup does the same. Store badge artwork would be a design change; not assumed.
- Category chips use the store's four fixed categories (barley, drinks, essentials, beauty). If an article's product has no category the chips can be hidden.
- Reorder is up/down plus the Order number; drag and drop is not designed.
- Screenshots of phone pages put the fixed bottom navigation at the end of the page (screenshot-only tweak); live it is fixed to the screen.

## Screenshots
`shots/NN-name-{desktop,phone}-{light,dark}.png`, plus `05` (product dropdown open), `06` (category chip filter on phone), `07` (member name dropdown open, light and dark, shows the legal links) and `08` (owner More sheet on phone, viewport only). Phone shots are real iPhone X emulation (playwright-core, Chrome channel, 2x), desktop 1280.
