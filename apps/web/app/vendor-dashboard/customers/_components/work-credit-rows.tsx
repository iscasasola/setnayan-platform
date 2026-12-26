'use client';

/**
 * 🤝 THEY WORKED OUR EVENT, on the shop's side (`lib/work-credits.ts`): the hosts of a finished event named this shop.
 * Yes names it in their Story and opens "Add photos" for the 30 days; no, or "Take my name off", ends it. It is not a
 * client: no chat, no booking, no payment comes from it.
 */
import { useState, useTransition } from 'react';
import { Camera, Check, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ConfirmDialog } from '@/app/_components/confirm-dialog';
import { eventFilesAction, type EventFilesState } from '@/app/_actions/event-files-actions';
import { formatRecordedAt } from '@/lib/recorded-at';
import type { ShopCredit } from '@/lib/work-credits';

const NOT_THROUGH = 'We couldn’t reach Setnayan. Reload the page before trying again.';

export function WorkCreditRows({ rows }: { rows: readonly ShopCredit[] | null }) {
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [ending, setEnding] = useState<ShopCredit | null>(null);
  const [busy, start] = useTransition();
  if (rows === null)
    return (
      <p role="status" className="pb-3 text-sn-md text-warn" data-work-credits-unread="">
        Couldn&rsquo;t read who named your shop for their event. Reload the page to try again.
      </p>
    );
  if (rows.length === 0 && !said) return null;

  const answer = (r: ShopCredit, word: 'accept' | 'decline') =>
    start(async () => {
      const fd = new FormData();
      fd.set('op', 'creditanswer');
      fd.set('event_id', r.eventId);
      fd.set('credit_id', r.creditId);
      fd.set('answer', word);
      fd.set('return_path', '/vendor-dashboard/customers');
      const a = await eventFilesAction({ status: 'idle' }, fd).catch((): EventFilesState => ({ status: 'error', message: NOT_THROUGH }));
      setSaid(a.status === 'done' || a.status === 'error' ? { ok: a.status === 'done', text: a.message } : null);
    });
  const asked = rows.filter((r) => r.status === 'asked');
  const named = rows.filter((r) => r.status === 'accepted');
  const who = (r: ShopCredit) => (
    <span className="min-w-0 flex-1 basis-28">
      <b className="block break-words text-sn-lg font-semibold text-ink">{r.eventName}</b>
      {r.date ? <span className="block text-sn-md text-[color:var(--m-slate-2)]">{formatRecordedAt(r.date)}</span> : null}
    </span>
  );
  const row = 'flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-ink/10 py-3 first:border-t-0';

  return (
    <section data-work-credits={rows.length} className="pb-4">
      {said ? (
        <p role={said.ok ? 'status' : 'alert'} className={`pb-2 text-sn-md ${said.ok ? 'text-[rgb(var(--color-ok))]' : 'text-[rgb(var(--color-danger))]'}`} data-work-credits-said="">
          {said.text}
        </p>
      ) : null}
      {asked.length > 0 ? (
        <>
          <h2 className="px-1 pb-1 text-sn-md font-semibold text-[color:var(--m-slate-2)]">Did you work this event?</h2>
          <p className="px-1 pb-2 text-sn-md text-[color:var(--m-slate-2)]">
            The hosts named your shop. Say yes and you show in their Story and can add your photos. It is not a booking and there is no fee.
          </p>
          <ul className="sn-frame px-4">
            {asked.map((r) => (
              <li key={r.creditId} className={row} data-work-credit="asked">
                {who(r)}
                <span className="flex flex-none gap-2">
                  <ActionButton tone="ok" icon={Check} label="Yes" name={`Yes, we worked ${r.eventName}`} disabled={busy} onClick={() => answer(r, 'accept')} />
                  <ActionButton tone="neutral" icon={X} label="No" name={`No, we did not work ${r.eventName}`} disabled={busy} onClick={() => setEnding(r)} />
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {named.length > 0 ? (
        <details className="sn-frame mt-3 px-4" open={named.some((r) => r.open)} data-work-credits-named="">
          <summary className="flex min-h-11 cursor-pointer items-center text-sn-md font-semibold text-ink">Events that name your shop</summary>
          <ul>
            {named.map((r) => (
              <li key={r.creditId} className={row} data-work-credit="accepted">
                {who(r)}
                <ActionButton
                  tone={r.open ? 'brand' : 'neutral'}
                  icon={Camera}
                  label={r.open ? 'Add photos' : 'Your photos'}
                  href={`/vendor-dashboard/clients/${r.eventId}/editorial-media`}
                />
                <ActionButton tone="neutral" quiet icon={X} label="Take my name off" disabled={busy} onClick={() => setEnding(r)} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <ConfirmDialog
        open={ending !== null}
        title={ending?.status === 'accepted' ? 'Take your name off?' : 'You did not work this event?'}
        body={
          ending?.status === 'accepted'
            ? `Your shop’s name and photos leave the Story of ${ending.eventName}. The hosts can’t name you for it again.`
            : 'The hosts are told, and can’t name you for it again.'
        }
        confirmLabel={ending?.status === 'accepted' ? 'Take it off' : 'We did not'}
        cancelLabel="Go back"
        destructive={ending?.status === 'accepted'}
        equalRow
        onCancel={() => setEnding(null)}
        onConfirm={() => {
          const r = ending;
          setEnding(null);
          if (r) answer(r, 'decline');
        }}
      />
    </section>
  );
}
