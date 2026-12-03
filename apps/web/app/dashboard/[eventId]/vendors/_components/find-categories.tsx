'use client';

/**
 * FIND'S CATEGORIES, MADE SMALL (owner 3 Dec 2026: *"when they pick categories there are so many categories in our
 * list"* → *"Yes, add it"* → *"Merge to 8"*; drawing `prototypes/suppliers_simplest_2026-12-02/` S1 · S13 · S14 · S15).
 *
 *   [All categories ▾]                          → the sheet: 8 folders (S13) → one folder (S14) → one tap sets the filter
 *   Still need  [📷 Photo & Video 23] [✨ HMUA 21]    S1 — up to 6, not booked yet, most usual first
 *   Category    [🎨 Florist 11]                     S15 — what the typed word found
 *
 * Every rule is `lib/find-categories.ts`; the read is `lib/find-categories.server.ts`. A tap only sets `?c=` through
 * the caller's `onPick` — Find's own category address, so nothing new is written.
 */
import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { CHIP_CLASS, CHIP_OFF_CLASS } from '@/app/_components/chip-classes';
import { ScheduleSheet } from '@/app/dashboard/[eventId]/schedule/_components/schedule-sheet';
import { tileIcon } from '@/lib/taxonomy-icons';
import { formatCount } from '@/lib/format-number';
import {
  FIND_CATEGORY_WORDS as W,
  allCategoriesOf,
  categoriesForWord,
  categoryCountWords,
  type FindCategoryChip,
  type FindCategoryModel,
  type FindFolder,
} from '@/lib/find-categories';

/** One category as a chip: its icon, its name, how many suppliers list it. One tap sets the filter. */
function CategoryChip({ c, onPick }: { c: FindCategoryChip; onPick: (tile: string) => void }) {
  const Icon = tileIcon(c.tile);
  const n = categoryCountWords(c);
  return (
    <button type="button" className={`${CHIP_CLASS} ${CHIP_OFF_CLASS} gap-1.5 text-ink`} data-find-chip={c.tile} onClick={() => onPick(c.tile)}>
      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <span>{c.label}</span>
      {n ? <small className="text-sn-xs font-normal text-ink/60">{n}</small> : null}
    </button>
  );
}

/** A row of chips under a quiet label ("Still need" · "Category"); nothing at all when there are none. */
export function FindChipRow({ label, chips, onPick, data }: { label: string; chips: readonly FindCategoryChip[]; onPick: (tile: string) => void; data: string }) {
  if (chips.length === 0) return null;
  return (
    <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1" data-find-chips={data}>
      <span className="shrink-0 text-sn-sm font-semibold text-ink/70">{label}</span>
      {chips.map((c) => (
        <CategoryChip key={c.tile} c={c} onPick={onPick} />
      ))}
    </div>
  );
}

/** S15 — the categories the typed word found, as chips over the results. */
export function WordChips({ model, query, onPick }: { model: FindCategoryModel | null; query: string; onPick: (tile: string) => void }) {
  const found = useMemo(() => (model && query.trim() ? categoriesForWord(allCategoriesOf(model), query) : []), [model, query]);
  return <FindChipRow label={W.category} chips={found} onPick={onPick} data="word" />;
}

/**
 * S13 · S14 — "All categories ▾" and its sheet. `tileLabel` names the chosen category on the button; `onPick(null)`
 * clears the filter.
 */
