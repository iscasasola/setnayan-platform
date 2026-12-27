'use client';

import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { keepPesoTyping } from '@/lib/peso-as-you-type';
import { amountTyped, pesosInField } from '@/lib/read-pesos';

/** As long as one press takes: from leaving the box to the button's click. */
const PRESS_MS = 600;

/**
 * AN AMOUNT TYPED INTO A SCREEN'S OWN BOX (a place that draws no Form row): the same rules as the amount row. The commas
 * come as it is typed, the amount held is the plain number ("2500"), and leaving the box with something that is not one
 * amount puts back the amount it had and says why, under the box. Opened and left, it tells nobody anything.
 *
 * ⏎ A FORM NEVER GOES OUT AROUND A REFUSED AMOUNT. While the text in the box is not one amount, the screen holds the
 * amount the box was opened on (never the good beginning of "80,000.50"), and the box itself is not valid, so Enter or a
 * press on the form's button sends nothing and the reason stands under the box. A press that also leaves the box is the
 * same press: the box stays not valid until it is over.
 */
export function PesosInput({
  value,
  onValue,
  onLeave,
  centavos = false,
  wrapClassName = 'min-w-0 flex-1',
  onFocus,
  onBlur,
  onInvalid,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'type' | 'inputMode'> & {
  /** The amount held, as a plain number ('' = none). */
  value: string;
  /** The amount as it now stands — as it is typed, while it reads as one ('' when the box is emptied). */
  onValue?: (value: string) => void;
  /** Told ONCE, as the box is left, and only when it holds another amount than it was opened on. */
  onLeave?: (value: string) => void;
  centavos?: boolean;
  wrapClassName?: string;
}) {
  /** What is typed while the box is open; null = it shows the amount held. */
  const [typed, setTyped] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const start = useRef(value);
  const over = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(over.current), []);
  const read = (text: string) => amountTyped(text, start.current, centavos);
  const tell = (next: string) => {
    if (next !== value) onValue?.(next);
  };
  return (
    <span className={`grid ${wrapClassName}`}>
      <input // field-ok: the one amount box of the screens that draw their own look (see the note above)
        {...props}
        type="text"
        inputMode={centavos ? 'decimal' : 'numeric'}
        value={typed ?? pesosInField(value)}
        aria-invalid={wrong ? true : props['aria-invalid']}
        onFocus={(e) => {
          start.current = value;
          window.clearTimeout(over.current);
          e.currentTarget.setCustomValidity('');
          setTyped(pesosInField(value));
          setWrong(null);
          onFocus?.(e);
        }}
        onInput={(e) => void keepPesoTyping(e.currentTarget, e.nativeEvent)}
        onChange={(e) => {
          const text = e.target.value;
          setTyped(text);
          const r = read(text.replace(/\.$/, ''));
          e.target.setCustomValidity(r.kind === 'wrong' ? r.words : '');
          if (r.kind !== 'wrong') setWrong(null);
          tell(r.kind === 'amount' ? r.text : start.current);
        }}
        onInvalid={(e) => {
          if (e.currentTarget.validity.customError) {
            e.preventDefault();
            setWrong(e.currentTarget.validationMessage);
            e.currentTarget.scrollIntoView({ block: 'center' });
          }
          onInvalid?.(e);
        }}
        onBlur={(e) => {
          const box = e.currentTarget;
          const r = read(typed ?? pesosInField(value));
          if (r.kind === 'wrong') {
            setWrong(r.words);
            tell(start.current);
            box.setCustomValidity(r.words);
            over.current = window.setTimeout(() => box.setCustomValidity(''), PRESS_MS);
          } else if (r.kind === 'amount') onLeave?.(r.text);
          setTyped(null);
          onBlur?.(e);
        }}
      />
      {wrong ? (
        <span role="alert" data-pesos-wrong="" className="pt-1 text-sn-sm font-semibold text-danger-700">
          {wrong}
        </span>
      ) : null}
    </span>
  );
}
