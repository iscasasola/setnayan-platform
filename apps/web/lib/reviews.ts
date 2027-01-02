import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The 5 axes a couple rates a vendor on after delivery. Mirrors the columns
 * defined in 20260514100000_vendor_reviews.sql.
 */
export const REVIEW_AXES = [
  'overall',
  'communication',
  'quality',
  'value',
  'on_time',
] as const;

export type ReviewAxis = (typeof REVIEW_AXES)[number];

export const REVIEW_AXIS_LABEL: Record<ReviewAxis, string> = {
  overall: 'Overall',
  communication: 'How well did they communicate throughout the process?',
  quality: 'Did they deliver what was promised on the day?',
  value: 'Was the price fair for what you received?',
  // on_time is binary (Yes=5 / No=1) — use REVIEW_ON_TIME_LABEL for the UI
  // question; REVIEW_AXIS_LABEL keeps a short form for display (star breakdowns
  // in the vendor profile public page use the short label).
  on_time: 'On-time delivery',
};

/** Label for the on_time binary Yes/No toggle shown in the review form. */
export const REVIEW_ON_TIME_LABEL =
  'Did they arrive and deliver on schedule?';

export type ReviewRow = {
  review_id: string;
  public_id: string;
  vendor_profile_id: string;
  /**
   * NULL once the couple has deleted the celebration this review was written
   * about. The supplier KEEPS the review (owner 2026-08-21, "vendors get to
   * keep it") — so NULL is a real, expected value here, never a data error.
   * Anything joining through it must not drop the row; the couple's name simply
   * goes quiet and the review renders as "Verified couple".
   */
  event_id: string | null;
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
  /**
   * Receipt-backed provenance. TRUE when this review's source `event_vendors`
   * booking links to the reviewed vendor's marketplace profile (via
   * `linked_vendor_profile_id` or `marketplace_vendor_id`). PLATFORM-DERIVED —
   * stamped server-side + re-derived by a DB trigger; couples can never set it.
   * Drives the "Booked through Setnayan" / "Verified wedding" pill.
   */
  booked_through_setnayan: boolean;
  /**
   * Receipt-backed provenance SUBSET of `booked_through_setnayan`. TRUE only when
   * the source `event_vendors` booking also carries `source = 'vendor_invite'` —
   * the vendor brought this couple onto Setnayan via their invite QR. PLATFORM-
   * DERIVED — stamped server-side + re-derived by a DB trigger; couples can never
   * set it. Drives the "Verified booking" (import) pill instead of the
   * "Verified wedding" (on-platform) one.
   */
  via_vendor_import: boolean;
  /**
   * 🛡 Fake proof fixes (C), owner 2026-11-23 (DECISION_LOG b89e2420): TRUE when this review moves the shop's stars —
   * a booked-through review from an ARM'S-LENGTH event (`vendor_event_proof_route`, cached in `vendor_proof_events`).
   * Read only from `vendor_reviews_public` (`fetchReviewsForVendor({ publicOnly: true })`); absent on every other read.
   * FALSE on a booked review → the shop shows it as the supplier's own client (`reviewIsOwnClient`).
   */
  counts_as_proof?: boolean;
  /**
   * The service card this review is FOR (owner, 6 Nov 2026 — "the review will be aligned to the service card they
   * have"). NULL on every review written before that day: no "For" line, nothing guessed. Optional in the type so
   * fixtures that predate it still compile; every read selects it.
   */
  service_id?: string | null;
  /**
   * "Shown as" (prototype 6 Nov § 2): the couple's full name, or their initials derived from it at read. Optional in
   * the type so fixtures that predate it still compile; absent reads as 'names' — what every review showed before.
   */
  reviewer_display?: ReviewerDisplay | null;
};

/** How the couple is named on their review (`vendor_reviews.reviewer_display`). No anonymous choice (owner, 6 Nov). */
export type ReviewerDisplay = 'names' | 'initials';

export function parseReviewerDisplay(raw: unknown): ReviewerDisplay {
  return raw === 'initials' ? 'initials' : 'names';
}

/**
 * "Ana & Miguel" → "A. & M."; "Maria Santos and Jose Cruz" → "M. & J."; "The Reyes Family" → "T. R. F.". Derived at
 * read from `events.display_name`, never stored, so a renamed event stays right. Blank → null (the caller's fallback).
 */
export function coupleInitials(name: string | null | undefined): string | null {
  const t = (name ?? '').trim();
  if (!t) return null;
  const parts = t.split(/\s*(?:&|\+|\band\b)\s*/i).map((p) => p.trim()).filter(Boolean);
  const letter = (w: string) => (w.match(/\p{L}|\p{N}/u)?.[0] ?? '').toUpperCase();
  if (parts.length >= 2) {
    const ls = parts.map((p) => letter(p)).filter(Boolean);
    return ls.length > 0 ? ls.map((l) => `${l}.`).join(' & ') : null;
  }
  const ls = t.split(/\s+/).map(letter).filter(Boolean);
  return ls.length > 0 ? ls.map((l) => `${l}.`).join(' ') : null;
}

