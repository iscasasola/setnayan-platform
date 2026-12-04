'use client';

import type { ReactNode } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { actionButtonClass } from '@/components/action-button';
import { PickMenu, type PickOption } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';

/**
 * account-list-top.tsx — THE TOP ROW OF MY HOME'S PAGES (owner 2 Dec 2026, "yes to all 10" answer 8 — DECISION_LOG
 * 2026-12-02 "MY HOME SIMPLER: YES TO ALL 10" and "MY HOME SIMPLER DRAWING APPROVED"; drawing
 * `prototypes/my_home_simpler_2026-12-02/` frame 7, `.yhead`):
 *
 *   YOUR NAME              (the small mono line)
 *   Title  N counted ······ [sliders] [⚙]
 *
 * It replaces, on People and Memories, the old v3 profile head (photo, pens, @handle) and the "People ▾" / "Memories ▾"
 * section picker: the bar below is how you move between Home's pages now, so the page only names itself, says its one
 * count, and keeps its two tools — the sliders (how the list is cut: the page's shipped view list, one `PickMenu`) and
 * its ⚙. The serif is the shipped Cormorant Garamond (`--font-editorial-display`, as on the account sheet), as drawn.
 * 🔒 app/dashboard/(account)/my-home-pages-lose-the-old-head.test.ts
 */
export function AccountListTop({
  who,
  title,
  summary = null,
  tools,
  data,
}: {
  /** The person's name, drawn small above the title. null = not read — the line is left out, never "You". */
  who: string | null;
  title: string;
  /** The one count beside the title ("6 connected") — the page's own measured words, or a "couldn’t count". */
  summary?: ReactNode;
  /** The sliders and the ⚙, in that order. */
  tools: ReactNode;
  data: string;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl pb-2 pt-3" data-list-top={data}>
      {who ? (
        <p className="truncate font-mono text-sn-xs uppercase tracking-[0.14em] text-ink/70" data-list-top-who="">
          {who}
        </p>
      ) : null}
      <div className="flex min-h-11 items-center gap-2">
        <h1 className="font-[family-name:var(--font-editorial-display)] text-sn-title font-semibold text-ink">{title}</h1>
        <span className="mr-auto flex min-w-0 items-center self-end overflow-hidden text-sn-md text-ink/60" data-list-top-count="">
          {summary}
        </span>
        {tools}
      </div>
    </div>
  );
}

/** The sliders: the page's own view list, opened from one round 44-px button (the drawing's `.rb.q`). */
export function ListSliders({
  label,
  value,
  options,
  onPick,
  dataAttr,
}: {
  label: string;
  value: string | null;
  options: readonly PickOption[];
  onPick: (key: string) => void;
  dataAttr: string;
}) {
  return (
    <span data-pick="" className="inline-flex shrink-0">
      <PickMenu
        label={label}
        value={value}
        options={options}
        onPick={onPick}
        dataAttr={dataAttr}
        className={actionButtonClass('neutral', { iconOnly: true })}
        trigger={<SlidersHorizontal aria-hidden className="h-5 w-5" strokeWidth={1.9} />}
      />
    </span>
  );
}
