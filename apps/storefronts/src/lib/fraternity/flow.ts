/* How a fraternity page reads from the API and answers a posted action. A read that cannot go on throws `Stop` with the whole
   answer; the router returns it. */
import { notFound, unavailable, type Notice } from "../../views/fraternity/layout.ts";
import type { Result } from "./api.ts";
import { redirect, toLogin, type Ctx } from "./http.ts";

export class Stop {
  readonly response: Response;
  constructor(response: Response) {
    this.response = response;
  }
}

const here = (ctx: Ctx) => `${ctx.url.pathname}${ctx.url.search}`;

/** The data of a read, or the right answer in its place: signed out, not found, or "try again". */
export function read<T>(ctx: Ctx, result: Result<T>): T {
  if (result.state === "ok") return result.data;
  if (result.state === "refused" && result.status === 401) throw new Stop(toLogin(ctx));
  if (result.state === "notfound") throw new Stop(notFound(ctx.site.display_name));
  throw new Stop(unavailable(ctx.site.display_name, here(ctx)));
}

export type Outcome<T> = { ok: true; data: T } | { ok: false; notice: Notice; status: number; code: string };

/** The result of a posted action: its data, or the message the page shows above the form. A lost session ends here. */
export function acted<T>(ctx: Ctx, result: Result<T>): Outcome<T> {
  if (result.state === "ok") return { ok: true, data: result.data };
  if (result.state === "refused") {
    if (result.status === 401) throw new Stop(toLogin(ctx));
    return { ok: false, notice: { error: result.message, fields: result.fields }, status: result.status, code: result.code };
  }
  if (result.state === "notfound") return { ok: false, notice: { error: "That item was not found." }, status: 404, code: "not_found" };
  return { ok: false, notice: { error: "We could not reach the server. Please try again." }, status: 503, code: "failed" };
}

const DONE: Record<string, string> = {
  saved: "Your changes were saved.",
  batch: "Your batch change is waiting for an administrator.",
  "batch-cancelled": "Your batch change request was cancelled.",
  preferences: "Your preferences were saved.",
  photo: "Your photo was updated.",
  "photo-removed": "Your photo was removed.",
  contact: "Your contact detail was changed.",
  devices: "Your other devices were signed out.",
  rsvp: "Your answer was saved.",
  updated: "Saved.",
  added: "The new entries were added.",
  removed: "The entry was removed.",
  approved: "The claim was approved.",
  rejected: "The claim was rejected.",
  decided: "The batch change was decided.",
  sms: "The message was recorded.",
  password: "Your password was changed. Your other devices were signed out.",
  "password-reset": "Your password was changed. Sign in with the new one.",
};

/** After a saved action the browser is sent back with ?done=, which names one of the fixed messages above. */
export function done(ctx: Ctx, key: string, path = ctx.url.pathname): Response {
  const q = new URLSearchParams(path === ctx.url.pathname ? ctx.url.search : "");
  q.set("done", key);
  return redirect(`${path}?${q}`);
}

export function doneNotice(ctx: Ctx): Notice | undefined {
  const key = ctx.url.searchParams.get("done") ?? "";
  return Object.hasOwn(DONE, key) ? { ok: DONE[key] } : undefined;
}
