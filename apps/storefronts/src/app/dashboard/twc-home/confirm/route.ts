/* "I already added it" of the TWC Home Screen popup, /dashboard/twc-home/confirm/ (ClickUp z8uq9mwzz3). Same-origin post, JSON answer; also the silent confirm of a Home Screen (standalone) visit. */
import { twcHomeConfirmPost } from "../../../../lib/app-prompt.ts";
import { dashPost } from "../../../../lib/dashboard-route.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => dashPost(request, (d) => twcHomeConfirmPost(d));

export { neutralNotFound as GET, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
