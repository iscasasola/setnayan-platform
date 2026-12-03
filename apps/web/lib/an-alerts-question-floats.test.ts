/**
 * an-alerts-question-floats.test.ts — AN ALERTS QUESTION FLOATS, ONE CARD AT A TIME (owner approved 3 Dec 2026, corpus
 * `prototypes/floating_notice_card_2026-12-03/`).
 *
 * Live fault (owner, prod 3d14e6e, desktop ~2000 px, Guests › Seats while editing): "Get a notice on this phone when
 * guests reply? · Yes · Not now" was a row in Guests' top slot, half hidden under the pinned row on Seats (the plan's
 * surface is lifted to the bar, the slot was not) and, on the List, it pushed the counts and the list down and let them
 * jump back. The owner approved the cure: the question is never in the page — it floats.
 *
 *   1 · the rule: `arrange` never puts an ask in the top, the end or the tray — it floats;
 *   2 · the three alerts questions (#21 couple, #2 supplier, #33 guest) register through `<Notice ask>` (the store
 *       decides), never `InlineNotice` (in place), and their Yes is the card's ONE filled main;
 *   3 · `<Notice>` draws an ask itself, floating — portalled to <body> at the floating place, the first ask only — and
 *       the page's slots draw only the top and the end;
 *   4 · one floating card at a time: the update card, then a toast, then a question (`floatingSpotHolder`, every case),
 *       and the question waits under a sheet, while the page holds it and while a text box has focus;
 *   5 · Guests › Seats while editing holds it until Done;
 *   6 · where it rests: the Pop layer, 16 px above whatever is pinned at the bottom on a phone, bottom-right 400 px on a
 *       desk, above a floating thumb row there too.
 *   7 · #41 (the Papic app) and #34 (the booth rating) stay in their pages.
 *
 * SABOTAGE (each seen red, then restored): the `!isAsk(n)` filter dropped from `arrange` (1 red) · #33 back to
 * `<InlineNotice` (2 red) · `return null` for an ask in `<Notice>` (3 red) · the `if (s.toast)` line removed (4 red) ·
 * `data-floating-ask-wait` dropped from Guests (5 red) · `width: 400px` → 640 (6 red).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { arrange, floatingSpotHolder, isAsk, type FloatingSpot, type NoticeFacts } from '@/lib/notices';
import { floorLiftPx } from '@/app/_components/notices/floating-spot';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const code = (rel: string) => stripComments(read(rel));

const ASKS = {
  '#21 couple · Guests': 'app/dashboard/[eventId]/guests/_components/reply-push-ask.tsx',
  '#2 supplier · Today': 'app/vendor-dashboard/_components/push-notification-registrar.tsx',
  '#33 guest · Seat Pass': 'app/[slug]/seat/_components/guest-push-prompt.tsx',
};

test('1 · an ask is never placed in the page — it floats, whatever else waits and whatever slots the page has', () => {
  const ask: NoticeFacts = { key: 'ask', kind: 'todo', ask: true };
  const others: NoticeFacts[] = [
    { key: 'live', kind: 'live' },
    { key: 'news', kind: 'news', at: 1 },
    { key: 'todo', kind: 'todo' },
    { key: 'offer', kind: 'offer' },
  ];
  for (let mask = 0; mask < 1 << others.length; mask++) {
    const open = [ask, ...others.filter((_, i) => mask & (1 << i))];
    for (const hasTop of [true, false]) {
      for (const hasEnd of [true, false]) {
        for (const guest of [true, false]) {
          const a = arrange(open, { hasTop, hasEnd, guest });
          assert.ok(![...a.top, ...a.end, ...a.more].some(isAsk), `an ask was placed in the page (${open.map((n) => n.key)})`);
          assert.deepEqual(a.float, [ask]);
        }
      }
    }
  }
});

test('2 · the three alerts questions register through <Notice ask> and their Yes is the one filled main', () => {
  for (const [row, rel] of Object.entries(ASKS)) {
    const src = code(rel);
    assert.match(src, /<Notice\s[^>]*?\bkind="todo"\s+ask\b/, `${row}: not a <Notice kind="todo" ask> — it would not float`);
    assert.doesNotMatch(src, /<InlineNotice\b/, `${row}: drawn in place (InlineNotice) — it would sit in the page`);
    assert.match(src, /<ActionButton\s+tone="brand"\s+main\b/, `${row}: its Yes is not the filled main`);
    assert.doesNotMatch(src, /NOTICE_ACTION/, `${row}: an outlined pill is back as its Yes`);
  }
});

test('3 · <Notice> draws an ask floating, portalled to <body>; the page slots draw only the top and the end', () => {
  const src = code('app/_components/notices/notices.tsx');
  assert.match(src, /return kind === 'todo' && ask \? <FloatingAsk id=\{id\} \/> : null;/, 'an ask is not drawn by its own floating card');
  // The door: the card's own chunk loads only in the browser, only while this ask is the first one waiting — so no
  // server render and no page's first load carries the card, its stylesheet or its watchers.
  const door = src.slice(src.indexOf('function FloatingAsk('), src.indexOf('// ── the one look'));
  assert.match(src, /const FloatingAskCard = lazy\(\(\) => import\('\.\/floating-ask'\)\);/, 'the card is not its own chunk');
  assert.match(door, /const mine = arranged\(s\)\.float\[0\]\?\.id === id;/, 'the door opens for an ask that is not the first');
  assert.match(door, /if \(!hydrated \|\| !mine\) return null;/, 'the card loads in a server render or for a second ask');
  assert.doesNotMatch(src, /from '\.\/floating-spot'|floating-card\.module\.css|from '\.\/floating-ask'/, 'the card is in the first load again');
  const fn = code('app/_components/notices/floating-ask.tsx');
  assert.match(fn, /const entry = arranged\(s\)\.float\[0\];/, 'the card does not take the FIRST ask only');
  assert.match(fn, /const mine = entry\?\.id === id;/);
  assert.match(fn, /useFloatingSpotFree\(mine && settled\)/, 'the card does not wait for the floating spot');
  assert.match(fn, /createPortal\(\s*<div data-app-chrome="" data-floating-ask=\{entry\.key\} className=\{`\$\{card\.askPlace\} z-sn-pop`\}[^>]*>/, 'not portalled at the floating place, on the Pop layer');
  assert.match(fn, /document\.body/);
  const slot = src.slice(src.indexOf('export function NoticeSlot('), src.indexOf('/** What the bell lists'));
  assert.match(slot, /const lines = place === 'top' \? a\.top : a\.end;/, 'a page slot draws something other than the top and the end');
  assert.doesNotMatch(slot, /\.float\b/, 'a page slot draws a floating ask');
});

test('4 · one floating card at a time — update card, then toast, then question; never two', () => {
  const names: (keyof FloatingSpot)[] = ['updateCard', 'toast', 'question', 'covered', 'held', 'typing'];
  for (let mask = 0; mask < 1 << names.length; mask++) {
    const s = Object.fromEntries(names.map((n, i) => [n, Boolean(mask & (1 << i))])) as FloatingSpot;
    const who = floatingSpotHolder(s);
    const expected = s.updateCard ? 'update' : s.toast ? 'toast' : s.question && !s.covered && !s.held && !s.typing ? 'question' : null;
    assert.equal(who, expected, JSON.stringify(s));
  }
  const spot = code('app/_components/notices/floating-spot.ts');
  assert.match(spot, /updateCard: document\.querySelector\(UPDATE_CARD_UP\) !== null/);
  assert.match(spot, /toast: document\.querySelector\(TOAST_UP\) !== null/);
  assert.match(spot, /covered: coveredNow\(\)/);
  assert.match(spot, /held: document\.querySelector\(ASK_WAIT\) !== null/);
  assert.match(spot, /typing: typingNow\(\)/);
  assert.match(spot, /setFree\(holder === 'question'\)/);
  // The marks it reads are the ones the update card and the toasts really carry.
  assert.match(code('app/_components/stale-tab-notice.tsx'), /data-stale-tab-notice=""/);
  assert.match(code('app/_components/notices/inline-notice.tsx'), /data-inline-notice=""/);
  assert.match(code('app/_components/toast/toast-provider.tsx'), /data-toast=\{variant\}/);
  assert.match(code('app/_components/toast/peek-toast.tsx'), /data-peek-toast=\{/);
});

test('5 · Guests › Seats while editing holds the question until Done', () => {
  assert.match(
    code('app/dashboard/[eventId]/guests/_components/guests-screen.tsx'),
    /data-floating-ask-wait=\{editingSeats \? '' : undefined\}/,
    'the question could arrive over the plan while editing',
  );
});

test('6 · where it rests: Pop layer, above the bottom bar or a thumb row; bottom-right, 400 px, from 1024', () => {
  const css = stripComments(read('app/_components/notices/floating-card.module.css'));
  const base = /\.askPlace \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(base, /position: fixed;/);
  assert.doesNotMatch(base, /z-index/, 'a second z for the place — the layer is the `z-sn-pop` class on it (test 3)');
  assert.match(base, /bottom: max\(\s*calc\(var\(--sn-bottomdock-h, calc\(env\(safe-area-inset-bottom\) \+ 64px\)\) \+ 16px\),\s*var\(--sn-ask-lift, 0px\)\s*\);/, 'a phone: not 16 px above the bottom bar / the thumb row');
  const desk = /@media \(min-width: 1024px\) \{\s*\.askPlace \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(desk, /width: 400px;/);
  assert.match(desk, /right: max\(32px, var\(--sn-safe-r, 0px\)\);/);
  assert.match(desk, /bottom: max\(calc\(24px \+ env\(safe-area-inset-bottom\)\), var\(--sn-ask-lift, 0px\)\);/);
  // The lift is measured off the rows in the LOWER half only: a row in the pinned top row (Guests › List from 1024) is
  // not at the foot; a seat plan's corner rounds and a phone's search row are.
  assert.equal(floorLiftPx([{ top: 69, width: 900, height: 44 }], 1000), 0, 'a row in the top row lifted the card');
  assert.equal(floorLiftPx([{ top: 922, width: 300, height: 56 }], 1000), 94, 'the card does not clear a row at the foot');
  assert.equal(floorLiftPx([{ top: 922, width: 0, height: 0 }], 1000), 0, 'a hidden row lifted the card');
  assert.equal(floorLiftPx([{ top: 700, width: 300, height: 56 }, { top: 900, width: 300, height: 56 }], 844), 160);
  assert.match(code('app/_components/notices/floating-ask.tsx'), /style=\{\{ \['--sn-ask-lift' as string\]: `\$\{lift\}px` \}\}/);
  const globals = read('app/globals.css');
  const z = (n: string) => Number(new RegExp(`--sn-z-${n}:\\s*(\\d+);`).exec(globals)?.[1]);
  assert.ok(z('pop') > z('nav') && z('pop') < z('modal'), 'Pop is no longer above the bars and under the sheets');
});

test('7 · #41 the Papic app and #34 the booth rating stay in their pages', () => {
  assert.match(code('app/papic/join/[token]/_components/app-install-banner.tsx'), /<InlineNotice\b/);
  assert.match(code('app/[slug]/_components/scan-review-ask.tsx'), /<InlineNotice\b/);
});
