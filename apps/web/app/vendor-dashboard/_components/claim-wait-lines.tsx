import { ArrowRight, DoorOpen, Hourglass } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { CLAIM_WAIT_LINE, CLAIM_WAIT_UNREADABLE, claimAnswerNotice, claimWaitTitle, letInButWaitsLine, type ClaimWaitsRead } from '@/lib/claim-access-wait';

/**
 * 🔗 "WAITING FOR <EVENT> TO LET YOU IN" — one line per pending claim ask, on Today (supplier gate audit G3,
 * `lib/claim-access-wait.ts`). Not pressable, so no frame — a divider under each (house rule: frames only on what you
 * press). Nothing waiting draws nothing; a failed read SAYS so rather than drawing as "nothing waiting".
 *
 * 🚪 `left` (what the shop still has to fill in, null = nothing): a client who already let them in is named above the
 * waits, with the one thing between them and that event — its button opens the boxes on the event's own page.
 */
export function ClaimWaitLines({ read, left = null }: { read: ClaimWaitsRead; left?: string | null }) {
  const letIn = read.ok && left ? (read.letIn ?? []) : [];
  if (read.ok && read.waits.length === 0 && letIn.length === 0) return null;
  return (
    <section aria-label="Clients to let you in" className="mb-3 divide-y divide-ink/10 border-b border-ink/10">
      {letIn.map((c) => {
        const said = claimAnswerNotice({ approved: true, eventId: c.eventId, eventName: c.eventName, left });
        return (
          <div key={c.requestId} className="flex items-start gap-3 py-3" data-claim-let-in="">
            <DoorOpen aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--m-slate-2)]" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="text-sn-base font-semibold text-ink">{said.title}</p>
              <p className="mt-0.5 text-sn-sm text-[color:var(--m-slate-2)]">{letInButWaitsLine(left ?? '')}</p>
              <div className="mt-2">
                <ActionButton tone="brand" main icon={<ArrowRight aria-hidden strokeWidth={1.9} />} label="Add them now" href={said.relatedUrl} className="min-h-11" />
              </div>
            </div>
          </div>
        );
      })}
      {read.ok ? (
        read.waits.map((w) => (
          <div key={w.requestId} className="flex items-start gap-3 py-3">
            <Hourglass aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--m-slate-2)]" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-ink">{claimWaitTitle(w)}</p>
              <p className="mt-0.5 text-[13px] text-[color:var(--m-slate-2)]">{CLAIM_WAIT_LINE}</p>
            </div>
          </div>
        ))
      ) : (
        <p role="status" className="py-3 text-[13px] text-danger-700">
          {CLAIM_WAIT_UNREADABLE}
        </p>
      )}
    </section>
  );
}
