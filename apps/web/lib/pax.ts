import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from './supabase/admin';
import { guestListIsClosed } from './guest-list-closed';
import { agreedGuestBase, countIsAnswered, computeAddedPaxSurcharge, countSomebodyGave, type PaxChangeState } from './added-pax-surcharge';
import { HOSTS_OWN_ROLES } from './hosts-own-names';
import { PASSED_AWAY, REPRESENTED_BY, REQUEST_ENTRY_SOURCE } from './guests';
import { eventRowOnce } from '@/lib/event-row-once';
import { withBookingMoney } from '@/lib/event-vendor-money';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { livePaxOf } from './live-pax-source';

// Which guests count toward the live pax (events.headcount_basis). 'attending'
// = sure guests only (owner-locked default). Mirrors the same union in
// lib/guests.ts (kept local so this server module is import-independent).
export type HeadcountBasis = 'attending' | 'attending_plus_maybe' | 'invited';

// ---------------------------------------------------------------------------
// Adaptive Pax Pricing — server-side helpers (2026-06-13).
//
// The "live pax" for an event = max(minimum-pax floor, live headcount on the
// event's basis). It is the vendor-facing number once it tops the floor, and
// the value snapshotted onto a chat_threads inquiry. The pure progress/meter
// helpers live in lib/guests.ts (computePaxProgress); this module holds the
// helpers that need a DB read.
// ---------------------------------------------------------------------------

// Live headcount on a basis (the count query, shared by resolveLivePax +
// finalizeGuestList so the floor math and the finalize snapshot never diverge).
// 🧾 A6-03 (final check 25 Nov): `null` = the count was refused — never 0. Finalizing then refuses rather than freeze a
// guess, and `resolveLivePax` answers PAX_UNREAD (owner Add 35: an unread guest count prices NOTHING).
async function liveHeadcount(
  supabase: SupabaseClient,
  eventId: string,
  basis: HeadcountBasis,
): Promise<number | null> {
  let q = supabase
    .from('guests')
    .select('guest_id', { count: 'exact', head: true })
    .eq('event_id', eventId)
    .is('deleted_at', null)
    // 🛂 A request counts for nothing until Keep or Link (lib/guests.ts).
    .neq('entry_source', REQUEST_ENTRY_SOURCE).eq(PASSED_AWAY, false).is(REPRESENTED_BY, null);
  if (basis === 'invited') {
    q = q.neq('rsvp_status', 'declined');
  } else if (basis === 'attending_plus_maybe') {
    q = q.in('rsvp_status', ['attending', 'maybe']);
  } else {
    q = q.eq('rsvp_status', 'attending');
  }
  const { count, error } = await q;
  if (error) {
    logQueryError('lib/pax.ts liveHeadcount', error, { eventId }, 'graceful_degrade');
    return null;
  }
  return count ?? 0;
}

export type FinalizeState = {
  /** Guest list is finalized — the binding count is frozen. */
  locked: boolean;
  /** The frozen binding count (null until finalized). */
  finalPax: number | null;
  estimatedPax: number | null;
  basis: HeadcountBasis;
  /** The event row was refused — nothing here was read (Add 35: an unread count prices nothing). */
  unread?: boolean;
};

/**
 * The guest list's finalize state — a READ, never a write.
 *
 * ⚖ OWNER RULING 2026-09-30 (DECISION_LOG): *"i must click a finalize to
 * finalize it."* This used to be a lazy auto-finalize: past the guest-list
 * deadline (or `event_date − 14 days` when none was set) the first couple-side
 * page load stamped `guest_count_locked_at`. On a birthday created ON its own
 * day that deadline was already two weeks gone, so the host's first visit to
 * the Guest list locked it, and every add after that was refused. The stamp is
 * now written ONLY by `finalizeGuestList` below, when the host presses Finalize,
 * and nothing in this function may write.
 */
