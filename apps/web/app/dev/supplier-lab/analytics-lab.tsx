/**
 * 📈🎠 Shop › Analytics on fixture data — THE CAROUSEL, the one Analytics (owner 11 Nov 2026: *"Analytics should be the
 * carousel."*, the window *"inside each card"*). The REAL screen: the same `buildGrowthView` the section calls and the same
 * `AnalyticsCarousel` client tree — only the reads are fixtures. The shops are the approved prototype's own
 * (`analytics-proto/index.html` → `SETNAPROD` · `SAMPLE`) plus an empty new shop:
 *
 *   /dev/supplier-lab?s=analytics                 SetnaProd — 67 views, nothing asked, verified, no stats row
 *   /dev/supplier-lab?s=analytics&shop=sample     the sample shop — every card filled
 *   /dev/supplier-lab?s=analytics&shop=new        a brand-new shop — every empty state (the greyed sample curves)
 *   /dev/supplier-lab?s=analytics&shop=drawing    the one-shape drawing's shop (analytics_one_shape_2026-11-21): three
 *                                                 years of daily rows from its own generator, put through the real
 *                                                 bucketing — vs last year and Three years
 *   …&fail=1                                      every read refused — "Couldn’t load", never a zero
 *   …&locked=1                                    an UNVERIFIED shop: the three counts + the ONE shared lock card
 *
 * Each card's window switch lives on the card (no page-wide window), so the old `&win=12` is gone.
 * Recommendations are NOT copied from the prototype: they are `buildGrowthRecs` on the fixture stats row, per window,
 * exactly as the section computes them. No plan price is typed here — `annualPlanPhp` is null.
 */
import '@/app/vendor-dashboard/_components/supplier-look.css';
import { AnalyticsCarousel } from '@/app/vendor-dashboard/performance/_components/analytics-carousel';
import { buildGrowthView, type GrowthInputs, type Totals } from '@/app/vendor-dashboard/performance/_components/growth-view';
import { papersProgress } from '@/lib/locks';
import { dayBuckets, monthBuckets, type GrowthWindow } from '@/lib/analytics-growing';
import { buildGrowthRecs, type GrowthRecOpts, type GrowthRecStats } from '@/lib/vendor-growth-recs';
import { cardSells, lostDates, monthsAhead, quietCard, quoteStates, replyVsBooked, slowMonth, type NewGraphs } from '@/lib/vendor-analytics-graphs';
import { buildVendorHealthComposite, unmeasuredVendorHealthComposite, type VendorHealthComposite } from '@/lib/vendor-health-composite';
import type { TrackerFacts } from '@/lib/shop-badges';
import { badgeGoal } from '@/lib/shop-badge-shelf';
import type { SourceSlice } from '@/lib/vendor-funnel';
import type { SourceAttribution } from '@/lib/vendor-source-attribution';
import type { GrowthSeries } from '@/lib/vendor-growth-series';
import { buildCompareSeries, windowSpan, type InstantRow } from '@/lib/analytics-vs-last-year';
import { REQUIRED_DOC_COUNT } from '@/lib/vendor-verification';
import { windowSeries, type StoreGraphs } from '@/lib/vendor-store-graphs';

export type LabShop = 'setnaprod' | 'sample' | 'new' | 'drawing';

/** The prototype's "today" — every date on the strip and every bucket label is fixed to it, so screenshots repeat. */
const NOW_MS = Date.parse('2026-11-06T04:00:00Z');
const Z = (n: number) => Array<number>(n).fill(0);

function series(day: number[], month: number[]): GrowthSeries {
  return {
    day: dayBuckets(NOW_MS, 30).map((b, i) => ({ ...b, count: day[i] ?? 0 })),
    month: monthBuckets(NOW_MS, 12).map((b, i) => ({ ...b, count: month[i] ?? 0 })),
  };
}
const slice = (key: string, label: string, count: number | null): SourceSlice => ({ key, label, count: count ?? 1, shown: count !== null });
const row = (attribution: 'setnayan' | 'off_platform' | 'unattributed', bookingCount: number, revenuePhp: number) => ({ attribution, bookingCount, pricedCount: bookingCount, revenuePhp });
function attribution(set: [number, number], own: [number, number]): SourceAttribution {
  const n = set[0] + own[0];
  const rev = set[1] + own[1];
  return {
    setnayan: row('setnayan', set[0], set[1]),
    offPlatform: row('off_platform', own[0], own[1]),
    unattributed: row('unattributed', 0, 0),
    totalBookings: n,
    totalPriced: n,
    totalRevenuePhp: rev,
    setnayanBookingSharePct: n ? Math.round((set[0] / n) * 100) : null,
    setnayanRevenueSharePct: rev ? Math.round((set[1] / rev) * 100) : null,
  };
}
const EMPTY_ATTR = attribution([0, 0], [0, 0]);

