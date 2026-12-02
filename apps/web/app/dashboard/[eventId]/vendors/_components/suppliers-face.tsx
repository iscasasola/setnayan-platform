'use client';

/**
 * SuppliersFace — THE FACE OF SUPPLIERS: booked and still needed, ONE list by date (owner 1 Dec 2026, "Approve it",
 * DECISION_LOG "SIMPLER EVENT DASHBOARD DRAWING APPROVED"; drawing `prototypes/event_dashboard_simpler_2026-12-01/`
 * S1 · S3; brief § 3.3). Book IS the face now; Find is a button and Build lives in ⚙.
 *
 *   Booked · 12                               By date
 *   (each booked supplier, one line: its next step — tap opens the shipped card in place, `BookedRowList`)
 *   Still needed · n
 *   (each category with nobody booked · "Book by Jun 12" / "No date yet" · Find)
 *   [🔍 Search]  ·  [⇅ Show & sort]  ·  [🏪 Find suppliers]      the thumb row (below 1024; from it the pinned row
 *                                                                  carries Find suppliers, as the desktop frame draws)
 *
 * Every decision (order, filter, words) is `lib/suppliers-face.ts`; nothing here reads or writes. The rows are the
 * shipped Booked rows, unchanged — only which of them show, and in what order, is new.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Search, SlidersHorizontal, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ThumbRow } from '@/components/thumb-row';
import { Sheet } from '@/app/_components/sheet';
import { FormRow, FormRows } from '@/app/_components/form-row';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { formatCount } from '@/lib/format-number';
import { goToBuildTab } from '@/lib/budget-build';
import { useIsDesktop } from '@/lib/use-responsive';
import { routes } from '@/lib/routes';
import { benchTileAnchorId, scrollBenchAnchor } from '@/lib/bench-anchors';
import type { BookedRow } from '@/lib/booked-rows';
import type { ServiceCounts } from '@/lib/supplier-count';
import {
  FACE_SHOWS,
  FACE_SHOW_LABEL,
  FACE_SORTS,
  FACE_SORT_LABEL,
  bookByWords,
  faceView,
  type FaceShow,
  type FaceSort,
  type StillNeededRow,
} from '@/lib/suppliers-face';
import { BookedRowList } from './booked-row';
import { FindSuppliersButton } from './find-suppliers-button';
import { THUMB_SLIDE_MS, useSuppliersMode } from './suppliers-mode';
import { THUMB_SEARCH_DEBOUNCE_MS } from './find-thumb-row';

const GROUP_H = 'flex items-baseline gap-2 text-sn-lg font-semibold text-ink';

export function SuppliersFace({
  eventId,
  booked,
  stillNeeded,
  categoriesTotal,
  firstOpen = null,
  counts = null,
}: {
  eventId: string;
  booked: readonly BookedRow[];
  /** Null — not worked out on this page (the flag-off bench): the group is not drawn. */
  stillNeeded: readonly StillNeededRow[] | null;
  /** The categories on the event (booked + still needed) — "Everything is booked · 11 of 11 categories". */
  categoriesTotal: number;
  firstOpen?: string | null;
  counts?: ServiceCounts | null;
}) {
  const router = useRouter();
  const [show, setShow] = useState<FaceShow>('all');
  const [sort, setSort] = useState<FaceSort>('date');
  const [search, setSearch] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const view = useMemo(
    () => faceView({ booked: [...booked], stillNeeded: stillNeeded ?? [], show, sort, search }),
    [booked, stillNeeded, show, sort, search],
  );
  const shownCount = (view.booked?.length ?? 0) + (stillNeeded ? (view.stillNeeded?.length ?? 0) : 0);

  // The shipped doorway (`build-body.tsx` · `findIn`): the bus first, then the deep link the bench reads.
  const findIn = (tile: string) => {
    const currentOpen = new URLSearchParams(window.location.search).get('open');
    goToBuildTab('shortlist');
    router.push(routes.dashboard.vendors.findCategory(eventId, tile), { scroll: false });
    if ((currentOpen ?? '') === tile) scrollBenchAnchor(benchTileAnchorId(tile));
  };

  return (
    <div data-suppliers-face="" className="space-y-7">
      {view.booked ? (
        <section data-face-group="booked" aria-labelledby="face-booked-h">
          <h2 id="face-booked-h" className={GROUP_H}>
            Booked <span className="text-sn-md font-medium text-ink/70">{formatCount(view.booked.length)}</span>
            <span className="ml-auto text-sn-md font-medium text-ink/70" data-face-sort={sort}>
              {FACE_SORT_LABEL[sort]}
            </span>
          </h2>
          {view.booked.length > 0 ? (
            <BookedRowList eventId={eventId} rows={view.booked} firstOpen={firstOpen} counts={counts} />
          ) : (
            <p className="mt-2 text-sn-base text-ink/70" data-face-empty="booked">
              {booked.length === 0 ? 'Nothing booked yet.' : 'No booked supplier matches.'}
            </p>
          )}
        </section>
      ) : null}

      {stillNeeded && view.stillNeeded ? (
        <section data-face-group="still" aria-labelledby="face-still-h">
          <h2 id="face-still-h" className={GROUP_H}>
            Still needed <span className="text-sn-md font-medium text-ink/70">{formatCount(view.stillNeeded.length)}</span>
          </h2>
          {stillNeeded.length === 0 ? (
            <p className="mt-2 flex items-center gap-2 text-sn-base text-ink/70" data-face-empty="still">
              <CheckCircle2 aria-hidden className="h-4 w-4 text-[rgb(var(--color-ok))]" strokeWidth={2} />
              Everything is booked · {formatCount(categoriesTotal)} of {formatCount(categoriesTotal)}{' '}
              {categoriesTotal === 1 ? 'category' : 'categories'}
            </p>
          ) : view.stillNeeded.length === 0 ? (
            <p className="mt-2 text-sn-base text-ink/70" data-face-empty="still">
              No category matches.
            </p>
          ) : (
            <ul className="bk-rows mt-2">
              {view.stillNeeded.map((s) => (
                <li key={s.tile} className="bk-row flex items-center gap-3" data-still-needed={s.tile} data-book-by={s.bookBy.kind}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sn-lg font-semibold text-ink">{s.label}</span>
                    <span
                      className={`block text-sn-md ${s.bookBy.kind === 'unread' ? 'text-[rgb(var(--color-warn))]' : 'text-ink/70'}`}
                    >
                      {bookByWords(s.bookBy)}
                    </span>
                  </span>
                  <ActionButton tone="neutral" icon={Search} label="Find" name={`Find ${s.label}`} onClick={() => findIn(s.tile)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <FaceThumbRow
        search={search}
        onSearch={setSearch}
        filtered={show !== 'all' || sort !== 'date'}
        onOpenSort={() => setSheetOpen(true)}
      />
      <ShowSortSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        show={show}
        sort={sort}
        onShow={setShow}
        onSort={setSort}
        count={shownCount}
        hasStillNeeded={stillNeeded !== null}
      />
    </div>
  );
}

/**
 * The face's thumb row — the shared `ThumbRow`, drawn into <body> like Find's (the dashboard's page wrapper captures
 * `position: fixed`). Up once the face is on screen, down first when the couple leaves it (BUTTON_RULE rule 5, the
 * shell's `leaving` handshake — the same one `FindThumbRow` keeps).
 */
function FaceThumbRow({
  search,
  onSearch,
  filtered,
  onOpenSort,
}: {
  search: string;
  onSearch: (text: string) => void;
  filtered: boolean;
  onOpenSort: () => void;
}) {
  const { mode, leaving, thumbUp } = useSuppliersMode();
  const desk = useIsDesktop('lg');
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  const wanted = mode === 'booked' && !leaving;
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (!wanted) {
      setUp(false);
      return;
    }
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        thumbUp.current = true;
        setUp(true);
      });
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [wanted, thumbUp]);

  // The box keeps its own text; the list hears it 250 ms later (Find's rule 4).
  const [text, setText] = useState(search);
  const said = useRef(search);
  useEffect(() => {
    if (text === said.current) return;
    const t = window.setTimeout(() => {
      said.current = text;
      onSearch(text);
    }, THUMB_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [text, onSearch]);

  if (!host) return null;
  return createPortal(
    <div
      data-face-thumb=""
      data-on={up ? 'true' : 'false'}
      inert={!up}
      className={`pointer-events-none fixed inset-x-0 bottom-[var(--sn-ride-h,var(--sn-bottomdock-h,64px))] z-sn-thumb pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))] py-2.5 transition-transform ease-out motion-reduce:transition-none tab:bottom-7 tab:left-[var(--sup-col-left,auto)] tab:right-[var(--sup-col-right,max(1.75rem,var(--sn-safe-r)))] tab:w-[var(--sup-col-w,min(720px,calc(100vw-128px)))] tab:px-0 ${
        up ? 'translate-y-0' : 'translate-y-[calc(100%_+_32px)]'
      }`}
      style={{ transitionDuration: `${THUMB_SLIDE_MS}ms` }}
    >
      {/* 🔍 · ⇅ Show & sort · 🏪 Find suppliers (S1's dock). From 1024 Find suppliers sits in the pinned row instead. */}
      <ThumbRow
        name="suppliers-face"
        field={{
          placeholder: 'Search your suppliers',
          input: { value: text, onChange: (e) => setText(e.target.value) },
          onClear: () => {
            said.current = '';
            setText('');
            onSearch('');
          },
        }}
        right={[
          {
            node: (
              <ActionButton
                tone="neutral"
                iconOnly
                icon={SlidersHorizontal}
                label={filtered ? 'Show & sort, changed' : 'Show & sort'}
                data-face-sort-open=""
                onClick={onOpenSort}
              />
            ),
          },
        ]}
        // 🔤 The worded seat (S1 draws the words "Find suppliers"; the guard names this screen).
        action={desk ? null : { node: <FindSuppliersButton />, worded: true }}
      />
    </div>,
    host,
  );
}

/** S3 · Show & sort — who you see, and how the list is laid out. It sorts the face only; Find keeps its own. */
function ShowSortSheet({
  open,
  onClose,
  show,
  sort,
  onShow,
  onSort,
  count,
  hasStillNeeded,
}: {
  open: boolean;
  onClose: () => void;
  show: FaceShow;
  sort: FaceSort;
  onShow: (s: FaceShow) => void;
  onSort: (s: FaceSort) => void;
  count: number;
  hasStillNeeded: boolean;
}) {
  const titleId = useId();
  const shows = FACE_SHOWS.filter((s) => hasStillNeeded || s !== 'still').map((key) => ({ key, label: FACE_SHOW_LABEL[key] }));
  const sorts = FACE_SORTS.map((key) => ({ key, label: FACE_SORT_LABEL[key] }));
  return (
    <Sheet
      open={open}
      onClose={onClose}
      labelledById={titleId}
      foot={
        <div className="flex gap-2 px-4 py-3">
          <ActionButton
            tone="neutral"
            icon={X}
            label="Clear all"
            onClick={() => {
              onShow('all');
              onSort('date');
            }}
          />
          <ActionButton
            tone="brand"
            main
            icon={CheckCircle2}
            label={`Show ${formatCount(count)} ${count === 1 ? 'row' : 'rows'}`}
            onClick={onClose}
            className="flex-1"
          />
        </div>
      }
    >
      <div className="px-4 pb-4" data-face-show-sort="">
        <h2 id={titleId} className="pt-1 text-sn-2xl font-semibold text-ink">
          Show &amp; sort
        </h2>
        <FormRows data="suppliers-face-sort">
          <FormRow data="face-show" name="Show" line="Who you see">
            <PickMenu label="Show" value={show} options={shows} onPick={(k) => onShow(k as FaceShow)} dataAttr="face-show" />
          </FormRow>
          <FormRow data="face-sort" name="Sort" line="How the list is laid out">
            <PickMenu label="Sort" value={sort} options={sorts} onPick={(k) => onSort(k as FaceSort)} dataAttr="face-sort" />
          </FormRow>
        </FormRows>
      </div>
    </Sheet>
  );
}
