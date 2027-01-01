// ============================================================================
// VendorMarketplaceInfo — Services · Contact · Reviews surfaces on the
// per-vendor workspace page when the vendor is marketplace-linked.
//
// Owner directive 2026-05-22 (verbatim):
//   "For marketplace-linked vendors (event_vendors row with marketplace_vendor_id
//    set), the dedicated vendor page should also surface full profile info
//    from the marketplace: services (vendor_services), contact information
//    (phone, email, website from vendor_profiles), reviews (vendor_reviews).
//    Currently the page is sparse for marketplace vendors too."
//
// ⚖ SUPERSEDED IN PART 2026-09-10 — the "phone, email" half of that directive.
// Owner: "our goal is to let them integrate their event with the vendor they
// find. not to let them communicate outside the app". The Contact card now
// carries the in-app way to reach the shop instead.
// ⚖ SUPERSEDED AGAIN 2026-09-11 (DECISION_LOG Q3, "Never show links") — the
// website link this comment used to say "stays" is gone too; only city stays.
//
// Three cards rendered as a stacked group below the existing Payments /
// Documents / Schedules grid. Each card empty-states politely if the data
// doesn't exist (no services published, no public contact, no reviews yet).
//
// Graceful degradation:
//   - Catches Postgres 42P01 (undefined table) + 42703 (undefined column)
//     when prod doesn't yet have a given migration applied. Each section
//     skips silently — the workspace page keeps rendering.
//   - All three lookups happen server-side via the regular RLS-scoped
//     client. vendor_profiles, vendor_services, vendor_reviews, and the
//     vendor_review_stats view all expose public read for marketplace
//     consumption (per 20260514100000_vendor_reviews.sql + sibling
//     migrations).
//
// V1 scope: READ ONLY. The "Leave a review" flow lives on the dedicated
// /vendors/[eventVendorId]/review page (existing). This component just
// surfaces what the marketplace already has.
//
// Entry points (orphan-prevention per feedback_setnayan_orphan_prevention):
//   - vendors/[eventVendorId]/workspace/page.tsx renders this once for any
//     event_vendors row whose marketplace_vendor_id is set + the
//     marketplaceProfile fetch returns data.
// ============================================================================

