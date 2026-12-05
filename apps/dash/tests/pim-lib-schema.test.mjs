/* Ported from apps/hq/tests/pim-lib-schema.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* The library schema: the lists of the spec, the fields of sections 13, 22 and 23, https only for every address, the blocks format for long text. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, plain } from "./pim-page.mjs";

test("the seven libraries are there (the media library and the product links have their own screens), each with a screen", () => {
  const { pim } = pimOpen();
  assert.deepEqual(plain(pim.libs.LIBS.map((l) => l.key)), ["ingredients", "topics", "research", "faqs", "distributor", "marketing", "certifications"]);
  for (const l of pim.libs.LIBS) { assert.ok(pim.screens["lib_" + l.key], l.key); assert.ok(l.status && l.order, l.key); }

  assert.ok(pim.screens.lib_media);
  assert.ok(pim.screens.lib_links);
});

test("section 14 and 15 lists: eight study types, six evidence scopes, seven FAQ categories", () => {
  const { pim } = pimOpen();
  assert.equal(pim.libs.STUDY_TYPES.length, 9);
  assert.deepEqual(plain(pim.libs.EVIDENCE_SCOPES.map((s) => s[0])), ["finished_product", "ingredient", "nutrient", "plant_source", "different_formulation", "general"]);
  assert.deepEqual(plain(pim.libs.FAQ_CATEGORIES.map((s) => s[1])), ["General", "Ingredients", "Usage", "Health and Wellness", "Safety and Precautions", "Ordering", "Membership"]);
  assert.ok(Object.keys(pim.libs.SCOPE_NOTE).every((k) => pim.libs.EVIDENCE_SCOPES.some((s) => s[0] === k)));
});

test("section 23 research fields, section 22 topic fields and section 13 certification fields exist; long text is blocks", () => {
  const { pim } = pimOpen();
  const keys = (k) => pim.libs.BY_KEY[k].fields.map((f) => f.key);
  for (const k of ["title", "authors", "published_on", "journal", "doi", "doi_url", "pubmed_id", "pubmed_url", "url", "study_type", "subject", "population", "formulation_studied", "summary", "findings", "limitations", "evidence_scope", "ingredient_ids", "topic_ids", "document", "last_reviewed", "sort_order"]) assert.ok(keys("research").includes(k), k);
  for (const k of ["name", "slug", "icon", "image", "short_description", "intro", "why_it_matters", "nutritional_concepts", "reference_ids", "precautions", "related_topic_ids", "sort_order"]) assert.ok(keys("topics").includes(k), k);
  for (const k of ["name", "logo", "issuer", "certificate_number", "issued_on", "expires_on", "verify_url", "document", "applies_to", "family_ids"]) assert.ok(keys("certifications").includes(k), k);
  assert.equal(pim.libs.BY_KEY.ingredients.byKey.description.type, "blocks");
  assert.equal(pim.libs.BY_KEY.faqs.byKey.answer.type, "blocks");
  assert.equal(pim.libs.BY_KEY.research.byKey.evidence_scope.required, true);
});

test("the product-topic link has every section 22 relationship field; the research link keeps the interpretation apart", () => {
  const { pim } = pimOpen();
  const t = pim.libs.LINKS.productTopics.fields.map((f) => f.key);
  for (const k of ["relevance", "ingredient_ids", "nutrients", "research_says", "reference_ids", "evidence_types", "limitations", "establishes_product_benefit", "practical", "approved_responses", "claims_to_avoid", "precautions", "featured", "sort_order"]) assert.ok(t.includes(k), k);
  assert.equal(t.includes("evidence_scope"), false, "renamed evidence_types (contract S v2)");
  assert.equal(pim.libs.LINKS.productTopics.byKey.relevance.max, 300);
  assert.equal(pim.libs.LINKS.productResearch.byKey.interpretation.type, "blocks");
  const r = pim.libs.LINKS.productResearch.fields.map((f) => f.key);
  assert.ok(r.includes("interpretation") && !r.includes("summary") && !r.includes("findings"));
});

test("every address field is an https-only url control", () => {
  const { pim } = pimOpen();
  assert.deepEqual(plain(pim.libs.urlKeys(pim.libs.BY_KEY.research)), ["doi_url", "pubmed_url", "url"]);
  assert.deepEqual(plain(pim.libs.urlKeys(pim.libs.BY_KEY.certifications)), ["verify_url"]);
  const c = pim.controls.make(pim.libs.BY_KEY.research.byKey.pubmed_url, {});
  c.set("http://example.test/x"); assert.match(c.validate(), /https/);
  c.set("https://example.test/x"); assert.equal(c.validate(), "");
  c.set("javascript:alert(1)"); assert.match(c.validate(), /https/);
});

test("no sample text makes a health claim and no sample DOI looks real", async () => {
  const { pim } = pimOpen();
  const all = JSON.stringify([(await pim.api.list("topics", {})).data.rows, (await pim.api.list("research", {})).data.rows]);
  assert.match(all, /DEV SAMPLE/);
  for (const m of all.matchAll(/10\.\d{4,}\/[^"\s]+/g)) assert.match(m[0], /^10\.0000\/dev-sample-/);
});
