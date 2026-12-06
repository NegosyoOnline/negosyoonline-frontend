/* Test helpers for the Products (PIM) scripts: opens them in the bare context of page.mjs with the fake-data adapter on. */
import { open, settle } from "./page.mjs";

export const FILES = ["hq.js", "finance-common.js", "pim-wire.js", "pim-api.js", "pim-fields.js", "pim-kit.js", "pim-controls.js", "pim-editor.js", "pim-lists.js", "pim-screens.js", "pim-groups.js", "pim-lib-schema.js", "pim-lib-screens.js", "pim-lib-thumbs.js", "pim-lib-media.js", "pim-lib-links.js", "pim-review.js", "pim-preview.js", "pim-fake.js"];

export function pimOpen({ fake = true, answers = () => "offline", ids = [] } = {}) {
  const p = open(FILES, { ids, pathname: "/products/", answers });
  if (fake) p.window.NO_HQ_CONFIG.pimFake = true;
  return { ...p, pim: p.window.NOPim, F: p.window.NOFin };
}
export const klass = (root, c) => root.all((n) => n.classList.contains(c));
export const one = (root, c) => klass(root, c)[0];
export const byText = (root, tag, text) => root.all((n) => n.tagName === tag.toUpperCase() && n.textContent === text)[0];
export { settle };
export const plain = (x) => JSON.parse(JSON.stringify(x));
