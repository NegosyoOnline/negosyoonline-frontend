/* Sign-in with email and password (the mockup's layout), a forgotten password, and creating an account. */
import { html, type Markup } from "../../lib/html.ts";
import { svg } from "./icons.ts";
import { BATCHES, brand, dropdown, fieldError, hidden, icon, input, notices, page, passwordInput, textarea, type Notice, LIMITS, PASSWORD_HINT } from "./layout.ts";

function frame(name: string, title: string, box: Markup, status = 200): Response {
  return page(`${title} · ${name}`, html`<div class="login-layout"><section class="login-left">${brand(name, "/")}<div class="copy"><div class="label">Members only · Across generations</div><p class="headline">Welcome<br>back to the <span>brotherhood.</span></p><p>Reconnect with the people who shaped your journey. Stay part of our fraternity, no matter where you are.</p><div class="rule"></div></div><div class="bottom">GOD FIRST &nbsp; · &nbsp; A lifelong bond</div></section><main class="login-main"><a class="back" href="/">${svg("left", 16)}Back to home</a><div class="login-box">${box}<div class="bottomline">Private portal for verified members only.</div></div></main></div>`, status);
}

const help = html`<div class="helpbox">${icon("members")}<div><b>First time here?</b><p>Already a fraternity member? Create your account and get verified by an administrator.</p><a class="textlink small" href="/claim">Create an account</a></div></div>`;

export function signInPage(name: string, o: { email?: string; keep?: boolean; notice?: Notice } = {}, status = 200): Response {
  return frame(name, "Member login", html`<h1>Member login</h1><p class="subtle">Sign in with your email and password.</p>${notices(o.notice)}
<form method="post" action="/login">
${input({ id: "email", name: "email", label: "Email address", type: "email", value: o.email, required: true, max: LIMITS.email, autocomplete: "username", placeholder: "Enter your email", notice: o.notice })}
${passwordInput({ id: "password", name: "password", label: "Password", autocomplete: "current-password", placeholder: "Enter your password", notice: o.notice })}
<div class="row remember"><label class="check"><input type="checkbox" name="keep" value="1"${o.keep ? html` checked` : ""}> Keep me signed in</label><a class="textlink" href="/forgot-password">Forgot password?</a></div>
<button class="button full" type="submit">Sign in</button></form>${help}`, status);
}

/** The six-box code step. The single input works without script; the page's script draws it as six boxes. */
function codeForm(action: string, extra: Markup, submit: string, notice: Notice | undefined, more: Markup = html``): Markup {
  return html`<form method="post" action="${action}">${hidden("action", "verify")}${extra}
<div class="field"><label for="code">6-digit code</label><input id="code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" required data-code>${fieldError(notice, "code")}</div>
${more}<button class="button full" type="submit">${submit}</button></form>`;
}

const resend = (action: string, seconds: number, extra: Markup) => html`<form method="post" action="${action}" class="resend">${hidden("action", "resend")}${extra}${hidden("wait", seconds)}<button class="button secondary full" type="submit" data-countdown="${seconds}">Send the code again</button></form>`;

/** A new password and the same again. */
const newPassword = (label: string, notice: Notice | undefined) => html`${passwordInput({ id: "password", name: "password", label, autocomplete: "new-password", hint: PASSWORD_HINT, notice })}
${passwordInput({ id: "password_again", name: "password_again", label: "Type it again", autocomplete: "new-password", notice })}`;

export function forgotPage(name: string, o: { email?: string; notice?: Notice } = {}, status = 200): Response {
  return frame(name, "Forgot password", html`<h1>Forgot password</h1><p class="subtle">Enter your email address and we will send you a 6-digit code to set a new password.</p>${notices(o.notice)}
<form method="post" action="/forgot-password">${hidden("action", "start")}
${input({ id: "email", name: "email", label: "Email address", type: "email", value: o.email, required: true, max: LIMITS.email, autocomplete: "username", placeholder: "Enter your email", notice: o.notice })}
<button class="button full" type="submit">Send my code</button></form><p class="after"><a class="textlink small" href="/login">Back to member login</a></p>`, status);
}

