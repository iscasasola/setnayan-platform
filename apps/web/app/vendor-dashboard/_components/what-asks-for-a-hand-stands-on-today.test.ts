/** 🔔 A notice that asks the shop to do something is drawn on Today itself; news waits in the bell. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { arrange, type NoticeFacts } from '@/lib/notices';
import { renewalNotice } from '@/lib/papers-renewal';
import { stripComments } from '@/lib/strip-comments';

const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const news: NoticeFacts = { key: 'badge-earned:shop:1', kind: 'news', at: 5 };
const pick: NoticeFacts = { key: 'pick-service-on', kind: 'todo' };
const today = (open: NoticeFacts[]) => arrange(open, { hasTop: true, hasEnd: false, asksOnly: true });

test('Today draws the slot, for what asks only', () => {
  const top = src('app/vendor-dashboard/_components/vendor-notice-top.tsx');
  assert.doesNotMatch(top, /return null/, 'the slot stands down for no page');
  assert.match(top, /const today = usePathname\(\) === '\/vendor-dashboard';/);
  assert.match(top, /<NoticeSlot place="top" asksOnly=\{today\}/);
  assert.match(src('app/vendor-dashboard/layout.tsx'), /<VendorNoticeTop \/>/);
  const page = src('app/vendor-dashboard/page.tsx');
  assert.doesNotMatch(page, /<NoticeSlot\b/, 'one slot, never two');
  for (const line of ['StayOnTodayLine', 'PapersRenewalLine']) assert.match(page, new RegExp(`<${line}\\b`), line);
});

test('the pick of services and the papers to renew reach Today', () => {
  assert.match(src('app/vendor-dashboard/_components/stay-on-today-line.tsx'), /kind="todo"/);
  assert.deepEqual(today([news, pick]).top, [pick]);
  for (const day of ['2027-01-29', '2027-02-28', '2027-03-25', '2027-04-02']) {
    const n = renewalNotice({ verified: true, dueAt: '2027-03-30T00:00:00+08:00', lapsedAt: null } as never, new Date(`${day}T04:00:00Z`));
    assert.ok(n, `papers on ${day}`);
    assert.deepEqual(today([news, n]).top.map((x) => x.key), [n.key], day);
  }
});

test('news waits in the bell on Today, and stands at the top of every other page', () => {
  assert.deepEqual(today([news]), { top: [], end: [], more: [news], float: [] });
  assert.deepEqual(arrange([news], { hasTop: true, hasEnd: false }).top, [news]);
  assert.match(src('app/_components/notices/notices.tsx'), /const waiting = asksOnly \? a\.more\.filter\(asksForAHand\)\.length : a\.more\.length;/, '“N more” on Today never counts news');
});

test('the day is not said to be done while a line above asks for something', () => {
  const first = src('app/vendor-dashboard/_components/supplier-today-first-screen.tsx');
  assert.match(first, /title === todayTitle\(0, true\) \? "\[:root:has\(\[data-notice-slot='top'\],\[data-today-asks\]\)_&\]:hidden" : undefined/);
  // The slot is in the page only while it has a line to show.
  const slot = src('app/_components/notices/notices.tsx');
  assert.ok(slot.indexOf('if (lines.length === 0 && !showMore) return null;') < slot.indexOf('data-notice-slot={place}'));
});
