/**
 * /dev/shoe-maker-lab — the Shoe Maker on fixture data: no sign-in, no database. DEV-ONLY: production builds never
 * compile it (`the-lab-never-ships.test.ts`).
 *
 *   ?view=designer            the designer as Admin › Studio › Makers opens it (no send: the last button is Done)
 *   ?view=designer&for=groom  the same, starting from another wearer (bride · groom · entourage · flower_girl · ring_bearer)
 *   ?view=send                the designer with a Send that goes across  ·  &fail=1: a Send that does not
 *   ?view=mood                the designer with a sample Mood Board's colours first
 *   ?view=figures             the ONE drawing: every type at every heel it takes, then each material, strap and embellishment
 *
 * No amount is shown anywhere: a shoe design carries no price.
 */
import { notFound } from 'next/navigation';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ShoeMakerLabPage(props: Props) {
  if (process.env.NODE_ENV === 'production') notFound();
  else {
    const { default: Lab } = await import('./lab');
    const sp = await props.searchParams;
    const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : null);
    return <Lab view={one('view') ?? 'designer'} fail={one('fail') === '1'} wearer={one('for') ?? 'bride'} />;
  }
}