/** The prototype heat grid (rows Mon → Sun, eight 3-hour blocks) back into the reader's {dow, hr} cells. */
function heatCells(grid: number[][]) {
  return grid.flatMap((cols, r) => cols.map((count, c) => ({ dow: (r + 1) % 7, hr: c * 3, count })));
}

/** The recs per window, each window's options read off ITS graphs — as the section does (`recOptsFor(w)`). */
function labRecs(stats: GrowthRecStats | null, asked: Record<GrowthWindow, number>, opts: Partial<Record<GrowthWindow, GrowthRecOpts>> = {}) {
  return { '30': buildGrowthRecs(stats, { ...opts['30'], askedInWindow: asked['30'] }), '12': buildGrowthRecs(stats, { ...opts['12'], askedInWindow: asked['12'] }) };
}

/* ── 📈 The five new graphs (Build 6 Lane I) — fixture ROWS put through the same pure bucketing the page's reads use
   (`lib/vendor-analytics-graphs.ts`), so the words and the rules are the real ones. ── */
const LAB_TODAY = '2026-11-06';
const EMPTY_GRAPHS: NewGraphs = {
  lost: lostDates([], new Set()),
  cardsell: [],
  replyvs: replyVsBooked([], new Set()),
  slow: monthsAhead([], LAB_TODAY),
  quotes: quoteStates([], LAB_TODAY),
};
const REFUSED_GRAPHS: NewGraphs = { lost: null, cardsell: null, replyvs: null, slow: null, quotes: null };
const SAMPLE_CARDS = [
  { serviceId: 'a', name: 'Photo coverage' },
  { serviceId: 'b', name: 'Same-day edit' },
];
const ask = (date: string) => ({ date });
const thread = (eventId: string, minutes: number) => ({ eventId, createdAt: '2026-10-01T02:00:00Z', firstReplyAt: new Date(Date.parse('2026-10-01T02:00:00Z') + minutes * 60_000).toISOString() });
const SAMPLE_GRAPHS: NewGraphs = {
  // 8 asks: 5 Saturdays (3 closed, 2 full) · 2 Fridays (full) · 1 Sunday (closed) — the prototype's own.
  lost: lostDates(
    [ask('2026-10-03'), ask('2026-10-10'), ask('2026-10-17'), ask('2026-10-24'), ask('2026-10-31'), ask('2026-10-09'), ask('2026-10-16'), ask('2026-10-11')],
    new Set(['2026-10-03', '2026-10-10', '2026-10-17', '2026-10-11']),
  ),
  cardsell: cardSells(SAMPLE_CARDS, [
    ...Array.from({ length: 9 }, (_, i) => ({ serviceId: 'a', requested: ['a'], booked: i < 4 })),
    { serviceId: 'b', requested: ['b'], booked: false },
    { serviceId: null, requested: ['a', 'b'], booked: false },
    // The opens (`service_card_opens`): Same-day edit opened about as often as Photo coverage, asked about far less —
    // the prototype's "Run an offer on [card]" case.
  ], new Map([['a', 88], ['b', 84]])),
  // Answered within the hour: 3 of 5 booked · later: 0 of 6.
  replyvs: replyVsBooked(
    [thread('e1', 20), thread('e2', 35), thread('e3', 50), thread('e4', 15), thread('e5', 40), ...['e6', 'e7', 'e8', 'e9', 'e10', 'e11'].map((e) => thread(e, 180))],
    new Set(['e1', 'e2', 'e3']),
  ),
  // February empty between January (2) and March (3).
  slow: monthsAhead(['2026-11-21', '2026-12-05', '2026-12-12', '2027-01-09', '2027-01-23', '2027-03-06', '2027-03-13', '2027-03-20', '2027-04-10'], LAB_TODAY),
  quotes: quoteStates(
    [
      { status: 'accepted', validUntil: '2026-10-01', legacy: false },
      { status: 'accepted', validUntil: '2026-10-15', legacy: false },
      { status: 'sent', validUntil: '2026-11-30', legacy: false },
      { status: 'viewed', validUntil: '2026-12-10', legacy: false },
      { status: 'sent', validUntil: '2026-11-20', legacy: false },
      { status: 'sent', validUntil: '2026-10-20', legacy: false },
      { status: 'expired', validUntil: '2026-10-05', legacy: false },
      { status: 'declined', validUntil: null, legacy: false },
    ],
    LAB_TODAY,
  ),
};
/** The sample's last 30 days — a narrower slice of the same shop, so a card's switch visibly changes its picture. */
const SAMPLE_GRAPHS_30: NewGraphs = {
  lost: lostDates([ask('2026-10-10'), ask('2026-10-17'), ask('2026-10-24'), ask('2026-10-31'), ask('2026-10-09'), ask('2026-10-16'), ask('2026-10-11')], new Set(['2026-10-10', '2026-10-17', '2026-10-11'])),
  cardsell: cardSells(SAMPLE_CARDS, [
    ...Array.from({ length: 4 }, (_, i) => ({ serviceId: 'a', requested: ['a'], booked: i < 2 })),
    { serviceId: 'b', requested: ['b'], booked: false },
  ], new Map([['a', 24], ['b', 22]])),
  replyvs: replyVsBooked([thread('e1', 20), thread('e2', 35), thread('e6', 180), thread('e7', 200)], new Set(['e1'])),
  slow: SAMPLE_GRAPHS.slow,
  quotes: quoteStates(
    [
      { status: 'sent', validUntil: '2026-11-30', legacy: false },
      { status: 'viewed', validUntil: '2026-12-10', legacy: false },
      { status: 'sent', validUntil: '2026-10-20', legacy: false },
    ],
    LAB_TODAY,
  ),
};

