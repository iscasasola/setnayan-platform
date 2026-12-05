/**
 * The largest paper the app reads with a model: a verification paper (adopted spec item 1: 10 MB) and, from 5 Dec 2026,
 * a venue's floor plan (PLAN.md § 6 reuses it). Its own client-safe module so the upload sheet can refuse a file that is
 * too big BEFORE it is uploaded, from the same number the server checks (`checkPaperFile`). One number, never two.
 */
export const PAPER_MAX_BYTES = 10 * 1024 * 1024;
