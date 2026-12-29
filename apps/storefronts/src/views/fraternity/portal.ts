/* The signed-in member's pages: dashboard, members, events, announcements and heritage. Only what the API returned is shown. */
import { html, type Markup } from "../../lib/html.ts";
import { svg } from "./icons.ts";
import type { Announcement, Card, EventItem, HeritageItem, Me, Page } from "../../lib/fraternity/types.ts";
import { avatar, breakable, filterToggle, BATCHES, crest, dropdown, empty, heading, hidden, icon, input, notices, page, pager, shell, when, type Notice } from "./layout.ts";

const frame = (name: string, me: Me, current: string, crumb: string, body: Markup, status = 200) =>
  page(`${crumb} · ${name}`, shell({ name, me, current, crumb, body }), status);

export function announcementList(items: Announcement[]): Markup {
  return html`${items.map((a, i) => html`<article class="announcement">${icon((["announcements", "events", "heritage"] as const)[i % 3], i % 3 === 0)}<div><h3>${a.title}</h3><p class="body">${a.body}</p><small>${[a.author_name, when(a.published_at, false)].filter(Boolean).join(" · ")}</small></div></article>`)}`;
}

function eventCard(e: EventItem): Markup {
  return html`<div class="events-card"><div class="label">${e.state === "cancelled" ? "Cancelled gathering" : "Upcoming gathering"}</div><h3>${e.title}</h3><p class="body clamp">${e.description}</p><p class="place">${[when(e.starts_at), e.location].filter(Boolean).join(" · ")}</p><a class="button" href="/events">View event details</a></div>`;
}