/** The same options the page passes `buildGrowthRecs` — read off the graphs, never typed. */
function graphRecOpts(g: NewGraphs, firstCard: string | null): GrowthRecOpts {
  const slow = g.slow ? slowMonth(g.slow) : null;
  return {
    lostDates: g.lost ? { closed: g.lost.closed, full: g.lost.full } : null,
    quietCard: ((q) => (q ? { serviceId: q.serviceId, name: q.name } : null))(quietCard(g.cardsell)),
    slowMonth: slow ? { name: slow.name, lastDay: slow.lastDay, serviceId: firstCard } : null,
    expiredQuotes: g.quotes ? g.quotes.expired : null,
  };
}

const SAMPLE_STATS = { avg_response_minutes: 100, response_rate_pct: 92, review_count: 12, profile_completeness_pct: 100, finalized_booking_count: 9, partnership_count: 1 };

/** The sample's health ring is the prototype's own five scores, on the shipped pillar labels and hints. */
function sampleHealth(): VendorHealthComposite {
  const base = buildVendorHealthComposite(null);
  const scores = [88, 80, 61, 58, 75];
  return { ...base, pillars: base.pillars.map((p, i) => ({ ...p, score: scores[i] ?? null })), composite: 72, band: 'steady', bandLabel: 'STEADY', coaching: 'Turn more inquiries into booked events.' };
}

type Lab = { inputs: GrowthInputs; now: Totals | null; before: Totals | null; year: Totals | null; badges: TrackerFacts | null };

function totals(views: number, inquiries: number, quotes: number, booked: number): Totals {
  return { views, inquiries, quotes, booked };
}

function base(): Omit<GrowthInputs, 'totals30' | 'totalsBefore30' | 'totals12'> {
  return {
    nowMs: NOW_MS,
    views: series(Z(30), Z(12)),
    inquiries: series(Z(30), Z(12)),
    bookedDay: Z(30).map((bookings) => ({ bookings })),
    bookedMonth: Z(12).map((bookings) => ({ bookings })),
    viewsBySource: { '30': [], '12': [] },
    inquiriesBySource: { '30': [], '12': [] },
    bookedBySource: { '30': [], '12': [] },
    attribution: { '30': EMPTY_ATTR, '12': EMPTY_ATTR },
    annualPlanPhp: null,
    recs: labRecs(null, { '30': 0, '12': 0 }),
    verdict: { shown: false, reason: 'not_enough_replies', sample: 0 },
    inquiry: { reply: { answeredCount: 0, p50Minutes: null, p90Minutes: null, avgMinutes: null }, missed: { declined: 0, unansweredOverSla: 0, selfReportedNoResponse: 0, waitlisted: 0 }, heatmap: [], tokens: { tokensBurned: 0, unlockedEvents: 0, wonEvents: 0, tokensPerWon: null } },
    conversion: {
      quote: { sentCount: 0, acceptedCount: 0, acceptancePct: null, quotedWithInquiryCount: 0, avgHoursToQuote: null },
      deal: { acceptedProposalCount: 0, avgQuotedPhp: null, bookedPricedCount: 0, avgContractPhp: null, totalContractPhp: 0 },
      lead: { bookedWithDateCount: 0, avgLeadDays: null, medianLeadDays: null },
      winLoss: { bookingsWon: 0, inquiriesDeclined: 0, quotesLost: 0, winRateOfDecided: null },
    },
    capacity: { waitlist: [], waitlistTotal: 0, load: { upcomingBookedDays: 0, upcomingBookings: 0, next30DaysBooked: 0, next90DaysBooked: 0 } },
    upcoming: [],
    radar: { hasData: false, totalSignal: 0, bucketCount: 0, months: [], regions: [], looks: [], eventTypes: [] },
    // Flag-dark plan gate → every shop sees market intel today (`canMarket = !gateOn || …`).
    showMarket: true,
    rating: 'No reviews yet',
    ratingAvg: null,
    ratingCount: 0,
    reputation: { coverage: { totalReviews: 0, repliedCount: 0, coveragePct: null, avgReplyHours: null, avgRating: null, distribution: { five: 0, four: 0, three: 0, two: 0, one: 0 } }, monthly: [] },
    badges: null,
    health: buildVendorHealthComposite(null),
    healthUnread: false,
    bench: { hasBand: false, category: null, sampleN: 0, metrics: [] },
    benchUnread: false,
    price: { status: 'no_data', key: { category: 'your category', regionSlug: null, regionLabel: null, paxBucket: 'all', ownPricePhp: null } },
    category: null,
    regionLabel: null,
    pro: false,
  };
}

