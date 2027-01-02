import 'server-only';
import { getCurrentUser } from '@/lib/auth';
import { readQueuePlace } from '@/lib/verify-queue.server';
import { queueLine, ticketLine } from '@/lib/verify-queue';
import type { SupabaseClient } from '@supabase/supabase-js';
import { notAvailableWindowFilter } from '@/lib/not-available';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { moodboardLibraryAccessForProfile } from '@/lib/moodboard-library-access';
import { getInspirationParts } from '@/lib/inspiration-parts-db';

import { businessProfileChecklist, profileGaps, type VendorProfileRow } from '@/lib/vendor-profile';
import { cardsToCount, cardToFinish, offerProgress, type SetupCard, type UnfinishedCard } from '@/lib/supplier-setup';
import { coverIsSet, inclusionsAreSet, priceIsSet, unmetPublishRequirements } from '@/lib/service-publish-gate';
import { tierCaps } from '@/lib/vendor-tier-caps';
import { VENDOR_CATEGORIES } from '@/lib/vendors';

/** The coarse profile categories (`syncProfileFromCoverages` preserves the same set beside the leaves). */
const COARSE_SERVICE_KEYS: ReadonlySet<string> = new Set<string>(VENDOR_CATEGORIES);
import {
  PapersAreTheOwners,
  fetchLatestApplication,
  countCompleteRequiredSlots,
  seedDraftAfterSendBack,
  sentBackSlotKeys,
  verificationSubmitMissing,
  REQUIRED_DOC_COUNT,
  type DocUploadMap,
} from '@/lib/vendor-verification';
import {
  buildFirstStepsRail,
  type FirstStepsRail,
  type VerificationAppStatus,
} from '@/lib/vendor-first-steps';

/**
 * The DB-touching half of the vendor order-of-operations rail. The ordering
 * rules live in the pure `lib/vendor-first-steps.ts` so they stay unit-testable;
 * this only gathers live state and hands it over.
 *
 * COSTS ALMOST NOTHING ON A LIVE SHOP. Returns null after ONE cheap read as soon
 * as the shop is verified — a verified vendor has finished the rail, so the
 * Overview must not pay four more queries per render to be told so.
 *
 * ⚠ `verification_state` is NOT in `FULL_VENDOR_PROFILE_SELECT`, so it cannot be
 * read off the row the caller already holds — it is probed here, the same way
 * My Shop, the subscription page and the marketplace all probe it. Reading it
 * off `profile` would return undefined, which compares unequal to 'verified' and
 * would show a live shop a getting-started rail forever.
 *
 * FAIL-SOFT THROUGHOUT. Every read degrades to its "not done yet" value rather
 * than throwing. A rail is a nudge; it must never be the thing that takes down
 * the vendor's home page. The one asymmetry worth naming: a failed read makes a
 * step look UNFINISHED, which nags a vendor who is actually done. That is the
 * safe direction — the opposite (a failed read reading as "done") would tell a
 * vendor to stop working on the step that is blocking their own approval.
 */
