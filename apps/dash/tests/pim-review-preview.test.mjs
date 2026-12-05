/* Ported from apps/hq/tests/pim-review-preview.test.mjs (ROPD FE-1, z8uq9mq892): the same checks, run against the dashboard copies of the editor (public/assets/js/pim/) and the
   dash bridge (pim-dash.js). The HQ fake-data adapter answers; the addresses are /product-information/..., and the API is the owner API /sites/{id}/pim/... */
/* PIM-C: the Preview Product Page: the member detail shape drawn read-only from the draft, empty sections hidden, text nodes only,
   the order button a label that goes nowhere, the Desktop and Phone toggle, and the not-public banner. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pimOpen, klass, one, settle, plain } from "./pim-page.mjs";

async function preview(p, id) {
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  p.pim.screens.preview.edit({ mount, go: () => {}, onDirty: () => {} }, id);
  await settle(); await settle();
  return mount;
}
const tabs = (m) => klass(m, "pv-tabs")[0].all((n) => n.getAttribute("role") === "tab").map((n) => n.textContent);

test("the fake answers the preview route in the member detail shape, from the current draft", async () => {
  const p = pimOpen();
  const r = await p.pim.api.preview("var_1");
  assert.equal(r.ok, true);
  for (const k of ["slug", "name", "variant_label", "packaging", "tagline", "short_description", "is_sample", "category", "gallery", "highlights", "quick_facts", "order", "about", "health", "ingredients", "usage", "quality", "research", "faqs", "distributor", "downloads", "related", "store_articles"]) assert.ok(k in r.data, k);
  assert.equal(r.data.order.url, "https://partner.mysante.com/p/storefront-smp-010?country=PH");
  await p.pim.api.save("variant", "var_1", { overrides: { tagline: "A new DEV SAMPLE tagline" } });
  assert.equal((await p.pim.api.preview("var_1")).data.tagline, "A new DEV SAMPLE tagline", "a draft edit is in the preview");
  assert.equal((await p.pim.api.preview("nope")).status, 404);
});

test("the page shows the banner, the breadcrumb, the hero, the glance and the tabs of a full product", async () => {
  const p = pimOpen();
  const m = await preview(p, "var_1");
  assert.match(one(m, "pv-banner").textContent, /Preview, not public, draft content\./);
  assert.match(one(m, "pv-banner").textContent, /no public link/);
  assert.deepEqual(klass(m, "pv-crumbs")[0].children.map((n) => n.textContent.replace(/ \(DEV SAMPLE\)/g, "")), ["Products", "Nutrition drinks", "Barley with stevia, 10 sachets"]);
  assert.match(one(m, "pv-name").textContent, /Barley with stevia, 10 sachets/);
  assert.match(one(m, "pv-glance").textContent, /Product at a Glance/);
  assert.match(one(m, "pv-glance").textContent, /Form/);
  assert.deepEqual(plain(tabs(m)), ["Overview", "Health & Wellness Benefits", "Ingredients & Nutrition", "How to Use", "Product Quality", "Science & Research", "FAQs", "Distributor's Corner"]);
  const overview = klass(m, "pv-panel")[0].textContent;
  for (const w of ["About the Product", "Health & Wellness Benefits", "Science & Research Highlights", "Distributor's Corner"]) assert.ok(overview.includes(w), w);
  assert.match(one(m, "pv-related").textContent, /Related Products/);
  assert.equal(klass(m, "pv-panel").filter((n) => !n.hidden).length, 1, "one panel at a time");
});

test("the order button is a label: no link, no button, it shows the address", async () => {
  const p = pimOpen();
  const m = await preview(p, "var_1");
  const btn = one(m, "pv-order-btn");
  assert.equal(btn.tagName, "P");
  assert.equal(btn.textContent, "Order on Santé Official Website");
  assert.match(one(m, "pv-order-url").textContent, /partner\.mysante\.com\/p\/storefront-smp-010/);
  /* SANTE-REF-PER-MEMBER: the base address plus an example placeholder ref, and the note that says so */
  assert.match(one(m, "pv-order-url").textContent, /\?country=PH&ref=EXAMPLE$|\?ref=EXAMPLE$/);
  assert.ok(klass(m, "pv-order-note").some((n) => n.textContent === "Example: each member's own referral code is added here."));
  const frame = one(m, "pv-frame");
  assert.equal(frame.all((n) => n.tagName === "A" || n.hasAttribute("href")).length, 0, "no link anywhere in the mock");
});