import { shopPath } from '@/lib/shop-address';
import type { ReactNode } from 'react';
import { ShopLink } from '@/app/_components/shop-link';
import Link from 'next/link';
import {
  MessageCircle,
  Star,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { logQueryError } from '@/lib/supabase/error-detect';
import { displayServiceLabel } from '@/lib/vendors';
import { formatPhpRounded } from '@/lib/php';
import {
  type VendorServiceRow,
} from '@/lib/vendor-services';
import {
  REVIEW_AXIS_LABEL,
  type ReviewAxis,
  formatStarRating,
  fetchTrustedReviewStats,
  parseReviewerDisplay,
  shownCoupleName,
  type ReviewWithCouple,
  type ReviewStatsRow,
  type TrustedReviewStatsRow,
} from '@/lib/reviews';
import { formatCount } from '@/lib/format-number';

// ----------------------------------------------------------------------------
// Server-side fetch helpers
//
// Wrapped in dedicated functions instead of inlined in the workspace page so
// (a) the workspace page reads cleanly + (b) each section can independently
// fail silently. The 42P01 / 42703 graceful-degrade pattern matches the
// existing budget.ts buildVendorPricingLookup() approach (see
// CLAUDE.md 2026-05-20 row 450 + feedback_setnayan_latest_spec_priority).
// ----------------------------------------------------------------------------

/**
 * 🚪 NO EMAIL, NO PHONE — BY CONSTRUCTION (owner 2026-09-10: "our goal is to
 * let them integrate their event with the vendor they find. not to let them
 * communicate outside the app"). This card used to hand the couple the shop's
 * `tel:` and `mailto:`. The two fields are no longer SELECTED, so no later edit
 * to the card can print what the page never fetched. The couple reaches the
 * shop through the conversation on this page (`reach`, below).
 * `website` is still SELECTED (the saved value is never deleted — My Shop can
 * still read it) but, per the owner's 2026-09-11 ruling (Q3: "Never show
 * links"), no longer RENDERED here — see ContactCard below.
 */
export type MarketplaceContact = {
  website: string | null;
  location_city: string | null;
};

function isMissingRelation(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42P01' || error?.code === '42703';
}

/**
 * Fetch the shop's website + city off vendor_profiles. Returns null when the
 * row is missing or RLS denies. Graceful 42P01 / 42703 → null.
 *
 * Read-only fields only — the workspace page already pulls business_name
 * + logo_url for the header from the same row earlier in the request, so
 * this helper deliberately returns the subset the new Contact card needs.
 *
 * `supabase` may be either the couple RLS client (default) OR an admin client.
 * The workspace page passes an admin client for the couple's OWN picked vendor
 * (ownership already proven via the event_vendors row), so a claimed-but-
 * UNPUBLISHED vendor (is_published=false) still hydrates instead of coming back
 * empty from the public-read RLS. See the caller for the ownership proof.
 */
export async function fetchMarketplaceContact(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<MarketplaceContact | null> {
  try {
    const { data, error } = await supabase
      .from('vendor_profiles')
      .select('website, location_city')
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    if (error) {
      if (isMissingRelation(error)) return null;
      // Soft-fail on RLS or transient errors — log + skip the section.
      // eslint-disable-next-line no-console
      console.error('[fetchMarketplaceContact] error', error.message);
      return null;
    }
    return (data ?? null) as MarketplaceContact | null;
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('[fetchMarketplaceContact] threw', e);
    return null;
  }
}

/**
 * Fetch active vendor_services rows. Empty array on any failure (table missing,
 * RLS, transient). Drives the Services card.
 *
 * `supabase` may be either the couple RLS client (default) OR an admin client.
 * The workspace page passes an admin client for the couple's OWN picked vendor
 * (ownership already proven via the event_vendors row) so an unpublished claimed
 * vendor's services still render — same rationale as fetchMarketplaceContact.
 */
export async function fetchMarketplaceServices(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<VendorServiceRow[] | null> {
  // ⚠ `[]` AND "WE COULD NOT READ IT" WERE THE SAME ANSWER, on a panel that
  // ⚠ tells a couple what the supplier they booked actually offers. A refusal
  // ⚠ printed a shop with nothing on its shelves. `null` now means unknown; an
  // ⚠ empty array still means the honest, measured none — and the table simply
  // ⚠ not existing yet keeps returning `[]`, because that IS nothing to show.
  try {
    const { data, error } = await supabase
      .from('vendor_services')
      .select(
        'vendor_service_id,public_id,vendor_profile_id,category,starting_price_php,crew_size,crew_meal_required,is_active,created_at,updated_at',
      )
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_active', true)
      .order('created_at', { ascending: true });
    if (error) {
      if (isMissingRelation(error)) return [];
      logQueryError(
        'fetchMarketplaceServices',
        error,
        { vendor_profile_id: vendorProfileId },
        'graceful_degrade',
      );
      return null;
    }
    return (data ?? []) as VendorServiceRow[];
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('[fetchMarketplaceServices] threw', e);
    return null;
  }
}

// This couple-facing panel renders NO provenance pill, so the receipt-backed
// `booked_through_setnayan` / `via_vendor_import` columns are not fetched or
// carried here — they would be a dead fetch. Narrow the lib row to omit them.
export type MarketplaceReview = Omit<
  ReviewWithCouple,
  'booked_through_setnayan' | 'via_vendor_import'
>;

export type MarketplaceReviewsData = {
  stats: ReviewStatsRow;
  /**
   * ANTI-FRAUD (2026-07-05): trusted (receipt-backed, arm's-length) aggregate.
   * The couple-facing hero average + count read this; `stats` still backs the
   * per-star histogram + the review list.
   */
  trustedStats: TrustedReviewStatsRow;
  reviews: MarketplaceReview[];
  /**
   * FALSE when the review list read was refused or threw — then `reviews` is
   * empty because nothing was read, and the card must not say the supplier
   * "still has no review" (S41, reads-are-honest).
   */
  reviewsMeasured: boolean;
};

/**
 * Fetch up to 5 most-recent reviews + the stats row. Graceful-degrades each
 * piece independently — if vendor_reviews exists but the stats view doesn't,
 * the reviews still render with a zeroed stats fallback.
 */
export async function fetchMarketplaceReviews(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<MarketplaceReviewsData> {
  const fallbackStats: ReviewStatsRow = {
    vendor_profile_id: vendorProfileId,
    avg_rating_overall: 0,
    total_count: 0,
    count_5_star: 0,
    count_4_star: 0,
    count_3_star: 0,
    count_2_star: 0,
    count_1_star: 0,
  };

  let stats = fallbackStats;
  let reviews: MarketplaceReview[] = [];
  let reviewsMeasured = true;
  // ANTI-FRAUD (2026-07-05): trusted aggregate for the hero average + count.
  // Fail-soft inside fetchTrustedReviewStats → 0/0 when the view is missing.
  const trustedStats = await fetchTrustedReviewStats(supabase, vendorProfileId);

  try {
    const statsRes = await supabase
      .from('vendor_review_stats')
      .select(
        'vendor_profile_id,avg_rating_overall,total_count,count_5_star,count_4_star,count_3_star,count_2_star,count_1_star',
      )
      .eq('vendor_profile_id', vendorProfileId)
      .maybeSingle();
    if (statsRes.error) console.error('[supabase-error] app/dashboard/[eventId]/_components/vendor-marketplace-info.tsx · from:vendor_review_stats.select', statsRes.error);
    if (!statsRes.error && statsRes.data) {
      stats = {
        vendor_profile_id: statsRes.data.vendor_profile_id as string,
        avg_rating_overall: Number(statsRes.data.avg_rating_overall ?? 0),
        total_count: Number(statsRes.data.total_count ?? 0),
        count_5_star: Number(statsRes.data.count_5_star ?? 0),
        count_4_star: Number(statsRes.data.count_4_star ?? 0),
        count_3_star: Number(statsRes.data.count_3_star ?? 0),
        count_2_star: Number(statsRes.data.count_2_star ?? 0),
        count_1_star: Number(statsRes.data.count_1_star ?? 0),
      };
    }
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('[fetchMarketplaceReviews] stats threw', e);
  }

  try {
    const reviewsRes = await supabase
      .from('vendor_reviews')
      .select(
        'review_id,public_id,vendor_profile_id,event_id,couple_user_id,rating_overall,rating_communication,rating_quality,rating_value,rating_on_time,body,vendor_reply,vendor_reply_at,created_at,reviewer_display',
      )
      .eq('vendor_profile_id', vendorProfileId)
      .order('created_at', { ascending: false })
      .limit(5);
    if (reviewsRes.error) {
      console.error('[supabase-error] app/dashboard/[eventId]/_components/vendor-marketplace-info.tsx · from:vendor_reviews.select', reviewsRes.error);
      reviewsMeasured = false;
    }
    if (!reviewsRes.error && reviewsRes.data) {
      const baseReviews = reviewsRes.data as Array<{
        review_id: string;
        public_id: string;
        vendor_profile_id: string;
        event_id: string;
        couple_user_id: string | null;
        rating_overall: number;
        rating_communication: number;
        rating_quality: number;
        rating_value: number;
        rating_on_time: number;
        body: string | null;
        vendor_reply: string | null;
        vendor_reply_at: string | null;
        created_at: string;
        reviewer_display?: string | null;
      }>;

      // Attribute each review to the EVENT's couple (events.display_name), never
      // to whoever physically submitted it — a delegated coordinator submitting
      // the host review must not leak their personal name. Best-effort: a
      // missing/blank event display name surfaces as "Verified couple".
      const eventIds = Array.from(
        new Set(baseReviews.map((r) => r.event_id).filter((id): id is string => !!id)),
      );
      const nameByEvent = new Map<string, string | null>();
      if (eventIds.length > 0) {
        try {
          const eventsRes = await supabase
            .from('events')
            .select('event_id, display_name')
            .in('event_id', eventIds);
          if (eventsRes.error) console.error('[supabase-error] app/dashboard/[eventId]/_components/vendor-marketplace-info.tsx · from:events.select', eventsRes.error);
          if (!eventsRes.error) {
            for (const row of eventsRes.data ?? []) {
              const name = (row.display_name as string | null) ?? null;
              nameByEvent.set(
                row.event_id as string,
                name && name.trim().length > 0 ? name : null,
              );
            }
          }
        } catch {
          // best-effort — fallback to "Verified couple"
        }
      }

      reviews = baseReviews.map((r) => ({
        ...r,
        // "Shown as" (6 Nov): the couple's name, or its initials when they chose so.
        reviewer_display: parseReviewerDisplay(r.reviewer_display),
        couple_display_name: shownCoupleName(nameByEvent.get(r.event_id) ?? null, parseReviewerDisplay(r.reviewer_display)),
      }));
    }
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('[fetchMarketplaceReviews] reviews threw', e);
    reviewsMeasured = false;
  }

  return { stats, trustedStats, reviews, reviewsMeasured };
}

// ----------------------------------------------------------------------------
// Rendered surfaces
// ----------------------------------------------------------------------------

export type VendorMarketplaceInfoProps = {
  /** `null` = we could not read them. `[]` = measured, they have none. */
  services: VendorServiceRow[] | null;
  contact: MarketplaceContact | null;
  reviewsData: MarketplaceReviewsData;
  vendorBusinessName: string;
  vendorProfileSlug: string | null;
  /**
   * The /dashboard/[eventId]/vendors/[eventVendorId]/review route — surfaced
   * as the "Write a review" CTA on the Reviews card once the booking is
   * delivered/complete. The page already gates the route on delivered status
   * (see /review/page.tsx + reviews/actions.ts), so this is purely a deep-
   * link convenience.
   */
  reviewLinkHref: string | null;
  /**
   * The IN-APP way to reach this shop — the conversation's open/start control,
   * built by the workspace from the same pieces its Conversation panel uses.
   * It stands where the email and phone used to, so the Contact card is never
   * a blank where a control was.
   */
  reach?: ReactNode;
};

export function VendorMarketplaceInfo({
  services,
  contact,
  reviewsData,
  vendorBusinessName,
  vendorProfileSlug,
  reviewLinkHref,
  reach = null,
}: VendorMarketplaceInfoProps) {
  // If literally every section has zero data AND no contact, render nothing
  // — the workspace page has plenty of empty real estate already and a card
  // grid of empty-states reads as broken even if every individual empty
  // state copy is polite.
  // An unread services list counts as "something" — the panel has to stay up so
  // it can say it could not read them, rather than vanishing on a failed read.
  const hasAnything =
    services === null ||
    services.length > 0 ||
    Boolean(contact?.location_city) ||
    reach !== null ||
    reviewsData.stats.total_count > 0;
  if (!hasAnything) {
    // Still render the Services + Reviews polite-empty surfaces so the host
    // knows what's coming, but suppress the Contact card when there's no
    // contact data. Mirrors the public profile UX on /v/[slug] which only
    // surfaces contact links when fields are set.
    return (
      // 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 5 · 6 · 12 · 13 · 14): one column on every screen (never side-by-side
      // cards), each part a section in grey capitals over plain hairline rows; money and the rating bold in the body
      // face; a failed read is one amber line, an empty one a plain line — no dashed boxes.
      <div className="space-y-2">
        <ServicesCard services={services} vendorBusinessName={vendorBusinessName} />
        <ReviewsCard
          data={reviewsData}
          vendorBusinessName={vendorBusinessName}
          vendorProfileSlug={vendorProfileSlug}
          reviewLinkHref={reviewLinkHref}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <ServicesCard services={services} vendorBusinessName={vendorBusinessName} />
      <ContactCard contact={contact} vendorBusinessName={vendorBusinessName} reach={reach} />
      <ReviewsCard
        data={reviewsData}
        vendorBusinessName={vendorBusinessName}
        vendorProfileSlug={vendorProfileSlug}
        reviewLinkHref={reviewLinkHref}
      />
    </div>
  );
}

// ----------------------------------------------------------------------------
// Services card
// ----------------------------------------------------------------------------

function ServicesCard({
  services,
  vendorBusinessName,
}: {
  services: VendorServiceRow[] | null;
  vendorBusinessName: string;
}) {
  return (
    <section id="vendor-services" aria-labelledby="vendor-services-heading">
      <h2 id="vendor-services-heading" className="mb-1 mt-[18px] flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
        <Sparkles aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
        Services
      </h2>

      {services === null ? (
        /*
         * 🚨 THE SENTENCE BELOW BLAMES SOMEBODY ELSE FOR OUR FAILED READ.
         * "hasn't published a service list yet" is a claim about the supplier's
         * own behaviour, and it was printed whenever this read was refused —
         * to the couple who booked them. An absence we did not measure is never
         * somebody else's fault to state.
         */
        <ReadRefusedNotice what={`what ${vendorBusinessName} offers`} />
      ) : services.length === 0 ? (
        <p className="py-2 text-sm text-ink/70">
          {vendorBusinessName} hasn&rsquo;t published a service list yet. Ask them
          in chat — final quotes happen there anyway.
        </p>
      ) : (
        <ul className="divide-y divide-ink/10">
          {services.map((s) => (
            <li key={s.vendor_service_id}>
              <ServiceRow row={s} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ServiceRow({ row }: { row: VendorServiceRow }) {
  const isCrewMeals = row.category === 'crew_meals';
  // CHAT-23 (walk 16 Nov 2026): a shop's service row stores a TAXONOMY tile (`lights_sound`), not only the
  // VendorCategory enum — this printed the raw key once per row. `displayServiceLabel` reads both vocabularies.
  const label = displayServiceLabel(row.category);
  const priceLabel =
    row.starting_price_php !== null && row.starting_price_php > 0
      ? `from ${formatPhpRounded(row.starting_price_php)}`
      : 'Inquire';
  const crewParts: string[] = [];
  if (row.crew_size !== null && row.crew_size > 0) {
    crewParts.push(`${row.crew_size} crew on-site`);
  }
  if (row.crew_meal_required && !isCrewMeals) {
    crewParts.push('crew meal required');
  }
  return (
    <div className="flex min-h-14 flex-col justify-center py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[15px] font-semibold text-ink">{label}</p>
        <p className="text-[15px] font-bold tabular-nums text-ink">{priceLabel}</p>
      </div>
      {crewParts.length > 0 ? (
        <p className="mt-0.5 text-[13px] text-ink/70">{crewParts.join(' · ')}</p>
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Contact card
// ----------------------------------------------------------------------------

function ContactCard({
  contact,
  vendorBusinessName,
  reach,
}: {
  contact: MarketplaceContact | null;
  vendorBusinessName: string;
  reach: ReactNode;
}) {
  return (
    <section id="vendor-contact" aria-labelledby="vendor-contact-heading">
      <h2 id="vendor-contact-heading" className="mb-1 mt-[18px] flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
        <MessageCircle aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
        Contact
      </h2>

      {/* The shop's phone and email used to sit here as tap-to-call and
          tap-to-email. They are gone on purpose (see MarketplaceContact); the
          sentence and the control below are what replaced them. */}
      <p className="py-1 text-sm text-ink/70">
        You talk to {vendorBusinessName} here on Setnayan — every message, quote
        and booking stays with this event.
      </p>
      {reach}
      {/* The shop's own website used to sit here as a link-out. Owner ruling
          2026-09-11 (DECISION_LOG "SEVEN SUPPLIER-SIDE QUESTIONS" Q3): "Never
          show links" — no tappable website link, before or after booking (the
          2026-09-10 note above this component that kept "website + city" is
          superseded by this later, stricter ruling; the saved value stays in
          the database, only the render is gone).
          `lib/no-door-out-of-the-app.test.ts` Rule 5 fails on a website href
          anywhere on a couple-facing surface. */}
      {contact?.location_city ? (
        <ul className="divide-y divide-ink/10">
          <li className="py-2 text-sm text-ink/70">{contact.location_city}</li>
        </ul>
      ) : null}
    </section>
  );
}

// ----------------------------------------------------------------------------
// Reviews card — compact hero metric + up to 5 most recent
// ----------------------------------------------------------------------------

function ReviewsCard({
  data,
  vendorBusinessName,
  vendorProfileSlug,
  reviewLinkHref,
}: {
  data: MarketplaceReviewsData;
  vendorBusinessName: string;
  vendorProfileSlug: string | null;
  reviewLinkHref: string | null;
}) {
  const { trustedStats, reviews, reviewsMeasured } = data;
  return (
    <section id="vendor-reviews" aria-labelledby="vendor-reviews-heading" className="space-y-1">
      <header className="mb-1 mt-[18px] flex flex-wrap items-center justify-between gap-3">
        <h2 id="vendor-reviews-heading" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
          <Star aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
          Reviews
        </h2>
        {vendorProfileSlug ? (
          <ShopLink
            href={`${shopPath(vendorProfileSlug)}#reviews`}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-sn-accent"
            target="_blank"
            rel="noopener noreferrer"
          >
            See all
          </ShopLink>
        ) : null}
      </header>

      <ReviewsHero trusted={trustedStats} />

      {!reviewsMeasured ? (
        <p role="status" className="py-2 text-sm text-warn-800">
          Couldn&rsquo;t load {vendorBusinessName}&rsquo;s reviews right now — not the same as none.
        </p>
      ) : reviews.length === 0 ? (
        <div className="py-2">
          <p className="text-sm text-ink/70">
            {vendorBusinessName} still has no review.
          </p>
          {/*
            🔴 THIS PROMISED "a review request 24 hours after the event" —
            CTRL-B3 build 11, fixed 2026-09-22. Three things were wrong with it:
            nothing generated a request at all (the review is gated on
            `service_marked_complete_at`, set on 0 of 51 bookings and never
            asked for until CTRL-B2); the code's own intervals are 7 and 30
            days, not 24 hours; and `vendor_reviews` is empty, so it had never
            once happened.

            🔑 THE REPLACEMENT NAMES NO DURATION AT ALL. The brief asked for the
            displayed number to be derived from the same constant `reviewState`
            uses — but a sentence with no number cannot drift from one, and the
            steps are what a couple actually needs to know. A hand-typed
            duration in copy is exactly how this said 24 hours in the first place.
          */}
          {/* Said only while it is still ahead: once the review is open, the button says it. */}
          {reviewLinkHref ? null : (
            <p className="mt-1 text-[13px] text-ink/70">
              A review opens once your supplier confirms they delivered and you
              confirm you received it.
            </p>
          )}
          {reviewLinkHref ? (
            <Link
              href={reviewLinkHref}
              className="ab ab-brand mt-2 inline-flex min-h-11 items-center justify-center"
            >
              Write a review
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="divide-y divide-ink/10">
          {reviews.map((r) => (
            <li key={r.review_id}>
              <ReviewRow review={r} vendorName={vendorBusinessName} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReviewsHero({ trusted }: { trusted: TrustedReviewStatsRow }) {
  // ANTI-FRAUD (2026-07-05): couple-facing hero reads the TRUSTED aggregate.
  const hero = trusted.trusted_avg_rating;
  const count = trusted.trusted_review_count;
  if (count === 0) {
    return (
      <div className="flex min-h-11 items-center gap-3 py-2">
        <Star className="h-5 w-5 text-ink/25" strokeWidth={1.5} />
        <span className="text-sm text-ink/70">No reviews yet.</span>
      </div>
    );
  }
  return (
    <div className="flex min-h-14 items-center gap-3 py-2">
      <Star
        className={`h-5 w-5 ${hero > 0 ? 'fill-warn-400 text-warn-500' : 'text-ink/25'}`}
        strokeWidth={1.5}
      />
      <span className="text-[28px] font-bold leading-none tabular-nums text-ink">
        {hero > 0 ? formatStarRating(hero) : '—'}
      </span>
      <span className="text-[13px] text-ink/70">
        {formatCount(count)} review{count === 1 ? '' : 's'}
      </span>
    </div>
  );
}

const AXIS_ORDER: ReadonlyArray<ReviewAxis> = [
  'communication',
  'quality',
  'value',
  'on_time',
];

function ReviewRow({ review, vendorName }: { review: MarketplaceReview; vendorName: string }) {
  const author =
    review.couple_display_name && review.couple_display_name.trim().length > 0
      ? review.couple_display_name
      : 'Verified couple';
  const dateLabel = new Date(review.created_at).toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Manila',
  });
  return (
    <article className="py-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Star
            className="h-3.5 w-3.5 fill-warn-400 text-warn-500"
            strokeWidth={1.5}
          />
          <span className="text-[15px] font-bold tabular-nums text-ink">
            {formatStarRating(review.rating_overall)}
          </span>
        </div>
        <p className="text-[13px] text-ink/70">
          {author} · {dateLabel}
        </p>
      </header>
      {review.body ? (
        <p className="mt-1.5 line-clamp-3 text-sm text-ink">{review.body}</p>
      ) : null}
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 sm:grid-cols-4">
        {AXIS_ORDER.map((axis) => {
          const value =
            axis === 'communication'
              ? review.rating_communication
              : axis === 'quality'
                ? review.rating_quality
                : axis === 'value'
                  ? review.rating_value
                  : review.rating_on_time;
          return (
            <div key={axis} className="flex items-baseline gap-1">
              <dt className="text-[13px] text-ink/70">{REVIEW_AXIS_LABEL[axis]}</dt>
              <dd className="text-[13px] font-semibold tabular-nums text-ink">
                {formatStarRating(value)}
              </dd>
            </div>
          );
        })}
      </dl>
      {review.vendor_reply ? (
        <div className="mt-2 border-l-2 border-l-terracotta pl-3">
          <div className="flex items-center gap-1">
            <AlertCircle
              aria-hidden
              className="h-3.5 w-3.5 text-terracotta"
              strokeWidth={1.75}
            />
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
              Response from {vendorName}
            </span>
          </div>
          <p className="mt-1 line-clamp-3 text-sm text-ink">{review.vendor_reply}</p>
        </div>
      ) : null}
    </article>
  );
}
