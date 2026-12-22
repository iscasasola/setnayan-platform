/**
 * /dev/bag-maker-lab — the Bag Maker on fixture data: no sign-in, no database. DEV-ONLY: production builds never compile
 * it (`the-lab-never-ships.test.ts`, and the `/dev` layout's own gate).
 *
 *   ?view=designer                       the designer as Admin › Studio › Makers opens it (a sample shop, every pick; Send is off)
 *       &shape=envelope|box|frame|pouch|wristlet|halfmoon|tophandle|bucket|crossbody   start on that shape
 *       &dress=1                         start dressed: roses, initials, pearls (so the details show in a walkthrough)
 *       &look=hand|open                  start in a hand, or open (the same as pressing the chip)
 *   ?view=mood                           the designer with a sample Mood Board, a sample gown to match and a monogram
 *   ?view=failed                         the designer when the shop's offer could not be read
 *   ?view=figure&shape=…&look=stand|hand|open|copies&dress=1   one bag in 3D, filling the screen (for close looks)
 *
 * No amount is shown anywhere: a bag design carries no price.
 */
import { notFound } from 'next/navigation';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function BagMakerLabPage(props: Props) {
  if (process.env.NODE_ENV === 'production') notFound();
  else {
    const { default: Lab } = await import('./lab');
    const sp = await props.searchParams;
    const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
    return <Lab view={one('view') ?? 'designer'} shape={one('shape')} look={one('look')} dress={one('dress') === '1'} />;
  }
}
