/* Cuts public/assets/sante/data/barangays.json (the whole country, 4.5 MB) into one small file per city or municipality:
   public/assets/sante/data/barangays/<slug>.json, where slug is the city's mun_code with every run of characters other than
   letters and digits as "_" (the same rule as slugOf in public/assets/sante/js/pack-address.js). Each file holds the same
   records, in the same order, as the source. The address picker fetches only the file of the city the buyer picked.
   Runs before dev, test and build (package.json); the output folder is not committed. No dependency. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const DATA = path.join(import.meta.dirname, "..", "public", "assets", "sante", "data");
const OUT = path.join(DATA, "barangays");
const slugOf = (mun) => String(mun).replace(/[^A-Za-z0-9]+/g, "_");

const all = JSON.parse(readFileSync(path.join(DATA, "barangays.json"), "utf8"));
const bySlug = new Map();
for (const b of all) {
  const slug = slugOf(b.mun_code);
  const hit = bySlug.get(slug);
  if (hit && hit.mun !== b.mun_code) throw new Error(`Two cities share the file name ${slug}: ${hit.mun} and ${b.mun_code}`);
  if (hit) hit.list.push(b); else bySlug.set(slug, { mun: b.mun_code, list: [b] });
}
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const [slug, { list }] of bySlug) writeFileSync(path.join(OUT, `${slug}.json`), JSON.stringify(list));
console.log(`split-barangays: ${all.length} barangays into ${bySlug.size} city files`);
