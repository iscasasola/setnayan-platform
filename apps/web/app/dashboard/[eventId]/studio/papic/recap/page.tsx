import { publicEventPath } from '@/lib/public-event-url';
import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft,
  Sparkles,
  Globe,
  Lock,
  ExternalLink,
  ImageIcon,
  ShieldCheck,
  Megaphone,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { SubmitButton } from '@/app/_components/submit-button';
import { ShareButtons } from '@/app/realstories/_components/share-buttons';
import { loadRecapCoupleSummary } from '@/lib/auto-recap';
import { getDriveOAuthConfig } from '@/lib/papic-drive';
import { publishRecap, unpublishRecap } from './actions';
import { readMagazineCard } from '../_components/magazine-card';
import { RecapDriveNudge } from './_components/recap-drive-nudge';
import { RecapSocialFeatureToggle } from './_components/recap-social-feature-toggle';
import { GuestPhoneReview, PublishRecapForm } from './_components/guest-phone-review';
import { readWaitingPhoneUploads } from '@/lib/papic-phone-uploads.server';
import { PageMasthead } from '@/app/_components/page-masthead';
import { formatCount } from '@/lib/format-number';

import { InfoTip } from '@/app/_components/info-tip';
// Iteration 0012 Papic — Auto-Recap (couple-side management surface).
//
// The recap is FREE and assembled automatically. This surface lets the couple
// turn the PUBLIC page on/off and shows exactly what publishing exposes (only
// public-safe content), so the privacy trade is never a surprise. The couple's
// full, unblurred set lives in the separate Kwento Magazine (linked here).

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/$/, '');

