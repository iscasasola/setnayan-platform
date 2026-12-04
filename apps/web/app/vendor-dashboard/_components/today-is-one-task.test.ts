/**
 * today-is-one-task.test.ts — 📋 TODAY v2 IS MOUNTED, AND IT ANSWERS WITH THE SHIPPED ACTIONS (owner 18 Nov 2026,
 * `Today, one task` v2: *"i just wanted to reply to a review … keep focus on one task"*).
 *
 *   1 · the Today page hands the v2 rows to the screen, and the screen draws them in place of the jumping rows;
 *   2 · every quick kind mounts its SHIPPED form with its SHIPPED action (no new `use server` export);
 *   3 · the bigger kinds open ONE risen screen (`SupplierOpenRow rise`), never a whole page;
 *   4 · the focused review has NO "Flag as fake" (it stays on Shop › Your page), and a quick row has one main button;
 *   5 · the two answers that used to jump away come back to Today through ONE exact literal.
 *
 * SABOTAGE (each seen red once): mount `vendorAgreeToLock` as the review's action → 2 red; drop `rise` → 3 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(import.meta.dirname, '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const V2 = code('app/vendor-dashboard/_components/today-v2.tsx');

test('1 · the page mounts v2 and the screen draws it', () => {
  const page = code('app/vendor-dashboard/page.tsx');
  assert.match(page, /const \{ view: viewV2, v2 \} = buildTodayV2\(/);
  assert.match(page, /<SupplierTodayScreen view=\{viewV2\} v2=\{v2\}/);
  assert.match(code('app/vendor-dashboard/_components/today-v2-assemble.tsx'), /<TodayV2Needs\b/);
  // Five tabs (owner 1 Dec 2026): the first screen draws ONE `rows` slot — the screen hands it v2's list, or (with no list
  // assembled, a lab) the jumping fallback rows; the two never draw side by side.
  const screen = code('app/vendor-dashboard/_components/supplier-today-screen.tsx');
  assert.match(screen, /rows=\{v2\?\.needsRows \?\? fallbackRows\}/, 'the screen does not draw v2 in place of the jumping rows');
  const first = code('app/vendor-dashboard/_components/supplier-today-first-screen.tsx');
  assert.equal((first.match(/\{rows\}/g) ?? []).length, 1, 'the first screen draws the rows more than once');
});

test('2 · each quick kind mounts its shipped form and action', () => {
  for (const [body, action] of [
    ['ReviewBody', 'postReviewReply=\\{postVendorReply\\}'],
    ['LockBody', 'confirmLock=\\{vendorAcknowledgeDeposit\\}'],
    ['DateChangeBody', 'answerDateChange=\\{vendorAnswerDateChange\\}'],
    ['MarkCompleteBody', 'markServiceComplete=\\{vendorMarkServiceComplete\\}'],
    ['MeetingBody', 'respondMeeting=\\{respondAppointment\\}'],
  ]) {
    assert.match(V2, new RegExp(`<${body} card=\\{card\\} ${action}`), `${body} is not mounted with its shipped action`);
  }
  assert.ok(!/['"]use server['"]/.test(readFileSync(join(WEB, 'app/vendor-dashboard/_components/today-v2.tsx'), 'utf8')), 'Today v2 grew a server action');
});

// RE-AIMED ON PURPOSE (owner 19 Nov, on live Today: "remove the photo of that header" · "it was suppose to look like focus"; Today v3 part 1) — drawing V3 · 0, "just expand it and it becomes
// a card" · "no pop up": a bigger kind no longer rises as a screen. It opens IN ITS ROW with the same shipped body.
test('3 · a bigger kind opens in its own row, with its shipped body — never a risen screen, never a whole page', () => {
  assert.doesNotMatch(V2, /<SupplierOpenRow\b/, 'a bigger kind rises as a second screen again');
  assert.match(V2, /<TodayQuickRow[\s\S]{0,900}?r\.mode === 'quick' \? <QuickBody card=\{r\.card\} a=\{a\} \/> : <ScreenBody card=\{r\.card\}/, 'a bigger kind lost its answer inside the row');
});

test('4 · no "Flag as fake" on Today; one main button inside a quick row', () => {
  assert.ok(!/submitFlagAsFake|Flag as fake/i.test(V2));
  const sections = code('app/vendor-dashboard/_components/overview-sections.tsx');
  const review = sections.slice(sections.indexOf('export function ReviewBody('), sections.indexOf('export function DisputeBody('));
  assert.ok(!/Open the review/.test(review), 'the review row kept a second button');
  const lock = sections.slice(sections.indexOf('export function LockBody('), sections.indexOf('export function ReviewBody('));
  assert.ok(!/View the payment/.test(lock), 'the payment row kept a second button');
});

test('5 · answered on a row → back to Today, through one exact literal', () => {
  const sections = code('app/vendor-dashboard/_components/overview-sections.tsx');
  assert.ok((sections.match(/name="return_to" value="\/vendor-dashboard"/g) ?? []).length >= 3);
  const ret = code('lib/vendor-client-return.ts');
  assert.match(ret, /if \(raw === TODAY_PATH\)/);
  const actions = code('app/vendor-dashboard/clients/[eventId]/actions.ts');
  assert.match(actions, /if \(formData\.get\('return_to'\) === '\/vendor-dashboard'\) \{\s*revalidatePath\('\/vendor-dashboard'\);\s*redirect\('\/vendor-dashboard\?completed=1'\);/);
});
