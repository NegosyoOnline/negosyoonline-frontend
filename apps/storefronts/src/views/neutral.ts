/* The neutral answer: no site name, no product name, no script. Every host that is not a
   served site, and every path that has no page, gets this and nothing more. */
import { html, htmlResponse, safe, type Markup } from "../lib/html.ts";
import { TWC_MEMBER_BRAND } from "./twc/brand.ts";

export const NOT_FOUND_TEXT = "Page not found.";

export function neutralDocument(text: string): Markup {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${text}</title>
</head>
<body>
<p>${text}</p>
</body>
</html>
`;
}

export function neutralNotFound(): Response {
  return htmlResponse(neutralDocument(NOT_FOUND_TEXT), 404);
}

export const UNAVAILABLE_HEADING = "We're updating the site.";
export const UNAVAILABLE_TEXT = "Please try again in a minute.";

/* The "Try again" button on the member host (TWC): the TWC navy in place of the Santé green; the rest of the page is neutral. */
const TWC_BTN_CSS = `:root{--btn:${TWC_MEMBER_BRAND.color};--btn-text:#fff}@media (prefers-color-scheme:dark){:root{--btn:#c5cae9;--btn-text:#0d1b6e}}`;

/** The answer while the API is down (a rollout, say). The site is not known at that point, so it names no site, host or
    error. "Try again" is a plain link back to the same page, so it needs no script. Inline CSS only (the policy allows it). */
export function siteUnavailable(retryPath: string, twc = false): Response {
  const document = html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<title>${UNAVAILABLE_HEADING}</title>
<style>
:root{--bg:#f4f6f4;--card:#fff;--text:#1c2a22;--muted:#5a6b61;--line:#dfe6e1;--btn:#0b5d34;--btn-text:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#101612;--card:#18211b;--text:#eef3ef;--muted:#a3b3a9;--line:#2b3a31;--btn:#2f9e63;--btn-text:#04170d}}
${twc ? safe(TWC_BTN_CSS) : ""}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.5}
main{width:100%;max-width:420px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:32px 24px;text-align:center}
h1{margin:0 0 8px;font-size:1.375rem;line-height:1.3}
p{margin:0 0 24px;color:var(--muted)}
a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 24px;border-radius:8px;background:var(--btn);color:var(--btn-text);font-weight:600;text-decoration:none}
a:focus-visible{outline:2px solid var(--text);outline-offset:2px}
</style>
</head>
<body>
<main>
<h1>${UNAVAILABLE_HEADING}</h1>
<p>${UNAVAILABLE_TEXT}</p>
<a href="${retryPath}">Try again</a>
</main>
</body>
</html>
`;
  const response = htmlResponse(document, 503);
  response.headers.set("Retry-After", "60");
  return response;
}
