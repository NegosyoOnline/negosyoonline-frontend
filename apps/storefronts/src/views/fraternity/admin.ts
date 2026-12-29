/* The fraternity administrators' pages: people (summary, members, roster and import, claims, batch changes, audit). */
import { html, type Markup } from "../../lib/html.ts";
import { svg, type IconName } from "./icons.ts";
import type { Me, Page } from "../../lib/fraternity/types.ts";
import { breakable, facts, filterToggle, BATCHES, dropdown, empty, fieldError, heading, hidden, icon, input, notices, page, pager, shell, when, type Notice, LIMITS } from "./layout.ts";

export type Admin = { name: string; me: Me; url: URL };

const TABS = [["", "Overview"], ["members", "Members"], ["roster", "Roster"], ["claims", "Claims"], ["batches", "Batch changes"], ["announcements", "Announcements"], ["events", "Events"], ["heritage", "Heritage"], ["sms", "SMS"], ["audit", "Audit"]] as const;

export function adminFrame(a: Admin, tab: string, title: string, text: string, body: Markup, notice?: Notice, status = 200, action?: Markup): Response {
  const tabs = html`<nav class="tabs" aria-label="Admin">${TABS.map(([path, label]) => html`<a class="tab${tab === path ? " active" : ""}" href="/admin${path ? `/${path}` : ""}"${tab === path ? html` aria-current="page"` : ""}>${label}</a>`)}</nav>`;
  return page(`${title} · ${a.name}`, shell({ name: a.name, me: a.me, current: "admin", crumb: "Admin", body: html`${heading(title, text, action)}${tabs}${notices(notice)}${body}` }), status);
}

/** Where a form on an admin page posts: the same address, so a refusal is drawn on the list the admin was looking at. */
export function here(url: URL): string {
  const q = new URLSearchParams(url.search);
  q.delete("done");
  const text = q.toString();
  return `${url.pathname}${text ? `?${text}` : ""}`;
}

export const stateChip = (state: string) => html`<span class="chip${state === "suspended" || state === "rejected" || state === "cancelled" ? " red" : state === "draft" || state === "archived" || state === "pending" ? " gold" : ""}">${state.charAt(0).toUpperCase() + state.slice(1).replace(/_/g, " ")}</span>`;

export function summaryPage(a: Admin, s: { pending_claims: number; pending_batches: number; active: number; suspended: number; roster: number }): Response {
  const metric = (href: string, symbol: IconName, n: number, label: string) => html`<a class="metric" href="${href}">${icon(symbol)}<div><b>${n}</b><p>${label}</p></div></a>`;
  return adminFrame(a, "", "Fraternity admin", "Manage members, announcements, events and messages.", html`<section class="metrics admin" aria-label="Summary">${metric("/admin/claims", "members", s.pending_claims, "Claims waiting")}${metric("/admin/batches", "swap", s.pending_batches, "Batch changes waiting")}${metric("/admin/members?status=active", "check", s.active, "Active members")}${metric("/admin/members?status=suspended", "close", s.suspended, "Suspended members")}${metric("/admin/roster", "list", s.roster, "Roster entries")}</section>`);
}

export type MemberRow = Me;

