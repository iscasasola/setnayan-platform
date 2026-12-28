/**
 * 🎟 PRINTED TICKET BATCHES DROP WHO CAN'T COME (owner 2026-09-29, DECISION_LOG
 * "OWNER ANSWERS — TEN OPEN QUESTIONS" (9): *"Yes"* — the calling card · ticket ·
 * boarding · phone card batches print only guests who have a ticket).
 *
 * The rule is the Digital ticket's own (`filterPassCardRows`, executed in
 * the-pass-card-is-a-card.test.ts); this pins that the Printed ticket batch asks
 * it, that the free QR sheet (not a ticket) still lists everyone, and that the
 * rule as the batch applies it drops a decline, a declining bringer's plus-one
 * and a "+ TBA" seat.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { filterPassCardRows, type PassCardRow } from './pass-card';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('the Printed ticket batch asks for tickets only; the free QR sheet does not', () => {
  const route = read('app/api/hub-print/[piece]/route.ts');
  /* + `onlyGuests: picked` (Pick guests, owner 2026-10-25) — the picked guests are still filtered by the ticket rule first. */
  assert.match(route, /if \(piece === 'passes'\) \{\s*const \{ passes, images, measured, undrawn, refused, instead, tag = '' \} = await loadGuestPasses\(set, \{ width: 600, ticketsOnly: true, onlyGuests: picked, part: \{ params: url\.searchParams, many: 'Passes', most: PRINT_PART_GUESTS \} \}\)/);
  /* The sheet's thumbnail lists everyone and draws one page's codes (`drawOnly`, Studio › Prints' pages, 2026-10-14) — still never `ticketsOnly`. */
  assert.match(route, /await loadGuestPasses\(set, \{ width: thumb \? 160 : 420, \.\.\.\(thumb \? \{ drawOnly: \{ from: \(askedPage - 1\) \* 12, count: 12 \} \} : \{\}\), onlyGuests: picked, \.\.\.\(thumb \? \{\} : \{ part: \{ params: url\.searchParams, many: 'QR codes', most: PRINT_PART_LIGHT \} \}\) \}\)/, 'the free QR sheet started dropping guests');
  const loader = read('lib/print-set.server.ts');
  /* RE-AIMED 2026-10-16: the read and the rule moved into `passGuestRows` — ONE read for every guest's file, one guest's pass and the
     "Pass for ▾" list (owner: one guest's pass, free). The batch asks it, with the rule, before any QR is drawn. */
  const rows = loader.slice(loader.indexOf('export async function passGuestRows('), loader.indexOf('export async function loadPassGuestNames('));
  assert.match(rows, /const all = ticketsOnly\s*\?\s*filterPassCardRows\(listed,/, 'the batch no longer asks the ticket rule');
  for (const col of ['rsvp_status', 'plus_one_of_guest_id', 'plus_one_name_confirmed_at']) {
    assert.match(rows.slice(0, rows.indexOf('.eq(')), new RegExp(col), `${col} is not read — the rule reads undefined and keeps everyone`);
  }
  const body = loader.slice(loader.indexOf('export async function loadGuestPasses('));
  assert.match(body, /await passGuestRows\(eventId, Boolean\(opts\.ticketsOnly\)\)/, 'the batch no longer asks the ticket rule');
  assert.ok(body.indexOf('passGuestRows(') < body.indexOf('for (const g of guests)'), 'the rule is applied after the QRs are drawn');
  /* …and the names list is the SAME rule (the count over every guest's file is the file's own). */
  assert.match(loader.slice(loader.indexOf('export async function loadPassGuestNames(')), /passGuestRows\(eventId, true\)/);
});

test('as the batch applies it: a decline, a declining bringer’s plus-one and a "+ TBA" seat drop; the rest print', () => {
  const r = (o: Partial<PassCardRow> & { guest_id: string }): PassCardRow => ({ event_id: 'e', qr_token: 't', entry_source: 'host_seeded', rsvp_status: 'attending', ...o });
  const rows = [
    r({ guest_id: 'a' }),
    r({ guest_id: 'b', rsvp_status: 'declined' }),
    r({ guest_id: 'c', rsvp_status: 'declined' }),
    r({ guest_id: 'c1', plus_one_of_guest_id: 'c', rsvp_status: 'pending' }),
    r({ guest_id: 'a1', plus_one_of_guest_id: 'a', rsvp_status: 'pending' }),
    r({ guest_id: 'a2', plus_one_of_guest_id: 'a', tba: true }),
    r({ guest_id: 'p', rsvp_status: 'pending' }),
  ];
  assert.deepEqual(filterPassCardRows(rows).map((x) => x.guest_id), ['a', 'a1', 'p']);
});
