import 'server-only';

import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { isAuthCookieName } from '@/lib/hub-view-key';
import { PASS_POLL_MS, passIsOnTheList, readGuestSession, verifyActivePass } from '@/lib/guest-session';
import { canViewSlugEvent } from '@/lib/slug-access';
import { openToStrangers, type EventVisibility } from '@/lib/event-visibility';
import { wholeSlug } from '@/lib/whole-slug';
import { liveMediaVisibleTo } from '@/lib/site-body-plan';
import { resolveEffectiveVisibility } from '@/lib/launch-save-the-date';
import { notRemembered, rememberedLiveRead } from '@/lib/live-day-cache';

/**
 * 🚪 THE EVENT'S OWN DOOR, FOR A ROUTE THAT TAKES ITS ADDRESS (and the run of show, which takes its id), in one place: an event open to strangers (public / unlisted) answers everyone; a closed one answers a guest's pass whose
 * guest is still on the list (`passIsOnTheList`, asked once a minute), or whoever `canViewSlugEvent` lets onto its pages.
 *
 * 🧱 A BLOCK ANSWERS WHOM IT IS DRAWN FOR. A route behind one block of the page names it (`EventBlock`): on an event open
 * to strangers, a stranger's page may still not draw it, and then the stranger is asked for a pass like on a closed one.
 *   · `wall`   — never drawn for a stranger (`insideAllowed`, site-body.tsx): guests, hosts, coordinator, booked shops.
 *   · `stream` — a stranger's only when the couple opened the live media to everyone (`liveMediaVisibleTo`, the page's own).
 * The seat search and the 3D room name none: their pages open for anyone the event is open to (the QR in the hall).
 *
 *   · `in`     — with `open`: may the answer be kept in the shared edge cache? Only what a stranger may have.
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

export type EventBlock = 'wall' | 'stream';

type DoorFacts = { eventId: string; visibility: EventVisibility; liveMediaPublic: boolean };

async function doorFacts(key: string): Promise<DoorFacts | null> {
  const { data, error } = await createAdminClient()
    .from('events')
    .select('event_id, landing_page_visibility, scheduled_launch_at, live_media_public')
    .ilike('slug', wholeSlug(key))
    .maybeSingle();
  if (error) throw new Error(`event door: the event did not answer (${error.code ?? ''} ${error.message})`);
  if (!data) return notRemembered<DoorFacts | null>(null);
  return {
    eventId: data.event_id as string,
    visibility: resolveEffectiveVisibility(data as Parameters<typeof resolveEffectiveVisibility>[0]),
    liveMediaPublic: Boolean(data.live_media_public),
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

/**
 * ⏱ A "YES" TO A SIGNED-IN PHONE STANDS FOR ONE MINUTE, like a pass's (`PASS_POLL_MS`): `canViewSlugEvent` asks several
 * tables, and a phone on the wall asks every 25 seconds. Remembered on one server for the exact sign-in cookies that were
 * checked, this event and this question. Never a "no", never a read that failed; signing out or in again asks anew.
 */
const signedInYes = new Map<string, number>();
const SIGNED_IN_YES_MAX = 5_000;

async function signedInKey(cookiesNow: { name: string; value: string }[], eventId: string, visibility: EventVisibility): Promise<string | null> {
  const signIn = cookiesNow.filter((c) => isAuthCookieName(c.name)).map((c) => `${c.name}=${c.value}`).sort().join(';');
  if (!signIn) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(signIn));
  return `${eventId}:${visibility}:${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

function rememberSignedInYes(key: string): void {
  signedInYes.delete(key);
  signedInYes.set(key, Date.now() + PASS_POLL_MS);
  if (signedInYes.size > SIGNED_IN_YES_MAX) signedInYes.delete(signedInYes.keys().next().value as string);
}

/** Does a stranger's page draw this block, on an event open to strangers? */
function drawnForStrangers(block: EventBlock | undefined, liveMediaPublic: boolean): boolean {
  if (block === 'wall') return false;
  return block !== 'stream' || liveMediaVisibleTo('anonymous', liveMediaPublic);
}

export async function askTheEventsDoor(slug: string, block?: EventBlock): Promise<EventDoor> {
  const key = slug.toLowerCase();
  try {
    const facts = await rememberedLiveRead(`event-door-v2:${key}`, key, () => doorFacts(key));
    return facts ? await askTheDoorOf(facts, block) : { kind: 'no' };
  } catch (error) {
    console.error('[event door] the event did not answer', error);
    return { kind: 'unread' };
  }
}

/** The same door for a route that already holds the event (the run of show takes its id). */
export async function askTheDoorOf({ eventId, visibility, liveMediaPublic }: DoorFacts, block?: EventBlock): Promise<EventDoor> {
  try {
    const open = openToStrangers(visibility);
    if (open && drawnForStrangers(block, liveMediaPublic)) return { kind: 'in', eventId, open: true };

    const jar = await cookies();
    /** Whoever the event's pages let in without being a stranger: the closed event's own question. */
    const asked: EventVisibility = open ? 'private' : visibility;
    const signedIn = await signedInKey(jar.getAll(), eventId, asked);
    if (signedIn && (signedInYes.get(signedIn) ?? 0) > Date.now()) return { kind: 'in', eventId, open: false };
    const letIn = (): EventDoor => {
      if (signedIn) rememberSignedInYes(signedIn);
      return { kind: 'in', eventId, open: false };
    };
    const active = signedIn ? null : await verifyActivePass((name) => jar.get(name)?.value);
    const pass = active?.payload.event_id === eventId && active.expiresAtSeconds > Date.now() / 1000 ? active.payload : await readGuestSession({ eventId });
    if (pass?.event_id === eventId) {
      const listed = await passIsOnTheList(pass.guest_id, pass.qr_token);
      if (listed === 'unread') return { kind: 'unread' };
      if (listed === 'yes') return letIn();
    }
    if (await canViewSlugEvent(eventId, asked)) return letIn();
    if (!signedIn) return { kind: 'no' };
    return { kind: (await refusalIsCertain(eventId)) ? 'no' : 'unread' };
  } catch (error) {
    console.error('[event door] the door did not answer', error);
    return { kind: 'unread' };
  }
}
