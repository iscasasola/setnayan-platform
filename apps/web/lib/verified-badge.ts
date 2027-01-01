/**
 * verified-badge.ts — THE BADGE HAS A DEADLINE; THE SHOP DOES NOT.
 *
 * ── THE OWNER'S RULINGS (2026-09-11, DECISION_LOG "SEVEN SUPPLIER-SIDE
 *    QUESTIONS", Q4 + Q5) ────────────────────────────────────────────────────
 * • Q4 — the two shops verified BEFORE the papers check existed keep the
 *   Verified badge for six months while their papers come in; after six months
 *   without them the badge comes off — the same deadline as a vouch.
 * • Q5 — when a shop's Mayor's Permit runs out: a reminder 60 days ahead; on
 *   the day, the Verified badge comes off, and the shop STAYS FINDABLE AND
 *   BOOKABLE.
 *
 * ⚠ Q5's "STAYS BOOKABLE" IS SUPERSEDED (owner 2026-11-14, DECISION_LOG "THE
 *   RENEWAL DAY IS 30 MARCH" · "AFTER 30 MARCH, AN UNRENEWED SHOP KEEPS ITS
 *   EXISTING BOOKINGS", corrected by DECISION_LOG 481b9b6b): a shop whose
 *   renewal day passed unrenewed DROPS OUT OF SEARCH AND DISCOVER — no new
 *   couples find it — and keeps its bookings, its hand-imported clients and the
 *   events that already inquired. That is not decided here: the daily pass stamps
 *   `papers_lapsed_at` (lib/papers-lapse.server.ts, migration 20271348041863),
 *   which drops the shop from every list (`papers_current`). No booking door and
 *   not the booking trigger reads it (the inquired-before-lapse path is
 *   unconfirmed, so it stays as today). `verification_state` is still never
 *   touched at a deadline, for the reason below. Reminders: 60, 30 and 7 days.
 *
 * ── WHY THE BADGE IS A SEPARATE QUESTION FROM "IS THE SHOP LIVE" ───────────
 * In this codebase `verification_state = 'verified'` is three things at once:
 * the public read policy (`vendor_profiles_public_read`), the booking trigger
 * (`enforce_booking_requires_verified_vendor`) and the badge. Flipping that
 * column at a deadline would therefore HIDE the shop and make it UNBOOKABLE —
 * the exact outcome Q5 rules out. So the state column is never touched at a
 * deadline. The badge alone reads a second fact: `next_renewal_due_at`, which
 * approval already writes, now meaning "the day this badge needs fresh papers".
 *
 * 🔑 EXPIRY ON READ, NOT ON A SCHEDULE. The badge comes off because the date
 * passed, not because a job ran — so it is never late, and a quiet week in
 * production cannot leave a lapsed badge standing. The daily pass
 * (`verified-badge-sweep.ts`) only SPEAKS: the 60-day reminder and the
 * "your badge came off" note. It writes nothing that decides the badge.
 *
 * ⚠ "SAME BADGE" (owner, 2026-09-07) STILL HOLDS: nothing here returns a
 * couple-facing label that tells a vouched shop from a papered one. A couple
 * sees the badge, or does not.
 *
 * PURE — no DB, no network, no `server-only`.
 */

import { formatLongDate } from '@/lib/format-date';
import { nextYearsPapersDue, papersDueIn, permitEndedOn } from '@/lib/papers-due';

/** The owner's figure (Q5): the reminder goes out this many days ahead. */
export const BADGE_REMINDER_DAYS = 60;

/**
 * The reminder stages, widest first (owner 2026-11-14, "THE BUSINESS PERMIT
 * LEADS": reminders at 30 and 7 days, next to the 60-day one). Each stage is
 * said ONCE per deadline; a shop that enters late gets only the nearest stage.
 */
export const BADGE_REMINDER_STAGES: readonly number[] = [BADGE_REMINDER_DAYS, 30, 7];

/**
 * May a shop whose papers were APPROVED start a renewal now? Yes once its
 * badge deadline is inside the widest reminder window, or past it (owner
 * 2026-11-14: "renewal is an upload of the new permit in the same upload
 * place"). Before that there is nothing to renew. No deadline → no.
 */
export function renewalUploadOpen(nextRenewalDueAt: string | null | undefined, now: Date = new Date()): boolean {
  const ms = badgeDeadlineMs(nextRenewalDueAt);
  if (ms === null) return false;
  return manilaDaysUntil(ms, now) <= BADGE_REMINDER_DAYS;
}

