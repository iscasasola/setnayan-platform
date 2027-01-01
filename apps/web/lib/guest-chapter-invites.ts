import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from './supabase/error-detect';
import { INVITATION_CHAPTER_FIELDS, invitationChapters, needsNoSeat, partialInviteTag, seatedChapterIds, type InvitationChapter } from './invitation-chapters';
import { askedOnce } from './request-once';
import { FIVE_WORD_MODEL, type InvitedModel } from './guest-invited-model';

/**
 * ✉ PER-GUEST "INVITED TO" CHAPTERS — the event-wide reads (owner 2026-11-02, DECISION_LOG "PER-GUEST "INVITED TO"
 * CHAPTERS"; table `guest_chapter_not_invited`, migration 20271302948959). NOT 'server-only' on purpose: the seat plan's
 * stop-readers (`lib/seating-inputs.ts`) read through here and are exercised by node tests with a stub client. Every
 * function takes the caller's own client — RLS decides what it may read. The per-guest reads live in
 * `invitation-chapters.server.ts`.
 *
 * 🔒 The table, which column the chapter fence reads, and which guests the database refuses an answer for are the
 * migration's; this file only asks.
 */
type Client = SupabaseClient;

/** The chapter fence these reads use — the same three questions `onlyInvitationChapters` asks. */
function invitationChapterQuery(client: Client, eventId: string, columns: string) {
  return client
    .from('event_schedule_blocks')
    .select(columns)
    .eq('event_id', eventId)
    .eq('on_invitation', true)
    .is('parent_block_id', null)
    .neq('visibility', 'coordinator_only');
}

/**
 * ✉ The event's chapters on the invitation, in the day's order — asked ONCE per render for this client (the Guests page's
 * tags and the open guest card's "Invited to ▾" ask the same question; `askedOnce`, lib/request-once.ts). `null` = the read
 * failed.
 */
