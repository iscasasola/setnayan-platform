/**
 * 🙂❌ THE PUBLIC PAGES NEVER SAY A PHOTO FINDS PEOPLE BY THEIR FACE (8 Dec 2026).
 *
 * Face matching does not run in production: `lib/face-embed.ts` stays dormant without `NEXT_PUBLIC_FACE_MODEL_URL`,
 * and prod `photo_tags` holds one `auto_face` tag ever. What ships is the QR tag: whoever is shooting holds a guest's
 * invitation QR in frame ("Tag who's in it", `app/papic/guest/_components/tag-scanner-overlay.tsx`), and that photo
 * waits for the guest under "Memories of you". Specs corpus DECISION_LOG 2026-12-08 moves face sorting to COMING
 * (`MARKETING_RESEARCH_BRIEF_2026-11-24.md` § 3), so no marketing page may claim it until it is switched on.
 *
 * The answer engines (ai answers, /llms.txt, /about) are held by `lib/public-help-says-what-is-true.test.ts`. This
 * file holds the marketing pages: /features, the feature stories, /papic, the add-on details and the app-store card.
 *
 * Lift: when face matching runs in production, the DECISION_LOG row says so and this file's list shrinks with it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..');

const PAGES = [
  'lib/features-page.ts',
  'app/features/_story-sample-moments.tsx',
  'app/(shell)/papic/page.tsx',
  'app/(shell)/papic/_papic-sections.tsx',
  'lib/add-ons-detail.ts',
  'app/_components/app-store/studio-card-demo.tsx',
];

const FACE_CLAIM =
  /finds? the (people|guests)|finds? the photos|photos find (them|you)|by (their |your )?face|sorted by face|face matching|face[- ]tagging|matched to the guests|never matched|adds? a selfie/i;

test('no marketing page says a photo finds people by their face', () => {
  const hits: string[] = [];
  for (const rel of PAGES) {
    const text = stripComments(readFileSync(join(WEB, rel), 'utf8'));
    for (const line of text.split('\n')) {
      const m = line.match(FACE_CLAIM);
      if (m) hits.push(`${rel}: "${m[0]}" in ${line.trim().slice(0, 140)}`);
    }
  }
  assert.deepEqual(
    hits,
    [],
    'Face matching does not run in production (DECISION_LOG 2026-12-08). Say the QR tag that ships: hold a guest’s ' +
      'invitation QR in the shot and the photo reaches them, under Memories of you.',
  );
});
