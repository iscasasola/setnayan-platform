/**
 * SETS ▾ (S11) AND COMPARE SETS (S12) — the owner-approved drawing `prototypes/suppliers_simplest_2026-12-02/`
 * (3 Dec 2026). They replace the Build tab, whose guards (`build-body.test.ts`, `the-build-is-the-approved-frame
 * .test.ts`, `book-this-build.test.ts`, `an-empty-build-is-not-told-it-is-booked.test.ts`) retired with it. What those
 * held that still applies is held here, on the new surface:
 *
 *   1. every write is a shipped action, and nothing else writes — choosing a set books nothing and asks nobody
 *   2. the save refuses a twin on the server too — the same compare the sheet draws with
 *   3. opening a set never re-opens a booked category, and can be undone
 *   4. one pop-up template: Your sets / the name form are the house sheet; Compare sets is the full-screen RiseScreen
 *   5. a set of choices is ONE dropdown (More ▾, Compare with ▾), and the buttons are the shipped button
 *   6. the saved sets that could not be read are said, never drawn as none
 *   7. Compare sets: Keep A is the quiet answer, Use B the one main verb
 *
 * Sabotage (3 Dec 2026, each red once, then restored): `use: applyBuildToWorking` → a lock import (1 red); the
 * server's twin refusal dropped (2 red); `lockedPlanGroupIds: locked` dropped from the Use (3 red); Compare as a bare
 * `<Sheet` (4 red); the unread line removed (6 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const DIR = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors');
const read = (...p: string[]) => stripComments(readFileSync(join(DIR, ...p), 'utf8'));
const SETS = read('_components', 'sets-sheet.tsx');
const ACTIONS = read('build-actions.ts');
const count = (re: RegExp) => (SETS.match(re) ?? []).length;

test('1 · every write is a shipped action, and nothing else writes — a set books nothing', () => {
  assert.match(SETS, /import \{ deleteBudgetBuild, savePlanBuildNamed \} from '\.\.\/build-actions';/);
  assert.match(SETS, /import \{ applyBuildToWorking \} from '\.\.\/build-pick-actions';/);
  assert.match(SETS, /const SHIPPED_WRITES: SetWrites = \{ save: savePlanBuildNamed, remove: deleteBudgetBuild, use: applyBuildToWorking \};/);
  assert.doesNotMatch(SETS, /from '\.\.\/actions'|finalizeVendor|AccordionLockButton|lockDeal|fetch\(|\.from\(/, 'a set grew a write of its own');
});

test('2 · the save refuses a twin on the server too — and the sheet says so before asking', () => {
  assert.match(ACTIONS, /if \(plan\.mode === 'twin'\) return \{ ok: false, error: `Already saved — exactly “\$\{plan\.twinTitle\}”` \};/);
  assert.match(SETS, /if \(openRow\?\.saved\) \{\s*setNaming\(\{ kind: 'twin', name: openRow\.name \}\);\s*return;/);
});

test('3 · opening a set never re-opens a booked category, and can be undone', () => {
  const use = SETS.slice(SETS.indexOf('const openSet = '), SETS.indexOf('const startSave = '));
  assert.match(use, /writes\.use\(\{ eventId, picks: card\.apply, lockedPlanGroupIds: locked \}\)/);
  assert.match(use, /undo: \(\) => run\(\[\(\) => writes\.use\(\{ eventId, picks: before, lockedPlanGroupIds: locked \}\)\]\)/);
});

test('4 · one pop-up template: the sheets are the house sheet, Compare sets the full-screen view', () => {
  assert.equal(count(/<ScheduleSheet\b/g), 2, 'Your sets + the name form');
  assert.doesNotMatch(SETS, /<Sheet\b|aria-modal/, 'a bare or hand-rolled pop-up');
  assert.match(SETS, /<RiseScreen\b[\s\S]*?data="sets-compare"/);
  assert.match(SETS, /<SheetFoot>/);
});

test('5 · a set of choices is ONE dropdown, and the buttons are the shipped button', () => {
  assert.match(SETS, /<PickMenu\s+label="More"/);
  assert.match(SETS, /<PickMenu\s+label="Compare with"/);
  assert.doesNotMatch(SETS, /<select\b/);
  assert.match(SETS, /import \{ ActionButton \} from '@\/components\/action-button';/);
});

test('6 · the saved sets that could not be read are said, never drawn as none', () => {
  assert.match(SETS, /\{!list\.measured \? \(\s*<li[^>]*data-sets-unread="">\{SETS_WORDS\.unreadBuilds\}<\/li>/);
});

test('7 · Compare sets: Keep is the quiet answer, Use the one main verb', () => {
  const thumb = SETS.slice(SETS.indexOf('data-sets-compare-buttons'), SETS.indexOf('data-sets-compare-table'));
  assert.equal((thumb.match(/\bmain\b/g) ?? []).length, 1, 'not ONE main verb');
  assert.match(thumb, /label=\{`\$\{SETS_WORDS\.keep\} \$\{aRow\.name\}`\}/);
  assert.match(thumb, /main\s+icon=\{Star\}\s+label=\{`\$\{SETS_WORDS\.use\} \$\{bRow\.name\}`\}/);
});
