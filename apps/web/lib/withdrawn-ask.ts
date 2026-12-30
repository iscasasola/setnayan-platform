/**
 * An ask the couple took back is no ask any more. "Withdraw inquiry" only stamps `chat_threads.archived_at` and the thread
 * keeps its `pending` status (`lib/thread-closing-copy.ts`), so a list that reads the status alone goes on saying
 * "Asked · waiting". This is the filter for such a list, for `.or(…)`: every conversation but a waiting one put away.
 * A refusal, or a conversation that was accepted, stays what it was. Asking again takes the thread out of the archive.
 */
export const NOT_A_WITHDRAWN_ASK = 'archived_at.is.null,inquiry_status.neq.pending';
