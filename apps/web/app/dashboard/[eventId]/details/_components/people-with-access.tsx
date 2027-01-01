'use client';


import { useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserMinus } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { CopyButton } from '@/app/_components/copy-button';
import { actionButtonClass } from '@/components/action-button-class';
import { PillButton, PillTrack } from '@/app/_components/pill-track';
import { PickMenu, type PickOption } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { SubmitButton } from '@/app/_components/submit-button';
import { AREA_LEVEL_WORD, AREA_UNSET_WORD, DELEGATE_AREA_DOES, type AreaChoice } from '@/lib/delegate-areas';
import { ACCESS_LEVEL_LABEL, accessWordFor, type GuestAccessLevel } from '@/lib/guest-access';
import {
  ACCESS_GROUPS,
  AREA_TOGGLE_ORDER,
  COORDINATOR_SWITCH_LABEL,
  COORDINATOR_SWITCH_WHY,
  FIXED_AREA_WHY,
  SUPPLIERS_BY_CATEGORY,
  SUPPLIERS_BY_CATEGORY_AND_PARTS,
  accessDayLabel as dayLabel,
  accessGroupOf,
  areasOpenLine,
  askedRowWords,
  seatJoinsLine,
  seatWaitsLine,
  coordinatorSwitchIsOn,
  coordinatorSwitchWrites,
  type AreaCell,
  type PersonRow,
} from '@/lib/people-with-access';
import { setDelegateArea, removeHost } from '@/app/dashboard/[eventId]/hosts/actions';
import { setGuestAccess } from '@/app/dashboard/[eventId]/guests/[guestId]/access-actions';
import { makeHelperLink } from '@/app/dashboard/[eventId]/guests/[guestId]/access-actions';
import { BOARD_ON_THEIR_PAGE_LINE, SEATS_WAIT_LINE, SUPPLIER_SEAT_NOTE } from '@/lib/supplier-seat';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { ClaimAccessCard } from '@/app/dashboard/[eventId]/access-requests/_components/claim-access-card';
import type { ClaimAccessAsk } from '@/lib/claim-access-asks';
import { StayForm } from '@/app/_components/stay-form';

/** 📵 What a press says when its request never answered. */
const unheard = () => ({ ok: false as const, error: 'We couldn’t reach Setnayan — nothing changed. Check your connection and try again.' });

/**
 * people-with-access.tsx — Event Details › PEOPLE WITH ACCESS (owner
 * 2026-10-03): one row per person who can open this event — co-hosts, the
 * coordinator, the helpers, each booked supplier. (2026-10-07: a helper's
 * areas are now a three-way toggle and the coordinator one switch — below.)
 *
 * 🔑 THE ONE HOME FOR SETTING ACCESS. The guest list's Access column, the guest
 * card, the planner's supplier workspace and Access requests now SHOW access
 * and link here; none of them sets it. Every write goes through the actions
 * that already enforced it — `setGuestAccess` (who is a co-host / helper) and
 * `setDelegateArea` (one area of one seat) — and every level is read back by
 * the readers that enforce it (`moderator_area_level`), so this section can
 * never promise a door the database leaves open.
 *
 * A pick shows at once and saves behind (≤100 ms per tap); a refusal puts the
 * old word back and says why, where the person tapped.
 *
 * 📁 ITS OWN FOLD, IN FOUR GROUPS (owner 2026-10-07, on his phone: *"the
 * Event Access is not here: Host: Helper: Vendors: and toggles on what they
 * can access?"* · *"Coordinator Access? Booked Vendor Access?"*). Event
 * Details › EVENT ACCESS — after Guests & money, before Put this away — with
 * plain headings Hosts · Coordinator · Helpers · Booked suppliers
 * (`ACCESS_GROUPS`). Plain rows and dividers like every other fold: no box of
 * its own (the fold is the tile).
 *   · HELPER — per area: name + ⓘ, then ONE three-way toggle Edit · Off · View.
 *   · COORDINATOR — ONE switch, "Same access as you", ON by default, until the
 *     hosts pick Limited · Full access; on Limited, the helper's per-area
 *     toggles (Mood Board Edit · View among them, owner 2026-10-30).
 *   · BOOKED SUPPLIER — name and category; what they see is set by their
 *     category (`SUPPLIERS_BY_CATEGORY`); nothing to switch.
 *
 * ⚙ AND HOME'S ⚙ EVENT SETTINGS MOUNTS THIS SAME SECTION, as its last one
 * (owner 2026-10-30, *"no. that shoud be inside home settings"* → *"move them
 * all in the event settings"*; `event-settings-rows.tsx`). One component, one
 * set of actions — never a second editor; `returnTo` only says where a Remove
 * lands (`lib/seat-return-path.ts`).
 */

