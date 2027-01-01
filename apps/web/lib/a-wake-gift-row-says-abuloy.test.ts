/**
 * a-wake-gift-row-says-abuloy.test.ts — walkthrough round 9, 30 Dec 2026 (the owner's loop: "continuously build do
 * walkthroughs and fix"). A wake's "What guests see" table called its gifts row "E-Gifts", while the same event's Details
 * calls it "Abuloy" (`giftsLabel`, the type's own word: `profileSetup(profile).giftsMode`). The table now uses that word.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGuestsSeeTable, type GuestsSeeTableInput } from './guests-see-build';
import { WAKE_PROFILE, profileSetup } from './event-type-profile';

const base: GuestsSeeTableInput = { widgets: [], content: {}, hasEntourage: true, giftsOff: false } as unknown as GuestsSeeTableInput;
const giftsLabel = (input: GuestsSeeTableInput) =>
  buildGuestsSeeTable(input).groups.flatMap((g) => g.rows).find((r) => r.key === 'gifts')?.label;

test('a wake\'s gifts row is "Abuloy"; a travel trip\'s "Ambag"; a wedding, or no word, "E-Gifts"', () => {
  assert.equal(profileSetup(WAKE_PROFILE).giftsMode, 'abuloy');
  assert.equal(giftsLabel({ ...base, giftsMode: 'abuloy' }), 'Abuloy');
  assert.equal(giftsLabel({ ...base, giftsMode: 'ambag' }), 'Ambag');
  assert.equal(giftsLabel({ ...base, giftsMode: 'donations' }), 'Donations');
  assert.equal(giftsLabel({ ...base, giftsMode: 'gifts' }), 'E-Gifts');
  assert.equal(giftsLabel(base), 'E-Gifts');
});

test('wired: Home\'s card and the Maker hand the table the type\'s word', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
  assert.match(read('lib/home-hub-card.server.ts'), /giftsMode: profileSetup\(profile\)\.giftsMode/);
  assert.match(read('app/dashboard/[eventId]/website/editor/page.tsx'), /giftsMode: profileSetup\(profile\)\.giftsMode/);
  assert.match(read('app/dashboard/[eventId]/website/editor/_components/maker-navigator-data.ts'), /giftsMode: input\.plan\.giftsMode/);
});
