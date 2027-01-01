/* The TWC team site pages (ClickUp z8uq9mte7t): the bodies only; src/views/twc/layout.ts draws the chrome around them. The section order and the
   presentation follow the TWC Inc site (source: /Users/edgeronilla/Dev/twcinc/app/business_sites/templates/business_sites/twc_website/main_site/
   home.html), with every text rewritten for a team of independent Santé distributors. No dropshipping, business-solutions or university claim,
   no income, commission or earnings wording, no figure that is not in the site's own data (ruling NO-MEMBER-EARNINGS). The price is never written
   here: it comes from the Membership Pack read (src/lib/twc.ts). The pack's inclusions are the approved Membership Pack page's own lines. */
import { asset } from "../../lib/assets.ts";
import { html, type Markup } from "../../lib/html.ts";
import type { TwcOffer } from "../../lib/twc.ts";
import type { HomeModel } from "../sante/model.ts";
import { PAGE_PATH, TWC_SEC, TWC_TIN, type TwcPage } from "./content.ts";
import { joinButton, memberLink, SIGN_IN_PATH, TWC_NAME, TWC_NOT_SANTE, TWC_STANCE } from "./layout.ts";

export const PAGE_TITLE: Record<TwcPage, string> = {
  home: `${TWC_NAME} | Your Business. Your System. Your Rules.`,
  about: `About Us | ${TWC_NAME}`,
  why: `Why TWC | ${TWC_NAME}`,
  help: `Help and Contact | ${TWC_NAME}`,
};

export const PAGE_DESCRIPTION: Record<TwcPage, string> = {
  home: "Techno Wealth Creators is a recognized Santé Barley team of independent distributors. Learn the products, train with the team and start with a guided system.",
  about: "Who Techno Wealth Creators is, what we stand for and the people behind it. We are independent Santé distributors, not Santé and not a Santé branch.",
  why: "Why join the Techno Wealth Creators team: a guided start, live trainings and a community, with one clear price.",
  help: "Questions about the Techno Wealth Creators team, the Preferred Membership or signing in? Send us a message.",
};

/** What the Preferred Membership includes: the lines of the approved Membership Pack page (src/views/sante/pack-landing.ts), copied as they read
    there. The one change: the page's dash in the sachet line is a comma here, because the team site writes no em dash. */
export const PACK_INCLUSIONS: string[] = [
  "2 boxes of Santé Barley 10’s with Stevia",
  "10 individually packed 3g sachets per box, 20 sachets total",
  "One qualifying purchase unlocks Lifetime Membership",
  "Free shipping nationwide",
  "Save 40% on qualifying future purchases",
  "No renewal fees, monthly quotas, or maintenance purchases",
];

/** The same lines while the pack is the canister and free shaker (ClickUp z8uq9mywgt). */
export const CANISTER_INCLUSIONS: string[] = [
  "1 canister of Santé Barley with Stevia (200g)",
  "FREE shaker, while supplies last",
  ...PACK_INCLUSIONS.slice(2),
];

const inclusions = (offer: TwcOffer | null): string[] => (offer?.canister ? CANISTER_INCLUSIONS : PACK_INCLUSIONS);

const PACK_NOT_AVAILABLE = "The Membership Pack is not open for orders right now. Send us a message and we will let you know when it is.";

/** The primary call to action of a section: Join when the pack can be bought now, otherwise a link to the Help page. */
function cta(offer: TwcOffer | null, cls = "twc-btn gold lg"): Markup {
  return offer?.checkout ? joinButton(offer, cls) : html`<a class="${cls}" href="${PAGE_PATH.help}">Ask about membership</a>`;
}

function pageHead(kicker: string, title: string, lead: string): Markup {
  return html`<section class="twc-phead"><div class="twc-wrap"><p class="twc-kicker light">${kicker}</p><h1>${title}</h1><p>${lead}</p></div></section>`;
}

