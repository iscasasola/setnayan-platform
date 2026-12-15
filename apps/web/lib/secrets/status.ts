// Secrets & Rotation board — age + alarm maths.
//
// PURE. No env reads, no DB, no `server-only` — every input is passed in, so the
// whole alarm surface is unit-testable (lib/secrets/status.test.ts) and the same
// function renders on the server page and in the tests.

import type { SecretDef } from './rotation-registry';

/** 'failed': the last recorded run says it failed (a note starting `failed`, written by the Apple renewal job). */
export type SecretStatus = 'ok' | 'due-soon' | 'overdue' | 'manual' | 'unknown' | 'failed';

/** How many days before the policy deadline we start warning. */
export const DUE_SOON_WINDOW_DAYS = 14;

const MS_PER_DAY = 86_400_000;

/** Whole-ish days between `then` and `now` (fractional — callers round for display). */
export function ageDays(lastRotatedAt: Date, now: Date = new Date()): number {
  return (now.getTime() - lastRotatedAt.getTime()) / MS_PER_DAY;
}

/**
 * The board's alarm state for one secret.
 *
 *   • policyDays null      → 'manual'  (rotate only on compromise — never alarms)
 *   • lastRotatedAt null   → 'unknown' (styled like overdue, labelled "never recorded")
 *   • age > policyDays     → 'overdue'
 *   • age > policyDays-14  → 'due-soon'
 *   • otherwise            → 'ok'
 *
 * Order matters: 'manual' wins over 'unknown', because a manual-rotation secret
 * with no recorded rotation is not a problem — it is the expected steady state.
 */
export function computeStatus(
  def: Pick<SecretDef, 'policyDays'> & Partial<Pick<SecretDef, 'oneTimeFrom'>>,
  lastRotatedAt: Date | null,
  now: Date = new Date(),
  note: string | null = null,
): SecretStatus {
  // A run that recorded its own failure is red whatever the age says: the clock was deliberately not reset, but the
  // secret already in place is still counting down towards its end.
  if (noteSaysFailed(note)) return 'failed';
  // A one-time job: done once it is marked; amber from 14 days before its first day until then.
  if (def.oneTimeFrom) {
    if (lastRotatedAt) return 'ok';
    const from = Date.parse(`${def.oneTimeFrom}T00:00:00Z`);
    return from - now.getTime() <= DUE_SOON_WINDOW_DAYS * MS_PER_DAY ? 'due-soon' : 'ok';
  }
  if (def.policyDays === null) return 'manual';
  if (!lastRotatedAt) return 'unknown';
  const age = ageDays(lastRotatedAt, now);
  if (age > def.policyDays) return 'overdue';
  if (age > def.policyDays - DUE_SOON_WINDOW_DAYS) return 'due-soon';
  return 'ok';
}

/** The recorded note says the last run failed (`failed · <date> · <run url>`, scripts/apple-secret-renew.mjs). */
export function noteSaysFailed(note: string | null | undefined): boolean {
  return typeof note === 'string' && /^failed\b/i.test(note.trim());
}

/** Statuses that light the red banner at the top of the board. */
export function isAlarming(status: SecretStatus): boolean {
  return status === 'overdue' || status === 'unknown' || status === 'failed';
}

/**
 * When it is next due: last done + policyDays, or a one-time job's first day. null = no date (manual, or never
 * recorded — the status already says which).
 */
export function dueDate(
  def: Pick<SecretDef, 'policyDays'> & Partial<Pick<SecretDef, 'oneTimeFrom'>>,
  lastRotatedAt: Date | null,
): Date | null {
  if (def.oneTimeFrom) return lastRotatedAt ? null : new Date(`${def.oneTimeFrom}T00:00:00Z`);
  if (def.policyDays === null || !lastRotatedAt) return null;
  return new Date(lastRotatedAt.getTime() + def.policyDays * MS_PER_DAY);
}

/** "Due 12 May 2027" · "From 18 Dec 2026" · "Done" · "No date recorded" — a Maintenance row's one line. */
export function dueLabel(
  def: Pick<SecretDef, 'policyDays'> & Partial<Pick<SecretDef, 'oneTimeFrom'>>,
  lastRotatedAt: Date | null,
): string {
  const day = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' });
  if (def.oneTimeFrom) return lastRotatedAt ? `Done ${day(lastRotatedAt)}` : `From ${day(new Date(`${def.oneTimeFrom}T00:00:00Z`))}`;
  const due = dueDate(def, lastRotatedAt);
  if (due) return `Due ${day(due)}`;
  return def.policyDays === null ? 'When needed' : 'No date recorded';
}

