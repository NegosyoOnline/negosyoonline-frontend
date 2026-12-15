/* Command Center 2f (ClickUp z8uq9m92fv): the Product Information editor of the Command Center is the dash editor (apps/dash/public/assets/js/pim/pim-*.js,
   which is the HQ editor with the dash's own few changes) ported file for file. A copy here differs from its dash file by exactly the changes written below
   and by nothing else: tests/store-pim.test.ts applies them to the dash file and demands the copy is identical, so a later dash fix is either copied over or the test fails.
   An exact-once rule: a dash fix that touches one of these exact lines makes the rule stop matching; change the rule and the copy together. */
import { readFileSync } from "node:fs";
import path from "node:path";

export const HERE = import.meta.dirname;
export const DASH_JS = path.join(HERE, "..", "..", "dash", "public", "assets", "js");
export const PUBLIC_JS = path.join(HERE, "..", "public", "assets", "sante", "js");
export const DASH_PIM_CSS = path.join(HERE, "..", "..", "dash", "public", "assets", "css", "pim.css");
export const PUBLIC_CSS = path.join(HERE, "..", "public", "assets", "sante", "css", "store-pim.css");

/** The editor's own address inside the Command Center (the shell's Product Information item). */
export const PIM_BASE = "/dashboard/command-center/product-information/";

/** The 17 editor scripts, in the dash's load order (pim-dash.js SCRIPTS). The copy of pim-X.js is js/store-pim-X.js. */
export const NAMES = ["pim-wire", "pim-api", "pim-fields", "pim-kit", "pim-controls", "pim-editor", "pim-lists", "pim-screens", "pim-groups", "pim-lib-schema", "pim-lib-screens",
  "pim-lib-thumbs", "pim-lib-media", "pim-lib-links", "pim-review", "pim-preview", "pim-app"];
export const copyName = (n: string): string => `store-${n}.js`;

/* Rules, each of which must match its dash file exactly once. */
/* [from, to, how many times it must match (default 1)] */
export const RULES: Record<string, Array<[string, string] | [string, string, number]>> = {
  /* The dialog is drawn inside the page's own frame (.sms-app carries the colour tokens; a dialog on <body> would have none). */
  "pim-kit": [["document.body.appendChild(overlay);", 'var slot = document.getElementById("pim-dlg-slot"); (slot || document.body).appendChild(overlay);']],
  /* The video file upload (pim-video.js, a tus upload straight to Bunny) needs a connect-src this app does not have: the link dialog stays. */
  /* The editor is a panel of the Command Center page, whose own address is /dashboard/command-center/#product-information: the editor's section and record are NOT the page's path and hash but
     the address's ?pim=<section> and &pimid=<record> (window.NOPimDash.where() and push(), in js/store-pim-dash.js), so the Command Center's hash is never touched. */
  "pim-app": [["location.pathname", "NOPimDash.where().path", 2], ["location.hash", "NOPimDash.where().hash", 3], ['history.pushState(null, "", url)', "NOPimDash.push(url)", 2], ['history.replaceState(null, "", url)', "NOPimDash.push(url, true)"]],
  "pim-lib-media": [["(window.NOPimVideo ? window.NOPimVideo.dialog : videoDialog)", "videoDialog"], ["if (window.NOPimVideo) window.NOPimVideo.tag(r, b); ", ""]],
};

export function transform(name: string, text: string): string {
  let out = text.split('"/product-information/').join(`"${PIM_BASE}`);
  for (const [from, to, times = 1] of RULES[name] ?? []) {
    if (out.split(from).length !== times + 1) throw new Error(`${name}: the allowed difference no longer matches exactly ${times} time(s): ${from}`);
    out = out.split(from).join(to);
  }
  return out;
}
export const dashText = (name: string): string => readFileSync(path.join(DASH_JS, "pim", `${name}.js`), "utf8");
export const copyText = (name: string): string => readFileSync(path.join(PUBLIC_JS, copyName(name)), "utf8");
