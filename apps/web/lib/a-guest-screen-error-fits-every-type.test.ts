/**
 * Walkthrough round 13 (30 Dec 2026): seven Guests and Schedule lines a host, helper or coordinator meets on ANY event
 * type said "the couple" — a debut, a birthday or a corporate event has none. They say "the hosts", as round 5's
 * host-screen lines do. ("The bride and groom can't be removed" stays: it fires only on bride/groom rows.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const E = join(__dirname, '..', 'app/dashboard/[eventId]');
const read = (p: string) => readFileSync(join(E, p), 'utf8');
const LINES: Array<[string, string, RegExp]> = [
  ['guests/_components/guest-card-refusals.ts', 'Only the hosts can unlink an account from an invitation.', /Only the couple can unlink/],
  ['guests/checkin/actions.ts', 'Not confirmed yet — the hosts haven’t accepted this request.', /the couple hasn’t accepted/],
  ['guests/claims/actions.ts', 'That is one of the hosts’ own rows', /one of the couple’s own rows/],
  ['guests/inline-actions.ts', 'The hosts’ own rows are always attending', /The couple’s own rows are always attending/],
  ['guests/invite/actions.ts', 'Only the hosts can regenerate the invite QR.', /Only the couple can regenerate/],
  ['schedule/_components/day-sheets.tsx', 'Hidden from the hosts until you release it', /Hidden from the couple until/],
  ['schedule/_components/announce-button.tsx', "couple: 'The hosts',", /couple: 'The couple',/],
];

for (const [file, now, was] of LINES) {
  test(`${file} says "the hosts"`, () => {
    const s = read(file);
    assert.ok(s.includes(now), now);
    assert.doesNotMatch(s, was);
  });
}