/** The screen the section is drawn on — what a Remove posts as `return_to` (`lib/seat-return-path.ts`). */
type AccessReturnTo = 'details' | 'home';

const REASONS: PickOption[] = [
  { key: 'no_longer_availing', label: 'No longer availing their services' },
  { key: 'abuse_misuse', label: 'Abuse / misuse' },
  { key: 'new_coordinator', label: 'We have a new coordinator' },
  { key: 'other', label: 'Other' },
];

/**
 * 🎚 ONE AREA'S THREE-WAY TOGGLE (owner 2026-10-07: *"no edit. Guestlist (i)
 * toggle. so it is easy to control"* → *"3 way toggle Edit - OFF - View"*) —
 * Edit · Off · View, Off in the middle, one segmented switch. This OVERRIDES
 * the standing "any set of choices is a dropdown" rule for this control only.
 * A position the area cannot take (Budget / Photos never Edit) is drawn and
 * disabled; a fixed area (Event Hub) is drawn at its value,
 * disabled, with an ⓘ saying why.
 *
 * Drawn by the app's ONE pill selector (owner 2026-10-08, `app/_components/pill-track.tsx`): the picked position is
 * the terracotta, the others grey. It stays a radio group (`aria-checked`).
 */
function AreaToggle({
  label,
  choice,
  choices,
  disabled,
  onPick,
}: {
  label: string;
  /** Null: no host has answered this part yet — no position is picked, and the word says so. */
  choice: AreaChoice | null;
  choices: readonly AreaChoice[] | null;
  disabled: boolean;
  onPick: (next: AreaChoice) => void;
}) {
  return (
    <PillTrack role="radiogroup" aria-label={label} className="shrink-0" data-area-toggle="">
      {AREA_TOGGLE_ORDER.map((pos) => {
        const on = pos === choice;
        const can = !disabled && (choices?.includes(pos) ?? false);
        return (
          <PillButton
            key={pos}
            on={on}
            role="radio"
            aria-checked={on}
            disabled={!can && !on}
            aria-disabled={!can}
            onClick={() => (can && !on ? onPick(pos) : undefined)}
            className={`min-w-[3.25rem] ${on && !can ? 'opacity-60' : ''}`}
            data-area-pos={pos}
          >
            {AREA_LEVEL_WORD[pos]}
          </PillButton>
        );
      })}
    </PillTrack>
  );
}

const AREA_UNSET_WHY = 'Nobody has set this part yet, so it is closed to them.';
const AREA_UNSET_SUPPLIERS_WHY = 'Nobody has set this part yet: the supplier list is closed to them, and they can still read your supplier chats. Pick Off to close those too.';

