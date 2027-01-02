import { ArrowRight, Ban, CircleAlert, Music, Check } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import { dayReach } from '@/lib/vendor-role';
import { createClient } from '@/lib/supabase/server';
import { readEventSongRequests, readVendorSongs } from '@/lib/songs';
import { fetchPlaylistPicks, fetchSlotVibes, PLAYLIST_VIBE_LABELS } from '@/lib/playlist';
import { fetchSongRequestsPaused } from '@/lib/vendor-dayof-config';
import { buildVendorSets, fetchVendorEventSets } from '@/lib/vendor-sets';
import { groupPicksBySlot } from '@/lib/playlist';
import { SetsPanel } from './sets-panel';
import { LookSets } from '../hub-tools/look-tool';
import { fetchActSongRequests } from '../../../../actions';
import { RequestsInbox } from './requests-inbox';
import {
  buildHostPlaylist,
  buildSongDesk,
  type HostPlaylistEntry,
  type HostPlaylistModel,
  type SongDeskEntry,
  type SongDeskModel,
} from '@/lib/song-desk';
import { ConsoleRule } from '../../../../_components/pahina-console';
import type { SpecializationSurfaceProps } from '../specialization-registry';
import { formatCount } from '@/lib/format-number';
import { ActionButton } from '@/components/action-button';
import { ReadFailedNote } from '../../../../../_components/set-two/read-failed';

/**
 * THE SONG DESK — the day-of specialization for a band / singer / choir /
 * orchestra / DJ.
 *
 * WHAT THIS DESK IS FOR, AND WHAT IT DELIBERATELY LEAVES ALONE. The owner's
 * lock names three things (requests · set list · what's-next); two of them were
 * already on this screen before this component existed, so this one builds only
 * the third:
 *
 *   ✗ what's-next — `FloorClock` (next-block countdown) and `RunOfShowHeader`
 *     (live timeline) render ABOVE this desk on the same page. A third clock
 *     here would be a duplicate that can disagree with the two above it.
 *   ✗ set list — authored at `/vendor-dashboard/repertoire`; the generic kit's
 *     `setlist` module already links there and stays in the generic kit.
 *   ✓ requests — the couple's picks, crossed against this act's repertoire.
 *     Until migration 20271013090000 a vendor could not read `event_song_picks`
 *     at all, so this existed at NO layer, DB or UI. This is the whole delta.
 *
 * PR 2 ADDS THE HOST'S PLAYLIST (owner 2026-07-27: "make this helpful for the
 * host and the band first"). The couple has been able to build a moment-by-
 * moment playlist since iteration 0016 — processional, first dance, dinner, and
 * a "Don't play these" list — and the act booked to play it could not see it.
 * `event_playlist_picks_music_vendor_read` already existed (verified against the
 * migration, 2026-07-27), so this is a pure read: no migration, no new policy,
 * and the slot vocabulary comes from `lib/playlist.ts` rather than being
 * restated here. The decision lives in `buildHostPlaylist`; this file renders it.
 *
 * THE ORDER IS THE OPINION. `gaps` first — a requested song this act does not
 * play is the only row anyone can act on before the set starts. `ready` second
 * (confidence). `spare` last, collapsed (filler). See `lib/song-desk.ts`.
 *
 * RENDERED INSIDE THE SLOT'S PLATE. `specialization-slot.tsx` already wraps this
 * in a `ConsolePlate` with a `ConsoleHeading` carrying the set's label, so this
 * component starts at the content and adds no outer plate or title of its own.
 *
 * ITS OWN DATA BOUNDARY. The frame mounts this only for an entitled, booked,
 * authenticated vendor — but that is not authorisation for these queries
 * (registry doc; 2026-07-26 security review). All three reads go through the
 * REQUEST-SCOPED client under the caller's own RLS, and each is scoped to the
 * `eventId` / `vendorProfileId` handed in. No admin client on this path: an
 * unbooked vendor reads zero request rows from the policy, not from this code.
 *
 * ⚠ ONE HONEST NOTE ON THE PLAYLIST READ. `event_playlist_picks_music_vendor_read`
 * is keyed on `auth.uid()` + a booked music-category `event_vendors` row — the
 * USER, not the `vendorProfileId` handed in — and the table itself has no vendor
 * column to filter on, so `eventId` is the only scope this code can add (it
 * does). A user holding two profiles could therefore read this event's playlist
 * through either one; harmless here because the frame only mounts this desk for
 * a profile holding `song_desk`, and every profile it would resolve through is
 * one of that same user's booked music acts. Worth knowing before this read is
 * copied somewhere the mounting rules differ.
 */