export async function readFinalizeState(
  supabase: SupabaseClient,
  eventId: string,
): Promise<FinalizeState> {
  // From the dashboard's one read of the row when this render opened it (lib/event-row-once.ts);
  // in an action — outside a render — always this read, as before.
  const { data: ev, error: evError } = await eventRowOnce(supabase, eventId, 'estimated_pax, headcount_basis, guest_count_locked_at, final_pax', () =>
    supabase
      .from('events')
      .select('estimated_pax, headcount_basis, guest_count_locked_at, final_pax')
      .eq('event_id', eventId)
      .maybeSingle(),
  );

  const estimatedPax: number | null = ev?.estimated_pax ?? null;
  const basis = (ev?.headcount_basis ?? 'attending') as HeadcountBasis;
  if (evError) {
    logQueryError('lib/pax.ts readFinalizeState', evError, { eventId }, 'graceful_degrade');
    return { locked: false, finalPax: null, estimatedPax: null, basis, unread: true };
  }
  if (!ev) return { locked: false, finalPax: null, estimatedPax, basis };
  const locked = guestListIsClosed({ lockedAt: ev.guest_count_locked_at });
  return { locked, finalPax: locked ? (ev.final_pax ?? null) : null, estimatedPax, basis };
}

/**
 * 🔒 THE FENCE for finalize / reopen: the caller is a HOST (a `couple` member)
 * of this event. Not "can read the event row": a published event page is
 * readable far more widely than it is ownable. Read with the caller's OWN
 * session and scoped by `user_id` explicitly, so RLS is defence in depth and
 * never the fence (an admin's RLS reaches every event).
 */
