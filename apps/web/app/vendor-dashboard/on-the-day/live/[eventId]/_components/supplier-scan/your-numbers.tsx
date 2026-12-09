'use client';

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import { BellRing, ChevronDown, ChevronRight, ListOrdered } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { formatWallClock } from '@/lib/schedule-datetime-local';
import { formatCount } from '@/lib/format-number';
import { numberState, numberStateWords, scanNumberLabel, type ScanNumberRow } from '@/lib/supplier-scan';
import { supplierScan } from '@/app/_actions/supplier-scan-actions';
import { Sk } from '@/components/skeletons';

type Rows = ScanNumberRow[] | null | 'loading';

/**
 * 🎟 THE NUMBERS, HELD ONCE FOR THE SCANNER — what the page's "Your numbers" and the camera's Your numbers sheet both
 * draw (review of PR #8869: a Ready tapped in the camera's sheet left the page's open list saying "Ordered" when the
 * camera closed). Each list still reads when it is drawn (the ONE `numbers` read); a Ready moves the rows here, so the
 * other list shows it at once — no second read. Rows belong to one service: a switch shows the shimmer until its read.
 * `rows`: the rows · 'loading' · null when the read failed (never drawn as "No numbers yet").
 */
export type ScanNumbers = {
  rows: Rows;
  load: () => Promise<void>;
  /** A Ready landed: move these rows in place (nothing is read again). */
  update: (move: (rows: ScanNumberRow[]) => ScanNumberRow[]) => void;
  /** The dev lab's list — drawn as given, never read. */
  lab: boolean;
};

export function useScanNumbers(eventId: string, coverageId: number, labRows: ScanNumberRow[] | null = null): ScanNumbers {
  const [held, setHeld] = useState<{ coverageId: number; rows: Rows }>({ coverageId, rows: labRows ?? 'loading' });
  const rows: Rows = held.coverageId === coverageId ? held.rows : 'loading';
  const load = useCallback(async () => {
    setHeld({ coverageId, rows: 'loading' });
    let read: Rows;
    try {
      const reply = await supplierScan({ op: 'numbers', eventId, coverageId });
      read = reply.op === 'numbers' ? reply.result : null;
    } catch {
      read = null;
    }
    // A read for a service no longer on screen lands nowhere.
    setHeld((h) => (h.coverageId === coverageId ? { coverageId, rows: read } : h));
  }, [eventId, coverageId]);
  const update = useCallback(
    (move: (rows: ScanNumberRow[]) => ScanNumberRow[]) =>
      setHeld((h) => (h.coverageId === coverageId && Array.isArray(h.rows) ? { coverageId, rows: move(h.rows) } : h)),
    [coverageId],
  );
  return { rows, load, update, lab: labRows !== null };
}

/**
 * 🎟 YOUR NUMBERS — the supplier's own list, newest first (approved prototype `supplier_scan_2026-10-03_fable.html`,
 * frames D and F): "#0042 · 1 guest · 7:41 PM · Ordered". Counts only — no guest id or name crosses.
 *
 * Tap a number and it opens IN PLACE (house rule: a row is opened by a tap, never carries buttons of its own); open,
 * an ordered number offers Ready — "the supplier taps Ready on the item → the linked guest is announced" (DECISION_LOG
 * 2026-09-25), through the ONE announcement channel, on that guest's Event Hub only. A Ready never resets the list:
 * the row says "Ready · waiting" at once and the count above moves with it.
 */
export function YourNumbers({
  eventId,
  coverageId,
  numbers,
  onReady,
}: {
  eventId: string;
  coverageId: number;
  /** The scanner's one `useScanNumbers` — the camera's sheet draws the same rows. The dev lab's list is drawn open. */
  numbers: ScanNumbers;
  /** Tells the scanner's count that `told` guests moved from Ordered to Ready. */
  onReady: (told: number) => void;
}) {
  const [shown, setShown] = useState(numbers.lab);
  // Opening the list glides its head up when it runs past the bottom — the app-wide reveal-on-open (owner 2026-11-04).
  const listHead = useRef<HTMLButtonElement>(null);
  const intendList = useRevealOnOpen(shown, () => ({ head: listHead.current }));

  return (
    <section aria-label="Your numbers" data-your-numbers={shown ? 'open' : 'closed'}>
      <button
        ref={listHead}
        type="button"
        onClick={() => {
          intendList();
          setShown((v) => !v);
        }}
        aria-expanded={shown}
        className="sn-press flex min-h-14 w-full items-center gap-3 border-b border-[color:var(--m-line)] py-2 text-left"
      >
        <ListOrdered aria-hidden className="h-5 w-5 flex-none text-terracotta" strokeWidth={1.8} />
        <span className="min-w-0 flex-1 text-base font-semibold text-ink">Your numbers</span>
        {shown ? (
          <ChevronDown aria-hidden className="h-4 w-4 flex-none text-sn-accent" strokeWidth={2} />
        ) : (
          <ChevronRight aria-hidden className="h-4 w-4 flex-none text-sn-accent" strokeWidth={2} />
        )}
      </button>
      {shown ? <NumbersList eventId={eventId} coverageId={coverageId} numbers={numbers} onReady={onReady} /> : null}
    </section>
  );
}

/**
 * The list itself — read when it is drawn. ONE list for both places it opens: under the page's "Your numbers" row
 * (above), and in the scanner camera's Your numbers sheet (`supplier-scan-camera.tsx`, drawing
 * `supplier_scan_camera_2026-12-07_fable.html` frames `numbers` · `numbers-offline`). Both draw the scanner's one
 * `useScanNumbers`, so a Ready in either shows in the other.
 */