export function memberRows(items: Card[]): Markup {
  return html`${items.map((c, i) => html`<div class="listrow">${avatar(c, i % 2 ? "gold" : "")}<div class="who"><h3>${c.full_name}</h3><p>${[c.profession, c.city].filter(Boolean).join(" · ")}</p>${c.business ? html`<p>${c.business}</p>` : ""}${c.email ? html`<p><a href="mailto:${c.email}">${breakable(c.email)}</a></p>` : ""}${c.mobile ? html`<p><a href="tel:${c.mobile}">${c.mobile}</a></p>` : ""}${/^https?:\/\//i.test(c.link) ? html`<p><a class="textlink" href="${c.link}" target="_blank" rel="noopener noreferrer nofollow">Professional link</a></p>` : ""}</div><span class="chip">Batch ${c.batch}</span></div>`)}`;
}

export function dashboardPage(name: string, me: Me, d: { batches: number; announcements: Announcement[]; next_event: EventItem | null; members: Card[] }): Response {
  return frame(name, me, "dashboard", "Dashboard", html`<div class="welcome"><div><span class="chip status">${svg("check", 14)}Verified member &nbsp;·&nbsp; Batch ${me.batch}</span><h1>Good to see you, ${me.first_name}.</h1><p>Here’s what’s happening in your fraternity.</p></div><a href="/account" class="button secondary">Edit my profile</a></div>
<section class="metrics" aria-label="At a glance"><div class="metric">${icon("members")}<div><b>${d.batches}</b><p>Fraternity batches</p></div></div><a class="metric link-card" href="/events">${icon("events", true)}<div><h3>Events</h3><p>See upcoming gatherings</p></div>${svg("right")}</a><div class="metric">${icon("check")}<div><b>${me.completion}%</b><p>Profile completion</p></div></div></section>
<div class="dashboard-grid"><div class="dash-main"><section class="panel"><div class="panel-header"><h2>Official announcements</h2><a href="/announcements">View all</a></div>${d.announcements.length ? announcementList(d.announcements) : empty("No announcements yet", "Official announcements will appear here.")}</section>
${me.completion < 100 ? html`<div class="profile-quick"><div><h3>Make it easier for your batchmates to find you.</h3><p>Complete your profile and choose which details fellow members can see.</p></div><a class="textlink small" href="/account">Complete profile${svg("arrow", 16)}</a></div>` : ""}</div><section class="panel dash-next"><div class="panel-header"><h2>Next event</h2><a href="/events">All events</a></div>${d.next_event ? eventCard(d.next_event) : empty("No upcoming event", "The next gathering will appear here.")}</section></div>
<section class="panel directory"><div class="panel-header"><h2>Connect with members</h2><a href="/members">Open directory${svg("arrow", 16)}</a></div>${d.members.length ? memberRows(d.members) : empty("No members to show yet", "Verified members will appear here.")}</section>`);
}

export type MemberFilters = { q: string; batch: string; city: string; profession: string };

export function membersPage(name: string, me: Me, url: URL, f: MemberFilters, list: Page<Card>): Response {
  const filtered = Boolean(f.q || f.batch || f.city || f.profession);
  return frame(name, me, "members", "Members", html`${heading("Member directory", "Reconnect with your batch and find members by profession or city.")}
<section class="panel"><form method="get" action="/members" class="filters" role="search" data-fold>
${input({ id: "q", name: "q", label: "Search by name", type: "search", value: f.q, max: 100 })}
<div class="filter-more"><div class="field"><label for="batch">Filter batch</label>${dropdown({ id: "batch", name: "batch", label: "Filter batch", options: BATCHES, value: f.batch, placeholder: "All batches" })}</div>
${input({ id: "city", name: "city", label: "City", value: f.city, max: 100 })}
${input({ id: "profession", name: "profession", label: "Profession or business", value: f.profession, max: 100 })}</div>
<div class="filter-actions"><button class="button" type="submit">${svg("search", 18)}Search</button>${filterToggle([f.batch, f.city, f.profession].filter(Boolean).length)}${filtered ? html`<a class="button secondary" href="/members">Clear</a>` : ""}</div></form>
<div aria-live="polite">${list.items.length ? memberRows(list.items) : filtered ? empty("No members match", "Try another name, batch, city or profession.") : empty("No members to show yet", "Verified members will appear here.")}</div>${pager(url, list.page, list.pages, list.total)}</section>`);
}

const ANSWERS = [["going", "Going"], ["maybe", "Maybe"], ["not_going", "Not going"]] as const;

export function eventsPage(name: string, me: Me, url: URL, tab: "upcoming" | "past", list: Page<EventItem>, notice?: Notice, status = 200): Response {
  const card = (e: EventItem) => html`<article class="panel event" id="event-${e.id}"><div class="panel-header"><h2>${e.title}</h2>${e.state === "cancelled" ? html`<span class="chip red">Cancelled</span>` : ""}</div>
<p class="meta-line">${when(e.starts_at)}${e.ends_at ? ` – ${when(e.ends_at)}` : ""}${e.location ? ` · ${e.location}` : ""}</p><p class="body">${e.description}</p>
<p class="small subtle">${e.counts.going} going · ${e.counts.maybe} maybe · ${e.counts.not_going} not going</p>
${tab === "upcoming" && e.state !== "cancelled" ? html`<form method="post" action="/events${url.search}" class="rsvp" aria-label="Your answer for ${e.title}">${hidden("id", e.id)}${ANSWERS.map(([value, label]) => html`<button type="submit" name="answer" value="${value}" class="button ${e.my_answer === value ? "green" : "secondary"}" aria-pressed="${e.my_answer === value ? "true" : "false"}">${e.my_answer === value ? svg("check", 16) : ""}${label}</button>`)}</form>` : e.my_answer ? html`<p class="small">Your answer: <b>${ANSWERS.find(([v]) => v === e.my_answer)?.[1] ?? ""}</b></p>` : ""}</article>`;
  const link = (value: string, label: string) => html`<a class="tab${tab === value ? " active" : ""}" href="/events?when=${value}"${tab === value ? html` aria-current="page"` : ""}>${label}</a>`;
  return frame(name, me, "events", "Events", html`${heading("Events", "Find the next opportunity to reconnect.")}${notices(notice)}<nav class="tabs" aria-label="Events">${link("upcoming", "Upcoming")}${link("past", "Past")}</nav>
${list.items.length ? html`<div class="stack">${list.items.map(card)}</div>` : html`<section class="panel">${tab === "past" ? empty("No past events", "Gatherings that have taken place will appear here.") : empty("No upcoming events", "The next gathering will appear here.")}</section>`}${pager(url, list.page, list.pages, list.total)}`, status);
}

export function announcementsPage(name: string, me: Me, url: URL, list: Page<Announcement>): Response {
  return frame(name, me, "announcements", "Announcements", html`${heading("Announcements", "Official updates from your fraternity.")}<div class="panel">${list.items.length ? announcementList(list.items) : empty("No announcements yet", "Official announcements will appear here.")}</div>${pager(url, list.page, list.pages, list.total)}`);
}

export function heritagePage(name: string, me: Me, items: HeritageItem[]): Response {
  const item = (h: HeritageItem) => {
    const file = `/heritage/file/${encodeURIComponent(h.id)}`;
    return html`<article class="panel heritage"><h2>${h.title}</h2>${h.kind === "photo" && h.has_file ? html`<img src="${file}" alt="${h.title}" loading="lazy">` : ""}${h.body ? html`<p class="body">${h.body}</p>` : ""}${h.kind === "document" && h.has_file ? html`<p><a class="button secondary" href="${file}" download>${svg("download", 18)}Download document</a></p>` : ""}</article>`;
  };
  return frame(name, me, "heritage", "Our Heritage", html`${heading("Our heritage", "Our founders, our batches, our shared journey.")}${items.length ? html`<div class="stack">${items.map(item)}</div>` : html`<section class="panel"><div class="heritage-empty">${crest()}<h2>God First</h2><p class="subtle">This section will be filled with approved historical information and archival photographs.</p></div></section>`}`);
}
