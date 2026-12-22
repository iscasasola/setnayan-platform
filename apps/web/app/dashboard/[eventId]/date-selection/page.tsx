/**
 * Phase 0 Date Selection — entry route.
 *
 * Per CLAUDE.md 2026-05-22 owner directive — the emotional entry point to
 * wedding planning. Three paths:
 *
 *   1. "I have a date in mind"        → DatePicker component (?path=direct)
 *   2. "Help me pick a meaningful one" → FourQuestionFlow component (?path=guided)
 *   3. "I'm not ready yet"            → markDateUndecided action,
 *                                       redirects back to event home
 *
 * Smart candidate path (no ?path param, event_date IS NULL, date_candidates
 * has entries from onboarding): shows the top 3 candidate dates compared
 * on differentiating signals — shortlist vendor availability, budget,
 * meaningful/auspicious resonance, long-weekend guest-travel, marketplace
 * services coverage, and prep-time status. The client component adds a
 * synthesized "Our pick" recommendation, per-dimension winner pills, and a
 * "pin a must-have vendor" re-rank. Falls back to the 3-path chooser when no
 * candidates exist.
 *
 * Per orphan-prevention rule [[feedback_setnayan_orphan_prevention]]:
 * entry points are (a) auspicious chip on /dashboard/[eventId] event home
 * (added in this PR — links here when date_status='locked'), and (b) the
 * "Pick your date →" prompt on event home (added in this PR — links here
 * when date_status != 'locked'). No new orphan routes.
 */

import { spanTouchesWeekend } from '@/lib/long-weekend';
import { FINDABLE_SHOP_GATE } from '@/lib/findable-shop';
import { viewerIsInternal } from '@/lib/view-as-free.server';
import { blockClosesDay, notAvailableShapeOf, notAvailableWindowFilter } from '@/lib/not-available';
import { notFound, redirect } from 'next/navigation';
import * as Sentry from '@sentry/nextjs';
import { ArrowLeft, Calendar, Heart, Clock } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { demoScopeFor } from '@/lib/demo-scope';
import { getCurrentUser } from '@/lib/auth';
import {
  computeAuspiciousReasonsDetailed,
  isCeremonyType,
  type CeremonyType,
  type MeaningfulDate,
  type MeaningfulDateKind,
} from '@/lib/auspicious-date';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { fetchActiveCeremonyTypes } from '@/lib/religion-readiness';
import { fetchEventVendors, displayServiceLabel } from '@/lib/vendors';
import { fetchChangeLinesByVendor, withAgreedTotalNow } from '@/lib/agreed-total-and-its-changes';
import { getBatchVendorAvailableDays } from '@/lib/vendor-availability';
import { intersectViableCandidates } from '@/lib/candidate-dates';
import { CONFIRMED_VENDOR_STATUSES, formatEventDateWithPrecision, type EventDatePrecision } from '@/lib/events';
import { logQueryError } from '@/lib/supabase/error-detect';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import {
  VENDOR_BLOCK_SELECT,
  VENDOR_POOL_SELECT,
} from '@/lib/date-selection-vendor-pool';
import { DatePicker } from './_components/date-picker';
import { FourQuestionFlow } from './_components/four-question-flow';
import { CandidateDatePicker, type CandidateInsight } from './_components/candidate-date-picker';
import { ChineseSpecialistNudge } from './_components/chinese-specialist-nudge';
import { markDateUndecided } from './actions';
import Link from 'next/link';
import { PageMasthead } from '@/app/_components/page-masthead';
import { formatRecordedAt } from '@/lib/recorded-at';
import { manilaDayKey } from '@/lib/manila-clock';

export const metadata = { title: 'Pick your date' };

// `isCeremonyType` is imported from lib/auspicious-date.ts. This READ path used
// to carry its OWN 8-member copy while the write path (./actions.ts) accepted
// all 16 — so a locked `hindu`/`aglipayan`/`lds`/`sda`/`jw`/`sikh`/`buddhist`
// event read back as `null` here, blanking the radio group and routing the host
// into the Catholic seed-date branch. One guard, one list, no subsets.

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams?: Promise<{ path?: string }>;
};

