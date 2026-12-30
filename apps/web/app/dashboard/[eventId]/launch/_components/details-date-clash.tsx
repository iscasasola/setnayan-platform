'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { shopsThatClash, type DateClash } from '@/lib/date-fits-booked';
import { makerSave, requestMakerRefresh } from '@/lib/maker-refresh';
import { hubDraftAction } from '../../website/hub-draft-actions';
import { DATE_CHANGE_DUE_DAYS } from '@/lib/rule-constants';
import { CalendarClock, Send, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { InfoTip } from '@/app/_components/info-tip';
import { revealAboveChrome } from '@/lib/reveal-above-chrome';

/**
 * 🗓 A PICK A BOOKED SUPPLIER CANNOT DO — said plainly ("Your photographer is
 * booked elsewhere that day."), the date left as it is, and the one way to act:
 * "Ask them to move or unlock?".
 *
 * THE ONE CONFIRM (owner 2026-10-01, "THE CLASHING-DATE FLOW — APPROVED WITH
 * THE CONTROLLER'S THREE SAFEGUARDS"): it can cost a supplier their booking, so
 * it is asked once, in words, before anything is sent. Yes → ONE request to the
 * conflicting suppliers (`hubDraftAction` intent `date_change`, action `ask`;
 * the SERVER names who clashes, never this list). Each answers Move or Unlock
 * within 3 days; the couple follows it on Home. The event keeps its date and
 * guests see nothing meanwhile.
 *
 * Each supplier's own conversation stays one tap away (`DateClash.href`) for a
 * couple who would rather ask in words first.
 */
export function DateClashNote({
  eventId,
  clash,
}: {
  eventId: string;
  clash: { reason: string; list: readonly DateClash[]; pick: { date: string; precision: string } };
}) {
  const [confirming, setConfirming] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  /* 👁 The refusal is SEEN: it stands under the picker, below the fold of a half-height sheet, so each new one is brought
     into view (the shared reveal: above the bars and the keyboard). */
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) revealAboveChrome(box.current);
  }, [clash]);
  const shops = shopsThatClash(clash.list);
  const who =
    shops.length === 1
      ? shops[0]!.name
      : `${shops.slice(0, -1).map((c) => c.name).join(', ')} and ${shops[shops.length - 1]!.name}`;

  const ask = () => {
    setSaid(null);
    start(async () => {
      const fd = new FormData();
      fd.set('intent', 'date_change');
      fd.set('action', 'ask');
      fd.set('date', clash.pick.date);
      fd.set('precision', clash.pick.precision);
      try {
        const r = await makerSave(() => hubDraftAction(eventId, fd), requestMakerRefresh);
        setSaid(r.ok ? { ok: true, text: r.message ?? 'Asked.' } : { ok: false, text: r.error });
        if (r.ok) setConfirming(false);
      } catch {
        setSaid({ ok: false, text: 'That did not go through. Nothing was sent — please try again.' });
      }
    });
  };

  return (
    <div ref={box} role="alert" data-date-clash="" className="flex flex-col gap-1.5 rounded-md bg-terracotta/10 px-3 py-2.5">
      <p className="text-[13px] text-ink">{clash.reason} Your date stays as it is.</p>
      {said?.ok ? (
        <p className="text-[13px] font-semibold text-ink" data-date-change-asked="">
          {said.text}
        </p>
      ) : confirming ? (
        <div className="flex flex-col gap-2" data-date-change-confirm="">
          <InfoTip
            label={`We’ll ask ${who} to move to the new date or unlock their service.`}
            labelClassName="text-[13px] font-semibold text-ink"
            align="start"
          >
            They have {DATE_CHANGE_DUE_DAYS} days to answer. Your date stays as it is meanwhile, and guests see nothing.
          </InfoTip>
          <div className="grid grid-cols-2 gap-2">
            {/* The confirm's yes is the screen's main verb — terracotta, never ink (look audit 2026-10-13). */}
            <ActionButton tone="neutral" icon={X} label="Not now" onClick={() => setConfirming(false)} disabled={pending} />
            <ActionButton tone="brand" main icon={Send} onClick={ask} label={pending ? 'Asking…' : 'Yes, ask them'} disabled={pending} waiting={pending} />
          </div>
        </div>
      ) : (
        <ActionButton
          tone="brand"
          quiet
          icon={CalendarClock}
          onClick={() => setConfirming(true)}
          label="Ask them to move or unlock?"
          data-date-clash-ask=""
          className="w-fit"
        />
      )}
      {said && !said.ok ? (
        <p className="text-[13px] text-danger-700" role="status">
          {said.text}
        </p>
      ) : null}
      {shops.map((c) => (
        <a
          key={c.vendorId}
          href={c.href}
          data-date-clash-thread={c.vendorId}
          className="inline-flex min-h-11 w-fit items-center text-[13px] font-semibold text-ink underline underline-offset-2"
        >
          Message {c.name}
        </a>
      ))}
    </div>
  );
}
