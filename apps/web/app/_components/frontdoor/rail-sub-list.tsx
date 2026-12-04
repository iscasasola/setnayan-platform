'use client';

/**
 * 🧭 THE OPEN TAB'S ONE LEVEL MORE, drawn (owner 2 Dec 2026, approved drawing `sidebar_rule_2026-12-02`). Rows come
 * from `lib/rail-sub-rows.ts` as plain data; this draws them in the rail's shipped sub-menu look (`.fd-msub`, the
 * 2026-10-01 "opens as a visible sub-menu" ruling) and lights the one the page is on. The 72-px strip hides the list
 * (`front-door.css`, `[data-rail-sub]`): there the page's own picker holds the same sections.
 */
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Dot } from 'lucide-react';
import type { RailSubIcons } from './rail-sub-icons';
import { formatCount } from '@/lib/format-number';
import { litRailSubKey, type RailSubRow } from '@/lib/rail-sub-rows';

type Search = { get(name: string): string | null } | null;

export function RailSubList({
  rows,
  pathname,
  label,
  search,
  icons,
}: {
  rows: readonly RailSubRow[];
  pathname: string;
  label: string;
  search: Search;
  /** The surface's own glyph map (`rail-sub-icons.ts`) — each rail loads only its own. */
  icons: RailSubIcons;
}) {
  if (rows.length === 0) return null;
  const lit = litRailSubKey(rows, pathname, search);
  return (
    <ul className="fd-msub" data-rail-sub="" aria-label={label}>
      {rows.map((r) => {
        const Icon = icons[r.icon] ?? Dot;
        const on = r.key === lit;
        return (
          <li key={r.key}>
            <Link
              href={r.href}
              className="fd-row fd-mrow fd-mchild"
              data-on={on ? 'true' : 'false'}
              aria-current={on ? 'page' : undefined}
              data-rail-sub-row={r.key}
            >
              <span className="fd-gi" aria-hidden="true">
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </span>
              <span className="fd-label-text">{r.label}</span>
              {r.count ? <span className="fd-ct fd-mono">{formatCount(r.count)}</span> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function RailSubListBySearch(props: { rows: readonly RailSubRow[]; pathname: string; label: string; icons: RailSubIcons }) {
  const search = useSearchParams();
  return <RailSubList {...props} search={search} />;
}

/** For a rail that does not read the address itself: the query is read inside its own Suspense, so nothing above waits. */
export function RailSubListLive(props: { rows: readonly RailSubRow[]; pathname: string; label: string; icons: RailSubIcons }) {
  if (props.rows.length === 0) return null;
  return (
    <Suspense fallback={<RailSubList {...props} search={null} />}>
      <RailSubListBySearch {...props} />
    </Suspense>
  );
}