/** The name a review shows: the couple's name, or its initials when they chose "Shown as" initials. */
export function shownCoupleName(name: string | null | undefined, display: ReviewerDisplay | null | undefined): string | null {
  const t = (name ?? '').trim();
  if (!t) return null;
  return display === 'initials' ? coupleInitials(t) : t;
}

export type ReviewWithCouple = ReviewRow & {
  couple_display_name: string | null;
  /** The card's NAME only — a review never shows a price (owner, 6 Nov). null = no card, or the card is gone. */
  service_title?: string | null;
};

export type ReviewStatsRow = {
  vendor_profile_id: string;
  avg_rating_overall: number;
  total_count: number;
  count_5_star: number;
  count_4_star: number;
  count_3_star: number;
  count_2_star: number;
  count_1_star: number;
};

const REVIEW_COLUMNS =
  'review_id,public_id,vendor_profile_id,event_id,couple_user_id,rating_overall,rating_communication,rating_quality,rating_value,rating_on_time,body,vendor_reply,vendor_reply_at,created_at,booked_through_setnayan,via_vendor_import,service_id,reviewer_display';

export type FetchReviewsOpts = {
  limit?: number;
  offset?: number;
  /**
   * 💸 Events whose review is UNLISTED (owner 2026-11-12: a booking-fee top-up past its event day and unsettled —
   * `readOverdueTopUpEventIds`). A review with no event (its celebration deleted) is never excluded by this.
   */
  excludeEventIds?: readonly string[];
  /**
   * 🛡 A PUBLIC page's list (owner 2026-11-23, b89e2420 C + D). Reads `vendor_reviews_public` — a SERVICE-ROLE view, so
   * pass the admin client — which (D) never returns a review the screener flagged and an admin has not dismissed, and
   * (C) carries `counts_as_proof`. A refused read throws, exactly as the table read does: never an empty list.
   */
  publicOnly?: boolean;
};

/**
 * List reviews for a vendor profile, newest first. Pure-data fetch — no
 * couple-name resolution; that's the responsibility of `enrichReviewsWithCouple`
 * which optionally joins users (display_name).
 */
export async function fetchReviewsForVendor(
  supabase: SupabaseClient,
  vendorProfileId: string,
  opts: FetchReviewsOpts = {},
): Promise<ReviewRow[]> {
  const limit = opts.limit ?? 25;
  const offset = opts.offset ?? 0;
  let q = opts.publicOnly
    ? supabase.from('vendor_reviews_public').select(`${REVIEW_COLUMNS},counts_as_proof`).eq('vendor_profile_id', vendorProfileId)
    : supabase.from('vendor_reviews').select(REVIEW_COLUMNS).eq('vendor_profile_id', vendorProfileId);
  const skip = (opts.excludeEventIds ?? []).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  // `NOT IN` alone would also drop a review whose event_id is NULL (SQL's three-valued NOT IN) — keep those.
  if (skip.length > 0) q = q.or(`event_id.is.null,event_id.not.in.(${skip.join(',')})`);
  const { data, error } = await q.order('created_at', { ascending: false }).range(offset, offset + limit - 1);
  if (error) throw new Error(`fetchReviewsForVendor failed: ${error.message}`);
  return (data ?? []) as ReviewRow[];
}

/**
 * 🛡 The ONE answer to "does this review wear the supplier's-own-client pill?" (owner 2026-11-23, b89e2420 C): the
 * supplier brought the couple (`via_vendor_import`), OR it is a booked review whose event was not arm's length — it
 * still SHOWS, labelled the supplier's own client, and does not move the stars. `counts_as_proof` absent (a read that
 * did not ask) keeps the shipped behaviour.
 */
export function reviewIsOwnClient(review: Pick<ReviewRow, 'via_vendor_import' | 'booked_through_setnayan' | 'counts_as_proof'>): boolean {
  if (review.via_vendor_import) return true;
  return review.booked_through_setnayan && review.counts_as_proof === false;
}

/**
 * Total review count for a vendor. Used by the public landing page when it
 * wants pagination math without pulling the stats view (e.g. before the first
 * refresh has run for a brand-new vendor).
 */
export async function countReviewsForVendor(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from('vendor_reviews')
    .select('*', { count: 'exact', head: true })
    .eq('vendor_profile_id', vendorProfileId);
  if (error) throw new Error(`countReviewsForVendor failed: ${error.message}`);
  return count ?? 0;
}

/**
 * Resolve the *couple* display name for a set of EVENT ids. A vendor_reviews
 * row is the host's verdict, attributed to the event/couple — never to the
 * individual who physically submitted it (which may be a delegated coordinator,
 * whose personal name must never surface publicly). We therefore key off
 * `event_id` → `events.display_name` (the same "Maria & Juan" couple label the
 * rest of the app uses), NOT `couple_user_id` → `users.display_name`.
 *
 * Falls back to null when the event has no display name; the caller renders
 * "Verified couple" in that case.
 */
