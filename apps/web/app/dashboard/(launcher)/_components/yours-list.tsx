'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarSearch } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { EmptyState } from '@/app/_components/states/empty-state';
import { SortFace, sortLabel } from '@/components/sort-face';
import {
  YOURS_SHOW_WORD,
  yoursCounts,
  yoursFromHash,
  yoursHref,
  yoursPartDoor,
  yoursRows,
  yoursShowsShop,
  yoursTally,
  type YoursRowFacts,
  type YoursShow,
  type YoursSort,
  type YoursWorth,
} from '@/lib/unihome';
import { YoursShowSort } from './yours-show-sort';
import u from './unihome.module.css';

/**
 * yours-list.tsx — THE YOURS LIST (simpler My Home, owner-approved 2 Dec 2026; drawing
 * `prototypes/my_home_simpler_2026-12-02/` frames 1 · 3 · 6). The server draws every row once; this keeps only what
 * Show & sort picks, in its order, so a choice moves the list at once and never asks the server again.
 *
 *   the name line ("Yours · 3 planning · 1 invited", sliders, ⚙) → the soonest event's photo → the shop row, ALWAYS
 *   first under the photo (owner 2 Dec) → "N asking you" while above 0 → one quiet row per event, any event happening
 *   today on top, then soonest first. With nothing ahead: the shop row, "Plan your first event", Your photos (frame 6).
 *
 * The choices live in the address (`?show=` · `?sort=` · `?q=`, `yoursHref`) so a door can open a view
 * (`?seg=shop` → Shops, Q8) and Back keeps it; the old anchors (`#finished` · `#worth-planning`, and `#people` ·
 * `#memories` · `#discover`, whose parts left Home) are read once and forwarded.
 */
export type YoursRow = { facts: YoursRowFacts; node: ReactNode };

