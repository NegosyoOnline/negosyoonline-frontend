/* Test helpers for the dashboard's copies of the HQ product editor (public/assets/js/pim/, ROPD FE-1 / z8uq9mq892). Opens pim-dash.js and
   the pim scripts in a bare context with a stand-in document (the HQ tests' dom.mjs), the dash API answered by `answers`, and the HQ
   fake-data adapter (pim-fake.js, development sample data, test-only here) switched on, as apps/hq/tests/pim-page.mjs does. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { makeDocument } from "../../hq/tests/dom.mjs";
import { FILES as PIM_FILES, DASH_PIM, HQ_JS } from "./pim-allowed.mjs";

const DASH_JS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "assets", "js");
export const BASE = "http://api.test/v1";
export const SITE = "site_aaaaaaaaaaaaaaaaaaaa";
export const SITE_BASE = BASE + "/sites/" + SITE + "/";
/* The scripts the HQ page loads before pim-app.js (HQ tests/pim-page.mjs FILES), with pim-dash.js for hq.js and finance-common.js. */
export const FILES = ["pim-dash.js", "pim-video.js", ...PIM_FILES.filter((f) => f !== "pim-app.js"), "pim-fake.js"];
const where = (f) => (f === "pim-dash.js" || f === "pim-video.js" ? DASH_JS : f === "pim-fake.js" ? HQ_JS : DASH_PIM);

/* answers(call) gives [status, body], or "offline" for a call that never gets an answer. globals: what a page needs that a bare context lacks. */
export function open(files, { ids = [], pathname = "/product-information/", answers = () => "offline", globals = {}, config = {} } = {}) {
  const doc = makeDocument();
  const node = {};
  for (const id of ids) {
    const n = doc.createElement("div");
    n.setAttribute("id", id);
    n.hidden = true;
    doc.body.appendChild(n);
    node[id] = n;
  }
  const calls = [], heard = {};
  const location = { pathname, hash: "", assigned: null, replaced: null, assign(u) { this.assigned = u; }, replace(u) { this.replaced = u; } };
  const move = (u) => { const at = u.indexOf("#"); location.pathname = at < 0 ? u : u.slice(0, at); location.hash = at < 0 ? "" : u.slice(at); };
  const history = { pushed: [], pushState(s, t, u) { this.pushed.push(u); move(u); }, replaceState(s, t, u) { move(u); } };
  const window = { NO_CONFIG: { apiBase: BASE, siteUrl: "http://www.test", dashUrl: "http://dash.test", ...config }, innerHeight: 800,
    addEventListener(type, fn) { heard[type] = fn; }, removeEventListener(type) { delete heard[type]; } };
  const fetch = (url, opts) => {
    const form = typeof FormData !== "undefined" && opts.body instanceof FormData;
    const call = { url, method: opts.method, credentials: opts.credentials, headers: opts.headers,
      body: form ? opts.body : opts.body ? JSON.parse(opts.body) : undefined };
    calls.push(call);
    const reply = answers(call);
    if (reply === "offline") return Promise.reject(new Error("offline"));
    const [status, body] = reply;
    return Promise.resolve({ ok: status >= 200 && status < 300, status,
      json: () => (body === undefined ? Promise.reject(new Error("no body")) : Promise.resolve(body)),
      blob: () => Promise.resolve(body) });
  };
  const context = vm.createContext({ window, document: doc, location, history, fetch, Intl, console, setTimeout, clearTimeout, FormData, ...globals });
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(where(f), f), "utf8"), context, { filename: f });
  return { doc, node, calls, location, history, heard, window };
}

/* Lets every answered call and what follows it finish. */
export async function settle() {
  for (let i = 0; i < 8; i++) await new Promise((done) => setImmediate(done));
}
export const refused = (code) => ({ error: { code, message: "A message the page does not show." } });

export function pimOpen({ fake = true, answers = () => "offline", ids = [] } = {}) {
  const p = open(FILES, { ids, pathname: "/product-information/", answers });
  p.window.NOPimDash.use(SITE);
  if (fake) p.window.NOHq.cfg.pimFake = true;
  return { ...p, pim: p.window.NOPim, F: p.window.NOFin };
}
export const klass = (root, c) => root.all((n) => n.classList.contains(c));
export const one = (root, c) => klass(root, c)[0];
export const byText = (root, tag, text) => root.all((n) => n.tagName === tag.toUpperCase() && n.textContent === text)[0];
export const plain = (x) => JSON.parse(JSON.stringify(x));
