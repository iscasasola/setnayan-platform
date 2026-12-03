'use client';

import { useRef, useState, useTransition, type ReactNode } from 'react';
import { AlertTriangle, ArrowRightLeft, Eye } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { FormRow, FormRows } from '@/app/_components/form-row';
import { formatCount } from '@/lib/format-number';
import { moveShotsAction, previewMoveShotsAction, type MovePreviewView } from './move-shots-actions';
import type { MoveRun } from '@/lib/papic-move-guest-captures.server';

/**
 * 🚚 Move a seat's Papic shots to the event they were taken for (owner 2026-12-03). Two presses, in order:
 *   · "Check what moves" — the database's own dry run: the two seats by name and event, and every count. Writes nothing.
 *   · "Move them" — only after a check, through the house confirm box. Copies every file first, proves each copy, moves
 *     the rows in one step, then removes the old files. A refusal changes nothing and says why.
 * Changing a field throws the check away, so the press always moves what was just shown.
 */
const FIELD = 'input-field w-[22rem] max-w-full flex-none rounded-full font-mono text-sn-12';

export function MoveShotsForm() {
  const form = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<MovePreviewView | null>(null);
  const [run, setRun] = useState<MoveRun | null>(null);
  const [isPending, startTransition] = useTransition();
  const { confirm, dialog } = useConfirm();

  const fields = () => new FormData(form.current ?? undefined);
  const reset = () => {
    setPreview(null);
    setRun(null);
  };

  function check() {
    setRun(null);
    startTransition(async () => setPreview(await previewMoveShotsAction(fields())));
  }

  async function move() {
    if (!preview?.ok) return;
    const s = preview.summary;
    const ok = await confirm({
      title: `Move ${formatCount(s.shots)} shot${s.shots === 1 ? '' : 's'} to ${preview.to.event}?`,
      body: `From ${preview.from.seat} at ${preview.from.event} to ${preview.to.seat} at ${preview.to.event}. Every file is copied and checked first; the old files are removed only after the move succeeds. Tags from the old event are removed and can be redone. This is logged with your reason.`,
      confirmLabel: 'Move them',
    });
    if (!ok) return;
    startTransition(async () => {
      const r = await moveShotsAction(fields());
      setRun(r);
      if (r.ok) setPreview(null);
    });
  }

  const s = preview?.ok ? preview.summary : null;
  return (
    <form ref={form} data-move-shots="" onChange={reset} onSubmit={(e) => e.preventDefault()}>
      {dialog}
      <FormRows>
        <FormRow name="Seat the shots are on" line="The guest ID of the seat at the WRONG event">
          <input name="from_guest_id" aria-label="Seat the shots are on" className={FIELD} autoComplete="off" />
        </FormRow>
        <FormRow name="Seat to move them to" line="The guest ID of the same person’s seat at the RIGHT event">
          <input name="to_guest_id" aria-label="Seat to move them to" className={FIELD} autoComplete="off" />
        </FormRow>
        <FormRow name="Why (logged, min. 10 characters)">
          <input name="reason" aria-label="Why" className={FIELD} autoComplete="off" />
        </FormRow>
        <FormRow name="A different person" line="Only if the two seats are not linked to the same account">
          <input type="checkbox" name="allow_other_person" aria-label="A different person" />
        </FormRow>
      </FormRows>

      <div className="flex flex-wrap justify-end gap-2 pb-2 pt-1">
        <ActionButton tone="neutral" icon={Eye} label={isPending && !s ? 'Checking…' : 'Check what moves'} disabled={isPending} onClick={check} />
        {s ? (
          <ActionButton
            tone="brand"
            main
            icon={ArrowRightLeft}
            label={isPending ? 'Moving…' : 'Move them'}
            disabled={isPending}
            onClick={move}
            data-move-shots-press=""
          />
        ) : null}
      </div>

      {preview && !preview.ok ? <Problem>{preview.error}</Problem> : null}
      {preview?.ok && s ? (
        <div data-move-shots-preview="" className="sn-frame mt-2 p-4 text-sn-13 text-ink/80" role="status">
          <p className="font-medium text-ink">
            {formatCount(s.shots)} shot{s.shots === 1 ? '' : 's'} ({formatCount(s.credits)} credits) · {preview.from.seat} at{' '}
            {preview.from.event} → {preview.to.seat} at {preview.to.event}
          </p>
          {!s.sameperson ? (
            <p className="mt-1 font-semibold text-danger-700">These two seats are not held by the same account.</p>
          ) : null}
          <ul className="mt-2 list-disc space-y-0.5 pl-5">
            <li>{formatCount(s.keys.length)} files copied to the new seat’s folder, then the old ones removed</li>
            <li>{formatCount(s.kwentoMoved)} of their own Kwento moved · {formatCount(s.wallMoved)} live-wall tiles moved</li>
            <li>
              Removed because they belong to the old event: {formatCount(s.tagsDropped)} tags · {formatCount(s.kwentoDropped)} other
              guests’ Kwento · {formatCount(s.chapterLinksDropped)} chapter links · {formatCount(s.challengeCompletionsDropped)}{' '}
              challenge completions · {formatCount(s.storyItemsDropped)} story items
            </li>
            <li>
              {preview.from.event}’s photo credits get {formatCount(s.oldPotGivenBack)} back · {preview.to.event} is not charged
            </li>
          </ul>
        </div>
      ) : null}

      {run && !run.ok ? <Problem>{run.error}</Problem> : null}
      {run?.ok ? (
        <p className="mt-2 text-sn-13 text-ink/70" role="status" data-move-shots-done="">
          Moved {formatCount(run.summary.shots)} shot{run.summary.shots === 1 ? '' : 's'} · {formatCount(run.copied)} files copied
          {run.alreadyMissing > 0 ? ` · ${formatCount(run.alreadyMissing)} were already gone from storage and were re-pointed` : ''}
          {run.oldLeftBehind > 0 ? ` · ${formatCount(run.oldLeftBehind)} old files would not delete (stray copies, nothing lost)` : ''}.
        </p>
      ) : null}
    </form>
  );
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 flex items-start gap-2 text-sn-13 text-ink/70" role="alert">
      <AlertTriangle aria-hidden className="mt-px h-4 w-4 shrink-0 text-[color:var(--sn-warning)]" strokeWidth={1.75} />
      {children}
    </p>
  );
}
