/**
 * ⏳ NO PHOTO WAITS OR GOES IN SILENCE (27 Dec 2026). While photos wait on a phone the page says how many and that they are
 * only there; from the fifth day it names the day they are deleted; what was deleted is said once, with the reason; and a
 * sign-out asks first. The words and the rules are run here; the deletion itself is held by `replayer.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { asksBeforeLeaving, go } from '@/app/papic/_components/papic-waiting';
import { forgetLost, noteLost, readLost } from './lost';
import { SHOT_TTL_MS } from './schedule';
import { firstDeletedAt, leaveQuestion, lostWords, waitingLabel, waitingWhere } from './waiting';

const read = (f: string) => readFileSync(join(import.meta.dirname, '../..', f), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
/** Sunday 27 December 2026, 20:00 in Manila. */
const TAKEN = Date.parse('2026-12-27T20:00:00+08:00');
const shot = (o: Record<string, unknown> = {}) => ({ media: 'photo' as const, queuedAtMs: TAKEN, hold: null, keptReason: null, adopted: false, ...o });

test('how many wait, and where they are; from the fifth day the day they are deleted', () => {
  const two = [shot(), shot({ queuedAtMs: TAKEN + DAY })];
  assert.equal(waitingLabel(two), '2 photos waiting');
  assert.equal(waitingLabel([shot()]), '1 photo waiting');
  assert.equal(waitingLabel([shot({ media: 'clip' }), shot()]), '2 photos and videos waiting');
  for (const d of [0, 1, 3.9]) assert.deepEqual(waitingWhere(two, TAKEN + d * DAY), { words: 'Only on this phone', day: false });
  for (const d of [4, 6.9]) {
    const said = waitingWhere(two, TAKEN + d * DAY);
    assert.equal(said.day, true);
    assert.match(said.words, /^Deleted from this phone on Sunday, 3 January/);
  }
  assert.equal(waitingWhere(two, TAKEN + 8 * DAY).words, 'Deleted from this phone today', 'a day that has gone is not promised');
});

test('the day named is the day the queue really uses, and a photo that is kept is given none', () => {
  assert.equal(firstDeletedAt([shot({ queuedAtMs: TAKEN + DAY }), shot()]), TAKEN + SHOT_TTL_MS, 'the first one to go');
  for (const kept of [{ hold: 'kept' }, { keptReason: 'guest_capture_closed' }, { adopted: true }]) {
    assert.equal(firstDeletedAt([shot(kept)]), null);
    assert.equal(waitingWhere([shot(kept)], TAKEN + 30 * DAY).words, 'Only on this phone');
  }
  // Waiting for its own guest: that is forgotten when the page loads again, so its day is said.
  assert.equal(firstDeletedAt([shot({ hold: 'context' })]), TAKEN + SHOT_TTL_MS);
  assert.match(read('lib/papic-upload/replayer.ts'), /if \(!agesOut\(s\)\) continue;[\s\S]{0,260}> SHOT_TTL_MS\) void this\.drop/);
});

test('what was lost is told until it is read, with the reason — a refusal says only that it could not be added', () => {
  const store = new Map<string, string>();
  const g = globalThis as unknown as Record<string, unknown>;
  const before = g.window;
  let heard = 0;
  g.window = {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    dispatchEvent: () => void (heard += 1),
  };
  try {
    noteLost({ eventId: 'a', media: 'photo' }, 'blocked');
    noteLost({ eventId: 'a', media: 'photo' }, 'blocked');
    noteLost({ eventId: 'b', media: 'photo' }, 'expired');
    assert.equal(heard, 3);
    assert.equal(lostWords(readLost('a')), '2 photos couldn’t be added to this event.');
    assert.equal(lostWords(readLost('b')), '1 photo was deleted from this phone: it waited 7 days and could not be sent.');
    assert.doesNotMatch([...store.values()].join(), /block/i, 'the reason is written on the phone');
    noteLost({ eventId: 'b', media: 'clip' }, 'lost_on_phone');
    assert.equal(lostWords(readLost('b')), '1 photo was deleted from this phone: it waited 7 days and could not be sent. 1 video is gone: this phone cleared its storage before it was sent.');
    forgetLost('a');
    assert.deepEqual(readLost('a'), []);
    assert.equal(readLost('b').length, 2, 'reading one event’s note took another’s');
    store.set('setnayan.papic.lost.b', 'not json');
    assert.deepEqual(readLost('b'), []);
  } finally {
    g.window = before;
  }
  assert.match(read('lib/papic-upload/browser.ts'), /outcomes: \{ note: noteOutcome, read: readOutcome, lost: noteLost \}/);
});

