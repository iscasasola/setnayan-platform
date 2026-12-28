/**
 * The gates in front of an event's own pages, files and server actions. {@link getHostUserId} says who hosts; the acting
 * seat below ({@link requireActingSeat}) is the older, wider check the guest-website editor's actions share
 * (OPEN-BROWSE PR10 — council verdict 2026-07-22 §1.4 "one requireActingSeat
 * helper in lib/host-gate.ts"). Before this, five website-editor action files
 * (`site-chrome`, `our-photos`, `hero-photo`, `widgets`, `privacy`) each carried
 * a byte-for-byte copy of the same event_moderators-OR-legacy-couple check —
 * the exact drift hazard the council named. This is now the ONE definition.
 *
 * The one REAL difference between those copies was the forbidden action:
 * `site-chrome` / `our-photos` / `hero-photo` `redirect('/dashboard')`, while
 * `widgets` / `privacy` `throw new Error('Forbidden — …')`. That inconsistency
 * is SURFACED, not silently resolved (§4/§5.6): the shared auth CORE lives in
 * {@link getActingSeatUserId}; each caller keeps its behavior by choosing the
 * redirect wrapper ({@link requireActingSeat}) or the throwing wrapper
 * ({@link requireActingSeatOrThrow}). A future decision to unify them (the
 * §5.6 moderator-vs-couple owner sign-off) changes only which wrapper they call.
 *
 * NOTE (§1.4): this is `requireActingSeat` — moderators OR legacy couple.
 * The stricter couple-only `requireCouple` (launch + STD studio) is a DIFFERENT
 * gate and is deliberately NOT folded in here.
 */
import { redirect } from 'next/navigation';
import { AUTH_READ_FAILED_MESSAGE, authReadFailed } from '@/lib/auth-read';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createClient } from '@/lib/supabase/server';
import {
  LIMITED_HELPER_CHECK_FAILED,
  isEventIdShape,
  limitedHelperRefusalWith,
  ownSeatLevelReader,
  refuseLimitedHelperWith,
  supplierProposesRefusal,
  type LimitedHelperRpcClient,
  type OwnSeatClient,
} from '@/lib/limited-helper-gate';
import type { DelegateArea } from '@/lib/delegate-areas';
import {
  moodBoardHostsOnlyRefusalWith,
  moodBoardPhotoChangeRefusalWith,
  moodBoardPhotosRefusalWith,
  type MoodBoardChangeKind,
  type MoodBoardChangeRpcClient,
  type MoodBoardRpcClient,
} from '@/lib/mood-board-gate';

/**
 * 👁 A LIMITED HELPER VIEWS — AND CHANGES ONLY WHAT THE HOST SET TO EDIT
 * (owner 2026-09-28 · 2026-10-26; see `lib/limited-helper-gate.ts`). The FIRST
 * line of every server action under `app/dashboard/[eventId]`, naming the area
 * the action changes (null = no area: hosts only). Throws "You can view … but
 * not change it." when the caller's seat on `eventId` is a live limited helper
 * whose level for `area` is not 'edit'. A co-host, the creator and everybody
 * else pass through to the action's own gate unchanged. Takes `unknown` so a raw
 * `formData.get(...)` can be handed straight in — a value that is not an event
 * id passes, and the action's own validation answers it.
 */
export async function refuseLimitedHelper(eventId: unknown, area: DelegateArea | null): Promise<void> {
  if (!isEventIdShape(eventId)) return;
  await refuseLimitedHelperWith(await gateClient(), eventId, area);
}

/**
 * The same gate for an action that answers `{ ok: false, error }` instead of
 * throwing: returns the sentence to show ("You can view the seat plan but not
 * change it."), or null when the caller may go on. In production a THROWN
 * server-action message is replaced by a generic one, so an action whose
 * screen already prints its `error` (through `plainRefusal`) says it this way
 * and the helper reads the real reason in place.
 */
export async function limitedHelperRefusal(eventId: unknown, area: DelegateArea | null): Promise<string | null> {
  if (!isEventIdShape(eventId)) return null;
  return limitedHelperRefusalWith(await gateClient(), eventId, area);
}

/**
 * May the signed-in person send invitations — may they mark one sent? The very question `markGuestInvitationSent` and
 * `setGuestInvitationSent` ask before they write, so a page that hands out every guest's own link never opens for
 * somebody those would refuse. A guest's own link names the guest, so the guest list has to be open to them too.
 */
export async function maySendInvitations(eventId: string): Promise<boolean> {
  return (await mayChangePart(eventId, 'invitations')) && (await mayLookAtPart(eventId, 'guest_list'));
}

/**
 * May the signed-in person be handed the guests' own codes, drawn or written? Whoever may change the guest list (they work
 * the desks) or may send the invitations. A check that failed hands out none.
 */
export async function mayHandOutGuestCodes(eventId: string): Promise<boolean> {
  return (await mayChangePart(eventId, 'guest_list')) || (await maySendInvitations(eventId));
}

/** What somebody who may not send invitations is told where every guest's own link would be. */
export const INVITATIONS_SENT_BY = 'The hosts send the invitations, and anyone they gave the Event Hub to edit.';

