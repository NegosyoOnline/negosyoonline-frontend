/* The required Santé form, /dashboard/membership-form/ (ClickUp z8uq9mt9yx, SIGNIN-FORM-BEFORE-EMAIL). Right after the SMS sign-in a member whose paid
   Membership Pack order has no finished Santé registration is held here from every member page, before the Confirm your email step. It is the
   registration card's own form (the same fields, terms tick and popup, and the delivery block only while the backend asks for it) in the
   confirm-email page's card. The mobile was just verified by the SMS sign-in, so there is no mobile check. The wording is the card's own. */
import { html, safe, type Markup } from "../../lib/html.ts";
import type { MobileCheck, RegistrationCard } from "../../lib/pack-api.ts";
import { PANEL_CSS, TERMS_CSS, registrationInline, type PanelErrors, type TermsVersion } from "./pack-member.ts";
import { memberDocument, type Chrome } from "./member.ts";

export const MEMBERSHIP_FORM_PATH = "/dashboard/membership-form/";

const NO_MOBILE: MobileCheck = { pending: false, mobile: "", locked: false, code_sent_to: "", resend_in: 0, attempts_left: 5 };

export type MembershipFormModel = {
  reg: RegistrationCard;
  errors: PanelErrors;
  posted: Record<string, string>;
  terms: TermsVersion | null;
};

const ICON = html`<div class="sc-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></div>`;

export function membershipFormBody(m: MembershipFormModel): Markup {
  const showTerms = m.reg.terms_required && !!m.terms;
  return html`<style>${safe(PANEL_CSS)}${showTerms ? safe(TERMS_CSS) : ""}.mf-card{max-width:560px;text-align:left}.mf-card h1,.mf-card .sc-lead{text-align:center}</style>
<div style="display:flex;justify-content:center"><div class="sc-card mf-card" id="membership-form">
${ICON}
<h1>Santé membership registration</h1>
<p class="sc-lead">${m.reg.line}</p>
${registrationInline(m.reg, NO_MOBILE, m.errors, m.posted, m.terms, MEMBERSHIP_FORM_PATH)}
</div></div>`;
}

const TERMS_SCRIPT = "js/pack-terms-popup.js";

export function membershipFormDocument(v: Chrome, m: MembershipFormModel, member: string): Markup {
  const address = m.reg.needs_address;
  const scripts = ["js/pack-dashboard.js", "js/pack-username-lc.js", "js/pack-select.js", ...(m.reg.terms_required && m.terms ? [TERMS_SCRIPT] : []), ...(address ? ["js/phone-box.js", "js/pack-address.js"] : [])];
  const styles = ["css/pack-select.css", ...(address ? ["css/pack-picker.css"] : []), "css/pack-purchases.css"];
  return memberDocument(v, { title: "Santé membership registration", member, current: "", content: membershipFormBody(m), scripts, styles });
}
