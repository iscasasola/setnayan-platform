import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import Link from 'next/link';
import { studioHubHref } from '@/lib/studio-hub';
import { redirect } from 'next/navigation';
import {
  MonitorPlay,
  Image as ImageIcon,
  EyeOff,
  Tv,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { partIsClosed, photosAreOpen } from '@/lib/part-closed.server';
import { PartClosed } from '../_components/part-closed';
import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { eventClockOf } from '@/lib/event-clock.server';
import { eventSkuActive } from '@/lib/entitlements';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  asWallTileLayout,
  clampWallPhotoCount,
  resolveWallMode,
  wallGuestMirrorOn,
  type WallMode,
} from '@/lib/live-wall-logic';
import {
  LiveWallControls,
  type WallScreenRow,
  type WallTileRow,
} from '../studio/papic/_components/live-wall-controls';
import { KwentoQueue } from '../studio/papic/moderation/_components/kwento-queue';
import { WallModeControl } from './_components/mode-control';
import { FlashAutoWallToggle } from './_components/flash-auto-wall-toggle';
import { PageMasthead } from '@/app/_components/page-masthead';
import { PartControls } from '@/app/dashboard/[eventId]/_components/closed-controls';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { formatCount } from '@/lib/format-number';

import { InfoTip } from '@/app/_components/info-tip';
export const metadata = { title: 'Memory lane' };
export const dynamic = 'force-dynamic';

/**
 * /dashboard/[eventId]/live — the Salamisim day-of console (P3).
 *
 * One screen for whoever runs the wall at the venue (couple OR coordinator —
 * the same authority every wall RPC already checks): lifecycle mode with the
 * manual override, screen codes, the live tile strip with the one-tap kill
 * switch, the FaceBlock posture, and the Kwento approval queue. Composes the
 * shipped P1 controls + Kwento queue — no forked logic.
 */
