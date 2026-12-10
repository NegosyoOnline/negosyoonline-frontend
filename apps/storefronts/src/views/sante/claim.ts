/* The distributor claim page, /dashboard/claim/ (ClickUp z8uq9mn1rc, ruling SANTE-DISTRIBUTOR-ONBOARD).

   It reuses the sign-in page's look, the OTP boxes and the three sign-in scripts. Steps: the TWC username and mobile,
   the six-digit code sent by text, then one short screen to confirm the name and give an email. Every refusal is the
   backend's own neutral message: this page never says which field was wrong. No inline script, no consent box. */
import { html, type Markup } from "../../lib/html.ts";
import { CLAIM_PATH, SIGN_IN_PATH, SIGN_IN_SCRIPTS, memberDocument, type Chrome } from "./member.ts";

export type ClaimModel = {
  step: "details" | "code" | "email" | "email_code" | "username" | "finish";
  message: string;
  error_code: string;
  error_message: string;
  field_errors: { username?: string; mobile?: string; code?: string; full_name?: string; email?: string; final_username?: string };
  /* What the visitor typed, so a refused post keeps the boxes filled. The mobile is the raw text, not a number we vouch for. */
  username: string;
  mobile: string;
  /* The finish step: the one-time ticket from the verify answer, the name on the invited row and an email to prefill. */
  ticket: string;
  full_name: string;
  email: string;
  /* The final Santé username (USERNAME-FINAL-AT-ONBOARDING): prefilled from the verify answer, kept or replaced, sent with finish. */
  final_username: string;
  /* False for an affiliate invite (the backend's verify answer, `username_step`): affiliates have no Santé account, so there is no username step and finish is sent no username. Carried in the hidden `ustep` field when "0". */
  username_step: boolean;
  resend_in: number;
  /* An overseas (not +63) mobile: the claim also proves an email by its own code (AFFILIATES-BATCH-1-ANSWERS). `proof` rides in the hidden fields of every later step
     ("1" while the email still has to be proved, "verified" once it is); the backend enforces it at finish whatever this field says. */
  proof: "" | "1" | "verified";
};

export function claimModel(over: Partial<ClaimModel> = {}): ClaimModel {
  return { step: "details", message: "", error_code: "", error_message: "", field_errors: {}, username: "", mobile: "", ticket: "", full_name: "", email: "", final_username: "", username_step: true, resend_in: 0, proof: "", ...over };
}

const ICON = html`<div class="sc-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/></svg></div>`;

/* Only an affiliate claim carries the flag ("0"); its absence means the username step applies. */
const ustepField = (m: ClaimModel): Markup => (m.username_step ? html`` : html`<input type="hidden" name="ustep" value="0">`);

const carry = (m: ClaimModel): Markup => html`<input type="hidden" name="ticket" value="${m.ticket}"><input type="hidden" name="full_name" value="${m.full_name}"><input type="hidden" name="email" value="${m.email}"><input type="hidden" name="final_username" value="${m.final_username}"><input type="hidden" name="proof" value="${m.proof}">${ustepField(m)}`;

const field = (id: string, label: string, error: string | undefined, input: Markup): Markup =>
  html`<div class="fld"><label for="${id}">${label}</label>${input}${error ? html`<p class="err" id="${id}-msg" role="alert">${error}</p>` : ""}</div>`;
const invalid = (id: string, error: string | undefined): Markup => (error ? html` aria-invalid="true" aria-describedby="${id}-msg"` : html``);
const notice = (m: ClaimModel, hasFieldErrors: boolean): Markup => (m.error_message && !hasFieldErrors ? html`<div class="note bad" role="alert">${m.error_message}</div>` : html``);

function detailsStep(m: ClaimModel): Markup {
  const f = m.field_errors;
  return html`<h1>Activate your account</h1>
${notice(m, !!(f.username || f.mobile))}
<p class="sc-lead"><strong>For existing TWC distributors and affiliates.</strong> Enter your TWC username and the mobile number on your TWC account. We&rsquo;ll text you a one-time code.</p>
<form method="post" action="${CLAIM_PATH}" data-pp-busy-msg="Sending your code&hellip;">
<input type="hidden" name="action" value="request">
${field("username", "TWC username", f.username, html`<div class="sc-phone${f.username ? " bad" : ""}"><input id="username" class="sc-phone-input" type="text" name="username" value="${m.username}" autocomplete="username" autocapitalize="none" spellcheck="false" required${invalid("username", f.username)}></div>`)}
${field("mobile", "Mobile number", f.mobile, html`<div class="sc-phone${f.mobile ? " bad" : ""}"><input id="mobile" class="sc-phone-input" type="tel" name="mobile" value="${m.mobile}" inputmode="tel" autocomplete="tel" required${invalid("mobile", f.mobile)}></div>`)}
<p class="sc-lead" style="font-size:13px">Philippine number: 09XX XXX XXXX. Overseas: start with + and your country code, for example +1 or +971.</p>
<button class="btn" type="submit" data-pp-busy-label="Sending OTP&hellip;">Send Verification Code</button>
</form>
<p class="sc-center sc-claim"><a class="link-btn" href="${SIGN_IN_PATH}">&larr; Back to member login</a></p>`;
}

