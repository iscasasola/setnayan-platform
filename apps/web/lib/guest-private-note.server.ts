import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readAllPages } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * lib/guest-private-note.server.ts — THE HOSTS' PRIVATE NOTE ON A GUEST (`guests.notes`), READ AND WRITTEN HERE ONLY.
 *
 * The card says it to the host who types: *"Only you and your co-hosts see this."* So the column does not travel with the
 * guest list (`GUEST_FIELDS`, lib/guests.ts) or the card's own read. Whoever needs it asks here: this file first asks,
 * as the signed-in person, whether they are a HOST of this event, and only then reads or writes with the server's client.
 * Everybody else the guest list is shared with gets `not_yours`: the field is not drawn, and a save of theirs leaves what
 * is stored exactly as it is.
 *
 * One column, three things a host may find in it: the note itself, a sponsor's "Relationship" (the Sponsors page), and the
 * sentence the server writes when somebody asks to join with more than one seat (`requestedSeatsNote`).
 *
 * 🔒 lib/security/a-guests-note-is-read-by-the-server.test.ts
 */

/** Is the signed-in person a host of this event? A read that did not answer is a no: the note stays where it is. */
export async function isHostOfEvent(eventId: string): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data, error } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('member_type', 'couple')
    .limit(1);
  if (error) {
    logQueryError('isHostOfEvent', error, { event_id: eventId }, 'graceful_degrade');
    return false;
  }
  return (data ?? []).length > 0;
}

export type GuestNotesRead =
  | { state: 'read'; notes: ReadonlyMap<string, string> }
  /** Not a host: nothing is shown, and nothing is said about it. */
  | { state: 'not_yours' }
  /** A host, but the read did not answer. Say so; never draw it as an empty note. */
  | { state: 'unread' };

/** The notes of this event's guests, or of the ones named in `only`. A guest without a note is not in the map. */
export async function readGuestNotes(eventId: string, only?: readonly string[]): Promise<GuestNotesRead> {
  if (!(await isHostOfEvent(eventId))) return { state: 'not_yours' };
  const admin = createAdminClient();
  const read = await readAllPages(async (from, to) => {
    let q = admin
      .from('guests')
      .select('guest_id, notes', { count: 'exact' })
      .eq('event_id', eventId)
      .not('notes', 'is', null);
    if (only) q = q.in('guest_id', [...only]);
    const { data, error, count } = await q.order('guest_id').range(from, to);
    return { rows: data, error: error?.message ?? null, total: count };
  });
  if (!read.complete) {
    logQueryError('readGuestNotes', { message: read.error ?? 'the notes were not read to their end' }, { event_id: eventId }, 'graceful_degrade');
    return { state: 'unread' };
  }
  const rows = read.rows as { guest_id: string; notes: string | null }[];
  return { state: 'read', notes: new Map(rows.flatMap((r) => (r.notes ? [[r.guest_id, r.notes] as const] : []))) };
}

/** Writes one guest's note (null clears it). Only a host's own save reaches it; for anybody else nothing is written. */
export async function saveGuestNote(eventId: string, guestId: string, note: string | null): Promise<'saved' | 'not_yours' | 'not_saved'> {
  if (!(await isHostOfEvent(eventId))) return 'not_yours';
  return writeNote(eventId, guestId, note);
}

/**
 * A FILE'S HOUSEHOLD, kept with the guests that file has just added — also when a helper or coordinator brought the file.
 * They don't read it back; it is the hosts'. Only a guest who has no note yet is written, so nobody's note is replaced.
 * The caller has already passed the guest list's own gate. Returns how many could not be kept.
 */
export async function keepImportedNotes(eventId: string, added: readonly { guest_id: string; note: string }[]): Promise<number> {
  let missed = 0;
  for (const one of added) if ((await writeNote(eventId, one.guest_id, one.note, true)) !== 'saved') missed += 1;
  return missed;
}

async function writeNote(eventId: string, guestId: string, note: string | null, onlyIfNone = false): Promise<'saved' | 'not_saved'> {
  let q = createAdminClient().from('guests').update({ notes: note }).eq('event_id', eventId).eq('guest_id', guestId).is('deleted_at', null);
  if (onlyIfNone) q = q.is('notes', null);
  const { data, error } = await q.select('guest_id');
  if (!error && data && data.length === 1) return 'saved';
  logQueryError('saveGuestNote', error ?? { message: 'no row was changed' }, { event_id: eventId }, 'graceful_degrade');
  return 'not_saved';
}
