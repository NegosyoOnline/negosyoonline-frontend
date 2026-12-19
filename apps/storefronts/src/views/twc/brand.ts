/* The TWC brand on the member pages (ClickUp z8uq9mte7t, round 2): the sign-in page and the dashboard chrome of the member site (the site served on
   STOREFRONT_MEMBER_HOST) show TWC, the team, instead of the Santé header and store name. A switch at the header, title and colour level; the layout and
   the functions of those pages are the Santé dashboard's. No imports: the member views read it. */
export const TWC_MEMBER_BRAND = {
  /** The name in the page title and the copyright line. */
  name: "Techno Wealth Creators",
  /** The TWC navy (css/twc.css --indigo). */
  color: "#1a237e",
  /** The TWC secondary (horizontal) logo, white on the navy header. */
  logo: "img/twc-logo-horizontal-light.svg",
};

/** The brand files the head tags and the share card use (src/lib/seo.ts SeoBrand). The one place a TWC page's tab icon, touch icon and share image are named
    (ClickUp z8uq9m92fv, TWC-TAB-ICON): every head builder reads it, none names a favicon of its own. */
export const TWC_BRAND = {
  favicon: "img/twc-favicon-32.png",
  touch: "img/twc-touch-180.png",
  share: "img/twc-share-1200x630.jpg",
  shareAlt: "Techno Wealth Creators logo",
  logo: "img/twc-logo.webp",
};