export async function fetchVendorFirstStepsState(
  supabase: SupabaseClient,
  profile: VendorProfileRow,
  /**
   * 🔢 WHAT THE CALLER ALREADY READ (simpler supplier dashboard, 2026-10-14 — Today must not grow).
   *   `verified` — the shop's `verification_state === 'verified'`, read by Today in its ONE `vendor_profiles`
   *                row read; when given, this function does not read it again. Absent → probed here, as before.
   *   `blocks`   — days marked not available and bookings from outside (steps 4 and 5), counted from the
   *                calendar-blocks read Today already makes for Coming up. Absent → both steps read as not done.
   */
  known: { verified?: boolean; blocks?: { notAvailable: number; outside: number } } = {},
): Promise<FirstStepsRail | null> {
  const vendorProfileId = (profile as { vendor_profile_id: string }).vendor_profile_id;

  const verified = known.verified ?? (await isShopVerified(supabase, vendorProfileId));
  if (verified) return null;

  // The profile checklist needs no query — it is derived from the row the
  // Overview already loaded.
  const profileChecklist = businessProfileChecklist(profile);

  // 🌱🖼 The inspiration library is a counted step for the trades that supply a part (frame B6, owner 2026-10-23).
  // 🧩 Asked of the live parts (③0-b) INSIDE the batch below, never before it — a read awaited up here was one more
  // round on Today (`the-supplier-today-reads-together.test.ts`). Today starts the same `cache()`d read first thing.
  const libraryRead = getInspirationParts().then(async (parts) => {
    const open = moodboardLibraryAccessForProfile(profile, parts).allowed;
    return { open, count: open ? await countOwnLibraryPhotos((profile as { user_id?: string | null }).user_id ?? null) : undefined };
  });
  const [applicationRead, serviceRead, customerCount, shopWideDaysOff, library] =
    await Promise.all([
      fetchLatestApplication(supabase, vendorProfileId, async () => (await getCurrentUser())?.id ?? null).catch((err: unknown) => (err instanceof PapersAreTheOwners ? ('the_owners' as const) : null)),
      readVendorServiceCards(supabase, vendorProfileId),
      countVendorCustomers(vendorProfileId),
      // Step 4 — a shop-wide day off belongs to no schedule, so Today's schedules read cannot see it. Asked only
      // here, on a shop not yet approved (the one that sees this rail), and only when the caller counted the rest.
      known.blocks ? countShopWideDaysOff(supabase, vendorProfileId) : Promise.resolve(0),
      libraryRead,
    ]);
  const libraryOpen = library.open;
  const libraryCount = library.count;

  // A teammate is asked for no papers; whether they are being checked is on the shop's own row.
  const papersAreTheOwners = applicationRead === 'the_owners';
  const application = applicationRead === 'the_owners' ? null : applicationRead;
  const checking = papersAreTheOwners && (await shopIsBeingChecked(supabase, vendorProfileId));
  // Sent back, the paper that needs a new copy is not in: counted as the next draft starts (`seedDraftAfterSendBack`).
  const filed = (application?.doc_uploads ?? {}) as DocUploadMap;
  const uploads = application?.status === 'rejected' ? seedDraftAfterSendBack(filed) : filed;

  // 🖼 The logo is its own step (owner 2026-10-22), so Your details counts the rest.
  const details = profileChecklist.items.filter((i) => i.key !== 'logo');
  const gaps = profileGaps(profileChecklist);

  return buildFirstStepsRail({
    verified,
    profileDone: details.filter((i) => i.ok).length,
    profileTotal: details.length,
    hasLogo: !gaps.logoMissing,
    serviceCount: serviceRead.count,
    unfinishedCard: serviceRead.toFinish,
    // 🔢 Each real service once — never the coarse profile category beside its own leaf (owner 2026-10-29).
    offer: serviceRead.cards
      ? offerProgress(
          (profile as { services?: string[] | null }).services ?? [],
          serviceRead.cards,
          COARSE_SERVICE_KEYS,
          // 🔢 Never more than the plan lets this shop make (`cardsToCount`). The row handed in carries neither column
          // today (`FULL_VENDOR_PROFILE_SELECT`), so this reads the Free allowance — the right one here: this rail is
          // drawn only for a shop not yet verified, and no plan opens before the papers (`canUse`). A comped or founder
          // shop that could make more simply finishes the step sooner — never a step that cannot finish.
          cardsToCount(
            tierCaps((profile as { tier_state?: string | null }).tier_state).serviceCardsTotal,
            (profile as { is_founder?: boolean | null }).is_founder === true,
          ),
        )
      : null,
    docsStatus: checking ? 'pending_review' : ((application?.status as VerificationAppStatus | undefined) ?? 'none'),
    papersAreTheOwners,
    // 🔢 One count: the three required papers (owner 2026-10-22; three since 2026-11-14) — never every upload.
    docsIn: countCompleteRequiredSlots(uploads),
    docsTotal: REQUIRED_DOC_COUNT,
    // The ONE source of truth for why Submit is refused, shared with the
    // Get-verified stepper so the rail can never invent a different reason.
    submitMissing: verificationSubmitMissing({ uploads }),
    customerCount,
    notAvailableCount: (known.blocks?.notAvailable ?? 0) + shopWideDaysOff,
    outsideCount: known.blocks?.outside ?? 0,
    // A send-back that named its papers says its reason on those papers only (owner 2026-11-14, "Only the named one").
    rejectionReason:
      sentBackSlotKeys(uploads).length > 0 ? null : ((application?.decision_reason as string | null) ?? null),
    // 🎫 The ticket and place in line while the papers wait (owner 2 Dec 2026).
    queueWords: await readQueuePlace(application).then((p) => (p ? `${queueLine(p)} ${ticketLine(p)}.` : null)),
    inspiration: libraryOpen ? { count: libraryCount } : null,
  });
}

