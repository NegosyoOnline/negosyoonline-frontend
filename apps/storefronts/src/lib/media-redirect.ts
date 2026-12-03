/* The old member Media Library page is gone (ClickUp z8uq9mpu2w): /dashboard/media/ and every path under it go to the Media Library tab of
   the Partnership page, keeping the filters the old address carried (cleaned the same way). Only a served site host answers; any
   other host gets the neutral page, like every dashboard path. */
import { dashGet } from "./dashboard-route.ts";
import { redirect } from "./member.ts";
import { filtersOf, hrefFor } from "../views/sante/media.ts";

export const mediaMoved = (request: Request): Promise<Response> =>
  dashGet(request, async () => redirect(hrefFor(filtersOf(new URL(request.url).searchParams)), 308));
