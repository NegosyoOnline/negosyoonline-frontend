/* /products/: a TWC team site page (ClickUp z8uq9mte7t). Any other site, or a page whose content is not in yet, gets the neutral 404. */
import { twcRoute } from "../../lib/twc-route.ts";
import { neutralNotFound } from "../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = twcRoute("products");

export {
  neutralNotFound as POST,
  neutralNotFound as PUT,
  neutralNotFound as PATCH,
  neutralNotFound as DELETE,
  neutralNotFound as OPTIONS,
};
