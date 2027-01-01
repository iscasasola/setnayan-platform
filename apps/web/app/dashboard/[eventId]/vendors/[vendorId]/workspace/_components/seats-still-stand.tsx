import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { peopleWithAccessHref } from '@/lib/people-with-access-href';
import { PLANNER_SEAT_ROLE, seatsStillStanding } from '@/lib/planner-seats';

/**
 * 🚪 A coordinator who is booked no more and can still open the event (walk, 1 Jan 2027). Access is never taken away by itself: this
 * says it stands and leads to the one place it is removed. For the hosts only: the page mounts it under `isHost`.
 */
export async function SeatsStillStand({ eventId, booking, ended }: {
  eventId: string;
  booking: { vendor_id: string; vendor_name: string; contact_email: string | null };
  /** The hosts left them, or the booking ended with a yes. */
  ended: boolean;
}) {
  const admin = createAdminClient();
  const [seats, planners] = await Promise.all([
    admin
      .from('event_moderators')
      .select('user_id, display_label, invitation_email')
      .eq('event_id', eventId)
      .eq('role_subtype', PLANNER_SEAT_ROLE)
      .is('removed_at', null),
    admin.from('event_vendors').select('vendor_name, contact_email').eq('event_id', eventId).eq('category', 'planner_coordinator').neq('vendor_id', booking.vendor_id),
  ]);
  const error = seats.error ?? planners.error;
  if (error) logQueryError('SeatsStillStand', error, { eventId }, 'graceful_degrade');
  const door = (
    <Link href={peopleWithAccessHref(eventId)} className="font-semibold text-terracotta-700 underline">
      People with access
    </Link>
  );
  if (error) {
    return ended ? <p className="mt-5 text-sn-base text-ink/80">We couldn’t check who can still open your event. See {door}.</p> : null;
  }
  const still = seatsStillStanding(seats.data ?? [], booking, planners.data ?? [], ended);
  if (!still) return null;
  const ids = still.seats.flatMap((s) => s.user_id ?? []);
  const { data: people, error: peopleError } = await admin.from('users').select('user_id, display_name, email').in('user_id', ids);
  if (peopleError) logQueryError('SeatsStillStand.people', peopleError, { eventId }, 'graceful_degrade');
  const names = still.seats.map((s) => {
    const who = people?.find((u) => u.user_id === s.user_id);
    return who?.display_name?.trim() || s.display_label?.trim() || who?.email || s.invitation_email || 'A coordinator';
  });
  const who = still.whose === 'theirs' ? `${names.join(' and ')} can still open your event.` : `These people can still open your event: ${names.join(', ')}.`;
  return (
    <p className="mt-5 text-sn-base text-ink/80" data-seats-still-stand={still.whose}>
      {who} Remove them in {door}.
    </p>
  );
}
