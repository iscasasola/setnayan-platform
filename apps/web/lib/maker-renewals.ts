/**
 * lib/maker-renewals.ts — 🔁 the rules of a maker's card renewal, pure (the runner is lib/maker-renewals.server.ts).
 *
 * Owner 2026-12-01, final: "A declined renewal gets 3 days' grace with retries on the next two days, then pauses."
 * DECISION_LOG f22db349 "STANDARD SUBSCRIPTION PRACTICE"; scope specs MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md
 * rev 3 §4; drawing frames 9, 10.
 *
 *   day 8 00:05 Manila — the term ended at 00:00: attempt 1.
 *   declined           — `grace_until` = the term's end + 3 days; the maker stays open.
 *   day 9, day 10       — attempts 2 and 3, one each Manila day, one email each.
 *   day 11 00:00       — grace runs out: paused. The job tries no more; the supplier can Try again at any point.
 */
import { dayMonth } from '@/lib/format-date';

/** 3 days' grace (owner). SQL twin: the `INTERVAL '3 days'` in `orders_stamp_maker_term` (migration 20271374582595). */
export const MAKER_GRACE_DAYS = 3;

/** The job's attempts: the day the term ends and the next two days. */
export const MAKER_RENEWAL_JOB_ATTEMPTS = 3;

const DAY_MS = 86_400_000;
const MANILA_MS = 8 * 3_600_000;

/** The Manila calendar day (YYYY-MM-DD) of an instant. */
export function manilaDay(ms: number): string {
  return new Date(ms + MANILA_MS).toISOString().slice(0, 10);
}

/** When grace ends for a term that ended at `termEnd`. */
export function graceUntilFor(termEndIso: string): string {
  return new Date(Date.parse(termEndIso) + MAKER_GRACE_DAYS * DAY_MS).toISOString();
}

/** A renewal attempt as recorded (`vendor_maker_charges`). */
export type RenewalAttempt = { attemptNo: number; startedBy: 'job' | 'supplier'; status: string; attemptedAt: string };

/** One reference per attempt (Maya: ≤ 36): the renewal order's own reference plus the attempt. */
export function attemptReference(orderReference: string, attemptNo: number): string {
  return `${orderReference}-R${attemptNo}`.slice(0, 36);
}

/** The order reference inside an attempt reference (a first payment's reference passes through unchanged). */
export function orderReferenceOfRrn(rrn: string): string {
  return rrn.replace(/-R\d+$/, '');
}

/**
 * May the JOB make an attempt now? Once the term has ended; at most one job attempt per Manila day; at most three
 * (the end day and the next two); never while an earlier attempt's answer is still unknown (Maya has no idempotency —
 * the runner asks about it first), and never once grace has run out.
 */
export function jobMayAttempt(args: { termEndMs: number; nowMs: number; attempts: readonly RenewalAttempt[] }): boolean {
  const { termEndMs, nowMs, attempts } = args;
  if (nowMs < termEndMs) return false;
  if (nowMs >= termEndMs + MAKER_GRACE_DAYS * DAY_MS) return false;
  if (attempts.some((a) => a.status === 'sending' || a.status === 'unverifiable' || a.status === 'paid')) return false;
  const byJob = attempts.filter((a) => a.startedBy === 'job');
  if (byJob.length >= MAKER_RENEWAL_JOB_ATTEMPTS) return false;
  const today = manilaDay(nowMs);
  return !byJob.some((a) => manilaDay(Date.parse(a.attemptedAt)) === today);
}

/** "11 and 12 Jan" — the days the job still tries, after the declines so far (frame 9). Empty = no more tries. */
export function nextTryWords(termEndMs: number, attempts: readonly RenewalAttempt[]): string {
  const used = attempts.filter((a) => a.startedBy === 'job').length;
  const left: string[] = [];
  for (let i = used; i < MAKER_RENEWAL_JOB_ATTEMPTS; i += 1) left.push(dayMonth(manilaDay(termEndMs + i * DAY_MS)) ?? '');
  if (left.length === 0) return '';
  if (left.length === 1) return left[0]!;
  // "11 and 12 Jan" when the month is the same, else "31 Jan and 1 Feb".
  const [a, b] = left.slice(-2) as [string, string];
  const ma = a.split(' ')[1];
  const mb = b.split(' ')[1];
  return ma === mb ? `${a.split(' ')[0]} and ${b}` : `${a} and ${b}`;
}

/** "10, 11 and 12 Jan" — the days the card was tried (frame 10). */
export function triedDaysWords(attempts: readonly RenewalAttempt[]): string {
  const days = [...new Set(attempts.filter((a) => a.status !== 'paid').map((a) => manilaDay(Date.parse(a.attemptedAt))))].sort();
  const words = days.map((d) => dayMonth(d) ?? d);
  if (words.length <= 1) return words[0] ?? '';
  const months = new Set(words.map((w) => w.split(' ')[1]));
  const head = words.slice(0, -1);
  const last = words[words.length - 1]!;
  return months.size === 1 ? `${head.map((w) => w.split(' ')[0]).join(', ')} and ${last}` : `${head.join(', ')} and ${last}`;
}

/** What one charge's answer means for the renewal. */
export type ChargeOutcome = 'paid' | 'declined' | 'needs_customer' | 'unverifiable';
