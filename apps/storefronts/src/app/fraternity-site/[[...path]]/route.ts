/* The fraternity portal's internal tree (ClickUp z8uq9n1f7z). Visitors reach it only through the host-matched rewrites in
   next.config.ts; asked for by name on any other host it answers 404 (src/lib/fraternity/router.ts). */
import { handle } from "../../../lib/fraternity/router.ts";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ path?: string[] }> };

async function serve(request: Request, context: Context): Promise<Response> {
  return handle(request, (await context.params).path ?? []);
}

export { serve as GET, serve as HEAD, serve as POST, serve as PUT, serve as PATCH, serve as DELETE, serve as OPTIONS };
