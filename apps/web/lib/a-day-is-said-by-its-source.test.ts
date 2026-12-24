/**
 * 🔒 THE COUPLE-SIDE LEFTOVERS (20 Dec 2026) — A DAY IS SAID BY WHERE IT CAME FROM; A DOT GOES WITH WHAT FOLLOWS.
 *
 * Owner, 20 Dec 2026: "yes keep going… you do not ask decisions from me." Under that word, Ship decided (not an owner
 * quote), following PR 9160's ruling that hosts see Manila time everywhere:
 *
 *   1. The Preparation agenda printed every row's day with ONE formatter, but its rows carry two kinds of `date`: a
 *      MEETING is a real instant (`event_appointments.scheduled_at`); every other row is a calendar day built at local
 *      noon. One zone was wrong for one of them. `preparationDay` says a meeting's Manila day and reads a calendar day
 *      from its own parts — and a meeting's hour on its second line is Manila's too.
 *   2. On Suppliers at 390 px, the "·" between the date and the place was a flex item of its own and stayed at the end
 *      of the date's line when the place wrapped. The dot now travels inside the place's piece.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { preparationDay } from '@/lib/preparation';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('a meeting (a real instant) is said on the Manila day it falls on', () => {
  // 11:30 PM UTC on the 18th is 7:30 AM on the 19th in Manila.
  assert.equal(preparationDay({ source: 'meeting', date: new Date('2026-12-18T23:30:00Z') }), 'Dec 19');
  assert.equal(preparationDay({ source: 'meeting', date: new Date('2026-12-31T16:30:00Z') }), 'Jan 1');
});

test('a calendar day (built at local noon) reads back as itself, from its parts', () => {
  for (const source of ['payment', 'paperwork', 'milestone', 'task', 'manual'] as const) {
    assert.equal(preparationDay({ source, date: new Date('2026-12-18T12:00:00') }), 'Dec 18', source);
    assert.equal(preparationDay({ source, date: new Date('2027-01-01T12:00:00') }), 'Jan 1', source);
  }
  assert.equal(preparationDay({ source: 'task', date: null }), null);
  assert.equal(preparationDay({ source: 'payment', date: new Date('nope') }), null);
});

test('the agenda and the folded twin both say the day through preparationDay — no zone-less formatter left', () => {
  const agenda = code('app/dashboard/[eventId]/schedule/_components/preparation-agenda.tsx');
  assert.match(agenda, /preparationDay\(item\)/);
  assert.doesNotMatch(agenda, /function monthDay\(/, 'the one-zone-for-both formatter must not come back');
  const prep = code('lib/preparation.ts');
  assert.match(prep, /const when = preparationDay\(first!\)/);
  assert.doesNotMatch(prep, /function shortDate\(/);
  // A meeting's hour on its second line is Manila's, not the server's.
  assert.match(prep, /subtitle: `\$\{manilaTime\(date\)\} · /);
});

test('Suppliers: the "·" before the place sits inside the place\'s piece, never alone in the line', () => {
  const line = code('app/dashboard/[eventId]/vendors/_components/fact-line.tsx');
  const piece = line.match(/<span data-fact-sep="place"[^>]*>([\s\S]*?)<\/span>\s*<\/p>/);
  assert.ok(piece, 'the place and its dot are one wrapped piece');
  assert.match(piece![1]!, /·/);
  assert.match(piece![1]!, /data-fact="place"/);
  // No bare dot span left as a direct item of the line, before the place's piece.
  const before = line.slice(0, line.indexOf('data-fact-sep="place"'));
  assert.doesNotMatch(before.slice(before.lastIndexOf('</button>')), /<span aria-hidden[^>]*>\s*·\s*<\/span>/);
  // What waits ("2 quotes in") draws no dot at all: at 360 px its button wraps, and the line began "· ₱35,000 to pay"
  // (walk, 24 Dec 2026).
  const shell = code('app/dashboard/[eventId]/vendors/_components/services-takeover.tsx');
  assert.match(shell, /data-suppliers-waits=""[\s\S]*?>\s*(?:\{\s*\}\s*)?\{waitsLine\}\s*<\/button>/);
});
