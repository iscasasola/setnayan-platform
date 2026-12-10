/**
 * guest-word-chips.test.ts — 🔤 THE GUESTS WORD BAR'S CHIPS (owner 10 Dec 2026, approved drawing
 * `build-sessions/guests-add-box-2026-12-10/`, "Yes, build both": P1 a tap lights the word for this guest · P2 the picks
 * stay lit for the next names · P3 the short "+ Add").
 *
 * What is proven (pure: `lib/guest-word-chips.ts` and the draft the add sends, `guest-add-queue.ts` › `typedDraft`):
 *   1 · the chips come in the drawn order — Side · Plus · Group (standard, own, ＋ Group) · Role — each labelled with the
 *       exact word the box reads; no side chips without sides; the people the event is for are never a role chip;
 *   2 · a chip is lit from the FINAL draft: typing "+1" lights +1, "groom" lights Groom, "#Family" lights #Family, a
 *       picked own group lights its chip; the word the chip shows is read back by the box as that same thing;
 *   3 · a tap switches it on for this guest and keeps the name clean; a one-of kind swaps; a lit chip goes dark;
 *   4 · a tap on a chip lit by a TYPED word takes that word out of the line, so the tap always does what it shows;
 *       "Ninang Rose" keeps its Ninang (it is the name), "Rose Cruz ninang" loses it;
 *   5 · "#Family" is the standard group (never an own group named Family); typed wins over a pick;
 *   6 · the preview names the side when asked (`sayTheSide`), and only then when the side is the box's own.
 *
 * Sabotage (10 Dec 2026, each on the real file, restored with git checkout): see the PR body's table.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addWordChips, tapWordChip, type WordChip, type WordChipContext, type WordPicks } from './guest-word-chips';
import { typedDraft, typedGuestPreview, type TypedPicks } from '../app/dashboard/[eventId]/guests/_components/guest-add-queue';
import type { GuestRole } from './guests';

const ROLES: GuestRole[] = ['guest', 'vip', 'principal_sponsor_ninong', 'principal_sponsor_ninang', 'bride', 'groom'];
const CTX: WordChipContext = {
  hasSides: true,
  offeredRoles: ROLES,
  groups: [
    { groupId: 'g-barkada', label: 'Barkada', teamSide: 'groom' },
    { groupId: 'g-choir', label: 'Choir', teamSide: 'bride' },
    { groupId: 'g-rel', label: 'Relatives', teamSide: 'both' },
  ],
  canMakeGroups: true,
};
const NONE: WordPicks = { side: 'groom', role: 'guest', category: null, groupIds: [], plus: 0 };

/** The draft the add sends for this line and these picks — as the word bar reads it. */
function draftOf(line: string, picks: WordPicks, ctx = CTX) {
  const sent: TypedPicks = {
    role: picks.role,
    groupCategory: picks.category,
    groupLabels: picks.groupIds.map((id) => ctx.groups.find((g) => g.groupId === id)!.label),
    plusOnes: picks.plus,
    offeredRoles: ctx.offeredRoles,
  };
  return typedDraft(line, picks.side, sent);
}
const chipsOf = (line: string, picks: WordPicks, ctx = CTX) => addWordChips(picks, draftOf(line, picks, ctx), ctx);
const lit = (chips: WordChip[]) => chips.filter((c) => c.on).map((c) => c.label);
const chip = (chips: WordChip[], label: string) => {
  const c = chips.find((x) => x.label === label);
  assert.ok(c, `no chip "${label}" in ${chips.map((x) => x.label).join(' ')}`);
  return c;
};

