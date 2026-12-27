/**
 * a-wedding-row-is-not-drawn-for-other-types.test.ts — owner 2026-12-27, verbatim: *"fix the wedding rows in What guests
 * see for non-weddings"*.
 *
 * The type's wedding-only parts (`resolveWeddingOnlyParts`) keep a Love Story and the Save-the-Date opening off a
 * debut's, a christening's and a wake's guest page. "What guests see" drew both anyway — a "Love Story" row of dashes
 * and a "Reveal" row. It now leaves a row out when the type can never show it; a wedding keeps every row.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGuestsSeeTable } from './guests-see-build';
import { stageWidgets } from './stage-pages-fixture';
import { GENERIC_PROFILE, WAKE_PROFILE, WEDDING_PROFILE, type EventTypeProfile } from './event-type-profile';
import { resolveWeddingOnlyParts } from './wedding-only-parts';
import { stripComments } from './strip-comments';

const keys = (profile: EventTypeProfile | null) =>
  buildGuestsSeeTable({
    widgets: stageWidgets(),
    hasEntourage: true,
    giftsOff: false,
    ...(profile ? { weddingOnlyParts: resolveWeddingOnlyParts(profile) } : {}),
  }).groups.flatMap((g) => g.rows.map((r) => r.key));

test('anti-vacuity: the sample holds a Love Story, and a wedding draws it and the Reveal', () => {
  assert.ok(stageWidgets().some((w) => w.widget_type === 'our_love_story'));
  const wedding = keys(WEDDING_PROFILE);
  assert.ok(wedding.includes('our_love_story') && wedding.includes('reveal'), wedding.join(', '));
  // No answers handed in (an older caller) — every row, as before.
  assert.deepEqual(keys(null), wedding);
});

test('a type without two named people or the Save-the-Date film draws no Love Story and no Reveal', () => {
  for (const [name, profile] of [['generic (debut, birthday, christening…)', GENERIC_PROFILE], ['wake', WAKE_PROFILE]] as const) {
    const parts = resolveWeddingOnlyParts(profile);
    assert.equal(parts.love_story, false, `${name}: the fixture profile reaches a Love Story`);
    assert.equal(parts.save_the_date_film, false, `${name}: the fixture profile reaches the film`);
    const got = keys(profile);
    assert.equal(got.includes('our_love_story'), false, `${name} draws a Love Story row`);
    assert.equal(got.includes('reveal'), false, `${name} draws a Reveal row`);
    // Every other row stays.
    assert.deepEqual(got, keys(WEDDING_PROFILE).filter((k) => k !== 'our_love_story' && k !== 'reveal'));
  }
});

test('the rule asks the type\'s own answers, not the word "wedding"', () => {
  const src = stripComments(readFileSync(join(__dirname, 'guests-see-build.ts'), 'utf8'));
  assert.match(src, /r\.scene === 'our_love_story' && input\.weddingOnlyParts\?\.love_story === false/);
  assert.match(src, /r\.fixed === 'reveal' && input\.weddingOnlyParts\?\.save_the_date_film === false/);
  assert.doesNotMatch(src.slice(src.indexOf('function rowNotThisType')), /=== 'wedding'/);
});
