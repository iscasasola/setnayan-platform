import { redirectUnlessEventKeepsRetired } from '@/lib/retired-products.server';
import { eventRowOnce } from '@/lib/event-row-once';
import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Music, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  findPatiktokTemplate,
  type PatiktokTemplate,
} from '@/lib/patiktok';
import { RenderForm, type MusicTrackOption } from '../_components/render-form';
import { PageMasthead } from '@/app/_components/page-masthead';

import { InfoTip } from '@/app/_components/info-tip';
type Props = {
  params: Promise<{ eventId: string; templateId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { templateId } = await params;
  const t = findPatiktokTemplate(templateId);
  return {
    title: t ? `${t.name} · Patiktok · Setnayan` : 'Patiktok · Setnayan',
  };
}

export default async function PatiktokTemplateDetail({ params }: Props) {
  const { eventId, templateId } = await params;
  const template = findPatiktokTemplate(templateId);
  if (!template) notFound();

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // 🪦 RETIRED (owner 2026-11-20) — an event that does not already have it goes to its dashboard.
  await redirectUnlessEventKeepsRetired(eventId, 'PATIKTOK_COMPILER');

  const { data: event, error: eventError } = await eventRowOnce(supabase, eventId, 'display_name', () =>
      supabase
    .from('events')
    .select('display_name')
    .eq('event_id', eventId)
    .maybeSingle());
  if (eventError) {
    logQueryError(
      'PatiktokTemplatePage.event',
      eventError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }

  const { data: tracksRaw, error: tracksRawError } = await supabase
    .from('reel_music_tracks')
    .select('track_slug, category, display_name, bpm, duration_sec')
    .eq('is_active', true)
    .order('category', { ascending: true })
    .order('display_name', { ascending: true });
  if (tracksRawError) {
    logQueryError(
      'PatiktokTemplatePage.musicTracks',
      tracksRawError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const musicTracks = (tracksRaw ?? []) as MusicTrackOption[];

  return (
    <section className="space-y-6">
      <Link
        href={`/dashboard/${eventId}/studio/patiktok`}
        className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Back to templates
      </Link>

      <PageMasthead
        titleNode={
          <>
            {template.name}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,360px)_1fr]">
        <div className="space-y-3">
          <Preview
            template={template}
            coupleName={event?.display_name ?? ''}
          />
          <p className="text-center text-[12px] uppercase tracking-[0.2em] text-ink/70">
            9:16 · 1080×1920 · {template.defaultDurationSec}s default
          </p>
        </div>

        <div className="space-y-5">
          <section className="border-t border-ink/10 space-y-3 py-5">
            <h2 className="text-lg font-semibold tracking-tight">
              Render this reel
            </h2>
            <InfoTip labelAs="p" label="Pick the mimic duration" labelClassName="text-sm text-ink/70" align="start">
              guests will perform for this length on
              the X-mark. We&rsquo;ll auto-trim each clip to beat sync during
              compilation.
            </InfoTip>
            <RenderForm
              eventId={eventId}
              templateSlug={template.slug}
              templateName={template.name}
              defaultDurationSec={template.defaultDurationSec}
              musicTracks={musicTracks}
            />
          </section>

          <section className="border-t border-ink/10 space-y-3 py-5">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Music aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
              Paired music
            </h2>
            <InfoTip labelAs="p" label="Pick from Setnayan-owned AI-generated tracks above" labelNode={<>Pick from {musicTracks.length} Setnayan-owned AI-generated tracks above</>} labelClassName="text-sm text-ink/70" align="start">
              grouped by Bridgerton · Pop · Hip-hop · Jazz · Acoustic ·
              Filipino Pop. Music loops seamlessly across the full compilation —
              no per-clip restart.
            </InfoTip>
            <p className="text-xs text-ink/70">
              Leaving the dropdown on <span className="font-semibold">Auto-pick</span>{' '}
              lets the render worker choose a track that matches this
              template&rsquo;s vibe.
            </p>
          </section>

          <section className="border-t border-ink/10 space-y-3 py-5">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Sparkles aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
              What ships in the Station Pack
            </h2>
            <ul className="ml-4 list-disc space-y-1 text-sm text-ink/70">
              {/* "Physical X-mark floor sticker (… vinyl, shipped …)" was listed here on a retired
                  product with nothing behind it (owner, Phase 8 Q44, 8 Dec 2026). */}
              <li>Companion signage card explaining the mimic flow</li>
              {/* "Printable booth-operator QR" was listed here — no such print is
                  built (TODO(0017-phase4.2) on the booth page). Audit 2026-09-29. */}
              <li>9:16 vertical compilation export, 1080p (or 4K with the 4K Upgrade)</li>
              <li>Downloadable MP4 backup with Setnayan-owned music</li>
            </ul>
          </section>
        </div>
      </div>
    </section>
  );
}

function Preview({
  template,
  coupleName,
}: {
  template: PatiktokTemplate;
  coupleName: string;
}) {
  const [bg, accent1, accent2, dark] = template.palette;
  const display = coupleName.length > 0 ? coupleName : 'Your name & Their name';
  return (
    <div
      aria-hidden
      className="border-t border-ink/10 relative mx-auto flex w-full max-w-[360px] aspect-[9/16] items-center justify-center overflow-hidden pt-4"
      style={{ backgroundColor: bg }}
    >
      <div
        className="absolute inset-x-0 top-0 h-2"
        style={{ backgroundColor: accent1 }}
      />
      <div
        className="absolute inset-x-0 bottom-0 flex h-3 items-stretch"
        style={{ backgroundColor: dark }}
      >
        <span className="block flex-1" style={{ backgroundColor: accent1 }} />
        <span className="block flex-1" style={{ backgroundColor: accent2 }} />
        <span className="block flex-1" style={{ backgroundColor: dark }} />
        <span className="block flex-1" style={{ backgroundColor: bg }} />
      </div>
      <div className="flex flex-col items-center gap-3 px-6 text-center">
        <p
          className="text-[12px] uppercase tracking-[0.3em]"
          style={{ color: dark }}
        >
          Patiktok · 9:16
        </p>
        <p
          className={`text-3xl tracking-tight ${template.fontClass}`}
          style={{ color: dark }}
        >
          {display}
        </p>
        <span
          className="inline-block h-px w-16"
          style={{ backgroundColor: accent2 }}
        />
        <p
          className="text-[12px] uppercase tracking-[0.25em]"
          style={{ color: accent2 }}
        >
          {template.name}
        </p>
        <p
          className="mt-4 text-[12px] uppercase tracking-[0.2em]"
          style={{ color: dark, opacity: 0.55 }}
        >
          Live preview opens on booth night
        </p>
      </div>
    </div>
  );
}
