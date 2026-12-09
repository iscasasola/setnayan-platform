'use client';

/**
 * ONE ROW OF THE DAY-OF REQUESTS STREAM (`public.event_day_requests`) — drawn the same everywhere it is listed.
 *
 * Two lists draw it: the coordinator's Requests inbox (`app/vendor-dashboard/on-the-day/_components/requests-inbox.tsx`)
 * and, since the owner's "Hosts get the list" (9 Dec 2026), the hosts' Messages from guests on their day
 * (`app/dashboard/[eventId]/_components/day-of-mode/guest-messages-card.tsx`). One row, so a guest's message reads the
 * same to the person running the day wherever they open it, and Seen · Done is one box.
 *
 * `onAdvance` is the triage: present → the box moves the row open → seen → done (`nextStatus`); absent → a dot, read
 * only. Whether the caller may triage is decided on the server (RLS + the action); hiding the box is not a boundary.
 */

import { AlertTriangle, Check } from 'lucide-react';
import {
  countsAsOpenWork,
  laneLabel,
  nextStatus,
  presetByKey,
  statusLabel,
  type DayRequestRow,
} from '@/lib/day-requests';

/** Which lane raised it — a soft fill per lane, words in full strength (gold stays a fill, never small words). */
const LANE_TONE: Record<string, string> = {
  couple: 'bg-terracotta/10 text-ink',
  vendor: 'bg-ink/10 text-ink',
  host: 'bg-success-500/10 text-success-700',
  coordinator: 'bg-warn-600/10 text-warn-700',
  guest: 'bg-info-500/10 text-info-700',
};

export function DayRequestItem({ row, onAdvance }: { row: DayRequestRow; onAdvance?: (row: DayRequestRow) => void }) {
  const done = row.status === 'resolved';
  const isWork = countsAsOpenWork(row);
  const preset = presetByKey(row.preset_key);
  return (
    <li className="flex min-h-14 items-start gap-3 py-2.5" data-day-request={row.status}>
      {onAdvance ? (
        // The box is drawn 24 px; the button around it presses at 44.
        <button
          type="button"
          onClick={() => onAdvance(row)}
          aria-label={`Mark ${statusLabel(nextStatus(row.status)).toLowerCase()}`}
          className="-my-2.5 -ml-2.5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center"
        >
          <span
            className={`inline-flex size-6 items-center justify-center rounded-md border transition duration-sn-micro ease-sn ${
              done
                ? 'border-success-400 bg-success-500 text-cream'
                : row.status === 'acknowledged'
                  ? 'border-terracotta bg-terracotta/15 text-ink'
                  : 'border-[color:var(--m-line)] bg-raised text-transparent hover:border-terracotta'
            }`}
          >
            <Check aria-hidden className="h-4 w-4" strokeWidth={2.5} />
          </span>
        </button>
      ) : (
        <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${done ? 'bg-success-500' : 'bg-terracotta'}`} />
      )}

      <span className="min-w-0 flex-1">
        <span className={`block text-sn-base ${done ? 'text-[color:var(--m-slate-2)] line-through' : 'font-medium text-ink'}`}>
          {row.body}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-2 py-0.5 text-sn-sm font-semibold ${LANE_TONE[row.origin] ?? 'bg-ink/10 text-ink'}`}>
            {laneLabel(row.origin)}
          </span>
          {/* 💬 Who wrote a guest's message (8 Dec 2026) — "A guest" when the list is not theirs to read. */}
          {row.origin === 'guest' ? (
            <span className="text-sn-sm text-[color:var(--m-slate-2)]" data-guest-author="">
              {row.author_guest_name ?? 'A guest'}
            </span>
          ) : null}
          {preset ? (
            <span className="rounded-full bg-ink/5 px-2 py-0.5 text-sn-sm text-[color:var(--m-slate-2)]">{preset.label}</span>
          ) : null}
          {!isWork && !done ? <span className="text-sn-sm text-[color:var(--m-slate-2)]">status update</span> : null}
          {row.status !== 'open' ? <span className="text-sn-sm text-[color:var(--m-slate-2)]">{statusLabel(row.status)}</span> : null}
        </span>
      </span>

      {isWork && row.kind === 'issue' ? (
        <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warn-600" strokeWidth={1.75} />
      ) : null}
    </li>
  );
}
