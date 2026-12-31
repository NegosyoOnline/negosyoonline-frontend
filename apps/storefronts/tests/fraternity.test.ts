/* The fraternity portal (ClickUp z8uq9n1f7z): which hosts reach it, who may see what, and what is drawn. The API is the local
   stand-in (dev/mock-fraternity-api.mjs), called in place of fetch. */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match.js";
import { matchHas } from "next/dist/shared/lib/router/utils/prepare-destination.js";
import { createStub, MOCK_PASSWORD } from "../dev/mock-fraternity-api.mjs";
import nextConfig from "../next.config.ts";
import * as route from "../src/app/fraternity-site/[[...path]]/route.ts";
import { FRATERNITY_ASSETS } from "../src/lib/fraternity/assets.ts";
import { fraternityHosts } from "../src/lib/fraternity/hosts.ts";
import { SWITCHES } from "../src/lib/fraternity/switches.ts";

const HOST = "clan.example.test";
const OTHER = "store.example.test";
const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const MEMBER = "mock-member-token-0000000000";
const ADMIN = "mock-admin-token-00000000000";
const PREFIX = "/storefront/v1/fraternity/";

const MEMBER_PAGES = ["dashboard", "members", "events", "announcements", "heritage", "account"];
const ADMIN_PAGES = ["admin", "admin/members", "admin/roster", "admin/claims", "admin/batches", "admin/announcements", "admin/events", "admin/events/rsvps?id=e_one", "admin/heritage", "admin/sms", "admin/sms/history", "admin/sms/campaign?id=s_one", "admin/audit"];
const PUBLIC_PAGES = ["", "login", "claim", "forgot-password", "privacy-policy"];

type Sent = { route: string; body: Record<string, unknown> };
type Answer = { status: number; body?: unknown; bytes?: Uint8Array; type?: string };
type Override = (route: string, body: Record<string, unknown>) => Answer | undefined;
type Stub = (route: string, body: Record<string, unknown>) => Answer;

/* Runs with the fraternity host configured and the API stood in; returns what was sent to the API. */
async function withApi<T>(run: (sent: Sent[]) => Promise<T>, o: { override?: Override; empty?: boolean; hosts?: string; logs?: string[] } = {}): Promise<T> {
  const names = ["STOREFRONT_API_BASE", "STOREFRONT_SERVER_SECRET", "STOREFRONT_HOST_ALIASES", "STOREFRONT_FRATERNITY_HOSTS", "VERCEL"];
  const before = { fetch: globalThis.fetch, error: console.error, env: names.map((n) => process.env[n]) };
  const stub = createStub({ empty: o.empty });
  const sent: Sent[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.ok(url.pathname.startsWith(PREFIX), `unexpected call ${url.pathname}`);
    assert.equal(init?.method, "POST");
    assert.equal((init?.headers as Record<string, string>).Authorization, `Bearer ${secret}`);
    const name = url.pathname.slice(PREFIX.length).replace(/\/$/, "");
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : Object.fromEntries(init?.body as FormData);
    sent.push({ route: name, body });
    const a: Answer = o.override?.(name, body) ?? stub(name, body);
    if (a.bytes) return new Response(new Uint8Array(a.bytes), { status: a.status, headers: { "Content-Type": a.type ?? "" } });
    return Response.json(a.body, { status: a.status });
  }) as typeof fetch;
  console.error = (...args: unknown[]) => { o.logs?.push(args.map(String).join(" ")); };
  Object.assign(process.env, { STOREFRONT_API_BASE: "http://api.test", STOREFRONT_SERVER_SECRET: secret, STOREFRONT_HOST_ALIASES: "", STOREFRONT_FRATERNITY_HOSTS: o.hosts ?? HOST, VERCEL: "" });
  try {
    return await run(sent);
  } finally {
    globalThis.fetch = before.fetch;
    console.error = before.error;
    names.forEach((n, i) => { if (before.env[i] === undefined) delete process.env[n]; else process.env[n] = before.env[i]; });
  }
}

type Ask = { token?: string; binding?: string; host?: string; form?: Record<string, string | string[] | Blob>; origin?: string | null; fetchSite?: string | null; multipart?: boolean };

async function ask(page: string, o: Ask = {}): Promise<{ status: number; headers: Headers; text: string; cookies: string[] }> {
  const host = o.host ?? HOST;
  const [name, search] = page.split("?");
  const headers: Record<string, string> = { host };
  const cookies = [o.token ? `__Host-no_member=${o.token}` : "", o.binding ? `__Host-no_member_pre=${o.binding}` : ""].filter(Boolean);
  if (cookies.length) headers.cookie = cookies.join("; ");
  let body: URLSearchParams | FormData | undefined;
  if (o.form) {
    body = o.multipart ? new FormData() : new URLSearchParams();
    for (const [key, value] of Object.entries(o.form)) for (const v of [value].flat()) (body as FormData).append(key, v as string);
    if (o.origin !== null) headers.origin = o.origin ?? `https://${host}`;
    if (o.fetchSite !== null) headers["sec-fetch-site"] = o.fetchSite ?? "same-origin";
  }
  const request = new Request(`https://${host}/${name}${search ? `?${search}` : ""}`, { method: o.form ? "POST" : "GET", headers, body });
  const response = await route.GET(request, { params: Promise.resolve({ path: name ? name.split("/") : [] }) });
  return { status: response.status, headers: response.headers, text: await response.text(), cookies: response.headers.getSetCookie() };
}

/* --- which requests reach the internal tree ------------------------------------------------------------ */

type Rule = { source: string; has?: Parameters<typeof matchHas>[2]; destination?: string; headers?: { key: string; value: string }[] };

function matches(rule: Rule, host: string, pathname: string): boolean {
  if (!getPathMatch(rule.source, { removeUnnamedParams: true })(pathname)) return false;
  return !rule.has || Boolean(matchHas({ headers: { host } } as unknown as Parameters<typeof matchHas>[0], {}, rule.has, []));
}

async function rules(hosts: string | undefined) {
  const before = process.env.STOREFRONT_FRATERNITY_HOSTS;
  if (hosts === undefined) delete process.env.STOREFRONT_FRATERNITY_HOSTS;
  else process.env.STOREFRONT_FRATERNITY_HOSTS = hosts;
  try {
    const rewrites = (await nextConfig.rewrites!()) as { beforeFiles: Rule[] };
    return { rewrites: rewrites.beforeFiles, headers: (await nextConfig.headers!()) as Rule[] };
  } finally {
    if (before === undefined) delete process.env.STOREFRONT_FRATERNITY_HOSTS;
    else process.env.STOREFRONT_FRATERNITY_HOSTS = before;
  }
}

const PATHS = ["/", "/login", "/dashboard", "/admin/sms", "/favicon.ico", "/robots.txt", "/privacy-policy", "/assets/sante/css/pack-home.css", "/fraternity-site", "/fraternity-site/login", "/dashboard/sw.js"];
const fraternityRule = (rule: Rule) => Boolean(rule.destination?.startsWith("/fraternity-site"));

test("with STOREFRONT_FRATERNITY_HOSTS unset, empty or junk there is no fraternity rewrite and no header rule", async () => {
  for (const value of [undefined, "", "  ", ",,", "not a host,*.example.test,.*"]) {
    const { rewrites, headers } = await rules(value);
    assert.equal(rewrites.filter(fraternityRule).length, 0, String(value));
    assert.equal(headers.filter((r) => r.has?.some((h) => h.type === "host")).length, 0, String(value));
  }
});

test("a host that is not a fraternity host never matches a fraternity rewrite or header rule", async () => {
  const { rewrites, headers } = await rules(`${HOST}, second.example.test`);
  const others = [OTHER, "localhost:3002", "www.clan.example.test", "clanxexample.test", "clan.example.test.evil.test", "evil-clan.example.test", ""];
  for (const host of others) {
    for (const p of PATHS) {
      assert.ok(!rewrites.filter(fraternityRule).some((r) => matches(r, host, p)), `${host} ${p}`);
      assert.ok(!headers.filter((r) => r.has).some((r) => matches(r, host, p)), `${host} ${p}`);
    }
  }
});

