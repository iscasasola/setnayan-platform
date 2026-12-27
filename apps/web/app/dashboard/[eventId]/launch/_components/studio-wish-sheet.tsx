'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Sheet } from '@/app/_components/sheet';

/**
 * 🎁 THE WISH LIST'S ONE SHEET, and the three class strings its sheets share —
 * lifted out of `studio-wish-list.tsx` (2026-10-08, wish list 5/5) so the gift
 * sheets in `studio-wish-gifts.tsx` open in the very same one, not a copy.
 *
 * The Schedule's sheet, portalled to <body> and lifted over the Maker's bars (as
 * Love Story's add sheet): a title, an optional pill beside it, then the body.
 */

export const FIELD =
  'mt-1.5 min-h-11 w-full scroll-mb-24 rounded-md border border-ink/15 bg-raised px-3 py-2 text-[15px] text-ink placeholder:text-ink/45 focus:border-ink/40 focus:outline-none';
export const LABEL = 'flex items-center justify-between gap-2 text-[13px] text-ink/70';
export const FOOT = 'grid grid-cols-2 gap-2 px-5 py-3';

export function WishSheet({ title, titleId, pill, onClose, refused, foot, children }: {
  title: string;
  titleId: string;
  pill?: ReactNode;
  onClose: () => void;
  /** Why the last press was refused. It stands in the foot with the buttons: under a long sheet's fields nobody saw it. */
  refused?: ReactNode;
  /** The sheet's buttons, in its own foot: never scrolled away, and nothing shows through under them. */
  foot: ReactNode;
  children: ReactNode;
}) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div data-wish-sheet="" className="relative z-[90]">
      <Sheet open onClose={onClose} labelledById={titleId} wide rise foot={
        <>
          {refused ? (
            <p role="alert" data-wish-refused="" className="px-5 pt-2 text-sn-base text-terracotta-700">
              {refused}
            </p>
          ) : null}
          {foot}
        </>
      }>
        <div className="px-5 pb-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-10">
            <h3 id={titleId} className="text-xl font-semibold leading-tight text-ink">
              {title}
            </h3>
            {pill}
          </div>
          {children}
        </div>
      </Sheet>
    </div>,
    document.body,
  );
}
