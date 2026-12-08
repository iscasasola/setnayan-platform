'use client';

/**
 * 🔑 "SAVE YOUR BACKUP CODES" — shown ONCE, right after they are made (drawing P3; plan § 3.4 step 4). Ten codes,
 * Copy and Download, then "I saved them". The same view closes "New codes" (which retires the old set).
 */
import { useState } from 'react';
import { Check, Copy, Share } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { showBackupCode } from '@/lib/auth/recovery-codes';
import { saveFileToDevice } from '@/lib/save-to-device';
import { TWO_STEP_WORDS } from '@/lib/auth/code-step-words';

export function TwoStepBackupCodes({
  codes,
  headingId,
  onSaved,
}: {
  codes: string[];
  headingId: string;
  onSaved: () => void;
}) {
  const [copied, setCopied] = useState<CopyState>('idle');
  const [saveFailed, setSaveFailed] = useState(false);
  const shown = codes.map(showBackupCode);
  const text = shown.join('\n');

  return (
    <div className="space-y-4" data-backup-codes="">
      <div className="pr-12">
        <h2 id={headingId} className="text-sn-2xl font-semibold text-ink">
          {TWO_STEP_WORDS.backupTitle}
        </h2>
        <p className="text-sn-md text-ink/70">{TWO_STEP_WORDS.backupLine}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2" aria-label={TWO_STEP_WORDS.backupRow}>
        {shown.map((c) => (
          <li key={c} data-selectable="" className="select-all rounded-md bg-ink/5 py-2 text-center font-mono text-sn-base tabular-nums text-ink">
            {c}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <ActionButton
          tone="neutral"
          icon={copied === 'copied' ? Check : Copy}
          label={copied === 'copied' ? TWO_STEP_WORDS.copied : TWO_STEP_WORDS.copy}
          onClick={() => void copyText(text).then(setCopied)}
          className="w-full"
        />
        <ActionButton
          tone="neutral"
          icon={Share}
          label={TWO_STEP_WORDS.download}
          onClick={() =>
            void saveFileToDevice(
              new File([`Setnayan backup codes\n\n${text}\n`], 'setnayan-backup-codes.txt', { type: 'text/plain' }),
            ).then((r) => setSaveFailed(r === 'failed' || r === 'expired'))
          }
          className="w-full"
        />
      </div>
      {copied === 'blocked' ? <CopyBlocked /> : null}
      {saveFailed ? (
        <p role="alert" className="text-sn-sm text-[rgb(var(--color-danger))]" data-save-failed="">
          {TWO_STEP_WORDS.saveFailed}
        </p>
      ) : null}
      <ActionButton tone="brand" main icon={Check} label={TWO_STEP_WORDS.saved} onClick={onSaved} className="w-full" />
    </div>
  );
}

export type CopyState = 'idle' | 'copied' | 'blocked';

/** Copy, and say which happened: a browser that refuses the clipboard is told so, never a silent press. */
export async function copyText(text: string): Promise<CopyState> {
  try {
    if (!navigator.clipboard) return 'blocked';
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'blocked';
  }
}

/** The shared `CopyButton`'s blocked line, in two-step's words: the values above are selectable. */
export function CopyBlocked() {
  return (
    <p role="status" className="text-sn-sm text-ink/70" data-copy-blocked="">
      {TWO_STEP_WORDS.copyBlocked}
    </p>
  );
}
