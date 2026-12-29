/* The administrator's pages and actions. The router lets only a fraternity admin in, and the API checks the role again on
   every one of these calls. */
import { randomUUID } from "node:crypto";
import * as people from "../../views/fraternity/admin.ts";
import * as content from "../../views/fraternity/admin-content.ts";
import { manilaIso, type Notice } from "../../views/fraternity/layout.ts";
import { contactOf } from "../member.ts";
import { call, download, upload, type Result } from "./api.ts";
import { acted, done, doneNotice, read } from "./flow.ts";
import { auth, field, fileOf, MAX_FILE, pageNumber, query, redirect, whole, type Ctx } from "./http.ts";
import type { Announcement, Campaign, EventItem, HeritageItem, Me, Page } from "./types.ts";

const LIST = ["items", "page", "pages", "total"];
const MAX_CSV = 2 * 1024 * 1024;

const admin = (ctx: Ctx, me: Me): people.Admin => ({ name: ctx.site.display_name, me, url: ctx.url });
const list = <T>(ctx: Ctx, path: string, payload: Record<string, unknown> = {}) => call<Page<T>>(path, { ...auth(ctx), ...payload, page: pageNumber(ctx) }, LIST);
const oneOf = (value: string, allowed: string[]) => (allowed.includes(value) ? value : "");

/** Runs one posted action; on success back to the same page with a message, else the page again with the refusal. */
async function act(ctx: Ctx, result: Promise<Result<unknown>>, key: string, again: (notice: Notice, status: number) => Promise<Response>): Promise<Response> {
  const outcome = acted(ctx, await result);
  return outcome.ok ? done(ctx, key) : again(outcome.notice, outcome.status);
}

export async function summary(ctx: Ctx, me: Me): Promise<Response> {
  const s = read(ctx, await call<Parameters<typeof people.summaryPage>[1]>("admin/summary/", auth(ctx), ["pending_claims", "pending_batches", "active", "suspended", "roster"]));
  return people.summaryPage(admin(ctx, me), s);
}

export async function members(ctx: Ctx, me: Me, form: FormData | null): Promise<Response> {
  const f = { q: query(ctx, "q"), batch: String(whole(query(ctx, "batch")) ?? ""), status: oneOf(query(ctx, "status"), ["active", "suspended"]), role: oneOf(query(ctx, "role"), ["member", "admin"]) };
  const view = async (notice?: Notice, status = 200) => people.membersPage(admin(ctx, me), f,
    read(ctx, await list<people.MemberRow>(ctx, "admin/members/", { q: f.q || undefined, batch: whole(f.batch), status: f.status || undefined, role: f.role || undefined })), notice, status);
  if (!form) return view(doneNotice(ctx));
  const id = field(form, "id");
  const action = field(form, "action");
  if (action === "update") {
    return act(ctx, call("admin/members/update/", { ...auth(ctx), id, first_name: field(form, "first_name"), last_name: field(form, "last_name"), batch: whole(field(form, "batch")), city: field(form, "city"), profession: field(form, "profession"), business: field(form, "business") }, ["member"]), "updated", view);
  }
  if (action === "role") return act(ctx, call("admin/members/role/", { ...auth(ctx), id, role: field(form, "role") }, ["member"]), "updated", view);
  if (action === "suspend" || action === "restore") return act(ctx, call(`admin/members/${action}/`, { ...auth(ctx), id, reason: field(form, "reason") }, ["member"]), "updated", view);
  return redirect("/admin/members");
}

