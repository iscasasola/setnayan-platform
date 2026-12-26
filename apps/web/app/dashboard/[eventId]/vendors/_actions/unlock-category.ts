'use server';

/**
 * unlockCategoryWithInquiry — "add a category" from the Unlock-more-categories
 * page (owner 2026-06-02).
 *
 * The customer Vendors page shows ONLY categories the couple has a vendor in
 * (active = has ≥1 pick). Adding a category here must therefore land at least
 * one vendor so the category becomes active AND so "every category they add has
 * at least 1 vendor inquired" (owner). We:
 *
 *   1. Pick the BEST-FIT vendor — the top of the locked tier ladder
 *      (Favorites → Boosted → Top-rated → Nearest), hard-scoped to the group's
 *      canonical services, via searchCategoryVendors().
 *   2. Add them to the couple's picks (event_vendors 'considering') → the
 *      category is now active and renders on the Vendors page.
 *   3. Fire a real inquiry: follow the vendor (satisfies the iteration 0019
 *      follow-gate RLS) → open the chat thread → post the first couple message
 *      (a booking inquiry that lands in the vendor's inbox).
 *
 * NOTE — this COUPLE-side path never burns tokens: unlocking a category opens a
 * chat thread + vendor_inquiry_received notification only. The region-weighted
 * token burn is a VENDOR-side charge and it is LIVE — it fires when the vendor
 * ACCEPTS the inquiry (chat acceptInquiry → unlock_vendor_event burns 1–3
 * region-banded tokens for Pro/Enterprise). So nothing is charged here, by
 * design, but the inquiry this creates does carry a real downstream burn.
 *
 * Best-effort on the message: a messaging hiccup (e.g. an event_moderators-only
 * host that sendChatMessage's couple-role check doesn't recognize) must NOT
 * undo the pick. We add the vendor regardless and report inquired=false.
 */

import { eventCandidateDays } from '@/lib/event-chat-title';
import { revalidatePath } from 'next/cache';
import { eventIsOver } from '@/lib/event-is-over.server';
import { supplierInquiryBody } from '@/lib/supplier-inquiry-opening';
import { resolveProfileByEvent } from '@/lib/event-type-profile';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLAN_GROUPS } from '@/lib/wedding-plan-groups';
import { getCanonicalBuckets, servicesForPlanGroup } from '@/lib/vendor-counts';
import { getTaxonomy } from '@/lib/taxonomy-db';
import {
  eventVendorCategoryForCardKind,
  eventVendorCategoryKeyForCardKind,
} from '@/lib/event-vendor-category';
import { searchCategoryVendors } from './category-search';
import { followVendor } from '@/lib/follow-actions';
import { sendChatMessage } from '@/lib/chat-actions';
import { recordThreadInterests, type InterestSeed } from '@/lib/thread-interests';
import { priceablePax, resolveLivePax } from '@/lib/pax';
import {
  resolveIsReturning,
  stampThreadProvenance,
} from '@/lib/inquiry-attribution';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { demoBookingRefusal } from '@/lib/demo-scope';
import { workedOurEventFirst } from '@/lib/work-credits.server';

export type UnlockCategoryResult =
  | { status: 'ok'; inquired: boolean; vendorName: string | null }
  | { status: 'already_active' }
  | { status: 'no_vendor' }
  | { status: 'not_signed_in' }
  | { status: 'not_secured' }
  | { status: 'not_a_member' }
  | { status: 'invalid_group' }
  | { status: 'error'; message: string };

/* The opening now comes from the event's PROFILE — see
   lib/supplier-inquiry-opening.ts. It was one hard-coded sentence sent for every
   celebration type, so a family arranging a WAKE introduced themselves to a
   supplier by saying they were planning a wedding and would love to hear about
   packages. Two files carried it byte-identically; both now ask the profile. */

/** Group → canonical services (tightest-first), the same ladder as category-search.ts — read off the live taxonomy. */
async function canonicalsForGroup(groupId: string): Promise<string[]> {
  const g = PLAN_GROUPS.find((x) => x.id === groupId);
  if (!g) return [];
  return servicesForPlanGroup(await getCanonicalBuckets(), g);
}

