/* Sign-in by code, sign-out and the account claim. The answers to a sign-in or a claim never say whether a contact is known:
   the API gives the same answer either way. */
import { claimCodePage, claimPage, claimReceivedPage, signInCodePage, signInPage, type ClaimValues } from "../../views/fraternity/auth.ts";
import { newToken } from "../cookies.ts";
import { contactOf } from "../member.ts";
import { call } from "./api.ts";
import { acted } from "./flow.ts";
import { auth, clearBinding, clearSession, field, redirect, setBinding, setSession, whole, type Ctx } from "./http.ts";

type CodeSent = { step: string; message: string; resend_after_seconds: number };
type ClaimSent = { step: string; channel: string; masked: string; resend_after_seconds: number };

const base = (ctx: Ctx) => ({ host: ctx.host, visitor_ip: ctx.visitor_ip });
const seconds = (value: unknown) => (typeof value === "number" && value > 0 ? Math.min(Math.round(value), 3600) : 0);

export async function signInGet(ctx: Ctx): Promise<Response> {
  if (ctx.token) {
    const me = await call("me/", auth(ctx), ["me"]);
    if (me.state === "ok") return redirect("/dashboard");
    /* A session the API says is over is dropped here too, so it is not asked about again. */
    if (me.state === "refused" && me.status === 401) {
      const response = signInPage(ctx.site.display_name);
      clearSession(response, ctx.request);
      return response;
    }
  }
  return signInPage(ctx.site.display_name);
}

export async function signInPost(ctx: Ctx, form: FormData): Promise<Response> {
  const name = ctx.site.display_name;
  const keep = field(form, "keep") === "1";
  const action = field(form, "action");

  if (action === "request") {
    const typed = field(form, "contact").slice(0, 254);
    const contact = contactOf(typed);
    if (!contact) return signInPage(name, { contact: typed, keep, notice: { error: "Enter your email or mobile number." } }, 400);
    const binding = ctx.binding || newToken();
    const sent = acted(ctx, await call<CodeSent>("signin/request/", { ...base(ctx), binding, contact }, ["message"]));
    if (!sent.ok) return signInPage(name, { contact: typed, keep, notice: sent.notice }, sent.status);
    const response = signInCodePage(name, { message: sent.data.message, keep, wait: seconds(sent.data.resend_after_seconds) });
    setBinding(response, ctx.request, binding);
    return response;
  }

  if (!ctx.binding) return redirect("/login");
  const message = field(form, "message").slice(0, 300);
  const wait = seconds(Number(field(form, "wait")));

  if (action === "resend") {
    const sent = acted(ctx, await call<CodeSent>("signin/resend/", { ...base(ctx), binding: ctx.binding }, ["message"]));
    if (!sent.ok) return signInCodePage(name, { message, keep, wait, notice: sent.notice }, sent.status);
    const response = signInCodePage(name, { message: sent.data.message, keep, wait: seconds(sent.data.resend_after_seconds), notice: { ok: "We asked for a new code." } });
    setBinding(response, ctx.request, ctx.binding);
    return response;
  }

  if (action === "verify") {
    const verified = acted(ctx, await call<{ token: string }>("signin/verify/", { ...base(ctx), binding: ctx.binding, code: field(form, "code").slice(0, 12) }, ["token", "me"]));
    if (!verified.ok) {
      return verified.code === "account_suspended"
        ? signInPage(name, { notice: verified.notice }, verified.status)
        : signInCodePage(name, { message, keep, wait: 0, notice: verified.notice }, verified.status);
    }
    const response = redirect("/dashboard");
    setSession(response, ctx.request, verified.data.token, keep);
    clearBinding(response, ctx.request);
    return response;
  }
  return redirect("/login");
}

export async function signOutPost(ctx: Ctx): Promise<Response> {
  /* The cookie is cleared whatever the API says; an answer that is not ok is logged and the end of the session is asked once more. */
  for (let attempt = 1; ctx.token && attempt <= 2; attempt++) {
    const result = await call("signout/", auth(ctx));
    if (result.state === "ok") break;
    const answer = result.state === "refused" ? `${result.status}` : result.state;
    console.error(`fraternity: sign-out was not confirmed by the API (attempt ${attempt} of 2: ${answer})`);
  }
  const response = redirect("/login");
  clearSession(response, ctx.request);
  return response;
}

export async function claimGet(ctx: Ctx): Promise<Response> {
  return claimPage(ctx.site.display_name);
}

export async function claimPost(ctx: Ctx, form: FormData): Promise<Response> {
  const name = ctx.site.display_name;
  const action = field(form, "action");

  if (action === "start") {
    const values: ClaimValues = {
      first_name: field(form, "first_name"), last_name: field(form, "last_name"), batch: field(form, "batch"),
      email: field(form, "email"), mobile: field(form, "mobile"), note: field(form, "note"), prove: field(form, "prove") === "mobile" ? "mobile" : "email",
    };
    const binding = ctx.binding || newToken();
    const sent = acted(ctx, await call<ClaimSent>("claim/start/", {
      ...base(ctx), binding, first_name: values.first_name, last_name: values.last_name, batch: whole(values.batch) ?? 0,
      email: values.email, mobile: contactOf(values.mobile ?? ""), note: values.note, prove: values.prove,
    }, ["channel", "masked"]));
    if (!sent.ok) return claimPage(name, { values, notice: sent.notice }, sent.status);
    const response = claimCodePage(name, { channel: sent.data.channel, masked: sent.data.masked, wait: seconds(sent.data.resend_after_seconds) });
    setBinding(response, ctx.request, binding);
    return response;
  }

  if (!ctx.binding) return redirect("/claim");
  const shown = { channel: field(form, "channel").slice(0, 10), masked: field(form, "masked").slice(0, 120), wait: seconds(Number(field(form, "wait"))) };

  if (action === "resend") {
    const sent = acted(ctx, await call<ClaimSent>("claim/resend/", { ...base(ctx), binding: ctx.binding }, ["step"]));
    if (!sent.ok) return claimCodePage(name, { ...shown, notice: sent.notice }, sent.status);
    const response = claimCodePage(name, { ...shown, wait: seconds(sent.data.resend_after_seconds), notice: { ok: "We asked for a new code." } });
    setBinding(response, ctx.request, ctx.binding);
    return response;
  }

  if (action === "verify") {
    const finished = acted(ctx, await call("claim/finish/", { ...base(ctx), binding: ctx.binding, code: field(form, "code").slice(0, 12) }, ["received"]));
    if (!finished.ok) return claimCodePage(name, { ...shown, wait: 0, notice: finished.notice }, finished.status);
    const response = claimReceivedPage(name);
    clearBinding(response, ctx.request);
    return response;
  }
  return redirect("/claim");
}
