import type { ReactNode } from 'react';
import { Screen, Sk } from '@/components/skeletons';

/**
 * lock-card.tsx — THE ONE CARD wherever something is sold or locked (Phase 8, board 6,
 * `build-sessions/phase8-layouts-2026-12-08/layout-lock-card.html`).
 *
 * It is the Live stream card the owner approved on 16 Nov and confirmed on 8 Dec ("built as drawn", corpus
 * `prototypes/event_pages_memories_doors_2026-11-16/`, panel p-live): an eyebrow, the promise, one line, ONE action
 * with the price beside it, a fine line under it, then "What you'll have". From 600 px the card sits at 400 px with
 * the list beside it.
 *
 * It draws; it decides nothing. The page resolves the state (buy, verifying, active, ended, couldn't read) and hands
 * in the one action and the words that go with it. 🔒 No price is typed here: `price` is a node the page has already
 * read from the catalogue (`formatPhp`), or the honest "Couldn't read" when that read failed.
 */

export type LockCardItem = { title: string; line: string };

export function LockCard({
  eyebrow,
  title,
  line,
  action,
  price,
  status,
  fine,
  itemsTitle = 'What you’ll have',
  items,
  data,
}: {
  eyebrow: string;
  title: string;
  line: string;
  /** The ONE action: a buy, Try again, Open controller, or the state word that takes the button's place. */
  action: ReactNode;
  /** Beside the action. The catalogue price, "Couldn't read", or nothing once the price no longer matters. */
  price?: ReactNode;
  /** A state pill beside the action (Verifying payment, Active on this event, Event ended): `statusPillForState`. */
  status?: { label: string; tone: 'accent' | 'muted' | 'success' } | null;
  /** The quiet lines under the action, in order. */
  fine?: ReactNode[];
  itemsTitle?: string;
  items: LockCardItem[];
  data?: string;
}) {
  return (
    <div className="grid gap-sn-4 sm:grid-cols-[400px_minmax(0,1fr)] sm:items-start" data-lock-card={data ?? ''}>
      <section className="sn-frame space-y-sn-2 p-sn-4" aria-labelledby={data ? `lock-card-${data}` : undefined}>
        <p className="sn-eye">{eyebrow}</p>
        <h2 id={data ? `lock-card-${data}` : undefined} className="text-sn-3xl font-semibold leading-tight tracking-tight text-ink">
          {title}
        </h2>
        <p className="text-sn-base leading-snug text-ink/70">{line}</p>
        <div className="flex flex-wrap items-center gap-sn-3 pt-sn-2" data-lock-card-act="">
          {action}
          {price ? (
            <b className="text-sn-xl font-semibold tabular-nums text-ink" data-lock-card-price="">
              {price}
            </b>
          ) : null}
          {status ? (
            <span
              data-lock-card-status={status.tone}
              className={`inline-flex items-center rounded-full px-sn-2 py-0.5 text-sn-xs font-semibold ${
                status.tone === 'success'
                  ? 'bg-[rgb(var(--color-ok)/0.12)] text-[rgb(var(--color-ok))]'
                  : status.tone === 'accent'
                    ? 'bg-[rgb(var(--color-warn)/0.14)] text-[rgb(var(--color-warn))]'
                    : 'bg-ink/5 text-ink/60'
              }`}
            >
              {status.label}
            </span>
          ) : null}
        </div>
        {fine?.filter(Boolean).map((f, i) => (
          <p key={i} className="text-sn-md leading-snug text-ink/60" data-lock-card-fine="">
            {f}
          </p>
        ))}
      </section>
      <section aria-label={itemsTitle} className="space-y-sn-2">
        <p className="sn-eye">{itemsTitle}</p>
        <ul className="sn-frame divide-y divide-ink/10">
          {items.map((it) => (
            <li key={it.title} className="px-sn-4 py-sn-3">
              <p className="text-sn-lg font-semibold text-ink">{it.title}</p>
              <p className="text-sn-md text-ink/60">{it.line}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/**
 * 👻 The card while the page reads (board 6, "Loading": "the name, What you'll have and the button word show at once.
 * The price and the lines are grey."). It draws only what the card draws: no tiles, no boards.
 */
export function LockCardGhost({
  eyebrow,
  actionLabel,
  fine,
  itemsTitle = 'What you’ll have',
  rows = 4,
}: {
  eyebrow: string;
  actionLabel: string;
  fine?: string;
  itemsTitle?: string;
  rows?: number;
}) {
  return (
    <Screen className="space-y-sn-4">
      <div className="grid gap-sn-4 sm:grid-cols-[400px_minmax(0,1fr)] sm:items-start" aria-hidden data-lock-card-ghost="">
        <div className="sn-frame space-y-sn-2 p-sn-4">
          <p className="sn-eye">{eyebrow}</p>
          <Sk className="h-7 w-56 max-w-full rounded" />
          <Sk className="h-4 w-full rounded" />
          <div className="flex items-center gap-sn-3 pt-sn-2">
            <span className="ab ab-brand ab-main pointer-events-none">{actionLabel}</span>
            <Sk className="h-5 w-20 rounded" />
          </div>
          {fine ? <p className="text-sn-md text-ink/60">{fine}</p> : null}
        </div>
        <div className="space-y-sn-2">
          <p className="sn-eye">{itemsTitle}</p>
          <ul className="sn-frame divide-y divide-ink/10">
            {Array.from({ length: rows }, (_, i) => (
              <li key={i} className="space-y-sn-1 px-sn-4 py-sn-3">
                <Sk className="h-4 w-40 max-w-full rounded" />
                <Sk className="h-3 w-56 max-w-full rounded" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Screen>
  );
}