/** The session client as the gate reads it: the two SQL questions, and the caller's own seat's recorded level. */
async function gateClient(): Promise<LimitedHelperRpcClient> {
  const supabase = await createClient();
  const rpc = supabase.rpc.bind(supabase) as unknown as LimitedHelperRpcClient['rpc'];
  return { rpc, ownSeatLevel: ownSeatLevelReader(supabase as unknown as OwnSeatClient) };
}

/**
 * 🖼 THE MOOD BOARD'S PHOTOS — the hosts, and whoever they set to Mood Board Edit (owner 2026-10-30; see
 * `lib/mood-board-gate.ts`). The sentence to show, or null when the caller may add, replace, move or remove a photo.
 * Asked AFTER `refuseLimitedHelper(…, 'mood_board')`, never instead of it.
 */
export async function moodBoardPhotosRefusal(eventId: unknown): Promise<string | null> {
  const supabase = await createClient();
  return moodBoardPhotosRefusalWith(supabase as unknown as MoodBoardRpcClient, eventId);
}

/** The same question, throwing — for an action that answers nothing. */
export async function refuseUnlessMoodBoardPhotos(eventId: unknown): Promise<void> {
  const refusal = await moodBoardPhotosRefusal(eventId);
  if (refusal) throw new Error(refusal);
}

/**
 * 🖼⏱ The photo gate for an action that CHANGES the board (upload · replace · move · remove): the same question, and —
 * for a person who is not an owner — the change it opens, which the owners are told about and may Undo for 24 hours
 * (`lib/mood-board-gate.ts`, migration 20271299051148). One request either way.
 */
export async function moodBoardPhotoChangeRefusal(
  eventId: unknown,
  kind: MoodBoardChangeKind,
  slotKey: unknown,
): Promise<string | null> {
  const supabase = await createClient();
  return moodBoardPhotoChangeRefusalWith(supabase as unknown as MoodBoardChangeRpcClient, eventId, kind, slotKey);
}

/** The same, throwing — for an action that answers nothing. */
export async function refuseUnlessMoodBoardPhotoChange(eventId: unknown, kind: MoodBoardChangeKind, slotKey: unknown): Promise<void> {
  const refusal = await moodBoardPhotoChangeRefusal(eventId, kind, slotKey);
  if (refusal) throw new Error(refusal);
}

/**
 * 🎨 THE PALETTE, THE THEME, THE DRESS CODE, A TEMPLATE, A SIGN-OFF — the hosts alone (`couple_can_update_event` does
 * not move). Throws the refusal for anyone else, so a person given Mood Board Edit for the PHOTOS is told so here
 * instead of being silently refused by RLS.
 */
export async function refuseUnlessMoodBoardHost(eventId: unknown): Promise<void> {
  const refusal = await moodBoardHostRefusal(eventId);
  if (refusal) throw new Error(refusal);
}

/** The same question as a value, for an action that answers `{ status, … }`. */
export async function moodBoardHostRefusal(eventId: unknown): Promise<string | null> {
  const supabase = await createClient();
  return moodBoardHostsOnlyRefusalWith(supabase as unknown as MoodBoardRpcClient, eventId);
}

/**
 * Who hosts this event, or runs it for the hosts: the couple, a co-host, a parent, and a coordinator while the hosts' switch
 * is on. The signed-in person's id, or null for everybody else. This is the answer to use in front of anything the hosts
 * keep; a seat that was given ONE part asks {@link mayLookAtPart} or {@link mayChangePart} about that part.
 */
export async function getHostUserId(eventId: string): Promise<string | null> {
  return (await hostSeat(eventId)).userId;
}

/** The person behind a seat, or null. `unread`: null because a check did not answer, not because it said no. */
type SeatAnswer = { userId: string | null; unread: boolean };

async function hostSeat(eventId: string): Promise<SeatAnswer> {
  const seat = await actingSeat(eventId);
  if (seat.userId === null) return seat;
  const [refusal, supplier] = await Promise.all([
    limitedHelperRefusal(eventId, null),
    gateClient().then((c) => c.rpc('supplier_proposes_only', { p_event_id: eventId })),
  ]);
  if (supplier.error) logQueryError('host-gate/supplier_proposes_only', supplier.error, { event_id: eventId });
  // Unlike an action, a door has nothing behind it: a check that did not answer keeps it shut.
  if (refusal === null && !supplier.error && supplier.data !== true) return { userId: seat.userId, unread: false };
  return { userId: null, unread: refusal === LIMITED_HELPER_CHECK_FAILED || Boolean(supplier.error) };
}

/** How far one part is open to the signed-in person: a host has all of it, any other seat what the database answers. */
async function partLevel(eventId: string, part: DelegateArea): Promise<'view' | 'edit' | null> {
  return (await partAnswer(eventId, part)).level;
}

