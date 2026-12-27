import Link from 'next/link';
import { readWhole } from '@/lib/read-whole';

import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { fetchEventViewer, isDelegateWithoutArea } from '@/lib/event-viewer.server';
import { NotSharedWithYou } from '../../_components/not-shared-with-you';
import { logQueryError } from '@/lib/supabase/error-detect';
import { KWENTO_MOMENTS, type KwentoMomentKey } from '@/lib/kwento-moments';
import { GuestPicker, AssignmentRow } from './_components/assignment-controls';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ErrorState } from '@/app/_components/states/error-state';
import { countsTowardEvent } from '@/lib/guests';

export const metadata = { title: 'Story Assignments' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ eventId: string }> };

export default async function KwentoAssignmentsPage({ params }: Props) {
  const { eventId } = await params;
  // ⚠ THIS PAGE HAD NO AUTHORIZATION OF ITS OWN — no user, no membership, no
  // gate — and its guest read is on the service role, which bypasses RLS. The
  // picker it fills IS the guest list, by name. The dashboard layout admits
  // every accepted delegate, so the 2026-08-25 rule was reaching every other
  // door and not this one.
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const viewer = await fetchEventViewer(await createClient(), eventId, user.id);
  if (isDelegateWithoutArea(viewer, 'guest_list')) {
    return <NotSharedWithYou title="Story Assignments" thing="guest list" />;
  }
  const admin = createAdminClient();

  const [{ data: assignments, error: assignmentsError }, { data: guests, error: guestsError }] = await Promise.all([
    admin
      .from('kwento_assignments')
      .select('assignment_id, moment_key, assigned_guest_id, nudge_count')
      .eq('event_id', eventId),
    readWhole(() => admin
      .from('guests')
      .select('guest_id, first_name, display_name, entry_source, passed_away, represented_by_guest_id', { count: 'exact' })
      .eq('event_id', eventId)
      .is('deleted_at', null)
      // B-01: public.rsvp_status has no 'confirmed'; a guest who said yes is 'attending' (guard: lib/a-guest-read-filters-on-a-real-rsvp-value.test.ts).
      .eq('rsvp_status', 'attending')
      .order('first_name', { ascending: true })
      .order('guest_id')),
  ]);
  if (assignmentsError) {
    logQueryError('AlaalaAssignmentsPage.assignments', assignmentsError, { event_id: eventId }, 'graceful_degrade');
  }
  if (guestsError) {
    logQueryError('AlaalaAssignmentsPage.guests', guestsError, { event_id: eventId }, 'graceful_degrade');
  }

  // Build a lookup: moment_key → assignment rows
  type AssignmentRow = {
    assignment_id: string;
    moment_key: string;
    assigned_guest_id: string;
    nudge_count: number;
  };

  const byMoment = new Map<string, AssignmentRow[]>();
  for (const a of (assignments ?? []) as AssignmentRow[]) {
    const existing = byMoment.get(a.moment_key) ?? [];
    existing.push(a);
    byMoment.set(a.moment_key, existing);
  }

  // Build guest name lookup
  type GuestRow = {
    guest_id: string;
    first_name: string | null;
    display_name: string | null;
    entry_source: string | null;
    passed_away: boolean | null;
    represented_by_guest_id: string | null;
  };
  // The headcount rule lives in ONE reader (`countsTowardEvent`): a request, a passed-away row or a represented role
  // holder is not a guest to assign.
  const countedGuests = ((guests ?? []) as GuestRow[]).filter(countsTowardEvent);
  const guestMap = new Map<string, string>();
  for (const g of countedGuests) {
    guestMap.set(g.guest_id, g.display_name ?? g.first_name ?? 'Guest');
  }

  // For the picker: guests not already assigned to a given moment
  const allGuests = countedGuests;
  // M-08 · a read that failed never draws as "No guests to assign" or as moments nobody holds.
  const readFailed = Boolean(assignmentsError || guestsError);

  return (
    <section className="space-y-8">
      <PageMasthead
        title="Story Assignments"
        actions={
          <Link
            href={`/dashboard/${eventId}/alaala`}
            className="inline-flex min-h-11 items-center gap-1 text-[12px]"
            style={{ color: 'var(--m-slate-2)' }}
          >
            ← Memories
          </Link>
        }
      />

      {readFailed ? (
        <ErrorState
          title="Couldn't read your story assignments"
          broke="We could not load your guest list or who holds each moment just now."
          survived="Nothing was changed. Every assignment you made is still saved."
          todo="Refresh the page in a moment."
        />
      ) : (
      <ol className="space-y-3">
        {KWENTO_MOMENTS.map((moment, i) => {
          const momentAssignments = byMoment.get(moment.key) ?? [];
          const assignedGuestIds = new Set(momentAssignments.map((a) => a.assigned_guest_id));
          const availableGuests = allGuests
            .filter((g) => !assignedGuestIds.has(g.guest_id))
            .map((g) => ({
              guestId: g.guest_id,
              name: g.display_name ?? g.first_name ?? 'Guest',
            }));

          return (
            <li
              key={moment.key}
              className="border-t border-ink/10 py-5"
              style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper-2)' }}
            >
              <div className="flex items-baseline gap-3">
                {/* terracotta-800 as a CLASS — was --m-orange-3 at 2.03:1. See the
                    twin on the Alaala page. */}
                <span className="text-[12px] font-semibold tabular-nums text-terracotta-800">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span
                  className="sn-eye text-terracotta-800"
                >
                  {moment.eyebrow}
                </span>
              </div>

              <h2
                className="mt-1.5 text-base font-semibold"
                style={{ color: 'var(--m-ink)' }}
              >
                {moment.label}
              </h2>

              {/* Current assignments */}
              {momentAssignments.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {momentAssignments.map((a) => (
                    <AssignmentRow
                      key={a.assignment_id}
                      eventId={eventId}
                      momentKey={moment.key as KwentoMomentKey}
                      assignment={{
                        assignmentId: a.assignment_id,
                        guestId: a.assigned_guest_id,
                        guestName: guestMap.get(a.assigned_guest_id) ?? 'Guest',
                        nudgeCount: a.nudge_count,
                      }}
                    />
                  ))}
                </div>
              ) : null}

              {/* Assign a new guest */}
              <div className="mt-3">
                <GuestPicker
                  eventId={eventId}
                  momentKey={moment.key as KwentoMomentKey}
                  guests={availableGuests}
                />
              </div>
            </li>
          );
        })}
      </ol>
      )}
    </section>
  );
}
