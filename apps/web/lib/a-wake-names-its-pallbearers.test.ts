/**
 * 🕯 Owner 30 Dec 2026: "Rename entourage to pallbearers for a wake." The people a host gives a role read
 * "The pallbearers" on a wake (the solemn register — the wake's alone), "The entourage" everywhere else.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { entourageWord } from './entourage-word';
import { WAKE_PROFILE } from './event-type-profile';
import { buildGuestsSeeTable } from './guests-see-build';

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

test('the word: pallbearers when solemn, entourage otherwise', () => {
  assert.deepEqual(entourageWord(true), { label: 'Pallbearers', the: 'The pallbearers' });
  assert.deepEqual(entourageWord(false), { label: 'Entourage', the: 'The entourage' });
  assert.deepEqual(entourageWord(undefined), { label: 'Entourage', the: 'The entourage' });
});

test('the wake is the solemn register this keys on', () => {
  assert.equal(WAKE_PROFILE.terminology.register, 'solemn');
});

test('What guests see names the row by the event', () => {
  const row = (solemn: boolean) =>
    buildGuestsSeeTable({ widgets: [], hasEntourage: true, giftsOff: false, solemn } as Parameters<typeof buildGuestsSeeTable>[0])
      .groups.flatMap((g) => g.rows).find((r) => r.key === 'entourage');
  assert.equal(row(true)?.label, 'Pallbearers');
  assert.equal(row(false)?.label, 'Entourage');
});

test('every guest-facing surface asks entourageWord', () => {
  const site = read('app/[slug]/_components/site-body.tsx');
  assert.equal(site.split('heading={entourageWord(clientWords.solemn).the}').length - 1, 3, 'all three invitation sections');
  const everyone = read('app/[slug]/everyone/page.tsx');
  assert.match(everyone, /groups=\{groups\} heading=\{word\.the\}/);
  assert.match(everyone, /The pallbearers haven’t been shared yet\./);
  assert.match(everyone, /The pallbearers weren’t shared\./);
  assert.match(read('app/[slug]/_components/entourage-section.tsx'), /<span>\{heading\}<\/span>/);
  const story = read('app/[slug]/_components/editorial/editorial-content.tsx');
  assert.match(story, /waitingScene\('entourage', entourageWord\(w\.solemn\)\.the/);
  assert.match(story, /fallbackLabel=\{entourageWord\(w\.solemn\)\.the\}/);
});

test('the editor names the scene by the event', () => {
  assert.match(read('lib/maker-scene-list.ts'), /k === 'entourage' \? entourageWord\(input\.solemn\)\.the/);
  assert.match(read('app/dashboard/[eventId]/website/editor/_components/maker-navigator-data.ts'), /title: entourageWord\(input\.plan\.solemn\)\.the/);
  assert.match(read('app/dashboard/[eventId]/website/editor/_components/editor-shell.tsx'), /fixedScenePanel\(fixed, fixedLabel\?\.\(fixed\)\)/);
  // The lookup lives in MakerWork; the Inspector is handed it (a name used across components fails tsc, not this test).
  assert.match(read('app/dashboard/[eventId]/website/editor/_components/editor-shell.tsx'), /<Inspector\n\s+selection=\{selection\}\n\s+fixedLabel=\{fixedTileLabel\}/);
});
