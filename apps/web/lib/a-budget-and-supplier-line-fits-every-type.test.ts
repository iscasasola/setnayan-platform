/**
 * Walkthrough round 15 (30 Dec 2026): Budget and Suppliers lines a host, helper, coordinator or supplier meets on ANY
 * event type said "the couple" — a debut, a reunion or a corporate event has none. A booking's people are "the hosts";
 * a supplier's notice about a shop's customer in general says "a client" (the owner's supplier rule, #9682 / #9728).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const E = join(__dirname, '..', 'app/dashboard/[eventId]');
const LINES: Array<[string, string, string]> = [
  ['budget/actions.ts', "title: 'A client logged a payment',", "'A couple logged a payment'"],
  ['budget/actions.ts', 'body: `The hosts recorded a ${formatPhp(amount)} payment.', '`The couple recorded a'] ,
  ['budget/page.tsx', 'scopedTo="the hosts and anyone they give budget access to"', 'scopedTo="the couple'] ,
  ['budget/page.tsx', 'askPerson="the hosts"', 'askPerson="the couple"'] ,
  ['vendors/[vendorId]/review/actions.ts', "?.display_name ?? 'The hosts';", "?? 'The couple';"] ,
  ['vendors/_actions/fact-sheet.ts', "Only ${words?.theOrganizer ?? 'the hosts'} can change the date and the place.", 'Only the couple can change'] ,
  ['vendors/_components/booked-where.tsx', 'where="The hosts haven’t picked the chapters yet"', 'The couple hasn’t picked'] ,
  ['vendors/_components/booked-where.tsx', 'where="Picked by the hosts"', 'Picked by the couple'] ,
  ['vendors/[vendorId]/workspace/_components/working-folder-notes.tsx', 'shared notes are visible to the hosts.', 'visible to the couple.'] ,
];
for (const [file, now, was] of LINES) {
  test(`${file}: ${now.slice(0, 50)}`, () => {
    const s = readFileSync(join(E, file), 'utf8');
    assert.ok(s.includes(now));
    assert.ok(!s.includes(was), `still says: ${was}`);
  });
}
