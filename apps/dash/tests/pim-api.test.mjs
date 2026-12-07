/* Ported from apps/hq/tests/pim-api.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* pim-api.js and pim-fake.js: every route in one map, query building, the fake adapter in the shape of NOHq.call, the https-only
   order URL check, and that the fake adapter refuses every order URL (its allowlist is empty, like the real one for now). */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, settle, plain, SITE_BASE } from "./pim-page.mjs";

test("every route is in one ROUTES map and {id} is filled in and encoded", () => {
  const { pim } = pimOpen();
  const api = pim.api;
  assert.equal(api.route("variants"), "pim/variants/");
  assert.equal(api.route("variant", "var_1"), "pim/variants/var_1/");
  assert.equal(api.route("variantDuplicate", "a/b"), "pim/variants/a%2Fb/duplicate/");
  for (const name of Object.keys(api.ROUTES)) assert.match(api.ROUTES[name], /^pim\/[a-z-]+\/(\{id\}\/)?([a-z-]+\/)?$/, name);
  assert.equal(api.query({ q: "a b", status: "", cat: null, n: 1 }), "?q=a%20b&n=1");
  assert.equal(api.query({}), "");
});

test("without pimFake the calls go to the owner API of the site (/sites/{id}/pim/...) through NOHq.call", async () => {
  const seen = [];
  const { pim } = pimOpen({ fake: false, answers: (c) => { seen.push(c.method + " " + c.url); return [200, { rows: [{ id: "x", name: "A" }], next: null }]; } });
  const res = await pim.api.list("families", { q: "ba" });
  assert.equal(res.ok, true);
  assert.deepEqual(seen, ["GET " + SITE_BASE + "pim/families/?q=ba"]);
  assert.equal(res.data.rows.length, 1);
});

test("with pimFake the fake adapter answers, in the shape of NOHq.call, and no network call is made", async () => {
  const { pim, calls } = pimOpen();
  const res = await pim.api.list("variants", {});
  assert.equal(res.ok, true);
  assert.equal(res.data.rows.length, 4);
  assert.ok(res.data.rows.every((r) => /DEV SAMPLE/.test(r.name)));
  assert.equal(calls.length, 0);
  const miss = await pim.api.get("variant", "nope");
  assert.deepEqual([miss.ok, miss.status, miss.code], [false, 404, "not_found"]);
});

test("lists filter by q, status, category and family", async () => {
  const { pim } = pimOpen();
  assert.equal((await pim.api.list("variants", { q: "200 g" })).data.rows.length, 1);
  assert.equal((await pim.api.list("variants", { status: "published" })).data.rows.length, 1);
  assert.equal((await pim.api.list("variants", { category: "cat_2" })).data.rows.length, 1);
  assert.equal((await pim.api.list("variants", { family: "fam_1" })).data.rows.length, 3);
  assert.equal((await pim.api.list("families", { q: "herbal" })).data.rows.length, 1);
  assert.equal((await pim.api.search("ingredients", "stevia")).length, 1);
  assert.equal((await pim.api.search("not-a-library", "x")).length, 0);
});

test("a variant resolves each inheritable field to {value, source}: family, variant or hidden", async () => {
  const { pim } = pimOpen();
  const v = (await pim.api.get("variant", "var_2")).data;
  assert.equal(v.fields.tagline.source, "family");
  assert.equal(v.fields.nutrition_serving.source, "variant");
  assert.equal(v.fields.usage_storage.source, "hidden");
  assert.deepEqual(plain(v.overrides.usage_storage), plain(pim.api.HIDDEN));
  assert.equal(pim.api.inheritedOf(v, "tagline").value, "DEV SAMPLE tagline, not a claim");
  assert.equal(pim.api.inheritedOf(v, "nutrition_serving").known, true);
});

test("reset to inherited is a null for the key in the overrides map (contract S)", async () => {
  const { pim } = pimOpen();
  const saved = (await pim.api.save("variant", "var_2", { overrides: { nutrition_serving: null } })).data;
  assert.equal(saved.fields.nutrition_serving.source, "family");
  assert.equal(Object.prototype.hasOwnProperty.call(saved.overrides, "nutrition_serving"), false);
  assert.equal(saved.fields.usage_storage.source, "hidden");
});