test("on a fraternity host every page goes to the internal tree; its assets and Next's files do not", async () => {
  const { rewrites, headers } = await rules(`HTTPS://${HOST.toUpperCase()}:443/`);
  const first = (p: string, host = HOST) => rewrites.filter(fraternityRule).find((r) => matches(r, host, p))?.destination;
  for (const p of ["/", "/login", "/dashboard", "/admin/sms", "/favicon.ico", "/assets/sante/css/pack-home.css", "/dashboard/sw.js", "/manifest.webmanifest"]) assert.equal(first(p), "/fraternity-site/:path", p);
  assert.equal(first("/login", `${HOST}:3751`), "/fraternity-site/:path");
  for (const p of ["/fraternity-site", "/fraternity-site/login"]) assert.equal(first(p), "/fraternity-site/not-found", p);
  for (const p of ["/assets/fraternity/fraternity.css", "/_next/static/x.js", "/.well-known/negosyoonline-probe"]) assert.equal(first(p), undefined, p);
  /* The fraternity's policy is last, so it replaces the store's on this host. */
  const policy = headers.filter((r) => matches(r, HOST, "/")).flatMap((r) => r.headers!).filter((h) => h.key === "Content-Security-Policy").at(-1)!.value;
  assert.match(policy, /script-src 'self';/);
  assert.doesNotMatch(policy, /facebook|fonts\.|unsafe/);
});

test("the internal tree answers 404 on any other host, without asking the API", async () => {
  await withApi(async (sent) => {
    for (const page of ["", "login", "dashboard", "admin", "fraternity-site"]) {
      const res = await ask(page, { host: OTHER, token: ADMIN });
      assert.equal(res.status, 404, page);
      assert.doesNotMatch(res.text, /Broadsword|fraternity/i);
    }
    assert.equal(sent.length, 0);
  });
  await withApi(async (sent) => {
    assert.equal((await ask("", {})).status, 404);
    assert.equal(sent.length, 0);
  }, { hosts: "" });
});

test("a configured host where the API serves no fraternity is the neutral 404; an API that is down says so", async () => {
  await withApi(async () => {
    const res = await ask("login");
    assert.equal(res.status, 404);
    assert.doesNotMatch(res.text, /Broadsword/);
  }, { override: () => ({ status: 404, body: { error: {} } }) });
  await withApi(async () => assert.equal((await ask("login")).status, 503), { override: () => ({ status: 502, body: {} }) });
});

test("unknown paths, and the internal tree asked for by name on the fraternity host, are the fraternity's own 404", async () => {
  await withApi(async () => {
    for (const page of ["nope", "fraternity-site", "not-found", "admin/nope", "dashboard/account", "assets/sante/css/pack-home.css", "constructor", "__proto__", "members/photo/a.b"]) {
      const res = await ask(page, { token: ADMIN });
      assert.equal(res.status, 404, page);
      assert.match(res.text, /Page not found/, page);
      assert.match(res.text, /Broadsword Clan/, page);
    }
  });
});

/* --- who may see what ---------------------------------------------------------------------------------- */

test("a signed-out visitor is sent to /login from every private page, file and action", async () => {
  await withApi(async (sent) => {
    for (const page of [...MEMBER_PAGES, ...ADMIN_PAGES, "members/photo/p_one", "heritage/file/h_1"]) {
      const res = await ask(page);
      assert.equal(res.status, 303, page);
      assert.equal(res.headers.get("location"), "/login", page);
    }
    for (const page of ["account", "events", "admin/members", "admin/sms"]) assert.equal((await ask(page, { form: { action: "save" } })).headers.get("location"), "/login", page);
    assert.ok(sent.every((s) => s.route === "site"), "nothing private was asked for");
  });
});

test("a session the API no longer accepts is sent to /login and its cookie is cleared", async () => {
  await withApi(async () => {
    for (const page of [...MEMBER_PAGES, ...ADMIN_PAGES]) {
      const res = await ask(page, { token: "dead-token-000000000000" });
      assert.equal(res.headers.get("location"), "/login", page);
      assert.ok(res.cookies.some((c) => c.startsWith("__Host-no_member=;") && c.includes("Max-Age=0")), page);
    }
  });
});

test("a member who is not an admin gets the 404 on every admin page and action", async () => {
  await withApi(async (sent) => {
    for (const page of ADMIN_PAGES) {
      const res = await ask(page, { token: MEMBER });
      assert.equal(res.status, 404, page);
      assert.match(res.text, /Page not found/, page);
    }
    for (const page of ["admin/members", "admin/members/export", "admin/events/export", "admin/sms", "admin/roster"]) {
      assert.equal((await ask(page, { token: MEMBER, form: { action: "export", id: "x" } })).status, 404, page);
    }
    assert.ok(!sent.some((s) => s.route.startsWith("admin/")));
    assert.doesNotMatch((await ask("dashboard", { token: MEMBER })).text, /href="\/admin"/);
    assert.match((await ask("dashboard", { token: ADMIN })).text, /href="\/admin"/);
  });
});

test("every POST from another origin, or from nowhere, is refused before anything is read or sent", async () => {
  const posting = ["login", "claim", "forgot-password", "signout", "events", "account", "admin/members", "admin/members/export", "admin/roster", "admin/claims", "admin/batches", "admin/announcements", "admin/events", "admin/events/export", "admin/heritage", "admin/sms"];
  await withApi(async (sent) => {
    for (const page of posting) {
      for (const o of [{ origin: "https://evil.example.test" }, { fetchSite: "cross-site" }, { origin: null, fetchSite: null }, { origin: `https://${OTHER}`, fetchSite: null }]) {
        const res = await ask(page, { token: ADMIN, binding: "b".repeat(20), form: { action: "request", contact: "a@example.test" }, ...o });
        assert.equal(res.status, 403, `${page} ${JSON.stringify(o)}`);
      }
    }
    assert.ok(sent.every((s) => s.route === "site"));
  });
});

/* --- what is drawn ------------------------------------------------------------------------------------- */

test("no page on a fraternity host carries a store mark, and the only script is the portal's own", async () => {
  await withApi(async () => {
    for (const page of [...PUBLIC_PAGES, ...MEMBER_PAGES, ...ADMIN_PAGES, "nope"]) {
      const res = await ask(page, { token: page === "login" || page === "claim" ? undefined : ADMIN });
      assert.ok(res.status === 200 || page === "nope", `${page} ${res.status}`);
      assert.doesNotMatch(res.text, /sant[eé]|\bTWC\b|negosyo|barley|\/assets\/sante|rel="manifest"|serviceWorker|facebook|fbq\(|chat-widget|fonts\.googleapis/i, page);
      assert.deepEqual([...res.text.matchAll(/<script[^>]*src="([^"?]+)/g)].map((m) => m[1]), ["/assets/fraternity/fraternity.js"], page);
      assert.doesNotMatch(res.text, /<script(?![^>]*src=)|\sstyle="|\son[a-z]+="/, `${page}: nothing inline`);
      assert.equal(res.headers.get("cache-control"), "no-store", page);
      assert.equal(res.headers.get("x-robots-tag"), "noindex", page);
    }
  });
});

const EVIL = `"><script>alert(1)</script>`;

/** The stand-in's answer with every piece of text replaced. */
function poisoned(value: unknown, key = ""): unknown {
  if (Array.isArray(value)) return value.map((v) => poisoned(v, key));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, poisoned(v, k)]));
  return typeof value === "string" && !["role", "token", "mode", "state", "kind"].includes(key) ? EVIL : value;
}

