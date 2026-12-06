/* The Products (PIM) page's wiring: the fake-data switch is development only, the addresses, the menu entry, and the page's own rules
   (no inline script or style, no host named). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { configScript, pimFakeOn } from "../src/lib/hq-env.mjs";
import { open, settle } from "./page.mjs";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");

test("the fake switch is on only with HQ_PIM_FAKE=1 and never in a production build", () => {
  assert.equal(pimFakeOn({}), false);
  assert.equal(pimFakeOn({ HQ_PIM_FAKE: "0" }), false);
  assert.equal(pimFakeOn({ HQ_PIM_FAKE: "1" }), true);
  assert.equal(pimFakeOn({ HQ_PIM_FAKE: "1", VERCEL_ENV: "preview" }), true);
  assert.equal(pimFakeOn({ HQ_PIM_FAKE: "1", VERCEL_ENV: "production", HQ_STAFF_API_BASE: "https://x.example/staff/v1" }), false);
});

test("config.js carries pimFake only when the switch is on", () => {
  assert.doesNotMatch(configScript({}), /pimFake/);
  assert.match(configScript({ HQ_PIM_FAKE: "1" }), /"pimFake": true/);
  assert.doesNotMatch(configScript({ HQ_PIM_FAKE: "1", VERCEL_ENV: "production", HQ_STAFF_API_BASE: "https://x.example/staff/v1" }), /pimFake/);
});

test("next.config.ts serves the three Products addresses from pim.html and blocks the fake file where it is not allowed", () => {
  const cfg = read("../next.config.ts");
  assert.match(cfg, /"\/products\/", "\/products\/families\/", "\/products\/groups\/", "\/products\/categories\/", "\/products\/review\/", "\/products\/preview\/", \.\.\.pimLibs\.map/);
  assert.match(cfg, /pimLibs = \["ingredients", "topics", "research", "faqs", "distributor", "marketing", "certifications", "media", "links"\]/);
  assert.match(cfg, /destination: "\/pim\.html"/);
  assert.match(cfg, /pimFakeOn\(process\.env\) \? \[\] : \[\{ source: "\/assets\/js\/pim-fake\.js", destination: "\/not-found\.html" \}\]/);
  assert.match(cfg, /source: "\/pim\.html", destination: "\/products\/"/);
});

test("the Products entry is drawn when the fake switch is on, and otherwise only when pim/categories/ answers 200", async () => {
  const draw = async (_unused, status) => {
    const p = open(["hq.js", "menu.js"], { ids: ["side-nav"], pathname: "/products/", answers: (c) => (c.url.endsWith("/pim/categories/") ? [status, { rows: [] }] : [404]) });
    return p;
  };
  assert.match(read("../public/assets/js/menu.js"), /if \(H\.cfg && H\.cfg\.pimFake === true\) drawProducts\(\);/);
  const yes = await draw(false, 200);
  await settle();
  const names = yes.node["side-nav"].children.map((a) => a.textContent);
  assert.deepEqual(names.slice(-2), ["Products", "Settings"]);
  const link = yes.node["side-nav"].children.find((a) => a.textContent === "Products");
  assert.equal(link.getAttribute("href"), "/products/");
  assert.equal(link.getAttribute("aria-current"), "page");
  const no = await draw(false, 404);
  await settle();
  assert.equal(no.node["side-nav"].children.some((a) => a.textContent === "Products"), false);
  assert.equal(yes.calls.filter((c) => c.url.endsWith("/pim/categories/")).length, 1);
});

test("pim.html loads the scripts in dependency order and holds no inline script or style", () => {
  const html = read("../public/pim.html");
  const order = [...html.matchAll(/src="\/assets\/js\/([a-z-]+)\.js/g)].map((m) => m[1]);
  assert.deepEqual(order, ["theme", "config", "hq", "menu", "shell", "finance-common", "pim-wire", "pim-api", "pim-fields", "pim-kit", "pim-controls", "pim-editor", "pim-lists", "pim-screens", "pim-groups", "pim-lib-schema", "pim-lib-screens", "pim-lib-thumbs", "pim-lib-media", "pim-lib-links", "pim-review", "pim-preview", "pim-app"]);
  assert.doesNotMatch(html, /pim-fake/);
  assert.doesNotMatch(html, /\sstyle=|<style|\son[a-z]+=/i);
  assert.match(html, /\/assets\/css\/pim\.css/);
});

test("the scripts set no inline style except the picker's placement, and never use innerHTML", () => {
  for (const f of ["pim-wire", "pim-api", "pim-fake", "pim-fields", "pim-kit", "pim-controls", "pim-editor", "pim-lists", "pim-screens", "pim-groups", "pim-lib-schema", "pim-lib-screens", "pim-lib-thumbs", "pim-lib-media", "pim-lib-links", "pim-review", "pim-preview", "pim-app"]) {
    const js = read("../public/assets/js/" + f + ".js");
    assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/, f);
    assert.doesNotMatch(js, /setAttribute\("style"/, f);
  }
});
