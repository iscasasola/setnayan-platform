/**
 * guest-word-chips.ts — 🔤 THE WORDS THE GUESTS BOX UNDERSTANDS, AS ONE-TAP CHIPS (owner 10 Dec 2026, verbatim: *"we want
 * to indicate the text they can use to auto type changes there. so they can have adjustments just by tapping or maybe show
 * that toolbar on top of the bar?"*; drawing `build-sessions/guests-add-box-2026-12-10/`, approved "Yes, build both").
 *
 * While the Guests box adds, a row of chips rides on it — Side · Plus · Groups (standard, the couple's own, ＋ Group) ·
 * Roles (controller pick C4; chips never move on a tap). Each chip is labelled with the exact word that can be typed
 * ("Groom", "+1", "#Family", "#Barkada", "+Ninong"), so the chips teach the grammar of `lib/guest-parse.ts`.
 *
 *   · a chip is LIT when the guest being added has it — typed in the box or picked (`on` reads the FINAL draft, the
 *     same `typedDraft` the add sends, so typing "+1" lights the +1 chip);
 *   · a tap SWITCHES IT ON for this guest (owner pick P1 = A): the name in the box stays clean; a one-of kind (side,
 *     plus, standard group, role) swaps; a lit chip goes dark; a chip lit by a TYPED word takes that word out of the
 *     line (`tapWordChip` returns the next line), so the tap always does what it shows;
 *   · picked chips stay lit for the next names (owner pick P2 — the 20 Oct "picked once, they stay").
 *
 * Pure: the Guests word bar (`search-add-card.tsx` › `AddWordChips`) draws what this returns.
 * 🔒 lib/guest-word-chips.test.ts
 */
import { EIGHTEENS, GROUP_CATEGORY_LABELS, guestRoleLabel, type GuestGroupCategory, type GuestGroupTeamSide, type GuestRole, type GuestSide } from './guests';
import type { ParsedGuestDraft } from './guest-parse';
import { roleWordFor, sponsorRoleOf } from './guest-parse';
import { listedOwnGroups } from './groups-for-side';
import type { RoleNames } from './role-names';

/** The sticky picks (the Guests screen's `AddPicks`, `guest-add-queue.ts` — the same shape). */
export type WordPicks = {
  side: GuestSide;
  role: GuestRole;
  category: GuestGroupCategory | null;
  groupIds: string[];
  plus: number;
};

export type WordChipKind = 'side' | 'plus' | 'category' | 'group' | 'role' | 'door';

export type WordChip = {
  /** `side:groom` · `plus:1` · `category:family` · `group:<id>` · `role:<role>` · `door:group`. */
  key: string;
  /** The exact word that can be typed — "Groom", "+1", "#Family", "+Ninong". The door's is "Group" (drawn with ＋). */
  label: string;
  kind: WordChipKind;
  /** The guest being added has it (typed or picked). A door is never lit. */
  on: boolean;
};

export type WordChipContext = {
  hasSides: boolean;
  /** The roles THIS event offers. */
  offeredRoles: readonly GuestRole[];
  roleNames?: RoleNames | null;
  /** The couple's own groups. */
  groups: readonly { groupId: string; label: string; teamSide: GuestGroupTeamSide }[];
  /** "＋ Group" is offered (writes on). */
  canMakeGroups?: boolean;
};

const SIDES: readonly GuestSide[] = ['bride', 'groom', 'both'];
const SIDE_WORD: Record<GuestSide, string> = { bride: 'Bride', groom: 'Groom', both: 'Both' };
export const PLUS_CHIPS: readonly number[] = [1, 2, 3, 4];
/** The standard groups offered as chips — "Other" is what no pick stores, so it is not a word to light. */
export const CATEGORY_CHIPS: readonly GuestGroupCategory[] = (Object.keys(GROUP_CATEGORY_LABELS) as GuestGroupCategory[]).filter((c) => c !== 'other');
/** The people the event is FOR are never added from the box as a role. */
const NOT_A_ROLE_CHIP: ReadonlySet<GuestRole> = new Set<GuestRole>(['guest', 'bride', 'groom', 'celebrant']);

/** "Family" → 'family': the standard group a typed group word names, without case. */
export function standardGroupNamed(word: string): GuestGroupCategory | null {
  const w = word.trim().toLowerCase();
  if (!w) return null;
  for (const [key, label] of Object.entries(GROUP_CATEGORY_LABELS) as [GuestGroupCategory, string][]) if (label.toLowerCase() === w) return key;
  return null;
}

