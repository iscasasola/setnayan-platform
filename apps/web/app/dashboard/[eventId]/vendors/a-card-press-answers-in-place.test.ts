import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { ANSWER_IN_PLACE_FIELD, answersInPlace } from '@/lib/answer-in-place';
import {
  benchLocalStore,
  builtNowIn,
  setBuiltIn,
  markBenchDirty,
  payBenchDebt,
  withoutRemoved,
} from './_components/bench-local';
import type { ShortlistFolder, ShortlistVendor } from '@/lib/shortlist-taxonomy';

/**
 * a-card-press-answers-in-place.test.ts
 *
 * Owner 2026-10-12 (DECISION_LOG "SUPPLIERS PAGE — THE LAST OPEN APPROVALS
 * ANSWERED", item 5): "Save and Remove on a card refresh the whole page" is
 * still fixed — a press answers at once (owner 2026-10-08).
 *
 * Two halves, and each is necessary:
 *  1. the card draws its own answer (Remove: the card leaves; Save: "Saved to
 *     your …") and does NOT call `router.refresh()`;
 *  2. the action it calls does NOT `revalidatePath` — in Next 15 a revalidate
 *     inside a server action ships a whole render of the caller's page back
 *     (`skipFlight: !workStore.pathWasRevalidated`), so half 1 alone still
 *     costs a full page render per press.
 * The owed refresh is paid ONCE, when the couple leaves Find.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
// owner 3 Dec: retire the old bench — the bench and its card are gone; My list's ★ is the card press on the list now.
const LIST = src('_components/my-list.tsx');
const ACTIONS = src('actions.ts');
const SAVE = src('../../../(shell)/explore/actions.ts');

function slice(code: string, from: string, to: string): string {
  const i = code.indexOf(from);
  assert.ok(i > -1, `anchor moved: ${from}`);
  const j = code.indexOf(to, i + from.length);
  assert.ok(j > -1, `end anchor moved: ${to}`);
  return code.slice(i, j);
}

test('the field is one name, read one way', () => {
  const fd = new FormData();
  assert.equal(answersInPlace(fd), false, 'absent = every other caller, unchanged');
  fd.set(ANSWER_IN_PLACE_FIELD, '1');
  assert.equal(answersInPlace(fd), true);
});

// owner 3 Dec: retire the old bench — the card's Remove went with bench-vendor-actions.tsx; My list removes nothing.

// owner 3 Dec: retire the old bench — "More to compare" was the bench's own row; Find saves through the grown card.

test('the actions skip their revalidate ONLY when asked', () => {
  const del = slice(ACTIONS, 'export async function deleteVendor(', 'export async function ');
  const gate = del.indexOf('if (answersInPlace(formData)) return;');
  const firstRevalidate = del.indexOf('revalidatePath(');
  assert.ok(gate > -1, 'deleteVendor no longer answers in place');
  assert.ok(gate < firstRevalidate, 'deleteVendor revalidates before the in-place gate');
  // Everything else it does (the supplier is told, the anchor and the date are
  // given back) still runs BEFORE the gate.
  for (const step of ['tellSupplierLockRequestWithdrawn(', 'recomputeReceptionAnchor(', 'releaseForcedDate(']) {
    const at = del.indexOf(step);
    assert.ok(at > -1 && at < gate, `${step} must run before the in-place return`);
  }

  const pick = slice(SAVE, 'export async function saveVendorToPicks(', "status: 'ok',");
  const guarded = pick.slice(pick.indexOf('if (!answersInPlace(formData)) {'));
  assert.ok(pick.includes('if (!answersInPlace(formData)) {'), 'saveVendorToPicks no longer answers in place');
  const before = pick.slice(0, pick.indexOf('if (!answersInPlace(formData)) {'));
  assert.ok(!/revalidatePath\(/.test(before.slice(before.indexOf('// 4. Insert'))), 'a revalidate escaped the gate');
  // 2026-11-12: still 3 — `/explore` became `/` (the marketplace lives on Discover; /explore forwards there).
  assert.equal((guarded.match(/revalidatePath\(/g) ?? []).length, 3);
});

test('the debt is paid once, when the couple leaves Find, and on a return visit', () => {
  const eventId = `t-${Date.now()}`;
  assert.equal(payBenchDebt(eventId), false, 'nothing owed');
  markBenchDirty(eventId);
  markBenchDirty(eventId);
  assert.equal(payBenchDebt(eventId), true, 'two presses → ONE refresh');
  assert.equal(payBenchDebt(eventId), false);
  // owner 3 Dec: retire the old bench — the bench paid the debt on leaving Find; its two anchors went with it.
  // Kept per event, for the visit.
  assert.equal(benchLocalStore(eventId), benchLocalStore(eventId));
});

const vendor = (vendorId: string) => ({ vendorId }) as unknown as ShortlistVendor;
const folders = (): ShortlistFolder[] =>
  [
    {
      folder: 'food',
      label: 'Food',
      slug: 'food',
      plannedCount: 1,
      pickCount: 3,
      tiles: [
        { tile: 'catering', label: 'Catering', slug: 'catering', vendors: [vendor('a'), vendor('b')] },
        { tile: 'cake', label: 'Cake', slug: 'cake', vendors: [vendor('c')] },
      ],
    },
  ] as unknown as ShortlistFolder[];

test('a removed supplier leaves its list, and the counts move with it', () => {
  const f = folders();
  assert.equal(withoutRemoved(f, new Set()), f, 'nothing removed → the same objects');
  const out = withoutRemoved(f, new Set(['b']));
  assert.deepEqual(out[0]!.tiles[0]!.vendors.map((v) => v.vendorId), ['a']);
  assert.equal(out[0]!.tiles[1], f[0]!.tiles[1], 'an untouched category is the same object');
  assert.equal(out[0]!.pickCount, 2);
  // owner 3 Dec: retire the old bench — the bench's read through this filter went with it.
});

test('My list ★: answers at once, a refusal flips it back and SAYS so with Try again — no page refresh', () => {
  // owner 3 Dec: retire the old bench — the card's "Add to build" is My list's ★ now; the rule is the same.
  const press = slice(LIST, 'const pressStar = (row: ListRow', 'const ask = () => {');
  assert.equal((press.match(/router\.refresh\(\)/g) ?? []).length, 0, 'the ★ refreshes the page');
  const flip = press.indexOf('setStars((s) => ({ ...s, [row.vendorId]: on');
  const write = press.indexOf('await setBuildPick(');
  assert.ok(flip > -1 && write > -1 && flip < write, 'the ★ waits for the server');
  assert.match(press, /if \(!res\.ok\) \{\s*setStars\(\(s\) => \(\{ \.\.\.s, \[row\.vendorId\]: !on/, 'a refused ★ is not taken back');
  assert.match(press, /setToast\(\{ tone: 'bad', words: `Couldn't change your set\. \$\{res\.error\}`, retry: \(\) => pressStar\(row, groupRows\) \}\);/, 'the refusal is not said, with Try again');
});

test('the build state a press leaves: one place in a single-pick category, several in a multi-pick one', () => {
  const st = { built: new Map<string, boolean>(), groupPick: new Map<string, string | null>() };
  assert.equal(builtNowIn(st, 'a', 'catering', true), true, 'untouched → as drawn');
  setBuiltIn(st, 'b', 'catering', true, false);
  assert.equal(builtNowIn(st, 'b', 'catering', false), true);
  assert.equal(builtNowIn(st, 'a', 'catering', true), false, 'the sibling drawn "In your build" moved out');
  assert.equal(builtNowIn(st, 'x', 'cake', true), true, 'another category is untouched');
  setBuiltIn(st, 'p', 'attire', true, true);
  setBuiltIn(st, 'q', 'attire', true, true);
  assert.equal(builtNowIn(st, 'p', 'attire', false), true, 'a multi-pick category keeps both');
  assert.equal(builtNowIn(st, 'q', 'attire', false), true);
});
