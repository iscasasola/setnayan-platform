/**
 * Playlist Builder add-on surface.
 *
 * Owner directive 2026-05-24 (via AskUserQuestion): "create your song
 * list" = playlist builder for the booked DJ/band (NOT Pakanta · the
 * custom songwriter SKU). Free utility · couples pick songs by slot ·
 * vendor reads through the music-vendor RLS policy on
 * event_playlist_picks.
 *
 * Server component shell · fetches picks · groups by slot · renders 8
 * slot sections (7 positive + 1 banned). Each section has an inline
 * "Add song" form + per-pick edit/delete handled by the
 * <PlaylistSlotSection> client island.
 *
 * Brand voice per [[feedback_setnayan_no_dev_text_post_launch]]:
 * polite editorial PH-luxe voice across all empty-state, button, and
 * helper copy. No engineering jargon.
 *
 * Booked Music vendor detection: scan event_vendors for any
 * (band_dj/host_emcee/choir/string_quartet) row with non-considering
 * status. If found, show a sync chip at the top: "Synced with {vendor}
 * — they'll see this lineup in their Setnayan workspace." If not found,
 * show a polite nudge: "Book your DJ or band first so your lineup syncs
 * to them automatically." The playlist still works without a booked
 * vendor — the host can build it ahead and the sync activates the
 * moment a Music vendor locks.
 */

import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { toolIsClosed } from '@/lib/part-closed.server';
import { eventRowOnce } from '@/lib/event-row-once';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  fetchPlaylistPicks,
  groupPicksBySlot,
  fetchSlotVibes,
  countPositivePicks,
  PLAYLIST_SLOT_TYPES,
  PLAYLIST_SLOT_LABELS,
  PLAYLIST_SLOT_HINTS,
  type PlaylistSlotType,
} from '@/lib/playlist';
import { readEventSongRequests } from '@/lib/songs';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { buildUnsortedTray } from '@/lib/song-desk';
import { fetchEventSetsForHost, buildVendorSets } from '@/lib/vendor-sets';
import { PlaylistSlotSection } from './_components/playlist-slot-section';
import { UnsortedTray } from './_components/unsorted-tray';
import { HostSetlistPanel } from './_components/host-setlist-panel';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import { formatCount } from '@/lib/format-number';

import { InfoTip } from '@/app/_components/info-tip';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
type Props = {
  params: Promise<{ eventId: string }>;
};