export async function resolveCoupleDisplayNames(
  supabase: SupabaseClient,
  eventIds: ReadonlyArray<string | null>,
): Promise<Map<string, string | null>> {
  const ids = Array.from(new Set(eventIds.filter((id): id is string => !!id)));
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from('events')
    .select('event_id, display_name')
    .in('event_id', ids);
  if (error) return new Map();
  const m = new Map<string, string | null>();
  for (const row of data ?? []) {
    const name = (row.display_name as string | null) ?? null;
    m.set(row.event_id as string, name && name.trim().length > 0 ? name : null);
  }
  return m;
}

/**
 * Same as fetchReviewsForVendor but also resolves the couple display name via a
 * follow-up lookup. Attribution is to the EVENT's couple (events.display_name),
 * never the submitter — so a coordinator who submits the host review on the
 * couple's behalf never leaks their personal name. Events with no display name
 * surface as "Verified couple".
 */
export async function fetchReviewsForVendorWithCouple(
  supabase: SupabaseClient,
  vendorProfileId: string,
  opts: FetchReviewsOpts = {},
): Promise<ReviewWithCouple[]> {
  const reviews = await fetchReviewsForVendor(supabase, vendorProfileId, opts);
  if (reviews.length === 0) return [];
  const [names, titles] = await Promise.all([
    resolveCoupleDisplayNames(
      supabase,
      reviews.map((r) => r.event_id),
    ),
    resolveServiceTitles(supabase, vendorProfileId, reviews.map((r) => r.service_id ?? null)),
  ]);
  return reviews.map((r) => ({
    ...r,
    /* A review whose celebration the couple has DELETED keeps its words and
       loses its name: `event_id` is NULL, there is nothing to look up, and the
       caller renders "Verified couple". That is the owner's rule doing exactly
       what it says — the supplier keeps the review, the couple's data goes.

       Written as an explicit branch rather than a cast so the null case is a
       decision a reader can see, not a silenced compiler complaint. */
    couple_display_name: r.event_id ? shownCoupleName(names.get(r.event_id) ?? null, r.reviewer_display) : null,
    service_title: r.service_id ? (titles.get(r.service_id) ?? null) : null,
  }));
}

/**
 * The "For <card>" line's words — card TITLES of this shop only (a forged id from another shop resolves to nothing),
 * and never a price column. A refused read answers an empty map: the line is simply absent, the review still shows.
 */
export async function resolveServiceTitles(
  supabase: SupabaseClient,
  vendorProfileId: string,
  serviceIds: ReadonlyArray<string | null>,
): Promise<Map<string, string>> {
  const ids = Array.from(new Set(serviceIds.filter((id): id is string => !!id)));
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from('vendor_services')
    .select('vendor_service_id, title')
    .eq('vendor_profile_id', vendorProfileId)
    .in('vendor_service_id', ids);
  if (error) console.error('[supabase-error] lib/reviews.ts · from:vendor_services.select (titles)', error);
  if (error) return new Map();
  const m = new Map<string, string>();
  for (const row of (data ?? []) as Array<{ vendor_service_id: string; title: string | null }>) {
    if (row.title && row.title.trim().length > 0) m.set(row.vendor_service_id, row.title.trim());
  }
  return m;
}

/**
 * ONE review, by id, scoped to the vendor it must belong to — with the couple
 * name resolved the same way as the list. Exists for the Pro pinned review
 * (S43 · 4): the public page loads only the newest few, so a review pinned from
 * further back was silently dropped. `null` when the id is not this vendor's
 * (a stale or foreign pin no-ops, exactly as before). Throws on a refused read
 * so the caller can log it rather than mistake it for "no such review".
 */
export async function fetchReviewForVendorWithCouple(
  supabase: SupabaseClient,
  vendorProfileId: string,
  reviewId: string,
  /** 🛡 `publicOnly` — the same public read as the list (held reviews never returned; `counts_as_proof` carried). */
  opts: Pick<FetchReviewsOpts, 'publicOnly'> = {},
): Promise<ReviewWithCouple | null> {
  const { data, error } = await (opts.publicOnly
    ? supabase.from('vendor_reviews_public').select(`${REVIEW_COLUMNS},counts_as_proof`)
    : supabase.from('vendor_reviews').select(REVIEW_COLUMNS))
    .eq('vendor_profile_id', vendorProfileId)
    .eq('review_id', reviewId)
    .maybeSingle();
  if (error) throw new Error(`fetchReviewForVendorWithCouple failed: ${error.message}`);
  if (!data) return null;
  const row = data as ReviewRow;
  const names = await resolveCoupleDisplayNames(supabase, [row.event_id]);
  return {
    ...row,
    couple_display_name: row.event_id ? shownCoupleName(names.get(row.event_id) ?? null, row.reviewer_display) : null,
  };
}

/**
 * Put the pinned review first. `loaded` is the newest-first window the page
 * fetched; `pinnedOutside` is the pinned review when it was NOT in that window
 * (fetched on its own), else null. Pure, so the ordering is tested directly.
 * The pinned review is never shown twice.
 */
