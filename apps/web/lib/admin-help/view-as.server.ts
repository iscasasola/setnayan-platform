import 'server-only';

import { revalidatePath } from 'next/cache';
import { cache } from 'react';
import { after } from 'next/server';

import { adminCanRefusal } from '@/lib/admin/can.server';
import { sendEmail } from '@/lib/email';
import { fetchAdminViewAsMinutes } from '@/lib/platform-settings';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';

import { cleanHelpReason, landOn, UUID_RE, type HelpOpResult } from './ops';
import {
  SUPPORT_SEAT_LABEL,
  SUPPORT_SEAT_REMOVAL,
  SUPPORT_SEAT_ROLE,
  VIEW_AS_ANCHOR,
  VIEW_AS_OPS,
  VIEW_AS_OTHER_REASON,
  isSessionLive,
  isViewAsKind,
  supportSeatPermissions,
  viewAsEmail,
  viewAsEndsAt,
  viewAsLandingPath,
  viewAsRecordPath,
  type ViewAsEndedHow,
  type ViewAsKind,
} from './view-as';

/**
 * 👁 The view-as ops of `adminFindAndHelp` (see `./ops.ts`, `./view-as.ts`): `viewas.start` and `viewas.end`.
 * Gate: Help & messages · basic. Each act re-reads the record it acts on, writes through the service role, says
 * "started"/"ended" only about a row that came back, and leaves ONE `admin_audit_log` row (area 'help').
 *
 * Plus the readers and the timeout stamp the running bar (admin layout) and the event layout use.
 */

type Admin = ReturnType<typeof createAdminClient>;

const AUDIT_AREA = 'help';
const SESSION_COLUMNS =
  'session_id, admin_user_id, kind, target_user_id, target_vendor_profile_id, target_event_id, moderator_id, reason, started_at, ends_at, ended_at, ended_how';

export type ViewAsSessionRow = {
  session_id: string;
  admin_user_id: string;
  kind: ViewAsKind;
  target_user_id: string | null;
  target_vendor_profile_id: string | null;
  target_event_id: string | null;
  moderator_id: string | null;
  reason: string;
  started_at: string;
  ends_at: string;
  ended_at: string | null;
  ended_how: ViewAsEndedHow | null;
};

export function sessionTargetId(row: Pick<ViewAsSessionRow, 'kind' | 'target_user_id' | 'target_vendor_profile_id' | 'target_event_id'>): string | null {
  return row.kind === 'person' ? row.target_user_id : row.kind === 'supplier' ? row.target_vendor_profile_id : row.target_event_id;
}

// ── the dispatcher's entry ──────────────────────────────────────────────────

export async function handleViewAsOp(op: string, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  if (op === VIEW_AS_OPS.start) return startViewAs(formData, adminUserId);
  if (op === VIEW_AS_OPS.end) return endViewAs(formData, adminUserId);
  return { to: '/admin/accounts?error=help_unknown_op' };
}

// ── start ───────────────────────────────────────────────────────────────────

type Target =
  | { kind: 'person'; id: string; name: string; emails: string[]; auditTable: 'users' }
  | { kind: 'supplier'; id: string; name: string; emails: string[]; auditTable: 'vendor_profiles' }
  | { kind: 'host'; id: string; name: string; emails: string[]; auditTable: 'events' };

