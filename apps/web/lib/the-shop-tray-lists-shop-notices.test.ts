/**
 * 📥 THE SHOP'S TRAY LISTS THE SHOP'S NOTICES (walkthrough 29 Nov, N8). "9 of your inquiries haven't been answered"
 * — written by `lib/ghosting.ts` at a HOST's sign-in, about the inquiries they sent — landed in the SetnaProd supplier
 * tray every day: one account is host and shop, a notice row carries only `user_id`, and the shop's tray read had no
 * filter. Which tray a kind belongs to is decided ONCE, in `COUPLE_SUPPLIER_NOTICES` (`to: 'couple'`), and the shop's
 * tray reads it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { COUPLE_ONLY_NOTICE_TYPES, COUPLE_SUPPLIER_NOTICES, belongsInShopTray } from './couple-supplier-notices';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('N8 · the host nudge is couple-only and stays out of the shop tray', () => {
  assert.equal(COUPLE_SUPPLIER_NOTICES.inquiry_no_response.to, 'couple');
  assert.ok(COUPLE_ONLY_NOTICE_TYPES.includes('inquiry_no_response'));
  assert.equal(belongsInShopTray('inquiry_no_response'), false);
  // The shop's own nudge (an inquiry waiting on THEM) still lands there.
  assert.equal(belongsInShopTray('inquiry_awaiting_reply'), true);
  assert.equal(belongsInShopTray('vendor_inquiry_received'), true);
});

test('N8 · the set is read from the registry, not typed a second time', () => {
  const expected = Object.entries(COUPLE_SUPPLIER_NOTICES)
    .filter(([, n]) => n.to === 'couple')
    .map(([t]) => t)
    .sort();
  assert.deepEqual([...COUPLE_ONLY_NOTICE_TYPES].sort(), expected);
});

test('N8 · /vendor-dashboard/notifications reads with the couple-only kinds left out', () => {
  const page = code('app/vendor-dashboard/notifications/page.tsx');
  assert.match(page, /readOwnNotifications\(\s*supabase,\s*user\.id,\s*\d+,\s*COUPLE_ONLY_NOTICE_TYPES\s*\)/, 'the shop tray must pass COUPLE_ONLY_NOTICE_TYPES');
  const reader = code('lib/notifications.ts');
  assert.match(reader, /exceptTypes\.length > 0\) query = query\.not\('type', 'in'/, 'the filter runs in the read, so the limit counts only shown rows');
});
