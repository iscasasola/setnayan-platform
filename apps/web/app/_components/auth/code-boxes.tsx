'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * 🔢 THE SIX CODE BOXES (two-step sign-in, drawing `auth_mfa_biometric_2026-12-08.html` frames P2, P2k, P4, P4e).
 *
 * ONE real box, drawn as six. A single `<input>` holds the code — `inputmode="numeric"` (the number keyboard),
 * `autocomplete="one-time-code"` (the phone offers the code from the authenticator or Passwords app), six digits —
 * and lies over six painted squares that show its digits and where the next one goes. So a screen reader hears one
 * box with one name, paste and autofill work as in any box, and the app-wide ✕ steps aside (a one-time code is never
 * cleared that way, `components/clear-field.tsx`).
 *
 * It sends itself at the sixth digit (`onComplete`), as drawn. `bad` paints every square in the danger colour and
 * KEEPS the digits (P4e: "boxes keep the digits"); the words of the error sit beside it, never only the colour.
 */
export const CODE_LENGTH = 6;

export function CodeBoxes({
  id,
  label,
  value,
  onChange,
  onComplete,
  bad = false,
  disabled = false,
  autoFocus = false,
}: {
  id: string;
  /** The box's accessible name ("Enter the 6-digit code"). */
  label: string;
  value: string;
  onChange: (digits: string) => void;
  /** Called once when the sixth digit lands. */
  onComplete?: (digits: string) => void;
  bad?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (autoFocus) ref.current?.focus({ preventScroll: false });
  }, [autoFocus]);

  const at = Math.min(value.length, CODE_LENGTH - 1);
  return (
    <div className="relative" data-code-boxes="" data-bad={bad ? '' : undefined}>
      <div aria-hidden className="grid grid-cols-6 gap-2">
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const here = focused && i === at;
          const edge = bad
            ? 'border-[rgb(var(--color-danger))]'
            : here
              ? 'border-terracotta ring-1 ring-terracotta'
              : 'border-ink/20';
          return (
            <span
              key={i}
              className={`grid h-12 place-items-center rounded-md border bg-cream text-sn-2xl font-semibold tabular-nums text-ink ${edge}`}
            >
              {value[i] ?? ''}
            </span>
          );
        })}
      </div>
      <input
        ref={ref}
        id={id}
        aria-label={label}
        aria-invalid={bad || undefined}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={CODE_LENGTH}
        disabled={disabled}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
          onChange(digits);
          if (digits.length === CODE_LENGTH && digits !== value) onComplete?.(digits);
        }}
        className="absolute inset-0 h-full w-full cursor-text bg-transparent text-transparent caret-transparent opacity-0 outline-none"
      />
    </div>
  );
}
