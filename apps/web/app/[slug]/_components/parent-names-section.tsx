import { parentNamesHeading, type ParentNames } from '@/lib/parent-names';

/**
 * 👪 THE PARENTS on a christening's invitation, above the entourage and under its one on/off (owner 2 Jan 2027). The names as
 * they were typed, one per line, and a long one wraps. Who reads them is decided in `page.tsx`: this only draws what it is given.
 */
export function ParentNamesSection({ parents }: { parents: ParentNames }) {
  return (
    <section data-parent-names={parents.as} className="scroll-mt-6 space-y-3 text-center">
      <h3 className="pahina-eyebrow justify-center">
        <span>{parentNamesHeading(parents)}</span>
      </h3>
      <ul className="space-y-1.5">
        {parents.names.map((name, i) => (
          <li key={i} className="break-words text-base text-ink">
            {name}
          </li>
        ))}
      </ul>
    </section>
  );
}
