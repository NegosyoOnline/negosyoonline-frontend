/* Account settings, after the mockup: the profile card, personal information, privacy and account security. */
import { html, type Markup } from "../../lib/html.ts";
import { svg } from "./icons.ts";
import type { Me } from "../../lib/fraternity/types.ts";
import { SWITCHES } from "../../lib/fraternity/switches.ts";
import { avatar, breakable, BATCHES, dropdown, fieldError, heading, hidden, input, notices, page, passwordInput, shell, type Notice, LIMITS, PASSWORD_HINT } from "./layout.ts";

/** Where a contact change stands: asking the current contact's code, typing the new value, or the new value's code.
    `confirm`: the same, unconfirmed mobile number is being confirmed. */
export type ContactStep = { kind: "email" | "mobile"; step: "gate_code" | "new_value" | "new_code"; masked: string; wait: number; value?: string; notice?: Notice; confirm?: boolean };

const WORD = { email: "email address", mobile: "mobile number" } as const;

function contactPanel(c: ContactStep, current: string): Markup {
  const word = WORD[c.kind];
  const extra = html`${hidden("kind", c.kind)}${hidden("masked", c.masked)}${hidden("wait", c.wait)}${hidden("value", c.value ?? "")}${c.confirm ? hidden("confirm", "1") : ""}`;
  const code = (action: string, label: string) => html`<form method="post" action="/account">${hidden("action", action)}${extra}
<div class="field"><label for="code">6-digit code</label><input id="code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" required data-code>${fieldError(c.notice, "code")}</div><button class="button" type="submit">${label}</button></form>`;
  const again = (action: string) => html`<form method="post" action="/account" class="resend">${hidden("action", action)}${extra}<button class="button secondary" type="submit" data-countdown="${c.wait}">Send again</button></form>`;
  return html`<section class="panel contact-step" aria-labelledby="contact-title"><div class="panel-header"><h2 id="contact-title">${c.confirm ? "Confirm" : "Change"} ${word}</h2><a href="/account">Cancel</a></div>${notices(c.notice)}
${c.step === "gate_code" ? html`<p class="small subtle">Security check: enter the code we sent to ${c.masked}.</p>${code("gate-verify", "Continue")}${again("gate-send")}` : ""}
${c.step === "new_value" ? html`<form method="post" action="/account">${hidden("action", "new-send")}${hidden("kind", c.kind)}${c.confirm ? hidden("confirm", "1") : ""}${input({ id: "value", name: "value", label: c.confirm ? "Mobile number to confirm" : `New ${word}`, type: c.kind === "email" ? "email" : "tel", value: c.confirm ? c.value || current : c.value, required: true, max: LIMITS.email, notice: c.notice })}<button class="button" type="submit">Send code</button></form>` : ""}
${c.step === "new_code" ? html`<p class="small subtle">Enter the code we sent to ${c.masked}.</p>${code("new-verify", c.confirm ? "Confirm number" : "Confirm change")}${again("new-send")}` : ""}
</section>`;
}

export type ProfileValues = Partial<Record<"first_name" | "last_name" | "batch" | "city" | "profession" | "business" | "link", string>>;