function badgeFacts(f: TrackerFacts): GrowthInputs['badges'] {
  const goal = f.completedEvents === null ? null : badgeGoal('completed_bookings', f.completedEvents);
  return {
    verified: f.verified,
    completedEvents: f.completedEvents,
    earnedWord: goal?.reachedWord ?? null,
    next: goal?.nextStep ?? null,
    nextWord: goal?.nextShort ?? null,
  };
}

function setnaprod(): Lab {
  const now = totals(67, 0, 0, 0);
  const facts: TrackerFacts = { verified: true, completedEvents: 0, trusted: null, inBusinessSinceYear: 2026, awards: [], nowYear: 2026, unreviewed: null };
  // The prototype's day lane (its 12-month figures were not in the screenshots — "shown the same as 30 days").
  const day = [3, 2, 4, 1, 0, 2, 5, 3, 2, 1, 4, 2, 0, 3, 2, 1, 6, 2, 3, 1, 2, 4, 1, 2, 3, 0, 2, 1, 3, 2];
  const sources = [slice('profile_direct', 'Profile (direct)', 66), slice('explore_card', 'Explore card', null)];
  return {
    now,
    before: totals(83, 0, 0, 0),
    year: now,
    badges: facts,
    inputs: {
      ...base(),
      totals30: now,
      totalsBefore30: totals(83, 0, 0, 0),
      totals12: now,
      views: series(day, [...Z(11), 67]),
      viewsBySource: { '30': sources, '12': sources },
      inquiriesBySource: { '30': [], '12': [] },
      // No vendor_activity_stats row yet → the universal starter set, with reply advice held until someone asks.
      recs: labRecs(null, { '30': 0, '12': 0 }),
      badges: badgeFacts(facts),
      // The plan gate is flag-dark, so every shop sees market intel today (`canMarket = !gateOn || …`): the rail draws,
      // empty, because no band has cleared the min-N floor for this bucket.
      showMarket: true,
      category: 'Pabati',
      price: { status: 'no_data', key: { category: 'Pabati', regionSlug: null, regionLabel: null, paxBucket: 'all', ownPricePhp: null } },
    },
  };
}

