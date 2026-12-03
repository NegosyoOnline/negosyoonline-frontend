/* The member's own photo: GET sends it on to this member only, POST saves a cropped photo or removes it, /dashboard/account/avatar/ (ClickUp z8uq9mpgyw). */
import { avatarGet, avatarPost } from "../../../../lib/account-flow.ts";
import { dashGet, dashPost } from "../../../../lib/dashboard-route.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, avatarGet);
export const POST = (request: Request) => dashPost(request, avatarPost);

export { neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
