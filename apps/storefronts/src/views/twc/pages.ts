/* The TWC team site pages (ClickUp z8uq9mte7t): the bodies only; src/views/twc/layout.ts draws the chrome around them. TWC is a team of
   independent Santé distributors: never TWC Inc., never a Santé branch. No income claim, figure or earnings wording anywhere, and Join the team
   is training and support only (ruling NO-MEMBER-EARNINGS). Every Shop link opens the Santé partner store of the site owner (v.shop_url) in a new
   tab. A body that needs Coach Ed's content is built only when the content exists (src/views/twc/content.ts). */
import { asset } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";
import type { HomeModel } from "../sante/model.ts";
import { eventDate, hasStories, PAGE_PATH, type TwcContent, type TwcEvent, type TwcPage } from "./content.ts";
import { TWC_NAME, TWC_NOT_SANTE, WELLNESS_LINE } from "./layout.ts";

export const PAGE_TITLE: Record<TwcPage, string> = {
  home: `${TWC_NAME} | Independent Santé distributors`,
  about: `About the team | ${TWC_NAME}`,
  products: `Products | ${TWC_NAME}`,
  join: `Join the team | ${TWC_NAME}`,
  events: `Events | ${TWC_NAME}`,
  stories: `Stories | ${TWC_NAME}`,
  faq: `FAQ | ${TWC_NAME}`,
  contact: `Contact | ${TWC_NAME}`,
};

export const PAGE_DESCRIPTION: Record<TwcPage, string> = {
  home: "Techno Wealth Creators is a team of independent Santé distributors who help each other learn the products, serve customers well and grow with the right tools.",
  about: "Who the Techno Wealth Creators team is and how we work. We are independent Santé distributors, not Santé and not a Santé branch.",
  products: "The Santé products our team uses and shares. Orders are placed and paid at the Santé partner store.",
  join: "Training and support for Santé distributors. Say hello and a team member will explain how it works.",
  events: "Trainings and team meet-ups of the Techno Wealth Creators team.",
  stories: "Techno Wealth Creators members, in their own words.",
  faq: "Common questions about the Techno Wealth Creators team, Santé products and member login.",
  contact: "Send a message to the Techno Wealth Creators team.",
};

/** The four product categories, with the photos the site already has. */
const CATEGORIES: { name: string; file: string; alt: string }[] = [
  { name: "Barley", file: "category_barley", alt: "Santé Barley powder, capsules and sachets" },
  { name: "Special drinks", file: "category_drinks", alt: "Santé special drinks" },
  { name: "Essentials", file: "category_essential", alt: "Santé essentials" },
  { name: "Beauty", file: "category_beauty", alt: "Santé beauty products" },
];

function categoryCards(v: HomeModel): Markup {
  return html`<div class="twc-grid twc-four">${CATEGORIES.map((k) => html`
    <a class="twc-card twc-cat" href="${v.shop_url}" target="_blank" rel="noopener noreferrer">
      <picture><source type="image/webp" srcset="${asset(`img/${k.file}.webp`)}"><img src="${asset(`img/${k.file}.png`)}" alt="${k.alt}" width="520" height="520" loading="lazy"></picture>
      <h3>${k.name}</h3><span>Shop at the Sant&eacute; partner store &#8599;</span>
    </a>`)}</div>`;
}

function pageHead(title: string, lead: string): Markup {
  return html`<div class="twc-phead"><div class="twc-wrap"><h1>${title}</h1><p>${lead}</p></div></div>`;
}

