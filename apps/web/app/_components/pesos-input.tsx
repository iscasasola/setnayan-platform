'use client';

import { useRef, useState, type InputHTMLAttributes } from 'react';
import { keepPesoTyping } from '@/lib/peso-as-you-type';
import { amountTyped, pesosInField } from '@/lib/read-pesos';

/**
 * AN AMOUNT TYPED INTO A SCREEN'S OWN BOX (a place that draws no Form row): the same rules as the amount row. The commas
 * come as it is typed, the amount held is the plain number ("2500"), and leaving the box with something that is not one
 * amount puts back the amount it had and says why, under the box. Opened and left, it tells nobody anything.
 */
export function PesosInput({
  value,
  onValue,
  onLeave,
  centavos = false,
  wrapClassName = 'min-w-0 flex-1',
  onFocus,
  onBlur,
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
          setTyped(pesosInField(value));
          setWrong(null);
          onFocus?.(e);
        }}
        onInput={(e) => void keepPesoTyping(e.currentTarget, e.nativeEvent)}
        onChange={(e) => {
          const text = e.target.value;
          setTyped(text);
          const r = read(text.replace(/\.$/, ''));
          if (r.kind === 'amount') tell(r.text);
          else if (r.kind === 'same') tell(start.current);
        }}
        onBlur={(e) => {
          const r = read(typed ?? pesosInField(value));
          if (r.kind === 'wrong') {
            setWrong(r.words);
            tell(start.current);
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
