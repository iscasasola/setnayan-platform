'use client';

import { useRef } from 'react';
import { StayForm } from '@/app/_components/stay-form';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { updateSponsor } from '../actions';

/** Which walk this principal sponsor stands in. A pick saves at once; it changes the walk and nothing else of them. */
export function SponsorWalkPick({ eventId, sponsorId, name, walk, open }: { eventId: string; sponsorId: string; name: string; walk: number | null; open: readonly number[] }) {
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const now = walk === null ? 'none' : String(walk);
  return (
    <StayForm door="sponsors.updateSponsor" ref={form} action={updateSponsor} resetOnSaved={false} className="contents" data-sponsor-walk="">
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="sponsor_id" value={sponsorId} />
      <input ref={input} type="hidden" name="walk" defaultValue={now} />
      <PickMenu
        label={`Walk for ${name}`}
        value={now}
        options={[{ key: 'none', label: 'Not in a walk' }, ...open.map((n) => ({ key: String(n), label: `Walk ${n}` }))]}
        onPick={(k) => {
          if (!input.current || k === now) return;
          input.current.value = k;
          form.current?.requestSubmit();
        }}
        dataAttr="data-sponsor-walk-pick"
        compact
      />
    </StayForm>
  );
}
