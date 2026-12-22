/**
 * 👟 THE SHOE MAKER'S FIT — the client's feet, the shoemaker's own fit, the warnings and the quote lines (owner, 21 Dec
 * 2026: *"make ring maker and other makers live"*; specs SHOE_MAKER_PLAN_2026-12-12 S5: *"the measuring guide, size plus
 * estimates, left and right, foot conditions, the warnings (only three block an order) … quote lines into Make a
 * quote"*).
 *
 *   · `ShoeFeet` — the client's two feet, each measured on its own (left and right), plus their foot conditions as tick
 *     boxes. Foot length alone starts it. A measurement taken from the size chart is an ESTIMATE, marked "est." on every
 *     sheet; the shoemaker confirms it at the fitting.
 *   · `ShoeFit` — the shoemaker's own numbers for one sent pair (the feet as measured, the heel height, the last, notes).
 *     A number the shoemaker measured outranks the client's, which outranks the chart (`shoeFeetForSheet`).
 *   · `shoeFitWarnings` — warnings ADVISE; only three things BLOCK the order (no foot length at all, only one foot
 *     measured, a measurement that cannot be right). The guide numbers stay labelled as guides until a real shoemaker
 *     confirms them (plan §7).
 *   · `shoeQuotePrefill` — the shop's own library prices as the lines of its Make a quote. Never a peso amount here.
 *
 * Every `sanitize*` REFUSES, never repairs. Pure: no React, no database.
 */
import { SHOE_HEELS, shoeSizeRowOf, shoeTypeOf, type ShoeConfig, type ShoeHeel, type ShoePair, type ShoeWidth } from '@/lib/shoe-config';
import { embellishmentLabel, materialLabel, shoePairCount } from '@/lib/shoe-maker';
import type { ShoeShopOptions } from '@/lib/shoe-shop';

export const SHOE_FEET_VERSION = 1;
/** The same cap as `shoe_designs.feet`, `shoe_client_feet.feet` and `shoe_fittings.fit` (migration 20271387876315). */
export const SHOE_FEET_MAX_BYTES = 4096;

/** What can be measured on one foot, in cm. Length alone starts a pair. */
export const SHOE_FOOT_MEASURES = [
  { key: 'lengthCm', label: 'Length', how: 'Heel against a wall, stand on paper. Mark the tip of your longest toe. Measure from the wall to the mark.', min: 10, max: 35 },
  { key: 'widthCm', label: 'Width', how: 'Across the widest part of the foot, at the joints of the big and little toes.', min: 4, max: 14 },
  { key: 'ballCm', label: 'Ball girth', how: 'A soft tape around the widest part, snug, standing.', min: 12, max: 32 },
  { key: 'instepCm', label: 'Instep girth', how: 'A soft tape around the top of the foot, over the high point of the arch.', min: 12, max: 34 },
] as const;
export type ShoeFootKey = (typeof SHOE_FOOT_MEASURES)[number]['key'];
export type ShoeFoot = Record<ShoeFootKey, number | null>;
export const SHOE_SIDES = [
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
] as const;
export type ShoeSide = (typeof SHOE_SIDES)[number]['id'];

/** The foot conditions, as tick boxes (spec "Feet"). The shoemaker reads them; none of them is a diagnosis. */
export const SHOE_FOOT_CONDITIONS = [
  { id: 'bunion', label: 'Bunion' },
  { id: 'high_instep', label: 'High instep' },
  { id: 'flat_feet', label: 'Flat feet' },
  { id: 'wide_toes', label: 'Wide toes' },
  { id: 'hammer_toe', label: 'Hammer toe' },
  { id: 'heel_pain', label: 'Heel pain' },
  { id: 'orthotic', label: 'I wear an insole or orthotic' },
  { id: 'uneven_legs', label: 'One leg is shorter' },
] as const;
export type ShoeFootCondition = (typeof SHOE_FOOT_CONDITIONS)[number]['id'];

