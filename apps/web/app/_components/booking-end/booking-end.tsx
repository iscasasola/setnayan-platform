'use client';

import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, DoorOpen, MessageCircle, Search, Send, Undo2, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ConfirmDialog } from '@/app/_components/confirm-dialog';
import { Sheet } from '@/app/_components/sheet';
import {
  BOOKING_END_WORDS as W,
  agreeWords,
  bookingEndView,
  bookingHasEnded,
  endAskFormLines,
  type BookingEndOutcome,
  type BookingEndRead,
  type BookingEndReader,
  type BookingEndPress,
} from '@/lib/booking-end';
import { ASK_THIS_SHOP_AGAIN } from '@/lib/cancelled-quote';
import { NOT_THROUGH, notThroughWith } from '@/lib/not-through';

/**
 * ENDING A BOOKING WITH A CONFIRMED PAYMENT, one drawing for both sides (the words: `lib/booking-end.ts`). The two pages hand
 * in their own press; nothing here decides who may.
 */
export type BookingEndPresser = (form: FormData) => Promise<BookingEndOutcome>;

type Shared = { read: BookingEndRead; reader: BookingEndReader; eventId: string; now: number; press: BookingEndPresser;
  /** The hosts' way on from an ended booking: this shop again, or another one. */
  onward?: { again: string; find: string } | null };

const FIELD = 'mt-1 w-full resize-y rounded-lg border border-ink/15 bg-raised px-3 py-2 text-base text-ink focus:border-terracotta focus:outline-none';

function usePress({ press, eventId, read }: Pick<Shared, 'press' | 'eventId' | 'read'>) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<BookingEndOutcome | null>(null);
  const [what, setWhat] = useState<BookingEndPress | null>(null);
  const send = (what: BookingEndPress, reason?: string, then?: (o: BookingEndOutcome) => void) => {
    setWhat(what);
    start(async () => {
      const form = new FormData();
      form.set('booking_end', what);
      form.set('event_id', eventId);
      form.set('vendor_id', read.mainLine);
      if (read.ask) form.set('ask_id', read.ask.ask_id);
      if (reason) form.set('reason', reason);
      const out = await press(form).catch(notThroughWith<BookingEndOutcome>({ ok: false, said: NOT_THROUGH }));
      setSaid(out);
      then?.(out);
      router.refresh();
    });
  };
  return { pending, doing: pending ? what : null, said, send };
}

function Said({ said }: { said: BookingEndOutcome | null }) {
  return said ? <p role={said.ok ? 'status' : 'alert'} className={`text-sn-base ${said.ok ? 'text-ink' : 'text-danger-700'}`}>{said.said}</p> : null;
}

/** The terms agreed when they booked, or that there are none. */
function Terms({ terms }: { terms: readonly string[] }) {
  return (
    <div className="space-y-1 text-sn-base text-ink/80" data-end-terms="">
      <p className="font-semibold text-ink">{terms.length ? 'The terms when you booked' : W.noTerms}</p>
      {terms.map((t) => (
        <p key={t} className="whitespace-pre-wrap">{t}</p>
      ))}
    </div>
  );
}

/** "End this booking": why, what it does and doesn't do, and the terms, before the press. */
export function EndAskForm({ read, reader, eventId, press, onSent }: Shared & { onSent?: () => void }) {
  const id = useId();
  const [why, setWhy] = useState('');
  const { pending, said, send } = usePress({ press, eventId, read });
  const sent = said?.ok === true;
  return (
    <div className="space-y-4" data-booking-end-form="">
      <div>
        <label htmlFor={id} className="text-sn-base font-semibold text-ink">{W.why}</label>
        <textarea id={id} name="reason" required maxLength={1000} rows={4} value={why} onChange={(e) => setWhy(e.target.value)} disabled={pending || sent} className={FIELD} />
      </div>
      <ul className="space-y-1 text-sn-base text-ink/80">
        {endAskFormLines(reader.side, reader.other, read.giftGiven).map((l) => <li key={l}>{l}</li>)}
      </ul>
      <Terms terms={read.terms} />
      <Said said={said} />
      {sent ? null : (
        <ActionButton main tone="danger" icon={Send} label={W.send} busy={pending ? 'Sending…' : null} waiting={why.trim().length < 3} onClick={() => send('ask', why.trim(), (o) => o.ok && onSent?.())} />
      )}
    </div>
  );
}

/** The couple's door to that form. */
export function EndAskDoor(props: Shared) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <ActionButton tone="neutral" quiet icon={DoorOpen} label={W.door} aria-haspopup="dialog" onClick={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={id}>
        <div className="px-4 pb-5 pt-1">
          <h2 id={id} className="mb-3 pr-10 text-lg font-semibold text-ink">{`End your booking with ${props.reader.other}?`}</h2>
          <EndAskForm {...props} onSent={() => setOpen(false)} />
        </div>
      </Sheet>
    </>
  );
}

