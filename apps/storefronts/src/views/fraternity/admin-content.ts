/* The administrators' pages for announcements, events, heritage and SMS. */
import { html, type Markup } from "../../lib/html.ts";
import { svg } from "./icons.ts";
import type { Announcement, Campaign, EventItem, HeritageItem, Page } from "../../lib/fraternity/types.ts";
import { dropdown, empty, fieldError, hidden, input, localValue, pager, textarea, when, type Notice, LIMITS } from "./layout.ts";
import { adminFrame, here, stateChip, type Admin } from "./admin.ts";

export type Values = Record<string, string>;

const STATE_LABEL: Record<string, string> = { published: "Publish", draft: "Back to draft", archived: "Archive", cancelled: "Cancel event" };

function stateButtons(target: string, id: string, current: string, states: string[], what: string, lead?: Markup): Markup {
  return html`<div class="actions">${lead ?? ""}${states.filter((s) => s !== current).map((s) => html`<form method="post" action="${target}" data-confirm="${STATE_LABEL[s]}: ${what}?">${hidden("action", "state")}${hidden("id", id)}${hidden("state", s)}<button class="button ${s === "published" ? "green" : "secondary"}" type="submit">${STATE_LABEL[s]}</button></form>`)}</div>`;
}

function stateFilter(path: string, current: string, states: string[]): Markup {
  return html`<nav class="tabs" aria-label="State">${["", ...states].map((s) => html`<a class="tab${current === s ? " active" : ""}" href="${path}${s ? `?state=${s}` : ""}">${s ? s[0].toUpperCase() + s.slice(1) : "All"}</a>`)}</nav>`;
}

export function announcementsPage(a: Admin, state: string, list: Page<Announcement>, o: { notice?: Notice; values?: Values } = {}, status = 200): Response {
  const target = here(a.url);
  const form = (id: string, v: { title?: string; body?: string }, notice: Notice | undefined, label: string) => html`<form method="post" action="${target}" class="subform">${hidden("action", "save")}${id ? hidden("id", id) : ""}
${input({ id: `title-${id || "new"}`, name: "title", label: "Title", value: v.title, required: true, max: LIMITS.title, notice })}
${textarea({ id: `body-${id || "new"}`, name: "body", label: "Announcement", value: v.body, rows: 5, max: LIMITS.announcement, required: true, notice })}<button class="button" type="submit">${label}</button></form>`;
  const editing = o.values?.id ?? "";
  const row = (x: Announcement) => html`<article class="panel record"><div class="record-head"><div><h2>${x.title}</h2><p class="small subtle">${[x.author_name, when(x.published_at)].filter(Boolean).join(" · ")}</p></div><div class="chips">${stateChip(x.state)}</div></div><p class="body">${x.body}</p>
${stateButtons(target, x.id, x.state, ["published", "draft", "archived"], x.title, html`<details${editing === x.id ? html` open` : ""}><summary>${svg("edit", 16)}Edit</summary>${form(x.id, editing === x.id ? o.values! : x, editing === x.id ? o.notice : undefined, "Save changes")}</details>`)}</article>`;
  const fresh = o.values && !editing;
  return adminFrame(a, "announcements", "Announcements", "A new announcement is a draft until you publish it.", html`<section class="panel"><details${fresh ? html` open` : ""}><summary>${svg("plus", 16)}New announcement</summary>${form("", fresh ? o.values! : {}, fresh ? o.notice : undefined, "Save draft")}</details></section>
${stateFilter("/admin/announcements", state, ["draft", "published", "archived"])}<div class="stack">${list.items.length ? list.items.map(row) : html`<section class="panel">${empty("No announcements", "Write one above.")}</section>`}</div>${pager(a.url, list.page, list.pages, list.total)}`, o.notice, status);
}

