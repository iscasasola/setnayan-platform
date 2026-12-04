/**
 * venue-size-fields.tsx — THE ONE "Room size & capacity" boxes (owner 2026-08-07; asked at the door since 1 Dec 2026,
 * closing the same lock-out as "Ask it in signup" — DECISION_LOG 48fb86cf). Your details
 * (`shop/_components/editable-row.tsx`) drew them first; the open-shop door's "Check your shop" asks a venue's room with
 * the same boxes. They post `venue_width_m · venue_length_m · capacity_min · capacity_max`, which `parseVenueSize`
 * (`lib/venue-size.ts`) reads on both sides.
 */
import { VENUE_DIM_MAX, VENUE_GUESTS_MAX } from '@/lib/venue-size';

export type VenueSizeDefaults = {
  venue_width_m?: string;
  venue_length_m?: string;
  capacity_min?: string;
  capacity_max?: string;
};

export function VenueSizeFields({
  widthId,
  defaults = {},
  onInput,
  invalid,
  describedBy,
}: {
  /** The width box's id — the field's `<label htmlFor>` and where a refusal puts the cursor. */
  widthId: string;
  defaults?: VenueSizeDefaults;
  onInput?: (e: React.FormEvent<HTMLInputElement>) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const box = (name: keyof VenueSizeDefaults, label: string, dim: boolean, id?: string) => (
    <label className="flex flex-col gap-1 text-sm" style={{ color: 'var(--m-slate)' }}>
      {label}
      <input
        id={id}
        name={name}
        type="number"
        inputMode={dim ? 'decimal' : 'numeric'}
        min={1}
        max={dim ? VENUE_DIM_MAX : VENUE_GUESTS_MAX}
        step={dim ? '0.1' : '1'}
        defaultValue={defaults[name] ?? ''}
        onInput={onInput}
        className="input-field"
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
      />
    </label>
  );
  return (
    <span className="grid grid-cols-2 gap-3" data-venue-size-fields="">
      {box('venue_width_m', 'Width (m)', true, widthId)}
      {box('venue_length_m', 'Length (m)', true)}
      {box('capacity_min', 'Seats from', false)}
      {box('capacity_max', 'up to', false)}
    </span>
  );
}