function codeStep(m: ClaimModel): Markup {
  const f = m.field_errors;
  const expired = m.error_code === "code_expired" || m.error_code === "code_burned";
  return html`<h1>Enter your OTP</h1>
${expired ? html`<div class="note bad" role="alert">This code is no longer valid. Ask for a new code.</div>` : notice(m, !!f.code)}
${m.message && !m.error_message ? html`<p class="sc-lead" style="text-align:center">${m.message}</p>` : ""}
${expired ? "" : html`<form method="post" action="${CLAIM_PATH}" class="sc-otp" data-pp-otp data-pp-busy-msg="Verifying your code&hellip;" novalidate>
<input type="hidden" name="action" value="verify">
<input type="hidden" name="code" value="">
<div class="otp-boxes">${[1, 2, 3, 4, 5, 6].map((i) => html`<input class="otp-box${f.code ? " is-invalid" : ""}" id="cl-code-${i}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="${i === 1 ? "one-time-code" : "off"}" aria-label="Digit ${i} of 6">`)}</div>
${f.code ? html`<p class="pp-mb-error" role="alert">${f.code}</p>` : ""}
<button class="btn" type="submit" data-pp-busy-label="Verifying&hellip;">Verify</button>
</form>`}
<div class="sc-alts"><p class="sc-alts-h">Didn&rsquo;t receive the OTP?</p><div class="sc-alts-row">
<form method="post" action="${CLAIM_PATH}">
<button class="btn ghost sc-alt" type="submit" name="action" value="resend"${m.resend_in ? html` disabled data-pp-count="${m.resend_in}"` : ""}><span>Send a new code<b data-pp-count-label>${m.resend_in ? ` (${m.resend_in}s)` : ""}</b></span></button>
</form>
</div></div>
<form method="post" action="${CLAIM_PATH}" class="sc-center sc-back"><button class="link-btn" type="submit" name="action" value="restart">&larr; Use a different email or number</button></form>`;
}

/* An overseas mobile: the email is proved by its own code before anything else (send, enter the code, verified), the same code boxes and resend countdown as the mobile code. */
function emailStep(m: ClaimModel): Markup {
  const f = m.field_errors;
  return html`<h1>Verify your email</h1>
${notice(m, !!f.email)}
<p class="sc-lead">Your mobile number is outside the Philippines, so we need a verified email. From now on your sign-in codes will be sent to this email.</p>
<form method="post" action="${CLAIM_PATH}" data-pp-busy-msg="Sending your code&hellip;">
<input type="hidden" name="action" value="email_send">
<input type="hidden" name="ticket" value="${m.ticket}">
<input type="hidden" name="full_name" value="${m.full_name}">
<input type="hidden" name="final_username" value="${m.final_username}">
<input type="hidden" name="proof" value="1">
${ustepField(m)}
${field("email", "Email", f.email, html`<div class="sc-phone${f.email ? " bad" : ""}"><input id="email" class="sc-phone-input" type="email" name="email" value="${m.email}" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="you@example.com" required${invalid("email", f.email)}></div>`)}
<button class="btn" type="submit" data-pp-busy-label="Sending code&hellip;">Send Verification Code</button>
</form>`;
}

