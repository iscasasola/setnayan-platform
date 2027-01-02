/**
 * paper-intake-shared.ts — what the supplier's screen and the server intake share, kept free of `node:crypto` so a
 * client component can import it: the tries number, and THE ONE ANSWER TO "WHERE DOES THIS PAPER STAND?".
 */
import type { IntakeOutcome, IntakeReport, IntakeSlot } from '@/lib/paper-intake';
import { formatCount } from '@/lib/format-number';
import { manilaDayOf } from '@/lib/papers-due';
import { isRecognisedRead } from '@/lib/paper-recognised';
import type { ModelPaperRead } from '@/lib/verification-paper-read';

import { MAX_TRIES } from '@/lib/paper-limits';
export { MAX_TRIES, PAPER_PAGES_PER_DAY, MAX_FILES_PER_INTAKE } from '@/lib/paper-limits';

/**
 * 📥 KEPT, NOT READ YET. A file sent while our reader was away stays in the shop's own private folder, named here beside
 * the papers in `doc_uploads` — never one of them: it is not counted, not sent and not shown to anybody else. It goes
 * once it is read, removed or sent again, and with the draft (Submit, a deleted branch request, erasure).
 */
export const WAITING_KEY = 'waiting_to_read';

export type WaitingPaper = { r2_key: string; kept_at: string; sha256?: string; reading_at?: string };

export function waitingPapers(raw: unknown): WaitingPaper[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((w): w is WaitingPaper => Boolean(w) && typeof w === 'object' && typeof (w as WaitingPaper).r2_key === 'string' && (w as WaitingPaper).r2_key.length > 0);
}

/**
 * 🧾 ONE PAPER, ONE STATE (walk W1-B12, 16 Nov 2026). The upload place drew a paper twice from two sources: the list
 * of what the last upload did (`IntakeReport`s) and the paper's row (`doc_uploads[slot]`) — so one paper could read
 * "We couldn't open that file" in the list and "Not clear enough · Try 2 of 3" or "Waiting for a photo" on its row.
 * Every word about a paper is now derived HERE, once, from the stored slot plus the last upload's report ON THAT
 * paper; the row and the count both draw this. A report that names no paper (a file we could not open or place) is
 * never a paper's state — the list says it belongs to no paper.
 *
 *   in       a clean read is filed AND it passes `isRecognisedRead`   — "Recognised" (W1-B34: no test marker, every
 *            line its type prints, issued by the government body for that type — `lib/paper-recognised.ts`)
 *   person   filed, and a person at Setnayan checks it: the third unclear try (owner ruling 17 — it goes to the
 *            admin verification queue instead of locking the supplier out), or a file with no read of its own
 *   reading  an upload is being checked right now (nothing filed for this paper yet)
 *   refused  nothing kept yet, and the latest word on it was a refusal — its reason and its try count
 *   waiting  nothing sent for it yet
 *
 * `in` and `person` are the paper being IN — the same rule `isSlotComplete` counts (a stored `r2_key`), so the
 * "N of 3" beside the rows, Today's "Send your documents" and the Profile strip can never disagree with a row.
 * 🔒 lib/one-paper-one-state.test.ts
 */
export type PaperStateKind = 'in' | 'person' | 'reading' | 'refused' | 'waiting';

export type PaperStateView = {
  kind: PaperStateKind;
  /** The row's one status line. */
  text: string;
  /** Why the latest copy was refused (a refusal only), in the server's own words. */
  reason: string | null;
  /** Tries used on this paper. */
  attempts: number;
  /** The paper is in (filed) — counted in "N of 3". */
  isIn: boolean;
  /** What the last upload said about a paper that STAYS in ("This replaced…", "Only one of DTI or SEC is needed…",
   *  "…we kept the one you sent before") — said under its row, never as a second status. */
  note?: string | null;
};

/** The person-check line (owner ruling 17) — once the papers are sent, and before (honest: a draft is not yet in the
 *  admin queue; it reaches it on Send for review, as every paper does). */
export const PERSON_CHECKS_PAPER = 'A person at Setnayan is checking this paper';
// W1-B35 (18 Nov 2026): ONE line for a kept paper, before it is sent — owner's own words.
export const PERSON_WILL_CHECK_PAPER = 'Kept for a person to check. Send your papers when ready.';

/** 📥 A paper the shop sent while our reader was away: filed, and read by nobody yet. The team's word for it. */
export const NOT_READ_AUTOMATICALLY = 'Not read automatically';

export function paperNotRead(raw: unknown): boolean {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as { r2_key?: unknown; not_read?: unknown; manual?: unknown }) : null;
  return typeof s?.r2_key === 'string' && s.not_read === true && s.manual !== true;
}

/** W1-B34: how the intake starts its word on a paper it KEPT but did not recognise — drawn under the row as the why. */
export const NOT_RECOGNISED_PREFIX = 'Not recognised — ';

/** Outcomes that leave a paper refused — the copy was not kept. */
const REFUSALS: ReadonlySet<IntakeOutcome> = new Set<IntakeOutcome>([
  'unreadable',
  'expired',
  'different_name',
  'tries_used',
  'only_one_needed',
  'unknown',
  'other',
  'file_refused',
  'reader_unavailable',
  'daily_limit',
  'same_file',
]);

type StoredSlot = { r2_key?: unknown; manual?: unknown; attempts?: unknown; evidence?: { model?: unknown } | null } | null;

function stored(raw: unknown): StoredSlot {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as StoredSlot) : null;
}

/**
 * Where ONE paper stands: its stored slot (`doc_uploads[slot]`) and, when the last upload filed a word about THIS
 * paper, that report (the latest one for the paper). `reading` = an upload is being checked right now; `sent` = the papers
 * are with Setnayan (in review), so a person-checked paper is being checked now rather than once sent.
 */
