'use client';

import { useState, type ReactNode } from 'react';
import { ChosenRow } from '@/app/_components/form-row';
import { ShowSortSheet, ShowSortTopic } from '@/app/_components/show-sort-sheet';
import { SortFace, sortLabel } from '@/components/sort-face';
import { ThumbRow } from '@/components/thumb-row';
import { formatCount } from '@/lib/format-number';

/**
 * 👍 THE SERVICE CARDS TAB'S THUMB ROW — Search services · Show & sort · Add a service card (five tabs, owner 1 Dec 2026;
 * drawing `supplier_five_tabs_2026-12-01` frame `cards`: the list's filter is status and sort).
 *
 * The SHIPPED Shop thumb row (`shop/_components/shop-services-thumb.tsx`, retired with the move) carried over, not redrawn:
 *   · Search narrows the card list IN PLACE by its words (`apply`, unchanged) — no request.
 *   · Show = All · Live · Hidden — the app's words for `is_active`; Sort = As listed · Name. They now sit behind the tab's
 *     ONE sort/filter round, in the house Show & sort sheet (the Clients pattern, `ShowSortSheet`), never a loose row.
 *     ✂ "Most viewed" / "Most asked" stay out: views are counted per shop only, so a per-card order would be invented.
 *   · The worded "Add a service card" is the page's own (its one main button), handed in as the action seat.
 * 🔒 app/vendor-dashboard/services/the-service-cards-tab-is-the-list.test.ts
 */
type Show = 'all' | 'live' | 'hidden';
type Sort = 'listed' | 'name';

const SHOW: { key: Show; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'live', label: 'Live' },
  { key: 'hidden', label: 'Hidden' },
];
const SORT: { key: Sort; label: string }[] = [
  { key: 'listed', label: 'As listed' },
  { key: 'name', label: 'Name' },
];

/** Narrows and orders the drawn card list in place; returns how many cards are left showing (null = no list drawn). */
function apply(words: string, show: Show, sort: Sort): number | null {
  const needle = words.trim().toLowerCase();
  const list = document.querySelector<HTMLElement>('[data-shop-card-list]');
  if (!list) return null;
  const items = [...list.children] as HTMLElement[];
  // Sort · Name: CSS order inside the list, so no node moves (a form mid-edit keeps its state).
  list.style.display = 'flex';
  list.style.flexDirection = 'column';
  let shown = 0;
  let group: HTMLElement | null = null;
  let groupHas = false;
  const names = items.filter((li) => li.hasAttribute('data-shop-card')).map((li) => li.dataset.shopCardName ?? '').sort();
  for (const li of items) {
    if (li.hasAttribute('data-shop-card-group')) {
      if (group) group.style.display = groupHas && sort === 'listed' ? '' : 'none';
      group = li;
      groupHas = false;
      continue;
    }
    if (!li.hasAttribute('data-shop-card')) continue;
    const live = li.dataset.shopCardLive === '1';
    const hit =
      (!needle || (li.textContent ?? '').toLowerCase().includes(needle)) &&
      (show === 'all' || (show === 'live' ? live : !live));
    li.style.display = hit ? '' : 'none';
    li.style.order = sort === 'name' ? String(names.indexOf(li.dataset.shopCardName ?? '')) : '';
    if (hit) {
      shown += 1;
      groupHas = true;
    }
  }
  if (group) group.style.display = groupHas && sort === 'listed' ? '' : 'none';
  const none = document.querySelector<HTMLElement>('[data-shop-cards-none]');
  if (none) none.hidden = shown > 0;
  return shown;
}

export function ServiceCardsThumb({ add, gear }: { add: ReactNode; /** The tab's ⚙ (`ServiceCardsGear`) — this row is its spot. */ gear: ReactNode }) {
  const [show, setShow] = useState<Show>('all');
  const [sort, setSort] = useState<Sort>('listed');
  const [words, setWords] = useState('');
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  const run = (w: string, sh: Show, so: Sort) => setShown(apply(w, sh, so));
  const applied = (show !== 'all' ? 1 : 0) + (sort !== 'listed' ? 1 : 0);
  const on = applied > 0;

  return (
    <ThumbRow
      name="service-cards"
      field={{
        placeholder: 'Search services',
        input: {
          onInput: (e) => {
            const v = e.currentTarget.value;
            setWords(v);
            run(v, show, sort);
          },
          'data-shop-services-find': '',
        },
        onClear: () => {
          setWords('');
          run('', show, sort);
        },
      }}
      right={[
        {
          node: (
            <>
              <button
                type="button"
                aria-label={sortLabel(on)}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => {
                  setShown(apply(words, show, sort));
                  setOpen(true);
                }}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink"
                data-thumb-sort=""
                data-service-cards-sort=""
              >
                <SortFace on={on} />
              </button>
              {open ? (
                <ShowSortSheet
                  onClose={() => setOpen(false)}
                  titleId="service-cards-filter-sheet-title"
                  applied={applied}
                  rows="service-cards-filter"
                  rootClassName="fixed inset-0 z-sn-pop"
                  panelData={{ 'data-filter-sheet': 'service-cards' }}
                  onClearAll={() => {
                    setShow('all');
                    setSort('listed');
                    run(words, 'all', 'listed');
                  }}
                  showLabel={shown === null ? 'Show the cards' : `Show ${formatCount(shown)} ${shown === 1 ? 'card' : 'cards'}`}
                >
                  <ShowSortTopic name="Which cards" first />
                  <ChosenRow
                    data="service-cards-show"
                    name="Show"
                    line="Live cards, hidden cards or both"
                    value={show}
                    options={SHOW}
                    onPick={(k) => {
                      setShow(k as Show);
                      run(words, k as Show, sort);
                    }}
                    dataAttr="data-shop-services-show"
                  />
                  <ShowSortTopic name="How it is laid out" />
                  <ChosenRow
                    data="service-cards-sort"
                    name="Sort"
                    line="The order of the list"
                    value={sort}
                    options={SORT}
                    onPick={(k) => {
                      setSort(k as Sort);
                      run(words, show, k as Sort);
                    }}
                    dataAttr="data-shop-services-sort"
                  />
                </ShowSortSheet>
              ) : null}
            </>
          ),
        },
        /* ⚙ THE TAB'S SETTINGS ride this row (owner 11 Dec 2026: no title row — *"they take up a row with no function"*):
           the Service cards tab has no other control row, so its ⚙ sits here, never on a row of its own. */
        { node: gear },
      ]}
      action={{ node: add, worded: true }}
    />
  );
}