/** One computed Maintenance row — what the page draws and what the admin-home line counts. */
export type MaintenanceRow<D extends SecretDef = SecretDef> = {
  def: D;
  lastRotatedAt: Date | null;
  note: string | null;
  status: SecretStatus;
  ageLabel: string;
};

/**
 * THE ONE STATUS COMPUTATION (the Maintenance page and the admin-home line both read it): each registry row's newest
 * "last done" (the recorded row, or a newer Vercel `updatedAt`), its recorded note, and its status.
 */
export function buildMaintenanceRows<D extends SecretDef>(
  defs: readonly D[],
  rotationRows: readonly { secret_id: string; last_rotated_at: string | null; note: string | null }[],
  envUpdatedAtByKey: Readonly<Record<string, number | null>>,
  now: Date = new Date(),
): MaintenanceRow<D>[] {
  const byId = new Map<string, { at: Date | null; note: string | null }>();
  for (const row of rotationRows) {
    const at = row.last_rotated_at ? new Date(row.last_rotated_at) : null;
    byId.set(row.secret_id, { at: at && !Number.isNaN(at.getTime()) ? at : null, note: row.note ?? null });
  }
  return defs.map((def) => {
    const rec = byId.get(def.id);
    const lastRotatedAt = resolveLastRotated(def, rec?.at ?? null, envUpdatedAtByKey);
    const note = rec?.note ?? null;
    return {
      def,
      lastRotatedAt,
      note,
      status: computeStatus(def, lastRotatedAt, now, note),
      ageLabel: formatAge(lastRotatedAt, now),
    };
  });
}

/** The admin-home line (one line, or nothing): red first, then amber. Pure, so a test reads it. */
export type MaintenanceAlert = { tone: 'problem' | 'warning'; title: string } | null;
export function maintenanceAlert(
  statuses: readonly SecretStatus[],
  readFailed: boolean,
): MaintenanceAlert {
  if (readFailed) return { tone: 'warning', title: 'Couldn’t read the Maintenance list — open it to check' };
  const red = statuses.filter(isAlarming).length;
  if (red > 0) return { tone: 'problem', title: `${red} maintenance item${red === 1 ? ' needs' : 's need'} you` };
  const amber = statuses.filter((s) => s === 'due-soon').length;
  if (amber > 0) return { tone: 'warning', title: `${amber} maintenance item${amber === 1 ? ' is' : 's are'} due soon` };
  return null;
}

/**
 * Effective "last rotated" for a secret: the NEWEST of
 *   (a) the platform_secret_rotations row we stamped, and
 *   (b) the newest Vercel `updatedAt` across the secret's env vars.
 *
 * (b) matters because a secret changed directly in the Vercel dashboard — the
 * pre-board workflow — would otherwise read as "never rotated" forever. Env
 * metadata carries no values, only timestamps.
 */
export function resolveLastRotated(
  def: Pick<SecretDef, 'envVars'>,
  rotationRowAt: Date | null,
  envUpdatedAtByKey: Readonly<Record<string, number | null>>,
): Date | null {
  let newest: number | null = rotationRowAt ? rotationRowAt.getTime() : null;
  for (const envVar of def.envVars) {
    const ts = envUpdatedAtByKey[envVar];
    if (typeof ts === 'number' && Number.isFinite(ts)) {
      if (newest === null || ts > newest) newest = ts;
    }
  }
  return newest === null ? null : new Date(newest);
}

/** "rotated 12d ago" / "never recorded" — the age cell on each row. */
export function formatAge(lastRotatedAt: Date | null, now: Date = new Date()): string {
  if (!lastRotatedAt) return 'never recorded';
  const days = Math.floor(ageDays(lastRotatedAt, now));
  if (days <= 0) return 'rotated today';
  if (days === 1) return 'rotated 1 day ago';
  if (days < 60) return `rotated ${days} days ago`;
  const months = Math.floor(days / 30);
  return `rotated ~${months} months ago`;
}

/** Short chip copy per status. */
export const STATUS_LABEL: Record<SecretStatus, string> = {
  ok: 'OK',
  'due-soon': 'Due soon',
  overdue: 'Overdue',
  manual: 'Manual only',
  unknown: 'Never recorded',
  failed: 'Last run failed',
};