function sample(): Lab {
  const now = totals(48, 6, 4, 2);
  const year = totals(410, 38, 22, 9);
  const facts: TrackerFacts = { verified: true, completedEvents: 12, trusted: { trusted_avg_rating: 4.8, trusted_review_count: 12 }, inBusinessSinceYear: 2024, awards: [], nowYear: 2026, unreviewed: 0 };
  const month = (iso: string, inquiries: number, unlocks: number, bookings: number) => ({ month: iso, label: iso.slice(0, 7), inquiries, unlocks, bookings, total: inquiries + unlocks + bookings });
  const reviewMonths = [0, 1, 0, 2, 1, 1, 0, 2, 1, 1, 2, 1];
  return {
    now,
    before: totals(36, 4, 0, 1),
    year,
    badges: facts,
    inputs: {
      ...base(),
      totals30: now,
      totalsBefore30: totals(36, 4, 0, 1),
      totals12: year,
      views: series(
        [1, 2, 0, 3, 1, 2, 1, 0, 2, 3, 1, 2, 0, 1, 3, 2, 1, 2, 0, 1, 2, 3, 1, 2, 1, 0, 3, 2, 2, 4],
        [22, 26, 30, 28, 34, 38, 31, 36, 40, 37, 42, 46],
      ),
      inquiries: series(
        [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0],
        [2, 2, 3, 2, 3, 4, 3, 3, 4, 3, 4, 5],
      ),
      bookedDay: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0].map((bookings) => ({ bookings })),
      bookedMonth: [0, 1, 0, 1, 0, 2, 0, 1, 1, 0, 1, 2].map((bookings) => ({ bookings })),
      viewsBySource: {
        '30': [slice('profile_direct', 'Profile (direct)', 31), slice('host_marketplace_search', 'Marketplace search', 12), slice('explore_card', 'Explore card', 5)],
        '12': [slice('profile_direct', 'Profile (direct)', 266), slice('host_marketplace_search', 'Marketplace search', 98), slice('explore_card', 'Explore card', 31), slice('host_manual', 'Added by couple', 15)],
      },
      inquiriesBySource: {
        '30': [slice('website', 'Website', 6), slice('first_pick', 'First Pick', null)],
        '12': [slice('website', 'Website', 29), slice('first_pick', 'First Pick', 6), slice('auto_build', 'Auto Build', null)],
      },
      bookedBySource: { '30': [], '12': [slice('profile_direct', 'Profile (direct)', 5), slice('host_marketplace_search', 'Marketplace search', null)] },
      attribution: { '30': attribution([1, 50000], [1, 36000]), '12': attribution([5, 231000], [4, 171000]) },
      recs: labRecs(SAMPLE_STATS, { '30': 6, '12': 38 }, { '30': graphRecOpts(SAMPLE_GRAPHS_30, 'a'), '12': graphRecOpts(SAMPLE_GRAPHS, 'a') }),
      verdict: { shown: true, label: 'Usually responds in 2h', medianMinutes: 100, sample: 5 },
      inquiry: {
        reply: { answeredCount: 31, p50Minutes: 100, p90Minutes: 360, avgMinutes: 140 },
        missed: { declined: 2, unansweredOverSla: 1, selfReportedNoResponse: 0, waitlisted: 1 },
        heatmap: heatCells([
          [0, 0, 0, 1, 2, 2, 3, 1],
          [0, 0, 0, 1, 1, 2, 2, 1],
          [0, 0, 0, 1, 2, 1, 3, 2],
          [0, 0, 0, 0, 1, 2, 2, 1],
          [0, 0, 0, 1, 2, 3, 4, 2],
          [0, 0, 1, 2, 3, 3, 2, 1],
          [0, 0, 1, 2, 2, 2, 1, 0],
        ]),
        tokens: { tokensBurned: 0, unlockedEvents: 0, wonEvents: 0, tokensPerWon: null },
      },
      conversion: {
        quote: { sentCount: 10, acceptedCount: 6, acceptancePct: 60, quotedWithInquiryCount: 10, avgHoursToQuote: 5 },
        deal: { acceptedProposalCount: 6, avgQuotedPhp: null, bookedPricedCount: 9, avgContractPhp: 43000, totalContractPhp: 387000 },
        lead: { bookedWithDateCount: 9, avgLeadDays: 81, medianLeadDays: 74 },
        winLoss: { bookingsWon: 9, inquiriesDeclined: 2, quotesLost: 3, winRateOfDecided: 82 },
      },
      capacity: {
        waitlist: [
          { date: '2026-12-13', waiting: 2 },
          { date: '2027-01-24', waiting: 1 },
        ],
        waitlistTotal: 3,
        load: { upcomingBookedDays: 4, upcomingBookings: 5, next30DaysBooked: 2, next90DaysBooked: 4 },
      },
      upcoming: [
        { date: '2026-11-15', bookings: 1 },
        { date: '2026-11-29', bookings: 2 },
        { date: '2026-12-23', bookings: 1 },
        { date: '2027-01-13', bookings: 1 },
      ],
      radar: {
        hasData: true,
        totalSignal: 56,
        bucketCount: 4,
        months: [month('2026-10-01', 20, 4, 2), month('2026-12-01', 10, 2, 2), month('2027-01-01', 6, 2, 1), month('2027-02-01', 5, 1, 1)],
        regions: [],
        looks: [],
        eventTypes: [],
      },
      showMarket: true,
      rating: '4.8 ★ · 12 reviews',
      ratingAvg: 4.8,
      ratingCount: 12,
      reputation: {
        coverage: { totalReviews: 12, repliedCount: 9, coveragePct: 75, avgReplyHours: 28.8, avgRating: 4.8, distribution: { five: 9, four: 2, three: 1, two: 0, one: 0 } },
        monthly: reviewMonths.map((count, i) => ({ month: `m${i}`, label: '', count, avgRating: null })),
      },
      badges: badgeFacts(facts),
      health: sampleHealth(),
      bench: {
        hasBand: true,
        category: 'your category',
        sampleN: 12,
        metrics: [
          { key: 'reply_rate', label: 'Response rate', direction: 'higher_better', own: 92, band: { p25: 60, p50: 78, p75: 88 }, percentile: 96, tier: 'top' },
          { key: 'reply_mins', label: 'Avg reply time', direction: 'lower_better', own: 100, band: { p25: 300, p50: 180, p75: 120 }, percentile: 84, tier: 'top' },
          { key: 'conversion', label: 'Inquiry → booking', direction: 'higher_better', own: 24, band: { p25: 12, p50: 19, p75: 26 }, percentile: 66, tier: 'above_median' },
        ],
      },
      price: {
        status: 'positioned',
        key: { category: 'your category', regionSlug: null, regionLabel: null, paxBucket: 'all', ownPricePhp: 38000 },
        band: { lowPhp: 25000, medianPhp: 40000, highPhp: 65000, sampleN: 12, computedAt: '2026-11-01T00:00:00Z' },
        position: 'in_band',
        percentile: 45,
      },
      category: 'your category',
    },
  };
}

