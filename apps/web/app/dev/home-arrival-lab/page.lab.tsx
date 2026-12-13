import { notFound } from 'next/navigation';
import { LabHomePage } from '../arrival-lab/shell';
import type { HomeSeg } from '@/lib/home-segments';

/** Home at `?seg=`: a server read per section, as `app/(hub)/dashboard/page.tsx` does (its reads take ~0.4 s here). */
export default async function HomeArrivalLab({ searchParams }: { searchParams: Promise<{ seg?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { seg } = await searchParams;
  await new Promise((r) => setTimeout(r, 400));
  const s: HomeSeg = seg === 'people' || seg === 'memories' ? seg : 'events';
  return <LabHomePage seg={s} />;
}
