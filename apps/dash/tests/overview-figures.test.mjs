/* Overview figures (ClickUp z8uq9muqqw), dash side: after the setup read names the first site, load() reads GET /sites/{id}/overview/ through D.call and draws data.kpis.
   Any failure (403 billing-only, 404, a network error, a bad shape) keeps today's empty Overview. Only the pure reader and its wiring are tested here. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { load, answer } from "./load.mjs";

const DASH = fs.readFileSync(new URL("../public/assets/js/dashboard.js", import.meta.url), "utf8");
const HTML = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const { window } = load(["app.js", "dashboard.js"], { config: { apiBase: "http://api.test/v1", siteUrl: "http://www.test" },
  fetch: answer(401, { error: { code: "unauthenticated", message: "Sign in to continue." } }) });
const U = window.NOOnboarding.util, ID = "site_0123456789abcdefghjk";
const plain = (v) => JSON.parse(JSON.stringify(v));
const setup = (first) => ({ ok: true, status: 200, data: { state: "in_progress", first_site: first } });
function caller(reply) { const calls = []; return { calls, call: (m, p, b, quiet) => { calls.push([m, p, b, quiet]); return reply(); } }; }
const KPIS = { verified_sales: { amount: 1200, change_pct: null }, traffic: null };

test("overviewRead asks GET /sites/{id}/overview/ once and returns the kpis object", async () => {
  const c = caller(() => Promise.resolve({ ok: true, status: 200, data: { kpis: KPIS } }));
  const k = await U.overviewRead(setup({ id: ID }), c.call);
  assert.deepEqual(plain(k), KPIS);
  assert.deepEqual(plain(c.calls), [["GET", "/sites/" + ID + "/overview/", null, true]]);
});

test("overviewRead returns null without a call when there is no usable site, and on every failure", async () => {
  for (const st of [{ ok: false, status: 500, data: {} }, setup(null), setup({}), setup({ id: "" }), setup({ id: ID, deleted: true }), setup({ id: 7 })]) {
    const c = caller(() => { throw new Error("must not be called"); });
    assert.equal(await U.overviewRead(st, c.call), null);
    assert.equal(c.calls.length, 0);
  }
  for (const r of [() => Promise.resolve({ ok: false, status: 403, data: { code: "billing_only" } }), () => Promise.resolve({ ok: false, status: 404, data: {} }),
    () => Promise.resolve({ ok: false, status: 0, data: {} }), () => Promise.resolve({ ok: true, status: 200, data: {} }), () => Promise.resolve({ ok: true, status: 200, data: { kpis: "x" } }),
    () => Promise.resolve({ ok: true, status: 200, data: { kpis: null } }), () => Promise.resolve(undefined), () => Promise.reject(new Error("down")), () => { throw new Error("sync"); }]) {
    assert.equal(await U.overviewRead(setup({ id: ID }), caller(r).call), null);
  }
});

test("wiring: load() reads the overview after the setup read, stores it on lastDash.data.kpis, and render() draws data.kpis; the script version is bumped", () => {
  assert.match(DASH, /loadReferral\(st\)\.then\(function \(\) \{ return overviewRead\(st, callD\)/);
  assert.match(DASH, /lastDash\.data\.kpis = /);
  assert.match(DASH, /var k = obj\(data\.kpis\)/);
  assert.match(DASH, /call\("GET", "\/sites\/" \+ encodeURIComponent\(first\.id\) \+ "\/overview\/", null, true\)/);
  assert.match(HTML, /dashboard\.js\?v=20261216ov1/);
});
