/* The member Account Settings page, in the member dashboard shell.
   Contact & Security (ClickUp z8uq9mpqx9) is TWCinc's three-modal flow, adapted from accounts/account_settings/settings.html and
   account-settings.js: a Security check, the new contact with an inline Send code, then six boxes and Resend OTP, in the Santé brand.
   The modals are plain markup here; public/assets/sante/js/pack-account.js and pack-contact.js run them against POST /dashboard/account/contact/.
   The Verify / Change links always show: the backend's account answer has no data_entry_open flag (TWCinc's switches.bind_enforced()).
   The Account Settings page itself (ClickUp z8uq9mpgyw) is adapted from TWCinc's accounts/account_settings/settings.html,
   account-settings.js and account-settings.css: same layout and flow (header card, setup progress, Personal Account cards with
   Edit modals, Legal & Agreements), in the Santé accent and the pk-card / pk-dlg classes. Left out on purpose: Tax Details,
   Payout Channels, KYC, the FB row and the password row. Profile, Address and photo are server-posted forms (no inline script). */
import { html, safe, type Markup } from "../../lib/html.ts";
import type { AccountInfo, ContactKind } from "../../lib/pack-api.ts";
import { ZIP_PATH, addressPicker, pickerData } from "./address-picker.ts";
import { PANEL_CSS, TERMS_CSS } from "./pack-member.ts";
import { AGREEMENT_PDF_PATH, termsDialog } from "./pack-terms.ts";
import { AVATAR_PATH, initials } from "./member.ts";

export const ACCOUNT_PATH = "/dashboard/account/";
/** The retired step pages: they redirect here. */
export const RETIRED_STEP_PATHS = ["/dashboard/account/change-mobile/", "/dashboard/account/change-email/", "/dashboard/account/verify-email/", "/dashboard/account/alt-email/"] as const;
export const CONTACT_PATH = "/dashboard/account/contact/";
export const PROFILE_PATH = "/dashboard/account/profile/";
/** The same-origin post of the Santé referral code card; the page script posts to it, never to the API. */
export const SANTE_REF_PATH = "/dashboard/account/sante-ref/";
export const ACCOUNT_USERNAME_PATH = "/dashboard/account/username/";
export const USERNAME_HINT = "Your referral link uses your username.";
export const USERNAME_LOCKED_LINE = "To change your username, contact your store owner.";
export const SANTE_REF_HELP = "Find it in your Santé link after ref=, e.g. MjE5Njc0. Pasting the whole link works too.";
export { AVATAR_PATH };
export const ACCOUNT_ADDRESS_PATH = "/dashboard/account/address/";
export const LEGAL_PATH = "/dashboard/account/legal/";
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const ACCOUNT_STYLES = ["css/pack-select.css", "css/pack-picker.css", "css/pack-account.css"];
export const ACCOUNT_SCRIPTS = ["js/pack-dashboard.js", "js/pack-select.js", "js/pack-address.js", "js/phone-box.js", "js/pack-terms-popup.js", "js/pack-contact.js", "js/pack-account.js"];

/* ---- Account Settings ------------------------------------------------------------------------------------------- */

export type ModalName = "profile" | "address";

/** What a post leaves on the page: the modal to show open, its field errors and message, and what was typed. */
export type AccountOver = {
  open?: ModalName | "";
  message?: string;
  fields?: Record<string, string>;
  posted?: Record<string, string>;
  /** A page-level failure (a photo that was refused). */
  error?: string;
  /** ?saved=<key> of a redirect after a save. */
  saved?: string;
  /** The Username box's refusal (it is a plain form, not a modal). */
  username_error?: string;
};

export type AccountView = {
  a: AccountInfo;
  /** The Membership Terms PDF of the active version ("" when the store has none) and that version's id. */
  termsHref?: string;
  termsVersion?: number | null;
  /** The member's type when the backend's account answer carries none. */
  membershipType?: "member" | "distributor" | "affiliate";
  over?: AccountOver;
};

