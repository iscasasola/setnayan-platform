'use client';

/**
 * FieldPick — a native `<select>` in a SERVER form, redrawn as the house ▾ dropdown (`PickMenu`). Design template
 * 14 Nov 2026, rule 4: a pick is the ▾ that opens its choices, never a native dropdown.
 *
 * The value rides a hidden input under the same `name`, so the form, its GET filter or its server action read exactly
 * what the `<select>` posted. `required` is kept: an empty pick still stops the submit (a hidden input cannot be
 * required, so a visually hidden twin carries the browser's own check).
 */
import { useState } from 'react';
import { Search } from 'lucide-react';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';

/** The search row, as the booking's own services picker draws it (`services-covered-picker.tsx`). */
function SearchHead({ words, query, onQuery, empty }: { words: string; query: string; onQuery: (q: string) => void; empty: boolean }) {
  return (
    <li role="none" className="sticky top-0 z-[2] -mx-1.5 -mt-1.5 mb-1 bg-surface p-1.5">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/70" strokeWidth={2} />
        <input
          type="search"
          inputMode="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          // The list is portalled, but React still sends its keys to the form: Enter here must not post it.
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          placeholder={words}
          aria-label={words}
          className="input-field min-h-11 w-full pl-9 text-base"
          data-field-pick-search=""
        />
      </div>
      {empty ? <p className="px-3 pt-2 text-sn-sm text-[color:var(--m-slate-2)]">Nothing by that name.</p> : null}
    </li>
  );
}

export function FieldPick({
  name,
  label,
  options,
  defaultValue = '',
  placeholder,
  required = false,
  form,
  dataAttr,
  search,
  className = 'min-h-11 min-w-[12rem]',
}: {
  name: string;
  /** What the control is, for a screen reader. */
  label: string;
  options: ReadonlyArray<{ key: string; label: string; disabledNote?: string }>;
  defaultValue?: string;
  /** What the button says while nothing is picked. */
  placeholder?: string;
  required?: boolean;
  form?: string;
  dataAttr?: string;
  /** A long list gets a search row at its top; this is what it says ("Search suppliers"). */
  search?: string;
  className?: string;
}) {
  const [value, setValue] = useState<string>(defaultValue);
  const [query, setQuery] = useState('');
  const picked = options.find((o) => o.key === value);
  const q = query.trim().toLowerCase();
  const shown = search && q ? options.filter((o) => o.disabledNote || o.label.toLowerCase().includes(q)) : options;
  return (
    <>
      <input type="hidden" name={name} form={form} value={value} />
      {required ? (
        <input // field-ok: not a typed box — the invisible twin that carries the browser's required check for the ▾ pick
          tabIndex={-1}
          aria-hidden="true"
          required
          form={form}
          value={value}
          onChange={() => undefined}
          className="sr-only"
        />
      ) : null}
      <PickMenu
        label={label}
        value={value || null}
        options={shown}
        onPick={(key) => {
          setValue(key);
          setQuery('');
        }}
        buttonText={picked ? picked.label : (placeholder ?? label)}
        head={search ? <SearchHead words={search} query={query} onQuery={setQuery} empty={q !== '' && shown.length === 0} /> : undefined}
        dataAttr={dataAttr}
        className={className}
      />
    </>
  );
}
