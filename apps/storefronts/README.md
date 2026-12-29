# NegosyoOnline storefronts

The public pages of a Subscriber's site. Staging is `https://<address>.storefronts-staging.negosyonline.com` (Vercel project `negosyoonline-storefronts`, deployed from `main`).

The server draws every page. A request arrives for some host; the server asks Django whether a site is served there and, if so, returns the finished HTML page. Django stays authoritative: this app holds no tenant rule of its own, and the browser never calls the API.

## How a page is answered

1. `src/lib/host.ts` cleans the request's `Host` header. The host is untrusted and is only a lookup value.
2. `src/lib/django.ts` calls `GET <STOREFRONT_API_BASE>/storefront/v1/site/?host=<host>` with `Authorization: Bearer <STOREFRONT_SERVER_SECRET>`, never cached, 5-second limit. The surface is described in the backend's `docs/runbooks/storefront.md`.
3. A served Santé site gets its page. Everything else gets the neutral 404 (`src/views/neutral.ts`): a host that is not a served site, a site of another template, a path with no page, the API down or slow, a wrong or missing secret. Unknown fails closed, and the reason goes to the server log without the secret or the URL.

Pages are route handlers that return whole HTML documents (`src/app/route.ts`, `src/app/[...path]/route.ts`), not React components. Documents are built with the `html` tag in `src/lib/html.ts`, which escapes every interpolated value unless it is explicitly marked safe. No page carries an inline script (the JSON-LD data blocks of the two indexable pages are data, not code).

Page templates live in `src/views/`, not `src/pages/`: Next.js treats a `src/pages` folder as its Pages Router.

| Path | Answer |
| --- | --- |
| `/` | A served Santé site: the Santé home (with `?contact=sent`, the form shows its thank-you line). Otherwise the neutral 404. |
| `/contact/` | A post from a served Santé site: the form is handed to Django (`POST /storefront/v1/contact/`, with the server credential), which emails it to the store's own contact email. Sent: a redirect to `/?contact=sent#contact-form`, the home with the thank-you line, so a reload sends nothing twice. Fields refused: the home again (400) with each error under its field. More than 10 messages in an hour from one address: the home again (429) with "Too many messages from this connection. Please try again later." Anything else (the store has no contact email, the API down or slow): the home again with the "could not send" note. The typed values are kept, and the browser shows the answer at the "Send a Message" card. Nothing of the message is stored or logged here. Any other method, or any other host: the neutral 404. A post that asks for JSON (`Accept: application/json`, the page's script) gets the same outcome as a small answer instead of a page: `{"state":"sent"}` (200), `{"state":"invalid","errors":{…}}` (400), `{"state":"limited","note":…}` (429) or `{"state":"failed","note":…}` (200). |
| `/chat/send/` and `/chat/poll/` | The website chat widget's two calls (`public/assets/sante/js/chat-widget.js`, `src/lib/chat-flow.ts`). Only a same-origin JSON post from a served Santé site is answered; any other method, host or shape is the neutral 404. They call Django server to server (`POST /storefront/v1/chat/send/` and `/poll/`, host and visitor address from this server, never the browser's own). The visitor's secret is made by Django on the first message and kept here in the HttpOnly `no_chat` cookie (host only, SameSite=Lax, Secure with the `__Host-` prefix on https, 30 days idle: every answer for a known conversation sets it again); the page script never sees it, and a wrong or stale secret gets the empty answer. Answers: `{ok, state, available, messages}` (state `none`, `open`, `closed` or `paused`) or `{ok:false, error}` with `failed`, `limited`, `links`, `email`, `empty`, `too_long` or `too_fast`. Django's 404 (chat switched off, `INQUIRY_WEBCHAT_ENABLED`) is the neutral 404, so the widget draws nothing: it ships dark. A poll with no conversation that Django answers "paused" gets `available:false` (the same answer covers an owner who has chat off). |
| `/.well-known/negosyoonline-probe?n=<nonce>` | The answer to the domains worker's HTTPS probe of a hostname being connected (`src/app/.well-known/negosyoonline-probe/route.ts`). With a nonce of 16 to 64 characters of `A-Z a-z 0-9 _ -`, it asks Django `GET /storefront/v1/domain-probe/?host=` (server credential, never cached) and, if Django knows the host, answers `{"site": <public id>, "n": <nonce>}` with `Cache-Control: no-store`. It answers by domain state, not by billing state. No nonce, a bad nonce, a host Django does not know (also while the backend's `DOMAINS_ENABLED` is off), the API down, or any method but GET: the neutral 404. Nothing else is in the answer. |
| `/assets/sante/*` | The approved Santé files and this storefront's one own script, served as static files. |
| anything else | The neutral 404, with or without a trailing slash, any method. |

