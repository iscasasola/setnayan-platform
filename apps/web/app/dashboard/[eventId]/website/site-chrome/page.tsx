import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { partIsClosed } from '@/lib/part-closed.server';
import { eventEntitlementClient, viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import { notFound, redirect } from 'next/navigation';
import { CheckCircle2, Music, Video } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { FileUpload } from '@/app/_components/file-upload';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { siteMediaServeRef } from '@/lib/site-media-ref';
import { eventHubPartActive } from '@/lib/couple-website-pro';
import { updateSiteChrome } from './actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { InfoTip } from '@/app/_components/info-tip';
import { WebsiteProLock } from '../_components/website-pro-lock';
import { PageMasthead } from '@/app/_components/page-masthead';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';

export const metadata = { title: 'Music & video hero' };

/**
 * /dashboard/[eventId]/website/site-chrome — looping background music + a
 * video hero (Increment B · Wedding_Website_Lifecycle_Spec_2026-06-07 §6.2).
 * Writes the chrome columns from the lifecycle foundation. The page reads them
 * back to seed the uploaders + the enable toggle. Audio/video bytes upload via
 * the shared <FileUpload> → /api/upload (Increment B widened its MIME
 * whitelist + per-type size caps). Music never autoplays — guests tap a
 * visible control to start it.
 */
export default async function SiteChromeEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { eventId } = await params;
  if (await partIsClosed(eventId, 'invitations')) return <PartClosed part="invitations" />;
  const search = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // 🚪 A non-host gets the layout's own answer, never a crash (`viewerHostsThisEvent`, lib/event-entitlement-client.server.ts).
  if (!(await viewerHostsThisEvent(eventId))) notFound();

  const supabase = await createClient();
  const { data: event, error: eventReadError } = await supabase
    .from('events')
    .select(
      'event_id, display_name, slug, site_bg_music_r2_key, site_bg_music_enabled, landing_page_hero_video_r2_key',
    )
    .eq('event_id', eventId)
    .maybeSingle();

  // E-16 (final check): a refused read used to bounce the couple to Home as if the page did not exist. It is a
  // failure: the error page says so and offers Try again.
  if (eventReadError) throw new Error("Couldn't read this event just now.");
  if (!event) redirect(`/dashboard/${eventId}`);

  const musicRef =
    typeof event.site_bg_music_r2_key === 'string' && event.site_bg_music_r2_key.startsWith('r2://')
      ? event.site_bg_music_r2_key
      : null;
  const videoRef =
    typeof event.landing_page_hero_video_r2_key === 'string' &&
    event.landing_page_hero_video_r2_key.startsWith('r2://')
      ? event.landing_page_hero_video_r2_key
      : null;
  const musicEnabled = event.site_bg_music_enabled === true;

  // ── Event Pro gate + grandfather (owner 2026-07-24 · Launch settings §3) ──
  // ONLY background music is a Event Pro perk here — the video hero stays FREE
  // and always renders. The music gate = (NOT PRO) AND (no music set yet). A
  // couple that already uploaded a song (grandfathered) OR owns PRO keeps the
  // music control, and the live guest site never loses a launched song (only the
  // EDITOR gates). Fail-open on a throwing entitlement read (treat as owned).
  // 💎 Part by part (owner 2026-10-22): the song is the Music part's (gate 7), the film the Reveal part's (gate 5a).
  const ent = await eventEntitlementClient(eventId);
  const [musicActive, filmActive] = await Promise.all([
    eventHubPartActive(ent, eventId, 'music').catch(() => true),
    eventHubPartActive(ent, eventId, 'reveal').catch(() => true),
  ]);
  const musicGated = !musicActive && !musicRef;
  // 🎞 AND NOW THE VIDEO HERO TOO (owner 2026-09-24, "A": their own films on the
  // page are Pro). The comment above predates the ruling — the video is no
  // longer free. Same grandfather: a couple who already has one keeps the field
  // (and can clear it); `updateSiteChrome` refuses a new or different file.
  const videoGated = !filmActive && !videoRef;

  const [musicUrl, videoUrl] = await Promise.all([
    // 🔒 Held to the public bucket before signing (lib/site-media-ref.ts).
    musicRef ? displayUrlForStoredAsset(siteMediaServeRef(musicRef)) : Promise.resolve(null),
    videoRef ? displayUrlForStoredAsset(siteMediaServeRef(videoRef)) : Promise.resolve(null),
  ]);
  const musicDisplay: Record<string, string> = {};
  if (musicRef && musicUrl) musicDisplay[musicRef] = musicUrl;
  const videoDisplay: Record<string, string> = {};
  if (videoRef && videoUrl) videoDisplay[videoRef] = videoUrl;

  const updateAction = updateSiteChrome.bind(null, eventId);
  const saved = search.saved === '1';
  const error = search.error;

  return (
    <section className="space-y-6">
      <PageMasthead
        title="Set the mood"
      />
      <div className="mt-3 space-y-3">
        {saved ? (
          <div
            role="status"
            className="inline-flex items-center gap-2 text-sm font-semibold text-success-800"
          >
            <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Saved — your guests will see this on your Event Hub.
          </div>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="text-sm font-semibold text-danger-700"
          >
            {error}
          </div>
        ) : null}
      </div>

      <SafeForm action={updateAction} className="space-y-8">
        {/* Background music — Event Pro (video hero below stays free). When
            gated, an inline lock replaces the field; no bg_music_* inputs render,
            so the action leaves any existing (none, when gated) music untouched. */}
        {musicGated ? (
          <WebsiteProLock
            eventId={eventId}
            variant="inline"
            featureName="Background music"
            description="Add a soft looping song guests can play while they browse your Event Hub."
          />
        ) : (
          // 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 7 · 13): grey capitals with the explaining lines behind the ⓘ; no tiles.
          <fieldset className="space-y-3">
            <legend className="flex items-center gap-2">
              <Music aria-hidden className="h-3.5 w-3.5 text-terracotta" strokeWidth={1.75} />
              <InfoTip label="Background music" labelAs="span" labelClassName="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70" align="start">
                A looping song while guests browse. It never plays on its own — a small “Play music” button lets each
                guest start or pause it.
              </InfoTip>
            </legend>
            <FileUpload
              bucket="media"
              pathPrefix={`events/${eventId}/site-music`}
              name="bg_music_url"
              unsavedHint="press Save music & video below"
              multiple={false}
              maxSizeMB={20}
              acceptedTypes={['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav']}
              audioGuard
              currentValue={musicRef}
              initialDisplayUrls={musicDisplay}
              variant="wide"
              label="Song file"
            />
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                name="bg_music_enabled"
                defaultChecked={musicEnabled}
                className="h-4 w-4 rounded border-ink/30 text-terracotta focus:ring-terracotta"
              />
              Turn background music on for guests
            </label>
          </fieldset>
        )}

        {/* Video hero — Event Pro since 2026-09-24 */}
        {videoGated ? (
          <WebsiteProLock
            eventId={eventId}
            variant="inline"
            featureName="Video hero"
            description="A short clip of the two of you looping at the top of your Event Hub, in place of our photo."
          />
        ) : (
        <fieldset className="space-y-3 border-t border-ink/10 pt-5">
          <legend className="flex items-center gap-2">
            <Video aria-hidden className="h-3.5 w-3.5 text-terracotta" strokeWidth={1.75} />
            <InfoTip label="Video hero" labelAs="span" labelClassName="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70" align="start">
              A short, silent clip that loops behind your monogram instead of a still photo. Keep it brief and lightly
              compressed. If you set both a hero photo and a video, the video wins (the photo becomes its first-frame
              poster).
            </InfoTip>
          </legend>
          <FileUpload
            bucket="media"
            pathPrefix={`events/${eventId}/hero-video`}
            name="hero_video_url"
            unsavedHint="press Save music & video below"
            multiple={false}
            maxSizeMB={60}
            acceptedTypes={['video/mp4', 'video/webm', 'video/quicktime']}
            currentValue={videoRef}
            initialDisplayUrls={videoDisplay}
            variant="wide"
            label="Hero video"
            help="MP4, WebM, or MOV. Up to 60 MB. Short loops work best."
          />
        </fieldset>
        )}

        {/* E-17 (final check): with both parts locked the form posts nothing, yet Save landed on "Saved". No part to
            save → no Save. */}
        {musicGated && videoGated ? null : (
          <SubmitButton pendingLabel="Saving…" className="ab ab-brand ab-main">Save music &amp; video</SubmitButton>
        )}
      </SafeForm>
    </section>
  );
}
