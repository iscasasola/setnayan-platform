// Pure core for the admin "Retry now" on stranded Drive copies (admin support
// audit 10 Dec 2026, P0 item 5). No `server-only`, so a test can execute it.
//
// The daily sweep (papic-drive-copy-retry.ts) stops at DRIVE_COPY_RETRY_CEILING
// so a broken Drive is never hammered. Past that, /admin/papic-storage listed
// the stranded copies with nothing to press: after the couple reconnected
// their Drive, the only way to move them was to wait for a capture that never
// comes. This is that press, one event at a time, by a person.

import type { StrandedDriveCopy } from './papic-drive-copy-retry';

/** Copies one press re-drives. Full-res originals: keep one request short. */
export const ADMIN_DRIVE_RETRY_BATCH = 10;

/** The admin_audit_log action value. Never inline the string. */
export const ADMIN_DRIVE_RETRY_ACTION = 'drive_copy_retried_by_admin';

/** Admin area and level the press needs (lib/admin/areas.ts). */
export const ADMIN_DRIVE_RETRY_AREA = 'help' as const;
export const ADMIN_DRIVE_RETRY_LEVEL = 'basic' as const;

export type StrandedEvent = { eventId: string; count: number; lastErrorText: string | null };

/** One row per event, most stranded first, so the press is per event, not per file. */
export function strandedByEvent(rows: readonly StrandedDriveCopy[]): StrandedEvent[] {
  const byEvent = new Map<string, StrandedEvent>();
  for (const r of rows) {
    const e = byEvent.get(r.eventId);
    if (e) e.count += 1;
    else byEvent.set(r.eventId, { eventId: r.eventId, count: 1, lastErrorText: r.lastErrorText });
  }
  return [...byEvent.values()].sort((a, b) => b.count - a.count);
}

export type DriveRetryKind = 'landed' | 'partial' | 'still_failing' | 'no_drive' | 'nothing';

/**
 * What one press did, from the batch's own counts.
 * 🔑 uploaded 0 · failed 0 · remaining > 0 is the batch's "no Drive token"
 * return (lib/drive-copy.ts leaves the rows without burning an attempt), so it
 * is said as "not connected", never as "nothing to do".
 */
export function driveRetryKind(r: { uploaded: number; failed: number; remaining: number }): DriveRetryKind {
  if (r.uploaded > 0) return r.remaining > 0 || r.failed > 0 ? 'partial' : 'landed';
  if (r.failed > 0) return 'still_failing';
  if (r.remaining > 0) return 'no_drive';
  return 'nothing';
}

export type DriveRetryRun =
  | { ok: true; kind: DriveRetryKind; uploaded: number; failed: number; remaining: number }
  | { ok: false; error: string };

/** The one sentence shown after a press. */
export function driveRetrySentence(run: DriveRetryRun): string {
  if (!run.ok) return `Could not retry: ${run.error}`;
  const n = (v: number, one: string, many: string) => `${v.toLocaleString('en-US')} ${v === 1 ? one : many}`;
  switch (run.kind) {
    case 'landed':
      return `${n(run.uploaded, 'copy', 'copies')} reached the couple’s Drive. Nothing left for this event.`;
    case 'partial':
      return `${n(run.uploaded, 'copy', 'copies')} reached the Drive, ${run.failed.toLocaleString('en-US')} failed again, ${run.remaining.toLocaleString('en-US')} still waiting. Press again for the rest.`;
    case 'still_failing':
      return `All ${n(run.failed, 'copy', 'copies')} failed again. Check the last error before pressing again.`;
    case 'no_drive':
      return 'The couple’s Google Drive is not connected. Ask them to reconnect it, then press again.';
    case 'nothing':
      return 'Nothing was waiting for this event.';
  }
}
