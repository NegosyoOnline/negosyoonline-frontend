/* Referral Links, /dashboard/partnership/referral-links/ (ClickUp z8uq9mq94d): the member's own link to each shareable page, inside the Partnership frame (rank hero and menu).
   Same gate as the other member pages (src/lib/sms-flow.ts): a dead session clears the cookie and goes to the store home; a rejected order goes to My Purchases.
   The links come from the hub's referral link (src/lib/partnership-flow.ts, memberPartnership), so they keep the same host and ?ref=<username>; no hub answer shows the NO_LINK text. */
import { appPromptFor } from "./app-prompt.ts";
import { fetchPack } from "./django.ts";
import { htmlResponse } from "./html.ts";
import { startGate, type Dash } from "./dashboard-flow.ts";
import { PARTNERSHIP_SCRIPT, PARTNERSHIP_STYLE, partnershipFrameData } from "./partnership-flow.ts";
import { chrome, memberDocument } from "../views/sante/member.ts";
import { partnershipFrame, referralLinksContent } from "../views/sante/partnership.ts";

export async function referralLinksPage(d: Dash): Promise<Response> {
  const gate = startGate(d); // the session and the lock reads start together (src/lib/dashboard-flow.ts)
  const s = await gate.session;
  if ("response" in s) return s.response;
  const locked = await gate.lock;
  if (locked) return locked;
  /* The pack on offer decides the link descriptions; no answer reads as the 2-box pack. */
  const [frame, pack] = await Promise.all([partnershipFrameData(d, s.member), fetchPack(d.call.host, d.calls.env, d.calls.fetchImpl, d.calls.log)]);
  const content = partnershipFrame(frame, { page: "partnership-referral-links", active: "referral-links", linked: true, body: referralLinksContent(frame.hub, pack?.contents === "canister_shaker") });
  return htmlResponse(memberDocument(chrome(d.site, d.now, d.member, appPromptFor(d)), {
    title: "Referral Links", member: s.member.full_name, current: "partnership", content, scripts: [PARTNERSHIP_SCRIPT], styles: [PARTNERSHIP_STYLE],
  }));
}