export function CategoriesButton({
  model,
  tileLabel,
  onPick,
}: {
  model: FindCategoryModel | null;
  tileLabel: string | null;
  onPick: (tile: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const folder: FindFolder | null = model?.folders.find((f) => f.id === folderId) ?? null;
  const found = useMemo(() => (model && q.trim() ? categoriesForWord(allCategoriesOf(model), q, 12) : null), [model, q]);

  const close = () => {
    setOpen(false);
    setFolderId(null);
    setQ('');
  };
  const pick = (tile: string | null) => {
    close();
    onPick(tile);
  };

  return (
    <>
      <button
        type="button"
        className="sn-press inline-flex min-h-11 items-center gap-1 rounded-full text-sn-base font-semibold text-ink"
        aria-haspopup="dialog"
        data-find-categories=""
        data-tour="suppliers-category"
        onClick={() => setOpen(true)}
      >
        {tileLabel ?? W.allCategories}
        <ChevronDown className="h-4 w-4 text-ink/70" aria-hidden />
      </button>

      <ScheduleSheet open={open} onClose={close} id="find-categories-h" title={W.sheetTitle} aside={W.sheetAside} data="find-categories" foot={null}>
        <label className="mb-2 block">
          <span className="sr-only">{W.sheetSearch}</span>
          <input // field-ok: a search box over the category list — what is typed is a query, never a saved answer
            type="search"
            className="input-field w-full"
            placeholder={W.sheetSearch}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            data-find-categories-search=""
            autoComplete="off"
          />
        </label>

        {found ? (
          found.length === 0 ? (
            <p className="py-4 text-center text-sn-sm text-ink/70" data-find-categories-none="">{W.noMatch}</p>
          ) : (
            <CategoryRows cats={found} onPick={pick} bookedMeasured={model?.bookedMeasured ?? false} />
          )
        ) : folder ? (
          <>
            <button type="button" className="flex min-h-12 w-full items-center gap-2 px-1 text-left text-sn-base font-semibold text-ink" data-find-folder-back="" onClick={() => setFolderId(null)}>
              <ChevronLeft className="h-5 w-5 text-ink/70" aria-hidden />
              {folder.label}
            </button>
            <CategoryRows cats={folder.categories} onPick={pick} bookedMeasured={model?.bookedMeasured ?? false} />
          </>
        ) : (
          <>
            <button type="button" className="flex min-h-12 w-full items-center gap-3 border-b border-ink/10 px-1 text-left" data-find-all="" onClick={() => pick(null)}>
              <Search className="h-5 w-5 text-ink/70" aria-hidden />
              <span className="flex-1 text-sn-base text-ink">{W.allCategories}</span>
              {tileLabel == null ? (
                <span className="flex items-center gap-1 text-sn-sm font-semibold text-success-700">
                  <Check className="h-4 w-4" aria-hidden /> {W.showing}
                </span>
              ) : null}
            </button>
            {model ? (
              <ul className="grid grid-cols-2 gap-2 py-3" data-find-folders="">
                {model.folders.map((f) => {
                  const Icon = tileIcon(f.categories[0]?.tile ?? '');
                  return (
                    <li key={f.id}>
                      <button type="button" className="sn-frame sn-tile flex min-h-14 w-full items-center gap-2 px-3 text-left" data-find-folder={f.id} onClick={() => setFolderId(f.id)}>
                        <Icon className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.75} aria-hidden />
                        <span className="min-w-0 flex-1 text-sn-sm font-semibold text-ink">{f.label}</span>
                        <small className="text-sn-xs text-ink/60">{formatCount(f.count)}</small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-4 text-center text-sn-sm text-ink/70" data-find-categories-unread="">Couldn’t read the categories.</p>
            )}
          </>
        )}
        {model ? <p className="pt-2 text-center text-sn-xs text-ink/60" data-find-fits="">{model.fits}</p> : null}
      </ScheduleSheet>
    </>
  );
}

/** S14 — one category per row: ✓ Booked once the event has one, else how many suppliers list it. */
function CategoryRows({ cats, onPick, bookedMeasured }: { cats: readonly FindCategoryChip[]; onPick: (tile: string) => void; bookedMeasured: boolean }) {
  return (
    <ul data-find-category-rows="">
      {!bookedMeasured ? <li className="px-1 py-2 text-sn-sm text-ink/70">{W.bookedUnread}</li> : null}
      {cats.map((c) => {
        const Icon = tileIcon(c.tile);
        const n = categoryCountWords(c);
        return (
          <li key={c.tile}>
            <button type="button" className="flex min-h-12 w-full items-center gap-3 border-b border-ink/10 px-1 text-left" data-find-category={c.tile} onClick={() => onPick(c.tile)}>
              <Icon className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.75} aria-hidden />
              <span className="min-w-0 flex-1 text-sn-base text-ink">{c.label}</span>
              {c.booked ? (
                <span className="flex items-center gap-1 text-sn-sm font-semibold text-success-700" data-find-booked="">
                  <Check className="h-4 w-4" aria-hidden /> {W.booked}
                </span>
              ) : n ? (
                <small className="text-sn-xs text-ink/60">{n}</small>
              ) : null}
              <ChevronRight className="h-5 w-5 shrink-0 text-ink/40" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
