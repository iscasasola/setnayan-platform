/**
 * 🧩 WHAT A SAVED DESK ASKS FOR ONLY WHEN IT IS TAPPED (27 Dec 2026): the QR reader and the queue that keeps an arrival
 * until the signal is back. Loaded while there is signal, so they are among the files kept (`useOfflineCopy` › `pieces`)
 * — otherwise "Scan" on a desk opened with no signal has no reader to start.
 */
export const deskPieces = (): Promise<unknown> => Promise.all([import('jsqr'), import('@/lib/offline/checkin-queue')]);

/** The supplier's own scanner on the event's console, and its queue. */
export const supplierPieces = (): Promise<unknown> => Promise.all([import('jsqr'), import('@/lib/offline/supplier-scan-queue')]);