/** The record and who is told. 'missing' / 'unread' are not the same thing and are said differently. */
async function readTarget(admin: Admin, kind: ViewAsKind, id: string): Promise<Target | 'missing' | 'unread' | 'no_owner'> {
  if (kind === 'person') {
    const { data, error } = await admin.from('users').select('user_id, display_name, email').eq('user_id', id).maybeSingle();
    if (error) {
      logQueryError('view-as: person', error);
      return 'unread';
    }
    if (!data) return 'missing';
    const u = data as { display_name: string | null; email: string | null };
    return { kind, id, name: u.display_name?.trim() || 'This person', emails: u.email ? [u.email] : [], auditTable: 'users' };
  }
  if (kind === 'supplier') {
    const { data, error } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id, business_name, user_id')
      .eq('vendor_profile_id', id)
      .maybeSingle();
    if (error) {
      logQueryError('view-as: shop', error);
      return 'unread';
    }
    if (!data) return 'missing';
    const shop = data as { business_name: string | null; user_id: string | null };
    if (!shop.user_id) return 'no_owner';
    const { data: owner, error: ownerError } = await admin.from('users').select('email').eq('user_id', shop.user_id).maybeSingle();
    if (ownerError) {
      logQueryError('view-as: shop owner', ownerError);
      return 'unread';
    }
    const email = (owner as { email: string | null } | null)?.email ?? null;
    return { kind, id, name: shop.business_name?.trim() || 'This shop', emails: email ? [email] : [], auditTable: 'vendor_profiles' };
  }
  const { data, error } = await admin.from('events').select('event_id, display_name').eq('event_id', id).maybeSingle();
  if (error) {
    logQueryError('view-as: event', error);
    return 'unread';
  }
  if (!data) return 'missing';
  const { data: hosts, error: hostsError } = await admin
    .from('event_members')
    .select('user_id')
    .eq('event_id', id)
    .eq('member_type', 'couple');
  if (hostsError) {
    logQueryError('view-as: event hosts', hostsError);
    return 'unread';
  }
  const hostIds = [...new Set(((hosts ?? []) as { user_id: string | null }[]).map((h) => h.user_id).filter((u): u is string => !!u))];
  let emails: string[] = [];
  if (hostIds.length > 0) {
    const { data: users, error: usersError } = await admin.from('users').select('email').in('user_id', hostIds);
    if (usersError) {
      logQueryError('view-as: host emails', usersError);
      return 'unread';
    }
    emails = ((users ?? []) as { email: string | null }[]).map((u) => u.email).filter((e): e is string => !!e);
  }
  const ev = data as { display_name: string | null };
  return { kind: 'host', id, name: ev.display_name?.trim() || 'This event', emails: [...new Set(emails)], auditTable: 'events' };
}

