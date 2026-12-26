import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { toolIsClosed } from '@/lib/part-closed.server';
import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { resolveProfileByEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sanitizeRolePalette } from '@/lib/mood-board';
import { paletteSwatches, sealColorFromPalette } from '@/lib/site-palette';
import { fallbackSeedFromPublicId, sanitizeWaxSealConfig } from '@/lib/wax-seal/types';
import { WaxStampMaker } from './wax-stamp-maker';
import { resolveEventMonogramSvg } from '@/lib/monogram-svg-safe';
import { PageMasthead } from '@/app/_components/page-masthead';

export const metadata = { title: 'Make your wax seal' };

type Props = { params: Promise<{ eventId: string }> };

/** Short couple monogram for the lettered die, e.g. "A & J". */
function monogramText(name: string): string {
  const parts = name
    .split(/\s*&\s*|\s+and\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);
  const a = parts[0] ?? '';
  const b = parts[1] ?? '';
  if (a && b) return `${a.charAt(0)} & ${b.charAt(0)}`.toUpperCase();
  return (name.trim().charAt(0) || '✦').toUpperCase();
}

// A few classic sealing-wax tones, so the picker is never empty even when the
// Mood Board is thin. The couple's moodboard swatches lead; their deep accent is
// the default selection.
const CLASSIC_WAX = ['#7c1c2b', '#5c2542', '#2f5043', '#1f3a5f', '#8a5a1c', '#3a3a3a'];

export default async function StampMakerPage({ params }: Props) {
  const { eventId } = await params;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (await toolIsClosed(eventId, 'invitations')) return <PartClosed part="invitations" />;

  // Same event-type backstop as the Save-the-Date index: a sub-route is its own
  // URL, so gating the parent does not gate this one.
  const profile = await resolveProfileByEvent(eventId);
  if (!surfaceEnabled(profile, 'save_the_date')) redirect(`/dashboard/${eventId}`);

  const { data: event, error: eventError } = await supabase
    .from('events')
    .select(
      'public_id, display_name, monogram_custom_svg, monogram_uploaded_svg, role_palette, wax_seal_config',
    )
    .eq('event_id', eventId)
    .maybeSingle();
  if (eventError) {
    logQueryError(
      'SaveTheDateStampPage.event',
      eventError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }

  // SEC-3: gated on read — events.monogram_* are host-writable via PostgREST.
  const markSvg = resolveEventMonogramSvg(event);

  const palette = sanitizeRolePalette(event?.role_palette);
  const defaultWaxColor = sealColorFromPalette(palette);
  const swatches = Array.from(
    new Set([defaultWaxColor, ...paletteSwatches(palette), ...CLASSIC_WAX]),
  ).slice(0, 10);
  const fallbackSeed = fallbackSeedFromPublicId(event?.public_id);
  const existing = sanitizeWaxSealConfig(event?.wax_seal_config);

  return (
    <section className="space-y-6">
      <Link
        href={`/dashboard/${eventId}/studio/save-the-date`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Back to Save the Date
      </Link>

      <PageMasthead
        title="Make your wax seal"
      />

      <WaxStampMaker
        eventId={eventId}
        markSvg={markSvg}
        monogramText={monogramText(event?.display_name ?? '')}
        defaultWaxColor={defaultWaxColor}
        swatches={swatches}
        fallbackSeed={fallbackSeed}
        existing={existing}
      />
    </section>
  );
}
