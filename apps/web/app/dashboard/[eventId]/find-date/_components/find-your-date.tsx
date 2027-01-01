'use client';

/**
 * "Find your date" — couple-facing Schedule Matrix view.
 *
 * Renders the two rollups from Schedule_Matrix_and_Date_Finder_2026-06-02.md §5:
 *   View 1 — candidate dates ranked by how well they merge the couple's vendors
 *            (must-haves covered → top picks kept).
 *   View 2 — tap a date → "who works together here" (the per-category combo).
 * Folded into one scannable list: each ranked date expands to reveal its combo.
 *
 * Pin a non-negotiable vendor → the dates re-rank client-side so only dates
 * that keep that vendor float to the top.
 *
 * Honesty (RA-10173-clean, per the lock): a vendor with no calendar data reads
 * as "no conflict on file — confirm", never "confirmed free". Off-platform
 * picks (no marketplace id) can't be checked at all. We never assert more than
 * the calendar actually tells us.
 */
import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CalendarSearch,
  Check,
  X,
  HelpCircle,
  Star,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import type { MatrixDate, ScheduleMatrix } from '@/lib/schedule-matrix';
import { formatCount } from '@/lib/format-number';

/** A2-H16: `canSetDate` = the viewer may open the date settings (the couple). Anyone else gets plain words, never a
 *  door that 404s for them. */
type Props = { eventId: string; matrix: ScheduleMatrix & { canSetDate?: boolean } };

function Shell({ children }: { children: ReactNode }) {
  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-terracotta/10 text-terracotta">
          <CalendarSearch aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <h1 data-page-name="" className="text-3xl font-semibold tracking-tight sm:text-4xl">Find your date</h1>
        <p className="max-w-prose text-base text-ink/65">
          We check the dates you&apos;re considering against your shortlisted suppliers, so you can
          pick the date that keeps the most of them — and see who works together on each.
        </p>
      </header>
      {children}
    </section>
  );
}

/**
 * The helpers below are shared with Details › Date › "Help me choose"
 * (`find-date-in-parts.tsx`), which lays this same finder out in the Maker's
 * three parts — one ranking, one set of words.
 */
/** Does the pinned vendor stay available on this date? (open or off-platform). */
function dateKeepsPinned(date: MatrixDate, pinnedKey: string | null): boolean {
  if (!pinnedKey) return true;
  for (const cat of date.categories) {
    for (const v of cat.vendors) {
      if (v.key === pinnedKey) return v.state === 'open' || v.state === 'unknown';
    }
  }
  // Pinned vendor isn't on this date's grid at all → treat as not-blocking.
  return true;
}

export function rankWithPin(dates: MatrixDate[], pinnedKey: string | null): MatrixDate[] {
  const ranked = [...dates].sort((a, b) => {
    const ap = dateKeepsPinned(a, pinnedKey) ? 1 : 0;
    const bp = dateKeepsPinned(b, pinnedKey) ? 1 : 0;
    return (
      bp - ap ||
      b.coveredCount - a.coveredCount ||
      b.topPicksKept - a.topPicksKept ||
      a.dateKey.localeCompare(b.dateKey)
    );
  });
  return ranked.map((d, i) => ({ ...d, isBest: i === 0 && d.totalCategories > 0 }));
}

/** How many of the suppliers this date leans on have no calendar we can see: covered, but never "free" (walk, 31 Dec 2026). */
export function toConfirm(date: MatrixDate): number {
  return date.categories.filter((c) => c.covered && c.vendors.find((v) => v.state === 'open' || v.state === 'unknown')?.state === 'unknown').length;
}

export function coverageHeadline(date: MatrixDate): string {
  // Only reachable in Details (`find-date-in-parts.tsx`): with no suppliers picked there is nothing to count.
  if (date.totalCategories === 0) return 'No suppliers to check yet';
  if (date.totalCategories === 1) {
    if (date.coveredCount === 0) return 'No supplier on your list is free';
    if (toConfirm(date) > 0) return 'No conflict on file, confirm';
    return date.topPicksKept === 1 ? 'Your supplier is free' : 'Free with another supplier on your list';
  }
  const swaps = date.coveredCount - date.topPicksKept;
  if (date.coveredCount === date.totalCategories) {
    if (date.topPicksKept === date.totalCategories) {
      return `All ${formatCount(date.totalCategories)} categories covered · keeps every top pick`;
    }
    return `All ${formatCount(date.totalCategories)} covered · ${swaps} swap${swaps === 1 ? '' : 's'}`;
  }
  return `${formatCount(date.coveredCount)} of ${formatCount(date.totalCategories)} categories covered`;
}