test('1 · the order and the words: Side · Plus · Group · ＋ Group · Role', () => {
  const chips = chipsOf('', NONE);
  const kinds = chips.map((c) => c.kind);
  const firstOf = (k: string) => kinds.indexOf(k as WordChip['kind']);
  const lastOf = (k: string) => kinds.lastIndexOf(k as WordChip['kind']);
  assert.ok(lastOf('side') < firstOf('plus') && lastOf('plus') < firstOf('category'), kinds.join(' '));
  assert.ok(lastOf('category') < firstOf('group') && lastOf('group') < firstOf('door') && firstOf('door') < firstOf('role'), kinds.join(' '));
  assert.deepEqual(chips.filter((c) => c.kind === 'side').map((c) => c.label), ['Bride', 'Groom', 'Both']);
  assert.deepEqual(chips.filter((c) => c.kind === 'plus').map((c) => c.label), ['+1', '+2', '+3', '+4']);
  assert.ok(chips.some((c) => c.label === '#Family'));
  assert.ok(!chips.some((c) => c.label === '#Other'), '"Other" is what no pick stores — not a word to light');
  // A groom's-side guest sees the groom's and both sides' own groups, not the bride's.
  assert.deepEqual(chips.filter((c) => c.kind === 'group').map((c) => c.label), ['#Barkada', '#Relatives']);
  const roles = chips.filter((c) => c.kind === 'role');
  assert.ok(roles.length >= 2, roles.map((c) => c.label).join(' '));
  for (const r of roles) assert.ok(!/^\+(Bride|Groom|Guest|Celebrant)$/i.test(r.label), `${r.label}: the people the event is for are a role chip`);
  assert.equal(chips.filter((c) => c.kind === 'door').length, 1);
  // No sides on the event: no side chips; no writes: no ＋ Group.
  const plain = chipsOf('', NONE, { ...CTX, hasSides: false, canMakeGroups: false });
  assert.equal(plain.filter((c) => c.kind === 'side' || c.kind === 'door').length, 0);
});

test('2 · a chip is lit from the final draft — typed or picked — and its word reads back as itself', () => {
  assert.deepEqual(lit(chipsOf('Ana Cruz', NONE)), ['Groom'], 'only the box’s side is lit on a bare name');
  assert.deepEqual(lit(chipsOf('Ana Cruz +1', NONE)).sort(), ['+1', 'Groom'].sort(), 'typing +1 does not light +1');
  assert.deepEqual(lit(chipsOf('Ana Cruz bride', NONE)), ['Bride'], 'a typed side does not move the light');
  assert.ok(lit(chipsOf('Ana Cruz #Family', NONE)).includes('#Family'), 'typing #Family does not light #Family');
  assert.ok(lit(chipsOf('Ana Cruz', { ...NONE, groupIds: ['g-barkada'] })).includes('#Barkada'), 'a picked own group is dark');
  // Every chip's word, typed after a name, sets what the chip sets.
  for (const c of chipsOf('', NONE)) {
    if (c.kind === 'door') continue;
    const chips = chipsOf(`Ana Cruz ${c.label}`, NONE);
    assert.ok(chip(chips, c.label).on, `typing "${c.label}" does not light its own chip`);
  }
});

test('3 · a tap lights it for this guest, keeps the name clean, swaps a one-of, and a lit chip goes dark', () => {
  let picks = NONE;
  let line = 'Ana Cruz';
  const tap = (label: string) => {
    const next = tapWordChip(picks, line, chip(chipsOf(line, picks), label), CTX);
    picks = next.picks;
    line = next.line;
  };
  tap('+2');
  assert.equal(picks.plus, 2);
  assert.equal(line, 'Ana Cruz', 'a tap typed into the name');
  tap('+1');
  assert.equal(picks.plus, 1, 'plus is one-of: +1 after +2 swaps');
  tap('+1');
  assert.equal(picks.plus, 0, 'a lit chip did not go dark');
  tap('Bride');
  assert.equal(picks.side, 'bride');
  tap('#Family');
  tap('#Work');
  assert.equal(picks.category, 'work', 'a standard group is one-of');
  tap('#Work');
  assert.equal(picks.category, null);
  // The bride's side now: her own groups show; a both-sides group can be ticked with another own group.
  tap('#Choir');
  tap('#Relatives');
  assert.deepEqual(picks.groupIds, ['g-choir', 'g-rel'], 'own groups add up');
  tap('#Choir');
  assert.deepEqual(picks.groupIds, ['g-rel']);
  const role = chipsOf(line, picks).find((c) => c.kind === 'role')!;
  tap(role.label);
  assert.notEqual(picks.role, 'guest');
  tap(role.label);
  assert.equal(picks.role, 'guest');
  assert.equal(line, 'Ana Cruz');
  // P2: the picks stay for the next name — they live in the picks, not in the line.
  picks = { ...picks, plus: 2 };
  assert.ok(lit(chipsOf('Ben Reyes', picks)).includes('+2'), 'a pick did not stay lit for the next name');
});