function finalCta(offer: TwcOffer | null, title: string, text: string): Markup {
  return html`<section class="twc-final"><div class="twc-wrap">
  <h2>${title}</h2>
  <p>${text}</p>
  <p class="twc-btns">${cta(offer)}</p>
</div></section>`;
}

const tick = html`<i class="twc-tick" aria-hidden="true">&#10003;</i>`;
const cross = html`<i class="twc-cross" aria-hidden="true">&#10005;</i>`;

/* ---------------------------------------------------------------- home */

const SHIFT_POINTS: { title: string; text: string }[] = [
  { title: "Good products are not enough on their own", text: "Anyone can share a product. What helps is knowing it well, explaining it clearly and having people to learn with." },
  { title: "Learning alone is slow", text: "Scattered videos and chats leave you guessing. A guided path tells you what to do next." },
  { title: "A team makes it easier", text: "Training, answers and tools that work together beat piecing everything together yourself." },
];

const OLD_WAY = ["Learn everything by trial and error", "Guess how to explain the products", "Keep scattered chats and notes", "Wait for answers with no one to ask", "Start with no clear next step"];
const NEW_WAY = ["Follow a guided path from day one", "Learn the products with live trainings", "Keep your links, contacts and messages in one place", "Ask the team and get help", "Know your next step every time you sign in"];

const NEW_STEPS: { n: string; tag: string; title: string; text: string }[] = [
  { n: "01", tag: "Guided System", title: "Start With a Guided System", text: "Instead of guessing what to do next, follow a clear path made for people who are new to Santé Barley." },
  { n: "02", tag: "Product Knowledge", title: "Know the Products You Share", text: "Learn what the Santé Barley range is, how it is used and how to talk about it in plain, honest words." },
  { n: "03", tag: "Training + Community", title: "Train and Learn With the Team", text: "Join live trainings and a community of Filipinos who learn the same products and help each other." },
  { n: "04", tag: "Tools", title: "Keep Everything in One Place", text: "Use your member dashboard for your links, contacts, orders and messages, so nothing is scattered." },
];

const PILLARS: { id: string; tab: string; title: string; lead: string; points: string[] }[] = [
  { id: "products", tab: "Santé Barley Products", title: "Know the Santé Barley range", lead: "The Santé Barley products are what the team is built around. You learn what each one is and how people use it.",
    points: ["Barley powder, special drinks, essentials and beauty", "Plain product know-how for you and your customers", "Orders are placed and paid at the Santé partner store", "Free shipping nationwide with the Membership Pack"] },
  { id: "training", tab: "TWC Training", title: "Learn with live trainings", lead: "Training is how the team starts people well: step by step, in simple words, with room to ask questions.",
    points: ["Live trainings with the team", "Beginner-friendly guidance, one step at a time", "Product knowledge and how to share it honestly", "Support from people who do the same work"] },
  { id: "community", tab: "TWC Community", title: "Grow with a community", lead: "You are not on your own. The team is made of independent Santé distributors who share what they learn.",
    points: ["A Filipino community that learns together", "Ask questions and get answers from the team", "Your own links, contacts, orders and messages in one dashboard", "A place to share what you learn"] },
];

const STARTER_PATH: { n: string; title: string; text: string }[] = [
  { n: "1", title: "Join TWC", text: "Choose the Preferred Membership and check out with the Membership Pack." },
  { n: "2", title: "Receive Your Pack", text: "Your 2 boxes of Santé Barley 10’s with Stevia are shipped to you, free nationwide." },
  { n: "3", title: "Sign In", text: "Use Login to open your member dashboard." },
  { n: "4", title: "Learn With the Team", text: "Follow the guided steps, join the live trainings and ask the community." },
];

const starterPath = (offer: TwcOffer | null): typeof STARTER_PATH => (offer?.canister
  ? STARTER_PATH.map((s) => (s.n === "2" ? { ...s, text: "Your canister of Santé Barley with Stevia and your free shaker are shipped to you, free nationwide." } : s))
  : STARTER_PATH);

