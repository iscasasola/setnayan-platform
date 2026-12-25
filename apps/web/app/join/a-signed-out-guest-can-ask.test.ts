/**
 * Guest walk, 25 Dec 2026: a guest with no account filled in the ask-to-join form and was told "Please enter your name",
 * every time. The form draws First and Last name; the action still looked for one `name` box.
 *
 * Sabotage: ask the action for `formData.get('name')` again · drop `first_name` from the reader.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readRequestAnswers } from '@/lib/guest-requests';
import { sanitizeRsvpAskConfig } from '@/lib/rsvp-ask';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

function form(over: Record<string, string> = {}): FormData {
  const f = new FormData();
  const fields = { first_name: 'Ramona', last_name: 'Lab', rsvp_status: 'attending', seats: '1', terms: 'on', ...over };
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

test('the boxes the form draws are the boxes that are read', () => {
  assert.match(read('./[eventId]/_components/request-form.tsx'), /<FormalNameInputs\b/);
  const ok = readRequestAnswers(form(), sanitizeRsvpAskConfig(null));
  assert.equal(ok.ok && ok.value.name, 'Ramona Lab');
  assert.deepEqual(readRequestAnswers(form({ last_name: ' ' }), sanitizeRsvpAskConfig(null)), { ok: false, error: 'missing_name' });
});

test('neither door asks for a box the form does not draw', () => {
  const src = read('./[eventId]/actions.ts');
  assert.doesNotMatch(src, /formData\.get\('name'\)/);
  const self = src.slice(src.indexOf('export async function selfJoinAction('));
  const reads = self.indexOf('readRequestAnswers(formData');
  assert.ok(reads > 0 && reads < self.indexOf('createJoinRequest(admin'), 'the name is still checked before anything is written');
});