export function paperState(
  raw: unknown,
  report: Pick<IntakeReport, 'outcome' | 'message' | 'attempts'> | null,
  opts: { reading?: boolean; sent?: boolean; sentBackReason?: string | null } = {},
): PaperStateView {
  const { reading = false, sent = false, sentBackReason = null } = opts;
  const s = stored(raw);
  const attempts = Math.max(
    typeof s?.attempts === 'number' && s.attempts > 0 ? Math.floor(s.attempts) : 0,
    typeof report?.attempts === 'number' ? report.attempts : 0,
  );
  // The SAME rule `isSlotComplete` counts by (`lib/vendor-verification.ts`: a stored `r2_key` string) — never a second one.
  const filed = typeof s?.r2_key === 'string';
  // W1-B35: a kept paper's state line already says it is kept for a person — the upload's own "kept" report would
  // say it a second time, so it is not drawn as a note.
  // W1-B34: a kept-but-not-recognised paper's reason IS drawn (the state line says only that a person checks it).
  const note =
    report && ((report.outcome !== 'read_ok' && report.outcome !== 'tries_used_kept') || report.message.startsWith(NOT_RECOGNISED_PREFIX))
      ? report.message
      : null;
  // 🛂 W1-B34: a read is not enough — the read must be RECOGNISED (`lib/paper-recognised.ts`). A filed paper that is
  // not (a TEST stamp, a missing line, an issuer that is not the government body) is kept for a person instead.
  if (filed && s?.manual !== true && isRecognisedRead(s?.evidence?.model as ModelPaperRead | null | undefined)) {
    return { kind: 'in', text: 'Recognised', reason: null, attempts, isIn: true, note };
  }
  if (filed) {
    // The third unclear try (`manual`), a file filed with no read of its own, or a read that is not Recognised
    // (W1-B34): in every case a person checks it.
    return { kind: 'person', text: sent ? PERSON_CHECKS_PAPER : PERSON_WILL_CHECK_PAPER, reason: null, attempts, isIn: true, note };
  }
  // 📨 Setnayan sent THIS paper back (owner 2026-11-14, "Only the named one") and no new copy is filed yet.
  if (sentBackReason) {
    return { kind: 'refused', text: `Needs a new copy · ${sentBackReason}`, reason: sentBackReason, attempts, isIn: false };
  }
  if (reading) return { kind: 'reading', text: 'Reading…', reason: null, attempts, isIn: false };
  const refusedNow = report && REFUSALS.has(report.outcome) ? report.message : null;
  if (refusedNow || attempts > 0) {
    const counted = !report || report.outcome === 'unreadable';
    const tries =
      attempts > 0 && counted
        ? ` · Try ${formatCount(Math.min(attempts + 1, MAX_TRIES))} of ${formatCount(MAX_TRIES)}${attempts + 1 >= MAX_TRIES ? ' · last one' : ''}`
        : report && !counted
          ? ' · Not counted as a try'
          : '';
    const reason = refusedNow ?? 'Not clear enough — not kept';
    return { kind: 'refused', text: `${reason}${tries}`, reason, attempts, isIn: false };
  }
  return { kind: 'waiting', text: 'Waiting for a photo', reason: null, attempts, isIn: false };
}

/** The latest report the last upload made about each paper (a later page of the same upload wins). */
export function latestReportBySlot<R extends Pick<IntakeReport, 'slot'>>(reports: readonly R[]): Partial<Record<string, R>> {
  const out: Partial<Record<string, R>> = {};
  for (const r of reports) if (r.slot) out[r.slot] = r;
  return out;
}

/** The reports that name NO paper — the only ones the list draws on its own (they are nobody's state). */
export function unplacedReports<R extends Pick<IntakeReport, 'slot'>>(reports: readonly R[]): R[] {
  return reports.filter((r) => !r.slot);
}

/**
 * 🔎 "We read this as …" — the reader's own sentence about a page we could not place or read cleanly, said back to
 * the supplier so they can tell a bad photo from the wrong paper (owner 2 Dec 2026: "Business permit cannot be
 * detected"). The reader writes "Read as a …" (`PAPER_READ_PROMPT`'s `read_as`); the screen says it in our voice.
 * null when the reader said nothing.
 */
export function sawLine(saw: string | null | undefined): string | null {
  const t = (saw ?? '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const rest = t.replace(/^(?:we\s+)?read\s+(?:this\s+)?as\s+/i, '').replace(/[.。]+$/, '');
  if (!rest) return null;
  // "A DTI certificate…" → "a DTI certificate…"; a name ("ICASA ENTERPRISE") keeps its capitals.
  const said = /^(?:A|An|The)\b/.test(rest) ? `${rest.charAt(0).toLowerCase()}${rest.slice(1)}` : rest;
  return `We read this as ${said}.`;
}

/**
 * The filed permit as its checks need it: the last day printed on it (read, or typed after three tries) and the Manila
 * day the shop sent it. Hand it a slot opened through its seal. A paper with no day of its own uses the day the papers
 * were sent in.
 */
export function permitOnFile(slot: IntakeSlot | null, submittedAt: string | null = null): { endsOn: string | null; sentOn: string | null } {
  const typed = slot?.typed?.valid_until?.trim() ?? '';
  return {
    endsOn: slot?.evidence?.model?.expirationDate ?? (/^\d{4}-\d{2}-\d{2}$/.test(typed) ? typed : null),
    sentOn: manilaDayOf(slot?.evidence?.sent_at ?? slot?.evidence?.read_at) ?? manilaDayOf(submittedAt),
  };
}