function fresh(): Lab {
  const z = totals(0, 0, 0, 0);
  const facts: TrackerFacts = { verified: false, completedEvents: 0, trusted: null, inBusinessSinceYear: null, awards: [], nowYear: 2026, unreviewed: null };
  return { now: z, before: z, year: z, badges: facts, inputs: { ...base(), totals30: z, totalsBefore30: z, totals12: z, badges: badgeFacts(facts) } };
}

/** Every read refused: the page's own fallbacks (null everywhere a reader can say "not read"). */
function refused(): Lab {
  const nul = { '30': null, '12': null };
  return {
    now: null,
    before: null,
    year: null,
    badges: null,
    inputs: {
      ...base(),
      totals30: null,
      totalsBefore30: null,
      totals12: null,
      views: null,
      inquiries: null,
      bookedDay: null,
      bookedMonth: null,
      viewsBySource: nul,
      inquiriesBySource: nul,
      bookedBySource: nul,
      attribution: nul,
      verdict: null,
      inquiry: null,
      conversion: null,
      capacity: null,
      upcoming: null,
      rating: 'Couldn’t load',
      reputation: null,
      radar: null,
      price: { status: 'unreadable' },
      benchUnread: true,
      health: unmeasuredVendorHealthComposite(),
      healthUnread: true,
    },
  };
}

/* ── 📈 THE ONE-SHAPE DRAWING'S SHOP (prototypes/analytics_one_shape_2026-11-21/gen.js): its generator, seed and
   rates, one row per open / ask / booking, 22 Nov 2023 → 21 Nov 2026 — then the SAME bucketing the reads use. ── */
const DRAW_NOW = Date.parse('2026-11-21T04:00:00Z');
function drawingRows(): { o: InstantRow[]; a: InstantRow[]; b: InstantRow[] } {
  let seed = 20261121;
  const R = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pois = (l: number) => {
    const L = Math.exp(-l);
    let k = 0;
    let q = 1;
    do {
      k++;
      q *= R();
    } while (q > L);
    return k - 1;
  };
  const binom = (n: number, q: number) => Array.from({ length: n }).filter(() => R() < q).length;
  const SEASON = [1.15, 1.25, 1.0, 1.05, 1.1, 1.0, 0.8, 0.78, 0.9, 1.05, 1.1, 1.2];
  const WD = [1.25, 1.15, 1.0, 0.95, 0.95, 0.85, 0.85];
  const out = { o: [] as InstantRow[], a: [] as InstantRow[], b: [] as InstantRow[] };
  const DAY = 864e5;
  for (let t = Date.UTC(2023, 10, 22), i = 0; t <= Date.UTC(2026, 10, 21); t += DAY, i++) {
    const d = new Date(t);
    const o = pois(5.8 * Math.pow(1.22, i / 365) * SEASON[d.getUTCMonth()]! * WD[d.getUTCDay()]!);
    const a = binom(o, 0.085 + (0.015 * i) / 1096);
    const b = binom(a, 0.17);
    const at = new Date(t + 2 * 3600e3).toISOString(); // 10:00 Manila
    for (let j = 0; j < o; j++) out.o.push({ at, who: `v${i}-${j}` });
    for (let j = 0; j < a; j++) out.a.push({ at, who: null });
    for (let j = 0; j < b; j++) out.b.push({ at, who: null });
  }
  return out;
}