function eventCard(e: TwcEvent): Markup {
  const d = eventDate(e.date);
  return html`<div class="twc-card twc-ev">
    ${d ? html`<div class="twc-date" aria-hidden="true"><b>${d.day}</b>${d.month}</div>` : ""}
    <div>
      <h3>${e.title}</h3>
      <p>${d ? d.long : e.date}${e.time ? html` &middot; ${e.time}` : ""}${e.venue ? html` &middot; ${e.venue}` : ""}</p>
      ${e.description ? html`<p>${e.description}</p>` : ""}
      ${/^https:\/\/[^\s"'<>]+$/.test(e.link) ? html`<p><a href="${e.link}" target="_blank" rel="noopener noreferrer">Join or register &#8599;</a></p>` : ""}
    </div>
  </div>`;
}

function storyCards(c: TwcContent & { stories: NonNullable<TwcContent["stories"]> }, limit?: number): Markup {
  return html`${c.stories.slice(0, limit ?? c.stories.length).map((s) => html`<div class="twc-card"><p class="twc-quote">&ldquo;${s.quote}&rdquo;</p><p class="twc-by">${s.name}${s.area ? html`, ${s.area}` : ""}</p></div>`)}`;
}

export function homeBody(v: HomeModel, c: TwcContent): Markup {
  const event = c.nextEvent;
  const stories = hasStories(c) ? c : null;
  return html`
<div class="twc-hero">
  <div class="twc-wrap">
    <p class="twc-eyebrow">Independent Sant&eacute; distributors</p>
    <h1>${TWC_NAME}</h1>
    <p class="twc-lead">A team of Sant&eacute; distributors who help each other learn the products, serve customers well and grow with the right tools.</p>
    <p class="twc-btns"><a class="twc-btn gold" href="${PAGE_PATH.join}">Join the team</a><a class="twc-btn line" href="${v.shop_url}" target="_blank" rel="noopener noreferrer">Shop Sant&eacute; products &#8599;</a></p>
  </div>
</div>
<section><div class="twc-wrap">
  <h2>What you get with the team</h2>
  <div class="twc-grid twc-three">
    <div class="twc-card"><b class="twc-n">01</b><h3>Training</h3><p>Product lessons and step by step guides inside the member dashboard.</p></div>
    <div class="twc-card"><b class="twc-n">02</b><h3>Support</h3><p>Ask questions and get help from people who do the same work.</p></div>
    <div class="twc-card"><b class="twc-n">03</b><h3>Tools</h3><p>Your own links, contacts, order tracking and messages in one place.</p></div>
  </div>
</div></section>
<section class="twc-alt"><div class="twc-wrap">
  <h2>Sant&eacute; products we use and share</h2>
  ${categoryCards(v)}
</div></section>
${event || stories ? html`<section><div class="twc-wrap ${event && stories ? "twc-split" : ""}">
  ${event ? html`<div><h2>Next team event</h2>${eventCard(event)}</div>` : ""}
  ${stories ? html`<div><h2>From the team</h2>${storyCards(stories, 1)}</div>` : ""}
</div></section>` : ""}
<section class="twc-cta"><div class="twc-wrap">
  <h2>Want to learn with us?</h2>
  <p>Send a message and a team member will get back to you.</p>
  <a class="twc-btn gold" href="${PAGE_PATH.contact}">Contact the team</a>
</div></section>
`;
}

export function aboutBody(v: HomeModel, c: TwcContent): Markup | null {
  const i = c.intro;
  if (!i || i.paragraphs.length === 0) return null;
  return html`
${pageHead("About the team", "Who we are and how we work.")}
<section><div class="twc-wrap ${i.photo ? "twc-split" : ""}">
  <div>
    <h2>Who we are</h2>
    <p>${TWC_NAME} (TWC) is a team of independent Sant&eacute; distributors. ${TWC_NOT_SANTE}</p>
    ${i.paragraphs.map((p) => html`<p>${p}</p>`)}
  </div>
  ${i.photo ? html`<div><img class="twc-photo" src="${asset(i.photo.file)}" alt="${i.photo.alt}" loading="lazy">${i.lead ? html`<p class="twc-by"><b>${i.lead.name}</b>, ${i.lead.role}</p>` : ""}</div>` : ""}
</div></section>
`;
}

export function productsBody(v: HomeModel): Markup {
  return html`
${pageHead("Products", "Orders are placed and paid at the Santé partner store.")}
<section><div class="twc-wrap">
  ${categoryCards(v)}
  <p class="twc-note">${WELLNESS_LINE}</p>
  <p><a class="twc-btn blue" href="${v.shop_url}" target="_blank" rel="noopener noreferrer">Open the Sant&eacute; partner store &#8599;</a></p>
</div></section>
`;
}

export function joinBody(v: HomeModel): Markup {
  return html`
${pageHead("Join the team", "Training and support for Santé distributors.")}
<section><div class="twc-wrap">
  <div class="twc-grid twc-three">
    <div class="twc-card"><b class="twc-n">1</b><h3>Say hello</h3><p>Send us your name and mobile number.</p></div>
    <div class="twc-card"><b class="twc-n">2</b><h3>Get to know us</h3><p>A team member explains the training and answers your questions.</p></div>
    <div class="twc-card"><b class="twc-n">3</b><h3>Start learning</h3><p>Use the lessons and tools in the member dashboard.</p></div>
  </div>
  <p><a class="twc-btn blue" href="${PAGE_PATH.contact}">Send us a message</a></p>
  <p class="twc-note">Already a member? ${v.signed_in ? html`<a href="/dashboard/">Open your dashboard</a>` : html`<a href="/dashboard/sign-in/">Member login</a>`}</p>
</div></section>
`;
}

export function eventsBody(c: TwcContent): Markup | null {
  if (!c.nextEvent) return null;
  return html`
${pageHead("Events", "Trainings and team meet-ups.")}
<section><div class="twc-wrap">${eventCard(c.nextEvent)}</div></section>
`;
}

export function storiesBody(c: TwcContent): Markup | null {
  if (!hasStories(c)) return null;
  return html`
${pageHead("Stories", "Our members, in their own words.")}
<section><div class="twc-wrap">
  <div class="twc-grid twc-three">${storyCards(c)}</div>
  <p class="twc-note">Personal experiences. They are not a promise of any result.</p>
</div></section>
`;
}

const FAQ: { q: string; a: string }[] = [
  { q: "Is TWC part of Santé?", a: "No. TWC is a team of independent Santé distributors. We are not a Santé branch." },
  { q: "Where do I buy the products?", a: "At the Santé partner store. Every Shop button on this site takes you there." },
  { q: "How do I use Santé products?", a: "Follow the directions on the product label. Results vary per person. Santé products are designed to complement a healthy lifestyle, not replace medical care." },
  { q: "What does joining the team give me?", a: "Training, support and tools for your work as a Santé distributor." },
  { q: "I already have an account. Where do I sign in?", a: "Use Member login at the top of every page." },
];

export function faqBody(): Markup {
  return html`
${pageHead("FAQ", "Common questions.")}
<section><div class="twc-wrap">
  ${FAQ.map((f, i) => html`<details class="twc-card"${i === 0 ? html` open` : ""}><summary>${f.q}</summary><p>${f.a}</p></details>`)}
</div></section>
`;
}

export function contactBody(v: HomeModel): Markup {
  const f = v.cf;
  const field = (key: "name" | "email" | "subject", type: string, label: string, max: number) => html`
    <div class="twc-field"><label for="cf-${key}">${label}</label>
    <input id="cf-${key}" type="${type}" name="${key}" value="${f.values[key]}" maxlength="${max}"${f.errors[key] ? html` class="bad" aria-invalid="true"` : ""}>
    ${f.errors[key] ? html`<div class="sf-contact-error">${f.errors[key]}</div>` : ""}</div>`;
  const hasContact = v.dist.name || v.biz.contact_email || v.socials.facebook || v.socials.instagram || v.socials.tiktok;
  return html`
${pageHead("Contact", "We read every message.")}
<section><div class="twc-wrap twc-split">
  <div class="twc-card" id="contact-form">
    <form class="cf-form" method="post" action="${v.contact_path}" novalidate>
      <div class="twc-trap" aria-hidden="true"><label>Leave this field empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      ${field("name", "text", "Full name", 120)}
      ${field("email", "email", "Email", 254)}
      ${field("subject", "text", "Subject", 200)}
      <div class="twc-field"><label for="cf-message">Message</label>
      <textarea id="cf-message" name="message" rows="5" maxlength="4000"${f.errors.message ? html` class="bad" aria-invalid="true"` : ""}>${f.values.message}</textarea>
      ${f.errors.message ? html`<div class="sf-contact-error">${f.errors.message}</div>` : ""}</div>
      <button type="submit" class="twc-btn blue">Send message</button>
      ${f.sent ? html`<p class="sf-contact-status twc-ok" role="status">Thanks! Your message has been sent &mdash; we'll get back to you shortly.</p>` : ""}
      ${f.note ? html`<p class="sf-contact-status twc-bad" role="status">${f.note}</p>` : ""}
    </form>
  </div>
  ${hasContact ? html`<div><div class="twc-card">
    <h3>Your TWC contact</h3>
    ${v.dist.name ? html`<div class="twc-dist">
      <div class="twc-avatar" aria-hidden="true">${v.dist.initials}</div>
      <div><div class="twc-label">Independent Sant&eacute; distributor</div><div class="twc-dist-name">${v.dist.name}</div>
      ${v.dist.tel ? html`<a href="tel:${v.dist.tel}">${v.dist.phone}</a>` : ""}</div>
    </div>` : ""}
    ${v.biz.contact_email ? html`<p><a href="mailto:${v.biz.contact_email}">${v.biz.contact_email}</a></p>` : ""}
    <p class="twc-social">
      ${v.socials.facebook ? html`<a href="${v.socials.facebook}" target="_blank" rel="noopener noreferrer">Facebook &#8599;</a>` : ""}
      ${v.socials.instagram ? html`<a href="${v.socials.instagram}" target="_blank" rel="noopener noreferrer">Instagram &#8599;</a>` : ""}
      ${v.socials.tiktok ? html`<a href="${v.socials.tiktok}" target="_blank" rel="noopener noreferrer">TikTok &#8599;</a>` : ""}
    </p>
  </div></div>` : ""}
</div></section>
`;
}
