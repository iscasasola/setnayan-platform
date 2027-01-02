/**
 * 👥 ONE HEADCOUNT, SAID THE SAME ON THE PRODUCTION SHEET AND IN THE CHAT. Two numbers belong to a guest list: the count
 * the hosts locked, and how many guests said yes so far. Each is named for what it is. The word "final" is never used
 * for a list the hosts haven't locked, however near the day is.
 */
import { formatCount } from './format-number';

/** "40 locked · 15 said yes so far". `saidYes` null = the reader has no count of answers, so none is said. */
export function lockedCountWords(locked: number, saidYes: number | null): string {
  return saidYes === null ? `${formatCount(locked)} locked` : `${formatCount(locked)} locked · ${formatCount(saidYes)} said yes so far`;
}

/** The production sheet's line under its name. `locked` undefined = the lock couldn't be read, so nothing is said of it. */
export function sheetCountWords(i: {
  locked: number | null | undefined;
  saidYes: number;
  /** Guests are still answering, and the day is more than a week away. */
  stillAnswering: boolean;
  pending: number;
  maybe: number;
}): { words: string; settled: boolean } {
  if (i.locked != null) return { words: lockedCountWords(i.locked, i.saidYes), settled: true };
  if (i.stillAnswering) return { words: `Provisional — ${formatCount(i.pending)} pending · ${formatCount(i.maybe)} maybe`, settled: false };
  const yes = `${formatCount(i.saidYes)} said yes so far`;
  return { words: i.locked === undefined ? yes : `${yes} · the hosts haven’t locked the list yet`, settled: false };
}
