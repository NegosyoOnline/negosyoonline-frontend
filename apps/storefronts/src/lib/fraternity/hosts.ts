/* Which hosts are fraternity hosts, and the rewrites and headers next.config.ts adds for exactly those hosts.
   STOREFRONT_FRATERNITY_HOSTS is a comma-separated list of host names, read when the app is built (the rewrites) and again on each
   request (the internal tree). Empty or unset: no rewrite, no header rule, and the internal tree answers 404 everywhere.
   No imports, so next.config.ts can load this file. */

export const INTERNAL = "fraternity-site";

/** Lowercase host names without scheme, port, path or trailing dot; anything else is dropped. */
export function fraternityHosts(source: Record<string, string | undefined> = process.env): string[] {
  const hosts = (source.STOREFRONT_FRATERNITY_HOSTS || "")
    .split(",")
    .map((raw) => raw.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "").split(/[/?#]/)[0].replace(/:\d*$/, "").replace(/\.+$/, ""))
    .filter((host) => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/.test(host));
  return [...new Set(hosts)];
}

/* Next matches a `has` host value as a regular expression against the whole lowercased host name, without the port. */
const onHost = (host: string) => [{ type: "host" as const, value: host.replace(/[.]/g, "\\.") }];

export function fraternityRewrites(hosts: string[]) {
  return hosts.flatMap((host) => [
    /* First, so that asking for the internal tree by name is a 404 and the rule below is never chained back onto it. */
    { source: `/${INTERNAL}/:rest*`, has: onHost(host), destination: `/${INTERNAL}/not-found` },
    /* Everything else, the root included. Left alone: Next's own files, the fraternity's assets and the domain probe. */
    { source: `/:path((?!_next/|assets/fraternity/|\\.well-known/|${INTERNAL}(?:/|$)).*)`, has: onHost(host), destination: `/${INTERNAL}/:path` },
  ]);
}

const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

/* Appended after every other header rule: for one key the last matching rule wins, so these replace the store's policy on these hosts. */
export function fraternityHeaders(hosts: string[]) {
  return hosts.map((host) => ({
    source: "/:path*",
    has: onHost(host),
    headers: [
      { key: "Content-Security-Policy", value: POLICY },
      { key: "Referrer-Policy", value: "same-origin" },
    ],
  }));
}