export function eventsPage(a: Admin, state: string, list: Page<EventItem>, o: { notice?: Notice; values?: Values } = {}, status = 200): Response {
  const target = here(a.url);
  const form = (id: string, v: Values, notice: Notice | undefined, label: string) => html`<form method="post" action="${target}" class="subform">${hidden("action", "save")}${id ? hidden("id", id) : ""}
${input({ id: `title-${id || "new"}`, name: "title", label: "Title", value: v.title, required: true, max: LIMITS.title, notice })}
<div class="grid2">${input({ id: `starts-${id || "new"}`, name: "starts_at", label: "Starts (Manila time)", type: "datetime-local", value: v.starts_at, required: true, notice })}${input({ id: `ends-${id || "new"}`, name: "ends_at", label: "Ends (optional)", type: "datetime-local", value: v.ends_at, notice })}</div>
${input({ id: `location-${id || "new"}`, name: "location", label: "Location", value: v.location, required: true, max: LIMITS.location, notice })}
${textarea({ id: `description-${id || "new"}`, name: "description", label: "Description", value: v.description, rows: 4, max: LIMITS.description, notice })}<button class="button" type="submit">${label}</button></form>`;
  const editing = o.values?.id ?? "";
  const row = (e: EventItem) => html`<article class="panel record"><div class="record-head"><div><h2>${e.title}</h2><p class="small subtle">${when(e.starts_at)}${e.location ? ` · ${e.location}` : ""}</p><p class="small subtle">${e.counts.going} going · ${e.counts.maybe} maybe · ${e.counts.not_going} not going</p></div><div class="chips">${stateChip(e.state)}</div></div><p class="body">${e.description}</p>
<p><a class="textlink small" href="/admin/events/rsvps?id=${encodeURIComponent(e.id)}">See attendance${svg("arrow", 16)}</a></p>
${stateButtons(target, e.id, e.state, ["published", "cancelled", "draft", "archived"], e.title, html`<details${editing === e.id ? html` open` : ""}><summary>${svg("edit", 16)}Edit</summary>${form(e.id, editing === e.id ? o.values! : { title: e.title, starts_at: localValue(e.starts_at), ends_at: localValue(e.ends_at), location: e.location, description: e.description }, editing === e.id ? o.notice : undefined, "Save changes")}</details>`)}</article>`;
  const fresh = o.values && !editing;
  return adminFrame(a, "events", "Events", "A new event is a draft until you publish it.", html`<section class="panel"><details${fresh ? html` open` : ""}><summary>${svg("plus", 16)}New event</summary>${form("", fresh ? o.values! : {}, fresh ? o.notice : undefined, "Save draft")}</details></section>
${stateFilter("/admin/events", state, ["draft", "published", "cancelled", "archived"])}<div class="stack">${list.items.length ? list.items.map(row) : html`<section class="panel">${empty("No events", "Create one above.")}</section>`}</div>${pager(a.url, list.page, list.pages, list.total)}`, o.notice, status);
}

export type Rsvp = { member_id: string; name: string; batch: number; answer: string; at: string };
const ANSWERS = [{ value: "going", label: "Going" }, { value: "maybe", label: "Maybe" }, { value: "not_going", label: "Not going" }];

export function rsvpsPage(a: Admin, id: string, answer: string, list: Page<Rsvp>, notice?: Notice): Response {
  return adminFrame(a, "events", "Attendance", "Members' answers to this event.", html`<p><a class="textlink small" href="/admin/events">${svg("left", 16)}Back to events</a></p>
<section class="panel"><form method="get" action="/admin/events/rsvps" class="filters">${hidden("id", id)}<div class="field"><label for="answer">Answer</label>${dropdown({ id: "answer", name: "answer", label: "Answer", options: ANSWERS, value: answer, placeholder: "All answers", filter: false })}</div><div class="filter-actions"><button class="button" type="submit">Filter</button></div></form>
${list.items.length ? html`<ul class="lines named">${list.items.map((r) => html`<li><span><b>${r.name}</b></span><span>Batch ${r.batch}</span><span>${ANSWERS.find((x) => x.value === r.answer)?.label ?? r.answer}</span><span class="subtle">${when(r.at)}</span></li>`)}</ul>` : empty("No answers yet", "Answers from members appear here.")}${pager(a.url, list.page, list.pages, list.total)}</section>`, notice, 200, html`<form method="post" action="/admin/events/export">${hidden("action", "export")}${hidden("id", id)}<button class="button secondary" type="submit" data-download>${svg("download", 18)}Export attendance (CSV)</button></form>`);
}

const KINDS = [{ value: "text", label: "Text" }, { value: "photo", label: "Photo" }, { value: "document", label: "Document (PDF)" }];

