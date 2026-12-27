/**
 * 🔒 SAVE TO PHOTOS (owner 14 Dec 2026: "Papic photos don't land in the guest's own phone Photos app").
 *
 * Pins, by running them: the share sheet gets FILES (`navigator.share({ files })` after `canShare({ files })`); a
 * browser that cannot share files downloads each one; a closed sheet is `dismissed` (silent) and a tap that ran out is
 * `expired` (files kept); the batches stop at SAVE_BATCH_FILES / SAVE_BATCH_BYTES; the names; and that a sheet's own
 * `blob:` thumbnail is never a save source. Then, by source, that My shots draws the one button and that the button
 * shares inside the tap (the files are gathered as the sheet opens).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { shareFilesOrDownload } from './save-to-device';
import {
  SAVE_BATCH_BYTES,
  SAVE_BATCH_FILES,
  eventFileSlug,
  SAVE_AT_ONCE,
  fillBatch,
  fitsInBatch,
  saveButtonLabel,
  saveFileName,
  savedWords,
  servedSourceOf,
  shotNumber,
} from './papic-save-to-photos';

const WEB = process.cwd().endsWith('/apps/web') ? process.cwd() : join(process.cwd(), 'apps', 'web');
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');

type Nav = { share?: (d: { files: File[] }) => Promise<void>; canShare?: (d: { files: File[] }) => boolean };

function withBrowser<T>(nav: Nav, run: (clicked: string[]) => Promise<T>): Promise<T> {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = { navigator: g.navigator, document: g.document, createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
  const clicked: string[] = [];
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
  g.document = {
    createElement: () => {
      const a = { href: '', download: '', click: () => clicked.push(a.download), remove: () => {} };
      return a;
    },
    body: { appendChild: () => {} },
  };
  URL.createObjectURL = () => 'blob:test';
  URL.revokeObjectURL = () => {};
  return run(clicked).finally(() => {
    Object.defineProperty(globalThis, 'navigator', { value: saved.navigator, configurable: true, writable: true });
    g.document = saved.document;
    URL.createObjectURL = saved.createObjectURL;
    URL.revokeObjectURL = saved.revokeObjectURL;
  });
}

const files = () => [new File(['a'], 'setnayan-x-1.jpg', { type: 'image/jpeg' }), new File(['b'], 'setnayan-x-2.mp4', { type: 'video/mp4' })];

test('the share sheet gets the File objects, asked first with canShare({ files })', async () => {
  let asked: unknown = null;
  let shared: unknown = null;
  const r = await withBrowser(
    {
      canShare: (d) => ((asked = d), true),
      share: async (d) => {
        shared = d;
      },
    },
    async (clicked) => {
      const out = await shareFilesOrDownload(files());
      assert.deepEqual(clicked, [], 'nothing downloads when the phone can share');
      return out;
    },
  );
  assert.equal(r, 'shared');
  assert.ok(Array.isArray((asked as { files: File[] }).files));
  const got = (shared as { files: File[] }).files;
  assert.equal(got.length, 2);
  assert.ok(got.every((f) => f instanceof File));
  assert.deepEqual(got.map((f) => f.name), ['setnayan-x-1.jpg', 'setnayan-x-2.mp4']);
});

test('where files cannot be shared (a computer, an old browser) each file downloads', async () => {
  await withBrowser({ canShare: () => false, share: async () => assert.fail('never shared') }, async (clicked) => {
    assert.equal(await shareFilesOrDownload(files()), 'downloaded');
    assert.deepEqual(clicked, ['setnayan-x-1.jpg', 'setnayan-x-2.mp4']);
  });
  await withBrowser({}, async (clicked) => {
    assert.equal(await shareFilesOrDownload(files()), 'downloaded');
    assert.equal(clicked.length, 2);
  });
});

test('a closed share sheet is dismissed, a tap that ran out is expired, anything else failed — never a download', async () => {
  const refuse = (name: string): Nav => ({
    canShare: () => true,
    share: async () => {
      throw new DOMException('no', name);
    },
  });
  for (const [name, want] of [
    ['AbortError', 'dismissed'],
    ['NotAllowedError', 'expired'],
    ['DataError', 'failed'],
  ] as const) {
    await withBrowser(refuse(name), async (clicked) => {
      assert.equal(await shareFilesOrDownload(files()), want);
      assert.deepEqual(clicked, [], `${name} never falls back to downloads on a phone`);
    });
  }
  assert.equal(await shareFilesOrDownload([]), 'failed');
});

test('batches: at most SAVE_BATCH_FILES files and SAVE_BATCH_BYTES per tap; one large file still goes alone', () => {
  assert.equal(SAVE_BATCH_FILES, 20);
  assert.equal(SAVE_BATCH_BYTES, 100 * 1024 * 1024);
  // Twenty-five 1 MB photos → 20, then 5.
  let count = 0;
  let bytes = 0;
  for (let i = 0; i < 25; i++) {
    if (!fitsInBatch(count, bytes, 1_000_000)) break;
    count += 1;
    bytes += 1_000_000;
  }
  assert.equal(count, 20);
  // Three 40 MB clips → two fit (80 MB), the third waits.
  assert.equal(fitsInBatch(2, 80 * 1024 * 1024, 40 * 1024 * 1024), false);
  assert.equal(fitsInBatch(1, 40 * 1024 * 1024, 40 * 1024 * 1024), true);
  assert.equal(fitsInBatch(0, 0, 500 * 1024 * 1024), true);
  assert.equal(saveButtonLabel({ failed: false, savedSome: false, nextCount: 20 }), 'Save to Photos');
  assert.equal(saveButtonLabel({ failed: false, savedSome: true, nextCount: 5 }), 'Save next 5');
  assert.equal(saveButtonLabel({ failed: true, savedSome: true, nextCount: 5 }), 'Try again');
});

test('names: setnayan-<event>-<n>.jpg / .mp4, numbered from the oldest shot', () => {
  const slug = eventFileSlug('Indalecio & Claire’s Wedding');
  assert.equal(slug, 'indalecio-and-claire-s-wedding');
  assert.equal(eventFileSlug(''), 'papic');
  assert.equal(eventFileSlug('Kasal ni Niño'), 'kasal-ni-nino');
  assert.equal(saveFileName(slug, 3, 'image/jpeg', 'photo'), 'setnayan-indalecio-and-claire-s-wedding-3.jpg');
  assert.equal(saveFileName('x', 1, 'video/mp4', 'clip'), 'setnayan-x-1.mp4');
  assert.equal(saveFileName('x', 1, '', 'clip'), 'setnayan-x-1.mp4');
  assert.equal(saveFileName('x', 1, '', 'photo'), 'setnayan-x-1.jpg');
  // Newest first in the sheet: index 0 of 5 is shot 5, the oldest is 1.
  assert.equal(shotNumber(0, 5), 5);
  assert.equal(shotNumber(4, 5), 1);
});

test('a sheet’s own blob: thumbnail is never a save source; the served copy wins', () => {
  assert.equal(servedSourceOf('https://r2/display.jpg', 'blob:x'), 'https://r2/display.jpg');
  assert.equal(servedSourceOf(null, 'blob:http://x/1'), null);
  assert.equal(servedSourceOf(null, 'https://r2/thumb.jpg'), 'https://r2/thumb.jpg');
  assert.equal(savedWords('shared', 0), 'Saved');
  assert.match(savedWords('shared', 2), /^Saved · 2 couldn’t load/);
});

test('a batch is fetched a few at a time, in order, and never past its limits', async () => {
  const MB = 1024 * 1024;
  const run = async (sizes: Array<number | null>) => {
    let now = 0;
    let most = 0;
    const asked: number[] = [];
    const out = await fillBatch(sizes.map((size, i) => ({ size, i })), async ({ size, i }) => {
      asked.push(i);
      most = Math.max(most, ++now);
      await new Promise((r) => setTimeout(r, (i * 7) % 5));
      now -= 1;
      return size === null ? null : Object.defineProperty(new Blob(['x']), 'size', { value: size });
    });
    return { order: out.map((o) => o.item.i), files: out.filter((o) => o.answer).length, most, asked: asked.length };
  };
  const many = await run(Array.from({ length: 47 }, () => 3 * MB));
  assert.deepEqual([many.order, many.files, many.most, many.asked], [Array.from({ length: SAVE_BATCH_FILES }, (_, i) => i), SAVE_BATCH_FILES, SAVE_AT_ONCE, SAVE_BATCH_FILES]);
  const big = await run(Array.from({ length: 10 }, () => 30 * MB));
  assert.deepEqual([big.files, big.asked], [3, 4], '90 MB, and one asked for that did not fit');
  const gaps = await run([MB, null, MB, null, null, MB]);
  assert.deepEqual([gaps.order, gaps.files], [[0, 1, 2, 3, 4, 5], 3]);
  assert.equal((await run([300 * MB, MB])).files, 1, 'a file larger than the limit goes alone');
});

test('My shots draws the one Save to Photos button; it prefers the phone’s original and shares inside the tap', () => {
  const sheet = read('app/papic/guest/_components/my-shots-sheet.tsx');
  assert.match(sheet, /<SaveToPhotos open=\{open\} shots=\{shots\}/);
  const btn = read('app/papic/guest/_components/save-to-photos.tsx');
  assert.match(btn, /<ActionButton tone="\w+" icon=\{Download\}/);
  assert.match(btn, /localOriginal\(shot\.id\)/, 'the shot as taken, while the phone still holds it');
  assert.match(btn, /\/api\/papic\/my-shots-save/, 'else its served copy');
  assert.match(btn, /shareFilesOrDownload\(batch\.files\)/);
  // What the phone holds is gathered as the sheet opens, so the tap only hands it over; a full-size file is fetched on the
  // press only, never for looking at My shots.
  assert.match(btn, /if \(shotsRef\.current\.length > 0\) void warm\(\)/);
  assert.match(btn, /const warm = useCallback\(async \(\) => \{[\s\S]*?gatherBatch\(pending, all, slug, null\)/);
  assert.match(btn, /if \(!served\) \{\s*mustFetch = true;/);
  assert.equal(btn.match(/prepare\(\)/g)!.length, 1, 'only the press gathers what must be fetched');
  // What did not load is offered again, not counted as saved.
  assert.doesNotMatch(btn, /if \(!blob\) \{[^}]*ids\.push/);
  assert.match(btn, /if \(!blob\) \{[^}]*missed \+= 1;\s*continue;/);
  assert.match(btn, /if \(r === 'dismissed'\) return;/, 'a closed share sheet is silent');
  const replayer = read('lib/papic-upload/replayer.ts');
  assert.match(replayer, /async localOriginal\(shotId: string\): Promise<Blob \| null>/);
  const route = read('app/api/papic/my-shots-save/route.ts');
  assert.match(route, /readGuestSession\(\{ eventId \}\)/, 'the guest pass for this event only');
  const read_ = read('lib/papic-own-save-copies.ts');
  const body = read_.slice(read_.indexOf('export async function readOwnSaveCopies'));
  // Clean, not hidden, blur-gated: the story's own list (run in lib/a-guests-save-all-is-what-it-says.test.ts).
  assert.match(body, /await readOwnSaveAll\(eventId, guestId, token\)/);
});
