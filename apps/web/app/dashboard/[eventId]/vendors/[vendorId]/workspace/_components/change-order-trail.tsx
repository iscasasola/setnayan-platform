'use client';

// ==========================================================================
// Change-Order Trail — COUPLE surface.
//
// Renders the both-acknowledged add-on/removal log for this booking plus the
// couple's controls:
//   • "Propose a change" → raise a couple-side change order (add-on or removal).
//   • For a VENDOR-raised proposed order → Accept / Decline (the couple is the
//     counterparty; accept settles the delta into the budget ledger via the RPC).
//   • For the couple's OWN proposed order → Withdraw.
//   • Resolved orders (accepted/declined/withdrawn) render as an immutable row.
//
// OFF-PLATFORM MONEY: delta is a host/vendor-entered PHP figure for the couple's
// own ledger — NOT a charge through Setnayan. Setnayan never holds funds. The
// state machine NEVER writes the other side's data; all transitions go through
// the SECURITY DEFINER RPCs (single-winner + idempotent).
// ==========================================================================

import { SentOnceField } from '@/app/_components/sent-once-field';
import { sentHeard } from '@/lib/sent-once-words';
import { manilaDay } from '@/lib/manila-clock';
import { useEffect, useState, useTransition } from 'react';
import { ASK_FOR_A_CHANGE } from './ask-for-a-change';
import { CheckCircle2, FilePlus2, MessageCircle, MinusCircle, PencilLine, PlusCircle, XCircle } from 'lucide-react';
import { useChatReadOnly } from '@/app/_components/chat/chat-read-only';
import { ActionButton, EqualRow } from '@/components/action-button';
import { Badge, type BadgeTone } from '@/app/_components/badge';
import { InfoTip } from '@/app/_components/info-tip';
import { Sheet } from '@/app/_components/sheet';
import {
  raiseChangeOrder,
  respondChangeOrder,
  withdrawChangeOrder,
} from '../../../actions';
import { useSaveLoader } from '@/components/sd-loader';
import { lowestTotalLine, removalRefusal, type ChangeFloor } from '@/lib/change-floor';
import { formatCalendarDate } from '@/lib/event-date-words';
import { formatPhp } from '@/lib/php';
import { nobodyWillAnswer } from '@/lib/change-order-answer';

export type ChangeOrderRow = {
  change_order_id: string;
  raised_by: 'couple' | 'vendor';
  /** The shop that was asked; null = asked while the supplier had none, so no shop ever reads it. */
  vendor_profile_id: string | null;
  title: string | null;
  description: string | null;
  delta_amount_php: number | string | null;
  proposed_due_date: string | null;
  status: 'proposed' | 'accepted' | 'declined' | 'withdrawn';
  acknowledged_at: string | null;
  decline_reason: string | null;
  created_at: string;
};

type Props = {
  eventId: string;
  vendorId: string;
  vendorName: string;
  changeOrders: ChangeOrderRow[];
  /** 🔌 The change-order read was refused — said, never "No change orders yet." (reads-are-honest, audit #12). */
  readFailed?: boolean;
  /** The lowest the agreed total may become; null = nothing to say (withheld or unread). */
  floor?: ChangeFloor | null;
  /** The agreed total now, changes included — the number Budget shows. A waiting change says what it would become. */
  totalNowPhp?: number | null;
  /** The chat with this supplier, for a question before the answer. */
  chatHref?: string | null;
  /** The supplier has no shop on Setnayan: nobody can answer, so nothing is asked and the hosts change the price below. */
  noShop?: boolean;
};

