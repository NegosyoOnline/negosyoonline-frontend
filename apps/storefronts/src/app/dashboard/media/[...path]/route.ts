/* Any path under /dashboard/media/ goes to Partnership > Media Library as well (src/lib/media-redirect.ts). */
import { mediaMoved } from "../../../../lib/media-redirect.ts";
import { neutralNotFound } from "../../../../views/neutral.ts";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => mediaMoved(request);

export { neutralNotFound as POST, neutralNotFound as PUT, neutralNotFound as PATCH, neutralNotFound as DELETE, neutralNotFound as OPTIONS };
