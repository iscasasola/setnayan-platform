/**
 * 👥 PRICE BY GUEST COUNT — one price for each guest count (31 Dec 2026). Two brackets that hold the same count left the
 * price to their order in the list. The save refuses them in words that give the fix; a card whose brackets were not
 * touched in that save goes through as it stands. The quote says it when two brackets of a card fit its guest count.
 */
import { formatCount } from './format-number';
import { formatPhp } from './php';

export type PriceBracket = { min_pax: number | null; max_pax: number | null; price_php: number };

const lo = (b: PriceBracket) => b.min_pax ?? 0;
const hi = (b: PriceBracket) => b.max_pax ?? Infinity;

/** "50–100" · "up to 100" · "101 or more" · "any number of" */
function span(from: number, to: number): string {
  if (to === Infinity) return from > 0 ? `${formatCount(from)} or more` : 'any number of';
  if (from <= 0) return `up to ${formatCount(to)}`;
  return from === to ? formatCount(from) : `${formatCount(from)}–${formatCount(to)}`;
}

/** Why these brackets can't be saved, with the fix — or null when each guest count has one price. */
export function bracketsRefusal(rows: readonly PriceBracket[]): string | null {
  for (const b of rows) {
    if (hi(b) < lo(b)) return `A price bracket goes from ${formatCount(lo(b))} up to ${formatCount(hi(b))} guests. Make it ${span(hi(b), lo(b))}.`;
  }
  const sorted = [...rows].sort((a, b) => lo(a) - lo(b) || hi(a) - hi(b));
  // The widest one so far, not only the one before: 0–500 also holds the 200 of a bracket two rows on.
  let wide = sorted[0];
  for (const b of sorted.slice(1)) {
    const a = wide!;
    if (lo(b) <= hi(a)) {
      const to = Math.min(hi(a), hi(b));
      const both = lo(b) === to ? `${formatCount(to)} ${to === 1 ? 'guest' : 'guests'} is` : `${span(lo(b), to)} guests is`.replace(/^./, (c) => c.toUpperCase());
      const fix = hi(b) > hi(a) ? ` Make it ${span(lo(a), hi(a))} and ${span(hi(a) + 1, hi(b))}.` : ' Change one, so each guest count has one price.';
      return `${both} in two price brackets.${fix}`;
    }
    if (hi(b) > hi(a)) wide = b;
  }
  return null;
}

const key = (b: PriceBracket) => `${b.min_pax ?? ''}|${b.max_pax ?? ''}|${Number(b.price_php)}`;

/** Are these the brackets the card already has? Then this save did not touch them. */
export function sameBrackets(mine: readonly PriceBracket[], stored: readonly PriceBracket[]): boolean {
  return mine.length === stored.length && mine.every((b, i) => key(b) === key(stored[i]!));
}

/**
 * Every bracket that holds this guest count: the lowest "from" first, then the smaller range, then the lower price. Never
 * the order they were read in, so the full quotation and the short one take the same of two that overlap.
 */
export function bracketsFor<B extends PriceBracket>(rows: readonly B[], pax: number): B[] {
  return rows.filter((b) => pax >= lo(b) && pax <= hi(b)).sort((a, b) => lo(a) - lo(b) || (hi(a) === hi(b) ? 0 : hi(a) - hi(b)) || Number(a.price_php) - Number(b.price_php));
}

/**
 * What a card sold at one price costs this many guests: the bracket that holds them, else its starting price. `fits` = the
 * different prices of every bracket that holds them (two or more: the first was taken, and the shop is told).
 * THE ONE READING — the full quotation and the chat's "Make a quote" both ask it.
 */
export function flatPriceFor(startingPhp: number | null, rows: readonly PriceBracket[], pax: number | null): { php: number | null; fits: number[] } {
  const held = pax == null ? [] : bracketsFor(rows, pax).map((b) => Number(b.price_php) || 0);
  return { php: held[0] ?? startingPhp, fits: new Set(held).size > 1 ? held : [] };
}

/** The quote's line beside the price. */
export function twoPricesLine(pax: number, prices: readonly number[]): string {
  const p = prices.map((x) => formatPhp(x));
  const list = p.length === 2 ? `${p[0]} and ${p[1]}` : `${p.slice(0, -1).join(', ')} and ${p.at(-1)}`;
  const many = prices.length === 2 ? 'Two' : formatCount(prices.length);
  return `${many} price brackets fit ${formatCount(pax)} ${pax === 1 ? 'guest' : 'guests'}: ${list}. Check the price before you send.`;
}