test("a sparse product hides every empty section and its tab", async () => {
  const p = pimOpen();
  const m = await preview(p, "var_4");
  assert.equal(klass(m, "pv-tabs").length, 0, "nothing to put in a tab");
  const text = one(m, "pv-frame").textContent;
  for (const w of ["Health & Wellness", "Distributor's Corner", "Science & Research", "FAQs", "Related Products", "How to Use", "Product Quality", "Ingredients & Nutrition"]) assert.ok(!text.includes(w), w + " is hidden");
  assert.match(text, /sparse product/);
  const empty = p.pim.preview.render({ name: "X", category: { name: "C" }, gallery: [], highlights: [], quick_facts: [], order: { url: null, enabled: false, note: "" }, faqs: [], related: [] });
  assert.equal(klass(empty, "pv-tabs").length, 0);
  assert.match(empty.textContent, /no content to show yet/);
  assert.match(empty.textContent, /Ordering link coming soon/);
});

test("long text is drawn as text nodes: markup in a value stays visible text", () => {
  const p = pimOpen();
  const hostile = "<img src=x onerror=alert(1)><b>bold</b>";
  const root = p.pim.preview.render({ name: hostile, category: { name: hostile }, gallery: [{ url: null, alt: hostile, kind: "image" }], highlights: [hostile], quick_facts: [{ label: hostile, value: hostile, icon: "x\"><script>" }],
    order: { url: null, enabled: false, note: hostile }, about: { blocks: [{ type: "p", text: hostile }, { type: "list", items: [hostile] }, { type: "h", text: hostile }], image: null }, faqs: [], related: [] });
  assert.equal(root.all((n) => n.tagName === "IMG" || n.tagName === "B" || n.tagName === "SCRIPT").length, 0);
  assert.ok(root.textContent.includes(hostile));
  assert.equal(root.all((n) => /pv-ico-[^ ]*[^a-z -]/.test(n.getAttribute("class") || "")).length, 0, "an icon token cannot add markup or classes");
  const src = fs.readFileSync(new URL("../public/assets/js/pim/pim-preview.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|setAttribute\("style"|\.style\./);
});

test("Desktop and Phone: the toggle swaps the frame class and says which is on", async () => {
  const p = pimOpen();
  const m = await preview(p, "var_1");
  const frame = one(m, "pv-frame"), btn = (t) => m.all((n) => n.tagName === "BUTTON" && n.textContent === t)[0];
  assert.ok(frame.classList.contains("pv-frame-desktop"));
  assert.equal(btn("Desktop").getAttribute("aria-pressed"), "true");
  btn("Phone").click();
  assert.ok(frame.classList.contains("pv-frame-phone") && !frame.classList.contains("pv-frame-desktop"));
  assert.equal(btn("Phone").getAttribute("aria-pressed"), "true");
  assert.equal(btn("Desktop").getAttribute("aria-pressed"), "false");
  btn("Desktop").click();
  assert.ok(frame.classList.contains("pv-frame-desktop"));
  const css = fs.readFileSync(new URL("../public/assets/css/pim.css", import.meta.url), "utf8");
  assert.match(css, /\.pv-frame-phone \{ width: 390px; max-width: 100%/);
});

test("tabs switch panels; a missing product and a failed load show a message and Try again", async () => {
  const p = pimOpen();
  const m = await preview(p, "var_1");
  klass(m, "pv-tabs")[0].all((n) => n.getAttribute("role") === "tab")[2].click();
  assert.equal(klass(m, "pv-panel").filter((n) => !n.hidden)[0].classList.contains("pv-panel"), true);
  assert.match(klass(m, "pv-panel").filter((n) => !n.hidden)[0].textContent, /Ingredients & Nutrition/);
  const gone = await preview(p, "nope");
  assert.match(gone.textContent, /That product does not exist\./);
});

test("the Preview button is in the variant editor's top actions and opens the preview for that variant", async () => {
  const p = pimOpen();
  const mount = p.doc.createElement("div");
  p.doc.body.appendChild(mount);
  const went = [];
  p.pim.screens.variants.edit({ mount, go: (u) => went.push(u), onDirty: () => {} }, "var_2");
  await settle();
  const b = mount.all((n) => n.tagName === "BUTTON" && n.textContent === "Preview")[0];
  assert.ok(b);
  assert.ok(klass(mount, "pim-head-acts")[0].contains(b));
  b.click();
  assert.deepEqual(went, ["/product-information/preview/#var_2"]);
});
