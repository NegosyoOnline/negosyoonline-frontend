/* /products/: a page of the old TWC team look, gone (ClickUp z8uq9mte7t). The team site answers a permanent redirect to the home; any other site, the neutral 404. */
import { twcMoved } from "../../lib/twc-route.ts";
import { neutralNotFound } from "../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = twcMoved("/");

export {
  neutralNotFound as POST,
  neutralNotFound as PUT,
  neutralNotFound as PATCH,
  neutralNotFound as DELETE,
  neutralNotFound as OPTIONS,
};