export function NumbersList({
  eventId,
  coverageId,
  numbers,
  onReady,
}: {
  eventId: string;
  coverageId: number;
  numbers: ScanNumbers;
  onReady: (told: number) => void;
}) {
  const { rows, load, update, lab } = numbers;
  const [open, setOpen] = useState<number | null>(() => (lab && Array.isArray(rows) ? (rows.find((r) => r.ordered > 0 && !r.open)?.number ?? null) : null));
  const [line, setLine] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!lab) void load();
  }, [load, lab]);

  const ready = (r: ScanNumberRow) => {
    setLine(null);
    start(async () => {
      try {
        const reply = await supplierScan({ op: 'ready', eventId, coverageId, number: r.number });
        if (reply.op !== 'ready' || !reply.result.ok) {
          setLine(reply.op === 'ready' && !reply.result.ok ? reply.result.error : 'Couldn’t mark it ready. Try again.');
          return;
        }
        const told = reply.result.told;
        update((rs) => rs.map((x) => (x.number === r.number ? { ...x, ready: x.ready + x.ordered, ordered: 0, readyAt: new Date().toISOString() } : x)));
        onReady(told);
        setLine(told > 0 ? `${scanNumberLabel(r.number)} is ready — ${told === 1 ? 'the guest was' : `${formatCount(told)} guests were`} told on the guests’ page.` : 'Nothing was waiting on that number.');
      } catch {
        setLine('No signal — Ready was not sent. Try again when the signal is back.');
      }
    });
  };

  return (
    <>
      {rows === 'loading' ? (
        // The house shimmer in the shape of the rows it is waiting for — never a spinner.
        <div className="divide-y divide-[color:var(--m-line)]" aria-busy="true">
          <span className="sr-only">Loading…</span>
          {[0, 1, 2].map((i) => (
            <div key={i} aria-hidden className="flex min-h-14 items-center gap-3 py-2">
              <Sk className="h-5 w-14 flex-none rounded-md" />
              <Sk className="h-4 flex-1 rounded-md" />
            </div>
          ))}
        </div>
      ) : rows === null ? (
        <p role="alert" className="py-3 text-sm text-warn-700">
          <strong className="text-ink">We couldn&rsquo;t load your numbers just now.</strong> Your scans are safe — only this list is missing.
        </p>
      ) : rows.length === 0 ? (
        <p className="py-3 text-sm text-[color:var(--m-slate-2)]">No numbers yet — your first scan makes #0001.</p>
      ) : (
        <ul className="divide-y divide-[color:var(--m-line)]" data-your-numbers-list="">
          {rows.map((r) => {
            const isOpen = open === r.number;
            const st = numberState(r);
            return (
              <NumberRow
                key={r.number}
                number={r.number}
                state={st}
                isOpen={isOpen}
                onToggle={() => setOpen(isOpen ? null : r.number)}
                head={
                  <>
                    <span className="w-16 flex-none font-pahina text-xl tabular-nums text-ink">{scanNumberLabel(r.number)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">
                        {formatCount(r.guests)} {r.guests === 1 ? 'guest' : 'guests'}
                        {r.prints != null ? ` · ${formatCount(r.prints)} ${r.prints === 1 ? 'print' : 'prints'}` : ''} · {formatWallClock(r.firstAt)}
                      </span>
                      <span className={`block truncate text-sm ${st === 'ready' ? 'font-semibold text-ink' : 'text-[color:var(--m-slate-2)]'}`}>{numberStateWords(r)}</span>
                    </span>
                    <ChevronRight aria-hidden className={`h-4 w-4 flex-none text-sn-accent transition-transform duration-sn-micro ease-sn ${isOpen ? 'rotate-90' : ''}`} strokeWidth={2} />
                  </>
                }
              >
                <div className="space-y-2 pb-3 pl-16" data-your-number-open={r.number}>
                  <p className="text-sm text-[color:var(--m-slate-2)]">
                    {[`Ordered ${formatWallClock(r.firstAt)}`, r.readyAt ? `Ready ${formatWallClock(r.readyAt)}` : null, r.receivedAt ? `Received ${formatWallClock(r.receivedAt)}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {r.ordered > 0 && !r.open ? (
                    <ActionButton tone="brand" main icon={BellRing} label="Ready" name={`${scanNumberLabel(r.number)} is ready`} disabled={pending} onClick={() => ready(r)} data-needs-internet="" />
                  ) : null}
                </div>
              </NumberRow>
            );
          })}
        </ul>
      )}
      {line ? (
        <p role="status" className="pt-2 text-sm text-ink">
          {line}
        </p>
      ) : null}
    </>
  );
}

/** One number: a tap opens it in place, and its head glides up when the opening runs past the bottom (app-wide). */
function NumberRow({
  number,
  state,
  isOpen,
  onToggle,
  head,
  children,
}: {
  number: number;
  state: string;
  isOpen: boolean;
  onToggle: () => void;
  head: ReactNode;
  children: ReactNode;
}) {
  const row = useRef<HTMLLIElement>(null);
  const intend = useRevealOnOpen(isOpen, () => ({ head: row.current }));
  return (
    <li ref={row} data-your-number-row={number} data-state={state}>
      <button
        type="button"
        onClick={() => {
          intend();
          onToggle();
        }}
        aria-expanded={isOpen}
        className="sn-press flex min-h-14 w-full items-center gap-3 py-2 text-left"
      >
        {head}
      </button>
      {isOpen ? children : null}
    </li>
  );
}
