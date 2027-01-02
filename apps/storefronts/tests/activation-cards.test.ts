/* Activation cards in the registration pop-up (ClickUp z8uq9n2utk): the card box of the Registration card, Start / Get a card / set aside / put back / Mark registered,
   the Activation cards pop-up with the card file, and the proxy's allow-list. Django is faked behind the proxy. Made-up cards only (TEST-...). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { makeDocument } from "./dom.mjs";
import { planOf, timeoutFor, CSV_WRITE_TIMEOUT_MS } from "../src/lib/member-owner.ts";
import { OWNER_SCRIPTS } from "../src/views/sante/owner.ts";

const PUBLIC = path.join(import.meta.dirname, "..", "public", "assets", "sante");
const API = "/dashboard/store/api";
const tick = () => new Promise<void>((r) => setImmediate(r));
const settle = async () => { for (let i = 0; i < 16; i++) await tick(); };

type N = { attrs: Record<string, string>; tagName: string; value: string; checked: boolean; files?: unknown[]; textContent: string; classList: { contains(c: string): boolean }; all(t?: (n: N) => boolean): N[]; fire(t: string, e?: object): void; appendChild(n: N): N; setAttribute(k: string, v: string): void };
type Doc = { body: N; createElement(t: string): N; getElementById(id: string): N | null; querySelectorAll: () => unknown[]; querySelector: () => null; fire(t: string, e?: object): void };
type Ans = { status: number; body: unknown };

const PIN = "0000-1111";
const held = { state: "held", card_id: "c1", id_number: "TEST-000123", pin: PIN, free_left: 4 };
const none = { state: "none", card_id: null, id_number: null, pin: null, free_left: 4 };
const reg = (status: string, card?: unknown) => ({ id: "m1", name: "Sample Buyer", status, order_number: "SMP1", state_version: 7, sante_member_id: "", registered_at: null, email: null, first_name: "Sample", last_name: "Buyer", details: status === "registered" ? undefined : { desired_username: "sample1", mobile: "+639000000000", temp_password: "x", date_of_birth: "1990-01-15" }, ...(card === undefined ? {} : { activation_card: card }) });

async function page(o: { reg: unknown; answers?: (method: string, p: string, body: Record<string, unknown>) => Ans | Promise<Ans> | undefined; cards?: Ans }) {
  const doc = makeDocument() as unknown as Doc;
  const app = doc.createElement("div"); app.setAttribute("class", "sms-app so-orders"); doc.body.appendChild(app);
  for (const [tag, id] of [["div", "view-pack-orders"], ["h1", "h-orders"], ["p", "po-sub"], ["div", "po-body"], ["div", "po-dlg-slot"]] as const) { const n = doc.createElement(tag); n.setAttribute("id", id); app.appendChild(n); }
  doc.querySelectorAll = () => []; doc.querySelector = () => null;
  const state = { reg: o.reg };
  const calls: { method: string; url: string; body: Record<string, unknown> }[] = [];
  const logged: string[] = [], stored: string[] = [];
  const order = { id: "a", order_number: "SMP1", buyer_name: "Sample Buyer", payment_status: "verified", method: "bank", state_version: 3, price_centavos: 148800, created_at: "2026-12-04T02:00:00Z", package: "regular", needs_attention: true, registration_pending: true, shipping_enabled: true, shipment_status: "not_shipped", can_book: false };
  const fetch = (url: string, init: { method: string; body?: string }) => {
    const p = url.replace(API, "").replace(/\?.*/, ""), body = JSON.parse(init.body ?? "{}");
    calls.push({ method: init.method, url: p, body });
    let ans: Ans | Promise<Ans> | undefined = o.answers?.(init.method, p, body);
    if (!ans && init.method === "GET" && p === "/pack/orders/") ans = { status: 200, body: { orders: [order] } };
    if (!ans && init.method === "GET" && p === "/pack/orders/a/") ans = { status: 200, body: { ...order, submissions: [], events: [], registration: state.reg } };
    if (!ans && init.method === "GET" && p === "/pack/activation-cards/") ans = o.cards;
    const a = ans ?? { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    return Promise.resolve(a).then((r) => ({ ok: r.status < 300, status: r.status, json: () => Promise.resolve(JSON.parse(JSON.stringify(r.body))) }));
  };
  const window: Record<string, unknown> = { addEventListener() {}, removeEventListener() {}, innerHeight: 800, open() {} };
  const log = (...a: unknown[]) => { logged.push(a.map(String).join(" ")); };
  const store = { setItem: (k: string, v: string) => stored.push(k + v), getItem: () => null, removeItem() {} };
  const context = vm.createContext({ window, document: doc, location: { search: "", pathname: "/dashboard/store-orders/", replace() {} }, history: { replaceState() {} },
    console: { log, error: log, warn: log, info: log, debug: log }, localStorage: store, sessionStorage: store, URLSearchParams, Promise, Intl, Date, URL, setTimeout, clearTimeout, requestAnimationFrame() {}, fetch });
  for (const f of ["sante-toast.js", "owner-dash.js", "store-activation-cards.js", "store-registrations.js", "order-address.js", "contact-editor.js", "order-contact.js", "store-pack-orders.js", "store-boot.js"]) vm.runInContext(readFileSync(path.join(PUBLIC, "js", f), "utf8"), context, { filename: f });
  await settle();
  const $ = (id: string) => doc.getElementById(id)!;
  const slot = () => $("po-dlg-slot");
  const text = () => slot().textContent;
  const buttons = (root: N = slot()) => root.all((n) => n.tagName === "BUTTON");
  const press = async (label: string, root: N = slot()) => {
    const b = buttons(root).filter((x) => x.textContent === label || x.attrs["aria-label"] === label)[0];
    assert.ok(b, `no button "${label}" in: ${root.textContent}`);
    b.fire("click"); await settle();
  };
  const attention = () => press("Needs attention", $("po-body"));
  const cls = (c: string) => slot().all((n) => n.classList.contains(c));
  const posts = () => calls.filter((c) => c.method === "POST" && /registrations|activation-cards/.test(c.url));
  /* every attribute on the page, for "the PIN is text only" */
  const attrs = () => JSON.stringify(doc.body.all().map((n) => n.attrs));
  return { doc, calls, posts, $, slot, text, buttons, press, attention, cls, attrs, logged, stored, state, settle };
}
type Opts = Parameters<typeof page>[0];
const ok: Ans = { status: 200, body: {} };

