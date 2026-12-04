'use client';

import { useState, useTransition } from 'react';
import { Stamp, AlertTriangle } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { refreshPhotoMarksAction } from './photo-marks-actions';
import type { RemarkRun } from '@/lib/supplier-photo-remark-run.server';
import { REMARKS_PER_PRESS } from '@/lib/supplier-photo-remark-count';
import { formatCount } from '@/lib/format-number';

/**
 * The press for "Refresh photo marks" (owner 2026-12-04). The count is the page's dry run; nothing is written until
 * this is pressed and confirmed. Safe to press again: a re-marked photo drops off the count. The button decides
 * nothing — the action checks the admin on the server.
 *
 * Drawn as the papic-storage "needs action" row: the sentence on the left, the ONE action on the right. With nothing
 * pending the sentence stays and the button does not draw.
 */
export function PhotoMarksButton({ pending }: { pending: number }) {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<RemarkRun | null>(null);
  const left = result?.ok && result.remaining != null ? result.remaining : pending;
  const showButton = left > 0;
  const { confirm, dialog } = useConfirm();

  async function run() {
    const ok = await confirm({
      title: 'Refresh photo marks now?',
      body: `This starts as soon as you confirm. Up to ${formatCount(REMARKS_PER_PRESS)} supplier photos still wearing an old mark are redrawn from their clean originals with the current Setnayan mark, at the same address. Shop pages may show the old picture for a while until their copies refresh.`,
      confirmLabel: 'Refresh marks',
    });
    if (!ok) return;
    startTransition(async () => {
      setResult(await refreshPhotoMarksAction());
    });
  }

  return (
    <section className="mb-8 border-t border-ink/10 py-2.5" data-photo-marks-row="">
      {dialog}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold leading-tight text-ink" data-photo-marks-count="">
            {left === 0
              ? 'Every supplier photo wears the current mark'
              : `${formatCount(left)} supplier photo${left === 1 ? '' : 's'} still wear${left === 1 ? 's' : ''} an old mark`}
          </span>
          {showButton ? (
            <span className="mt-px block text-[13px] text-ink/65">
              Up to {formatCount(REMARKS_PER_PRESS)} per press, after you confirm — press again if more remain
            </span>
          ) : null}
        </span>
        {showButton ? (
          <ActionButton
            tone="brand"
            main
            icon={Stamp}
            label={isPending ? 'Refreshing photo marks…' : 'Refresh photo marks'}
            disabled={isPending}
            onClick={run}
            data-photo-marks-press=""
          />
        ) : null}
      </div>
      {result?.ok === false ? (
        <p className="mt-2 flex items-start gap-2 text-[13px] text-ink/70" role="alert">
          <AlertTriangle aria-hidden className="mt-px h-4 w-4 shrink-0 text-[color:var(--sn-warning)]" strokeWidth={1.75} />
          Could not finish: {result.error}
        </p>
      ) : null}
      {result?.ok ? (
        <p className="mt-2 text-[13px] text-ink/70" role="status">
          Refreshed {formatCount(result.remarked)} photo{result.remarked === 1 ? '' : 's'}
          {result.failed > 0 ? `, ${formatCount(result.failed)} could not be refreshed (${result.firstError ?? 'unknown error'})` : ''}.{' '}
          {result.remaining == null
            ? 'How many remain could not be measured — reopen the page to re-check.'
            : result.remaining > 0
              ? `${formatCount(result.remaining)} still to go.`
              : 'Nothing left to do.'}
        </p>
      ) : null}
    </section>
  );
}
