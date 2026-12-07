/* Display groups, the dashboard copy of hq/tests/pim-groups.test.mjs (z8uq9mqc4e, SANTE contract v1, kind `groups`): the API routes, the real transport through pim-wire.js, the fake adapter's checks,
   the editor's own checks (duplicate combination, missing value, default must be a member), the mapping of the API's field errors, the
   list screen, and a Flavor + Pack Size group with one combination that has no product. */
import test from "node:test";
import assert from "node:assert/strict";
import { pimOpen, klass, one, settle, plain } from "./pim-page.mjs";

const PRODUCTS = "/product-information/";
const group = (over = {}) => ({ title: "Flavor and pack", slug: "flavor-pack", description: "", category_id: "cat_1", order: 5,
  option_groups: [{ key: "flavor", label: "Flavor", values: [{ key: "original", label: "Original" }, { key: "stevia", label: "With Stevia" }] },
    { key: "pack", label: "Pack Size", values: [{ key: "10", label: "10 sachets" }, { key: "30", label: "30 sachets" }] }],
  items: [{ variant_id: "var_1", options: { flavor: "original", pack: "10" }, order: 1 }, { variant_id: "var_2", options: { flavor: "original", pack: "30" }, order: 2 },
    { variant_id: "var_3", options: { flavor: "stevia", pack: "10" }, order: 3 }], default_variant_id: "var_1", ...over });

const typeIn = (n, v) => { n.value = v; n.fire("input"); n.fire("change"); };
const byLabel = (root, label) => root.all((n) => n.tagName === "INPUT" && n.getAttribute("aria-label") === label)[0];
const button = (root, label) => root.all((n) => n.tagName === "BUTTON" && (n.textContent === label || n.getAttribute("aria-label") === label))[0];
/* drives a house dropdown inside `cell`: open it and click the option with these words */
function choose(cell, words) {
  klass(cell, "fin-combo-box")[0].click();
  const opt = klass(cell, "fin-combo-opt").find((o) => o.textContent === words);
  assert.ok(opt, "an option " + words);
  opt.click();
}
const memberRows = (ed) => klass(ed.el, "pim-table")[0].all((n) => n.tagName === "TR" && !n.classList.contains("pim-grp-errrow")).slice(1);
async function openGroup(p, id, extra = {}) {
  const rec = id ? (await p.pim.api.get("group", id)).data : undefined;
  const cats = [["", "No category"], ["cat_1", "Nutrition drinks"], ["cat_2", "Daily supplements"]];
  const saved = [];
  const ed = p.pim.groups.open({ record: rec, categories: cats, onSaved: (r, created) => saved.push([r.id, created]), ...extra });
  p.doc.body.appendChild(ed.el);
  return { ed, saved, rec };
}

test("the group routes are in the one ROUTES map and the kind answers like the others", () => {
  const { pim } = pimOpen();
  assert.equal(pim.api.route("groups"), "pim/groups/");
  assert.equal(pim.api.route("group", "7"), "pim/groups/7/");
  assert.equal(pim.api.route("groupStatus", "7"), "pim/groups/7/status/");
  assert.ok(pim.api.REVIEW_TYPES.some((t) => t.key === "groups"), "a pending group is in the review queue");
});

