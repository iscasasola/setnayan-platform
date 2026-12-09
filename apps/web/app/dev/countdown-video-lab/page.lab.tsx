import { notFound } from 'next/navigation';
import { PageMasthead } from '@/app/_components/page-masthead';
import { CountdownVideoLab } from './countdown-video-lab';

/**
 * /dev/countdown-video-lab — ⏳ THE EVENT ULTRA COUNTDOWN VIDEO's renderer (lib/countdown-video-painter.ts on
 * lib/reel-render.ts `renderPaintedVideo`), DEV-ONLY, on 60 drawn sample photos (no storage here).
 * `?shape=16:9|4:3|9:16` · `?t=<seconds>` the frame to show · `?caption=` the couple's line · `?motif=%23RRGGBB`.
 * "Make the MP4" encodes the real file in this browser (H.264 only — no webm fallback).
 */
export default async function CountdownVideoLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col gap-4 bg-cream px-4 py-6">
      <PageMasthead title="Countdown video lab" />
      <CountdownVideoLab
        shape={sp.shape ?? '16:9'}
        t={Number(sp.t ?? '12')}
        caption={sp.caption ?? 'before we begin'}
        motif={sp.motif ?? null}
        photos={Number(sp.photos ?? '60')}
        seconds={sp.seconds ? Number(sp.seconds) : null}
      />
    </main>
  );
}
