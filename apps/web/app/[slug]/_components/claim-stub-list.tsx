'use client';

import { useEffect, useState } from 'react';
import { tileIcon } from '@/lib/taxonomy-icons';
import { sortedStubViews, type ClaimStub, type StubTone } from '@/lib/claim-stubs';

/**
 * 🎟 "YOUR STUBS" — the guest's claim stubs, one shape for every scanner (approved drawing
 * `qr_ticket_and_event_day_2026-12-07_fable.html`, frame B; owner "OK all", 7 Dec 2026). Words and order are
 * `lib/claim-stubs.ts`; this only draws them.
 *
 * No frame: nothing here is pressed (`no-frame-on-what-you-cannot-press`) — a dashed tear line between stubs, the
 * Ready stub lifted in the accent wash. A timed stub turns on its own (Open → Ends soon → Closed): the phone asks
 * again every minute, from the copy it already has, so it works with no signal too. Nothing ticks when no stub has
 * a time.
 */
const TONE: Record<StubTone, { row: string; badge: string; dot: string; line: string }> = {
  ready: { row: 'bg-terracotta/10 rounded-lg px-3 -mx-3 border-transparent', badge: 'text-terracotta-700', dot: 'bg-current', line: 'font-semibold text-terracotta-700' },
  soon: { row: '', badge: 'text-warn-800', dot: 'bg-current', line: 'font-semibold text-warn-800' },
  live: { row: '', badge: 'text-success-700', dot: 'bg-current', line: 'text-ink/65' },
  todo: { row: '', badge: 'text-ink', dot: 'ring-2 ring-inset ring-current', line: 'text-ink/65' },
  open: { row: '', badge: 'text-ink/65', dot: 'bg-current', line: 'text-ink/65' },
  done: { row: '', badge: 'text-ink/65', dot: 'bg-current', line: 'text-ink/65' },
};

export function ClaimStubList({ stubs, nowMs, className = '' }: { stubs: ClaimStub[]; /** The server's clock at render. */ nowMs: number; className?: string }) {
  const [now, setNow] = useState(nowMs);
  const timed = stubs.some((s) => s.window);
  useEffect(() => {
    if (!timed) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [timed]);

  const rows = sortedStubViews(stubs, now);
  return (
    <section aria-label="Your stubs" className={className} data-claim-stubs="">
      <h2 className="flex justify-between pb-1 text-sn-xs font-bold uppercase tracking-[0.14em] text-ink/65">
        <span>Your stubs</span>
        <span className="font-semibold normal-case tracking-normal">{rows.length}</span>
      </h2>
      <ul>
        {rows.map(({ stub, view }, i) => {
          const Icon = tileIcon(stub.tile ?? '');
          const t = TONE[view.tone];
          const done = view.tone === 'done';
          return (
            <li
              key={stub.key}
              data-claim-stub={view.tone}
              className={`flex min-h-16 items-start gap-3 py-3 ${i > 0 ? 'border-t border-dashed border-ink/20' : ''} ${t.row}`}
            >
              <Icon aria-hidden className={`mt-0.5 h-5 w-5 flex-none ${done ? 'text-ink/65' : 'text-ink/65'}`} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`text-sn-lg font-bold leading-tight ${done ? 'text-ink/65' : 'text-ink'}`}>{stub.service}</span>
                {stub.shop ? <span className="text-sn-sm text-ink/65">{stub.shop}</span> : null}
                <span className={`mt-0.5 text-sn-md ${t.line}`}>{view.line}</span>
              </span>
              <span className="flex flex-none flex-col items-end gap-0.5">
                <span className={`inline-flex items-center gap-1 text-sn-sm font-bold ${t.badge}`}>
                  <i aria-hidden className={`h-2 w-2 rounded-full ${t.dot}`} />
                  {view.badge}
                </span>
                {view.number ? (
                  <span className={`font-pahina text-sn-3xl font-medium leading-none tabular-nums ${done ? 'text-ink/65' : 'text-ink'}`}>{view.number}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