export function heritagePage(a: Admin, items: HeritageItem[], o: { notice?: Notice; values?: Values } = {}, status = 200): Response {
  const target = here(a.url);
  const form = (id: string, v: Values, notice: Notice | undefined, label: string) => html`<form method="post" action="${target}" enctype="multipart/form-data" class="subform">${hidden("action", "save")}${id ? html`${hidden("id", id)}${hidden("kind", v.kind ?? "text")}` : html`<div class="field"><label for="kind">Kind</label>${dropdown({ id: "kind", name: "kind", label: "Kind", options: KINDS, value: v.kind ?? "text", filter: false })}</div>`}
${input({ id: `title-${id || "new"}`, name: "title", label: "Title", value: v.title, required: true, max: LIMITS.title, notice })}
${textarea({ id: `body-${id || "new"}`, name: "body", label: "Text", value: v.body, rows: 5, max: LIMITS.heritage, notice })}
${id && v.kind === "text" ? "" : html`<div class="field"><label for="file-${id || "new"}">File: JPEG, PNG, WebP or PDF, up to 4 MB${id ? " (leave empty to keep the current one)" : ""}</label><input id="file-${id || "new"}" name="file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" data-max="4194304">${fieldError(notice, "file")}</div>`}<button class="button" type="submit">${label}</button></form>`;
  const editing = o.values?.id ?? "";
  const move = (id: string, direction: "up" | "down", label: string) => html`<form method="post" action="${target}">${hidden("action", "move")}${hidden("id", id)}${hidden("direction", direction)}<button class="button secondary" type="submit">${svg(direction, 16)}${label}</button></form>`;
  const row = (h: HeritageItem) => html`<article class="panel record"><div class="record-head"><div><h2>${h.title}</h2><p class="small subtle">${h.kind}${h.has_file ? " · has a file" : ""}</p></div><div class="chips">${stateChip(h.state)}</div></div>${h.body ? html`<p class="body">${h.body}</p>` : ""}
<div class="actions"><details${editing === h.id ? html` open` : ""}><summary>${svg("edit", 16)}Edit</summary>${form(h.id, editing === h.id ? { ...o.values!, kind: h.kind } : { kind: h.kind, title: h.title, body: h.body }, editing === h.id ? o.notice : undefined, "Save changes")}</details>${move(h.id, "up", "Move up")}${move(h.id, "down", "Move down")}</div>${stateButtons(target, h.id, h.state, ["published", "draft", "archived"], h.title)}</article>`;
  const fresh = o.values && !editing;
  return adminFrame(a, "heritage", "Heritage", "Add only approved material. A new item is a draft until you publish it.", html`<section class="panel"><details${fresh ? html` open` : ""}><summary>${svg("plus", 16)}New item</summary>${form("", fresh ? o.values! : {}, fresh ? o.notice : undefined, "Save draft")}</details></section>
<div class="stack">${items.length ? items.map(row) : html`<section class="panel">${empty("Nothing here yet", "Approved history, photos and documents can be added above.")}</section>`}</div>`, o.notice, status);
}

const REASONS: Record<string, string> = {
  suspended: "Suspended", not_opted_in: "Not opted in", no_confirmed_mobile: "No confirmed mobile", not_philippine: "Not a Philippine number", opted_out: "Replied STOP", duplicate: "Same number twice",
  test_not_sent: "Test, not sent",
};
const reason = (key: string) => REASONS[key] ?? key.replace(/_/g, " ");

export type SmsStatus = { mode: string; can_live: boolean; reason: string };
export type SmsPreview = { will_send: number; left_out: Record<string, number>; text: string; length: number; request_id: string };
export type SmsValues = { text: string; audience: string; batches: number[] };

const smsBanner = (s: SmsStatus) => s.mode === "test"
  ? html`<div class="alert test" role="status"><b>Test mode: nothing is sent.</b> Messages are recorded so you can check who would get them. Live sending is not available yet.</div>`
  : html`<div class="alert error" role="status">Live mode. ${s.reason}</div>`;

const audienceText = (audience: string, batches: number[] | null | undefined) => audience === "batches" ? `Batches ${(batches ?? []).join(", ")}` : "All opted-in active members";

