/* The one place that calls the fraternity API (/storefront/v1/fraternity/), server to server, with the storefront surface
   credential. Every call is POST. Nothing a visitor typed, no token and no code is logged. */
import { SECRET_MIN_LENGTH } from "../django.ts";
import { storefrontEnv } from "../env.ts";

export type Refusal = { state: "refused"; status: number; code: string; message: string; fields: Record<string, string> };
export type Result<T> = { state: "ok"; data: T } | Refusal | { state: "notfound" } | { state: "failed" };

const PREFIX = "/storefront/v1/fraternity/";
const TIMEOUT_MS = 10000;
const SLOW_MS = 30000; // files, imports and SMS
const REFUSALS = [400, 401, 403, 409, 413, 415, 422, 429, 503];

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function refusal(status: number, body: unknown): Refusal {
  const error = record(body) && record(body.error) ? body.error : {};
  const fields: Record<string, string> = {};
  if (record(error.fields)) {
    for (const [key, list] of Object.entries(error.fields)) {
      if (Array.isArray(list) && typeof list[0] === "string") fields[key] = list[0];
      else if (typeof list === "string") fields[key] = list;
    }
  }
  return {
    state: "refused",
    status,
    code: typeof error.code === "string" ? error.code : "",
    message: typeof error.message === "string" && error.message ? error.message : "That did not work. Please try again.",
    fields,
  };
}

async function send(path: string, body: string | FormData, slow: boolean): Promise<Response | null> {
  const env = storefrontEnv();
  if (env.secret.length < SECRET_MIN_LENGTH) {
    console.error("fraternity: STOREFRONT_SERVER_SECRET is not set");
    return null;
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${env.secret}`, Accept: "application/json" };
  if (typeof body === "string") headers["Content-Type"] = "application/json";
  try {
    return await fetch(`${env.apiBase}${PREFIX}${path}`, {
      method: "POST",
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(slow ? SLOW_MS : TIMEOUT_MS),
    });
  } catch {
    console.error(`fraternity: the API could not be reached for ${path}`);
    return null;
  }
}

async function answer<T>(path: string, response: Response | null, keys: string[]): Promise<Result<T>> {
  if (!response) return { state: "failed" };
  if (response.status === 404) return { state: "notfound" };
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    console.error(`fraternity: the API answered ${response.status} without JSON for ${path}`);
    return { state: "failed" };
  }
  if (response.status === 200) {
    if (record(body) && keys.every((key) => key in body)) return { state: "ok", data: body as T };
    console.error(`fraternity: the API answer had the wrong shape for ${path}`);
    return { state: "failed" };
  }
  if (REFUSALS.includes(response.status)) return refusal(response.status, body);
  console.error(`fraternity: the API answered ${response.status} for ${path}`);
  return { state: "failed" };
}

/** A JSON call. `keys` are the keys a good answer must hold. Undefined values are not sent (the API refuses unknown fields,
    and an empty filter is simply left out). */
export async function call<T>(path: string, payload: Record<string, unknown>, keys: string[] = [], slow = false): Promise<Result<T>> {
  return answer<T>(path, await send(path, JSON.stringify(payload), slow), keys);
}

/** A file call: the same fields as multipart, plus the file. */
export async function upload<T>(path: string, payload: Record<string, unknown>, file: { field: string; blob: Blob; name: string } | null, keys: string[] = []): Promise<Result<T>> {
  const form = new FormData();
  for (const [key, value] of Object.entries(payload)) if (value !== undefined) form.set(key, String(value));
  if (file) form.set(file.field, file.blob, file.name);
  return answer<T>(path, await send(path, form, true), keys);
}

/** A file answer: the bytes when the API says 200 with one of the allowed types, else what it refused. */
export async function download(path: string, payload: Record<string, unknown>, types: string[]): Promise<Result<{ bytes: ArrayBuffer; type: string }>> {
  const response = await send(path, JSON.stringify(payload), true);
  if (response && response.status === 200) {
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (types.includes(type)) return { state: "ok", data: { bytes: await response.arrayBuffer(), type } };
    console.error(`fraternity: unexpected file type for ${path}`);
    return { state: "failed" };
  }
  return answer<{ bytes: ArrayBuffer; type: string }>(path, response, ["bytes"]);
}
