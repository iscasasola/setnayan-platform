'use client';

import { MonitorPlay } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { runHereQuestion, standByWords, type RunnerRole, type SendsBy } from '@/lib/panood-one-runner';
import { useRunner } from './camera-feeds';

/**
 * Said on a control room that stands by: a phone sends its picture to one screen only, and another one has them now
 * (`lib/panood-one-runner.ts`). "Run it here" brings them over; the other screen then says this same line. When the
 * other screen sends the show to the viewers, the press asks first and says what they will miss.
 */
export function RunHereNotice({
  role,
  runHere,
  otherSends = null,
  mySends = null,
}: {
  role: RunnerRole;
  runHere: () => void;
  otherSends?: SendsBy;
  mySends?: SendsBy;
}) {
  const { confirm, dialog } = useConfirm();
  if (role !== 'stands-by') return null;
  const words = standByWords(otherSends, mySends);
  const press = async () => {
    const question = runHereQuestion(otherSends, mySends);
    if (!question || (await confirm(question))) runHere();
  };
  return (
    <div role="status" data-run-here className="flex shrink-0 items-center gap-2 px-1 py-1">
      <p className="min-w-0 flex-1 text-sn-md leading-snug text-ink">
        <span className="block font-semibold">{words.line}</span>
        {words.more}
      </p>
      <ActionButton tone="neutral" icon={MonitorPlay} label="Run it here" onClick={press} className="shrink-0" />
      {dialog}
    </div>
  );
}

/** The same, for the control room, which holds its cameras in `CameraFeedsProvider`. */
export function RunHere() {
  return <RunHereNotice {...useRunner()} />;
}
