import { Check, FileText } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { FormFlash } from '@/app/_components/forms/form-flash';
import { formatLongDate } from '@/lib/format-date';
import { BRANCH_PAPER_SLOTS, BRANCH_PAPER_TITLE } from '@/lib/vendor-branch-papers';
import { readWaitingBranchRequests, type WaitingBranchRequest } from '@/lib/vendor-branch-review.server';
import { approveApplication, openApplicationDocument } from '../actions';
import { BranchSendBack } from './branch-send-back';

/**
 * 🏬 BRANCH REQUESTS (owner 8 Dec 2026: "the branches will only be approved if it has the appropriate documents").
 * Each waiting branch, its own Business Permit and BIR 2303, and the two decisions: Accept and Send back. The
 * decision rides the queue's own Approve / Send back actions (`branch_id` on the form) into `decideBranchRequest`.
 * Drawn only when at least one waits; a failed read says so.
 */
export async function BranchRequests() {
  const requests = await readWaitingBranchRequests();
  if (requests === null) {
    return <FormFlash tone="error">The branch requests couldn&apos;t load. Refresh to try again.</FormFlash>;
  }
  return <BranchRequestsView requests={requests} />;
}

/** The section itself, drawn from the rows it is given (the page's read, or a dev lab's fixture). */
export function BranchRequestsView({ requests }: { requests: WaitingBranchRequest[] }) {
  if (requests.length === 0) return null;
  return (
    <section className="mb-6 space-y-2" aria-labelledby="branch-requests-h" data-branch-requests="">
      <h2 id="branch-requests-h" className="text-sn-lg font-semibold text-ink">
        Branch requests
      </h2>
      <ul className="grid gap-3">
        {requests.map((r) => (
          <li key={r.branchId}>
            <BranchRequestCard request={r} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function BranchRequestCard({ request: r }: { request: WaitingBranchRequest }) {
  const complete = BRANCH_PAPER_SLOTS.every((slot) => Boolean(r.paperKeys[slot]));
  return (
    <article className="sn-frame space-y-3 p-4">
      <div className="space-y-0.5">
        <p className="text-sn-lg font-semibold text-ink">{r.label}</p>
        <p className="text-sn-md text-ink/70">
          {r.shopName ?? 'A shop'}
          {r.address || r.city ? ` · ${r.address ?? r.city}` : ''}
        </p>
        {r.submittedAt ? <p className="text-sn-sm text-ink/55">Sent {formatLongDate(r.submittedAt)}</p> : null}
      </div>

      <ul className="space-y-1.5">
        {BRANCH_PAPER_SLOTS.map((slot) => {
          const key = r.paperKeys[slot];
          return (
            <li key={slot} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
              <span className="text-sn-md text-ink">{BRANCH_PAPER_TITLE[slot]}</span>
              {key ? (
                <form action={openApplicationDocument}>
                  <input type="hidden" name="branch_id" value={r.branchId} />
                  <input type="hidden" name="slot_key" value={slot} />
                  <input type="hidden" name="r2_key" value={key} />
                  <ActionButton tone="neutral" type="submit" icon={<FileText />} label="Open" name={`Open the ${BRANCH_PAPER_TITLE[slot]}`} />
                </form>
              ) : (
                <span className="text-sn-sm text-ink/55">Not in</span>
              )}
              {slot === 'bir_2303' && r.tinLine ? (
                <span className="basis-full text-sn-sm text-warn-900" data-branch-tin="">
                  {r.tinLine}
                </span>
              ) : null}
              {slot === 'mayors_permit' && r.permitLine ? (
                <span className="basis-full text-sn-sm text-ink" data-last-years-permit="">
                  {r.permitLine}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-start gap-2 border-t border-ink/10 pt-3">
        <form action={approveApplication}>
          <input type="hidden" name="branch_id" value={r.branchId} />
          <ActionButton tone="ok" main type="submit" icon={<Check />} label="Accept" waiting={!complete} />
        </form>
        <details className="min-w-0 flex-1">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sn-md text-ink/75">Send back…</summary>
          <BranchSendBack branchId={r.branchId} />
        </details>
      </div>
    </article>
  );
}
