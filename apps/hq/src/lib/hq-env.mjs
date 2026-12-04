/* The staff app's one address. No secrets: anything a page can read is public (design 21.2).
   The default is the staging staff API host, so a preview or staging deploy with no variable set never
   talks to production. A production build with no variable fails instead of defaulting to staging.
   Production must set HQ_STAFF_API_BASE in its Vercel project. Read at build time. */

const STAGING_STAFF_API = "https://hq-api-staging.negosyonline.com/staff/v1";

export function readEnv(env) {
  if (!String(env.HQ_STAFF_API_BASE || "").trim() && env.VERCEL_ENV === "production") {
    throw new Error("HQ_STAFF_API_BASE must be set for a production build");
  }
  const staffApi = String(env.HQ_STAFF_API_BASE || STAGING_STAFF_API).trim().replace(/\/+$/, "");
  return { staffApi, staffApiOrigin: new URL(staffApi).origin };
}

/* Script, styles and the font from this app only; calls to the one staff address only; no frame.
   blob: in img-src lets the Finance page show a proof image it holds in the tab's memory, which has no
   address of its own (Coach Ed's approval, 2026-11-11, ClickUp z8uq9me581). */
export function buildCsp(staffApiOrigin) {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' blob:",
    `connect-src ${staffApiOrigin}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/* The Product Information editor's fake-data adapter (PIM-A, ClickUp z8uq9mq1ta) is a development aid: it is on only
   when HQ_PIM_FAKE=1 is set AND this is not a production build. A production build ignores the variable. */
export function pimFakeOn(env) {
  return String(env.HQ_PIM_FAKE || "").trim() === "1" && env.VERCEL_ENV !== "production";
}

export function configScript(env) {
  const config = { staffApi: readEnv(env).staffApi };
  if (pimFakeOn(env)) config.pimFake = true;
  return `/* Deployment configuration. Generated from environment variables; contains no secrets. */
window.NO_HQ_CONFIG = ${JSON.stringify(config, null, 2)};
`;
}
