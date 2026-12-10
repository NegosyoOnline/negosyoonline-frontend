#!/usr/bin/env bash
# Dry run of scripts/vercel-ignore-build.sh for each project/branch case.
# Usage: scripts/test-vercel-ignore-build.sh   (exit 0 = every case behaves as ruled)
set -u
cd "$(dirname "$0")/.." || exit 1
fail=0
# check <expected: build|skip> <project> <VERCEL_ENV> <branch>
check() {
  local want="$1" proj="$2" venv="$3" ref="$4" rc got
  VERCEL_PROJECT_NAME="$proj" VERCEL_ENV="$venv" VERCEL_GIT_COMMIT_REF="$ref" \
    bash scripts/vercel-ignore-build.sh >/dev/null 2>&1
  rc=$?
  if [ "$rc" -eq 0 ]; then got=skip; else got=build; fi
  if [ "$got" = "$want" ]; then printf 'ok   %-5s %-38s env=%-10s ref=%s\n' "$got" "$proj" "$venv" "$ref"
  else printf 'FAIL want %s got %s: %s env=%s ref=%s\n' "$want" "$got" "$proj" "$venv" "$ref"; fail=1; fi
}
for app in site dash hq storefronts; do
  stg="negosyoonline-$app-staging"; [ "$app" = storefronts ] && stg="negosyoonline-storefronts"
  prd="negosyoonline-$app-production"
  check build "$stg" production main                    # main -> staging builds (VERCEL_ENV=production there)
  check build "$stg" preview release/frontend-2026-12-11-1
  check skip  "$stg" preview feat/anything
  check skip  "$stg" preview fix/anything
  check skip  "$stg" preview docs/anything
  check skip  "$stg" preview production                 # production branch on a staging project
  check skip  "$prd" preview main
  check skip  "$prd" preview release/frontend-2026-12-11-1
  check skip  "$prd" preview feat/anything
  check build "$prd" production production              # the production branch
done
# when unsure, build
check build "unknown-project" preview feat/anything
check build "negosyoonline-site-production" "" feat/anything
check build "negosyoonline-site-staging" preview ""
# project id fallback when VERCEL_PROJECT_NAME is absent
rc=0; VERCEL_PROJECT_ID=prj_bQFOnFxRluj47ZDEoM9LQDwZWTQr VERCEL_ENV=preview VERCEL_GIT_COMMIT_REF=feat/x \
  bash scripts/vercel-ignore-build.sh >/dev/null 2>&1 || rc=$?
if [ "$rc" -eq 0 ]; then echo "ok   skip  project id fallback (storefronts-production, feat)"; else echo "FAIL project id fallback"; fail=1; fi
exit "$fail"
