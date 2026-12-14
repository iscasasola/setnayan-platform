'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { normalizeSearchText } from '@/lib/guest-search';

/**
 * 🔎 "SEAT A GUEST" CAN BE SEARCHED (owner 14 Dec 2026, on the open table's chair list with 200+ names: *"shouldn't we
 * be able to search a name?"*). The open table's chair picker is the shipped PickMenu with its `head` row: a search box
 * this picker owns, filtering the same names by the guest list's own folding (`normalizeSearchText`, lib/guest-search),
 * every word typed matched anywhere in the name ("tita nena", "nena tita"). The box shows from `SEARCH_FROM` names.
 */
export const SEARCH_FROM = 8;

export type SeatGuestOption = { key: string; label: string };

/** The names that match what was typed: every typed word appears in the name (accents, case and marks ignored). */
export function seatGuestMatches(options: readonly SeatGuestOption[], query: string): SeatGuestOption[] {
  const words = normalizeSearchText(query).split(' ').filter(Boolean);
  if (words.length === 0) return [...options];
  return options.filter((o) => {
    const name = normalizeSearchText(o.label);
    return words.every((w) => name.includes(w));
  });
}

export function SeatGuestPick(props: {
  label: string;
  options: readonly SeatGuestOption[];
  onPick: (key: string) => void;
  dataAttr: string;
  buttonText?: string;
  className?: string;
  trigger?: ReactNode;
}) {
  const { label, options, onPick, dataAttr, buttonText = 'Seat a guest', className, trigger } = props;
  const [query, setQuery] = useState('');
  const shown = useMemo(() => seatGuestMatches(options, query), [options, query]);
  const searching = options.length >= SEARCH_FROM;
  return (
    <PickMenu
      label={label}
      value={null}
      buttonText={buttonText}
      options={
        shown.length > 0
          ? shown
          : [{ key: '', label: 'No name matches', disabledNote: 'Try fewer letters' }]
      }
      head={
        searching ? (
          <li role="none" className="sticky top-0 z-[2] -mx-1.5 -mt-1.5 mb-1 bg-cream/95 p-1.5">
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/70" strokeWidth={2} />
              <input
                className="input-field min-h-11 w-full pl-9 text-sn-base"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find a name"
                aria-label="Find a name"
                autoComplete="off"
                data-seat-guest-search=""
              />
            </div>
          </li>
        ) : undefined
      }
      onPick={(k) => {
        if (!k) return;
        setQuery('');
        onPick(k);
      }}
      dataAttr={dataAttr}
      className={className}
      trigger={trigger}
    />
  );
}
