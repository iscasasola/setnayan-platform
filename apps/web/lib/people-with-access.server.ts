import 'server-only';
import { EVENT_DAYS_COLUMNS } from '@/lib/event-date-words';

import { createAdminClient } from '@/lib/supabase/admin';
import { readWhole } from '@/lib/read-whole';
import { logQueryError } from '@/lib/supabase/error-detect';
import { planGroupLabelForCategory } from '@/lib/lock-impact-inputs';
import { ENTOURAGE_COLUMNS } from '@/lib/entourage';
import type { ModeratorPermissions } from '@/lib/delegate-areas';
import {
  ASKS_SHOWN_FOR_DAYS,
  asksBySeat,
  buildPeopleWithAccess,
  type HostInput,
  type PersonRow,
  type SeatGuestInput,
  type SeatInput,
  type SupplierInput,
} from '@/lib/people-with-access';
import { readSupplierSeats } from '@/lib/supplier-seat.server';
import { isBookedStatus } from '@/lib/booked-status';
import { BOOKED_BY_PAYMENT_EMBED, withEmbeddedPayments, type BookedByPaymentRow } from '@/lib/booked-by-payment';
import { isPlaceholderEmail } from '@/lib/anon-onboarding';
import { isHelperLinkSeat, linkUntilWords } from '@/lib/helper-link';
import { siteOrigin } from '@/lib/site-origin';
import { someoneStillAsks } from '@/lib/let-in-first';

export type AddableGuest = { guestId: string; name: string };

export type PeopleWithAccess =
  | { measured: true; rows: PersonRow[]; addable: AddableGuest[] }
  | { measured: false };

/**
 * The reads behind Event Details › People with access — one round of queries.
 *
 * Admin client, scoped by event: `event_moderators` and `users` are read the
 * way every host door reads them (their RLS is the seat holder's own row). The
 * CALLER must already know the viewer is a host of this event — the page asks
 * `fetchEventViewer` first and only a `couple` member reaches this.
 *
 * ⚠ A REFUSED READ IS `measured: false`, NEVER AN EMPTY LIST. "Nobody else has
 * access" over a read that failed would tell a couple their coordinator is
 * gone while they still hold the guest list.
 */
