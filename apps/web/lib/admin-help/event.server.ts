import 'server-only';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { adminCanRefusal } from '@/lib/admin/can.server';
import { sendEmail } from '@/lib/email';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
import { renameEventSlug } from '@/lib/event-slug-rename.server';
import { rsvpAskConfigOnGoingPublic } from '@/lib/going-public';
import { whoCanViewLabel } from '@/lib/event-visibility';
import { guestFullName } from '@/lib/guests';
import { runDriveCopyBatch } from '@/lib/drive-copy';
import { DRIVE_COPY_RETRY_CEILING } from '@/lib/papic-drive-copy-retry-core';
// The HOST'S OWN shipped paths — admin calls them on its own session, never a second copy (rulings 21 · 22).
import { setGuestInvitationSent } from '@/app/dashboard/[eventId]/invitation/actions';
import { setGuestRsvp } from '@/app/dashboard/[eventId]/guests/inline-actions';
import { restoreDeletedGuests } from '@/app/dashboard/[eventId]/guests/groups-actions';
import { landOn, UUID_RE, type HelpOpResult } from './ops';
import {
  EVENT_OP_AUDIT,
  EVENT_OP_GATE,
  GUEST_SHEET_OPENED_ACTION,
  HOSTS_TOLD,
  NEEDS_REASON,
  REPLY_WORDS,
  SETTLED_ORDER_STATUSES,
  cleanNamePart,
  eventActReason,
  hostsEmail,
  isEventOp,
  isEventVisibility,
  isFixableReply,
  manilaDayStartIso,
  setnayanMoneyLines,
  type EventOp,
} from './event';

/**
 * The event ops of `adminFindAndHelp` (see `./ops.ts` and `./event.ts`). Every op re-checks its own admin area and
 * level, reads the record it acts on, writes (through the host's own shipped path where one exists), records one
 * `admin_audit_log` row, tells the hosts by one email where the act is theirs, and answers where to land.
 */

type Admin = ReturnType<typeof createAdminClient>;

type EventRow = {
  event_id: string;
  display_name: string | null;
  slug: string | null;
  landing_page_visibility: string | null;
  archived: boolean | null;
  guest_count_locked_at: string | null;
  rsvp_ask_config: unknown;
};

type GuestRow = {
  guest_id: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  name_prefix: string | null;
  middle_name: string | null;
  name_suffix: string | null;
  rsvp_status: string | null;
  role: string | null;
  qr_token: string | null;
};

const GUEST_COLS = 'guest_id, first_name, last_name, display_name, name_prefix, middle_name, name_suffix, rsvp_status, role, qr_token';

/** One audit row. Non-fatal by the deleteEvent contract: the write already landed, so a failed log is shouted. */
async function audit(
  admin: Admin,
  row: {
    action: string;
    targetTable: string;
    targetId: string;
    adminUserId: string;
    eventId: string;
    before?: unknown;
    after?: unknown;
    reason?: string | null;
  },
): Promise<void> {
  const { error } = await admin.from('admin_audit_log').insert({
    action: row.action,
    area: 'help',
    target_table: row.targetTable,
    target_id: row.targetId,
    actor_user_id: row.adminUserId,
    before_json: (row.before ?? null) as never,
    after_json: (row.after ?? null) as never,
    reason: row.reason ?? null,
    metadata: { event_id: row.eventId },
  });
  if (error) {
    console.error(
      `[admin-help:event] AUDIT WRITE FAILED (${row.action}) on ${row.targetTable} ${row.targetId} — it happened and is unrecorded: ${error.message}`,
    );
  }
}

/** The hosts' emails (couple members). Best-effort: a refused read sends nothing and says so in the log. */
async function hostEmails(admin: Admin, eventId: string): Promise<string[]> {
  const members = await admin.from('event_members').select('user_id').eq('event_id', eventId).eq('member_type', 'couple');
  if (members.error) {
    logQueryError('admin-help:event:host members', members.error);
    return [];
  }
  const ids = (members.data ?? []).map((m) => m.user_id as string).filter(Boolean);
  if (ids.length === 0) return [];
  const users = await admin.from('users').select('email').in('user_id', ids);
  if (users.error) {
    logQueryError('admin-help:event:host emails', users.error);
    return [];
  }
  return [...new Set((users.data ?? []).map((u) => (u.email as string | null)?.trim()).filter((e): e is string => Boolean(e)))];
}