export function membersPage(a: Admin, f: { q: string; batch: string; status: string; role: string }, list: Page<MemberRow>, notice?: Notice, status = 200): Response {
  const act = (action: string, id: string) => html`${hidden("action", action)}${hidden("id", id)}`;
  const target = here(a.url);
  const row = (m: MemberRow) => html`<article class="panel record"><div class="record-head"><div><h2>${m.full_name}</h2>${facts(`Batch ${m.batch}`, m.email && breakable(m.email), m.mobile)}</div><div class="chips">${m.role === "admin" ? html`<span class="chip gold">Admin</span>` : ""}${stateChip(m.status)}</div></div>
<details><summary>${svg("edit", 16)}Manage</summary>
<form method="post" action="${target}" class="subform">${act("update", m.id)}<div class="grid2">
${input({ id: `first-${m.id}`, name: "first_name", label: "First name", value: m.first_name, required: true, max: LIMITS.firstName })}
${input({ id: `last-${m.id}`, name: "last_name", label: "Last name", value: m.last_name, required: true, max: LIMITS.lastName })}
<div class="field"><label for="batch-${m.id}">Batch</label>${dropdown({ id: `batch-${m.id}`, name: "batch", label: "Batch", options: BATCHES, value: String(m.batch) })}</div>
${input({ id: `city-${m.id}`, name: "city", label: "City", value: m.city, max: LIMITS.city })}
${input({ id: `profession-${m.id}`, name: "profession", label: "Profession", value: m.profession, max: LIMITS.profession })}
${input({ id: `business-${m.id}`, name: "business", label: "Business", value: m.business, max: LIMITS.business })}
</div><button class="button" type="submit">Save details</button></form>
<form method="post" action="${target}" class="subform inline" data-confirm="${m.role === "admin" ? `Remove the admin role from ${m.full_name}?` : `Make ${m.full_name} a fraternity admin?`}">${act("role", m.id)}${hidden("role", m.role === "admin" ? "member" : "admin")}<button class="button secondary" type="submit">${m.role === "admin" ? "Remove admin role" : "Make admin"}</button></form>
<form method="post" action="${target}" class="subform" data-confirm="${m.status === "suspended" ? `Restore ${m.full_name}?` : `Suspend ${m.full_name}? They are signed out at once.`}">${act(m.status === "suspended" ? "restore" : "suspend", m.id)}${input({ id: `reason-${m.id}`, name: "reason", label: "Reason", required: true, max: LIMITS.reason })}<button class="button ${m.status === "suspended" ? "green" : "danger"}" type="submit">${m.status === "suspended" ? "Restore member" : "Suspend member"}</button></form>
</details></article>`;
  return adminFrame(a, "members", "Members", "Verified and suspended members.", html`<section class="panel"><form method="get" action="/admin/members" class="filters" role="search" data-fold>
${input({ id: "q", name: "q", label: "Search by name", type: "search", value: f.q, max: 100 })}
<div class="filter-more"><div class="field"><label for="batch">Batch</label>${dropdown({ id: "batch", name: "batch", label: "Batch", options: BATCHES, value: f.batch, placeholder: "All batches" })}</div>
<div class="field"><label for="status">Status</label>${dropdown({ id: "status", name: "status", label: "Status", options: [{ value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }], value: f.status, placeholder: "All statuses", filter: false })}</div>
<div class="field"><label for="role">Role</label>${dropdown({ id: "role", name: "role", label: "Role", options: [{ value: "member", label: "Member" }, { value: "admin", label: "Admin" }], value: f.role, placeholder: "All roles", filter: false })}</div></div>
<div class="filter-actions"><button class="button" type="submit"><span class="when-open">Filter</span><span class="when-folded">Search</span></button>${filterToggle([f.batch, f.status, f.role].filter(Boolean).length)}</div></form></section>
<div class="stack">${list.items.length ? list.items.map(row) : html`<section class="panel">${empty("No members found", "Members appear here once their claim is approved.")}</section>`}</div>${pager(a.url, list.page, list.pages, list.total)}`, notice, status, html`<form method="post" action="/admin/members/export">${hidden("action", "export")}<button class="button secondary" type="submit" data-download>${svg("download", 18)}Export members (CSV)</button></form>`);
}

export type RosterRow = { id: string; first_name: string; last_name: string; batch: number; email: string; mobile: string; linked: boolean };
export type ImportPreview = { digest: string; new: number; duplicate: number; refused: number; lines: { line: number; result: string; reason: string; name: string; batch: unknown }[]; content: string; filename: string };

function rosterFields(id: string, r: Partial<RosterRow>, notice?: Notice): Markup {
  return html`<div class="grid2">
${input({ id: `first-${id}`, name: "first_name", label: "First name", value: r.first_name, required: true, max: LIMITS.firstName, notice })}
${input({ id: `last-${id}`, name: "last_name", label: "Last name", value: r.last_name, required: true, max: LIMITS.lastName, notice })}
<div class="field"><label for="batch-${id}">Batch</label>${dropdown({ id: `batch-${id}`, name: "batch", label: "Batch", options: BATCHES, value: r.batch ? String(r.batch) : "", placeholder: "Select the batch", required: true })}${fieldError(notice, "batch")}</div>
${input({ id: `email-${id}`, name: "email", label: "Email (optional)", type: "email", value: r.email, max: LIMITS.email, notice })}
${input({ id: `mobile-${id}`, name: "mobile", label: "Mobile (optional)", type: "tel", value: r.mobile, max: 30, notice })}
</div>`;
}