export async function SongDesk({ eventId, vendorProfileId, coupleName, look = false }: SpecializationSurfaceProps) {
  const supabase = await createClient();

  // Independent reads → one parallel batch, matching the repertoire page's own
  // perf idiom. `fetchActSongRequests` is the odd one out: it re-resolves auth +
  // booking + entitlement internally and reads as service_role, because the guest
  // request inbox is the paid part (owner 2026-07-30) and RLS cannot ask "did you
  // pay". Its own gate is the boundary; this component just renders the result.
  const [requestsRead, repertoireRead, picks, guestRequests, paused, vibes, setData, dayIsYours] = await Promise.all([
    readEventSongRequests(supabase, eventId),
    readVendorSongs(supabase, vendorProfileId),
    fetchPlaylistPicks(supabase, eventId),
    fetchActSongRequests(eventId),
    fetchSongRequestsPaused(supabase, vendorProfileId, eventId),
    fetchSlotVibes(supabase, eventId),
    // The band's own sets (PR 5). Their own client — RLS admits the org + day-of
    // grantees, and a set is not the paid part, so there is no entitlement
    // question RLS cannot answer.
    fetchVendorEventSets(supabase, eventId, vendorProfileId),
    // The same question the inbox's two writes ask, so its buttons are drawn only for whoever may press them.
    getCurrentUser().then(async (user) => user !== null && (await dayReach(supabase, user.id, vendorProfileId, eventId)) !== null),
  ]);

  const requests = requestsRead.rows;
  const repertoire = repertoireRead.rows;
  /* A refused read of the couple's picks or of this act's repertoire is not "they haven't picked any songs" or
     "N requests you don't play yet" — the match is not drawn at all; the desk says it could not load. */
  const matchUnread = requestsRead.failed || repertoireRead.failed;
  const desk = buildSongDesk({ requests, repertoire });
  const playlist = buildHostPlaylist({ picks: picks.rows, repertoire, vibes });
  // Each set crossed against the couple's picks FOR ITS OWN MOMENT — the payoff
  // for anchoring sets to the host's vocabulary instead of inventing a second one.
  const sets = buildVendorSets({
    sets: setData.sets,
    setSongs: setData.songs,
    hostPicksBySlot: groupPicksBySlot(picks.rows),
  });

  return (
    <div className="space-y-4">
      {/* The inbox goes FIRST. Everything else on this desk is reference — what
          the hosts chose, what you play, what the night looks like — and none of
          it is waiting on the act. A pending request is the only thing on the
          screen that someone is standing there expecting an answer to. */}
      <RequestsInbox eventId={eventId} requests={guestRequests.rows} unread={guestRequests.said} paused={paused} dayIsYours={dayIsYours} />

      <ConsoleRule />
      {matchUnread ? (
        <p role="status" data-song-desk-unread="" className="text-sm leading-relaxed text-warn-700">
          We couldn’t load {requestsRead.failed ? `${coupleName}’s song picks` : 'your repertoire'} just now — that’s on
          us, not on {coupleName}. Refresh before you plan the set.
        </p>
      ) : (
        <Coverage desk={desk} coupleName={coupleName} />
      )}

      {!matchUnread && desk.gaps.length > 0 ? (
        <Group
          tone="gap"
          title={desk.gaps.length === 1 ? '1 request you don’t play yet' : `${desk.gaps.length} requests you don’t play yet`}
          caption="Worth a word with the hosts before you go on — learn it, swap it, or say so early."
          entries={desk.gaps}
        />
      ) : null}

      {!matchUnread && desk.ready.length > 0 ? (
        <Group
          tone="ready"
          title={desk.ready.length === 1 ? '1 request in your set' : `${desk.ready.length} requests in your set`}
          caption="Asked for, and you play them."
          entries={desk.ready}
        />
      ) : null}

      <HostPlaylist
        playlist={playlist}
        desk={desk}
        coupleName={coupleName}
        readFailed={picks.failed}
      />

      {!matchUnread && desk.spare.length > 0 ? <Spare entries={desk.spare} /> : null}

      <ConsoleRule />
      {/* LAST, and collapsed. On the night the actionable things are the inbox and
          the gaps; a setlist is what you built beforehand and open when you want
          it. A band mid-set should not scroll past six expanded sets to reach a
          pending request. */}
      {setData.failed || repertoireRead.failed ? (
        <ReadFailedNote mark="song-desk-sets">We couldn&rsquo;t load your sets right now.</ReadFailedNote>
      ) : look ? <LookSets title="Your sets" icon={Music} sets={sets} /> : <SetsPanel eventId={eventId} sets={sets} repertoire={repertoire} />}

      <ConsoleRule />
      <ActionButton
        href="/vendor-dashboard/repertoire"
        tone="neutral"
        icon={<ArrowRight aria-hidden strokeWidth={1.9} />}
        label="Edit your repertoire"
      />
    </div>
  );
}

