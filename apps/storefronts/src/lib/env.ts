/* What the storefronts server reads from its environment. Server only: nothing here is
   prefixed NEXT_PUBLIC_, so nothing here reaches browser code. Read on each request, so a
   build never holds a value.

   STOREFRONT_SERVER_SECRET  the one credential for the Django storefront surface. No default.
   STOREFRONT_API_BASE       the API origin. Defaults to staging, so a deploy with no
                             variables set never talks to production.
   STOREFRONT_HOST_ALIASES   local use only: "www.santetest.com=demo-store.negosyotest.com",
                             comma-separated. Unset on Vercel.
   STOREFRONT_MEMBER_HOST    the one host that serves the member dashboard (the official Santé site's host). Set, the member routes
                             (/dashboard/**) of the site served at that host answer a redirect to it on every other host mapped
                             to the same site (src/lib/member-host.ts). Unset or empty: no redirect anywhere (local, staging, tests).
   STOREFRONT_MEMBER_SITE_HOST  the public host of the member site itself (prod: twcako.com), for when the member host is a host the API cannot
                             resolve (dash.twcako.com). A request on the member host is looked up as this host, and the member site is found by
                             it (src/lib/site.ts, src/lib/member-host.ts). Same normalisation as the member host. Unset: the member host is
                             looked up as itself, exactly as before.
   STOREFRONT_COMBINED_INBOX the combined Inbox of the member site's store owner (ClickUp z8uq9n1kk7): "1" or "true" turns it on. Unset or anything else:
                             off, and the Inbox, the menu, the old SMS and Email Marketing pages and their redirects are as before. Server only. */

export type StorefrontEnv = {
  apiBase: string;
  secret: string;
  hostAliases: string;
};

const STAGING_API = "https://api-staging.negosyonline.com";

export function storefrontEnv(source: Record<string, string | undefined> = process.env): StorefrontEnv {
  return {
    apiBase: (source.STOREFRONT_API_BASE || STAGING_API).trim().replace(/\/+$/, ""),
    secret: (source.STOREFRONT_SERVER_SECRET || "").trim(),
    hostAliases: source.STOREFRONT_HOST_ALIASES || "",
  };
}

