/* The combined Inbox page, run with the real page scripts in a vm over tests/dom.mjs: shared by the screen tests (ClickUp z8uq9n1kk7). The proxy is faked:
   `routes` maps "METHOD rest" (the path after /dashboard/store/api/, without the query) to a list of answers, the last one repeating. All data is made up. */
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante", "js");
export const tick = async () => { for (let i = 0; i < 25; i++) await new Promise((r) => setImmediate(r)); };

export function page({ scripts, routes = {}, search = "", hash = "", extra = {}, globals = {}, combined = true }) {
  const document = makeDocument();
  const el = (tag, attrs, parent) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.appendChild(n); return n; };
  const app = el("div", { id: "pp-dash-store-inbox", class: "sms-app so-inbox", ...(combined ? { "data-combined": "1" } : {}) }, document.body);
  const view = el("section", { id: "view-inbox" }, app);
  el("div", { id: "ib-root" }, view);
  el("p", { id: "ib-live" }, view);
  el("div", { id: "cb-tools" }, document.body);
  const calls = [], opened = [], stored = [], logged = [], windowListeners = {};
  const location = { pathname: "/dashboard/partnership/store-inbox/", search, hash, assign: (u) => opened.push(u), replace: (u) => opened.push("replace:" + u) };
  const history = { state: null, replaceState(state, title, url) { const u = new URL(url, "https://x.test"); location.pathname = u.pathname; location.search = u.search; location.hash = u.hash; } };
  const fetch = (url, opts) => {
    const rest = url.replace("/dashboard/store/api/", "");
    const body = opts.body === undefined ? undefined : typeof opts.body === "string" ? JSON.parse(opts.body) : opts.body;
    calls.push({ method: opts.method, rest, body });
    const list = routes[`${opts.method} ${rest.split("?")[0]}`];
    if (!list) return Promise.reject(new Error("unexpected " + opts.method + " " + rest));
    const reply = list.length > 1 ? list.shift() : list[0];
    if (reply === "offline") return Promise.reject(new Error("offline"));
    const status = reply.status ?? 200;
    return Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(reply.body ?? {}) });
  };
  const storage = { setItem: (k, v) => stored.push([k, v]), getItem: () => null, removeItem() {} };
  const log = (...a) => logged.push(a);
  /** @type {any} */
  const window = { addEventListener: (t, fn) => { (windowListeners[t] = windowListeners[t] || []).push(fn); }, location, history, localStorage: storage, sessionStorage: storage, ...extra };
  const context = vm.createContext({
    window, document, location, history, fetch, localStorage: storage, sessionStorage: storage, console: { log, warn: log, error: log, info: log },
    setTimeout: (fn, ms) => { const t = setTimeout(fn, ms); t.unref(); return t; }, clearTimeout, setInterval: (fn, ms) => { const t = setInterval(fn, ms); t.unref(); return t; }, clearInterval, URLSearchParams, Promise, Intl,
    CustomEvent: class { constructor(type) { this.type = type; } }, Event: class { constructor(type) { this.type = type; } },
    FormData, File, ...globals,
  });
  document.dispatchEvent = (e) => { document.fire(e.type); return true; };
  window.document = document;
  document.querySelector = () => null;
  for (const f of scripts) vm.runInContext(readFileSync(path.join(PUBLIC, f), "utf8"), context, { filename: f });
  const byId = (id) => document.getElementById(id);
  const text = () => byId("view-inbox").textContent;
  const buttons = () => app.all((n) => n.tagName === "BUTTON");
  const button = (label) => buttons().find((b) => (b.getAttribute("aria-label") || b.textContent) === label);
  const press = async (label) => { const b = button(label); if (!b) throw new Error("no button " + label); b.fire("click"); await tick(); };
  const hashchange = async (h) => { location.hash = h; (windowListeners.hashchange || []).forEach((fn) => fn()); await tick(); };
  return { window, document, app, calls, opened, stored, logged, location, byId, text, button, buttons, press, hashchange };
}
