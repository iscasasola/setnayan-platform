/**
 * in-business-since-input.tsx — THE ONE "In business since" box (owner 1 Dec 2026, "Ask it in signup" — DECISION_LOG
 * 48fb86cf). Your details (`shop/_components/editable-row.tsx`) drew it first; the open-shop door's "Check your shop"
 * now asks the same year with the same box, so the two cannot drift. A year, typed: `type="number"` from
 * `SINCE_FLOOR` to this year, the range `parseInBusinessSince` (the door's writer) accepts. Posts
 * `in_business_since_year` into whichever form holds it.
 */
import { SINCE_FLOOR } from '@/lib/in-business-since';

export function InBusinessSinceInput({
  id,
  defaultValue,
  onInput,
  invalid,
  describedBy,
}: {
  id: string;
  defaultValue?: string;
  onInput?: (e: React.FormEvent<HTMLInputElement>) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <input
      id={id}
      name="in_business_since_year"
      type="number"
      inputMode="numeric"
      min={SINCE_FLOOR}
      max={new Date().getFullYear()}
      onInput={onInput}
      defaultValue={defaultValue}
      placeholder="2017"
      className="input-field"
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
    />
  );
}
