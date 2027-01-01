/**
 * 🎉 A NEW EVENT THAT WAS NOT CREATED SAYS WHY UNDER ITS BUTTON (31 Dec 2026), with everything typed still there. It used
 * to open the page again: the name, the days, the guests and the budget were gone. "Plan next year" said nothing at all.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { ERROR_COPY, NOT_HEARD_BACK } from '../app/dashboard/(account)/create-event/error-copy';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const DIR = 'app/dashboard/(account)/create-event/';
const act = code(`${DIR}actions.ts`);

test('every refusal has its own words', () => {
  const codes = [...act.matchAll(/notCreated\('(\w+)'\)/g)].map((m) => m[1]!);
  assert.ok(codes.length >= 18, String(codes.length));
  for (const c of codes) assert.ok(ERROR_COPY[c], c);
});

test('only an event that already exists still opens another page, the one with the way to it', () => {
  const moves = [...act.matchAll(/redirect\(\s*[`'][^`']*error=(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(moves, ['life_event_exists', 'life_event_exists']);
});

test('both forms say the answer and keep what was typed; with no answer they say to look first, as a second press makes a second event', () => {
  assert.match(NOT_HEARD_BACK, /^We didn’t hear back\. Look at your events before/);
  assert.match(code(`${DIR}_components/event-type-picker.tsx`), /<SafeForm\s+ref=\{formRef\}\s+action=\{createWeddingEvent\}\s+notSaved=\{NOT_HEARD_BACK\}/);
  assert.match(code('app/onboarding/[type]/_components/generic-onboarding.tsx'), /\} catch \(err\) \{[^}]*\{[^}]*\{[^}]*\}[^}]*\}\);\s*setCommitting\(false\);\s*setError\(NOT_HEARD_BACK\);/);
  assert.match(code('app/dashboard/[eventId]/page.tsx'), /<SafeForm\s+action=\{planNextYearEvent\}\s+notSaved=\{NOT_HEARD_BACK\}/);
});
