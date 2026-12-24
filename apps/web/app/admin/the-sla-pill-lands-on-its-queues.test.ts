/**
 * the-sla-pill-lands-on-its-queues.test.ts — 🎯 THE TOP BAR'S SLA PILL LANDS ON ITS OWN QUEUES (owner 5 Dec 2026, drawing
 * "Taps to where you are" § 2). It linked to `/admin/work`: on Work that redrew the same page at its top.
 *
 *   1 · each pill names its section: overdue → needs-attention · due soon → also-waiting · unavailable → unread; no
 *       pill links to bare /admin/work any more; words unchanged; aria-label says where it goes.
 *   2 · the feed carries the three ids (scroll margin, focusable heading) and mounts the arrival.
 *   3 · on Work the tap does not navigate (preventDefault after a landing); elsewhere it is a plain link.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { WORK_PATH, WORK_SECTIONS } from '@/lib/admin/work-sections';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · each pill names its own section, same words', () => {
  assert.deepEqual(WORK_SECTIONS, { overdue: 'needs-attention', dueSoon: 'also-waiting', unread: 'unread' });
  assert.equal(WORK_PATH, '/admin/work');
  const layout = src('app/admin/layout.tsx');
  assert.doesNotMatch(layout, /href="\/admin\/work"/, 'a pill still reloads the top of Work');
  assert.match(layout, /section=\{WORK_SECTIONS\.overdue\}[\s\S]*?overdue — show them[\s\S]*?\{urgency\.overdue\}<span className="max-sm:hidden"> overdue<\/span>/);
  assert.match(layout, /section=\{WORK_SECTIONS\.dueSoon\}[\s\S]*?due soon — show them[\s\S]*?\{urgency\.dueSoon\}<span className="max-sm:hidden"> due soon<\/span>/);
  // 📱 24 Dec 2026: at 390 px the words were cut and the pill read "10 …" on every admin page. A phone shows the sign and
  // the number; the word is there from `sm` up and always in the pill's spoken name.
  assert.match(layout, /section=\{WORK_SECTIONS\.unread\}[\s\S]*?unavailable — show them[\s\S]*?Queue counts unavailable/);
});

test('2 · the feed carries the three sections and the arrival', () => {
  const feed = src('app/admin/queues/_components/queues-triage-feed.tsx');
  assert.match(feed, /id=\{WORK_SECTIONS\.unread\}[\s\S]*?scroll-mt-4/);
  assert.match(feed, /id=\{WORK_SECTIONS\.overdue\}[^>]*scroll-mt-4[\s\S]*?data-section-heading[\s\S]*?Needs attention now/);
  assert.match(feed, /id=\{WORK_SECTIONS\.dueSoon\}[^>]*scroll-mt-4[\s\S]*?data-section-heading[\s\S]*?Also waiting/);
  assert.match(feed, /<WorkSectionArrival \/>/);
});

test('3 · on Work the tap lands without navigating; elsewhere it is a plain link', () => {
  const link = src('app/admin/_components/work-section-link.tsx');
  assert.match(link, /href=\{`\$\{WORK_PATH\}#\$\{section\}`\}/);
  assert.match(link, /if \(window\.location\.pathname !== WORK_PATH\) return;\s*if \(arriveAtWorkSection\(section\)\) e\.preventDefault\(\);/);
  assert.match(link, /scrollIntoView[\s\S]*?focus\(\{ preventScroll: true \}\)[\s\S]*?setAttribute\('data-arrived', ''\)[\s\S]*?SHEEN_MS/);
  const css = readFileSync(join(WEB, 'app/admin/_components/work-section.css'), 'utf8');
  assert.match(css, /\.sn-work-section\[data-arrived\] \{[\s\S]*?outline-offset: 6px;[\s\S]*?var\(--sn-m-sheen\)/);
});

test('the narrowest phone shows the whole number, not its first digit', () => {
  // At 360 px the pill had 44 px for the sign, a gap and "10", and read "1". The sign gives way, never the number.
  const src = readFileSync(join(process.cwd(), 'app/admin/layout.tsx'), 'utf8');
  assert.equal((src.match(/fd-urgency [^"]*max-\[379px\]:\[&>svg\]:hidden/g) ?? []).length, 3);
});
