/**
 * the-buttons-live-together.test.ts — each of the People page's own doors lives
 * at the HEAD OF ITS OWN VIEW, and nowhere else; and the one that cannot be
 * built honestly is not drawn.
 *
 * ── THE RULING THIS FILE PINS HAS CHANGED, AND THE FILE WAS RE-POINTED ────
 * 2026-08-22, owner, holding the approved mock next to the live page: *"where
 * the buttons live add an alaga, new group (samahan), import contacts."* That
 * put "Add an alaga" and "New samahan" in ONE header row, and this file pinned
 * the row.
 *
 * 2026-09-28, owner, pointing at the People redesign (people-redesign.html),
 * where the header holds only the view picker: *"we already agreed this will be
 * on the alaga and samahan row."* So each door now opens its own view — "Add an
 * alaga" at the head of Alaga, "New samahan" at the head of Samahan — and the
 * header row is gone. DECISION_LOG 2026-09-28 says in so many words that this
 * guard must be RE-POINTED, never deleted to go green. This is that.
 *
 * ── WHAT THIS PINS, AND WHY EACH HALF MATTERS ──────────────────────────────
 * 2026-09-29, the plain-English rename (DECISION_LOG "ONLY PAPIC KEEPS A CUSTOM
 * NAME…" / "ALAGA → LOVED ONES"): the doors READ "Add a loved one" and "New
 * group"; the view keys (`alaga`, `samahan`) and routes are unchanged.
 *
 *   · each door EXISTS, in its view, before that view's list — so a port of the
 *     page cannot quietly drop one to the bottom as a text link;
 *   · each door exists ONCE — a second copy in the header or inside the section
 *     is the drift the ruling ended;
 *   · the header holds nothing but the picker;
 *   · "Import contacts" stays ABSENT — a fake door is worse than a missing one.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';

const PAGE = readFileSync(join(__dirname, '_components', 'people-segment.tsx'), 'utf8');
const SECTION = readFileSync(join(__dirname, '_components', 'dependents-section.tsx'), 'utf8');
const SAMAHAN = readFileSync(join(__dirname, '_components', 'samahan-people-section.tsx'), 'utf8');

/** Code only — a rule mentioned in prose is not a rule the page renders. The
 *  repo's ONE stripper (`lint-one-comment-stripper.mjs` blocks a second). */
const CODE = stripComments(PAGE);
const SECTION_CODE = stripComments(SECTION);
const SAMAHAN_CODE = stripComments(SAMAHAN);

/** The JSX of one view: from `view === '<key>' ?` to the next `view ===`. */
function viewBranch(key: string): string {
  const at = CODE.search(new RegExp(`\\{view === '${key}'(?: && \\w+)? \\? \\(`));
  const open = at;
  assert.ok(open >= 0, `the page has no '${key}' view branch — the doors have nowhere to live`);
  const next = CODE.indexOf('{view ===', open + 10);
  return CODE.slice(open, next === -1 ? undefined : next);
}

const count = (hay: string, needle: string) => hay.split(needle).length - 1;

test('the fixture is real — the page source was actually read, and stripped', () => {
  assert.ok(PAGE.length > 2000, 'page.tsx did not load');
  assert.ok(CODE.includes('PeopleRosterView'), 'comment stripping ate the code');
  assert.ok(PAGE.includes('we already agreed'), 'the owner quote left page.tsx; re-anchor this guard');
  assert.ok(!CODE.includes('we already agreed'), 'comments were NOT stripped — prose could pass this guard');
});

/** The Loved ones block — since 2026-10-22 a folded section of the list, built ONCE as `lovedOnes`. */
function lovedOnesBlock(): string {
  const open = CODE.indexOf('const lovedOnes = ');
  assert.ok(open >= 0, 'the page no longer builds the Loved ones block — the door has nowhere to live');
  return CODE.slice(open, CODE.indexOf(') : null;', open));
}

test('🔴 "Add a loved one" is at the head of the Loved ones section — before its list', () => {
  const alaga = lovedOnesBlock();
  const door = alaga.indexOf('<AddAlagaButton />');
  const list = alaga.indexOf('<DependentsSection />');
  assert.ok(door >= 0, 'the Loved ones view lost its "Add a loved one" door');
  assert.ok(list >= 0, 'the Loved ones view no longer draws the cards');
  assert.ok(door < list, '"Add a loved one" must head the view, not trail the list');
});

