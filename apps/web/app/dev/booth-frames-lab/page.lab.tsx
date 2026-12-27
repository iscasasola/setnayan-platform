/**
 * /dev/booth-frames-lab — the photobooth's four frames on fixture words and photos: no sign-in, no database. DEV-ONLY:
 * production builds never compile it (the `/dev` layout's own gate, and the first line below).
 *
 *   ?case=approved     the approved drawing's words (specs prototypes/photobooth_prints_and_shots_2026-12-27)
 *   ?case=long         long couple and shop names, a long page address
 *   ?case=bare         no logo, no monogram, no story link
 *   ?case=part         a strip with one pose taken, and a logo that does not load
 *   ?case=cine         a Cine photo, its black bars dropped
 *   ?case=foreign     a logo another host will not share (serve any picture on :3492)
 *   &frame=garden|evening|capiz|black_tie   one frame only · &scale=0.4   a preview's size
 */
import { notFound } from 'next/navigation';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function BoothFramesLabPage(props: Props) {
  if (process.env.NODE_ENV === 'production') notFound();
  else {
    const { default: Lab } = await import('./lab');
    const sp = await props.searchParams;
    const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
    return <Lab which={one('case') ?? 'approved'} frame={one('frame')} scale={Number(one('scale')) || 1} />;
  }
}
