/**
 * lib/untrue-lines-stay-gone.test.ts: eight lines the owner struck on 8 Dec 2026
 * (Phase 8 layout questions Q6, Q23, Q24, Q36, Q37, Q40, Q44, Q47; PR #8892's
 * index.html question list) must not come back.
 *
 * Each was a promise nothing stands behind, or a word that said something untrue:
 *
 *   Q6  · "Our team reviews every report within 24 hours."  A speed promise (brand.md, claim 6).
 *         "Couples are told to report…"                     Every host is meant, not only couples.
 *   Q23 · The tour's Maria & Jose wedding showed a FIXED day (12 Dec 2026), which slides into the
 *         past. The tour reads the same rolling day as /sample (`sampleEventDate`).
 *   Q24 · "Walk through a real wedding"                     It leads to a sample.
 *   Q36 · The "Web V1" pill and the "Build state … streaming infrastructure comes online" line on
 *         the page that sells Live Watch: they tell a buyer the product is unfinished.
 *         Second owner call, 10 Dec 2026 ("ONE ORANGE PER SCREEN" day): the same "Web V1" pill
 *         leaves the Event services poster card (`plan-budget-accordion.tsx`, `InAppServiceCard`).
 *   Q37 · Live Watch fine print "no refunds … becomes Papic credits for this event": a money
 *         promise with no ruling behind it on that page.
 *   Q40 · The retired Music Maker chip on the Alaala page (held in lib/alaala-chip-keys.test.ts).
 *   Q44 · "Physical X-mark floor sticker (… vinyl, shipped …)" on the retired Video booth template.
 *   Q47 · Refer a couple: "Your perk is on its way" / "You both received a perk" name no perk.
 *
 * A source read, not an import: these are server components that pull in `next/*` and Supabase,
 * which the node runner cannot load. Paths with `[eventId]` are joined, never globbed.
 *
 * 🛡 Mutation-checked: putting any one line back turns its test red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WEB = process.cwd();
const read = (...parts: string[]) => readFileSync(join(WEB, ...parts), 'utf8');

const CHAT_MENU = ['app', '_components', 'chat-thread-menu.tsx'];
const CHAT_PRIVACY = ['app', '_components', 'chat-privacy-notice.tsx'];
const EXPLORE_HERO = ['app', '(shell)', 'explore', '_components', 'explore-search-hero.tsx'];
const LIVE_WATCH = ['app', 'dashboard', '[eventId]', 'studio', 'live-studio-control', 'page.tsx'];
const BOOTH_TEMPLATE = ['app', 'dashboard', '[eventId]', 'studio', 'patiktok', '[templateId]', 'page.tsx'];
const REFER = ['app', 'dashboard', '[eventId]', 'refer', 'page.tsx'];
const TOUR_SAMPLE = ['app', 'tour', '_lib', 'sample-event.ts'];
const SERVICE_POSTER = ['app', 'dashboard', '[eventId]', 'vendors', '_components', 'plan-budget-accordion.tsx'];

test('Q6: a report is reviewed, with no promised speed', () => {
  const src = read(...CHAT_MENU);
  assert.match(src, /Our team reviews every report\./, 'the report sheet still says a person reviews it');
  assert.doesNotMatch(src, /reviews every report within/i, 'no time promise on the report sheet');
});

test('Q6: the supplier is told that hosts report, not only couples', () => {
  const src = read(...CHAT_PRIVACY);
  assert.match(src, /Hosts are told to report a supplier who asks for these\./);
  assert.doesNotMatch(src, /Couples are told to report/);
});

test('Q24: the Explore door calls the sample a sample', () => {
  const src = read(...EXPLORE_HERO);
  assert.match(src, /Walk through a sample wedding/);
  assert.doesNotMatch(src, /Walk through a real wedding/i);
});

test('Q36: the page that sells Live Watch shows no build-state pill or line', () => {
  const src = read(...LIVE_WATCH);
  assert.doesNotMatch(src, /Web V1/, 'no "Web V1" pill beside the buy button');
  assert.doesNotMatch(src, /Build state/i);
  assert.doesNotMatch(src, /streaming infrastructure comes online/i);
});

test('Q36 (10 Dec): the Event services poster card shows no "Web V1" pill', () => {
  const src = read(...SERVICE_POSTER);
  // Anti-vacuity: the poster card and its one honest pill are still drawn here.
  assert.match(src, /function InAppServiceCard\(/, 'the poster card moved: point this guard at it');
  assert.match(src, /className="svc-pill" data-coming-soon>Coming soon</, 'the not-out-yet pill is gone too');
  assert.doesNotMatch(src, /Web V1/i, 'no "Web V1" pill on the Event services poster card');
  assert.doesNotMatch(src, /status === 'web_v1' \?/, 'no pill drawn for a web_v1 service');
});

test('Q37: the Live Watch fine print makes no refund or credit promise', () => {
  const src = read(...LIVE_WATCH);
  assert.doesNotMatch(src, /no refunds/i);
  assert.doesNotMatch(src, /becomes Papic credits/i);
  // The fine print itself stays: the price is confirmed before payment.
  assert.match(src, /we confirm price before payment/);
});

test('Q44: the retired Video booth template promises no shipped floor sticker', () => {
  const src = read(...BOOTH_TEMPLATE);
  assert.doesNotMatch(src, /<li>[^<]*floor sticker/i);
  assert.doesNotMatch(src, /shipped 3[–-]5 days/);
});

test('Q47: Refer a couple names no perk, only what happened', () => {
  const src = read(...REFER);
  assert.doesNotMatch(src, /perk is on its way/i);
  assert.doesNotMatch(src, /received a perk/i);
  const copy = src.slice(src.indexOf('const STATUS_COPY'), src.indexOf('export default'));
  assert.ok(copy.length > 0, 'could not find STATUS_COPY on the Refer page: update this test');
  assert.doesNotMatch(copy, /\bperk\b|\breward\b|\bvoucher\b|\bdiscount\b/i, 'a status line promises a reward');
});

test('Q23: the tour shows the rolling sample day, never the stored one', () => {
  const src = read(...TOUR_SAMPLE);
  assert.match(
    src,
    /import \{ sampleEventDate \} from '@\/lib\/sample-event\/date'/,
    'the tour reuses the ONE rolling-date rule /sample uses, never a second copy',
  );
  assert.match(
    src,
    /return \{ \.\.\.data, event_date: sampleEventDate\(new Date\(\)\) \}/,
    'the one sample read replaces the stored event_date with the rolling day',
  );
  // Read-time only: the tour never writes the sample row.
  assert.doesNotMatch(src, /\.(update|upsert|insert)\(/);
});

test('Q23: the rolling day is always ahead, so the tour never describes a past wedding', async () => {
  const { sampleEventDate, sampleToday } = await import('./sample-event/date');
  for (const iso of ['2026-12-08T00:00:00Z', '2026-12-13T12:00:00Z', '2027-06-30T23:00:00Z']) {
    const now = new Date(iso);
    const day = sampleEventDate(now);
    assert.ok(day > sampleToday(now), `on ${iso} the sample wedding (${day}) is still ahead`);
    assert.notEqual(day, '2026-12-12', 'never the old fixed day');
  }
});
