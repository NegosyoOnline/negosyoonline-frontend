/* The public home and the privacy notice. No member record appears on either. */
import { html, type Markup } from "../../lib/html.ts";
import { svg, type IconName } from "./icons.ts";
import { brand, crest, icon, page, publicFooter } from "./layout.ts";

export function homePage(name: string): Response {
  const feature = (symbol: IconName, title: string, text: string, gold = false) => html`<article class="feature">${icon(symbol, gold)}<h3>${title}</h3><p>${text}</p></article>`;
  return page(`${name} · Members & alumni`, html`<header class="public-nav"><div class="wrap">${brand(name, "/")}<nav class="links" aria-label="Main"><a href="/">Home</a><a href="#about">About</a><a href="#community">Community</a><a class="button" href="/login">Member Login</a></nav></div></header>
<main>
<section class="hero"><div class="wrap"><div><div class="label">God First · Brotherhood for life</div><h1>One brotherhood.<br><em>Every generation.</em></h1><p>A dedicated home for our brothers and sisters. Reconnect with your batch, stay informed, and celebrate the legacy we built together.</p><div class="hero-buttons"><a class="button" href="/login">Enter Member Portal</a><a class="button outline" href="/claim">Claim Your Account</a></div></div><div class="hero-visual"><div class="badge-panel">${crest()}<div class="motto">THE KING’S GOOD SERVANT BUT GOD FIRST</div></div></div></div></section>
<section class="statstrip" id="about" aria-label="About"><div class="wrap"><div class="cell"><span class="num">35</span><div class="desc">Batches<br>One fraternity</div></div><div class="cell"><span class="num" aria-hidden="true">${svg("star", 30)}</span><div class="desc">A lifelong<br>community</div></div><div class="cell"><span class="num" aria-hidden="true">${svg("home", 30)}</span><div class="desc">Shared home<br>for all members</div></div></div></section>
<section class="home-again" id="community"><div class="wrap"><div class="titlebar"><div><div class="label subtle">Member experience</div><h2>Stay connected, wherever life takes you.</h2></div><a class="textlink small" href="/login">Explore member portal${svg("arrow", 16)}</a></div><div class="cards3">${feature("members", "Reconnect with your batch", "Find verified members by batch, city or profession.")}${feature("events", "Never miss a gathering", "See official events, reunions and RSVP in one place.", true)}${feature("heritage", "Preserve our story", "Celebrate our founders, our history and our shared traditions.")}</div></div></section>
</main>
${publicFooter()}`);
}

export function privacyPage(name: string, contact: string): Response {
  const to = contact || "to be supplied";
  const section = (title: string, body: Markup) => html`<section><h2>${title}</h2>${body}</section>`;
  return page(`Privacy notice · ${name}`, html`<header class="public-nav"><div class="wrap">${brand(name, "/")}<nav class="links" aria-label="Main"><a href="/">Home</a><a class="button" href="/login">Member Login</a></nav></div></header>
<main class="wrap prose">
<h1>Privacy notice</h1>
<p>${name} runs this member portal. This notice says what the portal collects about you and what is done with it, under the Data Privacy Act of 2012 (Republic Act No. 10173).</p>
${section("What we collect", html`<ul>
<li>When you claim an account: your name, batch, email address, mobile number and any note you write.</li>
<li>On your profile: your name, batch, email address, mobile number and, if you add them, a photo, city, profession, business and a professional link.</li>
<li>Your choices: whether verified members may see your email and mobile, and whether you want text messages about announcements and events.</li>
<li>Your activity: your answers to event invitations, your sign-ins, changes made to your record, and the text messages addressed to you.</li>
</ul>`)}
${section("Why we use it", html`<p>To check that you are a member, to sign you in, to run the member directory, to publish announcements and events, to send the text messages you asked for, and to keep the portal secure.</p>`)}
${section("Who can see it", html`<ul>
<li>Verified members see your name, batch, photo and the profile details you filled in. They see your email and mobile only if you turn that on. It is off unless you turn it on.</li>
<li>Fraternity administrators see your record, including your email and mobile, to verify members and manage the portal.</li>
<li>The companies that run the portal for us handle the data only to provide it: the platform, hosting, file storage, email and text message services.</li>
<li>Nothing is public, and your details are not sold.</li>
</ul>`)}
${section("How long we keep it", html`<p>Your record is kept while you are a member of the portal. A claim that is rejected or not answered is removed after 180 days.</p>`)}
${section("Cookies", html`<p>The portal uses only the cookies needed to sign you in. It has no advertising or analytics cookies.</p>`)}
${section("Your rights", html`<p>You may ask to see your data, correct it, object to its use, have it blocked or erased, or receive a copy of it. You may stop text messages at any time in Account Settings. You may also file a complaint with the National Privacy Commission.</p>`)}
${section("Contact", html`<p>Privacy contact: <strong>${to}</strong></p>`)}
</main>
${publicFooter()}`);
}