/**
 * THE HOST'S PLAYLIST — the night, moment by moment, as the couple wrote it.
 *
 * Sits BELOW the flat requests and ABOVE the spare repertoire, which is the
 * order of a musician's questions before a set: what can't I play that they
 * asked for (gaps) → what does the night look like (this) → what else have I got
 * (spare).
 *
 * THE EMPTY STATE IS DELIBERATELY CONDITIONAL. If the couple has picked nothing
 * anywhere, `Coverage` already said so and a second "nothing here" line would
 * just be noise. But a couple with flat picks and no per-moment playlist is a
 * real and currently common state — the two surfaces do not talk to each other
 * yet (Song Desk PR 3) — and a band should be told that rather than left to
 * assume the moments are unplanned.
 *
 * ⚠ KNOWN, AND PR 3'S TO FIX: a song the couple chose in BOTH places appears in
 * both blocks — once as a flat request, once under its moment. Cross-matching
 * the two here would mean inventing a merge rule days before the owner-answered
 * one (onboarding pre-fills the studio) lands, so this PR leaves the duplication
 * visible and labelled rather than papering over it. The two headings say which
 * list is which, and prod holds zero playlist rows today.
 */
function HostPlaylist({
  playlist,
  desk,
  coupleName,
  readFailed,
}: {
  playlist: HostPlaylistModel;
  desk: SongDeskModel;
  coupleName: string;
  /** The read errored or was denied — say nothing about what the couple did. */
  readFailed: boolean;
}) {
  // A failed picks read with the vibes read is NOT "no songs named — they left the choices to you": the failure wins.
  if (readFailed && !playlist.isEmpty) {
    return (
      <>
        <ConsoleRule />
        <p className="text-sm leading-relaxed text-warn-700" data-song-desk-playlist-unread="">
          We couldn’t load the running order just now — that’s on us, not on {coupleName}.
        </p>
      </>
    );
  }
  if (playlist.isEmpty) {
    // A DENIED READ IS NOT AN EMPTY PLAYLIST, and this surface used to conflate
    // them. Two RLS gaps (crew and day-of grantees — migration 20271020710612)
    // meant the confident sentence below was shown to exactly the people who
    // needed the list, as if the couple had not written one. Both gaps are
    // closed; this branch is the guard that stops the class from coming back,
    // because the next gap will not announce itself either.
    if (readFailed) {
      return (
        <>
          <ConsoleRule />
          <p className="text-sm leading-relaxed text-warn-700">
            We couldn’t load the running order just now — that’s on us, not on{' '}
            {coupleName}. Your requests above are unaffected.
          </p>
        </>
      );
    }
    if (desk.noRequests) return null; // Coverage already said it.
    return (
      <>
        {/* The rule belongs to whatever renders below it, so it lives on each
            branch that renders — never above a section that returned null. */}
        <ConsoleRule />
        <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">
          {coupleName} haven’t set out the night moment by moment yet — the songs above have no running order.
        </p>
      </>
    );
  }

  return (
    <>
      <ConsoleRule />
      <section className="space-y-3">
        <div className="space-y-1">
          <h4 className="text-base font-semibold text-ink">
            {coupleName}’s night, moment by moment
          </h4>
          <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">
            {summarise(playlist)}
          </p>
        </div>

        {playlist.moments.map((moment) => (
          <div key={moment.slot} className="space-y-0.5">
            <h5 className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold uppercase tracking-wide text-[color:var(--m-slate-2)]">
              {moment.label}
              {/* The feel they asked for, when they named one. Sits ON the moment
                  heading rather than in the song list, because it applies to the
                  whole moment — including the parts they left to you. */}
              {moment.vibe ? (
                <span className="rounded-full bg-gild/15 px-2 py-0.5 text-xs normal-case tracking-normal text-ink">
                  {PLAYLIST_VIBE_LABELS[moment.vibe]}
                </span>
              ) : null}
            </h5>
            {moment.vibe && moment.entries.length === 0 ? (
              <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">
                No songs named — they asked for the feel and left the choices to you.
              </p>
            ) : null}
            <ul className="divide-y divide-[color:var(--m-line)]">
              {moment.entries.map((entry) => (
                <PickRow key={entry.pickId} entry={entry} tone="moment" />
              ))}
            </ul>
          </div>
        ))}

        {playlist.banned.length > 0 ? <Banned playlist={playlist} /> : null}
      </section>
    </>
  );
}

