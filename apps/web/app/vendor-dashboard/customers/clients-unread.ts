/**
 * 💬 CLIENTS › UNREAD — the pure half of `clients-unread.server.ts`: which threads are unread, their newest message (the
 * row's one-line preview and the group's order), and the ONE count the Clients tab shows.
 *
 * The rule is the nav badge's (`count_unread_message_threads()`): a message from someone else, sent to me or to
 * everyone, newer than my last read marker — a thread never opened has no marker and counts from the epoch.
 *
 * 📨 A NEW INQUIRY COUNTS TOO (parent session, 1 Dec 2026: "new inquiries are the most important thing to surface"). An
 * inquiry thread can exist with NO message yet (the invite, unlock-category and messages actions upsert `chat_threads`
 * on their own), so the message rule alone would miss it. A new inquiry (`isNewInquiry` — pending, unanswered, its
 * event not booked: the badge's own rule) that this person has never opened is unread until they open it.
 *
 * 🔒 customers/clients-opens-on-unread.test.ts
 */

import { isNewInquiry, type InquiryLike } from '@/lib/new-inquiry';

export type UnreadMessageRow = {
  thread_id: string;
  sender_user_id: string | null;
  body: string | null;
  created_at: string;
};

export type UnreadThread = {
  /** When the newest unread message was said — the Unread group is newest first. */
  at: string;
  /** Its words, one line ("Hi! Is 19 Dec still open for a bouquet?"); null when it carried none (a photo, a card). */
  preview: string | null;
};

/** `measured: false` = the reads were refused — "couldn't read", never "nothing unread". */
export type ClientsUnread = { measured: boolean; threads: ReadonlyMap<string, UnreadThread> };

/** A thread as the unread rule needs it — the shop's own `chat_threads` row. */
export type UnreadThreadRow = InquiryLike & { thread_id: string; created_at: string };

export function clientsUnreadOf(
  userId: string,
  reads: readonly { thread_id: string; last_read_at: string | null }[],
  messages: readonly UnreadMessageRow[],
  inquiries: { threads: readonly UnreadThreadRow[]; bookedEventIds: ReadonlySet<string> } = { threads: [], bookedEventIds: new Set() },
): ClientsUnread {
  const lastRead = new Map<string, number>();
  for (const r of reads) if (r.last_read_at) lastRead.set(r.thread_id, Date.parse(r.last_read_at));
  const threads = new Map<string, UnreadThread>();
  // Newest first: the first message seen per thread that is someone else's is its newest. "To me or to everyone" is
  // the database's own fence: the session read (RLS `chat_messages_private_reaches_its_people`) never returns a private
  // line that is not addressed to this person, so a line that arrives here is one they may read.
  const ordered = [...messages].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const seen = new Set<string>();
  for (const m of ordered) {
    if (seen.has(m.thread_id)) continue;
    if (!m.sender_user_id || m.sender_user_id === userId) continue;
    seen.add(m.thread_id);
    const marker = lastRead.get(m.thread_id) ?? 0;
    if (Date.parse(m.created_at) > marker) threads.set(m.thread_id, { at: m.created_at, preview: previewWords(m.body) });
  }
  // A new inquiry never opened — even one with no message yet — waits in Unread until it is opened.
  const opened = new Set(reads.filter((r) => r.last_read_at).map((r) => r.thread_id));
  for (const t of inquiries.threads) {
    if (threads.has(t.thread_id) || opened.has(t.thread_id)) continue;
    if (isNewInquiry(t, inquiries.bookedEventIds)) threads.set(t.thread_id, { at: t.created_at, preview: null });
  }
  return { measured: true, threads };
}

/** One line of a message: its whitespace folded, nothing else changed (the row cuts it with an ellipsis). */
export function previewWords(body: string | null): string | null {
  const t = (body ?? '').replace(/\s+/g, ' ').trim();
  return t || null;
}

/**
 * THE ONE NUMBER on the Clients tab: how many rows the Unread group draws. Null = not read (the cell then shows no
 * number, never 0).
 */
export function clientsUnreadCount(u: ClientsUnread): number | null {
  return u.measured ? u.threads.size : null;
}