test("text from the API is escaped wherever it is drawn", async () => {
  const stub = createStub();
  stub("admin/heritage/save", { token: ADMIN, kind: "photo", title: "t", body: "b", file: "x" });
  await withApi(async () => {
    for (const page of [...PUBLIC_PAGES, ...MEMBER_PAGES, ...ADMIN_PAGES]) {
      const res = await ask(page, { token: page === "login" || page === "claim" ? undefined : ADMIN });
      assert.doesNotMatch(res.text, /<script>alert|"><script/, page);
    }
  }, {
    override: (name, body) => {
      const a = stub(name, body);
      const poison = poisoned("body" in a ? a.body : undefined) as Record<string, Record<string, unknown>>;
      if (poison?.me) poison.me.role = "admin";
      return "body" in a ? { ...a, body: poison } : a;
    },
  });
});

test("email and mobile are drawn only when the answer holds them", async () => {
  const card = { id: "p_x", full_name: "Quiet Sample", batch: 3, city: "", profession: "", business: "", link: "javascript:alert(1)", has_photo: false };
  await withApi(async () => {
    const res = await ask("members", { token: MEMBER });
    const rows = res.text.slice(res.text.indexOf("listrow"), res.text.indexOf("</main>"));
    assert.match(rows, /Quiet Sample/);
    assert.doesNotMatch(rows, /mailto:|tel:|javascript:|undefined/);
  }, { override: (name) => (name === "members" ? { status: 200, body: { items: [card], page: 1, pages: 1, total: 1 } } : undefined) });
});

test("empty lists say so, and nothing is made up", async () => {
  await withApi(async () => {
    const dashboard = (await ask("dashboard", { token: MEMBER })).text;
    for (const text of ["No announcements yet", "No upcoming event", "No members to show yet"]) assert.ok(dashboard.includes(text), text);
    assert.match((await ask("events", { token: MEMBER })).text, /No upcoming events/);
    assert.match((await ask("heritage", { token: MEMBER })).text, /will be filled with approved historical information/);
    assert.match((await ask("admin/claims", { token: ADMIN })).text, /No claims here/);
    assert.match((await ask("admin/sms/history", { token: ADMIN })).text, /No messages yet/);
    assert.match((await ask("")).text, />35</);
  }, { empty: true });
});

test("a list the API cannot answer shows a retry page, not an empty list", async () => {
  await withApi(async () => {
    for (const page of ["announcements", "admin/audit"]) {
      const res = await ask(page, { token: ADMIN });
      assert.equal(res.status, 503, page);
      assert.match(res.text, /Try again/, page);
    }
  }, { override: (name) => (name === "announcements" || name === "admin/audit" ? { status: 500, body: {} } : undefined) });
});

/* --- sign-in, claim and account ------------------------------------------------------------------------ */

/** Every answer body and console line of a run, so that a password can be looked for in all of them. */
const noPassword = (seen: string[], ...passwords: string[]) => { for (const p of passwords) assert.ok(!seen.some((text) => text.includes(p)), "a password came back"); };
const all = (res: Awaited<ReturnType<typeof ask>>) => [res.text, res.cookies.join("\n"), res.headers.get("location") ?? ""].join("\n");
const OLD_SIGNIN = /^signin\/(request|resend|verify)$/;

test("/login asks for email and password, offers the two other ways in, and mentions no code or mobile number", async () => {
  await withApi(async () => {
    const { text } = await ask("login");
    assert.match(text, /<input[^>]*name="email" type="email"[^>]*autocomplete="username"/);
    assert.match(text, /<input[^>]*name="password" type="password"[^>]*autocomplete="current-password"/);
    assert.match(text, /name="keep"/);
    assert.match(text, /href="\/forgot-password">Forgot password\?</);
    assert.match(text, /href="\/claim">Create an account</);
    assert.doesNotMatch(text, /mobile|code/i);
    assert.doesNotMatch(/<input[^>]*type="password"[^>]*>/.exec(text)![0], /value=|maxlength/);
  });
});

test("sign-in: one call with the password as typed; unticked, the cookie ends with the browser", async () => {
  const seen: string[] = [];
  await withApi(async (sent) => {
    const kept = await ask("login", { form: { email: " alex@example.test ", password: MOCK_PASSWORD, keep: "1" } });
    assert.equal(kept.headers.get("location"), "/dashboard");
    assert.match(kept.cookies.find((c) => c.startsWith("__Host-no_member="))!, /Max-Age=2592000/);
    assert.deepEqual(sent.at(-1), { route: "signin", body: { host: HOST, visitor_ip: "", email: "alex@example.test", password: MOCK_PASSWORD } });
    const brief = await ask("login", { form: { email: "alex@example.test", password: MOCK_PASSWORD } });
    const session = brief.cookies.find((c) => c.startsWith("__Host-no_member="))!;
    assert.doesNotMatch(session, /Max-Age|Expires/);
    assert.match(session, /HttpOnly; SameSite=Lax; Secure/);
    const spaced = `  ${MOCK_PASSWORD}  `;
    seen.push(all(kept), all(brief), all(await ask("login", { form: { email: "alex@example.test", password: spaced } })));
    assert.equal(sent.at(-1)!.body.password, spaced, "not trimmed");
  }, { logs: seen });
  noPassword(seen, MOCK_PASSWORD);
});

test("sign-in refusals: the API's words, the email kept, no session and no password anywhere", async () => {
  const seen: string[] = [];
  const typed = "typed-secret-value-1";
  await withApi(async (sent) => {
    for (const [email, password, status, words] of [
      ["alex@example.test", typed, 400, "That email and password do not match."],
      ["suspended@example.test", MOCK_PASSWORD, 403, "This membership is suspended."],
      ["limited@example.test", typed, 429, "Too many tries."],
    ] as const) {
      const res = await ask("login", { form: { email, password, keep: "1" } });
      assert.equal(res.status, status, email);
      assert.ok(res.text.includes(words), words);
      assert.ok(res.text.includes(`value="${email}"`), "email kept");
      assert.match(res.text, /name="keep" value="1" checked/);
      assert.ok(!res.cookies.some((c) => c.startsWith("__Host-no_member=")));
      seen.push(all(res));
    }
    sent.length = 0;
    for (const [form, words] of [[{ email: "", password: typed }, "Enter your email."], [{ email: "a@example.test", password: "" }, "Enter your password."], [{ email: "a@example.test", password: typed.repeat(7) }, "Use at most 128 characters."]] as const) {
      const res = await ask("login", { form });
      assert.equal(res.status, 400, words);
      assert.ok(res.text.includes(words), words);
      seen.push(all(res));
    }
    assert.ok(sent.every((s) => s.route === "site"), "refused before the API");
    assert.ok(!sent.some((s) => OLD_SIGNIN.test(s.route)));
  }, { logs: seen });
  for (const status of [500, 502]) await withApi(async () => {
    const res = await ask("login", { form: { email: "a@example.test", password: typed } });
    assert.equal(res.status, 503);
    assert.match(res.text, /We could not reach the server/);
    seen.push(all(res));
  }, { logs: seen, override: (name) => (name === "signin" ? { status, body: {} } : undefined) });
  noPassword(seen, typed, MOCK_PASSWORD);
});

test("create an account: a password typed twice, the code by email, then the received page", async () => {
  const seen: string[] = [];
  const password = "brand-new-secret-77";
  const fields = { action: "start", first_name: "Casey", last_name: "Sample", batch: "7", email: "casey@example.test", mobile: "09170000003", note: "Hello", password, password_again: password };
  await withApi(async (sent) => {
    const page = (await ask("claim")).text;
    assert.match(page, /<h1>Create your account<\/h1>/);
    assert.match(page, /Your email must be confirmed so a forgotten password can be recovered\./);
    assert.ok(page.includes("At least 8 characters. Not a common word, not only numbers, not close to your name or email."));
    assert.doesNotMatch(page, /type="radio"|name="prove"/);
    assert.equal((page.match(/autocomplete="new-password"/g) ?? []).length, 2);

    const before = sent.length;
    for (const [patch, field, words] of [
      [{ password_again: `${password}x` }, "password_again", "The two passwords do not match."],
      [{ password: password.repeat(7), password_again: password.repeat(7) }, "password", "Use at most 128 characters."],
      [{ password: "", password_again: "" }, "password", "Enter a password."],
    ] as const) {
      const res = await ask("claim", { form: { ...fields, ...patch } });
      assert.equal(res.status, 400);
      assert.ok(res.text.includes(`id="${field}-error">${words}`), words);
      seen.push(all(res));
    }
    assert.ok(sent.slice(before).every((s) => s.route === "site"), "refused before the API");

    for (const [patch, field, words] of [
      [{ batch: "36" }, "batch", "Choose a batch from 1 to 35."],
      [{ password: "password123", password_again: "password123" }, "password", "This password is too common."],
      [{ password: "12345678901", password_again: "12345678901" }, "password", "This password is entirely numeric."],
      [{ password: "short1", password_again: "short1" }, "password", "This password is too short."],
    ] as const) {
      const res = await ask("claim", { form: { ...fields, ...patch } });
      assert.equal(res.status, 400);
      assert.match(res.text, new RegExp(`id="${field}-error">${words.replace(".", "\\.")}`));
      for (const kept of ['value="Casey"', 'value="Sample"', 'value="casey@example.test"', 'value="09170000003"', ">Hello</textarea>"]) assert.ok(res.text.includes(kept), kept);
      seen.push(all(res));
    }

    const started = await ask("claim", { form: fields });
    assert.match(started.text, /We sent a 6-digit code to your email s\*\*\*@example\.test/);
    assert.match(started.text, /forgotten password can be recovered/);
    const { body } = sent.at(-1)!;
    assert.deepEqual(Object.keys(body).sort(), ["batch", "binding", "email", "first_name", "host", "last_name", "mobile", "note", "password", "visitor_ip"]);
    assert.deepEqual([body.batch, body.password, body.mobile], [7, password, "+639170000003"]);
    const binding = /__Host-no_member_pre=([^;]+)/.exec(started.cookies.join())![1];

    const again = await ask("claim", { binding, form: { action: "resend", masked: "s***@example.test", wait: "0" } });
    assert.match(again.text, /We asked for a new code/);
    const wrong = await ask("claim", { binding, form: { action: "verify", code: "000000", masked: "s***@example.test" } });
    assert.equal(wrong.status, 400);
    assert.match(wrong.text, /That code is not right/);
    const done = await ask("claim", { binding, form: { action: "verify", code: "123456" } });
    assert.match(done.text, /An administrator will check it\. Once your membership is verified, sign in with your email and password\./);
    assert.equal(sent.at(-1)!.route, "claim/finish");
    assert.ok(!done.cookies.some((c) => c.startsWith("__Host-no_member=")));
    seen.push(all(started), all(again), all(wrong), all(done));
  }, { logs: seen });
  noPassword(seen, password, "password123", "12345678901", "short1");
});

test("forgot password: email, then code and new password on one page, then back to sign-in", async () => {
  const seen: string[] = [];
  const password = "another-new-secret-5";
  await withApi(async (sent) => {
    assert.match((await ask("forgot-password")).text, /name="email" type="email"[^>]*autocomplete="username"/);
    assert.equal((await ask("forgot-password", { form: { action: "start", email: " " } })).status, 400);

    const known = await ask("forgot-password", { form: { action: "start", email: "alex@example.test" } });
    const binding = /__Host-no_member_pre=([^;]+)/.exec(known.cookies.join())![1];
    assert.deepEqual(sent.at(-1), { route: "password/forgot", body: { host: HOST, visitor_ip: "", binding, email: "alex@example.test" } });
    const unknown = await ask("forgot-password", { binding, form: { action: "start", email: "nobody@example.test" } });
    assert.equal(unknown.text, known.text, "the same words for a known and an unknown email");
    for (const want of [/name="code"[^>]*autocomplete="one-time-code"/, /name="password" type="password"[^>]*autocomplete="new-password"/, /name="password_again" type="password"/, /data-countdown="30"/]) assert.match(known.text, want);
    const message = "If that email is registered, we sent it a code.";

    const resent = await ask("forgot-password", { binding, form: { action: "resend", message, wait: "0" } });
    assert.match(resent.text, /We asked for a new code/);
    assert.equal(sent.at(-1)!.route, "password/resend");

    const before = sent.length;
    const differs = await ask("forgot-password", { binding, form: { action: "verify", message, code: "123456", password, password_again: `${password}x` } });
    assert.equal(differs.status, 400);
    assert.match(differs.text, /id="password_again-error">The two passwords do not match\./);
    const long = await ask("forgot-password", { binding, form: { action: "verify", message, code: "123456", password: password.repeat(7), password_again: password.repeat(7) } });
    assert.match(long.text, /id="password-error">Use at most 128 characters\./);
    assert.ok(sent.slice(before).every((s) => s.route === "site"), "refused before the API");

    const common = await ask("forgot-password", { binding, form: { action: "verify", message, code: "123456", password: "password123", password_again: "password123" } });
    assert.equal(common.status, 400);
    assert.match(common.text, /id="password-error">This password is too common\./);
    const wrong = await ask("forgot-password", { binding, form: { action: "verify", message, code: "000000", password, password_again: password } });
    assert.match(wrong.text, /id="code-error">That code is not right\./);
    assert.ok(wrong.text.includes(message));

    const done = await ask("forgot-password", { binding, token: MEMBER, form: { action: "verify", message, code: "123456", password, password_again: password } });
    assert.equal(done.headers.get("location"), "/login?done=password-reset");
    assert.deepEqual(sent.at(-1), { route: "password/reset", body: { host: HOST, visitor_ip: "", binding, code: "123456", password } });
    for (const name of ["__Host-no_member=;", "__Host-no_member_pre=;"]) assert.ok(done.cookies.some((c) => c.startsWith(name)), name);
    assert.ok((await ask("login?done=password-reset")).text.includes("Your password was changed. Sign in with the new one."));
    assert.equal((await ask("forgot-password", { form: { action: "verify", code: "123456", password, password_again: password } })).headers.get("location"), "/forgot-password");
    seen.push(...[known, unknown, resent, differs, long, common, wrong, done].map(all));
  }, { logs: seen });
  noPassword(seen, password, "password123");
});

test("a reset whose code is used up or expired says so in the API's words", async () => {
  for (const [code, message] of [["code_expired", "That code has expired."], ["code_burned", "Too many wrong codes."]]) {
    await withApi(async () => {
      const res = await ask("forgot-password", { binding: "b".repeat(20), form: { action: "verify", message: "m", code: "123456", password: "long-enough-secret", password_again: "long-enough-secret" } });
      assert.equal(res.status, 400);
      assert.ok(res.text.includes(message));
    }, { override: (name) => (name === "password/reset" ? { status: 400, body: { error: { code, message } } } : undefined) });
  }
});

test("account: change password, with each refusal under its own box", async () => {
  const seen: string[] = [];
  const next = "my-next-secret-phrase";
  const form = { action: "password", current_password: MOCK_PASSWORD, new_password: next, new_password_again: next };
  await withApi(async (sent) => {
    const page = (await ask("account", { token: MEMBER })).text;
    assert.match(page, /<summary>Change password<\/summary>/);
    assert.match(page, /name="current_password" type="password"[^>]*autocomplete="current-password"/);

    const before = sent.length;
    for (const [patch, field, words] of [
      [{ current_password: "" }, "current_password", "Enter your current password."],
      [{ new_password_again: `${next}x` }, "new_password_again", "The two passwords do not match."],
      [{ new_password: next.repeat(7), new_password_again: next.repeat(7) }, "new_password", "Use at most 128 characters."],
    ] as const) {
      const res = await ask("account", { token: MEMBER, form: { ...form, ...patch } });
      assert.equal(res.status, 400);
      assert.ok(res.text.includes(`id="${field}-error">${words}`), words);
      assert.match(res.text, /<details open>/);
      seen.push(all(res));
    }
    assert.ok(!sent.slice(before).some((s) => s.route === "me/password"), "refused before the API");

    const wrong = await ask("account", { token: MEMBER, form: { ...form, current_password: "not-the-password" } });
    assert.equal(wrong.status, 400);
    assert.match(wrong.text, /id="current_password-error">That is not your current password\./);
    const weak = await ask("account", { token: MEMBER, form: { ...form, new_password: "password123", new_password_again: "password123" } });
    assert.match(weak.text, /id="new_password-error">This password is too common\./);

    const changed = await ask("account", { token: MEMBER, form });
    assert.equal(changed.headers.get("location"), "/account?done=password");
    assert.deepEqual(sent.at(-1), { route: "me/password", body: { host: HOST, visitor_ip: "", token: MEMBER, current_password: MOCK_PASSWORD, new_password: next } });
    assert.ok((await ask("account?done=password", { token: MEMBER })).text.includes("Your password was changed. Your other devices were signed out."));
    seen.push(all(wrong), all(weak), all(changed));
  }, { logs: seen });
  await withApi(async () => {
    const res = await ask("account", { token: MEMBER, form });
    assert.equal(res.status, 429);
    assert.match(res.text, /Too many tries/);
    seen.push(all(res));
  }, { logs: seen, override: (name) => (name === "me/password" ? { status: 429, body: { error: { code: "rate_limited", message: "Too many tries." } } } : undefined) });
  noPassword(seen, next, MOCK_PASSWORD, "not-the-password", "password123");
});

test("batch options are 1 to 35 only", async () => {
  await withApi(async () => {
    const values = [...(await ask("claim")).text.matchAll(/<option value="(\d+)"/g)].map((m) => Number(m[1]));
    assert.deepEqual(values, Array.from({ length: 35 }, (_, i) => i + 1));
  });
});

test("account: a new batch asks for review, preferences are sent as booleans, a contact change goes step by step", async () => {
  await withApi(async (sent) => {
    const profile = { action: "profile", first_name: "Alex", last_name: "Sample", batch: "22", city: "", profession: "", business: "", link: "" };
    assert.equal((await ask("account", { token: MEMBER, form: profile })).headers.get("location"), "/account?done=batch");
    assert.deepEqual(sent.slice(-2).map((s) => s.route), ["me/update", "me/batch"]);
    assert.equal(sent.at(-1)!.body.batch, 22);

    await ask("account", { token: MEMBER, form: { action: "preferences", sms_opt_in: "1" } });
    assert.deepEqual([sent.at(-1)!.body.share_contact, sent.at(-1)!.body.sms_opt_in], [false, true]);

    const gate = await ask("account", { token: MEMBER, form: { action: "gate-send", kind: "email" } });
    assert.match(gate.text, /Security check/);
    assert.match(gate.text, /data-countdown="30"/);
    assert.match((await ask("account", { token: MEMBER, form: { action: "gate-verify", kind: "email", code: "123456" } })).text, /New email address/);
    assert.match((await ask("account", { token: MEMBER, form: { action: "new-send", kind: "email", value: "new@example.test" } })).text, /Confirm change/);
    assert.deepEqual([sent.at(-1)!.body.kind, sent.at(-1)!.body.value], ["email", "new@example.test"]);
    assert.equal((await ask("account", { token: MEMBER, form: { action: "new-verify", kind: "email", code: "123456" } })).headers.get("location"), "/account?done=contact");

    assert.equal((await ask("account", { token: MEMBER, form: { action: "signout-others" } })).headers.get("location"), "/account?done=devices");
  });
});

test("a second request for a code during the wait shows the API's message", async () => {
  await withApi(async () => {
    const res = await ask("account", { token: MEMBER, form: { action: "new-send", kind: "email", value: "n@example.test", masked: "n***@example.test", wait: "20" } });
    assert.equal(res.status, 429);
    assert.match(res.text, /Please wait 20 seconds/);
    assert.match(res.text, /Confirm change/);
  }, { override: (name) => (name === "me/contact/new-send" ? { status: 429, body: { error: { code: "rate_limited", message: "Please wait 20 seconds." } } } : undefined) });
});

test("sign out ends the session and clears the cookie", async () => {
  await withApi(async (sent) => {
    const res = await ask("signout", { token: MEMBER, form: {} });
    assert.equal(res.headers.get("location"), "/login");
    assert.equal(sent.at(-1)!.route, "signout");
    assert.ok(res.cookies.some((c) => c.startsWith("__Host-no_member=;")));
  });
});

test("a photo and a heritage file pass through privately; an oversized or wrong file is not sent on", async () => {
  await withApi(async (sent) => {
    const photo = await ask("members/photo/p_one", { token: MEMBER });
    assert.equal(photo.headers.get("content-type"), "image/png");
    assert.equal(photo.headers.get("cache-control"), "private, no-store");
    assert.equal(photo.headers.get("x-content-type-options"), "nosniff");
    for (const file of [new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: "image/png" }), new Blob(["<svg/>"], { type: "image/svg+xml" })]) {
      assert.equal((await ask("account", { token: MEMBER, multipart: true, form: { action: "photo", file } })).status, 400);
    }
    assert.ok(!sent.some((s) => s.route === "me/photo"));
    assert.equal((await ask("account", { token: MEMBER, multipart: true, form: { action: "photo", file: new Blob(["x"], { type: "image/png" }) } })).headers.get("location"), "/account?done=photo");
  });
});