test('🔴 the Groups view makes a group from its pinned row only — ＋ New, no second "New group" (owner 2026-10-28)', () => {
  const samahan = viewBranch('samahan');
  assert.ok(!samahan.includes('/dashboard/samahan/new'), 'the Groups view draws its own "New group" again — ＋ New in the pinned row is the one');
  assert.match(samahan, /<PeopleGroupsView\b/, 'the Groups view no longer draws the pinned-row view');
  const VIEW = stripComments(readFileSync(join(__dirname, '_components', 'people-groups-view.tsx'), 'utf8'));
  assert.match(VIEW, /action=\{\{ kind: 'new-group' \}\}/, 'the Groups pinned row lost ＋ New');
  assert.ok(!VIEW.includes('/dashboard/samahan/new'), 'the Groups view draws a second "New group" link');
  const ROW = stripComments(readFileSync(join(__dirname, '_components', 'people-pinned-row.tsx'), 'utf8'));
  // 🔁 2 Dec 2026 (MY HOME SIMPLER): ＋ New is the ⚙'s "New group" now — still ONE door from the row to the page.
  assert.equal(count(ROW, 'href="/dashboard/samahan/new"'), 1, '＋ New does not open the page that creates a group');
});

test('each door exists ONCE on the page — never also in the header', () => {
  assert.equal(count(CODE, '<AddAlagaButton />'), 1, '"Add a loved one" is drawn more than once (or not at all)');
  // "New group" lives in the list's Groups section (samahan-people-section.tsx) and as ＋ New in the Groups view's
  // pinned row — never on the page itself (2026-10-28).
  assert.equal(count(CODE, '/dashboard/samahan/new'), 0, '"New group" is drawn by the page itself again');
  // …and the cards' own section does not draw a second copy under the list.
  assert.ok(!SECTION_CODE.includes('<AddAlagaButton'), 'the Loved ones section draws a second "Add a loved one"');
  // The retired header action row, by its exact shape.
  assert.ok(
    !CODE.includes('className="mb-4 flex flex-wrap justify-end gap-2"'),
    'the 2026-08-22 header action row came back — the owner superseded it on 2026-09-28',
  );
});

test('🔴 the top is the counts line — no header block and no view dropdown above the list (owner 2026-10-22: "remove it")', () => {
  assert.ok(!CODE.includes('data-people-header'), 'the header block above the list came back');
  assert.ok(!CODE.includes('<PeopleViewPicker'), 'the page draws the view dropdown itself again — it lives in the thumb row');
  const ROSTER = stripComments(readFileSync(join(__dirname, '_components', 'people-roster-view.tsx'), 'utf8'));
  const ret = ROSTER.slice(ROSTER.indexOf('data-people-screen'));
  assert.ok(ret.indexOf('{topLine}') >= 0 && ret.indexOf('{topLine}') < ret.indexOf('{list}'), 'the counts line is not the first thing the roster draws');
  // …and the view list sits in the thumb row, as ≡.
  const thumb = ROSTER.slice(ROSTER.indexOf('const filterPick = ('), ROSTER.indexOf('const thumb = selectMode'));
  assert.match(thumb, /picker\.options\.map\(/, 'the ≡ button no longer opens the view list (Groups · Following · Followers)');
});

test('the Groups view does not draw a second "Groups" heading under its picker', () => {
  assert.match(viewBranch('samahan'), /<SamahanPeopleSection heading=\{false\} listed=\{false\} \/>/);
  assert.match(SAMAHAN_CODE, /heading \? \(/, 'the section can no longer hide its heading');
});

test('🔒 "Import contacts" is NOT drawn — it cannot be built honestly', () => {
  // A pasted address book is mostly people with no account, so the feature
  // reduces to telling you which of your contacts are registered — an
  // enumeration oracle over a list you supply, which is exactly what
  // `lib/people-search.ts` is written NOT to be — or to bulk-emailing
  // strangers. Either one is a worse product than the missing button.
  //
  // If this ever fails, the button was added: check it opens something real.
  assert.ok(
    !CODE.includes('Import contacts'),
    'a contacts-import button appeared — a fake door, or a feature that needs the account rule reopened',
  );
});