test("the real transport speaks the contract: a list, a record with string ids, a create and a status move", async () => {
  const seen = [];
  const rec = { id: 7, slug: "g", title: "G", description: "", category_id: 3, order: 2, status: "draft", created_at: "2026-12-06T01:00:00Z", created_by: "a@b.c", updated_at: "2026-12-06T01:00:00Z", updated_by: "a@b.c",
    option_groups: [{ key: "pack", label: "Pack", values: [{ key: "a", label: "A" }] }], items: [{ variant_id: 11, sku: "S1", name: "N", variant_label: "L", options: { pack: "a" }, order: 1 }], default_variant_id: 11 };
  const { pim } = pimOpen({ fake: false, answers: (c) => { seen.push(c.method + " " + c.url + (c.body ? " " + JSON.stringify(c.body) : "")); return c.url.includes("?q=") ? [200, { rows: [{ ...rec, item_count: 1 }], next: null }] : c.method === "POST" && !c.url.endsWith("status/") ? [201, rec] : [200, rec]; } });
  const list = await pim.api.list("groups", { q: "g", status: "draft" });
  assert.equal(seen[0], "GET http://api.test/v1/sites/site_aaaaaaaaaaaaaaaaaaaa/pim/groups/?q=g&status=draft");
  assert.deepEqual(plain(list.data.rows[0]), plain({ ...list.data.rows[0], id: "7", title: "G", name: "G", category_id: "3", item_count: 1 }));
  const got = (await pim.api.get("group", "7")).data;
  assert.equal(got.default_variant_id, "11"); assert.equal(got.items[0].variant_id, "11"); assert.equal(got.meta.created_by, "a@b.c");
  await pim.api.create("group", { ...group(), items: [{ variant_id: "11", sku: "echo", name: "echo", options: { pack: "a" }, order: 1 }], default_variant_id: "11", category_id: "3", order: "" });
  const sent = JSON.parse(seen[2].slice(seen[2].indexOf("{")));
  assert.equal(seen[2].split(" ")[0], "POST");
  assert.deepEqual(sent.items, [{ variant_id: 11, options: { pack: "a" }, order: 1 }], "the echoes are not sent, ids are numbers");
  assert.equal(sent.default_variant_id, 11); assert.equal(sent.category_id, 3); assert.equal("order" in sent, false);
  await pim.api.setStatus("group", "7", "pending_review");
  assert.equal(seen[3], 'POST http://api.test/v1/sites/site_aaaaaaaaaaaaaaaaaaaa/pim/groups/7/status/ {"status":"pending_review"}');
});

test("a field error from the API is kept as it is keyed", async () => {
  const { pim } = pimOpen({ fake: false, answers: () => [422, { error: { code: "validation_error", message: "No.", fields: { items: "Duplicate combination", "items.1.options": "x", slug: "Taken" } } }] });
  const res = await pim.api.save("group", "7", group());
  assert.equal(res.ok, false);
  assert.deepEqual(Object.keys(res.fields), ["items", "items.1.options", "slug"]);
});

test("the fake adapter lists, filters and reads groups, and moves them through the workflow", async () => {
  const { pim } = pimOpen();
  const all = (await pim.api.list("groups", {})).data.rows;
  assert.equal(all.length, 1);
  assert.deepEqual(plain(Object.keys(all[0]).sort()), plain(["category_id", "category_name", "has_unpublished_changes", "id", "item_count", "slug", "status", "title", "updated_at"].sort()));
  assert.equal(all[0].item_count, 2);
  assert.equal((await pim.api.list("groups", { q: "barley" })).data.rows.length, 1);
  assert.equal((await pim.api.list("groups", { q: "zzz" })).data.rows.length, 0);
  assert.equal((await pim.api.list("groups", { status: "published" })).data.rows.length, 0);
  assert.equal((await pim.api.list("groups", { category: "cat_2" })).data.rows.length, 0);
  const rec = (await pim.api.get("group", "grp_1")).data;
  assert.deepEqual(plain(rec.items.map((i) => [i.variant_id, i.sku, i.options])), [["var_1", "SMP-010", { pack: "10" }], ["var_2", "SMP-030", { pack: "30" }]]);
  assert.equal((await pim.api.setStatus("group", "grp_1", "published")).status, 409);
  const moved = await pim.api.setStatus("group", "grp_1", "pending_review");
  assert.equal(moved.data.status, "pending_review");
  assert.equal((await pim.api.get("variant", "var_1")).data.group.id, "grp_1", "a variant answers the group it is in");
  assert.equal((await pim.api.get("variant", "var_3")).data.group, null);
});

test("the fake adapter makes the checks of the contract, keyed by field", async () => {
  const { pim } = pimOpen();
  const bad = async (over, key, re) => { const r = await pim.api.create("group", group(over)); assert.equal(r.status, 422, key); assert.match(r.fields[key], re, key); };
  await bad({ items: [{ variant_id: "var_3", options: { flavor: "original", pack: "10" } }, { variant_id: "var_4", options: { flavor: "original", pack: "10" } }] }, "items", /combination/);
  await bad({ items: [{ variant_id: "var_3", options: { flavor: "original" } }] }, "items", /missing/);
  await bad({ items: [{ variant_id: "var_3", options: { flavor: "original", pack: "99" } }] }, "items", /not a value/);
  await bad({ items: [{ variant_id: "var_1", options: { flavor: "original", pack: "10" } }] }, "items", /already in the group Sample barley packs/);
  await bad({ default_variant_id: "var_4" }, "default_variant_id", /member/);
  await bad({ slug: "sample-barley-packs" }, "slug", /already used/);
  await bad({ title: "" }, "title", /title/);
  const ok = await pim.api.create("group", group({ items: [{ variant_id: "var_3", options: { flavor: "stevia", pack: "10" } }], default_variant_id: "var_3" }));
  assert.equal(ok.status, 201);
});