/** ONE email per host per act, after the response — never blocks or undoes the write. */
function tellHosts(eventId: string, op: EventOp, eventName: string, reason: string, change: string): void {
  if (!HOSTS_TOLD.has(op)) return;
  after(async () => {
    try {
      const admin = createAdminClient();
      const to = await hostEmails(admin, eventId);
      const mail = hostsEmail({ op, eventName, reason, change });
      for (const address of to) await sendEmail({ to: address, subject: mail.subject, text: mail.text });
    } catch (e) {
      console.error('[admin-help:event] the hosts email failed (non-fatal):', e);
    }
  });
}

function guestName(g: Pick<GuestRow, 'first_name' | 'last_name' | 'display_name' | 'name_prefix' | 'middle_name' | 'name_suffix'>): string {
  return guestFullName(g, 'full') ?? 'Unnamed guest';
}

async function readLiveGuest(admin: Admin, eventId: string, guestId: string): Promise<GuestRow | null | 'unread'> {
  const { data, error } = await admin
    .from('guests')
    .select(GUEST_COLS)
    .eq('guest_id', guestId)
    .eq('event_id', eventId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    logQueryError('admin-help:event:guest', error);
    return 'unread';
  }
  return (data as GuestRow | null) ?? null;
}

function revalidateEvent(eventId: string, slug?: string | null) {
  revalidatePath(`/admin/events/${eventId}`);
  revalidatePath(`/dashboard/${eventId}`);
  revalidatePath(`/dashboard/${eventId}/guests`);
  revalidatePath(`/dashboard/${eventId}/invitation`);
  if (slug) revalidatePath(`/${slug}`);
}

