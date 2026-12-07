import { notFound } from 'next/navigation';
import { PageMasthead } from '@/app/_components/page-masthead';
import { CountdownMakerLab } from './countdown-maker-lab';

/**
 * /dev/countdown-maker-lab — ⏳ THE COUNTDOWN VIDEO MAKER (the open state of /dashboard/[eventId]/memories/countdown),
 * DEV-ONLY, on drawn sample photos (a lab has no storage or session). `?photos=<n>` how many start in the grid.
 * Saving here is refused (no session) — which is how the lab walks the honest failure line and its Try again.
 */
export default async function CountdownMakerLabPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  return (
    <main className="sn-col space-y-6 py-8">
      <PageMasthead title="Countdown Video" shown />
      <CountdownMakerLab
        photos={Math.max(0, Math.min(60, Number(sp.photos ?? '12')))}
        file={sp.file ?? 'none'}
        suppliers={sp.suppliers ?? '1'}
        pot={sp.pot ?? '940'}
        real={sp.real === '1'}
        library={sp.library ?? 'read'}
      />
    </main>
  );
}
