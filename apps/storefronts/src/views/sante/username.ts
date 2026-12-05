/* The "Your final Santé username" page, /dashboard/username/ (ClickUp z8uq9mq7x3, USERNAME-FINAL-AT-ONBOARDING).
   A claimed Legacy distributor who claimed before the claim asked for a username lands here once, from any member page (src/lib/dashboard-flow.ts),
   confirms the name in their referral link (kept or replaced) and goes on to the dashboard. It looks like the claim card, under the signed-in dashboard header (the member is signed in; no Login button, no basket). */
import { html, type Markup } from "../../lib/html.ts";
import { USERNAME_PATH, memberDocument, type Chrome } from "./member.ts";

export type UsernameModel = { value: string; error: string };

export function usernameBody(m: UsernameModel): Markup {
  return html`<div style="display:flex;justify-content:center"><div class="sc-card">
<div class="sc-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/></svg></div>
<h1>Your final Sant&eacute; username</h1>
<p class="sc-lead">This is the username in your referral link. Keep the one shown or type a new one. Later, only your store owner can change it.</p>
<form method="post" action="${USERNAME_PATH}" data-pp-busy-msg="Saving&hellip;">
<div class="fld"><label for="username">Santé username</label><div class="sc-phone${m.error ? " bad" : ""}"><input id="username" class="sc-phone-input" type="text" name="username" value="${m.value}" maxlength="80" autocomplete="off" autocapitalize="none" spellcheck="false" required${m.error ? html` aria-invalid="true" aria-describedby="username-msg"` : html``}></div>${m.error ? html`<p class="err" id="username-msg" role="alert">${m.error}</p>` : ""}</div>
<button class="btn" type="submit" data-pp-busy-label="Saving&hellip;">Continue</button>
</form>
</div></div>`;
}

export function usernameDocument(v: Chrome, m: UsernameModel, member = ""): Markup {
  return memberDocument(v, { title: "Your final Santé username", member, current: "", content: usernameBody(m), scripts: ["js/pack-busy.js"] });
}
