/**
 * A refused change on a supplier's budget lines or payments says why, and a refused delete puts the row back.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { getUndoToast, dismissUndo } from '@/app/dashboard/[eventId]/guests/_components/undo-store';
import { refusalWords } from './safe-form';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

test('a refused delete brings the row back with its own reason; without `sayWhy` the general line is said', async () => {
  const run = async (sayWhy: boolean) => {
    let back = false;
    const { flush } = deleteWithUndo({
      label: 'Payment removed',
      hide: () => {},
      restore: () => {
        back = true;
      },
      commit: async () => ({ ok: false, error: 'The supplier has confirmed this payment, so it stays.' }),
      sayWhy,
    });
    await flush();
    const said = JSON.stringify(getUndoToast());
    dismissUndo();
    assert.equal(back, true);
    return said;
  };
  assert.match(await run(true), /The supplier has confirmed this payment, so it stays\./);
  assert.match(await run(false), /Couldn’t delete that/);
});

test('the swipe hands the action’s answer on, so a refusal is never read as deleted', () => {
  const swipe = read('app/dashboard/[eventId]/_components/confirm-swipe.tsx');
  assert.match(swipe, /const answer = await action\(fd\);[\s\S]{0,600}router\.refresh\(\);\s*\}\s*return answer;\s*\},\s*sayWhy: true,/);
});

test('adding and deleting a line answer in words; nothing with a reason is thrown', () => {
  const src = read('app/dashboard/[eventId]/budget/actions.ts');
  const add = src.slice(src.indexOf('export async function addLineItem('), src.indexOf('export type SuggestMilestonesResult'));
  const del = src.slice(src.indexOf('export async function deleteLineItem('), src.indexOf('export async function logPayment('));
  assert.ok(add.length > 500 && del.length > 500);
  for (const body of [add, del]) assert.doesNotMatch(body, /throw new Error\((error\.message|'(?!Invalid input))/);
  assert.match(add, /trimmedLabel\.length === 0 \|\| trimmedLabel\.length > 64/, 'the limit is the same');
  assert.equal(refusalWords({ status: 'error', message: 'Give this line a name of 1 to 64 letters.' }), 'Give this line a name of 1 to 64 letters.');
  const card = read('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx');
  assert.equal((card.match(/<SafeForm\s+action=\{addLineItem\}/g) ?? []).length, 2, 'the form that keeps what was typed');
  assert.match(card, /: 'Delete this payment'\}/, 'a payment without a note is not "the payment Payment"');
});