/**
 * The shop owner's live photos in the inspiration library (not retired) — the step's "done". Service role, the same
 * read Your collections makes (`moodboard_library_assets.uploaded_by`). Refused → undefined → "not done": a nudge,
 * never a false tick.
 */
async function countOwnLibraryPhotos(userId: string | null): Promise<number | undefined> {
  if (!userId) return undefined;
  try {
    const { count, error } = await createAdminClient()
      .from('moodboard_library_assets')
      .select('asset_id', { count: 'exact', head: true })
      .eq('uploaded_by', userId)
      .is('retired_at', null);
    if (error) {
      logQueryError('first-steps: inspiration library count', error, { user_id: userId }, 'graceful_degrade');
      return undefined;
    }
    return count ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Service cards authored by this shop, in ANY state. Deliberately unfiltered by
 * `is_active`: the step asks "have you built one yet", and a vendor who built a
 * card and left it unlisted HAS done the step. Filtering here would reset their
 * progress for using a feature exactly as intended.
 *
 * `toFinish`: a card that still lacks what the publish gate asks is not built yet, so with nothing else the step stays
 * open and names what is left. What's included is read only when no card is live (a new shop's few cards).
 */
async function readVendorServiceCards(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<{ count: number; cards: SetupCard[] | null; toFinish: UnfinishedCard | null }> {
  // 🔢 The cards themselves (not a head count) — "What you offer" counts them PER SERVICE (Good · Better · Best,
  // owner 2026-10-28). Still one read. Every card counts, listed or not, as before.
  const { data, error } = await supabase
    .from('vendor_services')
    .select('vendor_service_id, category, title, starting_price_php, is_active, primary_photo_r2_key')
    .eq('vendor_profile_id', vendorProfileId)
    .limit(500);
  // A refused read is NOT MEASURED, never zero: the step reads "not done" (the safe side, see the header) and the
  // fold says it could not load — `cards: null`, never an empty list that would read as "no cards".
  if (error || !data) {
    if (error) console.error('[supabase-error] lib/vendor-first-steps.server.ts · from:vendor_services.select', error);
    return { count: 0, cards: null, toFinish: null };
  }
  const rows = data as Array<{ vendor_service_id: string; category: string; title: string | null; starting_price_php: number | null; is_active: boolean | null; primary_photo_r2_key: string | null }>;
  const cards = rows.map(
    (r) => ({ id: r.vendor_service_id, service: r.category, title: r.title, pricePhp: r.starting_price_php }),
  );
  if (rows.length === 0 || rows.some((r) => r.is_active)) return { count: cards.length, cards, toFinish: null };
  const inc = await supabase
    .from('vendor_service_inclusions')
    .select('vendor_service_id, label')
    .in('vendor_service_id', rows.map((r) => r.vendor_service_id))
    .limit(2000);
  if (inc.error) console.error('[supabase-error] lib/vendor-first-steps.server.ts · from:vendor_service_inclusions.select', inc.error);
  const lines = inc.data as Array<{ vendor_service_id: string; label: string | null }> | null;
  const toFinish = cardToFinish(
    rows.map((r) => ({
      id: r.vendor_service_id,
      live: false,
      unmet: lines
        ? unmetPublishRequirements({
            hasCover: coverIsSet(r.primary_photo_r2_key),
            hasPrice: priceIsSet(r.starting_price_php),
            hasInclusions: inclusionsAreSet(lines.filter((l) => l.vendor_service_id === r.vendor_service_id).map((l) => l.label)),
          })
        : null,
    })),
  );
  return { count: cards.length, cards, toFinish };
}

/**
 * Days off marked for the whole shop (`pool_id` null), not yet over — a one-off that ends today or later, or a REPEAT
 * (every Sunday …, step 2: its stored range is only the first occurrence, so `blocked_until` alone would drop it).
 * A failed read → 0 (step not done — the safe side).
 */
async function countShopWideDaysOff(supabase: SupabaseClient, vendorProfileId: string): Promise<number> {
  const { count, error } = await supabase
    .from('vendor_calendar_blocks')
    .select('block_id', { count: 'exact', head: true })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('block_source', 'manual')
    .is('pool_id', null)
    .or(notAvailableWindowFilter(new Date().toISOString()));
  if (error) console.error('[supabase-error] lib/vendor-first-steps.server.ts · from:vendor_calendar_blocks.select', error);
  return error || count == null ? 0 : count;
}

/**
 * Couples on this vendor's books — the same population My Customers shows:
 * every event they are attached to. Counts shortlist rows too, because both QRs
 * put a couple here and the step is "bring in the customers you already have".
 *
 * ⚠ ADMIN CLIENT, NOT THE SHOP'S SESSION (audit 2026-11-10, C2). `event_vendors` has NO vendor SELECT policy, so
 * on the shop's own session this count is a silent 0 and the step could never read as done. Scoped by the id of
 * the profile the caller resolved from the shop's own session — the sanctioned shape named in
 * `app/vendor-dashboard/a-shop-cannot-read-its-own-booking.test.ts`.
 */
async function countVendorCustomers(vendorProfileId: string): Promise<number> {
  try {
    const { count, error } = await createAdminClient()
      .from('event_vendors')
      .select('vendor_id', { count: 'exact', head: true })
      .eq('marketplace_vendor_id', vendorProfileId);
    if (error) console.error('[supabase-error] lib/vendor-first-steps.server.ts · from:event_vendors.select', error);
    return error || count == null ? 0 : count;
  } catch (err) {
    // Fail-soft like every read in this rail: an unreachable admin client reads "not done yet", never a crash.
    console.error('[supabase-error] lib/vendor-first-steps.server.ts · countVendorCustomers', err);
    return 0;
  }
}

/**
 * Soft probe for the shop's verification state.
 *
 * FAILS TOWARD SHOWING THE RAIL. On a read error this returns false, so an
 * already-verified shop would briefly see a getting-started rail — visibly odd
 * but harmless, and every step in it reads `done`. The opposite default would
 * hide the rail from the brand-new vendor who is the entire reason it exists.
 */
async function isShopVerified(supabase: SupabaseClient, vendorProfileId: string): Promise<boolean> {
  return (await stateRowOf(supabase, vendorProfileId))?.verification_state === 'verified';
}

/** Setnayan is checking the shop's papers. Unread is "no": the rail then only leaves the papers to the owner. */
async function shopIsBeingChecked(supabase: SupabaseClient, vendorProfileId: string): Promise<boolean> {
  return (await stateRowOf(supabase, vendorProfileId))?.verification_state === 'pending_review';
}

async function stateRowOf(supabase: SupabaseClient, vendorProfileId: string): Promise<{ verification_state: string | null } | null> {
  try {
    const { data } = await supabase
      .from('vendor_profiles')
      .select('verification_state')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    return data as { verification_state: string | null } | null;
  } catch {
    return null;
  }
}