export async function loadPeopleWithAccess(eventId: string, viewerUserId: string): Promise<PeopleWithAccess> {
  const admin = createAdminClient();
  const asksSince = new Date(Date.now() - ASKS_SHOWN_FOR_DAYS * 86_400_000).toISOString();
  const [supplierSeats, membersRes, seatsRes, guestsRes, vendorsRes, eventRes, asksRes] = await Promise.all([
    readSupplierSeats(admin, eventId),
    admin.from('event_members').select('user_id, joined_via').eq('event_id', eventId).eq('member_type', 'couple'),
    admin
      .from('event_moderators')
      .select(
        'moderator_id, user_id, guest_id, role_subtype, display_label, invitation_email, invitation_token, invitation_expires_at, permissions_json, created_at, updated_at',
      )
      .eq('event_id', eventId)
      .is('removed_at', null)
      .order('created_at', { ascending: true }),
    readWhole(() =>
      admin
        .from('guests')
        // The canonical guest-name read (`ENTOURAGE_COLUMNS`) — never a narrower copy.
        .select(`${ENTOURAGE_COLUMNS}, entry_source, rsvp_status`, { count: 'exact' })
        .eq('event_id', eventId)
        .is('deleted_at', null)
        .order('first_name', { ascending: true })
        .order('id'),
    ),
    admin
      .from('event_vendors')
      // Every supplier, with what was paid: one added by hand and paid is booked too (`lib/booked-by-payment.ts`).
      .select(`vendor_id, vendor_name, category, status, marketplace_vendor_id, manual_vendor_id, ${BOOKED_BY_PAYMENT_EMBED}`)
      .eq('event_id', eventId)
      .is('archived_at', null),
    admin.from('events').select(EVENT_DAYS_COLUMNS).eq('event_id', eventId).maybeSingle(),
    // 🪪 The helpers' asks this viewer was sent ("Ask the hosts", owner 2026-10-31) — their own notices, this event only.
    admin
      .from('notifications')
      .select('related_url, created_at')
      .eq('event_id', eventId)
      .eq('user_id', viewerUserId)
      .eq('type', 'access_more_asked')
      .gte('created_at', asksSince)
      .limit(200),
  ]);
  const failed = membersRes.error ?? seatsRes.error ?? guestsRes.error ?? vendorsRes.error ?? eventRes.error;
  // Read and logged by `readSupplierSeats`: without it a supplier's seat would be drawn with the coordinator's switch.
  if (supplierSeats === null) return { measured: false };
  if (failed) {
    logQueryError('loadPeopleWithAccess', failed, { eventId }, 'graceful_degrade');
    return { measured: false };
  }

  const members = (membersRes.data ?? []) as { user_id: string; joined_via: string | null }[];
  const seatRows = (seatsRes.data ?? []) as {
    moderator_id: string;
    user_id: string | null;
    guest_id: string | null;
    role_subtype: string;
    display_label: string | null;
    invitation_email: string | null;
    invitation_token: string | null;
    invitation_expires_at: string | null;
    permissions_json: ModeratorPermissions | null;
    updated_at: string;
  }[];
  const guests = (guestsRes.data ?? []) as unknown as {
    guest_id: string;
    first_name: string | null;
    last_name: string | null;
    display_name: string | null;
    role: string | null;
    entry_source: string | null;
    rsvp_status: string | null;
  }[];

  const userIds = [...new Set([...members.map((m) => m.user_id), ...seatRows.map((s) => s.user_id)].filter((u): u is string => !!u))];
  const userNames = new Map<string, string>();
  const userAccounts = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: users, error: usersError } = await admin
      .from('users')
      .select('user_id, display_name, email')
      .in('user_id', userIds);
    if (usersError) {
      logQueryError('loadPeopleWithAccess.users', usersError, { eventId }, 'graceful_degrade');
      return { measured: false };
    }
    for (const u of (users ?? []) as { user_id: string; display_name: string | null; email: string | null }[]) {
      // Someone planning without an account yet has a stand-in address, which is nobody's name.
      const name = u.display_name?.trim() || (isPlaceholderEmail(u.email) ? 'No account yet' : u.email?.trim());
      if (name) userNames.set(u.user_id, name);
      const account = [...new Set([u.display_name?.trim(), u.email?.trim()])].filter(Boolean).join(', ');
      if (account) userAccounts.set(u.user_id, account);
    }
  }

  const guestName = (g: (typeof guests)[number]) =>
    g.display_name?.trim() || [g.first_name, g.last_name].filter(Boolean).join(' ').trim() || 'A guest';
  const seatGuests = new Map<string, SeatGuestInput>();
  for (const g of guests) {
    seatGuests.set(g.guest_id, {
      guestId: g.guest_id,
      name: guestName(g),
      firstName: g.first_name?.trim() || guestName(g),
      role: g.role ?? 'guest',
      reply: g.rsvp_status,
    });
  }

  // A seat given from the guest list that is still waiting: whose account is it, if they have joined? Asked only then.
  const waitingGuests = seatRows.filter((s) => !s.user_id && s.guest_id).map((s) => s.guest_id!);
  const guestUsers = new Map<string, string>();
  const givenBeforeRemoval = new Set<string>();
  if (waitingGuests.length > 0) {
    const { data: joined, error: joinedError } = await admin
      .from('event_members')
      .select('user_id, guest_id')
      .eq('event_id', eventId)
      .in('guest_id', waitingGuests);
    // Unread, the row still says it waits; only the reason is missing.
    if (joinedError) logQueryError('loadPeopleWithAccess.waiting', joinedError, { eventId }, 'graceful_degrade');
    for (const j of (joined ?? []) as { user_id: string | null; guest_id: string }[]) if (j.user_id) guestUsers.set(j.guest_id, j.user_id);
    if (guestUsers.size > 0) {
      const { data: gone, error: goneError } = await admin
        .from('event_moderators')
        .select('user_id, removed_at')
        .eq('event_id', eventId)
        .in('user_id', [...guestUsers.values()])
        .not('removed_at', 'is', null);
      if (goneError) logQueryError('loadPeopleWithAccess.removed', goneError, { eventId }, 'graceful_degrade');
      const removedAt = new Map(((gone ?? []) as { user_id: string; removed_at: string }[]).map((r) => [r.user_id, Date.parse(r.removed_at)]));
      for (const s of seatRows) {
        const at = !s.user_id && s.guest_id ? removedAt.get(guestUsers.get(s.guest_id) ?? '') : undefined;
        if (at !== undefined && at >= Date.parse(s.updated_at)) givenBeforeRemoval.add(s.moderator_id);
      }
    }
  }

  const hosts: HostInput[] = members.map((m) => ({
    userId: m.user_id,
    name: userNames.get(m.user_id) ?? 'A co-host',
    isCreator: m.joined_via === 'created_event',
  }));
  const seats: SeatInput[] = seatRows.map((s) => ({
    moderatorId: s.moderator_id,
    userId: s.user_id,
    guestId: s.guest_id,
    roleSubtype: s.role_subtype,
    displayLabel: s.display_label,
    invitationEmail: s.invitation_email,
    invitationToken: s.invitation_token,
    invitationExpiresAt: s.invitation_expires_at,
    permissions: s.permissions_json,
    link:
      isHelperLinkSeat(s) && !s.user_id && s.invitation_token && s.invitation_expires_at && Date.parse(s.invitation_expires_at) > Date.now()
        ? { href: `${siteOrigin()}/host/accept/${s.invitation_token}`, until: linkUntilWords(s.invitation_expires_at) }
        : null,
  }));
  type SupplierRow = BookedByPaymentRow & {
    vendor_name: string | null;
    category: string | null;
    marketplace_vendor_id: string | null;
    vendor_payments: { payment_refused_at: string | null }[] | null;
  };
  const suppliers: SupplierInput[] = withEmbeddedPayments((vendorsRes.data ?? []) as unknown as SupplierRow[])
    .filter((v) => isBookedStatus(v.status) && (v.vendor_name ?? '').trim())
    .map((v) => ({
      vendorId: v.vendor_id,
      name: (v.vendor_name ?? '').trim(),
      categoryLabel: planGroupLabelForCategory(v.category),
      isPlanner: v.category === 'planner_coordinator',
      shopId: v.marketplace_vendor_id,
    }));
  const ev = (eventRes.data ?? null) as {
    event_date: string | null;
    event_end_date: string | null;
    event_date_precision: string | null;
  } | null;

  const rows = buildPeopleWithAccess({
    hosts,
    seats,
    seatGuests,
    userNames,
    suppliers,
    window: {
      eventDate: ev?.event_date ?? null,
      eventEndDate: ev?.event_end_date ?? null,
      precision: ev?.event_date_precision ?? null,
    },
    viewerUserId,
    now: new Date(),
    supplierSeats,
    guestUsers,
    userAccounts,
    givenBeforeRemoval,
  });

  // Anyone on the guest list without a seat can be added (owner 2026-09-28:
  // co-hosts and helpers come FROM the guest list — `setGuestAccess`).
  const seated = new Set(seatRows.map((s) => s.guest_id).filter(Boolean));
  const hostGuestIds = new Set(rows.map((r) => r.guestId).filter(Boolean));
  const addable = guests
    // Whoever still asks to join is let in first (`setGuestAccess` asks the same).
    .filter((g) => !seated.has(g.guest_id) && !hostGuestIds.has(g.guest_id) && !someoneStillAsks([g]))
    .map((g) => ({ guestId: g.guest_id, name: guestName(g) }));

  // A refused asks read leaves the rows without their "Asked for more" line — said in the log; every ask is still in the
  // host's notifications, which is where it was sent. It never costs the section its people.
  if (asksRes.error) logQueryError('loadPeopleWithAccess.asks', asksRes.error, { eventId }, 'graceful_degrade');
  const asks = asksBySeat((asksRes.error ? [] : (asksRes.data ?? [])) as { related_url: string | null; created_at: string }[]);
  const withAsks = asks.size === 0 ? rows : rows.map((r) => (r.moderatorId && asks.has(r.moderatorId) ? { ...r, asked: asks.get(r.moderatorId)! } : r));

  return { measured: true, rows: withAsks, addable };
}
