/* The distributor's Contacts, /dashboard/contacts/ (ClickUp z8uq9mn1rd): contacts, groups, Add contact and the CSV upload. A member without capabilities.sms_marketing goes to Home. */
import { dashGet } from "../../../lib/dashboard-route.ts";
import { contactsPage } from "../../../lib/sms-flow.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => dashGet(request, contactsPage);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