// ─── Season + month framing (pure, no DB) ─────────────────────────────────────

const SEASON_NOTES: Record<number, string> = {
  12: 'Cool dry season · perfect for outdoor receptions',
  1: 'Cool dry season · perfect for outdoor receptions',
  2: 'Cool dry season · Valentine energy in the air',
  3: 'Hot dry season · sunset ceremonies look stunning',
  4: 'Hot dry season · beach and garden venues shine',
  5: 'Transition season · indoor venues recommended',
  6: 'Wet season · lush greenery · covered venues advised',
  7: 'Wet season · lush backdrops · covered venues advised',
  8: 'Wet season · dramatic skies · covered venues advised',
  9: 'Wet season · temperatures cooling down',
  10: 'Transition season · weather clearing',
  11: 'Cool season starting · peak season approaching',
};

const PEAK_MONTHS = new Set([12, 2, 11, 1]);
const SHOULDER_MONTHS = new Set([10, 3]);

function monthNote(m: number): string {
  if (PEAK_MONTHS.has(m)) return 'Peak season · book suppliers early';
  if (SHOULDER_MONTHS.has(m)) return 'Shoulder season · good availability and weather';
  return 'Off-peak month · more supplier availability';
}

// ─── PH holiday / long-weekend detection ──────────────────────────────────────
// Fixed-date PH regular + special holidays. Movable holidays (Easter, Eid,
// National Heroes Day) are intentionally excluded — they can't be computed from
// month/day alone, and an honest "near a holiday" claim is better than a wrong
// one. Keyed "MM-DD".

const PH_HOLIDAYS: Record<string, string> = {
  '01-01': "New Year's Day",
  '04-09': 'Araw ng Kagitingan',
  '05-01': 'Labor Day',
  '06-12': 'Independence Day',
  '08-21': 'Ninoy Aquino Day',
  '11-01': "All Saints' Day",
  '11-02': "All Souls' Day",
  '11-30': 'Bonifacio Day',
  '12-08': 'Immaculate Conception',
  '12-25': 'Christmas Day',
  '12-30': 'Rizal Day',
  '12-31': "New Year's Eve",
};

function mmdd(d: Date): string {
  return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Guest-travel signal. Returns a note when the candidate date IS a holiday, or
 * sits adjacent to one such that a long weekend forms (Sat/Sun next to a
 * Fri/Mon holiday, or a holiday within 1 day either side). Null when nothing
 * notable — the card then omits the row.
 */
function holidayNote(dateKey: string): string | null {
  const [y = 2027, m = 1, d = 1] = dateKey.split('-').map(Number);
  const base = new Date(y, m - 1, d);

  // Exact-day holiday.
  const exact = PH_HOLIDAYS[mmdd(base)];
  if (exact) {
    return `Falls on ${exact} — guests are already off work and gathered`;
  }

  // Adjacent (±1, ±2) holiday that forms a long weekend.
  for (let delta = -2; delta <= 2; delta++) {
    if (delta === 0) continue;
    const probe = new Date(y, m - 1, d + delta);
    const name = PH_HOLIDAYS[mmdd(probe)];
    if (!name) continue;
    // Only call it a long weekend when the gap touches an actual weekend:
    // candidate is Sat/Sun, OR the holiday is Sat/Sun, OR they bridge one.
    // A2-H13: the span from the date to the holiday (both included) must hold a Saturday or Sunday.
    if (spanTouchesWeekend(base, probe)) {
      return `${name} is ${Math.abs(delta)} day${Math.abs(delta) === 1 ? '' : 's'} away — a long weekend gives guests time to travel`;
    }
  }
  return null;
}

function labelFor(dateKey: string) {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    label: formatRecordedAt(dateKey) ?? dateKey,
    dow: dt.toLocaleDateString('en-US', { weekday: 'long' }),
    fullLabel: dt.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
  };
}

