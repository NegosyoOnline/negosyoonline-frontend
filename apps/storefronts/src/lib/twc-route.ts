/* The TWC team site routes (ClickUp z8uq9mte7t). A page answers only for the Santé site that takes the TWC look (src/lib/twc.ts) and only
   while its content exists (src/views/twc/content.ts); anything else gets the neutral 404, as an unknown path always did. GET only. */
import type { Site } from "./django.ts";
import { storefrontEnv } from "./env.ts";
import { htmlResponse } from "./html.ts";
import { isSignedIn } from "./member.ts";
import { afterResponse, metaPage } from "./meta.ts";
import { organizationLd, seoHead, servedHost } from "./seo.ts";
import { requestHost, siteFor } from "./site.ts";
import { isTwcSite } from "./twc.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { PAGE_PATH, pageVisible, TWC_CONTENT, type TwcContent, type TwcPage } from "../views/twc/content.ts";
import { TWC_BRAND, TWC_NAME, twcDocument } from "../views/twc/layout.ts";
import { aboutBody, contactBody, eventsBody, faqBody, homeBody, joinBody, PAGE_DESCRIPTION, PAGE_TITLE, productsBody, storiesBody } from "../views/twc/pages.ts";
import { emptyContactForm, homeModel, sentContactForm, type ContactForm, type HomeModel } from "../views/sante/model.ts";
import type { Markup } from "./html.ts";

/** The body of a page, or null when its content is not there. */
export function twcBody(page: TwcPage, v: HomeModel, c: TwcContent): Markup | null {
  switch (page) {
    case "home": return homeBody(v, c);
    case "about": return aboutBody(v, c);
    case "products": return productsBody(v);
    case "join": return joinBody(v);
    case "events": return eventsBody(c);
    case "stories": return storiesBody(c);
    case "faq": return faqBody();
    case "contact": return contactBody(v);
  }
}

/** A team page as a finished document, with the model as the route built it. `v.seo` and `v.tracking` are the route's. */
export function twcPageDocument(page: TwcPage, v: HomeModel, c: TwcContent = TWC_CONTENT): Markup | null {
  const body = twcBody(page, v, c);
  if (!body) return null;
  return twcDocument({ v, content: c, page, title: PAGE_TITLE[page], body, scripts: page === "contact" ? ["js/contact-form.js"] : [] });
}

/** The head tags of an indexable team page for the served host. */
export function twcSeo(page: TwcPage, host: string): Markup {
  return seoHead({
    host, path: PAGE_PATH[page], title: PAGE_TITLE[page], description: PAGE_DESCRIPTION[page], storeName: TWC_NAME, brand: TWC_BRAND,
    jsonLd: page === "home" ? [organizationLd(host, TWC_NAME, TWC_BRAND.logo)] : [],
  });
}

/** One team page for a site already known to take the TWC look. */
export async function twcPage(request: Request, site: Site, page: TwcPage, content: TwcContent = TWC_CONTENT): Promise<Response> {
  if (!pageVisible(page, content)) return neutralNotFound();
  const sent = page === "contact" && new URL(request.url).searchParams.get("contact") === "sent";
  const form: ContactForm = sent ? sentContactForm() : emptyContactForm();
  const signedIn = await isSignedIn(request);
  const model = homeModel(site, form, undefined, signedIn);
  const meta = metaPage({ request, site, host: requestHost(request), env: storefrontEnv(), events: ["PageView"] });
  if (meta.send) await afterResponse(meta.send);
  /* A plain visit of a public page is indexable; the contact page (robots keeps crawlers out of /contact/) and a request whose Host is not a
     plain host name stay noindex. */
  const host = servedHost(request);
  const index = page !== "contact" && host !== "";
  const doc = twcPageDocument(page, { ...model, seo: index ? twcSeo(page, host) : undefined, tracking: meta.markup }, content);
  if (!doc) return neutralNotFound();
  return meta.finish(htmlResponse(doc, 200, { index }));
}

/** The GET handler of one team page. */
export function twcRoute(page: TwcPage, content: TwcContent = TWC_CONTENT): (request: Request) => Promise<Response> {
  return async (request) => {
    const site = await siteFor(request);
    if (!site || !(await isTwcSite(site))) return neutralNotFound();
    return twcPage(request, site, page, content);
  };
}
