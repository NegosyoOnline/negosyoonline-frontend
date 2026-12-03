/* Retired (ClickUp z8uq9mpqx9): this step page is now a modal on /dashboard/account/, so an old link goes there. */
import { retiredStep } from "../../../../lib/account-flow.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = () => retiredStep();

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
