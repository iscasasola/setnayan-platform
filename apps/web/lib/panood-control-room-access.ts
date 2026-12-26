import { mayChangePart } from '@/lib/host-gate';
import { createClient } from '@/lib/supabase/server';

/**
 * Is this event's control room shut for the signed-in seat? To a seat that holds parts only (`seat_closed_event_ids`, the
 * rule its own tables ask), and to a helper whose Memories the hosts turned Off. Both gates below stand in front of
 * server-role reads, so an unread answer counts as shut.
 */
async function controlRoomIsShut(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string): Promise<boolean> {
  const answers = await Promise.all([
    supabase.rpc('seat_closed_event_ids', { p_area: null }),
    supabase.rpc('helper_off_event_ids', { p_area: 'photos' }),
  ]);
  return answers.some(({ data, error }) => {
    if (error) {
      console.error('[supabase-error] lib/panood-control-room-access.ts · controlRoomIsShut', error);
      return true;
    }
    return ((data ?? []) as string[]).includes(eventId);
  });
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
  const type = (legacy as { member_type?: string } | null)?.member_type;
  return type === 'couple' || type === 'coordinator';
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
