import type { NextConfig } from "next";
import { twcHomeVideoCdnHost } from "./src/lib/env.ts";
import { localMediaOrigin, localStreamOrigin } from "./src/lib/local-media.ts";
import { fraternityHeaders, fraternityHosts, fraternityRewrites } from "./src/lib/fraternity/hosts.ts";

/* Storefront pages are finished HTML from route handlers (src/app), with the approved CSS,
   JS and images served from /public. No page carries an inline script, so script-src stays
   'self'. Later slices widen this policy by name when a page needs it. */

/* The Meta Pixel (ClickUp z8uq9md3n5) widens three directives by host name, on the home, landing, checkout and onboarding address pages
   only. A site with no Pixel renders no Meta tag, so the wider allowance loads nothing there. Never *, 'unsafe-inline'
   or 'unsafe-eval'. */
const META_SCRIPT = "https://connect.facebook.net";
const META_IMG = "https://www.facebook.com";
const META_CONNECT = ["https://www.facebook.com", "https://connect.facebook.net"];

/* Local development only: STOREFRONT_LOCAL_MEDIA_ORIGIN (a loopback http origin, validated strictly) adds that one origin to img-src so a
   local preview can show photos from the local media stand-in. Unset, or any other value, adds nothing. */
const LOCAL_MEDIA = localMediaOrigin();

const policy = (frameSrc: string[] = [], meta = false, media = false, blob = false, connect: string[] = [], cdn = "") => [
  "default-src 'self'",
  `script-src 'self'${meta ? ` ${META_SCRIPT}` : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  `img-src 'self' data:${blob ? " blob:" : ""}${meta ? ` ${META_IMG}` : ""} https://*.public.blob.vercel-storage.com${LOCAL_MEDIA ? ` ${LOCAL_MEDIA}` : ""}${cdn ? ` https://${cdn}` : ""}`, // product photos: the public media store (backend PUBLIC_MEDIA_BASE_URL)
  ...(cdn ? ["media-src 'self' blob:"] : []), // the TWC popup's own <video>: hls.js feeds it a blob: MediaSource
  ...(media ? [`media-src https://*.public.blob.vercel-storage.com${LOCAL_MEDIA ? ` ${LOCAL_MEDIA}` : ""}`] : []), // the Media Library's video preview, from the public media store only
  `connect-src 'self'${meta ? ` ${META_CONNECT.join(" ")}` : ""}${connect.length ? ` ${connect.join(" ")}` : ""}${cdn ? ` https://${cdn}` : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(frameSrc.length ? [`frame-src ${frameSrc.join(" ")}`] : []),
].join("; ");

const csp = policy();

/* The landing page's hero video is TWCinc's Bunny Stream embed, an iframe. Only that path may frame that one origin;
   every other path keeps the policy above. */
const LANDING = "funnel/membership-pack";
const landingCsp = policy(["https://player.mediadelivery.net"], true); // the landing page also carries the Pixel

/* The member lesson player (/dashboard/training/lesson/<id>/) frames the allowlisted embed hosts of YouTube, Vimeo and Bunny
   Stream, the same list the backend accepts for a lesson's video_url (apps/training/services.py). Only that path may frame them. */
const LESSON = "dashboard/training/lesson/";
const lessonCsp = policy([
  "https://www.youtube.com", "https://youtube.com", "https://www.youtube-nocookie.com", "https://youtube-nocookie.com",
  "https://player.vimeo.com", "https://iframe.mediadelivery.net",
]);

/* The member Media Library (the tab of /dashboard/partnership/) plays a video preview from the public media store, so only that path adds media-src.
   A video kept in the store's own Bunny library (V-1, ClickUp z8uq9mkfkd) plays in Bunny's embed player, so that path also frames that one host. */
const MEDIA = "dashboard/partnership";
const mediaCsp = policy(["https://iframe.mediadelivery.net"], false, true);

/* The store owner's Orders (/dashboard/store-orders/, ClickUp z8uq9mptz0) shows a payment proof the script fetched through the proxy and holds as a
   blob, so only that path adds blob: to img-src. Nothing else widens. */
const STORE_ORDERS = "dashboard/store-orders";
const storeOrdersCsp = policy([], false, false, true);

/* The member product pages (/dashboard/products/..., the Product Information Center, ClickUp z8uq9mq39b) play a product's education video in place through the
   Academy's Bunny Stream embed player (ruling BUNNY-ONLY-VIDEO, Coach Ed, Nov 21; Manager 2026-12-04). Only these paths frame that one host, the same
   iframe.mediadelivery.net the lesson player and the Media Library allow, and nothing else: no YouTube, no Vimeo. */
const PRODUCTS = "dashboard/products";
const productsCsp = policy(["https://iframe.mediadelivery.net"]);

/* The Command Center (/dashboard/command-center/, ClickUp z8uq9m92fv, 2b Training editor and 2c Media Library): a lesson's video preview frames the same embed hosts as the
   member lesson player, and the Bunny embed player is framed for the Media Library. A video goes from the browser to Bunny Stream's TUS endpoint with the signed upload the API gives
   (the dash's tusOrigin) or, for the media store, straight to Vercel Blob's upload address (https://vercel.com/api/blob) with the short-lived client token the API returns. The dash's own
   policy (apps/dash/next.config.ts) allows the same hosts. 2d Store Settings: a payment account's QR image is cropped in the page (Cropper.js, self-hosted under /assets/sante/js/)
   from a blob: address of the file the owner picked, so this path also adds blob: to img-src. script-src stays 'self'. Only this path adds these; no other path changes. */