/* --- the administrator --------------------------------------------------------------------------------- */

test("CSV import: a preview, then the same bytes confirmed", async () => {
  await withApi(async (sent) => {
    const csv = "first_name,last_name,batch,email,mobile\r\nDréw,Sample,3,,\r\n";
    const preview = await ask("admin/roster", { token: ADMIN, multipart: true, form: { action: "import-preview", file: new File([csv], "r.csv", { type: "text/csv" }) } });
    assert.match(preview.text, /Nothing has been added yet/);
    const content = /name="content" value="([^"]+)"/.exec(preview.text)![1];
    assert.equal(Buffer.from(content, "base64").toString(), csv);
    const done = await ask("admin/roster", { token: ADMIN, form: { action: "import-confirm", content, digest: "mock-digest", expected_new: "1", filename: "r.csv" } });
    assert.equal(done.headers.get("location"), "/admin/roster?done=added");
    const last = sent.at(-1)!;
    assert.equal(last.route, "admin/roster/import/confirm");
    assert.equal(await (last.body.file as File).text(), csv);
    assert.deepEqual([last.body.digest, last.body.expected_new, last.body.confirm], ["mock-digest", "1", "true"]);
  });
});

test("SMS: nothing is sent without a preview's request id; a changed count asks again", async () => {
  await withApi(async (sent) => {
    const page = (await ask("admin/sms", { token: ADMIN })).text;
    assert.match(page, /Test mode: nothing is sent/);
    assert.doesNotMatch(page, /name="action" value="send"/);

    const preview = await ask("admin/sms", { token: ADMIN, form: { action: "preview", text: "Hello", audience: "batches", batches: ["3", "35", "36"] } });
    assert.deepEqual(sent.at(-1)!.body.batches, [3, 35]);
    assert.ok(!sent.some((s) => s.route === "admin/sms/send"));
    const id = /name="request_id" value="([^"]+)"/.exec(preview.text)![1];

    assert.equal((await ask("admin/sms", { token: ADMIN, form: { action: "send", text: "Hello", audience: "all" } })).status, 400);
    assert.ok(!sent.some((s) => s.route === "admin/sms/send"));

    const changed = await ask("admin/sms", { token: ADMIN, form: { action: "send", text: "Hello", audience: "all", request_id: id, expected_count: "1" } });
    assert.equal(changed.status, 409);
    assert.match(changed.text, /number of recipients changed/);

    const ok = await ask("admin/sms", { token: ADMIN, form: { action: "send", text: "Hello", audience: "all", request_id: id, expected_count: "2" } });
    assert.equal(ok.headers.get("location"), "/admin/sms/campaign?id=s_one&done=sms");
    const last = sent.at(-1)!.body;
    assert.deepEqual([last.confirm, last.expected_count, "batches" in last], [true, 2, false]);
  });
});

