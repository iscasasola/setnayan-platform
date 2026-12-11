/**
 * POST /api/admin/view-as-host — 👁 start or end viewing an event as its host (lib/view-as-host.ts).
 *
 * A route, not a server action, on purpose:
 *  - End is pressed on a HOST page while viewing, and the save block (middleware) refuses every write there except
 *    under /admin and /api/admin. A server action posts to the page it sits on, so it could never end it.
 *  - It spends no server-action slot (the budget is one short of full).
 *
 * Form body: `intent=start` with `event_id` and a tapped `reason`, or `intent=end`. Same-origin only.
 * Start needs Help & messages · basic. End needs only the cookie: whoever holds it can always let go.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { adminCanRefusal } from '@/lib/admin/can.server';
import { requireAdminAction } from '@/lib/admin/require-admin';
import {
  VIEW_AS_HOST_AREA,
  VIEW_AS_HOST_COOKIE,
  VIEW_AS_HOST_LEVEL,
  VIEW_AS_HOST_MARK_COOKIE,
  VIEW_AS_HOST_MS,
  cleanViewAsHostReason,
  viewAsHostIntent,
  viewAsHostSameOrigin,
  type ViewAsHostErrorKey,
} from '@/lib/view-as-host';
import { endViewAsHost, openViewAsHostGrant, startViewAsHost } from '@/lib/view-as-host.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const recordUrl = (req: NextRequest, eventId: string, key: string) =>
  new URL(`/admin/events/${eventId}?view_as=${key}#view-as`, req.url);

function clearBoth(res: NextResponse): NextResponse {
  res.cookies.set(VIEW_AS_HOST_COOKIE, '', { path: '/', maxAge: 0 });
  res.cookies.set(VIEW_AS_HOST_MARK_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!viewAsHostSameOrigin(req.headers.get('origin'), req.nextUrl.host)) {
    return NextResponse.json({ error: 'Refused.' }, { status: 403 });
  }
  const form = await req.formData();
  const intent = viewAsHostIntent(form.get('intent'));
  const jar = await cookies();
  const held = openViewAsHostGrant(jar.get(VIEW_AS_HOST_COOKIE)?.value);

  if (intent === 'end') {
    // Always lets go, even of a grant that will not open: the cookies are cleared either way.
    if (held) await endViewAsHost(held, 'pressed_end');
    const back = held ? recordUrl(req, held.eventId, 'ended') : new URL('/admin', req.url);
    return clearBoth(NextResponse.redirect(back, 303));
  }
  if (intent !== 'start') return NextResponse.json({ error: 'Unknown intent.' }, { status: 400 });

  const eventId = String(form.get('event_id') ?? '');
  if (!UUID_RE.test(eventId)) return NextResponse.json({ error: 'Unknown event.' }, { status: 400 });

  const { userId: adminUserId } = await requireAdminAction();
  const fail = (key: ViewAsHostErrorKey) => NextResponse.redirect(recordUrl(req, eventId, key), 303);
  if (await adminCanRefusal(VIEW_AS_HOST_AREA, VIEW_AS_HOST_LEVEL)) return fail('refused');
  const reason = cleanViewAsHostReason(form.get('reason'));
  if (!reason) return fail('no_reason');

  // One viewing at a time: a session still held from before is closed first, never left open.
  if (held) await endViewAsHost(held, 'pressed_end');

  const started = await startViewAsHost({ adminUserId, eventId, reason });
  if (!started.ok) return clearBoth(fail(started.error));

  const res = NextResponse.redirect(new URL(`/dashboard/${eventId}`, req.url), 303);
  const base = {
    path: '/',
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    maxAge: Math.floor(VIEW_AS_HOST_MS / 1000),
  };
  res.cookies.set(VIEW_AS_HOST_COOKIE, started.sealed, { ...base, httpOnly: true });
  // Readable by the browser on purpose (lib/view-as-host.ts · viewingAsHostInBrowser): it holds only the event id.
  res.cookies.set(VIEW_AS_HOST_MARK_COOKIE, eventId, { ...base, httpOnly: false });
  return res;
}
