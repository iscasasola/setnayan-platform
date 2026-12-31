/**
 * 📅 A MEETING, AND A MARK ON A DEAL, ANSWER WHERE THEY WERE PRESSED (31 Dec 2026). A refusal used to send the person back
 * to the same page without a word, or was not looked at: what was typed was gone, or nothing said that nothing was saved.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const APPT = code('app/_components/appointments-actions.ts');
const NEG = code('app/_components/negotiation-actions.ts');
const fn = (src: string, name: string) => {
  const at = src.indexOf(`async function ${name}(`);
  assert.ok(at > 0, name);
  return src.slice(at, src.indexOf('\n}\n', at));
};
/** Every `if` that ends in a redirect to the page the person is on. */
const quietBacks = (body: string) => (body.match(/if \([^\n]*\) (?:redirect\((?:returnPath|dest)\)|\{\s*(?:revalidatePath\([^\n]*\);\s*)?redirect\((?:returnPath|dest)\))/g) ?? []);

test('no refusal of a meeting goes back without a word', () => {
  for (const name of ['proposeAppointment', 'respondAppointment', 'cancelAppointment']) {
    const body = fn(APPT, name);
    assert.deepEqual(quietBacks(body), [], name);
    assert.match(body, /Promise<void \| Refused>/, name);
    // The last line, once it is saved.
    assert.equal(body.split('redirect(returnPath)').length - 1, 1, name);
    assert.match(body, /if \(typeof \w+ !== 'string'\) return \w+;/, `${name}: who may not answer is told why`);
    assert.doesNotMatch(body, /throw new Error/, `${name}: a thrown sentence never reaches the person`);
  }
});

test('a write the database refused, or that found nothing, is said and nobody is told of it', () => {
  for (const name of ['respondAppointment', 'cancelAppointment']) {
    const body = fn(APPT, name);
    const wrote = body.indexOf('writeErr }');
    const failed = body.indexOf('if (writeErr)');
    const nothing = body.indexOf('if (!updated || updated.length === 0)');
    const told = body.indexOf('notifyOtherParty(');
    assert.ok(wrote > 0 && wrote < failed && failed < nothing && nothing < told, name);
    assert.match(body.slice(failed, nothing), /return refused\(NOT_SAVED\)/, name);
    // Reading the page again here takes the button and the words under it away together (seen on a phone).
    assert.match(body.slice(nothing, told), /return refused\(/, name);
    assert.doesNotMatch(body.slice(nothing, told), /revalidatePath\(/, name);
  }
});

test('a new time without a day, and a meeting without a name, say what is missing', () => {
  assert.match(fn(APPT, 'respondAppointment'), /if \(!newAt\) return refused\(PICK_A_TIME\)/);
  assert.match(fn(APPT, 'proposeAppointment'), /if \(type === 'custom' && !customLabel\) return refused\('Give the meeting a name\.'\)/);
});

test('"Mark delivered" says when it was not marked', () => {
  const body = fn(NEG, 'markAmendmentItemDelivered');
  assert.match(body, /const \{ data: stamped, error \} = await supabase/);
  assert.match(body, /\.select\('item_id'\);\s*if \(error\) \{[\s\S]*?return refused\(NOT_SENT\);/);
  assert.match(body, /if \(!stamped \|\| stamped\.length === 0\) \{[\s\S]*?return refused\(/);
  assert.match(body, /ctx\.role !== 'vendor'\) return refused\(NOT_YOURS_TO_SEND\)/);
});

test('the day of a meeting proposed in the chat has a name a person can read', () => {
  const card = code('app/_components/chat/meeting-step-card.tsx');
  assert.match(card, /<DateRow\s+name="Day"/);
});