const PROOF: { title: string; text: string }[] = [
  { title: "Live trainings", text: "Real sessions with real people on the team." },
  { title: "Filipino-built", text: "Made by Filipinos, for Filipinos, in our own words." },
  { title: "Guided system", text: "A clear path, so you always know what comes next." },
  { title: "Santé Barley team", text: "A recognized team of independent distributors." },
];

export function faqList(price: string | null, canister = false): { q: string; a: string }[] {
  const pack = canister ? "1 canister of Santé Barley with Stevia and a free shaker, while supplies last," : "2 boxes of Santé Barley 10’s with Stevia,";
  const priced = price ? `${price} ` : "";
  return [
    { q: "Is TWC part of Santé?", a: "No. TWC is a team of independent Santé distributors. We are not a Santé branch." },
    { q: "What is the Preferred Membership?", a: `It is the TWC membership: a ${priced}one-time payment for the Membership Pack of ${pack} which unlocks Lifetime Membership.` },
    { q: "Is the price a joining fee?", a: `No. The price is payment for your Membership Pack of ${canister ? "1 canister of Santé Barley with Stevia and a free shaker" : "2 boxes of Santé Barley 10’s with Stevia"}. Your qualifying purchase unlocks Lifetime Membership, with no separate membership joining fee.` },
    { q: "Is shipping included?", a: "Yes. Free nationwide shipping in the Philippines is included with the Membership Pack." },
    { q: "Do I need to renew my membership?", a: "No. Your Lifetime Membership does not require an annual or recurring membership renewal fee, monthly quotas or maintenance purchases." },
    { q: "Where do I buy Santé products after I join?", a: "At the Santé partner store. Orders are placed and paid there." },
    { q: "I already have an account. Where do I sign in?", a: "Use Login at the top of every page." },
    { q: "How do I use Santé products?", a: "Follow the directions on the product label. Results vary per person. Santé products are designed to complement a healthy lifestyle, not replace medical care." },
  ];
}

function priceCard(offer: TwcOffer): Markup {
  return html`<section class="twc-sec alt" id="pricing"><div class="twc-wrap">
  <div class="twc-head"><p class="twc-kicker">Simple. Clear. One price.</p><h2>The Preferred Membership</h2></div>
  <div class="twc-price-card">
    <p class="twc-price-name">Preferred Membership</p>
    <p class="twc-price"><span>${offer.price}</span> one-time</p>
    <ul class="twc-checks">${inclusions(offer).map((i) => html`<li>${tick}${i}</li>`)}</ul>
    ${offer.checkout ? html`<p><a class="twc-btn gold lg block" href="${offer.checkout}">Join for ${offer.price}</a></p>` : html`<p class="twc-note">${PACK_NOT_AVAILABLE}</p>`}
    <p class="twc-note">One-time payment for the Membership Pack. No renewal fee.</p>
  </div>
</div></section>`;
}

