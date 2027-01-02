import { readShopsMainLine } from '@/lib/shops-main-line';
import { eventRowOnce } from '@/lib/event-row-once';
import { getCurrentUser } from '@/lib/auth';
import { shopHrefForEvent } from '@/lib/shop-back';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ShieldCheck, ShieldOff } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { SubmitButton } from '@/app/_components/submit-button';
import { StarRatingInput } from '@/app/_components/star-rating-input';
import { OnTimeBinaryInput } from '@/app/_components/on-time-binary-input';
import {
  coupleInitials,
  fetchOwnReviewForVendor,
  REVIEW_AXIS_LABEL,
  REVIEW_ON_TIME_LABEL,
  shownCoupleName,
  type ReviewAxis,
} from '@/lib/reviews';
import { VENDOR_CATEGORY_LABEL, VENDOR_STATUS_LABEL, type VendorStatus } from '@/lib/vendors';
import {
  detectSelfReviewSignal,
  SELF_REVIEW_SIGNAL_LABEL,
  SELF_REVIEW_SIGNAL_TONE,
  SELF_REVIEW_SIGNALS,
  type SelfReviewSignal,
} from '@/lib/self-review-gate';
import { submitCoupleReview, submitReviewAppeal, coupleConfirmReceived } from './actions';
import { reportNews } from '@/lib/booking-report';
import { ReportedProblem, ReportStillOpen } from './_components/reported-problem';
import { SomethingMissing } from './_components/something-missing';
import { completionDay, reviewState } from '@/lib/completion-handshake';
import { EVENT_DAYS_COLUMNS } from '@/lib/event-date-words';
import { withSupplierPart } from '@/lib/supplier-took-part';
import { RecommendVendorCard } from './_components/recommend-vendor-card';
import { ReviewRequestCard, type ReviewRequestCardItem } from './_components/review-request-card';
import { CoordinatorRefusedState } from './_components/coordinator-refused-state';
import { ReviewThanks } from './_components/review-thanks';
import { ShownAsRow } from './_components/shown-as-row';
import { publicUrlForStoredAsset } from '@/lib/uploads';
import { eventNameWithKind } from '@/lib/event-name-with-kind';
import { formatEventTypeLabel } from '@/lib/reviews';
import { FavoriteAddCard } from '@/app/_components/favorite-heart';
import { offerHostFavorites } from '@/lib/favorites.server';
import { favoriteDay, favoriteEventPhrase } from '@/lib/favorites';
import { resolveProfile } from '@/lib/event-type-profile';
import { StayForm } from '@/app/_components/stay-form';
import { formatRecordedAt } from '@/lib/recorded-at';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';
import { rowsAtAddress, theOnly } from '@/lib/same-address';

function parseBlockedSignal(raw: string | undefined): SelfReviewSignal | null {
  if (!raw) return null;
  if ((SELF_REVIEW_SIGNALS as ReadonlyArray<string>).includes(raw)) {
    return raw as SelfReviewSignal;
  }
  return null;
}

export const metadata = { title: 'Leave a review' };

/** The day a booking completes counts from, and what the page names. */
const REVIEW_EVENT_COLUMNS = `${EVENT_DAYS_COLUMNS}, display_name, event_type` as const;

/** Star-rated axes — excludes on_time which is a binary Yes/No toggle. */
const STAR_AXES: ReadonlyArray<ReviewAxis> = [
  'overall',
  'communication',
  'quality',
  'value',
];

type Props = {
  params: Promise<{ eventId: string; vendorId: string }>;
  searchParams: Promise<{ blocked?: string; appeal_filed?: string; recommend?: string; refused?: string; sent?: string; report?: string; confirm?: string }>;
};

type EventVendorLookup = {
  vendor_id: string;
  service_id: string | null;
  event_id: string;
  vendor_name: string;
  category: string;
  contact_email: string | null;
  marketplace_vendor_id: string | null;
  status: string;
  completion_status: string | null;
  service_marked_complete_at: string | null;
  customer_confirmed_received_at: string | null;
};

