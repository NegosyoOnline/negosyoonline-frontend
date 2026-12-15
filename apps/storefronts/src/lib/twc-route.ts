/* The TWC team site routes (ClickUp z8uq9mte7t). A page answers only for the Santé site that takes the TWC look (src/lib/twc.ts); anything
   else gets the neutral 404, as an unknown path always did. GET only. The old team pages (/products/, /join/, /events/, /stories/, /faq/) are
   gone: on the team site each answers a permanent redirect to the home, on every other site the neutral 404. */
import type { Site } from "./django.ts";
import { storefrontEnv } from "./env.ts";
import { htmlResponse } from "./html.ts";
import { isSignedIn } from "./member.ts";
import { memberLinkBase } from "./member-host.ts";
import { afterResponse, metaPage } from "./meta.ts";
import { organizationLd, seoHead, servedHost } from "./seo.ts";
import { requestHost, siteFor } from "./site.ts";
import { isTwcSite, twcOffer, type TwcOffer } from "./twc.ts";
import { neutralNotFound } from "../views/neutral.ts";
import { PAGE_PATH, type TwcPage } from "../views/twc/content.ts";
import { TWC_BRAND, TWC_NAME, twcDocument } from "../views/twc/layout.ts";
import { aboutBody, helpBody, homeBody, PAGE_DESCRIPTION, PAGE_TITLE, whyBody } from "../views/twc/pages.ts";
import { emptyContactForm, homeModel, sentContactForm, type ContactForm, type HomeModel } from "../views/sante/model.ts";
import type { Markup } from "./html.ts";

export function twcBody(page: TwcPage, v: HomeModel, offer: TwcOffer | null): Markup {
  switch (page) {
    case "home": return homeBody(v, offer);
    case "about": return aboutBody(v, offer);
    case "why": return whyBody(v, offer);
    case "help": return helpBody(v, offer);
  }
}

/** A team page as a finished document, with the model as the route built it. `v.seo` and `v.tracking` are the route's. */
export function twcPageDocument(page: TwcPage, v: HomeModel, offer: TwcOffer | null): Markup {
  return twcDocument({ v, offer, page, title: PAGE_TITLE[page], body: twcBody(page, v, offer), scripts: page === "help" ? ["js/contact-form.js"] : ["js/twc-home.js"] });
}

/** The head tags of an indexable team page for the served host. */
export function twcSeo(page: TwcPage, host: string): Markup {
  return seoHead({
    host, path: PAGE_PATH[page], title: PAGE_TITLE[page], description: PAGE_DESCRIPTION[page], storeName: TWC_NAME, brand: TWC_BRAND,
    jsonLd: page === "home" ? [organizationLd(host, TWC_NAME, TWC_BRAND.logo)] : [],
  });
}

/** One team page for a site already known to take the TWC look. */
export async function twcPage(request: Request, site: Site, page: TwcPage): Promise<Response> {
  const sent = page === "help" && new URL(request.url).searchParams.get("contact") === "sent";
  const form: ContactForm = sent ? sentContactForm() : emptyContactForm();
  const [signedIn, offer] = await Promise.all([isSignedIn(request), twcOffer(requestHost(request))]);
  const model = { ...homeModel(site, form, undefined, signedIn), member_base: memberLinkBase(request) };
  const meta = metaPage({ request, site, host: requestHost(request), env: storefrontEnv(), events: ["PageView"], twc: true });
  if (meta.send) await afterResponse(meta.send);
  /* A plain visit of a public page is indexable; the thank-you view after a sent message and a request whose Host is not a plain host name
     stay noindex. */
  const host = servedHost(request);
  const index = !sent && host !== "";
  const doc = twcPageDocument(page, { ...model, seo: index ? twcSeo(page, host) : undefined, tracking: meta.markup }, offer);
  return meta.finish(htmlResponse(doc, 200, { index }));
}

/** The GET handler of one team page. */
export function twcRoute(page: TwcPage): (request: Request) => Promise<Response> {
  return async (request) => {
    const site = await siteFor(request);
    if (!site || !(await isTwcSite(site))) return neutralNotFound();
    return twcPage(request, site, page);
  };
}

/** The GET handler of a team page that no longer exists: a permanent redirect to `to` on the team site, the neutral 404 anywhere else. */
export function twcMoved(to: string): (request: Request) => Promise<Response> {
  return async (request) => {
    const site = await siteFor(request);
    if (!site || !(await isTwcSite(site))) return neutralNotFound();
    return new Response(null, { status: 308, headers: { Location: to, "Cache-Control": "no-store" } });
  };
}
