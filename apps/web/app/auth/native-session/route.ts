import { NextResponse, type NextRequest } from 'next/server';
import { mintNativeLanding } from '@/lib/native-landing.server';
import { isSameSiteRequest } from '@/lib/native-oauth-plan';

/**
 * POST /auth/native-session — the phone app's Apple sheet hands over its session and gets the one-time landing marker
 * (lib/native-landing.server.ts says why this is a route under /auth and not a server action).
 *
 * 🔒 SAME SITE ONLY. A server action got this from Next; a route checks it itself: the browser's `Origin` must be this
 * site, and `Sec-Fetch-Site`, when the browser sends it, must say `same-origin`. Another site can never mint a marker
 * into a visitor's jar or plant its own session there. Never cached.
 */
export async function POST(request: NextRequest) {
  if (
    !isSameSiteRequest({
      origin: request.headers.get('origin'),
      fetchSite: request.headers.get('sec-fetch-site'),
      self: [request.nextUrl.origin, ...(request.headers.get('host') ? [`https://${request.headers.get('host')}`] : [])],
    })
  ) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403, headers: { 'cache-control': 'no-store' } });
  }
  let input: unknown = null;
  try {
    input = await request.json();
  } catch {
    input = null;
  }
  const { marker } = await mintNativeLanding(
    input && typeof input === 'object' ? (input as { appleAuthorizationCode?: unknown; session?: unknown }) : undefined,
  );
  return NextResponse.json({ marker }, { headers: { 'cache-control': 'no-store' } });
}