Every page is sent with `Cache-Control: no-store` and `X-Robots-Tag: noindex`, with two exceptions (ClickUp z8uq9mh8n9, Coach Ed's ruling 1100430000599937 "SEO: A"): the home `/` and the Membership Pack landing page `/funnel/membership-pack/landing-page/` are indexable. They opt in with `htmlResponse(document, 200, { index: true })`, which leaves out the header, and they carry no robots meta; the default stays noindex for every other route (checkout, onboarding, dashboard, chat, contact, QR, PDF, bell, orders, portal, shop, policy pages and the neutral 404), and the home's `?contact=sent` view stays noindex. Their head tags (description, canonical without the query string, Open Graph, Twitter, icons) and the JSON-LD data blocks (Organization on both, Product on the landing page, the price from the pack) come from `src/lib/seo.ts`, built per site from the store data and the served host. A JSON-LD block is data, not a script that runs, and its text is escaped so no value can close it. `/robots.txt` and `/sitemap.xml` answer only for a served Santé site (the neutral 404 otherwise), and `/favicon.ico` sends a served site to its icon file.

## The Santé home

`src/views/sante/home.ts` is the approved home page and its basket drawer, transcribed by script from TWCinc's `home.html` and `_store_drawer.html` (commit `ac483675c`): markup, class names, text, order and inline styles are the template's, character for character. Do not reformat it. Its header lists the few places where it differs on purpose. `src/views/sante/model.ts` builds what the page shows from the storefront surface's answer.

The page shows the store's own contact email and the distributor's mobile. The "Office Location" block is the Santé head office, fixed text, as the approved template prints it. The business seal and the distributor photo are off until private files exist. The basket is always empty: no product page exists yet. Links to pages of later slices (`/products/`, `/cart/`, `/checkout/`, `/dashboard/…`, `/funnel/…`) are kept as approved and answer the neutral 404 for now.

### Send a Message

All four fields are required; Subject Topic becomes part of the email's subject line (Coach Ed, 2026-11-11). `public/assets/sante/js/contact-form.js` sends the form to `/contact/` in the background, so the page does not reload, jump or scroll. A form with a plainly empty field shows its red lines at once. Otherwise a popup opens with a progress beat for at least two seconds, then shows "Thanks! Your message has been sent — we'll get back to you shortly." with a Close button, and the form is cleared. A refused, limited or failed send closes the popup and shows the red lines or the note in the form, with the typed values kept. The popup is the checkout code popup of `pack-storefront.css` (`.sf-modal`, `.sf-modal-card`, `.sf-modal-close`, `.sf-otp-loading`), built from elements, never from markup text. With scripts off the form posts as a plain page, as the table above says.

### The website chat widget

`js/chat-widget.js` and `css/chat-widget.css` are this storefront's own files (ClickUp z8uq9mfj12, G3 PR3), linked on the home and the products and product pages. The script draws nothing until its first poll to `/chat/poll/` says chat is available. Launcher: "Chat with us" and an icon, the icon alone under 641 px, where the panel is a full-screen sheet. It follows the page theme (`html[data-theme="dark"]`) with no setting of its own. It polls every 20 s while open, every 60 s after 10 minutes without the visitor doing anything, and stops after 30 minutes. Every word from the server or the visitor is shown with `textContent`, never as markup or a link. The visitor's own messages and the store's replies are kept in the browser's `localStorage` (`no-chat-log`, per store host; texts, ids, times and sides only), so a reload, a closed tab or a later visit still shows them (Coach Ed's ruling Db). They are dropped 30 days after the last write (the chat cookie's lifetime) or when the server no longer knows the visitor; on a shared device earlier messages show until then. Django returns only the store's replies. The first poll's answer is remembered in `sessionStorage` (`no-chat-probe`) for 60 s per host, so browsing several pages costs one poll a minute. The visitor wording is placeholder wording (D6) until Coach Ed approves it.

### The visitor's address

The API counts messages per visitor address, so `/contact/` passes one with the form (`src/lib/visitor.ts`). Only on Vercel (`VERCEL=1`, set by the platform), and only from `x-vercel-forwarded-for`, which Vercel writes itself with the address of the client that connected, replacing anything the visitor sent. `x-forwarded-for` is not read. Anywhere else, a local run included, the address is sent empty and the API counts all such visitors together. The address is never logged.

### Assets

The 24 approved files are in `public/assets/sante/{css,js,img}`, byte for byte as in TWCinc (except `js/pack-busy.js`, which now carries the clicked button's name and value and sends one busy form at a time). A page links them through `asset()` in `src/lib/assets.ts`, which adds `?v=<first 8 characters of the file's SHA-256>`. To change a file: replace it, run `shasum -a 256` on it, and put the first 8 characters on its line in `src/lib/assets.ts`. `tests/assets.test.ts` fails while the two disagree. `js/contact-form.js` is the one file there that is not from TWCinc: it is written for this storefront and linked the same way.

## Configuration

Read on each request by `src/lib/env.ts`, on the server only. None is prefixed `NEXT_PUBLIC_`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `STOREFRONT_SERVER_SECRET` | none | The one credential for the Django storefront surface; the same value as on the API. At least 32 characters. Unset or shorter: every page is the neutral 404 and Django is not called. |
| `STOREFRONT_API_BASE` | `https://api-staging.negosyonline.com` | The API origin, so a deploy with no variables set never talks to production. |
| `STOREFRONT_MEMBER_HOST` | unset | The one host that serves the member dashboard (the official Santé site's host; prod `dash.twcako.com`). Set, the member routes answer only there, and the TWC look is decided by the site's id (the site this host belongs to), not by the request host. Unset: no member host and no TWC look anywhere (staging today, CI, tests). Lowercase host name, no scheme, path or port. Local: `dash.twctest.com`. |
| `STOREFRONT_MEMBER_SITE_HOST` | unset | The public host of the member site itself (prod `www.twcako.com`), for when the member host is one the API cannot look up. A request on the member host is looked up as this host, and the member site is found by it. Needs `STOREFRONT_MEMBER_HOST`. Same form as the member host. Local: `www.twctest.com`. |
| `STOREFRONT_HOST_ALIASES` | unset | Local use only. `from=to` pairs, comma-separated: a request for host `from` is looked up as `to`. Leave unset on Vercel. |
| `STOREFRONT_FRATERNITY_HOSTS` | unset | Host names, comma-separated, that serve the fraternity portal instead of a store. Read when the app is built (the rewrites and header rules) and again on each request, so a new or changed host needs a redeploy. Unset or empty: there is no fraternity host. Every host not listed is unaffected. |
| `STOREFRONT_LOCAL_MEDIA_ORIGIN` | unset | **Local development only; never set on Vercel.** Exactly a loopback http origin with a port, `http://127.0.0.1:<port>` or `http://localhost:<port>`, no path (for example the local API's media stand-in, `http://127.0.0.1:8141`). When set and valid, product photos under that origin are shown and the origin is added to the CSP `img-src`. Unset, or any other value (https, another host, a path), is ignored and photos come only from `https://*.public.blob.vercel-storage.com`. Read when the server starts (the CSP is built then), so restart the dev server after changing it. |
| `STOREFRONT_XENDIT_FAKE_ORIGIN` | unset | **Local preview only; never set on Vercel.** Exactly the origin of the backend's fake Xendit, for example `http://127.0.0.1:8000`. When set and `NODE_ENV` is not `production`, a pay address on that origin under `/fake-xendit/invoice/` is followed like a Xendit one. Ignored in every production build (Vercel, previews included); the CSP is not widened. |
| `STOREFRONT_MOBILE_APP_URL_IOS` | unset | An https link to the Santé Mobile App on the App Store. Shown as an "App Store" button wherever a signed-in member is pointed to the app (member Home, Membership, Help, the notice in place of the cart and checkout). Anything but https counts as not set. Server only. |
| `STOREFRONT_MOBILE_APP_URL_ANDROID` | unset | The same on Google Play, shown as a "Google Play" button; for an Android visitor (read from the request's User-Agent) the button is an `intent://` link, built from the link's `id=` package name, that opens the installed app and falls back to this Google Play link. Server only. |
| `STOREFRONT_MOBILE_APP_URL` | unset | The single fallback link to the Santé Mobile App, used (as one "Open the Santé Mobile App" button) only when neither store link above is set. Unset (or not https) with no store link shows the plain "Ask us for the Santé Mobile App link." text and no button. Server only. |

The secret is set by Coach Ed. It never goes in code, a test, a log line or a pull request. Local values live in `.env.local`, which is ignored.

## Headers

`next.config.ts` sends, on every path: the CSP (`script-src 'self'`; styles from this origin, inline `style` attributes and Google Fonts; images from this origin and `data:`; no framing; forms post to this origin only), `Strict-Transport-Security` without `includeSubDomains` or `preload`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy` and `Permissions-Policy`. `/assets/*` is cached for one hour.

## Local use

The API runs locally with `SITE_PARENT_HOST=negosyotest.com`, `BILLING_ENABLED=1`, `STOREFRONT_ENABLED=1` and a test secret. In `.env.local` here:

```
STOREFRONT_API_BASE=http://127.0.0.1:8032
STOREFRONT_SERVER_SECRET=<the local API's test secret>
STOREFRONT_HOST_ALIASES=www.twctest.com=<address>.negosyotest.com,dash.twctest.com=<address>.negosyotest.com
STOREFRONT_MEMBER_HOST=dash.twctest.com
STOREFRONT_MEMBER_SITE_HOST=www.twctest.com
```

`<address>` is the test Site that stands for the member site (TWC). With the two member settings above, that Site shows the TWC look (member dashboard and sign-in, team pages, buyer portal, cookie notice, the "We're updating the site." page) on `dash.twctest.com` and `www.twctest.com`; every other test Site keeps the Santé store look, and the Membership Pack and Upgrade Sale funnels keep theirs. Leave both unset to see the plain Santé look. Both hosts point at `127.0.0.1` through `/etc/hosts`.

```bash
pnpm dev
```

A site opens at `http://<address>.negosyotest.com:3002/` (HTTP, port 3002, local), and the member site at `http://dash.twctest.com:3002/` (member dashboard) and `http://www.twctest.com:3002/` (team pages) through the aliases. Without a hosts entry: `curl -H "Host: <address>.negosyotest.com" http://127.0.0.1:3002/`.

## Checks

```bash
pnpm lint
```

```bash
pnpm test
```

```bash
pnpm build
```

Tests are `tests/*.test.ts`, run by `node --test` (Node 22 runs TypeScript directly, which is why imports inside `src/` spell the `.ts` extension).
