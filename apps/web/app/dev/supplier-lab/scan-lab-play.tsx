'use client';

import { useState } from 'react';
import { ClaimStubList } from '@/app/[slug]/_components/claim-stub-list';
import { isPassStub, type ClaimStub } from '@/lib/claim-stubs';

/**
 * 🎞 THE TEAR, WALKED (tickets drawing 2026-12-08, frame C). DEV-ONLY. The real ticket book over lab stubs, with a
 * "Booth scans" press that hands the list a new copy — exactly what the event-day ask does on a guest's phone — so the
 * tear, the stamp, Ready lifting to the top and reduced motion can be walked. Nothing is read or written.
 *
 *   Booth scans → the next "To claim" souvenir tears with a number; an ordered print goes Being made → Ready → Received;
 *   a pass (Unlimited) is stamped and counted.
 */
export function ScanLabPlay({ initial, showHref, eventLine }: { initial: ClaimStub[]; showHref: string | null; eventLine: string | null }) {
  const [stubs, setStubs] = useState(initial);
  const [next, setNext] = useState(130);
  const scan = (key: string) => {
    const n = next + 1;
    setNext(n);
    setStubs((list) =>
      list.map((s) => {
        if (s.key !== key) return s;
        const at = new Date().toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
        if (isPassStub(s)) return { ...s, claims: [{ number: n, state: 'received', at }, ...s.claims] };
        const c = s.claims[0];
        if (s.mode === 'ordered_received') {
          if (!c) return { ...s, claims: [{ number: n, state: 'ordered', at }] };
          if (c.state === 'ordered') return { ...s, claims: [{ ...c, state: 'ready' }] };
          if (c.state === 'ready') return { ...s, claims: [{ ...c, state: 'received', at }] };
          return s;
        }
        return c ? s : { ...s, claims: [{ number: n, state: 'received', at }] };
      }),
    );
  };
  return (
    <div data-lab="stub-tear">
      <div className="mb-6 flex flex-wrap gap-2" data-lab-controls="">
        {stubs.map((s) => (
          <button key={s.key} type="button" onClick={() => scan(s.key)} className="min-h-[44px] rounded-full bg-ink/10 px-4 text-sn-sm font-bold text-ink" data-lab-scan={s.key}>
            {s.service} · booth scans
          </button>
        ))}
        <button type="button" onClick={() => setStubs(initial)} className="min-h-[44px] rounded-full px-4 text-sn-sm font-bold text-ink/65" data-lab-reset="">
          Start again
        </button>
      </div>
      <ClaimStubList stubs={stubs} nowMs={Date.now()} showHref={showHref} eventLine={eventLine} />
    </div>
  );
}
