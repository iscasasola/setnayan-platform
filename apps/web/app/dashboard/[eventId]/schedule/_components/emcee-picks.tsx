import { CalendarPlus, Check, Clock, Mic } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { findBookedHost } from '@/lib/booked-host';
import {
  offeredCatalogue,
  totalMinutes,
  type ActivityPick,
  type VendorActivity,
} from '@/lib/vendor-activities';
import { applyActivityPicks, toggleActivityPick } from '../activity-picks-actions';
import { formatCount } from '@/lib/format-number';
import { StayForm } from '@/app/_components/stay-form';

/**
 * EMCEE PICKS — the couple's menu of their host's segments, on the schedule page.
 *
 * WHY IT LIVES HERE. The whole value is that picking is one step from the
 * timeline it feeds: tick the segments, press the button, the day drafts
 * itself. A separate page would put a navigation between the choice and the
 * result, which is the friction this feature exists to remove.
 *
 * RENDERS NOTHING WITHOUT A BOOKED HOST. A couple with no emcee, or an emcee
 * who has not written his segments down, sees no section at all — not an empty
 * panel and not an advert for a supplier they do not have.
 *
 * ITS OWN DATA BOUNDARY. Both reads run under the CALLER's client. The
 * catalogue is public-to-signed-in by policy; the picks are host-scoped by
 * `event_activity_picks_host_select`. This component is handed a client rather
 * than making one, so the page's own auth context is the only one in play.
 */

// The host/MC tile key lives in `lib/booked-host.ts`, shared with the host's
// questions (DAY-7) so the two sections can never disagree about who the host is.

/** Said once, in both places a refused read used to remove the block silently. */
function EmceePicksUnread() {
  return (
    // 📐 Design template rule 6: a failed read is one amber line with no box — never mistakable for "none".
    <p role="alert" className="py-2 text-sm text-warn-800">
      We couldn&rsquo;t check what your emcee has planned — if they suggested anything, it hasn&rsquo;t gone away. Reload in
      a moment.
    </p>
  );
}

export async function EmceePicks({
  supabase,
  eventId,
}: {
  supabase: SupabaseClient;
  eventId: string;
}) {
  // The one lookup the questions card below uses: a saved emcee is not theirs yet, only a booked one is (walk round 18).
  const lookup = await findBookedHost(supabase, eventId, 'EmceePicks');
  if (lookup.state === 'unread') return <EmceePicksUnread />;
  if (lookup.state === 'none') return null;
  const host = lookup.host;

  const [catRes, pickRes] = await Promise.all([
    supabase
      .from('vendor_activities')
      .select(
        'activity_id, vendor_profile_id, label, blurb, duration_minutes, block_type, is_offered, display_order',
      )
      .eq('vendor_profile_id', host.vendor_profile_id)
      .order('display_order', { ascending: true }),
    supabase
      .from('event_activity_picks')
      .select('event_id, activity_id, scheduled_block_id')
      .eq('event_id', eventId),
  ]);

  if (catRes.error || pickRes.error) {
    logQueryError('EmceePicks.read', catRes.error ?? pickRes.error, { event_id: eventId }, 'graceful_degrade');
    return <EmceePicksUnread />;
  }

  const catalogue = offeredCatalogue((catRes.data ?? []) as VendorActivity[]);
  const picks = (pickRes.data ?? []) as ActivityPick[];
  // Their host has not written anything down yet — say nothing rather than
  // showing an empty menu that looks broken.
  if (catalogue.length === 0) return null;

  const pickedIds = new Set(picks.map((p) => p.activity_id));
  const placedIds = new Set(picks.filter((p) => p.scheduled_block_id).map((p) => p.activity_id));
  const chosen = catalogue.filter((a) => pickedIds.has(a.activity_id));
  const unplacedCount = chosen.filter((a) => !placedIds.has(a.activity_id)).length;

  return (
    <section id="emcee-picks" className="sn-row scroll-mt-4 space-y-3 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
          <Mic aria-hidden className="h-3.5 w-3.5 text-gild" strokeWidth={1.9} />
          From {host.business_name ?? 'your emcee'}
        </h2>
        {chosen.length > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink/70">
            <Clock aria-hidden className="h-3.5 w-3.5" strokeWidth={1.9} />
            {totalMinutes(chosen)} min chosen
          </span>
        ) : null}
      </div>

      <p className="max-w-prose text-sm leading-relaxed text-ink/70">
        These are the segments your emcee actually runs. Tick what you want on the night
        and add them to your timeline — each one already knows how long it takes, so you
        can move them around instead of typing them out.
      </p>

      <ul className="grid gap-2 sm:grid-cols-2">
        {catalogue.map((a) => {
          const isPicked = pickedIds.has(a.activity_id);
          const isPlaced = placedIds.has(a.activity_id);
          return (
            <li key={a.activity_id}>
              <StayForm door="schedule.toggleActivityPick" action={toggleActivityPick} className="h-full">
                <input type="hidden" name="event_id" value={eventId} />
                <input type="hidden" name="activity_id" value={a.activity_id} />
                <input type="hidden" name="picked" value={isPicked ? 'false' : 'true'} />
                <button
                  type="submit"
                  disabled={isPlaced}
                  aria-pressed={isPicked}
                  className={`flex h-full w-full flex-col items-start gap-1 border p-3 text-left transition-colors ${
                    isPicked
                      ? 'border-gild bg-gild/10'
                      : 'border-ink/12 bg-raised hover:border-gild/50'
                  } ${isPlaced ? 'cursor-default opacity-70' : ''}`}
                >
                  <span className="flex w-full items-start justify-between gap-2">
                    <span className="text-sm font-medium text-ink">{a.label}</span>
                    {isPicked ? (
                      <Check aria-hidden className="h-4 w-4 shrink-0 text-gild" strokeWidth={2.2} />
                    ) : null}
                  </span>
                  {a.blurb ? (
                    <span className="text-xs leading-relaxed text-ink/65">{a.blurb}</span>
                  ) : null}
                  <span className="mt-auto pt-1 text-[0.6rem] uppercase tracking-[0.06em] text-ink/70">
                    {a.duration_minutes} min
                    {isPlaced ? ' · on your timeline' : ''}
                  </span>
                </button>
              </StayForm>
            </li>
          );
        })}
      </ul>

      {unplacedCount > 0 ? (
        <StayForm door="schedule.applyActivityPicks" action={applyActivityPicks}>
          <input type="hidden" name="event_id" value={eventId} />
          <button
            type="submit"
            className="ab ab-brand inline-flex min-h-11 items-center justify-center gap-2"
          >
            <CalendarPlus aria-hidden className="h-4 w-4" strokeWidth={1.9} />
            Add {formatCount(unplacedCount)} to my timeline
          </button>
          <span className="mt-2 block text-xs leading-relaxed text-ink/70">
            They go in after everything you already have, back to back — nothing you have
            planned moves. Drag them where they belong afterwards.
          </span>
        </StayForm>
      ) : chosen.length > 0 ? (
        <p className="text-xs leading-relaxed text-ink/70">
          All {chosen.length} added to your timeline. Untick isn&rsquo;t available once a
          segment is on the day — delete the block itself if you change your mind.
        </p>
      ) : null}
    </section>
  );
}
