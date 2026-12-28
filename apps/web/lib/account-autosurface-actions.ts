'use server';

import { knownEventDay } from '@/lib/event-date-words';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { logQueryError } from '@/lib/supabase/error-detect';
import { findGuestSeatForUserMeasured } from '@/lib/guest-membership-session';
import { standingOnEvent } from '@/lib/events';
import { theDayWindow } from '@/lib/day-of-mode';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { publicEventPath } from '@/lib/public-event-url';
import { leaveIsOffered } from '@/lib/leave-event';
import { leaveNoteFrom } from '@/lib/chat-members';
import { readEventGroups } from '@/lib/chat-groups';

/**
 * 🚪 THE ONE "LEAVE" OF AN EVENT — two doors, one export (the server-action budget: fold, never raise the ceiling).
 *
 *   · `scope` absent — account auto-surface opt-out (#7b). The guest says NO from their own event picker → hide the
 *     auto-surfaced event. Guarded to the caller's OWN `auto_surfaced` membership: a real (explicitly-joined)
 *     membership is never touched. (Declining the RSVP is the other "no" — DB-side, `hide_autosurfaced_on_decline`.)
 *   · `scope=event` — "Leave this event" at the foot of Me (owner, 3 Dec 2026; DECISION_LOG "A WAY OUT OF THE EVENT
 *     HUB, AND "LEAVE THIS EVENT" ON ME"). See `leaveThisEvent`.
 *
 * Admin client because event_members RLS doesn't let a guest member self-update; every write below is pinned to the
 * caller's OWN rows by `user.id` (from the session, never the form), so one account can't touch another's.
 */
