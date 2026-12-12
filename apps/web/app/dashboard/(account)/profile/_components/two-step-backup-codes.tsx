'use client';

/**
 * P3 · "Save your backup codes" (plan #8879 § 3.4 step 4, § 4). Shown once, straight from Supabase: these are the
 * codes the server made, never codes made up here. Copy · Download · I saved them.
 */
import { Check, Copy, Share } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import { saveFileToDevice } from '@/lib/save-to-device';
import { TWO_STEP_WORDS as W } from '@/lib/auth/two-step-words';

export function TwoStepBackupCodes({ titleId, codes, onSaved }: { titleId: string; codes: string[]; onSaved: () => void }) {
  const toast = useToast();
  const text = codes.join('\n');
  return (
    <div className="space-y-sn-4 p-sn-4" data-two-step-backup-codes="">
      <div>
        <h2 id={titleId} className="text-sn-xl font-semibold text-ink">
          {W.backupTitle}
        </h2>
        <p className="mt-sn-1 text-sn-md text-ink/70">{W.backupLead}</p>
      </div>
      <ol className="grid grid-cols-2 gap-sn-2" aria-label={W.backupRow}>
        {codes.map((c) => (
          <li key={c} className="rounded-md border border-ink/15 px-sn-2 py-sn-2 text-center">
            <code className="break-all font-mono text-sn-base text-ink">{c}</code>
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-2 gap-sn-2">
        <ActionButton
          type="button"
          tone="neutral"
          icon={Copy}
          label={W.copy}
          className="w-full"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(text)
              .then(() => toast.success(W.codesCopied))
              .catch(() => toast.error("Couldn't copy. Use Download instead."));
          }}
        />
        <ActionButton
          type="button"
          tone="neutral"
          icon={Share}
          label={W.download}
          className="w-full"
          onClick={async () => {
            // The phone's share sheet on a touch device (the app's web view has no Downloads folder), a plain
            // download on a computer: lib/save-to-device.ts, the one way a file made in the page is handed over.
            const file = new File([`Setnayan backup codes\n\n${text}\n`], 'setnayan-backup-codes.txt', {
              type: 'text/plain',
            });
            const r = await saveFileToDevice(file);
            if (r === 'expired') toast.error("Couldn't save yet. Tap Download again.");
            else if (r === 'failed') toast.error("Couldn't save. Use Copy instead.");
          }}
        />
      </div>
      <ActionButton type="button" tone="brand" main icon={Check} label={W.savedThem} onClick={onSaved} className="w-full" />
    </div>
  );
}
