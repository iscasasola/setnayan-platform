/**
 * Since when the open control room could not be checked: a heartbeat that got no answer, or a refresh that could not read
 * everything. Only a refresh that read all of it clears this. One control room per page.
 */
let since: number | null = null;
const watchers = new Set<() => void>();

export function noteRoomChecked(checked: boolean): void {
  const next = checked ? null : (since ?? Date.now());
  if (next === since) return;
  since = next;
  watchers.forEach((tell) => tell());
}

export const roomUncheckedSince = (): number | null => since;

export function watchRoomChecks(tell: () => void): () => void {
  watchers.add(tell);
  return () => {
    watchers.delete(tell);
  };
}

/** Short gaps heal by themselves; the operator reads about one that lasts. */
export const SAY_UNCHECKED_AFTER_MS = 60_000;

export function uncheckedLine(input: { since: number | null; now: number; onAir: boolean }): string | null {
  if (input.since === null || input.now - input.since < SAY_UNCHECKED_AFTER_MS) return null;
  return input.onAir ? 'We can’t check this event right now. The show goes on.' : 'We can’t check this event right now.';
}
