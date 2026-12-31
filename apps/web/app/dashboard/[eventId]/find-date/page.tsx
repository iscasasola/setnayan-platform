/**
 * "Find your date" — Schedule Matrix surface (server entry).
 *
 * Design-locked in Schedule_Matrix_and_Date_Finder_2026-06-02.md (CLAUDE.md
 * 2026-06-02 row). The wedding date is an OUTPUT: given the couple's candidate
 * dates (read from event_date + event_date_precision) and their shortlisted
 * vendors (event_vendors), rank the candidate dates by how well they keep the
 * couple's vendors available, and show the per-date vendor combination.
 *
 * PR 1 scope (additive · NO migration): reads the SHIPPED event_date +
 * event_date_precision (the new date_candidates[]/date_window columns from
 * migration 20260719000000 stay unpopulated until the onboarding Phase-4
 * commit lands — the keystone follow-up). Availability comes from the existing
 * engine: what the seat would be asked on each day, a full or held day too
 * (`lib/picks-on-days.server.ts`). The honest "eyeing" signal is a later PR.
 *
 * Returns bare content; the dashboard [eventId]/layout.tsx provides the tab
 * chrome + outer <main> + the couple-membership guard (same as the sibling
 * Vendors page — this page only re-checks auth).
 */
import { eventRowOnce } from '@/lib/event-row-once';
import { withoutWhoSaidNo } from '@/lib/said-no.server';
import { redirect } from 'next/navigation';

import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchEventVendors } from '@/lib/vendors';
import { askTheirDays } from '@/lib/picks-on-days.server';
import { buildScheduleMatrix, schedulePicksFromVendors } from '@/lib/schedule-matrix';
import type { EventDatePrecision } from '@/lib/events';
import { FindYourDate } from './_components/find-your-date';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ReadRefusedNotice } from '../_components/read-refused-notice';
import { resolveProfileByEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { dateFinderHref } from '@/lib/home-date-finder';

export const metadata = { title: 'Find your date' };

type Props = { params: Promise<{ eventId: string }> };

function coercePrecision(value: unknown): EventDatePrecision | null {
  return value === 'year' || value === 'month' || value === 'day' ? value : null;
}

export default async function FindDatePage({ params }: Props) {
  const { eventId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const supabase = await createClient();

  /*
    📅 THE DATE FINDER LIVES IN DETAILS NOW (owner 2026-09-29, DECISION_LOG "THE
    DATE FINDER LIVES IN STEP 2 …": *"its route redirects to the Details
    item"*). A couple whose event has an Event Hub — the same two facts the
    Maker's own work area asks (`launch/page.tsx` `hasWork`) — lands on
    Home with the same finder up (`?date=find`): Details › Date moved there, and its
    old address opened the Event Hub's editor with no finder in it. Everyone else (a coordinator, an
    event type with no Event Hub) keeps this page, so nobody is sent to a
    Maker they cannot use.
  */
  const [coupleRes, profile] = await Promise.all([
    supabase
      .from('event_members')
      .select('member_type')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .eq('member_type', 'couple')
      .maybeSingle(),
    resolveProfileByEvent(eventId),
  ]);
  if (coupleRes.data && surfaceEnabled(profile, 'website')) {
    redirect(dateFinderHref(eventId));
  }

  const admin = createAdminClient();

  const [vendors, eventRes] = await Promise.all([
    fetchEventVendors(supabase, eventId),
    // From the dashboard's one read of the row, when this render opened it (lib/event-row-once.ts).
    eventRowOnce(supabase, eventId, 'event_date, event_date_precision', () =>
      supabase
      .from('events')
      .select('event_date, event_date_precision')
      // `event_id`, NOT `id` — same defect the sibling Vendors page carried.
      // `events.id` is the hidden bigserial; the route param is the uuid. A
      // uuid sent to the bigint column fails the whole statement with 22P02,
      // so this read returned NOTHING and the matrix was built with a null
      // date. Guarded by lib/security/query-column-scan.ts.
      .eq('event_id', eventId)
      .maybeSingle(),
    ),
  ]);

  // A failed read is not "no date" — `?? null` cannot tell them apart, which is
  // exactly how the bad filter above stayed invisible. Surface it the way the
  // rest of the repo does (console + Sentry, non-fatal): the page still renders.
  if (eventRes.error) {
    logQueryError('find-date/page events date read', eventRes.error, { event_id: eventId });
    // A2-H15: the measurement reaches the render. A couple who HAS a date is never told to "set your dates first".
    return (
      <section className="sn-col space-y-6">
        <PageMasthead title="Find your date" />
        <ReadRefusedNotice what="your event date" />
      </section>
    );
  }

  const ev =
    (eventRes.data as { event_date: string | null; event_date_precision: unknown } | null) ?? null;
  const eventDate = ev?.event_date ?? null;
  // Default to 'day' when a date is present but precision is null (legacy rows
  // predating the precision column / direct-commit paths).
  const precision: EventDatePrecision | null = eventDate
    ? (coercePrecision(ev?.event_date_precision) ?? 'day')
    : null;

  const asked = await withoutWhoSaidNo(supabase, eventId, vendors);
  const picks = schedulePicksFromVendors(asked);

  // A2-H16: only the couple may open the date settings (`date-selection` 404s for anyone else) — carried on the matrix.
  let read;
  try {
    read = await buildScheduleMatrix({ admin, eventDate, precision, picks }, askTheirDays(admin, eventId, asked));
  } catch (e) {
    logQueryError('find-date/page suppliers’ days read', e as Error, { event_id: eventId });
    return (
      <section className="sn-col space-y-6">
        <PageMasthead title="Find your date" />
        <ReadRefusedNotice what="your suppliers’ calendars" />
      </section>
    );
  }
  const matrix = { ...read, canSetDate: Boolean(coupleRes.data) };

  return <FindYourDate eventId={eventId} matrix={matrix} />;
}