export function YoursList({
  who,
  gear,
  hero,
  shopRow,
  shopCount,
  asking,
  rows,
  counted,
  planning,
  worth,
  empty,
  incoming,
  initial,
}: {
  /** The slim name line ("ICE CASASOLA"). */
  who: string;
  /** ⚙ — today the shipped account sheet; builder C's My Home sheet slots in here. */
  gear: ReactNode;
  /** The soonest event you organise or help with, as the photo; its row is left out while the photo shows. */
  hero: { key: string; node: ReactNode } | null;
  /** The shop row (owner, helper, or "couldn't read") — null = no shop, no row. */
  shopRow: ReactNode;
  /** 1 when there is a shop row to count under Shops, else 0. */
  shopCount: number;
  /** "N people are asking to connect" — null while 0 or unread. */
  asking: ReactNode;
  rows: YoursRow[];
  /** False = the board's reads were refused: the head and the empty state say so instead of counting. */
  counted: boolean;
  /** "N planning" — the page's `planningCountOf` figure; the tally and the Planning chip both print it. */
  planning: number;
  worth: YoursWorth[] | 'unread';
  /** Frame 6's two doors below the shop row: "Plan your first event", then Your photos. */
  empty: ReactNode;
  /** "Incoming requests" — self-hiding; drawn under the name line while one waits. */
  incoming?: ReactNode;
  initial: { show: YoursShow; sort: YoursSort; q: string };
}) {
  const router = useRouter();
  const [show, setShow] = useState<YoursShow>(initial.show);
  const [sort, setSort] = useState<YoursSort>(initial.sort);
  const [q, setQ] = useState(initial.q);
  const [open, setOpen] = useState(false);

  // The old anchors: a part that left Home goes to its own page; #finished / #worth-planning open their view here.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const door = yoursPartDoor(hash);
    if (door) {
      router.replace(door);
      return;
    }
    const at = yoursFromHash(hash);
    if (!at) return;
    if (at.show) setShow(at.show);
    if (at.openSheet) setOpen(true);
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, [router]);

  // The choices ride in the address — replaced in place (no server round trip, no new history entry).
  useEffect(() => {
    const next = yoursHref({ show, sort, q });
    const now = window.location.pathname + window.location.search;
    const keep = new URLSearchParams(window.location.search);
    // Only Home's own address is rewritten; a `?hub=1` (the account switcher's Home) stays as it came.
    if (keep.get('hub') === '1' && next === '/dashboard') return;
    if (now !== next) window.history.replaceState(window.history.state, '', next + window.location.hash);
  }, [show, sort, q]);

  const counts = useMemo(() => ({ ...yoursCounts(rows.map((r) => r.facts), shopCount), planning }), [rows, shopCount, planning]);
  const kept = useMemo(() => yoursRows(rows.map((r) => ({ ...r.facts, row: r })), { show, sort, q }), [rows, show, sort, q]);
  const plain = show === 'all' && sort === 'date' && !q.trim();
  const heroOn = plain && hero !== null;
  const list = heroOn ? kept.filter((r) => r.key !== hero!.key) : kept;
  const withShop = yoursShowsShop(show) && !q.trim() && shopRow !== null;
  const nothingAhead = counts.all === 0;
  const tally = counted ? yoursTally(counts) : 'Couldn’t count your events';
  const changed = !plain;
  const shown = list.length + (heroOn ? 1 : 0) + (withShop ? 1 : 0);

  const reset = () => {
    setShow('all');
    setSort('date');
    setQ('');
  };

  return (
    <>
      <header className={u.yhead} data-yours-head="" data-tour="events-planning">
        <p className={u.who}>{who}</p>
        <div className={u.r1}>
          <h1 className={u.yt}>Yours</h1>
          <span className={u.ct} data-yours-tally={counted ? '' : 'unread'}>
            {show === 'all' ? tally : YOURS_SHOW_WORD[show]}
          </span>
          <button
            type="button"
            className={u.rb}
            aria-label={sortLabel(changed)}
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            data-yours-sort-button=""
          >
            <SortFace on={changed} />
          </button>
          {/* An element made on the server is its slot's ONLY child (React 19 checks keys on deserialized children). */}
          <span className={u.slot}>{gear}</span>
        </div>
      </header>

      <div>{incoming}</div>

      {heroOn ? <div className={u.heroWrap}>{hero!.node}</div> : null}

      <div className={u.ylist} data-yours-list={show}>
        {withShop ? <div data-yours-shop-row="">{shopRow}</div> : null}
        {show === 'all' && !q.trim() && asking ? <div data-yours-asking-row="">{asking}</div> : null}
        {list.map((r) => (
          <div key={r.key} data-yours-row={r.phase}>
            {r.row.node}
          </div>
        ))}
      </div>

      {!counted ? (
        <p role="alert" className={u.line} data-yours-unread="">
          Couldn’t read all your events just now. Nothing has changed — reload in a moment.
        </p>
      ) : show === 'all' && !q.trim() && nothingAhead ? (
        <div data-yours-empty="">{empty}</div>
      ) : list.length === 0 && !heroOn && !(show === 'shops' && withShop) ? (
        <div className={u.none} data-yours-none={show}>
          <EmptyState
            Icon={CalendarSearch}
            readPermitted
            title={q.trim() ? `Nothing matches “${q.trim()}”` : `Nothing under ${YOURS_SHOW_WORD[show]}`}
            blurb={show === 'shops' ? 'Your shop shows here once you have one.' : 'Events you plan, help with or are invited to show here.'}
            action={<ActionButton tone="neutral" icon={CalendarSearch} label="Show all" onClick={reset} />}
          />
        </div>
      ) : null}

      {open ? (
        <YoursShowSort
          show={show}
          sort={sort}
          q={q}
          counts={counts}
          shown={shown}
          worth={worth}
          onShow={setShow}
          onSort={setSort}
          onQ={setQ}
          onReset={reset}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
