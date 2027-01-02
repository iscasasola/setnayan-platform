import { formatWallClock } from './schedule-datetime-local';

type Part = { label: string; start_at: string };
type Tile = { key: string; value: string; word: string };

/** The event day's "now" and "next" tiles, from the parts that run now and next. */
export function programTiles(run: { current?: Part | null; next?: Part | null }): { now: Omit<Tile, 'key'>; next: Omit<Tile, 'key'> } {
  const tile = (word: 'now' | 'next', part: Part | null | undefined) => ({
    value: part ? formatWallClock(part.start_at) || '—' : '—',
    word: part ? `${word} · ${part.label}` : word,
  });
  return { now: tile('now', run.current), next: tile('next', run.next) };
}

/** The same tiles as they were handed over, with now and next as the program runs at this moment. */
export function tilesAsItRuns<T extends Tile>(tiles: readonly T[], run: Parameters<typeof programTiles>[0] | null): readonly T[] {
  if (!run) return tiles;
  const live = programTiles(run);
  return tiles.map((t) => (t.key === 'now' || t.key === 'next' ? { ...t, ...live[t.key] } : t));
}
