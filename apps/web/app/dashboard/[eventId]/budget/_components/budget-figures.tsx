/**
 * <BudgetFigures> — THE PRESENTATIONAL HALF OF THE BUDGET SUMMARY (THE ONE BUILD, B2 §2.3, 8 Nov 2026 — owner v77
 * "the supplier's Payment is like the budget planner"). Split out of `BudgetSummary` unchanged so TWO pages draw the
 * same figures one way (3 Dec 2026: an unread figure says "Couldn't read", never "—"; the couple's four sit in one row from
 * the tablet up):
 *
 *   · the couple's Budget (`budget-summary.tsx`) — Target (edited in place, its own cell) · Agreed · Paid · Owed;
 *   · the supplier's Payment page for one client (`clients/[eventId]/_pages/payment.tsx`) — Agreed · Paid · To collect.
 *
 * The figures two by two as ROWS (no tile, no box), one meter, the legend with its right-hand words, one "Next" line.
 * No hooks and no data: the caller hands in what it read, so a server page and the couple's client island both mount
 * it. A figure nobody measured is `null` and says "Couldn’t read" (never ₱0, never "—"); a partial read says so beside the meter.
 *
 * Owner of this file: lane C1 (spec §9 #12).
 */
import type { ReactNode } from 'react';
import { Count, Fill } from '@/components/count';
import { formatPhp } from '@/lib/orders';
import { shortDate } from '@/lib/budget-page-view';
import { NOT_SHARED } from '@/lib/budget-tile-committed';
import styles from './budget-page.module.css';

/**
 * A peso figure. Whole pesos count to their value (Rule 2 of the button rule); a figure carrying centavos is printed
 * exact and still, because `Count` steps through whole numbers and this page is the couple's books.
 */
export function Peso({ value, id, className }: { value: number; id?: string; className?: string }) {
  if (Number.isInteger(value)) {
    // The NAMED format ("peso", `formatPhpRounded` — the same "₱12,500" as `formatPhp` for a whole peso): a name crosses
    // from a server page to the client `Count`; a function does not (the supplier's Payment page draws this on the
    // server — found in the THE ONE BUILD lab, 8 Nov).
    return <Count value={value} format="peso" id={id} className={className} />;
  }
  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {formatPhp(value)}
    </span>
  );
}

/** One cell of the two-by-two: its label line, and either a measured figure or a body of its own (the Target editor). */
export type BudgetFigureCell = {
  /** `data-budget-cell` — "target" · "agreed" · "paid" · "owed" · "collect". */
  key: string;
  label: ReactNode;
  /** A figure, `null` when nobody measured it, `'closed'` when this reader's seat can't know it (`NOT_SHARED`). Ignored when `body` is given. */
  value?: number | null | 'closed';
  /** The cell's own body in place of a figure (the couple's Target field, edited in place). */
  body?: ReactNode;
  id?: string;
  tone?: 'ok' | 'wine' | null;
  /** A floor, drawn with a "+" ("₱994,400+ — at least this"). */
  atLeast?: boolean;
  /** A short line under the figure ("₱20,000 paid past what was agreed"). */
  note?: ReactNode;
};

export type BudgetFiguresNext =
  | {
      amountPhp: number;
      name: string;
      dueDate: string | null;
      action: ReactNode;
      /** Optional due words that replace the bare day ("Was due Nov 13") — the plan row's own badge words. */
      dueText?: string | null;
      /** Past due: the due words draw in the wine "bad news" tone. */
      late?: boolean;
      /** Its day has passed (`isPastDue`) — the line says "Overdue … · since Nov 13", never "Next … · Nov 13". */
      overdue?: boolean;
    }
  | 'unread'
  | null;

