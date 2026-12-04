'use client';

import { AlertTriangle, Check, Lock, LockOpen, Plus, X } from 'lucide-react';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { ActionButton } from '@/components/action-button';
import { Ghost, SkLine } from '@/components/skeletons';
import { formatCount } from '@/lib/format-number';
import type { ArrangeView } from '@/lib/seat-plan-api';
import type { SeatRepair } from '@/lib/seat-plan-preview';

/**
 * 🪑 AUTO ARRANGE SHOWS A PREVIEW FIRST (seat plan § 4.6 · D; owner "Seat plan ok to all 4", 28 Nov 2026; drawing corpus
 * `prototypes/seating_later_2026-11-27/` frames "⋯ › Auto arrange: the same two buttons as today, each opens the
 * preview", "While it works: Ghost rows, the words known at once", "The preview: count, not met, a reason and a lock per
 * table · one Accept").
 *
 * The shipped full screen (`RiseScreen`, kind 'stack'), titled "Preview" over "Nothing is saved yet". It shows the
 * engine's plan (`previewArrange` → `ArrangeView`, lib/seat-plan-api.ts) and nothing else: the counts, the Not met list,
 * and each table that changes with its "+N", who, the solver's own reason and a 🔒 that keeps that table as it is and
 * asks for the preview again. One main Accept (`acceptArrange`, one transaction, one Undo); Cancel writes nothing.
 *
 * Presentational: every press is the editor's. 🔒 lib/the-arrange-preview-saves-nothing-until-accept.test.ts
 */
export type ArrangePreviewState =
  | { status: 'working'; arranging: number; locked: ReadonlySet<string> }
  | { status: 'ready'; view: Extract<ArrangeView, { planId: string }>; locked: ReadonlySet<string> }
  | { status: 'cannot'; view: Extract<ArrangeView, { cannotFit: unknown }>; locked: ReadonlySet<string> };

/** "Arranging 8 guests…" — the line the Ghost screen says at once. */
export function arrangingWords(n: number): string {
  return `Arranging ${formatCount(n)} ${n === 1 ? 'guest' : 'guests'}…`;
}

/** Who sits down at a changed table: the first three names, then "+N". */
export function previewWhoWords(names: readonly string[]): string {
  const shown = names.filter(Boolean);
  if (shown.length <= 3) return shown.join(' · ');
  return `${shown.slice(0, 3).join(' · ')} +${formatCount(shown.length - 3)}`;
}

/** A repair's one press, in words. */
export function repairButtonWords(r: SeatRepair): string {
  return r.kind === 'add_tables' ? (r.tables === 1 ? 'Add a table' : `Add ${formatCount(r.tables)} tables`) : 'Add a seat';
}

export function SeatArrangePreview({
  state,
  nameOf,
  tableName,
  accepting,
  onLock,
  onRepair,
  onAccept,
  onClose,
}: {
  state: ArrangePreviewState;
  /** A guest's short name, as the cards show it. */
  nameOf: (guestId: string) => string;
  /** A table's SHOWN name (`tableDisplayNames`) — for the tables kept as they are. */
  tableName: (tableId: string) => string;
  /** Accept is writing: the screen stays up and the button says so. */
  accepting: boolean;
  /** 🔒 Keep this table as it is (or let it change again) — the editor runs the preview again. */
  onLock: (tableId: string) => void;
  onRepair: (repair: SeatRepair) => void;
  onAccept: (planId: string) => void;
  onClose: () => void;
}) {
  const planId = state.status === 'ready' ? state.view.planId : state.status === 'cannot' ? state.view.cannotFit.planId : null;
  const thumb = (
    <div className="flex w-full min-w-0 items-center justify-between gap-3">
      <ActionButton tone="neutral" quiet icon={X} label="Cancel" onClick={onClose} data-testid="seat-preview-cancel" />
      <ActionButton
        tone="brand"
        main
        icon={Check}
        label="Accept"
        busy={accepting ? 'Saving…' : null}
        waiting={!planId}
        onClick={() => {
          if (planId && !accepting) onAccept(planId);
        }}
        data-testid="seat-preview-accept"
      />
    </div>
  );
  return (
    <RiseScreen
      kind="stack"
      data="seat-arrange-preview"
      title="Preview"
      line={state.status === 'working' ? arrangingWords(state.arranging) : 'Nothing is saved yet'}
      thumb={thumb}
      busy={accepting}
      onClose={onClose}
    >
      <div className="flex min-w-0 flex-col gap-4 px-4 pb-6 pt-2" data-seat-preview={state.status}>
        {state.status === 'working' ? <PreviewGhost /> : state.status === 'ready' ? <PreviewPlan view={state.view} locked={state.locked} nameOf={nameOf} tableName={tableName} onLock={onLock} /> : <PreviewCannot view={state.view} onRepair={onRepair} />}
      </div>
    </RiseScreen>
  );
}

const sectionHead = 'text-sn-xs font-bold uppercase tracking-[0.1em] text-ink/60';

