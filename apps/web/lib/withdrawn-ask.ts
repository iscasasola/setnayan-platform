import type { ChatInquiryStatus } from '@/lib/chat';

/**
 * An ask the couple took back is no ask any more. "Withdraw inquiry" only stamps `chat_threads.archived_at` and the thread
 * keeps its `pending` status (`lib/thread-closing-copy.ts`), so a list that reads the status alone goes on saying
 * "Asked · waiting". This is the filter for such a list, for `.or(…)`: every conversation but a waiting one put away.
 * A refusal, or a conversation that was accepted, stays what it was. Asking again takes the thread out of the archive.
 */
export const NOT_A_WITHDRAWN_ASK = 'archived_at.is.null,inquiry_status.neq.pending';

/** The same rule on one row, for a list that says it: such a supplier has no open conversation and stands as `withdrawn`. */
export function askWasTakenBack(t: { inquiry_status: string | null; archived_at: string | null } | null | undefined): boolean {
  return t != null && t.archived_at !== null && t.inquiry_status === 'pending';
}

/** The conversation as both sides read it: one whose ask was taken back is closed, so nobody waits for it or answers it. */
export function threadAsItStands<T extends { inquiry_status: ChatInquiryStatus; archived_at: string | null }>(t: T): T {
  return askWasTakenBack(t) ? { ...t, inquiry_status: 'withdrawn' } : t;
}

/** What the shop reads when the hosts ask again. No name: before the shop accepts, an inquiry doesn't say who they are. */
export const ASKED_AGAIN_TITLE = 'A client asks you again';
export const ASKED_AGAIN_BODY = 'They had taken their inquiry back. It is open again and waits for your answer.';