export function homeBody(v: HomeModel, offer: TwcOffer | null): Markup {
  void v;
  return html`
<section class="twc-hero"><div class="twc-wrap">
  <div class="twc-hero-in">
    <img class="twc-hero-logo" src="${asset("img/twc-logo-stacked-light.svg")}" alt="${TWC_NAME}" width="220" height="167">
    <h1>Your Business.<br><span>Your System.</span><br>Your Rules.</h1>
    <p class="twc-hero-sub">${TWC_NAME} is a team of independent Sant&eacute; Barley distributors. Learn the products, train with the team and start with a guided system.</p>
    <p class="twc-btns">${cta(offer)}<a class="twc-btn line lg" href="${PAGE_PATH.why}">Why TWC?</a></p>
    <ul class="twc-trust">
      <li><b>TWC Inc SEC ${TWC_SEC}</b></li>
      <li><b>TIN ${TWC_TIN}</b></li>
      <li><b>Recognized Sant&eacute; Barley team</b></li>
    </ul>
  </div>
</div></section>

<section class="twc-sec" id="market-shift"><div class="twc-wrap">
  <div class="twc-head"><p class="twc-kicker">The market has changed</p><h2>The Old Way of Learning and Sharing Is No Longer Enough</h2>
  <p>Many people want to share good products, but doing it alone is slow and confusing. A guided start makes the difference.</p></div>
  <div class="twc-shift">
    <div class="twc-shift-points">${SHIFT_POINTS.map((p) => html`<div class="twc-card"><h3>${p.title}</h3><p>${p.text}</p></div>`)}</div>
    <div class="twc-vs">
      <div class="twc-vs-col old"><p class="twc-tag">Old way</p><h3>Going It Alone</h3><ul>${OLD_WAY.map((t) => html`<li>${cross}${t}</li>`)}</ul></div>
      <div class="twc-vs-col new"><p class="twc-tag">New way</p><h3>A Guided Team System</h3><ul>${NEW_WAY.map((t) => html`<li>${tick}${t}</li>`)}</ul></div>
    </div>
  </div>
  <p class="twc-center">${cta(offer)}</p>
</div></section>

<section class="twc-sec alt" id="new-way"><div class="twc-wrap">
  <div class="twc-head"><p class="twc-kicker">A smarter start</p><h2>A Smarter Way to Start With Santé Barley</h2>
  <p>You do not need to figure it all out yourself. Start with guided training, product knowledge, a community and tools that keep you organized.</p></div>
  <div class="twc-grid four">${NEW_STEPS.map((s) => html`<div class="twc-card step"><b class="twc-num">${s.n}</b><p class="twc-tag">${s.tag}</p><h3>${s.title}</h3><p>${s.text}</p></div>`)}</div>
</div></section>

<section class="twc-sec dark" id="pillars"><div class="twc-wrap">
  <div class="twc-head"><p class="twc-kicker gold">The TWC team</p><h2>Three Pillars. <span class="twc-gold">One Team.</span></h2>
  <p>Products, training and community work together, so you learn with people instead of alone.</p></div>
  <div class="twc-tabs" data-twc-tabs>
    <div class="twc-tablist" role="tablist" aria-label="TWC pillars">
      ${PILLARS.map((p, i) => html`<button type="button" role="tab" class="twc-tabbtn${i === 0 ? " active" : ""}" id="tab-${p.id}" aria-controls="panel-${p.id}" aria-selected="${i === 0 ? "true" : "false"}">${p.tab}</button>`)}
    </div>
    ${PILLARS.map((p, i) => html`<div class="twc-panel${i === 0 ? " active" : ""}" role="tabpanel" id="panel-${p.id}" aria-labelledby="tab-${p.id}">
      <h3>${p.title}</h3>
      <p>${p.lead}</p>
      <ul class="twc-checks">${p.points.map((t) => html`<li>${tick}${t}</li>`)}</ul>
    </div>`)}
  </div>
</div></section>

<section class="twc-sec" id="starter-path"><div class="twc-wrap">
  <div class="twc-head"><p class="twc-kicker">Your starter path</p><h2>Start in 4 Steps</h2>
  <p>The Preferred Membership gives you one clear way in: the Membership Pack, your member dashboard and the team.</p></div>
  <ol class="twc-grid four steps">${starterPath(offer).map((s) => html`<li class="twc-card step"><b class="twc-num round">${s.n}</b><h3>${s.title}</h3><p>${s.text}</p></li>`)}</ol>
</div></section>

<section class="twc-sec alt" id="what-you-get"><div class="twc-wrap twc-split">
  <div>
    <p class="twc-kicker">What you get</p>
    <h2>Everything in the Membership Pack${offer ? html` for ${offer.price}` : ""}</h2>
    <p>One purchase. A clear list of what you receive, with nothing hidden.</p>
    <ul class="twc-checks">${inclusions(offer).map((i) => html`<li>${tick}${i}</li>`)}</ul>
    <p class="twc-note">${TWC_STANCE}</p>
  </div>
  <div class="twc-photo-wrap"><img src="${asset("img/twc-why.webp")}" alt="A live TWC training with members holding their certificates" width="800" height="500" loading="lazy"></div>
</div></section>

<section class="twc-sec" id="proof"><div class="twc-wrap">
  <div class="twc-head"><p class="twc-kicker">A team you can see</p><h2>Built With <span class="twc-blue">Real</span> People, Real Training and Real Community</h2>
  <p>TWC is a Filipino team that learns together through live trainings and community events.</p></div>
  <div class="twc-grid four">${PROOF.map((p) => html`<div class="twc-card tile"><h3>${p.title}</h3><p>${p.text}</p></div>`)}</div>
</div></section>

${offer ? priceCard(offer) : ""}

<section class="twc-sec${offer ? "" : " alt"}" id="faq"><div class="twc-wrap narrow">
  <div class="twc-head"><p class="twc-kicker">Questions</p><h2>Frequently Asked Questions</h2></div>
  ${faqList(offer?.price ?? null, offer?.canister).map((f, i) => html`<details class="twc-faq"${i === 0 ? html` open` : ""}><summary>${f.q}</summary><p>${f.a}</p></details>`)}
  <p class="twc-center">More questions? <a href="${PAGE_PATH.help}">Contact the team</a>.</p>
</div></section>

${finalCta(offer, "Ready to Start With the Team?", "Join the Preferred Membership and start learning with people who started where you are.")}
`;
}

