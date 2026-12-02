'use client';

/**
 * "Add to which event?" as ONE dropdown (drawing `prototypes/gown_maker_way_in_2026-12-03/`, frame C2: "PickMenu replaces
 * the landing's radio list · any set of choices is a dropdown"). It posts the picked event as `event_id` inside the
 * landing's own form. One event: no menu — the button alone says where the shop goes.
 */
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';

export function EventPick({ events }: { events: { id: string; label: string }[] }) {
  const [picked, setPicked] = useState(events[0]?.id ?? '');
  if (events.length === 1) return <input type="hidden" name="event_id" value={picked} />;
  return (
    <>
      <PickMenu
        label="Add to which event?"
        value={picked}
        options={events.map((e) => ({ key: e.id, label: e.label }))}
        onPick={setPicked}
        dataAttr="data-invite-event-pick"
        className="flex w-full min-h-14 items-center gap-3 rounded-2xl border border-ink/10 bg-raised px-4 py-2 text-left"
        trigger={<EventFace label={events.find((e) => e.id === picked)?.label ?? ''} />}
      />
      <input type="hidden" name="event_id" value={picked} />
    </>
  );
}

/** As drawn (C2): the event's name, then the rest of its label (· Primary · date) under it. */
function EventFace({ label }: { label: string }) {
  const [name, ...rest] = label.split(' · ');
  return (
    <>
      <span className="min-w-0 flex-1">
        <b className="block truncate text-sn-lg text-ink">{name}</b>
        {rest.length ? <span className="block truncate text-sn-md text-ink/70">{rest.join(' · ')}</span> : null}
      </span>
      <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-sn-accent" strokeWidth={1.9} />
    </>
  );
}