test("admin actions send exactly the contract's fields", async () => {
  await withApi(async (sent) => {
    const cases: [string, Record<string, string>, string, string[]][] = [
      ["admin/members", { action: "update", id: "p", first_name: "A", last_name: "B", batch: "2", city: "", profession: "", business: "" }, "admin/members/update", ["id", "first_name", "last_name", "batch", "city", "profession", "business"]],
      ["admin/members", { action: "role", id: "p", role: "admin" }, "admin/members/role", ["id", "role"]],
      ["admin/members", { action: "suspend", id: "p", reason: "r" }, "admin/members/suspend", ["id", "reason"]],
      ["admin/members", { action: "restore", id: "p", reason: "r" }, "admin/members/restore", ["id", "reason"]],
      ["admin/roster", { action: "save", first_name: "A", last_name: "B", batch: "2", email: "", mobile: "" }, "admin/roster/save", ["first_name", "last_name", "batch", "email", "mobile"]],
      ["admin/roster", { action: "remove", id: "r" }, "admin/roster/remove", ["id"]],
      ["admin/claims", { action: "approve", id: "c", roster_id: "r" }, "admin/claims/approve", ["id", "roster_id"]],
      ["admin/claims", { action: "reject", id: "c", reason: "r" }, "admin/claims/reject", ["id", "reason"]],
      ["admin/batches", { action: "decide", id: "b", approve: "0" }, "admin/batches/decide", ["id", "approve"]],
      ["admin/announcements", { action: "save", id: "", title: "t", body: "b" }, "admin/announcements/save", ["title", "body"]],
      ["admin/announcements", { action: "state", id: "a", state: "archived" }, "admin/announcements/state", ["id", "state"]],
      ["admin/events", { action: "save", id: "", title: "t", starts_at: "2027-01-02T18:00", ends_at: "", location: "l", description: "" }, "admin/events/save", ["title", "description", "starts_at", "location"]],
      ["admin/heritage", { action: "save", kind: "text", title: "t", body: "b" }, "admin/heritage/save", ["kind", "title", "body"]],
      ["admin/heritage", { action: "move", id: "h_1", direction: "up" }, "admin/heritage/move", ["id", "direction"]],
      ["events", { id: "e_one", answer: "maybe" }, "events/rsvp", ["id", "answer"]],
    ];
    for (const [page, form, name, keys] of cases) {
      sent.length = 0;
      await ask(page, { token: ADMIN, form });
      const call = sent.find((s) => s.route === name);
      assert.ok(call, name);
      assert.deepEqual(Object.keys(call.body).sort(), ["host", "visitor_ip", "token", ...keys].sort(), name);
      if (name === "admin/events/save") assert.equal(call.body.starts_at, "2027-01-02T18:00:00+08:00");
    }
  });
});

test("exports are POSTs that download, never cached", async () => {
  await withApi(async () => {
    for (const page of ["admin/members/export", "admin/events/export"]) {
      assert.equal((await ask(page, { token: ADMIN })).status, 404, page);
      const res = await ask(page, { token: ADMIN, form: { action: "export", id: "e_one" } });
      assert.match(res.headers.get("content-disposition")!, /^attachment; filename="[a-z]+\.csv"$/);
      assert.equal(res.headers.get("cache-control"), "private, no-store");
    }
  });
});

