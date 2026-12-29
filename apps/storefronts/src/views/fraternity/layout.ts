/* The fraternity portal's own page frame, after the approved mockup (ClickUp z8uq9n1f7z). Nothing here is shared with the store's
   pages: no store brand, icon, manifest, pixel, chat or install prompt. */
import { html, htmlResponse, type Markup } from "../../lib/html.ts";
import { fraternityAsset } from "../../lib/fraternity/assets.ts";
import type { Me } from "../../lib/fraternity/types.ts";
import { svg, type IconName } from "./icons.ts";

export type Notice = { error?: string; ok?: string; fields?: Record<string, string> };

export function page(title: string, body: Markup, status = 200, bodyClass = ""): Response {
  const document = html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#121411">
<title>${title}</title>
<link rel="icon" type="image/webp" href="${fraternityAsset("emblem.webp")}">
<link rel="stylesheet" href="${fraternityAsset("fraternity.css")}">
<script src="${fraternityAsset("fraternity.js")}" defer></script>
</head>
<body class="${bodyClass}">
${body}
</body>
</html>
`;
  return htmlResponse(document, status);
}

export const crest = () => html`<img src="${fraternityAsset("emblem.webp")}" alt="Fraternity emblem" width="1868" height="842">`;

export const brand = (name: string, href: string) => html`<a class="logo" href="${href}">${crest()}<span class="logo-text"><strong>${name}</strong><small>Members &amp; alumni</small></span></a>`;

export function notices(notice: Notice | undefined): Markup {
  return html`${notice?.error ? html`<div class="alert error" role="alert">${notice.error}</div>` : ""}${notice?.ok ? html`<div class="alert ok" role="status">${notice.ok}</div>` : ""}`;
}

export const fieldError = (notice: Notice | undefined, name: string) =>
  notice?.fields?.[name] ? html`<p class="field-error" id="${name}-error">${notice.fields[name]}</p>` : "";

export const empty = (title: string, text: string) => html`<div class="empty"><h3>${title}</h3><p>${text}</p></div>`;

export const icon = (name: IconName, gold = false) => html`<span class="icon${gold ? " gold" : ""}" aria-hidden="true">${svg(name)}</span>`;

/** An email address that wraps, when it must, after the @ or before a dot, never inside a word such as "test". */
export function breakable(value: string): Markup {
  const [local, ...rest] = value.split("@");
  if (!rest.length) return html`${value}`;
  const parts = (text: string) => text.split(".").map((part, i) => html`${i ? html`<wbr>.` : ""}${part}`);
  return html`${parts(local)}<wbr>@${parts(rest.join("@"))}`;
}

/** The short facts under a record's name, each kept whole and wrapping as one. */
export const facts = (...items: (Markup | string | false | null | undefined)[]) => html`<p class="small subtle facts">${items.filter(Boolean).map((item) => html`<span>${item}</span>`)}</p>`;

/** Beside a list's search button on a phone: opens the other filters and says how many are on. The page's script shows it; without
    script every filter stays in view. */
export const filterToggle = (on: number) =>
  html`<button type="button" class="button secondary filter-toggle" aria-expanded="false" hidden>${svg("filters", 18)}Filters${on ? html` <span class="count">${on}</span><span class="sr-only"> on</span>` : ""}</button>`;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return [parts[0], parts.length > 1 ? parts[parts.length - 1] : ""].map((p) => (p ? [...p][0].toUpperCase() : "")).join("");
}

export function avatar(person: { id: string; full_name: string; has_photo: boolean }, extra = ""): Markup {
  return person.has_photo
    ? html`<img class="avatar ${extra}" src="/members/photo/${encodeURIComponent(person.id)}" alt="">`
    : html`<span class="avatar ${extra}" aria-hidden="true">${initials(person.full_name)}</span>`;
}

export type Option = { value: string; label: string };

/** A select the page's script turns into the house dropdown (a box, a panel below it, type to filter). Without script it stays a plain
    select, so the form still works. `placeholder` adds a first, empty choice; `filter` false keeps a short list read-only. */
export function dropdown(o: { id: string; name: string; label: string; options: Option[]; value?: string; placeholder?: string; filter?: boolean; required?: boolean; submit?: boolean }): Markup {
  return html`<select id="${o.id}" name="${o.name}" data-combo data-label="${o.label}"${o.filter === false ? html` data-nofilter` : ""}${o.required ? html` required` : ""}${o.submit ? html` data-autosubmit` : ""}>
${o.placeholder !== undefined ? html`<option value="">${o.placeholder}</option>` : ""}${o.options.map((opt) => html`<option value="${opt.value}"${opt.value === (o.value ?? "") ? html` selected` : ""}>${opt.label}</option>`)}
</select>`;
}

export const BATCHES: Option[] = Array.from({ length: 35 }, (_, i) => ({ value: String(i + 1), label: `Batch ${i + 1}` }));

/** The longest text the API accepts in each field (the backend's fraternity models), so a page never takes what the server refuses. */
export const LIMITS = { firstName: 60, lastName: 59, city: 80, profession: 80, business: 120, link: 200, email: 254, note: 500, reason: 200, location: 200, title: 140, announcement: 5000, description: 5000, heritage: 10000, sms: 160 } as const;

export function input(o: { id: string; name: string; label: string; value?: string; type?: string; required?: boolean; max?: number; hint?: string; autocomplete?: string; placeholder?: string; notice?: Notice; readonly?: boolean; inputmode?: string; accept?: string }): Markup {
  const error = o.notice?.fields?.[o.name];
  return html`<div class="field"><label for="${o.id}">${o.label}</label><input id="${o.id}" name="${o.name}" type="${o.type ?? "text"}" value="${o.value ?? ""}"${o.required ? html` required` : ""}${o.readonly ? html` readonly` : ""}${o.max ? html` maxlength="${o.max}"` : ""}${o.autocomplete ? html` autocomplete="${o.autocomplete}"` : ""}${o.placeholder ? html` placeholder="${o.placeholder}"` : ""}${o.inputmode ? html` inputmode="${o.inputmode}"` : ""}${o.accept ? html` accept="${o.accept}"` : ""}${error ? html` aria-invalid="true" aria-describedby="${o.name}-error"` : ""}>${o.hint ? html`<p class="hint">${o.hint}</p>` : ""}${fieldError(o.notice, o.name)}</div>`;
}

export const PASSWORD_HINT = "At least 8 characters. Not a common word, not only numbers, not close to your name or email.";

/** A password box. It takes no value, so a password can never be written back into a page. No maxlength either: the browser
    would cut a longer one without saying so (the server refuses it instead). The page's script adds the Show button. */
export function passwordInput(o: { id: string; name: string; label: string; autocomplete: "current-password" | "new-password"; hint?: string; placeholder?: string; notice?: Notice }): Markup {
  const error = o.notice?.fields?.[o.name];
  const described = [o.hint ? `${o.id}-hint` : "", error ? `${o.name}-error` : ""].filter(Boolean).join(" ");
  return html`<div class="field"><label for="${o.id}">${o.label}</label><input id="${o.id}" name="${o.name}" type="password" required autocomplete="${o.autocomplete}" autocapitalize="off" spellcheck="false" data-password${o.autocomplete === "new-password" ? html` minlength="8"` : ""}${o.placeholder ? html` placeholder="${o.placeholder}"` : ""}${error ? html` aria-invalid="true"` : ""}${described ? html` aria-describedby="${described}"` : ""}>${o.hint ? html`<p class="hint" id="${o.id}-hint">${o.hint}</p>` : ""}${fieldError(o.notice, o.name)}</div>`;
}

export function textarea(o: { id: string; name: string; label: string; value?: string; rows?: number; max?: number; required?: boolean; hint?: string; notice?: Notice }): Markup {
  return html`<div class="field"><label for="${o.id}">${o.label}</label><textarea id="${o.id}" name="${o.name}" rows="${o.rows ?? 4}"${o.max ? html` maxlength="${o.max}"` : ""}${o.required ? html` required` : ""}>${o.value ?? ""}</textarea>${o.hint ? html`<p class="hint">${o.hint}</p>` : ""}${fieldError(o.notice, o.name)}</div>`;
}

export const hidden = (name: string, value: string | number) => html`<input type="hidden" name="${name}" value="${value}">`;

/** Previous and next links that keep the page's own filters. */
export function pager(url: URL, page: number, pages: number, total: number): Markup {
  if (pages <= 1) return html``;
  const to = (n: number) => {
    const q = new URLSearchParams(url.search);
    q.delete("done");
    q.set("page", String(n));
    return `?${q}`;
  };
  return html`<nav class="pager" aria-label="Pages">${page > 1 ? html`<a class="button secondary" href="${to(page - 1)}">${svg("left", 16)}Previous</a>` : html`<span></span>`}<span class="small subtle">Page ${page} of ${pages} · ${total} in all</span>${page < pages ? html`<a class="button secondary" href="${to(page + 1)}">Next${svg("right", 16)}</a>` : html`<span></span>`}</nav>`;
}

const NAV = [
  { path: "dashboard", name: "Dashboard" },
  { path: "members", name: "Members" },
  { path: "events", name: "Events" },
  { path: "announcements", name: "Announcements" },
  { path: "heritage", name: "Our Heritage" },
  { path: "account", name: "Account Settings" },
] as const;

/* A phone's bottom menu holds the first four; the rest, and Admin and Sign out, are behind More (ruling BROADSWORD-MOBILE-MENU-BOTTOM). */
const BOTTOM = NAV.slice(0, 4);

export function shell(o: { name: string; me: Me; current: string; crumb: string; body: Markup }): Markup {
  const here = (path: string) => (o.current === path ? html` aria-current="page"` : "");
  const item = (path: IconName, label: string) =>
    html`<a class="nav-item${o.current === path ? " active" : ""}" href="/${path}"${here(path)}><span class="nav-icon" aria-hidden="true">${svg(path)}</span>${label}</a>`;
  const admin = o.me.role === "admin";
  const who = { id: o.me.id, full_name: o.me.full_name, has_photo: o.me.has_photo };
  const person = html`<div class="person">${avatar(who, "small")}<div><strong>${o.me.full_name}</strong><span>Batch ${o.me.batch}</span></div></div>`;
  const signOut = html`<form method="post" action="/signout"><button class="nav-item plain" type="submit"><span class="nav-icon" aria-hidden="true">${svg("signout")}</span>Sign out</button></form>`;
  const tab = (path: IconName, label: string) =>
    html`<li><a class="mbn-item${o.current === path ? " is-active" : ""}" href="/${path}"${here(path)}><span class="mbn-pill" aria-hidden="true">${svg(path, 22)}</span><span class="mbn-label">${label}</span></a></li>`;
  const inMore = o.current === "heritage" || o.current === "account" || o.current === "admin";
  return html`<a class="skip" href="#main">Skip to content</a>
<div class="shell">
<aside class="sidebar">${brand(o.name, "/dashboard")}
<nav aria-label="Member portal"><div class="nav-label">Member portal</div>${NAV.map((n) => item(n.path, n.name))}${admin ? item("admin", "Admin") : ""}</nav>
<div class="sidebar-bottom">${signOut}${person}</div>
</aside>
<div class="main-area">
<header class="topbar">${brand(o.name, "/dashboard")}<div class="crumb">Member Portal &nbsp;/&nbsp; <b>${o.crumb}</b></div><div class="topright"><a class="search-bar" href="/members">${svg("search", 16)}Find a member</a><a class="bell" href="/announcements" aria-label="Announcements">${svg("bell", 22)}</a><a class="me-link" href="/account" aria-label="Account Settings">${avatar(who, "small")}</a></div></header>
<main class="content" id="main">${o.body}</main>
</div>
</div>
<nav class="mbn" aria-label="Main menu"><ul>${BOTTOM.map((n) => tab(n.path, n.name))}<li><button type="button" class="mbn-item${inMore ? " is-active" : ""}" popovertarget="more" aria-haspopup="dialog"><span class="mbn-pill" aria-hidden="true">${svg("more", 22)}</span><span class="mbn-label">More</span></button></li></ul></nav>
<div class="more" id="more" popover role="dialog" aria-modal="true" aria-label="More">
<button type="button" class="more-backdrop" popovertarget="more" popovertargetaction="hide" tabindex="-1" aria-hidden="true"></button>
<div class="more-panel"><div class="more-head">${person}<button type="button" class="more-close" popovertarget="more" popovertargetaction="hide" aria-label="Close menu">${svg("close", 22)}</button></div>
<nav aria-label="More pages">${NAV.slice(4).map((n) => item(n.path, n.name))}${admin ? item("admin", "Admin") : ""}</nav>
${signOut}</div>
</div>`;
}

export const heading = (title: string, text: string, action?: Markup) =>
  html`<div class="welcome"><div><h1>${title}</h1><p>${text}</p></div>${action ?? ""}</div>`;

export const publicFooter = () => html`<footer class="footer"><div class="wrap"><span>© Broadsword Clan</span><a href="/privacy-policy">Privacy Policy</a></div></footer>`;

/** The fraternity's own 404, and the two answers when something is wrong. */
export function notFound(name: string): Response {
  return page(`Page not found · ${name}`, html`<main class="message">${brand(name, "/")}<h1>Page not found</h1><p>The page you asked for is not here.</p><a class="button" href="/">Go to the home page</a></main>`, 404, "dark");
}

export function unavailable(name: string, retry: string): Response {
  const response = page(`${name}`, html`<main class="message">${brand(name, "/")}<h1>We could not load this page</h1><p>Please try again in a minute.</p><a class="button" href="${retry}">Try again</a></main>`, 503, "dark");
  response.headers.set("Retry-After", "60");
  return response;
}

export function tooLarge(name: string, back: string): Response {
  return page(`Too large · ${name}`, html`<main class="message">${brand(name, "/")}<h1>That is too large to send</h1><p>The limit is 4 MB for a photo or file, and 2 MB for a CSV file. Please choose a smaller one and try again.</p><a class="button" href="${back}">Go back</a></main>`, 413, "dark");
}

export function forbidden(name: string): Response {
  return page(`Not allowed · ${name}`, html`<main class="message">${brand(name, "/")}<h1>That request was not allowed</h1><p>Open the page again and try once more.</p><a class="button" href="/">Go to the home page</a></main>`, 403, "dark");
}

const MANILA = "Asia/Manila";

export function when(iso: string | null | undefined, withTime = true): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-PH", { timeZone: MANILA, dateStyle: "medium", ...(withTime ? { timeStyle: "short" } : {}) }).format(date);
}

/** An ISO instant as the value of a datetime-local box, in Manila time. */
export function localValue(iso: string | null | undefined): string {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 16);
}

/** The value of a datetime-local box, which the page says is Manila time, as ISO 8601; "" stays undefined. */
export const manilaIso = (value: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00+08:00` : value || undefined);
