'use client';

import Link from 'next/link';
import { RotateCcw, UserMinus } from 'lucide-react';
import { useState, useTransition } from 'react';
import { ConfirmDialog } from '@/app/_components/confirm-dialog';
import { useToast } from '@/app/_components/toast/toast-provider';
import { actionButtonClass } from '@/components/action-button-class';
import { LEFT_WORDS, leftSaid, type LeftSaid } from '@/lib/left-supplier';
import { routes } from '@/lib/routes';
import { isNextControlFlow } from '@/lib/safe-form';
import { cancelBookingAsHost } from '../../../actions';

type Props = { eventId: string; vendorId: string; vendorName: string };

/** One press of a host, and what it came to. No answer is said as a refusal: nothing is known to have changed. */
function usePress({ eventId, vendorId, vendorName }: Props, press: 'leave' | 'back') {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [refused, setRefused] = useState<string | null>(null);
  const send = (then?: () => void) =>
    start(async () => {
      setRefused(null);
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('vendor_id', vendorId);
      fd.set('vendor_name', vendorName);
      fd.set('hosts_left', press);
      let outcome: LeftSaid = leftSaid(null, vendorName);
      try {
        const res = await cancelBookingAsHost(fd);
        if (res.status === 'hosts_left') outcome = res.outcome;
      } catch (e) {
        if (isNextControlFlow(e)) throw e;
      }
      then?.();
      if (outcome.ok) toast.success(outcome.said);
      else setRefused(outcome.said);
    });
  return { pending, refused, send };
}

const Refused = ({ said }: { said: string | null }) =>
  said ? (
    <p role="alert" className="text-sn-base text-[rgb(var(--color-danger))]">
      {said}
    </p>
  ) : null;

/** "We left this supplier": one question, then it is done. The second way, for a payment that was wrong, stays beside it. */
export function LeaveSupplierButton({ paidPhp, ...props }: Props & { paidPhp: number }) {
  const [open, setOpen] = useState(false);
  const { pending, refused, send } = usePress(props, 'leave');
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} onClick={() => setOpen(true)} className={actionButtonClass('danger', { quiet: true })}>
        <UserMinus aria-hidden strokeWidth={1.9} />
        <span className="lbl">{LEFT_WORDS.press}</span>
      </button>
      <Refused said={refused} />
      <p className="text-sn-base text-ink/70">{LEFT_WORDS.mistake}</p>
      <Link href={routes.dashboard.budget(props.eventId)} className="inline-flex min-h-11 items-center text-sn-base font-medium text-ink/70 underline">
        Open Budget
      </Link>
      <ConfirmDialog
        open={open}
        title={LEFT_WORDS.ask(props.vendorName)}
        body={LEFT_WORDS.after(props.vendorName, paidPhp)}
        confirmLabel={LEFT_WORDS.confirm}
        cancelLabel="Cancel"
        destructive
        equalRow
        confirmIcon={UserMinus}
        busy={pending ? 'Saving…' : null}
        onConfirm={() => send(() => setOpen(false))}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

/** "We still have them": gives back exactly what stood. */
export function StillHaveSupplierButton(props: Props) {
  const { pending, refused, send } = usePress(props, 'back');
  return (
    <div className="space-y-2">
      <p className="text-sn-base text-ink/70">{LEFT_WORDS.undo}</p>
      <button type="button" disabled={pending} onClick={() => send()} className={actionButtonClass('neutral', { quiet: true })}>
        <RotateCcw aria-hidden strokeWidth={1.9} />
        <span className="lbl">{pending ? 'Saving…' : LEFT_WORDS.back}</span>
      </button>
      <Refused said={refused} />
    </div>
  );
}
