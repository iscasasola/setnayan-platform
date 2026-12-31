import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INTAKE_MESSAGE, claimWaiting, dropWaiting, mergeIntake, type PageRead } from './paper-intake';
import { WAITING_KEY, waitingPapers } from './paper-intake-shared';
import { MAX_WAITING_PAPERS } from './paper-limits';
import { countCompleteRequiredSlots, verificationSubmitMissing } from './vendor-verification';

/** 📥 A file sent while the reader is away is kept, not counted, and read later without a second upload. */
const NOW = '2026-12-31T03:00:00.000Z';
const ctx = { nowIso: NOW, todayManila: '2026-12-31', key: 'lab' };
const unread = (r2Key: string, sha256 = r2Key, page: number | null = null): PageRead => ({ r2Key, page, sha256, fileProblem: null, model: null, qrTexts: [] });
const keys = (next: Record<string, unknown>) => waitingPapers(next[WAITING_KEY]).map((w) => w.r2_key);

test('1 · the reader is away: the file is kept and said so, never deleted, never counted', () => {
  const r = mergeIntake({}, [unread('a'), unread('b')], ctx);
  assert.deepEqual(keys(r.next), ['a', 'b']);
  assert.deepEqual(r.discard, []);
  assert.ok(r.reports.every((x) => x.outcome === 'reader_unavailable' && x.waiting && x.message === INTAKE_MESSAGE.readerDownKept && x.attempts === undefined));
  assert.equal(countCompleteRequiredSlots(r.next as never), 0);
  assert.deepEqual(verificationSubmitMissing({ uploads: r.next as never }), verificationSubmitMissing({ uploads: {} }));
  // Away again: still there, once.
  assert.deepEqual(keys(mergeIntake(r.next, [unread('a')], ctx).next), ['b', 'a']);
});

test('2 · once answered it waits no more, and what isn’t filed is deleted', () => {
  const { next } = mergeIntake({}, [unread('a'), unread('b')], ctx);
  const refused = mergeIntake(next, [{ ...unread('a'), fileProblem: 'This file is damaged.' }], ctx);
  assert.deepEqual(keys(refused.next), ['b']);
  assert.deepEqual(refused.discard, ['a']);
  // Not opened (no fingerprint) and the day's pages used say nothing about a file we hold: it stays.
  assert.deepEqual(keys(mergeIntake(next, [{ ...unread('a'), sha256: '', fileProblem: 'x' }], ctx).next).sort(), ['a', 'b']);
  const limit = mergeIntake(next, [{ ...unread('a'), skip: { outcome: 'daily_limit', message: 'x' } }], ctx);
  assert.deepEqual([keys(limit.next).sort(), limit.discard, limit.reports[0]!.message], [['a', 'b'], [], INTAKE_MESSAGE.dailyLimitKept]);
  // A new file at the day's limit is not kept, as before.
  assert.deepEqual(mergeIntake({}, [{ ...unread('n'), skip: { outcome: 'daily_limit', message: 'x' } }], ctx).discard, ['n']);
});

test('3 · the same file sent again replaces the waiting one; there is a ceiling', () => {
  const { next } = mergeIntake({}, [unread('a', 'print')], ctx);
  const again = mergeIntake(next, [unread('a2', 'print')], ctx);
  assert.deepEqual([keys(again.next), again.discard], [['a2'], ['a']]);
  const many = mergeIntake({}, Array.from({ length: MAX_WAITING_PAPERS + 1 }, (_, i) => unread(`f${i}`)), ctx);
  assert.equal(keys(many.next).length, MAX_WAITING_PAPERS);
  assert.deepEqual(many.discard, [`f${MAX_WAITING_PAPERS}`]);
  assert.equal(many.reports.at(-1)!.message, INTAKE_MESSAGE.readerDown);
});

test('4 · pressed twice, a file is read once', () => {
  const { next } = mergeIntake({}, [unread('a'), unread('b')], ctx);
  const first = claimWaiting(next, NOW, 4);
  assert.deepEqual([first.refs, first.busy], [['a', 'b'], false]);
  const second = claimWaiting(first.next, '2026-12-31T03:00:10.000Z', 4);
  assert.deepEqual([second.refs, second.busy], [[], true]);
  // A press that never came back lets go.
  assert.deepEqual(claimWaiting(first.next, '2026-12-31T03:02:00.000Z', 4).refs, ['a', 'b']);
  // …and one that came back unread lets go at once.
  assert.deepEqual(claimWaiting(mergeIntake(first.next, [unread('a'), unread('b')], ctx).next, '2026-12-31T03:00:20.000Z', 4).refs, ['a', 'b']);
  assert.deepEqual(claimWaiting({}, NOW, 4), { next: {}, refs: [], busy: false });
});

test('5 · removed one by one, and all of them when the papers are sent', () => {
  const { next } = mergeIntake({}, [unread('a'), unread('b')], ctx);
  const one = dropWaiting(next, 'a');
  assert.deepEqual([keys(one.next), one.gone], [['b'], ['a']]);
  assert.deepEqual(dropWaiting(next, 'somebody-elses'), { next, gone: [] });
  const sent = dropWaiting(next, null);
  assert.deepEqual([WAITING_KEY in sent.next, sent.gone], [false, ['a', 'b']]);
  // A PDF whose other page is filed keeps its file.
  assert.deepEqual(dropWaiting({ ...next, bir_2303: { r2_key: 'a', attempts: 0 } }, 'a').gone, []);
});

test('6 · the server decides which files wait, both send paths let them go, and the screen says kept', () => {
  const server = readFileSync('lib/paper-intake.server.ts', 'utf8');
  assert.match(server, /if \(args\.waiting\) \{[\s\S]*?claimWaiting\(cur, nowIso, MAX_FILES_PER_INTAKE\)[\s\S]*?refs = claim\.refs;/);
  assert.match(readFileSync('app/vendor-dashboard/shop/inline-docs-actions.ts', 'utf8'), /const unread = dropWaiting\(app\.doc_uploads, null\);/);
  assert.match(readFileSync('app/vendor-dashboard/branches/actions.ts', 'utf8'), /dropWaitingFiles\(branchId, vendorProfileId, null\)/);
  const place = readFileSync('app/vendor-dashboard/shop/_components/paper-upload-place.tsx', 'utf8');
  assert.match(place, /kept, not read yet/);
  assert.match(place, /Nothing to upload again/);
});
