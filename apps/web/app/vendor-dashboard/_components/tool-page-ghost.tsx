import type { ReactNode } from 'react';
import { Ghost, Screen, Sk, SkCircle } from '@/components/skeletons';
import { BackWhenNotRisen } from './back-when-not-risen';
import { ToolPinRow } from './panel-name';

/**
 * 👻 A SUPPLIER TOOL PAGE WHILE IT READS — the shape `ToolPage` + `ToolPin` + rows draw (`./tool-page.tsx`), built only
 * from the one skeleton system (`@/components/skeletons`). Phase 8 · Supplier 1 (8 Dec 2026): the Shop tab got its own
 * loading face, so each page under it needs its own loading too, or it would inherit that face.
 *
 *   · `ToolPageGhost` — the same column as `ToolPage` (`tab:max-w-3xl`), wrapped in the one <Screen> (aria-busy).
 *   · `ToolPinGhost`  — the pinned row: the round ‹ and the title. A title the page always draws is KNOWN and shows at
 *                       once; a title read from data (a code's name) is a grey block. `sub` the same.
 *   · `ToolRowsGhost` — one frame of rows: the row icon, then a known title (or grey) and a grey line.
 *
 * Nothing here is pressable: a loading screen has nothing to press.
 */
export function ToolPageGhost({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full tab:max-w-3xl px-4 pb-16 sm:px-6" data-tool-page-ghost={name}>
      <Screen label={label} className="space-y-0">
        {children}
      </Screen>
    </div>
  );
}

export function ToolPinGhost({ title, sub }: { title?: string | null; sub?: string | boolean | null }) {
  // As `ToolPin` does: the back and the title only when not risen, and inside a supplier panel a row that only repeats
  // the panel's name steps aside (`panel-name.tsx`), so the Ghost never draws what the page will not.
  const row = (
    <ToolPinRow ghost title={title ?? ''} whole={!sub} className="mb-1 pb-2.5 pt-0.5">
      <div className="flex min-h-12 items-center gap-2.5">
        <BackWhenNotRisen>
          <SkCircle size="h-10 w-10 tab:hidden" />
          <Sk className="hidden h-4 w-12 rounded tab:block" />
          <Ghost
            known={title}
            className="h-7 w-44 max-w-full rounded-md"
            textClassName="min-w-0 flex-1 text-sn-3xl font-bold leading-tight text-ink"
          />
        </BackWhenNotRisen>
      </div>
      {sub ? (
        <div className="mt-0.5">
          <Ghost known={typeof sub === 'string' ? sub : null} className="h-3.5 w-56 max-w-full rounded" textClassName="text-sn-base text-[color:var(--m-slate-2)]" />
        </div>
      ) : null}
    </ToolPinRow>
  );
  return sub ? row : <BackWhenNotRisen>{row}</BackWhenNotRisen>;
}

export type ToolRowGhost = { title?: string | null; line?: string | null };

export function ToolRowsGhost({ rows, label }: { rows: readonly ToolRowGhost[]; label?: string | null }) {
  return (
    <section className="mt-[18px]" data-tool-rows-ghost="">
      {label !== undefined ? (
        <div className="mb-2 flex min-h-9 items-center">
          <Ghost known={label} className="h-4 w-28 rounded" textClassName="text-sn-lg font-bold text-ink" />
        </div>
      ) : null}
      <div className="sn-frame sn-frame-flush px-4">
        {rows.map((r, i) => (
          <div key={i} className="flex min-h-16 items-center gap-3 border-t border-[color:var(--m-line)] py-3 first:border-t-0">
            <SkCircle size="h-9 w-9" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Ghost known={r.title} className="h-4 w-2/5 rounded" textClassName="text-sn-lg font-medium leading-tight text-ink" />
              <Ghost known={r.line} className="h-3 w-3/5 rounded" textClassName="text-sn-md text-[color:var(--m-slate-2)]" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
