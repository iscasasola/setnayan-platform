'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { SHEET_LABEL } from './sheet-label';

/**
 * 🪟 THE GROUPS OF A POP-UP — told apart by SPACE, not by letter-spaced capitals (owner 8 Dec 2026, on the guests' Show &
 * sort: *"this pop up is not simplified?"* · *"then the rest for users, event dashboard and supplier dashboard"*; the
 * controller's look rule 2). Extracted from the Show & sort frame (`show-sort-sheet.tsx`, PR 1), so every sheet draws its
 * groups the same way:
 *
 *   · `SheetGroups` holds the sheet's content and COUNTS its groups (before paint);
 *   · `SheetGroup` is one group's start: with 3 groups or fewer, a 24 px gap (the name kept for a screen reader; the
 *     first group none); with `SHEET_HEADS_FROM` or more, a small normal-case heading (`SHEET_LABEL`).
 *   · `SHEET_LABEL` is also the ONE look for a label that names a value inside a pop-up ("What they're serving") —
 *     never tracked capitals, never a monospace eyebrow.
 *
 * 🔒 app/_components/a-row-in-a-pop-up-explains-once.test.ts
 */

/** From this many groups in one pop-up, a group's name is SHOWN (a small normal-case heading); below it, a gap. */
export const SHEET_HEADS_FROM = 4;

/** A small normal-case label inside a pop-up — its one home is `sheet-label.ts` (a server component can read it there). */
export { SHEET_LABEL };

const Heads = createContext(false);

/** The pop-up's content: it counts its `SheetGroup`s from what is drawn (a group can come and go) and tells them. */
export function SheetGroups({ children, className = '', attrs }: { children: ReactNode; className?: string; attrs?: Readonly<Record<`data-${string}`, string>> }) {
  const box = useRef<HTMLDivElement>(null);
  const [heads, setHeads] = useState(false);
  useLayoutEffect(() => {
    const many = (box.current?.querySelectorAll('[data-sheet-group]').length ?? 0) >= SHEET_HEADS_FROM;
    if (many !== heads) setHeads(many);
  });
  return (
    <div ref={box} {...attrs} className={className}>
      <Heads.Provider value={heads}>{children}</Heads.Provider>
    </div>
  );
}

/**
 * One group's start. The next element loses its top rule (`[&+*]:!border-t-0`): the gap is the separation.
 * `attrs` carries a screen's own `data-*` mark (Show & sort's `data-filter-topic`).
 */
export function SheetGroup({ name, first = false, attrs }: { name: string; first?: boolean; attrs?: Readonly<Record<`data-${string}`, string>> }) {
  const heads = useContext(Heads);
  if (heads) {
    return (
      <p {...attrs} data-sheet-group={name} className={`${first ? 'pt-1' : 'pt-6'} pb-1 ${SHEET_LABEL} [&+*]:!border-t-0`}>
        {name}
      </p>
    );
  }
  return (
    <div {...attrs} data-sheet-group={name} data-sheet-group-gap="" className={`${first ? '' : 'h-6'} [&+*]:!border-t-0`}>
      <span className="sr-only">{name}</span>
    </div>
  );
}