function prepStatus(dateKey: string): CandidateInsight['prep'] {
  // 🕗 Counted from Manila's today, not the server's UTC day (couple walk, 22 Dec 2026).
  const [ny = 1970, nm = 1, nd = 1] = manilaDayKey().split('-').map(Number);
  const [dy = 2027, dm = 1, dd = 1] = dateKey.split('-').map(Number);
  const rawMonths = (dy - ny) * 12 + (dm - nm) + (dd >= nd ? 0 : -1);
  const months = Math.max(0, rawMonths);

  let status: CandidateInsight['prep']['status'];
  let label: string;
  if (months >= 18) {
    status = 'very_generous';
    label = `Plenty of time · ${months} months to plan`;
  } else if (months >= 12) {
    status = 'generous';
    label = `Great timeline · ${months} months to plan`;
  } else if (months >= 6) {
    status = 'comfortable';
    label = `Good timeline · ${months} months to plan`;
  } else if (months >= 3) {
    status = 'tight';
    label = 'Tight timeline · book key suppliers now';
  } else {
    status = 'very_tight';
    label =
      months > 0
        ? `Short notice · ${months} month${months === 1 ? '' : 's'} — act fast`
        : 'This month · act immediately';
  }
  return { monthsFromNow: months, status, label };
}

// ─── Auspicious / meaningful reasons via the shared engine ─────────────────────

function reasonsFor(
  dateKey: string,
  ceremonyType: CeremonyType | null,
  meaningfulDates: MeaningfulDate[],
  chineseTradition: boolean,
): { meaningful: string[]; why: string[] } {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  const groups = computeAuspiciousReasonsDetailed(
    new Date(y, m - 1, d),
    ceremonyType,
    meaningfulDates,
    chineseTradition,
  );

  const meaningful: string[] = [];
  const why: string[] = [];
  // Surface order preference for "why this date" — cultural first (most
  // relatable), then numerology, then astrology, then ceremony notes.
  const whyOrder = ['cultural', 'numerology', 'astrology', 'ceremony', 'special_pattern'];
  for (const g of groups) {
    if (g.category === 'personal') {
      meaningful.push(...g.reasons);
    }
  }
  for (const cat of whyOrder) {
    const g = groups.find((x) => x.category === cat);
    if (g) why.push(...g.reasons);
  }
  return { meaningful: meaningful.slice(0, 3), why: why.slice(0, 2) };
}

// ─── Budget range from shortlist ─────────────────────────────────────────────

type ShortVendor = { category: string | null; total_cost_php: number | null };

function shortlistBudgetRange(vendors: ShortVendor[]): { lo: number; hi: number } {
  const byCategory = new Map<string, number[]>();
  for (const v of vendors) {
    const cost = Number(v.total_cost_php ?? 0);
    if (cost <= 0) continue;
    const cat = v.category ?? 'other';
    const arr = byCategory.get(cat);
    if (arr) arr.push(cost);
    else byCategory.set(cat, [cost]);
  }
  let lo = 0;
  let hi = 0;
  for (const costs of byCategory.values()) {
    lo += Math.min(...costs) * 100; // PHP → centavos
    hi += Math.max(...costs) * 100;
  }
  return { lo, hi };
}

// ─── Marketplace coverage per candidate date ──────────────────────────────────

// ⚠ `vendor_profile_id`, NOT `id`. `public.vendor_profiles` has no `id` column —
// its primary key is `vendor_profile_id`, and that is also what `blockRows`
// carries, so these two are compared directly in marketplaceCoverage below.
// The old `id` field made the fetch a hard PostgREST 42703 (see the query) AND
// would have compared the wrong identifier had the column existed.
type VpRow = { vendor_profile_id: string; services: string[] | null };
type BlockRow = {
  vendor_profile_id: string;
  blocked_at: string;
  blocked_until: string;
  repeat_rule?: string | null;
  repeat_until?: string | null;
  day_part?: string | null;
};