function preview(p: ImportPreview): Markup {
  return html`<section class="panel" aria-labelledby="preview-title"><div class="panel-header"><h2 id="preview-title">Import preview</h2><a href="/admin/roster">Cancel</a></div>
<p>${p.new} new · ${p.duplicate} already listed · ${p.refused} refused. Nothing has been added yet.</p>
<ul class="lines named">${p.lines.map((l) => html`<li><span>Line ${l.line}</span><span>${l.name}${l.batch ? ` · Batch ${String(l.batch)}` : ""}</span>${stateChip(l.result)}<span class="subtle">${l.reason}</span></li>`)}</ul>
${p.new > 0 ? html`<form method="post" action="/admin/roster" data-confirm="Add ${p.new} entries to the roster?">${hidden("action", "import-confirm")}${hidden("digest", p.digest)}${hidden("expected_new", p.new)}${hidden("filename", p.filename)}${hidden("content", p.content)}<button class="button" type="submit">${p.new === 1 ? "Add 1 new entry" : `Add ${p.new} new entries`}</button></form>` : html`<p class="small subtle">There is nothing new to add.</p>`}</section>`;
}

export function rosterPage(a: Admin, f: { q: string; batch: string; linked: string }, list: Page<RosterRow>, o: { notice?: Notice; preview?: ImportPreview; values?: Partial<RosterRow> } = {}, status = 200): Response {
  const target = here(a.url);
  const row = (r: RosterRow) => html`<article class="panel record"><div class="record-head"><div><h2>${r.first_name} ${r.last_name}</h2>${facts(`Batch ${r.batch}`, r.email && breakable(r.email), r.mobile)}</div><div class="chips">${r.linked ? html`<span class="chip">Linked to a member</span>` : html`<span class="chip gold">Not linked</span>`}</div></div>
<details><summary>${svg("edit", 16)}Edit</summary><form method="post" action="${target}" class="subform">${hidden("action", "save")}${hidden("id", r.id)}${rosterFields(r.id, r)}<button class="button" type="submit">Save entry</button></form>
${r.linked ? "" : html`<form method="post" action="${target}" class="subform inline" data-confirm="Remove ${r.first_name} ${r.last_name} from the roster?">${hidden("action", "remove")}${hidden("id", r.id)}<button class="button danger" type="submit">Remove entry</button></form>`}</details></article>`;
  return adminFrame(a, "roster", "Roster", "The fraternity's list of members, used to check claims.", html`${o.preview ? preview(o.preview) : ""}
<section class="panel"><h2>Import from CSV</h2><p class="small subtle">UTF-8 CSV with the columns first_name, last_name, batch, email, mobile. At most 5,000 lines and 2 MB. You see a preview before anything is added.</p>
<form method="post" action="/admin/roster" enctype="multipart/form-data" class="inline-form">${hidden("action", "import-preview")}<div class="field"><label for="file">CSV file</label><input id="file" name="file" type="file" accept=".csv,text/csv" required data-max="2097152">${fieldError(o.notice, "file")}</div><button class="button secondary" type="submit">Preview import</button></form></section>
<section class="panel"><details${o.values ? html` open` : ""}><summary>${svg("plus", 16)}Add one entry</summary><form method="post" action="${target}" class="subform">${hidden("action", "save")}${rosterFields("new", o.values ?? {}, o.notice)}<button class="button" type="submit">Add entry</button></form></details></section>
<section class="panel"><form method="get" action="/admin/roster" class="filters" role="search" data-fold>
${input({ id: "q", name: "q", label: "Search by name", type: "search", value: f.q, max: 100 })}
<div class="filter-more"><div class="field"><label for="filter-batch">Batch</label>${dropdown({ id: "filter-batch", name: "batch", label: "Batch", options: BATCHES, value: f.batch, placeholder: "All batches" })}</div>
<div class="field"><label for="linked">Linked</label>${dropdown({ id: "linked", name: "linked", label: "Linked", options: [{ value: "yes", label: "Linked" }, { value: "no", label: "Not linked" }], value: f.linked, placeholder: "All entries", filter: false })}</div></div>
<div class="filter-actions"><button class="button" type="submit"><span class="when-open">Filter</span><span class="when-folded">Search</span></button>${filterToggle([f.batch, f.linked].filter(Boolean).length)}</div></form></section>
<div class="stack">${list.items.length ? list.items.map(row) : html`<section class="panel">${empty("The roster is empty", "Import a CSV file or add an entry.")}</section>`}</div>${pager(a.url, list.page, list.pages, list.total)}`, o.notice, status);
}

export type Claim = {
  id: string; first_name: string; last_name: string; batch: number; email: string; mobile: string; proved: unknown; note: string;
  created_at: string; state: string; match: null | { id: string; name: string; batch: number; same: string[] };
};

