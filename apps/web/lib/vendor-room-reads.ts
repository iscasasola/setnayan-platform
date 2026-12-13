/**
 * vendor-room-reads.ts — the two ADMIN-scoped reads behind arms 2 and 3 of
 * `fetchVendorRoomEvents` (`lib/vendor-room-access.ts`), split out because that
 * module is `server-only` and a test cannot import it.
 *
 * ⚠ PAGED TO THE SERVER'S EXACT COUNT (`readAllPages`). Both were one un-ranged
 * SELECT. PostgREST caps a response at 1000 rows with `error: null`, so a shop
 * past a thousand booked rows (or claimed Locked QRs) silently lost the rest:
 * a real booking read as "not booked" on Bookings' tag, on Clients' Booked list
 * and on the day-of console. Each read now says whether it reached the end.
 *
 * The client passed in is the ADMIN client, scoped here by the shop id the
 * caller proved — see the docblock in `vendor-room-access.ts` for why
 * `event_vendors` cannot be read through the supplier's own session.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readAllPages, readInChunks } from '@/lib/read-all-pages';
import { BOOKED_VENDOR_STATUSES } from '@/lib/vendors';
import type { BookingRow, RoomEventRow } from '@/lib/vendor-room-access-rule';

/** One shop's booked, unarchived `event_vendors` rows — the room candidates. */
export async function readRoomBookingCandidates(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ rows: BookingRow[]; error: string | null; complete: boolean }> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('event_vendors')
        .select('vendor_id, event_id, lock_request_state', { count: 'exact' })
        .eq('marketplace_vendor_id', vendorProfileId)
        .in('status', BOOKED_VENDOR_STATUSES as unknown as string[])
        .is('archived_at', null)
        .order('vendor_id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: 1000 },
  );
  return { rows: read.rows as BookingRow[], error: read.error, complete: read.complete };
}

/** The `event_vendors` ids of every Locked QR this shop issued that a couple claimed. */
export async function readClaimedQrEventVendorIds(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ ids: Set<string>; error: string | null; complete: boolean }> {
  const read = await readAllPages(
    async (from, to) => {
      const { data, error, count } = await admin
        .from('vendor_locked_qr_tokens')
        .select('claimed_event_vendor_id', { count: 'exact' })
        .eq('vendor_profile_id', vendorProfileId)
        .eq('status', 'claimed')
        .not('claimed_event_vendor_id', 'is', null)
        .order('id', { ascending: true })
        .range(from, to);
      return { rows: data ?? null, error: error ? error.message : null, total: count };
    },
    { pageSize: 1000 },
  );
  const ids = new Set(
    (read.rows as { claimed_event_vendor_id: string | null }[])
      .map((t) => t.claimed_event_vendor_id)
      .filter((v): v is string => Boolean(v)),
  );
  return { ids, error: read.error, complete: read.complete };
}

/**
 * The date and thread for each candidate's event. Chunked (`IN_LIST_CHUNK`):
 * past ~600 ids one `in.()` is refused 400 by the gateway, which dropped arms 2
 * and 3 for exactly the busiest shops.
 */
export async function readRoomEventFacts(
  admin: SupabaseClient,
  vendorProfileId: string,
  eventIds: readonly string[],
): Promise<{
  events: ({ event_id: string } & RoomEventRow)[];
  eventError: { message: string } | null;
  threads: { thread_id: string; event_id: string }[];
}> {
  const [{ rows: events, error: eventError }, { rows: threads }] = await Promise.all([
    readInChunks<{ event_id: string } & RoomEventRow>(eventIds, (part) =>
      admin
        .from('events')
        .select('event_id, display_name, event_date, event_date_precision')
        .in('event_id', part),
    ),
    readInChunks<{ thread_id: string; event_id: string }>(eventIds, (part) =>
      admin
        .from('chat_threads')
        .select('thread_id, event_id')
        .eq('vendor_profile_id', vendorProfileId)
        .in('event_id', part),
    ),
  ]);
  return { events, eventError, threads };
}