function PreviewGhost() {
  return (
    <>
      <div className="flex flex-col gap-2" aria-hidden>
        <SkLine w="w-40" className="h-8" />
        <SkLine w="w-56" />
      </div>
      <div>
        <p className={sectionHead}>Tables that change</p>
        <ul className="flex flex-col" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex min-w-0 items-center gap-3 border-t border-ink/10 py-3">
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <Ghost className="h-3.5 w-28 rounded" />
                <SkLine w="w-48" />
                <SkLine w="w-36" />
              </span>
              <span className="skeleton h-11 w-11 shrink-0 rounded-full" />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function PreviewPlan({
  view,
  locked,
  nameOf,
  tableName,
  onLock,
}: {
  view: Extract<ArrangeView, { planId: string }>;
  locked: ReadonlySet<string>;
  nameOf: (guestId: string) => string;
  tableName: (tableId: string) => string;
  onLock: (tableId: string) => void;
}) {
  const n = (v: number, one: string, many: string) => `${formatCount(v)} ${v === 1 ? one : many}`;
  const lockedKept = [...locked].filter((id) => !view.changes.some((c) => c.tableId === id));
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1" data-seat-preview-counts="">
        <p className="flex items-baseline gap-2 text-ink">
          <span className="text-sn-title">{formatCount(view.seated)}</span>
          <span className="text-sn-lg text-ink/70">of {formatCount(view.total)} seated</span>
        </p>
        <p className="text-sn-md text-ink/80">
          {n(view.rulesBroken, 'rule broken', 'rules broken')} · {n(view.wishesNotMet, 'wish not met', 'wishes not met')} ·{' '}
          {n(view.getSeat, 'guest gets a seat', 'guests get a seat')}
        </p>
      </div>
      {view.notMet.length ? (
        <div data-seat-preview-not-met="">
          <p className={sectionHead}>Not met</p>
          <ul className="mt-1 flex flex-col gap-1">
            {view.notMet.map((line, i) => (
              <li key={i} className="flex min-w-0 items-start gap-2 text-sn-md text-warn-800">
                <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                <span className="min-w-0 [overflow-wrap:anywhere]">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div data-seat-preview-changes="">
        <p className={sectionHead}>Tables that change · {formatCount(view.changes.length)}</p>
        {view.changes.length === 0 ? (
          <p className="border-t border-ink/10 py-3 text-sn-md text-ink/70">No table changes.</p>
        ) : (
          <ul className="flex flex-col">
            {view.changes.map((c) => {
              const isNew = c.tableId.startsWith('new:');
              return (
                <li key={c.tableId} className="flex min-w-0 items-center gap-3 border-t border-ink/10 py-3" data-seat-preview-table={c.tableId}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sn-lg font-semibold text-ink">
                      {c.label}
                      {c.add > 0 ? <span className="ml-2 text-sn-sm font-semibold text-success-600">+{formatCount(c.add)}</span> : null}
                      {c.removed.length > 0 ? <span className="ml-2 text-sn-sm font-semibold text-warn-700">−{formatCount(c.removed.length)}</span> : null}
                      {isNew ? <span className="ml-2 text-sn-sm font-normal text-ink/60">New table</span> : null}
                    </span>
                    {c.guestIds.length ? <span className="block text-sn-md text-ink/80 [overflow-wrap:anywhere]">{previewWhoWords(c.guestIds.map(nameOf))}</span> : null}
                    {c.reason ? <span className="block text-sn-sm text-ink/60 [overflow-wrap:anywhere]">{c.reason}</span> : null}
                  </span>
                  {isNew ? null : (
                    <ActionButton
                      tone="neutral"
                      iconOnly
                      icon={LockOpen}
                      label="Keep this table"
                      name={`Keep ${c.label} as it is`}
                      onClick={() => onLock(c.tableId)}
                      data-testid="seat-preview-lock"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {lockedKept.length ? (
        <div data-seat-preview-kept="">
          <p className={sectionHead}>Kept as they are · {formatCount(lockedKept.length)}</p>
          <ul className="flex flex-col">
            {lockedKept.map((id) => (
              <li key={id} className="flex min-w-0 items-center gap-3 border-t border-ink/10 py-2" data-seat-preview-kept-table={id}>
                <span className="min-w-0 flex-1 text-sn-md text-ink/80">{tableName(id)}</span>
                <ActionButton tone="neutral" iconOnly icon={Lock} label="Let it change" name="Let this table change again" onClick={() => onLock(id)} data-testid="seat-preview-unlock" />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-sn-sm text-ink/60">Don’t want a table changed? Tap its lock: it stays as it is and the preview runs again.</p>
    </>
  );
}

function PreviewCannot({ view, onRepair }: { view: Extract<ArrangeView, { cannotFit: unknown }>; onRepair: (r: SeatRepair) => void }) {
  return (
    <div data-seat-preview-cannot="">
      <p className={sectionHead}>Not met</p>
      <ul className="flex flex-col">
        {view.cannotFit.repairs.map((r, i) => (
          <li key={i} className="flex min-w-0 items-center gap-3 border-t border-ink/10 py-3">
            <span className="flex min-w-0 flex-1 items-start gap-2 text-sn-md text-warn-800">
              <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
              <span className="min-w-0 [overflow-wrap:anywhere]">{r.rule}</span>
            </span>
            <ActionButton tone="neutral" icon={Plus} label={repairButtonWords(r.repair)} onClick={() => onRepair(r.repair)} data-testid="seat-preview-repair" />
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sn-sm text-ink/60">
        {view.cannotFit.planId ? 'Accept seats everyone who fits now.' : 'Nobody new can be seated until this is fixed.'}
      </p>
    </div>
  );
}
