import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { bookingUndoneAt } from './cancelled-quote';
import { lockRequestStateOf } from '@/lib/lock-request-state';
import type { ThreadLockHandshake } from '@/lib/lock-freeze-copy';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/vendor-funnel';
import { categoriesForTile, homeTileForRow } from '@/lib/shortlist-taxonomy';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { formatDayKeyLabel } from '@/lib/build-date-window';
import type { CategoryBooked } from '@/lib/book-both';

/**
 * IS THE BOOKING BEHIND THIS CHAT THREAD ACTUALLY BOOKED, OR MERELY ASKED?
 *
 * The chat thread is where the couple presses "🔒 Lock this deal", and under
 * PR-H that press only ASKS. The card that reports the outcome sits in the
 * thread for BOTH people, so both pages need one answer to the same question —
 * and deriving it twice is how two screens come to disagree.
 *
 * 🔑 SCOPED BY THE PAIR THE THREAD IS ALREADY ABOUT. `eventId` and
 * `vendorProfileId` both come off the thread row the caller has already been
 * authorized against; this reads NOTHING that is not the handshake state of
 * that one booking — three columns, no money, no guest data, no schedule.
 *
 * ⚠ WHICH CLIENT TO PASS, AND WHY IT IS NOT THE SAME ON BOTH SIDES.
 * `event_vendors` has FOUR policies in production and every one of them is
 * couple- or moderator-scoped — **a supplier cannot read this table through
 * their own session at all**. So the couple's surfaces pass their OWN session
 * client (RLS is the boundary, as it should be) and the supplier's surfaces
 * pass the admin client scoped to their own `vendor_profile_id`, which is the
 * shape already shipping in `fetchLockAgreementRequests` and on the customer
 * card. Passing the session client on the supplier's side is not a security
 * improvement — it silently returns nothing, and the card falls back to the
 * vague line.
 */
export type { ThreadLockHandshake };

export async function fetchThreadLockHandshake(
  client: SupabaseClient,
  args: {
    eventId: string;
    vendorProfileId: string | null;
    /**
     * S10 · "Book both?" — the couple's page ONLY. Also asks whether this supplier's category already holds a booking
     * (`categoryBooked`). Never set on the supplier's side: it names the couple's OTHER suppliers, which are not theirs
     * to read, and the question is the host's alone (only a host books).
     */
    withCategoryBooked?: boolean;
  },
): Promise<ThreadLockHandshake | null> {
  const { eventId, vendorProfileId } = args;
  if (!eventId || !vendorProfileId) return null;

  const { data, error } = await client
    .from('event_vendors')
    .select('vendor_id, status, lock_request_state, lock_request_expires_at, lock_requested_at, lock_agreed_at, lock_request_cancelled_at, category, category_key')
    .eq('event_id', eventId)
    .eq('marketplace_vendor_id', vendorProfileId)
    // A covered cascade line carries no request of its own — only the anchor is
    // ever asked. An archived row is a withdrawn booking. Same floors the
    // supplier's own Answers Desk read carries.
    .or('package_role.is.null,package_role.eq.anchor')
    .is('archived_at', null)
    .order('lock_requested_at', { ascending: false, nullsFirst: false })
    .limit(1);

  // A refused or failed read must NOT be reported as "no booking" — that would
  // downgrade a real "Deal locked" to the vague line for reasons nobody can
  // see. Null means "unknown", and the card's unknown branch says only what is
  // certainly true.
  if (error) {
    console.error('[thread-lock-handshake] read failed', error);
    return null;
  }

  const row = (data ?? [])[0] as
    | {
        vendor_id: string | null;
        status: string | null;
        lock_request_state: string | null;
        lock_request_expires_at: string | null;
        lock_agreed_at: string | null;
        lock_request_cancelled_at: string | null;
        category: string | null;
        category_key: string | null;
      }
    | undefined;
  if (!row) {
    // Nobody on the list — or a helper whose part does not open Suppliers, for whom an empty read proves nothing. So the
    // yes/no is asked once more past that gate, and only the yes/no leaves here. A pick set aside because another shop
    // was booked (`archived_by_lock_of`) is not a cancel: it comes back by itself.
    const { data: still, error: stillError } = await createAdminClient()
      .from('event_vendors')
      .select('vendor_id')
      .eq('event_id', eventId)
      .eq('marketplace_vendor_id', vendorProfileId)
      .or('archived_at.is.null,archived_by_lock_of.not.is.null')
      .limit(1);
    if (stillError) console.error('[thread-lock-handshake] could not check whether the shop is still on the list', stillError);
    if (stillError || (still ?? []).length > 0) return null;
    return { state: 'none', expiresAt: null, eventVendorId: null, bookingGone: true };
  }

  const categoryBooked = args.withCategoryBooked && row.vendor_id ? await readCategoryBooked(client, eventId, row) : null;

  const state = lockRequestStateOf(
    { status: row.status, lock_request_state: row.lock_request_state },
    isLockHandshakeEnabled(),
  );
  // The shop had agreed and the couple undid it: a cancelled booking, though the shop is still on the list. A quote they
  // accepted SINCE then is a new one, waiting to be booked, and is never called cancelled.
  const undoneAt = state === 'cancelled' ? bookingUndoneAt(row) : null;
  let bookingGone = false;
  if (undoneAt) {
    const { data: since, error: sinceError } = await client
      .from('vendor_proposals')
      .select('proposal_id')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .eq('status', 'accepted')
      .gte('resolved_at', undoneAt)
      .limit(1);
    if (sinceError) console.error('[thread-lock-handshake] could not read the quotes accepted since the cancel', sinceError);
    bookingGone = !sinceError && (since ?? []).length === 0;
  }
  return {
    state,
    ...(bookingGone ? { bookingGone: true } : {}),
    expiresAt: row.lock_request_expires_at ?? null,
    eventVendorId: row.vendor_id ?? null,
    ...(categoryBooked ? { categoryBooked } : {}),
  };
}