export type ShoeFeet = {
  v: typeof SHOE_FEET_VERSION;
  left: ShoeFoot;
  right: ShoeFoot;
  conditions: ShoeFootCondition[];
  /**
   * `measured` = typed by the person; `estimated` = from the size chart; `traced` = read from a photo of the foot on A4
   * paper (lib/shoe-trace.ts). Estimated and traced both say "est." on every sheet.
   */
  source: 'measured' | 'estimated' | 'traced';
};

export const emptyShoeFoot = (): ShoeFoot => ({ lengthCm: null, widthCm: null, ballCm: null, instepCm: null });
export const emptyShoeFeet = (): ShoeFeet => ({ v: SHOE_FEET_VERSION, left: emptyShoeFoot(), right: emptyShoeFoot(), conditions: [], source: 'measured' });

/** Width as a share of length, per width pick: a GUIDE for an estimate, never a measurement. */
const WIDTH_SHARE: Record<ShoeWidth, number> = { narrow: 0.36, standard: 0.38, wide: 0.4, extra_wide: 0.42 };

/**
 * "Size plus estimates": both feet estimated from the picked chart row (length = the row's foot length; width from the
 * width pick). Null when no size is picked. Marked `estimated`, so every sheet says "est.".
 */
export function shoeFeetFromSize(c: ShoeConfig, conditions: readonly ShoeFootCondition[] = []): ShoeFeet | null {
  const row = shoeSizeRowOf(shoeTypeOf(c.type).line, c.size);
  if (!row) return null;
  const length = Number(row.cm);
  const foot = (): ShoeFoot => ({ lengthCm: length, widthCm: Math.round(length * WIDTH_SHARE[c.width] * 10) / 10, ballCm: null, instepCm: null });
  return { v: SHOE_FEET_VERSION, left: foot(), right: foot(), conditions: [...conditions], source: 'estimated' };
}

/**
 * 👯 An entourage pair's feet, from its own size and width: an ESTIMATE (length = the chart row's foot length; width
 * from the width pick). Null when no size is picked — the shoemaker measures at the fitting.
 */
export function shoePairFeetEstimate(c: ShoeConfig, p: ShoePair): { lengthCm: number; widthCm: number } | null {
  const row = shoeSizeRowOf(shoeTypeOf(c.type).line, p.size);
  if (!row) return null;
  const length = Number(row.cm);
  return { lengthCm: length, widthCm: Math.round(length * WIDTH_SHARE[p.width] * 10) / 10 };
}

const isFootKey = (k: string): k is ShoeFootKey => SHOE_FOOT_MEASURES.some((m) => m.key === k);

function cleanFoot(raw: unknown): ShoeFoot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = emptyShoeFoot();
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isFootKey(k)) return null;
    if (v === null) continue;
    const m = SHOE_FOOT_MEASURES.find((x) => x.key === k)!;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < m.min || v > m.max) return null;
    out[k] = Math.round(v * 10) / 10;
  }
  return out;
}

/** The check on a person's feet. Every refusal is a sentence they read; nothing is repaired. */
export function sanitizeShoeFeet(input: unknown): { ok: true; feet: ShoeFeet } | { ok: false; problem: string } {
  const no = (problem: string) => ({ ok: false as const, problem });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('Your feet could not be read.');
  const r = input as Record<string, unknown>;
  const left = cleanFoot(r.left);
  const right = cleanFoot(r.right);
  if (!left || !right) {
    const bad = SHOE_FOOT_MEASURES.map((m) => `${m.label.toLowerCase()} ${m.min} to ${m.max} cm`).join(', ');
    return no(`A measurement can’t be read. Use cm: ${bad}.`);
  }
  const conds = r.conditions ?? [];
  if (!Array.isArray(conds) || !conds.every((c) => SHOE_FOOT_CONDITIONS.some((x) => x.id === c))) return no('A foot condition could not be read.');
  const source = r.source === 'estimated' || r.source === 'traced' ? r.source : r.source === 'measured' || r.source === undefined ? 'measured' : null;
  if (!source) return no('Your feet could not be read.');
  const feet: ShoeFeet = { v: SHOE_FEET_VERSION, left, right, conditions: SHOE_FOOT_CONDITIONS.map((c) => c.id).filter((id) => conds.includes(id)), source };
  if (new TextEncoder().encode(JSON.stringify(feet)).length > SHOE_FEET_MAX_BYTES) return no('Your feet could not be read.');
  return { ok: true, feet };
}

