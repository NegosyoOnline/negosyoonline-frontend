/* The member Account Settings page, the email verification and the contact change, in the member dashboard shell.
   The verify and change steps are transcribed from TWCinc's negosyoonline_members templates account.html, verify_email.html,
   change_contact.html, change_done.html and _alert.html: text, class names and order are the templates'. Different from them, on purpose:
   - no CSRF field: every POST is checked by its Origin / Sec-Fetch-Site (src/lib/cookies.ts);
   - the Verify email / Change links always show: the backend's account answer has no data_entry_open flag (TWCinc's
     switches.bind_enforced()).
   The Account Settings page itself (ClickUp z8uq9mpgyw) is adapted from TWCinc's accounts/account_settings/settings.html,
   account-settings.js and account-settings.css: same layout and flow (header card, setup progress, Personal Account cards with
   Edit modals, Legal & Agreements), in the Santé accent and the pk-card / pk-dlg classes. Left out on purpose: Tax Details,
   Payout Channels, KYC, the FB row and the password row. Every modal is a server-posted form (no inline script). */
import { html, safe, type Markup } from "../../lib/html.ts";
import type { AccountInfo, ChangeField, ChangeState, VerifyEmailState } from "../../lib/pack-api.ts";
import { addressPicker, pickerData } from "./address-picker.ts";
import { PANEL_CSS, TERMS_CSS } from "./pack-member.ts";
import { AGREEMENT_PDF_PATH, termsDialog } from "./pack-terms.ts";
import { SIGN_IN_PATH, initials } from "./member.ts";
import { ZIP_PATH } from "./shop-checkout.ts";

export const ACCOUNT_PATH = "/dashboard/account/";
export const VERIFY_EMAIL_PATH = "/dashboard/account/verify-email/";
export const changePath = (f: ChangeField) => `/dashboard/account/change-${f}/`;
export const PROFILE_PATH = "/dashboard/account/profile/";
export const AVATAR_PATH = "/dashboard/account/avatar/";
export const ACCOUNT_ADDRESS_PATH = "/dashboard/account/address/";
export const ALT_EMAIL_PATH = "/dashboard/account/alt-email/";
export const LEGAL_PATH = "/dashboard/account/legal/";
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const ACCOUNT_STYLES = ["css/pack-select.css", "css/pack-picker.css", "css/pack-account.css"];
export const ACCOUNT_SCRIPTS = ["js/pack-dashboard.js", "js/pack-select.js", "js/pack-address.js", "js/pack-otp.js", "js/pack-code-timer.js", "js/pack-terms-popup.js", "js/pack-account.js"];

export type StepErrors = { error_message: string; error_code: string; field_errors: Record<string, string> };
export const NO_STEP_ERRORS: StepErrors = { error_message: "", error_code: "", field_errors: {} };

/** _alert.html: a failed step is a warning when SMS is paused or down, an alert otherwise (field messages go under their field). */
function alert(e: StepErrors): Markup {
  if (!e.error_message) return html``;
  if (e.error_code === "sms_paused" || e.error_code === "sms_unavailable") return html`<div class="note warn" role="alert"><b>${e.error_message}</b></div>`;
  return Object.keys(e.field_errors).length ? html`` : html`<div class="note bad" role="alert">${e.error_message}</div>`;
}

function codeField(e: StepErrors): Markup {
  const bad = !!e.field_errors.code;
  // A refused code puts focus back on the field (the page is a fresh load, so autofocus), and its message is announced.
  const focus = bad || !!e.error_message;
  return html`<div class="fld">
<label for="code">6-digit code</label>
<input id="code" class="inp${bad ? " bad" : ""}" type="text" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required${focus ? html` autofocus` : ""}${bad ? html` aria-invalid="true" aria-describedby="code-msg"` : ""}>
${bad ? html`<p class="err" id="code-msg" role="alert">${e.field_errors.code}</p>` : html`<p class="hint">The code expires in 10 minutes.</p>`}
</div>`;
}

/* ---- Account Settings ------------------------------------------------------------------------------------------- */

export type ModalName = "profile" | "address" | "alt" | "agreements";