test("the order URL rule is the ruled one: https, partner.mysante.com only, no ref or cart; the page and the fake apply it alike", async () => {
  const { pim } = pimOpen();
  const api = pim.api;
  assert.equal(api.ORDER_HOST, "partner.mysante.com");
  assert.equal(api.ORDER_HINT, "Leave blank: the link is built from the SKU automatically");
  assert.equal(api.checkOrderUrl("https://partner.mysante.com/p/storefront-a?country=PH&cart=premium"), "");
  for (const bad of ["cart=basic", "cart=Premium", "cart", "cart=premium&cart=basic", "cart=premium2"]) assert.match(api.checkOrderUrl("https://partner.mysante.com/p/storefront-a?country=PH&" + bad), /cart parameter/, bad);
  const good = ["", "https://partner.mysante.com/p/storefront-abc123?country=PH", "https://PARTNER.mysante.com/?country=PH", "https://partner.mysante.com/p/storefront-abc?country=PH&utm=1"];
  for (const u of good) { assert.equal(api.checkOrderUrl(u), "", u); assert.equal((await api.save("variant", "var_1", { order_url: u })).ok, true, u); }
  const bad = [["http://partner.mysante.com/x", /secure/], ["https://shop.example/x", /must be on partner\.mysante\.com/], ["https://partner.mysante.com.evil.test/x", /must be on/],
    ["https://partner.mysante.com/p/storefront-a?ref=1", /Leave out ref=\. Each member's own referral code is added automatically\./],
    ["https://partner.mysante.com/p/storefront-a?REF=ABC", /Leave out ref=/], ["https://partner.mysante.com/p/storefront-a?ref=", /Leave out ref=/], ["https://partner.mysante.com/?country=PH&Ref=x", /Leave out ref=/],
    ["https://partner.mysante.com/p/storefront-a?ref", /Leave out ref=/], ["https://partner.mysante.com/?country=PH&cart=9", /cart parameter/], ["ftp://x", /secure/]];
  for (const [u, re] of bad) {
    assert.match(api.checkOrderUrl(u), re, u);
    const res = await api.save("variant", "var_1", { order_url: u });
    assert.deepEqual([res.status, res.code], [422, "validation_error"], u);
    assert.ok(res.fields.order_url, u);
  }
  assert.equal(pim.isHttps("http://x.test"), false);
});

test("create validates the slug and its uniqueness; status changes follow the allowed moves", async () => {
  const { pim } = pimOpen();
  assert.equal((await pim.api.create("family", { name: "X", slug: "Bad Slug" })).fields.slug, "Use lower case letters, numbers and hyphens.");
  assert.equal((await pim.api.create("family", { name: "X", slug: "barley-with-stevia" })).fields.slug, "That slug is already used.");
  const made = await pim.api.create("family", { name: "New family", slug: "new-family", category_id: "cat_1" });
  assert.equal(made.status, 201);
  assert.equal(made.data.status, "draft");
  assert.equal((await pim.api.setStatus("family", made.data.id, "published")).status, 409);
  const pending = await pim.api.setStatus("family", made.data.id, "pending_review");
  assert.equal(pending.data.status, "pending_review");
  assert.equal((await pim.api.setStatus("family", made.data.id, "approved")).data.meta.reviewed_by, "sample.staff");
});

test("duplicate variant and new variant from family make drafts with new slugs; bulk assign adds shared items", async () => {
  const { pim } = pimOpen();
  const dup = (await pim.api.duplicateVariant("var_1")).data;
  assert.equal(dup.status, "draft");
  assert.notEqual(dup.slug, "barley-stevia-10");
  assert.match(dup.name, /^Copy of /);
  const nv = await pim.api.newVariantFromFamily("fam_1", { name: "Another", slug: "another", packaging: "Box" });
  assert.equal(nv.status, 201);
  assert.equal(nv.data.fields.tagline.source, "family");
  assert.equal((await pim.api.newVariantFromFamily("fam_1", { name: "", slug: "" })).status, 422);
  const bulk = await pim.api.bulkAssign(["fam_2"], "ingredient_ids", [{ id: "ing_3", label: "x" }], true);
  assert.equal(bulk.data.changed, 1);
  assert.deepEqual(plain(bulk.data.skipped), []);
  /* written as ids, read expanded with the library's own label */
  assert.deepEqual(plain((await pim.api.get("family", "fam_2")).data.ingredient_ids), [{ id: "ing_3", label: "Sample botanical blend (DEV SAMPLE)" }]);
  await settle();
});
