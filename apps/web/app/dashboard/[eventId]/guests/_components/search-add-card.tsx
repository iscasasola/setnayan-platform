'use client';

import { useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { holdFocus } from '@/components/clear-field';
import { pressOnTouchEnd } from '@/components/search-add';
import { chipClass } from '@/app/_components/chip-classes';
import { GROUP_CATEGORY_LABELS, type GuestGroupCategory, type GuestRole } from '@/lib/guests';
import { SIDELESS_SIDE } from '@/lib/guest-side-question';
import { normalizeGuestName } from '@/lib/guest-name';
import { addWordChips, tapWordChip, type WordChip } from '@/lib/guest-word-chips';
import type { RoleNames } from '@/lib/role-names';
import { NewGroupStrip, type OwnGroup } from './guest-group-picker';
import { typedDraft, typedGuestPreview, type AddPicks } from './guest-add-queue';
import { picksForAdd } from './guest-add-queue';
export { picksForAdd, type AddPicks } from './guest-add-queue';

/**
 * search-add-card.tsx — 🔤 THE WORD BAR: WHAT A NEW NAME IS ADDED WITH, ONE TAP EACH (owner 10 Dec 2026, verbatim: *"when
 * we open that box nobody matches ... too many words. but, we want to indicate the text they can use to auto type changes
 * there. so they can have adjustments just by tapping or maybe show that toolbar on top of the bar?"*; drawing
 * `build-sessions/guests-add-box-2026-12-10/`, approved "Yes, build both" with picks P1 = A, P2 = yes, P3 = yes).
 *
 * It rides ON the thumb row while the box adds (`ThumbField.above`, drawn only while the box is ＋):
 *   · ONE preview line — what Enter or Add will add, the side always named ("→ Enrique Montemayor · Groom’s side"; the
 *     shipped `typedGuestPreview`, owner 1 Nov) — with "＋ Add", the screen's one main button (P3). One name only:
 *     "add a last name" in the warning colour, and Add waits;
 *   · ONE row of chips (`lib/guest-word-chips.ts`): Side · Plus · Groups · ＋ Group · Roles, each the exact word the box
 *     understands. A tap switches it on for this guest (P1 = A); typing the word lights the same chip; picked chips stay
 *     lit for the next names (P2). They scroll sideways on a phone and wrap to two lines on a computer.
 *   · "＋ Group" swaps the chips for the shipped New group strip (`NewGroupStrip`); the new group comes back lit.
 * The four dropdowns, "All four stay as picked for the next names." and the no-match box's words are gone.
 * The picks live in the Guests screen (`useAddPicks`), so the box's Enter reads them.
 */
type GroupOpt = { group_id: string; label: string; team_side: 'bride' | 'groom' | 'both' };

export function useAddPicks(hasSides: boolean) {
  return useState<AddPicks>({ side: hasSides ? 'bride' : SIDELESS_SIDE, role: 'guest', category: null, groupIds: [], plus: 0 });
}

const STANDARD = (Object.keys(GROUP_CATEGORY_LABELS) as GuestGroupCategory[]).map((c) => ({ key: c, label: GROUP_CATEGORY_LABELS[c] }));
const NEEDS_LAST = ' · add a last name';

export function AddWordChips({
  eventId,
  hasSides,
  offeredRoles,
  roleNames,
  groups,
  picks,
  setPicks,
  line,
  setLine,
  needs,
  onAdd,
  onMadeGroup,
  onDoneMaking,
}: {
  eventId: string;
  hasSides: boolean;
  /** The roles THIS event offers. */
  offeredRoles: readonly GuestRole[];
  roleNames: RoleNames | null | undefined;
  groups: readonly GroupOpt[];
  picks: AddPicks;
  setPicks: (next: AddPicks) => void;
  /** What is in the box now. */
  line: string;
  /** Put a new line in the box (a tap took a typed word out of it). */
  setLine: (next: string) => void;
  /** What stopped the last Enter ("Ana Cruz is already added.") — said in the preview's place. */
  needs: string | null;
  /** The box's own add — the same as Enter and ＋. */
  onAdd: (line: string) => void;
  /** A group made here — the screen keeps it in the list before the re-read lands. */
  onMadeGroup: (g: GroupOpt) => void;
  /** The New group strip closed — the cursor goes back to the box. */
  onDoneMaking: () => void;
}) {
  const [making, setMaking] = useState(false);
  const sent = picksForAdd(picks, groups, roleNames, offeredRoles);
  const draft = typedDraft(line, picks.side, sent);
  const preview = typedGuestPreview(line, picks.side, { ...sent, sayTheSide: hasSides });
  const needsLast = Boolean(preview?.endsWith(NEEDS_LAST));
  const own: OwnGroup[] = groups.map((g) => ({ groupId: g.group_id, label: g.label, teamSide: g.team_side }));
  const ctx = { hasSides, offeredRoles, roleNames, groups: own, canMakeGroups: true };
  const chips = addWordChips(picks, draft, ctx);
  const canAdd = Boolean(preview) && !needsLast && Boolean(normalizeGuestName(draft.lastName));
  const add = () => {
    if (canAdd) onAdd(line);
  };
  const tap = (chip: WordChip) => {
    if (chip.kind === 'door') {
      setMaking(true);
      return;
    }
    const next = tapWordChip(picks, line, chip, ctx);
    setPicks(next.picks);
    if (next.line !== line.trim()) setLine(next.line);
  };
  const lightGroup = (id: string) => {
    if (!picks.groupIds.includes(id)) setPicks({ ...picks, groupIds: [...picks.groupIds, id] });
  };
  const stopMaking = () => {
    setMaking(false);
    onDoneMaking();
  };
  return (
    <div className="pt-1" data-add-word-bar="">
      <div className="flex min-h-12 items-center gap-2 pl-4 pr-2" onPointerDown={holdFocus} onMouseDown={holdFocus}>
        <p aria-live="polite" role={needs ? 'alert' : undefined} className={`min-w-0 flex-1 break-words text-sm ${needs ? 'text-warn-700' : 'text-ink/70'}`} data-add-preview="" data-search-needs={needs ? '' : undefined}>
          {needs ?? (needsLast && preview ? (
            <>
              {preview.slice(0, -NEEDS_LAST.length)} · <span className="font-semibold text-warn-700">add a last name</span>
            </>
          ) : (
            preview
          ))}
        </p>
        <span className="inline-flex shrink-0" onTouchEnd={pressOnTouchEnd(add)} data-word-bar-add="">
          <ActionButton tone="brand" main icon={Plus} label="Add" name={line.trim() ? `Add “${line.trim()}” as a guest` : 'Add'} onClick={add} disabled={!canAdd} />
        </span>
      </div>
      {making ? (
        <div className="px-4 pb-2">
          <NewGroupStrip
            bare
            eventId={eventId}
            side={hasSides ? draft.side : null}
            standard={STANDARD}
            own={own}
            onMade={(made) => {
              onMadeGroup({ group_id: made.groupId, label: made.label, team_side: made.teamSide });
              lightGroup(made.groupId);
              stopMaking();
            }}
            onUse={(c) => {
              if (c.kind === 'standard') setPicks({ ...picks, category: c.key as GuestGroupCategory });
              else lightGroup(c.groupId);
              stopMaking();
            }}
            onCancel={stopMaking}
          />
        </div>
      ) : (
        <div
          role="group"
          aria-label="Add with"
          className="flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-2 [scrollbar-width:none] lg:max-h-24 lg:flex-wrap lg:overflow-x-hidden lg:overflow-y-auto"
          data-word-chips=""
        >
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={c.kind === 'door' ? undefined : c.on}
              data-word-chip={c.key}
              data-word-kind={c.kind}
              className={`${chipClass(c.on)} ${c.kind === 'door' ? 'gap-1 text-sn-accent' : ''}`}
              onPointerDown={holdFocus}
              onMouseDown={holdFocus}
              onTouchEnd={pressOnTouchEnd(() => tap(c))}
              onClick={() => tap(c)}
            >
              {c.kind === 'door' ? <Plus aria-hidden className="h-4 w-4" strokeWidth={2.2} /> : null}
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const LABEL = 'block text-xs font-semibold uppercase tracking-[0.06em] text-ink/70';

export type PersonHit = { key: string; name: string; lastName: string; from: string; source: string };

/** "FROM YOUR PEOPLE · NOT ON THIS LIST YET" — the shipped Add-from-your-people rows' look and words, one tap adds. */
export function PeopleHits({ hits, onAdd }: { hits: readonly PersonHit[]; onAdd: (p: PersonHit) => void }) {
  if (hits.length === 0) return null;
  return (
    <div className="space-y-1" data-people-hits="">
      <p className={LABEL}>From your People · not on this list yet</p>
      {hits.map((p) => (
        <div key={p.key} className="flex min-h-11 items-center gap-3" data-people-hit={p.key}>
          <Users aria-hidden className="h-4 w-4 shrink-0 text-ink/70" strokeWidth={1.75} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">{p.name}</span>
            <span className="block truncate text-xs text-ink/70">{p.source === 'people' ? 'From your People' : `From ${p.from}`}</span>
          </span>
          <ActionButton tone="brand" icon={Plus} label="Add" name={`Add ${p.name}`} onClick={() => onAdd(p)} />
        </div>
      ))}
    </div>
  );
}
