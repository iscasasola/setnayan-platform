import { stateFrom } from '@/lib/oauth-app-return';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  buildDriveAuthorizeUrl,
  generateDriveStateToken,
  getDriveOAuthConfig,
} from '@/lib/papic-drive';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { mayOnProfile } from '@/lib/vendor-role';
import {
  SHOP_DRIVE_BACK_COOKIE,
  SUPPLIER_DRIVE_PROVIDER,
  shopDriveBackPath,
  withParam,
} from '@/lib/supplier-drive-copy';

// Iteration 0012 Papic — Google Drive OAuth start.
//
// GET /api/oauth/drive/start?event_id=<uuid>
//
// 1. Verifies the caller is signed in and is a couple on this event.
// 2. Checks GOOGLE_DRIVE_OAUTH_* env vars. If unset, returns 503 with a
//    structured payload — the calling page surfaces a "coming soon"
//    placeholder under the "Use my Google Drive only" radio option
//    instead of the live Connect button. The Setnayan-storage radio
//    remains fully functional. This is the graceful-fallback rule from
//    the 2026-05-16 V1 scope expansion: the feature ships safe before
//    the owner finishes Google Cloud setup.
// 3. Generates a random CSRF state token + inserts a row into
//    public.oauth_state (provider='drive').
// 4. 302 redirects to Google's authorize endpoint with offline access +
//    forced consent so we always get a fresh refresh_token.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const eventId = req.nextUrl.searchParams.get('event_id');
  if (!eventId) {
    return NextResponse.json({ error: 'event_id required' }, { status: 400 });
  }

  // --- Auth check: signed-in user + couple membership on the event ---
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  // ☁️ ?for=shop — a SUPPLIER connecting the shop's own Drive to copy an event's files into it (owner 2026-11-22,
  // "Copy this event to Google Drive"). Same consent, scope (drive.file) and callback; the grant belongs to the shop.
  if (req.nextUrl.searchParams.get('for') === 'shop') {
    return startShopDrive(req, { eventId, userId: user.id, supabase });
  }

  const { data: membership } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership || membership.member_type !== 'couple') {
    return NextResponse.json(
      { error: 'Only the couple can connect Google Drive for this event' },
      { status: 403 },
    );
  }

  // --- Graceful fallback: 503 when GOOGLE_DRIVE_OAUTH_* env vars missing ---
  const config = await getDriveOAuthConfig();
  if (!config.ready) {
    return NextResponse.json(
      {
        error: 'drive_oauth_not_configured',
        message:
          'Setnayan admin setup is still in progress. Check back soon.',
        missing: config.missing,
      },
      { status: 503 },
    );
  }

  // --- CSRF: persist a single-use state nonce via service role ---
  // Service role is used because oauth_state has no couple-write policy —
  // tokens never appear in browser-visible RLS scope.
  // ?slot=overflow (or slot=2) → the couple is connecting their SECOND Drive for
  // overflow when Drive #1 fills (owner 2026-07-11). Same drive.file scope + OAuth
  // client; it just writes a separate provider='drive_overflow' grant. Must be a
  // DIFFERENT Google account than Drive #1, so always force the account chooser.
  const slot = req.nextUrl.searchParams.get('slot');
  const isOverflow = slot === 'overflow' || slot === '2';
  const provider = isOverflow ? 'drive_overflow' : 'drive';

  const state = stateFrom(req, generateDriveStateToken());
  const admin = createAdminClient();
  const { error: stateError } = await admin.from('oauth_state').insert({
    state_token: state,
    event_id: eventId,
    provider,
    initiated_by: user.id,
  });
  if (stateError) {
    return NextResponse.json(
      { error: `Could not persist OAuth state: ${stateError.message}` },
      { status: 500 },
    );
  }

  const authorizeUrl = buildDriveAuthorizeUrl({
    clientId: config.clientId,
    redirectUri: config.redirectUri,
    state,
    // ?switch=1 → the couple is changing which Google account holds the Drive
    // copy; force the account chooser so they can actually pick a different one.
    // The overflow (2nd Drive) ALWAYS forces it — it must be a different account.
    forceAccountChooser:
      isOverflow || req.nextUrl.searchParams.get('switch') === '1',
  });

  return NextResponse.redirect(authorizeUrl);
}

/**
 * ☁️ The shop's own Drive: the signed-in person's shop (resolved from the session, never from the URL) gets a
 * single-use state row tagged 'drive_supplier'. `event_id` is the event they pressed Copy on; `back` (a supplier-console
 * path only) rides in a 10-minute cookie so the callback returns them to the same row.
 */
async function startShopDrive(
  req: NextRequest,
  ctx: { eventId: string; userId: string; supabase: Awaited<ReturnType<typeof createClient>> },
) {
  const back = shopDriveBackPath(req.nextUrl.searchParams.get('back'), ctx.eventId);
  const fail = (reason: string) => NextResponse.redirect(new URL(withParam(back, 'drive_error', reason), req.url));

  const profile = await fetchOwnVendorProfile(ctx.supabase, ctx.userId);
  if (!profile) return fail('not_a_supplier');
  // The shop's one Drive takes the files of every client, so it is connected by whoever has every client.
  if (!(await mayOnProfile(ctx.supabase, ctx.userId, profile.vendor_profile_id, 'all_clients'))) return fail('not_yours');

  const config = await getDriveOAuthConfig();
  if (!config.ready) return fail('not_configured');

  const state = stateFrom(req, generateDriveStateToken());
  const { error } = await createAdminClient().from('oauth_state').insert({
    state_token: state,
    event_id: ctx.eventId,
    provider: SUPPLIER_DRIVE_PROVIDER,
    vendor_profile_id: profile.vendor_profile_id,
    initiated_by: ctx.userId,
  });
  if (error) return fail('state_not_saved');

  const res = NextResponse.redirect(
    buildDriveAuthorizeUrl({
      clientId: config.clientId,
      redirectUri: config.redirectUri,
      state,
      forceAccountChooser: req.nextUrl.searchParams.get('switch') === '1',
    }),
  );
  res.cookies.set(SHOP_DRIVE_BACK_COOKIE, back, {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    path: '/api/oauth/drive',
    maxAge: 600,
  });
  return res;
}
