import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const src = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

test('a returning client’s other event still ahead is not said as work already done', () => {
  const page = src('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.match(page, /prior_event_date\.slice\(0, 10\) >= manilaTodayIsoFor\(Date\.now\(\)\)/);
  assert.match(page, /ahead \? 'Also booked you for' : 'Previously booked you for'/);
});

test('"A review opens once…" stands only until the review is open, and the floor clock’s two words are two words', () => {
  assert.match(src('app/dashboard/[eventId]/_components/vendor-marketplace-info.tsx'), /reviewLinkHref \? null : \(\s*<p[^>]*>\s*A review opens once/);
  assert.match(src('app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-clock.tsx'), /\{words\.lead\}\{' '\}/);
});

test('a booked client without a chat or a quote reads what is agreed, not "Couldn’t load"', () => {
  assert.match(src('app/_components/chat/agreed-now.tsx'), /const onTheEvent = Boolean\(threadId\) \|\| isBooked \|\| ended \|\|/);
});

test('the papers rows ask for nothing that was sent and promise no badge', () => {
  assert.match(src('app/vendor-dashboard/shop/_components/shop-settings-rows.tsx'), /badge=\{docsChecking \? null : docs\.permit\.badge/);
  assert.doesNotMatch(src('app/vendor-dashboard/shop/_components/verify-section.tsx'), /badge stays either way/);
});

test('the Hub’s page hands a coordinator or a helper no door that is the hosts’ alone', () => {
  const page = src('app/dashboard/[eventId]/launch/page.tsx');
  assert.match(page, /const isHostHere = \(membership as [^)]*\)\?\.member_type === 'couple';/);
  for (const door of [/isHostHere \? \[\{ key: 'editor'/, /isHostHere && eventRow\?\.event_type === 'wedding'\s*\? \[\{ key: 'ourstory'/, /isHostHere\s*\? \[\{ key: 'stories'/, /isHostHere \? `\$\{base\}\/studio\/papic\/crew` : null/, /editHref=\{isHostHere \? `/])
    assert.match(page, door);
  // "You" and "Coordinator" speak to the hosts: the rest look at the page as its guests do.
  assert.match(page, /\.filter\(\(role\) => isHostHere \|\| \(role !== 'host' && role !== 'coordinator'\)\)/);
  assert.match(page, /\.sort\(\(a, b\) => \(isHostHere \? 0 : Number\(b === 'guest'\) - Number\(a === 'guest'\)\)\)/);
});