/** The Manila day a shop can start sending its new papers (`YYYY-MM-DD`), or null: no renewal day. */
export function renewalOpensOn(nextRenewalDueAt: string | null | undefined): string | null {
  const ms = badgeDeadlineMs(nextRenewalDueAt);
  return ms === null ? null : new Date(Date.parse(manilaDateKey(new Date(ms))) - BADGE_REMINDER_DAYS * DAY_MS).toISOString().slice(0, 10);
}

/** May this shop send new papers over approved ones? The one rule the page, the upload and the counts all ask. */
export function renewalOpenOn(shop: { verified: boolean; dueAt: string | null | undefined }, now: Date = new Date()): boolean {
  return !shop.verified || renewalUploadOpen(shop.dueAt, now);
}

/**
 * Days from today to a deadline in Manila CALENDAR days: 29 January → 60 before 30 March, whatever the hour. The
 * reminder that says "Renew my papers" and the upload place it opens count the same days, so neither is a day ahead.
 */
export function manilaDaysUntil(deadlineMs: number, now: Date): number {
  return Math.round((Date.parse(manilaDateKey(new Date(deadlineMs))) - Date.parse(manilaDateKey(now))) / DAY_MS);
}

/** The stage a shop with `daysLeft` is in: the smallest stage it has reached. */
export function reminderStage(daysLeft: number): number {
  let stage = BADGE_REMINDER_STAGES[0]!;
  for (const s of BADGE_REMINDER_STAGES) if (daysLeft <= s) stage = s;
  return stage;
}

/**
 * A permit date further out than this is a typo, not a permit. A Philippine
 * Mayor's (business) Permit runs for the calendar year and is renewed each
 * January, so no genuine one is valid for much more than twelve months from
 * the day it is checked.
 */
export const PERMIT_MAX_DAYS_AHEAD = 400;

const DAY_MS = 86_400_000;

/**
 * The deadline for the shops verified before the papers check existed: the END of 30 March 2027 in Manila — the one
 * renewal day (owner 12 Nov 2026: *"Yes, their due is on March 30, 2027"*, `lib/papers-due.ts`). It was 12 March 2027
 * (182 days from the 2026-09-11 ruling) until migration `…_early_shops_renew_on_march_30` moved it.
 */
export const EARLY_SHOPS_PAPERS_DUE_ISO = papersDueIn(2027);

export type BadgeFacts = {
  /** `vendor_profiles.verification_state`. Only `'verified'` can carry a badge. */
  verification_state: string | null | undefined;
  /**
   * `vendor_profiles.next_renewal_due_at` — the day the badge needs fresh
   * papers. `undefined`/null = no deadline recorded.
   */
  next_renewal_due_at?: string | null;
};

/** Epoch ms of a deadline, or null when absent OR unparseable. */
export function badgeDeadlineMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  // An unreadable date must NOT read as "lapsed" — that would take the badge
  // off a real shop over a bad string. Absence of a usable date is absence of
  // a deadline (the same rule `bypassState` applies to a vouch).
  return Number.isFinite(ms) ? ms : null;
}

/**
 * THE ONE PREDICATE for "does this shop wear the Verified badge right now?"
 *
 * Verified, and its badge deadline (if it has one) has not passed. It says
 * NOTHING about whether the shop is listed or bookable — bookable stays on
 * `verification_state`; listed also reads the papers stamp (`papers_current`,
 * in `FINDABLE_SHOP_GATE`).
 */
export function hasVerifiedBadge(facts: BadgeFacts, now: Date = new Date()): boolean {
  if (facts.verification_state !== 'verified') return false;
  const deadline = badgeDeadlineMs(facts.next_renewal_due_at);
  if (deadline === null) return true;
  return deadline > now.getTime();
}

export type BadgeDeadline =
  /** Not verified, or verified with no deadline on record. */
  | { kind: 'none' }
  /** Deadline more than 60 days away. */
  | { kind: 'ahead'; daysLeft: number }
  /** Inside the 60-day reminder window, badge still on. */
  | { kind: 'reminder'; daysLeft: number }
  /** Deadline passed — the badge is off (the shop is still listed). */
  | { kind: 'lapsed'; daysOver: number };

