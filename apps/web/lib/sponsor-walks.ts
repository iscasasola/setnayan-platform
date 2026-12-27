import type { GuestSponsor } from '@/lib/sponsor-guests';

type Placed = Pick<GuestSponsor, 'id' | 'pair_index' | 'side'>;
export type SponsorWalk<T> = { groom: T | null; bride: T | null };
export type SponsorWalks<T> = { walks: Map<number, SponsorWalk<T>>; waiting: T[] };

/**
 * Who stands where on the Sponsors page. A walk has two places, one a side. A sponsor of neither side takes the place
 * of their walk that is left. Whoever has no place — no walk picked, or their place is somebody else's — is in
 * `waiting`, so every principal sponsor is drawn exactly once.
 */
export function placeSponsors<T extends Placed>(sponsors: readonly T[], walkCount: number): SponsorWalks<T> {
  const walks = new Map<number, SponsorWalk<T>>();
  for (let n = 1; n <= walkCount; n += 1) walks.set(n, { groom: null, bride: null });
  const placed = new Set<T>();
  const put = (s: T, side: 'groom' | 'bride'): void => {
    const walk = s.pair_index === null ? undefined : walks.get(s.pair_index);
    if (!walk || walk[side] || placed.has(s)) return;
    walk[side] = s;
    placed.add(s);
  };
  for (const s of sponsors) if (s.side !== 'neutral') put(s, s.side);
  for (const s of sponsors) if (s.side === 'neutral') (put(s, 'groom'), put(s, 'bride'));
  return { walks, waiting: sponsors.filter((s) => !placed.has(s)) };
}

/** The walks this sponsor can stand in: those with a free place for them, and the one they stand in now. */
export function walksFor<T extends Placed>(sponsor: T, walks: SponsorWalks<T>['walks']): number[] {
  const mine = (p: T | null) => p === null || p.id === sponsor.id;
  return [...walks].flatMap(([n, w]) => ((sponsor.side === 'neutral' ? mine(w.groom) || mine(w.bride) : mine(w[sponsor.side])) ? [n] : []));
}

/** The walk a form posted: a walk's number, `null` for "Not in a walk", `undefined` for anything else. */
export function parseWalk(raw: unknown): number | null | undefined {
  if (raw === 'none') return null;
  const n = typeof raw === 'string' && /^\d{1,2}$/.test(raw) ? Number(raw) : NaN;
  return n >= 1 ? n : undefined;
}
