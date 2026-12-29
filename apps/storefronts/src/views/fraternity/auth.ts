/* Sign-in (the mockup's layout, with a one-time code in place of the password) and the account claim. */
import { html, type Markup } from "../../lib/html.ts";
import { BATCHES, brand, dropdown, fieldError, hidden, icon, input, notices, page, textarea, type Notice, LIMITS } from "./layout.ts";

function frame(name: string, title: string, box: Markup, status = 200): Response {
  return page(`${title} · ${name}`, html`<div class="login-layout"><section class="login-left">${brand(name, "/")}<div class="copy"><div class="label">Members only · Across generations</div><p class="headline">Welcome<br>back to the <span>brotherhood.</span></p><p>Reconnect with the people who shaped your journey. Stay part of our fraternity, no matter where you are.</p><div class="rule"></div></div><div class="bottom">GOD FIRST &nbsp; · &nbsp; A lifelong bond</div></section><main class="login-main"><a class="back" href="/">‹ Back to home</a><div class="login-box">${box}<div class="bottomline">Private portal for verified members only.</div></div></main></div>`, status);
}

/* The same words for everyone, so they say nothing about whether a number is known. */
const noText = html`<p class="small subtle">No text message? A mobile number that is not confirmed yet gets no code. You can use your email address instead.</p>`;

const help = html`<div class="helpbox">${icon("◎")}<div><b>First time here?</b><p>Already a fraternity member? Claim your existing account and get verified by an administrator.</p><a class="textlink small" href="/claim">Claim my account</a></div></div>`;

export function signInPage(name: string, o: { contact?: string; keep?: boolean; notice?: Notice } = {}, status = 200): Response {
  return frame(name, "Member login", html`<h1>Member login</h1><p class="subtle">Sign in with your registered email or mobile number.</p>${notices(o.notice)}
<form method="post" action="/login">${hidden("action", "request")}
${input({ id: "contact", name: "contact", label: "Email or mobile number", value: o.contact, required: true, max: LIMITS.email, autocomplete: "username", placeholder: "Enter your email or mobile", notice: o.notice })}
${noText}
<div class="row remember"><label class="check"><input type="checkbox" name="keep" value="1"${o.keep ? html` checked` : ""}> Keep me signed in</label></div>
<button class="button full" type="submit">Sign in</button></form>${help}`, status);
}

/** The six-box code step. The single input works without script; the page's script draws it as six boxes. */
function codeForm(action: string, extra: Markup, submit: string, notice: Notice | undefined): Markup {
  return html`<form method="post" action="${action}">${hidden("action", "verify")}${extra}
<div class="field"><label for="code">6-digit code</label><input id="code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" required data-code>${fieldError(notice, "code")}</div>
<button class="button full" type="submit">${submit}</button></form>`;
}

const resend = (action: string, seconds: number, extra: Markup) => html`<form method="post" action="${action}" class="resend">${hidden("action", "resend")}${extra}${hidden("wait", seconds)}<button class="button secondary full" type="submit" data-countdown="${seconds}">Send the code again</button></form>`;

export function signInCodePage(name: string, o: { message: string; keep: boolean; wait: number; notice?: Notice }, status = 200): Response {
  const extra = html`${hidden("keep", o.keep ? "1" : "")}${hidden("message", o.message)}${hidden("wait", o.wait)}`;
  return frame(name, "Enter your code", html`<h1>Enter your code</h1><p class="subtle">${o.message}</p>${noText}${notices(o.notice)}${codeForm("/login", extra, "Sign in", o.notice)}
${resend("/login", o.wait, html`${hidden("keep", o.keep ? "1" : "")}${hidden("message", o.message)}`)}<p class="after"><a class="textlink small" href="/login">Use another email or mobile number</a></p>`, status);
}

export type ClaimValues = { first_name?: string; last_name?: string; batch?: string; email?: string; mobile?: string; note?: string; prove?: string };

export function claimPage(name: string, o: { values?: ClaimValues; notice?: Notice } = {}, status = 200): Response {
  const v = o.values ?? {};
  const prove = v.prove === "mobile" ? "mobile" : "email";
  return frame(name, "Claim your account", html`<h1>Claim your account</h1><p class="subtle">For existing fraternity members. An administrator checks every claim before you can sign in.</p>${notices(o.notice)}
<form method="post" action="/claim">${hidden("action", "start")}
<div class="grid2">${input({ id: "first_name", name: "first_name", label: "First name", value: v.first_name, required: true, max: LIMITS.firstName, autocomplete: "given-name", notice: o.notice })}${input({ id: "last_name", name: "last_name", label: "Last name", value: v.last_name, required: true, max: LIMITS.lastName, autocomplete: "family-name", notice: o.notice })}</div>
<div class="field"><label for="batch">Batch number</label>${dropdown({ id: "batch", name: "batch", label: "Batch number", options: BATCHES, value: v.batch, placeholder: "Select your batch", required: true })}${fieldError(o.notice, "batch")}</div>
${input({ id: "email", name: "email", label: "Email address", type: "email", value: v.email, required: true, max: LIMITS.email, autocomplete: "email", notice: o.notice })}
${input({ id: "mobile", name: "mobile", label: "Mobile number", type: "tel", value: v.mobile, required: true, max: 30, autocomplete: "tel", placeholder: "09XX XXX XXXX", notice: o.notice })}
${textarea({ id: "note", name: "note", label: "Note for the administrator (optional)", value: v.note, rows: 3, max: LIMITS.note, notice: o.notice })}
<fieldset class="field radios"><legend>Send my confirmation code to my</legend><label class="check"><input type="radio" name="prove" value="email"${prove === "email" ? html` checked` : ""}> Email</label><label class="check"><input type="radio" name="prove" value="mobile"${prove === "mobile" ? html` checked` : ""}> Mobile number</label>${fieldError(o.notice, "prove")}</fieldset>
<button class="button full" type="submit">Send my code</button></form>
<p class="after">Already verified? <a class="textlink" href="/login">Member login</a></p>
<p class="after small subtle">See the <a class="textlink" href="/privacy-policy">privacy notice</a>.</p>`, status);
}

export function claimCodePage(name: string, o: { channel: string; masked: string; wait: number; notice?: Notice }, status = 200): Response {
  const extra = html`${hidden("channel", o.channel)}${hidden("masked", o.masked)}${hidden("wait", o.wait)}`;
  return frame(name, "Enter your code", html`<h1>Enter your code</h1><p class="subtle">We sent a 6-digit code to your ${o.channel === "mobile" || o.channel === "sms" ? "mobile number" : "email"} ${o.masked}.</p>${notices(o.notice)}${codeForm("/claim", extra, "Send my claim", o.notice)}
${resend("/claim", o.wait, html`${hidden("channel", o.channel)}${hidden("masked", o.masked)}`)}<p class="after"><a class="textlink small" href="/claim">Start again</a></p>`, status);
}

export function claimReceivedPage(name: string): Response {
  return frame(name, "Claim received", html`<h1>Claim received</h1><p class="subtle">An administrator will check it. You can sign in once your membership is verified.</p><p class="after"><a class="button full" href="/">Back to home</a></p>`);
}