test('every sign-out of this invitation asks first while photos wait, with the number', () => {
  const q = leaveQuestion([shot(), shot()], TAKEN + DAY);
  assert.equal(q.title, '2 photos are still waiting');
  assert.match(q.body, /only on this phone and not sent yet\. If you go on, they can only be sent when this invitation is opened here again, until Sunday, 3 January/);
  assert.doesNotMatch(leaveQuestion([shot({ keptReason: 'x' })], TAKEN).body, /until/);

  const form = (o: { action: string; asked?: string; whose?: boolean }) =>
    ({
      getAttribute: () => o.action,
      hasAttribute: (n: string) => n === 'data-sign-out' && o.asked !== undefined,
      dataset: { asked: o.asked },
      closest: () => (o.whose ? {} : null),
    }) as unknown as HTMLFormElement;
  assert.equal(asksBeforeLeaving(form({ action: '/ana-ben/sign-out' })), true, '“Not you?” and “Remove it from this browser”');
  assert.equal(asksBeforeLeaving(form({ action: '/ana/ana-ben/sign-out', asked: '1' })), true);
  assert.equal(asksBeforeLeaving(form({ action: '/ana-ben/sign-out', asked: '0' })), false, 'the button’s own question comes first');
  assert.equal(asksBeforeLeaving(form({ action: '/ana-ben/sign-out', whose: true })), false);
  assert.equal(asksBeforeLeaving(form({ action: '/ana-ben/open-as-pass' })), false);
  // Answered: the same press goes out once more, for every listener, and is not asked about again; the next one is.
  const g = globalThis as unknown as Record<string, unknown>;
  const had = g.HTMLFormElement;
  let sent = 0;
  g.HTMLFormElement = class { requestSubmit() { sent += 1; } };
  try {
    const f = form({ action: '/ana-ben/sign-out' });
    go(f);
    assert.deepEqual([sent, asksBeforeLeaving(f), asksBeforeLeaving(f)], [1, false, true]);
  } finally {
    g.HTMLFormElement = had;
  }
  const page = read('app/papic/_components/papic-waiting.tsx');
  // Heard on the window, before the reply sheet's own listener puts the unsent words away.
  assert.match(page, /e\.preventDefault\(\);\s*e\.stopImmediatePropagation\(\);/);
  assert.match(page, /window\.addEventListener\('submit', onSubmit, true\)/);
  // The forms it reads are the ones the pages draw.
  for (const f of ['not-you-switch', 'held-pass-line']) assert.match(read(`app/[slug]/_components/${f}.tsx`), /action=\{`\/\$\{slug\}\/sign-out`\}/, f);
  assert.match(read('app/[slug]/_components/sign-out-of-invitation.tsx'), /data-sign-out="" data-asked=\{asked \? '1' : '0'\}/);
  assert.match(read('app/[slug]/_components/whose-page.tsx'), /data-whose-page=\{mode\}/);
});

test('the piece that says it is loaded with the page, so it is on the phone with no signal — and one voice speaks at a time', () => {
  const sender = read('app/papic/_components/papic-sender.tsx');
  assert.match(sender, /void import\('\.\/papic-waiting'\)[\s\S]*?\}, \[\]\);/);
  assert.match(sender, /<Notes eventId=\{eventId\} sending=\{on\} \/>/);
  const line = read('app/papic/_components/papic-send-line.tsx');
  assert.match(line, /reason !== ORIGINAL_EXPIRED\) return null;/, 'a loss is said twice, one over the other');
});
