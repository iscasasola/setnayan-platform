'use client';

import { useState } from 'react';

import { FormRows, TypedRow } from '@/app/_components/form-row';
import { DateRow } from '@/app/_components/form-row-date';
import { SHOP_NAME_MAX } from '@/lib/business-slug';
import { HelpSheet } from './help-sheet';

/**
 * The "Shop actions" fold's sheets (drawing PR #8983, board 3; rulings 15 · 16 · 17). Each is one `HelpSheet`
 * posting one `supplier.*` op; the server decides (`lib/admin-help/supplier.server.ts`). Lists (categories, reasons,
 * seals) come in as props from `lib/admin-help/supplier.ts` — none is typed here.
 */

type Choice = { key: string; label: string };

const REASON_HINT = 'The owner reads this word for word.';

/** One typed field on the house Field template (`TypedRow`, posting under `fieldName`). */
function Typed({
  label,
  fieldName,
  initial = '',
  long = false,
  maxLength = 300,
  inputMode,
  placeholder,
  onKeep,
}: {
  label: string;
  fieldName: string;
  initial?: string;
  long?: boolean;
  maxLength?: number;
  inputMode?: 'text' | 'email' | 'tel';
  placeholder?: string;
  onKeep?: (text: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <FormRows width="wide">
      <TypedRow
        name={label}
        value={value}
        boxed
        long={long}
        maxLength={maxLength}
        inputMode={inputMode}
        empty="Add"
        placeholder={placeholder}
        fieldName={fieldName}
        onKeep={(t) => {
          setValue(t);
          onKeep?.(t);
        }}
        data={`help-${fieldName}`}
      />
    </FormRows>
  );
}

function ReasonBox({ onKeep }: { onKeep?: (text: string) => void }) {
  return <Typed label="Why · required" fieldName="reason" long placeholder={REASON_HINT} onKeep={onKeep} />;
}

// ── (15) Edit shop details ─────────────────────────────────────────────────────────────────────────────────────

export function EditDetailsSheet({
  shopId,
  shopName,
  initial,
  categories,
}: {
  shopId: string;
  shopName: string;
  initial: { business_name: string; location_city: string; contact_email: string; contact_phone: string; services: readonly string[] };
  categories: readonly Choice[];
}) {
  const ticked = new Set(initial.services);
  return (
    <HelpSheet
      op="supplier.edit_details"
      shopId={shopId}
      trigger={{ label: 'Edit', icon: 'pencil', tone: 'neutral', name: 'Edit shop details' }}
      title="Edit shop details?"
      name={shopName}
      what={['Only the fields you change are saved.', 'A verified shop’s change is kept on the corrections list.']}
      whatNot={['Prices and service cards are never touched here.']}
      who="The owner gets one email per change: what changed, old and new, and why."
      submit={{ label: 'Save changes', icon: 'pencil', tone: 'brand' }}
    >
      <Typed label="Shop name" fieldName="business_name" initial={initial.business_name} maxLength={SHOP_NAME_MAX} />
      <Typed label="City" fieldName="location_city" initial={initial.location_city} maxLength={64} />
      <Typed label="Contact email" fieldName="contact_email" initial={initial.contact_email} maxLength={256} inputMode="email" />
      <Typed label="Contact phone" fieldName="contact_phone" initial={initial.contact_phone} maxLength={40} inputMode="tel" />
      <fieldset>
        <legend className="mb-1 text-sn-md font-semibold text-[color:var(--m-slate-2)]">Categories</legend>
        <div className="grid max-h-56 grid-cols-1 gap-x-3 overflow-y-auto sm:grid-cols-2">
          {categories.map((c) => (
            <label key={c.key} className="flex min-h-11 items-center gap-2 text-sn-base text-ink">
              <input type="checkbox" name="services" value={c.key} defaultChecked={ticked.has(c.key)} />
              {c.label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-sn-md text-[color:var(--m-slate-2)]">The shop&rsquo;s own service words stay as they are.</p>
      </fieldset>
      <ReasonBox />
    </HelpSheet>
  );
}

// ── (16) Suspend · put back ────────────────────────────────────────────────────────────────────────────────────

export function SuspendSheet({
  shopId,
  shopName,
  reasons,
  other,
}: {
  shopId: string;
  shopName: string;
  reasons: readonly string[];
  other: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  // The typed words are checked on the server (3 to 300 letters); the act waits only for a tapped reason.
  const ready = picked !== null;
  return (
    <HelpSheet
      op="supplier.suspend"
      shopId={shopId}
      trigger={{ label: 'Suspend', icon: 'ban', tone: 'danger', name: 'Suspend shop' }}
      title="Suspend this shop?"
      name={shopName}
      what={['The shop page comes down.', 'No new bookings.']}
      whatNot={['Current bookings stay.']}
      who="The owner is told why, by email."
      submit={{ label: 'Suspend shop', icon: 'ban', tone: 'danger' }}
      ready={ready}
    >
      <fieldset>
        <legend className="mb-1 text-sn-md font-semibold text-[color:var(--m-slate-2)]">Why · required</legend>
        {[...reasons, other].map((r) => (
          <label key={r} className="flex min-h-11 items-center gap-2 text-sn-base text-ink">
            <input type="radio" name="reason_pick" value={r} required checked={picked === r} onChange={() => setPicked(r)} />
            {r}
          </label>
        ))}
      </fieldset>
      {picked === other ? (
        <Typed label="Say why" fieldName="reason_other" long placeholder={REASON_HINT} />
      ) : null}
    </HelpSheet>
  );
}

export function PutBackSheet({ shopId, shopName }: { shopId: string; shopName: string }) {
  return (
    <HelpSheet
      op="supplier.unsuspend"
      shopId={shopId}
      trigger={{ label: 'Put back', icon: 'undo', tone: 'neutral', name: 'Lift the suspension' }}
      title="Lift the suspension?"
      name={shopName}
      what={['The shop is as it was before the suspend: its page and its bookings.']}
      whatNot={['A suspension from the fraud desk is lifted there, not here.']}
      who="The owner is told by email."
      submit={{ label: 'Put back', icon: 'undo', tone: 'ok' }}
    >
      <ReasonBox />
    </HelpSheet>
  );
}

// ── (17) A badge set by hand ───────────────────────────────────────────────────────────────────────────────────

export function BadgeSheet({
  shopId,
  shopName,
  seals,
  minDate,
  maxDate,
}: {
  shopId: string;
  shopName: string;
  seals: readonly Choice[];
  /** `YYYY-MM-DD`, Manila: tomorrow, and a year from today. */
  minDate: string;
  maxDate: string;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [endsOn, setEndsOn] = useState<string | null>(null);
  return (
    <HelpSheet
      op="supplier.badge_set"
      shopId={shopId}
      trigger={{ label: 'Set', icon: 'badge', tone: 'neutral', name: 'Set a badge by hand' }}
      title="Set a badge by hand?"
      name={shopName}
      what={['The shop wears the badge on its page, its cards and its prints.', 'It comes off by itself at the end date.']}
      whatNot={['The computed badges do not change.']}
      who="The owner is told by email."
      submit={{ label: 'Set badge', icon: 'badge', tone: 'brand' }}
      ready={picked !== null && endsOn !== null}
    >
      <fieldset>
        <legend className="mb-1 text-sn-md font-semibold text-[color:var(--m-slate-2)]">Badge</legend>
        {seals.map((s) => (
          <label key={s.key} className="flex min-h-11 items-center gap-2 text-sn-base text-ink">
            <input type="radio" name="seal" value={s.key} required checked={picked === s.key} onChange={() => setPicked(s.key)} />
            {s.label}
          </label>
        ))}
      </fieldset>
      <FormRows width="wide">
        <DateRow name="Ends on" value={endsOn} empty="Pick the end date" min={minDate} max={maxDate} onKeep={(day) => setEndsOn(day)} data="help-badge-end" />
      </FormRows>
      <input type="hidden" name="ends_on" value={endsOn ?? ''} />
      <ReasonBox />
    </HelpSheet>
  );
}

export function EndBadgeSheet({ shopId, shopName, overrideId, sealLabel }: { shopId: string; shopName: string; overrideId: string; sealLabel: string }) {
  return (
    <HelpSheet
      op="supplier.badge_end"
      shopId={shopId}
      hidden={{ seal_override_id: overrideId }}
      trigger={{ label: 'End now', icon: 'end', tone: 'neutral', name: `End ${sealLabel} now` }}
      title={`End ${sealLabel} now?`}
      name={shopName}
      what={['The shop stops wearing this badge today.']}
      whatNot={['A badge the shop earned by itself stays.']}
      who="Nobody is emailed."
      submit={{ label: 'End now', icon: 'end', tone: 'danger' }}
    >
      <ReasonBox />
    </HelpSheet>
  );
}
