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
import { KEPT_REFUSALS, SHOT_TTL_MS, type QueuedShot } from './schedule';
import { SAVE_NEEDS_SIGNAL, firstDeletedAt, leaveQuestion, lostWords, notAdded, notAddedTitle, notAddedWhy, onlyHere, waitingLabel, waitingWhere } from './waiting';

const read = (f: string) => readFileSync(join(import.meta.dirname, '../..', f), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
/** Sunday 27 December 2026, 20:00 in Manila. */
const TAKEN = Date.parse('2026-12-27T20:00:00+08:00');
const shot = (o: Record<string, unknown> = {}) => ({ media: 'photo' as const, queuedAtMs: TAKEN, hold: null, keptReason: null, adopted: false, tiers: { thumb: {}, display: {} }, settled: {}, ...o }) as unknown as QueuedShot;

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

test('a photo the event refused does not "wait": it couldn’t be added, with the reason — one that may still go does', () => {
  const shut = shot({ keptReason: 'guest_capture_closed' });
  assert.equal(notAdded(shut), true);
  assert.equal(notAddedTitle([shut, shut]), '2 photos couldn’t be added');
  assert.equal(notAddedWhy([shut, shut]), 'They were taken outside the hours this event takes photos. They are only on this phone.');
  assert.equal(notAddedWhy([shot({ keptReason: 'event_put_away' })]), 'The hosts have put this event away. It is only on this phone.');
  // Two reasons are not both true of all; a guest whose pass is gone is told no reason.
  assert.equal(notAddedWhy([shut, shot({ keptReason: 'event_put_away' })]), 'They are only on this phone.');
  assert.equal(notAddedWhy([shot({ keptReason: 'invalid_guest' })]), 'It is only on this phone.');
  // A tap or a payment still lets these in; and one that got in after all was added.
  for (const r of [null, 'terms_required', 'awaiting_payment', 'event_photo_limit', 'supplier_storage_full']) assert.equal(notAdded(shot({ keptReason: r })), false, String(r));
  assert.equal(notAdded(shot({ keptReason: 'guest_capture_closed', settled: { record: true } })), false);
  // Every reason named is one the queue really keeps.
  const named = [...read('lib/papic-upload/waiting.ts').match(/const NOT_ADDED[\s\S]*?\n\};/)![0].matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]!);
  assert.ok(named.length > 10);
  assert.deepEqual(named.filter((r) => !KEPT_REFUSALS.has(r)), []);
});

test('Save and Remove are offered only where the page speaks for whoever took them, and Remove asks first', () => {
  const line = read('app/papic/_components/papic-send-line.tsx');
  assert.match(line, /waiting\.filter\(\(s\) => notAdded\(s\) && papicUploader\(\)\.canSend\(s\)\)/);
  assert.match(line, /refused\.length === waiting\.length\) return <PapicNotAdded shots=\{refused\} \/>/);
  const quiet = read('app/papic/_components/papic-waiting.tsx');
  assert.doesNotMatch(quiet, /PapicNotAdded|removeKept/);
  // No signal: no buttons, and the page says when saving comes back.
  assert.match(quiet, /notAddedWhy\(refused\)\} \$\{SAVE_NEEDS_SIGNAL\}/);
  assert.match(SAVE_NEEDS_SIGNAL, /With signal/);
  // Not this page's to send: how many and where, and not a word on whose or why.
  assert.deepEqual(onlyHere([shot({ keptReason: 'invalid_guest' }), shot()]), { head: '2 photos', line: 'Only on this phone' });
  assert.match(line, /\{notOurs \? \(\s*notOurs\.head\s*\) : \(\s*<InfoTip/);
  const panel = read('app/papic/_components/papic-not-added.tsx');
  assert.match(panel, /onClick=\{\(\) => setAsking\(true\)\}[^>]*>\s*Remove/);
  assert.equal(panel.split('removeKeptShots(').length, 2, 'a second way to remove them');
  assert.match(panel, /onConfirm=\{\(\) => \{\s*setAsking\(false\);\s*void removeKeptShots\(/);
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
  assert.equal(q.title, '2 photos are only on this phone');
  assert.match(q.body, /^They are not sent yet\. If you go on, they can only be sent when this invitation is opened here again, until Sunday, 3 January/);
  // One the event refused is only here too: it counts, and is never said to be on its way.
  const shut = shot({ keptReason: 'guest_capture_closed' });
  assert.deepEqual(leaveQuestion([shut], TAKEN), { title: '1 photo is only on this phone', body: 'It couldn’t be added to this event. If you go on, it can only be saved when this invitation is opened here again.' });
  const both = leaveQuestion([shut, shut, shot()], TAKEN);
  assert.equal(both.title, '3 photos are only on this phone');
  assert.match(both.body, /^1 photo is not sent yet, and 2 photos couldn’t be added\. If you go on, they can only be sent or saved /);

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