export const SAVED_NOTICES: Record<string, string> = {
  profile: "Your profile was saved.", address: "Your address was saved.",
  photo: "Your photo was saved.", photo_removed: "Your photo was removed.",
  legal: "Thank you. It is recorded.", username: "Your username was saved.",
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

/** The first open setup item and where it leads: the link of "Continue setup". `contact` opens that Contact & Security modal in place. */
export function nextSetup(a: AccountInfo): { label: string; href: string; contact: ContactKind | ""; mode: "" | "verify" } | null {
  if (!a.setup.mobile) return { label: "Verify your mobile number", href: ACCOUNT_PATH, contact: "mobile", mode: "verify" };
  if (!a.setup.email) return { label: "Verify your email", href: ACCOUNT_PATH, contact: "email", mode: "verify" };
  if (!a.setup.agreements) return { label: "Review and accept the agreements", href: "#legal", contact: "", mode: "" };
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

function cardHead(title: string, sub: string, icon: Markup, action?: Markup, id?: string): Markup {
  return html`<header class="ac-card-h"><span class="ac-ico">${icon}</span><div class="ac-card-t"><h2${id ? html` id="${id}"` : ""}>${title}</h2><p>${sub}</p></div>${action ?? ""}</header>`;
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
/* The profile and address pop-ups have no Cancel (Coach Ed 2026-12-04, K3/K5): the X closes them, as Esc and the backdrop do. */
const foot = (label: string): Markup => html`<div class="pk-dlg-foot ac-foot"><button class="btn" type="submit" data-ac-busy>${label}</button></div>`;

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
<div class="ac-pic"><span class="ac-pic-l">Profile picture</span>
<div class="ac-pic-row"><div class="ac-av ac-av-sm" aria-hidden="true">${a.has_avatar ? html`<img src="${AVATAR_PATH}?v=${a.avatar_v || a.member_since || "1"}" alt="" width="56" height="56">` : html`<span>${initialsOf(a.member_name)}</span>`}</div>
<div class="ac-pic-btns"><button type="button" class="btn sm inline ac-pic-up" data-ac-file>${ICON_CAMERA} ${a.has_avatar ? "Change photo" : "Upload photo"}</button>${a.has_avatar ? html`<button type="submit" form="ac-rm-form" class="link-btn ac-pic-rm">Remove photo</button>` : ""}</div></div>
<p class="hint ac-pic-hint">JPEG, PNG or WebP, up to 5 MB.</p></div>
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

const CONTACT_COPY: Record<ContactKind, { gate: string; legend: string; label: string; verifyTitle: string }> = {
  mobile: { gate: "Confirm it's you before changing your mobile number.", legend: "Verify your new mobile number", label: "Mobile number", verifyTitle: "Verify your mobile number" },
  email: { gate: "Confirm it's you before changing your email address.", legend: "Verify your new email address", label: "Email address", verifyTitle: "Verify your email address" },
  alt_email: { gate: "Confirm it's you before changing your alternative email.", legend: "Verify your alternative email address", label: "Alternative email", verifyTitle: "Verify your alternative email" },
};

const SIX = ["1", "2", "3", "4", "5", "6"];
const boxes = (pane: string): Markup => html`<div class="otp-boxes ac-otp" data-ac-boxes="${pane}">${SIX.map((i) => html`<input class="otp-box" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="1" autocomplete="${i === "1" ? "one-time-code" : "off"}" aria-label="Digit ${i} of 6" data-ac-box>`)}</div>`;
const paneHead = (title: string, id: string, sub: string, subAttr: string): Markup => html`<div class="pk-dlg-head ac-dlg-head"><div><h1 id="${id}">${title}</h1><p class="hint ac-pane-sub" ${subAttr}>${sub}</p></div><button type="button" class="ac-x" data-ac-close aria-label="Close">&times;</button></div>`;
const resendRow = (pane: string, label: string): Markup => html`<p class="ac-resend"><span>Didn't receive the code?</span> <button type="button" class="link-btn ac-resend-btn" data-ac-resend="${pane}" disabled>${label} <span data-ac-resend-timer="${pane}"></span></button></p>`;

/** One Contact & Security modal: Security check, the new contact with an inline Send code, Verify Code, then the Saving beat. Panes are shown by pack-account.js. */
function contactModal(kind: ContactKind, a: AccountInfo): Markup {
  const c = CONTACT_COPY[kind];
  const has = kind === "mobile" ? !!a.mobile_masked : kind === "email" ? !!a.email_masked : !!a.alt_email_masked;
  const title = kind === "mobile" ? "Change mobile number" : kind === "email" ? (has ? "Change email address" : "Add email address") : "Alternative email";
  const input = kind === "mobile"
    ? html`<span class="ac-phone"><span class="ac-phone-prefix">+63</span><input id="ac-c-${kind}-value" class="inp" type="tel" inputmode="tel" name="value" maxlength="20" autocomplete="tel" placeholder="9XX XXX XXXX" data-ac-value data-pp-phone></span>`
    : html`<input id="ac-c-${kind}-value" class="inp" type="email" inputmode="email" name="value" maxlength="254" autocomplete="email" placeholder="you@example.com" data-ac-value>`;
  return html`<dialog class="pk-dlg ac-dlg ac-contact" id="ac-dlg-contact-${kind}" aria-label="${title}" data-ac-dlg data-ac-contact-dlg="${kind}" data-had-value="${has ? "1" : "0"}" data-title="${title}" data-title-verify="${kind === "mobile" ? "Verify mobile number" : kind === "email" ? "Verify email address" : title}">
<section class="ac-pane" data-ac-pane="gate">
${paneHead("Security check", `ac-c-${kind}-gate-t`, c.gate, "data-ac-gate-msg")}
<div class="pk-dlg-body">
<div class="ac-loading" data-ac-loading role="status"><span class="ac-spin" aria-hidden="true"></span><p>Sending verification code&hellip;<br>This may take a few seconds.</p></div>
<div data-ac-gate-code hidden>
<p class="ac-sent" data-ac-gate-sent aria-live="polite"></p>
${boxes("gate")}
${resendRow("gate", "Resend code")}
</div>
<p class="err" role="alert" data-ac-error="gate" hidden></p>
</div>
<div class="pk-dlg-foot ac-foot"><button class="btn" type="button" data-ac-gate-continue data-ac-busy hidden>Continue</button><button type="button" class="pk-linkbtn" data-ac-close>Cancel</button></div>
</section>
<section class="ac-pane" data-ac-pane="new" hidden>
${paneHead(title, `ac-c-${kind}-new-t`, `We'll confirm this ${kind === "mobile" ? "number" : "address"} before saving it.`, "data-ac-new-msg")}
<div class="pk-dlg-body">
<fieldset class="ac-set"><legend>${c.legend}</legend>
<div class="ac-combo"><label for="ac-c-${kind}-value">${c.label}</label>${input}<span class="ac-combo-div" aria-hidden="true"></span><button type="button" class="ac-combo-btn" data-ac-send data-ac-busy>Send code</button></div>
<p class="err" id="ac-c-${kind}-value-msg" role="alert" data-ac-error="new" hidden></p>
</fieldset>
</div>
<div class="pk-dlg-foot ac-foot"><button type="button" class="pk-linkbtn" data-ac-close>Cancel</button></div>
</section>
<section class="ac-pane" data-ac-pane="verify" hidden>
${paneHead(c.verifyTitle, `ac-c-${kind}-verify-t`, "Enter the 6-digit code sent to your new contact.", "data-ac-verify-msg")}
<div class="pk-dlg-body">
${boxes("verify")}
<p class="err" role="alert" data-ac-error="verify" hidden></p>
${resendRow("verify", "Resend OTP")}
</div>
<div class="pk-dlg-foot ac-foot"><button class="btn" type="button" data-ac-verify data-ac-busy>Verify Code</button><button type="button" class="pk-linkbtn" data-ac-close>Cancel</button></div>
</section>
<section class="ac-pane" data-ac-pane="saving" hidden>
<div class="pk-dlg-body"><div class="ac-loading" role="status"><span class="ac-spin" aria-hidden="true"></span><p>Saving your changes&hellip;</p></div></div>
</section>
</dialog>`;
}

/** A Terms of Use / Privacy Policy row: an unaccepted row has its own Accept (the existing /dashboard/account/legal/ form); an accepted one keeps Accepted and View. */
function legalRow(label: string, path: string, key: "terms" | "privacy", doc: AccountInfo["terms"]): Markup {
  return html`<li class="ac-lg" data-ac-lg><span class="ac-lg-ico">${ICON.doc}</span><div><b>${label}</b><a class="lnk" href="${path}" target="_blank" rel="noopener" data-ac-lg-link>${doc.accepted ? "View" : "Read"}</a></div>
${doc.accepted
  ? html`<span class="badge ok">Accepted</span>`
  : html`<form method="post" action="${LEGAL_PATH}" class="ac-accept" data-ac-accept><input type="hidden" name="document" value="${key}"><input type="hidden" name="version" value="${doc.current_version}"><button class="btn sm" type="submit" data-ac-busy>Accept</button></form>`}</li>`;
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

/** The Santé username (REFLINK-IS-USERNAME, USERNAME-SET-ONCE): read-only once set, with the contact-your-store-owner line; a box and Save only while it is blank. */
function usernameRow(a: AccountInfo, over: AccountOver): Markup {
  if (a.username_locked || a.referral_username) {
    return html`<div class="ac-kv" id="ac-username"><dt>Santé username</dt><dd>${a.referral_username || html`<span class="ac-none">Not set yet</span>`}<p class="ac-ref-help">${USERNAME_LOCKED_LINE}</p></dd></div>`;
  }
  const err = over.username_error ?? "";
  return html`<div class="ac-kv" id="ac-username"><dt><label for="ac-username-in">Santé username</label></dt><dd>
<form method="post" action="${ACCOUNT_USERNAME_PATH}" class="ac-ref-form" data-pp-busy-msg="Saving&hellip;">
<input id="ac-username-in" class="inp${err ? " bad" : ""}" type="text" name="referral_username" value="${over.posted?.referral_username ?? ""}" maxlength="80" autocomplete="off" autocapitalize="none" spellcheck="false" required${err ? html` aria-invalid="true" aria-describedby="ac-username-msg"` : html``}>
${err ? html`<p class="err" id="ac-username-msg" role="alert">${err}</p>` : ""}
<div><button type="submit" class="btn sm inline">Save</button></div>
</form>
<p class="ac-ref-help">${USERNAME_HINT}</p></dd></div>`;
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
<h1 class="sr-only">Account Settings</h1>
${notice ? html`<div class="note info" role="status">${notice}</div>` : ""}
${over.error ? html`<div class="note bad" role="alert">${over.error}</div>` : ""}

<section class="pk-card ac-head" aria-label="Your account">
<div class="ac-col ac-me">
<div class="ac-av-wrap">
<div class="ac-av" id="ac-av">${a.has_avatar ? html`<img src="${AVATAR_PATH}?v=${a.avatar_v || a.member_since || "1"}" alt="" width="88" height="88">` : html`<span aria-hidden="true">${initialsOf(a.member_name)}</span>`}</div>
<input type="file" id="ac-file" accept="image/jpeg,image/png,image/webp" hidden>
</div>
<div class="ac-id">
<h2 class="ac-name">${a.member_name}</h2>
${a.sante_member_id ? html`<p class="ac-line">Sant&eacute; ID: <b>${a.sante_member_id}</b></p>` : ""}
<p class="ac-line"><span class="ac-type ${type}">${type === "distributor" ? "Distributor" : type === "affiliate" ? "Affiliate" : "Member"}</span></p>
${since ? html`<p class="ac-line ac-muted">Member since ${since}</p>` : ""}
</div>
</div>
<div class="ac-col ac-setup">
<p class="ac-eyebrow">Account setup</p>
<p class="ac-pct"><b>${a.setup.percent}%</b> complete</p>
<div class="ac-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${a.setup.percent}" aria-label="Account setup"><span style="width:${a.setup.percent}%"></span></div>
<ul class="ac-checks">
<li class="${a.setup.mobile ? "on" : ""}"><b>Mobile</b> <small>${a.setup.mobile ? "Verified" : "Pending"}</small></li>
<li class="${a.setup.email ? "on" : ""}"><b>Email</b> <small>${a.setup.email ? "Verified" : "Pending"}</small></li>
<li class="${a.setup.agreements ? "on" : ""}"><b>Agreements</b> <small>${a.setup.agreements ? "Accepted" : "Pending"}</small></li>
</ul>
</div>
<div class="ac-col ac-status ${next ? "todo" : "done"}">
${next ? html`<p class="ac-eyebrow">Account setup</p><h3>Continue setup</h3><p>${next.label}.</p><a class="btn sm inline" href="${next.href}"${next.contact ? html` data-ac-contact="${next.contact}"${next.mode ? html` data-ac-mode="${next.mode}"` : ""}` : ""}>Continue</a>`
  : html`<p class="ac-eyebrow">Account complete</p><h3>You&rsquo;re all set</h3><p>Your mobile, email and agreements are done.</p>`}
</div>
</section>

<div class="ac-grid">
<section class="pk-card ac-card" aria-labelledby="ac-t-profile">
${cardHead("Profile Details", "Your name, gender and date of birth.", ICON.person, edit("profile"))}
<dl class="ac-body">
${kv("Full name", a.member_name)}${kv("Gender", GENDER_LABEL[a.gender] ?? "")}${kv("Date of birth", birthLabel(a.birth_date))}
${usernameRow(a, over)}
<div class="ac-kv ac-ref" id="sante-ref" data-ac-ref data-ac-ref-code="${a.sante_ref_code}" data-ac-ref-path="${SANTE_REF_PATH}"><dt>Santé referral code</dt><dd>
<div class="ac-ref-line"><span class="ac-ref-val tnum" data-ac-ref-val>${a.sante_ref_code || html`<span class="ac-none">Not added yet</span>`}</span><button type="button" class="ac-link" data-ac-ref-edit aria-label="${a.sante_ref_code ? "Edit" : "Add"} Santé referral code">${a.sante_ref_code ? "Edit" : "Add"}</button></div>
<div class="ac-ref-form" data-ac-ref-form hidden></div>
<p class="ac-ref-help" data-ac-ref-help>${SANTE_REF_HELP}</p></dd></div>
</dl>
</section>

<section class="pk-card ac-card" aria-labelledby="ac-t-address">
${cardHead("Address", "Where new home orders ship.", ICON.pin, a.address_locked ? undefined : edit("address", addr ? "Edit" : "Add"))}
<dl class="ac-body">
${addr ? html`${kv("Address", addr.landmark ? `${addr.line} (${addr.landmark})` : addr.line, true)}${kv("Barangay", addr.barangay)}${kv("City / Municipality", addr.city)}${kv("Province", addr.province)}${kv("Country", "Philippines")}` : html`<div class="ac-kv wide"><dd><span class="ac-none">No address saved yet.</span></dd></div>`}
</dl>
${a.address_locked ? html`<p class="ac-lock note warn" role="status"><b>Your address cannot be changed right now.</b></p>` : ""}
</section>

<section class="pk-card ac-card" aria-labelledby="ac-t-contact">
${cardHead("Contact & Security", "Your sign-in details.", ICON.lock)}
<div class="ac-rows">
<div class="ac-row"><div class="ac-lbl">Mobile number</div><div class="ac-val">${a.mobile_masked || html`<span class="ac-none">Not set</span>`}</div><div class="ac-act">${state(a.mobile_state === "verified", "Verified", "Not verified")}<button type="button" class="ac-link" data-ac-contact="mobile" aria-haspopup="dialog">Change</button></div></div>
<div class="ac-row"><div class="ac-lbl">Email address</div><div class="ac-val">${a.email_masked || html`<span class="ac-none">Not set</span>`}</div><div class="ac-act">${state(a.email_state === "verified", "Verified", "Not verified")}${a.email_state !== "verified" ? html`<button type="button" class="ac-link" data-ac-contact="email" data-ac-mode="verify" aria-haspopup="dialog">Verify</button>` : ""}<button type="button" class="ac-link" data-ac-contact="email" aria-haspopup="dialog">Change</button></div></div>
<div class="ac-row"><div class="ac-lbl">Alternative email</div><div class="ac-val">${a.alt_email_masked || html`<span class="ac-none">Not added</span>`}</div><div class="ac-act">${a.alt_email_masked ? state(a.alt_email_verified, "Verified", "Not verified") : ""}<button type="button" class="ac-link" data-ac-contact="alt_email" aria-haspopup="dialog">${a.alt_email_masked ? "Change" : "Add"}</button></div></div>
<div class="ac-row"><div class="ac-lbl">Sign-in</div><div class="ac-val">One-time code to your mobile or email</div></div>
</div>
</section>

<section class="pk-card ac-card" id="legal" aria-labelledby="ac-t-legal">
${cardHead("Legal & Agreements", "Review and manage your agreements.", ICON.doc)}
<p class="err ac-lg-err" role="alert" data-ac-lg-err hidden></p>
<ul class="ac-lgs">
${legalRow("Terms of Use", "/terms-and-conditions/", "terms", a.terms)}
${legalRow("Privacy Policy", "/privacy-policy/", "privacy", a.privacy)}
<li class="ac-lg"><span class="ac-lg-ico">${ICON.doc}</span><div><b>Membership Agreement</b>${a.membership_agreement.version ? html`<small>Version ${a.membership_agreement.version}</small>` : ""}${agreementHref ? html`<a class="lnk" href="${agreementHref}" target="_blank" rel="noopener" data-terms-popup>View</a>` : ""}${a.membership_agreement.accepted ? "" : html`<span class="badge pend">Pending</span>`}</div>
${a.membership_agreement.accepted ? html`<span class="badge ok">Accepted</span>` : html`${a.membership_agreement.available && a.membership_agreement.current_version ? html`<form method="post" action="${LEGAL_PATH}" class="ac-accept" data-ac-accept><input type="hidden" name="document" value="membership_agreement"><input type="hidden" name="version" value="${a.membership_agreement.current_version}"><button class="btn sm" type="submit" data-ac-busy>Accept</button></form>` : ""}`}</li>
</ul>
</section>
</div>

${a.has_avatar ? html`<form method="post" action="${AVATAR_PATH}" id="ac-rm-form" hidden><input type="hidden" name="action" value="delete"></form>` : ""}
${profileModal(v)}${addressModal(v)}${contactModal("mobile", a)}${contactModal("email", a)}${contactModal("alt_email", a)}${photoModal(over)}
${termsDialog(agreedVer)}
</div>`;
}