async function startViewAs(formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  const kindRaw = formData.get('kind');
  const targetRaw = formData.get('target_id');
  if (!isViewAsKind(kindRaw) || typeof targetRaw !== 'string' || !UUID_RE.test(targetRaw)) {
    return { to: '/admin/accounts?error=viewas_bad_request' };
  }
  const kind = kindRaw;
  const targetId = targetRaw.toLowerCase();
  const back = viewAsRecordPath(kind, targetId);
  const fail = (code: string) => landOn(back, 'error', code, {}, VIEW_AS_ANCHOR);

  const refusal = await adminCanRefusal('help', 'basic');
  if (refusal) return fail('viewas_refused');

  const picked = formData.get('reason');
  const reason = cleanHelpReason(picked === VIEW_AS_OTHER_REASON ? formData.get('reason_other') : picked);
  if (!reason) return fail('viewas_no_reason');

  const admin = createAdminClient();
  const minutesRead = await fetchAdminViewAsMinutes(admin);
  if (!minutesRead.read) return fail('viewas_minutes_unread');
  const minutes = minutesRead.minutes;

  const target = await readTarget(admin, kind, targetId);
  if (target === 'unread') return fail('viewas_target_unread');
  if (target === 'missing') return fail('viewas_target_missing');
  if (target === 'no_owner') return fail('viewas_no_owner');

  // One live session per admin: whatever is open ends first ('replaced', or 'timeout' when its time had already run).
  const now = new Date();
  const closed = await closeOpenSessionsOf(admin, adminUserId, 'replaced', now);
  if (closed === 'unread') return fail('viewas_failed');

  const endsAt = viewAsEndsAt(now, minutes);
  let moderatorId: string | null = null;
  if (kind === 'host') {
    const seat = await openSupportSeat(admin, targetId, adminUserId, endsAt, now);
    if (seat === 'member') return fail('viewas_already_on_event');
    if (seat === 'failed') return fail('viewas_seat_failed');
    moderatorId = seat;
  }

  const { data: inserted, error: insertError } = await admin
    .from('admin_view_as_sessions')
    .insert({
      admin_user_id: adminUserId,
      kind,
      target_user_id: kind === 'person' ? targetId : null,
      target_vendor_profile_id: kind === 'supplier' ? targetId : null,
      target_event_id: kind === 'host' ? targetId : null,
      moderator_id: moderatorId,
      reason,
      started_at: now.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .select('session_id')
    .maybeSingle();
  if (insertError || !inserted) {
    if (insertError) logQueryError('view-as: session insert', insertError);
    // The seat must not outlive a session that was never recorded.
    if (moderatorId) await removeSupportSeat(admin, moderatorId, 'replaced', now);
    return fail('viewas_failed');
  }
  const sessionId = (inserted as { session_id: string }).session_id;

  await audit(admin, {
    action: 'admin_view_as_start',
    targetTable: target.auditTable,
    targetId,
    adminUserId,
    reason,
    after: { session_id: sessionId, kind, ends_at: endsAt.toISOString(), minutes, moderator_id: moderatorId },
    metadata: { kind, session_id: sessionId, told: target.emails.length },
  });

  // Told by email, now — best-effort, after the answer. No link in it.
  const mail = viewAsEmail({ kind, subjectName: target.name, reason, minutes });
  after(async () => {
    for (const to of target.emails) {
      try {
        await sendEmail({ to, subject: mail.subject, text: mail.text });
      } catch (e) {
        console.error(`[view-as] email to the ${kind} failed (session ${sessionId}):`, e);
      }
    }
  });

  revalidatePath(back);
  if (kind === 'host') revalidatePath(`/dashboard/${targetId}`, 'layout');
  return { to: viewAsLandingPath(kind, targetId) };
}

/**
 * The support seat (host): the shipped LIMITED HELPER seat, born accepted, every area 'view', ending with the session.
 * `event_moderators` holds UNIQUE (event_id, user_id) — one seat row per person per event for life — so an admin who
 * viewed this event before REVIVES their old support seat instead of inserting a second. Any other row (a real
 * membership or a real seat, live or removed) is refused: support never overwrites a person's own history here.
 * Answers the seat's id, 'member' (refused) or 'failed'.
 */
async function openSupportSeat(admin: Admin, eventId: string, adminUserId: string, endsAt: Date, now: Date): Promise<string | 'member' | 'failed'> {
  const [memberRes, seatRes] = await Promise.all([
    admin.from('event_members').select('event_id').eq('event_id', eventId).eq('user_id', adminUserId).maybeSingle(),
    admin
      .from('event_moderators')
      .select('moderator_id, display_label, role_subtype, removed_at')
      .eq('event_id', eventId)
      .eq('user_id', adminUserId)
      .maybeSingle(),
  ]);
  if (memberRes.error || seatRes.error) {
    logQueryError('view-as: event membership', memberRes.error ?? seatRes.error);
    return 'failed';
  }
  const seat = seatRes.data as { moderator_id: string; display_label: string | null; role_subtype: string; removed_at: string | null } | null;
  const ownSeat = seat && seat.display_label === SUPPORT_SEAT_LABEL && seat.role_subtype === SUPPORT_SEAT_ROLE;
  if (seat && !ownSeat) return 'member';
  // A membership the support seat did not mint (host, guest, supplier, a coordinator seat) — refuse. With no seat row
  // at all, any membership is someone's real one.
  // Any membership row at all (any kind) refuses: an admin who already belongs to this event is not given a second way in.
  if (memberRes.data && !(ownSeat && !seat!.removed_at)) return 'member';

  const fields = {
    role_subtype: SUPPORT_SEAT_ROLE,
    display_label: SUPPORT_SEAT_LABEL,
    permissions_json: supportSeatPermissions(),
    invited_by_user_id: adminUserId,
    invitation_email: null,
    invitation_token: null,
    invitation_sent_at: now.toISOString(),
    invitation_expires_at: endsAt.toISOString(),
    accepted_at: now.toISOString(),
    removed_at: null,
    removal_reason: null,
    updated_at: now.toISOString(),
  };
  const write = seat
    ? admin.from('event_moderators').update(fields).eq('moderator_id', seat.moderator_id).select('moderator_id').maybeSingle()
    : admin
        .from('event_moderators')
        .insert({ ...fields, event_id: eventId, user_id: adminUserId })
        .select('moderator_id')
        .maybeSingle();
  const { data, error } = await write;
  if (error || !data) {
    if (error) logQueryError('view-as: support seat', error);
    return 'failed';
  }
  return (data as { moderator_id: string }).moderator_id;
}

/** Take the support seat away (removed_at) — every moderator read asks removed_at IS NULL, and the seat trigger
 *  deletes the coordinator membership it minted. Only a support seat is ever touched. */
async function removeSupportSeat(admin: Admin, moderatorId: string, how: ViewAsEndedHow, now: Date): Promise<boolean> {
  const { data, error } = await admin
    .from('event_moderators')
    .update({ removed_at: now.toISOString(), removal_reason: SUPPORT_SEAT_REMOVAL[how], updated_at: now.toISOString() })
    .eq('moderator_id', moderatorId)
    .eq('display_label', SUPPORT_SEAT_LABEL)
    .is('removed_at', null)
    .select('moderator_id');
  if (error) {
    logQueryError('view-as: remove support seat', error, { moderator_id: moderatorId });
    return false;
  }
  return Array.isArray(data);
}

/** End one session row (only if still open) and take its seat away. Answers the row as it now stands, or null. */
async function closeSession(admin: Admin, row: ViewAsSessionRow, how: ViewAsEndedHow, now: Date): Promise<ViewAsSessionRow | null> {
  const realHow: ViewAsEndedHow = how !== 'timeout' && !isSessionLive(row, now) ? 'timeout' : how;
  if (row.moderator_id) await removeSupportSeat(admin, row.moderator_id, realHow, now);
  const { data, error } = await admin
    .from('admin_view_as_sessions')
    .update({ ended_at: now.toISOString(), ended_how: realHow })
    .eq('session_id', row.session_id)
    .is('ended_at', null)
    .select(SESSION_COLUMNS)
    .maybeSingle();
  if (error) {
    logQueryError('view-as: close session', error, { session_id: row.session_id });
    return null;
  }
  return (data as ViewAsSessionRow | null) ?? null;
}

async function closeOpenSessionsOf(admin: Admin, adminUserId: string, how: ViewAsEndedHow, now: Date): Promise<number | 'unread'> {
  const { data, error } = await admin
    .from('admin_view_as_sessions')
    .select(SESSION_COLUMNS)
    .eq('admin_user_id', adminUserId)
    .is('ended_at', null);
  if (error) {
    logQueryError('view-as: open sessions', error);
    return 'unread';
  }
  let n = 0;
  for (const row of (data ?? []) as ViewAsSessionRow[]) if (await closeSession(admin, row, how, now)) n += 1;
  return n;
}

// ── end ─────────────────────────────────────────────────────────────────────

async function endViewAs(formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  // Ending your OWN viewing needs no area: it only ever takes access away.
  const sid = formData.get('session_id');
  if (typeof sid !== 'string' || !UUID_RE.test(sid)) return { to: '/admin?error=viewas_bad_request' };
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('admin_view_as_sessions')
    .select(SESSION_COLUMNS)
    .eq('session_id', sid)
    .eq('admin_user_id', adminUserId)
    .maybeSingle();
  if (error) {
    logQueryError('view-as: end read', error);
    return { to: '/admin?error=viewas_end_failed' };
  }
  const row = data as ViewAsSessionRow | null;
  if (!row) return { to: '/admin?error=viewas_none_live' };
  const targetId = sessionTargetId(row);
  const back = targetId ? viewAsRecordPath(row.kind, targetId) : '/admin';
  if (row.ended_at) return landOn(back, 'saved', row.ended_how === 'timeout' ? 'viewas_timed_out' : 'viewas_ended', {}, VIEW_AS_ANCHOR);

  const now = new Date();
  const closed = await closeSession(admin, row, 'end', now);
  if (!closed) return landOn(back, 'error', 'viewas_end_failed', {}, VIEW_AS_ANCHOR);

  await audit(admin, {
    action: 'admin_view_as_end',
    targetTable: row.kind === 'person' ? 'users' : row.kind === 'supplier' ? 'vendor_profiles' : 'events',
    targetId: targetId ?? row.session_id,
    adminUserId,
    reason: null,
    before: { session_id: row.session_id, ends_at: row.ends_at },
    after: { session_id: row.session_id, ended_at: closed.ended_at, ended_how: closed.ended_how },
    metadata: { kind: row.kind, session_id: row.session_id },
  });

  revalidatePath(back);
  if (row.kind === 'host' && row.target_event_id) revalidatePath(`/dashboard/${row.target_event_id}`, 'layout');
  return landOn(back, 'saved', closed.ended_how === 'timeout' ? 'viewas_timed_out' : 'viewas_ended', {}, VIEW_AS_ANCHOR);
}

// ── readers for the bar, the two view pages and the event layout ────────────

export type OpenViewAs = { session: ViewAsSessionRow; name: string };

/**
 * This admin's open session and the name it is about, or null (none, or its time ran out — then it is stamped
 * 'timeout' after the answer). Cached per render (the bar and the record's control ask the same). A refused read answers null too: the bar simply is not drawn, and every view page
 * gates on its own read (`readViewAsGate`).
 */
export const readOpenViewAs = cache(async (adminUserId: string): Promise<OpenViewAs | null> => {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('admin_view_as_sessions')
    .select(SESSION_COLUMNS)
    .eq('admin_user_id', adminUserId)
    .is('ended_at', null)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logQueryError('view-as: bar read', error, undefined, 'graceful_degrade');
    return null;
  }
  const row = data as ViewAsSessionRow | null;
  if (!row) return null;
  if (!isSessionLive(row)) {
    after(() => closeSession(createAdminClient(), row, 'timeout', new Date()).then(() => undefined));
    return null;
  }
  return { session: row, name: await readTargetName(admin, row) };
});

async function readTargetName(admin: Admin, row: ViewAsSessionRow): Promise<string> {
  const id = sessionTargetId(row);
  if (!id) return 'a removed record';
  const q =
    row.kind === 'person'
      ? admin.from('users').select('display_name').eq('user_id', id).maybeSingle()
      : row.kind === 'supplier'
        ? admin.from('vendor_profiles').select('business_name').eq('vendor_profile_id', id).maybeSingle()
        : admin.from('events').select('display_name').eq('event_id', id).maybeSingle();
  const { data, error } = await q;
  if (error) {
    logQueryError('view-as: target name', error, undefined, 'graceful_degrade');
    return 'this record';
  }
  const r = (data ?? {}) as { display_name?: string | null; business_name?: string | null };
  return (r.display_name ?? r.business_name ?? '').trim() || 'this record';
}

/** The view page's gate: a LIVE session of this admin for exactly this target. */
export type ViewAsGate =
  | { state: 'live'; session: ViewAsSessionRow }
  | { state: 'ended'; session: ViewAsSessionRow | null }
  | { state: 'unread' };

export async function readViewAsGate(adminUserId: string, kind: 'person' | 'supplier', targetId: string): Promise<ViewAsGate> {
  const admin = createAdminClient();
  const col = kind === 'person' ? 'target_user_id' : 'target_vendor_profile_id';
  const { data, error } = await admin
    .from('admin_view_as_sessions')
    .select(SESSION_COLUMNS)
    .eq('admin_user_id', adminUserId)
    .eq('kind', kind)
    .eq(col, targetId)
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    logQueryError('view-as: page gate', error);
    return { state: 'unread' };
  }
  const row = data as ViewAsSessionRow | null;
  if (row && isSessionLive(row)) return { state: 'live', session: row };
  if (row && !row.ended_at) after(() => closeSession(createAdminClient(), row, 'timeout', new Date()).then(() => undefined));
  return { state: 'ended', session: row };
}