function emailCodeStep(m: ClaimModel): Markup {
  const f = m.field_errors;
  const expired = m.error_code === "code_expired" || m.error_code === "code_burned";
  return html`<h1>Enter the code from your email</h1>
${expired ? html`<div class="note bad" role="alert">This code is no longer valid. Ask for a new code.</div>` : notice(m, !!f.code)}
${m.message && !m.error_message ? html`<p class="sc-lead" style="text-align:center">${m.message}</p>` : ""}
${expired ? "" : html`<form method="post" action="${CLAIM_PATH}" class="sc-otp" data-pp-otp data-pp-busy-msg="Verifying your code&hellip;" novalidate>
<input type="hidden" name="action" value="email_verify">
<input type="hidden" name="code" value="">
${carry(m)}
<div class="otp-boxes">${[1, 2, 3, 4, 5, 6].map((i) => html`<input class="otp-box${f.code ? " is-invalid" : ""}" id="cl-code-${i}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="${i === 1 ? "one-time-code" : "off"}" aria-label="Digit ${i} of 6">`)}</div>
${f.code ? html`<p class="pp-mb-error" role="alert">${f.code}</p>` : ""}
<button class="btn" type="submit" data-pp-busy-label="Verifying&hellip;">Verify</button>
</form>`}
<div class="sc-alts"><p class="sc-alts-h">Didn&rsquo;t receive the code?</p><div class="sc-alts-row">
<form method="post" action="${CLAIM_PATH}">
${carry(m)}
<button class="btn ghost sc-alt" type="submit" name="action" value="email_send"${m.resend_in ? html` disabled data-pp-count="${m.resend_in}"` : ""}><span>Send a new code<b data-pp-count-label>${m.resend_in ? ` (${m.resend_in}s)` : ""}</b></span></button>
</form>
</div></div>
<form method="post" action="${CLAIM_PATH}" class="sc-center sc-back">${carry(m)}<button class="link-btn" type="submit" name="action" value="email_change">&larr; Use a different email</button></form>`;
}

/* After the code, for a distributor only (an affiliate has no Santé account, so no such step): the distributor enters their Santé username, the name in their referral link; only the store owner can change it afterwards. */
function usernameStep(m: ClaimModel): Markup {
  const f = m.field_errors;
  return html`<h1>Your Sant&eacute; User</h1>
${notice(m, !!f.final_username)}
<p class="sc-lead">This is your Sant&eacute; username. Enter your Sant&eacute; username here.</p>
<form method="post" action="${CLAIM_PATH}" data-pp-busy-msg="Saving&hellip;">
<input type="hidden" name="action" value="username">
<input type="hidden" name="ticket" value="${m.ticket}">
<input type="hidden" name="full_name" value="${m.full_name}">
<input type="hidden" name="email" value="${m.email}">
<input type="hidden" name="proof" value="${m.proof}">
${field("final_username", "Santé username", f.final_username, html`<div class="sc-phone${f.final_username ? " bad" : ""}"><input id="final_username" class="sc-phone-input" type="text" name="final_username" value="${m.final_username}" maxlength="80" autocomplete="off" autocapitalize="none" spellcheck="false" required${invalid("final_username", f.final_username)}></div>`)}
<button class="btn" type="submit" data-pp-busy-label="Saving&hellip;">Continue</button>
</form>`;
}

function finishStep(m: ClaimModel): Markup {
  const f = m.field_errors;
  return html`<h1>Almost done</h1>
${notice(m, !!(f.full_name || f.email))}
<p class="sc-lead">${m.proof === "verified" ? "Confirm your name. Your verified email is where we send your sign-in codes." : "Confirm your name and give us your email. We\u2019ll send your sign-in codes there."}</p>
<form method="post" action="${CLAIM_PATH}" data-pp-busy-msg="Activating your account&hellip;">
<input type="hidden" name="action" value="finish">
<input type="hidden" name="ticket" value="${m.ticket}">
<input type="hidden" name="final_username" value="${m.final_username}">
<input type="hidden" name="proof" value="${m.proof}">
${ustepField(m)}
${field("full_name", "Full name", f.full_name, html`<div class="sc-phone${f.full_name ? " bad" : ""}"><input id="full_name" class="sc-phone-input" type="text" name="full_name" value="${m.full_name}" autocomplete="name" required${invalid("full_name", f.full_name)}></div>`)}
${field("email", "Email", f.email, html`<div class="sc-phone${f.email ? " bad" : ""}"><input id="email" class="sc-phone-input" type="email" name="email" value="${m.email}" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="you@example.com" required${m.proof === "verified" ? html` disabled aria-disabled="true"` : html``}${invalid("email", f.email)}></div>`)}${m.proof === "verified" ? html`<input type="hidden" name="email" value="${m.email}">` : html``}
<button class="btn" type="submit" data-pp-busy-label="Activating&hellip;">Activate my account</button>
</form>`;
}

export function claimBody(m: ClaimModel): Markup {
  return html`<div class="sc-card">
${ICON}
${m.step === "code" ? codeStep(m) : m.step === "email" ? emailStep(m) : m.step === "email_code" ? emailCodeStep(m) : m.step === "username" ? usernameStep(m) : m.step === "finish" ? finishStep(m) : detailsStep(m)}
</div>`;
}

export function claimDocument(v: Chrome, m: ClaimModel): Markup {
  return memberDocument(v, { title: "Activate your account", member: null, current: "", content: claimBody(m), scripts: [...SIGN_IN_SCRIPTS] });
}

export { CLAIM_PATH };
