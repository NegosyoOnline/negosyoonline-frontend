/* Two small formatters the member pages share (moved out of the removed shop shell, ClickUp z8uq9mq892). */
import { localMediaOrigin } from "../../lib/local-media.ts";

/** Centavos as TWCinc's pages write them after the peso sign: "1,488.00". */
export function money(centavos: number): string {
  const sign = centavos < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(centavos));
  return `${sign}${Math.floor(abs / 100).toLocaleString("en-US")}.${String(abs % 100).padStart(2, "0")}`;
}

/** A product photo is shown only from the public media store's own https host (the CSP allows no other). Local development
    only: when STOREFRONT_LOCAL_MEDIA_ORIGIN is exactly a loopback http origin, photos under that origin are shown too. */
export function safeImage(url: string, source: Record<string, string | undefined> = process.env): string {
  if (/^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/[^\s"'<>]+$/.test(url)) return url;
  const local = localMediaOrigin(source);
  return local && url.startsWith(`${local}/`) && /^[^\s"'<>]+$/.test(url.slice(local.length + 1)) ? url : "";
}