function AreaPicks({
  eventId,
  row,
  readOnly,
}: {
  eventId: string;
  row: PersonRow & { areas: AreaCell[] };
  readOnly: boolean;
}) {
  const [shown, setShown] = useState<Record<string, AreaChoice | null>>(() =>
    Object.fromEntries(row.areas.map((c) => [c.area, c.unset ? null : c.choice])),
  );
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const pick = (cell: AreaCell, next: AreaChoice) => {
    const before = shown[cell.area] ?? null;
    if (next === before || !row.moderatorId) return;
    setShown((s) => ({ ...s, [cell.area]: next }));
    setError(null);
    const moderatorId = row.moderatorId;
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await setDelegateArea(eventId, moderatorId, cell.area, next).catch(unheard);
      if (!res.ok) {
        setShown((s) => ({ ...s, [cell.area]: before }));
        setError(res.error);
      }
    });
  };

  return (
    <div className="space-y-1">
      <ul className="divide-y divide-ink/5" data-person-areas="">
        {row.areas.map((cell) => {
          const choice = row.ended ? 'off' : (shown[cell.area] ?? (cell.unset ? null : cell.choice));
          const fixed = !cell.choices;
          return (
            <li key={cell.area} className="flex min-h-11 items-center justify-between gap-3 py-1" data-area={cell.area}>
              <div className="min-w-0">
                <InfoTip
                  label={cell.label}
                  ariaLabel={`What ${cell.label} lets them do`}
                  labelClassName="text-[13px] text-ink/75"
                  align="start"
                  className="inline-flex min-w-0 items-center gap-1"
                >
                  {fixed ? `${DELEGATE_AREA_DOES[cell.area]} ${FIXED_AREA_WHY}` : DELEGATE_AREA_DOES[cell.area]}
                  {choice === null ? ` ${cell.area === 'vendors' ? AREA_UNSET_SUPPLIERS_WHY : AREA_UNSET_WHY}` : ''}
                </InfoTip>
                {/* Said while Guests is Off, so the hosts read it before they press: a press saves at once. */}
                {cell.area === 'seat_plan' && !row.ended && (shown.guest_list ?? 'off') === 'off' ? (
                  <p className="text-sn-sm text-ink/70" data-seats-need-guests="">
                    {SEATS_WAIT_LINE}
                  </p>
                ) : null}
                {cell.area === 'mood_board' && row.supplierSeat === 'supplier' && !row.ended && choice === 'off' ? (
                  <p className="text-sn-sm text-ink/70" data-board-on-their-page="">
                    {BOARD_ON_THEIR_PAGE_LINE}
                  </p>
                ) : null}
              </div>
              <span className="flex shrink-0 items-center gap-2">
              {choice === null ? <span className="text-sn-sm text-ink/70" data-area-unset="">{AREA_UNSET_WORD}</span> : null}
              <AreaToggle
                label={`${row.name} · ${cell.label}`}
                choice={choice}
                choices={cell.choices}
                disabled={readOnly || fixed || row.ended}
                onPick={(next) => pick(cell, next)}
              />
              </span>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-xs text-terracotta-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * 🔀 THE COORDINATOR'S ONE SWITCH — "Same access as you" (owner 2026-10-07).
 * ON (the default every coordinator seat is created with) = Guest list · Seat
 * plan · The Day · Suppliers at Edit; OFF = every settable area Off — what
 * they received as a booked supplier stays. Each flip is the per-area writes
 * `coordinatorSwitchWrites` names, through the SAME `setDelegateArea`; a
 * refusal puts the switch back, says why, and re-reads what actually landed.
 */
function CoordinatorSwitch({ eventId, row, readOnly }: { eventId: string; row: PersonRow; readOnly: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(() => coordinatorSwitchIsOn(row.areas));
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (!row.areas || !row.moderatorId) return null;
  const cells = row.areas;
  const moderatorId = row.moderatorId;
  const flip = () => {
    const next = !on;
    setOn(next);
    setError(null);
    startTransition(async () => {
      for (const w of coordinatorSwitchWrites(cells, next)) {
        // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
        const res = await setDelegateArea(eventId, moderatorId, w.area, w.choice).catch(unheard);
        if (!res.ok) {
          setOn(!next);
          setError(res.error);
          // one-render: keep (after-failure) — the refused write revalidated nothing; re-read what the earlier ones landed.
          router.refresh();
          return;
        }
      }
      // ⚡ Each landed write revalidated the page — its answer carried the redraw; no second render.
    });
  };
  const locked = readOnly || row.ended || busy;
  return (
    <div className="space-y-1" data-coordinator-switch="">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <InfoTip
          label={COORDINATOR_SWITCH_LABEL}
          ariaLabel={`What ${COORDINATOR_SWITCH_LABEL} means`}
          labelClassName="text-[13px] text-ink/75"
          align="start"
          className="inline-flex min-w-0 items-center gap-1"
        >
          {COORDINATOR_SWITCH_WHY}
        </InfoTip>
        <span className="flex shrink-0 items-center gap-2 text-[12.5px] text-ink/70">
          {row.ended ? 'Off' : on ? 'On' : 'Off'}
          <button
            type="button"
            role="switch"
            aria-checked={on && !row.ended}
            aria-label={`${COORDINATOR_SWITCH_LABEL} — ${row.name}`}
            disabled={locked}
            onClick={flip}
            className={SWITCH_BUTTON}
          >
            <SwitchTrack on={on && !row.ended} />
          </button>
        </span>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-terracotta-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function AccessPick({ eventId, row }: { eventId: string; row: PersonRow }) {
  const [level, setLevel] = useState<GuestAccessLevel>(row.access?.level ?? 'none');
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  if (!row.access || !row.guestId) return null;
  const guestId = row.guestId;
  if (row.access.lock || row.isViewer) {
    return <span className="text-sm text-ink/70">{accessWordFor(row.access)}</span>;
  }
  const pick = (key: string) => {
    const next = key as GuestAccessLevel;
    if (next === level) return;
    const before = level;
    setLevel(next);
    setError(null);
    startTransition(async () => {
      // ⚡ A landed change revalidates the page, so the answer carries the redraw; a refusal puts the pick back and says why.
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await setGuestAccess(eventId, guestId, next).catch(unheard);
      if (!res.ok) {
        setLevel(before);
        setError(res.error);
      }
    });
  };
  return (
    <span className="flex flex-col items-end gap-0.5">
      <PickMenu
        label={`${row.name}'s access to this event`}
        value={level}
        options={(['co_host', 'limited_helper', 'none'] as const).map((k) => ({ key: k, label: ACCESS_LEVEL_LABEL[k] }))}
        onPick={pick}
        dataAttr="data-person-access-pick"
        compact
      />
      {error ? (
        <span role="alert" className="max-w-[16rem] text-right text-[12px] text-terracotta-700">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** 🔗 The link a waiting helper joins by. The hosts send it themselves; what it opens is read from the seat's own parts. */
function HelperLink({ eventId, row }: { eventId: string; row: PersonRow }) {
  const [error, setError] = useState<string | null>(null);
  const [making, startTransition] = useTransition();
  if (row.link === undefined || !row.guestId || !row.areas) return null;
  const guestId = row.guestId;
  const make = () => {
    setError(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await makeHelperLink(eventId, guestId).catch(unheard);
      if (!res.ok) setError(res.error);
    });
  };
  return (
    <div className="space-y-1" data-helper-link="">
      {row.link ? (
        <CopyButton value={row.link.href} label="Copy their link" className={actionButtonClass('neutral', { extra: 'min-h-11 gap-1' })} />
      ) : (
        <button type="button" disabled={making} onClick={make} className={actionButtonClass('neutral', { extra: 'min-h-11 gap-1' })}>
          {making ? 'Making…' : 'Make their link'}
        </button>
      )}
      <p className="text-sn-sm text-ink/70">
        {row.link ? `One person can use it, until ${row.link.until}. ` : ''}
        {areasOpenLine(row.areas, 'They')}
      </p>
      {error ? (
        <p role="alert" className="text-sn-sm text-terracotta-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function RemoveCoordinator({ eventId, row, returnTo }: { eventId: string; row: PersonRow; returnTo: AccessReturnTo }) {
  const [reason, setReason] = useState('');
  const [asking, setAsking] = useState(false);
  if (!row.moderatorId) return null;
  /* One "Remove…" on the row; the reason and the Remove that acts on it open
     on their own line under it, so the row never carries two cramped controls. */
  return (
    <>
      <button
        type="button"
        aria-expanded={asking}
        onClick={() => setAsking((v) => !v)}
        className="sn-press inline-flex min-h-11 shrink-0 items-center gap-1 text-[12.5px] text-ink/70 hover:text-terracotta-700"
        data-person-remove-open=""
      >
        <UserMinus aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
        Remove…
      </button>
      {asking ? (
        <StayForm door="hosts.removeHost" action={removeHost} className="flex basis-full flex-wrap items-center gap-2" data-person-remove="">
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="moderator_id" value={row.moderatorId} />
          <input type="hidden" name="return_to" value={returnTo} />
          <input type="hidden" name="reason" value={reason} />
          <PickMenu
            label={`Why ${row.name} is leaving`}
            value={reason}
            options={REASONS}
            onPick={setReason}
            buttonText={reason ? undefined : 'Reason…'}
            dataAttr="data-person-remove-reason"
            compact
          />
          <SubmitButton
            pendingLabel="Removing…"
            disabled={!reason}
            overlay={false}
            className="text-[12.5px] text-terracotta-700 underline hover:text-terracotta-800 disabled:text-ink/35 disabled:no-underline"
          >
            Remove {row.name}
          </SubmitButton>
        </StayForm>
      ) : null}
    </>
  );
}

/** One line that says where a person for this group comes from, and the way there. */
function AccessDoor({ href, label, data, children }: { href: string; label: string; data: string; children: ReactNode }) {
  return (
    <p className="pb-2 text-sn-sm text-ink/70" data-access-door={data}>
      {children}{' '}
      <Link href={href} className="sn-hit inline-flex items-center font-medium text-terracotta underline-offset-2 hover:underline">
        {label}
      </Link>
    </p>
  );
}

function AddPerson({ eventId, addable }: { eventId: string; addable: { guestId: string; name: string }[] }) {
  const [error, setError] = useState<string | null>(null);
  const [adding, startTransition] = useTransition();
  /* 🚪 NOBODY TO PICK (walk, 1 Jan 2027: a new event said "No helpers yet." and offered nothing): say where they come from. */
  if (addable.length === 0) {
    return (
      <AccessDoor href={`/dashboard/${eventId}/guests`} label="Open Guests" data="helpers">
        To add someone, put them on your guest list first.
      </AccessDoor>
    );
  }
  const pick = (guestId: string) => {
    setError(null);
    startTransition(async () => {
      // A new person starts as a limited helper — View on every area — and the
      // host raises what they need, area by area, on the row that appears.
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await setGuestAccess(eventId, guestId, 'limited_helper').catch(unheard);
      if (!res.ok) setError(res.error);
    });
  };
  return (
    <div className="flex flex-col items-start gap-1 pt-1" data-person-add="">
      <PickMenu
        label="Add a person from your guest list"
        value=""
        options={addable.map((g) => ({ key: g.guestId, label: g.name }))}
        onPick={pick}
        buttonText={adding ? 'Adding…' : 'Add a person'}
        dataAttr="data-person-add-pick"
      />
      {error ? (
        <p role="alert" className="text-xs text-terracotta-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function PersonItem({
  eventId,
  row,
  readOnly,
  returnTo,
}: {
  eventId: string;
  row: PersonRow;
  readOnly: boolean;
  returnTo: AccessReturnTo;
}) {
  return (
    <li className="space-y-2 py-3" data-person={row.kind} data-person-id={row.moderatorId ?? undefined}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">
            {row.name}
            {row.isViewer ? <span className="font-normal text-ink/70"> · you</span> : null}
          </p>
          <p className="text-[12px] text-ink/70">
            {row.roleWord}
            {row.kind === 'co_host' ? ' · every part, Edit' : ''}
            {row.live ? '' : row.waitsBehind ? ' · waiting' : ' · waiting to join'}
            {row.ended ? ' · access ended' : row.lastDay ? ` · until ${dayLabel(row.lastDay)}` : ''}
          </p>
          {row.waitsBehind ? (
            <p className="text-sn-sm text-ink/70" data-person-waits={row.waitsBehind}>
              {seatWaitsLine(row)}
            </p>
          ) : null}
          {!readOnly && seatJoinsLine(row) ? (
            <p className="text-sn-sm text-ink/70" data-person-joins={row.joinsHow}>
              {seatJoinsLine(row)}
            </p>
          ) : null}
          {!readOnly && row.joinedAs ? (
            <p className="break-words text-sn-sm text-ink/70" data-person-joined-as="">
              Joined as {row.joinedAs}
            </p>
          ) : null}
          {/* 🪪 What this helper asked the hosts for (owner 2026-10-31, "Ask the hosts") — the notice lands here. */}
          {row.asked ? (
            <p className="text-[12px] font-medium text-terracotta-700" data-person-asked="">
              {askedRowWords(row.asked)}
            </p>
          ) : null}
        </div>
        {readOnly ? null : (row.kind === 'coordinator' || row.supplierSeat) && !row.isViewer ? (
          <RemoveCoordinator eventId={eventId} row={row} returnTo={returnTo} />
        ) : row.kind === 'supplier' && row.canInviteAsCoordinator && row.vendorId ? (
          <Link
            href={`/dashboard/${eventId}/vendors/${row.vendorId}/workspace?tab=details#promote-coordinator`}
            className="shrink-0 text-[12.5px] font-medium text-terracotta underline-offset-2 hover:underline"
          >
            Invite as coordinator
          </Link>
        ) : (
          <AccessPick eventId={eventId} row={row} />
        )}
      </div>
      {readOnly ? null : <HelperLink eventId={eventId} row={row} />}
      {row.kind === 'coordinator' && !row.isViewer ? (
        /* 🔀 THE HOSTS' ONE SWITCH (owner 2026-11-21, controller call (1): "the hosts' Limited/Full choice for a
           coordinator retires — booked = the ruled access; the hosts keep ONE off switch"). */
        <CoordinatorSwitch eventId={eventId} row={row} readOnly={readOnly} />
      ) : row.areas ? (
        <AreaPicks eventId={eventId} row={{ ...row, areas: row.areas }} readOnly={readOnly || row.isViewer} />
      ) : null}
      {row.supplierSeat && !row.isViewer ? (
        <p className="text-sn-sm text-ink/70" data-supplier-seat-note="">
          {SUPPLIER_SEAT_NOTE[row.supplierSeat]}
        </p>
      ) : null}
      {/* ⚙ The supplier's "Their photos in your Memories" switch left for Suppliers ⚙ (owner 2026-10-27, "SUPPLIERS GETS
          ITS ⚙" — one home each); access stays here. */}
    </li>
  );
}

export function PeopleWithAccess({
  eventId,
  rows,
  addable,
  readOnly,
  failed,
  flash,
  claims = null,
  returnTo = 'details',
}: {
  eventId: string;
  rows: PersonRow[];
  addable: { guestId: string; name: string }[];
  /** A delegate looking at their own access: words, never dropdowns. */
  readOnly: boolean;
  /** The reads failed — say so, never "nobody else has access". */
  failed: boolean;
  flash: string | null;
  /** 🤝 Suppliers who joined from the couple's link and wait for Approve (owner 2026-10-20). Null: not the couple. */
  claims?: { measured: boolean; asks: ClaimAccessAsk[] } | null;
  /** Where a Remove lands (`seatReturnPath`): Event Details, or Home with its ⚙ Event Settings sheet open on access. */
  returnTo?: AccessReturnTo;
}) {
  return (
    <div id="people-with-access" className="scroll-mt-20" data-section="access">
      <p className="pb-1 text-[12.5px] text-ink/70">Who can open this event, and what each person can change.</p>
      {claims && !claims.measured ? (
        <p className="py-2.5 text-sm text-terracotta-700" data-claim-asks-refused="">
          We could not check for suppliers who joined from your link. Reload to try again.
        </p>
      ) : claims && claims.asks.length > 0 ? (
        <div className="pb-3" data-access-group="waiting">
          <h3 className="text-[12px] uppercase tracking-[0.16em] text-terracotta-700">Waiting for you</h3>
          <ul className="divide-y divide-ink/5">
            {claims.asks.map((a) => (
              <ClaimAccessCard key={a.requestId} eventId={eventId} ask={a} />
            ))}
          </ul>
        </div>
      ) : null}
      {flash ? (
        <p role="status" className="mb-2 text-xs text-ink/70">
          {flash}
        </p>
      ) : null}
      {failed ? (
        <p className="py-2.5 text-sm text-terracotta-700" data-person-refused="">
          We could not load who has access just now. Reload to try again.
        </p>
      ) : (
        <div className="pt-1">
          {ACCESS_GROUPS.map((g) => {
            const inGroup = rows.filter((r) => accessGroupOf(r.kind) === g.key);
            // A delegate sees only their own row — draw only the group it is in.
            if (readOnly && inGroup.length === 0) return null;
            return (
              <div key={g.key} className="border-t border-ink/10 pt-3 first:border-t-0 first:pt-0" data-access-group={g.key}>
                <h3 className="text-[12px] uppercase tracking-[0.16em] text-ink/70">{g.title}</h3>
                {g.key === 'suppliers' && inGroup.length > 0 ? (
                  <p className="pt-1 text-[12px] text-ink/70">{inGroup.some((r) => r.supplierSeat) ? SUPPLIERS_BY_CATEGORY_AND_PARTS : SUPPLIERS_BY_CATEGORY}</p>
                ) : null}
                {inGroup.length === 0 ? (
                  <p className="py-2.5 text-sm text-ink/70">{g.empty}</p>
                ) : (
                  <ul className="divide-y divide-ink/5">
                    {inGroup.map((row) => (
                      <PersonItem
                        key={row.key}
                        eventId={eventId}
                        row={row}
                        readOnly={readOnly}
                        returnTo={returnTo}
                      />
                    ))}
                  </ul>
                )}
                {g.key === 'coordinator' && !readOnly && inGroup.length === 0 && !rows.some((r) => r.canInviteAsCoordinator) ? (
                  <AccessDoor href={`/dashboard/${eventId}/vendors`} label="Open Suppliers" data="coordinator">
                    Add your coordinator as a supplier. Once they are booked, you can invite them.
                  </AccessDoor>
                ) : null}
                {g.key === 'helpers' && !readOnly ? <AddPerson eventId={eventId} addable={addable} /> : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

