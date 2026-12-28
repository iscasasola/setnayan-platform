'use client';

import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sheet } from '@/app/_components/sheet';
import { formatCount } from '@/lib/format-number';
import { useHydrated } from '@/lib/use-hydrated';
import { partFile, type PrintPart } from '@/lib/print-parts';
import { PrintSaveButton } from './print-save-button';

/** A list too long for one file: its parts, each saved by itself. The sheet stays open until every part wanted is saved. */
export function PrintPartsSheet({ parts, href, file }: { parts: readonly PrintPart[]; href: string; file: string }) {
  const headId = useId();
  const [open, setOpen] = useState(true);
  const hydrated = useHydrated();
  if (!open || !hydrated) return null;
  // Above the Maker's own layer, as Pick guests is (`print-guest-sheet.tsx`).
  return createPortal(
    <div data-print-parts-layer="" className="relative z-[96]">
      <Sheet open onClose={() => setOpen(false)} labelledById={headId}>
        <div data-print-parts="" className="flex max-h-[80dvh] min-h-0 flex-col">
          <h2 id={headId} className="pl-5 pr-16 pt-4 font-display text-sn-2xl text-ink">
            Save in {formatCount(parts.length)} parts
          </h2>
          <p className="pb-2 pl-5 pr-16 pt-1 text-sm text-ink/70">Your list is too long for one file. Save each part; together they hold everyone.</p>
          <ul className="min-h-0 flex-1 divide-y divide-ink/10 overflow-y-auto overscroll-contain px-5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {parts.map((part, i) => {
              const one = partFile({ href, file }, part, i, parts.length);
              return (
                <li key={part.query} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3" data-print-part={i + 1}>
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="block text-sm font-medium text-ink">{part.label}</span>
                    {part.names ? <span className="block break-words text-sm text-ink/70">{part.names}</span> : null}
                  </span>
                  <PrintSaveButton href={one.href} file={one.file} variant="action" label="Save" />
                </li>
              );
            })}
          </ul>
        </div>
      </Sheet>
    </div>,
    document.body,
  );
}