/**
 * ARM 4's proof (supplier-invite walk, 12 Dec 2026): the `event_vendors` rows a couple APPROVED this shop's claim
 * onto. A supplier the couple added by hand joins from the couple's link (`/vendor/claim/[token]`), the couple taps
 * Approve, and `answer_claim_access_request` bonds the record to the shop — but it writes no pool row, no
 * `lock_request_state` and no Locked QR, so arms 1–3 never saw them and the day-of console said "not yet" on the day.
 *
 * 🔒 WHAT A COUPLE CAN AND CANNOT WRITE (controller review of #9022). A host may UPDATE their own event's asks
 * (`event_access_requests_host_answer` has no column list) EXCEPT `kind` and `event_vendor_id` (column grants revoked,
 * migration 20271280900282), and writes their own `vendor_invites` and `event_vendors` freely. So nothing here is
 * keyed on the event alone. A row is admitted only when ALL of these hold:
 *   · a granted, answered claim ask names this shop, and the row is the ask's `event_vendor_id` (not browser-writable;
 *     the approval re-points it to the booking row);
 *   · the ask's requester is the shop's owner or a team member (`vendor_team_members` — no couple writes it);
 *   · a `vendor_invites` row on the same event is `claimed` by that same person for this shop;
 *   · the shop itself unlocked the event (`vendor_event_unlocks`, no INSERT policy — only SECURITY DEFINER RPCs run
 *     by the shop's own members write it: claim finalize, accepting an inquiry, the lead-token paths).
 * The caller still requires the row to name this shop with a booked status.
 */
export async function readApprovedClaimEventVendorIds(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<{ ids: Set<string>; error: string | null; complete: boolean }> {
  const page = (q: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null; count: number | null }>) =>
    readAllPages(
      async (from, to) => {
        const { data, error, count } = await q(from, to);
        return { rows: data ?? null, error: error ? error.message : null, total: count };
      },
      { pageSize: 1000 },
    );
  const [asks, unlocks, team, owner, invites] = await Promise.all([
    page((from, to) =>
      admin
        .from('event_access_requests')
        .select('request_id, event_id, event_vendor_id, requester_user_id, decisions', { count: 'exact' })
        .eq('vendor_profile_id', vendorProfileId)
        .eq('kind', 'claim')
        .eq('status', 'answered')
        .order('request_id', { ascending: true })
        .range(from, to),
    ),
    page((from, to) =>
      admin
        .from('vendor_event_unlocks')
        .select('event_id', { count: 'exact' })
        .eq('vendor_profile_id', vendorProfileId)
        .order('event_id', { ascending: true })
        .range(from, to),
    ),
    page((from, to) =>
      admin
        .from('vendor_team_members')
        .select('user_id', { count: 'exact' })
        .eq('vendor_profile_id', vendorProfileId)
        .order('user_id', { ascending: true })
        .range(from, to),
    ),
    admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
    page((from, to) =>
      admin
        .from('vendor_invites')
        .select('invite_id, vendor_id, claimed_by_user_id', { count: 'exact' })
        .eq('claimed_vendor_profile_id', vendorProfileId)
        .eq('status', 'claimed')
        .order('invite_id', { ascending: true })
        .range(from, to),
    ),
  ]);

  const unlocked = new Set((unlocks.rows as { event_id: string | null }[]).map((u) => u.event_id).filter(Boolean));
  const members = new Set((team.rows as { user_id: string | null }[]).map((m) => m.user_id).filter(Boolean));
  const ownerId = (owner.data as { user_id?: string | null } | null)?.user_id ?? null;
  if (ownerId) members.add(ownerId);

  // Each claimed invite's record → its event (the record may since be merged away, so its event is the join key).
  const inviteRows = invites.rows as { vendor_id: string | null; claimed_by_user_id: string | null }[];
  const recordIds = [...new Set(inviteRows.map((i) => i.vendor_id).filter((v): v is string => Boolean(v)))];
  const records = await readInChunks<{ vendor_id: string; event_id: string }>(recordIds, (chunk) =>
    admin.from('event_vendors').select('vendor_id, event_id').in('vendor_id', chunk),
  );
  const eventOfRecord = new Map(records.rows.map((r) => [r.vendor_id, r.event_id]));
  const claimedBy = new Set(
    inviteRows
      .filter((i) => i.vendor_id && i.claimed_by_user_id && eventOfRecord.has(i.vendor_id))
      .map((i) => `${eventOfRecord.get(i.vendor_id as string)}::${i.claimed_by_user_id}`),
  );

  const ids = new Set<string>();
  for (const a of asks.rows as {
    event_id: string | null;
    event_vendor_id: string | null;
    requester_user_id: string | null;
    decisions: { access?: unknown } | null;
  }[]) {
    if (!a.event_id || !a.event_vendor_id || !a.requester_user_id) continue;
    if (a.decisions?.access !== 'granted') continue;
    if (!unlocked.has(a.event_id)) continue;
    if (!members.has(a.requester_user_id)) continue;
    if (!claimedBy.has(`${a.event_id}::${a.requester_user_id}`)) continue;
    ids.add(a.event_vendor_id);
  }
  const error = asks.error ?? unlocks.error ?? team.error ?? owner.error?.message ?? invites.error ?? records.error?.message ?? null;
  return {
    ids,
    error,
    complete: asks.complete && unlocks.complete && team.complete && !owner.error && invites.complete && !records.error,
  };
}