/** "Bride's Parents" → "BridesParents": one typeable word. */
function oneWord(s: string): string {
  return s
    .replace(/[’']/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join('');
}

/**
 * The `+Word` that names `role` on this event — the couple's own word first, then the label's "(…)" part ("Ninong"), then
 * the label itself — the first the parser reads back as this role (`roleWordFor`). Null when none does.
 */
export function roleChipWord(role: GuestRole, offeredRoles: readonly GuestRole[], names?: RoleNames | null): string | null {
  // The couple's word first (the one reader, `guestRoleLabel`), then the usual label's "(…)" part, then the label.
  const yours = guestRoleLabel(role, names);
  const usual = guestRoleLabel(role);
  // "+Rose": a typed word starts with a letter, so "+18Roses" would never be read back.
  const candidates = [yours === usual ? (EIGHTEENS[role]?.one ?? yours) : yours, ...[...usual.matchAll(/\(([^)]*)\)/g)].map((m) => m[1] ?? ''), usual.replace(/\(.*?\)/g, ''), role];
  for (const c of candidates) {
    if (!c) continue;
    const word = oneWord(c);
    if (word && roleWordFor(word, offeredRoles, names) === role) return word;
  }
  return null;
}

/** The chips, in order, lit from the final draft (typed or picked). */
export function addWordChips(picks: WordPicks, draft: ParsedGuestDraft, ctx: WordChipContext): WordChip[] {
  const chips: WordChip[] = [];
  if (ctx.hasSides) for (const s of SIDES) chips.push({ key: `side:${s}`, label: SIDE_WORD[s], kind: 'side', on: draft.side === s });
  for (const n of PLUS_CHIPS) chips.push({ key: `plus:${n}`, label: `+${n}`, kind: 'plus', on: draft.plusOnes === n });
  for (const c of CATEGORY_CHIPS) chips.push({ key: `category:${c}`, label: `#${GROUP_CATEGORY_LABELS[c]}`, kind: 'category', on: draft.groupCategory === c });
  const typedGroups = new Set(draft.groups.map((g) => g.toLowerCase()));
  // The guest's side's groups and both sides' (the shipped side rule), plus any already lit.
  const lit = ctx.groups.filter((g) => typedGroups.has(g.label.toLowerCase()) || picks.groupIds.includes(g.groupId)).map((g) => g.groupId);
  for (const { group } of listedOwnGroups([...ctx.groups], ctx.hasSides ? draft.side : null, lit)) {
    chips.push({ key: `group:${group.groupId}`, label: `#${group.label}`, kind: 'group', on: typedGroups.has(group.label.toLowerCase()) });
  }
  if (ctx.canMakeGroups) chips.push({ key: 'door:group', label: 'Group', kind: 'door', on: false });
  for (const r of ctx.offeredRoles) {
    if (NOT_A_ROLE_CHIP.has(r)) continue;
    const word = roleChipWord(r, ctx.offeredRoles, ctx.roleNames);
    if (word) chips.push({ key: `role:${r}`, label: `+${word}`, kind: 'role', on: draft.roleHint === r });
  }
  return chips;
}

/* ── what a typed word is ─────────────────────────────────────────────────────────────────────────────────────── */
const PLUS_N = /^\+\d+$/;
const PLUS_WORD = /^\+(\p{L}[\p{L}\p{N}'’_-]*)$/u;
const BARE_SPONSOR = /^(ninong|ninang|sponsor)$/i;

/** The role a typed word sets, or null (the parser's words: `+Word`, `vip`, `ninong`, `ninang`, `sponsor`). */
function wordRole(w: string, ctx: WordChipContext): GuestRole | null {
  const plus = w.match(PLUS_WORD);
  if (plus) return roleWordFor(plus[1] ?? '', ctx.offeredRoles, ctx.roleNames);
  const lw = w.toLowerCase();
  if (lw === 'vip') return 'vip';
  return sponsorRoleOf(lw, ctx.offeredRoles);
}

/** The group name a typed word gives (`#Word`, or a `+Word` that names no role), or null. */
function wordGroup(w: string, ctx: WordChipContext): string | null {
  if (w.startsWith('#')) return w.slice(1) || null;
  const plus = w.match(PLUS_WORD);
  if (plus && !roleWordFor(plus[1] ?? '', ctx.offeredRoles, ctx.roleNames)) return plus[1] ?? null;
  return null;
}

function isGrammar(w: string, ctx: WordChipContext): boolean {
  return SIDES.includes(w.toLowerCase() as GuestSide) || PLUS_N.test(w) || wordGroup(w, ctx) !== null || wordRole(w, ctx) !== null;
}

/**
 * One tap on a chip → the next picks and the next line in the box. The line loses every typed word of the chip's kind
 * (one-of) or of that chip (an own group), so a typed word never out-votes the tap.
 */
export function tapWordChip(picks: WordPicks, rawLine: string, chip: WordChip, ctx: WordChipContext): { picks: WordPicks; line: string } {
  const words = rawLine.trim().split(/\s+/).filter(Boolean);
  const nameWords = words.filter((w) => !isGrammar(w, ctx)).length;
  const drop = (test: (w: string) => boolean) => words.filter((w) => !test(w)).join(' ');
  const [, value = ''] = chip.key.split(/:(.*)/s);
  switch (chip.kind) {
    case 'side': {
      const line = drop((w) => SIDES.includes(w.toLowerCase() as GuestSide));
      // Lit → dark: the typed side goes and the picked one shows; an unlit side becomes the pick.
      return { picks: chip.on ? picks : { ...picks, side: value as GuestSide }, line };
    }
    case 'plus':
      return { picks: { ...picks, plus: chip.on ? 0 : Number(value) || 0 }, line: drop((w) => PLUS_N.test(w)) };
    case 'category': {
      const line = drop((w) => {
        const g = wordGroup(w, ctx);
        return g !== null && standardGroupNamed(g) !== null;
      });
      return { picks: { ...picks, category: chip.on ? null : (value as GuestGroupCategory) }, line };
    }
    case 'group': {
      const own = ctx.groups.find((g) => g.groupId === value);
      const line = own ? drop((w) => wordGroup(w, ctx)?.toLowerCase() === own.label.toLowerCase()) : words.join(' ');
      const groupIds = chip.on ? picks.groupIds.filter((id) => id !== value) : picks.groupIds.includes(value) ? picks.groupIds : [...picks.groupIds, value];
      return { picks: { ...picks, groupIds }, line };
    }
    case 'role': {
      // "Ninang Rose": a sponsor word with only one other name word IS a name (`keepTheHonorific`) — it stays.
      const line = drop((w) => wordRole(w, ctx) !== null && !(BARE_SPONSOR.test(w) && nameWords < 2));
      return { picks: { ...picks, role: chip.on ? 'guest' : (value as GuestRole) }, line };
    }
    default:
      return { picks, line: words.join(' ') };
  }
}
