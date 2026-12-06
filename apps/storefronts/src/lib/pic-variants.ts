/* The selection rules of a PIC display group (API contract v1, ClickUp z8uq9mqc44), pure and shared by the page and its tests.
   Nothing here knows a product, a category or a pack size: it works only from the group the backend sends.
   Changing one option looks for an item that matches every current choice; when none does, the choices for the earlier option groups are kept
   and each later group keeps its current value if that still leaves an item, otherwise takes the first value, in the configured order, that does.
   A value that cannot give any item with the earlier choices kept is disabled, with the reason. */
import type { Group, GroupItem, GroupOption, GroupOptionGroup } from "./pic-detail-api.ts";

export type Choice = { value: GroupOption; selected: boolean; target: string | null; reason: string };
export type Selector = { group: GroupOptionGroup; choices: Choice[] };
export type Fixed = { label: string; value: string };
export type VariantPlan = { selectors: Selector[]; fixed: Fixed[] };

/** The item the group's `selected` names. */
export const selectedItem = (g: Group): GroupItem | undefined => g.items.find((i) => i.slug === g.selected);

/** The slug the choice leads to: the best item with option group `at` set to `value`, or null when no item has the earlier choices and that value. */
export function resolve(g: Group, current: Record<string, string>, at: number, value: string): string | null {
  const want: Record<string, string> = {};
  g.option_groups.forEach((og, j) => { if (j < at) want[og.key] = current[og.key]; });
  want[g.option_groups[at].key] = value;
  let pool = g.items.filter((i) => Object.entries(want).every(([k, v]) => i.options[k] === v));
  if (pool.length === 0) return null;
  for (let j = at + 1; j < g.option_groups.length; j++) {
    const og = g.option_groups[j];
    const keep = pool.filter((i) => i.options[og.key] === current[og.key]);
    if (keep.length) { pool = keep; continue; }
    const first = og.values.find((o) => pool.some((i) => i.options[og.key] === o.key));
    if (first) pool = pool.filter((i) => i.options[og.key] === first.key);
  }
  return pool[0].slug;
}

/** The controls of a group: null when it has fewer than two live items (no selector at all); otherwise a selector for each option group with two or more values, and a fixed fact for each with one. */
export function variantPlan(g: Group | null): VariantPlan | null {
  if (!g || g.items.length < 2) return null;
  const item = selectedItem(g);
  if (!item) return null;
  const current = item.options;
  const label = (og: GroupOptionGroup, key: string): string => og.values.find((o) => o.key === key)?.label ?? key;
  const selectors: Selector[] = [];
  const fixed: Fixed[] = [];
  g.option_groups.forEach((og, at) => {
    if (og.values.length < 2) { if (og.values.length === 1) fixed.push({ label: og.label, value: og.values[0].label }); return; }
    const earlier = g.option_groups.slice(0, at).map((e) => label(e, current[e.key]));
    const choices = og.values.map((value): Choice => {
      const target = resolve(g, current, at, value.key);
      return { value, selected: current[og.key] === value.key, target, reason: target ? "" : `Not available with ${earlier.join(" + ")}` };
    });
    selectors.push({ group: og, choices });
  });
  return selectors.length || fixed.length ? { selectors, fixed } : null;
}