export function comboSummary(date: MatrixDate): string {
  const swaps = date.coveredCount - date.topPicksKept;
  const missing = date.totalCategories - date.coveredCount;
  if (missing > 0) {
    return `${missing} categor${missing === 1 ? 'y has' : 'ies have'} no free option on this date.`;
  }
  const ask = toConfirm(date);
  if (ask > 0) {
    return `No conflict on file. Confirm this date with ${formatCount(ask)} supplier${ask === 1 ? '' : 's'} whose calendar we can’t see.`;
  }
  if (swaps === 0) return 'This date works — your full team is free.';
  return `This date works — ${swaps} swap${swaps === 1 ? '' : 's'} to assemble your full team.`;
}

export function CategoryLine({ cat }: { cat: MatrixDate['categories'][number] }) {
  const top = cat.vendors[0];
  if (!cat.covered) {
    return (
      <li className="flex items-start gap-2 py-1.5 text-sm">
        <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-red-500 dark:text-[rgb(var(--color-danger))]" strokeWidth={2} />
        <span>
          <span className="font-medium text-ink/85">{cat.label}</span>
          <span className="text-ink/70"> — no free option on this date</span>
        </span>
      </li>
    );
  }
  // Covered + top pick kept.
  if (cat.topPickKept) {
    const unknown = top?.state === 'unknown';
    return (
      <li className="flex items-start gap-2 py-1.5 text-sm">
        {unknown ? (
          <HelpCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink/70" strokeWidth={2} />
        ) : (
          <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success-600" strokeWidth={2.25} />
        )}
        <span>
          <span className="font-medium text-ink/85">{cat.label}</span>
          <span className="text-ink/70"> — {top?.name}</span>
          {unknown ? (
            <span className="text-ink/70"> · no conflict on file, confirm</span>
          ) : (
            <span className="text-success-700"> · free</span>
          )}
        </span>
      </li>
    );
  }
  // Covered via a swap — top busy, a backup is free.
  const firstFree = cat.vendors.find((v) => v.state === 'open' || v.state === 'unknown');
  const swapUnknown = firstFree?.state === 'unknown';
  return (
    <li className="flex items-start gap-2 py-1.5 text-sm">
      <ArrowRight aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" strokeWidth={2} />
      <span>
        <span className="font-medium text-ink/85">{cat.label}</span>
        <span className="text-ink/70"> — </span>
        <span className="text-ink/70 line-through">{top?.name}</span>
        <span className="text-red-600 dark:text-[rgb(var(--color-danger))]"> booked</span>
        <span className="text-ink/70"> → {firstFree?.name}</span>
        {swapUnknown ? (
          <span className="text-ink/70"> · confirm</span>
        ) : (
          <span className="text-success-700"> · free</span>
        )}
      </span>
    </li>
  );
}

function DateCard({
  date,
  expanded,
  onToggle,
}: {
  date: MatrixDate;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <li className="py-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-ink/[0.02] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold tracking-tight">{date.label}</span>
            <span className="text-xs uppercase tracking-[0.06em] text-ink/70">
              {date.dow}
            </span>
            {date.isBest ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-terracotta/15 px-2 py-0.5 text-xs font-medium text-terracotta-700">
                <Star aria-hidden className="h-3 w-3" strokeWidth={2.25} />
                Best match
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-sm text-ink/70">{coverageHeadline(date)}</p>
        </div>
        <ChevronDown
          aria-hidden
          className={`h-5 w-5 shrink-0 text-ink/70 transition-transform ${expanded ? 'rotate-180' : ''}`}
          strokeWidth={2}
        />
      </button>
      {expanded ? (
        <div className="border-t border-ink/10 px-4 py-3">
          <p className="mb-1 text-xs uppercase tracking-[0.06em] text-ink/70">
            Who works together on {date.label}
          </p>
          <ul className="divide-y divide-ink/[0.06]">
            {date.categories.map((cat) => (
              <CategoryLine key={cat.category} cat={cat} />
            ))}
          </ul>
          <p className="mt-2.5 text-sm font-medium text-ink/75">{comboSummary(date)}</p>
        </div>
      ) : null}
    </li>
  );
}

export function FindYourDate({ eventId, matrix }: Props) {
  const canSetDate = matrix.canSetDate ?? false;
  const base = `/dashboard/${eventId}`;

  if (!matrix.hasDate) {
    return (
      <Shell>
        <div className="py-2 text-center">
          <p className="text-sm text-ink/65">
            Set the dates you&apos;re considering first — then we&apos;ll find which one keeps the
            most of your suppliers free.
          </p>
          {canSetDate ? (
            <Link
              href={`${base}/date-selection`}
              className="ab ab-brand ab-main inline-flex min-h-11 items-center justify-center gap-1.5 mt-4"
            >
              Set your date
              <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2} />
            </Link>
          ) : (
            <p className="mt-4 text-sm text-ink/65">The couple sets the dates from their event settings.</p>
          )}
        </div>
      </Shell>
    );
  }

  if (!matrix.hasShortlist) {
    return (
      <Shell>
        <div className="py-2 text-center">
          <p className="text-sm text-ink/65">
            Shortlist a few suppliers first — then we&apos;ll check their calendars against your
            dates and recommend the date that keeps the most of them.
          </p>
          <Link
            href={`${base}/vendors`}
            className="ab ab-brand ab-main inline-flex min-h-11 items-center justify-center gap-1.5 mt-4"
          >
            Shortlist suppliers
            <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2} />
          </Link>
        </div>
      </Shell>
    );
  }

  return <FindYourDateBody matrix={matrix} base={base} canSetDate={canSetDate} />;
}