test("no card block (switch off or an older API): the Registration card and Mark registered are as before, and there is no Activation cards button", async () => {
  const t = await page({ reg: reg("in_registration"), answers: (m, p) => (p === "/pack/registrations/m1/registered/" ? ok : undefined) });
  assert.ok(!t.buttons(t.$("po-body")).some((b) => b.textContent === "Activation cards"));
  await t.attention();
  assert.equal(t.cls("ac").length + t.cls("ac-slot").length, 0);
  await t.press("Mark registered");
  assert.equal(t.cls("ac-check").length + t.cls("ac").length, 0);
  await t.press("Continue");
  assert.deepEqual(t.posts().map((c) => c.body), [{ assigned_username: "desired", state_version: 7 }]);
});

test("a held card: first inside the card, ID and PIN with Copy, held for the buyer, never in an attribute, storage or log, gone when the pop-up closes", async () => {
  const t = await page({ reg: reg("in_registration", held) });
  await t.attention();
  const kids = t.cls("rg-card")[0].all((n) => ["rg-head", "ac-slot", "rg-form-facts"].some((c) => n.classList.contains(c)));
  assert.deepEqual(kids.map((n) => n.attrs.class.split(" ").pop()), ["rg-head", "ac-slot", "rg-form-facts"]);
  assert.match(t.cls("ac")[0].textContent, /Activation card for this buyer.*ID number.*TEST-000123.*PIN.*0000-1111.*Held for Sample Buyer\. No one else will get this card\./);
  assert.deepEqual(t.cls("ac")[0].all((n) => n.classList.contains("rg-copy")).map((b) => b.attrs["aria-label"]), ["Copy ID number", "Copy PIN"]);
  assert.ok(!t.attrs().includes(PIN), "the PIN is text only");
  assert.deepEqual([t.stored.length, t.logged.length], [0, 0]);
  assert.ok(t.calls.every((c) => !c.url.includes(PIN)));
  t.doc.fire("keydown", { key: "Escape" }); await t.settle();
  assert.ok(!t.doc.body.textContent.includes(PIN), "closed: no PIN left on the page");
});

test("a PIN is not shown once the row is not in registration, even if one were sent; only Put this card back is offered", async () => {
  const t = await page({ reg: reg("ready_to_register", held) });
  await t.attention();
  assert.ok(!t.text().includes(PIN));
  assert.deepEqual(t.cls("ac-link").map((b) => b.textContent), ["Put this card back"]);
});

test("Start registration: the box appears from the Start answer, without reading the order again", async () => {
  const t = await page({ reg: reg("ready_to_register", none), answers: (m, p) => (p === "/pack/registrations/m1/start/" ? { status: 200, body: { status: "in_registration", state_version: 8, activation_card: held } } : undefined) });
  await t.attention();
  assert.equal(t.cls("ac").length, 0, "nothing before Start");
  const reads = () => t.calls.filter((c) => c.url === "/pack/orders/a/").length;
  const before = reads();
  await t.press("Start registration");
  assert.match(t.cls("ac")[0].textContent, /TEST-000123.*0000-1111/);
  assert.equal(reads(), before);
});

test("in registration with no card: Get a card asks for one and the pop-up stays, showing it; none free says so and has no button", async () => {
  const t = await page({ reg: reg("in_registration", none), answers: (m, p) => { if (p !== "/pack/registrations/m1/card/") return undefined; t.state.reg = reg("in_registration", held); return ok; } });
  await t.attention();
  await t.press("Get a card");
  assert.deepEqual(t.posts().map((c) => [c.url, c.body]), [["/pack/registrations/m1/card/", {}]]);
  assert.match(t.text(), /TEST-000123/);
  const dry = await page({ reg: reg("in_registration", { ...none, free_left: 0 }) });
  await dry.attention();
  assert.match(dry.text(), /No free card left\. Load more cards, or register without one\./);
  assert.ok(!dry.buttons().some((b) => b.textContent === "Get a card"));
});

