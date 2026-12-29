/* Shared fakes for the combined Inbox tests (ClickUp z8uq9n1kk7): a fake Django and a Dash for the store owner's requests. All data is made up. */
import { randomBytes } from "node:crypto";
import type { Dash } from "../src/lib/dashboard-flow.ts";
import type { Site } from "../src/lib/django.ts";
import { SITE } from "./site.ts";

export const secret = randomBytes(24).toString("hex");
export const env = { apiBase: "http://api.test", secret, hostAliases: "" } as unknown as import("../src/lib/env.ts").StorefrontEnv;
export const TOKEN = "M".repeat(43);
export const TWC: Site = { ...SITE, member_site: true };

export type Reply = { status: number; body?: unknown; type?: string; bytes?: Uint8Array };
export type Sent = { path: string; body: Record<string, unknown>; form: FormData | null; signal: AbortSignal | null | undefined };

export function fake(replies: Record<string, Reply[]> = {}) {
  const calls: Sent[] = [];
  const fetchImpl = (url: string, init: RequestInit) => {
    const path = url.replace("http://api.test/storefront/v1/", "").replace(/\/(\?.*)?$/, "");
    const form = init.body instanceof FormData ? init.body : null;
    calls.push({ path, body: form || init.body === undefined ? {} : JSON.parse(String(init.body)), form, signal: init.signal });
    const next = (replies[path] ?? []).shift();
    if (!next) throw new Error(`unexpected call: ${path}`);
    if (next.bytes) return Promise.resolve(new Response(next.bytes as BodyInit, { status: next.status, headers: { "Content-Type": next.type ?? "image/jpeg" } }));
    if (next.status === 204) return Promise.resolve(new Response(null, { status: 204 }));
    return Promise.resolve(Response.json(next.body, { status: next.status }));
  };
  return { calls, fetchImpl };
}

export function dashOf(f: ReturnType<typeof fake>, url: string, init: RequestInit = {}, site: Site = TWC, token = TOKEN): Dash {
  const request = new Request(url, init);
  return {
    site, now: new Date("2026-12-29T00:00:00Z"), appUrl: "",
    call: { request, host: "demo.negosyotest.com", visitor_ip: "", member_token: token, binding: "", env },
    calls: { env, fetchImpl: f.fetchImpl, log: () => {} },
  };
}

/** Run `fn` with the storefront variables set, and put them back. */
export async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => T | Promise<T>): Promise<T> {
  const before: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    before[k] = process.env[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(before)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}
export const ON = { STOREFRONT_COMBINED_INBOX: "1" };
export const OFF = { STOREFRONT_COMBINED_INBOX: undefined };
