'use client';

/**
 * 🔢 THE SIX BOXES of a sign-in code (two-step sign-in, plan #8879; drawing frames P2, P2k, P4, P4e).
 *
 * ONE real input, drawn as six boxes. One input (not six) because the phone's "From Messages / Passwords" code
 * suggestion, a paste and a screen reader all expect one field (`autocomplete="one-time-code"`, numeric keypad;
 * a one-time-code box is a § 6 exception of `lint:field-template`). The six boxes are its picture: the next empty box
 * carries the accent, a wrong code turns every box to the danger edge, and the words say why (never a shake alone).
 *
 * SENDS ITSELF AT THE SIXTH DIGIT (§ 3.4): `onComplete` fires once per full code; the Continue button stays for anyone
 * who pastes, edits or prefers to press.
 */
import { useEffect, useRef } from 'react';

export function CodeBoxes({
  id,
  value,
  onChange,
  onComplete,
  invalid = false,
  disabled = false,
  autoFocus = false,
  label,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (digits: string) => void;
  onComplete?: (digits: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** The field's name for a screen reader (the visible title above it says the same). */
  label: string;
  describedBy?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: false });
  }, [autoFocus]);

  // After a check (the field was disabled while it ran) the focus comes back with the old code selected, so the
  // next code is typed straight over it: no tap, no clearing six boxes by hand.
  const wasDisabled = useRef(disabled);
  useEffect(() => {
    if (wasDisabled.current && !disabled && ref.current) {
      ref.current.focus({ preventScroll: true });
      ref.current.select();
    }
    wasDisabled.current = disabled;
  }, [disabled]);

  // A full code is sent once; typing again (a new code) arms it again.
  useEffect(() => {
    if (value.length < 6) sent.current = null;
    else if (sent.current !== value && onComplete && !disabled) {
      sent.current = value;
      onComplete(value);
    }
  }, [value, onComplete, disabled]);

  const digits = value.padEnd(6, ' ').slice(0, 6).split('');
  return (
    <div className="relative mx-auto w-full max-w-xs" data-code-boxes="">
      <div aria-hidden="true" className="grid grid-cols-6 gap-2">
        {digits.map((d, i) => {
          const here = !disabled && i === Math.min(value.length, 5) && value.length < 6;
          return (
            <span
              key={i}
              data-code-box={here ? 'here' : d.trim() ? 'filled' : 'empty'}
              className={[
                'flex h-12 items-center justify-center rounded-md border bg-frame font-semibold tabular-nums text-sn-3xl text-ink',
                invalid ? 'border-danger-700' : here ? 'border-terracotta ring-1 ring-terracotta' : 'border-ink/20',
                disabled ? 'opacity-60' : '',
              ].join(' ')}
            >
              {d.trim()}
            </span>
          );
        })}
      </div>
      <input
        ref={ref}
        id={id}
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0"
      />
    </div>
  );
}