/* ---------------------------------------------------------------- about */

const FOUNDERS: { name: string; role: string; file: string }[] = [
  { name: "Ed Geronilla", role: "Chief Executive Officer", file: "ed" },
  { name: "Kent Buhawe", role: "Chief Technology Officer", file: "kent" },
  { name: "Jimsimon Cerdina", role: "Chief Marketing Officer", file: "jimsimon" },
  { name: "Elijah Jhay Imbing", role: "Chief Success Officer", file: "elijah" },
  { name: "Jaymie Sarthou", role: "Chief Finance Officer", file: "jaymie" },
];

export function aboutBody(v: HomeModel, offer: TwcOffer | null): Markup {
  void v;
  return html`
${pageHead("About TWC", "About Techno Wealth Creators", "We exist to equip every Filipino with the training, tools and community to start well.")}
<section class="twc-sec"><div class="twc-wrap twc-split">
  <div>
    <p class="twc-kicker">Who we are</p>
    <h2>A Filipino Team Built to Help Each Other</h2>
    <p>Techno Wealth Creators Inc. (TWC Inc.) was built on a simple belief: every Filipino deserves access to a system that makes starting achievable, for aspiring entrepreneurs, OFWs, side-hustlers and small business owners alike.</p>
    <p>TWC is a recognized team of independent Sant&eacute; Barley distributors. ${TWC_NOT_SANTE} We work through three pillars: Sant&eacute; Barley products, TWC training and the TWC community.</p>
  </div>
  <div class="twc-photo-wrap"><img src="${asset("img/twc-about.webp")}" alt="The Techno Wealth Creators team" width="800" height="500" loading="lazy"></div>
</div></section>
<section class="twc-sec alt"><div class="twc-wrap">
  <div class="twc-grid two">
    <div class="twc-card statement"><p class="twc-kicker">Mission</p><p>To equip aspiring entrepreneurs, sellers, and small businesses with the platforms, tools, training, and support they need to start, automate, and grow online businesses.</p></div>
    <div class="twc-card statement"><p class="twc-kicker">Vision</p><p>To build a global community of successful online entrepreneurs empowered by business tools and practical digital business training.</p></div>
  </div>
</div></section>
<section class="twc-sec"><div class="twc-wrap">
  <div class="twc-head"><p class="twc-kicker">The people behind TWC</p><h2>Meet Our Founders</h2>
  <p>A team of entrepreneurs, technologists and educators united by one mission: to give every Filipino the tools and knowledge to start well.</p></div>
  <div class="twc-grid five">${FOUNDERS.map((f) => html`<div class="twc-founder"><img src="${asset(`img/twc-founder-${f.file}.webp`)}" alt="${f.name}" width="320" height="480" loading="lazy"><b>${f.name}</b><span>${f.role}</span></div>`)}</div>
</div></section>
${finalCta(offer, "Be Part of the TWC Community", "Start with the Preferred Membership and learn with the team.")}
`;
}

