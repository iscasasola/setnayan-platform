/**
 * a-maker-and-home-line-fit-every-type.test.ts — walkthrough round 4, 30 Dec 2026 (the owner's loop: "continuously build
 * do walkthroughs and fix"). Two lines any event type reaches still named a wedding:
 *   · the Setnayan AI comparison on Home: "Setnayan AI ends on your wedding day." (its neighbours already say "your day");
 *   · the bouquet maker a florist sends in chat, to a debut as much as a wedding: "Where is the wedding?".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

test('the Setnayan AI comparison ends on "your day"', () => {
  const src = read('app/_components/home/HomeOverlays.tsx');
  assert.match(src, /Setnayan AI ends on your day\./);
  assert.doesNotMatch(src, /your wedding day/);
});

test('the bouquet maker asks where the event is', () => {
  const src = read('app/_components/bouquet-maker/bouquet-designer.tsx');
  assert.match(src, /title="Where is the event\?"/);
  assert.doesNotMatch(src, /Where is the wedding\?/);
});
