import 'server-only';

import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isAuthCookieName } from '@/lib/hub-view-key';
import { passIsOnTheList, readGuestSession, verifyActivePass } from '@/lib/guest-session';
import { canViewSlugEvent } from '@/lib/slug-access';
import { openToStrangers, type EventVisibility } from '@/lib/event-visibility';
import { resolveEffectiveVisibility } from '@/lib/launch-save-the-date';
import { notRemembered, rememberedLiveRead } from '@/lib/live-day-cache';

/**
 * 🚪 THE EVENT'S OWN DOOR, FOR A ROUTE THAT TAKES ITS ADDRESS — the rule of `live-pulse` and the run of show, in one
 * place: an event open to strangers (public / unlisted) answers everyone; a closed one answers a guest's pass whose
 * guest is still on the list (`passIsOnTheList`, asked once a minute), or whoever `canViewSlugEvent` lets onto its pages.
 *
 *   · `in`     — with `open`: may the answer be kept in the shared edge cache? Only for an event open to strangers.
 *   · `no`     — no such event, or not for this person. The caller answers both alike.
 *   · `unread` — a read did not come back. The caller answers 503, so a phone asks again; never a refusal.
 *
 * 🪪 THE ACCOUNT OUTRANKS THE PASS, here as on the page: somebody SIGNED IN goes through `readGuestSession`, so a pass that
 * is another person's is set aside. Signed out, the pass's signature and its guest's row are the whole rule, and a phone
 * holding several events' passes is asked for this event's own.
 *
 * 🧯 The event's half (which event, how open) is remembered per address like every live answer, so a hall of phones is
 * one read per window. WHO IS ASKING is never remembered with it.
 *
 * `lib/every-address-route-asks-the-door.test.ts` holds every route that takes an address to it.
 */
export type EventDoor = { kind: 'in'; eventId: string; open: boolean } | { kind: 'no' } | { kind: 'unread' };

type DoorFacts = { eventId: string; visibility: EventVisibility } | null;

async function doorFacts(key: string): Promise<DoorFacts> {
  const { data, error } = await createAdminClient()
    .from('events')
    .select('event_id, landing_page_visibility, scheduled_launch_at')
    .ilike('slug', key)
    .maybeSingle();
  if (error) throw new Error(`event door: the event did not answer (${error.code ?? ''} ${error.message})`);
  if (!data) return notRemembered<DoorFacts>(null);
  return {
    eventId: data.event_id as string,
    visibility: resolveEffectiveVisibility(data as Parameters<typeof resolveEffectiveVisibility>[0]),
  };
}

/**
 * A "no" to somebody SIGNED IN is given only when the reads it rests on came back. `canViewSlugEvent` folds a failed
 * read into "no", which is right for a page (it is opened again) and wrong for a screen that stops asking for good.
 */
async function refusalIsCertain(eventId: string): Promise<boolean> {
  const { data, error } = await (await createClient()).auth.getUser();
  if (error) return error.name === 'AuthSessionMissingError' || (error.status !== undefined && error.status >= 400 && error.status < 500);
  if (!data.user) return true;
  const admin = createAdminClient();
  const me = data.user.id;
  const reads = await Promise.all([
    admin.from('event_members').select('event_id').eq('event_id', eventId).eq('user_id', me).limit(1),
    admin.from('event_moderators').select('event_id').eq('event_id', eventId).eq('user_id', me).limit(1),
    admin.from('vendor_team_members').select('vendor_profile_id').eq('user_id', me).limit(1),
    admin.from('people').select('person_id').eq('claimed_by_user_id', me).limit(1),
  ]);
  return reads.every((r) => !r.error);
}

export async function askTheEventsDoor(slug: string): Promise<EventDoor> {
  const key = slug.toLowerCase();
  try {
    const facts = await rememberedLiveRead(`event-door-v1:${key}`, key, () => doorFacts(key));
    if (!facts) return { kind: 'no' };
    const { eventId, visibility } = facts;
    if (openToStrangers(visibility)) return { kind: 'in', eventId, open: true };

    const jar = await cookies();
    const signedIn = jar.getAll().some((c) => isAuthCookieName(c.name));
    const active = signedIn ? null : await verifyActivePass((name) => jar.get(name)?.value);
    const pass = active?.payload.event_id === eventId && active.expiresAtSeconds > Date.now() / 1000 ? active.payload : await readGuestSession({ eventId });
    if (pass?.event_id === eventId) {
      const listed = await passIsOnTheList(pass.guest_id, pass.qr_token);
      if (listed === 'unread') return { kind: 'unread' };
      if (listed === 'yes') return { kind: 'in', eventId, open: false };
    }
    if (await canViewSlugEvent(eventId, visibility)) return { kind: 'in', eventId, open: false };
    if (!signedIn) return { kind: 'no' };
    return { kind: (await refusalIsCertain(eventId)) ? 'no' : 'unread' };
  } catch (error) {
    console.error('[event door] the door did not answer', error);
    return { kind: 'unread' };
  }
}
