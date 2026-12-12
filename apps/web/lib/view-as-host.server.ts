import 'server-only';

import { createClient as createSupabaseJsClient } from '@supabase/supabase-js';
import type { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { encryptToken } from '@/lib/encryption';
import { emitNotification } from '@/lib/notification-emit';
import { routes } from '@/lib/routes';
import {
  VIEW_AS_HOST_AREA,
  VIEW_AS_HOST_COOKIE,
  VIEW_AS_HOST_MARK_COOKIE,
  VIEW_AS_HOST_ENDED,
  VIEW_AS_HOST_MINUTES,
  VIEW_AS_HOST_MS,
  VIEW_AS_HOST_STARTED,
  viewAsHostHostNotice,
  type ViewAsHostErrorKey,
  type ViewAsHostGrant,
  type ViewAsHostReason,
} from '@/lib/view-as-host';

// The two pieces lib/supabase/server.ts needs on every request live in lib/view-as-host-session.server.ts, so the
// pages it serves never reach this file's notifications (push, email) or admin writes. Re-exported for the routes.
export { hostSessionClient, openViewAsHostGrant } from '@/lib/view-as-host-session.server';

/**
 * 👁 VIEW AS HOST — the server half. See lib/view-as-host.ts for the rulings.
 *
 * Step 1 of the build: the session swap only. Nothing in the app sets the cookie
 * yet, so this is inert until the start sheet lands WITH the save block (step 2).
 */

/** Seal a grant for the cookie. */
export function sealViewAsHostGrant(grant: ViewAsHostGrant): string {
  return encryptToken(JSON.stringify(grant));
}

/**
 * Open a session AS THE HOST, on the server. The service role mints a one-time
 * sign-in token (the same `generateLink` the recovery mail uses) and it is
 * redeemed here, never mailed and never shown. The host's account records a
 * sign-in at this moment; the owner accepted that on 12 Dec 2026, and both
 * hosts are emailed when viewing starts.
 */
export async function mintViewAsHostGrant(input: {
  adminUserId: string;
  eventId: string;
  hostUserId: string;
  nowMs?: number;
}): Promise<{ ok: true; grant: ViewAsHostGrant } | { ok: false; error: string }> {
  const admin = createAdminClient();
  const { data: hostUser, error: userErr } = await admin.auth.admin.getUserById(input.hostUserId);
  const email = hostUser?.user?.email;
  if (userErr || !email) return { ok: false, error: 'The host’s account could not be read.' };

  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link?.properties?.hashed_token;
  if (linkErr || !tokenHash) return { ok: false, error: 'A host session could not be opened.' };

  // A bare client with no storage: the session it returns is ours to seal, never a cookie of its own.
  const anon = createSupabaseJsClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
  const { data: verified, error: otpErr } = await anon.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
  const session = verified?.session;
  if (otpErr || !session || session.user.id !== input.hostUserId) {
    return { ok: false, error: 'A host session could not be opened.' };
  }

  const nowMs = input.nowMs ?? Date.now();
  return {
    ok: true,
    grant: {
      v: 1,
      adminUserId: input.adminUserId,
      eventId: input.eventId,
      hostUserId: input.hostUserId,
      startedAt: nowMs,
      expiresAt: nowMs + VIEW_AS_HOST_MS,
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
    },
  };
}

/** End the host session the grant opened, so its tokens stop working at once. */
export async function revokeViewAsHostGrant(grant: ViewAsHostGrant): Promise<boolean> {
  try {
    const { error } = await createAdminClient().auth.admin.signOut(grant.accessToken, 'local');
    if (error) console.error('[view-as-host] could not revoke the host session:', error.message);
    return !error;
  } catch (e) {
    console.error('[view-as-host] revoke threw:', e);
    return false;
  }
}

/* ── Step 4 · start and end ─────────────────────────────────────────────── */

/** One admin_audit_log row. Never fatal: viewing still starts or ends, and a failed write is logged. */
async function writeViewAsHostAudit(row: {
  action: typeof VIEW_AS_HOST_STARTED | typeof VIEW_AS_HOST_ENDED;
  adminUserId: string;
  eventId: string;
  metadata: Record<string, unknown>;
}): Promise<void> {
  try {
    const { error } = await createAdminClient().from('admin_audit_log').insert({
      action: row.action,
      target_table: 'events',
      target_id: row.eventId,
      actor_user_id: row.adminUserId,
      area: VIEW_AS_HOST_AREA,
      metadata: { event_id: row.eventId, ...row.metadata },
    });
    if (error) console.error(`[view-as-host] audit write failed (${row.action}) for ${row.eventId}: ${error.message}`);
  } catch (e) {
    console.error(`[view-as-host] audit write threw (${row.action}) for ${row.eventId}:`, e);
  }
}

/**
 * The host whose session is opened: the first host to join the event. Viewing shows that event's own pages, which
 * every host of the event shares, so which host is used changes nothing on screen.
 */
async function firstHostOf(eventId: string): Promise<{ ok: true; hostUserId: string } | { ok: false; error: ViewAsHostErrorKey }> {
  const { data, error } = await createAdminClient()
    .from('event_members')
    .select('user_id')
    .eq('event_id', eventId)
    .eq('member_type', 'couple')
    .order('joined_at', { ascending: true })
    .limit(1);
  if (error) {
    console.error(`[view-as-host] host read failed for ${eventId}: ${error.message}`);
    return { ok: false, error: 'hosts_unread' };
  }
  const hostUserId = (data?.[0]?.user_id as string | undefined) ?? null;
  return hostUserId ? { ok: true, hostUserId } : { ok: false, error: 'no_host' };
}

/** Start: open the host's session, seal it, and log who, which event and why. */
export async function startViewAsHost(input: {
  adminUserId: string;
  eventId: string;
  reason: ViewAsHostReason;
}): Promise<{ ok: true; sealed: string; grant: ViewAsHostGrant } | { ok: false; error: ViewAsHostErrorKey }> {
  const host = await firstHostOf(input.eventId);
  if (!host.ok) return host;
  const minted = await mintViewAsHostGrant({
    adminUserId: input.adminUserId,
    eventId: input.eventId,
    hostUserId: host.hostUserId,
  });
  if (!minted.ok) return { ok: false, error: 'not_opened' };
  await writeViewAsHostAudit({
    action: VIEW_AS_HOST_STARTED,
    adminUserId: input.adminUserId,
    eventId: input.eventId,
    metadata: {
      reason: input.reason,
      host_user_id: host.hostUserId,
      expires_at: new Date(minted.grant.expiresAt).toISOString(),
    },
  });
  return { ok: true, sealed: sealViewAsHostGrant(minted.grant), grant: minted.grant };
}

/**
 * ✉ Tell EVERY host of the event (not only the one whose session is opened) that an admin is viewing, and why.
 * Run inside after(), so the admin's redirect never waits on email. Never throws: emitNotification fails soft, and a
 * host read that fails is logged. Returns how many hosts were sent the notice.
 */
export async function tellHostsViewAsHostStarted(input: {
  eventId: string;
  reason: ViewAsHostReason;
  atMs: number;
}): Promise<number> {
  try {
    const { data, error } = await createAdminClient()
      .from('event_members')
      .select('user_id')
      .eq('event_id', input.eventId)
      .eq('member_type', 'couple');
    if (error) {
      console.error(`[view-as-host] hosts not told for ${input.eventId}: ${error.message}`);
      return 0;
    }
    const hostIds = [...new Set((data ?? []).map((r) => r.user_id as string).filter(Boolean))];
    const { title, body } = viewAsHostHostNotice({ reason: input.reason, minutes: VIEW_AS_HOST_MINUTES, atMs: input.atMs });
    await Promise.all(
      hostIds.map((userId) =>
        emitNotification({
          userId,
          type: 'security_alert',
          title,
          body,
          relatedUrl: routes.dashboard.home(input.eventId),
        }),
      ),
    );
    return hostIds.length;
  } catch (e) {
    console.error(`[view-as-host] hosts not told for ${input.eventId}: ${e instanceof Error ? e.message : String(e)}`);
    return 0;
  }
}

/** End: close the host's session so its tokens stop working, and log it. */
export async function endViewAsHost(
  grant: ViewAsHostGrant,
  how: 'pressed_end' | 'timed_out',
  nowMs: number = Date.now(),
): Promise<void> {
  const revoked = await revokeViewAsHostGrant(grant);
  await writeViewAsHostAudit({
    action: VIEW_AS_HOST_ENDED,
    adminUserId: grant.adminUserId,
    eventId: grant.eventId,
    metadata: {
      how,
      host_user_id: grant.hostUserId,
      minutes: Math.max(0, Math.round((nowMs - grant.startedAt) / 60_000)),
      host_session_closed: revoked,
    },
  });
}

/** Both cookies gone, on any answer that ends or refuses a viewing. */
export function clearBoth(res: NextResponse): NextResponse {
  res.cookies.set(VIEW_AS_HOST_COOKIE, '', { path: '/', maxAge: 0 });
  res.cookies.set(VIEW_AS_HOST_MARK_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
