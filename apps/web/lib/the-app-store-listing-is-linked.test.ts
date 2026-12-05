/**
 * The iPhone app is listed (2026-12-01) and setnayan.com says so (live check 2026-12-05: nothing linked to it,
 * because the launch step was an env var nobody set — lib/where-setnayan-runs.ts).
 *
 *   1 · the default is the real listing, and the variable can still override it or turn it off
 *   2 · the homepage's SoftwareApplication carries it as sameAs + installUrl (how Google ties the store page to us)
 *   3 · /download names the iPhone in its title, and its phone line links the store
 *   4 · llms.txt names the App Store
 *   5 · the Papic install banner reads the same switch, never the raw variable
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from './strip-comments';
import { IOS_APP_STORE_URL, iosAppStoreUrl } from './where-setnayan-runs';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

function withEnv<T>(value: string | undefined, fn: () => T): T {
  const prev = process.env.NEXT_PUBLIC_IOS_APP_STORE_URL;
  if (value === undefined) delete process.env.NEXT_PUBLIC_IOS_APP_STORE_URL;
  else process.env.NEXT_PUBLIC_IOS_APP_STORE_URL = value;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete process.env.NEXT_PUBLIC_IOS_APP_STORE_URL;
    else process.env.NEXT_PUBLIC_IOS_APP_STORE_URL = prev;
  }
}

test('1 · the default is the real listing; the variable overrides or turns it off', () => {
  assert.match(IOS_APP_STORE_URL, /^https:\/\/apps\.apple\.com\/app\/setnayan\/id6780765007$/);
  assert.equal(withEnv(undefined, iosAppStoreUrl), IOS_APP_STORE_URL);
  assert.equal(withEnv('', iosAppStoreUrl), IOS_APP_STORE_URL);
  assert.equal(withEnv('https://example.com/x', iosAppStoreUrl), IOS_APP_STORE_URL, 'a non-App-Store address is ignored');
  assert.equal(withEnv('https://apps.apple.com/ph/app/setnayan/id6780765007', iosAppStoreUrl), 'https://apps.apple.com/ph/app/setnayan/id6780765007');
  assert.equal(withEnv('none', iosAppStoreUrl), undefined);
});

test('2 · the homepage tells Google the store page is this app', () => {
  const home = src('app/(hub)/page.tsx');
  assert.match(home, /'@id': `\$\{SITE_URL\}\/#software`[\s\S]{0,600}sameAs: \[iosAppStoreUrl\(\)\], installUrl: iosAppStoreUrl\(\)/);
});

test('3 · /download names the iPhone and links the store', () => {
  const page = src('app/(shell)/download/page.tsx');
  assert.match(page, /'Download Setnayan for iPhone, iPad, Mac or Windows'/);
  assert.match(page, /const iosUrl = iosAppStoreUrl\(\);/);
  assert.match(page, /<a href=\{iosUrl\}/);
});

test('4 · llms.txt names the App Store', () => {
  assert.match(src('lib/llms-txt.ts'), /iPhone and iPad app on the App Store: \$\{iosAppStoreUrl\(\)\}/);
});

test('5 · the Papic banner reads the one switch', () => {
  const join_ = src('app/papic/join/[token]/page.tsx');
  assert.match(join_, /const iosUrl = iosAppStoreUrl\(\);/);
  assert.doesNotMatch(join_, /process\.env\.NEXT_PUBLIC_IOS_APP_STORE_URL/);
});