test("check(): the checks alone", () => {
  const { pim } = pimOpen();
  const check = pim.groups.check;
  assert.equal(check(group()).ok, true, "a Flavor + Pack Size group with one combination missing is valid");
  const dup = check(group({ items: [...group().items, { variant_id: "var_4", options: { flavor: "original", pack: "10" } }] }));
  assert.deepEqual(plain(Object.keys(dup.rows)), ["3"]); assert.match(dup.rows[3], /Same combination as row 1/); assert.match(dup.fields.items, /^Row 4:/);
  const missing = check(group({ items: [{ variant_id: "var_1", options: { flavor: "original" } }] }));
  assert.match(missing.rows[0], /Choose a value for Pack Size/);
  assert.match(check(group({ default_variant_id: "var_9" })).fields.default_variant_id, /must be one of the members/);
  assert.match(check(group({ items: [{ variant_id: "var_1", options: { flavor: "x", pack: "10" } }] })).rows[0], /x is not a value of Flavor/);
  assert.match(check(group({ items: [group().items[0], group().items[0]] })).rows[1], /already a member/);
  assert.match(check(group({ title: " ", slug: "Bad Slug" })).fields.slug, /lower case/);
  assert.match(check(group({ option_groups: [{ key: "a", label: "A", values: [] }] })).fields.option_groups, /at least one value/);
  assert.match(check(group({ option_groups: [{ key: "a", label: "A", values: [{ key: "x", label: "X" }] }, { key: "a", label: "B", values: [{ key: "y", label: "Y" }] }], items: [] })).fields.option_groups, /key a/);
  assert.equal(check(group({ default_variant_id: "" })).ok, true, "an automatic default is allowed");
});

test("the editor opens a saved group: details, options, member rows with one dropdown per option, and the default", async () => {
  const p = pimOpen();
  const { ed } = await openGroup(p, "grp_1");
  assert.equal(ed.ctl.title.get(), "Sample barley packs (DEV SAMPLE)");
  assert.equal(ed.ctl.category_id.get(), "cat_1");
  assert.equal(ed.optionGroups().length, 1);
  const rows = memberRows(ed);
  assert.equal(rows.length, 2);
  assert.match(rows[0].textContent, /Barley with stevia, 10 sachets.*SKU SMP-010/);
  assert.equal(klass(rows[0], "fin-combo").length, 1, "one dropdown for the one option");
  assert.equal(ed.defaultControl().get(), "var_1");
  assert.equal(one(ed.el, "pim-bar") != null, true, "the editorial bar is there for a saved group");
  assert.deepEqual(plain(ed.payload().items), [{ variant_id: "var_1", options: { pack: "10" }, order: 1 }, { variant_id: "var_2", options: { pack: "30" }, order: 2 }]);
});