/**
 * The event layout's timeout stamp for a support seat whose time ran out: the seat's removed_at and the session's
 * 'timeout', on the service role, after the answer. Best-effort — the layout has already refused the seat.
 */
export async function expireSupportSeat(moderatorId: string): Promise<void> {
  const admin = createAdminClient();
  const now = new Date();
  const { data, error } = await admin
    .from('admin_view_as_sessions')
    .select(SESSION_COLUMNS)
    .eq('moderator_id', moderatorId)
    .is('ended_at', null);
  if (error) {
    logQueryError('view-as: expire seat read', error, { moderator_id: moderatorId });
  }
  const rows = (data ?? []) as ViewAsSessionRow[];
  for (const row of rows) await closeSession(admin, row, 'timeout', now);
  // A seat with no open session (or whose session read failed) still goes.
  await removeSupportSeat(admin, moderatorId, 'timeout', now);
}

// ── the one audit row ───────────────────────────────────────────────────────

async function audit(
  admin: Admin,
  row: {
    action: 'admin_view_as_start' | 'admin_view_as_end';
    targetTable: string;
    targetId: string;
    adminUserId: string;
    reason: string | null;
    before?: unknown;
    after?: unknown;
    metadata: Record<string, unknown>;
  },
) {
  const { error } = await admin.from('admin_audit_log').insert({
    action: row.action,
    area: AUDIT_AREA,
    target_table: row.targetTable,
    target_id: row.targetId,
    actor_user_id: row.adminUserId,
    before_json: (row.before ?? null) as never,
    after_json: (row.after ?? null) as never,
    reason: row.reason,
    metadata: row.metadata,
  });
  if (error) {
    console.error(`[view-as] AUDIT WRITE FAILED (${row.action}) for ${row.targetTable} ${row.targetId} — it happened and is unrecorded: ${error.message}`);
  }
}