for (const [link, tail, ask, yes] of [["This card does not work", "not-working", /set aside/, "Yes, set it aside"], ["Put this card back", "put-back", /Only if this card was NOT typed at Santé\./, "Yes, put it back"]] as const) {
  test(`${link}: a confirm pop-up first, then the card id with confirm: true, and back to the order`, async () => {
    const t = await page({ reg: reg("in_registration", held), answers: (m, p) => { if (p !== `/pack/registrations/m1/card/${tail}/`) return undefined; t.state.reg = reg("in_registration", none); return ok; } });
    await t.attention();
    await t.press(link);
    assert.equal(t.posts().length, 0, "nothing is sent before the confirm");
    assert.match(t.text(), ask);
    assert.ok(!t.text().includes(PIN));
    await t.press(yes);
    assert.deepEqual(t.posts().map((c) => c.body), [{ card_id: "c1", confirm: true }]);
    assert.match(t.text(), /Needs attention.*No card is held for Sample Buyer yet\./);
    assert.ok(!t.doc.body.textContent.includes(PIN));
  });
}

test("a stale card (409) says it changed and reads the order again", async () => {
  const t = await page({ reg: reg("in_registration", held), answers: (m, p) => (p.endsWith("/put-back/") ? { status: 409, body: { error: { code: "stale", message: "x" } } } : undefined) });
  await t.attention();
  await t.press("Put this card back");
  const before = t.calls.filter((c) => c.url === "/pack/orders/a/").length;
  await t.press("Yes, put it back");
  assert.ok(t.calls.filter((c) => c.url === "/pack/orders/a/").length > before);
  assert.match(t.doc.body.textContent, /This card changed/);
});

test("Mark registered with a held card says which card is used; the PIN is not there; no without_card is sent", async () => {
  const t = await page({ reg: reg("in_registration", held), answers: (m, p) => (p.endsWith("/registered/") ? ok : undefined) });
  await t.attention();
  await t.press("Mark registered");
  assert.match(t.text(), /Card used: TEST-000123.*Saving marks this card as used by Sample Buyer\. The PIN is then hidden\./);
  assert.ok(!t.doc.body.textContent.includes(PIN));
  await t.press("Continue");
  assert.deepEqual(t.posts()[0].body, { assigned_username: "desired", card_id: "c1", state_version: 7 });
});

test("Mark registered with no card needs the tick box; ticked, it sends without_card: true; a 422 on without_card is shown", async () => {
  const t = await page({ reg: reg("in_registration", none), answers: (m, p) => (p.endsWith("/registered/") ? { status: 422, body: { error: { code: "invalid", message: "Check the form.", fields: { without_card: "A card is held. Put it back first." } } } } : undefined) });
  await t.attention();
  await t.press("Mark registered");
  assert.match(t.text(), /Registered without a card from the list/);
  await t.press("Continue");
  assert.equal(t.posts().length, 0);
  assert.match(t.text(), /Tick the box to save without a card\./);
  const box = t.slot().all((n) => n.tagName === "INPUT" && n.attrs.type === "checkbox")[0];
  box.checked = true; box.fire("change");
  await t.press("Continue");
  assert.deepEqual(t.posts()[0].body, { assigned_username: "desired", without_card: true, state_version: 7 });
  assert.match(t.text(), /A card is held\. Put it back first\./);
});

test("a registered row shows only the used card's ID number", async () => {
  const t = await page({ reg: reg("registered", { state: "used", card_id: "c1", id_number: "TEST-000123", free_left: 3 }) });
  await t.attention();
  assert.equal(t.cls("ac")[0].textContent, "Card used: TEST-000123");
});

const item = (n: number, over: object) => ({ card_id: `c${n}`, id_number: `TEST-00000${n}`, member_id: `m${n}`, buyer_name: `Buyer ${n}`, order_number: `SMP${n}`, since: "2027-01-01T02:00:00Z", needs_decision: false, ...over });
const CARDS = { status: 200, body: { counts: { free: 5, held: 2, used: 3, not_working: 1 }, held: [item(7, { needs_decision: true }), item(8, {})], not_working: [item(9, { member_id: null, buyer_name: null, order_number: null })] } };
const openCards = async (answers?: Opts["answers"]) => {
  const t = await page({ reg: reg("in_registration", none), cards: CARDS, answers });
  await t.press("Activation cards", t.$("po-body"));
  return t;
};

test("Activation cards pop-up: four counts, only the held cards that need a decision, the not-working ones (buyer may be null); never a PIN", async () => {
  const t = await openCards();
  assert.deepEqual(t.cls("ac-count").map((n) => n.textContent), ["5Free", "2Held", "3Used", "1Not working"]);
  assert.match(t.text(), /TEST-000007.*Buyer 7 · Order SMP7 · Since /);
  assert.ok(!t.text().includes("TEST-000008"));
  assert.match(t.text(), /Cards that did not work.*TEST-000009Since /);
  assert.ok(!/PIN|null/.test(t.text()));
});