function drawing(): Lab {
  const rows = drawingRows();
  const opens = buildCompareSeries(rows.o, DRAW_NOW);
  const asks = buildCompareSeries(rows.a, DRAW_NOW);
  const books = buildCompareSeries(rows.b, DRAW_NOW);
  const count = (r: InstantRow[], win: GrowthWindow) => {
    const s = windowSpan(win, DRAW_NOW);
    return r.filter((x) => Date.parse(x.at) >= s.from && Date.parse(x.at) < s.to).length;
  };
  const now = totals(count(rows.o, '30'), count(rows.a, '30'), 0, count(rows.b, '30'));
  const year = totals(count(rows.o, '12'), count(rows.a, '12'), 0, count(rows.b, '12'));
  const s = sample();
  return {
    ...s,
    now,
    year,
    inputs: {
      ...s.inputs,
      nowMs: DRAW_NOW,
      totals30: now,
      totals12: year,
      views: opens,
      inquiries: asks,
      bookedSeries: books,
      bookedDay: books.day.map((b) => ({ bookings: b.count })),
      bookedMonth: books.month.map((b) => ({ bookings: b.count })),
      shopCreatedAt: '2023-11-22T00:00:00Z',
    },
  };
}

/**
 * The Supplier Store drawing's 12 new graphs (supplier_store_graphs_badges_2026-11-23) on fixture rows, put through the
 * same pure bucketing (`windowSeries`) the server reader uses. Sample data — this is a lab.
 */
const STORE_REFUSED: StoreGraphs = { followers: null, saved: null, photos: null, whenask: null, missed: null, value: null, owed: null, lead: null, types: null, revmonth: null, substars: null, replied: null, reviewTotals: null };
const STORE_EMPTY_ONE = (w: GrowthWindow): StoreGraphs => ({
  followers: windowSeries([], NOW_MS, w),
  saved: windowSeries([], NOW_MS, w),
  photos: { top: [], total: 0, urls: {} },
  whenask: [],
  missed: { declined: 0, unansweredOverSla: 0, selfReportedNoResponse: 0, waitlisted: 0 },
  value: monthBuckets(NOW_MS, 12).map((m) => ({ key: m.key, label: m.label, php: 0 })),
  owed: { receivedPhp: 0, toComePhp: 0, overdue: 0, unresolved: 0, bookings: 0 },
  lead: { bookedWithDateCount: 0, avgLeadDays: null, medianLeadDays: null },
  types: { kinds: [], total: 0, atLeast: false },
  revmonth: monthBuckets(NOW_MS, 12).map((m) => ({ key: m.key, label: m.label, count: 0 })),
  substars: { n: 0, avg: { communication: 0, quality: 0, value: 0, on_time: 0 } },
  replied: { replied: 0, total: 0 },
  reviewTotals: { hosts: 3, guests: 0 },
});
function storeSample(w: GrowthWindow): StoreGraphs {
  const DAYMS = 24 * 60 * 60 * 1000;
  const spread = (n: number, every: number) => Array.from({ length: n }, (_, i) => new Date(NOW_MS - (i * every + 3) * DAYMS * 0.5).toISOString());
  const months = monthBuckets(NOW_MS, 12);
  const VALUE = [0, 85000, 120000, 60000, 210000, 0, 95000, 180000, 140000, 250000, 160000, 70000];
  const REVS = [1, 0, 2, 1, 3, 0, 1, 2, 2, 4, 3, 1];
  return {
    followers: windowSeries(spread(41, 17), NOW_MS, w),
    saved: windowSeries(spread(26, 23), NOW_MS, w),
    photos: {
      top: w === '30' ? [{ key: 'a', views: 64 }, { key: 'b', views: 41 }, { key: 'c', views: 22 }] : [{ key: 'a', views: 512 }, { key: 'c', views: 380 }, { key: 'b', views: 301 }],
      total: w === '30' ? 188 : 1740,
      urls: { a: '/demo/maria-jose/reception.webp', b: '/demo/maria-jose/wall-1.webp', c: '/demo/maria-jose/wall-3.webp' },
    },
    whenask: [
      { dow: 0, hr: 20, count: 9 }, { dow: 0, hr: 14, count: 5 }, { dow: 6, hr: 10, count: 6 }, { dow: 6, hr: 21, count: 7 },
      { dow: 1, hr: 19, count: 3 }, { dow: 3, hr: 12, count: 2 }, { dow: 4, hr: 20, count: 4 }, { dow: 5, hr: 22, count: 5 },
    ],
    missed: w === '30' ? { declined: 1, unansweredOverSla: 2, selfReportedNoResponse: 0, waitlisted: 1 } : { declined: 6, unansweredOverSla: 9, selfReportedNoResponse: 2, waitlisted: 3 },
    value: months.map((m, i) => ({ key: m.key, label: m.label, php: VALUE[i] ?? 0 })),
    owed: { receivedPhp: 340000, toComePhp: 215000, overdue: 1, unresolved: 1, bookings: 7 },
    lead: { bookedWithDateCount: 23, avgLeadDays: 214, medianLeadDays: 196 },
    types: { kinds: [{ key: 'wedding', label: 'Wedding', count: 18 }, { key: 'debut', label: 'Debut', count: 6 }, { key: 'christening', label: 'Christening', count: 3 }, { key: 'corporate', label: 'Corporate', count: 2 }], total: 29, atLeast: false },
    revmonth: months.map((m, i) => ({ key: m.key, label: m.label, count: REVS[i] ?? 0 })),
    substars: { n: 20, avg: { communication: 4.8, quality: 4.9, value: 4.4, on_time: 4.6 } },
    replied: { replied: 14, total: 20 },
    reviewTotals: { hosts: 20, guests: 3 },
  };
}

