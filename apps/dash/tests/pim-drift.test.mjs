/* The dashboard's copy of the HQ product editor must not drift from HQ (ROPD FE-1, z8uq9mq892). Every file in public/assets/js/pim/ is the
   HQ file with the allowed differences of pim-allowed.mjs applied, and nothing else; the helpers copied into pim-dash.js are word for word
   the HQ ones. A later fix in apps/hq/public/assets/js/pim-*.js that is not copied over fails here. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { FILES, FILE_RULES, PREFIX, HQ_JS, DASH_PIM, transform, hqText, dashText } from "./pim-allowed.mjs";

const DASH_JS = path.join(DASH_PIM, "..");

test("every dash pim file is the HQ file with only the allowed differences", () => {
  for (const f of FILES) assert.equal(dashText(f), transform(f, hqText(f)), f + " differs from HQ beyond the allowed list");
});

test("the dash has the HQ pim files and no others (never the development sample adapter)", () => {
  const hq = fs.readdirSync(HQ_JS).filter((f) => /^pim-.*\.js$/.test(f) && f !== "pim-fake.js").sort();
  assert.deepEqual([...FILES].sort(), hq, "a new HQ pim file must be added to FILES and copied");
  assert.deepEqual(fs.readdirSync(DASH_PIM).sort(), hq);
  assert.ok(!fs.existsSync(path.join(DASH_PIM, "pim-fake.js")));
});

test("the allowed list is small and explicit: the address prefix, six lines of the page shell and six of the media library and three of the video help", () => {
  assert.deepEqual(PREFIX, ['"/products/', '"/product-information/']);
  assert.deepEqual(Object.keys(FILE_RULES), ["pim-app.js", "pim-lib-media.js", "pim-fields.js"]);
  assert.equal(FILE_RULES["pim-app.js"].length, 6);
  /* pim-api.js is byte for byte the HQ file except the address prefix (it has none): the API base is applied by pim-dash.js. */
  assert.equal(dashText("pim-api.js"), hqText("pim-api.js"));
  assert.equal(dashText("pim-wire.js"), hqText("pim-wire.js"));
  for (const f of FILES) assert.ok(!dashText(f).includes('"/products/'), f + " has no /products/ address left");
});

test("the helpers pim-dash.js copies from the HQ finance-common.js are word for word the HQ ones", () => {
  const hq = fs.readFileSync(path.join(HQ_JS, "finance-common.js"), "utf8"), shim = fs.readFileSync(path.join(DASH_JS, "pim-dash.js"), "utf8");
  const fn = (src, name) => {
    const i = src.indexOf("  function " + name + "(");
    assert.ok(i >= 0, name + " is in the file");
    let d = 0, k = src.indexOf("{", i);
    for (; ; k++) { if (src[k] === "{") d++; else if (src[k] === "}" && !--d) break; }
    return src.slice(i, k + 1);
  };
  for (const name of ["el", "manila", "dayOf", "inside", "combo"]) assert.equal(fn(shim, name), fn(hq, name), name);
});

test("the HQ scripts use only the helpers pim-dash.js provides", () => {
  const shim = fs.readFileSync(path.join(DASH_JS, "pim-dash.js"), "utf8");
  const used = { NOHq: new Set(), NOFin: new Set() };
  for (const f of FILES) {
    const src = hqText(f);
    for (const alias of src.matchAll(/\b(?:var|,)\s+(H|F)\s*=\s*window\.(NOHq|NOFin)\b/g)) {
      for (const m of src.matchAll(new RegExp("\\b" + alias[1] + "\\.([A-Za-z_]+)", "g"))) used[alias[2]].add(m[1]);
    }
    for (const m of src.matchAll(/window\.(NOHq|NOFin)\.([A-Za-z_]+)/g)) used[m[1]].add(m[2]);
  }
  const hqObj = /window\.NOHq = \{(.*)\};/.exec(shim)[1], finObj = /window\.NOFin = \{(.*)\};/.exec(shim)[1];
  const names = (o) => o.split(",").map((x) => x.split(":")[0].trim()).filter(Boolean);
  for (const n of used.NOHq) assert.ok(names(hqObj).includes(n), "NOHq." + n);
  for (const n of used.NOFin) assert.ok(names(finObj).includes(n), "NOFin." + n);
  assert.ok(used.NOHq.size > 0 && used.NOFin.size > 0);
});
