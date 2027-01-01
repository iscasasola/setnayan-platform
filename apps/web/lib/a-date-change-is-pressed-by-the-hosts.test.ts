/**
 * A NEW DATE ASKED OF THE SUPPLIERS: the coordinator reads it, the hosts press it.
 *
 * The coordinator may read the open request and every answer (migration 20271417500487), and the database takes a press from a host
 * only. So every place that reads it with a person's own session either draws no press or asks for a host first. A new reader
 * fails here until somebody decides which of the two it is.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const src = (p: string) => stripComments(readFileSync(p, 'utf8'));
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) && !/\.test\./.test(f.name) ? [join(dir, f.name)] : []));

const V = 'app/dashboard/[eventId]/vendors';
/** file → how it is the hosts' press, or `null` = it only says something. */
const READERS: Record<string, RegExp | null> = {
  // Today: the card with Keep waiting, Drop, Use this date and Withdraw.
  'app/dashboard/[eventId]/_components/date-change-doorway.tsx': /read\.ok && read\.view && !\(await mayAnswerQuotes\(supabase, eventId\)\) \? \{ ok: true, view: null \} : read/,
  // "Your date": the sheet with Withdraw.
  [`${V}/_actions/fact-sheet.ts`]: /if \(!viewer\.isCouple \|\| [^)]*\)\) \{[\s\S]{0,220}can change the date and the place\./,
  // The word beside the date, which opens that sheet.
  [`${V}/page.tsx`]: /changeAsked=\{viewer\.isCouple && openDateChange\.ok/,
  // The booked rows: "Date change to July 6: waiting for their answer", a line.
  [`${V}/_components/booked-slot.tsx`]: null,
  // The reader itself, and the saves behind the presses, which the database answers.
  'lib/date-change.server.ts': null,
};

test('every reader of the open request is the hosts’ press or only a line', () => {
  const found = [...files('app'), ...files('lib')].filter((p) => /\breadOpenDateChange\b/.test(src(p))).sort();
  assert.deepEqual(found, Object.keys(READERS).sort());
  for (const [p, guard] of Object.entries(READERS)) if (guard) assert.match(src(p), guard, p);
  assert.match(src(`${V}/_components/booked-row.tsx`), /\{row\.dateAsk \? \(\s*<p [^>]*>[^<]*\{row\.dateAsk\.when\}:\{' '\}\s*<span [^>]*>\{row\.dateAsk\.line\}<\/span>\s*<\/p>/);
});

test('the tables are read nowhere else for the hosts’ side', () => {
  const found = [...files('app'), ...files('lib')].filter((p) => /from\('event_date_change_(answers|requests)'\)/.test(src(p))).sort();
  // The other three are the shop's own asks.
  assert.deepEqual(found, ['lib/chat-pin-facts.server.ts', 'lib/date-change.server.ts', 'lib/supplier-today-v2.server.ts', 'lib/vendor-overview-desk-reads.ts']);
  assert.match(src('lib/chat-pin-facts.server.ts'), /args\.side === 'vendor' && booked/);
});

test('a clashing date offers "Ask them to move or unlock?" to a host only', () => {
  assert.match(
    src('app/dashboard/[eventId]/actions.ts'),
    /if \(asked && !\(await mayAnswerQuotes\(supabase, eventId\)\)\) return \{ ok: false, error: await onlyTheyChangeTheDate\(eventId\) \};\s*if \(asked\) return \{ ok: false, error: asked\.reason, clash: asked\.clash \};/,
  );
});

test('the sheet that is not theirs offers no "Try again"', () => {
  assert.match(src(`${V}/_actions/fact-sheet.ts`), /can change the date and the place\.`, notTheirs: true \}/);
  assert.match(src(`${V}/_components/fact-sheets.tsx`), /\{state\.notTheirs \? null : <ActionButton [^>]*label="Try again"/);
});
