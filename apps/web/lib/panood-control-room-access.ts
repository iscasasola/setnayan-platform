import { mayChangePart, readMayChangePart } from '@/lib/host-gate';
import { authReadFailed } from '@/lib/auth-read';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createClient } from '@/lib/supabase/server';

/**
 * Is this event's control room shut for the signed-in seat? To a seat that holds parts only (`seat_closed_event_ids`, the
 * rule its own tables ask), and to a helper whose Memories the hosts turned Off. Both gates below stand in front of
 * server-role reads, so an unread answer counts as shut.
 */
async function controlRoomIsShut(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string): Promise<boolean> {
  return (await readShut(supabase, eventId)) !== 'no';
}

async function readShut(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string): Promise<RoomAnswer> {
  const answers = await Promise.all([
    supabase.rpc('seat_closed_event_ids', { p_area: null }),
    supabase.rpc('helper_off_event_ids', { p_area: 'photos' }),
  ]);
  const shut = answers.some(({ data }) => ((data ?? []) as string[]).includes(eventId));
  if (shut) return 'yes';
  const failed = answers.find(({ error }) => error)?.error;
  if (!failed) return 'no';
  console.error('[supabase-error] lib/panood-control-room-access.ts · controlRoomIsShut', failed);
  return 'unread';
}

/**
 * Authorization boundary for the Live Studio control room and every surface that
 * mirrors its video (today: the OBS program-output pop-out).
 *
 * A control-room member is a moderator (the couple, or a coordinator who accepted
 * an invite and hasn't been removed) or a legacy `event_members.member_type =
 * 'couple'` row. This is a day-of OPERATOR gate, not a viewer gate — guests watch
 * on the public live page, never here.
 *
 * Extracted from broadcast/page.tsx so the pop-out cannot drift into being a
 * softer door to the same feed: both routes must gate identically.
 */
export async function requirePanoodControlRoomMember(
  eventId: string,
  userId: string,
): Promise<boolean> {
  const supabase = await createClient();
  if (await controlRoomIsShut(supabase, eventId)) return false;

  const { data: moderator } = await supabase
    .from('event_moderators')
    .select('moderator_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .not('accepted_at', 'is', null)
    .neq('role_subtype', 'viewer') // a limited helper views, never edits (owner 2026-09-28)
    .is('removed_at', null)
    .maybeSingle();
  if (moderator) return true;

  const { data: legacy } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .maybeSingle();
  return legacy?.member_type === 'couple';
}

/**
 * The UNIFIED Live Studio controller's host gate (Wave 4).
 *
 * Same two sources as above, plus a legacy `coordinator` — and that difference is
 * deliberate, not drift. It matches TWO things this surface must agree with:
 *
 *   • `live_studio_roam_zones` RLS, which is `member_type IN ('couple','coordinator')`
 *     (migration 20270919193341). A coordinator can already read and write the
 *     channels under their own session, so a page gate that excluded them would
 *     lock them out of rows the database hands them.
 *   • the controller's own server actions (setup/actions.ts → requireActingSeat),
 *     which have always accepted a coordinator. A page stricter than its own POST
 *     handlers means a coordinator can submit a form and then be bounced off the
 *     screen that submitted it.
 *
 * Extracted because Wave 4 needs the SAME predicate on the page as in the actions:
 * the page reads camera SEAT rows through the service-role client (their RLS is
 * control-room-only and does not cover a moderator), so the membership check is the
 * only thing standing in front of that read. It must not be able to drift from the
 * gate on the writes.
 *
 * Returns a boolean; the caller decides what forbidden means.
 */
export async function isLiveStudioSetupHost(
  eventId: string,
  userId: string,
): Promise<boolean> {
  return (await readLiveStudioSeat(eventId, userId)) === 'yes';
}

/** Yes, no, or the check did not answer. Only a screen that is already open may treat the last one as "carry on". */
export type RoomAnswer = 'yes' | 'no' | 'unread';

/** {@link isLiveStudioSetupHost} with "not checked" told apart from "no", for the control room's own page. */
export async function readLiveStudioSeat(eventId: string, userId: string): Promise<RoomAnswer> {
  const supabase = await createClient();
  const shut = await readShut(supabase, eventId);
  if (shut !== 'no') return shut === 'yes' ? 'no' : 'unread';

  const { data: moderator, error: moderatorError } = await supabase
    .from('event_moderators')
    .select('moderator_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .not('accepted_at', 'is', null)
    .neq('role_subtype', 'viewer') // a limited helper views, never edits (owner 2026-09-28)
    .is('removed_at', null)
    .maybeSingle();
  if (moderator) return 'yes';

  const { data: legacy, error: legacyError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .maybeSingle();
  const type = (legacy as { member_type?: string } | null)?.member_type;
  if (type === 'couple' || type === 'coordinator') return 'yes';
  if (!moderatorError && !legacyError) return 'no';
  console.error('[supabase-error] lib/panood-control-room-access.ts · readLiveStudioSeat', moderatorError ?? legacyError);
  return 'unread';
}

/**
 * May this open control room be drawn again? Its heartbeat asks this first, so a moment without an answer leaves the
 * screen, and the show on it, as they are.
 */
export async function readControlRoom(eventId: string): Promise<RoomAnswer> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (!user) {
    if (!authReadFailed(authError)) return 'no';
    logQueryError('panood-control-room-access/readControlRoom.user', authError, { event_id: eventId });
    return 'unread';
  }
  const { data: event, error } = await supabase.from('events').select('event_id').eq('event_id', eventId).maybeSingle();
  if (error) {
    logQueryError('panood-control-room-access/readControlRoom.event', error, { event_id: eventId });
    return 'unread';
  }
  return event ? readLiveStudioSeat(eventId, user.id) : 'no';
}

/**
 * May this person run the broadcast: start it, end it, cut, add a camera or a screen? Whoever may open the control room
 * and may also change Photos & memories: the hosts, a coordinator while the hosts' switch is on, and a helper set to
 * Edit. A helper set to View looks at the control room and changes nothing in it.
 */
export async function mayRunLiveStudio(eventId: string, userId: string): Promise<boolean> {
  const [opens, changes] = await Promise.all([isLiveStudioSetupHost(eventId, userId), mayChangePart(eventId, 'photos')]);
  return opens && changes;
}

/** {@link mayRunLiveStudio} with "not checked" told apart from "no", for the control room's own page and its presses. */
export async function readMayRunLiveStudio(eventId: string, userId: string): Promise<RoomAnswer> {
  const [opens, changes] = await Promise.all([readLiveStudioSeat(eventId, userId), readMayChangePart(eventId, 'photos')]);
  if (opens === 'no' || changes === 'no') return 'no';
  return opens === 'yes' && changes === 'yes' ? 'yes' : 'unread';
}
