/* Preloaded by `npm test` (node --import): every root test starts with an empty site lookup cache. The 30 s fresh reuse in
   src/lib/django.ts (MENU-INSTANT) would otherwise carry one test's site answer into the next test on the same host. */
import { beforeEach } from "node:test";
import { resetSiteLookupCache } from "../src/lib/django.ts";

beforeEach(() => resetSiteLookupCache());
