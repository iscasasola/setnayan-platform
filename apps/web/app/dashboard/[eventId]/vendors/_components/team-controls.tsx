'use client';

/**
 * team-controls.tsx — "Clear candidates", the one leaf of the old "Your team" rail still drawn
 * (`app/dashboard/[eventId]/vendors/page.tsx`). Empties the BUILD layer only: locked vendors are
 * contracts and stay.
 *
 * The rail's other leaves (`TeamCandidateSwipe`, `TeamSavePlan`, `TeamDecisionDoorway`) retired with
 * the Build tab (owner 3 Dec 2026, drawing suppliers_simplest_2026-12-02): taking a supplier off is
 * My list's "Take off my list", saving a set is Sets ▾ "Save as new set", and `?open=<tile>` lands on
 * Find's own category.
 */

import { useState, useTransition } from 'react';
import { Eraser } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { clearBuildPicks } from '../build-pick-actions';

/** "Clear candidates" — empties the BUILD only. Confirm-first: it's a bulk discard. */
export function TeamClearCandidates({ eventId }: { eventId: string }) {
  // `dialog` is the portal node the hook renders — it MUST be mounted or the
  // confirm promise never resolves (the same contract build-compare uses).
  const { confirm, dialog } = useConfirm();
  const [pending, startTransition] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  return (
    <>
      <ActionButton
        tone="danger"
        quiet
        icon={Eraser}
        label={pending ? 'Clearing…' : 'Clear candidates'}
        disabled={pending}
        onClick={async () => {
          const ok = await confirm({
            title: 'Clear your candidates?',
            body: (
              <>
                This empties your build — every supplier you’re still weighing up comes off. Your{' '}
                <span className="font-medium text-ink">booked suppliers stay</span> (they’re
                contracts), and so does anything mid-handshake.
              </>
            ),
            confirmLabel: 'Clear candidates',
            cancelLabel: 'Keep them',
            destructive: true,
          });
          if (!ok) return;
          setSaid(null);
          startTransition(async () => {
            // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
            const res = await clearBuildPicks({ eventId }).catch(() => ({
              ok: false as const,
              error: 'We couldn’t reach Setnayan — nothing changed. Check your connection and try again.',
            }));
            if (!res.ok) setSaid(res.error);
          });
        }}
      />
      {said ? (
        <p role="alert" className="mt-1.5 text-sn-md font-semibold text-danger-700">
          {said}
        </p>
      ) : null}
      {dialog}
    </>
  );
}