export function pinReviewFirst<T extends { review_id: string }>(
  loaded: T[],
  pinnedId: string | null,
  pinnedOutside: T | null,
): T[] {
  if (!pinnedId) return loaded;
  const inWindow = loaded.filter((r) => r.review_id === pinnedId);
  const rest = loaded.filter((r) => r.review_id !== pinnedId);
  if (inWindow.length > 0) return [...inWindow, ...rest];
  if (pinnedOutside && pinnedOutside.review_id === pinnedId) return [pinnedOutside, ...rest];
  return loaded;
}

/**
 * Pulls the materialized view row for a vendor. Returns a zero-initialized
 * stats object when no row exists yet (e.g. vendor has zero reviews and the
 * view hasn't been refreshed since profile creation).
 */
export async function fetchReviewStats(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<ReviewStatsRow> {
  const { data, error } = await supabase
    .from('vendor_review_stats')
    .select(
      'vendor_profile_id,avg_rating_overall,total_count,count_5_star,count_4_star,count_3_star,count_2_star,count_1_star',
    )
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (error) throw new Error(`fetchReviewStats failed: ${error.message}`);
  if (!data) {
    return {
      vendor_profile_id: vendorProfileId,
      avg_rating_overall: 0,
      total_count: 0,
      count_5_star: 0,
      count_4_star: 0,
      count_3_star: 0,
      count_2_star: 0,
      count_1_star: 0,
    };
  }
  return {
    vendor_profile_id: data.vendor_profile_id as string,
    avg_rating_overall: Number(data.avg_rating_overall ?? 0),
    total_count: Number(data.total_count ?? 0),
    count_5_star: Number(data.count_5_star ?? 0),
    count_4_star: Number(data.count_4_star ?? 0),
    count_3_star: Number(data.count_3_star ?? 0),
    count_2_star: Number(data.count_2_star ?? 0),
    count_1_star: Number(data.count_1_star ?? 0),
  };
}

/**
 * Batch fetch of stats rows keyed by vendor_profile_id. The marketplace grid
 * uses this to render the per-card star metric without one SELECT per card.
 */
export async function fetchReviewStatsForMany(
  supabase: SupabaseClient,
  vendorProfileIds: ReadonlyArray<string>,
): Promise<Map<string, ReviewStatsRow>> {
  const ids = Array.from(new Set(vendorProfileIds));
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from('vendor_review_stats')
    .select(
      'vendor_profile_id,avg_rating_overall,total_count,count_5_star,count_4_star,count_3_star,count_2_star,count_1_star',
    )
    .in('vendor_profile_id', ids);
  if (error) throw new Error(`fetchReviewStatsForMany failed: ${error.message}`);
  const m = new Map<string, ReviewStatsRow>();
  for (const row of data ?? []) {
    m.set(row.vendor_profile_id as string, {
      vendor_profile_id: row.vendor_profile_id as string,
      avg_rating_overall: Number(row.avg_rating_overall ?? 0),
      total_count: Number(row.total_count ?? 0),
      count_5_star: Number(row.count_5_star ?? 0),
      count_4_star: Number(row.count_4_star ?? 0),
      count_3_star: Number(row.count_3_star ?? 0),
      count_2_star: Number(row.count_2_star ?? 0),
      count_1_star: Number(row.count_1_star ?? 0),
    });
  }
  return m;
}

/**
 * Trusted (receipt-backed, arm's-length) review aggregate for ONE vendor.
 * Read from the `vendor_trusted_review_stats` materialized view (migration
 * `20270516500000_vendor_trusted_review_stats.sql`).
 *
 * ANTI-FRAUD (2026-07-05, Phase 1 follow-up · spec
 * `03_Strategy/Anti_Fraud_Trust_Integrity_2026-07-05.md` § 3): this is the
 * ONLY source the PUBLIC-facing aggregate rating NUMBER + review COUNT may
 * read. It counts only reviews that are `booked_through_setnayan = TRUE` and
 * pass the same self-dealing / arm's-length exclusions as the completed-events
 * view, so fake / self-dealt reviews can't inflate the public star average.
 * The raw `vendor_review_stats` (via `fetchReviewStats`) still backs the
 * per-star HISTOGRAM bars + the review LIST pagination — only the headline
 * average + count migrate to trusted.
 */
export type TrustedReviewStatsRow = {
  vendor_profile_id: string;
  trusted_avg_rating: number;
  trusted_review_count: number;
};

/**
 * Pulls the trusted-stats row for a vendor. Returns 0/0 when no row exists yet
 * (brand-new profile, or the vendor has zero trusted reviews). Fail-soft: a
 * SELECT error (e.g. the view is missing pre-migration) also collapses to 0/0
 * so the public page still renders — it just shows no headline stars.
 */
export async function fetchTrustedReviewStats(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<TrustedReviewStatsRow> {
  return (
    (await fetchTrustedReviewStatsRead(supabase, vendorProfileId)) ?? {
      vendor_profile_id: vendorProfileId,
      trusted_avg_rating: 0,
      trusted_review_count: 0,
    }
  );
}

/**
 * The same read, but a REFUSED read is `null`, never a zero row (final check A1-129, 25 Nov 2026): the shop page said
 * "Stars count reviews booked through Setnayan · none yet" and dropped the rating badge when this read failed, a claim
 * about somebody's business made from a failure. `fetchTrustedReviewStats` keeps the zero for callers that only rank.
 */
export async function fetchTrustedReviewStatsRead(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<TrustedReviewStatsRow | null> {
  const zero: TrustedReviewStatsRow = {
    vendor_profile_id: vendorProfileId,
    trusted_avg_rating: 0,
    trusted_review_count: 0,
  };
  const { data, error } = await supabase
    .from('vendor_trusted_review_stats')
    .select('vendor_profile_id, trusted_avg_rating, trusted_review_count')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/reviews.ts · from:vendor_trusted_review_stats.select', error);
    return null;
  }
  if (!data) return zero;
  return {
    vendor_profile_id: data.vendor_profile_id as string,
    trusted_avg_rating: Number(data.trusted_avg_rating ?? 0),
    trusted_review_count: Number(data.trusted_review_count ?? 0),
  };
}

/**
 * Batch trusted-stats fetch keyed by vendor_profile_id. Used by the marketplace
 * grid + any multi-vendor public surface that shows the aggregate star metric.
 * Vendors absent from the returned map have 0 trusted reviews (callers default
 * to 0/0). Fail-soft: any SELECT error returns an empty map.
 */
export async function fetchTrustedReviewStatsForMany(
  supabase: SupabaseClient,
  vendorProfileIds: ReadonlyArray<string>,
): Promise<Map<string, TrustedReviewStatsRow>> {
  return (await fetchTrustedReviewStatsForManyRead(supabase, vendorProfileIds)) ?? new Map();
}

/**
 * The same read with its failure kept: `null` = the read was REFUSED, distinct from an empty Map ("read fine, no
 * reviews"). A surface that prints "New to Setnayan" for a shop with no stats must read this one, or a failed read
 * tells couples that every established supplier is brand new (final check A1-041; Discover's own fix in
 * `marketplace-view.tsx`).
 */
export async function fetchTrustedReviewStatsForManyRead(
  supabase: SupabaseClient,
  vendorProfileIds: ReadonlyArray<string>,
): Promise<Map<string, TrustedReviewStatsRow> | null> {
  const ids = Array.from(new Set(vendorProfileIds));
  const m = new Map<string, TrustedReviewStatsRow>();
  if (ids.length === 0) return m;
  const { data, error } = await supabase
    .from('vendor_trusted_review_stats')
    .select('vendor_profile_id, trusted_avg_rating, trusted_review_count')
    .in('vendor_profile_id', ids);
  if (error) {
    console.error('[supabase-error] lib/reviews.ts · from:vendor_trusted_review_stats.select', error);
    return null;
  }
  for (const row of data ?? []) {
    m.set(row.vendor_profile_id as string, {
      vendor_profile_id: row.vendor_profile_id as string,
      trusted_avg_rating: Number(row.trusted_avg_rating ?? 0),
      trusted_review_count: Number(row.trusted_review_count ?? 0),
    });
  }
  return m;
}

/**
 * 🔒 WHO WRITES A HOST REVIEW — the couple and their co-hosts (`event_members.member_type = 'couple'`), the people
 * who planned with the supplier. NOT a coordinator (owner, 6 Nov 2026: conflict of interest — a coordinator is a
 * supplier on the same event). The INSERT policy says the same (`current_couple_event_ids()`); this is the app's
 * half, so the page and the action refuse in words before the database refuses in an error.
 */
export function isHostReviewer(memberType: string | null | undefined): boolean {
  return memberType === 'couple';
}

export type CreateReviewArgs = {
  vendorProfileId: string;
  eventId: string;
  coupleUserId: string;
  ratings: Record<ReviewAxis, number>;
  body: string | null;
  /** The card this review is for — already checked to be THIS shop's by the caller. */
  serviceId?: string | null;
  /** "Shown as" — names (default) or initials. */
  reviewerDisplay?: ReviewerDisplay;
};

/**
 * Resolve, SERVER-SIDE, whether this couple's booking links to THIS vendor's
 * marketplace profile — the "Booked through Setnayan" receipt. Reads the
 * platform-derived linkage via the `review_is_booked_through_setnayan` RPC
 * (SECURITY DEFINER over `event_vendors`). This is the receipt proof; couples
 * never pass it. The DB trigger re-derives the identical value as an
 * authoritative backstop, so even if this resolution and the trigger ever
 * disagreed, the trigger wins and the couple's input is always discarded.
 *
 * Best-effort: a resolution error returns false (the conservative outcome —
 * the review still posts, the trigger still stamps the truth on write).
 */
export async function resolveBookedThroughSetnayan(
  supabase: SupabaseClient,
  eventId: string,
  vendorProfileId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc('review_is_booked_through_setnayan', {
    p_event_id: eventId,
    p_vendor_profile_id: vendorProfileId,
  });
  if (error) console.error('[supabase-error] lib/reviews.ts · rpc:review_is_booked_through_setnayan', error);
  if (error) return false;
  return data === true;
}

/**
 * Resolve, SERVER-SIDE, whether this review's source booking came in via the
 * vendor's invite QR (the import path) rather than the couple's own on-platform
 * discovery — the "Verified booking" vs "Verified wedding" split. Reads the
 * `review_via_vendor_import` RPC (SECURITY DEFINER over `event_vendors`), a
 * strict subset of resolveBookedThroughSetnayan. Advisory only: the DB trigger
 * re-derives the authoritative value on write, so couples never control it.
 * Best-effort: a resolution error returns false (the conservative outcome — the
 * review still falls back to the broader "Verified wedding" pill).
 */
export async function resolveViaVendorImport(
  supabase: SupabaseClient,
  eventId: string,
  vendorProfileId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc('review_via_vendor_import', {
    p_event_id: eventId,
    p_vendor_profile_id: vendorProfileId,
  });
  if (error) console.error('[supabase-error] lib/reviews.ts · rpc:review_via_vendor_import', error);
  if (error) return false;
  return data === true;
}

/**
 * Couple-side INSERT. The DB-level RLS + unique constraint enforce the
 * "must be delivered/complete" + "one per (vendor, event, couple)" rules.
 *
 * Provenance (`booked_through_setnayan` + `via_vendor_import`) is resolved
 * SERVER-SIDE here and passed explicitly, but is NOT couple-controllable: the
 * `stamp_review_provenance` BEFORE trigger overwrites whatever value reaches
 * the row with the platform-derived truth on every write. We pass our resolved
 * values so the intent is visible in the call path; the trigger guarantees it.
 */
export async function createReview(
  supabase: SupabaseClient,
  args: CreateReviewArgs,
): Promise<{ review_id: string }> {
  const [bookedThroughSetnayan, viaVendorImport] = await Promise.all([
    resolveBookedThroughSetnayan(supabase, args.eventId, args.vendorProfileId),
    resolveViaVendorImport(supabase, args.eventId, args.vendorProfileId),
  ]);
  const { data, error } = await supabase
    .from('vendor_reviews')
    .insert({
      vendor_profile_id: args.vendorProfileId,
      event_id: args.eventId,
      couple_user_id: args.coupleUserId,
      rating_overall: args.ratings.overall,
      rating_communication: args.ratings.communication,
      rating_quality: args.ratings.quality,
      rating_value: args.ratings.value,
      rating_on_time: args.ratings.on_time,
      body: args.body && args.body.length > 0 ? args.body : null,
      // Server-resolved provenance. The BEFORE trigger re-derives the canonical
      // values, so these are advisory — couples cannot set them by tampering.
      booked_through_setnayan: bookedThroughSetnayan,
      via_vendor_import: viaVendorImport,
      service_id: args.serviceId ?? null,
      reviewer_display: args.reviewerDisplay ?? 'names',
    })
    .select('review_id')
    .single();
  if (error) throw new Error(`createReview failed: ${error.message}`);
  return { review_id: data.review_id as string };
}

/**
 * Look up whether the signed-in couple has already submitted a review for a
 * (vendor_profile, event) pair. Used to gate the "Leave a review" CTA on the
 * couple's vendor-tracker.
 */
export async function fetchOwnReviewForVendor(
  supabase: SupabaseClient,
  vendorProfileId: string,
  eventId: string,
  coupleUserId: string,
): Promise<ReviewRow | null> {
  const { data, error } = await supabase
    .from('vendor_reviews')
    .select(REVIEW_COLUMNS)
    .eq('vendor_profile_id', vendorProfileId)
    .eq('event_id', eventId)
    .eq('couple_user_id', coupleUserId)
    .maybeSingle();
  if (error) console.error('[supabase-error] lib/reviews.ts · from:vendor_reviews.select', error);
  if (error) return null;
  return (data ?? null) as ReviewRow | null;
}

export const VENDOR_REPLY_MAX_CHARS = 500;

/** What became of a reply: posted, or the one that already stands, or a review of another shop, or nothing written. */
export type ReplyOutcome = { posted: true; coupleUserId: string | null; eventId: string | null } | { posted: false; standing: string | null; otherShop: boolean };

/**
 * The shop's one public reply to a client's review. It is written only on a review of the shop the person works in and
 * only while there is none yet, and the row that changed is read back: a second press, or a colleague who was first, is
 * answered with the reply that stands, never with "posted". Who may is the database's rule (the owner and a Shop Manager).
 */
export async function submitVendorReply(
  supabase: SupabaseClient,
  vendorProfileId: string,
  reviewId: string,
  reply: string,
): Promise<ReplyOutcome> {
  const { data, error } = await supabase
    .from('vendor_reviews')
    .update({ vendor_reply: reply })
    .eq('review_id', reviewId)
    .eq('vendor_profile_id', vendorProfileId)
    .is('vendor_reply', null)
    .select('couple_user_id, event_id');
  if (error) throw new Error(`submitVendorReply failed: ${error.message}`);
  const row = (data ?? [])[0] as { couple_user_id: string | null; event_id: string | null } | undefined;
  if (row) return { posted: true, coupleUserId: row.couple_user_id, eventId: row.event_id };
  const now = await supabase.from('vendor_reviews').select('vendor_profile_id, vendor_reply').eq('review_id', reviewId).maybeSingle();
  if (now.error) throw new Error(`submitVendorReply failed: ${now.error.message}`);
  const stands = now.data as { vendor_profile_id: string; vendor_reply: string | null } | null;
  const otherShop = !!stands && stands.vendor_profile_id !== vendorProfileId;
  return { posted: false, standing: otherShop ? null : (stands?.vendor_reply ?? null), otherShop };
}

export type ReviewFlagReason =
  | 'fake_reviewer'
  | 'competitor_account'
  | 'defamatory_content'
  | 'wrong_vendor'
  | 'other';

export const REVIEW_FLAG_REASON_LABEL: Record<ReviewFlagReason, string> = {
  fake_reviewer: 'Fake or anonymous reviewer',
  competitor_account: 'Suspected competitor account',
  defamatory_content: 'Defamatory or false claims',
  wrong_vendor: 'Review is for a different supplier',
  other: 'Other reason',
};

/**
 * Vendor flags a review as fake/disputed. Inserts into vendor_review_flags
 * which feeds the HQ adjudication queue in /admin/reviews. A vendor can only
 * flag a given review once (DB UNIQUE constraint).
 */
export async function flagReviewAsFake(
  supabase: SupabaseClient,
  reviewId: string,
  vendorProfileId: string,
  reason: string,
): Promise<void> {
  const trimmed = reason.trim();
  if (trimmed.length === 0) throw new Error('Flag reason cannot be empty.');
  if (trimmed.length > 1000) throw new Error('Flag reason must be 1000 characters or fewer.');
  const { error } = await supabase
    .from('vendor_review_flags')
    .insert({
      review_id: reviewId,
      reported_by_vendor_profile_id: vendorProfileId,
      reason: trimmed,
    });
  if (error) {
    // Unique violation means already flagged.
    if (error.code === '23505') {
      throw new Error('You have already flagged this review. HQ will review it.');
    }
    throw new Error(`flagReviewAsFake failed: ${error.message}`);
  }
}

/**
 * Average across the 4 non-overall axes — handy when we want a "category
 * breakdown" tile on the vendor-side reviews dashboard.
 */
export function averageByAxis(reviews: ReadonlyArray<ReviewRow>): Record<ReviewAxis, number> {
  if (reviews.length === 0) {
    return { overall: 0, communication: 0, quality: 0, value: 0, on_time: 0 };
  }
  const sum = { overall: 0, communication: 0, quality: 0, value: 0, on_time: 0 };
  for (const r of reviews) {
    sum.overall += r.rating_overall;
    sum.communication += r.rating_communication;
    sum.quality += r.rating_quality;
    sum.value += r.rating_value;
    sum.on_time += r.rating_on_time;
  }
  const n = reviews.length;
  return {
    overall: sum.overall / n,
    communication: sum.communication / n,
    quality: sum.quality / n,
    value: sum.value / n,
    on_time: sum.on_time / n,
  };
}

export function formatStarRating(value: number): string {
  if (!value) return '—';
  return value.toFixed(1);
}

/**
 * The couple-facing copy for a shop with no reviews yet — the shop page's
 * own line (app/v/[slug]/page.tsx), reused verbatim everywhere else a
 * couple sees a shop's rating (owner ruling 2026-09-11: "New", never
 * "☆ 0.0 · 0"). NOT the same concept as `lib/vendor-experience.ts`'s
 * `New to Setnayan` tier — that one is about finalized bookings; this one
 * is about reviews. The words happen to match; the meanings don't, so keep
 * this its own constant rather than importing that module's.
 */
export const NEW_TO_SETNAYAN_LABEL = 'New to Setnayan';

/** A shop WITH bookings but no reviews yet (owner 2026-11-15, DECISION_LOG e8650540, CYC-15b). */
export const NO_REVIEWS_YET_LABEL = 'No reviews yet';

/**
 * True when a shop has nothing to average yet: no rating, a non-positive
 * rating, or no (or unknown) reviews. Every surface that renders a shop's
 * star + average + count MUST check this before rendering the number —
 * `vendor_market_stats.avg_rating_overall` is `COALESCE(..., 0)` at the
 * database layer (never NULL), so a bare `rating ?? null` / `rating !=
 * null` check lets a brand-new shop's 0 through as if it were a real
 * average. Render `NEW_TO_SETNAYAN_LABEL` instead when this is true.
 */
export function isNewToSetnayan(
  rating: number | null | undefined,
  reviewCount: number | null | undefined,
): boolean {
  return !(
    typeof rating === 'number' &&
    rating > 0 &&
    typeof reviewCount === 'number' &&
    reviewCount > 0
  );
}

// ----------------------------------------------------------------------------
// Track record — dated list of completed events that flowed through Setnayan.
// ----------------------------------------------------------------------------

/**
 * One row of a vendor's dated track record. Sourced from the
 * `vendor_completed_events` VIEW, which applies the SAME self-review / team /
 * internal / self-comp / archived exclusions as the public completed-events
 * stats view — so this list can never be padded by a vendor's own bookings.
 */
export type VendorCompletedEventRow = {
  vendor_profile_id: string;
  vendor_id: string;
  event_id: string;
  event_type: string | null;
  event_date: string | null;
  completed_at: string | null;
};

const COMPLETED_EVENT_COLUMNS =
  'vendor_profile_id,vendor_id,event_id,event_type,event_date,completed_at';

/**
 * Fetch a vendor's dated track record (most recent first). Reads the
 * `vendor_completed_events` view, whose `vendor_id` and `event_id` are readable
 * by the service role only (20271384396618): pass the admin client. A browser
 * session may read only the four public columns (see `readVendorCompletedEventTypes`).
 * Best-effort: if the view is missing in a stale deploy environment, returns [].
 */
export async function fetchVendorCompletedEvents(
  supabase: SupabaseClient,
  vendorProfileId: string,
  opts: { limit?: number } = {},
): Promise<VendorCompletedEventRow[]> {
  const limit = opts.limit ?? 60;
  const { data, error } = await supabase
    .from('vendor_completed_events')
    .select(COMPLETED_EVENT_COLUMNS)
    .eq('vendor_profile_id', vendorProfileId)
    .order('completed_at', { ascending: false, nullsFirst: false })
    .limit(limit);
  if (error) console.error('[supabase-error] lib/reviews.ts · from:vendor_completed_events.select', error);
  if (error) return [];
  return (data ?? []) as VendorCompletedEventRow[];
}

/**
 * 🔑 THE HONEST READ OF THE SAME VIEW, for counting (the Store's "What you celebrate", owner 23 Nov 2026): only each
 * row's `event_type`, up to `limit` rows, and `null` when the read was refused — never `[]`, which says "no events".
 * `capped` = as many rows as the limit came back, so a count from them is an "at least".
 */
export async function readVendorCompletedEventTypes(
  supabase: SupabaseClient,
  vendorProfileId: string,
  limit = 1000,
): Promise<{ rows: { event_type: string | null }[]; capped: boolean } | null> {
  const { data, error } = await supabase
    .from('vendor_completed_events')
    .select('event_type')
    .eq('vendor_profile_id', vendorProfileId)
    .limit(limit);
  if (error || !data) {
    console.error('[supabase-error] lib/reviews.ts · from:vendor_completed_events.select(event_type)', error);
    return null;
  }
  const rows = data as { event_type: string | null }[];
  return { rows, capped: rows.length >= limit };
}

/**
 * Format a track-record entry's date as "Month YYYY" (e.g. "Jun 2026"),
 * preferring `completed_at` then `event_date`. Returns null when neither is set
 * so the caller can omit the date suffix.
 */
export function formatTrackRecordMonth(row: VendorCompletedEventRow): string | null {
  const raw = row.completed_at ?? row.event_date;
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', timeZone: 'Asia/Manila' });
}

/**
 * Title-case a raw event_type slug for display ("wedding" → "Wedding",
 * "gender_reveal" → "Gender Reveal"). Falls back to "Event" when unset.
 */
export function formatEventTypeLabel(eventType: string | null): string {
  if (!eventType || eventType.trim().length === 0) return 'Event';
  return eventType
    .trim()
    .split(/[_\s]+/)
    .map((w) => (w.length === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

/** One card's hosts' number — `vendor_service_trusted_review_stats` (the shop's own arm's-length filter, per card). */
export type CardHostReviewStats = { count: number; average: number };

/**
 * The hosts' trusted number per service card of one shop (prototype 6 Nov § 4). Server-only view → the admin client.
 * `null` = the read was refused: the caller draws no hosts' line on any card rather than "no reviews" (an honest read).
 */
export async function fetchCardHostReviewStats(
  admin: SupabaseClient,
  vendorProfileId: string,
): Promise<Map<string, CardHostReviewStats> | null> {
  const { data, error } = await admin
    .from('vendor_service_trusted_review_stats')
    .select('service_id, trusted_review_count, trusted_avg_rating')
    .eq('vendor_profile_id', vendorProfileId);
  if (error) {
    console.error('[supabase-error] lib/reviews.ts · from:vendor_service_trusted_review_stats.select', error);
    return null;
  }
  const m = new Map<string, CardHostReviewStats>();
  for (const r of (data ?? []) as Array<{ service_id: string | null; trusted_review_count: number | null; trusted_avg_rating: number | string | null }>) {
    const count = Number(r.trusted_review_count ?? 0);
    if (r.service_id && count > 0) m.set(r.service_id, { count, average: Number(r.trusted_avg_rating ?? 0) });
  }
  return m;
}
