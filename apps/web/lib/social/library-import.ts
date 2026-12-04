/**
 * apps/web/lib/social/library-import.ts — turns the planned Facebook library (specs corpus, library v2 CSV) into ONE
 * migration that inserts each row into social_posts. Pure: no I/O, no env. The command line is
 * `apps/web/scripts/social/import-library.ts`.
 *
 * Owner, 28 Nov 2026: posting is automatic in three Manila slots (08:00 · 14:00 · 20:00, plus the 12:00 holiday
 * extra), and the daily cap counts the planned posts. So each library row becomes a `social_posts` row:
 *
 *   source_type   'library'
 *   source_ref    a stable hash of date + slot (`librarySourceRef`) — one planned post per slot, ever
 *   title         Pillar · Link headline (the queue's label)
 *   body          Caption (primary text)
 *   link_url      the Door, made absolute on setnayan.com
 *   media_urls    every image, in order ("Images, in this order", split on "|"): 2+ → one multi-photo Facebook post
 *                 (controller, 28 Nov). A relative path ("slides/01.jpg") resolves under `imagesBase` + the row's
 *                 Folder; without a base it is an error, never a silent drop
 *   media_url     the first image (Instagram, TikTok and the single-photo path); none → the branded card
 *   first_comment the Pinned first comment
 *   slot          morning / afternoon / evening / holiday, from Time (Manila)
 *   scheduled_for Date + Time in Manila (+08:00, no DST), stored as UTC
 *   status        'scheduled'
 *
 * Not every library row is a post to queue (library v2, 28 Nov): a row whose "Schedule now?" says No (a weekly
 * series filled that week, a draft waiting on the owner, a hold) is skipped, and so is a "Tagalog twin" that shares
 * its English post's slot — one post per slot instant is a database rule, so the twin has no slot of its own. Each
 * skip is listed in `skipped` with its line, never dropped silently.
 *
 * A row whose caption, first comment or Door carries a typed price (`TYPED_PRICE`) stops the run with its line.
 *
 * Idempotent: the INSERT skips any row whose ('library', source_ref) already exists in ANY status (a pulled planned
 * post stays pulled), and the partial-unique index (source_type, source_ref) is the backstop. Running the same
 * migration twice inserts nothing the second time.
 */
import { createHash } from 'node:crypto';

import { slotInstant, type SocialSlot } from './governor';

/**
 * A typed price: ₱ or PHP followed by a digit (owner 28 Nov 2026, verbatim: "Remove the prices"). A price lives in the
 * catalogs and changes there; a planned post typed months ahead would go stale, so the import refuses it.
 */
export const TYPED_PRICE = /(?:₱|\bPHP)\s?\d/i;

/** The site every Door hangs off. */
export const LIBRARY_DOOR_ORIGIN = 'https://setnayan.com';

export type LibraryRow = {
  line: number;
  date: string;
  slot: SocialSlot;
  sourceRef: string;
  scheduledFor: string;
  title: string;
  body: string;
  linkUrl: string | null;
  mediaUrl: string | null;
  mediaUrls: string[] | null;
  firstComment: string | null;
};

export type LibraryImportOptions = {
  /** Public https base the relative image paths live under (e.g. the public media bucket's library folder). */
  imagesBase?: string | null;
  /**
   * Images are not hosted yet: relative image paths are left off (media_url / media_urls stay NULL, so the flush
   * posts the branded card) and counted in one warning, instead of stopping the run.
   */
  imagesLater?: boolean;
  /**
   * Skip the typed-price check. Only for a reader that writes no copy (the photo back-fill reads Date, Time, Folder
   * and Images and never the caption), so a price in the source CSV cannot reach a post through it.
   */
  ignorePrices?: boolean;
};

/** Options for the generated SQL. */
export type LibrarySqlOptions = {
  /**
   * Leave out every planned post whose slot instant has already passed when the migration RUNS (now()). A passed
   * planned post would otherwise be re-slotted to the next free slot of its kind — past the end of the plan.
   */
  skipPastSlots?: boolean;
};