export function smsPage(a: Admin, status: SmsStatus, o: { values?: SmsValues; preview?: SmsPreview; notice?: Notice } = {}, code = 200): Response {
  const v = o.values ?? { text: "", audience: "all", batches: [] };
  const left = o.preview ? Object.entries(o.preview.left_out).filter(([, n]) => n > 0) : [];
  const p = o.preview;
  const test = status.mode === "test";
  return adminFrame(a, "sms", "SMS", "Official announcements and event reminders to members who opted in.", html`${smsBanner(status)}
<p><a class="textlink small" href="/admin/sms/history">See message history${svg("arrow", 16)}</a></p>
${p ? html`<section class="panel" aria-labelledby="preview-title"><h2 id="preview-title">Preview</h2><blockquote class="sms">${p.text}</blockquote>
<p><b>${p.will_send}</b> ${p.will_send === 1 ? "recipient" : "recipients"} · ${audienceText(v.audience, v.batches)} · ${p.length} characters</p>
${left.length ? html`<p class="small subtle">Left out: ${left.map(([key, n]) => `${reason(key)} ${n}`).join(" · ")}</p>` : ""}
${p.will_send > 0 ? html`<form method="post" action="/admin/sms" data-confirm="${test ? `Record a test message for ${p.will_send} recipients? Nothing is sent.` : `Send this message to ${p.will_send} recipients?`}">${hidden("action", "send")}${hidden("request_id", p.request_id)}${hidden("expected_count", p.will_send)}${hidden("text", v.text)}${hidden("audience", v.audience)}${v.batches.map((b) => hidden("batches", b))}<button class="button green" type="submit">${test ? "Confirm test message" : "Confirm and send"}</button></form>` : html`<p class="small">There is nobody to send this to.</p>`}</section>` : ""}
<section class="panel"><h2>Compose</h2><form method="post" action="/admin/sms">${hidden("action", "preview")}
${textarea({ id: "text", name: "text", label: "Message", value: v.text, rows: 3, max: LIMITS.sms, required: true, hint: "Up to 160 characters, no links.", notice: o.notice })}
<fieldset class="field radios"><legend>Send to</legend><label class="check"><input type="radio" name="audience" value="all"${v.audience !== "batches" ? html` checked` : ""}> All opted-in active members</label><label class="check"><input type="radio" name="audience" value="batches"${v.audience === "batches" ? html` checked` : ""}> Selected batches</label></fieldset>
<fieldset class="field" data-when-batches><legend>Batches (used with “Selected batches”)</legend><div class="batchgrid">${Array.from({ length: 35 }, (_, i) => i + 1).map((n) => html`<label class="check"><input type="checkbox" name="batches" value="${n}"${v.batches.includes(n) ? html` checked` : ""}> ${n}</label>`)}</div>${fieldError(o.notice, "batches")}</fieldset>
<button class="button" type="submit">Preview recipients</button></form></section>`, o.notice, code);
}

const counts = (c: Campaign) => Object.entries(c.counts ?? {}).filter(([, n]) => n > 0).map(([k, n]) => `${reason(k)} ${n}`).join(" · ");

export function historyPage(a: Admin, list: Page<Campaign>, notice?: Notice): Response {
  return adminFrame(a, "sms", "Message history", "Messages composed by the fraternity's administrators.", html`<p><a class="textlink small" href="/admin/sms">${svg("left", 16)}Compose a message</a></p><div class="stack">${list.items.length ? list.items.map((c) => html`<article class="panel record"><div class="record-head"><div><h2>${when(c.created_at)}</h2><p class="small subtle">${[c.author_name, audienceText(c.audience, c.batches)].filter(Boolean).join(" · ")}</p></div><div class="chips">${c.mode === "test" ? html`<span class="chip gold">Test</span>` : ""}${stateChip(c.state)}</div></div><blockquote class="sms">${c.text}</blockquote><p class="small subtle">${counts(c)}</p><p><a class="textlink small" href="/admin/sms/campaign?id=${encodeURIComponent(c.id)}">See recipients${svg("arrow", 16)}</a></p></article>`) : html`<section class="panel">${empty("No messages yet", "Composed messages appear here.")}</section>`}</div>${pager(a.url, list.page, list.pages, list.total)}`, notice);
}

export type Recipient = { name: string; number?: string; masked?: string; masked_number?: string; state: string; reason: string };

export function campaignPage(a: Admin, c: Campaign, list: Page<Recipient>, notice?: Notice): Response {
  return adminFrame(a, "sms", "Recipients", "Who this message was addressed to.", html`<p><a class="textlink small" href="/admin/sms/history">${svg("left", 16)}Back to history</a></p>
<section class="panel"><blockquote class="sms">${c.text}</blockquote><p class="small subtle">${[when(c.created_at), c.mode === "test" ? "Test, not sent" : "", counts(c)].filter(Boolean).join(" · ")}</p>
${list.items.length ? html`<ul class="lines named">${list.items.map((r) => html`<li><span><b>${r.name}</b></span><span>${r.number ?? r.masked ?? r.masked_number ?? ""}</span><span>${reason(r.state)}</span><span class="subtle">${r.reason ? reason(r.reason) : ""}</span></li>`)}</ul>` : empty("No recipients", "This message had no recipients.")}${pager(a.url, list.page, list.pages, list.total)}</section>`, notice);
}
