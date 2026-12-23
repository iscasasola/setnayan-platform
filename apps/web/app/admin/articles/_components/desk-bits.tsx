/** 📰 The small pieces both desk lists share (owner 8 Dec 2026). Server pieces: no client code. */
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ExternalLink, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { ActionButton } from '@/components/action-button';
import { Badge, type BadgeTone } from '@/app/_components/badge';
import type { DeskState } from '@/lib/articles-desk';
import { formatCount } from '@/lib/format-number';
import { manilaStamp } from '@/lib/manila-clock';

/** "Under review" counts at the right of the head: each a link to its rows. A read that failed says so, never 0. */
export function DeskCounts({ items }: { items: readonly { n: number; word: string; href?: string; on?: boolean }[] | null }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-4 text-sn-md text-ink" data-desk-counts="">
      {items === null
        ? 'Couldn’t read'
        : items.map((i) => {
            const words = (
              <>
                <b className="font-semibold tabular-nums">{formatCount(i.n)}</b> {i.word}
              </>
            );
            return i.href ? (
              <Link key={i.word} href={i.href} scroll={false} aria-current={i.on ? 'true' : undefined} className={`inline-flex min-h-11 items-center gap-1 underline underline-offset-4 ${i.on ? 'decoration-2' : 'decoration-ink/30'}`}>
                {words}
              </Link>
            ) : (
              <span key={i.word} className="inline-flex items-center gap-1">
                {words}
              </span>
            );
          })}
    </div>
  );
}

export function DeskFacts({ rows }: { rows: readonly ({ name: string; value: ReactNode } | null)[] }) {
  return (
    <dl className="divide-y divide-ink/10 border-y border-ink/10">
      {rows.map((r) =>
        r ? (
          <div key={r.name} className="flex min-h-11 items-center justify-between gap-4 py-2 text-sn-md">
            <dt className="text-ink/70">{r.name}</dt>
            <dd className="min-w-0 text-right font-semibold text-ink [overflow-wrap:anywhere]">{r.value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

/** The card's head: what it is, "1 of 5", and ‹ › to the next one beside it (from 1024; a phone has the sheet's ✕). */
export function DeskCardHead({ title, at, of, prev, next }: { title: string; at: number; of: number; prev: string | null; next: string | null }) {
  const step = (href: string | null, name: string, Icon: typeof ChevronLeft) =>
    href ? (
      <Link href={href} scroll={false} aria-label={name} className="sn-press grid h-11 w-11 place-items-center rounded-full">
        <Icon aria-hidden className="h-5 w-5" />
      </Link>
    ) : (
      <span className="grid h-11 w-11 place-items-center text-ink/30">
        <Icon aria-hidden className="h-5 w-5" />
      </span>
    );
  return (
    <div className="flex min-h-11 items-center gap-2 pr-12 lg:pr-0">
      <h2 id="desk-card-title" className="text-sn-xl font-semibold text-ink">
        {title}
      </h2>
      <span className="text-sn-md tabular-nums text-ink/70">
        {formatCount(at)} of {formatCount(of)}
      </span>
      <span className="ml-auto hidden items-center lg:flex">
        {step(prev, 'The one before', ChevronLeft)}
        {step(next, 'The next one', ChevronRight)}
      </span>
    </div>
  );
}

const STATE: Record<DeskState, { tone: BadgeTone; word: string }> = {
  public: { tone: 'ok', word: 'Public' },
  'to-come': { tone: 'quiet', word: 'To come' },
  held: { tone: 'wait', word: 'Held' },
  down: { tone: 'no', word: 'Taken down' },
};
/** "Public" · "Shows Dec 26" · "Held" · "Taken down". */
export function StateBadge({ state, publishedAt }: { state: DeskState; publishedAt: string | null }) {
  const s = STATE[state];
  return (
    <Badge tone={s.tone} data="desk-state">
      {state === 'to-come' && publishedAt ? `Shows ${manilaStamp(publishedAt).split(',')[0]}` : s.word}
    </Badge>
  );
}

/** A read that failed: what broke, what is still true, Try again. */
export function DeskFailed({ broke, still, retryHref }: { broke: string; still: string; retryHref: string }) {
  return (
    <div role="alert" className="sn-frame max-w-2xl space-y-3 p-5" data-desk-failed="">
      <p className="text-sn-lg font-semibold text-ink">{broke}</p>
      <p className="text-sn-base text-ink/70">{still}</p>
      <ActionButton tone="brand" main icon={<RotateCw aria-hidden />} label="Try again" href={retryHref} prefetch={false} />
    </div>
  );
}

export function DeskNone({ title, line, children }: { title: string; line: string; children?: ReactNode }) {
  return (
    <div className="sn-frame max-w-2xl space-y-1 p-5" data-desk-none="">
      <p className="text-sn-lg font-semibold text-ink">{title}</p>
      <p className="text-sn-base text-ink/70">{line}</p>
      {children}
    </div>
  );
}

export function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-1.5 text-sn-base text-ink underline decoration-ink/30 underline-offset-4">
      {children}
      <ExternalLink aria-hidden className="h-4 w-4" />
    </a>
  );
}

/** One row of a desk list. The open one is marked from 1024, where its card stands beside the list. */
export function DeskRow({ href, on, title, line, right }: { href: string; on: boolean; title: string; line: string; right: ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        scroll={false}
        data-desk-row=""
        aria-current={on ? 'true' : undefined}
        className={`sn-press flex min-h-16 items-center gap-3 px-4 py-2.5 ${on ? 'lg:bg-ink/[0.06]' : ''}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sn-lg font-semibold text-ink">{title}</span>
          <span className="block truncate text-sn-md text-ink/70">{line}</span>
        </span>
        <span className="flex flex-none flex-col items-end gap-1 text-sn-sm text-ink">{right}</span>
      </Link>
    </li>
  );
}

export function DeskList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ul aria-label={label} className="sn-frame sn-frame-flush divide-y divide-ink/10 overflow-hidden">
      {children}
    </ul>
  );
}

export function DeskColumns({ list, card }: { list: ReactNode; card: ReactNode }) {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-6">
      <div className="min-w-0">{list}</div>
      <div className="min-w-0">{card}</div>
    </div>
  );
}
