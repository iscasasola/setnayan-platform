/**
 * A press that did not land says so, and says why truthfully (walk round 18, 3 Jan 2027): saved lines, segments,
 * recommendations, creator offers, and the hosts' picks from their emcee.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const src = (p: string) => stripComments(readFileSync(resolve(import.meta.dirname, '..', p), 'utf8')).replace(/\s+/g, ' ');

test('a line: only a real duplicate is "already have a line", and an unread segment is not "not yours"', () => {
  const s = src('vendor-dashboard/lines/actions.ts');
  assert.match(s, /if \(ownedError\) back\('[^']+'\); if \(!owned\) back\('That segment is not one of yours\.'\)/);
  assert.match(s, /if \(error && error\.code !== '23505'\) back\('[^']+'\); if \(error\) \{ back\('You already have a line/);
});

test('recommendations and creator offers never show the database’s own words', () => {
  const rec = src('vendor-dashboard/recommendations/actions.ts');
  assert.doesNotMatch(rec, /back\(error\.message\)/);
  assert.match(rec, /if \(recError\) back\(NOT_SAVED\); if \(!rec\)/);
  assert.match(rec, /if \(tileError\) back\(NOT_SAVED\); if \(!tileRec\)/);
  assert.doesNotMatch(src('vendor-dashboard/creators/actions.ts'), /return message;/);
});

test('moving a segment over a refused read is said', () => {
  assert.match(src('vendor-dashboard/activities/actions.ts'), /if \(orderError\) back\(\{ error: /);
});

test('the hosts’ picks: every refusal reaches the door, and a moment not tied to its pick is taken off again', () => {
  const s = src('dashboard/[eventId]/schedule/activity-picks-actions.ts');
  assert.match(s, /if \(refused\) redirect\(picksRefused\(eventId, 'error'\)\)/);
  assert.match(s, /if \(picksRes\.error \|\| blocksRes\.error \|\| eventRes\.error\) redirect/);
  assert.match(s, /if \(linked\.error \|\| !linked\.data\?\.length\) \{ missed \+= 1; const undone = await supabase\.from\('event_schedule_blocks'\)\.delete\(\)/);
  assert.match(s, /if \(leftOn\) redirect\(picksRefused\(eventId, 'check'\)\)/);
  assert.match(s, /if \(missed > 0\) redirect\(picksRefused/);
  const words = src('_actions/stay-registry/schedule.ts');
  assert.match(words, /q\.get\('picks'\) === 'some'/);
  assert.match(words, /q\.get\('picks'\) === 'error'/);
});

test('only a booked emcee’s segments are offered — the questions card’s own lookup', () => {
  const s = src('dashboard/[eventId]/schedule/_components/emcee-picks.tsx');
  assert.match(s, /findBookedHost\(supabase, eventId, 'EmceePicks'\)/);
  assert.doesNotMatch(s, /from\('event_vendors'\)/);
});

test('an added segment closes its sheet, and the next one starts empty', () => {
  assert.match(src('vendor-dashboard/activities/_components/segment-form.tsx'), /door="supActivities\.addActivity" action=\{addActivity\} onSaved=\{landed\}/);
  const sheet = src('vendor-dashboard/_components/tool-add-sheet.tsx');
  assert.match(sheet, /const land = \(\) => \{ setOpen\(false\); setLanded\(\(n\) => n \+ 1\); \}/);
  assert.match(sheet, /<AddLanded\.Provider key=\{landed\} value=\{land\}>/);
});