function marketplaceCoverage(
  vpRows: VpRow[],
  blockRows: BlockRow[],
  dateKey: string,
): { available: number; total: number } {
  const blockedOnDate = new Set(
    blockRows
      // The ONE rule (`lib/not-available.ts`): Manila days, repeats from their first day, all-day blocks only.
      .filter((b) => blockClosesDay(notAvailableShapeOf(b), dateKey))
      .map((b) => b.vendor_profile_id),
  );
  const allCategories = new Set<string>();
  const availableCategories = new Set<string>();
  for (const vp of vpRows) {
    for (const svc of vp.services ?? []) {
      allCategories.add(svc);
      if (!blockedOnDate.has(vp.vendor_profile_id)) availableCategories.add(svc);
    }
  }
  return { available: availableCategories.size, total: allCategories.size };
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default async function DateSelectionPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  const search = searchParams ? await searchParams : {};
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/dashboard/${eventId}/date-selection`);

  const supabase = await createClient();

  // Defense-in-depth: the parent EventLayout already gates couple membership,
  // but this route can be deep-linked so confirm again.
  const { data: membership } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership || membership.member_type !== 'couple') {
    notFound();
  }

  // Pull event + meaningful dates in one round trip.
  const [eventRes, meaningfulRes] = await Promise.all([
    supabase
      // SEC-2b: public.events_host, not public.events — this select names a column
      // (budget / birth data / Drive folder) that is SELECT-denied to `authenticated`
      // on the base table by 20271008731642. The view is the couple/moderator-scoped
      // read path; same columns, same row shape, guests get zero rows.
      .from('events_host')
      .select(
        'event_id, display_name, event_date, ceremony_type, secondary_ceremony_type, date_status, event_date_precision, date_candidates, estimated_budget_centavos',
      )
      .eq('event_id', eventId)
      .maybeSingle(),
    supabase
      .from('event_meaningful_dates')
      .select('meaningful_date, kind, note')
      .eq('event_id', eventId)
      .order('meaningful_date', { ascending: true }),
  ]);

  const event = eventRes.data;
  if (!event) notFound();

  const ceremonyType = isCeremonyType(event.ceremony_type)
    ? (event.ceremony_type as CeremonyType)
    : null;

  // Chinese (Tsinoy) tradition applies as the primary rite OR as the
  // secondary/overlay rite. Derived from the shared predicate over BOTH
  // ceremony columns so the advisory layer fires for the common church-primary
  // + Chinese-secondary case, not just primary chinese.
  const secondaryCeremonyType =
    (event as { secondary_ceremony_type?: string | null }).secondary_ceremony_type ?? null;
  const chineseTradition = isChineseWedding({
    ceremony_type: event.ceremony_type as string | null | undefined,
    secondary_ceremony_type: secondaryCeremonyType,
  });

  const meaningfulDates: MeaningfulDate[] = (meaningfulRes.data ?? []).map((r) => ({
    date: r.meaningful_date as string,
    kind: r.kind as MeaningfulDateKind,
    note: (r.note as string | null) ?? null,
  }));

  const backToHomeHref = `/dashboard/${eventId}`;

  /* 🔒 A2-P9: A SET DATE IS NOT PICKED AGAIN. Once any supplier is confirmed the date is set and only support changes it
     — the rule Event settings states and the date's writer holds (`lockEventDate` / `updateEventDate`). So every path
     here (the chooser, ?path=direct, ?path=guided) shows the date and why, never "Let's start with your date". A refused
     supplier read is said, never taken for "no supplier booked". */
  if (event.event_date) {
    const { count: bookedCount, error: bookedErr } = await supabase
      .from('event_vendors')
      .select('vendor_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .in('status', CONFIRMED_VENDOR_STATUSES as unknown as string[]);
    if (bookedErr) {
      logQueryError('DateSelectionPage (booked suppliers)', bookedErr, { event_id: eventId }, 'graceful_degrade');
      return (
        <section className="mx-auto max-w-2xl space-y-6">
          <PageMasthead title="Your date" />
          <ReadRefusedNotice what="whether your date is set" />
        </section>
      );
    }
    if ((bookedCount ?? 0) > 0) {
      const precision = (event.event_date_precision as EventDatePrecision | null) ?? 'day';
      return (
        <section className="mx-auto max-w-2xl space-y-6" data-date-set="">
          <Link href={backToHomeHref} className="inline-flex items-center gap-1.5 text-sn-base text-ink/70 hover:text-ink">
            <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Back to {(event as { display_name: string }).display_name}
          </Link>
          <PageMasthead title="Your date is set" />
          <p className="text-sn-2xl font-semibold text-ink">{formatEventDateWithPrecision(event.event_date, precision)}</p>
          <p className="text-sn-base text-ink/70">
            It&rsquo;s set because a supplier is booked on it.{' '}
            <Link href="/help" className="font-medium text-terracotta underline-offset-2 hover:underline">
              Contact support
            </Link>{' '}
            to change it.
          </p>
        </section>
      );
    }
  }

  const path = typeof search.path === 'string' ? search.path : null;
  const backToChooserHref = `/dashboard/${eventId}/date-selection`;

  // Path: direct calendar pick
  if (path === 'direct') {
    return (
      <section className="mx-auto max-w-2xl space-y-6">
        {chineseTradition ? <ChineseSpecialistNudge /> : null}
        <DatePicker
          dateExempt={await viewerIsInternal().catch(() => false)}
          eventId={eventId}
          ceremonyType={ceremonyType}
          secondaryCeremonyType={secondaryCeremonyType}
          meaningfulDates={meaningfulDates}
          initialDate={event.event_date ?? null}
          backLabel="Pick another path"
          backHref={backToChooserHref}
        />
      </section>
    );
  }

  // Path: 4-question guided flow
  if (path === 'guided') {
    // The launch gate: only live rites are offered (null = read failed → all).
    const activeCeremonies = await fetchActiveCeremonyTypes(supabase);
    return (
      <section className="mx-auto max-w-2xl space-y-6">
        {chineseTradition ? <ChineseSpecialistNudge /> : null}
        <FourQuestionFlow
          eventId={eventId}
          initialCeremonyType={ceremonyType}
          secondaryCeremonyType={secondaryCeremonyType}
          initialMeaningfulDates={meaningfulDates}
          backHref={backToChooserHref}
          activeCeremonies={activeCeremonies}
        />
      </section>
    );
  }

  // Smart candidate path: no explicit path, no event_date yet, candidates exist from onboarding.
  const rawCandidates = Array.isArray((event as { date_candidates?: unknown }).date_candidates)
    ? ((event as { date_candidates: unknown[] }).date_candidates as string[]).filter(
        (s): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s),
      )
    : [];

  const hasCandidates = rawCandidates.length > 0;
  const hasDate = Boolean(event.event_date);

  if (!path && hasCandidates && !hasDate) {
    const admin = createAdminClient();
    // 🧪 The pool is the event's own side of the demo line (owner 2026-11-06, `lib/demo-scope.ts`): a real event's
    // date picker counts real shops only, a demo event's (`events.is_sample`) demo shops only.
    const demoScope = await demoScopeFor(admin, eventId);

    const [vendors, vpRes, changeLines] = await Promise.all([
      fetchEventVendors(supabase, eventId),
      // ⚠ THIS QUERY ALWAYS ERRORED UNTIL 2026-07-26, and did so silently.
      // It named TWO columns that do not exist on `public.vendor_profiles`:
      //   · `id`                  — the primary key is `vendor_profile_id`
      //   · `is_setnayan_service` — a COMPUTED column of the
      //     `public.vendor_market_stats` VIEW (an array-membership test over
      //     `vendor_profiles.services`, migration 20260607020000)
      // PostgREST fails the WHOLE query on an unknown column (42703), so
      // `vpRes.data` was null, `vpRows` was always `[]`, and the marketplace
      // coverage figure this feeds was permanently blank. `?? []` then made the
      // failure indistinguishable from "no vendors match" — a read error and an
      // empty result must never look the same.
      //
      // The `is_setnayan_service` predicate is DROPPED rather than re-pointed at
      // the view: Setnayan's own services are no longer marketplace vendors at
      // all (owner 2026-07-26 — they live on their studio page or in the suite),
      // Explore removed its first-party float the same day, and #3769 deleted the
      // concept from the vendor workspace. Prod has 0 profiles where it is true,
      // so it filtered nothing even when it was intended to.
      //
      // The column names now live in `@/lib/date-selection-vendor-pool` and are
      // checked against `supabase/migrations` by its `.columns.test.ts` — the
      // repo's select-list scanner cannot see the `.or()` predicate below, which
      // is where half of this bug lived.
      admin
        .from('vendor_profiles')
        .select(VENDOR_POOL_SELECT)
        // 🔎 The ONE findable rule (lib/findable-shop.ts, DECISION_LOG 2026-11-07).
        .match(FINDABLE_SHOP_GATE)
        .eq('is_demo', demoScope.is_demo)
        .not('services', 'is', null),
      // Changes agreed after a lock — one read for the page, so the budget range
      // below prices a booked supplier at its agreed total NOW (owner
      // 2026-09-11, "Show the total now").
      fetchChangeLinesByVendor(supabase, eventId),
    ]);
    if (changeLines.error) {
      // Non-fatal: the range falls back to the price the lock wrote.
      Sentry.captureException(
        new Error(`date-selection change lines read failed: ${changeLines.error}`),
        { tags: { feature: 'date-selection', query: 'event_vendor_line_items' }, extra: { eventId } },
      );
    }

    // ⚠ A READ ERROR AND AN EMPTY RESULT MUST NOT LOOK THE SAME. The bare
    // `?? []` here is precisely why the 42703 above went unnoticed: the page
    // rendered a confident "0 of 0 categories available" instead of admitting it
    // could not tell. Same fail-open shape SEC-2b's T9 auditor rejects on the
    // export route. The coverage figure still degrades to blank rather than
    // breaking the page — a date picker that renders is worth more than one that
    // 500s — but the failure is now observable instead of silent.
    if (vpRes.error) {
      Sentry.captureException(new Error(`date-selection supplier pool read failed: ${vpRes.error.message}`), {
        tags: { feature: 'date-selection', query: 'vendor_profiles_pool' },
        extra: { eventId, code: vpRes.error.code },
      });
    }
    const vpRows: VpRow[] = (vpRes.data ?? []) as VpRow[];

    // Availability of shortlisted marketplace vendors across the FULL candidate
    // span (so narrowing can consider every candidate, not just the first 3).
    const marketplacePicks = vendors.filter((v) => v.marketplace_vendor_id);
    const profileIds = [...new Set(marketplacePicks.map((v) => v.marketplace_vendor_id as string))];
    const fullSorted = [...rawCandidates].sort();
    let availByProfile = new Map<string, Set<string>>();
    if (profileIds.length > 0) {
      const [ys = 2027, ms = 1, ds = 1] = (fullSorted[0] ?? '2027-01-01').split('-').map(Number);
      const [ye = 2027, me = 1, de = 1] = (
        fullSorted[fullSorted.length - 1] ??
        fullSorted[0] ??
        '2027-01-01'
      )
        .split('-')
        .map(Number);
      availByProfile = await getBatchVendorAvailableDays(
        admin,
        profileIds,
        new Date(ys, ms - 1, ds),
        new Date(ye, me - 1, de),
      );
    }

    // Date-shrinking: dates the couple's ALREADY-LOCKED vendors are free on.
    // The candidate set narrows to the intersection; if locks conflict on every
    // candidate we keep the full set (and the UI flags the conflict).
    const lockedProfileIds = [
      ...new Set(
        vendors
          .filter(
            (v) =>
              v.marketplace_vendor_id &&
              (CONFIRMED_VENDOR_STATUSES as readonly string[]).includes(v.status),
          )
          .map((v) => v.marketplace_vendor_id as string),
      ),
    ];
    const viableCandidates = intersectViableCandidates(
      rawCandidates,
      availByProfile,
      lockedProfileIds,
    );
    const narrowedByLocks =
      lockedProfileIds.length > 0 && viableCandidates.length < rawCandidates.length;
    const effectiveCandidates = viableCandidates.length > 0 ? viableCandidates : rawCandidates;
    const lockConflict = lockedProfileIds.length > 0 && viableCandidates.length === 0;

    const topCandidates = effectiveCandidates.slice(0, 3);
    const sorted = [...topCandidates].sort();

    // The OTHER half of the coverage figure, and it had the identical fail-open
    // `?? []`. A silent failure here is worse than the pool's: an empty block
    // list does not blank the number, it inflates it — every vendor reads as
    // free on every candidate date, so the page confidently recommends a date
    // nobody is available for. Report it for the same reason, and degrade the
    // same way rather than 500ing the picker.
    const blockRes = await admin
      .from('vendor_calendar_blocks')
      .select(VENDOR_BLOCK_SELECT)
      .lte('blocked_at', `${sorted[sorted.length - 1] ?? sorted[0]}T23:30:00+08:00`)
      // A repeat began before the first candidate yet covers it — keep it.
      .or(notAvailableWindowFilter(`${sorted[0]}T00:00:00+08:00`));
    if (blockRes.error) {
      Sentry.captureException(
        new Error(`date-selection supplier blocks read failed: ${blockRes.error.message}`),
        {
          tags: { feature: 'date-selection', query: 'vendor_calendar_blocks' },
          extra: { eventId, code: blockRes.error.code },
        },
      );
    }
    const blockRows: BlockRow[] = (blockRes.data ?? []) as BlockRow[];

    // Budget range from shortlist (date-independent shared context).
    const { lo: shortlistLo, hi: shortlistHi } = shortlistBudgetRange(
      withAgreedTotalNow(vendors, changeLines.byVendor).map((v) => ({
        category: v.category,
        total_cost_php: v.total_cost_php,
      })),
    );
    const eventBudgetCentavos =
      typeof (event as { estimated_budget_centavos?: unknown }).estimated_budget_centavos ===
      'number'
        ? ((event as { estimated_budget_centavos: number }).estimated_budget_centavos as number)
        : null;

    const insights: CandidateInsight[] = topCandidates.map((dateKey) => {
      // Per-vendor states (drives both the count + the client-side pin re-rank).
      const vendorStates: CandidateInsight['vendors'] = vendors.map((v) => {
        let state: 'open' | 'booked' | 'unknown';
        if (!v.marketplace_vendor_id) {
          state = 'unknown';
        } else {
          const avail = availByProfile.get(v.marketplace_vendor_id);
          state = avail ? (avail.has(dateKey) ? 'open' : 'booked') : 'open';
        }
        return {
          key: v.vendor_id,
          name: v.vendor_name,
          category: v.category,
          categoryLabel: v.category ? displayServiceLabel(v.category) : 'Supplier',
          state,
        };
      });
      const available = vendorStates.filter((v) => v.state === 'open').length;
      const confirmNeeded = vendorStates.filter((v) => v.state === 'unknown').length;
      const booked = vendorStates.filter((v) => v.state === 'booked').length;

      const mkt = marketplaceCoverage(vpRows, blockRows, dateKey);
      const { meaningful, why } = reasonsFor(dateKey, ceremonyType, meaningfulDates, chineseTradition);
      const [, m = 1] = dateKey.split('-').map(Number);
      const { label, dow, fullLabel } = labelFor(dateKey);

      return {
        dateKey,
        label,
        dow,
        fullLabel,
        shortlist: { total: vendors.length, available, confirmNeeded, booked },
        vendors: vendorStates,
        budget: {
          eventBudgetCentavos,
          shortlistLoCentavos: shortlistLo,
          shortlistHiCentavos: shortlistHi,
        },
        meaningful,
        why,
        seasonNote: SEASON_NOTES[m] ?? 'A lovely time of year',
        monthNote: monthNote(m),
        holiday: holidayNote(dateKey),
        marketplace: {
          availableCategories: mkt.available,
          totalCategories: mkt.total,
          // Either read failing makes this figure a guess, not a fact. Say so
          // rather than rendering "Marketplace available" over a 42703.
          readFailed: Boolean(vpRes.error || blockRes.error),
        },
        prep: prepStatus(dateKey),
      };
    });

    return (
      <section className="mx-auto max-w-5xl space-y-6">
        <a
          href={backToHomeHref}
          className="inline-flex items-center gap-1.5 text-sm text-ink/70 hover:text-ink"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          Back to {(event as { display_name: string }).display_name}
        </a>
        {chineseTradition ? <ChineseSpecialistNudge /> : null}
        <CandidateDatePicker
          eventId={eventId}
          candidates={insights}
          displayName={(event as { display_name: string }).display_name}
          narrowedByLocks={narrowedByLocks}
          lockConflict={lockConflict}
        />
      </section>
    );
  }

  // Default: 3-path chooser (no candidates, or explicit path that isn't direct/guided).
  return (
    <section className="mx-auto max-w-2xl space-y-8">
      <a
        href={backToHomeHref}
        className="inline-flex items-center gap-1.5 text-sm text-ink/70 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        Back to {(event as { display_name: string }).display_name}
      </a>

      <PageMasthead
        titleNode={
          <>
            Congratulations. Let&apos;s start with your date.
          </>
        }
      />

      {chineseTradition ? <ChineseSpecialistNudge /> : null}

      <div className="grid gap-3">
        <PathCard
          href={`${backToChooserHref}?path=direct`}
          icon={Calendar}
          title="I have a date in mind"
          description="Pick from the calendar and see what makes your date beautiful."
          accent="terracotta"
        />
        <PathCard
          href={`${backToChooserHref}?path=guided`}
          icon={Heart}
          title="Help me pick a meaningful one"
          description="Four soft questions about what matters to you, then five date suggestions that resonate."
          accent="terracotta"
        />
        <NotReadyForm eventId={eventId} />
      </div>

      <p className="text-center text-xs text-ink/70 sm:text-left">
        You can come back to this any time from your event home.
      </p>
    </section>
  );
}

function PathCard({
  href,
  icon: Icon,
  title,
  description,
  accent,
}: {
  href: string;
  icon: typeof Calendar;
  title: string;
  description: string;
  accent: 'terracotta' | 'muted';
}) {
  const accentClasses =
    accent === 'terracotta'
      ? 'hover:border-terracotta/45 hover:bg-terracotta/[0.04]'
      : 'hover:border-ink/25 hover:bg-ink/[0.02]';
  const iconClasses = accent === 'terracotta' ? 'text-terracotta' : 'text-ink/70';
  return (
    <a
      href={href}
      className={`sn-row flex items-start gap-4 p-5 transition-colors sm:p-6 ${accentClasses}`}
    >
      <span
        className={`mt-0.5 inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-cream ring-1 ring-ink/10 ${iconClasses}`}
      >
        <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
      </span>
      <span className="space-y-1">
        <span className="block text-xl text-ink font-semibold">{title}</span>
        <span className="block text-sm text-ink/65">{description}</span>
      </span>
    </a>
  );
}

function NotReadyForm({ eventId }: { eventId: string }) {
  return (
    <form action={markDateUndecided}>
      <input type="hidden" name="event_id" value={eventId} />
      <button
        type="submit"
        className="sn-row flex w-full items-start gap-4 p-5 text-left transition-colors hover:border-ink/25 hover:bg-ink/[0.02] sm:p-6"
      >
        <span className="mt-0.5 inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-cream text-ink/70 ring-1 ring-ink/10">
          <Clock aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <span className="space-y-1">
          <span className="block text-xl text-ink font-semibold">
            I&apos;m not ready yet
          </span>
          <span className="block text-sm text-ink/65">
            That&apos;s okay. Start exploring the rest of your event and come back when you are.
          </span>
        </span>
      </button>
    </form>
  );
}