export async function callerHostsEvent(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
): Promise<'yes' | 'no' | 'unknown'> {
  const { data, error } = await supabase
    .from('event_members')
    .select('event_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .eq('member_type', 'couple')
    .limit(1);
  if (error) return 'unknown';
  return (data ?? []).length > 0 ? 'yes' : 'no';
}

export type FinalizeResult = { ok: true; state: FinalizeState } | { ok: false; error: string };

/**
 * The host presses Finalize. Freezes the binding count at
 * `max(estimated_pax, headcount)` and stamps `guest_count_locked_at`, after
 * which `guard_guest_edits_when_locked` refuses count changes and guests can no
 * longer reply.
 *
 * The WRITE goes through the service-role client because
 * `guard_pax_finalize_columns` reverts any other writer: the binding count is
 * money, and a couple must not be able to PATCH it directly. So the CALLER must
 * pass the signed-in user, and `callerHostsEvent` refuses anyone who is not a
 * host of this event before anything is written.
 */
export async function finalizeGuestList(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
): Promise<FinalizeResult> {
  const hosts = await callerHostsEvent(supabase, eventId, userId);
  if (hosts === 'unknown') return { ok: false, error: 'Couldn’t reach your event just now — nothing was changed.' };
  if (hosts === 'no') return { ok: false, error: 'Only the hosts can finalize this guest list.' };
  const { data: ev, error } = await supabase
    .from('events')
    .select('event_id, estimated_pax, headcount_basis, guest_count_locked_at')
    .eq('event_id', eventId)
    .maybeSingle();
  if (error) return { ok: false, error: 'Couldn’t reach your event just now — nothing was changed.' };
  if (!ev) return { ok: false, error: 'Couldn’t reach your event just now — nothing was changed.' };
  const admin = createAdminClient();
  if (!ev.guest_count_locked_at) {
    const basis = (ev.headcount_basis ?? 'attending') as HeadcountBasis;
    const count = await liveHeadcount(admin, eventId, basis);
    // A refused count would freeze the estimate as the binding headcount — refuse instead, nothing changed.
    if (count === null) return { ok: false, error: 'Couldn’t count your guests just now — nothing was changed.' };
    const computed = Math.max(ev.estimated_pax ?? 0, count);
    const { error: upErr } = await admin
      .from('events')
      .update({
        guest_count_locked_at: new Date().toISOString(),
        // null when there is genuinely nothing to anchor on (no estimate AND no
        // guests): resolveLivePax then returns null = "no pax to price".
        final_pax: computed > 0 ? computed : null,
      })
      .eq('event_id', eventId)
      .is('guest_count_locked_at', null);
    if (upErr) return { ok: false, error: 'Couldn’t finalize just now — nothing was changed.' };
  }
  // Re-read what is actually stored: on a double press the second UPDATE
  // matches nothing, and the first press's frozen count is the true one.
  return { ok: true, state: await readFinalizeState(admin, eventId) };
}

/**
 * The host reopens a finalized list. Clears the stamp AND the frozen count, so
 * adds, RSVP changes and guest replies work again and the live count resumes.
 * Same fence as `finalizeGuestList`: a HOST (`couple` member — the couple and
 * co-hosts) only, checked here on the server before anything is written —
 * never a supplier, the coordinator or a helper (owner 2026-10-07: *"the host
 * of the event not the supplier and coordinator always have the power to
 * unfinalize it as needed"*).
 */
export async function reopenGuestList(
  supabase: SupabaseClient,
  eventId: string,
  userId: string,
): Promise<FinalizeResult> {
  const hosts = await callerHostsEvent(supabase, eventId, userId);
  if (hosts === 'unknown') return { ok: false, error: 'Couldn’t reach your event just now — nothing was changed.' };
  if (hosts === 'no') return { ok: false, error: 'Only the hosts can reopen this guest list.' };
  const admin = createAdminClient();
  const { error: upErr } = await admin
    .from('events')
    .update({ guest_count_locked_at: null, final_pax: null })
    .eq('event_id', eventId);
  if (upErr) return { ok: false, error: 'Couldn’t reopen just now — nothing was changed.' };
  return { ok: true, state: await readFinalizeState(admin, eventId) };
}


/**
 * True when the guest list is finalized — planning edits (add / RSVP / remove)
 * should be blocked. Thin wrapper over readFinalizeState for the guest-mutation
 * pre-checks; the DB trigger guard_guest_edits_when_locked is the backstop.
 */
export async function guestEditsLocked(
  supabase: SupabaseClient,
  eventId: string,
): Promise<boolean> {
  return (await readFinalizeState(supabase, eventId)).locked;
}

/**
 * Live pax = the frozen final_pax once the list is finalized, else
 * max(events.estimated_pax floor, live headcount on the event's basis). Only
 * SURE attending guests count by default (the owner-locked basis). Never
 * finalizes anything itself. Returns null when there's nothing to anchor on.
 */
export async function resolveLivePax(
  supabase: SupabaseClient,
  eventId: string,
): Promise<LivePax> {
  return (await resolveLivePaxWithSource(supabase, eventId)).pax;
}

/**
 * `resolveLivePax`, plus whether the event's ESTIMATE is what set the number (the list counted fewer) — so a screen
 * that shows it can say so (walkthrough 3: "~150 guests" beside a 6-guest list). One decision, `livePaxOf`.
 */
export async function resolveLivePaxWithSource(
  supabase: SupabaseClient,
  eventId: string,
): Promise<{ pax: LivePax; fromEstimate: boolean }> {
  const fin = await readFinalizeState(supabase, eventId);
  // ⚖ OWNER ADD 35 (25 Nov): a refused read prices NOTHING — never the estimate, never a floor of 0. Every caller
  // treats PAX_UNREAD as "no price" and says PAX_UNREAD_WORDS.
  if (fin.unread || fin.locked) return livePaxOf(fin, null) as { pax: LivePax; fromEstimate: boolean };
  const headcount = await liveHeadcount(supabase, eventId, fin.basis);
  return livePaxOf(fin, headcount) as { pax: LivePax; fromEstimate: boolean };
}

/** The guest count could not be read (owner Add 35): no price is computed and nothing is charged. */
export const PAX_UNREAD = 'unread' as const;
/** `resolveLivePax`'s answer: the count · null (nothing to price yet) · PAX_UNREAD (the read was refused). */
export type LivePax = number | null | typeof PAX_UNREAD;
/** What a person reads when the count could not be read (owner Add 35, verbatim). */
export const PAX_UNREAD_WORDS = 'Couldn’t read the guest count. Try again.';
/** A count a price may use: the number, or null for "no price" — PAX_UNREAD and "nothing yet" both price nothing. */
export function priceablePax(pax: LivePax): number | null {
  return pax === PAX_UNREAD ? null : pax;
}

// ---------------------------------------------------------------------------
// Phase 5 — per-vendor surcharge for guests above the quoted count.
// ---------------------------------------------------------------------------

/**
 * MOVED to `lib/added-pax-surcharge.ts` (2026-09-22) so a pure module — and a
 * plain `node:test` file — can import the rule without dragging in the admin
 * client this file needs. Re-exported here under the same name; every existing
 * importer is unchanged. One rule, one place.
 */
export { computeAddedPaxSurcharge } from './added-pax-surcharge';

/** A confirmed booking (the SQL `vendor_requote_blocker` 'deal_locked' set) — the repricer leaves these to Piece 2. */
const BOOKED_STATUSES: ReadonlySet<string> = new Set<string>(BOOKED_EVENT_VENDOR_STATUSES);

export type PaxSurchargeProposal = {
  /** event_vendors.vendor_id (the booking row id). */
  eventVendorId: string;
  label: string;
  state: PaxChangeState;
  livePax: number;
  /** The guests the agreed price covers (`agreedGuestBase`). null = none was agreed and the card names none. */
  quoteBasePax: number | null;
  ratePhp: number;
  block: number;
  /** What the couple is asked to agree to: the charge at today's count, minus what was applied and agreed before. */
  delta: number;
  /** What was applied and agreed for added guests before this change. */
  agreedBefore: number;
  /** 'waiting' = the change the couple has not answered yet: its own count and amount, not today's. */
  waiting?: { changeOrderId: string; pax: number; deltaPhp: number };
};

type GuestCountOrder = { change_order_id: string; event_vendor_id: string; status: string; delta_amount_php: number | string; guest_count: number; acknowledged_at: string | null };
type HeldRow = { event_vendor_id: string; live_pax: number | null; created_at: string };

/** How many of the names on the list are the hosts' own. null = the read was refused. */
async function hostsOwnNamesOn(supabase: SupabaseClient, eventId: string): Promise<number | null> {
  const [members, guests] = await Promise.all([
    supabase.from('event_members').select('guest_id').eq('event_id', eventId).eq('member_type', 'couple'),
    supabase.from('guests').select('guest_id').eq('event_id', eventId).is('deleted_at', null).in('role', [...HOSTS_OWN_ROLES]),
  ]);
  if (members.error || guests.error || !members.data || !guests.data) {
    logQueryError('lib/pax.ts hostsOwnNamesOn', members.error ?? guests.error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const own = new Set([...members.data, ...guests.data].map((r) => r.guest_id as string | null));
  own.delete(null);
  return own.size;
}

/**
 * What a change in the guest count means for one shop's services on one event, for each service with a price per added
 * guest. A booked total never moves here (owner 2026-11-21: "never changes the price by itself"): the shop sends the
 * difference to the couple as a change order (`acceptPaxSurcharge`), and it counts with their yes.
 *
 * A drop gives a negative difference. A read that was refused offers nothing. [] = nothing to say (no rate, no movement,
 * no agreed total, or this count was already answered or held).
 */
export async function fetchVendorPaxProposals(
  supabase: SupabaseClient,
  opts: {
    eventId: string;
    vendorProfileId: string;
    livePax: number | null;
    paxAtInquiry: number | null;
    /** Does the shop's standing quote follow the guest list? null = the read was refused (propose nothing). */
    quoteFollowsGuestList?: boolean | null;
  },
): Promise<PaxSurchargeProposal[]> {
  const { eventId, vendorProfileId, livePax, paxAtInquiry } = opts;
  // 👥💸 ONE PAX MECHANISM, NEVER TWO: a quote with its own per-head rate is repriced by `quote_follow_guest_count` as the
  // list grows, booked ones too (migration 20271341557835). A charge on top would count the same guests twice.
  if (livePax == null || opts.quoteFollowsGuestList !== false) return [];
  const refused = (what: string, error: unknown) => {
    logQueryError(`lib/pax.ts fetchVendorPaxProposals (${what})`, error, { event_id: eventId }, 'graceful_degrade');
    return [];
  };

  // Pricing-view mode (decision #5, Phase 9): in 'final_only' the couple settles the adjustment ONCE, when the count is final.
  const { data: ev, error: evError } = await supabase
    .from('events')
    .select('adaptive_pricing_mode, guest_count_locked_at')
    .eq('event_id', eventId)
    .maybeSingle();
  if (evError || !ev) return refused('event', evError);
  if (ev.adaptive_pricing_mode === 'final_only' && !ev.guest_count_locked_at) return [];

  // 🔒 total_cost_php + pax_surcharge_php come from event_vendor_money_read (#5936), not the row select.
  const { data: rawRows, error: rowsError } = await supabase
    .from('event_vendors')
    .select('vendor_id, category, vendor_name, service_id, status, pax_quote_base, cost_basis_pax')
    .eq('event_id', eventId)
    .eq('marketplace_vendor_id', vendorProfileId);
  if (rowsError) return refused('bookings', rowsError);
  if (!rawRows || rawRows.length === 0) return [];

  const serviceIds = [...new Set(rawRows.map((r) => r.service_id as string | null).filter((v): v is string => !!v))];
  if (serviceIds.length === 0) return [];
  const { data: svcs, error: svcError } = await supabase
    .from('vendor_services')
    .select('vendor_service_id, added_pax_price_php, added_pax_block, base_pax')
    .in('vendor_service_id', serviceIds);
  if (svcError) return refused('services', svcError);
  const rated = new Map((svcs ?? []).filter((s) => (s.added_pax_price_php ?? 0) > 0).map((s) => [s.vendor_service_id as string, s]));
  if (rated.size === 0) return []; // no price per added guest → nothing to say (owner fallback)

  const [rows, hostNames, orders, holds] = await Promise.all([
    withBookingMoney(supabase, eventId, rawRows),
    hostsOwnNamesOn(supabase, eventId),
    supabase
      .from('vendor_change_orders')
      .select('change_order_id, event_vendor_id, status, delta_amount_php, guest_count, acknowledged_at')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId)
      .not('guest_count', 'is', null)
      .returns<GuestCountOrder[]>(),
    // When a price was held (`declinePaxSurcharge`): the booking keeps the count, the audit keeps the time.
    supabase.from('pax_change_audit').select('event_vendor_id, live_pax, created_at').eq('event_id', eventId).eq('vendor_profile_id', vendorProfileId).returns<HeldRow[]>(),
  ]);
  if (hostNames === null) return [];
  if (orders.error || !orders.data) return refused('changes', orders.error);
  if (holds.error || !holds.data) return refused('held prices', holds.error);
  // Only the hosts' own names are listed: nothing was added yet.
  if (countSomebodyGave(livePax, hostNames) === null) return [];

  const out: PaxSurchargeProposal[] = [];
  for (const r of rows) {
    const svc = r.service_id ? rated.get(r.service_id) : undefined;
    // Only a total somebody agreed to can change.
    if (!svc || r.total_cost_php == null) continue;
    const mine = orders.data.filter((o) => o.event_vendor_id === r.vendor_id);
    const ratePhp = svc.added_pax_price_php as number;
    const block = svc.added_pax_block ?? 1;
    const base = agreedGuestBase({ onBooking: r.pax_quote_base, asked: paxAtInquiry, cardCovers: svc.base_pax ?? null, hostNames });
    const agreedBefore = Number(r.pax_surcharge_php ?? 0) + mine.filter((o) => o.status === 'accepted').reduce((sum, o) => sum + Number(o.delta_amount_php), 0);
    const said = { eventVendorId: r.vendor_id, label: r.vendor_name ?? r.category ?? 'Service', livePax, quoteBasePax: base, ratePhp, block, agreedBefore };

    const open = mine.find((o) => o.status === 'proposed');
    if (open) {
      out.push({ ...said, state: 'waiting', delta: 0, waiting: { changeOrderId: open.change_order_id, pax: open.guest_count, deltaPhp: Number(open.delta_amount_php) } });
      continue;
    }
    const delta = base === null ? 0 : computeAddedPaxSurcharge({ livePax, quoteBasePax: base, ratePhp, block }) - agreedBefore;
    const answers = mine.flatMap((o) =>
      o.status === 'accepted' || o.status === 'declined' ? [{ guests: o.guest_count, said: o.status === 'accepted' ? ('yes' as const) : ('no' as const), at: o.acknowledged_at }] : [],
    );
    const heldAt = holds.data.filter((h) => h.event_vendor_id === r.vendor_id && h.live_pax === r.cost_basis_pax).map((h) => h.created_at).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    const held = r.cost_basis_pax == null ? null : { guests: r.cost_basis_pax, at: heldAt ?? null };
    if (countIsAnswered({ livePax, delta, held, answers })) continue;
    const booked = BOOKED_STATUSES.has(String(r.status));
    if (base === null) {
      out.push({ ...said, state: booked ? 'no_number' : 'not_booked', delta: 0 });
      continue;
    }
    if (delta === 0) continue;
    out.push({ ...said, state: booked ? 'ask' : 'not_booked', delta });
  }
  return out;
}