test('4 · a tap on a chip lit by a typed word takes the word out of the line', () => {
  const t = (line: string, label: string, picks = NONE) => tapWordChip(picks, line, chip(chipsOf(line, picks), label), CTX);
  assert.equal(t('Ana Cruz +2', '+2').line, 'Ana Cruz');
  assert.equal(t('Ana Cruz +2', '+2').picks.plus, 0, 'the typed +2 went but the tap lit it');
  assert.equal(t('Ana Cruz +2', '+3').line, 'Ana Cruz', 'a typed +2 out-votes the tapped +3');
  assert.equal(t('Ana Cruz +2', '+3').picks.plus, 3);
  assert.equal(t('Ana Cruz bride', 'Bride').line, 'Ana Cruz');
  assert.equal(t('Ana Cruz bride', 'Groom').line, 'Ana Cruz');
  assert.equal(t('Ana Cruz #Family', '#Work').line, 'Ana Cruz');
  assert.equal(t('Ana Cruz #Barkada', '#Barkada').line, 'Ana Cruz');
  assert.equal(t('Rose Cruz ninang', chipsOf('Rose Cruz ninang', NONE).find((c) => c.kind === 'role' && c.on)!.label).line, 'Rose Cruz');
  // "Ninang Rose" IS the name (two words): the role chip leaves it.
  const ninang = chipsOf('', NONE).find((c) => c.key === 'role:principal_sponsor_ninang')!;
  assert.equal(tapWordChip(NONE, 'Ninang Rose', ninang, CTX).line, 'Ninang Rose');
  // After every tap the chip reads as the tap left it.
  const after = t('Ana Cruz +2', '+3');
  assert.deepEqual(lit(chipsOf(after.line, after.picks)).filter((l) => l.startsWith('+') && /\d/.test(l)), ['+3']);
});

test('5 · "#Family" is the standard group, and what is typed wins over a pick', () => {
  const d = typedDraft('Ana Cruz #Family', 'groom', {});
  assert.equal(d.groupCategory, 'family');
  assert.deepEqual(d.groups, [], '#Family made an own group named Family');
  assert.equal(typedDraft('Ana Cruz #family', 'groom', {}).groupCategory, 'family', 'case matters');
  assert.equal(typedDraft('Ana Cruz #Work', 'groom', { groupCategory: 'family' }).groupCategory, 'work', 'a pick out-voted the typed word');
  assert.equal(typedDraft('Ana Cruz', 'groom', { groupCategory: 'family' }).groupCategory, 'family');
  assert.deepEqual(typedDraft('Ana Cruz #Barkada', 'groom', {}).groups, ['Barkada']);
});

test('6 · the preview names the side when the bar asks, and stays quiet otherwise', () => {
  assert.equal(typedGuestPreview('Ana Cruz', 'groom', {}), '→ Ana Cruz');
  assert.equal(typedGuestPreview('Ana Cruz', 'groom', { sayTheSide: true }), '→ Ana Cruz · Groom’s side');
  assert.equal(typedGuestPreview('Ana Cruz bride', 'groom', {}), '→ Ana Cruz · Bride’s side');
  assert.equal(typedGuestPreview('Ana Cruz +1 #Family', 'groom', { sayTheSide: true }), '→ Ana Cruz · +1 · Groom’s side · Family');
});