export async function unlockCategoryWithInquiry(input: {
  eventId: string;
  groupId: string;
  /** How many best-fit vendors to inquire for this group (1–5 · default 1). Onboarding's Your Plan
   *  fan-out passes the couple's per-category count; the dashboard unlock-more page omits it (→ 1). */
  count?: number;
  /**
   * Inquiry-source taxonomy (Creator Economy PR-C · owner 2026-07-17). Both of
   * this action's trigger surfaces are RECOMMENDATION surfaces — the vendor is
   * the best-fit pick, not the couple's own find:
   *   'first_pick' (default) — the dashboard "Unlock more categories" page's
   *     best-fit inquiry ("First Pick Recommendation").
   *   'auto_build' — the onboarding "reach my best matches" fan-out + its
   *     held-picks flush ("Auto Build Recommendation").
   */
  inquirySource?: 'first_pick' | 'auto_build';
}): Promise<UnlockCategoryResult> {
  await refuseLimitedHelper(input.eventId, null);
  const eventId = String(input.eventId ?? '').trim();
  const groupId = String(input.groupId ?? '').trim();
  const want = Math.max(1, Math.min(5, Math.round(input.count ?? 1)));
  const inquirySource =
    input.inquirySource === 'auto_build' ? 'auto_build' : 'first_pick';
  if (!eventId || !groupId) return { status: 'invalid_group' };

  const canonicals = await canonicalsForGroup(groupId);
  if (canonicals.length === 0) return { status: 'invalid_group' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };
  // Anon-draft guard: block an anonymous user from fanning a chat message out
  // to vendors (vendors burn tokens to answer; replies would bounce to the
  // placeholder email). Require securing the account first. The onboarding
  // commit fan-out skips this call for anon users, so this guard is the
  // belt-and-suspenders floor for the dashboard "Add category" path.
  if (user.is_anonymous) return { status: 'not_secured' };

  // Membership gate — events RLS restricts the read to members.
  const { data: ev } = await supabase
    .from('events')
    .select('event_id, event_date, date_candidates')
    .eq('event_id', eventId)
    .maybeSingle();
  if (!ev) return { status: 'not_a_member' };

  // Already added? Idempotent — any non-archived pick in this group's
  // canonical services means the category is already active.
  const { data: existingPicks } = await supabase
    .from('event_vendors')
    .select('vendor_id')
    .eq('event_id', eventId)
    .in('category', canonicals)
    .is('archived_at', null)
    .limit(1);
  if (existingPicks && existingPicks.length > 0) {
    return { status: 'already_active' };
  }

  // Candidate vendors = top of the locked tier ladder, scoped to this group.
  // count=1 (dashboard) → the single best-fit; count>1 (onboarding fan-out) → the top-N.
  const search = await searchCategoryVendors({ eventId, groupId });
  const candidates = search.results.slice(0, want);
  if (candidates.length === 0) return { status: 'no_vendor' };

  // adminClient bypasses vendor_services RLS (same pattern as the other add actions).
  const admin = createAdminClient();
  // 🤝 After the last day: "They worked our event" first.
  const after = await workedOurEventFirst(admin, eventId, candidates[0]!.vendorProfileId);
  if (after) return { status: 'error', message: after };
  const done = new Set<string>();
  let inquiredAny = false;
  let addedAny = false;
  let firstVendorName: string | null = null;
  // Canonical→tile lookup for the dual-write of category_key (PR-2). Cached per
  // request; the inserted `category` is a vendor_services canonical key, so its
  // tile comes from the live taxonomy map (null when unknown — safe expand-phase).
  const tax = await getTaxonomy();
  // Live pax to snapshot onto each new inquiry (Adaptive Pax Pricing Phase 3).
  // Same for every vendor in this event → resolve once. null = nothing to send.
  // Owner Add 35: an unread count snapshots nothing.
  const livePax = priceablePax(await resolveLivePax(supabase, eventId));

  for (const cand of candidates) {
    const vendorProfileId = cand.vendorProfileId;
    if (done.has(vendorProfileId)) continue;
    done.add(vendorProfileId);

    // Resolve the exact active service + category the vendor serves within the group.
    const { data: svc } = await admin
      .from('vendor_services')
      .select('vendor_service_id, category')
      .eq('vendor_profile_id', vendorProfileId)
      .in('category', canonicals)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();
    if (!svc) continue;
    // 🧪 A real event never adds a demo shop; a demo event adds only demo shops (owner 2026-11-06, lib/demo-scope.ts).
    if (await demoBookingRefusal(admin, { eventId, vendorProfileId })) continue;
    const category = svc.category as string;
    const serviceId = svc.vendor_service_id as string;

    const { data: prof } = await admin
      .from('vendor_profiles')
      .select('business_name')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    const vendorName = prof?.business_name ?? cand.name ?? 'Supplier';

    // 1. Add the vendor → the category is now active.
    //
    // 🛑 `category` here is a `vendor_services` card kind — a coverage LEAF, or
    // a tier-2 TILE id. `event_vendors.category` is the strict enum
    // `vendor_category`, which has neither `live_band` nor `host_mc` in it. The
    // raw value made the insert answer `22P02` and the `continue` below swallowed
    // it, so "add this category" reported no vendor for a shop that was right
    // there. Same defect, same day, as the public-profile inquiry — one resolver
    // for both.
    const tileForKind = tax.map[category]?.tile ?? null;
    const { error: insertErr } = await supabase.from('event_vendors').insert({
      event_id: eventId,
      category: eventVendorCategoryForCardKind(category, tileForKind, tax),
      category_key: eventVendorCategoryKeyForCardKind(category, tileForKind, tax),
      vendor_name: vendorName,
      status: 'considering',
      marketplace_vendor_id: vendorProfileId,
      service_id: serviceId,
    });
    if (insertErr) {
      // LOUD. This used to be a bare `continue`: the couple was told "no vendor"
      // for a shop the search had already found, with nothing anywhere saying why.
      // eslint-disable-next-line no-console
      console.error(
        '[unlock-category] a best-fit shop was found and could NOT be added to the picks',
        {
          eventId,
          vendorProfileId,
          cardKind: category,
          error: insertErr.message,
        },
      );
      continue;
    }
    addedAny = true;
    if (firstVendorName === null) firstVendorName = vendorName;

    // 2. Auto-inquiry (best-effort). follow → thread → first couple message.
    try {
      await followVendor(vendorProfileId);
      // Provenance stamps only a BRAND-NEW thread (CTA-click lock: the origin
      // that started the thread keeps the credit) — detect before the upsert,
      // which resolves an existing (event, vendor) pair to an UPDATE.
      const { data: priorThread } = await supabase
        .from('chat_threads')
        .select('thread_id')
        .eq('event_id', eventId)
        .eq('vendor_profile_id', vendorProfileId)
        .maybeSingle();
      const { data: thread } = await supabase
        .from('chat_threads')
        .upsert(
          {
            event_id: eventId,
            vendor_profile_id: vendorProfileId,
            created_by_user_id: user.id,
            // Push the live pax onto the thread (Adaptive Pax Pricing Phase 3);
            // the immutable at-inquiry snapshot is set once just below.
            ...(livePax != null ? { pax_current: livePax } : {}),
          },
          { onConflict: 'event_id,vendor_profile_id' },
        )
        .select('thread_id, pax_at_inquiry')
        .single();
      if (thread?.thread_id) {
        // Snapshot the count the vendor first quoted against, exactly once.
        if (livePax != null && thread.pax_at_inquiry == null) {
          await supabase
            .from('chat_threads')
            .update({ pax_at_inquiry: livePax })
            .eq('thread_id', thread.thread_id);
        }
        // Inquiry-source taxonomy (PR-C): this is a recommendation-driven
        // inquiry — 'first_pick' (dashboard unlock) or 'auto_build' (onboarding
        // fan-out / held-picks flush) — plus the returning-customer companion
        // flag. New threads only; best-effort.
        if (!priorThread?.thread_id) {
          const returning = await resolveIsReturning(vendorProfileId, eventId);
          await stampThreadProvenance(thread.thread_id, {
            inquirySource,
            isReturning: returning,
          });
        }
        const msg = new FormData();
        msg.set('thread_id', thread.thread_id);
        msg.set(
          'body',
          // 📅 No date on the event → "no date yet", never "for our date" (Build 5 F3).
          supplierInquiryBody(await resolveProfileByEvent(eventId), {
            dated: Boolean((ev as { event_date?: string | null }).event_date),
            candidateDays: (ev as { event_date?: string | null }).event_date
              ? null
              : eventCandidateDays({ eventDate: null, precision: null, candidates: (ev as { date_candidates?: unknown }).date_candidates }),
            over: await eventIsOver(supabase, eventId),
          }),
        );
        // sendChatMessage posts as 'couple' + fires vendor_inquiry_received on
        // the first message. No return_to → it returns without redirecting.
        await sendChatMessage(msg);
        inquiredAny = true;

        // Structured per-service interest context (owner-locked 2026-06-12
        // "multi-service inquiry mapping"). The resolved service is the
        // 'initial' interest; this vendor's price-included vendor_service_links
        // are recorded as 'linked' (informational ✓-included context, never a
        // separate unlock). Best-effort — recordThreadInterests never throws,
        // and the inquiry already landed regardless.
        const seeds: InterestSeed[] = [
          { vendorServiceId: serviceId, categoryKey: category, source: 'initial' },
        ];
        const { data: links } = await admin
          .from('vendor_service_links')
          .select('linked_canonical_service')
          .eq('vendor_service_id', serviceId);
        for (const link of links ?? []) {
          const key = (link as { linked_canonical_service?: string | null })
            .linked_canonical_service;
          if (key) {
            seeds.push({ vendorServiceId: null, categoryKey: key, source: 'linked' });
          }
        }
        await recordThreadInterests(supabase, {
          threadId: thread.thread_id,
          addedByRole: 'couple',
          seeds,
        });
      }
    } catch {
      /* best-effort — the pick stands even if the message fails */
    }
  }

  if (!addedAny) return { status: 'no_vendor' };

  revalidatePath(`/dashboard/${eventId}/vendors`, 'layout');
  revalidatePath(`/dashboard/${eventId}`, 'layout');
  return { status: 'ok', inquired: inquiredAny, vendorName: firstVendorName };
}