export async function handleEventOp(op: string, formData: FormData, adminUserId: string): Promise<HelpOpResult> {
  const rawId = String(formData.get('event_id') ?? '').trim();
  if (!UUID_RE.test(rawId) || !isEventOp(op)) return landOn('/admin/accounts', 'error', 'help_unknown_op', { tab: 'events' });
  const here = `/admin/events/${rawId}`;
  const rawGuest = String(formData.get('guest_id') ?? '').trim();
  const guestBack = UUID_RE.test(rawGuest) ? { guest: rawGuest } : {};
  // No #anchor: the outcome line prints at the top of the record and the fold it belongs to opens itself (the page
  // reads the code), so the sentence is never scrolled out of sight. A guest op carries `?guest=` back, which re-opens
  // that guest's sheet with the same sentence inside it.
  const fail = (code: string) => landOn(here, 'error', code, guestBack);
  const done = (code: string, extra: Record<string, string> = {}) => landOn(here, 'saved', code, { ...guestBack, ...extra });

  // 1 · the area and level this op needs.
  const gate = EVENT_OP_GATE[op];
  if (await adminCanRefusal(gate.area, gate.level)) return fail('help_not_allowed');

  // 2 · the reason (tapped; Other needs a note).
  const reason = NEEDS_REASON.has(op) ? eventActReason(op, formData.get('reason'), formData.get('reason_note')) : null;
  if (NEEDS_REASON.has(op) && !reason) return fail('help_reason_missing');

  // 3 · the record it acts on.
  const admin = createAdminClient();
  const evRead = await admin
    .from('events')
    .select('event_id, display_name, slug, landing_page_visibility, archived, guest_count_locked_at, rsvp_ask_config')
    .eq('event_id', rawId)
    .maybeSingle();
  if (evRead.error) {
    logQueryError('admin-help:event:event', evRead.error);
    return fail('help_event_unread');
  }
  const ev = evRead.data as EventRow | null;
  if (!ev) return landOn('/admin/accounts', 'error', 'help_event_unread', { tab: 'events' });
  const eventId = ev.event_id;
  const eventName = (ev.display_name ?? '').trim() || 'your event';
  const why = reason ?? '';

  switch (op) {
    // ── ruling 21 · send the invite again — Setnayan sends nothing to a guest (owner 30 Sep 2026); admin hands the
    // guest their own link from the sheet, and this records it through the host's ONE writer of the sent stamp.
    case 'event.resend_invite': {
      if (!UUID_RE.test(rawGuest)) return fail('help_guest_missing');
      const g = await readLiveGuest(admin, eventId, rawGuest);
      if (g === 'unread') return fail('help_guest_unread');
      if (!g) return fail('help_guest_missing');
      if (!g.qr_token) return fail('help_invite_no_link');
      const res = await setGuestInvitationSent(eventId, g.guest_id, true);
      if (!res.ok) return fail('help_invite_refused');
      await audit(admin, { action: EVENT_OP_AUDIT[op], targetTable: 'guests', targetId: g.guest_id, adminUserId, eventId, after: { invite_marked_sent_at: res.sentAt }, reason });
      revalidateEvent(eventId);
      tellHosts(eventId, op, eventName, why, `${guestName(g)} was sent their invitation link again by Setnayan support.`);
      return done('help_invite_marked');
    }

    // ── ruling 21 · fix a name. A name is cosmetic: the finalized-list lock allows it, as it does for the host.
    case 'event.fix_guest_name': {
      if (!UUID_RE.test(rawGuest)) return fail('help_guest_missing');
      const g = await readLiveGuest(admin, eventId, rawGuest);
      if (g === 'unread') return fail('help_guest_unread');
      if (!g) return fail('help_guest_missing');
      const first = cleanNamePart(formData.get('first_name'));
      const last = cleanNamePart(formData.get('last_name'));
      if (!first && !last) return fail('help_name_missing');
      const before = { first_name: g.first_name, last_name: g.last_name };
      const { data, error } = await admin
        .from('guests')
        .update({ first_name: first ?? '', last_name: last ?? '', updated_at: new Date().toISOString() })
        .eq('guest_id', g.guest_id)
        .eq('event_id', eventId)
        .is('deleted_at', null)
        .select('first_name, last_name');
      if (error) logQueryError('admin-help:event:fix name', error);
      if (error || !data || data.length !== 1) return fail('help_name_failed');
      await audit(admin, { action: EVENT_OP_AUDIT[op], targetTable: 'guests', targetId: g.guest_id, adminUserId, eventId, before, after: data[0], reason });
      revalidateEvent(eventId);
      tellHosts(eventId, op, eventName, why, `${guestName(g)} is now named ${[first, last].filter(Boolean).join(' ')}.`);
      return done('help_name_fixed');
    }

    // ── ruling 21 · fix a group: move the guest into ONE of this event's groups (or none). The host's own
    // "add to group" runs on the couple's membership policy, which admits no admin session, so this is the same
    // two checks (the group and the guest are both on this event) through the service role.
    case 'event.fix_guest_group': {
      if (!UUID_RE.test(rawGuest)) return fail('help_guest_missing');
      const g = await readLiveGuest(admin, eventId, rawGuest);
      if (g === 'unread') return fail('help_guest_unread');
      if (!g) return fail('help_guest_missing');
      const target = String(formData.get('group_id') ?? '').trim();
      const groupsRead = await admin.from('guest_groups').select('group_id, label').eq('event_id', eventId);
      if (groupsRead.error) {
        logQueryError('admin-help:event:groups', groupsRead.error);
        return fail('help_event_unread');
      }
      const groups = (groupsRead.data ?? []) as Array<{ group_id: string; label: string }>;
      const targetGroup = target === 'none' ? null : groups.find((x) => x.group_id === target);
      if (target !== 'none' && !targetGroup) return fail('help_group_missing');
      const eventGroupIds = groups.map((x) => x.group_id);
      const beforeRead = eventGroupIds.length
        ? await admin.from('guest_group_memberships').select('group_id').eq('guest_id', g.guest_id).in('group_id', eventGroupIds)
        : { data: [] as Array<{ group_id: string }>, error: null };
      if (beforeRead.error) {
        logQueryError('admin-help:event:memberships', beforeRead.error);
        return fail('help_guest_unread');
      }
      const before = (beforeRead.data ?? []).map((m) => m.group_id as string);
      const toDrop = before.filter((id) => id !== targetGroup?.group_id);
      if (toDrop.length > 0) {
        const { error } = await admin.from('guest_group_memberships').delete().eq('guest_id', g.guest_id).in('group_id', toDrop).select('group_id');
        if (error) {
          logQueryError('admin-help:event:drop membership', error);
          return fail('help_group_failed');
        }
      }
      if (targetGroup && !before.includes(targetGroup.group_id)) {
        const { data, error } = await admin
          .from('guest_group_memberships')
          .upsert([{ group_id: targetGroup.group_id, guest_id: g.guest_id }], { onConflict: 'group_id,guest_id' })
          .select('group_id');
        if (error || !data || data.length === 0) {
          if (error) logQueryError('admin-help:event:add membership', error);
          return fail('help_group_failed');
        }
      }
      await audit(admin, {
        action: EVENT_OP_AUDIT[op],
        targetTable: 'guests',
        targetId: g.guest_id,
        adminUserId,
        eventId,
        before: { group_ids: before },
        after: { group_ids: targetGroup ? [targetGroup.group_id] : [] },
        reason,
      });
      revalidateEvent(eventId);
      revalidatePath(`/dashboard/${eventId}/seating`);
      tellHosts(eventId, op, eventName, why, `${guestName(g)} is now ${targetGroup ? `in the group ${targetGroup.label}` : 'in no group'}.`);
      return done('help_group_fixed');
    }

    // ── ruling 21 · fix a reply, through the host's own Set reply (`setGuestRsvp`) on the admin's session, so
    // every rule of `lib/guests.ts` and the database rides along: the couple and the honoree always attend, a decline
    // frees the seat and the unnamed +1 seats, and `guard_guest_edits_when_locked` refuses a reply on a finalized list.
    // The lock is read first so the refusal is said in words, not as a database error.
    case 'event.fix_guest_reply': {
      if (!UUID_RE.test(rawGuest)) return fail('help_guest_missing');
      const reply = formData.get('reply');
      if (!isFixableReply(reply)) return fail('help_reply_missing');
      if (ev.guest_count_locked_at) return fail('help_reply_locked');
      const g = await readLiveGuest(admin, eventId, rawGuest);
      if (g === 'unread') return fail('help_guest_unread');
      if (!g) return fail('help_guest_missing');
      if (g.rsvp_status === reply) return done('help_reply_same');
      const res = await setGuestRsvp(eventId, g.guest_id, reply);
      if (!res.ok) {
        logQueryError('admin-help:event:fix reply', { message: res.error });
        return fail('help_reply_refused');
      }
      if (res.changed.length === 0) return fail('help_reply_fixed_role');
      await audit(admin, {
        action: EVENT_OP_AUDIT[op],
        targetTable: 'guests',
        targetId: g.guest_id,
        adminUserId,
        eventId,
        before: { rsvp_status: g.rsvp_status },
        after: { rsvp_status: reply, released_seats: res.seats.removedIds.length },
        reason,
      });
      revalidateEvent(eventId);
      tellHosts(eventId, op, eventName, why, `${guestName(g)}: reply set to ${REPLY_WORDS[reply]}.`);
      return done('help_reply_fixed');
    }

    // ── ruling 22 · restore removed guests through the host's own restore (`restoreDeletedGuests` → the
    // `restore_deleted_guests` RPC). The RPC checks `_may_write_guests`, which admits `is_admin()` on the caller's OWN
    // session (auth.uid() must be set — the service role is refused), so it runs on the admin's session.
    case 'event.restore_guests': {
      const ids = [...new Set(formData.getAll('guest_ids').map((v) => String(v).trim()).filter((v) => UUID_RE.test(v)))].slice(0, 100);
      if (ids.length === 0) return fail('help_restore_missing');
      if (ev.guest_count_locked_at) return fail('help_restore_locked');
      const removedRead = await admin
        .from('guests')
        .select(GUEST_COLS)
        .eq('event_id', eventId)
        .in('guest_id', ids)
        .not('deleted_at', 'is', null);
      if (removedRead.error) {
        logQueryError('admin-help:event:removed', removedRead.error);
        return fail('help_event_unread');
      }
      const removed = (removedRead.data ?? []) as GuestRow[];
      if (removed.length === 0) return fail('help_restore_nothing');
      const res = await restoreDeletedGuests(eventId, removed.map((r) => r.guest_id), []);
      if (!res.ok) {
        logQueryError('admin-help:event:restore', { message: res.error ?? 'refused' });
        return fail('help_restore_refused');
      }
      const backRead = await admin
        .from('guests')
        .select('guest_id')
        .eq('event_id', eventId)
        .in('guest_id', removed.map((r) => r.guest_id))
        .is('deleted_at', null);
      if (backRead.error) logQueryError('admin-help:event:restored read-back', backRead.error);
      const back = new Set((backRead.data ?? []).map((r) => r.guest_id as string));
      if (backRead.error || back.size === 0) return fail('help_restore_nothing');
      const names = removed.filter((r) => back.has(r.guest_id)).map(guestName);
      await audit(admin, {
        action: EVENT_OP_AUDIT[op],
        targetTable: 'events',
        targetId: eventId,
        adminUserId,
        eventId,
        after: { restored_guest_ids: [...back] },
        reason,
      });
      revalidateEvent(eventId);
      tellHosts(eventId, op, eventName, why, `Back on your guest list: ${names.join(', ')}.`);
      return done(res.warning ? 'help_guests_restored_song_lost' : 'help_guests_restored', { n: String(back.size) });
    }

    // ── ruling 23 · change the address through THE ONE rename (`renameEventSlug`): the conflict check, the zero-row
    // refusal and the `slug_change_log` row that keeps the old address forwarding.
    case 'event.change_address': {
      const requested = String(formData.get('slug') ?? '').trim().toLowerCase();
      const res = await renameEventSlug(admin, eventId, requested, adminUserId);
      if (!res.ok) {
        const code =
          res.reason === 'invalid_format'
            ? 'help_address_invalid'
            : res.reason === 'unverified'
              ? 'help_address_unverified'
              : /^(reserved|taken|taken_by_shop|taken_by_person|retired|forwarding)/.test(res.reason)
                ? 'help_address_taken'
                : 'help_address_failed';
        if (code === 'help_address_failed') logQueryError('admin-help:event:address', { message: res.reason });
        return fail(code);
      }
      if (!res.changed) return done('help_address_same');
      await audit(admin, {
        action: EVENT_OP_AUDIT[op],
        targetTable: 'events',
        targetId: eventId,
        adminUserId,
        eventId,
        before: { slug: ev.slug },
        after: { slug: requested },
        reason,
      });
      revalidateEvent(eventId, ev.slug);
      revalidatePath(`/${requested}`);
      tellHosts(
        eventId,
        op,
        eventName,
        why,
        `Your event's address is now setnayan.com/${requested}.${ev.slug ? ` The old address, setnayan.com/${ev.slug}, forwards to it.` : ''}`,
      );
      return done('help_address_changed');
    }

    // ── ruling 23 · who can see the Event Hub. The same allow-list as the host's switch, and the same "going public
    // turns on Ask to join" rule (`rsvpAskConfigOnGoingPublic`), so admin's switch and the host's cannot disagree.
    case 'event.set_visibility': {
      const next = formData.get('visibility');
      if (!isEventVisibility(next)) return fail('help_visibility_missing');
      if (next === ev.landing_page_visibility) return done('help_same');
      const askNext = rsvpAskConfigOnGoingPublic({
        previousVisibility: ev.landing_page_visibility,
        nextVisibility: next,
        rawConfig: ev.rsvp_ask_config,
      });
      const { data, error } = await admin
        .from('events')
        .update({ landing_page_visibility: next, ...(askNext ? { rsvp_ask_config: askNext } : {}) })
        .eq('event_id', eventId)
        .select('landing_page_visibility');
      clearHomeShelf('events');
      if (error) logQueryError('admin-help:event:visibility', error);
      if (error || !data || data.length !== 1 || data[0]?.landing_page_visibility !== next) return fail('help_visibility_failed');
      await audit(admin, {
        action: EVENT_OP_AUDIT[op],
        targetTable: 'events',
        targetId: eventId,
        adminUserId,
        eventId,
        before: { landing_page_visibility: ev.landing_page_visibility },
        after: { landing_page_visibility: next },
        reason,
      });
      revalidateEvent(eventId, ev.slug);
      revalidatePath(`/dashboard/${eventId}/website/privacy`);
      tellHosts(eventId, op, eventName, why, `Who can see your Event Hub is now: ${whoCanViewLabel(next)}.`);
      return done('help_visibility_changed');
    }

    // ── ruling 23 · archive / bring back — the same column and write as the host's own put-away.
    case 'event.set_archived': {
      const archived = formData.get('archived') === '1';
      if (archived === (ev.archived === true)) return done('help_same');
      const { data, error } = await admin
        .from('events')
        .update({ archived, updated_at: new Date().toISOString() })
        .eq('event_id', eventId)
        .select('archived');
      clearHomeShelf('events');
      if (error) logQueryError('admin-help:event:archive', error);
      if (error || !data || data.length !== 1 || data[0]?.archived !== archived) return fail('help_archive_failed');
      await audit(admin, {
        action: EVENT_OP_AUDIT[op],
        targetTable: 'events',
        targetId: eventId,
        adminUserId,
        eventId,
        before: { archived: ev.archived },
        after: { archived },
        reason,
      });
      revalidateEvent(eventId);
      revalidatePath('/dashboard');
      revalidatePath('/admin/accounts');
      tellHosts(
        eventId,
        op,
        eventName,
        why,
        archived ? 'Your event was put away (archived). It is kept, and can be brought back.' : 'Your event was brought back from the archive.',
      );
      return done(archived ? 'help_archived' : 'help_unarchived');
    }

    // ── Photos and jobs · Drive copies · Try again: the shipped batch (`runDriveCopyBatch`), one more attempt for
    // every couple's copy still waiting on this event, past the back-off and the sweep's ceiling. Non-destructive:
    // it only attempts uploads; a confirmed copy is skipped.
    case 'event.drive_retry': {
      const stuckRead = await admin
        .from('drive_copy_artifacts')
        .select('attempt_count')
        .eq('event_id', eventId)
        .is('vendor_profile_id', null)
        .is('drive_file_id', null)
        .gte('attempt_count', 1)
        .order('attempt_count', { ascending: false })
        .limit(1);
      if (stuckRead.error) {
        logQueryError('admin-help:event:drive stuck', stuckRead.error);
        return fail('help_drive_failed');
      }
      const top = (stuckRead.data?.[0]?.attempt_count as number | undefined) ?? 0;
      if (top === 0) return done('help_drive_nothing');
      const res = await runDriveCopyBatch({ eventId, attemptCap: Math.max(top, DRIVE_COPY_RETRY_CEILING) + 1 }).catch((e: unknown) => {
        console.error('[admin-help:event] drive retry threw:', e);
        return null;
      });
      if (!res) return fail('help_drive_failed');
      await audit(admin, { action: EVENT_OP_AUDIT[op], targetTable: 'events', targetId: eventId, adminUserId, eventId, after: res });
      revalidatePath(here);
      return done('help_drive_retried', { up: String(res.uploaded), down: String(res.failed), left: String(res.remaining) });
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// THE PAGE'S READS for the new parts of the record — in ONE place, run in parallel, each with its own honest null.
// The page starts this early (beside its other reads) and awaits it once.
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type RemovedGuest = { guest_id: string; name: string; deleted_at: string };
export type GuestSheet = {
  guest_id: string;
  name: string;
  first_name: string;
  last_name: string;
  email: string | null;
  mobile: string | null;
  rsvp_status: string;
  role: string | null;
  invite_sent_at: string | null;
  has_link: boolean;
  /** Group labels, or null when the memberships could not be read. */
  groups: string[] | null;
  group_ids: string[] | null;
  /** The last Event Hub opening with their own pass, kept one day (`hub_guest_views`). 'unread' = refused read. */
  last_opened: string | null | 'unread';
};

export type EventHelpReads = {
  removed: { rows: RemovedGuest[]; total: number } | null;
  /** The newest EVENT_SUBDOMAIN order, 'none', or null (unread). */
  subdomain: { status: string; expires_at: string | null } | 'none' | null;
  paidSuppliers: number | null;
  setnayanMoney: string[] | null;
  drive: { waiting: number; stranded: number } | null;
  recap: { status: string; failure_reason: string | null; at: string | null } | 'none' | null;
  photosToday: { bytes: number; captures: number } | null;
  /** This event's groups (for the guest sheet's picker), or null. Only read when a guest sheet is open. */
  groups: Array<{ group_id: string; label: string }> | null;
  /** The guest sheet, 'missing' (not on this event), or null (unread). Undefined when no sheet is open. */
  guest?: GuestSheet | 'missing' | null;
};

const REMOVED_CAP = 50;
const PHOTO_TODAY_CAP = 5000;

async function readRemoved(admin: Admin, eventId: string): Promise<EventHelpReads['removed']> {
  const { data, error, count } = await admin
    .from('guests')
    .select('guest_id, first_name, last_name, display_name, name_prefix, middle_name, name_suffix, role, extra_roles, deleted_at', { count: 'exact' })
    .eq('event_id', eventId)
    .not('deleted_at', 'is', null)
    .order('deleted_at', { ascending: false })
    .limit(REMOVED_CAP);
  if (error) {
    logQueryError('admin-help:event:removed list', error);
    return null;
  }
  return {
    total: count ?? (data ?? []).length,
    rows: (data ?? []).map((r) => ({ guest_id: r.guest_id as string, name: guestName(r as never), deleted_at: r.deleted_at as string })),
  };
}

async function readSubdomain(admin: Admin, eventId: string): Promise<EventHelpReads['subdomain']> {
  const { data, error } = await admin
    .from('orders')
    .select('status, expires_at')
    .eq('event_id', eventId)
    .eq('service_key', 'EVENT_SUBDOMAIN')
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) {
    logQueryError('admin-help:event:subdomain', error);
    return null;
  }
  const row = data?.[0];
  return row ? { status: (row.status as string | null) ?? '—', expires_at: (row.expires_at as string | null) ?? null } : 'none';
}

/** The delete consequence reads (moved from the Events list): paid suppliers, and Setnayan's own money on it. */
async function readMoney(admin: Admin, eventId: string): Promise<Pick<EventHelpReads, 'paidSuppliers' | 'setnayanMoney'>> {
  const ordersRead = await admin.from('orders').select('order_id, status, vendor_profile_id').eq('event_id', eventId);
  if (ordersRead.error) {
    logQueryError('admin-help:event:orders', ordersRead.error);
    return { paidSuppliers: null, setnayanMoney: null };
  }
  const orders = (ordersRead.data ?? []) as Array<{ order_id: string; status: string | null; vendor_profile_id: string | null }>;
  const paidSuppliers = new Set(orders.filter((o) => o.status === 'paid' && o.vendor_profile_id).map((o) => o.vendor_profile_id)).size;
  const settled = orders.filter((o) => o.status && (SETTLED_ORDER_STATUSES as readonly string[]).includes(o.status)).length;
  const ids = orders.map((o) => o.order_id);
  if (ids.length === 0) return { paidSuppliers, setnayanMoney: [] };
  const [receipts, payments] = await Promise.all([
    admin.from('receipts').select('order_id', { count: 'exact', head: true }).in('order_id', ids),
    admin.from('payments').select('order_id', { count: 'exact', head: true }).in('order_id', ids).eq('status', 'pending'),
  ]);
  if (receipts.error) logQueryError('admin-help:event:receipts', receipts.error);
  if (payments.error) logQueryError('admin-help:event:payments', payments.error);
  if (receipts.error || payments.error || receipts.count === null || payments.count === null) {
    return { paidSuppliers, setnayanMoney: null };
  }
  return { paidSuppliers, setnayanMoney: setnayanMoneyLines({ settled, receipts: receipts.count, unchecked: payments.count }) };
}

async function readDrive(admin: Admin, eventId: string): Promise<EventHelpReads['drive']> {
  const waitingQ = () =>
    admin
      .from('drive_copy_artifacts')
      .select('artifact_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .is('vendor_profile_id', null)
      .is('drive_file_id', null)
      .gte('attempt_count', 1);
  const [waiting, stranded] = await Promise.all([waitingQ(), waitingQ().gte('attempt_count', DRIVE_COPY_RETRY_CEILING)]);
  if (waiting.error) logQueryError('admin-help:event:drive waiting', waiting.error);
  if (stranded.error) logQueryError('admin-help:event:drive stranded', stranded.error);
  if (waiting.error || stranded.error || waiting.count === null || stranded.count === null) return null;
  return { waiting: waiting.count, stranded: stranded.count };
}

async function readRecap(admin: Admin, eventId: string): Promise<EventHelpReads['recap']> {
  const { data, error } = await admin
    .from('patiktok_render_jobs')
    .select('status, failure_reason, enqueued_at')
    .eq('event_id', eventId)
    .order('enqueued_at', { ascending: false })
    .limit(1);
  if (error) {
    logQueryError('admin-help:event:recap', error);
    return null;
  }
  const row = data?.[0];
  return row
    ? { status: (row.status as string | null) ?? '—', failure_reason: (row.failure_reason as string | null) ?? null, at: (row.enqueued_at as string | null) ?? null }
    : 'none';
}

/**
 * Photo space TODAY (Manila day): the bytes recorded on today's Papic captures — originals and their copies — from
 * the byte-accounting columns (migration 20270718100867). A capture not yet processed carries no size and adds
 * nothing. More rows than one read takes → null (not measured), never an undercount.
 */
async function readPhotosToday(admin: Admin, eventId: string): Promise<EventHelpReads['photosToday']> {
  const since = manilaDayStartIso();
  const cols = 'orig_bytes, display_bytes, thumb_bytes, tile_bytes';
  const [seat, guest] = await Promise.all([
    admin.from('papic_photos').select(cols, { count: 'exact' }).eq('event_id', eventId).gte('captured_at', since).limit(PHOTO_TODAY_CAP),
    admin.from('papic_guest_captures').select(cols, { count: 'exact' }).eq('event_id', eventId).gte('captured_at', since).limit(PHOTO_TODAY_CAP),
  ]);
  if (seat.error) logQueryError('admin-help:event:photos today (seats)', seat.error);
  if (guest.error) logQueryError('admin-help:event:photos today (guests)', guest.error);
  if (seat.error || guest.error) return null;
  const rows = [...(seat.data ?? []), ...(guest.data ?? [])] as Array<Record<string, number | null>>;
  if ((seat.count ?? -1) !== (seat.data ?? []).length || (guest.count ?? -1) !== (guest.data ?? []).length) return null;
  const n = (v: number | null | undefined) => (typeof v === 'number' && v > 0 ? v : 0);
  const bytes = rows.reduce((s, r) => s + n(r.orig_bytes) + n(r.display_bytes) + n(r.thumb_bytes) + n(r.tile_bytes), 0);
  return { bytes, captures: rows.length };
}

async function readGroups(admin: Admin, eventId: string): Promise<EventHelpReads['groups']> {
  const { data, error } = await admin.from('guest_groups').select('group_id, label').eq('event_id', eventId).order('label');
  if (error) {
    logQueryError('admin-help:event:groups list', error);
    return null;
  }
  return (data ?? []) as Array<{ group_id: string; label: string }>;
}

async function readGuestSheet(admin: Admin, eventId: string, guestId: string): Promise<GuestSheet | 'missing' | null> {
  const [guestRead, memberRead, seenRead] = await Promise.all([
    admin
      .from('guests')
      .select('guest_id, first_name, last_name, display_name, name_prefix, middle_name, name_suffix, email, mobile, rsvp_status, role, extra_roles, invitation_sent_at, qr_token')
      .eq('guest_id', guestId)
      .eq('event_id', eventId)
      .is('deleted_at', null)
      .maybeSingle(),
    admin.from('guest_group_memberships').select('group_id, guest_groups(label, event_id)').eq('guest_id', guestId),
    admin.from('hub_guest_views').select('last_seen_at').eq('guest_id', guestId).eq('event_id', eventId).maybeSingle(),
  ]);
  if (guestRead.error) {
    logQueryError('admin-help:event:guest sheet', guestRead.error);
    return null;
  }
  const g = guestRead.data;
  if (!g) return 'missing';
  if (memberRead.error) logQueryError('admin-help:event:guest sheet groups', memberRead.error);
  if (seenRead.error) logQueryError('admin-help:event:guest sheet last opened', seenRead.error);
  const members = memberRead.error
    ? null
    : ((memberRead.data ?? []) as Array<{ group_id: string; guest_groups: unknown }>)
        .map((m) => {
          const emb = Array.isArray(m.guest_groups) ? m.guest_groups[0] : m.guest_groups;
          const e = emb as { label?: string; event_id?: string } | null;
          return e && e.event_id === eventId ? { id: m.group_id, label: e.label ?? 'Group' } : null;
        })
        .filter((x): x is { id: string; label: string } => x !== null);
  return {
    guest_id: g.guest_id as string,
    name: guestName(g as never),
    first_name: (g.first_name as string | null) ?? '',
    last_name: (g.last_name as string | null) ?? '',
    email: (g.email as string | null) ?? null,
    mobile: (g.mobile as string | null) ?? null,
    rsvp_status: (g.rsvp_status as string | null) ?? 'pending',
    role: (g.role as string | null) ?? null,
    invite_sent_at: (g.invitation_sent_at as string | null) ?? null,
    has_link: Boolean(g.qr_token),
    groups: members ? members.map((m) => m.label) : null,
    group_ids: members ? members.map((m) => m.id) : null,
    last_opened: seenRead.error ? 'unread' : ((seenRead.data?.last_seen_at as string | undefined) ?? null),
  };
}

export async function readEventHelp(admin: SupabaseClient | Admin, eventId: string, guestId: string | null): Promise<EventHelpReads> {
  const a = admin as Admin;
  const [removed, subdomain, money, drive, recap, photosToday, groups, guest] = await Promise.all([
    readRemoved(a, eventId),
    readSubdomain(a, eventId),
    readMoney(a, eventId),
    readDrive(a, eventId),
    readRecap(a, eventId),
    readPhotosToday(a, eventId),
    guestId ? readGroups(a, eventId) : Promise.resolve(null),
    guestId ? readGuestSheet(a, eventId, guestId) : Promise.resolve(undefined),
  ]);
  return { removed, subdomain, ...money, drive, recap, photosToday, groups, guest };
}

/**
 * Ruling 20: the guest sheet shows an email and a mobile, so every opening is recorded. A guest is not an account
 * (`admin_data_access_log.accessed_user_id` must be a user), so it is one `admin_audit_log` row on the guest — the
 * append-only log every other guest act on this page writes. Post-response and non-fatal.
 */
export async function logGuestSheetOpened(admin: Admin, input: { adminUserId: string; eventId: string; guestId: string }): Promise<void> {
  await audit(admin, {
    action: GUEST_SHEET_OPENED_ACTION,
    targetTable: 'guests',
    targetId: input.guestId,
    adminUserId: input.adminUserId,
    eventId: input.eventId,
    after: { shown: ['email', 'mobile'] },
  });
}