test("the privacy notice marks the contact as to be supplied; robots are turned away", async () => {
  await withApi(async () => {
    const page = (await ask("privacy-policy")).text;
    assert.match(page, /Privacy contact: <strong>to be supplied<\/strong>/);
    assert.doesNotMatch(page, /mailto:|Clan Admin/);
    assert.match((await ask("robots.txt")).text, /Disallow: \//);
    assert.match((await ask("favicon.ico")).headers.get("location")!, /^\/assets\/fraternity\/emblem\.webp\?v=/);
  });
});

/* The site's own privacy email, as the site lookup answers it. */
const withContact = (email: string): Override => (name) => (name === "site" ? { status: 200, body: { display_name: "Broadsword Clan", privacy_contact: email } } : undefined);
/* One section of the notice: from its heading to the end of the section. */
const sectionOf = (page: string, title: string) => new RegExp(`<h2>${title}</h2>([\\s\\S]*?)</section>`).exec(page)?.[1] ?? "";

test("the privacy notice names the contact from the site's own privacy email, as a mail link", async () => {
  await withApi(async () => {
    const contact = sectionOf((await ask("privacy-policy")).text, "Contact");
    assert.match(contact, /Privacy contact: <strong>Broadsword Clan Admin<\/strong>, <a class="textlink" href="mailto:privacy@example\.test">privacy@example\.test<\/a>/);
    assert.doesNotMatch(contact, /to be supplied|broadswordclan\.com/);
  }, { override: withContact("privacy@example.test") });
});

test("the privacy notice: passwords, network address, the fraternity's own list, who can see it and how long", async () => {
  await withApi(async () => {
    const page = (await ask("privacy-policy")).text;
    const collect = sectionOf(page, "What we collect");
    assert.match(collect, /mobile number, a password and any note you write\./);
    assert.match(collect, /your sign-ins and the network address they came from, changes made to your record/);
    assert.match(collect, /From the fraternity’s own list: the name, batch and any email or mobile it already has for its members, used to check claims\./);
    assert.match(sectionOf(page, "Your password"), /We never store your password itself, only a scrambled form that cannot be read back\. No administrator can see it\. We will never ask you for it\./);
    const who = sectionOf(page, "Who can see it");
    assert.match(who, /<li>Your details are not public and are not sold\.<\/li>/);
    assert.match(who, /<li>The owner’s full data export includes every member’s email and mobile, also those not shared with members\.<\/li>/);
    assert.doesNotMatch(page, /Nothing is public/);
    const kept = sectionOf(page, "How long we keep it");
    assert.match(kept, /<li>Your record: while you are a member of the portal\.<\/li>/);
    assert.match(kept, /<li>A claim that is rejected or not answered: 180 days\.<\/li>/);
    assert.match(kept, /<li>Sign-in records and one-time codes: 30 days after they end\.<\/li>/);
    /* Not decided, so not said. */
    assert.doesNotMatch(page, /365 days|replies/i);
    assert.deepEqual([...page.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]),
      ["What we collect", "Your password", "Why we use it", "Who can see it", "How long we keep it", "Cookies", "Your rights", "Contact"]);
  });
});

test("hosts are read as plain lowercase names", () => {
  assert.deepEqual(fraternityHosts({ STOREFRONT_FRATERNITY_HOSTS: " HTTPS://Clan.Example.test:443/x , clan.example.test.,bad host" }), [HOST]);
  assert.deepEqual(fraternityHosts({}), []);
});

test("every form field's maxlength is the limit the API accepts", async () => {
  const names = { first_name: "60", last_name: "59" };
  const title = "140";
  const expected: [string, Record<string, string>, Ask?][] = [
    ["login", { email: "254" }],
    ["forgot-password", { email: "254" }],
    ["claim", { ...names, email: "254", note: "500" }],
    ["account", { ...names, city: "80", profession: "80", business: "120", link: "200" }, { token: MEMBER }],
    ["account", { value: "254" }, { token: MEMBER, form: { action: "gate-verify", kind: "email", code: "123456" } }],
    ["admin/members", { ...names, city: "80", profession: "80", business: "120", reason: "200" }, { token: ADMIN }],
    ["admin/roster", { ...names, email: "254" }, { token: ADMIN }],
    ["admin/claims", { reason: "200" }, { token: ADMIN }],
    ["admin/announcements", { title, body: "5000" }, { token: ADMIN }],
    ["admin/events", { title, location: "200", description: "5000" }, { token: ADMIN }],
    ["admin/heritage", { title, body: "10000" }, { token: ADMIN }],
    ["admin/sms", { text: "160" }, { token: ADMIN }],
  ];
  await withApi(async () => {
    for (const [page, limits, o] of expected) {
      const { text } = await ask(page, o);
      const seen = new Set<string>();
      for (const [tag] of text.matchAll(/<(?:input|textarea)\b[^>]*>/g)) {
        const name = / name="([^"]*)"/.exec(tag)?.[1] ?? "";
        /* Search and filter boxes are not stored text. */
        if (!Object.hasOwn(limits, name) || tag.includes(' type="search"')) continue;
        assert.equal(/ maxlength="(\d+)"/.exec(tag)?.[1], limits[name], `${page} ${name}`);
        seen.add(name);
      }
      assert.deepEqual([...seen].sort(), Object.keys(limits).sort(), `${page}: every field drawn`);
    }
  });
});

test("the fraternity's asset versions match the files, and the emblem is the supplied one", () => {
  for (const [file, version] of Object.entries(FRATERNITY_ASSETS)) {
    const bytes = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "fraternity", file));
    assert.equal(version, createHash("sha256").update(bytes).digest("hex").slice(0, 8), file);
  }
  const emblem = readFileSync(path.join(import.meta.dirname, "..", "public", "assets", "fraternity", "emblem.webp"));
  assert.equal(createHash("sha256").update(emblem).digest("hex").slice(0, 8), FRATERNITY_ASSETS["emblem.webp"]);
  assert.equal(emblem.length, 147370);
});

/* --- review C: the reviewer's probes, and the fixes it and the changed claim rule asked for (z8uq9n1f7z) ---- */

const HOSTILE = `x"'><img src=x onerror=alert(1)></textarea></title><script>alert(1)</script>`;
const KEEP = new Set(["role", "step", "token", "kind", "starts_at", "ends_at", "created_at", "published_at", "at"]);
function taint(v: unknown, key = ""): unknown {
  if (Array.isArray(v)) return v.map((x) => taint(x, key));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, taint(x, k)]));
  return typeof v === "string" && !KEEP.has(key) ? HOSTILE : v;
}
const noInjection = (text: string, page: string) => assert.ok(!text.includes("<img src=x") && !text.includes("<script>alert") && !text.includes(`"'>`), page);
const refusal = (status: number, message = "m", code = "x"): Answer => ({ status, body: { error: { code, message } } });

/* A posted body of 100 MB in 1 MB pieces with no Content-Length; `pulled` is how much of it was asked for. */
async function postHuge(page: string, token = "") {
  let pulled = 0;
  const chunk = new Uint8Array(1_000_000);
  const body = new ReadableStream({ pull(c) { if (pulled >= 100_000_000) c.close(); else { pulled += chunk.byteLength; c.enqueue(chunk); } } });
  const headers: Record<string, string> = { host: HOST, origin: `https://${HOST}`, "content-type": "multipart/form-data; boundary=x" };
  if (token) headers.cookie = `__Host-no_member=${token}`;
  const response = await route.GET(new Request(`https://${HOST}/${page}`, { method: "POST", headers, body, duplex: "half" } as RequestInit), { params: Promise.resolve({ path: page.split("/") }) });
  return { status: response.status, headers: response.headers, text: await response.text(), pulled };
}