/**
 * S10 · the OTHER suppliers already booked in this supplier's category (the row My list draws it under — Photo & Video
 * is one category, as shipped). Booked is `BOOKED_EVENT_VENDOR_STATUSES`, the one definition. A failed or refused
 * read returns null — "could not prove a booking" — so Lock asks nothing and behaves exactly as it shipped; asking a
 * question built on a guess is worse than not asking.
 */
async function readCategoryBooked(
  client: SupabaseClient,
  eventId: string,
  row: { vendor_id: string | null; category: string | null; category_key: string | null },
): Promise<CategoryBooked | null> {
  if (!row.category) return null;
  const tile = homeTileForRow({ category: row.category, category_key: row.category_key });
  if (!tile) return null;
  const categories = categoriesForTile(tile);
  if (categories.length === 0) return null;
  const [others, event, taxonomy] = await Promise.all([
    client
      .from('event_vendors')
      .select('vendor_id, vendor_name, category, category_key')
      .eq('event_id', eventId)
      .in('category', categories)
      .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
      .or('package_role.is.null,package_role.eq.anchor')
      .is('archived_at', null)
      .neq('vendor_id', row.vendor_id as string),
    client.from('events').select('event_date, event_date_precision').eq('event_id', eventId).maybeSingle(),
    // The category's name as My list prints it — the live taxonomy, never a hand-kept copy.
    getTaxonomy(),
  ]);
  if (others.error) {
    console.error('[thread-lock-handshake] category read failed', others.error);
    return null;
  }
  // The same row My list draws them under — a key that refines the enum to another row is another category.
  const names = ((others.data ?? []) as Array<{ vendor_name: string | null; category: string; category_key: string | null }>)
    .filter((o) => homeTileForRow(o) === tile)
    .map((o) => (o.vendor_name ?? '').trim())
    .filter((n) => n.length > 0);
  if (names.length === 0) return null;
  // A day only when one is committed — a month-only plan has no "Jun 12" to name (the vendors page's own rule).
  const ev = event.error ? null : (event.data as { event_date: string | null; event_date_precision: string | null } | null);
  const day = ev?.event_date && (ev.event_date_precision ?? 'day') === 'day' ? formatDayKeyLabel(ev.event_date.slice(0, 10)) : null;
  return { categoryLabel: taxonomy.tileLabel[tile] ?? tile, bookedNames: names, dateLabel: day };
}
