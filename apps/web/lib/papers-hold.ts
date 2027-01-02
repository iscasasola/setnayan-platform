/**
 * papers-hold.ts — 🕰 PAPERS SENT IN TIME WAIT FOR OUR ANSWER. The pure half.
 *
 * Owner (2 Jan 2027): a shop whose renewal papers were ALL sent by its renewal day stays verified until the team
 * answers. Sent back, refused, withdrawn or late: the ordinary rule.
 *
 * One date decides the badge everywhere (`next_renewal_due_at`, read by `hasVerifiedBadge`), so a hold MOVES that date
 * two weeks ahead and keeps the true one beside it (`renewal_held_due_at`, not null = held). The daily pass moves it
 * again while the papers wait; the two weeks are only a margin for a pass that did not run. Going back writes the kept
 * day, exactly as it was. Nothing prints the moved date: a held shop reads `CHECKING_PAPERS`.
 *
 * PURE: no database, no clock.
 */
import { badgeDeadlineMs, deadlineAtApproval } from '@/lib/verified-badge';

export const HOLD_DAYS = 14;
const DAY_MS = 86_400_000;

/** What a held shop's pages say where the renewal day would stand. */
export const CHECKING_PAPERS = 'We’re checking your papers';

/** The applications that wait on Setnayan. */
const WAITING: ReadonlySet<string> = new Set(['pending_review', 'in_review']);

export type HoldRow = {
  verification_state: string | null;
  next_renewal_due_at: string | null;
  renewal_held_due_at: string | null;
  papers_lapsed_at: string | null;
};
/** The shop's LATEST application. Submit takes a renewal only with every paper in it, so a waiting one is complete. */
export type HoldApplication = { status: string | null; submitted_at: string | null } | null;

export type HoldPlan = { kind: 'hold'; dueAt: string; trueDueAt: string } | { kind: 'release'; dueAt: string } | { kind: 'none' };

export function planPapersHold(row: HoldRow, app: HoldApplication, now: Date): HoldPlan {
  const held = row.renewal_held_due_at;
  const trueDue = held ?? row.next_renewal_due_at;
  const trueMs = badgeDeadlineMs(trueDue);
  if (row.verification_state !== 'verified' || row.papers_lapsed_at || trueDue === null || trueMs === null) return { kind: 'none' };
  const sentMs = app?.submitted_at ? Date.parse(app.submitted_at) : NaN;
  const waits = Boolean(app?.status && WAITING.has(app.status)) && Number.isFinite(sentMs) && sentMs <= trueMs;
  if (!waits) return held ? { kind: 'release', dueAt: held } : { kind: 'none' };
  const until = now.getTime() + HOLD_DAYS * DAY_MS;
  // Its day is further away than the margin (or was moved today already): nothing to move.
  if (until <= (badgeDeadlineMs(row.next_renewal_due_at) ?? 0)) return { kind: 'none' };
  return { kind: 'hold', dueAt: new Date(until).toISOString(), trueDueAt: trueDue };
}

/**
 * The next renewal day an approval writes. A held shop's year is counted from its TRUE day, so a long wait never earns
 * a longer year; once the day that gives has passed too, from the approval, as for everyone.
 */
export function deadlineAfterHold(now: Date, heldDueAt: string | null, permitEndsOn?: string | null): string {
  const heldMs = badgeDeadlineMs(heldDueAt);
  if (heldMs !== null && heldMs < now.getTime()) {
    const fromTrueDay = deadlineAtApproval(new Date(heldMs), permitEndsOn);
    if (Date.parse(fromTrueDay) > now.getTime()) return fromTrueDay;
  }
  return deadlineAtApproval(now, permitEndsOn);
}
