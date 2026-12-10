'use client';

import { useLayoutEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CalendarDays, Images, Store, Users } from 'lucide-react';
import { BottomNav } from '@/app/_components/nav/bottom-nav';
import { Screen, Sk, SkCircle } from '@/components/skeletons';
import { LastSeenView } from '@/app/_components/last-seen/last-seen-fallback';

/**
 * /dev/arrival-lab — Today → Guests as the event shell draws it, with no sign-in and no database (owner 10 Dec 2026:
 * *"the transition of today to guest has the same issue"*). The SHIPPED parts: the one `<main class="sn-vt-page">`,
 * the shell template's `PageEnter`, the bottom bar and its slide (`NavSlideController`, mounted by the root layout),
 * the kept-copy mark (`data-page-copy`) and the last-seen view. The waits are the live ones measured on prod:
 *   · Guests  — its loading screen draws the skeleton, then the host's kept copy ("Your last copy · updating…"); the
 *               page lands ~1.5 s later and its first render holds the main thread ~0.9 s (the big list);
 *   · Suppliers — the skeleton, then the last-seen page; the page lands ~1.2 s later;
 *   · Memories — the skeleton only; the page lands ~1.2 s later (a skeleton finishing: the house Quick fade).
 * The words are stand-ins.
 */
export const BASE = '/dev/arrival-lab';
const TABS = [
  { key: 'today', label: 'Today', href: BASE, icon: CalendarDays, activeMatch: BASE, activeMatchExact: true },
  { key: 'guests', label: 'Guests', href: `${BASE}/guests`, icon: Users, activeMatch: `${BASE}/guests`, badge: { count: 5, tone: 'neutral' as const } },
  { key: 'suppliers', label: 'Suppliers', href: `${BASE}/suppliers`, icon: Store, activeMatch: `${BASE}/suppliers` },
  { key: 'memories', label: 'Memories', href: `${BASE}/memories`, icon: Images, activeMatch: `${BASE}/memories` },
];

export function ArrivalShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[rgb(var(--sn-page-bg))] text-ink" data-chrome="app">
      <div className="shell-topbar sticky top-0 z-20 flex h-[51px] items-center border-b border-ink/10 bg-[rgb(var(--sn-page-bg))] px-4 font-semibold">
        SETNAYAN
      </div>
      <main className="sn-vt-page">
        <div data-shell-main>{children}</div>
      </main>
      <BottomNav items={TABS} />
    </div>
  );
}

const NAMES = ['Ana Reyes', 'Miguel Cruz', 'Enrique Iglesias', 'Jason Mraz', 'Lea Salonga', 'Rico Blanco', 'Sarah Geronimo', 'Ely Buendia', 'Regine Velasquez', 'Gary Valenciano', 'Moira Dela Torre', 'Ben Cab'];

function Rows({ note }: { note: string }) {
  return (
    <div className="space-y-4 px-4 pb-28 pt-3">
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-[rgb(var(--sn-accent))] px-3 py-2 text-sn-14 font-semibold text-[rgb(var(--sn-on-accent))]">Guests</span>
        <span className="rounded-full px-3 py-2 text-sn-14">Seats</span>
      </div>
      <p className="text-sn-13 text-ink/60" data-lab-note="">{note}</p>
      <p className="text-sn-22 font-semibold">12 guests</p>
      {NAMES.map((n) => (
        <div key={n} className="flex items-center gap-3 border-t border-ink/10 py-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink/10 text-sn-13">{n.split(' ').map((w) => w[0]).join('')}</span>
          <span className="text-sn-15 font-semibold">{n}</span>
        </div>
      ))}
    </div>
  );
}

function Skeleton({ label }: { label: string }) {
  return (
    <Screen className="space-y-4 px-4 pt-3" label={label}>
      <Sk className="h-10 w-40 rounded-full" />
      <Sk className="h-4 w-3/5 rounded" />
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 border-t border-ink/10 py-3">
          <SkCircle size="h-10 w-10 shrink-0" />
          <Sk className="h-3.5 w-1/2 rounded" />
        </div>
      ))}
    </Screen>
  );
}

/** Guests' loading screen, as `GuestsLastCopy` draws it: the skeleton on the first render, the kept copy once read. */
export function LabGuestsLoading() {
  const [kept, setKept] = useState(false);
  useLayoutEffect(() => setKept(true), []);
  if (!kept) return <Skeleton label="Loading your guests" />;
  return (
    <div data-page-copy="">
      <Rows note="Your last copy · updating…" />
    </div>
  );
}

/** The fresh Guest list: its first render holds the main thread, as the big list does on a phone. */
export function LabGuestsPage() {
  useLayoutEffect(() => {
    const until = performance.now() + 900;
    while (performance.now() < until) {
      /* the big list's first render */
    }
  }, []);
  return (
    <div style={{ display: 'contents' }} data-last-seen-root="guests">
      <Rows note="Updated just now" />
    </div>
  );
}

/** Suppliers' loading screen: the skeleton, then the last-seen page (`LastSeenFallback`). */
export function LabSuppliersLoading() {
  const [kept, setKept] = useState(false);
  useLayoutEffect(() => setKept(true), []);
  if (!kept) return <Skeleton label="Loading your suppliers" />;
  return <LastSeenView html={'<div class="space-y-3 px-4 pt-3"><p>Your suppliers</p><p>Casa Lente · Photo</p><p>Liwanag Lights &amp; Sound</p></div>'} savedAt={Date.now() - 60_000} phase="updating" />;
}

export function LabPlainPage({ title }: { title: string }) {
  return (
    <div className="space-y-3 px-4 pb-28 pt-3">
      <h1 className="text-sn-22 font-semibold">{title}</h1>
      {/* Desktop has no bottom bar: the same doors as plain links, so the walk runs at 1280 too. */}
      <nav className="flex gap-3 text-sn-14 underline" aria-label="Lab doors">
        {TABS.map((t) => (
          <Link key={t.key} href={t.href} data-lab-go={t.href.slice(BASE.length) || '/'}>
            {t.label}
          </Link>
        ))}
      </nav>
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="sn-frame px-3 py-4 text-sn-15">
          {title} · row {i + 1}
        </div>
      ))}
    </div>
  );
}

export function LabSkeleton({ label }: { label: string }) {
  return <Skeleton label={label} />;
}
