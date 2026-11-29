## 2026-11-29 · fix(social): the planned posts carry their photos from 1 Dec

LIVE FIX (owner, 29 Nov 2026: "Yes, live fix now"). Library v2 was imported `--images-later`, so every queued planned
post had `media_url` / `media_urls` NULL and would go to Facebook as the branded card. Migration `20271368089090`
attaches the already-made photos with one guarded UPDATE per planned post dated 1 Dec 2026 (Manila) or later:
`SET media_url = first image, media_urls = every image when 2+` only `WHERE source_type = 'library' AND status =
'scheduled' AND media_url IS NULL AND media_urls empty` — a post already handed to Facebook, published or pulled is
never touched; a second run updates nothing.

- `lib/social/library-import.ts`: `libraryPhotosMigrationSql` (the generator), `overlayImageIndex` (lays
  images-v2/INDEX.csv over the CSV, as the corpus's fillcsv.py does) and `ignorePrices` (the back-fill writes no copy).
- `scripts/social/library-photos.ts`: maps every image to its local file (a re-dated post folder is found by its
  unique slug), leaves out any post with a missing file, writes the migration, and `--upload`s to the public media
  bucket under `social/library/`.
- Tests: `lib/social/library-import.test.ts` (generator + overlay) and
  `tests/db/the-planned-posts-carry-their-photos.db.test.ts` (guard + idempotence on the replayed schema).

SPEC IMPACT: None
