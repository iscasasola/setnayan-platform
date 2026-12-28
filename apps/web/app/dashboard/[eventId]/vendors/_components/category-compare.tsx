'use client';

/**
 * S8 · COMPARE IN A CATEGORY (owner-approved drawing `prototypes/suppliers_simplest_2026-12-02/`, 3 Dec 2026): the
 * suppliers on My list in one category, side by side — two on a phone, three on a computer, swipe for the rest. The
 * quote is on top (what a couple chooses on); a supplier with no quote shows their card's "from" and offers Ask for a
 * quote. ★ is My list's own ★ (handed in, one write path); See quote opens that supplier's chat; Help me choose is the
 * shipped date helper. Every cell is `lib/category-compare.ts`.
 */
import { MessageSquare, Send, Sparkles, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { useClosedReason } from '@/app/dashboard/[eventId]/_components/closed-controls';
import { ActionButton } from '@/components/action-button';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { openSuppliersFactSheet } from '@/lib/suppliers-fact-sheets';
import { compareColumnOf, compareCountLine, COMPARE_WORDS, type CompareFacts } from '@/lib/category-compare';
import type { ListRow } from '@/lib/my-list';

const ACTION_WORDS = { quote: COMPARE_WORDS.seeQuote, chat: COMPARE_WORDS.openChat, ask: COMPARE_WORDS.ask } as const;
const DATE_TONE = { ok: 'text-cat-booked', bad: 'text-cat-asked', quiet: 'text-ink/70' } as const;

export function CategoryCompare({
  label,
  rows,
  facts,
  dateLabel,
  nowMs,
  starredNow,
  onStar,
  onClose,
}: {
  label: string;
  rows: readonly ListRow[];
  facts: Readonly<Record<string, CompareFacts>>;
  /** "Jun 12" — the date row's name; null when there is no committed day (the row is not drawn). */
  dateLabel: string | null;
  nowMs: number;
  starredNow: (r: ListRow) => boolean;
  onStar: (r: ListRow) => void;
  onClose: () => void;
}) {
  const closed = useClosedReason('vendors');
  const hasDay = dateLabel != null;
  const cols = rows.map((r) => ({ row: r, col: compareColumnOf(r, r.quotePhp, facts[r.vendorId], nowMs) }));
  const lines: Array<{ key: string; name: string; cell: (c: (typeof cols)[number]['col']) => ReactNode }> = [
    {
      key: 'quote',
      name: COMPARE_WORDS.quote,
      cell: (c) => <span className={`tabular-nums ${c.quote.from ? 'text-ink/70' : 'font-semibold text-ink'}`}>{c.quote.words}</span>,
    },
    { key: 'until', name: COMPARE_WORDS.goodUntil, cell: (c) => c.goodUntil },
    { key: 'included', name: COMPARE_WORDS.included, cell: (c) => c.included },
    ...(dateLabel
      ? [{ key: 'date', name: dateLabel, cell: (c: (typeof cols)[number]['col']) => <span className={DATE_TONE[c.date.tone]}>{c.date.words}</span> }]
      : []),
    { key: 'rating', name: COMPARE_WORDS.rating, cell: (c) => c.rating },
    { key: 'replies', name: COMPARE_WORDS.replies, cell: (c) => c.replies },
  ];
  return (
    <RiseScreen
      title={label}
      line={compareCountLine(Math.min(2, rows.length), rows.length)}
      onClose={onClose}
      data="category-compare"
      actions={
        // No committed day yet → the same door sets one (as Build's line did); with one → the days they all can do.
        <ActionButton
          tone="neutral"
          icon={Sparkles}
          label={hasDay ? COMPARE_WORDS.help : COMPARE_WORDS.setDate}
          name={hasDay ? 'Help me choose — the days every one of them can do' : COMPARE_WORDS.setDate}
          onClick={() => openSuppliersFactSheet('date', hasDay)}
        />
      }
    >
      <div className="flex snap-x snap-mandatory scroll-pl-28 overflow-x-auto px-4 pb-6 pt-3" data-category-compare="">
        {/* The row names stay put while the columns swipe. */}
        <dl className="sticky left-0 z-[1] w-24 shrink-0 bg-cream pr-2 text-sn-sm text-ink/70" aria-hidden>
          <dt className="h-16" />
          {lines.map((l) => (
            <dd key={l.key} className="flex min-h-12 items-start border-t border-ink/10 py-2">
              {l.name}
            </dd>
          ))}
        </dl>
        {cols.map(({ row, col }) => {
          const on = starredNow(row);
          return (
            <section
              key={col.vendorId}
              aria-label={col.name}
              data-compare-col={col.vendorId}
              className="w-[calc((100%-6rem)/2)] shrink-0 snap-start pr-3 lg:w-[calc((100%-6rem)/3)]"
            >
              <div className="flex h-16 items-center gap-2">
                {col.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the list's own stored thumbnail
                  <img src={col.photoUrl} alt="" className="h-9 w-9 shrink-0 rounded-[var(--m-r-8)] object-cover" />
                ) : null}
                <b className="line-clamp-2 min-w-0 text-sn-base text-ink">{col.name}</b>
              </div>
              <dl>
                {lines.map((l) => (
                  <div key={l.key} className="min-h-12 border-t border-ink/10 py-2 text-sn-sm text-ink" data-compare-cell={l.key}>
                    <dt className="sr-only">{l.name}</dt>
                    <dd className="break-words">{l.cell(col)}</dd>
                  </div>
                ))}
              </dl>
              {/* A phone's column is about 104 px: the star stands over the press and its words wrap. Side by side they ran
                  over the next supplier's, and the overflow pushed the first column under the row names. */}
              <div className="flex flex-col items-start gap-1 border-t border-ink/10 pt-2 sm:flex-row sm:items-center">
                {col.planGroupId ? (
                  <button
                    type="button"
                    className="sn-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:cursor-default"
                    aria-pressed={on}
                    aria-label={col.starLocked ? `${col.name} is in your set` : on ? `Take ${col.name} out of your set` : `Put ${col.name} in your set`}
                    disabled={col.starLocked || closed != null}
                    data-compare-star={on ? 'on' : 'off'}
                    onClick={() => onStar(row)}
                  >
                    <Star className={`h-5 w-5 ${on ? 'fill-current text-terracotta' : 'text-ink/50'}`} strokeWidth={1.75} aria-hidden />
                  </button>
                ) : null}
                {col.action ? (
                  <ActionButton
                    tone="neutral"
                    icon={col.action.kind === 'ask' ? Send : MessageSquare}
                    label={ACTION_WORDS[col.action.kind]}
                    name={`${ACTION_WORDS[col.action.kind]} — ${col.name}`}
                    href={col.action.href}
                    data-compare-action={col.action.kind}
                    className="max-sm:!max-w-full max-sm:!whitespace-normal max-sm:!px-3 max-sm:!text-center max-sm:!leading-tight max-sm:[&_svg]:!hidden"
                  />
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </RiseScreen>
  );
}
