'use client';

/**
 * BranchManager — the ONE branch add + manage surface, inline in Your details › Where you work (owner 2026-07-02
 * "no more jumping to a new page, just expand it there"; /vendor-dashboard/branches redirects there).
 *
 * 🏬 PAPERS FIRST, ONE AT A TIME (owner 8 Dec 2026; drawing specs prototypes/supplier_branch_verification_2026-11-14_fable.html):
 *   · no branch is added until the main shop is verified — one line links to the shop's own papers;
 *   · Add takes the NAME only. The branch's own Business Permit and BIR 2303 go into the ONE upload place
 *     (`PaperUploadPlace`, branch mode); the permit's address gives the pin ("Is this your address?");
 *   · "Send for review" is the request's one main button; a person at Setnayan accepts or sends it back;
 *   · while that request is open, Add waits, with one line naming the branch — Delete request frees it;
 *   · an accepted branch keeps Cancel (and Renew, for a bought one). No count limit on Pro and Ultra.
 */

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { Building2, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useToast } from '@/app/_components/toast/toast-provider';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { ActionButton } from '@/components/action-button';
import { FormRows, TypedRow, nudgeFormRows } from '@/app/_components/form-row';
import { routes } from '@/lib/routes';
import { type OpenRailDetails } from '@/lib/payment-channels';
import { PaymentsPausedNote } from './payments-paused-note';
import { Collapsible } from './collapsible';
import { createBranch, renewBranch, cancelBranch, branchRequest } from '../branches/actions';
import { BRANCH_IDLE, type BranchActionState } from '../branches/branch-types';
import { PaperUploadPlace } from '../shop/_components/paper-upload-place';
import type { InlineDocsPayload } from '../shop/inline-docs-actions';
import { NOT_THROUGH, isNotThrough, notThrough, notThroughAction } from '@/lib/not-through';
import { NotThroughLine } from '@/app/vendor-dashboard/_components/not-through-line';
import { BRANCH_LABEL_MAX, branchRequestOf, type BranchStatus, type VendorBranchView } from '@/lib/vendor-branches';

const STATUS_TONE: Record<BranchStatus, string> = {
  active: 'bg-success-100 text-success-800',
  pending_payment: 'bg-warn-100 text-warn-800',
  expired: 'bg-danger-100 text-danger-800',
  cancelled: 'bg-ink/10 text-ink/55',
  draft: 'bg-ink/10 text-ink/70',
  waiting: 'bg-warn-100 text-warn-800',
  sent_back: 'bg-danger-100 text-danger-800',
};
const STATUS_LABEL: Record<BranchStatus, string> = {
  active: 'Active',
  pending_payment: 'Pending payment',
  expired: 'Expired',
  cancelled: 'Cancelled',
  draft: 'Not verified yet',
  waiting: 'Waiting for Setnayan',
  sent_back: 'Sent back',
};

const peso = (n: number) => '₱' + n.toLocaleString('en-PH');

/** openRailDetails(settings) — a CLOSED rail's name and number arrive null,
 *  and `open` lists the rails the owner has left ON. */
export type PayInfo = OpenRailDetails;

type Props = {
  /** The shop's branches; null when the read failed — said as such, never as "no branches". */
  branches: VendorBranchView[] | null;
  /** The live branch fee; null when unread — no figure is shown and the server refuses the sale. */
  feePhp: number | null;
  pay: PayInfo;
  /** Fee-free branches the plan includes (`TIER_CAPS`: none below Pro, no limit on Pro and Ultra). */
  includedLeft?: number;
  /** The main shop is verified (`vendor_profiles.verification_state`); null when unread. */
  shopVerified: boolean | null;
  vendorProfileId: string;
  /** The open request's own papers, in the upload place's shape; undefined when they could not be read. */
  requestPapers: InlineDocsPayload | null | undefined;
};