/** What a post leaves on the page: the modal to show open, its field errors and message, and what was typed. */
export type AccountOver = {
  open?: ModalName | "";
  message?: string;
  fields?: Record<string, string>;
  posted?: Record<string, string>;
  /** The alternative email modal: "code" once a code was sent. */
  alt_step?: "email" | "code";
  /** The address a code went to, masked as the backend sends it. */
  pending_masked?: string;
  resend_in?: number;
  /** A page-level failure (a photo that was refused). */
  error?: string;
  /** ?saved=<key> of a redirect after a save. */
  saved?: string;
};

export type AccountView = {
  a: AccountInfo;
  /** The Membership Terms PDF of the active version ("" when the store has none) and that version's id. */
  termsHref?: string;
  termsVersion?: number | null;
  /** The member's type when the backend's account answer carries none. */
  membershipType?: "member" | "distributor";
  over?: AccountOver;
};

export const SAVED_NOTICES: Record<string, string> = {
  profile: "Your profile was saved.", address: "Your address was saved.", alt: "Your alternative email was added.",
  alt_removed: "Your alternative email was removed.", photo: "Your photo was saved.", photo_removed: "Your photo was removed.",
  legal: "Thank you. It is recorded.",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const GENDER_LABEL: Record<string, string> = { male: "Male", female: "Female", unspecified: "Prefer not to say" };

/** "June 22, 1986" from "1986-06-22"; "" when it is not a date. */
export function birthLabel(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return "";
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

/** "December 2026" from an ISO time, in Manila; "" when it is not a time. */
export function monthYear(iso: string): string {
  const t = new Date(iso);
  if (!iso || Number.isNaN(t.getTime())) return "";
  const manila = new Date(t.getTime() + 8 * 3600 * 1000);
  return `${MONTHS[manila.getUTCMonth()]} ${manila.getUTCFullYear()}`;
}

/** The avatar initials: the member bar's own rule (members.ts initials), so the two always agree. */
export const initialsOf = initials;

/** The first open setup item and where it leads: the link of "Continue setup". */
export function nextSetup(a: AccountInfo): { label: string; href: string; open: ModalName | "" } | null {
  if (!a.setup.mobile) return { label: "Verify your mobile number", href: changePath("mobile"), open: "" };
  if (!a.setup.email) return { label: "Verify your email", href: VERIFY_EMAIL_PATH, open: "" };
  if (!a.setup.agreements) return { label: "Review and accept the agreements", href: "#legal", open: "agreements" };
  return null;
}

const ICON_CAMERA = safe(`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`);

const svg = (inner: string, size = 18): Markup => safe(`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`);
const ICON = {
  person: svg('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
  pin: svg('<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'),
  lock: svg('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  doc: svg('<path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7Z"/><path d="M14 2v5h5"/><path d="M9 13h6M9 17h6"/>'),
};

const state = (ok: boolean, yes: string, no: string): Markup => ok ? html`<span class="badge ok">${yes}</span>` : html`<span class="badge pend">${no}</span>`;
const kv = (label: string, value: string, wide = false): Markup => html`<div class="ac-kv${wide ? " wide" : ""}"><dt>${label}</dt><dd>${value || html`<span class="ac-none">Not set</span>`}</dd></div>`;

function cardHead(title: string, sub: string, icon: Markup, action?: Markup): Markup {
  return html`<header class="ac-card-h"><span class="ac-ico">${icon}</span><div class="ac-card-t"><h2>${title}</h2><p>${sub}</p></div>${action ?? ""}</header>`;
}

function dlg(id: ModalName | "photo", title: string, over: AccountOver, body: Markup): Markup {
  const open = over.open === id;
  return html`<dialog class="pk-dlg ac-dlg" id="ac-dlg-${id}" aria-labelledby="ac-dlg-${id}-t" data-ac-dlg${open ? html` open data-ac-auto` : ""}>
<div class="pk-dlg-head ac-dlg-head"><h1 id="ac-dlg-${id}-t">${title}</h1><button type="button" class="ac-x" data-ac-close aria-label="Close">&times;</button></div>
${body}
</dialog>`;
}

const fieldMsg = (over: AccountOver, name: string, id: string): Markup => over.fields?.[name] ? html`<p class="err" id="${id}-msg" role="alert">${over.fields[name]}</p>` : html``;
const modalNote = (over: AccountOver, id: ModalName): Markup => over.open === id && over.message ? html`<div class="note bad" role="alert">${over.message}</div>` : html``;
const foot = (label: string): Markup => html`<div class="pk-dlg-foot ac-foot"><button class="btn" type="submit" data-ac-busy>${label}</button><button type="button" class="pk-linkbtn" data-ac-close>Cancel</button></div>`;

function profileModal(v: AccountView): Markup {
  const { a, over = {} } = v;
  const p = over.posted ?? {};
  const dob = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a.birth_date);
  const m = p.dob_month ?? (dob ? String(Number(dob[2])) : "");
  const d = p.dob_day ?? (dob ? String(Number(dob[3])) : "");
  const y = p.dob_year ?? (dob ? dob[1] : "");
  const gender = p.gender ?? a.gender;
  const name = p.full_name ?? a.member_name;
  const thisYear = new Date().getUTCFullYear();
  const years = Array.from({ length: 101 }, (_, i) => thisYear - 10 - i);
  const bad = over.open === "profile" && over.fields?.full_name;
  return dlg("profile", "Edit profile", over, html`<form method="post" action="${PROFILE_PATH}" class="ac-form" novalidate>
<div class="pk-dlg-body">
${modalNote(over, "profile")}
<div class="fld"><label for="ac-name">Full name</label>
<input id="ac-name" class="inp${bad ? " bad" : ""}" name="full_name" maxlength="120" autocomplete="name" value="${name}" required${bad ? html` aria-invalid="true" aria-describedby="ac-name-msg"` : ""}>
${over.open === "profile" ? fieldMsg(over, "full_name", "ac-name") : ""}</div>
<div class="fld"><label for="ac-gender">Gender</label>
<select id="ac-gender" name="gender" data-pk-select data-placeholder="Choose"><option value="">Choose</option>${["male", "female", "unspecified"].map((g) => html`<option value="${g}"${gender === g ? html` selected` : ""}>${GENDER_LABEL[g]}</option>`)}</select>
${over.open === "profile" ? fieldMsg(over, "gender", "ac-gender") : ""}</div>
<fieldset class="ac-dob"><legend>Date of birth</legend>
<div class="ac-dob-row">
<select name="dob_month" data-pk-select data-placeholder="Month" aria-label="Month of birth"><option value="">Month</option>${MONTHS.map((n, i) => html`<option value="${i + 1}"${m === String(i + 1) ? html` selected` : ""}>${n}</option>`)}</select>
<select name="dob_day" data-pk-select data-placeholder="Day" aria-label="Day of birth"><option value="">Day</option>${Array.from({ length: 31 }, (_, i) => i + 1).map((n) => html`<option value="${n}"${d === String(n) ? html` selected` : ""}>${n}</option>`)}</select>
<select name="dob_year" data-pk-select data-placeholder="Year" aria-label="Year of birth"><option value="">Year</option>${years.map((n) => html`<option value="${n}"${y === String(n) ? html` selected` : ""}>${n}</option>`)}</select>
</div>
${over.open === "profile" ? fieldMsg(over, "birth_date", "ac-dob") : ""}</fieldset>
</div>
${foot("Save profile")}
</form>`);
}

function addressModal(v: AccountView): Markup {
  const { a, over = {} } = v;
  const typed = over.open === "address" ? over.posted ?? {} : {};
  const cur = a.address;
  const val = (k: "line" | "landmark" | "province" | "city" | "barangay" | "zip") => typed[k] ?? cur?.[k] ?? "";
  const errors = over.open === "address" ? over.fields ?? {} : {};
  const text = (name: "line" | "landmark", label: string) => html`<div class="fld"><label for="ac-addr-${name}">${label}</label>
<input id="ac-addr-${name}" class="inp${errors[name] ? " bad" : ""}" name="${name}" maxlength="200" value="${val(name)}" required${errors[name] ? html` aria-invalid="true" aria-describedby="ac-addr-${name}-msg"` : ""}>
${errors[name] ? html`<p class="err" id="ac-addr-${name}-msg">${errors[name]}</p>` : ""}</div>`;
  return dlg("address", "Edit address", over, html`<form method="post" action="${ACCOUNT_ADDRESS_PATH}" class="ac-form" novalidate>
<div class="pk-dlg-body">
${modalNote(over, "address")}
<p class="hint ac-lede">New home orders ship here. Orders you already placed keep the address they were placed with.</p>
<div class="pp-addr" ${pickerData(ZIP_PATH)}>
${addressPicker({
  style: "ob", zipName: "zip", ids: { province: "ac-addr-province", city: "ac-addr-city", barangay: "ac-addr-barangay", zip: "ac-addr-zip" },
  values: { province: val("province"), city: val("city"), barangay: val("barangay"), zip: val("zip") }, errors,
})}
${text("line", "Street name, Building, House no.")}
${text("landmark", "Landmark")}
</div>
</div>
${foot("Save address")}
</form>`);
}

/** The alternative email modal: add or change (email, then the 6-digit code) and remove. */
function altModal(v: AccountView): Markup {
  const { a, over = {} } = v;
  const step = over.open === "alt" && over.alt_step === "code" ? "code" : "email";
  const typed = over.posted?.alt_email ?? "";
  const pending = over.pending_masked ?? "";
  const bad = over.open === "alt" ? over.fields ?? {} : {};
  const resend = over.resend_in ?? 0;
  const body = step === "code"
    ? html`<form method="post" action="${ALT_EMAIL_PATH}" novalidate data-pp-otp class="ac-form">
<input type="hidden" name="action" value="verify"><input type="hidden" name="alt_email" value="${typed}"><input type="hidden" name="pending_masked" value="${pending}"><input type="hidden" name="code" value="">
<div class="pk-dlg-body">
${modalNote(over, "alt")}
<p>Enter the 6-digit code we sent to <strong>${pending || typed}</strong>.</p>
<div class="otp-boxes ac-otp">${["1", "2", "3", "4", "5", "6"].map((i) => html`<input class="otp-box${bad.code ? " is-invalid" : ""}" id="ac-alt-${i}" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="${i === "1" ? "one-time-code" : "off"}" aria-label="Digit ${i} of 6">`)}</div>
${bad.code ? html`<p class="err" role="alert">${bad.code}</p>` : html`<p class="hint">The code expires in 10 minutes.</p>`}
</div>
<div class="pk-dlg-foot ac-foot"><button class="btn" type="submit" data-ac-busy>Verify email</button><button type="button" class="pk-linkbtn" data-ac-close>Cancel</button></div>
</form>
<form method="post" action="${ALT_EMAIL_PATH}" class="ac-resend" novalidate>
<input type="hidden" name="action" value="send"><input type="hidden" name="alt_email" value="${typed}">
<span>Did not get it?</span> <button class="link-btn ac-resend-btn" type="submit" data-pp-count="${resend}"${resend ? html` disabled` : ""}>Send a new code<span data-pp-count-label>${resend ? ` (${resend}s)` : ""}</span></button>
</form>`
    : html`<form method="post" action="${ALT_EMAIL_PATH}" class="ac-form" novalidate>
<input type="hidden" name="action" value="send">
<div class="pk-dlg-body">
${modalNote(over, "alt")}
<p class="hint ac-lede">We will send a 6-digit code to the new address. It is used as a second email on your account.</p>
<div class="fld"><label for="ac-alt-email">${a.alt_email_masked ? "New alternative email" : "Alternative email"}</label>
<input id="ac-alt-email" class="inp${bad.alt_email ? " bad" : ""}" type="email" inputmode="email" name="alt_email" maxlength="254" autocomplete="email" placeholder="you@example.com" value="${typed}" required${bad.alt_email ? html` aria-invalid="true" aria-describedby="ac-alt-email-msg"` : ""}>
${bad.alt_email ? html`<p class="err" id="ac-alt-email-msg" role="alert">${bad.alt_email}</p>` : ""}</div>
</div>
${foot("Send code")}
</form>
${a.alt_email_masked ? html`<form method="post" action="${ALT_EMAIL_PATH}" class="ac-remove"><input type="hidden" name="action" value="remove"><button class="link-btn ac-danger" type="submit">Remove ${a.alt_email_masked}</button></form>` : ""}`;
  return dlg("alt", a.alt_email_masked ? "Change alternative email" : "Add alternative email", over, body);
}

function legalRow(label: string, path: string, doc: AccountInfo["terms"]): Markup {
  return html`<li class="ac-lg"><span class="ac-lg-ico">${ICON.doc}</span><div><b>${label}</b><a class="lnk" href="${path}" target="_blank" rel="noopener">Read</a></div>
${doc.accepted
  ? html`<span class="badge ok">Accepted</span>`
  : html`<span class="badge pend">Pending</span>`}</li>`;
}

function agreementsModal(v: AccountView): Markup {
  const { a, over = {} } = v;
  const row = (label: string, path: string, key: "terms" | "privacy") => {
    const doc = a[key];
    return html`<li class="ac-lg ac-lg-rev"><div><b>${label}</b>${doc.accepted && doc.accepted_at ? html`<small>Accepted ${monthYear(doc.accepted_at)}</small>` : ""}<a class="lnk" href="${path}" target="_blank" rel="noopener">Read the ${label}</a></div>
${doc.accepted ? html`<span class="badge ok">Accepted</span>` : html`<form method="post" action="${LEGAL_PATH}"><input type="hidden" name="document" value="${key}"><input type="hidden" name="version" value="${doc.current_version}"><button class="btn sm" type="submit" data-ac-busy>Accept</button></form>`}</li>`;
  };
  return dlg("agreements", "Review agreements", over, html`<div class="pk-dlg-body">
${modalNote(over, "agreements")}
<p class="hint ac-lede">Read each agreement, then accept it. Your acceptance is recorded with its version.</p>
<ul class="ac-lgs">${row("Terms of Use", "/terms-and-conditions/", "terms")}${row("Privacy Policy", "/privacy-policy/", "privacy")}</ul>
</div>
<div class="pk-dlg-foot ac-foot"><button type="button" class="btn ghost" data-ac-close>Close</button></div>`);
}

function photoModal(over: AccountOver): Markup {
  return dlg("photo", "Your photo", over, html`<form method="post" action="${AVATAR_PATH}" class="ac-form" id="ac-photo-form" enctype="multipart/form-data" novalidate>
<input type="hidden" name="action" value="save"><input type="file" name="image" id="ac-photo-image" accept="image/jpeg" hidden>
<div class="pk-dlg-body">
<p class="hint ac-lede">Drag the photo to place it, and use the slider to zoom. A JPEG, PNG or WebP of up to 5 MB.</p>
<div class="ac-crop"><canvas id="ac-crop" width="280" height="280" aria-label="Photo crop"></canvas></div>
<label class="ac-zoom" for="ac-zoom">Zoom<input id="ac-zoom" type="range" min="1" max="3" step="0.01" value="1"></label>
<p class="err" id="ac-photo-err" role="alert" hidden></p>
</div>
<div class="pk-dlg-foot ac-foot"><button class="btn" type="submit" data-ac-busy>Save photo</button><button type="button" class="pk-linkbtn" data-ac-close>Cancel</button></div>
</form>`);
}

/** Account Settings: the header card, then PERSONAL ACCOUNT (Profile Details, Address, Contact & Security, Legal & Agreements). */
export function accountContent(a: AccountInfo, view: Omit<AccountView, "a"> = {}): Markup {
  const v: AccountView = { ...view, a };
  const over = v.over ?? {};
  const type = a.membership_type || v.membershipType || "member";
  const since = monthYear(a.member_since);
  const next = nextSetup(a);
  const auto = over.open ?? "";
  const notice = over.saved ? SAVED_NOTICES[over.saved] : "";
  const addr = a.address;
  const edit = (name: ModalName, label = "Edit") => html`<button type="button" class="ac-btn" data-ac-open="${name}" aria-haspopup="dialog">${label}</button>`;
  // membership_agreement.version is a LABEL (e.g. "v1"), not an id: the viewer opens the active agreement, whose id the pack call gives.
  const agreedVer = v.termsVersion ?? null;
  const agreementHref = agreedVer ? `${AGREEMENT_PDF_PATH}?v=${agreedVer}` : v.termsHref ?? "";
  return html`<style>${safe(PANEL_CSS)}${safe(TERMS_CSS)}</style>
<div class="ac" id="pp-dash-account" data-ac${auto ? html` data-ac-open-auto="${auto}"` : ""}>
${a.hold_banner ? html`<div class="note warn" role="status"><b>${a.hold_banner}</b></div>` : ""}
<h1>Account Settings</h1>
<p class="ac-sub">Manage your profile, contact details and agreements.</p>
${notice ? html`<div class="note info" role="status">${notice}</div>` : ""}
${over.error ? html`<div class="note bad" role="alert">${over.error}</div>` : ""}

<section class="pk-card ac-head" aria-label="Your account">
<div class="ac-col ac-me">
<div class="ac-av-wrap">
<div class="ac-av" id="ac-av">${a.has_avatar ? html`<img src="${AVATAR_PATH}?v=${a.member_since || "1"}" alt="" width="88" height="88">` : html`<span aria-hidden="true">${initialsOf(a.member_name)}</span>`}</div>
<button type="button" class="ac-cam" data-ac-file aria-label="${a.has_avatar ? "Change photo" : "Add a photo"}">${ICON_CAMERA}</button>
<input type="file" id="ac-file" accept="image/jpeg,image/png,image/webp" hidden>
</div>
<div class="ac-id">
<h2 class="ac-name">${a.member_name}</h2>
${a.sante_member_id ? html`<p class="ac-line">Sant&eacute; ID: <b>${a.sante_member_id}</b></p>` : ""}
<p class="ac-line"><span class="ac-type ${type}">${type === "distributor" ? "Distributor" : "Member"}</span></p>
${since ? html`<p class="ac-line ac-muted">Member since ${since}</p>` : ""}
${a.has_avatar ? html`<form method="post" action="${AVATAR_PATH}" class="ac-rm"><input type="hidden" name="action" value="delete"><button class="link-btn" type="submit">Remove photo</button></form>` : ""}
</div>
</div>
<div class="ac-col ac-setup">
<p class="ac-eyebrow">Account setup</p>
<p class="ac-pct"><b>${a.setup.percent}%</b> complete</p>
<div class="ac-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${a.setup.percent}" aria-label="Account setup"><span style="width:${a.setup.percent}%"></span></div>
<ul class="ac-checks">
<li class="${a.setup.mobile ? "on" : ""}"><b>Mobile</b> ${a.setup.mobile ? "Verified" : "Pending"}</li>
<li class="${a.setup.email ? "on" : ""}"><b>Email</b> ${a.setup.email ? "Verified" : "Pending"}</li>
<li class="${a.setup.agreements ? "on" : ""}"><b>Agreements</b> ${a.setup.agreements ? "Accepted" : "Pending"}</li>
</ul>
</div>
<div class="ac-col ac-status ${next ? "todo" : "done"}">
${next ? html`<p class="ac-eyebrow">Account setup</p><h3>Continue setup</h3><p>${next.label}.</p><a class="btn sm inline" href="${next.href}"${next.open ? html` data-ac-open="${next.open}"` : ""}>Continue</a>`
  : html`<p class="ac-eyebrow">Account complete</p><h3>You&rsquo;re all set</h3><p>Your mobile, email and agreements are done.</p>`}
</div>
</section>

<h2 class="ac-sect"><span class="ac-sect-ico">${ICON.person}</span>Personal account</h2>
<div class="ac-grid">
<section class="pk-card ac-card" aria-labelledby="ac-t-profile">
${cardHead("Profile Details", "Your name, gender and date of birth.", ICON.person, edit("profile"))}
<dl class="ac-body">
${kv("Full name", a.member_name)}${kv("Gender", GENDER_LABEL[a.gender] ?? "")}${kv("Date of birth", birthLabel(a.birth_date))}
</dl>
</section>

<section class="pk-card ac-card" aria-labelledby="ac-t-address">
${cardHead("Address", "Where new home orders ship.", ICON.pin, a.address_locked ? undefined : edit("address", addr ? "Edit" : "Add"))}
<dl class="ac-body">
${addr ? html`${kv("Address", addr.line, true)}${kv("Barangay", addr.barangay)}${kv("City / Municipality", addr.city)}${kv("Province", addr.province)}${kv("ZIP code", addr.zip)}${kv("Country", "Philippines")}${addr.landmark ? kv("Landmark", addr.landmark, true) : ""}` : html`<div class="ac-kv wide"><dd><span class="ac-none">No address saved yet.</span></dd></div>`}
</dl>
${a.address_locked ? html`<p class="ac-lock note warn" role="status"><b>Your address cannot be changed right now.</b></p>` : ""}
</section>

<section class="pk-card ac-card" aria-labelledby="ac-t-contact">
${cardHead("Contact & Security", "Your sign-in details.", ICON.lock)}
<div class="ac-rows">
<div class="ac-row"><div class="ac-lbl">Mobile number</div><div class="ac-val">${a.mobile_masked || html`<span class="ac-none">Not set</span>`}</div><div class="ac-act">${state(a.mobile_state === "verified", "Verified", "Not verified")}<a class="ac-link" href="${changePath("mobile")}">Change</a></div></div>
<div class="ac-row"><div class="ac-lbl">Email address</div><div class="ac-val">${a.email_masked || html`<span class="ac-none">Not set</span>`}</div><div class="ac-act">${state(a.email_state === "verified", "Verified", "Not verified")}${a.email_state !== "verified" ? html`<a class="ac-link" href="${VERIFY_EMAIL_PATH}">Verify</a>` : ""}<a class="ac-link" href="${changePath("email")}">Change</a></div></div>
<div class="ac-row"><div class="ac-lbl">Alternative email</div><div class="ac-val">${a.alt_email_masked || html`<span class="ac-none">Not added</span>`}</div><div class="ac-act">${a.alt_email_masked ? state(a.alt_email_verified, "Verified", "Not verified") : ""}<button type="button" class="ac-link" data-ac-open="alt" aria-haspopup="dialog">${a.alt_email_masked ? "Change" : "Add"}</button></div></div>
<div class="ac-row"><div class="ac-lbl">Sign-in</div><div class="ac-val">One-time code to your mobile or email</div></div>
</div>
</section>

<section class="pk-card ac-card" id="legal" aria-labelledby="ac-t-legal">
${cardHead("Legal & Agreements", "Review and manage your agreements.", ICON.doc, edit("agreements", "Review agreements"))}
<ul class="ac-lgs">
${legalRow("Terms of Use", "/terms-and-conditions/", a.terms)}
${legalRow("Privacy Policy", "/privacy-policy/", a.privacy)}
<li class="ac-lg"><span class="ac-lg-ico">${ICON.doc}</span><div><b>Membership Agreement</b>${a.membership_agreement.version ? html`<small>Version ${a.membership_agreement.version}</small>` : ""}${agreementHref ? html`<a class="lnk" href="${agreementHref}" target="_blank" rel="noopener" data-terms-popup>View</a>` : ""}</div>
${a.membership_agreement.accepted ? html`<span class="badge ok">Accepted</span>` : html`<span class="badge pend">Not accepted</span>`}</li>
</ul>
</section>
</div>

${profileModal(v)}${addressModal(v)}${altModal(v)}${agreementsModal(v)}${photoModal(over)}
${termsDialog(agreedVer)}
</div>`;
}

export function verifyEmailContent(v: VerifyEmailState, e: StepErrors): Markup {
  if (v.step === "done") {
    return html`<div class="note info" role="status"><b>${v.message || "Your email is verified."}</b> Sign-in codes now go to your email.</div>
<div class="card wide">
<div class="row"><div>Email<small>${v.email_masked}</small></div><span class="badge ok">Verified</span></div>
<div class="row"><div>Sign-in codes go to<small>Your email</small></div></div>
</div>`;
  }
  if (v.step === "code") {
    return html`<div class="card">
<h1>Enter your code</h1>
<p>We sent a 6-digit code to ${v.email_masked}.</p>
${alert(e)}
<form method="post" action="${VERIFY_EMAIL_PATH}">
<input type="hidden" name="action" value="verify">
${codeField(e)}
<button class="btn" type="submit">Verify email</button>
</form>
<form method="post" action="${VERIFY_EMAIL_PATH}" style="margin-top:14px">
<button class="link-btn" type="submit" name="action" value="send">Send a new code</button>
</form>
</div>`;
  }
  return html`<div class="card">
<h1>Verify your email</h1>
<p>We will send a code to ${v.email_masked}.</p>
${alert(e)}
<form method="post" action="${VERIFY_EMAIL_PATH}">
<button class="btn" type="submit" name="action" value="send">Send code</button>
</form>
<p style="margin:14px 0 0"><a class="lnk" href="${ACCOUNT_PATH}">Back to account</a></p>
</div>`;
}

export function changeTitle(field: ChangeField): string {
  return field === "mobile" ? "Change your mobile number" : "Change your email";
}

export function changeContent(s: ChangeState, e: StepErrors, errorCode = ""): Markup {
  const f = s.field;
  const action = changePath(f);
  const back = html`<p style="margin:14px 0 0"><a class="lnk" href="${ACCOUNT_PATH}">Back to account</a></p>`;
  if (s.step === "replacement") {
    const bad = !!e.field_errors.new_value;
    return html`<div class="card">
<p class="step">Step 2 of 3</p>
<h1>Enter your new ${f === "mobile" ? "mobile" : "email"}</h1>
${alert(e)}
<form method="post" action="${action}">
<input type="hidden" name="action" value="send_replacement">
<div class="fld">
<label for="new_value">${f === "mobile" ? "New mobile number" : "New email"}</label>
<input id="new_value" class="inp${bad ? " bad" : ""}" name="new_value" ${f === "mobile" ? html`type="tel" inputmode="numeric" placeholder="09XX XXX XXXX"` : html`type="email" inputmode="email" placeholder="you@example.com"`} required${bad ? html` autofocus aria-invalid="true" aria-describedby="new-msg"` : ""}>
${bad ? html`<p class="err" id="new-msg" role="alert">${e.field_errors.new_value}</p>` : ""}
</div>
<button class="btn" type="submit">Send code</button>
</form>
${back}
</div>`;
  }
  if (s.step === "replacement_code") {
    return html`<div class="card">
<p class="step">Step 3 of 3</p>
<h1>Confirm your new ${f === "mobile" ? "mobile" : "email"}</h1>
<p>We sent a code to your new ${f === "mobile" ? "mobile number" : "email"}.</p>
${alert(e)}
<form method="post" action="${action}" novalidate>
<input type="hidden" name="action" value="verify_replacement">
${codeField(e)}
<button class="btn" type="submit">Change ${f === "mobile" ? "mobile" : "email"}</button>
</form>
${back}
</div>`;
  }
  const heading = s.proof_channel === "email" ? "Confirm your current email" : f === "mobile" ? "Confirm your current mobile" : "Confirm your mobile";
  const lede = s.step === "current_code"
    ? html`<p>We sent a code to ${s.proof_masked}.</p>`
    : html`<p>We will ${s.proof_channel === "email" ? "email" : "text"} a code to ${s.proof_masked}${f === "email" && s.proof_channel === "sms" ? " to confirm it is you" : ""}.</p>`;
  return html`<div class="card">
<p class="step">Step 1 of 3</p>
<h1>${heading}</h1>
${lede}
${alert(e)}
${s.step === "current_code" ? html`<form method="post" action="${action}" novalidate>
<input type="hidden" name="action" value="verify_current">
${codeField(e)}
<button class="btn" type="submit">Continue</button>
</form>
<form method="post" action="${action}" style="margin-top:14px">
<button class="link-btn" type="submit" name="action" value="send_current">Send a new code</button>
</form>` : html`<form method="post" action="${action}">
<button class="btn" type="submit" name="action" value="send_current">${errorCode === "sms_paused" || errorCode === "sms_unavailable" ? "Try again" : "Send code"}</button>
</form>`}
${back}
</div>`;
}

export function changeDoneContent(field: ChangeField): Markup {
  return html`<div class="card">
<h1>${field === "mobile" ? "Your mobile number was changed" : "Your email was changed"}</h1>
<p>For your security, you have been signed out on all devices. Sign in again with your new ${field === "mobile" ? "number" : "email"}.</p>
<a class="btn" href="${SIGN_IN_PATH}">Sign in again</a>
</div>`;
}

export function changeDoneTitle(field: ChangeField): string {
  return field === "mobile" ? "Mobile number changed" : "Email changed";
}