export type LibraryParse = { rows: LibraryRow[]; errors: string[]; warnings: string[]; skipped: string[] };

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes, CRLF, a leading BOM. */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/** The one place a planned post's identity is made: date + slot, hashed. Never changes for the same pair. */
export function librarySourceRef(date: string, slot: SocialSlot): string {
  return `lib-${createHash('sha256').update(`${date}|${slot}`).digest('hex').slice(0, 24)}`;
}

const TIME_TO_SLOT: Readonly<Record<string, SocialSlot>> = {
  '08:00': 'morning',
  '12:00': 'holiday',
  '14:00': 'afternoon',
  '20:00': 'evening',
};

/** "8:00", "08:00", "8:00 AM", "2:00 PM", "14:00" → "HH:MM", or null. */
export function normalizeManilaTime(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm|nn)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const mer = m[3]?.toLowerCase();
  if (mer === 'pm' && hour < 12) hour += 12;
  if (mer === 'am' && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** The Door as an absolute setnayan.com URL: an http(s) URL as is, "/path", or "setnayan.com/path". */
export function doorToUrl(raw: string): string | null {
  const door = raw.trim();
  if (!door) return null;
  if (/^https?:\/\//i.test(door)) return door;
  if (door.startsWith('/')) return `${LIBRARY_DOOR_ORIGIN}${door}`;
  const bare = door.match(/^(?:www\.)?setnayan\.com(\/\S*)?$/i);
  if (bare) return `${LIBRARY_DOOR_ORIGIN}${bare[1] ?? ''}`;
  return null;
}

/**
 * A real calendar day in YYYY-MM-DD. `new Date('2026-02-30')` silently rolls over to 2 March, so the day must
 * survive a round trip unchanged — 2026-02-30, 2026-13-01 and 2027-02-29 are refused, never moved.
 */
export function isRealCalendarDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

/** Find a column by its header, case-insensitive, by prefix (library v1 says "Pinned first comment (post by hand…)"). */
function columnIndex(header: string[], ...names: string[]): number {
  const cells = header.map((h) => h.trim().toLowerCase());
  for (const name of names) {
    const want = name.toLowerCase();
    const i = cells.findIndex((h) => h === want || [' ', '(', ','].some((sep) => h.startsWith(`${want}${sep}`)));
    if (i >= 0) return i;
  }
  return -1;
}

/** Read the library CSV into rows. Bad rows are listed in `errors` and left out; nothing is guessed. */
export function libraryRowsFromCsv(text: string, opts: LibraryImportOptions = {}): LibraryParse {
  const table = parseCsv(text);
  const errors: string[] = [];
  const warnings: string[] = [];
  const header = table[0] ?? [];
  const col = {
    date: columnIndex(header, 'Date'),
    time: columnIndex(header, 'Time (Manila)', 'Time'),
    slot: columnIndex(header, 'Slot'),
    pillar: columnIndex(header, 'Pillar'),
    caption: columnIndex(header, 'Caption (primary text)', 'Caption'),
    headline: columnIndex(header, 'Link headline'),
    comment: columnIndex(header, 'Pinned first comment'),
    door: columnIndex(header, 'Door'),
    images: columnIndex(header, 'Images'),
    folder: columnIndex(header, 'Folder'),
    ready: columnIndex(header, 'Schedule now?'),
  };
  const skipped: string[] = [];
  let imagesLeftOff = 0;
  const base = opts.imagesBase?.trim().replace(/\/+$/, '') || null;
  if (base && !/^https:\/\//i.test(base)) {
    return { rows: [], errors: [`The images base "${base}" is not an https URL.`], warnings, skipped };
  }
  for (const required of ['date', 'time', 'caption'] as const) {
    if (col[required] < 0) errors.push(`The CSV has no "${required}" column.`);
  }
  if (errors.length > 0) return { rows: [], errors, warnings, skipped };

  const cell = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const seen = new Map<string, number>();
  const rows: LibraryRow[] = [];

  table.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    const ready = cell(r, col.ready);
    if (/^no\b/i.test(ready)) {
      skipped.push(`Line ${line}: not ready to schedule (${ready}).`);
      return;
    }
    if (/\btwin\b/i.test(cell(r, col.slot))) {
      skipped.push(`Line ${line}: "${cell(r, col.slot)}" shares its main post's slot; one post per slot, so it is not queued.`);
      return;
    }
    const date = cell(r, col.date);
    if (!isRealCalendarDate(date)) {
      errors.push(`Line ${line}: date "${date}" is not a real YYYY-MM-DD date.`);
      return;
    }
    const time = normalizeManilaTime(cell(r, col.time));
    const slot = time ? TIME_TO_SLOT[time] : undefined;
    if (!slot) {
      errors.push(`Line ${line}: time "${cell(r, col.time)}" is not a slot (08:00, 12:00 holiday, 14:00, 20:00).`);
      return;
    }
    const slotLabel = cell(r, col.slot).toLowerCase();
    if (slotLabel && slotLabel.includes('holiday') !== (slot === 'holiday')) {
      errors.push(`Line ${line}: slot "${cell(r, col.slot)}" does not match time ${time} (holidays post at 12:00).`);
      return;
    }
    const body = cell(r, col.caption);
    if (!body) {
      errors.push(`Line ${line}: the caption is empty.`);
      return;
    }
    const copy = [
      ['caption', body],
      ['first comment', cell(r, col.comment)],
      ['Door', cell(r, col.door)],
    ] as const;
    const priced = opts.ignorePrices ? undefined : copy.find(([, text]) => TYPED_PRICE.test(text));
    if (priced) {
      errors.push(`Line ${line}: the ${priced[0]} has a typed price ("${priced[1].match(/(?:₱|\bPHP)\s?[\d,.]*\d/i)?.[0]}"); a post names no price.`);
      return;
    }
    const key = `${date}|${slot}`;
    if (seen.has(key)) {
      errors.push(`Line ${line}: ${date} ${time} is already planned on line ${seen.get(key)}. One post per slot.`);
      return;
    }
    seen.set(key, line);

    const doorRaw = cell(r, col.door);
    const linkUrl = doorToUrl(doorRaw);
    if (doorRaw && !linkUrl) warnings.push(`Line ${line}: door "${doorRaw}" is not a setnayan.com link; no link set.`);
    const images = cell(r, col.images)
      .split('|')
      .map((x) => x.trim())
      .filter(Boolean);
    const relative = images.filter((x) => !/^https?:\/\//i.test(x));
    if (relative.length > 0 && !base && opts.imagesLater) {
      imagesLeftOff += 1;
    } else if (relative.length > 0 && !base) {
      errors.push(`Line ${line}: image "${relative[0]}" is a relative path; pass --images-base <https url>.`);
      return;
    }
    const folder = cell(r, col.folder).replace(/^\/+|\/+$/g, '');
    // Without a base only absolute URLs are usable (relative ones either stopped the run above or wait for hosting).
    const usable = base ? images : images.filter((x) => /^https?:\/\//i.test(x));
    const imageUrls = usable.map((x) =>
      /^https?:\/\//i.test(x) ? x : [base, folder, x.replace(/^\/+/, '')].filter(Boolean).join('/'),
    );
    const pillar = cell(r, col.pillar);
    const headline = cell(r, col.headline);

    rows.push({
      line,
      date,
      slot,
      sourceRef: librarySourceRef(date, slot),
      scheduledFor: slotInstant(date, slot).toISOString(),
      title: [pillar, headline].filter(Boolean).join(' · ') || `Planned post · ${date} ${time}`,
      body,
      linkUrl,
      mediaUrl: imageUrls[0] ?? null,
      mediaUrls: imageUrls.length >= 2 ? imageUrls : null,
      firstComment: cell(r, col.comment) || null,
    });
  });

  if (imagesLeftOff > 0) {
    warnings.push(`${imagesLeftOff} post(s) have images that are not hosted yet; they post with the branded card until a later migration sets media_urls.`);
  }
  return { rows, errors, warnings, skipped };
}

/** A SQL string literal (standard_conforming_strings: only the quote is doubled). */
export function sqlText(value: string | null): string {
  return value === null ? 'NULL' : `'${value.replace(/'/g, "''")}'`;
}

/** A SQL text[] literal, or NULL. */
export function sqlTextArray(values: readonly string[] | null): string {
  return values === null || values.length === 0 ? 'NULL' : `ARRAY[${values.map(sqlText).join(', ')}]::text[]`;
}

/** The migration body that inserts every row once. Same rows in → same bytes out. */
export function libraryMigrationSql(rows: readonly LibraryRow[], sourceLabel: string, opts: LibrarySqlOptions = {}): string {
  const header = [
    '-- ============================================================================',
    `-- Planned Facebook library → social_posts (source_type 'library').`,
    `-- Generated by apps/web/scripts/social/import-library.ts from ${sourceLabel.replace(/\n/g, ' ')}.`,
    `-- ${rows.length} planned post(s). Idempotent: a row whose ('library', source_ref) already exists in any`,
    '-- status is skipped, so re-running inserts nothing. Do not edit by hand; re-generate.',
    ...(opts.skipPastSlots ? ['-- A planned post whose slot instant has passed when this runs is left out (never queued late).'] : []),
    '-- ============================================================================',
    '',
  ];
  if (rows.length === 0) return [...header, '-- No rows.', ''].join('\n');
  const values = rows
    .map(
      (r) =>
        `  (${sqlText(r.sourceRef)}, ${sqlText(r.title)}, ${sqlText(r.body)}, ${sqlText(r.mediaUrl)}, ` +
        `${sqlTextArray(r.mediaUrls)}, ${sqlText(r.linkUrl)}, ${sqlText(r.scheduledFor)}::timestamptz, ${sqlText(r.slot)}, ` +
        `${sqlText(r.firstComment)})`,
    )
    .join(',\n');
  return [
    ...header,
    'BEGIN;',
    '',
    '-- 1 · the planned rows, once.',
    'CREATE TEMP TABLE library_import_rows ON COMMIT DROP AS',
    'SELECT v.source_ref, v.title, v.body, v.media_url, v.media_urls::text[] AS media_urls, v.link_url,',
    '       v.scheduled_for, v.slot, v.first_comment',
    'FROM (VALUES',
    values,
    ') AS v(source_ref, title, body, media_url, media_urls, link_url, scheduled_for, slot, first_comment)' +
      (opts.skipPastSlots ? '\nWHERE v.scheduled_for > now();' : ';'),
    '',
    '-- 2 · a planned post wins its slot: a site auto-post not yet sent that sits on a planned instant loses its',
    '--     time, and the flush hands it the next free 2 PM (one post per slot is a UNIQUE index).',
    'UPDATE public.social_posts p',
    '   SET scheduled_for = NULL, updated_at = NOW()',
    "WHERE p.status = 'scheduled'",
    "  AND p.source_type <> 'library'",
    '  AND p.scheduled_for IN (SELECT r.scheduled_for FROM library_import_rows r',
    '                          WHERE NOT EXISTS (SELECT 1 FROM public.social_posts q',
    "                                            WHERE q.source_type = 'library' AND q.source_ref = r.source_ref));",
    '',
    '-- 3 · insert each planned post once. Skipped: one already imported in any status (a pulled one stays pulled),',
    '--     and one whose slot a SENT post already holds (ON CONFLICT on the one-post-per-slot index).',
    'INSERT INTO public.social_posts',
    '  (source_type, source_ref, title, body, media_url, media_urls, link_url, scheduled_for, slot, first_comment, status)',
    "SELECT 'library', v.source_ref, v.title, v.body, v.media_url, v.media_urls, v.link_url, v.scheduled_for, v.slot, v.first_comment, 'scheduled'",
    'FROM library_import_rows v',
    'WHERE NOT EXISTS (',
    '  SELECT 1 FROM public.social_posts p',
    "   WHERE p.source_type = 'library' AND p.source_ref = v.source_ref",
    ')',
    'ON CONFLICT DO NOTHING;',
    '',
    'COMMIT;',
    '',
  ].join('\n');
}

/** One CSV field, always quoted (RFC 4180: a quote inside is doubled). */
function csvField(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export type ImageIndexOverlay = { text: string; filled: number; unmatched: string[] };

/**
 * Lay the made-later images (images-v2/INDEX.csv: date, time, post, folder, images) over the library CSV, the way the
 * corpus's fillcsv.py does: a row with no "Images, in this order" whose (Date, Time (Manila), Post) is in the index
 * takes Folder `images-v2/<folder>/` and that image list. Every other row is left byte-for-byte as parsed. An index
 * entry that matches no empty-image row is listed in `unmatched`, never guessed onto another row.
 */
export function overlayImageIndex(csvText: string, indexText: string): ImageIndexOverlay {
  const table = parseCsv(csvText);
  const index = parseCsv(indexText);
  const header = table[0] ?? [];
  const ih = (index[0] ?? []).map((h) => h.trim().toLowerCase());
  const at = { date: ih.indexOf('date'), time: ih.indexOf('time'), post: ih.indexOf('post'), folder: ih.indexOf('folder'), images: ih.indexOf('images') };
  const col = {
    date: columnIndex(header, 'Date'),
    time: columnIndex(header, 'Time (Manila)', 'Time'),
    post: columnIndex(header, 'Post'),
    folder: columnIndex(header, 'Folder'),
    images: columnIndex(header, 'Images'),
  };
  if (Object.values(at).some((i) => i < 0) || Object.values(col).some((i) => i < 0)) {
    throw new Error('overlayImageIndex: the CSV needs Date, Time, Post, Folder and Images; the index needs date, time, post, folder, images.');
  }
  const key = (date: string, time: string, post: string) => `${date.trim()}|${normalizeManilaTime(time) ?? time.trim()}|${post.trim()}`;
  const byKey = new Map<string, { folder: string; images: string }>();
  for (const r of index.slice(1)) {
    byKey.set(key(r[at.date] ?? '', r[at.time] ?? '', r[at.post] ?? ''), { folder: (r[at.folder] ?? '').trim(), images: (r[at.images] ?? '').trim() });
  }
  const used = new Set<string>();
  let filled = 0;
  const out = table.map((r, i) => {
    if (i === 0 || (r[col.images] ?? '').trim()) return r;
    const k = key(r[col.date] ?? '', r[col.time] ?? '', r[col.post] ?? '');
    const hit = byKey.get(k);
    if (!hit || !hit.folder || !hit.images) return r;
    used.add(k);
    filled += 1;
    const next = [...r];
    while (next.length < header.length) next.push('');
    next[col.folder] = `images-v2/${hit.folder.replace(/^\/+|\/+$/g, '')}/`;
    next[col.images] = hit.images;
    return next;
  });
  const unmatched = [...byKey.keys()].filter((k) => !used.has(k));
  return { text: `${out.map((r) => r.map(csvField).join(',')).join('\n')}\n`, filled, unmatched };
}

export type VideoPosterOverlay = { text: string; lines: number[] };

/**
 * A planned VIDEO post (the CSV's "Video" set, "Images, in this order" empty) posts its poster as the photo (owner,
 * 30 Nov 2026: "Post the Spotlight cover images as photos"; the flush has no video path). Each such row takes its
 * "Video thumbnail" (cover.png) as its one image, in its own Folder. A video row with no thumbnail is left as it is,
 * never given a guessed image. Returns the CSV with those rows filled and their 1-based line numbers (the
 * libraryRowsFromCsv `line`), so the photo script can keep only them.
 */
export function overlayVideoPosters(csvText: string): VideoPosterOverlay {
  const table = parseCsv(csvText);
  const header = table[0] ?? [];
  const col = {
    images: columnIndex(header, 'Images'),
    video: columnIndex(header, 'Video'),
    thumb: columnIndex(header, 'Video thumbnail'),
  };
  if (Object.values(col).some((i) => i < 0)) {
    throw new Error('overlayVideoPosters: the CSV needs "Images, in this order", "Video" and "Video thumbnail".');
  }
  const lines: number[] = [];
  const out = table.map((r, i) => {
    const thumb = (r[col.thumb] ?? '').trim();
    if (i === 0 || (r[col.images] ?? '').trim() || !(r[col.video] ?? '').trim() || !thumb) return r;
    lines.push(i + 1);
    const next = [...r];
    while (next.length < header.length) next.push('');
    next[col.images] = thumb;
    return next;
  });
  return { text: `${out.map((r) => r.map(csvField).join(',')).join('\n')}\n`, lines };
}

/** Options for the photo back-fill SQL. */
export type LibraryPhotoSqlOptions = {
  /** First Manila calendar day (YYYY-MM-DD) whose planned posts get their photos; earlier rows are left out. */
  fromDate: string;
};

/**
 * The migration body that attaches each planned post's photos AFTER the queue was imported with --images-later
 * (media_url / media_urls NULL, so the flush posts the branded card). One guarded UPDATE per planned post that has
 * images and is dated on or after `fromDate`:
 *
 *   SET media_url = the first image, media_urls = every image when 2+ (else NULL, as the import does), updated_at
 *   WHERE source_type = 'library' AND source_ref = … AND status = 'scheduled' AND media_url IS NULL
 *     AND (media_urls IS NULL OR cardinality(media_urls) = 0)
 *
 * So a row already handed to Facebook (scheduled_on_fb), published, failed or pulled is never touched, nor is one
 * that already carries a photo. Idempotent: the second run matches nothing. Same rows in → same bytes out.
 */
export function libraryPhotosMigrationSql(rows: readonly LibraryRow[], sourceLabel: string, opts: LibraryPhotoSqlOptions): string {
  if (!isRealCalendarDate(opts.fromDate)) throw new Error(`libraryPhotosMigrationSql: fromDate "${opts.fromDate}" is not YYYY-MM-DD.`);
  const picked = rows.filter((r) => r.date >= opts.fromDate && r.mediaUrl !== null);
  const imageCount = picked.reduce((n, r) => n + (r.mediaUrls?.length ?? 1), 0);
  const header = [
    '-- ============================================================================',
    "-- Planned Facebook library: attach the made photos to the queued posts (source_type 'library').",
    `-- Generated by apps/web/scripts/social/library-photos.ts from ${sourceLabel.replace(/\n/g, ' ')}.`,
    `-- ${picked.length} planned post(s) dated ${opts.fromDate} (Manila) or later, ${imageCount} image(s).`,
    "-- Only a row still 'scheduled' with no media is touched: a post already handed to Facebook, published or",
    '-- pulled is left as it is. Idempotent: a second run updates nothing. Do not edit by hand; re-generate.',
    '-- ============================================================================',
    '',
  ];
  if (picked.length === 0) return [...header, '-- No rows.', ''].join('\n');
  const statements = picked.map((r) =>
    [
      `UPDATE public.social_posts SET media_url = ${sqlText(r.mediaUrl)}, media_urls = ${sqlTextArray(r.mediaUrls)}, updated_at = NOW()`,
      ` WHERE source_type = 'library' AND source_ref = ${sqlText(r.sourceRef)} AND status = 'scheduled'`,
      '   AND media_url IS NULL AND (media_urls IS NULL OR cardinality(media_urls) = 0);',
    ].join('\n'),
  );
  return [...header, 'BEGIN;', '', ...statements, '', 'COMMIT;', ''].join('\n');
}

/**
 * A planned post that is NOT a row of the library CSV but whose photos are hosted the same way
 * (`<public-base>/social/library/<folder><image>`). Owner, 29 Nov 2026: restart Facebook from the first post of the
 * opening series, "What is Setnayan? 1 of 5 · Introducing Setnayan", which was never in the CSV. Its row is
 * inserted by the restart migration (supabase/migrations/…_facebook_restart_1_dec.sql) with these photos; the
 * photo script (scripts/social/library-photos.ts) uploads its files with the CSV's, and
 * tests/db/facebook-restarts-from-post-1.db.test.ts holds the migration's URLs to this list.
 */
export type LibraryExtraPost = { date: string; slot: SocialSlot; folder: string; images: readonly string[] };

export const LIBRARY_EXTRA_POSTS: readonly LibraryExtraPost[] = [
  {
    date: '2026-11-27',
    slot: 'morning',
    folder: 'batch-1/posts/2026-11-27-introducing-setnayan/',
    images: ['01', '02', '03', '04', '05', '06', '07', '08', '09'].map((n) => `slides/${n}.jpg`),
  },
];

/** The public URL of every image of an extra post, in order, under `imagesBase` (no trailing slash). */
export function extraPostImageUrls(post: LibraryExtraPost, imagesBase: string): string[] {
  const folder = post.folder.replace(/^\/+|\/+$/g, '');
  return post.images.map((x) => `${imagesBase.replace(/\/+$/, '')}/${folder}/${x.replace(/^\/+/, '')}`);
}