/** True when the numbers are an estimate (from the size chart, or traced from a photo): "est." wherever they show. */
export const shoeFeetAreEstimate = (f: Pick<ShoeFeet, 'source'>): boolean => f.source === 'estimated' || f.source === 'traced';

/** True when at least one measurement or condition is in. An empty pair is sent as no feet: the shoemaker measures. */
export const shoeFeetHasAny = (f: ShoeFeet): boolean => f.conditions.length > 0 || shoeFeetMeasured(f);
/** True when at least one number is in (conditions alone are not measured feet). */
export const shoeFeetMeasured = (f: ShoeFeet): boolean => [f.left, f.right].some((foot) => Object.values(foot).some((v) => v !== null));

// ── The shoemaker's own fit ───────────────────────────────────────────────────────────────────────────────────────
export const SHOE_LAST_MAX = 40;
export const SHOE_FIT_NOTES_MAX = 600;
/** The heel's height as the shoemaker sets it, mm (a guide range: 0 to 150). */
export const SHOE_HEEL_MM_MAX = 150;

export type ShoeFit = {
  v: typeof SHOE_FEET_VERSION;
  /** The feet as the shoemaker measured them (null where not measured: the client's number stands, marked). */
  left: ShoeFoot;
  right: ShoeFoot;
  heelMm: number | null;
  last: string;
  notes: string;
};

export const emptyShoeFit = (): ShoeFit => ({ v: SHOE_FEET_VERSION, left: emptyShoeFoot(), right: emptyShoeFoot(), heelMm: null, last: '', notes: '' });

export function sanitizeShoeFit(input: unknown): { ok: true; fit: ShoeFit } | { ok: false; problem: string } {
  const no = (problem: string) => ({ ok: false as const, problem });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return no('The fit could not be read.');
  const r = input as Record<string, unknown>;
  const left = cleanFoot(r.left ?? {});
  const right = cleanFoot(r.right ?? {});
  if (!left || !right) return no('A measurement can’t be read. Check it is in cm and save again.');
  const heel = r.heelMm ?? null;
  if (heel !== null && (typeof heel !== 'number' || !Number.isInteger(heel) || heel < 0 || heel > SHOE_HEEL_MM_MAX)) return no(`Heel height is a whole number of mm, 0 to ${SHOE_HEEL_MM_MAX}.`);
  if (typeof r.last !== 'string' || r.last.length > SHOE_LAST_MAX) return no(`The last’s name can be up to ${SHOE_LAST_MAX} letters.`);
  if (typeof r.notes !== 'string' || r.notes.length > SHOE_FIT_NOTES_MAX) return no(`Notes can be up to ${SHOE_FIT_NOTES_MAX} letters.`);
  const fit: ShoeFit = { v: SHOE_FEET_VERSION, left, right, heelMm: heel as number | null, last: r.last.replace(/[\r\n]+/g, ' ').trim(), notes: r.notes.trim() };
  if (new TextEncoder().encode(JSON.stringify(fit)).length > SHOE_FEET_MAX_BYTES) return no('The fit is too long to save. Shorten the notes.');
  return { ok: true, fit };
}

/** One number on the sheet, and where it came from: the shoemaker, the client, or the chart (est.). */
export type ShoeSheetNumber = { cm: number | null; from: 'shop' | 'client' | 'est' | null };
export type ShoeSheetFoot = Record<ShoeFootKey, ShoeSheetNumber>;

