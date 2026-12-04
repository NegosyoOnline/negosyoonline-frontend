/* Icons of the Product Information Center detail pages (ClickUp z8uq9mq1uk). The backend sends a token from a fixed set (contract section 1);
   an unknown token draws the leaf. Same stroke weight and size as src/views/sante/icons.ts. The path text is this file's, never a request's. */
import { html, safe, type Markup } from "../../lib/html.ts";

const P: Record<string, string> = {
  leaf: "<path d=\"M5 19.5c0-8.5 5.8-14.3 15-15 0 9-5.8 15-15 15z\"/><path d=\"M5 19.5 13.5 11\"/>",
  sparkle: "<path d=\"M12 3.5 13.6 9 19 10.6 13.6 12.2 12 17.7 10.4 12.2 5 10.6 10.4 9z\"/><path d=\"M18.5 17.5v3M17 19h3\"/>",
  cup: "<path d=\"M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z\"/><path d=\"M16 9.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2M12 3.5v2\"/>",
  heart: "<path d=\"M12 20s-7.5-4.6-7.5-10a4.2 4.2 0 0 1 7.5-2.5A4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z\"/><path d=\"M7 12h3l1.5-2.5 2 4 1.5-1.5H17\"/>",
  pulse: "<path d=\"M12 20s-7.5-4.6-7.5-10a4.2 4.2 0 0 1 7.5-2.5A4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z\"/><path d=\"M7 12h3l1.5-2.5 2 4 1.5-1.5H17\"/>",
  info: "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M12 11v5.5M12 7.6v.2\"/>",
  shield: "<path d=\"M12 3.2 19 6v5.4c0 4.2-2.8 7.4-7 9.4-4.2-2-7-5.2-7-9.4V6z\"/><path d=\"M12 8.5v6M9 11.5h6\"/>",
  "shield-check": "<path d=\"M12 3.2 19 6v5.4c0 4.2-2.8 7.4-7 9.4-4.2-2-7-5.2-7-9.4V6z\"/><path d=\"m9 12 2 2 4-4\"/>",
  drop: "<path d=\"M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z\"/><path d=\"M9.5 14.5a2.6 2.6 0 0 0 2.5 2\"/>",
  kidney: "<path d=\"M9 4.5C5.5 4.5 3.5 8 4.5 12.5c.8 3.6 3 6 5.4 6 1.8 0 2.4-1.5 1.6-3-.8-1.4-.3-2.6 1-3.5-1.3-.9-1.8-2.1-1-3.5.8-1.5.2-3-1.5-3z\"/><path d=\"M15 8c2.4.4 4.5 2.200 4.500 5.200 0 3-2 5.300-4.500 5.800\"/>",
  gut: "<path d=\"M7 5.5h10a3 3 0 0 1 0 6H8a2.500 2.500 0 0 0 0 5h9\"/><path d=\"M17 16.500v3M7 3v2.500\"/>",
  microscope: "<path d=\"M9.500 3.500 14 6l-3 5.500L6.500 9z\"/><path d=\"M12.500 11a4.500 4.500 0 0 1 2 7.500M6 20h12M9 20v-2.500\"/>",
  chat: "<path d=\"M4 6.5A2.5 2.5 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v8a2.500 2.500 0 0 1-2.500 2.500H10l-4.500 3.500V17A2.500 2.500 0 0 1 4 14.500z\"/><path d=\"M8.500 9h7M8.500 12h4\"/>",
  board: "<path d=\"M4 4.500h16M5.500 4.500v9h13v-9M12 13.500v4M8.500 20l3.500-2.500 3.500 2.500\"/>",
  image: "<rect x=\"3.500\" y=\"5\" width=\"17\" height=\"14\" rx=\"2\"/><circle cx=\"9\" cy=\"10\" r=\"1.600\"/><path d=\"m4 17.500 5-5 4 4 2.500-2.500 5 4.500\"/>",
  books: "<path d=\"M4.500 4.500h4v15h-4zM8.500 4.500h4v15h-4zM14 6l3.800-1 3.200 14-3.800 1z\"/>",
  calendar: "<rect x=\"4\" y=\"5.500\" width=\"16\" height=\"14.500\" rx=\"2\"/><path d=\"M8 3.500v4M16 3.500v4M4 10h16\"/>",
  layers: "<path d=\"m12 4 8 4-8 4-8-4z\"/><path d=\"m4 12 8 4 8-4M4 16l8 4 8-4\"/>",
  share: "<circle cx=\"6\" cy=\"12\" r=\"2.300\"/><circle cx=\"17.500\" cy=\"6\" r=\"2.300\"/><circle cx=\"17.500\" cy=\"18\" r=\"2.300\"/><path d=\"m8 11 7.500-4M8 13l7.500 4\"/>",
  download: "<path d=\"M12 4v11M7.500 11 12 15.500 16.500 11M5 19.500h14\"/>",
  external: "<path d=\"M14 4.500h5.500V10M19.500 4.500 11 13M18 14v4a1.500 1.500 0 0 1-1.500 1.500h-10A1.500 1.500 0 0 1 5 18V8a1.500 1.500 0 0 1 1.500-1.500H10\"/>",
  check: "<path d=\"m4.500 12.500 5 5 10-11\"/>",
  arrow: "<path d=\"M4.500 12h15M13.500 6l6 6-6 6\"/>",
  copy: "<rect x=\"8.500\" y=\"8.500\" width=\"11\" height=\"11\" rx=\"2\"/><path d=\"M15.500 8.500v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2\"/>",
  close: "<path d=\"M6 6l12 12M18 6 6 18\"/>",
  play: "<path fill=\"currentColor\" d=\"M8.500 5.500v13l10.500-6.500z\"/>",
  doc: "<path d=\"M6.500 3.500h7.500l4 4v13h-11.500z\"/><path d=\"M14 3.500v4h4M9.500 11h6M9.500 14h6M9.500 17h4\"/>",
};

/** An icon from the token set (or a UI icon of this page). Decorative: hidden from readers. */
export function picIcon(token: string, size = 24): Markup {
  const body = P[token] ?? P.leaf;
  return html`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${safe(body)}</svg>`;
}
