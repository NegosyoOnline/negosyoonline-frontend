/* The fraternity's own files in public/assets/fraternity, linked with ?v=<the first 8 characters of the file's SHA-256>.
   tests/fraternity.test.ts fails when a file and its value here disagree. */
export const FRATERNITY_ASSETS: Record<string, string> = {
  "emblem.webp": "13ea491d",
  "fraternity.css": "d502ddfb",
  "fraternity.js": "53951608",
};

export function fraternityAsset(file: string): string {
  const version = FRATERNITY_ASSETS[file];
  if (!version) throw new Error(`No such fraternity asset: ${file}`);
  return `/assets/fraternity/${file}?v=${version}`;
}
