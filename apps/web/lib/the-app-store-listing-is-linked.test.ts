/**
 * The iPhone app is listed (2026-12-01) and setnayan.com says so (live check 2026-12-05: nothing linked to it,
 * because the launch step was an env var nobody set — lib/where-setnayan-runs.ts).
 *
 *   1 · the default is the real listing, and the variable can still override it or turn it off
 *   2 · the one app node (setnayanAppJsonLd) carries it as sameAs + installUrl (how Google ties the store page to
 *       us), and both the homepage and /download emit that node
 *   3 · /download names the iPhone in its title, and its phone line LEADS with the store link (2026-12-08)
 *   4 · llms.txt names the App Store first, through the one answer
 *   6 · "What is Setnayan?" no longer says there is no app to install
 *   5 · the Papic install banner reads the same switch, never the raw variable
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from './strip-comments';
import { IOS_APP_STORE_URL, iosAppStoreUrl, mobileAppAnswer, setnayanAppJsonLd } from './where-setnayan-runs';
import { aiAnswers } from './seo/ai-answers';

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

test('2 · the homepage and /download tell Google the store page is this app (one node)', () => {
  const node = setnayanAppJsonLd('https://x.test');
  assert.equal(node['@id'], 'https://x.test/#software');
  assert.deepEqual(node.sameAs, [IOS_APP_STORE_URL]);
  assert.equal(node.installUrl, IOS_APP_STORE_URL);
  const off = withEnv('none', () => setnayanAppJsonLd('https://x.test'));
  assert.ok(!('sameAs' in off) && !('installUrl' in off), 'listing off: the node still points at the store');

  const home = src('app/(hub)/page.tsx');
  assert.match(home, /const softwareAppJsonLd = \{[\s\S]{0,300}\.\.\.setnayanAppJsonLd\(SITE_URL\)/);
  assert.doesNotMatch(home, /'@id': `\$\{SITE_URL\}\/#software`/, 'the homepage types its own app node again');
  const page = src('app/(shell)/download/page.tsx');
  assert.match(page, /const APP_JSON_LD = \{ '@context': 'https:\/\/schema\.org', \.\.\.setnayanAppJsonLd\(siteOrigin\(\)\) \};/);
  assert.equal(page.split('JSON.stringify(APP_JSON_LD)').length - 1, 1, '/download must render the app node exactly once');
});

test('3 · /download names the iPhone and its phone line leads with the store', () => {
  const page = src('app/(shell)/download/page.tsx');
  assert.match(page, /'Download Setnayan for iPhone, iPad, Mac or Windows'/);
  assert.match(page, /const iosUrl = iosAppStoreUrl\(\);/);
  // The phone line: with the listing, its FIRST words are the store link; the browser line follows.
  const line = page.slice(page.indexOf('data-download-phone'), page.indexOf('</p>', page.indexOf('data-download-phone')));
  assert.match(line, /^data-download-phone=""[^>]*>\s*\{iosUrl \? \(\s*<>\s*<a href=\{iosUrl\}[^>]*>\s*Get the app for iPhone and iPad\s*<\/a>/);
  assert.match(line, /<\/a>[\s\S]*add it to your\s+home screen/);
});

test('4 · llms.txt names the App Store first, through the one answer', () => {
  assert.match(src('lib/llms-txt.ts'), /- \*\*Works on:\*\* \$\{mobileAppAnswer\(\)\}/);
  assert.ok(mobileAppAnswer().startsWith('The Setnayan app is on the App Store for iPhone and iPad.'));
});

test('5 · the Papic banner reads the one switch', () => {
  const join_ = src('app/papic/join/[token]/page.tsx');
  assert.match(join_, /const iosUrl = iosAppStoreUrl\(\);/);
  assert.doesNotMatch(join_, /process\.env\.NEXT_PUBLIC_IOS_APP_STORE_URL/);
});

test('6 · "What is Setnayan?" names the App Store, never "no app to install", while it is listed', () => {
  const whatIs = (on: boolean) =>
    withEnv(on ? undefined : 'none', () => aiAnswers({ bookingFee: null }).find((a) => a.id === 'what-is')?.answer ?? '');
  assert.match(whatIs(true), /the Setnayan app is on the App Store for iPhone and iPad\.$/);
  assert.doesNotMatch(whatIs(true), /no app to install|nothing to (download|install)/i);
  assert.match(whatIs(false), /It works on any phone, with no app to install\.$/);
});
