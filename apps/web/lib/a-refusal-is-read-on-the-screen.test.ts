/**
 * A refusal is read on the screen. Production replaces the words of anything a server action throws, and a phone has no
 * tooltip, so a reason is returned and drawn.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

test('the Costing form: the reason comes back as an answer, and every caller reads it', () => {
  const actions = read('app/dashboard/[eventId]/vendors/actions.ts');
  const start = actions.indexOf('export async function updateVendorCosts(');
  const body = actions.slice(start, actions.indexOf('\nasync function updateVendorStatus(', start));
  assert.match(body, /if \(by === null\) return \{ status: 'error', message: 'We couldn’t check whether this supplier is part of a package/);
  assert.match(body, /if \(livePaxRead === PAX_UNREAD\) return \{ status: 'error', message: PAX_UNREAD_WORDS \}/);
  const calls = actions.match(/await updateVendorCosts\(/g) ?? [];
  const read_ = actions.match(/refusalWords\(await updateVendorCosts\(/g) ?? [];
  assert.ok(calls.length >= 2);
  assert.equal(read_.length, calls.length, 'a caller drops the answer and reads a refusal as saved');
  const W = 'app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/';
  for (const f of ['costs-form.tsx', 'quote-bridge.tsx']) assert.match(read(W + f), /refusalWords\(await updateVendorCosts\(/, f);
  assert.match(read(W + 'costs-form.tsx'), /\{failed\}/);
});

test('the Tagalog Features line says the fee as the English one does', () => {
  const cta = read('app/features/_sections/_FinalCTA.tsx');
  assert.match(cta, /May booking fee lang kapag may napagkasunduang booking, at libre ito kapag verified supplier ang nagdala ng kliyente\./);
  assert.doesNotMatch(cta, /kapag kami ang nagdala/);
});

test('the page about a shop’s codes says who the free booking is for, in both languages', () => {
  const page = read('lib/feature-pages/suppliers-b.ts');
  const lines = page.split('\n').filter((l) => /never carries a booking fee|stay free of the booking fee|booking fee never applies|hindi kailanman may booking fee|Walang booking fee/.test(l));
  assert.equal(lines.length, 5);
  for (const l of lines) {
    if (/[a-z] (fee|plan|applies)\./.test(l) && /never|stay free/.test(l)) assert.match(l, /Verified shops only\./);
    if (/hindi kailanman|Walang booking fee/.test(l)) assert.match(l, /Para lang sa verified na shops\./);
  }
});

test('the reason of a card in the list stands over the other cards', () => {
  const button = read('app/(shell)/explore/_components/save-vendor-button.tsx');
  assert.match(button, /createPortal\(\s*<PeekToast[^>]*data="save-supplier">[\s\S]{0,80}<\/PeekToast>,\s*document\.body,\s*\)/);
});
