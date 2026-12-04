'use client';

import { useMemo, type ComponentProps } from 'react';
import { SeatingEditor } from '@/app/dashboard/[eventId]/seating/_components/seating-lazy';
import { SeatFloorWritesContext, type SeatFloorWrites } from '@/app/dashboard/[eventId]/seating/_components/seat-floor-writes';
import type { ArrangeView, DryRunView } from '@/lib/seat-plan-api';
import type { SeatDryRunFeed } from '@/lib/seat-check';

/**
 * ✦ Seat plan S in the lab: the engine's dry run (L11) stood in for ON THE CLIENT — the page hands over plain data (the
 * sample `run`, in the engine's own `DryRunView` shape, or a failure), and this builds the feed's `load` the editor asks.
 * No server action (the action budget is capped), nothing written, never in production (`app/dev` 404s there).
 *
 * 🪑 Seat plan D (`&arrange=1`, `slow`, `fail`): the preview's two calls stood in for the same way — a plan built here
 * from the sample (the people with no seat go to tables with room; a kept 🔒 table and a Spare table take nobody), an
 * Accept that writes nothing, and the floor's writes stood in so the plan opens editable (nothing reaches a database).
 */
type EditorProps = ComponentProps<typeof SeatingEditor>;
type ArrangeCalls = NonNullable<EditorProps['arrangeCalls']>;
type Accepted = Awaited<ReturnType<NonNullable<ArrangeCalls['accept']>>>;

const NOTHING: Accepted = {
  seated: 0,
  tablesAdded: 0,
  unseated: 0,
  totalRules: 0,
  satisfiedRules: 0,
  unsatisfiedRules: 0,
  addedTableIds: [],
  seatedGuestIds: [],
  changedTableIds: [],
};

/** A plan on the sample: who has no seat goes to the first tables with room, kept and Spare tables untouched. */
function labArrangeView(props: EditorProps, kept: ReadonlySet<string>): ArrangeView {
  const coming = props.guests.filter((g) => g.rsvp_status !== 'declined');
  const waiting = coming.filter((g) => !g.seated_table_id);
  const changes: Extract<ArrangeView, { planId: string }>['changes'] = [];
  let i = 0;
  for (const t of props.tables) {
    if (kept.has(t.table_id) || t.table_kind === 'spare' || i >= waiting.length) continue;
    const free = t.capacity - props.guests.filter((g) => g.seated_table_id === t.table_id).length;
    const take = waiting.slice(i, i + Math.max(0, free));
    if (!take.length) continue;
    i += take.length;
    changes.push({ tableId: t.table_id, add: take.length, guestIds: take.map((g) => g.guest_id), removed: [], reason: 'Same group · bride’s side', label: t.table_label });
  }
  const left = waiting.length - i;
  return {
    planId: 'lab',
    seated: coming.length - left,
    total: coming.length,
    rulesBroken: 0,
    wishesNotMet: left > 0 ? 1 : 0,
    getSeat: i,
    summary: '',
    notMet: left > 0 ? [`${left} ${left === 1 ? 'guest has' : 'guests have'} no chair left. Add a table.`] : [],
    changes,
  };
}

export function LabSeatingWithDryRun({
  editorProps,
  check,
  run,
  arrange = null,
  real = null,
}: {
  /** 💍 `&couple=1`: the shipped builder's preview of the sample, per scope (lab-seats-march.tsx). */
  real?: { unseated: ArrangeView | null; everyone: ArrangeView | null } | null;
  editorProps: EditorProps;
  check: 'ok' | 'fail';
  run: DryRunView;
  /** `&arrange=1` the preview on the sample · `slow` holds it on the Ghost · `fail` "Couldn't make a plan". */
  arrange?: 'ok' | 'slow' | 'fail' | null;
}) {
  const dryRun = useMemo(
    (): SeatDryRunFeed => ({
      load: async (): Promise<DryRunView> => {
        if (check === 'fail') throw new Error('lab: the dry run failed');
        return run;
      },
    }),
    [check, run],
  );
  const arrangeCalls = useMemo(
    (): ArrangeCalls | null =>
      arrange
        ? {
            preview: async (_eventId, opts) => {
              await new Promise((r) => setTimeout(r, arrange === 'slow' ? 600_000 : 600));
              if (arrange === 'fail') throw new Error('lab: no plan');
              return real?.[opts.scope === 'everyone' ? 'everyone' : 'unseated'] ?? labArrangeView(editorProps, new Set(opts.lockedTableIds ?? []));
            },
            accept: async () => NOTHING,
          }
        : null,
    [arrange, editorProps, real],
  );
  const writes = useMemo(
    (): SeatFloorWrites | null =>
      arrange
        ? {
            createTable: async () => ({ tableId: null }),
            updateTablePosition: async () => undefined,
            deleteTable: async () => undefined,
            buildSeatingDraft: async () => ({ tables: 0, seated: 0 }),
          }
        : null,
    [arrange],
  );
  const editor = <SeatingEditor {...editorProps} dryRun={dryRun} arrangeCalls={arrangeCalls} />;
  return writes ? <SeatFloorWritesContext.Provider value={writes}>{editor}</SeatFloorWritesContext.Provider> : editor;
}