/**
 * "8 songs across 3 moments — 2 not in your repertoire."
 *
 * Pulled out of the JSX because the plurals made the template unreadable, and
 * because a band with one song in one moment should not read "1 songs across 1
 * moments". The all-covered wording is a different sentence, not a missing
 * clause — confidence, not a zero.
 */
function summarise(playlist: HostPlaylistModel): string {
  const songs = `${formatCount(playlist.positiveCount)} ${playlist.positiveCount === 1 ? 'song' : 'songs'}`;
  const moments = `${playlist.moments.length} ${playlist.moments.length === 1 ? 'moment' : 'moments'}`;
  return playlist.gapCount > 0
    ? `${songs} across ${moments} — ${formatCount(playlist.gapCount)} not in your repertoire.`
    : `${songs} across ${moments}, all in your repertoire.`;
}

/**
 * "DON'T PLAY THESE" — the same crossing, read the other way up.
 *
 * On a normal moment the flag is "they asked and you don't play it". Here it
 * inverts: a banned song sitting in your own repertoire is the one row on this
 * screen that can ruin a wedding, so it gets the alert colour and the count in
 * the caption. A banned song you don't play needs no emphasis at all — it is
 * already impossible.
 */
function Banned({ playlist }: { playlist: HostPlaylistModel }) {
  return (
    <div className="space-y-0.5 pt-1">
      <h5 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--m-slate-2)]">
        <Ban aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        Don’t play these
      </h5>
      {playlist.hazardCount > 0 ? (
        <p className="text-sm leading-relaxed text-danger-700">
          {playlist.hazardCount === 1
            ? '1 of these is in your repertoire — worth a mark on your list.'
            : `${formatCount(playlist.hazardCount)} of these are in your repertoire — worth a mark on your list.`}
        </p>
      ) : null}
      <ul className="divide-y divide-[color:var(--m-line)]">
        {playlist.banned.map((entry) => (
          <PickRow key={entry.pickId} entry={entry} tone="banned" />
        ))}
      </ul>
    </div>
  );
}

/**
 * One song off the host's playlist.
 *
 * Three things beyond the title, each earning its space:
 *   • the artist — the couple's, or (when they named none) the one from the
 *     repertoire song this matched, so a wrong "Perfect" is spottable;
 *   • the couple's note, if they left one ("the acoustic version, please") —
 *     the whole reason a band wants to read this screen rather than be told;
 *   • a flag, in the direction that matters for this list.
 */
function PickRow({ entry, tone }: { entry: HostPlaylistEntry; tone: 'moment' | 'banned' }) {
  const flagged = tone === 'banned' ? entry.inRepertoire : !entry.inRepertoire;
  return (
    <li className="flex min-h-14 flex-col justify-center py-2">
      <div className="flex min-w-0 items-baseline gap-2">
        {flagged ? (
          <CircleAlert
            aria-hidden
            className="h-3.5 w-3.5 shrink-0 translate-y-0.5 text-terracotta"
            strokeWidth={1.75}
          />
        ) : null}
        <span className={`min-w-0 truncate text-sm text-ink ${flagged ? 'font-semibold' : 'font-medium'}`}>
          {entry.title}
        </span>
        {entry.artist ? (
          <span className="min-w-0 shrink truncate text-sm text-[color:var(--m-slate-2)]">{entry.artist}</span>
        ) : entry.matchedArtist ? (
          <span className="min-w-0 shrink truncate text-sm italic text-[color:var(--m-slate-2)]">
            {/* Not the couple's word — ours, from the match. Set apart in italic (never paler than the reading floor). */}
            {entry.matchedArtist}
          </span>
        ) : null}
      </div>
      {entry.notes ? (
        <p className="pl-0.5 text-sm leading-relaxed text-[color:var(--m-slate-2)]">{entry.notes}</p>
      ) : null}
      {tone === 'moment' && flagged ? (
        <p className="pl-0.5 text-sm leading-relaxed text-[color:var(--m-slate-2)]">Not in your repertoire.</p>
      ) : null}
    </li>
  );
}