/** Where the last ask stands, with what this person may press. Nothing open and nothing to tell: nothing is drawn. */
export function BookingEndPanel(props: Shared) {
  const { read, reader, now } = props;
  const view = bookingEndView(read, reader, now);
  // A new state is drawn new: what the last press said goes once the page says it itself.
  if (view) return <AskPanel key={[read.ask?.ask_id, read.ask?.state, read.ask?.refused_at, read.ask?.with_setnayan_at].join()} {...props} view={view} />;
  return read.refundQuestion ? <RefundQuestion {...props} /> : null;
}

function AskPanel({ view, ...props }: Shared & { view: NonNullable<ReturnType<typeof bookingEndView>> }) {
  const id = useId();
  const { pending, doing, said, send } = usePress(props);
  const [sure, setSure] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [why, setWhy] = useState('');
  const may = (p: BookingEndPress) => view.presses.includes(p);
  return (
    <section
      aria-label={W.door}
      data-booking-end={view.tone}
      className={`space-y-3 rounded-xl border p-4 ${view.tone === 'answer' ? 'border-warn-300 bg-warn-50' : 'border-ink/10 bg-raised'}`}
    >
      <p className="text-base font-semibold text-ink">{view.title}</p>
      {view.words.map((w) => (
        <p key={w.who + w.text} className="whitespace-pre-wrap break-words text-sn-base text-ink/80">
          <span className="font-semibold text-ink">{w.who}:</span> {w.text}
        </p>
      ))}
      {view.lines.map((l) => <p key={l} className="text-sn-base text-ink/80">{l}</p>)}
      {view.terms ? <Terms terms={view.terms} /> : null}
      <Said said={said} />
      {refusing ? (
        <div className="space-y-2">
          <label htmlFor={id} className="text-sn-base font-semibold text-ink">{W.refuseWhy}</label>
          <textarea id={id} name="reason" required maxLength={1000} rows={3} value={why} onChange={(e) => setWhy(e.target.value)} disabled={pending} className={FIELD} />
          <p className="text-sn-base text-ink/80">{`${props.reader.other} will read it. Then Setnayan looks at it.`}</p>
          <div className="flex flex-wrap gap-2">
            <ActionButton main tone="neutral" icon={Send} label="Send" busy={pending ? 'Sending…' : null} waiting={why.trim().length < 3} onClick={() => send('refuse', why.trim(), (o) => o.ok && setRefusing(false))} />
            <ActionButton tone="neutral" quiet icon={X} label="Not now" onClick={() => setRefusing(false)} />
          </div>
        </div>
      ) : view.presses.length ? (
        <div className="flex flex-wrap gap-2">
          {may('agree') ? <ActionButton main tone="danger" icon={Check} label={W.agree} disabled={pending && doing !== 'agree'} busy={doing === 'agree' ? 'Sending…' : null} onClick={() => setSure(true)} /> : null}
          {may('refuse') ? <ActionButton tone="neutral" icon={X} label={W.refuse} disabled={pending} onClick={() => setRefusing(true)} /> : null}
          {may('take_back') ? <ActionButton tone="neutral" quiet icon={Undo2} label={W.takeBack} disabled={pending && doing !== 'take_back'} busy={doing === 'take_back' ? 'Sending…' : null} onClick={() => send('take_back')} /> : null}
        </div>
      ) : null}
      {props.onward && bookingHasEnded(props.read) ? (
        <div className="flex flex-wrap gap-2" data-end-onward="">
          <ActionButton tone="neutral" icon={Search} label="Find another supplier" href={props.onward.find} />
          <ActionButton tone="neutral" quiet icon={MessageCircle} label={ASK_THIS_SHOP_AGAIN} href={props.onward.again} />
        </div>
      ) : null}
      <ConfirmDialog
        open={sure}
        title="End this booking?"
        body={`${agreeWords(props.reader)} This can’t be undone.`}
        confirmLabel={W.agree}
        confirmIcon={Check}
        cancelLabel="Not now"
        destructive
        onConfirm={() => { setSure(false); send('agree'); }}
        onCancel={() => setSure(false)}
      />
    </section>
  );
}

/** After everything was given back: is it over? "Ask to end it" is the same ask as anywhere. */
function RefundQuestion(props: Shared) {
  const { pending, said, send } = usePress(props);
  const [asking, setAsking] = useState(false);
  return (
    <section aria-label={W.refundTitle} data-booking-end="refund" className="space-y-3 rounded-xl border border-ink/10 bg-raised p-4">
      <p className="text-base font-semibold text-ink">{W.refundTitle}</p>
      {asking ? (
        <EndAskForm {...props} />
      ) : (
        <>
          <p className="text-sn-base text-ink/80">The day stays held for them until the booking ends.</p>
          <Said said={said} />
          <div className="flex flex-wrap gap-2">
            <ActionButton main tone="danger" icon={DoorOpen} label={W.refundYes} disabled={pending} onClick={() => setAsking(true)} />
            <ActionButton tone="neutral" quiet icon={Check} label={W.refundNo} busy={pending ? 'Saving…' : null} onClick={() => send('refund_stands')} />
          </div>
        </>
      )}
    </section>
  );
}
