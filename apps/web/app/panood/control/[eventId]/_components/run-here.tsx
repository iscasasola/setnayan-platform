'use client';

import { MonitorPlay } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import type { RunnerRole } from '@/lib/panood-one-runner';
import { useRunner } from './camera-feeds';

/**
 * Said on a control room that stands by: a phone sends its picture to one screen only, and another one has them now
 * (`lib/panood-one-runner.ts`). "Run it here" brings them over; the other screen then says this same line.
 */
export function RunHereNotice({ role, runHere }: { role: RunnerRole; runHere: () => void }) {
  if (role !== 'stands-by') return null;
  return (
    <div role="status" data-run-here className="flex shrink-0 items-center gap-2 px-1 py-1">
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-ink">
        <span className="block font-semibold">The show is run on another screen.</span>
        If you run it here, the pictures are away for a few seconds.
      </p>
      <ActionButton tone="neutral" icon={MonitorPlay} label="Run it here" onClick={runHere} className="shrink-0" />
    </div>
  );
}

/** The same, for the control room, which holds its cameras in `CameraFeedsProvider`. */
export function RunHere() {
  return <RunHereNotice {...useRunner()} />;
}