export default async function PlaylistPage({ params }: Props) {
  const { eventId } = await params;
  const supabase = await createClient();

  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (await toolIsClosed(eventId, 'schedule')) return <PartClosed part="schedule" />;

  // Fetch event + booked Music vendor (if any) in parallel with picks.
  // Music vendor detection: scan event_vendors for confirmed bookings
  // matching the four Music canonical categories.
  const [picksRaw, vibes, flatRead, eventRow, musicVendorRow, hostSets, actNameRows] =
    await Promise.all([
    fetchPlaylistPicks(supabase, eventId),
    // The feel per moment (PR 4) — same event scope, so it joins the batch.
    fetchSlotVibes(supabase, eventId),
    // The couple's FLAT onboarding picks (PR 3) — the tray is these minus
    // whatever is already placed in a moment.
    readEventSongRequests(supabase, eventId),
    // ⚠ `display_name`, NOT `event_name` — public.events has no `event_name`
    // column and never has. PostgREST 42703'd the WHOLE query, so
    // `eventRow.data` was always null and the `if (!eventRow.data) redirect(…)`
    // below bounced EVERY visitor straight back to /dashboard: this page was
    // 100% unreachable in production.
    eventRowOnce(supabase, eventId, 'event_id,display_name', () =>
      supabase
      .from('events')
      .select('event_id,display_name')
      .eq('event_id', eventId)
      .maybeSingle()),
    supabase
      .from('event_vendors')
      .select('vendor_id,vendor_name,category,status')
      .eq('event_id', eventId)
      .in('category', ['band_dj', 'host_emcee', 'choir', 'string_quartet'])
      .in('status', [...BOOKED_EVENT_VENDOR_STATUSES])
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    // The band's set lists for THIS event, plus the names to head each block.
    //
    // 🚨 DELIBERATELY NOT REUSING `musicVendorRow` ABOVE. That query is capped at
    // ONE row and filtered by a hand-kept category list ('band_dj', 'host_emcee',
    // 'choir', 'string_quartet'); an act filed under any other category has built
    // real sets that would never render. Names come from an unfiltered lookup.
    fetchEventSetsForHost(supabase, eventId),
    supabase
      .from('event_vendors')
      .select('marketplace_vendor_id,vendor_name')
      .eq('event_id', eventId)
      .not('marketplace_vendor_id', 'is', null),
  ]);

  if (!eventRow.data) redirect('/dashboard');

  // `.rows` because a failed read is distinguishable from an empty one
  // (lib/playlist.ts). On a failed read this page says so and draws neither the
  // slots nor the tray (below): empty slots and a tray of "unplaced" songs over
  // a list that could not be read invited the host to add every song twice.
  // S-05 (final check): a refused read of the couple's own picks is said — never a tray that looks "all placed".
  const flatPicks = flatRead.rows;
  const unsorted = buildUnsortedTray({ flatPicks, placed: picksRaw.rows });
  const grouped = groupPicksBySlot(picksRaw.rows);

  // One block per ACT. `buildVendorSets` groups by SET and never by vendor, and
  // the uniqueness rule is per act — so two booked acts may BOTH legitimately
  // have a "Set 1". Feeding the builder everything at once would merge two
  // bands' running orders into one list.
  const actNameOf = new Map<string, string>();
  for (const r of (actNameRows.data ?? []) as { marketplace_vendor_id: string | null; vendor_name: string | null }[]) {
    const id = r.marketplace_vendor_id;
    const name = r.vendor_name?.trim();
    if (id && name) actNameOf.set(id, name);
  }
  const setsByAct = new Map<string, typeof hostSets.sets>();
  for (const set of hostSets.sets) {
    const bucket = setsByAct.get(set.vendor_profile_id);
    if (bucket) bucket.push(set);
    else setsByAct.set(set.vendor_profile_id, [set]);
  }
  const hostActs = [...setsByAct.entries()].map(([vendorProfileId, sets]) => ({
    // The name join legitimately misses — an act can hold a day-of grant with no
    // booking row at all. A nameless heading is worse than a plain one.
    actName: actNameOf.get(vendorProfileId) ?? 'Your band',
    sets: buildVendorSets({ sets, setSongs: hostSets.songs, hostPicksBySlot: grouped }),
  }));
  const positiveCount = countPositivePicks(picksRaw.rows);
  const bookedMusic = musicVendorRow.data;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8 lg:max-w-4xl">
      {/* Back-to-event-home link · matches the navigation pattern from
          other add-on surfaces. */}
      <Link
        href={`/dashboard/${eventId}`}
        className="mb-4 inline-flex items-center gap-1.5 text-xs text-ink/70 transition-colors hover:text-ink/85"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Back to {eventRow.data.display_name ?? 'event home'}
      </Link>

      {/* One shared masthead — the eyebrow chip, the 36px title and the
          paragraph are exactly the stack the owner retired app-wide
          (2026-08-18, then 2026-08-21). The sentence survives behind the (i)
          because it is the only place that says the DJ reads this list. */}
      <PageMasthead
        title="Your wedding playlist"
      />

      {flatRead.failed ? <ReadRefusedNotice what="the songs you picked when you started" partial className="mb-6" /> : null}

      {/* Sync status chip · whether a Music vendor is already booked. S-05 (final check): a refused read is not
          "book your DJ first". */}
      {musicVendorRow.error ? (
        <ReadRefusedNotice what="whether your DJ or band is booked" className="mb-6" />
      ) : bookedMusic ? (
        <div className="mb-6 rounded-xl border border-success-300/50 bg-success-50/60 p-4">
          <p className="inline-flex items-start gap-2 text-sm text-success-900">
            <Sparkles
              aria-hidden
              className="mt-0.5 h-4 w-4 flex-shrink-0 text-success-700"
              strokeWidth={2}
            />
            <span className="leading-relaxed">
              Synced with{' '}
              <strong className="font-medium">{bookedMusic.vendor_name}</strong>{' '}
              — they&apos;ll see this lineup in their Setnayan workspace. Edit
              anytime; they&apos;ll always see your latest picks.
            </span>
          </p>
        </div>
      ) : (
        <div className="mb-6 sn-row p-4">
          <InfoTip labelAs="p" label="Build the lineup whenever you&apos;re ready." labelClassName="text-sm leading-relaxed text-ink/75" align="start">
            The moment you book
            your DJ or band, this playlist syncs to their workspace
            automatically.
          </InfoTip>
        </div>
      )}

      {/* Pick count summary · helps the host see progress at a glance. */}
      {positiveCount > 0 ? (
        <p className="mb-6 text-xs text-ink/70">
          {formatCount(positiveCount)} song{positiveCount === 1 ? '' : 's'} picked across{' '}
          the timeline
          {grouped.banned_songs.length > 0
            ? ` · ${grouped.banned_songs.length} on the don't-play list`
            : ''}
          .
        </p>
      ) : null}

      {/* 8 slot sections · one per canonical slot type. Each is a client
          island wrapping the inline add/edit/delete form. */}
      {/* The tray answers "where did my songs go?", which is asked before any
          other question on this page — so it sits above the moments. It renders
          nothing once everything is placed. */}
      {/* What they're playing reads before what's still unfiled. */}
      <HostSetlistPanel acts={hostActs} failed={hostSets.failed} />

      {picksRaw.failed ? (
        /* A failed picks read is NOT eight empty moments and a tray of "unplaced" songs to add again — every one of
           them would be a duplicate (coordinator walk 2026-10-23). Said, with nothing drawn to add over it. */
        <div role="alert" data-playlist-unread="">
          <InfoTip labelAs="p" label="We couldn&rsquo;t load your picks just now &mdash; nothing is lost." labelClassName="sn-row p-4 text-sm leading-relaxed text-ink/75" className="mb-6" align="start">
            Refresh the page before you add songs, so
            nothing is added twice.
          </InfoTip>
        </div>
      ) : (
        <>
          {/* ↩ The one Undo toast for a swiped-away pick (owner 2026-11-03, "SWIPE LEFT TO DELETE ON EVERY LIST ROW"). */}
          <UndoToastHost />
          <UnsortedTray eventId={eventId} entries={unsorted} />

          <div className="space-y-5">
            {PLAYLIST_SLOT_TYPES.map((slot) => (
              <PlaylistSlotSection
                key={slot}
                eventId={eventId}
                slotType={slot}
                label={PLAYLIST_SLOT_LABELS[slot]}
                hint={PLAYLIST_SLOT_HINTS[slot]}
                picks={grouped[slot]}
                vibe={vibes[slot] ?? null}
                isBannedSlot={slot === 'banned_songs'}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