/** The carousel's props for a lab shop — shared with the Shop tab lab, so both labs draw the same fixtures. */
export function labCarouselProps({ shop, fail, locked = false }: { shop?: string; fail: boolean; locked?: boolean }): Parameters<typeof AnalyticsCarousel>[0] {
  const which: LabShop = shop === 'sample' || shop === 'new' || shop === 'drawing' ? shop : 'setnaprod';
  const lab = fail ? refused() : which === 'sample' ? sample() : which === 'drawing' ? drawing() : which === 'new' ? fresh() : setnaprod();
  // 🔒 `&locked=1` — an UNVERIFIED shop: the section's counts-only branch — three count cards and the ONE shared lock.
  if (locked) return { locked: { progress: papersProgress({ done: 2, of: REQUIRED_DOC_COUNT }), totals: { '30': lab.now, '12': lab.year } } };
  const graphs: Record<GrowthWindow, NewGraphs> = fail
    ? { '30': REFUSED_GRAPHS, '12': REFUSED_GRAPHS }
    : which === 'sample' || which === 'drawing'
      ? { '30': SAMPLE_GRAPHS_30, '12': SAMPLE_GRAPHS }
      : { '30': EMPTY_GRAPHS, '12': EMPTY_GRAPHS };
  const store: Record<GrowthWindow, StoreGraphs> = fail
    ? { '30': STORE_REFUSED, '12': STORE_REFUSED }
    : which === 'sample' || which === 'drawing'
      ? { '30': storeSample('30'), '12': storeSample('12') }
      : { '30': STORE_EMPTY_ONE('30'), '12': STORE_EMPTY_ONE('12') };
  return { view: buildGrowthView(lab.inputs), graphs, store };
}

export function AnalyticsLab({ shop, fail, locked = false }: { shop?: string; fail: boolean; locked?: boolean }) {
  const which: LabShop = shop === 'sample' || shop === 'new' || shop === 'drawing' ? shop : 'setnaprod';
  return (
    /* The supplier's blue look (`data-supplier-look`, supplier-look.css) — Analytics only ever lives in the supplier
       dashboard, so the lab wears its colours, light and dark. */
    <section className="mx-auto w-full max-w-5xl pb-32 pt-4" data-supplier-look="" data-lab-shop-analytics={locked ? 'locked' : fail ? 'refused' : which}>
      {/* LAB ONLY — the prototype's own ribbon on its sample shop, so a screenshot is never mistaken for a real one. */}
      {(which === 'sample' || which === 'drawing') && !fail && !locked ? (
        <p className="px-4 py-1 text-[12px] font-bold uppercase tracking-[0.04em]" style={{ color: 'rgb(var(--color-warn))', background: 'color-mix(in srgb, rgb(var(--color-warn)) 14%, transparent)' }} data-lab-sample-ribbon="">
          Sample numbers · not a real shop
        </p>
      ) : null}
      <AnalyticsCarousel {...labCarouselProps({ shop, fail, locked })} />
    </section>
  );
}
