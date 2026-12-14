/* The TWC team site pages (ClickUp z8uq9mte7t). The look follows the structure and presentation of the TWC Inc site (source:
   /Users/edgeronilla/Dev/twcinc/app/business_sites/templates/business_sites/twc_website/main_site/), rewritten for a team of independent Santé
   distributors. Four pages, all drawn from fixed text: no content waits on anyone. */
export type TwcPage = "home" | "about" | "why" | "help";

export const PAGE_PATH: Record<TwcPage, string> = { home: "/", about: "/about/", why: "/why/", help: "/help/" };

export const PAGE_LABEL: Record<TwcPage, string> = { home: "Home", about: "About Us", why: "Why TWC", help: "Help" };

/** The pages in menu order. */
export const PAGES: TwcPage[] = ["home", "about", "why", "help"];

/** The TWC Inc registrations shown in the trust strip and the footer (Coach Ed, TWC-INC-QS-ALL-RECOMMENDED, 2026-12-14). */
export const TWC_SEC = "2026030244650-00";
export const TWC_TIN = "802-236-139-00000";

/** The old team pages. They no longer exist: on the team site each one answers a permanent redirect to the home. */
export const OLD_PATHS = ["/products/", "/join/", "/events/", "/stories/", "/faq/"] as const;
