/**
 * Planned Facebook library: attach the made photos to the queued posts (the queue was imported --images-later, so
 * media_url / media_urls are NULL and every planned post would go out as the branded card).
 *
 *   pnpm migration:new social_library_photos           # allocate the file first (the house rule)
 *   pnpm --filter web exec tsx scripts/social/library-photos.ts \
 *     --csv <library-v2.orig.csv> --index <images-v2/INDEX.csv> \
 *     --root <facebook-handover dir> --root <Setnayan-social dir> \
 *     --public-base <https public media host> --from 2026-11-27 \
 *     --out <that-migration.sql> [--manifest <manifest.json>] [--video-posters] [--upload]
 *
 * 1 · lays the images-v2 index over the CSV (overlayImageIndex: the 483 posts whose images were made later);
 * 2 · reads every row with libraryRowsFromCsv, images under `<public-base>/social/library/<Folder><file>`;
 * 3 · finds each image on disk: the first --root under which `<Folder><file>` exists. A planned post with ANY image
 *     missing is left out of the migration and listed — never posted with a hole or a 404;
 * 4 · writes the guarded UPDATE (libraryPhotosMigrationSql) and, with --manifest, the local file → bucket key list;
 * 5 · adds the files of every LIBRARY_EXTRA_POSTS post dated on or after --from (a planned post that is not a CSV row,
 *     whose row the restart migration inserts with its photos): uploaded, never in the UPDATE migration;
 * 6 · --upload puts every mapped file in the public media bucket (R2_ACCOUNT_ID / R2_ACCESS_KEY_ID /
 *     R2_SECRET_ACCESS_KEY / R2_BUCKET_MEDIA from the environment). Only a file not already there at the same size
 *     is sent ("already there" counts the rest), so a re-run sends nothing.
 *
 * --video-posters (owner, 30 Nov 2026: "Post the Spotlight cover images as photos"): only the planned VIDEO posts,
 *     each with its "Video thumbnail" (cover.png) as its one photo (overlayVideoPosters). The extra posts are skipped.
 *
 * The rules live in lib/social/library-import.ts.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

import {
  LIBRARY_EXTRA_POSTS,
  extraPostImageUrls,
  libraryPhotosMigrationSql,
  libraryRowsFromCsv,
  overlayImageIndex,
  overlayVideoPosters,
  type LibraryRow,
} from '../../lib/social/library-import';

/** The one bucket prefix every library photo lives under. */
const LIBRARY_PHOTO_PREFIX = 'social/library';

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function args(argv: string[]) {
  const many: Record<string, string[]> = {};
  const flags = new Set<string>();
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!;
    if (a === '--upload' || a === '--video-posters') flags.add(a);
    else if (a.startsWith('--') && argv[i + 1] !== undefined) {
      (many[a] ??= []).push(argv[i + 1]!);
      i += 1;
    }
  }
  return { one: (k: string) => many[k]?.[0] ?? null, all: (k: string) => many[k] ?? [], flags };
}