async function csv(ctx: Ctx, path: string, payload: Record<string, unknown>, filename: string): Promise<Response> {
  const file = read(ctx, await download(path, payload, ["text/csv"]));
  return new Response(file.bytes, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export const exportMembers = (ctx: Ctx) => csv(ctx, "admin/members/export/", auth(ctx), "members.csv");
export const exportAttendance = (ctx: Ctx, form: FormData) => csv(ctx, "admin/events/export/", { ...auth(ctx), id: field(form, "id") }, "attendance.csv");

type Preview = Omit<people.ImportPreview, "content" | "filename">;

export async function roster(ctx: Ctx, me: Me, form: FormData | null): Promise<Response> {
  const f = { q: query(ctx, "q"), batch: String(whole(query(ctx, "batch")) ?? ""), linked: oneOf(query(ctx, "linked"), ["yes", "no"]) };
  const view = async (o: Parameters<typeof people.rosterPage>[3] = {}, status = 200) => people.rosterPage(admin(ctx, me), f,
    read(ctx, await list<people.RosterRow>(ctx, "admin/roster/", { q: f.q || undefined, batch: whole(f.batch), linked: f.linked ? f.linked === "yes" : undefined })), o, status);
  const refused = (notice: Notice, status: number) => view({ notice }, status);
  if (!form) return view({ notice: doneNotice(ctx) });
  const action = field(form, "action");

  if (action === "save") {
    const id = field(form, "id");
    const values = { first_name: field(form, "first_name"), last_name: field(form, "last_name"), batch: whole(field(form, "batch")) ?? 0, email: field(form, "email"), mobile: field(form, "mobile") };
    const saved = acted(ctx, await call("admin/roster/save/", { ...auth(ctx), id: id || undefined, ...values, mobile: contactOf(values.mobile) }, ["entry"]));
    return saved.ok ? done(ctx, "updated") : view({ notice: saved.notice, values: id ? undefined : values }, saved.status);
  }
  if (action === "remove") return act(ctx, call("admin/roster/remove/", { ...auth(ctx), id: field(form, "id") }, ["ok"]), "removed", refused);

  if (action === "import-preview") {
    const file = fileOf(form, "file");
    const bad = !file ? "Choose a CSV file." : file.size > MAX_CSV ? "The file must be 2 MB or smaller." : "";
    if (bad) return view({ notice: { error: bad, fields: { file: bad } } }, 400);
    const result = acted(ctx, await upload<Preview>("admin/roster/import/preview/", auth(ctx), { field: "file", blob: file!, name: file!.name }, ["digest", "new", "duplicate", "refused", "lines"]));
    if (!result.ok) return view({ notice: result.notice }, result.status);
    /* The confirm step sends the same bytes again, so the page keeps them; the API refuses a file that changed. */
    return view({ preview: { ...result.data, content: Buffer.from(await file!.arrayBuffer()).toString("base64"), filename: file!.name } });
  }
  if (action === "import-confirm") {
    const bytes = Buffer.from(field(form, "content"), "base64");
    if (!bytes.length || bytes.length > MAX_CSV) return view({ notice: { error: "Choose the file again." } }, 400);
    return act(ctx, upload("admin/roster/import/confirm/", { ...auth(ctx), digest: field(form, "digest"), expected_new: field(form, "expected_new"), confirm: true },
      { field: "file", blob: new Blob([bytes], { type: "text/csv" }), name: field(form, "filename") || "roster.csv" }, ["added"]), "added", refused);
  }
  return redirect("/admin/roster");
}

const CLAIM_GONE = "This claim was changed or already decided. Please check the list again.";

/* A claim the claimant replaced has a new id, so a decision from an older screen finds nothing: say that on the list. */
const onClaim = async (result: Promise<Result<unknown>>): Promise<Result<unknown>> => {
  const answer = await result;
  return answer.state === "notfound" ? { state: "refused", status: 404, code: "not_found", message: CLAIM_GONE, fields: {} } : answer;
};

export async function claims(ctx: Ctx, me: Me, form: FormData | null): Promise<Response> {
  const state = oneOf(query(ctx, "state"), ["approved", "rejected"]) || "pending";
  const view = async (notice?: Notice, status = 200) => people.claimsPage(admin(ctx, me), state, read(ctx, await list<people.Claim>(ctx, "admin/claims/", { state: state === "pending" ? undefined : state })), notice, status);
  if (!form) return view(doneNotice(ctx));
  const id = field(form, "id");
  if (field(form, "action") === "approve") return act(ctx, onClaim(call("admin/claims/approve/", { ...auth(ctx), id, roster_id: field(form, "roster_id") || undefined }, ["member"])), "approved", view);
  if (field(form, "action") === "reject") return act(ctx, onClaim(call("admin/claims/reject/", { ...auth(ctx), id, reason: field(form, "reason") }, ["claim"])), "rejected", view);
  return redirect("/admin/claims");
}

export async function batches(ctx: Ctx, me: Me, form: FormData | null): Promise<Response> {
  const view = async (notice?: Notice, status = 200) => people.batchesPage(admin(ctx, me), read(ctx, await list<people.BatchChange>(ctx, "admin/batches/")), notice, status);
  if (!form) return view(doneNotice(ctx));
  return act(ctx, call("admin/batches/decide/", { ...auth(ctx), id: field(form, "id"), approve: field(form, "approve") === "1" }, ["ok"]), "decided", view);
}

export async function audit(ctx: Ctx, me: Me): Promise<Response> {
  return people.auditPage(admin(ctx, me), read(ctx, await list<people.AuditRow>(ctx, "admin/audit/")));
}

const valuesOf = (form: FormData, names: string[]) => Object.fromEntries(names.map((n) => [n, field(form, n)]));

export async function announcements(ctx: Ctx, me: Me, form: FormData | null): Promise<Response> {
  const state = oneOf(query(ctx, "state"), ["draft", "published", "archived"]);
  const view = async (o: { notice?: Notice; values?: content.Values } = {}, status = 200) => content.announcementsPage(admin(ctx, me), state,
    read(ctx, await list<Announcement>(ctx, "admin/announcements/", { state: state || undefined })), o, status);
  if (!form) return view({ notice: doneNotice(ctx) });
  if (field(form, "action") === "save") {
    const v = valuesOf(form, ["id", "title", "body"]);
    const saved = acted(ctx, await call("admin/announcements/save/", { ...auth(ctx), id: v.id || undefined, title: v.title, body: v.body }, ["announcement"]));
    return saved.ok ? done(ctx, "updated") : view({ notice: saved.notice, values: v }, saved.status);
  }
  return act(ctx, call("admin/announcements/state/", { ...auth(ctx), id: field(form, "id"), state: field(form, "state") }, ["announcement"]), "updated", (notice, status) => view({ notice }, status));
}

export async function events(ctx: Ctx, me: Me, form: FormData | null): Promise<Response> {
  const state = oneOf(query(ctx, "state"), ["draft", "published", "cancelled", "archived"]);
  const view = async (o: { notice?: Notice; values?: content.Values } = {}, status = 200) => content.eventsPage(admin(ctx, me), state,
    read(ctx, await list<EventItem>(ctx, "admin/events/", { state: state || undefined })), o, status);
  if (!form) return view({ notice: doneNotice(ctx) });
  if (field(form, "action") === "save") {
    const v = valuesOf(form, ["id", "title", "starts_at", "ends_at", "location", "description"]);
    const saved = acted(ctx, await call("admin/events/save/", { ...auth(ctx), id: v.id || undefined, title: v.title, description: v.description, starts_at: manilaIso(v.starts_at), ends_at: manilaIso(v.ends_at), location: v.location }, ["event"]));
    return saved.ok ? done(ctx, "updated") : view({ notice: saved.notice, values: v }, saved.status);
  }
  return act(ctx, call("admin/events/state/", { ...auth(ctx), id: field(form, "id"), state: field(form, "state") }, ["event"]), "updated", (notice, status) => view({ notice }, status));
}

export async function rsvps(ctx: Ctx, me: Me): Promise<Response> {
  const id = query(ctx, "id");
  const answer = oneOf(query(ctx, "answer"), ["going", "maybe", "not_going"]);
  const rows = read(ctx, await list<content.Rsvp>(ctx, "admin/events/rsvps/", { id, answer: answer || undefined }));
  return content.rsvpsPage(admin(ctx, me), id, answer, rows);
}

export async function heritage(ctx: Ctx, me: Me, form: FormData | null): Promise<Response> {
  const view = async (o: { notice?: Notice; values?: content.Values } = {}, status = 200) => content.heritagePage(admin(ctx, me),
    read(ctx, await call<{ items: HeritageItem[] }>("admin/heritage/", auth(ctx), ["items"])).items, o, status);
  const refused = (notice: Notice, status: number) => view({ notice }, status);
  if (!form) return view({ notice: doneNotice(ctx) });
  const action = field(form, "action");
  const id = field(form, "id");
  if (action === "save") {
    const v = valuesOf(form, ["id", "kind", "title", "body"]);
    const file = fileOf(form, "file");
    if (file && file.size > MAX_FILE) return view({ notice: { error: "The file must be 4 MB or smaller.", fields: { file: "The file must be 4 MB or smaller." } }, values: v }, 400);
    const saved = acted(ctx, await upload("admin/heritage/save/", { ...auth(ctx), id: v.id || undefined, kind: v.kind, title: v.title, body: v.body }, file ? { field: "file", blob: file, name: file.name } : null, ["item"]));
    return saved.ok ? done(ctx, "updated") : view({ notice: saved.notice, values: v }, saved.status);
  }
  if (action === "state") return act(ctx, call("admin/heritage/state/", { ...auth(ctx), id, state: field(form, "state") }, ["item"]), "updated", refused);
  if (action === "move") return act(ctx, call("admin/heritage/move/", { ...auth(ctx), id, direction: field(form, "direction") }, ["item"]), "updated", refused);
  return redirect("/admin/heritage");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function sms(ctx: Ctx, me: Me, form: FormData | null): Promise<Response> {
  const status = read(ctx, await call<content.SmsStatus>("admin/sms/status/", auth(ctx), ["mode", "can_live", "reason"]));
  const view = (o: Parameters<typeof content.smsPage>[2] = {}, code = 200) => content.smsPage(admin(ctx, me), status, o, code);
  if (!form) return view({ notice: doneNotice(ctx) });
  const audience = field(form, "audience") === "batches" ? "batches" : "all";
  const chosen = audience === "batches" ? form.getAll("batches").map((v) => whole(String(v))).filter((n): n is number => n !== undefined && n <= 35) : [];
  const values = { text: field(form, "text"), audience, batches: chosen };
  const message = { ...auth(ctx), text: values.text, audience, batches: audience === "batches" ? chosen : undefined };
  const preview = async (notice?: Notice, code = 200) => {
    const result = acted(ctx, await call<Omit<content.SmsPreview, "request_id">>("admin/sms/preview/", message, ["will_send", "left_out", "text", "length"], true));
    if (!result.ok) return view({ values, notice: notice ?? result.notice }, result.status);
    return view({ values, preview: { ...result.data, request_id: randomUUID() }, notice }, code);
  };
  if (field(form, "action") === "preview") return preview();
  if (field(form, "action") === "send") {
    const requestId = field(form, "request_id");
    const expected = Number(field(form, "expected_count"));
    if (!UUID.test(requestId) || !Number.isInteger(expected) || expected < 1) return view({ values, notice: { error: "Preview the message again before confirming." } }, 400);
    const sent = acted(ctx, await call<{ campaign: Campaign }>("admin/sms/send/", { ...message, request_id: requestId, expected_count: expected, confirm: true }, ["campaign"], true));
    if (sent.ok) return redirect(`/admin/sms/campaign?${new URLSearchParams({ id: sent.data.campaign.id, done: "sms" })}`);
    /* The recipients changed since the preview: show the new count to confirm. */
    return sent.code === "count_changed" ? preview(sent.notice, sent.status) : view({ values, notice: sent.notice }, sent.status);
  }
  return redirect("/admin/sms");
}

export async function history(ctx: Ctx, me: Me): Promise<Response> {
  return content.historyPage(admin(ctx, me), read(ctx, await list<Campaign>(ctx, "admin/sms/campaigns/")), doneNotice(ctx));
}

export async function campaign(ctx: Ctx, me: Me): Promise<Response> {
  const d = read(ctx, await call<{ campaign: Campaign; recipients: Page<content.Recipient> | content.Recipient[] }>("admin/sms/campaigns/open/", { ...auth(ctx), id: query(ctx, "id"), page: pageNumber(ctx) }, ["campaign", "recipients"]));
  const rows = Array.isArray(d.recipients) ? { items: d.recipients, page: 1, pages: 1, total: d.recipients.length } : d.recipients;
  return content.campaignPage(admin(ctx, me), d.campaign, rows, doneNotice(ctx));
}