function plainHost(value: string | undefined): string {
  const raw = (value || "").trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  const host = raw.split(/[/?#]/)[0].replace(/:\d*$/, "").replace(/\.+$/, "");
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/.test(host) ? host : "";
}

/** STOREFRONT_MEMBER_HOST, normalised: lowercase, no scheme, no path, no port, no trailing dot. "" (not set, or not a plain host name)
    means the member routes are served on every host, exactly as before. */
export function memberHost(source: Record<string, string | undefined> = process.env): string {
  return plainHost(source.STOREFRONT_MEMBER_HOST);
}

/** STOREFRONT_MEMBER_SITE_HOST, normalised like the member host: the host the member site is looked up by when the member host itself is not
    one the API resolves. "" means the member host is looked up as itself. */
export function memberSiteHost(source: Record<string, string | undefined> = process.env): string {
  return plainHost(source.STOREFRONT_MEMBER_SITE_HOST);
}

/** STOREFRONT_COMBINED_INBOX: only "1" or "true" is on. */
export function combinedInboxSwitch(source: Record<string, string | undefined> = process.env): boolean {
  return /^(1|true)$/i.test((source.STOREFRONT_COMBINED_INBOX || "").trim());
}

/** STOREFRONT_MOBILE_APP_URL: where the Santé Mobile App can be opened or installed (a store link), shown to a signed-in member in place
    of the cart and checkout. Server only, read on each request. Anything but an https URL counts as not set (the notice then has no link). */
export function mobileAppUrl(source: Record<string, string | undefined> = process.env): string {
  return httpsLink(source.STOREFRONT_MOBILE_APP_URL);
}

/* The TWC Home Screen how-to video (ClickUp z8uq9mwzz3, TWC-HOME-FIX-2): one Bunny Stream video for iPhone and Android, framed with Bunny's embed player.
   STOREFRONT_TWC_HOME_VIDEO_LIBRARY (digits) and STOREFRONT_TWC_HOME_VIDEO_ID (the video's GUID) name it. Unset they fall back to the STAGING library's video, the same
   way STOREFRONT_API_BASE falls back to staging; production sets its own two values at its release. A value that is not a library number or a GUID counts as no video
   (the popup then keeps its 9:16 frame with the "How-to video coming soon" panel). */
export const TWC_HOME_VIDEO_STAGING = { library: "825692", video: "fa9d9d63-c7f6-429d-9990-eee3dd58d17f" };
/* TWC-HOME-FIX-8: the popup plays the same video as an HLS stream from the library's CDN pull zone (our own <video> + hls.js). STOREFRONT_TWC_HOME_VIDEO_CDN_HOST names that host; unset it falls back to the
   STAGING pull zone, like the library and id above (production sets its own at its release). Not a plain host name (a scheme, path, port or wildcard) counts as no stream: the popup keeps the Bunny embed. */
export const TWC_HOME_VIDEO_CDN_STAGING = "vz-aed02560-8db.b-cdn.net";
export function twcHomeVideoCdnHost(source: Record<string, string | undefined> = process.env): string {
  const host = (source.STOREFRONT_TWC_HOME_VIDEO_CDN_HOST || TWC_HOME_VIDEO_CDN_STAGING).trim().toLowerCase();
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host) ? host : "";
}
/** The playlist and poster addresses, or null when the library, video or CDN host is not valid. */
export function twcHomeVideoStream(source: Record<string, string | undefined> = process.env): { src: string; poster: string } | null {
  const host = twcHomeVideoCdnHost(source);
  const video = (source.STOREFRONT_TWC_HOME_VIDEO_ID || TWC_HOME_VIDEO_STAGING.video).trim().toLowerCase();
  if (!host || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(video)) return null;
  return { src: `https://${host}/${video}/playlist.m3u8`, poster: `https://${host}/${video}/thumbnail.jpg` };
}
export const BUNNY_EMBED_BASE = "https://iframe.mediadelivery.net/embed";

export function twcHomeVideoEmbed(source: Record<string, string | undefined> = process.env): string {
  const library = (source.STOREFRONT_TWC_HOME_VIDEO_LIBRARY || TWC_HOME_VIDEO_STAGING.library).trim();
  const video = (source.STOREFRONT_TWC_HOME_VIDEO_ID || TWC_HOME_VIDEO_STAGING.video).trim().toLowerCase();
  if (!/^[0-9]{1,12}$/.test(library) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(video)) return "";
  return `${BUNNY_EMBED_BASE}/${library}/${video}?autoplay=false&loop=false&muted=false&preload=true&responsive=true&playsinline=true&disableIosPlayer=true`;
}

function httpsLink(value: string | undefined): string {
  const raw = (value || "").trim();
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !/[\s"'<>]/.test(raw) ? url.toString() : "";
  } catch {
    return "";
  }
}

/** The Google Play link as an Android "open the app" link: an intent:// URL naming the app's package (the `id=` of the configured Play link)
    that falls back to the Play link itself when the app is not installed. "" when the id is missing or not a valid package name. */
function androidIntent(play: string): string {
  const id = play ? new URL(play).searchParams.get("id") ?? "" : "";
  if (!/^[A-Za-z0-9._]+$/.test(id)) return "";
  return `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${id};S.browser_fallback_url=${encodeURIComponent(play)};end`;
}

/** The app links: STOREFRONT_MOBILE_APP_URL_IOS (App Store), STOREFRONT_MOBILE_APP_URL_ANDROID (Google Play) and the single fallback
    STOREFRONT_MOBILE_APP_URL, each validated alike (https only; anything else counts as not set). For an Android visitor (`userAgent`
    names Android) the Google Play link becomes the intent:// link that opens the installed app; every other visitor keeps the plain links. */
export function mobileApps(source: Record<string, string | undefined> = process.env, userAgent = ""): { ios: string; android: string; fallback: string } {
  const android = httpsLink(source.STOREFRONT_MOBILE_APP_URL_ANDROID);
  return { ios: httpsLink(source.STOREFRONT_MOBILE_APP_URL_IOS), android: /Android/i.test(userAgent) ? androidIntent(android) || android : android, fallback: mobileAppUrl(source) };
}

/** The app links for this request, read from its User-Agent. */
export const mobileAppsFor = (request: Request) => mobileApps(process.env, request.headers.get("user-agent") ?? "");