/* ---------------------------------------------------------------- why */

const COMPARE: { row: string; us: string; alone: string }[] = [
  { row: "A guided start", us: "Yes, a clear starter path", alone: "No, you work it out yourself" },
  { row: "Live trainings", us: "Yes, with the team", alone: "Only if you find them" },
  { row: "A community to ask", us: "Yes, Filipino and friendly", alone: "No one in particular" },
  { row: "Your tools in one place", us: "Yes, your member dashboard", alone: "Scattered apps and chats" },
  { row: "One clear price", us: "Yes, one payment for the pack", alone: "Prices vary" },
  { row: "Renewal fee", us: "None", alone: "Depends on what you join" },
];

const NEVER: { title: string; text: string }[] = [
  { title: "Make promises about results", text: "Results are different for every person. We teach what we know and let you decide." },
  { title: "Pressure you", text: "We explain the Preferred Membership plainly. You choose when, and whether, to join." },
  { title: "Pretend to be Santé", text: `${TWC_NOT_SANTE} We are independent distributors and we say so on every page.` },
];

export function whyBody(v: HomeModel, offer: TwcOffer | null): Markup {
  void v;
  return html`
${pageHead("Why TWC", "Why Choose TWC?", "How the TWC team compares with starting on your own.")}
<section class="twc-sec"><div class="twc-wrap">
  <div class="twc-head"><p class="twc-kicker">The honest comparison</p><h2>TWC Team vs. Going It Alone</h2></div>
  <div class="twc-table-wrap"><table class="twc-table">
    <thead><tr><th scope="col">What you get</th><th scope="col">TWC team</th><th scope="col">Going it alone</th></tr></thead>
    <tbody>${COMPARE.map((c) => html`<tr><th scope="row">${c.row}</th><td class="us">${tick}${c.us}</td><td>${c.alone}</td></tr>`)}</tbody>
  </table></div>
</div></section>
<section class="twc-sec alt"><div class="twc-wrap twc-split">
  <div class="twc-photo-wrap"><img src="${asset("img/twc-why.webp")}" alt="A live TWC training" width="800" height="500" loading="lazy"></div>
  <div>
    <p class="twc-kicker">Our commitment</p>
    <h2>What TWC Will Never Do</h2>
    ${NEVER.map((n) => html`<div class="twc-never"><h3>${n.title}</h3><p>${n.text}</p></div>`)}
  </div>
</div></section>
${finalCta(offer, "Choose a Team That Starts You Well", "Join the Preferred Membership and get the pack, the training and the community.")}
`;
}

/* ---------------------------------------------------------------- help */

