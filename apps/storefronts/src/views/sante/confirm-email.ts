/* The required "Confirm your email" page, /dashboard/confirm-email/ (ClickUp z8uq9mt8kh). A member whose email is not verified is held here from every
   dashboard page until the code is confirmed. It is the old Home card made into a full step: the same wording, six code boxes (js/pack-otp.js), resend
   countdown (js/pack-code-timer.js) and attempts left, in the sign-in code page's card, under the signed-in header (as the username step).
   "Wrong email? Change it" (only when Django says can_change) swaps the address view for one email box; the new address is saved by Django only when its code verifies. */
import { html, type Markup } from "../../lib/html.ts";
import type { EmailCheck } from "../../lib/pack-api.ts";
import { memberDocument, type Chrome } from "./member.ts";

export const CONFIRM_EMAIL_PATH = "/dashboard/confirm-email/";
export const EMAIL_SEND_PATH = "/dashboard/email/send/";
export const EMAIL_VERIFY_PATH = "/dashboard/email/verify/";

export type ConfirmEmailModel = {
  check: EmailCheck;
  /** The change form is open (?change=1, or a refused change). */
  change: boolean;
  /** Where the member was heading: a /dashboard/ path (validated), "" for the Home. */
  next: string;
  error_message: string;
  field_errors: { code?: string; new_email?: string };
  /** The address typed in the change box, kept after a refusal. */
  typed: string;
};

const nextField = (next: string): Markup => (next ? html`<input type="hidden" name="next" value="${next}">` : html``);
const viewHref = (next: string, change: boolean): string => `${CONFIRM_EMAIL_PATH}${change || next ? "?" : ""}${[change ? "change=1" : "", next ? `next=${encodeURIComponent(next)}` : ""].filter(Boolean).join("&")}`;

const ICON = html`<div class="sc-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></div>`;

export function confirmEmailBody(m: ConfirmEmailModel): Markup {
  const c = m.check;
  const fe = m.field_errors;
  const sentTo = c.pending_email || c.email; // a change code went to the new address
  const spent = c.attempts_left < 1;
  const note = m.error_message && !fe.code && !fe.new_email ? html`<div class="note bad" role="alert">${m.error_message}</div>` : html``;
  const wait = c.code_sent && c.resend_in > 0;
  const sendButton = (label: string) => html`<button class="btn ghost sc-alt" type="submit" data-pp-busy-label="Sending OTP&hellip;"${wait ? html` disabled data-pp-count="${c.resend_in}"` : ""}><span>${label}<b data-pp-count-label>${wait ? ` (${c.resend_in}s)` : ""}</b></span></button>`;
  if (m.change) {
    return html`<div style="display:flex;justify-content:center"><div class="sc-card" id="email-confirm">
${ICON}
<h1>Change your email</h1>
${note}
<p class="sc-lead">Type the email you want to use. We'll send a 6-digit code to it.</p>
<form method="post" action="${EMAIL_SEND_PATH}" data-pp-busy-msg="Sending your code&hellip;" novalidate>
${nextField(m.next)}
<div class="fld"><label for="new-email">New email</label>
<input id="new-email" class="inp${fe.new_email ? " bad" : ""}" type="email" name="new_email" value="${m.typed}" maxlength="254" autocomplete="email" autocapitalize="none" spellcheck="false" required${fe.new_email ? html` aria-invalid="true" aria-describedby="new-email-msg"` : ""}>
${fe.new_email ? html`<p class="err" id="new-email-msg" role="alert">${fe.new_email}</p>` : ""}</div>
<button class="btn" type="submit" data-pp-busy-label="Sending&hellip;">Send code</button>
</form>
<p class="sc-center sc-back"><a class="link-btn" href="${viewHref(m.next, false)}">Cancel</a></p>
</div></div>`;
  }
  return html`<div style="display:flex;justify-content:center"><div class="sc-card" id="email-confirm">
${ICON}
<h1>Confirm your email</h1>
${note}
${c.code_sent ? html`
<p class="sc-lead">Your code was sent to <b>${sentTo}</b>.</p>
<form method="post" action="${EMAIL_VERIFY_PATH}" class="sc-otp" data-pp-otp data-pp-busy-msg="Verifying your code&hellip;" novalidate>
${nextField(m.next)}
<input type="hidden" name="code" value="">
<div class="otp-boxes">${[1, 2, 3, 4, 5, 6].map((i) => html`<input class="otp-box${fe.code ? " is-invalid" : ""}" id="em-code-${i}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="${i === 1 ? "one-time-code" : "off"}" aria-label="Digit ${i} of 6"${spent ? html` disabled` : ""}>`)}</div>
${fe.code ? html`<p class="err" role="alert">${fe.code}</p>` : ""}
<p class="hint" style="text-align:center">${spent ? "Too many attempts. Send a new code." : c.attempts_left === 1 ? "You have 1 attempt left." : `You have ${c.attempts_left} attempts left.`}</p>
<button class="btn" type="submit" data-pp-busy-label="Verifying&hellip;"${spent ? html` disabled` : ""}>Confirm</button>
</form>
<form method="post" action="${EMAIL_SEND_PATH}" style="margin-top:12px" data-pp-busy-msg="Sending OTP&hellip;">
${nextField(m.next)}
${sendButton("Send a new code")}
</form>` : html`
<p class="sc-lead">We'll send a 6-digit code to <b>${c.email}</b>.</p>
<form method="post" action="${EMAIL_SEND_PATH}" data-pp-busy-msg="Sending your code&hellip;">
${nextField(m.next)}
<button class="btn" type="submit" data-pp-busy-label="Sending&hellip;">Send code</button>
</form>`}
${c.can_change ? html`<p class="sc-center sc-back">Wrong email? <a class="link-btn" href="${viewHref(m.next, true)}">Change it</a></p>` : ""}
</div></div>`;
}

export function confirmEmailDocument(v: Chrome, m: ConfirmEmailModel, member: string): Markup {
  return memberDocument(v, { title: "Confirm your email", member, current: "", content: confirmEmailBody(m), scripts: ["js/pack-otp.js", "js/pack-busy.js", "js/pack-code-timer.js"] });
}
