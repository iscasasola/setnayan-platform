/**
 * ⏳ A LAPSED QUOTE READS "EXPIRED" EVERYWHERE (walkthrough 29 Nov, N9). The supplier's Quotes panel said "Sent" while
 * the chat said "Quotation expired": the row only turns `expired` when somebody opens the chat (the
 * `expire_lapsed_quotes` RPC), and every other screen printed the stored word. One rule, `isQuoteLapsed` /
 * `quoteStatusNow` in `lib/vendor-proposals.ts`, and every screen that badges a quote's status asks it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { isQuoteLapsed, quoteStatusNow } from './vendor-proposals';
import { quoteStates } from './vendor-analytics-graphs';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('N9 · past its date, a live quote is expired; legacy, answered and undated quotes keep their word', () => {
  const today = '2026-11-29';
  assert.equal(quoteStatusNow({ status: 'sent', valid_until: '2026-11-28' }, today), 'expired');
  assert.equal(quoteStatusNow({ status: 'viewed', valid_until: '2026-11-28' }, today), 'expired');
  assert.equal(quoteStatusNow({ status: 'sent', valid_until: '2026-11-29' }, today), 'sent', 'valid THROUGH its last day');
  assert.equal(quoteStatusNow({ status: 'sent', valid_until: null }, today), 'sent');
  assert.equal(quoteStatusNow({ status: 'sent', valid_until: '2026-01-01', valid_until_legacy: true }, today), 'sent');
  assert.equal(quoteStatusNow({ status: 'accepted', valid_until: '2026-01-01' }, today), 'accepted');
  assert.equal(isQuoteLapsed({ status: 'declined', valid_until: '2026-01-01' }, today), false);
  // Analytics' quote tile counts with the same rule.
  assert.equal(quoteStates([{ status: 'sent', validUntil: '2026-11-28T00:00:00Z', legacy: false }], today).expired, 1);
});

test('N9 · every quote badge and the chat pin ask the one rule', () => {
  const screens = [
    'app/vendor-dashboard/clients/[eventId]/page.tsx',
    'app/vendor-dashboard/proposals/surface.tsx',
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/vendor-proposals-card.tsx',
    'app/proposals/[publicId]/page.tsx',
  ];
  for (const rel of screens) {
    const src = code(rel);
    assert.match(src, /quoteStatusNow\(/, `${rel} badges the stored status, not the status now`);
    assert.match(src, /valid_until_legacy/, `${rel} must read valid_until_legacy so a legacy quote is not called expired`);
  }
  assert.match(code('app/proposals/[publicId]/gate.tsx'), /valid_until_legacy/);
  const pin = code('lib/chat-pin-facts.server.ts');
  assert.match(pin, /isQuoteLapsed\(row, todayPh\)/, 'the chat keeps a lapse rule of its own');
  assert.doesNotMatch(code('lib/vendor-analytics-graphs.ts'), /validUntil\.slice\(0, 10\) < todayIso/, 'analytics keeps a lapse rule of its own');
});