export async function leaveEvent(formData: FormData): Promise<void> {
  const eventId = String(formData.get('event_id') ?? '');
  const leavingTheEvent = formData.get('scope') === 'event';
  // The event leave answers by returning, so a missing event or account must REFUSE, never return as if it landed.
  if (!eventId) {
    if (leavingTheEvent) throw new Error('leave refused');
    return;
  }
  const user = await getCurrentUser();
  if (!user) {
    if (leavingTheEvent) throw new Error('leave refused');
    return;
  }
  if (leavingTheEvent) {
    const typed = formData.get('note');
    return leaveThisEvent(eventId, user.id, leaveNoteFrom(typeof typed === 'string' ? typed : null));
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from('event_members')
    .update({ hidden_at: new Date().toISOString() })
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('auto_surfaced', true)
    .is('hidden_at', null);
  if (error) logQueryError('leaveEvent (autosurfaced hide)', error, { event_id: eventId }, 'graceful_degrade');

  revalidatePath('/dashboard');
}

/**
 * "LEAVE THIS EVENT" — the drawn answers are the ruling, each through the path that already does it:
 *
 *   1. THE GUARD. The seat is the account's OWN (`findGuestSeatForUserMeasured`: their own `event_members` row,
 *      member_type 'guest', live seat) — the guest id is never read from the form. Not on its team (`standingOnEvent`).
 *      Before the day only (`leaveIsOffered`, the one clock). A refused read refuses: it is thrown, and the box says so.
 *   2. THE REPLY becomes Can't make it — the reply's own columns (`rsvp_status` · `rsvp_set_by` · `rsvp_responded_at`),
 *      as `submitRsvp` writes a guest's own decline. The plus-ones on the same invitation (`plus_one_of_guest_id`) leave
 *      with them (controller default, 3 Dec). The couple learns it from the reply on their list: no new notice type.
 *   3. THE SEAT is freed by the database's own decline rule (`free_seat_on_decline`, on every decline path) — for them
 *      and each plus-one. A role-holder's named stand-in keeps the seat, as that rule already says.
 *   4. THE CHATS: General is "the hosts + every guest whose reply is attending" (`chat_group_member_ids`), so the
 *      decline takes them out of it in the same write.
 *      Their ROLE groups and the groups a host MADE are left through `chat_group_leave` with their own session (it
 *      admits a guest whose own membership is hidden, 20271376109018) — after step 5, so "<name> left this chat" is
 *      posted exactly as when a host leaves.
 *   5. THE HOME: their own membership is hidden (`event_members.hidden_at`, as the auto-surface leave does — here not
 *      limited to auto-surfaced rows). A fresh reply from the invitation link un-hides it (`submitRsvp`).
 *   6. THE NOTE ("Your note for leaving", ≤ 200, optional) is kept for them only: `event_leave_notes` (no API role
 *      reaches it), written here pinned to the session's account, with the groups step 4 left (`left_thread_ids`).
 *
 * It returns once every write has landed and THROWS on any refusal — never a redirect (a save never re-draws the screen,
 * `a-save-never-resets-the-screen`): the box itself then opens Home with "You left <event>." (`homeAfterLeaving`).
 */
async function leaveThisEvent(eventId: string, userId: string, note: string | null): Promise<void> {
  const admin = createAdminClient();
  const [seatRead, standing, eventRes] = await Promise.all([
    findGuestSeatForUserMeasured(eventId, userId),
    standingOnEvent(admin, userId, eventId),
    admin
      .from('events')
      .select(`${EVENT_CLOCK_COLUMNS}, slug`)
      .eq('event_id', eventId)
      .maybeSingle(),
  ]);
  if (!seatRead.measured || eventRes.error || !eventRes.data) {
    if (eventRes.error) logQueryError('leaveThisEvent (events)', eventRes.error, { event_id: eventId }, 'will_throw');
    throw new Error('leave refused');
  }
  const ev = eventRes.data as unknown as {
    slug: string | null;
    event_date: string | null;
    event_date_precision: string | null;
    event_end_date: string | null;
    venue_latitude: number | null;
    venue_longitude: number | null;
  };
  const tz = eventTimezoneFromCoords(ev.venue_latitude, ev.venue_longitude);
  const day = knownEventDay(ev.event_date, ev.event_date_precision);
  const offered = leaveIsOffered({
    signedIn: true,
    ownSeat: seatRead.seat !== null,
    // Anybody on the event's team, whatever their seat opens.
    isHost: standing !== null,
    canvas: false,
    dayOpensMs: day ? theDayWindow(day, tz, ev.event_end_date).opensMs : Number.NaN,
    nowMs: Date.now(),
  });
  if (!offered || !seatRead.seat) throw new Error('leave refused');
  const guestId = seatRead.seat.guestId;

  // 2 + 3 + 4 — the guest and the plus-ones they bring: Can't make it. Only rows not already a no, so an unchanged
  // answer keeps its own date.
  const now = new Date().toISOString();
  const { error: replyErr } = await admin
    .from('guests')
    .update({ rsvp_status: 'declined', rsvp_set_by: 'guest', rsvp_responded_at: now, updated_at: now })
    .eq('event_id', eventId)
    .or(`guest_id.eq.${guestId},plus_one_of_guest_id.eq.${guestId}`)
    .is('deleted_at', null)
    .neq('rsvp_status', 'declined');
  if (replyErr) {
    logQueryError('leaveThisEvent (guests decline)', replyErr, { event_id: eventId }, 'will_throw');
    throw new Error('leave refused');
  }

  // 5 — their own membership leaves Home.
  const { error: hideErr } = await admin
    .from('event_members')
    .update({ hidden_at: now })
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .eq('guest_id', guestId)
    .is('hidden_at', null);
  if (hideErr) {
    logQueryError('leaveThisEvent (hide membership)', hideErr, { event_id: eventId }, 'will_throw');
    throw new Error('leave refused');
  }

  // 4 — their role groups and made groups, as themselves (the RPC reads auth.uid(); never another account). Only the
  // groups this leave really took them out of are recorded, so the way back undoes exactly these.
  const own = await createClient();
  const groups = await readEventGroups(own, eventId);
  const leftThreadIds: string[] = [];
  for (const g of groups ?? []) {
    if (g.left_at || (g.group_kind !== 'role' && g.group_kind !== 'made')) continue;
    const { data: said, error: groupErr } = await own.rpc('chat_group_leave', { p_thread_id: g.thread_id, p_note: null });
    if (!groupErr && said === 'left') leftThreadIds.push(g.thread_id);
    else if (groupErr || said !== 'not_a_member') {
      logQueryError('leaveThisEvent (chat_group_leave)', groupErr ?? { message: String(said) }, { event_id: eventId, thread_id: g.thread_id }, 'graceful_degrade');
    }
  }

  // 6 — the note, theirs alone, and the groups the leave left (one row per event and account; a new leave replaces it).
  const { error: leaveRowErr } = await admin
    .from('event_leave_notes')
    .upsert({ event_id: eventId, user_id: userId, note, left_at: now, left_thread_ids: leftThreadIds }, { onConflict: 'event_id,user_id' });
  if (leaveRowErr) logQueryError('leaveThisEvent (leave row)', leaveRowErr, { event_id: eventId }, 'graceful_degrade');

  revalidatePath('/dashboard');
  revalidatePath(`/dashboard/${eventId}/guests`);
  if (ev.slug) revalidatePath(publicEventPath(ev.slug));
}