/** The feet the build sheet uses: the shoemaker's number outranks the client's, which outranks the chart. */
export function shoeFeetForSheet(client: ShoeFeet | null, fit: ShoeFit | null): { left: ShoeSheetFoot; right: ShoeSheetFoot } {
  const side = (s: ShoeSide): ShoeSheetFoot => {
    const out = {} as ShoeSheetFoot;
    for (const m of SHOE_FOOT_MEASURES) {
      const shop = fit?.[s][m.key] ?? null;
      const theirs = client?.[s][m.key] ?? null;
      out[m.key] = shop !== null ? { cm: shop, from: 'shop' } : theirs !== null ? { cm: theirs, from: shoeFeetAreEstimate(client!) ? 'est' : 'client' } : { cm: null, from: null };
    }
    return out;
  };
  return { left: side('left'), right: side('right') };
}

/** "24.0 cm", "24.0 cm est." or "—". */
export const shoeSheetWords = (n: ShoeSheetNumber): string => (n.cm === null ? '—' : `${n.cm.toFixed(1)} cm${n.from === 'est' ? ' est.' : ''}`);

/** The heel's height, mm: the shoemaker's, or the middle of the picked range (a guide). */
const HEEL_GUIDE_MM: Record<ShoeHeel, number> = { flat: 15, low: 38, mid: 64, high: 89, very_high: 110 };
export function shoeHeelMm(c: ShoeConfig, fit: ShoeFit | null): { mm: number; guide: boolean } {
  return fit?.heelMm != null ? { mm: fit.heelMm, guide: false } : { mm: HEEL_GUIDE_MM[c.heel], guide: true };
}
export const shoeHeelWords = (c: ShoeConfig, fit: ShoeFit | null): string => {
  const h = shoeHeelMm(c, fit);
  const label = SHOE_HEELS.find((x) => x.id === c.heel)?.label ?? '';
  return h.guide ? `${label}: about ${h.mm} mm (a guide; set it in your fit)` : `${h.mm} mm`;
};

// ── The warnings ──────────────────────────────────────────────────────────────────────────────────────────────────
export type ShoeWarning = { id: string; words: string; blocks: boolean };

/** The three that block an order. Everything else advises. */
export const SHOE_BLOCKING_WARNINGS = ['no_length', 'one_foot', 'cannot_be_right'] as const;

