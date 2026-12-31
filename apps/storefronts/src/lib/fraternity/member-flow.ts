/* The signed-in member's pages and actions. */
import { accountPage, type ContactStep, type ProfileValues } from "../../views/fraternity/account.ts";
import { forbidden, type Notice } from "../../views/fraternity/layout.ts";
import { announcementsPage, dashboardPage, eventsPage, heritagePage, membersPage } from "../../views/fraternity/portal.ts";
import { contactOf } from "../member.ts";
import { call, download, upload } from "./api.ts";
import { acted, done, doneNotice, read, Stop } from "./flow.ts";
import { SWITCHES } from "./switches.ts";
import { auth, field, fileOf, LONG_PASSWORD, MAX_FILE, newPasswordFaults, pageNumber, query, redirect, secretField, toLogin, tooLongPassword, whole, type Ctx } from "./http.ts";
import type { Announcement, Card, EventItem, HeritageItem, Me, Page } from "./types.ts";

export async function meOf(ctx: Ctx): Promise<Me> {
  if (!ctx.token) throw new Stop(toLogin(ctx));
  return read(ctx, await call<{ me: Me }>("me/", auth(ctx), ["me"])).me;
}

const LIST = ["items", "page", "pages", "total"];

export async function dashboard(ctx: Ctx): Promise<Response> {
  if (!ctx.token) return toLogin(ctx);
  const d = read(ctx, await call<{ me: Me; batches: number; announcements: Announcement[]; next_event: EventItem | null; members: Card[] }>("dashboard/", auth(ctx), ["me", "batches", "announcements", "next_event", "members"]));
  return dashboardPage(ctx.site.display_name, d.me, d);
}

export async function members(ctx: Ctx): Promise<Response> {
  const me = await meOf(ctx);
  const filters = { q: query(ctx, "q"), batch: String(whole(query(ctx, "batch")) ?? ""), city: query(ctx, "city"), profession: query(ctx, "profession") };
  const list = read(ctx, await call<Page<Card>>("members/", {
    ...auth(ctx), q: filters.q || undefined, batch: whole(filters.batch), city: filters.city || undefined, profession: filters.profession || undefined, page: pageNumber(ctx),
  }, LIST));
  return membersPage(ctx.site.display_name, me, ctx.url, filters, list);
}

async function eventsView(ctx: Ctx, me: Me, notice?: Notice, status = 200): Promise<Response> {
  const tab = ctx.url.searchParams.get("when") === "past" ? "past" : "upcoming";
  const list = read(ctx, await call<Page<EventItem>>("events/", { ...auth(ctx), when: tab, page: pageNumber(ctx) }, LIST));
  return eventsPage(ctx.site.display_name, me, ctx.url, tab, list, notice, status);
}

export async function events(ctx: Ctx, form: FormData | null): Promise<Response> {
  const me = await meOf(ctx);
  if (!form) return eventsView(ctx, me, doneNotice(ctx));
  const saved = acted(ctx, await call("events/rsvp/", { ...auth(ctx), id: field(form, "id"), answer: field(form, "answer") }, ["event"]));
  return saved.ok ? done(ctx, "rsvp") : eventsView(ctx, me, saved.notice, saved.status);
}

export async function announcements(ctx: Ctx): Promise<Response> {
  const me = await meOf(ctx);
  const list = read(ctx, await call<Page<Announcement>>("announcements/", { ...auth(ctx), page: pageNumber(ctx) }, LIST));
  return announcementsPage(ctx.site.display_name, me, ctx.url, list);
}

export async function heritage(ctx: Ctx): Promise<Response> {
  const me = await meOf(ctx);
  const d = read(ctx, await call<{ items: HeritageItem[] }>("heritage/", auth(ctx), ["items"]));
  return heritagePage(ctx.site.display_name, me, d.items);
}

const IMAGES = ["image/jpeg", "image/png", "image/webp"];
const FILE_NAMES: Record<string, string> = { "application/pdf": "document.pdf" };

