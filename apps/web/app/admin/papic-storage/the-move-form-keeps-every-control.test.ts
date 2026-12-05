/**
 * the-move-form-keeps-every-control.test.ts — 📐 THE PAPIC "CHECK WHAT MOVES" FORM, REDRAWN WITHOUT LOSING A CONTROL
 * (owner 5 Dec 2026, drawing "Papic move shots form"; the drawing's 14-row control map).
 *
 *   1 · the server action and the confirm box are EXACTLY as before: the two `moveShots(fields(), …)` calls, and the
 *       confirm's title, body and button, byte for byte.
 *   2 · the four posted names survive (from_guest_id · to_guest_id · reason · allow_other_person), the checkbox is the
 *       house switch (SWITCH_TRACK, a real checkbox with role="switch", so it still posts "on").
 *   3 · the client's seat-ID test is the server's own; "Check what moves" waits for both IDs + a 10-character reason.
 *   4 · every state of the map is drawn, each in its own words: checking · couldn't check · you changed a field ·
 *       moving · nothing was moved · moved (+ the two only-when-above-0 lines) · the different-account warning under
 *       the seats · every count of the old list.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const form = readFileSync(join(HERE, 'move-shots-form.tsx'), 'utf8');
const action = readFileSync(join(HERE, 'move-shots-actions.ts'), 'utf8');
// Read from the source (importing the form would load the server action, which is server-only).
const seatSrc = form.match(/export const SEAT_ID = (\/.*\/i);/)?.[1] ?? '';
const SEAT_ID = new RegExp(seatSrc.slice(1, -2), 'i');
const REASON_MIN = Number(form.match(/export const REASON_MIN = (\d+);/)?.[1]);

test('1 · the server action calls and the confirm box are unchanged', () => {
  assert.match(form, /setPreview\(\(await moveShots\(fields\(\), 'check'\)\) as MovePreviewView\);/);
  assert.match(form, /const r = \(await moveShots\(fields\(\), 'move'\)\) as MoveRun;/);
  assert.equal((form.match(/moveShots\(/g) ?? []).length, 2, 'a third call to the server action appeared');
  assert.ok(
    form.includes(
      "      title: `Move ${formatCount(s.shots)} shot${s.shots === 1 ? '' : 's'} to ${preview.to.event}?`,\n" +
        '      body: `From ${preview.from.seat} at ${preview.from.event} to ${preview.to.seat} at ${preview.to.event}. Every file is copied and checked first; the old files are removed only after the move succeeds. Tags from the old event are removed and can be redone. This is logged with your reason.`,\n' +
        "      confirmLabel: 'Move them',\n",
    ),
    'the confirm box changed',
  );
  assert.match(action, /export async function moveShots\(form: FormData, op: 'check' \| 'move'\)/);
});

test('2 · the four posted names survive; the checkbox is the house switch', () => {
  for (const n of ['from_guest_id', 'to_guest_id', 'reason', 'allow_other_person']) {
    assert.match(form, new RegExp(`(name|fieldName)=["']${n}["']|name: ["']${n}["']|name="${n}"`), `${n} is no longer posted`);
    assert.match(action, new RegExp(`form\\.get\\('${n}'\\)`), `the server no longer reads ${n}`);
  }
  assert.match(form, /type="checkbox"\s*role="switch"\s*name="allow_other_person"[\s\S]*?<span aria-hidden className=\{SWITCH_TRACK\} \/>/);
  assert.doesNotMatch(form, /PostedFieldRow|FormRows/, 'the old pill rows came back');
  // The two seat fields post through the house boxed field under their own names.
  assert.match(form, /name="from_guest_id"/);
  assert.match(form, /name="to_guest_id"/);
  assert.match(form, /fieldName=\{name\}/);
});

test('3 · the seat-ID test is the server’s; Check waits for both IDs and a reason', () => {
  const server = action.match(/const UUID = (\/.*\/i);/)?.[1];
  assert.equal(seatSrc, server, 'the client and the server test seat IDs differently');
  assert.equal(REASON_MIN, 10);
  assert.equal(SEAT_ID.test('7f3c9a2e-41d0-4b8e-9c2f-1a6e8d0b5c73'), true);
  assert.equal(SEAT_ID.test('b81d04c6-22'), false);
  assert.match(form, /const ready = fromOk && toOk && reasonLen >= REASON_MIN;/);
  assert.match(form, /label="Check what moves"\s*waiting=\{!ready\}/);
  assert.match(form, /Fill both seat IDs and a reason to check/);
  assert.match(form, /Paste the whole seat ID \(guest ID\) as it appears in the guest list\./);
});

test('4 · every state is drawn, in its own words', () => {
  for (const words of [
    'Checking…',
    'Couldn’t check',
    'You changed a field',
    'Check again to see what moves now.',
    'Moving… copying and checking every file',
    'Nothing was moved',
    'files copied.',
    'were already gone from storage and were re-pointed.',
    'old files would not delete (stray copies, nothing lost).',
    'Move another seat',
    'Check again',
    'These two seats are not held by the same account.',
    'Moves with them',
    'Removed, they belong to the old event',
    'Photo credits',
  ]) {
    assert.ok(form.includes(words), `lost: ${words}`);
  }
  for (const n of ['s.keys.length', 's.kwentoMoved', 's.wallMoved', 's.tagsDropped', 's.kwentoDropped', 's.chapterLinksDropped', 's.challengeCompletionsDropped', 's.storyItemsDropped', 's.oldPotGivenBack', 's.credits', 's.shots']) {
    assert.ok(form.includes(n), `a count was dropped: ${n}`);
  }
  // The warning sits right under the seats, before the counts.
  assert.ok(form.indexOf('<Seat side="To"') < form.indexOf('not held by the same account') && form.indexOf('not held by the same account') < form.indexOf('title="Moves with them"'));
  // The two done lines still show only above 0.
  assert.match(form, /run\.alreadyMissing > 0 \?/);
  assert.match(form, /run\.oldLeftBehind > 0 \?/);
});
