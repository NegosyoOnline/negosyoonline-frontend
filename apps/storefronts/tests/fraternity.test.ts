/* The fraternity portal (ClickUp z8uq9n1f7z): which hosts reach it, who may see what, and what is drawn. The API is the local
   stand-in (dev/mock-fraternity-api.mjs), called in place of fetch. */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match.js";
import { matchHas } from "next/dist/shared/lib/router/utils/prepare-destination.js";
import { createStub } from "../dev/mock-fraternity-api.mjs";
import nextConfig from "../next.config.ts";
import * as route from "../src/app/fraternity-site/[[...path]]/route.ts";
import { FRATERNITY_ASSETS } from "../src/lib/fraternity/assets.ts";
import { fraternityHosts } from "../src/lib/fraternity/hosts.ts";

const HOST = "clan.example.test";
const OTHER = "store.example.test";
const secret = randomBytes(24).toString("hex"); // throwaway, made for this run only
const MEMBER = "mock-member-token-0000000000";
const ADMIN = "mock-admin-token-00000000000";
const PREFIX = "/storefront/v1/fraternity/";

const MEMBER_PAGES = ["dashboard", "members", "events", "announcements", "heritage", "account"];
const ADMIN_PAGES = ["admin", "admin/members", "admin/roster", "admin/claims", "admin/batches", "admin/announcements", "admin/events", "admin/events/rsvps?id=e_one", "admin/heritage", "admin/sms", "admin/sms/history", "admin/sms/campaign?id=s_one", "admin/audit"];
const PUBLIC_PAGES = ["", "login", "claim", "privacy-policy"];

type Sent = { route: string; body: Record<string, unknown> };
type Answer = { status: number; body?: unknown; bytes?: Uint8Array; type?: string };
type Override = (route: string, body: Record<string, unknown>) => Answer | undefined;

/* Runs with the fraternity host configured and the API stood in; returns what was sent to the API. */
async function withApi<T>(run: (sent: Sent[]) => Promise<T>, o: { override?: Override; empty?: boolean; hosts?: string } = {}): Promise<T> {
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
  console.error = () => {};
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
  const posting = ["login", "claim", "signout", "events", "account", "admin/members", "admin/members/export", "admin/roster", "admin/claims", "admin/batches", "admin/announcements", "admin/events", "admin/events/export", "admin/heritage", "admin/sms"];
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

test("sign-in by code: a binding cookie, then the session; unticked, the cookie ends with the browser", async () => {
  await withApi(async (sent) => {
    const first = await ask("login", { form: { action: "request", contact: "0917 000 0001" } });
    assert.match(first.text, /name="code"/);
    assert.doesNotMatch(first.text, /password|Forgot/i);
    const binding = /__Host-no_member_pre=([^;]+)/.exec(first.cookies.join())![1];
    assert.deepEqual(sent.at(-1), { route: "signin/request", body: { host: HOST, visitor_ip: "", binding, contact: "+639170000001" } });

    const wrong = await ask("login", { binding, form: { action: "verify", code: "000000", keep: "" } });
    assert.equal(wrong.status, 400);
    assert.match(wrong.text, /That code is not right/);

    const forgot = await ask("login", { binding, form: { action: "verify", code: "123456", keep: "" } });
    assert.equal(forgot.headers.get("location"), "/dashboard");
    const session = forgot.cookies.find((c) => c.startsWith("__Host-no_member="))!;
    assert.doesNotMatch(session, /Max-Age|Expires/);
    assert.match(session, /HttpOnly; SameSite=Lax; Secure/);

    const kept = await ask("login", { binding, form: { action: "verify", code: "123456", keep: "1" } });
    assert.match(kept.cookies.find((c) => c.startsWith("__Host-no_member="))!, /Max-Age=2592000/);
  });
});

test("a suspended member is refused with the API's words and no session", async () => {
  await withApi(async () => {
    const res = await ask("login", { binding: "b".repeat(20), form: { action: "verify", code: "123456" } });
    assert.equal(res.status, 403);
    assert.match(res.text, /This membership is suspended/);
    assert.ok(!res.cookies.some((c) => c.startsWith("__Host-no_member=m")));
  }, { override: (name) => (name === "signin/verify" ? { status: 403, body: { error: { code: "account_suspended", message: "This membership is suspended." } } } : undefined) });
});

test("claim: details, then a code, then one answer; a refusal keeps what was typed", async () => {
  await withApi(async (sent) => {
    const fields = { action: "start", first_name: "Casey", last_name: "Sample", batch: "7", email: "casey@example.test", mobile: "09170000003", note: "", prove: "email" };
    const bad = await ask("claim", { form: { ...fields, batch: "36" } });
    assert.equal(bad.status, 400);
    assert.match(bad.text, /Choose a batch from 1 to 35/);
    assert.match(bad.text, /value="Casey"/);

    const started = await ask("claim", { form: fields });
    assert.match(started.text, /s\*\*\*@example\.test/);
    assert.equal(sent.at(-1)!.body.batch, 7);
    const binding = /__Host-no_member_pre=([^;]+)/.exec(started.cookies.join())![1];
    const done = await ask("claim", { binding, form: { action: "verify", code: "123456" } });
    assert.match(done.text, /Claim received/);
    assert.equal(sent.at(-1)!.route, "claim/finish");
    assert.ok(!done.cookies.some((c) => c.startsWith("__Host-no_member=")));
  });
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
    assert.match((await ask("account", { token: MEMBER, form: { action: "new-send", kind: "mobile", value: "09170000009" } })).text, /Confirm change/);
    assert.equal(sent.at(-1)!.body.value, "+639170000009");
    assert.equal((await ask("account", { token: MEMBER, form: { action: "new-verify", kind: "mobile", code: "123456" } })).headers.get("location"), "/account?done=contact");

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
    assert.match((await ask("privacy-policy")).text, /Privacy contact: <strong>to be supplied<\/strong>/);
    assert.match((await ask("robots.txt")).text, /Disallow: \//);
    assert.match((await ask("favicon.ico")).headers.get("location")!, /^\/assets\/fraternity\/emblem\.webp\?v=/);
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
    ["login", { contact: "254" }],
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