export function accountPage(name: string, me: Me, o: { notice?: Notice; contact?: ContactStep; values?: ProfileValues; password?: Notice } = {}, status = 200): Response {
  const v = o.values ?? {};
  const changeable = (kind: "email" | "mobile") => kind === "email" || SWITCHES.mobileContactChange;
  /* The line under a contact: an unconfirmed number with its controls off; otherwise its state, then what it is for. */
  const hint = (kind: "email" | "mobile", value: string, verified: boolean) => {
    if (value && !verified && !changeable(kind)) return "Only administrators can see this number for now.";
    const state = value ? (verified ? "Verified." : kind === "mobile" ? "Not confirmed yet." : "Not yet verified.") : "";
    return html`${state} ${kind === "email" ? "Any new email address is verified first." : "Used for account and opted-in announcements."}`;
  };
  const contact = (kind: "email" | "mobile", value: string, verified: boolean, label: string) => html`<div class="field"><span class="label-text">${label}</span><div class="contact-line"><span class="contact-value">${value ? breakable(value) : "Not added"}</span>${changeable(kind) ? html`<button class="button secondary" type="submit" form="change-${kind}">Change</button>` : ""}</div><p class="hint">${hint(kind, value, verified)}</p>${kind === "mobile" && changeable(kind) && value && !verified ? html`<button class="linkbutton" type="submit" form="confirm-mobile">Confirm this number</button>` : ""}</div>`;
  const pref = (key: "share_contact" | "sms_opt_in", title: string, text: string) => html`<div class="prefrow"><div><h3 id="${key}-title">${title}</h3><p>${text}</p></div><input type="checkbox" class="switch" name="${key}" value="1"${me[key] ? html` checked` : ""} aria-labelledby="${key}-title" data-autosubmit></div>`;
  const body = html`${heading("Account settings", "Manage your personal details, profile photo and communication preferences.")}${o.contact ? "" : notices(o.notice)}
<div class="settings-grid"><aside class="panel settings-profile">${avatar(me, "gold big")}<h2>${me.full_name}</h2><div class="subtle small">Batch ${me.batch}</div><span class="chip">${svg("check", 14)}Verified member</span>
<form method="post" action="/account" enctype="multipart/form-data" class="photo-form">${hidden("action", "photo")}<label class="button secondary file-button">Change profile photo<input class="sr-only" type="file" name="file" accept="image/jpeg,image/png,image/webp" data-photo></label><noscript><button class="button secondary" type="submit">Upload</button></noscript><p class="hint">JPG, PNG or WebP, up to 4 MB.</p>${fieldError(o.notice, "file")}</form>
${me.has_photo ? html`<form method="post" action="/account" data-confirm="Remove your profile photo?">${hidden("action", "photo-delete")}<button class="linkbutton" type="submit">Remove photo</button></form>` : ""}
<hr><div class="meta"><span>Member status</span><b>${me.status === "active" ? "Active" : me.status}</b></div><div class="meta"><span>Batch</span><b>${me.batch}</b></div><div class="meta"><span>Profile visibility</span><b>Members only</b></div></aside>
<div>
${o.contact ? contactPanel(o.contact, me.mobile) : ""}
<section class="panel settings-form"><div class="formtop"><h2>Personal information</h2><p class="small subtle">Keep your details up to date.</p></div>
<form method="post" action="/account">${hidden("action", "profile")}<div class="grid2">
${input({ id: "first_name", name: "first_name", label: "First name", value: v.first_name ?? me.first_name, required: true, max: LIMITS.firstName, autocomplete: "given-name", notice: o.notice })}
${input({ id: "last_name", name: "last_name", label: "Last name", value: v.last_name ?? me.last_name, required: true, max: LIMITS.lastName, autocomplete: "family-name", notice: o.notice })}
${contact("email", me.email, me.email_verified, "Email address")}
${contact("mobile", me.mobile, me.mobile_verified, "Mobile number")}
<div class="field"><label for="batch">Batch number</label>${dropdown({ id: "batch", name: "batch", label: "Batch number", options: BATCHES, value: v.batch ?? String(me.pending_batch ?? me.batch) })}<p class="hint">Changes require administrator review.</p>${fieldError(o.notice, "batch")}</div>
${input({ id: "city", name: "city", label: "City (optional)", value: v.city ?? me.city, max: LIMITS.city, notice: o.notice })}
${input({ id: "profession", name: "profession", label: "Profession (optional)", value: v.profession ?? me.profession, max: LIMITS.profession, placeholder: "Enter profession", notice: o.notice })}
${input({ id: "business", name: "business", label: "Business (optional)", value: v.business ?? me.business, max: LIMITS.business, placeholder: "Enter business name", notice: o.notice })}
${input({ id: "link", name: "link", label: "Professional link (optional)", type: "url", value: v.link ?? me.link, max: LIMITS.link, placeholder: "https://", notice: o.notice })}
</div><div class="savebar"><a class="button secondary" href="/dashboard">Cancel</a><button class="button" type="submit">Save changes</button></div></form>
${me.pending_batch ? html`<form method="post" action="/account" class="notice">${hidden("action", "batch-cancel")}<span>Your change to Batch ${me.pending_batch} is waiting for an administrator.</span> <button class="linkbutton" type="submit">Cancel request</button></form>` : ""}
<form id="change-email" method="post" action="/account">${hidden("action", "gate-send")}${hidden("kind", "email")}</form>${changeable("mobile") ? html`<form id="change-mobile" method="post" action="/account">${hidden("action", "gate-send")}${hidden("kind", "mobile")}</form>${me.mobile && !me.mobile_verified ? html`<form id="confirm-mobile" method="post" action="/account">${hidden("action", "gate-send")}${hidden("kind", "mobile")}${hidden("confirm", "1")}</form>` : ""}` : ""}
</section>
<section class="panel prefs"><div class="panel-header"><h2>Privacy &amp; communication</h2></div>
<form method="post" action="/account">${hidden("action", "preferences")}
${pref("share_contact", "Share my contact details with verified members", "Off by default. Your email and mobile stay private.")}
${pref("sms_opt_in", "SMS announcements and event reminders", "Opt in to fraternity updates; change anytime.")}
<noscript><button class="button secondary" type="submit">Save preferences</button></noscript></form>
<div class="security" id="security"><h3>Account security</h3>
<details${o.password ? html` open` : ""}><summary>Change password</summary>${notices(o.password)}
<form method="post" action="/account#security" class="subform">${hidden("action", "password")}
${passwordInput({ id: "current_password", name: "current_password", label: "Current password", autocomplete: "current-password", notice: o.password })}
${passwordInput({ id: "new_password", name: "new_password", label: "New password", autocomplete: "new-password", hint: PASSWORD_HINT, notice: o.password })}
${passwordInput({ id: "new_password_again", name: "new_password_again", label: "Type it again", autocomplete: "new-password", notice: o.password })}
<button class="button" type="submit">Change password</button></form></details></div>
<div class="prefrow"><div><h3>Other devices</h3><p>End your sign-ins on every other device.</p></div><form method="post" action="/account" data-confirm="Sign out your other devices?">${hidden("action", "signout-others")}<button class="linkbutton" type="submit">Sign out other devices</button></form></div>
<div class="prefrow"><div><h3>Sign out</h3><p>Leave the member portal on this device.</p></div><form method="post" action="/signout"><button class="linkbutton" type="submit">Sign out</button></form></div>
</section></div></div>`;
  return page(`Account Settings · ${name}`, shell({ name, me, current: "account", crumb: "Account Settings", body }), status);
}
