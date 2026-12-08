'use client';

/**
 * 🔢 THE SIX CODE BOXES (two-step sign-in, drawing `auth_mfa_biometric_2026-12-08.html` P2 · P2k · P4 · P4e).
 *
 * ONE real input under six drawn boxes, so the phone's keyboard, its "From Messages / Passwords" one-time-code
 * suggestion, a paste and a screen reader all meet a single ordinary field (`inputMode="numeric"`,
 * `autoComplete="one-time-code"`). Only digits are kept, at most six. At the sixth digit it calls `onFull` — the code
 * sends itself (plan § 3.4 step 3). `bad` draws the boxes in the danger colour and KEEPS the digits (P4e: a wrong code
 * is said in words above; the boxes never wipe themselves). Used by the sign-in's code step and the Profile sheets.
 */
import { forwardRef, useId, useState } from 'react';
import { sixDigits } from '@/lib/auth/two-step-words';

type Props = {
  value: string;
  onChange: (digits: string) => void;
  /** Called once the sixth digit is in. */
  onFull?: (digits: string) => void;
  /** The box's accessible name (the visible label lives with the caller). */
  label: string;
  /** Draw the boxes as refused (a wrong code). */
  bad?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Id of the words that explain a refusal, for `aria-describedby`. */
  describedBy?: string;
};

export const CodeBoxes = forwardRef<HTMLInputElement, Props>(function CodeBoxes(
  { value, onChange, onFull, label, bad = false, disabled = false, autoFocus = false, describedBy },
  ref,
) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const digits = sixDigits(value);
  return (
    <div className="relative" data-code-boxes="" data-bad={bad ? '' : undefined}>
      <div aria-hidden className="grid grid-cols-6 gap-2">
        {Array.from({ length: 6 }, (_, i) => {
          const here = focused && (i === digits.length || (digits.length === 6 && i === 5));
          return (
            <span
              key={i}
              // no-card-ok: a box of the code field (a control), not a frame
              className={`flex h-12 items-center justify-center rounded-md border bg-cream text-sn-2xl font-semibold text-ink transition-colors ${
                bad ? 'border-danger-600' : here ? 'border-terracotta ring-1 ring-terracotta' : 'border-ink/20'
              }`}
            >
              {digits[i] ?? ''}
            </span>
          );
        })}
      </div>
      <input
        // field-ok: the one real input under the six drawn code boxes (one-time-code), not a form row
        ref={ref}
        id={id}
        aria-label={label}
        aria-invalid={bad || undefined}
        aria-describedby={describedBy}
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        value={digits}
        disabled={disabled}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const next = sixDigits(e.target.value);
          onChange(next);
          if (next.length === 6 && digits.length !== 6) onFull?.(next);
        }}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0"
      />
    </div>
  );
});