export function BranchManager({
  branches,
  feePhp,
  pay,
  includedLeft = 0,
  shopVerified,
  vendorProfileId,
  requestPapers,
}: Props) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  // Bumped after a successful add so the form remounts empty.
  const [formKey, setFormKey] = useState(0);

  if (branches === null) {
    return (
      <p role="alert" className="rounded-lg px-3 py-2 text-sm" style={{ background: 'var(--m-orange-4)', color: 'var(--m-ink)' }}>
        Couldn’t read your branches — that is not the same as none. Refresh to try again.
      </p>
    );
  }

  const request = branchRequestOf(branches);
  const accepted = branches.filter((b) => b.status !== 'cancelled' && b.branch_id !== request?.branch_id);
  const hasPending = accepted.some((b) => b.status === 'pending_payment');

  return (
    <div className="space-y-4">
      {shopVerified === false ? (
        <p className="text-sm" style={{ color: 'var(--m-ink)' }} data-branch-needs-shop="">
          Your shop’s own papers are accepted first.{' '}
          <Link href={routes.vendorDashboard.verify()} className="font-medium underline underline-offset-2">
            Your papers
          </Link>
        </p>
      ) : shopVerified === null ? (
        <p role="alert" className="text-sm" style={{ color: 'var(--m-ink)' }}>
          Couldn’t check your shop’s papers just now. Refresh to try again.
        </p>
      ) : request ? (
        <div className="space-y-2">
          <ActionButton tone="brand" icon={Plus} label="Add a branch" waiting />
          <p className="text-sm" style={{ color: 'var(--m-ink)' }} data-branch-open-request="">
            {request.branch_label} comes first. Add the next branch once it is accepted.
          </p>
        </div>
      ) : (
        <div>
          <ActionButton
            tone="brand"
            icon={Plus}
            label="Add a branch"
            onClick={() => setAdding((v) => !v)}
            aria-expanded={adding}
          />
          <Collapsible open={adding} className="mt-3">
            <AddBranchForm
              key={formKey}
              includedLeft={includedLeft}
              onDone={() => {
                setAdding(false);
                setFormKey((k) => k + 1);
                // ⚡ `createBranch` revalidates: its own answer drew the new request — no second render.
              }}
              toastSuccess={(m) => toast.success(m)}
              toastError={(m) => toast.error(m)}
            />
          </Collapsible>
        </div>
      )}

      {request ? <BranchRequestCard branch={request} papers={requestPapers} vendorProfileId={vendorProfileId} /> : null}

      {/* How to pay — shown whenever a bought branch is awaiting payment */}
      {hasPending ? (
        <section
          className="space-y-2 rounded-xl border p-4"
          style={{ borderColor: 'var(--m-warn-line, rgba(180,120,0,0.35))', background: 'var(--m-orange-4)' }}
        >
          <h3 className="text-xs font-semibold text-ink">How to pay</h3>
          <p className="text-xs text-ink/70">
            {feePhp !== null ? `Send ${peso(feePhp)} per pending branch` : 'Send each pending branch’s fee'} and put its{' '}
            <span className="font-medium">reference code</span> in the transfer note so
            our team can match it (confirmed within 24 hours).
          </p>
          {pay.accounts.every((a) => !a.number) ? <PaymentsPausedNote /> : null}
          <dl className="grid gap-2 text-xs sm:grid-cols-2">
            {/* Only OPEN accounts arrive here (openRailDetails), in the admin's order. */}
            {pay.accounts
              .filter((a) => a.number)
              .map((a) => (
                <div
                  key={a.id}
                  className="bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame p-2.5"
                >
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink/55">{a.label}</dt>
                  <dd className="mt-0.5 text-ink">
                    {a.accountName ?? 'Setnayan'}
                    <br />
                    <span className="font-mono">{a.number}</span>
                  </dd>
                </div>
              ))}
          </dl>
        </section>
      ) : null}

      {/* Branch list */}
      {accepted.length === 0 && !request ? (
        <div
          className="rounded-xl border border-dashed p-6 text-center"
          style={{ borderColor: 'var(--m-line)' }}
        >
          <Building2 aria-hidden className="mx-auto mb-2 h-6 w-6 text-ink/30" strokeWidth={1.5} />
          <p className="text-sm font-medium text-ink">No extra branches yet.</p>
          <p className="mt-1 text-xs text-ink/55">Your headquarters is always your first location.</p>
        </div>
      ) : accepted.length > 0 ? (
        <ul className="space-y-2">
          {accepted.map((b) => (
            <BranchRow
              key={b.branch_id}
              branch={b}
              feePhp={feePhp}
              toastSuccess={(m) => toast.success(m)}
              toastError={(m) => toast.error(m)}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Add a branch: its NAME only — the place comes from its own permit, once its papers are in. */
function AddBranchForm({
  includedLeft,
  onDone,
  toastSuccess,
  toastError,
}: {
  includedLeft: number;
  onDone: () => void;
  toastSuccess: (m: string) => void;
  toastError: (m: string) => void;
}) {
  const [state, formAction, pending] = useActionState<BranchActionState, FormData>(notThroughAction(createBranch, { status: 'error', message: NOT_THROUGH }), BRANCH_IDLE);
  const [label, setLabel] = useState('');
  const handled = useRef<BranchActionState | null>(null);

  // Settle each submission once.
  useEffect(() => {
    if (state === BRANCH_IDLE || state === handled.current) return;
    handled.current = state;
    if (state.status === 'success') {
      toastSuccess(state.message);
      onDone();
    } else if (state.status === 'error' && !isNotThrough(state.message)) {
      // 📶 The lost-signal line is already said in place under the button — said once, not also in a toast.
      toastError(state.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form
      action={formAction}
      className="sn-frame space-y-3 p-4"
      onSubmit={(event) => {
        if (nudgeFormRows(event.currentTarget) > 0) event.preventDefault();
      }}
    >
      <FormRows width="wide">
        <TypedRow
          name="Branch name"
          value={label}
          required
          boxed
          empty="Name this branch"
          maxLength={BRANCH_LABEL_MAX}
          fieldName="branch_label"
          onKeep={(t) => setLabel(t)}
          data="branch-name"
        />
      </FormRows>
      <ActionButton tone="brand" main type="submit" icon={Plus} label="Add branch" busy={pending ? 'Adding…' : false} />
      <NotThroughLine said={state.status === 'error' ? state.message : null} />
      {includedLeft > 0 ? null : (
        <p className="text-xs text-ink/55">Branches come with Pro and Ultra.</p>
      )}
    </form>
  );
}

/**
 * THE ONE OPEN REQUEST — a branch Setnayan has not accepted yet. Its papers go in the one upload place; "Send for
 * review" is the card's one main button; Delete request takes the request and its papers away and frees the next.
 */
function BranchRequestCard({
  branch,
  papers,
  vendorProfileId,
}: {
  branch: VendorBranchView;
  papers: InlineDocsPayload | null | undefined;
  vendorProfileId: string;
}) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [sending, startSend] = useTransition();
  const [deleting, startDelete] = useTransition();
  const waiting = branch.status === 'waiting';
  const ready = Boolean(papers?.allComplete) && Boolean(branch.branch_city);

  const post = (intent: 'send' | 'delete') => {
    const fd = new FormData();
    fd.set('intent', intent);
    fd.set('branch_id', branch.branch_id);
    return branchRequest(null, fd);
  };

  const send = () =>
    startSend(async () => {
      const res = await post('send').catch(notThrough);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${branch.branch_label} is sent to Setnayan.`);
    });

  const remove = async () => {
    const yes = await confirm({
      title: `Delete the request for ${branch.branch_label}?`,
      body: 'Its papers are deleted for good. You can add a branch again right away.',
      confirmLabel: 'Delete request',
      destructive: true,
    });
    if (!yes) return;
    startDelete(async () => {
      const res = await post('delete').catch(notThrough);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success('Request deleted.');
    });
  };

  return (
    <section className="sn-frame space-y-3 p-4" data-branch-request={branch.status}>
      {dialog}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm font-semibold text-ink">{branch.branch_label}</p>
          {branch.branch_city ? <p className="text-xs text-ink/65">{branch.branch_city}</p> : null}
        </div>
        <span
          className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] ${STATUS_TONE[branch.status]}`}
        >
          {STATUS_LABEL[branch.status]}
        </span>
      </div>

      {branch.status === 'sent_back' && branch.review_reason ? (
        <p role="alert" className="text-sm font-medium text-danger-700">
          {branch.review_reason}
        </p>
      ) : null}

      {waiting ? null : papers === undefined ? (
        <p role="alert" className="text-sm" style={{ color: 'var(--m-ink)' }}>
          Couldn’t read this branch’s papers just now. Refresh to try again.
        </p>
      ) : papers ? (
        <PaperUploadPlace
          payload={papers}
          vendorProfileId={vendorProfileId}
          isVerified={false}
          // Every branch-mode save is `branchRequest`, which revalidates: its answer already carries the redraw.
          onSaved={() => undefined}
          branch={{ branchId: branch.branch_id }}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {waiting ? null : (
          <ActionButton
            tone="brand"
            main
            icon={Send}
            label="Send for review"
            waiting={!ready}
            busy={sending ? 'Sending…' : false}
            onClick={ready ? send : undefined}
          />
        )}
        <ActionButton
          tone="danger"
          icon={Trash2}
          label="Delete request"
          busy={deleting ? 'Deleting…' : false}
          onClick={() => void remove()}
        />
      </div>
    </section>
  );
}

function BranchRow({
  branch,
  feePhp,
  toastSuccess,
  toastError,
}: {
  branch: VendorBranchView;
  /** The live branch fee; null when unread — no figure is shown and the server refuses the sale. */
  feePhp: number | null;
  toastSuccess: (m: string) => void;
  toastError: (m: string) => void;
}) {
  const [renewState, renewAction] = useActionState<BranchActionState, FormData>(
    notThroughAction(renewBranch, { status: 'error', message: NOT_THROUGH }),
    BRANCH_IDLE,
  );
  const [cancelState, cancelAction] = useActionState<BranchActionState, FormData>(
    notThroughAction(cancelBranch, { status: 'error', message: NOT_THROUGH }),
    BRANCH_IDLE,
  );
  const handledRenew = useRef<BranchActionState | null>(null);
  const handledCancel = useRef<BranchActionState | null>(null);

  useEffect(() => {
    if (renewState === BRANCH_IDLE || renewState === handledRenew.current) return;
    handledRenew.current = renewState;
    if (renewState.status === 'success') {
      // ⚡ Renew and Cancel revalidate: the row is redrawn by the action's own answer.
      toastSuccess(renewState.message);
    } else if (renewState.status === 'error') {
      toastError(renewState.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renewState]);

  useEffect(() => {
    if (cancelState === BRANCH_IDLE || cancelState === handledCancel.current) return;
    handledCancel.current = cancelState;
    if (cancelState.status === 'success') {
      toastSuccess(cancelState.message);
    } else if (cancelState.status === 'error') {
      toastError(cancelState.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cancelState]);

  return (
    <li
      className="flex items-start justify-between gap-3 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame p-3"
    >
      <div className="min-w-0 space-y-1">
        <p className="truncate text-sm font-semibold text-ink">{branch.branch_label}</p>
        <p className="text-xs text-ink/65">
          {branch.branch_city} · {branch.branch_radius_km} km radius
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] ${STATUS_TONE[branch.status]}`}
          >
            {STATUS_LABEL[branch.status]}
          </span>
          {branch.included_in_plan ? (
            <span className="inline-flex items-center rounded-full bg-ink/5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.15em] text-ink/60">
              Included in plan
            </span>
          ) : null}
          {branch.status === 'pending_payment' && branch.reference_code ? (
            <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[11px] text-ink/70">
              Ref <span className="font-mono font-semibold">{branch.reference_code}</span>
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {branch.status === 'expired' ? (
          <form action={renewAction}>
            <input type="hidden" name="branch_id" value={branch.branch_id} />
            {/* No channel posted: the rail is chosen on /pay, and the action
                mints on an open one or refuses with "payments are paused". */}
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-warn-300 bg-warn-50 px-3 text-xs font-medium text-warn-900 hover:border-warn-500"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
              {feePhp !== null ? `Renew · ${peso(feePhp)}` : 'Renew'}
            </button>
          </form>
        ) : null}
        <form action={cancelAction}>
          <input type="hidden" name="branch_id" value={branch.branch_id} />
          <button
            type="submit"
            aria-label={`Cancel ${branch.branch_label}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-ink/5 text-ink/70 hover:bg-terracotta/10 hover:text-terracotta"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </form>
      </div>
    </li>
  );
}