export function claimsPage(a: Admin, state: string, list: Page<Claim>, notice?: Notice, status = 200): Response {
  const target = here(a.url);
  const row = (c: Claim) => html`<article class="panel record"><div class="record-head"><div><h2>${c.first_name} ${c.last_name}</h2>${facts(`Batch ${c.batch}`, c.email && breakable(c.email), c.mobile)}<p class="small subtle">Confirmed by code: ${String(c.proved ?? "")} · ${when(c.created_at)}</p></div><div class="chips">${stateChip(c.state)}</div></div>
${c.note ? html`<p class="body">${c.note}</p>` : ""}
${c.match ? html`<div class="notice">Possible roster match: <b>${c.match.name}</b>, Batch ${c.match.batch}. Same: ${(c.match.same ?? []).join(", ") || "none"}.</div>` : html`<div class="notice">No roster match found.</div>`}
${c.state === "pending" ? html`<div class="actions">
${c.match ? html`<form method="post" action="${target}" data-confirm="Approve ${c.first_name} ${c.last_name} and link the roster entry?">${hidden("action", "approve")}${hidden("id", c.id)}${hidden("roster_id", c.match.id)}<button class="button green" type="submit">Approve and link</button></form>` : ""}
<form method="post" action="${target}" data-confirm="Approve ${c.first_name} ${c.last_name} without a roster entry?">${hidden("action", "approve")}${hidden("id", c.id)}<button class="button ${c.match ? "secondary" : "green"}" type="submit">${c.match ? "Approve without linking" : "Approve"}</button></form></div>
<details><summary>${svg("close", 16)}Reject</summary><form method="post" action="${target}" class="subform" data-confirm="Reject this claim?">${hidden("action", "reject")}${hidden("id", c.id)}${input({ id: `reason-${c.id}`, name: "reason", label: "Reason", required: true, max: LIMITS.reason })}<button class="button danger" type="submit">Reject claim</button></form></details>` : ""}</article>`;
  const tab = (value: string, label: string) => html`<a class="tab${state === value ? " active" : ""}" href="/admin/claims?state=${value}">${label}</a>`;
  return adminFrame(a, "claims", "Claims", "Nobody is verified until an administrator approves them.", html`<nav class="tabs" aria-label="Claim state">${tab("pending", "Waiting")}${tab("approved", "Approved")}${tab("rejected", "Rejected")}</nav>
<div class="stack">${list.items.length ? list.items.map(row) : html`<section class="panel">${empty("No claims here", "Account claims appear here for review.")}</section>`}</div>${pager(a.url, list.page, list.pages, list.total)}`, notice, status);
}

export type BatchChange = { id: string; member: unknown; from: number; to: number; created_at: string };

export function nameOf(member: unknown): string {
  if (typeof member === "string") return member;
  const m = (member ?? {}) as { full_name?: unknown; name?: unknown };
  return String(m.full_name ?? m.name ?? "");
}

export function batchesPage(a: Admin, list: Page<BatchChange>, notice?: Notice, status = 200): Response {
  const target = here(a.url);
  const decide = (id: string, approve: boolean, label: string, confirm: string) => html`<form method="post" action="${target}" data-confirm="${confirm}">${hidden("action", "decide")}${hidden("id", id)}${hidden("approve", approve ? "1" : "0")}<button class="button ${approve ? "green" : "secondary"}" type="submit">${label}</button></form>`;
  const row = (b: BatchChange) => html`<article class="panel record"><div class="record-head"><div><h2>${nameOf(b.member)}</h2><p class="small subtle">Batch ${b.from} <span class="to" role="img" aria-label="to">${svg("arrow", 14)}</span> Batch ${b.to} · asked ${when(b.created_at)}</p></div></div><div class="actions">${decide(b.id, true, "Approve", `Move ${nameOf(b.member)} to Batch ${b.to}?`)}${decide(b.id, false, "Decline", "Decline this batch change?")}</div></article>`;
  return adminFrame(a, "batches", "Batch changes", "A verified batch changes only after review.", html`<div class="stack">${list.items.length ? list.items.map(row) : html`<section class="panel">${empty("No batch changes waiting", "Requests from members appear here.")}</section>`}</div>${pager(a.url, list.page, list.pages, list.total)}`, notice, status);
}

export type AuditRow = { at: string; actor: unknown; action: string; target: unknown };

export function auditPage(a: Admin, list: Page<AuditRow>): Response {
  return adminFrame(a, "audit", "Audit", "Privileged changes, newest first.", html`<section class="panel">${list.items.length ? html`<ul class="lines audit">${list.items.map((r) => html`<li><span class="subtle">${when(r.at)}</span><span>${nameOf(r.actor) || "Operator"}</span><span><b>${String(r.action).replace(/[._]/g, " ")}</b></span><span class="subtle">${typeof r.target === "string" ? r.target : nameOf(r.target)}</span></li>`)}</ul>` : empty("Nothing recorded yet", "Changes made by administrators appear here.")}</section>${pager(a.url, list.page, list.pages, list.total)}`);
}
