/* Sign-in with email and password, a forgotten password, sign-out and creating an account (the claim). No answer says whether
   an email is known: the API gives the same one either way. A password goes to the API only, never back into a page. */
import { claimCodePage, claimPage, claimReceivedPage, forgotPage, resetPage, signInPage, type ClaimValues } from "../../views/fraternity/auth.ts";
import type { Notice } from "../../views/fraternity/layout.ts";
import { newToken } from "../cookies.ts";
import { contactOf } from "../member.ts";
import { call } from "./api.ts";
import { acted, doneNotice } from "./flow.ts";
import { auth, clearBinding, clearSession, field, LONG_PASSWORD, newPasswordFaults, redirect, secretField, setBinding, setSession, tooLongPassword, whole, type Ctx } from "./http.ts";

type CodeSent = { step: string; message: string; resend_after_seconds: number };
type ClaimSent = { step: string; masked: string; resend_after_seconds: number };

const base = (ctx: Ctx) => ({ host: ctx.host, visitor_ip: ctx.visitor_ip });
const seconds = (value: unknown) => (typeof value === "number" && value > 0 ? Math.min(Math.round(value), 3600) : 0);

const NO_MATCH = "That email and password do not match.";
const BAD_PASSWORD = "Please check the password.";

export async function signInGet(ctx: Ctx): Promise<Response> {
  const notice = doneNotice(ctx);
  if (ctx.token) {
    const me = await call("me/", auth(ctx), ["me"]);
    if (me.state === "ok") return redirect("/dashboard");
    /* A session the API says is over is dropped here too, so it is not asked about again. */
    if (me.state === "refused" && me.status === 401) {
      const response = signInPage(ctx.site.display_name, { notice });
      clearSession(response, ctx.request);
      return response;
    }
  }
  return signInPage(ctx.site.display_name, { notice });
}

export async function signInPost(ctx: Ctx, form: FormData): Promise<Response> {
  const name = ctx.site.display_name;
  const keep = field(form, "keep") === "1";
  const email = field(form, "email").slice(0, 254);
  const password = secretField(form, "password");
  const again = (notice: Notice, status: number) => signInPage(name, { email, keep, notice }, status);

  if (!email) return again({ error: "Enter your email.", fields: { email: "Enter your email." } }, 400);
  if (!password) return again({ error: "Enter your password.", fields: { password: "Enter your password." } }, 400);
  /* No account has a longer one; it is refused here, with the same words as any other wrong password. */
  if (tooLongPassword(password)) return again({ error: NO_MATCH, fields: { password: LONG_PASSWORD } }, 400);

  const signed = acted(ctx, await call<{ token: string }>("signin/", { ...base(ctx), email, password }, ["token", "me"]));
  if (!signed.ok) return again(signed.notice, signed.status);
  const response = redirect("/dashboard");
  setSession(response, ctx.request, signed.data.token, keep);
  if (ctx.binding) clearBinding(response, ctx.request);
  return response;
}

export async function forgotGet(ctx: Ctx): Promise<Response> {
  return forgotPage(ctx.site.display_name);
}

export async function forgotPost(ctx: Ctx, form: FormData): Promise<Response> {
  const name = ctx.site.display_name;
  const action = field(form, "action");

  if (action === "start") {
    const email = field(form, "email").slice(0, 254);
    if (!email) return forgotPage(name, { notice: { error: "Enter your email.", fields: { email: "Enter your email." } } }, 400);
    const binding = ctx.binding || newToken();
    const sent = acted(ctx, await call<CodeSent>("password/forgot/", { ...base(ctx), binding, email }, ["message"]));
    if (!sent.ok) return forgotPage(name, { email, notice: sent.notice }, sent.status);
    const response = resetPage(name, { message: sent.data.message, wait: seconds(sent.data.resend_after_seconds) });
    setBinding(response, ctx.request, binding);
    return response;
  }

  if (!ctx.binding) return redirect("/forgot-password");
  const message = field(form, "message").slice(0, 300);

  if (action === "resend") {
    const wait = seconds(Number(field(form, "wait")));
    const sent = acted(ctx, await call<CodeSent>("password/resend/", { ...base(ctx), binding: ctx.binding }, ["message"]));
    if (!sent.ok) return resetPage(name, { message, wait, notice: sent.notice }, sent.status);
    const response = resetPage(name, { message: sent.data.message, wait: seconds(sent.data.resend_after_seconds), notice: { ok: "We asked for a new code." } });
    setBinding(response, ctx.request, ctx.binding);
    return response;
  }

  if (action === "verify") {
    const faults = newPasswordFaults(form, "password");
    if (faults) return resetPage(name, { message, wait: 0, notice: { error: BAD_PASSWORD, fields: faults } }, 400);
    const reset = acted(ctx, await call("password/reset/", { ...base(ctx), binding: ctx.binding, code: field(form, "code").slice(0, 12), password: secretField(form, "password") }, ["reset"]));
    if (!reset.ok) return resetPage(name, { message, wait: 0, notice: reset.notice }, reset.status);
    /* Every session ended with the change, this browser's too. */
    const response = redirect("/login?done=password-reset");
    clearBinding(response, ctx.request);
    if (ctx.token) clearSession(response, ctx.request);
    return response;
  }
  return redirect("/forgot-password");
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
      email: field(form, "email"), mobile: field(form, "mobile"), note: field(form, "note"),
    };
    const faults = newPasswordFaults(form, "password");
    if (faults) return claimPage(name, { values, notice: { error: BAD_PASSWORD, fields: faults } }, 400);
    const binding = ctx.binding || newToken();
    const sent = acted(ctx, await call<ClaimSent>("claim/start/", {
      ...base(ctx), binding, first_name: values.first_name, last_name: values.last_name, batch: whole(values.batch) ?? 0,
      email: values.email, mobile: contactOf(values.mobile ?? ""), note: values.note, password: secretField(form, "password"),
    }, ["masked"]));
    if (!sent.ok) return claimPage(name, { values, notice: sent.notice }, sent.status);
    const response = claimCodePage(name, { masked: sent.data.masked, wait: seconds(sent.data.resend_after_seconds) });
    setBinding(response, ctx.request, binding);
    return response;
  }

  if (!ctx.binding) return redirect("/claim");
  const shown = { masked: field(form, "masked").slice(0, 120), wait: seconds(Number(field(form, "wait"))) };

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
