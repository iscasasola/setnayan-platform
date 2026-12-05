'use client';

/**
 * account-rail-tabs.tsx — My Home's rows on the tablet/desktop rail, drawn from the account bar's own list.
 * Its own module (2 Dec 2026) so a node test can render the real rows: `front-door-shell.tsx` cannot load outside Next.
 * 🔒 lib/every-rail-is-its-bar.test.ts
 */
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { accountBarItems } from '@/lib/account-bar-items';
import { accountBarTabs, type AccountBarTab } from '@/lib/account-bar';
import { bottomNavItemMatches } from '@/app/_components/nav/match-path';
import { reselectInPlace, retapToTop } from '@/app/_components/nav/tab-memory';
import { formatCount } from '@/lib/format-number';
import type { RailSubRow } from '@/lib/rail-sub-rows';
import { RailSubList } from './rail-sub-list';
import { ACCOUNT_SUB_ICONS } from './rail-sub-icons-account';

/**
 * 🏠 MY HOME'S FOUR ROWS — the account bar's own items (`accountBarItems`), drawn as rail rows. The bar decides which of
 * Home · People · Memories is lit from `?seg=` (all three share `/dashboard`); so does this, by the bar's own matcher
 * (`bottomNavItemMatches`), so the rail can never light a different tab from the bar. Every tab is listed here because
 * `discoverOpen` is unknown on the client: where `/` does not open, the `[data-discover-bounced]` marker hides the
 * Discover row (`front-door.css`), exactly as the bar drops its tab.
 */
export type AccountTabLabels = Partial<Record<AccountBarTab, string>>;
/** Each tab's one level more (`accountRailSubRows`), drawn under the OPEN tab only. */
export type AccountSubRows = Partial<Record<AccountBarTab, readonly RailSubRow[]>>;
export function AccountRailTabs({
  seg,
  asking,
  pathname,
  labels,
  subRows = {},
  search = null,
}: {
  seg: string | null;
  asking: number | null;
  pathname: string;
  labels: AccountTabLabels;
  subRows?: AccountSubRows;
  /** The address's query (null in the first paint, before it is read). */
  search?: { get(name: string): string | null } | null;
}) {
  const items = accountBarItems(accountBarTabs({ discoverOpen: true }), { seg, asking, labels });
  return (
    <>
      {items.map((item) => {
        const on = bottomNavItemMatches(pathname, item);
        const Icon = item.icon;
        const subs = on ? (subRows[item.key as AccountBarTab] ?? []) : [];
        return (
          <div key={item.key}>
          <Link
            href={item.href}
            className="fd-row"
            data-on={on ? 'true' : 'false'}
            aria-current={on ? 'page' : undefined}
            // 👆 The row you are on answers every tap — the watcher's existing opt-out (bar twin, `bottom-nav.tsx`).
            data-tap-ok={on ? '' : undefined}
            onClick={
              on && item.firstScreenAnyQuery
                ? (e) => {
                    // 🏠 Home on Home (5 Dec 2026): the top, never a reload of `?hub=1` — the bar's own rule.
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
                    if (!reselectInPlace(window.location.pathname + window.location.search, item.href, true)) return;
                    e.preventDefault();
                    retapToTop();
                  }
                : undefined
            }
            data-account-tab={item.key}
            {...(item.key === 'home' ? { 'data-home-row': '' } : {})}
          >
            <span className="fd-gi" aria-hidden="true">
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </span>
            <span className="fd-label-text">{item.label}</span>
            <span className="fd-icon-caption">{item.label}</span>
            {item.badge && item.badge.count > 0 ? (
              <>
                <span className="fd-ct fd-mono">{formatCount(item.badge.count)}</span>
                {item.badge.label ? <span className="fd-sr-only">{item.badge.label}</span> : null}
              </>
            ) : null}
          </Link>
          <RailSubList rows={subs} pathname={pathname} label={item.label} search={search} icons={ACCOUNT_SUB_ICONS} />
          </div>
        );
      })}
    </>
  );
}

/** Reads `?seg=` on the client (inside `<Suspense>`, as the bar does), so a static render draws by path alone. */
export function AccountRailTabsBySeg({ asking, pathname, labels, subRows }: { asking: number | null; pathname: string; labels: AccountTabLabels; subRows?: AccountSubRows }) {
  const search = useSearchParams();
  const seg = search?.get('seg') ?? null;
  return <AccountRailTabs seg={seg} asking={asking} pathname={pathname} labels={labels} subRows={subRows} search={search} />;
}

/**
 * The account rail as the shell mounts it: drawn at once by path (Home lit), then by `?seg=` once the address is read.
 * ⚡ The shell loads THIS through `next/dynamic` (2 Dec 2026): only My Home draws it, and a static import put the account
 * list in every layout's first load — the event Maker's went over its ceiling (`scripts/check-maker-js-budget.mjs`).
 */
export function AccountRailTabsLive(props: { asking: number | null; pathname: string; labels: AccountTabLabels; subRows?: AccountSubRows }) {
  return (
    <Suspense fallback={<AccountRailTabs seg={null} {...props} />}>
      <AccountRailTabsBySeg {...props} />
    </Suspense>
  );
}