const COMMAND_CENTER = "dashboard/command-center";
const LOCAL_STREAM = localStreamOrigin(); // local development only: the Bunny Stream stand-in (src/lib/local-media.ts); "" everywhere else
const commandCenterCsp = policy([
  "https://www.youtube.com", "https://youtube.com", "https://www.youtube-nocookie.com", "https://youtube-nocookie.com",
  "https://player.vimeo.com", "https://iframe.mediadelivery.net", ...(LOCAL_STREAM ? [LOCAL_STREAM] : []),
], false, false, true, ["https://vercel.com", "https://video.bunnycdn.com", ...(LOCAL_STREAM ? [LOCAL_STREAM] : [])]);

/* The TWC Home Screen popup (ClickUp z8uq9mwzz3, TWC-HOME-FIX-2) shows its how-to video in its own <video> with hls.js (playlist and poster from the video CDN host, STOREFRONT_TWC_HOME_VIDEO_CDN_HOST; connect-src, img-src and media-src 'self' blob: for it) and, as the fallback, in Bunny Stream's embed player on the signed-in member pages, so the rest of /dashboard/ (every
   path that has no policy of its own above) frames that one host, iframe.mediadelivery.net, and nothing else. The paths above already frame it or have their own policy. */
const DASH_OWN = `(?:training/lesson/|(?:partnership|store-orders|command-center)/?$|products(?:/|$))`;
const dashCsp = policy(["https://iframe.mediadelivery.net"], false, false, false, [], twcHomeVideoCdnHost());

/* The other Pixel pages: the home page, the checkout page (not its /check, /qr/ or post-placement paths) and the onboarding address
   page (the Purchase fires there; no other onboarding path, no access link, no completed page). */
const CHECKOUT = "funnel/membership-pack/checkout";
const VERIFY = "funnel/membership-pack/onboarding/address"; // the first page after payment: the Purchase fires on its GET
const UPGRADE = "funnel/upgrade-sale"; // the Upgrade Sale page (ClickUp z8uq9mnkt3): the Pixel, like the landing page, but no frames
const metaCsp = policy([], true);
/* The return page of a Xendit order (ClickUp z8uq9n1fhm): the Purchase fires there for the cookie's own paid order, so it has
   the Pixel policy (that exact path, not status/). With the signed order reference in the address ("?o=") it also sends no
   referrer at all; a later rule wins for the same header, so this value is the only one. */
const PAY_RETURN = `${CHECKOUT}/return`;

/* The same security headers on every page; only the policy differs. No includeSubDomains or preload until the domain
   inventory is settled. */
const securityHeaders = (policyValue: string) => [
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Content-Security-Policy", value: policyValue },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  /* The approved pages link with a trailing slash (/products/). Both spellings reach the
     same handler, with no redirect in between. */
  skipTrailingSlashRedirect: true,
  /* No page uses the image optimizer, so its address answers the neutral 404 as well. */
  async rewrites() {
    /* A fraternity host (STOREFRONT_FRATERNITY_HOSTS) is served by its own internal tree (ClickUp z8uq9n1f7z); no other host matches. */
    return { beforeFiles: [{ source: "/_next/image", destination: "/_next/no-such-page" }, ...fraternityRewrites(fraternityHosts())], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      {
        /* Every path but the Pixel pages (the empty path, the landing, checkout, payment return and onboarding address pages), the lesson player, the Media Library, the product pages and /dashboard/ (dashCsp). */
        source: `/:path((?!(?:(?:${LANDING}|${CHECKOUT}|${PAY_RETURN}|${VERIFY}|${UPGRADE})/?)?$)(?!${LESSON})(?!${MEDIA}/?$)(?!${STORE_ORDERS}/?$)(?!${COMMAND_CENTER}/?$)(?!${PRODUCTS}(?:/|$))(?!dashboard(?:/|$)).*)`,
        headers: securityHeaders(csp),
      },
      {
        source: `/:path(dashboard(?:/(?!${DASH_OWN}).*)?)`,
        headers: securityHeaders(dashCsp),
      },
      {
        source: "/",
        headers: securityHeaders(metaCsp),
      },
      {
        source: `/${CHECKOUT}{/}?`,
        headers: securityHeaders(metaCsp),
      },
      {
        source: `/${PAY_RETURN}{/}?`,
        headers: securityHeaders(metaCsp),
      },
      {
        source: `/${PAY_RETURN}{/}?`,
        has: [{ type: "query" as const, key: "o" }],
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: `/${VERIFY}{/}?`,
        headers: securityHeaders(metaCsp),
      },
      {
        source: `/${UPGRADE}{/}?`,
        headers: securityHeaders(metaCsp),
      },
      {
        source: `/${LANDING}{/}?`,
        headers: securityHeaders(landingCsp),
      },
      {
        source: `/${LESSON}:path*`,
        headers: securityHeaders(lessonCsp),
      },
      {
        source: `/${MEDIA}{/}?`,
        headers: securityHeaders(mediaCsp),
      },
      {
        source: `/${PRODUCTS}{/}?`,
        headers: securityHeaders(productsCsp),
      },
      {
        source: `/${PRODUCTS}/:path+`,
        headers: securityHeaders(productsCsp),
      },
      {
        source: `/${STORE_ORDERS}{/}?`,
        headers: securityHeaders(storeOrdersCsp),
      },
      {
        source: `/${COMMAND_CENTER}{/}?`,
        headers: securityHeaders(commandCenterCsp),
      },
      {
        source: "/assets/(.*)",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, must-revalidate" }],
      },
      ...fraternityHeaders(fraternityHosts()),
    ];
  },
};

export default nextConfig;