async function main() {
  const a = args(process.argv.slice(2));
  const csvPath = a.one('--csv');
  const indexPath = a.one('--index');
  const roots = a.all('--root');
  const publicBase = a.one('--public-base')?.replace(/\/+$/, '') ?? null;
  const from = a.one('--from');
  const outPath = a.one('--out');
  if (!csvPath || !publicBase || !from || !outPath || roots.length === 0) {
    console.error(
      'Usage: tsx scripts/social/library-photos.ts --csv <csv> [--index <INDEX.csv>] --root <dir> [--root <dir>] ' +
        '--public-base <https url> --from YYYY-MM-DD --out <migration.sql> [--manifest <json>] [--upload]',
    );
    process.exit(2);
  }

  let csv = readFileSync(csvPath, 'utf8');
  if (indexPath) {
    const overlay = overlayImageIndex(csv, readFileSync(indexPath, 'utf8'));
    csv = overlay.text;
    console.log(`index: filled ${overlay.filled} row(s) from ${basename(indexPath)}; ${overlay.unmatched.length} index entr(ies) matched no row.`);
    for (const u of overlay.unmatched) console.warn(`index unmatched: ${u}`);
  }

  const posters = a.flags.has('--video-posters');
  let posterLines: Set<number> | null = null;
  if (posters) {
    const overlay = overlayVideoPosters(csv);
    csv = overlay.text;
    posterLines = new Set(overlay.lines);
    console.log(`video posters: ${overlay.lines.length} video post(s) take their cover as the photo; every other row is left out.`);
  }

  const imagesBase = `${publicBase}/${LIBRARY_PHOTO_PREFIX}`;
  const parsed = libraryRowsFromCsv(csv, { imagesBase, ignorePrices: true });
  const errors = parsed.errors;
  const rows = posterLines ? parsed.rows.filter((r) => posterLines!.has(r.line)) : parsed.rows;
  if (errors.length > 0) {
    for (const e of errors) console.error(`error: ${e}`);
    process.exit(1);
  }

  // A post folder re-dated after the CSV was written keeps its slug: "batch-4/posts/2027-02-20-papic-no-signal/" in
  // the CSV is "batch-4/posts/2027-08-12-papic-no-signal/" on disk. When the exact folder is absent, the folder whose
  // slug (the name after its YYYY-MM-DD-) is the same — and the only one with that slug in any batch — stands in.
  const DATED = /^(batch-[^/]+\/posts)\/\d{4}-\d{2}-\d{2}-([^/]+)\/(.+)$/;
  const bySlug = new Map<string, string[]>();
  for (const root of roots) {
    for (const batch of existsSync(root) ? readdirSync(root).filter((d) => /^batch-/.test(d)) : []) {
      const posts = join(root, batch, 'posts');
      if (!existsSync(posts)) continue;
      for (const folder of readdirSync(posts)) {
        const slug = folder.replace(/^\d{4}-\d{2}-\d{2}-/, '');
        bySlug.set(slug, [...(bySlug.get(slug) ?? []), join(posts, folder)]);
      }
    }
  }
  const resolve = (rel: string): { local?: string; bySlug: boolean } => {
    const exact = roots.map((root) => join(root, rel)).find((p) => existsSync(p));
    if (exact) return { local: exact, bySlug: false };
    const m = rel.match(DATED);
    const candidates = m ? bySlug.get(m[2]!) ?? [] : [];
    if (candidates.length !== 1) return { bySlug: false };
    const local = join(candidates[0]!, m![3]!);
    return existsSync(local) ? { local, bySlug: true } : { bySlug: false };
  };

  const files = new Map<string, string>(); // bucket key → local path
  const ready: LibraryRow[] = [];
  const missing: string[] = [];
  const reDated: string[] = [];
  for (const r of rows.filter((x) => x.date >= from && x.mediaUrl !== null)) {
    const urls = r.mediaUrls ?? [r.mediaUrl!];
    const found = urls.map((u) => {
      const rel = u.slice(imagesBase.length + 1);
      const hit = resolve(rel);
      return { key: `${LIBRARY_PHOTO_PREFIX}/${rel}`, rel, local: hit.local, bySlug: hit.bySlug };
    });
    const holes = found.filter((f) => !f.local);
    if (holes.length > 0) {
      missing.push(`line ${r.line} ${r.date} ${r.slot} ${r.sourceRef}: missing ${holes.map((h) => h.rel).join(', ')}`);
      continue;
    }
    for (const f of found) files.set(f.key, f.local!);
    if (found.some((f) => f.bySlug)) reDated.push(`line ${r.line} ${r.date} ${r.slot}: ${found[0]!.rel.split('/').slice(0, 3).join('/')} → ${found[0]!.local!.split('/').slice(-4, -1).join('/')}`);
    ready.push(r);
  }

  // The planned posts that are not CSV rows (LIBRARY_EXTRA_POSTS: the opening "Introducing Setnayan"). Their rows
  // are inserted with these URLs by the restart migration, so they are uploaded here but get no UPDATE. A missing
  // file stops the run: the restart migration already names every URL.
  const extras: string[] = [];
  for (const post of posters ? [] : LIBRARY_EXTRA_POSTS.filter((p) => p.date >= from)) {
    for (const url of extraPostImageUrls(post, imagesBase)) {
      const rel = url.slice(imagesBase.length + 1);
      const hit = resolve(rel);
      if (!hit.local) {
        console.error(`error: extra post ${post.date} ${post.slot}: missing ${rel}`);
        process.exit(1);
      }
      files.set(`${LIBRARY_PHOTO_PREFIX}/${rel}`, hit.local);
    }
    extras.push(`${post.date} ${post.slot} (${post.images.length} image(s))`);
  }

  writeFileSync(outPath, libraryPhotosMigrationSql(ready, basename(csvPath), { fromDate: from }));
  const manifestPath = a.one('--manifest');
  if (manifestPath) {
    writeFileSync(
      manifestPath,
      JSON.stringify({ imagesBase, rows: ready.map((r) => ({ sourceRef: r.sourceRef, date: r.date, slot: r.slot, urls: r.mediaUrls ?? [r.mediaUrl] })), files: Object.fromEntries(files) }, null, 2),
    );
  }
  for (const d of reDated) console.log(`re-dated folder: ${d}`);
  for (const m of missing) console.warn(`missing: ${m}`);
  console.log(
    `Wrote ${ready.length} planned post(s), ${files.size} image(s) to ${outPath}; ${reDated.length} found in a re-dated folder; ` +
      `${missing.length} left out for missing files.`,
  );
  if (extras.length > 0) console.log(`Extra post(s) not in the CSV, uploaded with them: ${extras.join(', ')}.`);

  if (a.flags.has('--upload')) {
    const { S3Client, PutObjectCommand, HeadObjectCommand } = await import('@aws-sdk/client-s3');
    const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_MEDIA } = process.env;
    if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
      console.error('--upload needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY in the environment.');
      process.exit(1);
    }
    const bucket = R2_BUCKET_MEDIA || 'setnayan-media';
    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    });
    let put = 0;
    let kept = 0;
    const entries = [...files];
    for (let i = 0; i < entries.length; i += 8) {
      await Promise.all(
        entries.slice(i, i + 8).map(async ([key, local]) => {
          const body = readFileSync(local);
          const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key })).catch(() => null);
          if (head?.ContentLength === body.length) {
            kept += 1;
            return;
          }
          const contentType = CONTENT_TYPES[extname(local).toLowerCase()] ?? 'application/octet-stream';
          await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
          put += 1;
        }),
      );
    }
    console.log(`Uploaded ${put}, already there ${kept}, of ${entries.length} to ${bucket}/${LIBRARY_PHOTO_PREFIX}/.`);
  }
}

void main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