test("Activation cards pop-up: Put this card back and Put back (restore) each ask first", async () => {
  const t = await openCards((m) => (m === "POST" ? ok : undefined));
  await t.press("Put this card back");
  assert.match(t.text(), /Only if this card was NOT typed at Santé\./);
  assert.equal(t.posts().length, 0);
  await t.press("Yes, put it back");
  await t.press("Put back");
  await t.press("Yes, put it back");
  assert.deepEqual(t.posts().map((c) => [c.url, c.body]), [["/pack/registrations/m7/card/put-back/", { card_id: "c7", confirm: true }], ["/pack/activation-cards/c9/restore/", { confirm: true }]]);
  assert.equal(t.cls("ac-count").length, 4, "back on the counts");
});

const CSV = "ID,PIN,Package,Status\nTEST-000001,0000-1111,Basic,Available\n";
const choose = async (t: Awaited<ReturnType<typeof page>>, name = "cards.csv", size = CSV.length) => {
  await t.press("Load cards");
  const input = t.slot().all((n) => n.tagName === "INPUT" && n.attrs.type === "file")[0];
  input.files = [{ name, size, text: () => Promise.resolve(CSV) }];
  input.fire("change"); await t.settle();
};

test("Load cards: preview counts, a package choice when there is more than one, then Confirm sends the same text; the file's PINs never reach the page", async () => {
  const t = await openCards((m, p, body) => (p === "/pack/activation-cards/load/" ? { status: 200, body: { added: 3, already_loaded: 2, free: 2, used: 1, packages: ["Basic", "Other"], loaded: body.confirm === true } } : undefined));
  await choose(t);
  assert.deepEqual(t.posts().map((c) => c.body), [{ csv: CSV, confirm: false }]);
  assert.ok(!t.doc.body.textContent.includes(PIN) && !t.attrs().includes(PIN));
  await t.press("Confirm");
  assert.match(t.text(), /Tick a package to see the counts\./);
  assert.equal(t.posts().length, 1);
  const first = t.slot().all((n) => n.tagName === "INPUT" && n.attrs.type === "checkbox")[0];
  first.checked = true; first.fire("change"); await t.settle();
  assert.match(t.text(), /New cards to add3Of these, free2Of these, already used1Already loaded \(left as they are\)2/);
  await t.press("Confirm");
  assert.deepEqual(t.posts().map((c) => c.body).slice(1), [{ csv: CSV, confirm: false, packages: ["Basic"] }, { csv: CSV, confirm: true, packages: ["Basic"] }]);
  assert.equal(t.cls("ac-count").length, 4);
});

test("Load cards: a refused file shows the server's words (row numbers only) and offers no Confirm; a wrong or huge file is not sent", async () => {
  const t = await openCards((m, p) => (p === "/pack/activation-cards/load/" ? { status: 422, body: { error: { code: "invalid_file", message: "The card list could not be used.", fields: { csv: ["Row 3: empty PIN."] } } } } : undefined));
  await choose(t);
  assert.match(t.text(), /Row 3: empty PIN\./);
  assert.ok(!t.buttons().some((b) => b.textContent === "Confirm"));
  for (const [name, size, words] of [["cards.xlsx", 10, /Choose a \.csv file\./], ["cards.csv", 2_000_000, /too large/]] as const) {
    const u = await openCards();
    await choose(u, name, size);
    assert.match(u.text(), words);
    assert.equal(u.posts().length, 0);
  }
});

test("the proxy passes exactly the card routes, and the card file gets the long wait; the script is on the Orders page before the card and the table", () => {
  const p = (m: string, r: string) => planOf(m, r.split("/"), {}, {})?.path ?? null;
  for (const r of ["pack/registrations/m1/card", "pack/registrations/m1/card/not-working", "pack/registrations/m1/card/put-back", "pack/activation-cards/c1/restore", "pack/activation-cards/load"]) {
    assert.equal(p("POST", r), r);
    assert.equal(p("GET", r), null, r);
  }
  assert.equal(p("GET", "pack/activation-cards"), "pack/activation-cards");
  for (const [m, r] of [["POST", "pack/activation-cards"], ["GET", "pack/activation-cards/c1"], ["POST", "pack/activation-cards/c1/delete"], ["POST", "pack/registrations/m1/card/other"], ["DELETE", "pack/activation-cards/c1"]]) assert.equal(p(m, r), null, `${m} ${r}`);
  assert.equal(timeoutFor("pack/activation-cards/load"), CSV_WRITE_TIMEOUT_MS);
  const at = (f: string) => OWNER_SCRIPTS.indexOf(f);
  assert.ok(at("js/store-activation-cards.js") > at("js/owner-dash.js") && at("js/store-activation-cards.js") < at("js/store-registrations.js"));
});