test("a Flavor + Pack Size group with one unavailable combination is built in the editor and saved", async () => {
  const p = pimOpen();
  /* the sample group holds var_1 and var_2: a product is in one group only, so it lets them go first */
  assert.equal((await p.pim.api.save("group", "grp_1", { items: [], default_variant_id: "" })).ok, true);
  const { ed, saved } = await openGroup(p);
  typeIn(ed.ctl.title.input, "Santé Barley Canisters");
  assert.equal(ed.ctl.slug.get(), "sante-barley-canisters", "the slug follows the title of a new group");
  /* Flavor: original, stevia */
  button(ed.el, "Add option group").click();
  typeIn(byLabel(ed.el, "Option group 1 label"), "Flavor"); typeIn(byLabel(ed.el, "Option group 1 key"), "flavor");
  typeIn(byLabel(ed.el, "Option group 1, value 1 label"), "Original"); typeIn(byLabel(ed.el, "Option group 1, value 1 key"), "original");
  button(ed.el, "Add value").click();
  typeIn(byLabel(ed.el, "Option group 1, value 2 label"), "With Stevia"); typeIn(byLabel(ed.el, "Option group 1, value 2 key"), "stevia");
  /* Pack Size: 10, 30 */
  button(ed.el, "Add option group").click();
  typeIn(byLabel(ed.el, "Option group 2 label"), "Pack Size"); typeIn(byLabel(ed.el, "Option group 2 key"), "pack");
  typeIn(byLabel(ed.el, "Option group 2, value 1 label"), "10 sachets"); typeIn(byLabel(ed.el, "Option group 2, value 1 key"), "10");
  ed.el.all((n) => n.tagName === "BUTTON" && n.textContent === "Add value").pop().click();
  typeIn(byLabel(ed.el, "Option group 2, value 2 label"), "30 sachets"); typeIn(byLabel(ed.el, "Option group 2, value 2 key"), "30");
  /* members: three of the four combinations */
  [["var_1", "Original", "10 sachets"], ["var_2", "Original", "30 sachets"], ["var_3", "With Stevia", "10 sachets"]].forEach(([id, flavor, pack], i) => {
    assert.equal(ed.addVariant({ id, name: "Product " + id, sku: "S" + id }), true);
    const cells = memberRows(ed)[i].children;
    assert.equal(cells.length, 5);
    choose(cells[2], flavor); choose(cells[3], pack);
  });
  assert.equal(ed.addVariant({ id: "var_3", name: "again" }), false, "a product is not added twice");
  assert.equal(memberRows(ed).length, 3);
  const dflt = ed.defaultControl();
  choose(dflt.el, "Product var_1 (Svar_1)");
  assert.equal(ed.payload().default_variant_id, "var_1");
  const done = await ed.save();
  assert.ok(done && done.id, "saved: " + ed.errors.general.textContent + ed.errors.items.textContent);
  assert.deepEqual(plain(saved), [[done.id, true]]);
  const back = (await p.pim.api.get("group", done.id)).data;
  assert.equal(back.items.length, 3);
  const combos = back.items.map((i) => i.options.flavor + "/" + i.options.pack).sort();
  assert.deepEqual(plain(combos), ["original/10", "original/30", "stevia/10"], "stevia + 30 sachets has no product, and that is allowed");
  assert.equal(back.default_variant_id, "var_1");
});

test("the editor refuses a duplicate combination and a missing value before it saves, and marks the row", async () => {
  const p = pimOpen();
  const { ed } = await openGroup(p, "grp_1");
  ed.addVariant({ id: "var_3", name: "Barley 200 g", sku: "SMP-200" });
  /* the new member has no value yet */
  let res = ed.validate();
  assert.equal(res.ok, false);
  assert.match(ed.errors.items.textContent, /Row 3: Choose a value for Pack/);
  assert.equal(klass(ed.el, "pim-grp-bad").length, 1);
  const calls = p.calls.length;
  assert.equal(await ed.save(), null);
  assert.equal(p.calls.length, calls, "nothing was sent");
  /* the same combination as row 1 */
  choose(memberRows(ed)[2].children[2], "10 sachets");
  res = ed.validate();
  assert.match(ed.errors.items.textContent, /Row 3: Same combination as row 1/);
  assert.match(klass(ed.el, "pim-grp-errrow")[0].textContent, /Row 3: Same combination as row 1/);
  choose(memberRows(ed)[2].children[2], "30 sachets");
  choose(memberRows(ed)[2].children[2], "10 sachets");
});

test("removing the default member clears the default, and the default must be a member", async () => {
  const p = pimOpen();
  const { ed } = await openGroup(p, "grp_1");
  assert.equal(ed.defaultControl().get(), "var_1");
  button(ed.el, "Remove Barley with stevia, 10 sachets (DEV SAMPLE)").click();
  assert.equal(ed.payload().default_variant_id, "");
  assert.equal(ed.items().length, 1);
});

test("renaming an option key or a value key carries the members' values with it", async () => {
  const p = pimOpen();
  const { ed } = await openGroup(p, "grp_1");
  typeIn(byLabel(ed.el, "Option group 1, value 1 key"), "ten");
  assert.equal(ed.items()[0].options.pack, "ten");
  typeIn(byLabel(ed.el, "Option group 1 key"), "size");
  assert.deepEqual(plain(Object.keys(ed.items()[0].options)), ["size"]);
  assert.equal(ed.validate().ok, true);
});

