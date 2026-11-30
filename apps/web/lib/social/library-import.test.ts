/**
 * 📚 THE PLANNED LIBRARY IMPORTS ONCE, ONTO ITS SLOTS (owner, 28 Nov 2026: posting is automatic; the daily cap counts
 * planned posts). `scripts/social/import-library.ts` turns the library v2 CSV into one migration; these hold its
 * rules on the small fixture CSV. The database half (the SQL run twice inserts once) is
 * `tests/db/the-planned-library-imports-once.db.test.ts`.
 *
 * Sabotage (measured): dropping the NOT EXISTS guard turns the SQL-shape test red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  doorToUrl,
  isRealCalendarDate,
  type LibraryRow,
  libraryMigrationSql,
  libraryPhotosMigrationSql,
  libraryRowsFromCsv,
  librarySourceRef,
  normalizeManilaTime,
  overlayImageIndex,
  overlayVideoPosters,
  parseCsv,
} from './library-import';

const fixture = readFileSync(join(__dirname, '__fixtures__', 'library-v2-sample.csv'), 'utf8');
const BASE = 'https://media.example/library';
const parse = (text: string) => libraryRowsFromCsv(text, { imagesBase: BASE });

test('the fixture parses: four slots, Manila times to UTC, quoted newlines and quotes kept', () => {
  const { rows: parsed, errors } = parse(fixture);
  assert.deepEqual(errors, []);
  const rows = parsed as [LibraryRow, LibraryRow, LibraryRow, LibraryRow];
  assert.deepEqual(
    rows.map((r) => [r.date, r.slot, r.scheduledFor]),
    [
      ['2026-12-01', 'morning', '2026-12-01T00:00:00.000Z'],
      ['2026-12-01', 'evening', '2026-12-01T12:00:00.000Z'],
      ['2026-12-25', 'holiday', '2026-12-25T04:00:00.000Z'],
      ['2026-12-02', 'afternoon', '2026-12-02T06:00:00.000Z'],
    ],
  );
  assert.equal(rows[0].body, 'Plan it. Live it. Keep it.\nWhich one do you need most this month?');
  assert.equal(rows[1].body, `Ano'ng "set na 'yan" moment mo this week? 👇`);
  assert.equal(rows[0].title, 'What Setnayan is · The home of every Filipino celebration');
  assert.equal(rows[0].firstComment, 'Plan your event free at setnayan.com');
  assert.equal(rows[2].firstComment, null);
  assert.equal(rows[0].linkUrl, 'https://setnayan.com/');
  assert.equal(rows[1].linkUrl, 'https://setnayan.com/explore');
  // Images, in this order: relative paths resolve under the base + the row's Folder, order kept.
  assert.deepEqual(rows[0].mediaUrls, [
    `${BASE}/batch-1/posts/2026-12-01-plan-live-keep/slides/01.jpg`,
    `${BASE}/batch-1/posts/2026-12-01-plan-live-keep/slides/02.jpg`,
    `${BASE}/batch-1/posts/2026-12-01-plan-live-keep/slides/03.jpg`,
  ]);
  assert.equal(rows[0].mediaUrl, rows[0].mediaUrls?.[0]);
  // One image is a single-photo post: media_url only.
  assert.equal(rows[1].mediaUrl, `${BASE}/batch-1/posts/2026-12-01-moment/card.jpg`);
  assert.equal(rows[1].mediaUrls, null);
  assert.equal(rows[2].mediaUrl, 'https://example.org/pasko.jpg');
  assert.equal(rows[3].mediaUrl, null); // no image: the branded card is used
});

test('source_ref is a stable hash of date + slot, and nothing else', () => {
  const a = librarySourceRef('2026-12-01', 'morning');
  assert.equal(a, librarySourceRef('2026-12-01', 'morning'));
  assert.match(a, /^lib-[0-9a-f]{24}$/);
  assert.notEqual(a, librarySourceRef('2026-12-01', 'evening'));
  assert.notEqual(a, librarySourceRef('2026-12-02', 'morning'));
  const edited = fixture.replace('Plan it. Live it. Keep it.', 'Edited caption.');
  assert.equal(parse(edited).rows[0]?.sourceRef, a);
});

test('same CSV → same migration bytes (re-generating is safe)', () => {
  const once = libraryMigrationSql(parse(fixture).rows, 'library-v2-sample.csv');
  const twice = libraryMigrationSql(parse(fixture).rows, 'library-v2-sample.csv');
  assert.equal(once, twice);
  assert.match(once, /WHERE NOT EXISTS \(\n  SELECT 1 FROM public\.social_posts p\n   WHERE p\.source_type = 'library' AND p\.source_ref = v\.source_ref\n\)/);
  assert.match(once, /\nON CONFLICT DO NOTHING;\n/);
  assert.match(once, /UPDATE public\.social_posts p\n   SET scheduled_for = NULL/, 'a planned post must bump an unsent auto-post off its slot');
  assert.match(once, /'Ano''ng "set na ''yan" moment mo this week\? 👇'/);
  assert.match(once, /ARRAY\['https:\/\/media\.example\/library\/batch-1\/posts\/2026-12-01-plan-live-keep\/slides\/01\.jpg', '[^']+02\.jpg', '[^']+03\.jpg'\]::text\[\]/);
  assert.match(once, /v\.media_urls::text\[\] AS media_urls/);
});

test('relative images without a base stop the import; a non-https base is refused', () => {
  const { rows, errors } = libraryRowsFromCsv(fixture);
  assert.equal(rows.length, 2);
  assert.match(errors[0] ?? '', /^Line 2: image "slides\/01\.jpg" is a relative path; pass --images-base/);
  assert.match(libraryRowsFromCsv(fixture, { imagesBase: 'http://insecure.example' }).errors[0] ?? '', /not an https URL/);
});

test('bad rows are refused with their line, never guessed', () => {
  const header = 'Date,Time (Manila),Slot,Pillar,Caption (primary text),Link headline,Pinned first comment,Door,Images\n';
  const { rows, errors } = libraryRowsFromCsv(
    header +
      '2026-12-01,19:00,,P,"Off-slot time",,,,\n' +
      '2026-12-01,08:00,,P,"",,,,\n' +
      '01/12/2026,08:00,,P,"Bad date",,,,\n' +
      '2026-12-01,14:00,Holiday,P,"Holiday at 2 PM",,,,\n' +
      '2026-12-01,08:00,,P,"First",,,,\n' +
      '2026-12-01,8:00 AM,,P,"Second in the same slot",,,,\n',
  );
  assert.equal(rows.length, 1);
  assert.equal(errors.length, 5);
  assert.match(errors[0] ?? '', /^Line 2: time "19:00" is not a slot/);
  assert.match(errors[4] ?? '', /^Line 7: 2026-12-01 08:00 is already planned on line 6/);
});

test('missing columns stop the import', () => {
  assert.match(libraryRowsFromCsv('Date,Pillar\n2026-12-01,P\n').errors.join(' '), /no "time" column/);
});

test('times and doors read the way people type them', () => {
  assert.equal(normalizeManilaTime('8:00'), '08:00');
  assert.equal(normalizeManilaTime('2:00 PM'), '14:00');
  assert.equal(normalizeManilaTime('12:00 NN'), '12:00');
  assert.equal(normalizeManilaTime('8 PM'), null);
  assert.equal(doorToUrl('/plan'), 'https://setnayan.com/plan');
  assert.equal(doorToUrl('www.setnayan.com/for-suppliers'), 'https://setnayan.com/for-suppliers');
  assert.equal(doorToUrl('setnayan.com › Open your shop'), null);
  assert.deepEqual(parseCsv('a,"b\r\nc"\r\n'), [['a', 'b\r\nc']]);
});

test('impossible dates are refused, never rolled over to the next month', () => {
  assert.equal(isRealCalendarDate('2026-02-28'), true);
  assert.equal(isRealCalendarDate('2028-02-29'), true); // leap year
  assert.equal(isRealCalendarDate('2026-02-30'), false); // would roll to 2 March
  assert.equal(isRealCalendarDate('2027-02-29'), false);
  assert.equal(isRealCalendarDate('2026-13-01'), false);
  assert.equal(isRealCalendarDate('2026-04-31'), false);
  const header = 'Date,Time (Manila),Caption (primary text)\n';
  const { rows, errors } = libraryRowsFromCsv(header + '2026-02-30,08:00,"x"\n2026-03-02,08:00,"y"\n');
  assert.deepEqual(rows.map((r) => r.date), ['2026-03-02']);
  assert.match(errors[0] ?? '', /^Line 2: date "2026-02-30" is not a real YYYY-MM-DD date\./);
});

test('library v2: rows not ready to schedule and slot-sharing twins are skipped and listed, never queued', () => {
  const header = 'Date,Time (Manila),Schedule now?,Slot,Caption (primary text)\n';
  const { rows, errors, skipped } = libraryRowsFromCsv(
    header +
      '2026-12-01,08:00,Yes,8 AM,"English"\n' +
      '2026-12-01,08:00,Yes,8 AM (Tagalog twin),"Tagalog"\n' +
      '2026-12-01,14:00,No: filled in that week (see weekly-series/README.md),2 PM,"Weekly"\n' +
      '2026-12-01,—,No: waiting on Ice. Holds no slot,Hold (no slot),"Held"\n' +
      '2026-12-01,20:00,,8 PM,"No column value is ready"\n',
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map((r) => r.body), ['English', 'No column value is ready']);
  assert.equal(skipped.length, 3);
  assert.match(skipped[0] ?? '', /^Line 3: "8 AM \(Tagalog twin\)" shares its main post's slot/);
  assert.match(skipped[1] ?? '', /^Line 4: not ready to schedule \(No: filled in that week/);
  assert.match(skipped[2] ?? '', /^Line 5: not ready to schedule/);
});

test('images not hosted yet: --images-later leaves them off and says so, absolute URLs are kept', () => {
  const { rows, errors, warnings } = libraryRowsFromCsv(fixture, { imagesLater: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map((r) => [r.mediaUrl, r.mediaUrls]), [
    [null, null],
    [null, null],
    ['https://example.org/pasko.jpg', null],
    [null, null],
  ]);
  assert.match(warnings.join(' '), /2 post\(s\) have images that are not hosted yet/);
});

test('skipPastSlots: the migration leaves out slots that passed when it runs; off by default', () => {
  const rows = parse(fixture).rows;
  assert.doesNotMatch(libraryMigrationSql(rows, 'x.csv'), /now\(\)/);
  const sql = libraryMigrationSql(rows, 'x.csv', { skipPastSlots: true });
  assert.match(sql, /\) AS v\(source_ref, [^)]+\)\nWHERE v\.scheduled_for > now\(\);\n/);
});

test('a typed price in the caption, first comment or Door stops the import with its line (owner: "Remove the prices")', () => {
  const header = 'Date,Time (Manila),Caption (primary text),Pinned first comment,Door\n';
  const { rows, errors } = libraryRowsFromCsv(
    header +
      '2026-12-01,08:00,"Papic 150 is ₱99 and fits any booking.",,\n' +
      '2026-12-01,20:00,"Clean caption.","Plans from PHP 1,990 a month",\n' +
      '2026-12-02,08:00,"Clean caption two.",,setnayan.com/p?php1\n' +
      '2026-12-02,20:00,"Plus, Pro and Ultra. Every peso in one budget.",,setnayan.com/plans\n',
  );
  assert.deepEqual(rows.map((r) => r.date + r.slot), ['2026-12-02evening']);
  assert.equal(errors.length, 3);
  assert.match(errors[0] ?? '', /^Line 2: the caption has a typed price \("₱99"\)/);
  assert.match(errors[1] ?? '', /^Line 3: the first comment has a typed price \("PHP 1,990"\)/);
  assert.match(errors[2] ?? '', /^Line 4: the Door has a typed price/);
});

// ── The photo back-fill (29 Nov 2026 live fix): the queue was imported --images-later, so every planned post went out
// as the branded card. scripts/social/library-photos.ts attaches the made photos with a guarded UPDATE. The database
// half (guard + idempotence) is tests/db/the-planned-posts-carry-their-photos.db.test.ts.

test('photos: one guarded UPDATE per planned post with images on or after fromDate; first image + all images', () => {
  const { rows } = parse(fixture);
  const sql = libraryPhotosMigrationSql(rows, 'sample.csv', { fromDate: '2026-12-02' });
  const updates = sql.split('\n').filter((l) => l.startsWith('UPDATE'));
  const withImages = rows.filter((r) => r.date >= '2026-12-02' && r.mediaUrl !== null);
  assert.equal(updates.length, withImages.length);
  assert.ok(withImages.length > 0, 'the fixture needs a row with images on or after the cut');
  for (const r of withImages) {
    assert.ok(sql.includes(`source_ref = '${r.sourceRef}'`), `${r.sourceRef} has no UPDATE`);
    assert.ok(sql.includes(`media_url = '${r.mediaUrl}'`));
  }
  // Nothing before the cut, and nothing without an image.
  for (const r of rows.filter((x) => x.date < '2026-12-02' || x.mediaUrl === null)) {
    assert.ok(!sql.includes(r.sourceRef), `${r.date} ${r.slot} must not be touched`);
  }
});

test('photos: the guard — only a library row still scheduled with no media — is on every UPDATE', () => {
  const { rows } = parse(fixture);
  const sql = libraryPhotosMigrationSql(rows, 'sample.csv', { fromDate: '2026-11-01' });
  const blocks = sql.split('UPDATE ').slice(1);
  assert.ok(blocks.length > 0);
  for (const b of blocks) {
    assert.match(b, /WHERE source_type = 'library' AND source_ref = 'lib-[0-9a-f]{24}' AND status = 'scheduled'/);
    assert.match(b, /AND media_url IS NULL AND \(media_urls IS NULL OR cardinality\(media_urls\) = 0\);/);
  }
  assert.match(sql, /^BEGIN;$/m);
  assert.match(sql, /^COMMIT;$/m);
  // Same rows in → same bytes out.
  assert.equal(sql, libraryPhotosMigrationSql(rows, 'sample.csv', { fromDate: '2026-11-01' }));
});

test('photos: a bad fromDate stops; no rows → no UPDATE', () => {
  assert.throws(() => libraryPhotosMigrationSql([], 'x', { fromDate: '2026-12-32' }));
  assert.ok(!libraryPhotosMigrationSql([], 'x', { fromDate: '2026-12-01' }).includes('UPDATE'));
});

test('photos: ignorePrices reads a priced row (the back-fill writes no copy); the import still refuses it', () => {
  const csv = 'Date,Time (Manila),Caption (primary text),Folder,Images\n2026-12-05,20:00,Only ₱99 today,batch-1/posts/x/,a.jpg\n';
  assert.equal(libraryRowsFromCsv(csv, { imagesBase: BASE }).rows.length, 0);
  const { rows, errors } = libraryRowsFromCsv(csv, { imagesBase: BASE, ignorePrices: true });
  assert.deepEqual(errors, []);
  assert.equal(rows[0]!.mediaUrl, `${BASE}/batch-1/posts/x/a.jpg`);
});

test('overlayImageIndex: fills an empty-image row by (date, time, post); leaves the rest; lists what matched nothing', () => {
  const csv = [
    'Date,Time (Manila),Post,Caption (primary text),Folder,"Images, in this order"',
    '2026-12-01,20:00,Gift poll,"A, b ""c""",,',
    '2026-12-02,08:00,Has images,Cap,batch-1/posts/y/,slides/01.jpg',
    '2026-12-03,20:00,Not indexed,Cap,,',
  ].join('\n');
  const index = [
    'date,time,post,folder,images',
    '2026-12-01,20:00,Gift poll,2026-12-01-8pm-gift-poll,1.jpg | 2.jpg',
    '2026-12-02,08:00,Has images,should-not-win,9.jpg',
    '2027-01-01,20:00,Nobody,orphan,1.jpg',
  ].join('\n');
  const out = overlayImageIndex(csv, index);
  assert.equal(out.filled, 1);
  assert.deepEqual(out.unmatched.sort(), ['2026-12-02|08:00|Has images', '2027-01-01|20:00|Nobody']);
  const { rows, errors } = libraryRowsFromCsv(out.text, { imagesBase: BASE });
  assert.deepEqual(errors, []);
  assert.equal(rows[0]!.body, 'A, b "c"');
  assert.deepEqual(rows[0]!.mediaUrls, [`${BASE}/images-v2/2026-12-01-8pm-gift-poll/1.jpg`, `${BASE}/images-v2/2026-12-01-8pm-gift-poll/2.jpg`]);
  assert.equal(rows[1]!.mediaUrl, `${BASE}/batch-1/posts/y/slides/01.jpg`);
  assert.equal(rows[2]!.mediaUrl, null);
});

test('overlayVideoPosters: a video post takes its thumbnail as its one photo; image rows and thumbnail-less videos stay as they are', () => {
  const csv = [
    'Date,Time (Manila),Post,Folder,"Images, in this order",Video,Video thumbnail,Caption (primary text)',
    '2026-12-13,08:00,Spotlight,batch-1/posts/2026-12-04-verified/,,spotlight.mp4,cover.png,"Legit po, ba?"',
    '2026-12-14,08:00,Slides,batch-1/posts/x/,slides/01.jpg | slides/02.jpg,,,Cap',
    '2026-12-15,08:00,No poster,batch-1/posts/y/,,spotlight.mp4,,Cap',
    '2026-12-16,08:00,Both,batch-1/posts/z/,card.jpg,spotlight.mp4,cover.png,Cap',
  ].join('\n');
  const out = overlayVideoPosters(csv);
  assert.deepEqual(out.lines, [2]);
  const { rows, errors } = libraryRowsFromCsv(out.text, { imagesBase: BASE });
  assert.deepEqual(errors, []);
  assert.equal(rows[0]!.line, 2);
  assert.equal(rows[0]!.body, 'Legit po, ba?');
  assert.equal(rows[0]!.mediaUrl, `${BASE}/batch-1/posts/2026-12-04-verified/cover.png`);
  assert.equal(rows[0]!.mediaUrls, null);
  assert.deepEqual(rows[1]!.mediaUrls, [`${BASE}/batch-1/posts/x/slides/01.jpg`, `${BASE}/batch-1/posts/x/slides/02.jpg`]);
  assert.equal(rows[2]!.mediaUrl, null, 'a video with no thumbnail is never given a guessed photo');
  assert.equal(rows[3]!.mediaUrl, `${BASE}/batch-1/posts/z/card.jpg`, 'a row with images keeps them');
});
