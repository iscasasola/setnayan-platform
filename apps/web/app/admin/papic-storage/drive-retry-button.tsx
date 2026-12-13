'use client';

import { useState, useTransition } from 'react';
import { RefreshCw } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { retryStrandedDriveCopiesAction } from './drive-retry-actions';
import {
  ADMIN_DRIVE_RETRY_BATCH,
  driveRetrySentence,
  type DriveRetryRun,
} from '@/lib/papic-drive-copy-admin-retry';
import { formatCount } from '@/lib/format-number';

/**
 * One event's row in "Stranded Drive copies": how many are stuck, and Retry now.
 * The button decides nothing; the action checks the admin on the server.
 * No confirm: a retry only tries the upload again and removes nothing.
 */
export function DriveRetryRow({ eventId, count }: { eventId: string; count: number }) {
  const [isPending, startTransition] = useTransition();
  const [run, setRun] = useState<DriveRetryRun | null>(null);
  const done = run?.ok === true && run.kind === 'landed';

  return (
    <div className="border-t border-ink/10 py-2.5" data-drive-retry-row="">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="min-w-0">
          <span className="block truncate font-mono text-sn-md text-ink/80">{eventId}</span>
          <span className="mt-px block text-sn-md text-ink/65">
            {formatCount(count)} stuck · up to {formatCount(ADMIN_DRIVE_RETRY_BATCH)} per press
          </span>
        </span>
        {done ? null : (
          <ActionButton
            tone="brand"
            icon={RefreshCw}
            label={isPending ? 'Retrying…' : 'Retry now'}
            disabled={isPending}
            onClick={() =>
              startTransition(async () => {
                setRun(await retryStrandedDriveCopiesAction(eventId));
              })
            }
            data-drive-retry-press=""
          />
        )}
      </div>
      {run ? (
        <p className="mt-2 text-sn-md text-ink/70" role={run.ok ? 'status' : 'alert'}>
          {driveRetrySentence(run)}
        </p>
      ) : null}
    </div>
  );
}
