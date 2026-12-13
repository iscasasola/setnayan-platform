'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { MessageCircle } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { DayRequestItem } from '@/app/_components/day-request-item';
import { nextStatus, sortInbox, type DayRequestRow } from '@/lib/day-requests';
import { setDayRequestStatus } from '@/app/vendor-dashboard/on-the-day/actions';

/**
 * 💬 MESSAGES FROM GUESTS (owner, 9 Dec 2026: "Hosts get the list"). What guests sent with Message the coordinator on
 * the Event Hub — the guest lane of `event_day_requests` — on the hosts' own day, with the same rows and the same
 * Seen · Done box as the coordinator's Requests inbox (`DayRequestItem`, `setDayRequestStatus`). A coordinator who
 * holds a seat on the event opens this same Home, so it is their list too. With no coordinator on the event, the
 * messages ring the hosts' phones (`guest_send_day_message` routes them here, related_url `/dashboard/<event>`).
 *
 * `rows === null` means the read was REFUSED — the card says it could not load, never "No messages yet". A failed
 * Seen/Done puts the box back and says so; the database (RLS) decides who may clear, never this component.
 */
export function GuestMessagesCard({ eventId, rows }: { eventId: string; rows: DayRequestRow[] | null }) {
  const [local, setLocal] = useState<DayRequestRow[] | null>(rows);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const ordered = useMemo(() => (local ? sortInbox(local) : null), [local]);
  // A fresh server read (a save's revalidate, a reload) brings new messages in.
  useEffect(() => setLocal(rows), [rows]);

  function advance(row: DayRequestRow) {
    const target = nextStatus(row.status);
    setError(null);
    setLocal((prev) => prev?.map((r) => (r.request_id === row.request_id ? { ...r, status: target } : r)) ?? prev);
    startTransition(async () => {
      const res = await setDayRequestStatus(eventId, row.request_id, target).catch(() => null);
      if (!res || !res.ok) {
        setError((res && 'error' in res && res.error) || 'Could not update that message. Try again.');
        setLocal((prev) => prev?.map((r) => (r.request_id === row.request_id ? { ...r, status: row.status } : r)) ?? prev);
      }
    });
  }

  // 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 3 · 7): no box — grey capitals, the explaining line behind the ⓘ, one
  // hairline row per message (the Get help part beside it is the model).
  return (
    <section aria-labelledby="day-of-guest-messages" className="space-y-2" data-guest-messages={ordered === null ? 'unread' : ordered.length}>
      <h2 id="day-of-guest-messages" className="inline-flex items-center gap-1.5 text-sn-sm font-semibold uppercase tracking-[0.06em] text-ink/70">
        <MessageCircle aria-hidden className="h-3.5 w-3.5 text-terracotta" strokeWidth={2} />
        Messages from guests
      </h2>
      <InfoTip label="What your guests sent" labelAs="h3" labelClassName="text-sn-lg font-semibold tracking-tight text-ink" align="start">
        Guests write from the Event Hub on the day. Tap the box to mark a message seen, then done.
      </InfoTip>

      {error ? (
        <p role="alert" className="rounded-lg bg-warn-600/10 px-3 py-2 text-sn-base text-warn-700">
          {error}
        </p>
      ) : null}

      {ordered === null ? (
        <p className="text-sn-base text-ink/60" role="status">
          Couldn’t load your guests’ messages. Refresh the page to try again.
        </p>
      ) : ordered.length === 0 ? (
        <p className="text-sn-base text-ink/55">No messages yet. When a guest sends one, it shows here.</p>
      ) : (
        <ul className="divide-y divide-[color:var(--m-line)]" data-guest-messages-list="">
          {ordered.map((row) => (
            <DayRequestItem key={row.request_id} row={row} onAdvance={advance} />
          ))}
        </ul>
      )}
    </section>
  );
}
