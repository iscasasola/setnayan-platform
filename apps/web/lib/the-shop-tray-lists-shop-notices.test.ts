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
import type { SupabaseClient } from '@supabase/supabase-js';
import { noticeWithoutAmounts, readOwnNotifications } from './notifications';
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
});

/** The tray's read against rows in memory: the one `or` filter it sends, answered as the database does. */
async function shopTray(rows: { type: string; related_url: string | null; title?: string }[]) {
  let sent = '';
  const chain: Record<string, unknown> = {
    or: (f: string) => ((sent = f), chain),
    limit: () => {
      const m = /^type\.not\.in\.\(([a-z_,]+)\),related_url\.like\.(\/vendor-dashboard\/)\*$/.exec(sent);
      assert.ok(m, `the filter runs in the read, so the limit counts only shown rows: ${sent}`);
      const out = m[1]!.split(',');
      return Promise.resolve({ data: rows.filter((r) => !out.includes(r.type) || Boolean(r.related_url?.startsWith(m[2]!))), error: null });
    },
  };
  for (const k of ['select', 'eq', 'order']) chain[k] = () => chain;
  return (await readOwnNotifications({ from: () => chain } as unknown as SupabaseClient, 'u', 50, COUPLE_ONLY_NOTICE_TYPES)).items;
}

test('a booking fee bill is listed in the shop tray; the same person’s own purchase as a host is not', async () => {
  const bill = { type: 'order_quoted', related_url: '/vendor-dashboard/booking-fees/1', title: 'Booking fee due' };
  const own = { type: 'order_quoted', related_url: '/dashboard/e/orders/1', title: 'Order quoted' };
  const rows = [bill, own, { type: 'order_quoted', related_url: null }, { type: 'inquiry_no_response', related_url: '/dashboard/e/vendors' }, { type: 'vendor_inquiry_received', related_url: '/vendor-dashboard/clients/e' }];
  assert.deepEqual((await shopTray(rows)).map((r) => r.related_url), [bill.related_url, '/vendor-dashboard/clients/e']);
});

test('a fee notice goes to who pays for the shop, and a seat closed to money reads it without the amount', () => {
  const due = code('lib/booking-end.server.ts');
  const told = due.slice(due.indexOf('export async function tellShopFeeIsDueAgain'));
  assert.match(told, /from\('vendor_team_members'\)\.select\('user_id'\)[^;]*?\.in\('role', \['owner', 'admin'\]\)\.is\('deactivated_at', null\)/, 'the owner and Shop Managers only');
  assert.match(code('lib/booking-fee-lock.server.ts'), /userId: payerUserId,\s*type: 'order_quoted'/, 'a first bill goes to the payer');
  const n = { title: 'You have a new bill of ₱1,500 for your booking fee', body: null, related_url: '/vendor-dashboard/booking-fees/1' };
  assert.equal(noticeWithoutAmounts(n).title, 'You have a new bill of an amount for your booking fee');
});