export default async function CoupleReviewVendorPage({ params, searchParams }: Props) {
  const { eventId, vendorId } = await params;
  const search = await searchParams;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { data: ev, error: evError } = await supabase
    .from('event_vendors')
    .select(
      'vendor_id, event_id, service_id, vendor_name, category, contact_email, marketplace_vendor_id, status, completion_status, service_marked_complete_at, customer_confirmed_received_at',
    )
    .eq('vendor_id', vendorId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (evError) {
    logQueryError(
      'VendorReviewPage.booking',
      evError,
      { event_id: eventId, vendor_id: vendorId },
      'graceful_degrade',
    );
  }
  // 🤝 A review for a credit ("They worked our event") opens on the credit's own id, and only once the hosts pressed
  // "Leave a review" (`review_opened_at`). The INSERT policy asks the same (`host_opened_a_credit_review`).
  const credit = ev || evError ? null : await openedCredit(supabase, eventId, vendorId);
  const eventVendor = (ev as EventVendorLookup | null) ?? credit;
  if (!eventVendor) notFound();

  // Completion handshake (Event Lifecycle Menu §6.1): a review unlocks only
  // after the vendor marks the service complete AND the couple confirms (or the
  // M=7d/N=30d/legacy paths). Mirrors the review-gate RLS
  // (`host_review_booking_is_complete`) so the page and the DB agree.
  const { data: evtRow, error: evtRowError } = await eventRowOnce(supabase, eventId, REVIEW_EVENT_COLUMNS, () =>
      supabase
    .from('events')
    .select(REVIEW_EVENT_COLUMNS)
    .eq('event_id', eventId)
    .maybeSingle());
  if (evtRowError) {
    logQueryError(
      'VendorReviewPage.event',
      evtRowError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const evt = evtRow as { event_date?: string | null; event_date_precision?: string | null; event_end_date?: string | null; display_name?: string | null; event_type?: string | null } | null;
  const eventDate = evt?.event_date ?? null;
  const countsFrom = completionDay(evt);
  const admin = createAdminClient();
  const { rows: completionRows } = await withSupplierPart(admin, [eventVendor], () => countsFrom);
  const handshake = reviewState(completionRows[0]!, countsFrom);

  if (!credit && handshake === 'awaiting_confirm') {
    return (
      <ConfirmReceiptState eventId={eventId} vendorId={vendorId} vendorName={eventVendor.vendor_name} news={reportNews(search)} />
    );
  }
  if (!credit && handshake === 'disputed') {
    return (
      <DisputedState eventId={eventId} vendorId={vendorId} vendorName={eventVendor.vendor_name} news={reportNews(search)} />
    );
  }
  if (!credit && handshake === 'awaiting_vendor') {
    return (
      <NotEligibleState
        eventId={eventId}
        vendorName={eventVendor.vendor_name}
        status={eventVendor.status}
      />
    );
  }

  // Resolve the matching vendor_profile. PREFER the direct FK
  // event_vendors.marketplace_vendor_id (set by the marketplace "Save" path and
  // the vendor-invite QR import) — this is the linkage the RLS insert gate
  // already correlates on (migration 20270206186005). Fall back to the legacy
  // contact_email match for older rows that predate the FK. We use the
  // service-role client because vendor_profiles RLS only exposes published
  // profiles publicly, and an unpublished one we still want to surface to the
  // reviewing couple.
  type VendorProfileLookup = {
    vendor_profile_id: string;
    business_name: string;
    business_slug: string | null;
  };
  let vendorProfile: VendorProfileLookup | null = null;
  if (eventVendor.marketplace_vendor_id) {
    const { data: vp, error: vpError } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id, business_name, business_slug')
      .eq('vendor_profile_id', eventVendor.marketplace_vendor_id)
      .maybeSingle();
    if (vpError) {
      logQueryError(
        'VendorReviewPage.profileByLink',
        vpError,
        { event_id: eventId, vendor_id: vendorId },
        'graceful_degrade',
      );
    }
    vendorProfile = (vp ?? null) as VendorProfileLookup | null;
  }
  if (!vendorProfile && eventVendor.contact_email) {
    // ⚠ IF BOTH LOOKUPS ARE REFUSED the page renders NoLinkedProfileState —
    // "this supplier isn't on Setnayan" — about a shop that is. The couple is
    // then told there is nobody to review. Both are bound so the refusal is at
    // least visible; the state itself is unchanged, because the fallback for an
    // unlinked supplier is genuinely the same screen.
    const { rows, error: vpEmailError } = await rowsAtAddress(
      admin.from('vendor_profiles').select('vendor_profile_id, business_name, business_slug, contact_email'),
      'contact_email',
      eventVendor.contact_email,
    );
    if (vpEmailError) {
      logQueryError(
        'VendorReviewPage.profileByEmail',
        vpEmailError,
        { event_id: eventId, vendor_id: vendorId },
        'graceful_degrade',
      );
    }
    vendorProfile = theOnly(rows) as VendorProfileLookup | null;

    // A supplier typed by hand speaks for a shop only when the event has no booking WITH that shop
    // (`host_review_booking_is_complete`). When it has one, that booking's own page is where the review is written.
    if (vendorProfile && !eventVendor.marketplace_vendor_id) {
      const { row: own, error: shopBookingError } = await readShopsMainLine<{ vendor_id: string }>(
        supabase,
        { eventId, vendorProfileId: vendorProfile.vendor_profile_id },
        'vendor_id',
      );
      if (shopBookingError) {
        logQueryError('VendorReviewPage.shopBooking', shopBookingError, { event_id: eventId, vendor_id: vendorId }, 'graceful_degrade');
      }
      if (own) redirect(`/dashboard/${eventId}/vendors/${own.vendor_id}/review`);
    }
  }

  if (!vendorProfile) {
    return (
      <NoLinkedProfileState
        eventId={eventId}
        vendorName={eventVendor.vendor_name}
        category={eventVendor.category}
      />
    );
  }

  // Recommend-your-vendors (Event Lifecycle Menu §6.3). Only reachable here once
  // completion is confirmed (past the handshake gate above) — exactly the gate a
  // recommendation needs — so the card is built once and shown in both the
  // review-form state and the already-reviewed state. The RLS insert re-enforces
  // the completion gate, so this is a display-time read, not the security check.
  const { data: recRow, error: recRowError } = await supabase
    .from('vendor_recommendations')
    .select('endorsement')
    .eq('event_id', eventId)
    .eq('vendor_profile_id', vendorProfile.vendor_profile_id)
    .eq('recommended_by_user_id', user.id)
    .maybeSingle();
  if (recRowError) {
    logQueryError(
      'VendorReviewPage.recommendation',
      recRowError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  // A recommendation needs a delivered booking (its own INSERT policy), so a credit draws none.
  const recommendCard = credit ? null : (
    <RecommendVendorCard
      eventId={eventId}
      vendorId={eventVendor.vendor_id}
      vendorProfileId={vendorProfile.vendor_profile_id}
      vendorName={vendorProfile.business_name || eventVendor.vendor_name}
      recommended={Boolean(recRow)}
      endorsement={(recRow as { endorsement?: string | null } | null)?.endorsement ?? null}
      blocked={search.recommend === 'blocked'}
    />
  );

  // 🔒 HOSTS ONLY (owner, 6 Nov: "Coordinators do NOT write host reviews of other suppliers" — conflict of interest).
  // A host review is the couple's and their co-hosts' (event_members.member_type = 'couple'). A coordinator who opens
  // this page is told so here, not handed a form the server (and the INSERT policy) would then refuse.
  const { data: hostRow, error: hostRowError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('member_type', 'couple')
    .maybeSingle();
  if (hostRowError) {
    logQueryError('VendorReviewPage.host', hostRowError, { event_id: eventId }, 'graceful_degrade');
  }
  if (!hostRow || search.refused === 'coordinator') {
    return (
      <CoordinatorRefusedState
        eventId={eventId}
        vendorId={vendorId}
        vendorName={vendorProfile.business_name || eventVendor.vendor_name}
        unread={Boolean(hostRowError)}
      />
    );
  }

  // 🃏 The card(s) this review is for — THIS shop's cards booked on THIS event, by name and photo, never a price
  // (owner, 6 Nov). Every booked row of this shop on the event, plus the row this page opened on.
  const { data: shopRows, error: shopRowsError } = await supabase
    .from('event_vendors')
    .select('service_id')
    .eq('event_id', eventId)
    .eq('marketplace_vendor_id', vendorProfile.vendor_profile_id)
    .in('status', [...BOOKED_EVENT_VENDOR_STATUSES]);
  if (shopRowsError) {
    logQueryError('VendorReviewPage.cards', shopRowsError, { event_id: eventId }, 'graceful_degrade');
  }
  const cardIds = [
    ...new Set(
      [eventVendor.service_id, ...((shopRows ?? []) as Array<{ service_id: string | null }>).map((r) => r.service_id)].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  ];
  let requestCards: ReviewRequestCardItem[] = [];
  if (cardIds.length > 0) {
    const { data: svcRows, error: svcError } = await admin
      .from('vendor_services')
      .select('vendor_service_id, title, primary_photo_r2_key')
      .eq('vendor_profile_id', vendorProfile.vendor_profile_id)
      .in('vendor_service_id', cardIds);
    if (svcError) {
      logQueryError('VendorReviewPage.cardTitles', svcError, { event_id: eventId }, 'graceful_degrade');
    }
    const byId = new Map(
      ((svcRows ?? []) as Array<{ vendor_service_id: string; title: string | null; primary_photo_r2_key: string | null }>).map((r) => [
        r.vendor_service_id,
        r,
      ]),
    );
    requestCards = cardIds.flatMap((id) => {
      const r = byId.get(id);
      return r?.title?.trim() ? [{ serviceId: id, title: r.title.trim(), photoUrl: publicUrlForStoredAsset(r.primary_photo_r2_key) }] : [];
    });
  }
  const eventLine = [
    formatRecordedAt(eventDate),
    eventNameWithKind(evt?.display_name ?? null, formatEventTypeLabel(evt?.event_type ?? null)),
  ]
    .filter(Boolean)
    .join(' · ');

  const existing = await fetchOwnReviewForVendor(
    supabase,
    vendorProfile.vendor_profile_id,
    eventId,
    user.id,
  );

  const coupleName = evt?.display_name?.trim() || null;
  const shownInitials = coupleInitials(coupleName);

  // 💌 Just sent (prototype 6 Nov § 3): the thank-you, drawn from the row as written — not the "already reviewed" note.
  if (existing && search.sent === '1') {
    const cardTitle = existing.service_id ? (requestCards.find((c) => c.serviceId === existing.service_id)?.title ?? null) : null;
    return (
      <ReviewThanks
        eventId={eventId}
        vendorId={vendorId}
        coupleName={coupleName}
        shownName={shownCoupleName(coupleName, existing.reviewer_display)}
        shopName={vendorProfile.business_name || eventVendor.vendor_name}
        slug={vendorProfile.business_slug ?? null}
        vendorProfileId={vendorProfile.vendor_profile_id}
        cardTitle={cardTitle}
        review={{
          ratingOverall: existing.rating_overall,
          body: existing.body,
          createdAt: existing.created_at,
          bookedThroughSetnayan: existing.booked_through_setnayan,
        }}
      />
    );
  }

  if (existing) {
    // ♡ "Add <shop> to your favorites" (owner 2026-11-06, prototype §D) — only where the server already says this
    // person may: a host of this event (never a coordinator), the day behind us, this booking a shop on Setnayan.
    const offer = (await offerHostFavorites(admin, user.id, eventId))?.get(eventVendor.vendor_id) ?? null;
    const shopName = vendorProfile.business_name || eventVendor.vendor_name;
    let favoriteCard: React.ReactNode = null;
    if (offer) {
      // The event's own word ("wedding", "birthday") — from the events row read above (its error is already logged).
      const profile = await resolveProfile((evtRow as { event_type?: string | null } | null)?.event_type ?? 'wedding');
      const from = [
        `From ${favoriteEventPhrase({ role: 'host', hostsName: null, eventWord: profile.terminology?.eventWord ?? null })}`,
        favoriteDay(eventDate),
      ].filter(Boolean).join(' · ');
      favoriteCard = (
        <FavoriteAddCard
          from={from}
          eventId={eventId}
          shopId={offer.shopId}
          serviceId={offer.serviceId}
          name={shopName}
          initiallyOn={offer.on}
        />
      );
    }
    return (
      <AlreadyReviewedState
        eventId={eventId}
        vendorName={shopName}
        slug={vendorProfile.business_slug ?? null}
        recommendCard={recommendCard}
        favoriteCard={favoriteCard}
      />
    );
  }

  // Decision 1 (CLAUDE.md 2026-05-15) — § 2.2d.i Self-review block.
  // Surface the blocked state up front so the user doesn't waste effort
  // filling the form. The DB trigger is still authoritative on submit.
  // The `?blocked=<signal>` query param overrides the probe so the post-
  // submit redirect from submitCoupleReview lands cleanly on this state.
  const queryBlockedSignal = parseBlockedSignal(search.blocked);
  const blockSignal =
    queryBlockedSignal
    ?? (await detectSelfReviewSignal(
      supabase,
      vendorProfile.vendor_profile_id,
      user.id,
    ));
  if (blockSignal) {
    return (
      <SelfReviewBlockedState
        eventId={eventId}
        vendorId={eventVendor.vendor_id}
        vendorProfileId={vendorProfile.vendor_profile_id}
        vendorName={vendorProfile.business_name || eventVendor.vendor_name}
        signal={blockSignal}
        appealFiled={search.appeal_filed === '1'}
      />
    );
  }

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <Link
          href={`/dashboard/${eventId}/vendors`}
          className="inline-flex items-center gap-1 text-xs font-medium text-ink/60 hover:text-terracotta-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          Back to suppliers
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          How was {vendorProfile.business_name || eventVendor.vendor_name}?
        </h1>
        <PressNews text={reportNews(search)} />
        {credit ? null : <ReportStillOpen eventId={eventId} vendorId={vendorId} vendorName={vendorProfile.business_name || eventVendor.vendor_name} />}
        <p className="max-w-prose text-base text-ink/65">
          Reviews are public on the Setnayan marketplace and on the supplier&rsquo;s landing
          page. They&rsquo;re permanent per the Vendor Agreement &sect;&nbsp;3.10 — the
          supplier can reply once, but the review itself stays as you wrote it.
        </p>
      </header>

      <SafeForm
        action={submitCoupleReview}
        className="space-y-6 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame p-6"
      >
        <input type="hidden" name="event_id" value={eventId} />
        <input type="hidden" name="event_vendor_id" value={eventVendor.vendor_id} />
        <input type="hidden" name="vendor_profile_id" value={vendorProfile.vendor_profile_id} />

        {requestCards.length > 0 ? <ReviewRequestCard cards={requestCards} eventLine={eventLine} /> : null}

        <section className="space-y-3">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/55">
            Ratings
          </h2>
          <ul className="divide-y divide-ink/10">
            {STAR_AXES.map((axis) => (
              <li key={axis} className="py-2">
                <StarRatingInput
                  name={`rating_${axis}`}
                  label={REVIEW_AXIS_LABEL[axis]}
                  required
                />
              </li>
            ))}
            {/* on_time is a binary Yes / No — not a star gradient. */}
            <li className="py-2">
              <OnTimeBinaryInput
                name="rating_on_time"
                label={REVIEW_ON_TIME_LABEL}
                required
              />
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <label
            className="block font-mono text-[11px] uppercase tracking-[0.2em] text-ink/55"
            htmlFor="body"
          >
            Tell others about your experience (optional)
          </label>
          <textarea
            id="body"
            name="body"
            rows={5}
            maxLength={500}
            placeholder="What stood out? Anything future couples should know?"
            className="input-field min-h-[120px] py-2"
          />
          <p className="text-xs text-ink/50">Up to 500 characters.</p>
        </section>

        {/* 🪪 "Shown as" (prototype 6 Nov § 2) — the one dropdown above Submit. No name on the event → nothing to
            abbreviate; the review shows "Verified couple" either way. */}
        {coupleName && shownInitials ? <ShownAsRow names={coupleName} initials={shownInitials} booked={!credit} /> : null}

        <div className="flex items-center justify-between gap-3 border-t border-ink/10 pt-4">
          <p className="inline-flex items-center gap-2 text-xs text-ink/60">
            <ShieldCheck className="h-3.5 w-3.5 text-success-700" strokeWidth={2} />
            {credit ? 'From the hosts — this supplier worked the event.' : 'Verified booking — review tied to a delivered service.'}
          </p>
          <SubmitButton className="button-primary" pendingLabel="Submitting…">
            Submit review
          </SubmitButton>
        </div>
      </SafeForm>

      {recommendCard}
    </section>
  );
}

/** The credit as the page's own row shape: no card, no price, no booking. Null when there is none, or no review was opened. */
async function openedCredit(supabase: Awaited<ReturnType<typeof createClient>>, eventId: string, creditId: string): Promise<EventVendorLookup | null> {
  const { data, error } = await supabase
    .from('event_work_credits')
    .select('credit_id, vendor_profile_id')
    .eq('credit_id', creditId)
    .eq('event_id', eventId)
    .eq('status', 'accepted')
    .not('review_opened_at', 'is', null)
    .maybeSingle();
  if (error) logQueryError('VendorReviewPage.credit', error, { event_id: eventId }, 'graceful_degrade');
  const row = data as { credit_id: string; vendor_profile_id: string } | null;
  if (!row) return null;
  return {
    vendor_id: row.credit_id,
    service_id: null,
    event_id: eventId,
    vendor_name: 'this supplier',
    category: 'misc',
    contact_email: null,
    marketplace_vendor_id: row.vendor_profile_id,
    status: 'complete',
    completion_status: null,
    service_marked_complete_at: null,
    customer_confirmed_received_at: null,
  };
}

function NotEligibleState({
  eventId,
  vendorName,
  status,
}: {
  eventId: string;
  vendorName: string;
  status: string;
}) {
  return (
    <section className="space-y-4">
      <Link
        href={`/dashboard/${eventId}/vendors`}
        className="inline-flex items-center gap-1 text-xs font-medium text-ink/60 hover:text-terracotta-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        Back to suppliers
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Not yet ready for a review</h1>
      <p className="max-w-prose text-base text-ink/65">
        You can review <span className="font-medium text-ink">{vendorName}</span> once they
        mark the service complete. Their current status is{' '}
        <span className="font-medium text-ink">{VENDOR_STATUS_LABEL[status as VendorStatus] ?? status}</span>. Once
        they do, you&rsquo;ll be asked to confirm you received everything.
      </p>
    </section>
  );
}

/**
 * Completion handshake (Event Lifecycle Menu §6.1) — the vendor has marked the
 * service complete; the couple confirms receipt (unlocks the review + galleries)
 * or reports a problem (a non-delivery dispute that freezes the gate).
 */
function ConfirmReceiptState({
  eventId,
  vendorId,
  vendorName,
  news,
}: {
  eventId: string;
  vendorId: string;
  vendorName: string;
  /** What the last press did, when it did not simply save (`reportNews`). */
  news: string | null;
}) {
  return (
    <section className="space-y-4">
      <Link
        href={`/dashboard/${eventId}/vendors`}
        className="inline-flex items-center gap-1 text-xs font-medium text-ink/60 hover:text-terracotta-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        Back to suppliers
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">
        Did you get everything from {vendorName}?
      </h1>
      <PressNews text={news} />
      <p className="max-w-prose text-base text-ink/65">
        <span className="font-medium text-ink">{vendorName}</span> marked their service
        complete. Confirm you received everything to unlock your review and photos — or, if
        something is missing, let us know.
      </p>
      <div className="flex flex-wrap gap-2 pt-1">
        <StayForm door="vendorReview.coupleConfirmReceived" action={coupleConfirmReceived}>
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="vendor_id" value={vendorId} />
          <SubmitButton className="button-primary" pendingLabel="Confirming…">
            Yes, I got everything
          </SubmitButton>
        </StayForm>
        <SomethingMissing eventId={eventId} vendorId={vendorId} vendorName={vendorName} />
      </div>
      <p className="text-xs text-ink/50">
        If you don&rsquo;t respond, this auto-confirms after 7 days so your review can still go up.
      </p>
    </section>
  );
}

function DisputedState({ eventId, vendorId, vendorName, news }: { eventId: string; vendorId: string; vendorName: string; news: string | null }) {
  return (
    <section className="space-y-4">
      <Link
        href={`/dashboard/${eventId}/vendors`}
        className="inline-flex items-center gap-1 text-xs font-medium text-ink/60 hover:text-terracotta-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        Back to suppliers
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">A problem was reported</h1>
      <PressNews text={news} />
      <ReportedProblem eventId={eventId} vendorId={vendorId} vendorName={vendorName} />
    </section>
  );
}

/** Read from the address, so a press from a phone without JavaScript, or from another page, is answered too. */
function PressNews({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="max-w-prose rounded-lg bg-warn-50 px-3 py-2 text-sn-sm text-warn-900">
      {text}
    </p>
  ) : null;
}

function NoLinkedProfileState({
  eventId,
  vendorName,
  category,
}: {
  eventId: string;
  vendorName: string;
  category: string;
}) {
  return (
    <section className="space-y-4">
      <Link
        href={`/dashboard/${eventId}/vendors`}
        className="inline-flex items-center gap-1 text-xs font-medium text-ink/60 hover:text-terracotta-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        Back to suppliers
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Supplier isn&rsquo;t on Setnayan</h1>
      <p className="max-w-prose text-base text-ink/65">
        <span className="font-medium text-ink">{vendorName}</span> (
        {VENDOR_CATEGORY_LABEL[category as keyof typeof VENDOR_CATEGORY_LABEL] ?? category})
        doesn&rsquo;t have a Setnayan supplier profile linked yet, so a public review
        can&rsquo;t be posted. You can still note your private notes inside the supplier
        card on the tracker.
      </p>
    </section>
  );
}

function SelfReviewBlockedState({
  eventId,
  vendorId,
  vendorProfileId,
  vendorName,
  signal,
  appealFiled,
}: {
  eventId: string;
  vendorId: string;
  vendorProfileId: string;
  vendorName: string;
  signal: SelfReviewSignal;
  appealFiled?: boolean;
}) {
  const isHard = SELF_REVIEW_SIGNAL_TONE[signal] === 'hard';
  return (
    <section className="space-y-4">
      <Link
        href={`/dashboard/${eventId}/vendors`}
        className="inline-flex items-center gap-1 text-xs font-medium text-ink/60 hover:text-terracotta-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        Back to suppliers
      </Link>
      <header className="space-y-2">
        <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-danger-700">
          <ShieldOff className="h-3.5 w-3.5" strokeWidth={2} />
          Review blocked
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          You can&rsquo;t review your own services
        </h1>
      </header>
      <p className="max-w-prose text-base text-ink/65">
        We can&rsquo;t accept a review for{' '}
        <span className="font-medium text-ink">{vendorName}</span> because{' '}
        {SELF_REVIEW_SIGNAL_LABEL[signal].toLowerCase()}
      </p>
      <p className="max-w-prose text-sm text-ink/60">
        Reviews exist to help future couples decide which suppliers to book — that signal
        gets noisy when a supplier (or someone connected to one) rates their own catalog,
        so the platform hard-blocks self-reviews at submission.
      </p>

      {appealFiled ? (
        <div className="rounded-xl border border-success-300 bg-success-50 p-4 text-sm text-success-900">
          Appeal filed. An admin will review within 48 hours and email you the outcome.
          If overturned, your review is published with an audit trail.
        </div>
      ) : isHard ? (
        <div className="rounded-xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-900">
          This block is final — owners and team members can never review the supplier they
          run. If you booked this supplier from a separate account that has no connection
          to its team, sign in with that account to leave the review.
        </div>
      ) : (
        <AppealForm
          eventId={eventId}
          vendorId={vendorId}
          vendorProfileId={vendorProfileId}
          vendorName={vendorName}
          signal={signal}
        />
      )}
    </section>
  );
}

function AppealForm({
  eventId,
  vendorId,
  vendorProfileId,
  vendorName,
  signal,
}: {
  eventId: string;
  vendorId: string;
  vendorProfileId: string;
  vendorName: string;
  signal: SelfReviewSignal;
}) {
  return (
    <SafeForm
      action={submitReviewAppeal}
      className="space-y-4 rounded-xl border border-warn-200 bg-warn-50 p-5"
    >
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="event_vendor_id" value={vendorId} />
      <input type="hidden" name="vendor_profile_id" value={vendorProfileId} />
      <input type="hidden" name="matched_signal" value={signal} />
      <header className="space-y-1">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-warn-900">
          Filed an appeal
        </p>
        <p className="text-sm text-warn-950">
          Filipino households often share GCash, devices, and addresses across
          unrelated members. If this block looks like a false positive, file an appeal
          and an admin will review.
        </p>
      </header>

      <label htmlFor="appeal_reason" className="block space-y-1">
        <span className="block text-xs font-medium text-warn-950">
          What&rsquo;s the connection? (Required)
        </span>
        <textarea
          id="appeal_reason"
          name="appeal_reason"
          required
          rows={4}
          maxLength={4000}
          placeholder={`My GCash is also the GCash my mother-in-law uses; she runs ${vendorName} but I'm not part of her team.`}
          className="input-field min-h-[100px] w-full py-2"
        />
        <span className="block text-xs text-warn-900/70">
          Up to 4,000 characters. The admin will see this when deciding the appeal.
        </span>
      </label>

      <details className="space-y-2 text-xs text-warn-950/80">
        <summary className="cursor-pointer font-medium">Want to attach the review you would have posted?</summary>
        <div className="mt-2 space-y-3 rounded-lg border border-warn-200 bg-raised/60 p-3">
          <label className="block space-y-1">
            <span className="block text-[11px] font-medium uppercase tracking-wide text-warn-950">
              Overall rating (1–5)
            </span>
            <input
              type="number"
              name="payload_rating_overall"
              min={1}
              max={5}
              step={1}
              className="input-field h-9 w-20 py-1"
            />
          </label>
          <label className="block space-y-1">
            <span className="block text-[11px] font-medium uppercase tracking-wide text-warn-950">
              Review body (optional)
            </span>
            <textarea
              name="payload_body"
              rows={3}
              maxLength={4000}
              className="input-field min-h-[60px] w-full py-2"
              placeholder="The review you'd post if the gate is overturned…"
            />
          </label>
        </div>
      </details>

      <div className="flex items-center justify-between gap-3 border-t border-warn-200 pt-3">
        <p className="text-xs text-warn-950/70">
          Single-admin authority. SLA: 48 hours.
        </p>
        <SubmitButton className="button-primary" pendingLabel="Filing…">
          File appeal
        </SubmitButton>
      </div>
    </SafeForm>
  );
}

function AlreadyReviewedState({
  eventId,
  vendorName,
  slug,
  recommendCard,
  favoriteCard = null,
}: {
  eventId: string;
  vendorName: string;
  slug: string | null;
  recommendCard?: React.ReactNode;
  /** ♡ The favorites door (prototype §D) — null when this person may not favorite here. */
  favoriteCard?: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <Link
        href={`/dashboard/${eventId}/vendors`}
        className="inline-flex items-center gap-1 text-xs font-medium text-ink/60 hover:text-terracotta-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        Back to suppliers
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">You already reviewed this supplier</h1>
      <p className="max-w-prose text-base text-ink/65">
        Thanks for the review of <span className="font-medium text-ink">{vendorName}</span>.
        Reviews are one-per-event per the Vendor Agreement &sect;&nbsp;3.10 — visit their
        landing page to see how it surfaces publicly.
      </p>
      {slug ? (
        <Link className="button-secondary inline-flex" href={shopHrefForEvent(slug, eventId)}>
          Open their shop page
        </Link>
      ) : null}

      {favoriteCard}

      {recommendCard}
    </section>
  );
}
