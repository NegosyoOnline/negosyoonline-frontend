/* /dashboard/media/ no longer has a page of its own: it goes to Partnership > Media Library (src/lib/media-redirect.ts). */
import { mediaMoved } from "../../../lib/media-redirect.ts";
import { neutralNotFound } from "../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => mediaMoved(request);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