export function BudgetFigures({
  label,
  columns = 2,
  tour,
  marks,
  cells,
  meter,
  swatches,
  right,
  next,
}: {
  /** The section's name ("Budget summary" · "Payment summary"). */
  label: string;
  /** Figures per row — the couple's four (one row from 701 px, two by two on a phone), or v113 Payment's one row of three. */
  columns?: 2 | 3 | 4;
  /** 🔦 The spotlight anchor on the section (`data-tour`). */
  tour?: string;
  /** Data hooks for the host's own guards. */
  marks?: Record<`data-${string}`, string>;
  cells: readonly BudgetFigureCell[];
  /** The meter's three fills, in percent (`budgetMeter`). */
  meter: { agreedPct: number; paidPct: number; overPct: number; ids?: { agreed: string; paid: string; over: string } };
  swatches: ReadonlyArray<'paid' | 'agreed' | 'target'>;
  /** The legend's right-hand words ("₱X left of target" · "part of this couldn't load"). */
  right?: ReactNode;
  /** The Next line; the couple's Budget has none since 3 Dec (Due next lists every payment). */
  next?: BudgetFiguresNext;
}) {
  const ids = meter.ids ?? { agreed: 'budget-agreed', paid: 'budget-paid', over: 'budget-over' };
  const sw = { paid: styles.swPaid, agreed: styles.swAgreed, target: styles.swTarget } as const;
  return (
    <section className={`${styles.page} ${styles.sum}`} aria-label={label} data-tour={tour} {...marks}>
      <div
        className={styles.grid}
        data-cols={columns}
        style={columns === 3 ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}
      >
        {cells.map((c) => (
          <div key={c.key} className={styles.cell} data-budget-cell={c.key}>
            <div className={styles.k}>{c.label}</div>
            {c.body !== undefined ? c.body : <Figure value={c.value ?? null} id={c.id ?? `budget-${c.key}`} tone={c.tone ?? null} atLeast={c.atLeast ?? false} />}
            {c.note ? <span className={styles.vNote}>{c.note}</span> : null}
          </div>
        ))}
      </div>

      <div className={styles.meter} role="presentation">
        <Fill value={meter.agreedPct} id={ids.agreed} className={styles.meterAgreed} />
        <Fill value={meter.paidPct} id={ids.paid} className={styles.meterPaid} />
        <Fill value={meter.overPct} id={ids.over} className={styles.meterOver} />
      </div>
      <div className={styles.legend}>
        {swatches.map((s) => (
          <span key={s}>
            <i className={sw[s]} />
            {s}
          </span>
        ))}
        {right ?? null}
      </div>

      {next === undefined || next === null ? null : next === 'unread' ? (
        <div className={styles.nextdue} data-budget-next="unread">
          <span className={styles.mute}>Next</span>
          <span className={`${styles.nextTxt} ${styles.mute}`}>couldn&rsquo;t check</span>
        </div>
      ) : (
        <div className={styles.nextdue} data-budget-next={next.late || next.overdue ? 'overdue' : ''}>
          <span className={styles.mute}>{next.late || next.overdue ? 'Overdue' : 'Next'}</span>
          <span className={styles.nextTxt}>
            <b className={styles.num}>
              <Peso value={next.amountPhp} id="budget-next" />
            </b>{' '}
            · {next.name}
            {next.dueText ? (
              <>
                {' · '}
                <span className={next.late ? styles.wine : undefined} data-budget-next-late={next.late ? '' : undefined}>
                  {next.dueText}
                </span>
              </>
            ) : next.dueDate ? (
              ` · ${next.overdue ? 'since ' : ''}${shortDate(next.dueDate)}`
            ) : (
              ''
            )}
          </span>
          {next.action}
        </div>
      )}
    </section>
  );
}

/** The legend's right-hand words in the meter's own type — "₱X left of target", red when it is the bad news. */
export function BudgetLegendRight({ children, wine = false, partial = false }: { children: ReactNode; wine?: boolean; partial?: boolean }) {
  return (
    <span className={`${styles.left}${partial ? '' : ` ${styles.num}`}${wine ? ` ${styles.wine}` : ''}`} data-budget-partial={partial ? '' : undefined}>
      {children}
    </span>
  );
}

/** The Next line's action — a link in the meter's own "go" style ("Pay ›" · "Ask ›" · "Check ›"). */
export function BudgetNextLink({ href, children, mark }: { href: string; children: ReactNode; mark?: string }) {
  return (
    <a className={styles.go} href={href} data-budget-next-go={mark}>
      {children}
    </a>
  );
}

/** The class the couple's Pay button wears, so a button and a link look the same. */
export const BUDGET_NEXT_GO_CLASS = styles.go;

/** The words a figure nobody could read draws — never "—" (that looked like "no target") and never ₱0. */
export const COULD_NOT_READ = 'Couldn’t read';

/**
 * One summary figure — or "Couldn't read" when nobody measured it. Never ₱0, never "—".
 * `atLeast`: a floor, drawn with a "+" ("₱994,400+ — at least this").
 */
function Figure({ value, id, tone, atLeast = false }: { value: number | null | 'closed'; id: string; tone: 'ok' | 'wine' | null; atLeast?: boolean }) {
  if (value === 'closed') return <div className={`${styles.v} ${styles.vUnread}`}>{NOT_SHARED}</div>;
  if (value === null) {
    return (
      <div className={`${styles.v} ${styles.vUnread}`} data-budget-unread-figure="">
        {COULD_NOT_READ}
      </div>
    );
  }
  const toneClass = tone === 'ok' ? ` ${styles.vOk}` : tone === 'wine' ? ` ${styles.vWine}` : '';
  return (
    <div
      className={`${styles.v} ${styles.num}${toneClass}`}
      data-budget-owed={atLeast ? 'at-least' : undefined}
      title={atLeast ? 'At least this. Part of your budget could not load, so there may be more.' : undefined}
    >
      <Peso value={value} id={id} />
      {atLeast ? '+' : null}
    </div>
  );
}
