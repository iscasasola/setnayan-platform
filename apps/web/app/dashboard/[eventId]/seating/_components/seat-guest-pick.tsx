'use client';

import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Plus, RotateCcw, Search, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { normalizeSearchText } from '@/lib/guest-search';
import { gridGuestNamed, gridOnListWords } from '@/lib/seat-plan-engine/seat-grid';
import { GuestAddDoorContext } from '../../guests/_components/guest-add-door';
import { guestAdds, useGuestAdds } from '../../guests/_components/guest-add-queue';

/**
 * 🔎 "SEAT A GUEST" CAN BE SEARCHED (owner 14 Dec 2026, on the open table's chair list with 200+ names: *"shouldn't we
 * be able to search a name?"*). The open table's chair picker is the shipped PickMenu with its `head` row: a search box
 * this picker owns, filtering the same names by the guest list's own folding (`normalizeSearchText`, lib/guest-search),
 * every word typed matched anywhere in the name ("tita nena", "nena tita"). The box shows from `SEARCH_FROM` names.
 *
 * ➕ AND IT CAN ADD, ASKING FIRST (owner 17 Dec 2026, seating a live wedding: *"if the name is gone, it can also add a
 * guest but must have a question, add this, and the details we need for its quick add similar to guests"* — then *"the
 * same search bar"*). When the typed name matches nobody, the SAME search box offers "Add “…” as a guest?". A tap only
 * ASKS: the question, then the Guests search bar's own word bar (`GuestAddDoor.WordBar` — preview, Side · Plus · Group ·
 * Role chips, Add), the line still editable in this box. Its Add is the yes: the Guests list's own queued write
 * (`GuestAddDoor.add`), its state said here ("Adding…", or why not with Retry — never drawn as seated), and once saved the
 * editor seats them in this chair (`onAdded` → `seatGuestHere`), a waiting change sent on Done like any other seat.
 * A name already on the list (seated, or not coming) is never offered as a second copy (`gridGuestNamed`, the room grid's
 * own guard). No door (outside Guests, or a viewer who may not write) → it only finds names, as before.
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

/** Everyone on the list, for the "already on your list" guard — `table` = where they sit now, null = no seat. */
export type SeatPickListed = { name: string; rsvp_status: string; table: string | null };

/**
 * What a typed line offers once the picker's names are filtered: `find` (names match, or too little typed), `on-list`
 * (the name is somebody already on the list — said, never added twice), or `add` (nobody has it: ask to add them).
 */
export type SeatPickTyped = { kind: 'find' } | { kind: 'on-list'; words: string } | { kind: 'add'; name: string };

export function seatPickTyped(query: string, matches: number, everyone: readonly SeatPickListed[]): SeatPickTyped {
  if (matches > 0) return { kind: 'find' };
  const name = query.replace(/\s+/g, ' ').trim();
  if (name.length < 2) return { kind: 'find' };
  const g = gridGuestNamed(everyone, name);
  if (g) {
    return {
      kind: 'on-list',
      words: g.table ? `${g.name} is already on your list, at ${g.table}. Move them from there to seat them here.` : gridOnListWords(g, null),
    };
  }
  return { kind: 'add', name };
}

/** The question the picker asks before anything is written. `addTo` = the chair in the plan's words ("chair 4"). */
export function seatPickAddQuestion(name: string, addTo: string): string {
  return `Add “${name}” as a new guest and seat them in ${addTo}?`;
}

const ROW = 'px-2 py-2 text-sn-md';

