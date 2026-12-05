/**
 * The AI answer engines robots.ts welcomes get every page's title in <head> (lib/html-limited-bots.ts).
 *
 *   1 · Next.js's own list is kept whole — setting htmlLimitedBots replaces it, so a drift here
 *       would silently drop Bing, Facebook or WhatsApp. Compared against the installed Next.js.
 *   2 · every answer engine robots.ts allows is on the list
 *   3 · next.config.ts actually passes the list
 *   4 · a browser and Googlebot (which runs script) are NOT on it — they keep streaming
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HTML_LIMITED_BOTS, NEXT_DEFAULT_HTML_LIMITED_BOTS } from './html-limited-bots';
import robots from '../app/robots';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('1 · Next.js\'s own list is copied whole', () => {
  const require = createRequire(join(WEB, 'package.json'));
  const { HTML_LIMITED_BOT_UA_RE } = require('next/dist/shared/lib/router/utils/html-bots') as { HTML_LIMITED_BOT_UA_RE: RegExp };
  assert.equal(NEXT_DEFAULT_HTML_LIMITED_BOTS, HTML_LIMITED_BOT_UA_RE.source, 'Next.js changed its bot list — copy the new one in');
});

test('2 · every answer engine robots.ts welcomes reads the head', () => {
  const rules = robots().rules;
  const agents = (Array.isArray(rules) ? rules : [rules])
    .filter((r) => !(r.disallow === '/' || (Array.isArray(r.disallow) && r.disallow.includes('/'))))
    .flatMap((r) => (Array.isArray(r.userAgent) ? r.userAgent : [r.userAgent ?? '']))
    .filter((a) => a && a !== '*' && a !== 'Google-Extended');
  assert.ok(agents.length >= 4, `expected the answer engines, got ${agents.join(', ')}`);
  for (const a of agents) assert.ok(HTML_LIMITED_BOTS.test(`Mozilla/5.0 (compatible; ${a}/1.0)`), `${a} would get streamed metadata`);
  for (const ua of ['Mozilla/5.0 (compatible; bingbot/2.0)', 'facebookexternalhit/1.1', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)']) {
    assert.ok(HTML_LIMITED_BOTS.test(ua), ua);
  }
});

test('3 · next.config.ts passes the list', () => {
  const cfg = readFileSync(join(WEB, 'next.config.ts'), 'utf8');
  assert.match(cfg, /htmlLimitedBots:\s*HTML_LIMITED_BOTS/);
});

test('4 · browsers and Googlebot keep streaming', () => {
  assert.equal(HTML_LIMITED_BOTS.test('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'), false);
  assert.equal(HTML_LIMITED_BOTS.test('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), false);
});
