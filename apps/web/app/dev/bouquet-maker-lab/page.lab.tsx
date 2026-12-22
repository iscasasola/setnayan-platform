/**
 * /dev/bouquet-maker-lab — the Bouquet Maker (phase B1) on fixture data: no sign-in, no database. DEV-ONLY: production
 * builds never compile it (`the-lab-never-ships.test.ts`, and the `/dev` layout's own gate).
 *
 *   ?view=designer                       the designer as Admin › Studio › Makers opens it (the sample florist, the sample
 *                                        library; Send is off, nothing is saved)
 *       &shape=round|cascade|garden|posy|sheaf|bout   start on that shape
 *       &look=hand|copies                start in a hand, or with two sample copies beside the bride's
 *       &logo=https://…                  the florist's own logo (through `makerShopLogoUrl`, as a shop's would be)
 *   ?view=figure&shape=…&look=stand|hand|copies   one bouquet in 3D, filling the screen (for close looks)
 *   ?view=setup                          the florist's shop setup page (B2) on the fresh library, Save off
 *       &look=locked                     as a shop that does not hold the maker sees it (not on sale yet)
 *
 * No amount is shown anywhere: a bouquet design carries no price.
 */
import { notFound } from 'next/navigation';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function BouquetMakerLabPage(props: Props) {
  if (process.env.NODE_ENV === 'production') notFound();
  else {
    const { default: Lab } = await import('./lab');
    const sp = await props.searchParams;
    const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
    return <Lab view={one('view') ?? 'designer'} shape={one('shape')} look={one('look')} logo={one('logo')} />;
  }
}