function FindYourDateBody({ matrix, base, canSetDate }: { matrix: ScheduleMatrix; base: string; canSetDate: boolean }) {
  const [pinned, setPinned] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(matrix.dates[0]?.dateKey ?? null);

  const dates = useMemo(
    () => (matrix.exactDate ? matrix.dates : rankWithPin(matrix.dates, pinned)),
    [matrix.dates, matrix.exactDate, pinned],
  );

  // Flat unique vendor list (key + name + category label) for the pin selector.
  const pinOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: { key: string; name: string; label: string }[] = [];
    for (const cat of matrix.dates[0]?.categories ?? []) {
      for (const v of cat.vendors) {
        if (v.state === 'unknown' || seen.has(v.key)) continue;
        seen.add(v.key);
        out.push({ key: v.key, name: v.name, label: cat.label });
      }
    }
    return out;
  }, [matrix.dates]);

  return (
    <Shell>
      {matrix.offPlatformCount > 0 ? (
        <p className="rounded-md border border-ink/10 bg-cream px-3 py-2 text-xs text-ink/70">
          {formatCount(matrix.offPlatformCount)} of your suppliers {matrix.offPlatformCount === 1 ? 'is' : 'are'}{' '}
          off-platform — we can&apos;t see their calendar, so they show as &ldquo;confirm
          directly.&rdquo;
        </p>
      ) : null}

      {!matrix.exactDate && pinOptions.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.06em] text-ink/70">
            Pin a must-have
          </p>
          <div className="flex flex-wrap gap-2">
            {pinOptions.map((o) => {
              const active = pinned === o.key;
              return (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => setPinned(active ? null : o.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
                    active
                      ? 'border-terracotta bg-terracotta/10 text-terracotta-700'
                      : 'border-ink/15 bg-cream text-ink/70 hover:border-terracotta/40'
                  }`}
                >
                  <Star
                    aria-hidden
                    className={`h-3.5 w-3.5 ${active ? 'fill-terracotta text-terracotta' : 'text-ink/70'}`}
                    strokeWidth={2}
                  />
                  {o.name}
                </button>
              );
            })}
          </div>
          {pinned ? (
            <p className="text-xs text-ink/70">
              Dates that keep your pinned supplier free are listed first.{' '}
              <button
                type="button"
                onClick={() => setPinned(null)}
                className="font-medium text-terracotta-700 underline"
              >
                Clear
              </button>
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-3">
        {!matrix.exactDate ? (
          <p className="text-xs uppercase tracking-[0.06em] text-ink/70">
            Your dates — ranked by how well they merge your suppliers
          </p>
        ) : (
          <p className="text-xs uppercase tracking-[0.06em] text-ink/70">
            Your date
          </p>
        )}
        <ul className="space-y-3">
          {dates.map((d) => (
            <DateCard
              key={d.dateKey}
              date={d}
              expanded={openKey === d.dateKey}
              onToggle={() => setOpenKey(openKey === d.dateKey ? null : d.dateKey)}
            />
          ))}
        </ul>
      </div>

      {!canSetDate ? null : matrix.exactDate ? (
        <p className="text-sm text-ink/70">
          Considering other dates?{' '}
          <Link href={`${base}/date-selection`} className="font-medium text-terracotta-700 underline">
            Set a month or a date range
          </Link>{' '}
          to compare which date merges your suppliers best.
        </p>
      ) : (
        <p className="text-sm text-ink/70">
          Found the date?{' '}
          <Link href={`${base}/date-selection`} className="font-medium text-terracotta-700 underline">
            Lock it in your date settings
          </Link>
          .
        </p>
      )}
    </Shell>
  );
}