export default async function LiveWallConsolePage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const supabase = await createClient();
  const { data: membership, error: membershipError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (membershipError) {
    logQueryError(
      'LivePage.membership',
      membershipError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  if (!membership || !['couple', 'coordinator'].includes(membership.member_type as string)) {
    redirect(`/dashboard/${eventId}`);
  }
  if ((await partIsClosed(eventId, 'photos')) || !(await photosAreOpen(eventId))) return <PartClosed part="photos" />;

  // Ownership reads off orders.status via eventOwnsSku() (PR4 dead-unlock
  // repair, 2026-06-15) — bundle-aware, so a Media Pack buyer reaches the
  // console too. Replaces the event_software_activations_v2 read whose only
  // writer (verify_and_activate_manual_payment) had zero app callers.
  const owns = await eventSkuActive(await eventEntitlementClient(eventId), eventId, 'LIVE_WALL');

  if (!owns) {
    // Not purchased — a quiet doorway to the add-on, not a dead end. Price
    // copy intentionally absent (read at purchase surfaces from the catalog).
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="border-t border-ink/10 bg-surface py-8 text-center">
          <MonitorPlay aria-hidden className="mx-auto h-8 w-8 text-terracotta" strokeWidth={1.75} />
          <h1 data-page-name="" className="mt-3 text-lg font-semibold text-ink">Memory lane</h1>
          <InfoTip labelAs="p" label="Project your guests&rsquo; photos at the venue in real time" labelClassName="text-sm text-ink/70" className="mx-auto mt-2 max-w-md" align="start">
            a collage that
            fills itself as the night unfolds. Memory lane is a Papic add-on.
          </InfoTip>
          <Link
            href={studioHubHref(eventId)}
            className="ab ab-brand ab-main mt-5"
          >
            <Sparkles aria-hidden className="h-4 w-4" strokeWidth={2} />
            See it in Add-ons
          </Link>
        </div>
      </div>
    );
  }

  // The console reads ride the couple/coordinator RLS where policies exist
  // (sessions, feed); counts that need cross-table visibility use the admin
  // client AFTER the membership gate above — same trust model as KwentoQueue.
  const admin = createAdminClient();
  const [
    { data: event, error: eventError },
    { data: sessions, error: sessionsError },
    { data: feed, error: feedError },
    { count: visibleCount, error: visibleCountError },
    { count: hiddenCount, error: hiddenCountError },
    { count: faceblockGuests, error: faceblockGuestsError },
  ] = await Promise.all([
    // ⚠ `kwento_flash_auto_wall` did not exist in the database until migration
    // 20271011120000 — the coordinator toggle and this read shipped without it.
    // PostgREST 42703s on ONE unknown column and fails the WHOLE row, so
    // `event` was null and this console ALSO lost event_date,
    // live_mode_override, wall_photo_count and wall_tile_layout. The error is
    // now surfaced instead of silently degrading to "brand new event".
    admin
      .from('events')
      .select(
        `live_mode_override, kwento_flash_auto_wall, wall_photo_count, wall_tile_layout, live_photo_wall_visibility, ${EVENT_CLOCK_COLUMNS}`,
      )
      .eq('event_id', eventId)
      .maybeSingle(),
    supabase
      .from('wall_display_sessions')
      .select('session_id, display_code, claimed_at, revoked_at, expires_at, created_at')
      .eq('event_id', eventId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
      .limit(8),
    supabase
      .from('wall_feed')
      .select('feed_id, source_table, source_id, wall_safe_r2_key, wall_hidden_at, sort_at')
      .eq('event_id', eventId)
      .order('sort_at', { ascending: false })
      .limit(60),
    admin
      .from('wall_feed')
      .select('feed_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .is('wall_hidden_at', null),
    admin
      .from('wall_feed')
      .select('feed_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .not('wall_hidden_at', 'is', null),
    admin
      .from('guests')
      .select('guest_id', { count: 'exact', head: true })
      .eq('event_id', eventId)
      .eq('faceblock_enabled', true)
      .is('deleted_at', null),
  ]);
  if (sessionsError) {
    logQueryError('EventLivePage.sessions', sessionsError, { event_id: eventId }, 'graceful_degrade');
  }
  if (feedError) {
    logQueryError('EventLivePage.feed', feedError, { event_id: eventId }, 'graceful_degrade');
  }
  if (visibleCountError) {
    logQueryError('EventLivePage.visibleCount', visibleCountError, { event_id: eventId }, 'graceful_degrade');
  }
  if (hiddenCountError) {
    logQueryError('EventLivePage.hiddenCount', hiddenCountError, { event_id: eventId }, 'graceful_degrade');
  }
  if (faceblockGuestsError) {
    logQueryError('EventLivePage.faceblockGuests', faceblockGuestsError, { event_id: eventId }, 'graceful_degrade');
  }

  // A failed read and a brand-new event must not look identical: every default
  // below (`?? null`, `?? true`, `?? ''`) is a plausible-looking value that a
  // 42703 would have produced just as readily as real data.
  if (eventError) {
    logQueryError('live-console:eventRow', eventError, { eventId });
  }

  const override = (event?.live_mode_override ?? null) as WallMode | null;
  const flashAutoWall = (event?.kwento_flash_auto_wall ?? true) as boolean;
  // ⏱ The one clock, at the venue (owner ruling, 10 Nov 2026) — this read had no zone and no last day.
  const clock = event ? eventClockOf(event) : null;
  const resolved = resolveWallMode(override, clock?.day ?? 'inactive', clock?.menu === 'after');

  // FaceBlock posture: when active, every wall photo must carry a baked blur
  // derivative (P2). Surface coverage so "why is the wall thin?" is
  // answerable at a glance.
  let bakedCount = 0;
  let bakedUnread = false;
  if ((faceblockGuests ?? 0) > 0 && (feed?.length ?? 0) > 0) {
    const photoIds = (feed ?? [])
      .filter((r) => r.source_table === 'papic_photos')
      .map((r) => r.source_id as string);
    const capIds = (feed ?? [])
      .filter((r) => r.source_table === 'papic_guest_captures')
      .map((r) => r.source_id as string);
    const [{ count: bakedPhotos, error: bakedPhotosError }, { count: bakedCaps, error: bakedCapsError }] = await Promise.all([
      photoIds.length
        ? admin
            .from('papic_photos')
            .select('photo_id', { count: 'exact', head: true })
            .in('photo_id', photoIds)
            .not('faceblock_baked_at', 'is', null)
        : Promise.resolve({ count: 0, error: null }),
      capIds.length
        ? admin
            .from('papic_guest_captures')
            .select('capture_id', { count: 'exact', head: true })
            .in('capture_id', capIds)
            .not('faceblock_baked_at', 'is', null)
        : Promise.resolve({ count: 0, error: null }),
    ]);
    if (bakedPhotosError) {
      logQueryError('EventLivePage.bakedPhotos', bakedPhotosError, { event_id: eventId }, 'graceful_degrade');
    }
    if (bakedCapsError) {
      logQueryError('EventLivePage.bakedCaps', bakedCapsError, { event_id: eventId }, 'graceful_degrade');
    }
    bakedUnread = Boolean(bakedPhotosError || bakedCapsError);
    bakedCount = (bakedPhotos ?? 0) + (bakedCaps ?? 0);
  }

  const tiles: WallTileRow[] = await Promise.all(
    (feed ?? []).map(async (row) => ({
      feedId: row.feed_id as string,
      sourceTable: row.source_table as 'papic_photos' | 'papic_guest_captures',
      sourceId: row.source_id as string,
      hidden: Boolean(row.wall_hidden_at),
      thumbUrl: await displayUrlForStoredAsset(row.wall_safe_r2_key as string, {
        ttlSeconds: 60 * 30,
      }),
    })),
  );

  const screens: WallScreenRow[] = (sessions ?? []).map((s) => ({
    sessionId: s.session_id as string,
    code: s.display_code as string,
    claimed: Boolean(s.claimed_at),
    expiresAt: s.expires_at as string,
  }));
  const claimedScreens = screens.filter((s) => s.claimed).length;

  const stats: Array<{ icon: React.ReactNode; label: string; value: string }> = [
    {
      icon: <ImageIcon aria-hidden className="h-4 w-4" strokeWidth={2} />,
      label: 'on Memory lane',
      // L-08 (final check): a refused count draws "—", never 0.
      value: visibleCountError ? '—' : String(visibleCount ?? 0),
    },
    {
      icon: <EyeOff aria-hidden className="h-4 w-4" strokeWidth={2} />,
      label: 'hidden',
      value: hiddenCountError ? '—' : String(hiddenCount ?? 0),
    },
    {
      icon: <Tv aria-hidden className="h-4 w-4" strokeWidth={2} />,
      label: claimedScreens === 1 ? 'screen connected' : 'screens connected',
      // L-08: a refused screens read is "—", not "0 screens connected".
      value: sessionsError ? '—' : String(claimedScreens),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
      <PageMasthead
        titleNode={
          <span>
            <MonitorPlay aria-hidden strokeWidth={2} />
            Memory lane
          </span>
        }
      />

      <section className="border-t border-ink/10 bg-surface py-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* L-08 (final check): an unread event row is not "Auto" — the picker waits for a real read. */}
          <PartControls area="photos" say>
            {eventError ? (
              <ReadRefusedNotice what="what Memory lane is showing" />
            ) : (
              <WallModeControl eventId={eventId} override={override} resolved={resolved} />
            )}
          </PartControls>
          <dl className="flex items-center gap-5">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <dt className="sr-only">{s.label}</dt>
                <dd className="text-lg font-semibold tabular-nums text-ink">{s.value}</dd>
                <dd className="flex items-center gap-1 text-[12px] text-ink/70">
                  {s.icon}
                  {s.label}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {(faceblockGuests ?? 0) > 0 ? (
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-ink/[0.04] px-3 py-2.5 text-sm text-ink/75">
            <ShieldCheck
              aria-hidden
              className="mt-0.5 h-4 w-4 flex-none text-terracotta"
              strokeWidth={2}
            />
            <span>
              <span className="font-medium text-ink">
                FaceBlock is on for {formatCount(faceblockGuests)}{' '}
                {faceblockGuests === 1 ? 'guest' : 'guests'}.
              </span>{' '}
              Every photo is projected with faces blurred; photos still waiting for
              their blurred copy stay off Memory lane automatically.{' '}
              {bakedUnread
                ? 'Couldn’t read how many recent tiles are blur-ready.'
                : `${formatCount(bakedCount)}/${formatCount(feed?.length ?? 0)} recent tiles are blur-ready.`}
            </span>
          </p>
        ) : faceblockGuestsError ? (
          // L-08: a refused FaceBlock count is said — never read as "nobody asked for FaceBlock".
          <ReadRefusedNotice what="which guests asked for FaceBlock" className="mt-4" />
        ) : null}

        {/* L-08: a refused screens or photos read is said above the controls, not drawn as none. */}
        {sessionsError || feedError ? (
          <ReadRefusedNotice
            what={sessionsError && feedError ? 'your screens and recent photos' : sessionsError ? 'your screens' : 'your recent photos'}
            partial
            className="mt-4"
          />
        ) : null}

        <PartControls area="photos">
        <LiveWallControls
          hostsAlone={membership.member_type !== 'couple'}
          eventId={eventId}
          screens={screens}
          tiles={tiles}
          photoCount={clampWallPhotoCount(event?.wall_photo_count as number | null)}
          tileLayout={asWallTileLayout(event?.wall_tile_layout as string | null)}
          guestMirrorOn={wallGuestMirrorOn(
            event?.live_photo_wall_visibility as string | null,
          )}
        />
        </PartControls>
        <InfoTip labelAs="p" label="Open the screen page" labelNode={<Link href={`/wall/${eventId}`} target="_blank" className="inline-flex min-h-11 items-center font-medium text-mulberry underline underline-offset-2">Open the screen page</Link>} labelClassName="text-xs text-ink/70" className="mt-3" align="start">
          Open
          it in the browser of any TV or projector and enter a screen code. Memory lane also
          plays on your guests&rsquo; own phones unless you switch that off above.
        </InfoTip>
      </section>

      <section className="border-t border-ink/10 bg-surface py-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 sm:flex-nowrap">
          <div className="basis-full sm:basis-auto">
            <h2 className="text-sm font-semibold text-ink">Guest Stories (Photo Notes)</h2>
            <InfoTip labelAs="p" label="Flash stories (up to 50 letters) can go to Memory lane by themselves after 5 seconds" labelClassName="text-xs text-ink/70" className="mt-0.5" align="start">
              You can
              take any one down from the list below. Longer stories (up to 280 letters) always wait for you first.
            </InfoTip>
          </div>
          <PartControls area="photos">
            {eventError ? null : <FlashAutoWallToggle eventId={eventId} enabled={flashAutoWall} />}
          </PartControls>
        </div>
        <PartControls area="photos" className="mt-4">
          <KwentoQueue eventId={eventId} />
        </PartControls>
      </section>
    </div>
  );
}
