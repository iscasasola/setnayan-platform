/**
 * 🪑 THE SEAT SCREENS' THREE CALLS (the controller's contract of 28 Nov; seat plan § 4.4 / § 4.6). Thin helpers over
 * the ONE `autoArrange` server action (its intents — the server-action budget is full, so nothing new is exported as
 * an action here). L10's screens call these; the engine behind them is lib/seat-plan-dry-run.ts,
 * lib/seat-plan-preview.ts and the `apply_seat_plan` transaction; the shapes are lib/seat-plan-api.ts.
 *
 *   dryRun(eventId)                                        → DryRunView      (nothing written)
 *   previewArrange(eventId, { scope, lockedTableIds, … })  → ArrangeView     (nothing written; throws on no plan)
 *   acceptArrange(eventId, planId, { lockId, rebase })      → AutoArrangeResult (one transaction)
 *
 * 🪑 Seat changes wait for Done (owner 10 Dec 2026): `seats` is the plan as DRAWN (saved + waiting changes,
 * `overlaySeats` in lib/seat-plan-pending.ts) so a preview or a check plans on what the host sees; nothing is written by
 * either. `rebase` sends an accepted plan on Done, after the changes made before it.
 */
import { autoArrange, type AutoArrangeResult } from './actions';
import type { ArrangeView, DryRunView } from '@/lib/seat-plan-api';
import type { OverlaySeat } from '@/lib/seat-plan-pending';

export async function dryRun(eventId: string, seats?: ReadonlyArray<OverlaySeat> | null): Promise<DryRunView> {
  const fd = new FormData();
  fd.set('event_id', eventId);
  fd.set('intent', 'dry-run');
  if (seats) fd.set('seats', JSON.stringify(seats));
  const res = await autoArrange(fd);
  return res.dryRun ?? { status: 'failed', line: 'Couldn’t check seats · Try again' };
}

export async function previewArrange(
  eventId: string,
  opts: {
    scope: 'unseated' | 'everyone';
    lockedTableIds?: ReadonlyArray<string>;
    /** Where the editor laid the tables out (table_id or a new table's key → percent), as auto arrange sends them. */
    positions?: Readonly<Record<string, { x: number; y: number }>>;
    /** The plan as drawn, while seat changes wait for Done. */
    seats?: ReadonlyArray<OverlaySeat> | null;
  },
): Promise<ArrangeView> {
  const fd = new FormData();
  fd.set('event_id', eventId);
  fd.set('intent', 'preview');
  fd.set('scope', opts.scope === 'everyone' ? 'all' : 'unseated');
  fd.set('keep', JSON.stringify(opts.lockedTableIds ?? []));
  fd.set('positions', JSON.stringify(opts.positions ?? {}));
  if (opts.seats) fd.set('seats', JSON.stringify(opts.seats));
  const res = await autoArrange(fd);
  if (!res.arrange) throw new Error("Couldn't make a plan. Nothing changed.");
  return res.arrange;
}

export async function acceptArrange(eventId: string, planId: string, opts: { lockId?: string | null; rebase?: boolean } = {}): Promise<AutoArrangeResult> {
  const fd = new FormData();
  fd.set('event_id', eventId);
  fd.set('intent', 'accept');
  fd.set('plan_id', planId);
  if (opts.lockId) fd.set('lock_id', opts.lockId);
  if (opts.rebase) fd.set('rebase', '1');
  return autoArrange(fd);
}
