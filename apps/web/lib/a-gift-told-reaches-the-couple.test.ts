/**
 * 🔔 A GUEST SAID THEY SENT A GIFT, AND THE COUPLE HEARS OF IT — guest walk, 25 Dec 2026.
 *
 * The record was kept; the couple found it only by opening the Maker. Held: one notice for a NEW record (a retry of the
 * same Send tells nobody twice), after the guest has their answer; it repeats what the guest said and never says money
 * arrived; the type exists in the database; in the app only; and the E-Gifts page points at the same list.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { giftNoticeBody, giftNoticeTitle } from '@/lib/gift-record';
import { PUSH_LEVEL } from '@/lib/push-levels';

const WEB = process.cwd();
const code = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

test('told once, for a new record, after the guest has their answer', () => {
  assert.match(code('lib/gift-door.server.ts'), /if \(isNew\) after\(\(\) => tellTheCoupleOfAGift\(eventId, shown\)\);/);
  const writer = code('lib/gift-record.server.ts');
  assert.equal((writer.match(/isNew: true,/g) ?? []).length, 1);
  const again = writer.slice(writer.indexOf('async function theFirstKept('), writer.indexOf('export async function recordGift('));
  assert.match(again, /isNew: false,/, 'a retry of one Send would ring the bell again');
});

test('to the couple’s accounts, each once, and it opens the list of gifts', () => {
  const src = code('lib/gift-notice.server.ts');
  assert.match(src, /\.eq\('member_type', 'couple'\)/);
  assert.match(src, /new Set\(/);
  assert.match(src, /relatedUrl: giftsSentHref\(eventId\)/);
  assert.match(code('app/dashboard/[eventId]/pabuya/page.tsx'), /href=\{giftsSentHref\(eventId\)\}/, 'the E-Gifts page no longer says where the gifts are');
});

test('that address opens the list itself, not the top of the settings', () => {
  assert.match(code('lib/gift-notice.server.ts'), /item=gifts#\$\{GIFTS_SENT_HASH\}/);
  const list = code('app/dashboard/[eventId]/launch/_components/studio-wish-list.tsx');
  assert.match(list, /window\.location\.hash !== `#\$\{GIFTS_SENT_HASH\}`\) return;[\s\S]{0,80}setAllGifts\(true\)/);
  assert.match(list, /giftsRef\.current\?\.scrollIntoView/);
});

test('the words: what the guest said, never that it arrived, never the guest’s message', () => {
  assert.equal(giftNoticeTitle('Tita Nene'), 'Tita Nene says they sent a gift');
  assert.equal(giftNoticeBody(2500, 'Air fryer'), '₱2,500 toward the Air fryer. Check your own account for it.');
  assert.equal(giftNoticeBody(500, null), '₱500. Check your own account for it.');
  assert.doesNotMatch(code('lib/gift-notice.server.ts'), /message/);
});

test('the type exists in the database, and it is in the app only', () => {
  const dir = join(WEB, '..', '..', 'supabase', 'migrations');
  assert.ok(
    readdirSync(dir).some((f) => f.endsWith('.sql') && /ADD VALUE IF NOT EXISTS 'guest_gift_told'/.test(readFileSync(join(dir, f), 'utf8'))),
    'no migration adds guest_gift_told — the notice would be refused in silence',
  );
  const emit = code('lib/notification-emit.ts');
  const at = emit.indexOf('const EMAIL_ENABLED_TYPES');
  const allow = emit.slice(at, emit.indexOf(']);', at));
  assert.ok(allow.length > 100);
  assert.doesNotMatch(allow, /guest_gift_told/);
  assert.equal(PUSH_LEVEL.guest_gift_told, 'low');
});