test("the API's field errors are shown where they belong", async () => {
  const answers = () => [422, { error: { code: "validation_error", message: "Check it.", fields: { slug: "That slug is already used.", items: "A variant is already in another group.", "option_groups.0": "Bad key.", default_variant_id: "Not a member.", other: "Something else." } } }];
  const p = pimOpen({ fake: false, answers });
  const rec = { id: "9", status: "draft", meta: {}, ...group() };
  const { ed } = await openGroup(p, undefined, { record: rec });
  ed.ctl.slug.set("flavor-pack");
  const done = await ed.save();
  assert.equal(done, null);
  assert.equal(klass(ed.rows.slug.el, "field-err")[0].textContent, "That slug is already used.");
  assert.equal(ed.errors.items.textContent, "A variant is already in another group.");
  assert.equal(ed.errors.options.textContent, "Bad key.");
  assert.equal(ed.errors.def.textContent, "Not a member.");
  assert.equal(ed.errors.general.textContent, "Something else.");
  assert.equal(ed.saveButton.disabled, false);
});

test("the editorial bar of a group moves it through the workflow", async () => {
  const p = pimOpen();
  const { ed } = await openGroup(p, "grp_1");
  const act = (w) => klass(ed.bar.el, "no-btn").find((b) => b.textContent === w);
  assert.equal(one(ed.bar.el, "chip").textContent, "Draft");
  act("Submit for review").click();
  await settle();
  assert.equal(one(ed.bar.el, "chip").textContent, "Pending review");
  assert.equal((await p.pim.api.get("group", "grp_1")).data.status, "pending_review");
});

test("the Display groups list: columns, search, filters, Open and New group", async () => {
  const p = pimOpen();
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  const went = [];
  p.pim.screens.groups.list({ mount, go: (u) => went.push(u), onDirty: () => {} });
  await settle();
  const rows = klass(mount, "pim-table")[0].all((n) => n.tagName === "TR");
  assert.equal(rows.length, 2);
  assert.deepEqual(plain(rows[0].children.map((c) => c.textContent)), ["Group", "Category", "Products", "Status", "Updated", ""]);
  assert.deepEqual(plain(rows[1].children.map((c) => c.textContent).slice(0, 4)), ["Sample barley packs (DEV SAMPLE)sample-barley-packs", "Nutrition drinks (DEV SAMPLE)", "2", "Draft"]);
  assert.equal(klass(mount, "fin-combo").length, 2, "category and status filters");
  rows[1].all((n) => n.tagName === "BUTTON" && n.textContent === "Open")[0].click();
  klass(mount, "no-btn-primary").find((b) => b.textContent === "New group").click();
  assert.deepEqual(plain(went), [PRODUCTS + "groups/#grp_1", PRODUCTS + "groups/#new"]);
  mount.all((n) => n.tagName === "INPUT" && n.getAttribute("type") === "search")[0].value = "nothing like it";
  klass(mount, "pim-filters")[0].fire("submit");
  await settle();
  assert.match(mount.textContent, /Nothing matches that search/);
});

test("the group screen opens a saved group and a new one, and the Display groups link is in the section row", async () => {
  const p = pimOpen();
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  p.pim.screens.groups.edit({ mount, go: () => {}, onDirty: () => {} }, "grp_1");
  await settle();
  assert.match(mount.textContent, /Options/); assert.match(mount.textContent, /Products in this group/);
  assert.equal(klass(mount, "pim-title")[0].textContent, "Sample barley packs (DEV SAMPLE)");
  const mount2 = p.doc.createElement("div");
  p.doc.body.appendChild(mount2);
  p.pim.screens.groups.edit({ mount: mount2, go: () => {}, onDirty: () => {} }, "new");
  await settle();
  assert.equal(klass(mount2, "pim-title")[0].textContent, "New display group");
  const missing = p.doc.createElement("div");
  p.pim.screens.groups.edit({ mount: missing, go: () => {}, onDirty: () => {} }, "nope");
  await settle();
  assert.match(missing.textContent, /That group does not exist/);
});

test("a variant's editor links to the group it belongs to, and says nothing for a variant in no group", async () => {
  const p = pimOpen();
  const edit = async (id) => { const mount = p.doc.createElement("div"); p.doc.body.appendChild(mount); p.pim.screens.variants.edit({ mount, go: () => {}, onDirty: () => {} }, id); await settle(); return mount; };
  const inGroup = await edit("var_1");
  const line = klass(inGroup, "pim-groupline")[0];
  assert.ok(line);
  assert.equal(line.textContent, "In display group: Sample barley packs (DEV SAMPLE)");
  assert.equal(line.all((n) => n.tagName === "A")[0].getAttribute("href"), PRODUCTS + "groups/#grp_1");
  assert.equal(klass(await edit("var_3"), "pim-groupline").length, 0);
});