export function badgeDeadline(facts: BadgeFacts, now: Date = new Date()): BadgeDeadline {
  if (facts.verification_state !== 'verified') return { kind: 'none' };
  const deadline = badgeDeadlineMs(facts.next_renewal_due_at);
  if (deadline === null) return { kind: 'none' };
  const ms = deadline - now.getTime();
  if (ms <= 0) return { kind: 'lapsed', daysOver: Math.floor(-ms / DAY_MS) };
  const daysLeft = Math.ceil(ms / DAY_MS);
  return daysLeft <= BADGE_REMINDER_DAYS
    ? { kind: 'reminder', daysLeft }
    : { kind: 'ahead', daysLeft };
}

// ---------------------------------------------------------------------------
// The Mayor's Permit date — read off the permit by the reviewer at approval.
// ---------------------------------------------------------------------------

/** Today's date in Manila as `YYYY-MM-DD`. */
export function manilaDateKey(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/**
 * The prefill for the reviewer's "valid until" field: 31 December of the
 * current Manila year, because a Mayor's Permit runs for the calendar year.
 * A PREFILL, not an answer — the field sits under a label telling the reviewer
 * to read the date printed on the permit.
 */
export function defaultPermitValidUntil(now: Date = new Date()): string {
  return `${manilaDateKey(now).slice(0, 4)}-12-31`;
}

export const PERMIT_RUN_OUT = 'That Mayor’s Permit has already run out — ask for the current one.';

export type PermitDateResult =
  | { ok: true; deadlineIso: string }
  | { ok: false; error: string };

/**
 * The reviewer's `YYYY-MM-DD` as the badge deadline: the END of that day in
 * Manila (23:59:59 +08:00). A permit valid "until December 31" is valid all of
 * December 31. Last year's permit still counts when the shop sent it by 31 January (`permitEndedOn`, `lib/papers-due.ts`):
 * `sentOn` is that day, in Manila; unset, the permit is judged as if it were sent now.
 */
export function permitDeadlineFrom(raw: string, now: Date = new Date(), sentOn: string | null = null): PermitDateResult {
  const key = raw.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return { ok: false, error: 'Write the permit date as YYYY-MM-DD.' };
  const [, y, mo, d] = m;
  const iso = new Date(`${y}-${mo}-${d}T23:59:59+08:00`);
  if (!Number.isFinite(iso.getTime()) || manilaDateKey(iso) !== key) {
    return { ok: false, error: 'That permit date is not a real day.' };
  }
  const ms = iso.getTime() - now.getTime();
  const today = manilaDateKey(now);
  if (permitEndedOn(key, { sentOn: sentOn ?? today, today })) {
    return { ok: false, error: PERMIT_RUN_OUT };
  }
  if (ms > PERMIT_MAX_DAYS_AHEAD * DAY_MS) {
    return {
      ok: false,
      error: 'That permit date is more than a year away — check the date printed on the permit.',
    };
  }
  return { ok: true, deadlineIso: iso.toISOString() };
}

/**
 * The deadline an approval writes: 30 MARCH OF THE NEXT YEAR (owner 12 Nov 2026 — *"Renewal deadline. March 30 …
 * The renewal is for the shops who already submitted their documents last year"*, `lib/papers-due.ts`). Papers approved
 * in 2026 renew by 30 March 2027. Until that day it was the Mayor's Permit's printed date, else one year from approval;
 * the reviewer's permit date is still recorded with the approval. It moves the day in one case only: a shop approved on
 * LAST YEAR'S permit (`permitEndsOn`) owes this year's by 30 March of this year.
 */
export function deadlineAtApproval(approvedAt: Date, permitEndsOn?: string | null): string {
  return nextYearsPapersDue(approvedAt, permitEndsOn);
}

// ---------------------------------------------------------------------------
// The daily pass — what to SAY, decided purely.
// ---------------------------------------------------------------------------

/**
 * WHY the deadline exists, which decides the words — never whether it applies.
 *   • `papers`  — the shop is on Setnayan's word (a vouch, or one of the two
 *                 shops verified before the papers check): papers are owed.
 *   • `permit`  — papers were approved; the deadline is the Mayor's Permit's.
 *   • `renewal` — verified with no papers and no vouch on record: the yearly
 *                 renewal the approval wrote.
 */
export type DeadlineReason = 'papers' | 'permit' | 'renewal';

export type SweepCandidate = {
  vendorProfileId: string;
  verificationState: string | null;
  deadline: string | null;
};

export type SweepAction =
  | { kind: 'remind'; vendorProfileId: string; deadlineIso: string; daysLeft: number; stage: number }
  | { kind: 'lapse'; vendorProfileId: string; deadlineIso: string };

/** The dedupe key: one reminder and one lapse note per shop PER DEADLINE. */
export function sweepKey(
  kind: SweepAction['kind'],
  vendorProfileId: string,
  deadlineIso: string,
  /** Reminders only. The 60-day stage keeps the key it always had, so reminders already sent stay counted. */
  stage: number = BADGE_REMINDER_DAYS,
): string {
  if (kind === 'remind' && stage !== BADGE_REMINDER_DAYS) return `remind${stage}:${vendorProfileId}:${deadlineIso}`;
  return `${kind}:${vendorProfileId}:${deadlineIso}`;
}

/**
 * Decide, for each shop near or past its deadline, whether to remind, note
 * the lapse, or stay quiet.
 *
 * ⚠ A LAPSE NEVER SENDS A REMINDER. Passes ride request traffic, so a shop can
 * cross into the window and past the deadline between two of them. "60 days
 * left" delivered after the badge is already off is worse than silence — the
 * same order the lock-request fuse keeps. It gets the lapse note alone.
 *
 * Keyed by the deadline itself, so a renewal (a NEW deadline) earns a fresh
 * reminder and a fresh note, and a re-run on the same deadline is a no-op.
 */
export function planBadgeDeadlineSweep(
  candidates: readonly SweepCandidate[],
  alreadyDone: ReadonlySet<string>,
  now: Date = new Date(),
): SweepAction[] {
  const out: SweepAction[] = [];
  for (const c of candidates) {
    const state = badgeDeadline(
      { verification_state: c.verificationState, next_renewal_due_at: c.deadline },
      now,
    );
    const ms = badgeDeadlineMs(c.deadline);
    if (ms === null) continue;
    const deadlineIso = new Date(ms).toISOString();
    if (state.kind === 'lapsed') {
      if (!alreadyDone.has(sweepKey('lapse', c.vendorProfileId, deadlineIso))) {
        out.push({ kind: 'lapse', vendorProfileId: c.vendorProfileId, deadlineIso });
      }
    } else if (state.kind === 'reminder') {
      const stage = reminderStage(state.daysLeft);
      if (!alreadyDone.has(sweepKey('remind', c.vendorProfileId, deadlineIso, stage))) {
        out.push({
          kind: 'remind',
          vendorProfileId: c.vendorProfileId,
          deadlineIso,
          daysLeft: state.daysLeft,
          stage,
        });
      }
    }
  }
  return out;
}

/** "March 12, 2027" — the deadline's day in Manila. */
export function deadlineLabel(deadlineIso: string): string {
  return formatLongDate(manilaDateKey(new Date(deadlineIso)));
}

const STAYS_LISTED =
  'Your shop stays listed and couples can still book you either way — only the badge is affected.';

/** The 60-day reminder, to the supplier. Email + in-app, through the usual path. */
export function badgeReminderCopy(args: {
  reason: DeadlineReason;
  deadlineIso: string;
  daysLeft: number;
}): { title: string; body: string } {
  const date = deadlineLabel(args.deadlineIso);
  const days = `${args.daysLeft} ${args.daysLeft === 1 ? 'day' : 'days'}`;
  switch (args.reason) {
    case 'papers':
      return {
        title: `Your papers are due by ${date}`,
        body:
          `You have ${days} to send your DTI or SEC registration, BIR 2303, Mayor's Permit and the owner's ID ` +
          `to keep your Verified badge. ${STAYS_LISTED}`,
      };
    case 'permit':
      return {
        title: `Your Mayor's Permit runs out on ${date}`,
        body:
          `The Mayor's Permit we have on file expires in ${days}. Send the renewed one before ` +
          `then to keep your Verified badge. ${STAYS_LISTED}`,
      };
    case 'renewal':
      return {
        title: `Your Verified badge is up for renewal on ${date}`,
        body:
          `In ${days} your Verified badge needs your current papers — including this year's ` +
          `Mayor's Permit. ${STAYS_LISTED}`,
      };
  }
}

/** The note on the day the badge comes off. */
export function badgeLapsedCopy(args: {
  reason: DeadlineReason;
  deadlineIso: string;
}): { title: string; body: string } {
  const date = deadlineLabel(args.deadlineIso);
  const why =
    args.reason === 'papers'
      ? `your papers did not arrive by ${date}`
      : args.reason === 'permit'
        ? `the Mayor's Permit we have on file ran out on ${date}`
        : `your verification was due for renewal on ${date}`;
  return {
    title: 'Your Verified badge is off for now',
    body:
      `The Verified badge came off your shop because ${why}. Your shop is still listed and ` +
      `couples can still book you. Send your papers and the badge comes back once they are checked.`,
  };
}
