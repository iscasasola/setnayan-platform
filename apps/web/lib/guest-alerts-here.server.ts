/**
 * 🔕 THIS PHONE'S GUEST ALERTS END WITH THE SIGN-OUT (27 Dec 2026). The alerts belong to a browser, not to a guest
 * (`guest_push_subscriptions.endpoint`), and a phone is lent. The one row this browser holds is remembered in a cookie no
 * script reads — the endpoint is a long secret address, so the cookie names that row and nobody else's — and the row goes
 * when the guest signs out, when the account signs out, and when another guest of the same event opens their invitation
 * here. A delete that fails keeps the cookie; the page asks again on the next visit (`end-alerts-later.tsx`), which is
 * also how a sign-out pressed with no signal ends them. The guest's other phones are not touched.
 */
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';

export const GUEST_ALERTS_COOKIE = 'setnayan_guest_alerts';
const KEEP_SECONDS = 400 * 24 * 60 * 60;
const COOKIE = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };

type Held = { eventId: string; guestId: string; endpoint: string };

function heldFrom(value: string | undefined): Held | null {
  const [eventId, guestId, ...rest] = (value ?? '').split(' ');
  const endpoint = rest.join(' ');
  return eventId && guestId && endpoint ? { eventId, guestId, endpoint } : null;
}

/** The row was saved for this browser. */
export async function rememberAlertsHere(held: Held): Promise<void> {
  (await cookies()).set({ name: GUEST_ALERTS_COOKIE, value: `${held.eventId} ${held.guestId} ${held.endpoint}`, ...COOKIE, maxAge: KEEP_SECONDS });
}

type Jar = { get: (name: string) => { value: string } | undefined; delete: (name: string) => unknown };
type On = { jar: () => Promise<Jar>; remove: (held: Held) => Promise<unknown> };
const REAL: On = {
  jar: cookies,
  remove: async (held) =>
    (await createAdminClient().from('guest_push_subscriptions').delete().eq('endpoint', held.endpoint).eq('event_id', held.eventId)).error,
};

/**
 * End this browser's alerts: for `eventId`, or for any event when none is given; not when they are `keepFor`'s own.
 * True when none are left to end. Never throws — a sign-out is never held up by it.
 */
export async function endAlertsHere(scope: { eventId?: string | null; keepFor?: string } = {}, on: On = REAL): Promise<boolean> {
  try {
    const jar = await on.jar();
    const held = heldFrom(jar.get(GUEST_ALERTS_COOKIE)?.value);
    if (!held || (scope.eventId && scope.eventId !== held.eventId) || scope.keepFor === held.guestId) return true;
    const error = await on.remove(held);
    if (error) {
      console.error('[supabase-error] lib/guest-alerts-here.server.ts · from:guest_push_subscriptions.delete', error);
      return false;
    }
    jar.delete(GUEST_ALERTS_COOKIE);
    return true;
  } catch {
    return false;
  }
}