function fmtPHP(raw: number | string | null): string {
  const n = typeof raw === 'string' ? Number(raw) : raw;
  if (n === null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n).toLocaleString('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return n < 0 ? `−${abs}` : `+${abs}`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return '';
  try {
    // A DATE column — the day it names must not move with the reader.
  return formatCalendarDate(iso, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

/** Each state as the shared chip — soft fill, no border, never pressable (design template rule 5). */
const STATUS_CHIP: Record<ChangeOrderRow['status'], { label: string; tone: BadgeTone }> = {
  proposed: { label: 'Awaiting response', tone: 'wait' },
  accepted: { label: 'Accepted', tone: 'ok' },
  declined: { label: 'Declined', tone: 'quiet' },
  withdrawn: { label: 'Withdrawn', tone: 'quiet' },
};

export function ChangeOrderTrail({
  eventId,
  vendorId,
  vendorName,
  changeOrders,
  readFailed = false,
  floor = null,
  totalNowPhp = null,
  chatHref = null,
  noShop = false,
}: Props) {
  // The hosts and the shop settle a change; anybody else reads the list.
  const readOnly = useChatReadOnly();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'add-on' | 'removal'>('add-on');
  const [pending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const save = useSaveLoader();
  // "Ask for a change", beside the price that stands (`ask-for-a-change.tsx`).
  useEffect(() => {
    if (readOnly || noShop) return;
    const ask = () => setOpen(true);
    window.addEventListener(ASK_FOR_A_CHANGE, ask);
    return () => window.removeEventListener(ASK_FOR_A_CHANGE, ask);
  }, [readOnly, noShop]);

  // Said while it is typed, and nothing is sent: the database would refuse the same press.
  const tooLow = kind === 'removal' ? removalRefusal(Math.round(Number(amount) * 100), floor, 'hosts') : null;

  function handleRaise(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (tooLow) return; // said under the amount
    setErrorMsg(null);
    const sheet = e.currentTarget;
    const form = new FormData(sheet);
    form.set('event_id', eventId);
    form.set('vendor_id', vendorId);
    form.set('change_kind', kind);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      // (`save.run` rethrows after hiding its loader).
      const result = await save
        .run(() => raiseChangeOrder(form), {
          steps: ['Proposing the change'],
          hint: 'Saving',
        })
        .catch(() => ({ status: 'error' as const, message: 'We couldn’t confirm the change was sent. Check the list here before proposing it again.' }));
      sentHeard(sheet, result.status === 'ok' ? null : (result.message ?? ''));
      if (result.status === 'ok') {
        setOpen(false);
        setAmount('');
      } else if (result.status === 'not_signed_in') {
        setErrorMsg('Please sign in again to propose a change.');
      } else {
        setErrorMsg(result.message ?? 'Could not propose the change — please try again.');
      }
    });
  }

  function handleRespond(changeOrderId: string, decision: 'accept' | 'decline') {
    setErrorMsg(null);
    setBusyId(changeOrderId);
    const form = new FormData();
    form.set('event_id', eventId);
    form.set('vendor_id', vendorId);
    form.set('change_order_id', changeOrderId);
    form.set('decision', decision);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      // (`save.run` rethrows after hiding its loader).
      const result = await save
        .run(() => respondChangeOrder(form), {
          steps: ['Sending your response'],
          hint: 'Saving',
        })
        .catch(() => ({ status: 'error' as const, message: 'We couldn’t confirm your response was sent. Check the list here before answering again.' }));
      setBusyId(null);
      if (result.status !== 'ok' && result.status !== 'already') {
        setErrorMsg(result.message ?? 'Could not record your response — please try again.');
      }
    });
  }

  function handleWithdraw(changeOrderId: string) {
    setErrorMsg(null);
    setBusyId(changeOrderId);
    const form = new FormData();
    form.set('event_id', eventId);
    form.set('vendor_id', vendorId);
    form.set('change_order_id', changeOrderId);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      // (`save.run` rethrows after hiding its loader).
      const result = await save
        .run(() => withdrawChangeOrder(form), {
          steps: ['Withdrawing the change'],
          hint: 'Saving',
        })
        .catch(() => ({ status: 'error' as const, message: 'We couldn’t confirm that was withdrawn. Check the list here before trying again.' }));
      setBusyId(null);
      if (result.status !== 'ok' && result.status !== 'already') {
        setErrorMsg(result.message ?? 'Could not withdraw — please try again.');
      }
    });
  }

  // 📐 DESIGN TEMPLATE (14 Nov 2026, rules 2 · 3 · 5 · 6 · 7 · 9 · 11 · 13 · 15): no card — the section's grey
  // capitals with the "your own record" explaining behind ⓘ and "Propose a change" beside it; the form RISES as the
  // house sheet (✕ and Cancel go back, the two foot buttons equal widths) instead of opening in a box inside the box;
  // each order is a plain row — the money bold on the right, its state a soft chip, a gold edge while it waits on you;
  // every button the shared pill, grey while it saves (no spinner).
  return (
    <div className="space-y-1">
      <div className="mb-1 mt-[18px] flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2">
          <FilePlus2 aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
          <InfoTip
            label="Change orders"
            labelAs="span"
            labelClassName="text-xs font-semibold uppercase tracking-[0.06em] text-ink/70"
            align="start"
          >
            {readOnly ? (
              <>What the hosts and {vendorName} changed after the booking. The hosts propose and answer these.</>
            ) : noShop ? (
              <>{vendorName} has no shop on Setnayan, so the price is yours to change. This is your own record.</>
            ) : (
              <>
                Added or dropped something with {vendorName} after booking? Log it as a change order — they accept or
                decline, and an accepted change updates your budget. Setnayan never holds your money; this is your own
                record.
              </>
            )}
          </InfoTip>
        </p>
        {readOnly ? null : noShop ? (
          <ActionButton tone="brand" icon={PencilLine} label="Change the price" href="#costing-heading" />
        ) : <ActionButton tone="brand" icon={PlusCircle} label="Propose a change" onClick={() => setOpen(true)} />}
      </div>

      {errorMsg && !open ? (
        <p role="alert" className="text-[13px] font-medium text-[rgb(var(--color-danger))]">
          {errorMsg}
        </p>
      ) : null}

      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
          setErrorMsg(null);
        }}
        labelledById="co_sheet_title"
        rise
        foot={
          <div className="px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3">
            {/* Beside the button that was pressed: at the end of a long form it sat below the fold. */}
            {errorMsg ? (
              <p role="alert" className="pb-2 text-[13px] font-medium text-[rgb(var(--color-danger))]">
                {errorMsg}
              </p>
            ) : kind === 'removal' && floor ? (
              <p id="co_floor" className={`pb-2 text-sn-md ${tooLow ? 'font-medium text-[rgb(var(--color-danger))]' : 'text-ink/70'}`}>
                {tooLow ?? lowestTotalLine(floor, 'hosts')}
              </p>
            ) : null}
            <EqualRow>
              <ActionButton
                tone="neutral"
                icon={XCircle}
                label="Cancel"
                onClick={() => {
                  setOpen(false);
                  setErrorMsg(null);
                }}
              />
              <ActionButton
                type="submit"
                form="co_form"
                tone="brand"
                main
                icon={FilePlus2}
                label={`Send to ${vendorName}`}
                waiting={pending && busyId === null}
                disabled={tooLow !== null}
              />
            </EqualRow>
          </div>
        }
      >
        <form id="co_form" onSubmit={handleRaise} className="space-y-3 px-4 pb-4 pt-3">
          <SentOnceField />
          <h2 id="co_sheet_title" className="pr-12 text-[17px] font-semibold text-ink">
            Propose a change
          </h2>
          <EqualRow>
            <ActionButton
              tone="neutral"
              filled={kind === 'add-on'}
              icon={PlusCircle}
              label="Add-on"
              onClick={() => setKind('add-on')}
            />
            <ActionButton
              tone="neutral"
              filled={kind === 'removal'}
              icon={MinusCircle}
              label="Removal"
              onClick={() => setKind('removal')}
            />
          </EqualRow>

          <div className="space-y-1">
            <label htmlFor="co_title" className="block text-[13px] font-semibold text-ink">
              What&rsquo;s changing
            </label>
            <input
              id="co_title"
              name="title"
              type="text"
              maxLength={120}
              required
              className="min-h-12 w-full rounded-xl border border-ink/15 bg-white dark:bg-raised px-3 py-2 text-sn-lg text-ink focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor="co_amount" className="block text-[13px] font-semibold text-ink">
                {kind === 'add-on' ? 'Added cost (₱)' : 'Credit back (₱)'}
              </label>
              <input
                id="co_amount"
                name="amount_php"
                type="number"
                min="1"
                step="0.01"
                required
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setErrorMsg(null);
                }}
                aria-describedby={kind === 'removal' && floor ? 'co_floor' : undefined}
                className="min-h-12 w-full rounded-xl border border-ink/15 bg-white dark:bg-raised px-3 py-2 text-sn-lg text-ink focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="co_due" className="block text-[13px] font-semibold text-ink">
                Due date <span className="font-normal text-ink/70">(optional)</span>
              </label>
              <input
                id="co_due"
                name="proposed_due_date"
                type="date"
                className="min-h-12 w-full rounded-xl border border-ink/15 bg-white dark:bg-raised px-3 py-2 text-sn-lg text-ink focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="co_desc" className="block text-[13px] font-semibold text-ink">
              Details <span className="font-normal text-ink/70">(optional)</span>
            </label>
            <textarea
              id="co_desc"
              name="description"
              rows={2}
              maxLength={2000}
              placeholder="Anything the supplier should know"
              className="min-h-12 w-full rounded-xl border border-ink/15 bg-white dark:bg-raised px-3 py-2 text-sn-lg text-ink focus:border-terracotta focus:outline-none focus:ring-1 focus:ring-terracotta"
            />
          </div>

        </form>
      </Sheet>

      {readFailed ? (
        <p role="alert" className="py-2 text-sm text-warn-800">
          Couldn’t load the change orders — not the same as none. Reload in a moment.
        </p>
      ) : changeOrders.length === 0 ? (
        <p className="py-2 text-sm text-ink/70">No change orders yet.</p>
      ) : (
        <ul className="divide-y divide-ink/10">
          {changeOrders.map((co) => {
            const chip = STATUS_CHIP[co.status];
            const isVendorRaised = co.raised_by === 'vendor';
            const proposedBy = isVendorRaised ? vendorName : readOnly ? 'The hosts' : 'You';
            const isProposed = co.status === 'proposed';
            const unanswerable = nobodyWillAnswer(co);
            const busy = busyId === co.change_order_id;
            const delta =
              typeof co.delta_amount_php === 'string' ? Number(co.delta_amount_php) : co.delta_amount_php ?? 0;
            return (
              <li
                key={co.change_order_id}
                className={`min-h-14 py-2.5 ${isProposed && isVendorRaised && !readOnly ? 'border-l-[3px] border-l-terracotta pl-3' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sn-lg font-semibold text-ink">{co.title ?? 'Change order'}</p>
                    <p className="text-[13px] text-ink/70">
                      {proposedBy} proposed ·{' '}
                      {manilaDay(co.created_at)}
                      {co.proposed_due_date ? ` · due ${fmtDate(co.proposed_due_date)}` : ''}
                    </p>
                    {co.description ? (
                      <p className="mt-1 text-[13px] text-ink/70">{co.description}</p>
                    ) : null}
                    {co.status === 'declined' && co.decline_reason ? (
                      <p className="mt-1 text-[13px] text-ink/70">
                        Reason: {co.decline_reason}
                      </p>
                    ) : null}
                  </div>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`text-sn-lg font-bold tabular-nums ${
                        delta < 0 ? 'text-[rgb(var(--color-ok))]' : 'text-ink'
                      }`}
                    >
                      {fmtPHP(co.delta_amount_php)}
                    </span>
                    {unanswerable ? <Badge tone="quiet">Not answered</Badge> : <Badge tone={chip.tone}>{chip.label}</Badge>}
                  </span>
                </div>

                {/* Couple is the counterparty to a VENDOR-raised proposed order. */}
                {isProposed && isVendorRaised && !readOnly && totalNowPhp !== null ? (
                  <p className="mt-1.5 text-sn-lg text-ink" data-change-new-total="">
                    Your new total: <span className="font-bold tabular-nums">{formatPhp(totalNowPhp + delta)}</span>
                  </p>
                ) : null}
                {isProposed && isVendorRaised && !readOnly ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <ActionButton
                      tone="ok"
                      icon={CheckCircle2}
                      label="Accept"
                      onClick={() => handleRespond(co.change_order_id, 'accept')}
                      waiting={busy && pending}
                      disabled={pending && !busy}
                    />
                    <ActionButton
                      tone="danger"
                      quiet
                      icon={XCircle}
                      label="Decline"
                      onClick={() => handleRespond(co.change_order_id, 'decline')}
                      disabled={pending}
                    />
                    {chatHref ? <ActionButton href={chatHref} tone="neutral" quiet icon={MessageCircle} label="Ask in the chat" /> : null}
                  </div>
                ) : null}

                {unanswerable ? (
                  <p className="mt-1 text-[13px] text-ink/70" data-change-nobody-answers="">
                    {vendorName} had no shop on Setnayan when this was asked, so nobody can answer it.
                    {readOnly ? '' : noShop ? ' Take it back, then change the price below.' : ' Take it back, then ask again.'}
                  </p>
                ) : null}
                {/* Couple withdraws their OWN proposed order. */}
                {isProposed && !isVendorRaised && !readOnly ? (
                  <div className="mt-2">
                    <ActionButton
                      tone="neutral"
                      icon={MinusCircle}
                      label="Withdraw"
                      onClick={() => handleWithdraw(co.change_order_id)}
                      waiting={busy && pending}
                      disabled={pending && !busy}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
