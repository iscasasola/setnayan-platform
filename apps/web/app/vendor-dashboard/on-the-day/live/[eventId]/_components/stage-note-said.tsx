'use client';

import { useSearchParams } from 'next/navigation';

import { STAGE_NOTE_SAID, type StageNoteFlash } from '@/lib/stage-notes';

/** What happened to the last note, read from the address the action returns to. `only` keeps each line with its own card. */
export function StageNoteSaid({ only }: { only: readonly StageNoteFlash[] }) {
  const raw = useSearchParams().get('stageNote');
  const flash = only.find((f) => f === raw);
  if (!flash) return null;
  const bad = flash === 'error' || flash === 'seen_error';
  return (
    <p role={bad ? 'alert' : 'status'} className={`text-sm font-medium ${bad ? 'text-danger-700' : 'text-ink'}`} data-stage-note-said={flash}>
      {STAGE_NOTE_SAID[flash]}
    </p>
  );
}