test("every string of every API answer is escaped, on every page", async () => {
  const stub = createStub() as Stub;
  const heritage = { items: ["text", "photo", "document"].map((kind, i) => ({ id: `h${i}`, kind, title: "t", body: "b", position: i, state: "published", has_file: true, content_type: "x", size: 1 })) };
  const override: Override = (name, body) => {
    const a = name === "heritage" || name === "admin/heritage" ? { status: 200, body: heritage } : stub(name, body);
    return a.bytes ? a : { ...a, body: taint(a.body) };
  };
  await withApi(async () => {
    for (const page of [...PUBLIC_PAGES, ...MEMBER_PAGES, "events?when=past", ...ADMIN_PAGES]) {
      if (page === "login") continue;
      const res = await ask(page, { token: ADMIN });
      assert.equal(res.status, 200, page);
      noInjection(res.text, page);
      assert.equal((res.text.match(/<script/g) ?? []).length, 1, page);
      assert.ok(!/ (on\w+|style)="/.test(res.text), page);
    }
  }, { override });
});

test("a member's link is a link only when it is http(s)", async () => {
  for (const [link, ok] of [["javascript:alert(1)", false], [" javascript:alert(1)", false], ["java\nscript:alert(1)", false], ["data:text/html,x", false], ["//evil.test", false], ["javascript:alert(1)//https://x", false], ["\nhttps://x", false], ["https://x.test/\"onmouseover=\"a", true]] as const) {
    await withApi(async () => {
      const { text } = await ask("members", { token: MEMBER });
      assert.equal(text.includes("Professional link"), ok, link);
      assert.ok(!/href="\s*(javascript|data)/i.test(text), link);
      assert.ok(!text.includes(`"onmouseover="`), link);
    }, { override: (name) => (name === "members" ? { status: 200, body: { items: [{ id: "p", full_name: "N", batch: 1, city: "", profession: "", business: "", link, has_photo: false }], page: 1, pages: 1, total: 1 } } : undefined) });
  }
});

test("posted values come back escaped", async () => {
  await withApi(async () => {
    for (const [page, form] of [["login", { email: HOSTILE, password: "p" }], ["forgot-password", { action: "start", email: HOSTILE }], ["claim", { action: "start", first_name: HOSTILE, last_name: HOSTILE, email: HOSTILE, mobile: HOSTILE, note: HOSTILE, batch: "99" }], ["account", { action: "gate-verify", kind: HOSTILE, masked: HOSTILE, value: HOSTILE, code: "1" }], ["admin/sms", { action: "preview", text: HOSTILE }]] as [string, Record<string, string>][]) {
      noInjection((await ask(page, { token: ADMIN, form })).text, page);
    }
  });
});

test("no token, secret or backend address reaches a page or a log when the API fails", async () => {
  const stub = createStub() as Stub;
  for (const status of [400, 403, 429, 500, 502]) {
    const logs: string[] = [];
    await withApi(async () => {
      for (const page of [...PUBLIC_PAGES, ...MEMBER_PAGES, ...ADMIN_PAGES, "members/photo/p_one", "heritage/file/h1"]) {
        const res = await ask(page, { token: ADMIN });
        for (const bad of [ADMIN, secret, "api.test"]) assert.ok(!res.text.includes(bad), page);
      }
    }, { logs, override: (name, body) => (name === "site" || name === "me" ? stub(name, body) : { status, body: { error: { code: "x", message: "m" }, trace: "http://api.test/secret-key" } }) });
    assert.doesNotMatch(logs.join("\n"), new RegExp(`${ADMIN}|${secret}|api\\.test|p_one`));
  }
});

test("files: only allowlisted types pass, no backend header passes, the disposition is fixed", async () => {
  for (const [type, page, want] of [["text/html", "members/photo/a", 503], ["image/svg+xml", "members/photo/a", 503], ["application/pdf", "members/photo/a", 503], ["image/svg+xml", "heritage/file/a", 503], ["application/pdf", "heritage/file/a", 200], ["image/png; charset=x", "members/photo/a", 200], ["", "heritage/file/a", 503]] as const) {
    await withApi(async () => {
      const res = await ask(page, { token: MEMBER });
      assert.equal(res.status, want, type);
      assert.equal(res.cookies.length, 0);
      if (want !== 200) return;
      assert.equal(res.headers.get("cache-control"), "private, no-store");
      assert.equal(res.headers.get("content-disposition"), type === "application/pdf" ? 'attachment; filename="document.pdf"' : null);
    }, { override: (name) => (/photo$|file$/.test(name) ? { status: 200, bytes: new Uint8Array([1]), type } : undefined) });
  }
});

test("a crafted file name or field cannot add or replace a field sent to the API", async () => {
  await withApi(async (sent) => {
    await ask("account", { token: MEMBER, multipart: true, form: { action: "photo", token: "evil", host: "evil", file: new File(["x"], 'a"\r\nX: y\r\n\r\nz.png', { type: "image/png" }) } });
    const photo = sent.find((s) => s.route === "me/photo")!;
    assert.deepEqual(Object.keys(photo.body).sort(), ["file", "host", "token", "visitor_ip"]);
    assert.deepEqual([photo.body.token, photo.body.host], [MEMBER, HOST]);
  });
});

test("an answer without a usable role never opens an admin page", async () => {
  for (const me of [null, {}, { role: "Admin" }, { role: ["admin"] }]) {
    await withApi(async (sent) => {
      let status = 0;
      try { status = (await ask("admin/members", { token: MEMBER })).status; } catch { status = 500; }
      assert.notEqual(status, 200);
      assert.ok(!sent.some((s) => s.route.startsWith("admin/")));
    }, { override: (name) => (name === "me" ? { status: 200, body: { me } } : undefined) });
  }
});

test("a body over the limit is 413 with a page that names the limit, never Page not found", async () => {
  await withApi(async (sent) => {
    for (const [page, token] of [["account", MEMBER], ["admin/roster", ADMIN], ["admin/heritage", ADMIN], ["login", ""], ["claim", ""], ["forgot-password", ""]] as const) {
      const res = await postHuge(page, token);
      assert.equal(res.status, 413, page);
      assert.match(res.text, /too large/i, page);
      assert.match(res.text, /4 MB/, page);
      assert.doesNotMatch(res.text, /Page not found/, page);
      assert.ok(res.text.includes(`href="/${page}"`), page);
      assert.ok(res.pulled <= 7_000_000, `${page} pulled ${res.pulled}`);
    }
    const declared = await ask("account", { token: MEMBER, multipart: true, form: { action: "photo", file: new File([new Uint8Array(4_700_000)], "a.png", { type: "image/png" }) } });
    assert.equal(declared.status, 413);
    assert.ok(!sent.some((s) => s.route === "me/photo"));
  });
});

test("a signed-in page is not read for a visitor with no session, nor an admin page for a member", async () => {
  await withApi(async (sent) => {
    for (const page of ["account", "events", "admin/roster", "admin/members", "signout"]) {
      const res = await postHuge(page);
      assert.equal(res.status, 303, page);
      assert.equal(res.headers.get("location"), "/login", page);
      assert.ok(res.pulled <= 1_000_000, `${page} pulled ${res.pulled}`);
    }
    assert.ok(sent.every((s) => s.route === "site"));
    const member = await postHuge("admin/roster", MEMBER);
    assert.equal(member.status, 404);
    assert.ok(member.pulled <= 1_000_000);
  });
});

test("sign-out: an answer that is not ok is logged, tried once more, and the cookie is cleared all the same", async () => {
  for (const answer of [refusal(500), refusal(429), refusal(404), refusal(401)]) {
    const logs: string[] = [];
    await withApi(async (sent) => {
      const res = await ask("signout", { token: MEMBER, form: {} });
      assert.equal(res.headers.get("location"), "/login");
      assert.ok(res.cookies.some((c) => c.startsWith("__Host-no_member=;")));
      assert.equal(sent.filter((s) => s.route === "signout").length, 2);
    }, { logs, override: (name) => (name === "signout" ? answer : undefined) });
    assert.equal(logs.filter((l) => l.includes("sign-out")).length, 2, String(answer.status));
    assert.doesNotMatch(logs.join("\n"), new RegExp(`${MEMBER}|${secret}|api\\.test|@`));
  }
  let tries = 0;
  const logs: string[] = [];
  await withApi(async () => {
    await ask("signout", { token: MEMBER, form: {} });
    assert.equal(tries, 2);
  }, { logs, override: (name) => (name === "signout" && ++tries === 1 ? refusal(429) : undefined) });
  assert.equal(logs.filter((l) => l.includes("sign-out")).length, 1);
});

test("/login drops a session the API says is dead, and keeps one it could not check", async () => {
  for (const [status, cleared] of [[401, true], [500, false], [429, false]] as const) {
    await withApi(async () => {
      const res = await ask("login", { token: MEMBER });
      assert.equal(res.status, 200);
      assert.equal(res.cookies.some((c) => /^__Host-no_member=; .*Max-Age=0/.test(c)), cleared, String(status));
    }, { override: (name) => (name === "me" ? refusal(status) : undefined) });
  }
});

test("a claim that changed or is gone: the admin stays on the claims list with a plain notice", async () => {
  for (const [action, name] of [["approve", "admin/claims/approve"], ["reject", "admin/claims/reject"]] as const) {
    for (const [answer, message] of [[refusal(404, "Not found.", "not_found"), "This claim was changed or already decided. Please check the list again."], [refusal(409, "This request was already decided.", "already_decided"), "This request was already decided."]] as const) {
      await withApi(async () => {
        const res = await ask("admin/claims", { token: ADMIN, form: { action, id: "c_old", reason: "r" } });
        assert.equal(res.status, answer.status);
        assert.ok(res.text.includes(message), `${action} ${answer.status}`);
        assert.match(res.text, /aria-label="Claim state"/);
        assert.match(res.text, /Casey Sample/);
        assert.doesNotMatch(res.text, /Page not found/);
      }, { override: (route) => (route === name ? answer : undefined) });
    }
  }
});

/* The signed-in member as the API answers it, with a confirmed or an unconfirmed mobile. */
function mobileVerified(verified: boolean): Override {
  const stub = createStub() as Stub;
  return (name, body) => {
    if (name !== "me") return undefined;
    const a = stub(name, body) as { status: number; body: { me: Record<string, unknown> } };
    return { status: 200, body: { me: { ...a.body.me, mobile_verified: verified } } };
  };
}

test("account: mobile changes are switched off: the number shows, with no control and no hidden form for it", async () => {
  assert.equal(SWITCHES.mobileContactChange, false);
  for (const verified of [true, false]) {
    await withApi(async () => {
      const page = (await ask("account", { token: MEMBER })).text;
      assert.match(page, /\+639170000001/);
      assert.match(page, verified ? /Verified\./ : /Only administrators can see this number for now\./);
      assert.doesNotMatch(page, /Confirm this number|confirm-mobile|change-mobile|name="kind" value="mobile"/);
      /* The email keeps its button and its form. */
      assert.match(page, /form="change-email">Change<\/button>/);
      assert.match(page, /<form id="change-email"[^>]*>(<input[^>]*>)*<input type="hidden" name="kind" value="email">/);
      assert.equal([...page.matchAll(/>Change<\/button>/g)].length, 1);
    }, { override: mobileVerified(verified) });
  }
});

const ADMINS_ONLY = "Only administrators can see this number for now.";
const contactHint = (page: string, label: string) => new RegExp(`<span class="label-text">${label}</span>[\\s\\S]*?<p class="hint">([^<]*)</p>`).exec(page)![1];

test("account: with mobile changes off, only an unconfirmed number's hint says who can see it", async (t) => {
  const stub = createStub() as Stub;
  const me = (changes: Record<string, unknown>): Override => (name, body) => {
    if (name !== "me") return undefined;
    const a = stub(name, body) as { status: number; body: { me: Record<string, unknown> } };
    return { status: 200, body: { me: { ...a.body.me, ...changes } } };
  };
  const hints = (changes: Record<string, unknown>) => withApi(async () => {
    const page = (await ask("account", { token: MEMBER })).text;
    return { page, mobile: contactHint(page, "Mobile number"), email: contactHint(page, "Email address") };
  }, { override: me(changes) });

  const unconfirmed = await hints({ mobile_verified: false });
  assert.equal(unconfirmed.mobile, ADMINS_ONLY);
  assert.equal(unconfirmed.email, "Verified. Any new email address is verified first.");
  assert.equal((await hints({ mobile_verified: true })).mobile, "Verified. Used for account and opted-in announcements.");
  assert.equal((await hints({ mobile: "", mobile_verified: false })).mobile, " Used for account and opted-in announcements.");
  assert.equal((await hints({ email_verified: false })).email, "Not yet verified. Any new email address is verified first.");

  SWITCHES.mobileContactChange = true;
  t.after(() => { SWITCHES.mobileContactChange = false; });
  const on = await hints({ mobile_verified: false });
  assert.equal(on.mobile, "Not confirmed yet. Used for account and opted-in announcements.");
  assert.match(on.page, /form="change-mobile">Change<\/button>/);
  assert.match(on.page, />Confirm this number</);
  assert.doesNotMatch(on.page, new RegExp(ADMINS_ONLY));
});

test("account: a hand-made mobile post is refused before anything is asked, and never becomes an email change", async () => {
  for (const action of ["gate-send", "gate-verify", "new-send", "new-verify"]) {
    for (const kind of ["mobile", " mobile "]) {
      await withApi(async (sent) => {
        const res = await ask("account", { token: MEMBER, form: { action, kind, confirm: "1", code: "123456", value: "09170000009", masked: "a***" } });
        assert.equal(res.status, 403, action);
        assert.match(res.text, /That request was not allowed/);
        /* Only the lookup of which fraternity this host serves, which every request makes. */
        assert.deepEqual(sent.map((s) => s.route), ["site"], action);
      });
    }
  }
});

test("account: an unconfirmed mobile shows as not confirmed, and that same number can be confirmed once mobile changes are switched on", async (t) => {
  SWITCHES.mobileContactChange = true;
  t.after(() => { SWITCHES.mobileContactChange = false; });
  const stub = createStub() as Stub;
  const unconfirmed: Override = (name, body) => {
    if (name !== "me") return undefined;
    const a = stub(name, body) as { status: number; body: { me: Record<string, unknown> } };
    return { status: 200, body: { me: { ...a.body.me, mobile_verified: false } } };
  };
  await withApi(async (sent) => {
    const page = (await ask("account", { token: MEMBER })).text;
    assert.match(page, /Not confirmed yet/);
    assert.match(page, />Confirm this number</);
    assert.match(page, /id="confirm-mobile"[^>]*>(<input[^>]*>)*<input type="hidden" name="confirm" value="1">/);

    const gate = (await ask("account", { token: MEMBER, form: { action: "gate-send", kind: "mobile", confirm: "1" } })).text;
    assert.match(gate, /Confirm mobile number/);
    assert.match(gate, /name="confirm" value="1"/);
    const value = (await ask("account", { token: MEMBER, form: { action: "gate-verify", kind: "mobile", confirm: "1", code: "123456" } })).text;
    assert.match(value, /name="value"[^>]*value="\+639170000001"/);
    const code = (await ask("account", { token: MEMBER, form: { action: "new-send", kind: "mobile", confirm: "1", value: "+639170000001" } })).text;
    assert.equal(sent.at(-1)!.body.value, "+639170000001");
    assert.match(code, />Confirm number</);
    assert.equal((await ask("account", { token: MEMBER, form: { action: "new-verify", kind: "mobile", confirm: "1", code: "123456" } })).headers.get("location"), "/account?done=contact");

    /* A plain change still starts with an empty box. */
    const change = (await ask("account", { token: MEMBER, form: { action: "gate-verify", kind: "mobile", code: "123456" } })).text;
    assert.match(change, /New mobile number/);
    assert.doesNotMatch(/<input[^>]*name="value"[^>]*>/.exec(change)![0], /\+639170000001/);
  }, { override: unconfirmed });
  await withApi(async () => {
    const page = (await ask("account", { token: MEMBER })).text;
    assert.doesNotMatch(page, /Confirm this number|Not confirmed yet/);
  });
});

test("visitor_ip: every signed-out call sends Vercel's own header on Vercel, and nothing a visitor can type", async () => {
  const forged = { "x-forwarded-for": "203.0.113.9", "x-real-ip": "203.0.113.9", forwarded: "for=203.0.113.9" };
  for (const [vercel, header, want] of [["1", "198.51.100.7", "198.51.100.7"], ["1", "", ""], ["", "198.51.100.7", ""]] as const) {
    await withApi(async (sent) => {
      process.env.VERCEL = vercel;
      const post = async (page: string, form: Record<string, string>) => {
        const headers: Record<string, string> = { host: HOST, origin: `https://${HOST}`, cookie: `__Host-no_member_pre=${"b".repeat(20)}`, ...forged, ...(header ? { "x-vercel-forwarded-for": header } : {}) };
        await route.GET(new Request(`https://${HOST}/${page}`, { method: "POST", headers, body: new URLSearchParams(form) }), { params: Promise.resolve({ path: [page] }) });
      };
      const password = "long-enough-secret";
      await post("login", { email: "a@example.test", password });
      await post("forgot-password", { action: "start", email: "a@example.test" });
      await post("forgot-password", { action: "resend" });
      await post("forgot-password", { action: "verify", code: "123456", password, password_again: password });
      await post("claim", { action: "start", batch: "7", password, password_again: password });
      await post("claim", { action: "resend" });
      await post("claim", { action: "verify", code: "123456" });
      assert.deepEqual([...new Set(sent.map((s) => s.route))].sort(), ["claim/finish", "claim/resend", "claim/start", "password/forgot", "password/resend", "password/reset", "signin", "site"]);
      for (const s of sent) assert.equal(s.body.visitor_ip, want, `${s.route} VERCEL=${vercel}`);
    });
  }
});