export function helpBody(v: HomeModel, offer: TwcOffer | null): Markup {
  const f = v.cf;
  const field = (key: "name" | "email" | "subject", type: string, label: string, max: number) => html`
    <div class="twc-field"><label for="cf-${key}">${label}</label>
    <input id="cf-${key}" type="${type}" name="${key}" value="${f.values[key]}" maxlength="${max}"${f.errors[key] ? html` class="bad" aria-invalid="true"` : ""}>
    ${f.errors[key] ? html`<div class="sf-contact-error">${f.errors[key]}</div>` : ""}</div>`;
  const hasContact = v.dist.name || v.biz.contact_email || v.biz.contact_mobile || v.socials.facebook || v.socials.instagram || v.socials.tiktok;
  const faq = faqList(offer?.price ?? null, offer?.canister).slice(0, 4);
  return html`
${pageHead("Help and contact", "How Can We Help?", "Send the team a message. We read every one.")}
<section class="twc-sec"><div class="twc-wrap twc-split">
  <div class="twc-card" id="contact-form">
    <h2>Send a message</h2>
    <form class="cf-form" method="post" action="${v.contact_path}" novalidate>
      <div class="twc-trap" aria-hidden="true"><label>Leave this field empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      ${field("name", "text", "Full name", 120)}
      ${field("email", "email", "Email", 254)}
      ${field("subject", "text", "Subject", 200)}
      <div class="twc-field"><label for="cf-message">Message</label>
      <textarea id="cf-message" name="message" rows="5" maxlength="4000"${f.errors.message ? html` class="bad" aria-invalid="true"` : ""}>${f.values.message}</textarea>
      ${f.errors.message ? html`<div class="sf-contact-error">${f.errors.message}</div>` : ""}</div>
      <button type="submit" class="twc-btn blue">Send message</button>
      ${f.sent ? html`<p class="sf-contact-status twc-ok" role="status">Thanks! Your message has been sent. We'll get back to you shortly.</p>` : ""}
      ${f.note ? html`<p class="sf-contact-status twc-bad" role="status">${f.note}</p>` : ""}
    </form>
  </div>
  <div>
    ${hasContact ? html`<div class="twc-card">
      <h3>Your TWC contact</h3>
      ${v.dist.name ? html`<div class="twc-dist">
        <div class="twc-avatar" aria-hidden="true">${v.dist.initials}</div>
        <div><div class="twc-label">Independent Sant&eacute; distributor</div><div class="twc-dist-name">${v.dist.name}</div>
        ${v.dist.tel ? html`<a href="tel:${v.dist.tel}">${v.dist.phone}</a>` : ""}</div>
      </div>` : ""}
      ${v.biz.contact_email ? html`<p><a href="mailto:${v.biz.contact_email}">${v.biz.contact_email}</a></p>` : ""}
      ${v.biz.contact_mobile ? html`<p><a href="tel:${v.biz.contact_tel}">${v.biz.contact_mobile}</a></p>` : ""}
      <p class="twc-social">
        ${v.socials.facebook ? html`<a href="${v.socials.facebook}" target="_blank" rel="noopener noreferrer">Facebook &#8599;</a>` : ""}
        ${v.socials.instagram ? html`<a href="${v.socials.instagram}" target="_blank" rel="noopener noreferrer">Instagram &#8599;</a>` : ""}
        ${v.socials.tiktok ? html`<a href="${v.socials.tiktok}" target="_blank" rel="noopener noreferrer">TikTok &#8599;</a>` : ""}
      </p>
    </div>` : ""}
    <div class="twc-card">
      <h3>Already a member?</h3>
      <p>${v.signed_in ? html`<a href="${memberLink(v, "/dashboard/")}">Open your dashboard</a>` : html`<a href="${memberLink(v, SIGN_IN_PATH)}">Login to your member dashboard</a>`}</p>
    </div>
  </div>
</div></section>
<section class="twc-sec alt"><div class="twc-wrap narrow">
  <div class="twc-head"><p class="twc-kicker">Quick answers</p><h2>Common Questions</h2></div>
  ${faq.map((q) => html`<details class="twc-faq"><summary>${q.q}</summary><p>${q.a}</p></details>`)}
  <p class="twc-center"><a href="${PAGE_PATH.home}#faq">See all questions</a></p>
</div></section>
`;
}