test("card controls are at least 44px high in the sheet", () => {
  const css = readFileSync(path.join(PUBLIC, "css/pack-store-orders.css"), "utf8");
  for (const rule of [/\.ac \.rg-copy\{min-height:44px/, /\.no-btn\.ac-link\{[^}]*min-height:44px/, /\.ac-check\{[^}]*min-height:44px/]) assert.match(css, rule);
});

const notNeeded = { ...none, needed: false };

test("needed: false with no card: one plain line and nothing else; Mark registered asks for nothing extra and sends no without_card", async () => {
  for (const free_left of [4, 0]) {
    const t = await page({ reg: reg("in_registration", { ...notNeeded, free_left }), answers: (m, p) => (p.endsWith("/registered/") ? ok : undefined) });
    await t.attention();
    assert.equal(t.cls("ac")[0].textContent, "No activation card is needed for this buyer.");
    assert.equal(t.cls("ac")[0].all((n) => n.tagName === "BUTTON" || n.tagName === "INPUT").length, 0);
    assert.ok(!/No free card|Get a card|TEST-|PIN/.test(t.text()));
    await t.press("Mark registered");
    assert.equal(t.cls("ac-check").length + t.cls("ac").length, 0);
    assert.ok(!/Registered without a card|Card used/.test(t.text()));
    await t.press("Continue");
    assert.deepEqual(t.posts().map((c) => c.body), [{ assigned_username: "desired", state_version: 7 }]);
  }
});

test("needed: false shows its line before Start too, and from the Start answer", async () => {
  const t = await page({ reg: reg("ready_to_register", notNeeded), answers: (m, p) => (p.endsWith("/start/") ? { status: 200, body: { status: "in_registration", state_version: 8, activation_card: notNeeded } } : undefined) });
  await t.attention();
  assert.equal(t.cls("ac")[0].textContent, "No activation card is needed for this buyer.");
  await t.press("Start registration");
  assert.deepEqual(t.cls("ac").map((n) => n.textContent), ["No activation card is needed for this buyer."]);
});

test("a held card wins over needed: false", async () => {
  const t = await page({ reg: reg("in_registration", { ...held, needed: false }) });
  await t.attention();
  assert.match(t.cls("ac")[0].textContent, /TEST-000123.*0000-1111/);
  assert.ok(!t.text().includes("No activation card is needed"));
});

test("needed: true is the same as no needed: Get a card and the tick box", async () => {
  const t = await page({ reg: reg("in_registration", { ...none, needed: true }) });
  await t.attention();
  assert.ok(t.buttons().some((b) => b.textContent === "Get a card"));
  await t.press("Mark registered");
  assert.match(t.text(), /Registered without a card from the list/);
});

test("Get a card answered 409 card_not_needed: says so and reads the order again", async () => {
  const t = await page({ reg: reg("in_registration", none), answers: (m, p) => { if (p !== "/pack/registrations/m1/card/") return undefined; t.state.reg = reg("in_registration", notNeeded); return { status: 409, body: { error: { code: "card_not_needed", message: "x" } } }; } });
  await t.attention();
  await t.press("Get a card");
  assert.deepEqual(t.cls("ac").map((n) => n.textContent), ["No activation card is needed for this buyer."]);
  assert.ok(!t.buttons().some((b) => b.textContent === "Get a card"));
  assert.match(t.doc.body.textContent, /No activation card is needed/);
});

/* a card file with two packages: every count request waits here until the test answers it */
async function twoPacks() {
  const waiting: { body: Record<string, unknown>; answer: (a: Ans) => void }[] = [];
  const counts = (added: number, over: object = {}): Ans => ({ status: 200, body: { added, already_loaded: 0, free: added, used: 0, packages: ["Basic", "Other"], loaded: false, ...over } });
  const t = await openCards((m, p, body) => (p !== "/pack/activation-cards/load/" ? undefined : body.confirm === true ? counts(1, { loaded: true }) : body.packages ? new Promise<Ans>((answer) => { waiting.push({ body, answer }); }) : counts(9)));
  await choose(t);
  const tickers = () => t.slot().all((n) => n.tagName === "INPUT" && n.attrs.type === "checkbox");
  const tickPack = async (i: number, on: boolean) => { const b = tickers()[i]; b.checked = on; b.fire("change"); await t.settle(); };
  const confirm = () => t.buttons().filter((b) => b.textContent === "Confirm")[0] as unknown as { disabled: boolean };
  const numbers = () => t.cls("ac-numbers")[0].textContent;
  const loads = () => t.posts().filter((c) => c.body.confirm === true);
  return { t, waiting, counts, tickPack, confirm, numbers, loads };
}

test("Load cards with two packages: nothing ticked shows no counts and Confirm is off; a tick asks for those counts, Confirm off until they come", async () => {
  const x = await twoPacks();
  assert.equal(x.numbers(), "Tick a package to see the counts.");
  assert.equal(x.confirm().disabled, true);
  await x.tickPack(1, true);
  assert.deepEqual(x.waiting[0].body, { csv: CSV, confirm: false, packages: ["Other"] });
  assert.equal(x.numbers(), "Counting…");
  assert.equal(x.confirm().disabled, true);
  await x.t.press("Confirm");
  assert.equal(x.loads().length, 0);
  x.waiting[0].answer(x.counts(3)); await x.t.settle();
  assert.match(x.numbers(), /New cards to add3Of these, free3/);
  assert.equal(x.confirm().disabled, false);
  await x.tickPack(1, false);
  assert.equal(x.numbers(), "Tick a package to see the counts.");
  assert.equal(x.confirm().disabled, true);
  assert.equal(x.waiting.length, 1, "nothing ticked asks nothing");
});

test("Load cards: an older count answer that arrives late is ignored", async () => {
  const x = await twoPacks();
  await x.tickPack(0, true);
  await x.tickPack(1, true);
  assert.deepEqual(x.waiting.map((w) => w.body.packages), [["Basic"], ["Basic", "Other"]]);
  x.waiting[1].answer(x.counts(8)); await x.t.settle();
  x.waiting[0].answer(x.counts(2)); await x.t.settle();
  assert.match(x.numbers(), /New cards to add8/);
  assert.equal(x.confirm().disabled, false);
  await x.t.press("Confirm");
  assert.deepEqual(x.loads().map((c) => c.body), [{ csv: CSV, confirm: true, packages: ["Basic", "Other"] }]);
});

test("Load cards: a late answer after every box is unticked stays ignored; a failed count keeps Confirm off", async () => {
  const x = await twoPacks();
  await x.tickPack(0, true);
  await x.tickPack(0, false);
  x.waiting[0].answer(x.counts(2)); await x.t.settle();
  assert.equal(x.numbers(), "Tick a package to see the counts.");
  assert.equal(x.confirm().disabled, true);
  await x.tickPack(0, true);
  x.waiting[1].answer({ status: 500, body: { error: { code: "error", message: "Could not count." } } }); await x.t.settle();
  assert.match(x.t.text(), /Could not count\./);
  assert.equal(x.confirm().disabled, true);
});

const registered409 = (code: string, message: string): Ans => ({ status: 409, body: { error: { code, message } } });

test("Mark registered sends the card on the screen; 409 stale says the card changed, reads the order again and shows the new card", async () => {
  const fresh = { ...held, card_id: "c2", id_number: "TEST-000456", pin: "2222-3333" };
  const t = await page({ reg: reg("in_registration", held), answers: (m, p) => { if (!p.endsWith("/registered/")) return undefined; t.state.reg = reg("in_registration", fresh); return registered409("stale", "x"); } });
  await t.attention();
  await t.press("Mark registered");
  const reads = () => t.calls.filter((c) => c.url === "/pack/orders/a/").length;
  const before = reads();
  await t.press("Continue");
  assert.equal(t.posts()[0].body.card_id, "c1");
  assert.equal(t.posts().length, 1, "nothing is saved again by itself");
  assert.ok(reads() > before);
  assert.match(t.doc.body.textContent, /This card or registration changed\. It was reloaded, check the card before you save\./);
  assert.match(t.cls("ac")[0].textContent, /TEST-000456.*2222-3333/);
  await t.press("Mark registered");
  assert.match(t.text(), /Card used: TEST-000456/);
});

test("the screen showed no card and one is held now: no card_id is sent, and stale opens the order with that card", async () => {
  const t = await page({ reg: reg("in_registration", none), answers: (m, p) => { if (!p.endsWith("/registered/")) return undefined; t.state.reg = reg("in_registration", held); return registered409("stale", "A card is held for this buyer."); } });
  await t.attention();
  await t.press("Mark registered");
  const box = t.slot().all((n) => n.tagName === "INPUT" && n.attrs.type === "checkbox")[0];
  box.checked = true; box.fire("change");
  await t.press("Continue");
  assert.ok(!("card_id" in t.posts()[0].body));
  assert.match(t.cls("ac")[0].textContent, /TEST-000123/);
});

const unreadable = { ...held, pin: null, pin_unreadable: true };
const WORDS = "The PIN cannot be read. Do not use this card. Tell support.";

test("unreadable PIN: the warning in place of the PIN, Put this card back stays, Mark registered is off and saves nothing", async () => {
  const t = await page({ reg: reg("in_registration", unreadable) });
  await t.attention();
  assert.equal(t.cls("ac-bad")[0].textContent, WORDS);
  assert.deepEqual(t.cls("ac")[0].all((n) => n.classList.contains("rg-copy")).map((b) => b.attrs["aria-label"]), ["Copy ID number"]);
  assert.ok(t.buttons().some((b) => b.textContent === "Put this card back"));
  const mark = t.buttons().filter((b) => b.textContent === "Mark registered")[0];
  assert.equal(mark.attrs.disabled, "disabled");
  mark.fire("click"); await t.settle();
  assert.ok(!t.buttons().some((b) => b.textContent === "Continue"), "no Mark as Registered pop-up");
  assert.equal(t.posts().length, 0);
  await t.press("This card does not work");
  assert.match(t.text(), /Card TEST-000123 is set aside\./);
  assert.ok(!t.text().includes("next free card"));
});

test("a readable held card leaves Mark registered on", async () => {
  const t = await page({ reg: reg("in_registration", { ...held, pin_unreadable: false }) });
  await t.attention();
  assert.equal(t.cls("ac-bad").length, 0);
  assert.equal(t.buttons().filter((b) => b.textContent === "Mark registered")[0].attrs.disabled, undefined);
});

test("Get a card answered 409 card_unreadable shows the server's message", async () => {
  const t = await page({ reg: reg("in_registration", none), answers: (m, p) => (p === "/pack/registrations/m1/card/" ? registered409("card_unreadable", "The card PINs cannot be read right now. Tell support.") : undefined) });
  await t.attention();
  await t.press("Get a card");
  assert.match(t.doc.body.textContent, /The card PINs cannot be read right now\. Tell support\./);
});

test("needed: false: the line is gone once the buyer is registered", async () => {
  const t = await page({ reg: reg("registered", notNeeded) });
  await t.attention();
  assert.equal(t.cls("ac").length, 0);
  assert.ok(!t.text().includes("No activation card is needed"));
});

test("This card does not work: no next card is promised when the buyer needs none; with needed true or missing it is", async () => {
  for (const [needed, want] of [[false, "Card TEST-000123 is set aside."], [true, "Card TEST-000123 is set aside and the next free card is held for Sample Buyer."], [undefined, "Card TEST-000123 is set aside and the next free card is held for Sample Buyer."]] as const) {
    const t = await page({ reg: reg("in_registration", { ...held, needed }) });
    await t.attention();
    await t.press("This card does not work");
    assert.ok(t.slot().all((n) => n.tagName === "P").some((n) => n.textContent === want), `${needed}: ${t.text()}`);
  }
});

/* The stand-in document has no layout: give its nodes made-up rectangles. The pop-up shows y 16 to 616 with a sticky head down to 88; a card box sits at o.box.
   A node that is no longer on the page measures as nothing, as in a browser. */
type Seen = { node: N; o: unknown };
type Laid = N & { parentNode: Laid | null; style: Record<string, string>; doc: Doc & { box?: [number, number]; seen?: Seen[] } };
function layout(t: Awaited<ReturnType<typeof page>>, box: [number, number]) {
  const doc = t.doc as Laid["doc"];
  doc.box = box; doc.seen = [];
  const proto = Object.getPrototypeOf(doc.body);
  proto.getBoundingClientRect = function (this: Laid) {
    const onPage = (n: Laid | null): boolean => !!n && (n === (this.doc.body as unknown) || onPage(n.parentNode));
    const at = (this as Laid & { at?: [number, number] }).at;
    const [top, bottom] = !onPage(this) ? [0, 0] : at ? at : this.classList.contains("po-dialog") ? [16, 616] : this.classList.contains("po-dhead") ? [16, 88] : this.classList.contains("ac") ? this.doc.box! : [100, 120];
    return { top, bottom, height: bottom - top };
  };
  proto.scrollIntoView = function (this: Laid, o: unknown) { this.doc.seen!.push({ node: this, o }); };
  return doc.seen;
}
const startAns = (card?: unknown) => (m: string, p: string): Ans | undefined => (p === "/pack/registrations/m1/start/" ? { status: 200, body: { status: "in_registration", state_version: 8, ...(card === undefined ? {} : { activation_card: card }) } } : undefined);
async function started(before: unknown, after: unknown, box: [number, number]) {
  const t = await page({ reg: reg("ready_to_register", before), answers: startAns(after) });
  await t.attention();
  const seen = layout(t, box);
  await t.press("Start registration");
  return { t, seen };
}

test("Start: a card box above the pop-up's view is scrolled to at once, clear of the sticky head, and focus stays", async () => {
  for (const card of [held, { ...none, free_left: 0 }]) {
    const t = await page({ reg: reg("ready_to_register", none), answers: startAns(card) });
    await t.attention();
    const seen = layout(t, [-476, -276]);
    const focused = (t.doc as unknown as { activeElement: unknown }).activeElement;
    await t.press("Start registration");
    assert.equal(seen.length, 1);
    assert.equal(seen[0].node, t.cls("ac")[0]);
    assert.deepEqual({ ...(seen[0].o as object) }, { block: "start", behavior: "instant" });
    assert.equal((seen[0].node as Laid).style.scrollMarginTop, "80px");
    assert.equal((t.doc as unknown as { activeElement: unknown }).activeElement, focused);
    assert.ok(!t.attrs().includes(PIN));
  }
});

test("Start: a card box partly under the sticky head or past the bottom is scrolled to", async () => {
  for (const box of [[60, 260], [500, 700]] as [number, number][]) assert.equal((await started(none, held, box)).seen.length, 1, String(box));
});

test("Start: nothing moves when the box is fully in view, when the buyer needs no card, or when there is no card block", async () => {
  assert.equal((await started(none, held, [100, 300])).seen.length, 0, "in view");
  assert.equal((await started(notNeeded, notNeeded, [-476, -400])).seen.length, 0, "not needed");
  assert.equal((await started(undefined, undefined, [-476, -276])).seen.length, 0, "no block");
});

test("Start after the pop-up was closed and opened again: only the box on the page is scrolled to, not the old one", async () => {
  const t = await page({ reg: reg("ready_to_register", none), answers: startAns(held) });
  await t.attention();
  t.doc.fire("keydown", { key: "Escape" }); await t.settle();
  await t.attention();
  const seen = layout(t, [-476, -276]);
  await t.press("Start registration");
  assert.equal(seen.length, 1);
  assert.equal(seen[0].node, t.cls("ac")[0]);
});

test("opening the pop-up and Get a card never scroll", async () => {
  const t = await page({ reg: reg("in_registration", none), answers: (m, p) => { if (p !== "/pack/registrations/m1/card/") return undefined; t.state.reg = reg("in_registration", held); return ok; } });
  const seen = layout(t, [-476, -276]);
  await t.attention();
  await t.press("Get a card");
  assert.match(t.text(), /TEST-000123/);
  assert.equal(seen.length, 0);
});

test("Start with a card box drawn: about 5 seconds later the chip and the button switch, and the card stays", async (ctx) => {
  ctx.mock.timers.enable({ apis: ["setTimeout"] });
  const { t } = await started(none, held, [-476, -276]);
  const marks = () => t.buttons().filter((b) => b.textContent === "Mark registered").length;
  ctx.mock.timers.tick(4999);
  assert.equal(marks(), 0);
  ctx.mock.timers.tick(1);
  assert.equal(marks(), 1);
  assert.ok(!t.buttons().some((b) => b.textContent === "Start registration"));
  assert.match(t.cls("rg-head")[0].textContent, /In registration/);
  assert.match(t.cls("ac")[0].textContent, /TEST-000123.*0000-1111/);
});

/* Inline Show details: no pop-up, the page is the scroller. The window is 800 high (page() above); the member site's bar (.pdn) sticks to its top and,
   up to 1024px wide, the bottom menu (.mbn) is fixed at its bottom. The menu measures as nothing where it is hidden. */
async function inline(before: unknown, after: unknown, box: [number, number], bars: { top: number; nav?: [number, number] } = { top: 72 }) {
  const t = await page({ reg: reg("ready_to_register", before), answers: startAns(after) });
  await t.press("Show details", t.$("po-body"));
  const seen = layout(t, box);
  const bar = (cls: string, at: [number, number]) => { const n = t.doc.createElement("nav") as unknown as Laid & { at: [number, number] }; n.setAttribute("class", cls); n.at = at; t.doc.body.appendChild(n); return n; };
  const found: Record<string, unknown> = { ".pdn": bar("pdn", [0, bars.top]), ".mbn": bar("mbn", bars.nav ?? [0, 0]) };
  (t.doc as unknown as { querySelector: (s: string) => unknown }).querySelector = (s) => found[s] ?? null;
  const press = () => t.press("Start registration", t.$("po-body"));
  return { t, seen, press };
}

test("Start from inline Show details: a box above the page's view is scrolled to at once, clear of the measured top bar, and focus stays", async () => {
  for (const [top, margin] of [[72, "80px"], [56, "64px"]] as const) {
    const x = await inline(none, held, [-1119, -919], { top });
    const focused = (x.t.doc as unknown as { activeElement: unknown }).activeElement;
    await x.press();
    assert.equal(x.seen.length, 1);
    assert.ok((x.seen[0].node as Laid).classList.contains("ac"));
    assert.deepEqual({ ...(x.seen[0].o as object) }, { block: "start", behavior: "instant" });
    assert.equal((x.seen[0].node as Laid).style.scrollMarginTop, margin);
    assert.equal((x.t.doc as unknown as { activeElement: unknown }).activeElement, focused);
    assert.ok(!x.t.attrs().includes(PIN));
  }
});

test("Start from inline Show details: under the top bar, behind the bottom menu or past the window counts as out of view; fully between them does not", async () => {
  const phone = { top: 56, nav: [732, 800] as [number, number] };
  const scrolls = async (box: [number, number], bars: { top: number; nav?: [number, number] }) => { const x = await inline(none, held, box, bars); await x.press(); return x.seen.length; };
  assert.equal(await scrolls([40, 240], phone), 1, "under the top bar");
  assert.equal(await scrolls([600, 760], phone), 1, "behind the bottom menu");
  assert.equal(await scrolls([700, 900], { top: 72 }), 1, "past the window");
  assert.equal(await scrolls([600, 760], { top: 72 }), 0, "no bottom menu: in view");
  assert.equal(await scrolls([56, 732], phone), 0, "just fits");
});

test("Start from inline Show details: nothing moves when the buyer needs no card or there is no card block", async () => {
  for (const [before, after] of [[notNeeded, notNeeded], [undefined, undefined]]) {
    const x = await inline(before, after, [-476, -276]);
    await x.press();
    assert.equal(x.seen.length, 0);
  }
});

test("Start pressed in the pop-up while the same row's Show details is open behind it: only the pop-up scrolls", async () => {
  const x = await inline(none, held, [-476, -276]);
  await x.t.attention();
  await x.t.press("Start registration");
  assert.equal(x.t.$("po-body").all((n) => n.classList.contains("ac")).length, 1, "the box behind is drawn too");
  assert.equal(x.seen.length, 1);
  assert.equal(x.seen[0].node, x.t.cls("ac")[0]);
});

test("Start from inline Show details after the buyer's pop-up was opened and closed: the inline box is scrolled to, the closed pop-up does not count", async () => {
  const x = await inline(none, held, [-476, -276]);
  await x.t.attention();
  x.t.doc.fire("keydown", { key: "Escape" }); await x.t.settle();
  await x.press();
  assert.equal(x.seen.length, 1);
  assert.equal(x.seen[0].node, x.t.$("po-body").all((n) => n.classList.contains("ac"))[0]);
});
