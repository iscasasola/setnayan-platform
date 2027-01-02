'use client';

import { useEffect, useRef, useState } from 'react';
import { FEE_CHOICES, FEE_CHOICE_LABEL, FEE_CHOICE_LINE, PART_REFUND_LINE } from '@/lib/booking-fee-given-back';

/**
 * In the refund box of a booking fee whose booking goes on. All of it given back: "Forgive it" or "Bill it again", to be
 * picked before the press. Part of it: the line that says nothing more is billed. It follows the amount typed in the same
 * form; the press asks the database again.
 */
export function FeeRefundChoice({ wholeCentavos, amountPhp }: { wholeCentavos: number; amountPhp: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [centavos, setCentavos] = useState(Math.round(amountPhp * 100));
  useEffect(() => {
    const amount = box.current?.closest('form')?.querySelector<HTMLInputElement>('input[name="refund_amount_php"]');
    if (!amount) return;
    const read = () => setCentavos(Math.round(Number(amount.value) * 100));
    read();
    amount.addEventListener('input', read);
    return () => amount.removeEventListener('input', read);
  }, []);
  const whole = Number.isFinite(centavos) && centavos >= wholeCentavos;
  return (
    <div ref={box} data-fee-refund={whole ? 'whole' : 'part'}>
      {whole ? (
        <fieldset className="space-y-1">
          <legend className="text-sn-base text-ink">What happens to the booking fee?</legend>
          {FEE_CHOICES.map((c) => (
            <label key={c} className="flex min-h-11 items-start gap-2 py-2 text-sn-base text-ink">
              <input type="radio" name="fee_choice" value={c} required className="mt-0.5 h-5 w-5 shrink-0" />
              <span>
                {FEE_CHOICE_LABEL[c]}
                <span className="block text-ink/65">{FEE_CHOICE_LINE[c]}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-sn-base text-ink">{PART_REFUND_LINE}</p>
      )}
    </div>
  );
}