async function partAnswer(eventId: string, part: DelegateArea): Promise<{ level: 'view' | 'edit' | null; unread: boolean }> {
  const host = await hostSeat(eventId);
  if (host.userId !== null) return { level: 'edit', unread: false };
  const { data, error } = await (await gateClient()).rpc('moderator_area_level', { p_event_id: eventId, p_area: part });
  if (error) {
    logQueryError('host-gate/moderator_area_level', error, { event_id: eventId, part });
    return { level: null, unread: true };
  }
  return { level: data === 'view' || data === 'edit' ? data : null, unread: host.unread };
}

/** May the signed-in person look at this part of the event? A read that failed does not open it. */
export async function mayLookAtPart(eventId: string, part: DelegateArea): Promise<boolean> {
  return (await partLevel(eventId, part)) !== null;
}

/** May the signed-in person change this part of the event? A read that failed does not open it. */
export async function mayChangePart(eventId: string, part: DelegateArea): Promise<boolean> {
  return (await partLevel(eventId, part)) === 'edit';
}

/**
 * May somebody who does not host this event put a shop on its suppliers list? A helper the hosts gave Edit on the
 * suppliers may. A supplier may not, whatever seat they were let in on, their own shop included. `say` is what the person
 * reads; null = they have no seat here at all. A check that did not answer is a no.
 */
export async function mayAddToSuppliers(eventId: string, userId: string): Promise<{ may: true } | { may: false; say: string | null }> {
  const refusal = await limitedHelperRefusal(eventId, 'vendors');
  if (refusal) return { may: false, say: refusal };
  if (!(await mayChangePart(eventId, 'vendors'))) return { may: false, say: null };
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const { data, error } = await createAdminClient().rpc('seat_is_a_suppliers', { p_event_id: eventId, p_user_id: userId });
  if (error) {
    logQueryError('host-gate/seat_is_a_suppliers', error, { event_id: eventId });
    return { may: false, say: LIMITED_HELPER_CHECK_FAILED };
  }
  return data === false ? { may: true } : { may: false, say: supplierProposesRefusal('vendors') };
}

/**
 * The same question for a screen that is running something and must not close on a check that did not answer: a "no" and
 * "not checked" are told apart. Anything that writes keeps asking {@link mayChangePart}.
 */
export async function readMayChangePart(eventId: string, part: DelegateArea): Promise<'yes' | 'no' | 'unread'> {
  const { level, unread } = await partAnswer(eventId, part);
  return level === 'edit' ? 'yes' : unread ? 'unread' : 'no';
}

/**
 * An ACTING SEAT: signed in with an accepted seat on this event that is not view-only, or the older couple row. Null for
 * anybody else; no session at all goes to `/login`.
 *
 * ⚠ It does NOT say that the person hosts the event or which part they hold — a supplier with one part passes it. Ask the
 * part first (`refuseLimitedHelper`, `limitedHelperRefusal`); for a door of its own use {@link getHostUserId},
 * {@link mayLookAtPart} or {@link mayChangePart}.
 */
export async function getActingSeatUserId(eventId: string): Promise<string | null> {
  return (await actingSeat(eventId)).userId;
}

async function actingSeat(eventId: string): Promise<SeatAnswer> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (!user) {
    /* 🔑 "No user" because the CHECK failed (Supabase unreachable, 5xx, 429)
       is NOT "signed out" — the cookie is intact. Throw a retryable error the
       caller shows in place; only a real absence of a session goes to sign-in
       (`lib/auth-read.ts`, owner's live report 2026-09-29). */
    if (authReadFailed(error)) throw new Error(AUTH_READ_FAILED_MESSAGE);
    redirect('/login');
  }

  // Source 1 — event_moderators (canonical going forward · iteration 0048 V1).
  const { data: moderator, error: moderatorError } = await supabase
    .from('event_moderators')
    .select('moderator_id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .not('accepted_at', 'is', null)
    .neq('role_subtype', 'viewer') // a limited helper views, never edits (owner 2026-09-28)
    .is('removed_at', null)
    .maybeSingle();
  if (moderator) return { userId: user.id, unread: false };

  // Source 2 — event_members couple row (V1 backwards-compat).
  const { data: legacy, error: legacyError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (legacy && (legacy as { member_type: string }).member_type === 'couple') {
    return { userId: user.id, unread: false };
  }

  return { userId: null, unread: Boolean(moderatorError || legacyError) };
}

/**
 * The acting seat, REDIRECT variant (site-chrome / our-photos / hero-photo behavior):
 * non-hosts are sent to `/dashboard`. Returns the user id. Ask the part first.
 */
export async function requireActingSeat(eventId: string): Promise<string> {
  const userId = await getActingSeatUserId(eventId);
  if (userId === null) redirect('/dashboard');
  return userId;
}

/**
 * The acting seat, THROW variant (widgets / privacy behavior): non-hosts raise a
 * `Forbidden` error. `message` preserves each caller's original wording.
 * Returns the user id. Ask the part first.
 */
export async function requireActingSeatOrThrow(
  eventId: string,
  message = 'Forbidden — only current hosts can edit this event.',
): Promise<string> {
  const userId = await getActingSeatUserId(eventId);
  if (userId === null) throw new Error(message);
  return userId;
}
