#!/usr/bin/env bash
# Vercel "Ignored Build Step" for every app (CUT-VERCEL-BUILDS, Coach Ed 2026-12-11).
# Called from apps/<app>/vercel.json "ignoreCommand". Exit 0 = skip the build, anything
# else = build. Only an explicit "exit 0" below skips, so a missing script, a crash or an
# unknown project builds (when unsure, build; never wrongly skip main or production).
#
# Rules, by Vercel project (the staging and production projects of one app share the same
# root directory, so the project name is what tells them apart):
#   *-production  builds only when VERCEL_ENV=production, which for these projects is the
#                 `production` branch that promote-production.yml fast-forwards. No previews.
#   staging       (negosyoonline-site-staging, -dash-staging, -hq-staging and
#                 negosyoonline-storefronts) builds only for `main` and `release/*`.
#   anything else builds.
# Inputs are Vercel system env vars: VERCEL_PROJECT_NAME (VERCEL_PROJECT_ID as fallback),
# VERCEL_ENV, VERCEL_GIT_COMMIT_REF.
set -u

name="${VERCEL_PROJECT_NAME:-}"
if [ -z "$name" ]; then
  case "${VERCEL_PROJECT_ID:-}" in
    prj_uyMjxMZeMCBdr5rIJ8q3l0CD5P2G) name="negosyoonline-site-staging" ;;
    prj_vsE35iVaVeYODAIs5tURAyHuCKtT) name="negosyoonline-dash-staging" ;;
    prj_IHNsuedXD4zPYWKwvP6ekFdmjlzf) name="negosyoonline-hq-staging" ;;
    prj_kuYWxJQ7eHpmlrSUmjoHrjHeyhZ0) name="negosyoonline-storefronts" ;;
    prj_6urzTVmPLFKPxv98xnq0wRA46jUN) name="negosyoonline-site-production" ;;
    prj_ZZSyLAhrCzHvm2MAdZ3qXRZewqny) name="negosyoonline-dash-production" ;;
    prj_tfBWEmMy9Er4QPqCruUCoR8S6cfP) name="negosyoonline-hq-production" ;;
    prj_bQFOnFxRluj47ZDEoM9LQDwZWTQr) name="negosyoonline-storefronts-production" ;;
  esac
fi
vercel_env="${VERCEL_ENV:-}"
ref="${VERCEL_GIT_COMMIT_REF:-}"

build() { echo "vercel-ignore: BUILD project=${name:-?} env=${vercel_env:-?} ref=${ref:-?} ($1)"; exit 1; }
skip()  { echo "vercel-ignore: SKIP project=${name:-?} env=${vercel_env:-?} ref=${ref:-?} ($1)"; exit 0; }

case "$name" in
  negosyoonline-site-production | negosyoonline-dash-production | \
  negosyoonline-hq-production | negosyoonline-storefronts-production)
    if [ "$vercel_env" = "production" ]; then build "production project, production branch"; fi
    if [ -z "$vercel_env" ]; then build "VERCEL_ENV unknown"; fi
    skip "production project builds only the production branch"
    ;;
  negosyoonline-site-staging | negosyoonline-dash-staging | \
  negosyoonline-hq-staging | negosyoonline-storefronts)
    case "$ref" in
      main | release/*) build "staging project, main or release branch" ;;
      "") build "branch unknown" ;;
      *) skip "staging project builds only main and release/*" ;;
    esac
    ;;
  *) build "project not recognised" ;;
esac
