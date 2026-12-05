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
  assert.match(layout, /section=\{WORK_SECTIONS\.overdue\}[\s\S]*?past SLA — show them[\s\S]*?\{urgency\.overdue\} overdue/);
  assert.match(layout, /section=\{WORK_SECTIONS\.dueSoon\}[\s\S]*?approaching SLA — show them[\s\S]*?\{urgency\.dueSoon\} due soon/);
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
