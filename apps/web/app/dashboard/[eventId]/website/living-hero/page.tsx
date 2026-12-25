import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { partIsClosed } from '@/lib/part-closed.server';
import { eventEntitlementClient, viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import { notFound } from 'next/navigation';
import { PageMasthead } from '@/app/_components/page-masthead';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { siteMediaServeRef } from '@/lib/site-media-ref';
import { LivingHeroStudio } from './_components/living-hero-studio';
import { eventHubPartActive } from '@/lib/couple-website-pro';
import { WebsiteProLock } from '../_components/website-pro-lock';
import { MakerMediaMeter } from '@/app/_components/maker-media-meter';
import { coupleMediaCapBytes } from '@/lib/maker-media-limits';
import { eventCoupleMediaPlan } from '@/lib/couple-media-allowance.server';

/**
 * Living Hero editor (iteration 0046). The couple picks a ≤5-second moment from
 * a video; their browser bakes it into a forward→reverse boomerang + a freeze
 * still (lib/boomerang-encoder, WebCodecs — no server pipeline), and both save
 * to the EXISTING hero columns: landing_page_hero_video_r2_key (the loop) +
 * landing_page_hero_image_url (the still = poster + print + slow-net fallback).
 * The public /[slug] hero (HeroBackgroundMedia) already autoplays the video
 * looped with the still as poster, so a baked boomerang plays continuously.
 *
 * Auth + RLS: the events SELECT runs under the host session (RLS-scoped); the
 * save action re-checks event_moderators / legacy couple membership.
 */
export default async function LivingHeroPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  if (await partIsClosed(eventId, 'invitations')) return <PartClosed part="invitations" />;
  const supabase = await createClient();

  const { data: event, error } = await supabase
    .from('events')
    .select(
      'event_id, display_name, slug, landing_page_hero_image_url, landing_page_hero_video_r2_key, couple_media_bytes',
    )
    .eq('event_id', eventId)
    .maybeSingle();

  if (error || !event) notFound();
  // 🚪 A non-host gets the layout's own answer, never a crash (`viewerHostsThisEvent`, lib/event-entitlement-client.server.ts).
  if (!(await viewerHostsThisEvent(eventId))) notFound();

  // 🎞 A living hero is the couple's own film at the top — Event Pro (owner
  // 2026-09-24, "A"). `saveLivingHero` refuses it for a free couple; the studio
  // is not offered either. One they already have stays on the page and is
  // removed from the hero-photo editor.
  const ownsPro = await eventEntitlementClient(eventId)
    .then((ent) => eventHubPartActive(ent, eventId, 'reveal'))
    .catch(() => true);
  if (!ownsPro) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <WebsiteProLock
          eventId={eventId}
          backHref={`/dashboard/${eventId}/website`}
          featureName="Living hero"
          description="Turn a few seconds of your own video into a gentle, looping hero at the top of your Event Hub. It's part of Event Pro."
        />
      </div>
    );
  }

  const currentClipUrl = await displayUrlForStoredAsset(
    siteMediaServeRef(event.landing_page_hero_video_r2_key),
  );
  const currentStillUrl = await displayUrlForStoredAsset(
    siteMediaServeRef(event.landing_page_hero_image_url),
  );

  // 🎟 The plan's upload allowance (owner 2026-11-18) — the reader the upload enforces with. A failed read keeps the
  // Background part's 500 MB this Pro-only page always showed. No buy path here: the page is Pro-only.
  const mediaPlan = await eventEntitlementClient(eventId)
    .then((ent) => eventCoupleMediaPlan(ent, eventId))
    .catch(() => true as const);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href={`/dashboard/${eventId}/website/hero-photo`}
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-ink/75 transition-colors hover:text-burgundy focus-visible:text-burgundy focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        <span>Back to hero photo</span>
      </Link>

      <PageMasthead title="Living hero" />

      {/* The event's allowance (DECISION_LOG 2026-09-25; this page is Pro-only — the plan's number, 500 MB to 2 GB since 18 Nov) — shown where a
          couple is about to add to it. `couple_media_bytes` defaults to 0 for
          every event created before this column existed, which is exactly
          true: nothing was counted before this meter did. */}
      <div className="mb-6">
        <MakerMediaMeter usedBytes={(event.couple_media_bytes as number | null) ?? 0} capBytes={coupleMediaCapBytes(mediaPlan)} proHref={null} />
      </div>

      <LivingHeroStudio
        eventId={eventId}
        currentClipUrl={currentClipUrl}
        currentStillUrl={currentStillUrl}
      />
    </div>
  );
}
