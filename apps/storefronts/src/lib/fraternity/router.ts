/* Every request on a fraternity host lands here (next.config.ts rewrites it to src/app/fraternity-site). Order: the host must
   be a fraternity host and the API must serve a fraternity there, else the neutral 404; a POST must come from this host; a
   private page needs a session; an admin page needs the admin role, else the fraternity's own 404. */
import { forbidden, notFound, tooLarge, unavailable } from "../../views/fraternity/layout.ts";
import { homePage, privacyPage } from "../../views/fraternity/public.ts";
import { neutralNotFound } from "../../views/neutral.ts";
import { fraternityAsset } from "./assets.ts";
import * as adminFlow from "./admin-flow.ts";
import { call } from "./api.ts";
import { claimGet, claimPost, forgotGet, forgotPost, signInGet, signInPost, signOutPost } from "./auth-flow.ts";
import { Stop } from "./flow.ts";
import { baseCall, isFraternityHost, postedForm, readBinding, readToken, redirect, toLogin, type Ctx } from "./http.ts";
import * as member from "./member-flow.ts";
import { sameOriginPost } from "../cookies.ts";

type Page = { get?: (ctx: Ctx) => Promise<Response>; post?: (ctx: Ctx, form: FormData) => Promise<Response> };

const ROBOTS = "User-agent: *\nDisallow: /\n";

const PAGES: Record<string, Page> = {
  "": { get: async (ctx) => homePage(ctx.site.display_name) },
  "privacy-policy": { get: async (ctx) => privacyPage(ctx.site.display_name, ctx.site.privacy_contact) },
  "favicon.ico": { get: async () => redirect(fraternityAsset("emblem.webp")) },
  "robots.txt": { get: async () => new Response(ROBOTS, { headers: { "Content-Type": "text/plain; charset=utf-8" } }) },
  login: { get: signInGet, post: signInPost },
  "forgot-password": { get: forgotGet, post: forgotPost },
  signout: { post: signOutPost },
  claim: { get: claimGet, post: claimPost },
  dashboard: { get: member.dashboard },
  members: { get: member.members },
  events: { get: (ctx) => member.events(ctx, null), post: member.events },
  announcements: { get: member.announcements },
  heritage: { get: member.heritage },
  account: { get: member.accountGet, post: member.accountPost },
};

type AdminPage = { get?: (ctx: Ctx, me: Awaited<ReturnType<typeof member.meOf>>) => Promise<Response>; post?: (ctx: Ctx, me: Awaited<ReturnType<typeof member.meOf>>, form: FormData) => Promise<Response> };

const both = (flow: (ctx: Ctx, me: Parameters<typeof adminFlow.members>[1], form: FormData | null) => Promise<Response>): AdminPage => ({ get: (ctx, me) => flow(ctx, me, null), post: flow });

const ADMIN: Record<string, AdminPage> = {
  admin: { get: adminFlow.summary },
  "admin/members": both(adminFlow.members),
  "admin/members/export": { post: (ctx) => adminFlow.exportMembers(ctx) },
  "admin/roster": both(adminFlow.roster),
  "admin/claims": both(adminFlow.claims),
  "admin/batches": both(adminFlow.batches),
  "admin/announcements": both(adminFlow.announcements),
  "admin/events": both(adminFlow.events),
  "admin/events/rsvps": { get: adminFlow.rsvps },
  "admin/events/export": { post: (ctx, _me, form) => adminFlow.exportAttendance(ctx, form) },
  "admin/heritage": both(adminFlow.heritage),
  "admin/sms": both(adminFlow.sms),
  "admin/sms/history": { get: adminFlow.history },
  "admin/sms/campaign": { get: adminFlow.campaign },
  "admin/audit": { get: adminFlow.audit },
};

/* Posts that need a session: with no session token, the body is not read at all. Every admin page is one too. */
const SIGNED_IN = new Set(["signout", "events", "account"]);

const FILE = /^(members\/photo|heritage\/file)\/([A-Za-z0-9_-]{1,64})$/;

async function dispatch(ctx: Ctx): Promise<Response> {
  const name = ctx.site.display_name;
  const posting = ctx.request.method === "POST";
  if (posting && !sameOriginPost(ctx.request, ctx.request.headers.get("host") ?? "")) return forbidden(name);

  const file = FILE.exec(ctx.path);
  if (file) return posting ? notFound(name) : member.privateFile(ctx, file[1] as "members/photo" | "heritage/file", file[2]);

  const admin = Object.hasOwn(ADMIN, ctx.path) ? ADMIN[ctx.path] : undefined;
  const page = Object.hasOwn(PAGES, ctx.path) ? PAGES[ctx.path] : undefined;
  if (!admin && !page) return notFound(name);

  if (posting && !(admin ?? page)!.post) return notFound(name);
  if (posting && !ctx.token && (admin || SIGNED_IN.has(ctx.path))) return ctx.path === "signout" ? signOutPost(ctx) : toLogin(ctx);

  /* The role is checked before an admin post's body is read. */
  const me = admin ? await member.meOf(ctx) : null;
  if (admin && me?.role !== "admin") return notFound(name);

  let form: FormData | null = null;
  if (posting) {
    const posted = await postedForm(ctx.request);
    if (posted === "too_large") return tooLarge(name, `/${ctx.path}`);
    if (!posted) return notFound(name);
    form = posted;
  }

  if (admin) {
    if (form) return admin.post!(ctx, me!, form);
    return admin.get ? admin.get(ctx, me!) : notFound(name);
  }
  if (form) return page!.post!(ctx, form);
  return page!.get ? page!.get(ctx) : notFound(name);
}

export async function handle(request: Request, segments: string[]): Promise<Response> {
  if (!isFraternityHost(request)) return neutralNotFound();
  const base = baseCall(request);
  if (!base.host) return neutralNotFound();
  const found = await call<Ctx["site"]>("site/", base, ["display_name"]);
  if (found.state === "failed" || (found.state === "refused" && found.status >= 500)) return unavailable("Member portal", "/");
  if (found.state !== "ok") return neutralNotFound(); // no fraternity is served here
  if (!["GET", "HEAD", "POST"].includes(request.method)) return notFound(found.data.display_name);
  const ctx: Ctx = {
    request,
    url: new URL(request.url),
    path: segments.join("/"),
    ...base,
    token: readToken(request),
    binding: readBinding(request),
    site: { display_name: String(found.data.display_name), privacy_contact: String(found.data.privacy_contact ?? "") },
  };
  /* The address the browser asked for, whatever the server calls this route. */
  ctx.url.pathname = `/${ctx.path}`;
  try {
    return await dispatch(ctx);
  } catch (stop) {
    if (stop instanceof Stop) return stop.response;
    throw stop;
  }
}
