'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { BottomDock, BottomNav } from '@/app/_components/nav/bottom-nav';
import type { AccountBarTab } from '@/lib/account-bar';
type TabLabels = Partial<Record<AccountBarTab, string>>;
import type { ShellBoundary } from '@/app/_components/shell-boundary';
import { accountBarItems } from '@/lib/account-bar-items';

/**
 * AccountBottomNav — the phone bar on the account-level screens (the Events
 * board, Memories, People and the other account spokes). Desktop keeps the rail.
 *
 * ── WHAT IT IS (owner "yes to all", 21 Oct 2026) ───────────────────────────────
 * The approved prototype `account_bottom_bar_2026-10-21.html`: Events · Discover
 * · Memories · People, plus Shop for an account that owns one. WHICH tabs is not
 * decided here — the layouts ask `accountBarTabs()` (lib/account-bar.ts) and
 * hand the answer in, so the server, this bar and the guard share one rule.
 * 🔁 Their ORDER was re-ruled 11 Nov 2026 (owner: *"Events - People - Shop -
 * Memories - Discover"*, DECISION_LOG "THE ACCOUNT BAR ORDER"); that order is
 * also `accountBarTabs()`'s, and the record below is written in it.
 *
 * ── WHAT IT REPLACES ───────────────────────────────────────────────────────────
 * `HomePillNav`, a hand-rolled floating glass pill (Home · Memories · ＋ · People
 * · Spaces). It was the one phone bar the 2026-09-25 "the phone's bottom bar is
 * anchored" ruling never reached, because it was not a <BottomNav> and so
 * <BottomDock> never wrapped it. It now IS the canonical bar, inside the dock,
 * exactly as the event, supplier and HQ bars are (lint-bottom-nav.mjs).
 *   · "Home" → "Events": same glyph, same door. Two Homes read as one place.
 *   · The raised ＋ knob is GONE (supersedes the 2026-07-29/30 "Create is the
 *     raised knob, dead-centre"). Create lives on the board it starts from.
 *   · "Spaces" → "Shop", and only for an owner. Admin is never a tab.
 *
 * ── EVERY TARGET IS AN EXISTING, RENDERED DOOR ─────────────────────────────────
 * `/dashboard?hub=1` · `/dashboard?seg=people` · `/dashboard?seg=memories` ·
 * `/?discover=1` (and `/vendor-dashboard` as Home's double tap). Home carries `?hub=1` for the reason the avatar sheet's
 * Home does: plain `/dashboard` re-fires the board's auto-jump for a couple with
 * one upcoming event, so "Events" would drop them back inside the wedding they
 * were leaving. The tab still LIGHTS on the board's path (matching ignores the
 * query).
 *
 * ── `data-account-bar` ─────────────────────────────────────────────────────────
 * The wrapper's marker is how the shared top bar knows it is on an account-level
 * screen and draws the mark AND the word "Setnayan" side by side there (owner
 * ruling 4, `front-door.css`) — CSS reading the page, so the shell's JavaScript,
 * which the Maker's at-ceiling first load carries, gains nothing.
 */

export { barSeg, accountBarItems } from '@/lib/account-bar-items';

/*
 * 🔁 THE OTHER TAB KEEPS ITS LAST STATE (T5; owner 9 Nov 2026, DECISION_LOG row 44a4c660, widened 13 Nov to "any
 * menu"): from Discover, Home comes back to the section you left AND the place in it. That is the shared bar's job now,
 * the same for every tab on every bar (`app/_components/nav/tab-memory.ts`, wired in `BottomNav`) — the Home tab's last
 * address is `/dashboard?seg=…`. Re-tapping Home ON Home is the page's to answer (the top, `useTabReselect('home')`).
 */
export function AccountBottomNav({
  tabs,
  boundary,
  hasShop = false,
  asking = null,
  labels = {},
}: {
  tabs: readonly AccountBarTab[];
  boundary?: ShellBoundary;
  hasShop?: boolean;
  /** People waiting on you (the layout's read) — People's mark. null = not read: no mark. */
  asking?: number | null;
  /** The admin's renames (`accountTabLabels`) — the same words the rail draws. */
  labels?: TabLabels;
}) {
  return (
    <div data-account-bar="">
      {/* 📱→🖥 The dock leaves at the shell's line — 701 on both account layouts (plan D5, 2026-11-13). */}
      <BottomDock boundary={boundary}>
        {/* `?seg=` is read on the client; until it is (a static render), the bar draws by path alone — Home lit. */}
        <Suspense fallback={<BottomNav items={accountBarItems(tabs, { hasShop, asking, labels })} />}>
          <BarBySeg tabs={tabs} hasShop={hasShop} asking={asking} labels={labels} />
        </Suspense>
      </BottomDock>
    </div>
  );
}

function BarBySeg({
  tabs,
  hasShop,
  asking,
  labels,
}: {
  tabs: readonly AccountBarTab[];
  hasShop: boolean;
  asking: number | null;
  labels: TabLabels;
}) {
  const seg = useSearchParams()?.get('seg') ?? null;
  return <BottomNav items={accountBarItems(tabs, { hasShop, seg, asking, labels })} />;
}