/**
 * The headline number, and the one case that must not render as a number.
 *
 *   • The couple picked nothing → a sentence, not "0 / 0". There is nothing to
 *     match, which is not the same as failing to match anything, and a 0%
 *     would read as an accusation about a test nobody set.
 *   • Otherwise → the plain fraction.
 *
 * NO SPECIAL CASE FOR "you play none of them", deliberately. `0 / 5` plus the
 * gap list directly beneath it is already the clearest statement of that
 * situation; a softening sentence here would only push the actionable list
 * further down the screen.
 */
function Coverage({ desk, coupleName }: { desk: SongDeskModel; coupleName: string }) {
  if (desk.noRequests) {
    return (
      <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">
        {coupleName} haven’t picked any songs yet — nothing to match, play your set. Anything they pick shows up here.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-2">
        <span className="text-2xl font-bold tabular-nums text-ink">
          {formatCount(desk.coveredCount)} / {formatCount(desk.requestedCount)}
        </span>
        <span className="text-sm text-[color:var(--m-slate-2)]">
          of {coupleName}’s requests are in your repertoire
        </span>
      </div>
      {/* Decorative only — the fraction above already carries the information,
          so the bar needs no ARIA role and no percentage label of its own. */}
      <div aria-hidden className="h-1 w-full max-w-xs bg-[color:var(--m-line)]">
        <div className="h-full bg-gild" style={{ width: `${desk.coveragePct}%` }} />
      </div>
    </div>
  );
}

/** One titled group of songs. `gap` gets the only alert colour on the desk. */
function Group({
  tone,
  title,
  caption,
  entries,
}: {
  tone: 'gap' | 'ready';
  title: string;
  caption: string;
  entries: SongDeskEntry[];
}) {
  const gap = tone === 'gap';
  return (
    <section className="space-y-1.5">
      <h4 className="flex items-center gap-1.5 text-base font-semibold text-ink">
        {gap ? (
          <CircleAlert aria-hidden className="h-4 w-4 shrink-0 text-terracotta" strokeWidth={1.75} />
        ) : (
          <Check aria-hidden className="h-4 w-4 shrink-0 text-success-700" strokeWidth={2} />
        )}
        {title}
      </h4>
      <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">{caption}</p>
      <ul className="divide-y divide-[color:var(--m-line)] pt-0.5">
        {entries.map((e) => (
          <SongRow key={e.songId} entry={e} emphasis={gap} />
        ))}
      </ul>
    </section>
  );
}

/**
 * The spare repertoire, collapsed. It is the longest list and the least
 * urgent — open by default it would push the actionable gaps off a phone
 * screen, which is the only screen that matters here.
 */
function Spare({ entries }: { entries: SongDeskEntry[] }) {
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-ink">
        <Music aria-hidden className="h-4 w-4 shrink-0 text-terracotta" strokeWidth={1.75} />
        {entries.length} more in your repertoire
        <ArrowRight
          aria-hidden
          className="h-4 w-4 text-terracotta transition-transform duration-sn-micro ease-sn group-open:rotate-90"
          strokeWidth={1.75}
        />
      </summary>
      <p className="pt-1 text-sm leading-relaxed text-[color:var(--m-slate-2)]">
        Not requested — your room to read the floor.
      </p>
      <ul className="divide-y divide-[color:var(--m-line)] pt-1">
        {entries.map((e) => (
          <SongRow key={e.songId} entry={e} emphasis={false} />
        ))}
      </ul>
    </details>
  );
}

/** One song. Title carries the weight; artist is secondary and may be absent. */
function SongRow({ entry, emphasis }: { entry: SongDeskEntry; emphasis: boolean }) {
  return (
    <li className="flex min-h-14 min-w-0 items-center gap-2 py-2">
      <span className={`min-w-0 truncate text-sm text-ink ${emphasis ? 'font-semibold' : 'font-medium'}`}>
        {entry.title}
      </span>
      {entry.artist ? (
        <span className="min-w-0 shrink truncate text-sm text-[color:var(--m-slate-2)]">{entry.artist}</span>
      ) : null}
    </li>
  );
}
