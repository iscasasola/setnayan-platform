'use server';

/**
 * A change in the guest count, answered by the shop (Adaptive Pax Pricing, phase 5).
 *
 * 🔑 IT NEVER MOVES A BOOKED TOTAL (owner 2026-11-21, "Yes to all" item 1: a drift from the booked count "is shown to both
 * sides and never changes the price by itself"). The shop SENDS the difference to the couple as a change order; the total
 * moves with their yes, and only there. Or the shop holds its price. The amount is worked out again here, never taken from
 * the page.
 */

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supplierThreadPageHref } from '@/lib/upcoming-schedule-door';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { mayChangeClient } from '@/lib/vendor-role';
import { PAX_UNREAD, resolveLivePax, fetchVendorPaxProposals, type PaxSurchargeProposal } from '@/lib/pax';
import { standingQuoteFollowsGuestList } from '@/lib/quote-pax-follow.server';
import { raiseShopChangeOrder } from '@/lib/shop-change-order.server';
import { guestCountChangeWords } from '@/lib/added-pax-surcharge';
import { floorFlagOf } from '@/lib/change-floor';
import { formatPhp } from '@/lib/php';

type Resolved = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  eventId: string;
  shop: { id: string; name: string | null };
  livePax: number;
  /** What the change in the count means for this booking now; null = nothing is waiting for an answer. */
  change: PaxSurchargeProposal | null;
};

// Shared guard + the numbers worked out again, for both actions. Null (the caller changes nothing) when it is not theirs
// to answer, the booking is gone, or there is no live count.
async function resolve(formData: FormData): Promise<Resolved | null> {
  const eventVendorId = String(formData.get('event_vendor_id') ?? '');
  if (!eventVendorId) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return null;

  const admin = createAdminClient();
  const { data: ev } = await admin.from('event_vendors').select('vendor_id, event_id, marketplace_vendor_id').eq('vendor_id', eventVendorId).maybeSingle();
  // Ownership gate: the shop may only answer for a booking that is theirs.
  if (!ev || ev.marketplace_vendor_id !== profile.vendor_profile_id) return null;
  // …and only by someone who handles this client.
  if (!(await mayChangeClient(supabase, user.id, profile.vendor_profile_id, ev.event_id))) return null;

  const livePaxRead = await resolveLivePax(admin, ev.event_id);
  // ⚖ OWNER ADD 35: an unread guest count prices NOTHING — nothing is computed, written or sent.
  if (livePaxRead == null || livePaxRead === PAX_UNREAD) return null;

  const [{ data: thread, error: threadError }, quoteFollowsGuestList] = await Promise.all([
    admin.from('chat_threads').select('pax_at_inquiry').eq('thread_id', String(formData.get('thread_id') ?? '')).eq('event_id', ev.event_id).eq('vendor_profile_id', profile.vendor_profile_id).maybeSingle(),
    standingQuoteFollowsGuestList(admin, ev.event_id, profile.vendor_profile_id),
  ]);
  if (threadError) {
    console.error('[pax] the count they asked with could not be read:', threadError.message);
    return null;
  }
  const changes = await fetchVendorPaxProposals(admin, {
    eventId: ev.event_id,
    vendorProfileId: profile.vendor_profile_id,
    livePax: livePaxRead,
    paxAtInquiry: thread?.pax_at_inquiry ?? null,
    quoteFollowsGuestList,
  });
  return {
    supabase,
    userId: user.id,
    eventId: ev.event_id,
    shop: { id: profile.vendor_profile_id, name: profile.business_name },
    livePax: livePaxRead,
    change: changes.find((c) => c.eventVendorId === eventVendorId) ?? null,
  };
}

function refresh(threadId: string) {
  if (threadId) revalidatePath(supplierThreadPageHref(threadId));
  revalidatePath('/vendor-dashboard/messages');
}

/** Send the difference to the couple as a change order. The booking total does not move here. */
export async function acceptPaxSurcharge(formData: FormData): Promise<void> {
  const threadId = String(formData.get('thread_id') ?? '');
  const say = (notice: string): never => {
    refresh(threadId);
    redirect(threadId ? `${supplierThreadPageHref(threadId)}?notice=${notice}` : '/vendor-dashboard/messages');
  };
  // An older page, or a request made by hand, still asks for the charge itself: that door is closed.
  if (formData.get('ask_the_couple') !== '1') return say('pax_ask_first');

  const r = await resolve(formData);
  if (!r?.change) return say('pax_not_sent');
  const { change } = r;
  if (change.state === 'waiting') return say('pax_already_sent');
  if (change.state !== 'ask' || change.quoteBasePax === null) return say('pax_not_sent');
  // The couple is asked for what the shop saw and pressed, never for another amount.
  if (Number(formData.get('live_pax')) !== change.livePax || Number(formData.get('delta_php')) !== change.delta) return say('pax_moved');

  const words = guestCountChangeWords({ ...change, quoteBasePax: change.quoteBasePax }, formatPhp);
  const { error } = await raiseShopChangeOrder(r.supabase, {
    eventId: r.eventId,
    eventVendorId: change.eventVendorId,
    shop: r.shop,
    userId: r.userId,
    title: words.title,
    description: words.description,
    deltaPhp: change.delta,
    guestCount: change.livePax,
  });
  if (!error) return say('pax_sent');
  // One open question per booking (`vendor_change_orders_one_open_guest_count`): somebody of the shop was first.
  if (error.code === '23505') return say('pax_already_sent');
  console.error('[pax] the change was not sent:', error.message);
  return say(floorFlagOf(error.message) ? 'pax_floor' : 'pax_not_sent');
}

/** Acknowledge the new count but hold the price (no amount changes, nobody is asked). */
export async function declinePaxSurcharge(formData: FormData): Promise<void> {
  const threadId = String(formData.get('thread_id') ?? '');
  const r = await resolve(formData);
  if (!r?.change || r.change.state === 'waiting') return;
  const { change } = r;
  const admin = createAdminClient();
  const { data: held, error } = await admin
    .from('event_vendors')
    // The count the price covers is kept with the decision, when there is one.
    .update({ cost_basis_pax: r.livePax, ...(change.quoteBasePax === null ? {} : { pax_quote_base: change.quoteBasePax }) })
    .eq('vendor_id', change.eventVendorId)
    .select('total_cost_php, pax_surcharge_php')
    .maybeSingle();
  // H-3 (supplier audit 2026-11-17): nothing moved → nothing is audited.
  if (error || !held) {
    console.error('[pax] hold refused:', error?.message ?? 'no row');
    refresh(threadId);
    return;
  }
  // Append-only HQ audit (Phase 6), best effort: a price that was held keeps its total and its charge.
  const { error: auditError } = await admin.from('pax_change_audit').insert({
    event_id: r.eventId,
    event_vendor_id: change.eventVendorId,
    vendor_profile_id: r.shop.id,
    action: 'decline',
    live_pax: r.livePax,
    quote_base_pax: change.quoteBasePax,
    rate_php: change.ratePhp,
    prev_surcharge_php: held.pax_surcharge_php ?? 0,
    new_surcharge_php: held.pax_surcharge_php ?? 0,
    prev_total_php: held.total_cost_php ?? 0,
    new_total_php: held.total_cost_php ?? 0,
  });
  if (auditError) console.error('[pax] the held price was not audited:', auditError.message);
  refresh(threadId);
}
