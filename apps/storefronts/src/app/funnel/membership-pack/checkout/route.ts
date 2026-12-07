/* The Membership Pack checkout page and its posts (steps, tokens and words: src/lib/checkout-flow.ts). A site that is
   not a served Santé site, or whose pack is switched off, gets the neutral 404. Never cached, never indexed. A post
   from another site, or from nowhere, is refused before anything is read. */
import { CHECKOUT, readMemberCookie } from "../../../../lib/cookies.ts";
import { affiliateOf, checkoutGet, checkoutPost, readPost, type Flow } from "../../../../lib/checkout-flow.ts";
import { salePackage } from "../../../../lib/django.ts";
import { storefrontEnv } from "../../../../lib/env.ts";
import { forbidden, postIsSameOrigin } from "../../../../lib/member.ts";
import { afterResponse, metaPage } from "../../../../lib/meta.ts";
import { requestHost } from "../../../../lib/site.ts";
import { siteAndPack } from "../../../../lib/site-pack.ts";
import { visitorIp } from "../../../../lib/visitor.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

async function flowFor(request: Request): Promise<Flow | null> {
  const served = await siteAndPack(request); // the site and the pack are asked together
  if (!served) return null;
  const { site, pack } = served;
  const env = storefrontEnv();
  const host = requestHost(request);
  const calls = { env };
  return {
    site, pack, host, request, visitor_ip: visitorIp(request.headers), calls,
    token: readMemberCookie(request, CHECKOUT),
    affiliate: await affiliateOf(request, host, calls), // a signed-in affiliate buys on their own account (AFF-UPGRADE-SAME-ACCOUNT)
  };
}

export async function GET(request: Request): Promise<Response> {
  const flow = await flowFor(request);
  if (!flow) return neutralNotFound();
  /* The Meta Pixel: the notice, or after Accept the data block (checkout: Meta's form reading stays off), with the
     server events sent after the response. A GET only. */
  if (!flow.pack.available) return checkoutGet(flow); // the page answers with the landing page: no checkout view to count
  const meta = metaPage({
    request, site: flow.site, host: flow.host, env: flow.calls.env, events: ["PageView", "InitiateCheckout"],
    pack: flow.pack, checkout: true,
    price_centavos: salePackage(flow.pack, new URL(request.url).searchParams.get("package"))?.price_centavos,
  });
  if (meta.send) await afterResponse(meta.send);
  return meta.finish(await checkoutGet({ ...flow, tracking: meta.markup }));
}

export async function POST(request: Request): Promise<Response> {
  const flow = await flowFor(request);
  if (!flow) return neutralNotFound();
  if (!postIsSameOrigin(request)) return forbidden();
  const posted = await readPost(request);
  if (!posted) return neutralNotFound();
  return (await checkoutPost(flow, posted.text, posted.proof)) ?? neutralNotFound();
}

export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
