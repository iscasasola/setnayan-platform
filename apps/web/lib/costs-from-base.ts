/**
 * costs-from-base.ts — THE COSTS OF ONE BOOKING, TWO HOSTS (31 Dec 2026; the owner's "two hosts never overwrite", 18 Oct).
 * "Save costs" posts the price, transport, food and crew at once. The form says what each read when it was opened
 * (`costs_start`), and only the ones changed on it are written. Where both hosts changed the same one the later save
 * stands and a line says what it replaced. Pure: no I/O.
 */
import type { Boxes } from './card-merge-fields';
import { formatPhp } from './php';

export const COSTS_START_FIELD = 'costs_start';

export type CostField = 'total_cost_php' | 'transport_php' | 'food_allowance_php' | 'crew_size' | 'crew_meal_covered';
const LABELS: Record<CostField, string> = {
  total_cost_php: 'Service price',
  transport_php: 'Transport cost',
  food_allowance_php: 'Food allowance',
  crew_size: 'Crew size',
  crew_meal_covered: 'Crew meal',
};
const FIELDS = Object.keys(LABELS) as CostField[];

const figure = (v: string | number | null | undefined): number => {
  const n = Number(v ?? '');
  return Number.isFinite(n) ? n : 0;
};
const blank = (v: string | undefined) => (v ?? '').trim() === '';
/** Blank and 0 are the same cost: "Leave a line blank to count it as ₱0". Not for the price: ₱0 typed is a price (a friend's gift), blank is none yet. */
const same = (f: CostField, a: string | undefined, b: string | undefined) =>
  f === 'crew_meal_covered' ? (a ?? '') === (b ?? '') : figure(a) === figure(b) && (f !== 'total_cost_php' || blank(a) === blank(b));

/** The costs this form changed. */
export function costsTouched(base: Boxes, posted: { get(name: string): unknown }): Set<CostField> {
  const now = (f: CostField) => {
    const v = posted.get(f);
    return typeof v === 'string' ? v : undefined;
  };
  return new Set(FIELDS.filter((f) => !same(f, base[f]?.[0], now(f))));
}

/** One line for each cost both changed, with what it replaced. `stands` = as it was a moment before this save. */
export function costLines(base: Boxes, posted: { get(name: string): unknown }, stands: Partial<Record<CostField, number | boolean | null>>, wrote: ReadonlySet<string>): string[] {
  return FIELDS.flatMap((f): string[] => {
    if (!wrote.has(f) || !(f in stands) || f === 'crew_meal_covered') return [];
    const theirs = figure(stands[f] as number | null);
    const mine = figure(posted.get(f) as string | null);
    if (theirs === figure(base[f]?.[0]) || theirs === mine) return [];
    const say = (n: number) => (f === 'crew_size' ? String(n) : formatPhp(n));
    return [`${LABELS[f]} was changed to ${say(theirs)} on another screen a moment ago. It now says ${say(mine)}.`];
  });
}
