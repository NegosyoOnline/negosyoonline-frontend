/* What only Coach Ed can give the TWC team site (ClickUp z8uq9mte7t, comment 1100430000900525, decision 2). ONE module, and `null` means hidden:
   a page or a home section whose content is null is not drawn, not linked from the menu or the footer, and answers the neutral 404. Filling a
   field here is all it takes to show it. Nothing below is a placeholder: no "TBA" text, no sample story, no stock photo of a person.

   - intro:      the team's own introduction (About the team). Null: About is hidden. `photo` is the lead photo (an asset key of
                 public/assets/sante, see src/lib/assets.ts); null: the page shows the text alone.
   - nextEvent:  the next team event. Null: Events and the home's "Next team event" are hidden.
   - stories:    real member stories, each with the member's written permission. Null or empty: Stories and the home's "From the team" are hidden.
   - logoTagline: whether the logo shows its tagline line. Null or false: the logo without it (Coach Ed keeps or drops it). */
export type TwcPhoto = { file: string; alt: string };

export type TwcIntro = {
  /** Plain paragraphs, in order. */
  paragraphs: string[];
  photo: TwcPhoto | null;
  /** The team lead's name and role, shown under the photo when set. */
  lead: { name: string; role: string } | null;
};

export type TwcEvent = {
  title: string;
  /** "YYYY-MM-DD", in Philippine time. */
  date: string;
  /** Free text such as "2:00 PM to 5:00 PM". "" for none. */
  time: string;
  /** The venue or "Online". */
  venue: string;
  /** A plain https link to register or join, "" for none. */
  link: string;
  description: string;
};

export type TwcStory = { quote: string; name: string; area: string };

export type TwcContent = {
  intro: TwcIntro | null;
  nextEvent: TwcEvent | null;
  stories: TwcStory[] | null;
  logoTagline: boolean | null;
};

/** At launch Coach Ed's content is not in yet: everything is hidden. */
export const TWC_CONTENT: TwcContent = { intro: null, nextEvent: null, stories: null, logoTagline: null };

export type TwcPage = "home" | "about" | "products" | "join" | "events" | "stories" | "faq" | "contact";

export const PAGE_PATH: Record<TwcPage, string> = {
  home: "/", about: "/about/", products: "/products/", join: "/join/", events: "/events/", stories: "/stories/", faq: "/faq/", contact: "/contact/",
};

export const PAGE_LABEL: Record<TwcPage, string> = {
  home: "Home", about: "About the team", products: "Products", join: "Join the team", events: "Events", stories: "Stories", faq: "FAQ", contact: "Contact",
};

export const hasStories = (c: TwcContent): c is TwcContent & { stories: TwcStory[] } => Array.isArray(c.stories) && c.stories.length > 0;

/** Whether a page is shown. Home, Products, Join, FAQ and Contact need no content from Coach Ed. */
export function pageVisible(page: TwcPage, c: TwcContent): boolean {
  if (page === "about") return c.intro !== null && c.intro.paragraphs.length > 0;
  if (page === "events") return c.nextEvent !== null;
  if (page === "stories") return hasStories(c);
  return true;
}

/** The pages in menu order that are shown. */
export function visiblePages(c: TwcContent): TwcPage[] {
  return (Object.keys(PAGE_PATH) as TwcPage[]).filter((p) => pageVisible(p, c));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-20" -> { day: "20", month: "Dec", long: "December 20, 2026" }; anything else -> null. */
export function eventDate(iso: string): { day: string; month: string; long: string } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const month = Number(m[2]) - 1;
  if (month < 0 || month > 11) return null;
  const day = String(Number(m[3]));
  return { day, month: MONTHS[month], long: `${LONG_MONTHS[month]} ${day}, ${m[1]}` };
}
