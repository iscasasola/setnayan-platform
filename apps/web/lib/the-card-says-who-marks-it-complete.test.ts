import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from '@/lib/strip-comments';
import { planParamToast } from '@/app/_components/toast/param-toast';

const page = stripComments(readFileSync('app/vendor-dashboard/clients/[eventId]/page.tsx', 'utf8'));
const actions = stripComments(readFileSync('app/vendor-dashboard/clients/[eventId]/actions.ts', 'utf8'));

test('"Mark service complete" is drawn for a seat that may press it; the others read who does it', () => {
  assert.equal(page.match(/<VendorCompletionCard\b/g)?.length, 2);
  assert.match(page, /notice=\{completedNotice\}\s*mayMark=\{mayAnswer\}/);
  assert.match(page, /mayMark=\{mayChange\}/);
  assert.match(page, /\{!mayMark \? null : <NotThroughForm action=\{vendorMarkServiceComplete\}>/);
  assert.match(page, /\{!mayMark \? WHO_MARKS_IT : stage === 'review_open'/);
  assert.match(page, /\{mayMark \? SUPPLIER_COMPLETION_WORDS\.before_day : WHO_MARKS_IT\}/, 'before the day too');
});

test('a press that is refused for the seat says so, and never that the booking is missing', () => {
  const fn = actions.slice(actions.indexOf('export async function vendorMarkServiceComplete'));
  assert.match(fn.slice(0, 900), /if \(!\(await mayChangeClient\([\s\S]{0,260}completed: 'reads'/);
  assert.match(page, /notice === 'reads' \?[\s\S]{0,240}Nothing was marked\. \{WHO_MARKS_IT\}/);
});

test('a press that marked nothing is never said as "Done."', () => {
  const said = (v: string) => planParamToast(new URLSearchParams(`tab=details&completed=${v}`), false);
  assert.equal(said('1')?.toast?.message, 'Done.');
  for (const no of ['reads', 'notyours', 'early', 'error']) {
    assert.equal(said(no)?.toast, null, no);
    assert.equal(said(no)?.search, '?tab=details', 'the flag still leaves the address');
  }
});
