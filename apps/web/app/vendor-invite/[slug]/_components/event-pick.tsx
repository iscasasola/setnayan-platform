'use client';

/**
 * "Add to which event?" as ONE dropdown (drawing `prototypes/gown_maker_way_in_2026-12-03/`, frame C2: "PickMenu replaces
 * the landing's radio list · any set of choices is a dropdown"). It posts the picked event as `event_id` inside the
 * landing's own form. One event: no menu — the button alone says where the shop goes.
 */
import { useState } from 'react';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';

export function EventPick({ events }: { events: { id: string; label: string }[] }) {
  const [picked, setPicked] = useState(events[0]?.id ?? '');
  if (events.length === 1) return <input type="hidden" name="event_id" value={picked} />;
  return (
    <>
      <PickMenu label="Add to which event?" value={picked} options={events.map((e) => ({ key: e.id, label: e.label }))} onPick={setPicked} dataAttr="data-invite-event-pick" className="w-full !min-h-11" />
      <input type="hidden" name="event_id" value={picked} />
    </>
  );
}