export function readInvitationChapterList(client: Client, eventId: string): Promise<InvitationChapter[] | null> {
  return askedOnce(client, 'event_schedule_blocks.invitation_chapters', [eventId], async () => {
    const { data, error } = await invitationChapterQuery(client, eventId, INVITATION_CHAPTER_FIELDS).order('start_at', { ascending: true });
    if (error || !data) {
      if (error) logQueryError('readInvitationChapterList', error, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    return invitationChapters((Array.isArray(data) ? data : []) as unknown as Parameters<typeof invitationChapters>[0]);
  });
}

const NOT_INVITED_PAGE = 1000;

/**
 * ✉ Every "taken off" row of one event, guest by guest — the Guest list's tags and the seat plan read it once. `null` =
 * the read failed (the list then draws no tag rather than a wrong one; the seat plan offers everyone, as before).
 */
export async function readEventNotInvited(client: Client, eventId: string): Promise<Map<string, Set<string>> | null> {
  const out = new Map<string, Set<string>>();
  // Page by page — a list is never cut at PostgREST's 1,000 rows (unlimited guests).
  for (let from = 0; ; from += NOT_INVITED_PAGE) {
    const { data, error } = await client
      .from('guest_chapter_not_invited')
      .select('guest_id, block_id')
      .eq('event_id', eventId)
      .order('guest_id', { ascending: true })
      .order('block_id', { ascending: true })
      .range(from, from + NOT_INVITED_PAGE - 1);
    if (error || !data) {
      if (error) logQueryError('readEventNotInvited', error, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    const rows = Array.isArray(data) ? (data as { guest_id: string; block_id: string }[]) : [];
    for (const r of rows) {
      const set = out.get(r.guest_id) ?? new Set<string>();
      set.add(r.block_id);
      out.set(r.guest_id, set);
    }
    if (rows.length < NOT_INVITED_PAGE) return out;
  }
}

/**
 * 🪑 SEATS FOLLOW THE INVITATION (owner 2026-11-02, "seats follow it"): the guests taken off EVERY seated chapter
 * ("after party only" — `seatedChapterIds`, `needsNoSeat`). The seat plan does not offer them and Auto arrange does not
 * seat them. No seated chapter, or nobody taken off one → an empty set (the seat plan exactly as before). `null` = a read
 * was refused: the page offers everyone, as before; an arranging action STOPS (lib/seating-inputs.ts).
 */
export async function readNoSeatGuestIds(client: Client, eventId: string): Promise<Set<string> | null> {
  return (await readSeatPlanChapter(client, eventId)).noSeat;
}

/**
 * 🪜 THE SEAT PLAN'S CHAPTER, on the same one read (owner 2 Dec 2026, the three-step seat plan, ruling (1): *"seat plan
 * will be set for a chapter (reception?)"* → the title says "For the Reception"). `chapter` = a seated
 * chapter's own name (there is one in nearly every event); null when no chapter is seated or the read was refused (the title then names
 * nothing, never a guess). `noSeat` is exactly `readNoSeatGuestIds`.
 */
export async function readSeatPlanChapter(client: Client, eventId: string): Promise<{ noSeat: Set<string> | null; chapter: string | null }> {
  const { data, error } = await invitationChapterQuery(client, eventId, 'block_id, label, block_type');
  if (error || !data) {
    if (error) logQueryError('readNoSeatGuestIds', error, { event_id: eventId }, 'graceful_degrade');
    return { noSeat: null, chapter: null };
  }
  // A list read always answers a list; anything else (a stand-in client) is read as "no chapter", never thrown on.
  const rows = Array.isArray(data) ? (data as unknown as { block_id: string; label: string; block_type: string | null }[]) : [];
  const seated = seatedChapterIds(rows);
  if (seated.size === 0) return { noSeat: new Set(), chapter: null };
  const chapter = rows.find((r) => seated.has(r.block_id))?.label?.trim() || null;
  const off = await readEventNotInvited(client, eventId);
  if (!off) return { noSeat: null, chapter };
  const out = new Set<string>();
  for (const [guestId, set] of off) if (needsNoSeat(seated, set)) out.add(guestId);
  return { noSeat: out, chapter };
}

/**
 * 🏷 THE GUEST LIST'S TAGS (owner 2026-11-02, "a partial invite shows a tag"): guest id → "After party only" · "Not at
 * Ceremony", for the guests taken off part of the day — nobody else. Two reads, and only the second when the invitation
 * has chapters. `null` = a read was refused (the list then draws no tag, and logs it — a quiet note, never a count).
 */
export async function readInviteTagsByGuest(client: Client, eventId: string): Promise<Record<string, string> | null> {
  const chapters = await readInvitationChapterList(client, eventId);
  if (!chapters) return null;
  if (chapters.length === 0) return {};
  const off = await readEventNotInvited(client, eventId);
  if (!off) return null;
  const out: Record<string, string> = {};
  for (const [guestId, set] of off) {
    const tag = partialInviteTag(chapters, set);
    if (tag) out[guestId] = tag;
  }
  return out;
}


/**
 * 🎉 THE GUESTS FILTER'S "INVITED TO" MODEL (owner 30 Nov, mirrors the guest card — `lib/guest-invited-model.ts`): the
 * event's chapters on the invitation, who was taken off each, and each guest's answer per chapter. An event with no
 * chapter on its invitation answers the five-word model on a wedding (`fiveWords`), and nothing on any other event: its
 * card doesn't ask them either. `null` = nothing to filter by, or a read was refused: the filter row is then not drawn.
 */
export async function readInvitedModel(client: Client, eventId: string, fiveWords: boolean): Promise<InvitedModel | null> {
  const chapters = await readInvitationChapterList(client, eventId);
  if (!chapters) return null;
  if (chapters.length === 0) return fiveWords ? FIVE_WORD_MODEL : null;
  const [off, replies] = await Promise.all([readEventNotInvited(client, eventId), readEventChapterReplies(client, eventId)]);
  if (!off || !replies) return null;
  const on = new Set(chapters.map((c) => c.block_id));
  const notInvited: Record<string, string[]> = {};
  for (const [guestId, set] of off) {
    const ids = [...set].filter((id) => on.has(id));
    if (ids.length > 0) notInvited[guestId] = ids;
  }
  return { kind: 'chapters', chapters: chapters.map((c) => ({ block_id: c.block_id, label: c.label })), notInvited, replies };
}

/** Every guest's answer per chapter for one event (`guest_chapter_replies`), page by page. `null` = the read failed. */
async function readEventChapterReplies(client: Client, eventId: string): Promise<Record<string, Record<string, boolean>> | null> {
  const out: Record<string, Record<string, boolean>> = {};
  for (let from = 0; ; from += NOT_INVITED_PAGE) {
    const { data, error } = await client
      .from('guest_chapter_replies')
      .select('guest_id, block_id, attending')
      .eq('event_id', eventId)
      .order('guest_id', { ascending: true })
      .order('block_id', { ascending: true })
      .range(from, from + NOT_INVITED_PAGE - 1);
    if (error || !data) {
      if (error) logQueryError('readEventChapterReplies', error, { event_id: eventId }, 'graceful_degrade');
      return null;
    }
    const rows = Array.isArray(data) ? (data as { guest_id: string; block_id: string; attending: boolean }[]) : [];
    for (const r of rows) (out[r.guest_id] ??= {})[r.block_id] = r.attending === true;
    if (rows.length < NOT_INVITED_PAGE) return out;
  }
}
