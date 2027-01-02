/**
 * guests-notices-sit-under-the-pinned-row.test.ts — ON GUESTS, A NOTICE IS DRAWN UNDER THE PINNED ROW, NEVER UNDER IT.
 *
 * Owner's phone, 2 Dec 2026 (dark, the live Guests tab): an orphan "Yes · Not now" sat under the toolbar with no
 * question, the row's hairline cutting the top of "Yes", then a big empty gap. The reply ask ("Get a notice on this
 * phone when guests reply?") was drawn by the layout's top slot ABOVE the page — and Guests pins its first row FIXED
 * under the bar from the first paint, keeping its height in the flow with a holder. The fixed row covered the
 * question; the holder was the gap.
 *
 *   1 · the event layout's top slot is `EventNoticeTop`, which stands down on `/dashboard/<id>/guests` only;
 *   2 · Guests draws its own top slot, AFTER its pinned block's holder (so in the flow under the pinned row);
 *   3 · one top slot per page: nowhere else under the event pages stands a second one.
 *
 * SABOTAGE (each seen red, then restored): put `<NoticeSlot place="top"` back in the layout (1 red) · moved the
 * Guests slot above `data-guests-stick-hold` (2 red) · widened the stand-down regex to every page (1 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const EVENT = join(process.cwd(), 'app', 'dashboard', '[eventId]');
const LAYOUT = stripComments(readFileSync(join(EVENT, 'layout.tsx'), 'utf8'));
const TOP = stripComments(readFileSync(join(EVENT, '_components', 'event-notice-top.tsx'), 'utf8'));
const SCREEN = stripComments(readFileSync(join(EVENT, 'guests', '_components', 'guests-screen.tsx'), 'utf8'));

test('1 · the layout top slot is EventNoticeTop, and it stands down on Guests only', () => {
  assert.match(LAYOUT, /<EventNoticeTop\s*\/>/, 'the event layout draws its top notices through EventNoticeTop');
  assert.doesNotMatch(LAYOUT, /<NoticeSlot\s+place="top"/, 'a bare top slot in the layout would draw over Guests again');
  const re = /\/\^\\\/dashboard\\\/\[\^\/\]\+\\\/guests\\\/\?\$\//;
  assert.match(TOP, re, 'the stand-down matches /dashboard/<id>/guests exactly');
  assert.match(TOP, /return <NoticeSlot place="top"/, 'every other event page keeps its top slot');
  // The regex, run: Guests stands down; its sub-pages and every other page keep the layout slot.
  const stand = /^\/dashboard\/[^/]+\/guests\/?$/;
  assert.ok(stand.test('/dashboard/abc/guests'));
  for (const p of ['/dashboard/abc', '/dashboard/abc/vendors', '/dashboard/abc/guests/invite', '/dashboard/abc/memories']) {
    assert.ok(!stand.test(p), `${p} keeps the layout's top slot`);
  }
});

test('2 · Guests draws its own top slot after the pinned block’s holder', () => {
  const hold = SCREEN.indexOf('data-guests-stick-hold');
  const own = SCREEN.indexOf('data-guests-notice-top');
  assert.ok(hold > 0 && own > 0, 'both markers are present — this guard is blind otherwise');
  assert.ok(own > hold, 'the slot is in the flow under the pinned row, never above it');
  const after = SCREEN.slice(own, own + 200);
  assert.match(after, /<NoticeSlot place="top"/, 'the marker wraps the page’s own top slot');
});

test('3 · one top slot per event page: Guests is the only page that draws its own', () => {
  const count = (SCREEN.match(/<NoticeSlot place="top"/g) ?? []).length;
  assert.equal(count, 1, 'Guests draws exactly one top slot');
});

test('4 · the full-screen plan has no line above it: its foot stays on the screen', () => {
  assert.match(SCREEN, /\{fullView \? null : \(\s*<div data-guests-notice-top="">/);
});

test('5 · a plan that is not shared says so under the pinned row, never behind it', () => {
  assert.match(readFileSync('app/dashboard/[eventId]/_components/not-shared-with-you.tsx', 'utf8'), /<section [^>]*data-not-shared=""/);
  assert.match(
    readFileSync('app/dashboard/[eventId]/guests/_components/guests-screen.module.css', 'utf8'),
    /\.fullSurface > \[data-not-shared\] \{\s*padding: calc\(var\(--gs-stick-h, 60px\) \+ 12px\) 16px 16px;/,
  );
});