/** A member's photo or a heritage file, passed through to a signed-in member. Never cached; a document downloads. */
export async function privateFile(ctx: Ctx, kind: "members/photo" | "heritage/file", id: string): Promise<Response> {
  if (!ctx.token) return toLogin(ctx);
  const types = kind === "members/photo" ? IMAGES : [...IMAGES, "application/pdf"];
  const file = read(ctx, await download(`${kind}/`, { ...auth(ctx), id }, types));
  const headers: Record<string, string> = { "Content-Type": file.type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" };
  if (FILE_NAMES[file.type]) headers["Content-Disposition"] = `attachment; filename="${FILE_NAMES[file.type]}"`;
  return new Response(file.bytes, { headers });
}

export async function accountGet(ctx: Ctx): Promise<Response> {
  return accountPage(ctx.site.display_name, await meOf(ctx), { notice: doneNotice(ctx) });
}

type Gate = { kind: string; step: string; masked_destination: string; resend_after_seconds: number; sent: boolean };

const CONTACT_ACTIONS = ["gate-send", "gate-verify", "new-send", "new-verify"];

export async function accountPost(ctx: Ctx, form: FormData): Promise<Response> {
  /* Refused before anything is asked of the API, and returned here: further down, any kind but "mobile" is the email. */
  if (!SWITCHES.mobileContactChange && CONTACT_ACTIONS.includes(field(form, "action")) && field(form, "kind") === "mobile") return forbidden(ctx.site.display_name);
  const me = await meOf(ctx);
  const name = ctx.site.display_name;
  const show = (o: Parameters<typeof accountPage>[2], status = 200, who: Me = me) => accountPage(name, who, o, status);
  const action = field(form, "action");

  if (action === "profile") {
    const values: ProfileValues = {
      first_name: field(form, "first_name"), last_name: field(form, "last_name"), batch: field(form, "batch"),
      city: field(form, "city"), profession: field(form, "profession"), business: field(form, "business"), link: field(form, "link"),
    };
    const saved = acted(ctx, await call<{ me: Me }>("me/update/", {
      ...auth(ctx), first_name: values.first_name, last_name: values.last_name, city: values.city, profession: values.profession, business: values.business, link: values.link,
    }, ["me"]));
    if (!saved.ok) return show({ notice: saved.notice, values }, saved.status);
    const batch = whole(values.batch);
    if (!batch || batch === (me.pending_batch ?? me.batch)) return done(ctx, "saved");
    /* Choosing the verified batch again withdraws a waiting request; any other batch asks an administrator. */
    const changed = acted(ctx, batch === me.batch
      ? await call<{ me: Me }>("me/batch/cancel/", auth(ctx), ["me"])
      : await call<{ me: Me }>("me/batch/", { ...auth(ctx), batch }, ["me"]));
    if (!changed.ok) return show({ notice: changed.notice, values }, changed.status, saved.data.me);
    return done(ctx, batch === me.batch ? "batch-cancelled" : "batch");
  }

  const simple = async (path: string, payload: Record<string, unknown>, key: string, keys = ["me"]) => {
    const result = acted(ctx, await call(path, { ...auth(ctx), ...payload }, keys));
    return result.ok ? done(ctx, key) : show({ notice: result.notice }, result.status);
  };
  if (action === "preferences") return simple("me/preferences/", { share_contact: field(form, "share_contact") === "1", sms_opt_in: field(form, "sms_opt_in") === "1" }, "preferences");
  if (action === "batch-cancel") return simple("me/batch/cancel/", {}, "batch-cancelled");
  if (action === "photo-delete") return simple("me/photo/delete/", {}, "photo-removed");
  if (action === "signout-others") return simple("signout-others/", {}, "devices", ["ended"]);

  if (action === "password") {
    const current = secretField(form, "current_password");
    const bad = !current ? "Enter your current password." : tooLongPassword(current) ? LONG_PASSWORD : "";
    const faults = { ...(bad ? { current_password: bad } : {}), ...newPasswordFaults(form, "new_password") };
    if (Object.keys(faults).length) return show({ password: { error: "Please check the password.", fields: faults } }, 400);
    const result = acted(ctx, await call("me/password/", { ...auth(ctx), current_password: current, new_password: secretField(form, "new_password") }, ["ended"]));
    return result.ok ? done(ctx, "password") : show({ password: result.notice }, result.status);
  }

  if (action === "photo") {
    const file = fileOf(form, "file");
    const bad = !file ? "Choose a photo." : file.size > MAX_FILE ? "The photo must be 4 MB or smaller." : !IMAGES.includes(file.type) ? "Use a JPG, PNG or WebP photo." : "";
    if (bad) return show({ notice: { error: bad, fields: { file: bad } } }, 400);
    const result = acted(ctx, await upload("me/photo/", auth(ctx), { field: "file", blob: file!, name: file!.name }, ["me"]));
    return result.ok ? done(ctx, "photo") : show({ notice: result.notice }, result.status);
  }

  const kind = field(form, "kind") === "mobile" ? "mobile" : "email";
  const masked = field(form, "masked").slice(0, 120);
  const wait = whole(field(form, "wait")) ?? 0;
  const value = field(form, "value").slice(0, 254);
  const confirm = kind === "mobile" && field(form, "confirm") === "1";
  const contact = (step: ContactStep["step"], o: Partial<ContactStep> = {}): ContactStep => ({ kind, step, masked, wait, value, confirm, ...o });
  const failed = (step: ContactStep["step"], outcome: { notice: Notice; status: number }) => show({ contact: contact(step, { notice: outcome.notice }) }, outcome.status);

  if (action === "gate-send") {
    const r = acted(ctx, await call<Gate>("me/contact/gate-send/", { ...auth(ctx), kind }, ["step"]));
    if (!r.ok) return masked ? failed("gate_code", r) : show({ notice: r.notice }, r.status);
    if (r.data.step === "new_value") return show({ contact: contact("new_value", { value: "" }) });
    const notice = masked ? { ok: r.data.sent ? "We sent a new code." : "Please wait before asking for another code." } : undefined;
    return show({ contact: contact("gate_code", { masked: r.data.masked_destination, wait: r.data.resend_after_seconds, notice }) });
  }
  if (action === "gate-verify") {
    const r = acted(ctx, await call<Gate>("me/contact/gate-verify/", { ...auth(ctx), kind, code: field(form, "code") }, ["step"]));
    return r.ok ? show({ contact: contact("new_value", { value: "" }) }) : failed("gate_code", r);
  }
  if (action === "new-send") {
    const sent = kind === "mobile" ? contactOf(value) : value;
    const r = acted(ctx, await call<Gate>("me/contact/new-send/", { ...auth(ctx), kind, value: sent }, ["step"]));
    if (!r.ok) return failed(masked ? "new_code" : "new_value", r);
    return show({ contact: contact("new_code", { masked: r.data.masked_destination, wait: r.data.resend_after_seconds, value: sent }) });
  }
  if (action === "new-verify") {
    const r = acted(ctx, await call("me/contact/new-verify/", { ...auth(ctx), kind, code: field(form, "code") }, ["me"]));
    return r.ok ? done(ctx, "contact") : failed("new_code", r);
  }
  return redirect("/account");
}