/** `message` is the API's answer, the same for a known and an unknown email. */
export function resetPage(name: string, o: { message: string; wait: number; notice?: Notice }, status = 200): Response {
  const extra = html`${hidden("message", o.message)}${hidden("wait", o.wait)}`;
  return frame(name, "Set a new password", html`<h1>Set a new password</h1><p class="subtle">${o.message}</p>${notices(o.notice)}${codeForm("/forgot-password", extra, "Change my password", o.notice, newPassword("New password", o.notice))}
${resend("/forgot-password", o.wait, hidden("message", o.message))}<p class="after"><a class="textlink small" href="/forgot-password">Use another email address</a></p>`, status);
}

export type ClaimValues = { first_name?: string; last_name?: string; batch?: string; email?: string; mobile?: string; note?: string };

const WHY = "Your email must be confirmed so a forgotten password can be recovered.";

export function claimPage(name: string, o: { values?: ClaimValues; notice?: Notice } = {}, status = 200): Response {
  const v = o.values ?? {};
  return frame(name, "Create your account", html`<h1>Create your account</h1><p class="subtle">For existing fraternity members. An administrator checks every new account before you can sign in.</p>${notices(o.notice)}
<form method="post" action="/claim">${hidden("action", "start")}
<div class="grid2">${input({ id: "first_name", name: "first_name", label: "First name", value: v.first_name, required: true, max: LIMITS.firstName, autocomplete: "given-name", notice: o.notice })}${input({ id: "last_name", name: "last_name", label: "Last name", value: v.last_name, required: true, max: LIMITS.lastName, autocomplete: "family-name", notice: o.notice })}</div>
<div class="field"><label for="batch">Batch number</label>${dropdown({ id: "batch", name: "batch", label: "Batch number", options: BATCHES, value: v.batch, placeholder: "Select your batch", required: true })}${fieldError(o.notice, "batch")}</div>
${input({ id: "email", name: "email", label: "Email address", type: "email", value: v.email, required: true, max: LIMITS.email, autocomplete: "username", notice: o.notice })}
${input({ id: "mobile", name: "mobile", label: "Mobile number", type: "tel", value: v.mobile, required: true, max: 30, autocomplete: "tel", placeholder: "09XX XXX XXXX", notice: o.notice })}
${textarea({ id: "note", name: "note", label: "Note for the administrator (optional)", value: v.note, rows: 3, max: LIMITS.note, notice: o.notice })}
${newPassword("Password", o.notice)}
<p class="small subtle">We will send a 6-digit code to your email. ${WHY}</p>
<button class="button full" type="submit">Send my code</button></form>
<p class="after">Already verified? <a class="textlink" href="/login">Member login</a></p>
<p class="after small subtle">See the <a class="textlink" href="/privacy-policy">privacy notice</a>.</p>`, status);
}

export function claimCodePage(name: string, o: { masked: string; wait: number; notice?: Notice }, status = 200): Response {
  const extra = html`${hidden("masked", o.masked)}${hidden("wait", o.wait)}`;
  return frame(name, "Enter your code", html`<h1>Enter your code</h1><p class="subtle">We sent a 6-digit code to your email ${o.masked}. ${WHY}</p>${notices(o.notice)}${codeForm("/claim", extra, "Confirm my email", o.notice)}
${resend("/claim", o.wait, hidden("masked", o.masked))}<p class="after"><a class="textlink small" href="/claim">Start again</a></p>`, status);
}

export function claimReceivedPage(name: string): Response {
  return frame(name, "Request received", html`<h1>Request received</h1><p class="subtle">An administrator will check it. Once your membership is verified, sign in with your email and password.</p><p class="after"><a class="button full" href="/">Back to home</a></p>`);
}