export function SeatGuestPick(props: {
  label: string;
  options: readonly SeatGuestOption[];
  onPick: (key: string) => void;
  dataAttr: string;
  buttonText?: string;
  className?: string;
  trigger?: ReactNode;
  /** The chair in the plan's words, for the add question ("chair 4"). */
  addTo?: string;
  /** Everyone on the list (`SeatPickListed`) — a typed name somebody already has is said, never added twice. */
  everyone?: readonly SeatPickListed[];
  /** A new guest was saved: seat them in this chair (the editor's `seatGuestHere`). Absent → the picker never adds. */
  onAdded?: (guestId: string) => void;
}) {
  const { label, options, onPick, dataAttr, buttonText = 'Seat a guest', className, trigger, addTo = 'this chair', everyone = [], onAdded } = props;
  const door = useContext(GuestAddDoorContext);
  const canAdd = Boolean(door && onAdded);
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);
  const [needs, setNeeds] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [handed, setHanded] = useState<string | null>(null);
  const adds = useGuestAdds();
  const pending = pendingKey ? (adds.find((a) => a.key === pendingKey) ?? null) : null;
  const shown = useMemo(() => seatGuestMatches(options, query), [options, query]);
  const typed = canAdd ? seatPickTyped(query, shown.length, everyone) : ({ kind: 'find' } as const);
  const searching = options.length >= SEARCH_FROM || canAdd;
  const confirming = asking && typed.kind === 'add';

  // Saved → the chair is theirs (once): the editor seats them when the list has read them back. A failed or waiting add
  // is never handed on, so nobody is drawn as seated who is not on the list.
  useEffect(() => {
    if (!pending || pending.status !== 'saved' || !pending.guestId || handed === pending.key) return;
    setHanded(pending.key);
    onAdded?.(pending.guestId);
  }, [pending, handed, onAdded]);

  const ask = () => {
    setNeeds(null);
    setAsking(true);
  };
  const confirm = (line: string) => {
    if (!door) return;
    const res = door.add(line);
    if (!res.ok) {
      setNeeds(res.error || null);
      return;
    }
    setPendingKey(res.key);
    setAsking(false);
    setNeeds(null);
    setQuery('');
  };
  const typeLine = (next: string) => {
    setQuery(next);
    setNeeds(null);
  };

  const status = pending ? (
    <li role="none" className={ROW} data-seat-pick-add-status={pending.status}>
      {pending.status === 'failed' ? (
        <span role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-warn-700">{pending.error ?? `Couldn’t add ${pending.name}.`}</span>
          <span className="contents" data-seat-pick-add-retry="">
            <ActionButton tone="neutral" icon={RotateCcw} label="Try again" onClick={() => guestAdds.retry(pending.key)} />
          </span>
          <ActionButton
            tone="neutral"
            quiet
            icon={X}
            label="Let go"
            onClick={() => {
              guestAdds.remove(pending.key);
              setPendingKey(null);
            }}
          />
        </span>
      ) : (
        <span aria-live="polite" className="text-ink/70">
          {pending.status === 'saving' ? `Adding ${pending.name}…` : `Added ${pending.name}. Seating them in ${addTo}…`}
        </span>
      )}
    </li>
  ) : null;

  const nothing =
    canAdd && shown.length === 0 ? (
      <li role="none" className={`${ROW} text-ink/70`} data-seat-pick-nothing="">
        {typed.kind === 'on-list' ? typed.words : query.trim() ? 'No name matches.' : options.length === 0 ? 'Everyone coming has a seat. Type a new name to add them.' : 'No name matches.'}
      </li>
    ) : null;

  const offer =
    typed.kind !== 'add' ? null : confirming && door ? (
      <li role="none" className="space-y-1 px-1 pb-1" data-seat-pick-add-confirm="">
        <p className="px-1 pt-1 text-sn-md font-semibold text-ink" data-seat-pick-add-question="">
          {seatPickAddQuestion(typed.name, addTo)}
        </p>
        {door.WordBar({ line: query, setLine: typeLine, needs, onAdd: confirm })}
        <span className="contents" data-seat-pick-add-cancel="">
          <ActionButton tone="neutral" quiet icon={X} label="Cancel" onClick={() => setAsking(false)} />
        </span>
      </li>
    ) : (
      <li role="none" className="px-1 py-1" data-seat-pick-add-ask="">
        <ActionButton tone="brand" icon={Plus} label={`Add “${typed.name}” as a guest?`} onClick={ask} className="!h-auto min-h-11 w-full !whitespace-normal py-2" />
      </li>
    );

  return (
    <PickMenu
      label={label}
      value={null}
      buttonText={buttonText}
      options={
        shown.length > 0
          ? shown
          : canAdd
            ? []
            : [{ key: '', label: 'No name matches', disabledNote: 'Try fewer letters' }]
      }
      head={
        searching ? (
          <>
            <li role="none" className="sticky top-0 z-[2] -mx-1.5 -mt-1.5 mb-1 bg-cream/95 p-1.5">
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/70" strokeWidth={2} />
                <input
                  className="input-field min-h-11 w-full pl-9 text-sn-base"
                  type="search"
                  value={query}
                  onChange={(e) => typeLine(e.target.value)}
                  onKeyDown={(e) => {
                    // Enter asks first; once asked, Enter is the word bar's Add — never a silent add.
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing || typed.kind !== 'add') return;
                    e.preventDefault();
                    if (confirming) confirm(query);
                    else ask();
                  }}
                  placeholder={canAdd ? 'Find a name, or type a new one' : 'Find a name'}
                  aria-label="Find a name"
                  autoComplete="off"
                  data-seat-guest-search=""
                />
              </div>
            </li>
            {status}
            {nothing}
            {offer}
          </>
        ) : undefined
      }
      onPick={(k) => {
        if (!k) return;
        setQuery('');
        setAsking(false);
        onPick(k);
      }}
      dataAttr={dataAttr}
      className={className}
      trigger={trigger}
    />
  );
}
