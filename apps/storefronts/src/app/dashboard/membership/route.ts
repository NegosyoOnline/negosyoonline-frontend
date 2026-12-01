/* The member Membership page is gone (Coach Ed, 2026-12-01): the old URL goes to the member Home. */
import { HOME_PATH } from "../../../views/sante/member.ts";
import { redirect } from "../../../lib/member.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = () => redirect(HOME_PATH);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