export function shoeFitWarnings(c: ShoeConfig, client: ShoeFeet | null, fit: ShoeFit | null): ShoeWarning[] {
  const feet = shoeFeetForSheet(client, fit);
  const out: ShoeWarning[] = [];
  const lenL = feet.left.lengthCm.cm;
  const lenR = feet.right.lengthCm.cm;
  // ⛔ The three that block.
  if (lenL === null && lenR === null) out.push({ id: 'no_length', words: 'No foot length yet. Measure both feet before you build.', blocks: true });
  else if (lenL === null || lenR === null) out.push({ id: 'one_foot', words: `Only the ${lenL === null ? 'right' : 'left'} foot has a length. Measure the other foot too: feet are rarely the same.`, blocks: true });
  for (const s of SHOE_SIDES) {
    const f = feet[s.id];
    const len = f.lengthCm.cm;
    const wid = f.widthCm.cm;
    const ball = f.ballCm.cm;
    if ((len !== null && wid !== null && wid >= len * 0.6) || (wid !== null && ball !== null && ball < wid * 2)) {
      out.push({ id: 'cannot_be_right', words: `A ${s.label.toLowerCase()} foot measurement can’t be right (the width is too large for the length or the girth). Measure it again.`, blocks: true });
      break;
    }
  }
  // ✋ Advice.
  if (lenL !== null && lenR !== null && Math.abs(lenL - lenR) >= 0.5) out.push({ id: 'uneven', words: `The feet differ by ${Math.abs(lenL - lenR).toFixed(1)} cm. Make each foot its own last.`, blocks: false });
  const conds = client?.conditions ?? [];
  const high = c.heel === 'high' || c.heel === 'very_high';
  if (high && conds.some((x) => x === 'bunion' || x === 'flat_feet' || x === 'heel_pain')) out.push({ id: 'heel_and_feet', words: 'A high heel with these foot conditions is hard to wear for hours. Suggest a lower or block heel.', blocks: false });
  if (conds.includes('wide_toes') && c.toe === 'pointed') out.push({ id: 'pointed_wide', words: 'A pointed toe crowds wide toes. Lengthen the toe or suggest almond.', blocks: false });
  if (conds.includes('orthotic')) out.push({ id: 'orthotic', words: 'They wear an insole or orthotic. Ask them to bring it to the fitting and allow the depth for it.', blocks: false });
  if (conds.includes('uneven_legs')) out.push({ id: 'uneven_legs', words: 'One leg is shorter. Ask how much, and build the lift into that shoe.', blocks: false });
  const any = (from: ShoeSheetNumber['from']) => SHOE_SIDES.some((s) => SHOE_FOOT_MEASURES.some((m) => feet[s.id][m.key].from === from));
  if (any('est')) out.push({ id: 'estimates', words: 'Some numbers are estimates from their size (est.). Confirm them at the fitting.', blocks: false });
  const row = shoeSizeRowOf(shoeTypeOf(c.type).line, c.size);
  const measured = Math.max(lenL ?? 0, lenR ?? 0);
  if (row && measured > 0 && Math.abs(Number(row.cm) - measured) > 0.7) out.push({ id: 'size_mismatch', words: `The size they picked (${row.cm} cm on the guide) is not their measured length. Build to the measurement.`, blocks: false });
  // 👯 Entourage pairs ADVISE only: the three that block are the client's own feet (the rule stands).
  const unsized = c.pairs.filter((p) => !shoeSizeRowOf(shoeTypeOf(c.type).line, p.size));
  if (unsized.length) out.push({ id: 'pairs_no_size', words: `No size yet for ${unsized.map((p) => p.name).join(', ')}. Measure ${unsized.length === 1 ? 'that pair' : 'those pairs'} at the fitting.`, blocks: false });
  if (c.pairs.length > unsized.length) out.push({ id: 'pairs_estimates', words: 'Entourage pairs are sized from the chart (est.). Measure each person before you cut.', blocks: false });
  return out;
}

export const shoeOrderBlocked = (w: readonly ShoeWarning[]): boolean => w.some((x) => x.blocks);

// ── The quote's lines, from the shop's own library ────────────────────────────────────────────────────────────────
export type ShoeQuotePrefill = { offerCentavos: number; note: string; lines: { label: string; centavos: number }[] };

/**
 * What the shop's Make a quote opens with: the offer is the type's starting price plus what the material and the
 * embellishment add (the shop's own prices); those two are listed as their own lines. An unpriced pick adds nothing and
 * is not listed. The shop changes anything before it sends.
 */
export function shoeQuotePrefill(c: ShoeConfig, options: ShoeShopOptions | null, note: string): ShoeQuotePrefill {
  const p = options?.prices;
  // 👯 Each entourage pair is the same design: every price counts once per pair, and a line says how many.
  const n = shoePairCount(c);
  const times = n > 1 ? ` × ${n} pairs` : '';
  const base = p?.type[c.type] ?? 0;
  const lines: ShoeQuotePrefill['lines'] = [];
  const mat = p?.material[c.material] ?? 0;
  if (mat > 0) lines.push({ label: `${materialLabel(c.material)} upper${times}`, centavos: mat * n });
  const emb = c.embellishment !== 'none' ? (p?.embellishment[c.embellishment] ?? 0) : 0;
  if (emb > 0) lines.push({ label: `${embellishmentLabel(c.embellishment)}${times}`, centavos: emb * n });
  return { offerCentavos: (base + mat + emb) * n, note, lines };
}
