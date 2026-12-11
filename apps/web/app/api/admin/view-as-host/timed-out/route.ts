/**
 * GET /api/admin/view-as-host/timed-out — 👁 a viewing whose time ran out (step 5).
 *
 * Middleware sends the first page load after the deadline here (lib/view-as-host.ts · viewAsHostTimedOut). The
 * sealed grant decides, never the readable marker: when the grant has really ended, the host's session is closed,
 * the end is logged as timed out, both cookies go, and the admin lands on the event's record with the reason. A
 * marker that claims an end the grant does not have is rewritten from the grant, so the request cannot loop.
 *
 * A GET that ends a session: the worst another site can do with it is end an admin's viewing early.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import {
  VIEW_AS_HOST_COOKIE,
  VIEW_AS_HOST_COOKIE_MAX_AGE_S,
  VIEW_AS_HOST_MARK_COOKIE,
  viewAsHostMarkValue,
} from '@/lib/view-as-host';
import { clearBoth, endViewAsHost, openViewAsHostGrant } from '@/lib/view-as-host.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest): Promise<NextResponse> {
  const grant = openViewAsHostGrant((await cookies()).get(VIEW_AS_HOST_COOKIE)?.value);
  if (!grant) return clearBoth(NextResponse.redirect(new URL('/admin', req.url), 303));

  const nowMs = Date.now();
  if (nowMs < grant.expiresAt) {
    const res = NextResponse.redirect(new URL(`/dashboard/${grant.eventId}`, req.url), 303);
    res.cookies.set(VIEW_AS_HOST_MARK_COOKIE, viewAsHostMarkValue(grant), {
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: VIEW_AS_HOST_COOKIE_MAX_AGE_S,
      httpOnly: false,
    });
    return res;
  }

  await endViewAsHost(grant, 'timed_out', nowMs);
  return clearBoth(
    NextResponse.redirect(new URL(`/admin/events/${grant.eventId}?view_as=timed_out#view-as`, req.url), 303),
  );
}
