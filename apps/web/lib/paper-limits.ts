/**
 * paper-limits.ts — the three numbers of the papers intake, in a module that imports NOTHING.
 *
 * Kept apart from `paper-intake-shared.ts` on purpose: that file imports the paper-recognising rules (and, through them,
 * the owner's-ID rules), and the chat panel on every event page reaches the tries number through `papers-renewal.ts`.
 * Importing the number from here keeps those rules out of the event page's first load (the Maker JS budget).
 */

/** Tries per paper (owner 2026-11-14: "3 tries per paper"). */
export const MAX_TRIES = 3;

/** 📄 Pages read per shop per Manila day (owner 2 Dec 2026: "limit it to 10 pages"). */
export const PAPER_PAGES_PER_DAY = 10;

/** Files per upload — the three business papers and the owner's ID, all at once (owner: "1 upload for the documents"). */
export const MAX_FILES_PER_INTAKE = 4;

/** Files kept while the reader is away (`waiting_to_read`): two uploads' worth. */
export const MAX_WAITING_PAPERS = 8;

/** Pages asked of the reader per shop per Manila day, answered or not: a reader that is away isn't pressed all day. */
export const PAPER_ASKS_PER_DAY = 60;
