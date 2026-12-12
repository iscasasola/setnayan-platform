'use client';

import type { ComponentType } from 'react';
import { ChevronRight } from 'lucide-react';
import { actionButtonClass } from '@/components/action-button';
import { FORM_PICK_CLASS, FormRow, usePillWidth } from '@/app/_components/form-row';
import { useInspectorContext } from '@/app/_components/inspector/inspector-column';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { seatWords, tableWords } from '@/lib/table-words';
import type { CardPickProps } from './guest-card-kit';
import { PRIORITY_ABOUT, PRIORITY_CHOICES, priorityKey, priorityOfKey, useSeatCard } from './seat-card-store';

/**
 * 🪑 THE CARD'S SEAT (seat plan 2a, spec #8979 · drawing `guest-card-light`):
 *
 *   ┌ Table 1 · Seat 2 ─────────────────── [Seating ›] ┐
 *   │ At their table: Dante · Ramon · Yolly …          │
 *   └──────────────────────────────────────────────────┘
 *   Table      [Table 1 ▾]
 *   Priority   [Priority 1 ▾]   1 = nearest the stage
 *
 * "Seating ›" opens the plan at them (their table; not seated → the plan with them picked). The Table dropdown stays.
 * From Guests the two picks post with the card, as they always have (`table_posted` · `priority_posted`); while the
 * seat plan is on screen they are changes in its waiting list and wait for Done (`seat-card-store.ts`).
 * 🔒 lib/the-guest-card-seat-is-live.test.ts
 */
export function GuestCardSeat({
  guestId,
  seatedAt,
  seatNumber,
  seatTableId,
  tables,
  priority,
  Pick,
}: {
  guestId: string;
  /** The table's shown name from the card's own read, or null. */
  seatedAt: string | null;
  seatNumber: number | null;
  seatTableId: string | null;
  tables: ReadonlyArray<{ tableId: string; label: string }>;
  priority: number | null;
  Pick: ComponentType<CardPickProps>;
}) {
  const { roster, plan } = useSeatCard();
  const inspector = useInspectorContext();
  const width = usePillWidth();
  const tableId = plan ? plan.tableOf(guestId) : seatTableId;
  const seat = plan ? plan.seatOf(guestId) : seatNumber;
  const labelOf = (id: string) => (plan?.tables ?? tables).find((t) => t.tableId === id)?.label ?? null;
  const label = tableId ? labelOf(tableId) ?? (tableId === seatTableId ? seatedAt : null) : null;
  const title = label ? [tableWords(label), typeof seat === 'number' ? seatWords(seat) : null].filter(Boolean).join(' · ') : 'Not seated';
  const mates = tableId ? roster?.matesOf(guestId) ?? null : null;
  const tableChoices = [{ key: '', label: 'Not seated' }, ...(plan?.tables ?? tables).map((t) => ({ key: t.tableId, label: tableWords(t.label) }))];
  const prio = plan ? plan.priorityOf(guestId) : priority;
  return (
    <div className="space-y-2" data-card-seat-live={plan ? 'plan' : 'card'}>
      <div className="sn-frame flex items-center gap-3 p-3" data-card-seat-line="">
        <div className="min-w-0 flex-1">
          <p className="text-sn-base font-semibold text-ink" data-card-seat-title="">
            {title}
          </p>
          {mates && mates.length > 0 ? (
            <p className="text-sn-sm text-ink/70" data-card-seat-mates="">
              At their table: {mates.join(' · ')}
            </p>
          ) : null}
        </div>
        {roster ? (
          <button
            type="button"
            className={actionButtonClass('neutral', { extra: 'shrink-0' })}
            onClick={() => {
              roster.seatAt(guestId);
              inspector?.close();
            }}
            aria-label={tableId ? `Open seating at ${title}` : 'Open seating with them picked'}
            data-card-seat-open=""
          >
            Seating
            <ChevronRight aria-hidden className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {plan ? (
        <>
          <FormRow name="Table" data="card-seat-table" attrs={{ 'data-card-field': 'table_id' }}>
            <PickMenu
              label="Table"
              value={tableId ?? ''}
              options={tableChoices}
              onPick={(k) => plan.moveTo(guestId, k || null)}
              className={`${FORM_PICK_CLASS} ${width}`}
            />
          </FormRow>
          <FormRow name="Priority" line={PRIORITY_ABOUT} data="card-seat-priority" attrs={{ 'data-card-field': 'seating_priority' }}>
            <PickMenu
              label="Priority"
              value={priorityKey(prio)}
              options={PRIORITY_CHOICES}
              onPick={(k) => plan.setPriority(guestId, priorityOfKey(k))}
              className={`${FORM_PICK_CLASS} ${width}`}
            />
          </FormRow>
          <p className="text-sn-sm text-ink/60" data-card-seat-waits="">
            Saved when you tap Done on the seat plan.
          </p>
        </>
      ) : (
        <>
          <Pick name="table_id" label="Table" value={seatTableId ?? ''} options={tableChoices} />
          <input type="hidden" name="table_posted" value="1" />
          <Pick name="seating_priority" label="Priority" value={priorityKey(priority)} options={PRIORITY_CHOICES} about={PRIORITY_ABOUT} />
          <input type="hidden" name="priority_posted" value="1" />
        </>
      )}
    </div>
  );
}
