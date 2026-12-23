'use client';

/** All articles' Show & sort (drawing 8 Dec 2026): the shipped sheet, as on Payouts and People. Each answer is an address. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChosenRow } from '@/app/_components/form-row';
import { ShowSortSheet, ShowSortTopic } from '@/app/_components/show-sort-sheet';
import { FilterFace } from '@/app/dashboard/[eventId]/guests/_components/guests-filter-menu';
import { formatCount } from '@/lib/format-number';
import { DESK_PAGE, DESK_SHOWS, DESK_SORTS, deskHref, type DeskParams, type DeskShow, type DeskSort } from '@/lib/articles-desk';

export function ArticlesShowSort({ params, found }: { params: DeskParams; found: number }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const applied = (params.show !== 'everything' ? 1 : 0) + (params.sort !== 'newest' ? 1 : 0);
  const go = (change: Partial<DeskParams>) => router.push(deskHref(params, { item: null, n: DESK_PAGE, ...change }), { scroll: false });
  return (
    <>
      <button
        type="button"
        aria-label="Show and sort articles"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink"
        data-articles-show-sort=""
      >
        <FilterFace on={applied > 0} />
      </button>
      {open ? (
        <ShowSortSheet
          onClose={() => setOpen(false)}
          titleId="articles-show-sort-title"
          applied={applied}
          rows="articles-show-sort"
          onClearAll={() => {
            setOpen(false);
            go({ show: 'everything', sort: 'newest' });
          }}
          showLabel={`Show ${formatCount(found)} ${found === 1 ? 'article' : 'articles'}`}
        >
          <ShowSortTopic name="Show" first />
          <ChosenRow data="articles-show" name="Show" value={params.show} options={DESK_SHOWS} onPick={(k) => go({ show: k as DeskShow })} opensUp />
          <ShowSortTopic name="Sort" />
          <ChosenRow data="articles-sort" name="Sort" value={params.sort} options={DESK_SORTS} onPick={(k) => go({ sort: k as DeskSort })} opensUp />
        </ShowSortSheet>
      ) : null}
    </>
  );
}
