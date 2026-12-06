/* The dash copies of the HQ product editor (public/assets/js/pim/pim-*.js, ROPD FE-1 / z8uq9mq892) differ from the HQ originals
   (apps/hq/public/assets/js/pim-*.js) by exactly the changes written here, and by nothing else. pim-drift.test.mjs applies
   them to the HQ file and demands the dash file is identical, so a later HQ fix is either copied over or the test fails.
   An HQ fix that touches one of these exact lines makes a rule stop matching: change the rule here and the dash file together. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const HQ_JS = path.join(HERE, "..", "..", "hq", "public", "assets", "js");
export const DASH_PIM = path.join(HERE, "..", "public", "assets", "js", "pim");
/* Every HQ pim-*.js except pim-fake.js (the development sample data adapter, never shipped to the dash). Load order is the HQ page's. */
export const FILES = ["pim-wire.js", "pim-api.js", "pim-fields.js", "pim-kit.js", "pim-controls.js", "pim-editor.js", "pim-lists.js", "pim-screens.js", "pim-groups.js",
  "pim-lib-schema.js", "pim-lib-screens.js", "pim-lib-thumbs.js", "pim-lib-media.js", "pim-lib-links.js", "pim-review.js", "pim-preview.js", "pim-app.js"];

/* 1. Every address the editor writes (a link, a route name) lives under /product-information/ in the dash, not /products/ (the HQ page). */
export const PREFIX = ['"/products/', '"/product-information/'];

/* 2. pim-app.js is the page shell. In the dash it is mounted in a dash view: the loading note has its own id (the dash page already has
   #boot), moving between sections is the History API (no page load), the dash route starts it and tells it to let go (start, dirty, clean),
   and the window's hashchange listener is dropped (the dash route sees every change of address). */
export const FILE_RULES = {
  "pim-app.js": [
    ['$ = function (id) { return document.getElementById(id); };', '$ = function (id) { return document.getElementById(id === "boot" ? "pim-boot" : id); };'],
    ['if (path !== location.pathname) { location.assign(url); return; }', 'if (path !== location.pathname) { history.pushState(null, "", url); show(); return; }'],
    ['else location.hash = hash;', 'else { history.pushState(null, "", url); show(); }'],
    ['document.title = s.label + " | NegosyoOnline HQ";', 'document.title = s.label + " | Product Information | NegosyoOnline";'],
    ['  window.addEventListener("hashchange", function () { show(); });\n', ''],
    ['  pim.app = { go: go, show: show, SECTIONS: SECTIONS };\n  start();', '  pim.app = { go: go, show: show, start: start, dirty: function () { return dirty; }, clean: function () { dirty = false; }, SECTIONS: SECTIONS };'],
  ],
};

/* 3. pim-lib-media.js: "Add a video" (z8uq9mqbqk). The dash store owner uploads a video file (js/pim-video.js, dash only: the HQ staff route offers no
   video upload); the HQ screen keeps its paste-a-link dialog. Without window.NOPimVideo the dash file behaves as the HQ one does. */
FILE_RULES["pim-lib-media.js"] = [
    ["For a video, use Add a Bunny video.", "For a video, use Add a video."],
    ["title: \"Add a Bunny video\"", "title: \"Paste a Bunny Stream link\""],
    [" A video file cannot be uploaded here.\";", "\";"],
    ["b.appendChild(el(\"span\", \"small\", r.url)); td.appendChild(b);", "b.appendChild(el(\"span\", \"small\", r.url)); if (window.NOPimVideo) window.NOPimVideo.tag(r, b); td.appendChild(b);"],
    ["\"no-btn no-btn-ghost\", \"Add a Bunny video\");", "\"no-btn no-btn-ghost\", \"Add a video\");"],
    ["vb.addEventListener(\"click\", function () { videoDialog(function ()", "vb.addEventListener(\"click\", function () { (window.NOPimVideo ? window.NOPimVideo.dialog : videoDialog)(function ()"],
];

/* 4. pim-fields.js: the video help (z8uq9mqbqk). In the dash a video is added in the media library with Add a video; HQ keeps its paste text. */
FILE_RULES["pim-fields.js"] = [
  ["help: \"Pick a video from the media library. Add one there with its Bunny Stream embed link.\" }),", "help: \"Pick a video from the media library (add it there with Add a video).\" }),"],
  ["help: \"Pick a video from the media library (added there with its Bunny Stream embed link). It shows on the product page on its own; you don't need to add it under Education videos.\" }),", "help: \"Pick a video from the media library (add it there with Add a video). It shows on the product page on its own; you don't need to add it under Education videos.\" }),"],
  ["t(\"video\", \"Step video\", \"usage\", { type: \"media\", mediaKind: \"video\" })", "t(\"video\", \"Step video\", \"usage\", { type: \"media\", mediaKind: \"video\", help: \"Pick a video from the media library (add it there with Add a video).\" })"],
];

export function transform(file, text) {
  let out = text.split(PREFIX[0]).join(PREFIX[1]);
  for (const [from, to] of FILE_RULES[file] || []) {
    if (out.split(from).length !== 2) throw new Error(file + ": the allowed difference no longer matches exactly once: " + from);
    out = out.replace(from, () => to);
  }
  return out;
}
export const hqText = (f) => fs.readFileSync(path.join(HQ_JS, f), "utf8");
export const dashText = (f) => fs.readFileSync(path.join(DASH_PIM, f), "utf8");
