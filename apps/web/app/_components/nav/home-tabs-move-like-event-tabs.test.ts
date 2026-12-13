/**
 * home-tabs-move-like-event-tabs.test.ts — THE ACCOUNT HOME's TABS MOVE AS THE EVENT DASHBOARD's DO, ON ONE MECHANISM
 * (owner 10 Dec 2026: *"on user home dashboard, the pages did not make the same transition as the events dashboard"*).
 *
 * Home's Events · People · Memories are ONE page, `/dashboard?seg=…`. `NavSlideController` let any press that kept the
 * path through as a plain link (`if (url.pathname === location.pathname) return`), so Home never got the bar's slide,
 * and its body played a motion of its own instead: `SlideIn`, a 28 px slide-and-fade from the section's side
 * (`home-seg-in`). The event dashboard's pages slide under the bar and arrive in the one `PageEnter`.
 *
 * Now both take the SAME pieces:
 *   · the press: `NavSlideController` slides any tab that changes the page OR only its query (`tabMove`);
 *   · the arrival: the event template's `PageEnter`, and Home's `HomeSegBody`, which is a `PageEnter` keyed by section.
 *     A query move has no new pathname to wait for, so the slide waits for that `PageEnter` to mount
 *     (`whenNextPageMounts`), under the same hold;
 *   · the bar: `AccountBottomNav` is the shared `BottomNav`, whose ink follows the pill (the-tab-ink-follows-the-pill).
 * `?seg=` addresses, deep links, Back and the bar's scroll memory are untouched (the bar's own `go`, tab-memory.ts).
 *
 * 🛡 SABOTAGE (each seen RED, 10 Dec 2026, then restored): origin/main's `nav-slide-controller.tsx` · origin/main's
 * `home-segment-bar.tsx` · `notePageMounted()` dropped from `PageEnter` · `tabMove` answering null for a query move.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { tabMove } from '@/lib/nav-slide';
import { notePageMounted, whenNextPageMounts } from '@/lib/page-arrival';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const controller = read('app/_components/nav/nav-slide-controller.tsx');
const pageEnter = read('components/page-enter.tsx');
const homeBar = read('app/dashboard/(launcher)/_components/home-segment-bar.tsx');
const homeCss = read('app/dashboard/(launcher)/_components/home-profile.module.css');
const accountBar = read('app/dashboard/(launcher)/_components/account-bottom-nav.tsx');
const eventTemplate = read('app/dashboard/[eventId]/template.tsx');

test('a bar press that changes only the query is a move; the address you are on is not', () => {
  const home = { pathname: '/dashboard', search: '?hub=1' };
  assert.equal(tabMove(home, { pathname: '/dashboard', search: '?seg=people' }), 'query');
  assert.equal(tabMove({ pathname: '/dashboard', search: '?seg=people' }, { pathname: '/dashboard', search: '?seg=memories' }), 'query');
  assert.equal(tabMove(home, { pathname: '/', search: '?discover=1' }), 'path');
  assert.equal(tabMove({ pathname: '/dashboard/e1', search: '' }, { pathname: '/dashboard/e1/guests', search: '' }), 'path');
  assert.equal(tabMove(home, { pathname: '/dashboard', search: '?hub=1' }), null);
});

test('the slide takes every move, and a query move lands when its PageEnter mounts', async () => {
  assert.match(controller, /const move = tabMove\(location, url\);\s*if \(!move\) return;/, 'the press is read by tabMove');
  assert.doesNotMatch(controller, /\bif \(url\.pathname === location\.pathname\) return;/, 'a press that keeps the path is let through unslid');
  assert.match(controller, /move === 'query'[\s\S]{0,80}whenNextPageMounts\(\)/, 'a query move waits for the arriving PageEnter');
  assert.match(pageEnter, /notePageMounted\(\);/, 'PageEnter reports its mount');

  let landed = false;
  const wait = whenNextPageMounts().then(() => (landed = true));
  await Promise.resolve();
  assert.equal(landed, false, 'it waits for a mount');
  notePageMounted();
  await wait;
  assert.equal(landed, true);
});

test('Home and the event dashboard arrive in the same wrapper, and Home plays no motion of its own', () => {
  assert.match(eventTemplate, /<PageEnter[\s>]/, 'the event pages arrive in PageEnter');
  assert.match(homeBar, /<PageEnter key=\{seg\}/, "Home's section arrives in PageEnter, one per section");
  assert.doesNotMatch(homeBar, /SlideIn|data-dir=|sessionStorage/, "Home's body keeps its own slide");
  assert.doesNotMatch(homeCss, /home-seg-in|@keyframes home-seg/, "Home's own keyframes are back");
});

test("Home's bar is the shared BottomNav, so its ink follows the pill", () => {
  assert.match(accountBar, /<BottomNav /);
  assert.match(read('app/_components/nav/bottom-nav.tsx'), /TAB_INK_FOLLOWS_PILL/);
});