export default async function CoupleRecapPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams?: Promise<{ recap?: string }>;
}) {
  const { eventId } = await params;
  // P-05 · the publish / make-private actions come back here with `?recap=…-failed` when the write was refused.
  const recapFlag = (await searchParams)?.recap;
  const recapFailedLine =
    recapFlag === 'publish-failed'
      ? "Couldn't publish your recap. Nothing changed — try again."
      : recapFlag === 'private-failed'
        ? "Couldn't make your recap private. It is still public — try again."
        : null;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const { data: event } = await supabase
    .from('events')
    .select('event_id, display_name, recap_social_optout_at')
    .eq('event_id', eventId)
    .maybeSingle();
  if (!event) notFound();
  const { data: membership } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership || membership.member_type !== 'couple') {
    redirect(`/dashboard/${eventId}`);
  }

  const [summary, magazine] = await Promise.all([loadRecapCoupleSummary(eventId), readMagazineCard(eventId)]);
  // 📲 Guests' phone photos still waiting for the couple's check (guest upload v2). Null = unread — said, never "none".
  const phoneWaiting = await readWaitingPhoneUploads(eventId);
  const isPublished = summary.status === 'published';
  const publicUrl = summary.slug ? `${SITE_URL}${publicEventPath(summary.slug)}/recap` : null;
  const shareImage = summary.slug ? `${SITE_URL}/api/og/recap/${summary.slug}` : undefined;

  // "Save the originals to Drive" nudge — only when the recap has real content,
  // no Drive is connected yet, and Drive OAuth is live. The recap is the
  // strongest emotional point of need; connecting here writes the one per-event
  // grant (provider='drive') that also covers Photo Delivery + Papic storage.
  const recapHasContent =
    summary.privatePhotos > 0 || summary.approvedKwentos > 0;
  //
  // ⚠ THE NUDGE IS DRIVEN BY AN ABSENCE, WHICH IS THE ONE THING A REFUSED READ
  // ⚠ ALSO LOOKS LIKE. Supabase RESOLVES with { error } rather than throwing,
  // ⚠ so a refusal made `!recapDriveGrant` true and told a couple who HAD
  // ⚠ connected their Drive to go and connect it. Nag only on a measured no.
  const { data: recapDriveGrant, error: recapDriveGrantError } = await supabase
    .from('oauth_grants')
    .select('grant_id')
    .eq('event_id', eventId)
    .eq('provider', 'drive')
    .is('revoked_at', null)
    .maybeSingle();
  if (recapDriveGrantError) {
    logQueryError(
      'PapicRecapPage.driveGrant',
      recapDriveGrantError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const driveGrantMeasured = !recapDriveGrantError;
  const showDriveNudge =
    recapHasContent &&
    driveGrantMeasured &&
    !recapDriveGrant &&
    (await getDriveOAuthConfig()).ready;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        href={`/dashboard/${eventId}/memories`}
        className="inline-flex items-center gap-1.5 text-sm text-ink/70 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={2} />
        Back to Memories
      </Link>

      <PageMasthead
        title="Your Recap"
      />
      <div className="mt-3 space-y-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-terracotta/10 text-terracotta">
          <Sparkles aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </span>
      </div>

      {/* What's in your recap */}
      <section className="border-t border-ink/10 bg-surface py-5 sm:p-6">
        <h2 className="text-base font-semibold text-ink">What&rsquo;s in your recap</h2>
        {summary.unreadable ? (
          /* 🔌 A refused count is never "0 photos" (reads-are-honest, 2026-11-02 audit #18). */
          <ReadRefusedNotice what="what is in your recap" className="mt-3" />
        ) : (
          <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
            <Stat n={summary.privatePhotos} one="photo" many="photos" />
            <Stat n={summary.approvedKwentos} one="message" many="messages" />
            <Stat n={summary.guests} one="guest" many="guests" />
          </dl>
        )}
      </section>

      {/* 📲 From your guests' phones — the couple's check before it goes public (guest upload v2). */}
      {phoneWaiting === null ? (
        <ReadRefusedNotice what="the photos your guests added from their phones" />
      ) : phoneWaiting.length > 0 ? (
        <GuestPhoneReview eventId={eventId} waiting={phoneWaiting} />
      ) : null}

      {/* Publish state */}
      <section className="border-t border-ink/10 bg-surface py-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              isPublished ? 'bg-success-100 text-success-700' : 'bg-ink/5 text-ink/70'
            }`}
          >
            {isPublished ? (
              <Globe aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            ) : (
              <Lock aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-ink">
              {isPublished ? 'Your recap is public' : 'Your recap is private'}
            </h2>
            <p className="mt-1 text-sm text-ink/70">
              {isPublished
                ? 'Anyone with the link can view it. You can take it down anytime.'
                : 'Only you can see this page until you publish it.'}
            </p>

            {isPublished && publicUrl ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  href={`/${summary.slug}/recap`}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-terracotta underline-offset-4 hover:underline"
                >
                  View public recap
                  <ExternalLink aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Link>
                <ShareButtons
                  url={publicUrl}
                  title={`${event.display_name} — the day, in our words. Our Setnayan recap.`}
                  image={shareImage}
                />
              </div>
            ) : null}

            {recapFailedLine ? (
              <p role="alert" className="mt-3 text-sm text-danger-600">
                {recapFailedLine}
              </p>
            ) : null}

            {!isPublished ? (
              <PublishRecapForm eventId={eventId} action={publishRecap} unchecked={phoneWaiting?.length ?? 0} />
            ) : (
            <form
              action={unpublishRecap}
              className="mt-4"
            >
              <input type="hidden" name="eventId" value={eventId} />
              <SubmitButton
                pendingLabel={isPublished ? 'Taking down…' : 'Publishing…'}
                className={`inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-sm font-medium ${
                  isPublished
                    ? 'border border-ink/15 bg-cream text-ink/75 hover:border-ink/30'
                    : 'bg-mulberry text-cream hover:bg-mulberry-600'
                }`}
              >
                {isPublished ? (
                  <>
                    <Lock aria-hidden className="h-4 w-4" strokeWidth={2} />
                    Make it private
                  </>
                ) : (
                  <>
                    <Globe aria-hidden className="h-4 w-4" strokeWidth={2} />
                    Publish my recap
                  </>
                )}
              </SubmitButton>
            </form>
            )}
          </div>
        </div>
      </section>

      {/* Featuring on Setnayan's own socials — the couple's opt-out (#2) */}
      <section className="border-t border-ink/10 bg-surface py-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-terracotta/10 text-terracotta">
            <Megaphone aria-hidden className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-ink">Featuring on Setnayan&rsquo;s socials</h2>
            <InfoTip labelAs="p" label="Sometimes we love to share a couple&rsquo;s recap on Setnayan&rsquo;s own Facebook and Instagram." labelClassName="text-sm text-ink/70" className="mt-1 mb-3" align="start">
              It&rsquo;s on by default — but it&rsquo;s always your call.
            </InfoTip>
            <RecapSocialFeatureToggle
              eventId={eventId}
              allowed={!event.recap_social_optout_at}
            />
          </div>
        </div>
      </section>

      {showDriveNudge ? (
        <RecapDriveNudge
          eventId={eventId}
          connectHref={`/api/oauth/drive/start?event_id=${eventId}`}
        />
      ) : null}

      {/* Privacy explainer — plain English */}
      <section className="border-t border-ink/10 border-gold/30 bg-gold/5 py-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <ShieldCheck aria-hidden className="h-4.5 w-4.5 text-gold" strokeWidth={2} />
          What the public page shows
        </h2>
        <p className="mt-2 text-sm text-ink/70">
          To keep your guests safe, the public recap is more careful than your private keepsake. It
          shows only:
        </p>
        <ul className="mt-2 space-y-1.5 text-sm text-ink/70">
          <li>
            • The <strong>{formatCount(summary.publicPhotos)}</strong>{' '}
            {summary.publicPhotos === 1 ? 'photo' : 'photos'} that are safe to share — the ones you
            curated, plus any privacy-screened, face-blurred Memory lane photos.
          </li>
          <li>
            • The <strong>{formatCount(summary.publicVoices)}</strong> guest{' '}
            {summary.publicVoices === 1 ? 'message' : 'messages'} you approved to Memory lane.
          </li>
          <li>• Your love story and the milestones you wrote.</li>
        </ul>
        <InfoTip labelAs="p" label="Your full, unblurred photos and every guest message stay private" labelClassName="text-xs text-ink/70" className="mt-3" align="start">
          they live in your
          keepsake magazine, just for the two of you.
        </InfoTip>
      </section>

      {/* The private keepsake: a PDF drawn when it is asked for, so a plain link (a `Link` had the whole file drawn just
          by being on screen, sweep 30 Dec 2026), and none before the first photo — as `MagazineCard` on Memories. */}
      {magazine.photos === 0 ? null : (
        <a
          href={`/dashboard/${eventId}/studio/papic/magazine`}
          className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-surface p-5 hover:border-terracotta/40"
        >
          <ImageIcon aria-hidden className="h-5 w-5 shrink-0 text-terracotta" strokeWidth={1.75} />
          <span className="flex-1">
            <span className="block text-sm font-semibold text-ink">Your keepsake magazine</span>
            <span className="block text-sm text-ink/70">
              The full, private edition — every photo unblurred. Para sa inyo lang.
            </span>
          </span>
          <ExternalLink aria-hidden className="h-4 w-4 text-ink/70" strokeWidth={1.75} />
        </a>
      )}
    </div>
  );
}

/** N-11 (final check): "1 PHOTOS" — the label follows the count. A count that is not known draws "—", never 0. */
function Stat({ n, one, many }: { n: number | null; one: string; many: string }) {
  return (
    <div>
      <dd className="font-display text-2xl text-mulberry">{n === null ? '—' : formatCount(n)}</dd>
      <dt className="text-[12px] uppercase tracking-[0.18em] text-ink/70">{n === 1 ? one : many}</dt>
    </div>
  );
}
