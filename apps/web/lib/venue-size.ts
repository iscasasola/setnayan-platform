/**
 * venue-size.ts — a venue's ROOM SIZE & CAPACITY, read ONE way (owner 2026-08-07: *"allowing vendors to set the sizes of
 * their venues so customers can fillup the space"*). Pure: Your details' save (`updateVendorProfileField`,
 * `venue_size`) and the open-shop door (`becomeVendor`) both parse the posted boxes here, so the two cannot disagree
 * about what a room is.
 *
 * 🚪 THE DOOR ASKS IT (controller, 1 Dec 2026, closing the same fault as owner "Ask it in signup" — DECISION_LOG
 * 48fb86cf): a venue's "Room size & capacity" is on `businessProfileChecklist`, so the basic-setup hold counted it and
 * every new venue opened locked out of its own Shop page. A shop whose main service is a venue now gives its room on
 * Check your shop. On Your details the room may still be cleared (both blank — a venue with no fixed room); at the
 * door it is required, because the hold would lock the shop otherwise.
 */
import { vendorCategoryForLeaf } from './vendor-packages';
import type { CoarseCategorySource } from './vendor-branch-category';

/** The posted box names — the same on both forms. */
export const VENUE_SIZE_FIELDS = ['venue_width_m', 'venue_length_m', 'capacity_min', 'capacity_max'] as const;

/** The refusals, in the words Your details has always used. */
export const VENUE_SIZE_ERRORS = {
  size: 'Enter a room size in metres, up to 500.',
  pair: 'Enter both the width and the length, or leave both blank.',
  guests: 'Enter a guest count as a whole number.',
  order: 'The smallest party cannot be larger than the largest.',
} as const;

/** 500 m mirrors `parseDim` in the seating action, which clamps the couple's own input — two ends of one number. */
export const VENUE_DIM_MAX = 500;
export const VENUE_GUESTS_MAX = 100_000;

export type VenueSize = {
  venue_width_m: number | null;
  venue_length_m: number | null;
  capacity_min: number | null;
  capacity_max: number | null;
};

type Get = (key: string) => FormDataEntryValue | null;

/** The posted room, or the one sentence that refuses it. Both dimensions or neither (the DB CHECK holds the pair). */
export function parseVenueSize(get: Get): { ok: true; value: VenueSize } | { ok: false; error: string } {
  const dim = (key: string): number | null | 'bad' => {
    const raw = get(key);
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const n = Number(raw.trim());
    if (!Number.isFinite(n) || n <= 0 || n > VENUE_DIM_MAX) return 'bad';
    return n;
  };
  const w = dim('venue_width_m');
  const l = dim('venue_length_m');
  if (w === 'bad' || l === 'bad') return { ok: false, error: VENUE_SIZE_ERRORS.size };
  if ((w === null) !== (l === null)) return { ok: false, error: VENUE_SIZE_ERRORS.pair };

  const cap = (key: string): number | null | 'bad' => {
    const raw = get(key);
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const n = Number(raw.trim());
    if (!Number.isInteger(n) || n <= 0 || n > VENUE_GUESTS_MAX) return 'bad';
    return n;
  };
  const cmin = cap('capacity_min');
  const cmax = cap('capacity_max');
  if (cmin === 'bad' || cmax === 'bad') return { ok: false, error: VENUE_SIZE_ERRORS.guests };
  if (cmin !== null && cmax !== null && cmin > cmax) return { ok: false, error: VENUE_SIZE_ERRORS.order };

  return { ok: true, value: { venue_width_m: w, venue_length_m: l, capacity_min: cmin, capacity_max: cmax } };
}

/** "20 × 30 m · up to 300 guests" — the row's short answer; null when no room is given. */
export function venueSizeLine(v: Partial<Record<(typeof VENUE_SIZE_FIELDS)[number], string | number | null>>, count: (n: number) => string): string | null {
  const w = Number(v.venue_width_m);
  const l = Number(v.venue_length_m);
  if (!(w > 0) || !(l > 0)) return null;
  const max = Number(v.capacity_max);
  return `${w} × ${l} m${max > 0 ? ` · up to ${count(max)} guests` : ''}`;
}

/**
 * The service keys whose shop is a VENUE — the main service the door posts (`primary_service`, a leaf or a category)
 * makes `services` hold 'venue' exactly when `becomeVendor`'s own derivation says so (`vendorCategoryForLeaf`), and
 * 'venue' in `services` is what puts the room row on the checklist (`businessProfileChecklist`). Computed on the server
 * from the same picker tree and taxonomy, so the browser asks the room for the same shops the hold counts it for.
 */
export function venueServiceKeys(
  tree: ReadonlyArray<{ branches: ReadonlyArray<{ leaves: ReadonlyArray<{ canonicalService: string; tileId: string }> }> }>,
  tax: CoarseCategorySource,
): string[] {
  const out = new Set<string>(['venue']);
  for (const p of tree)
    for (const b of p.branches)
      for (const l of b.leaves) if (vendorCategoryForLeaf(l.canonicalService, l.tileId, tax) === 'venue') out.add(l.canonicalService);
  return [...out];
}
