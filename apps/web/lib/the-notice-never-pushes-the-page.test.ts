/**
 * the-notice-never-pushes-the-page.test.ts — "Setnayan was updated" floats over the page (owner, 2 Dec 2026: "reload
 * must be a popup? it misaligns the design"). In the flow it pushed the header and the page down.
 * Held: its wrapper is FIXED under the safe area, sits above the nav and below the modal, takes no tap but its own,
 * and the notice is never drawn in an unpositioned wrapper.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..');
const NOTICE = stripComments(readFileSync(join(WEB, 'app/_components/stale-tab-notice.tsx'), 'utf8'));
const CSS = readFileSync(join(WEB, 'app/globals.css'), 'utf8');
const place = /const FLOATING_NOTICE_PLACE =\s*'([^']+)'/.exec(NOTICE)?.[1] ?? '';

test('the flow wrapper is the fixed floating place', () => {
  assert.match(NOTICE, /<div\s+data-app-chrome=""\s+data-stale-tab-notice=""\s+className=\{FLOATING_NOTICE_PLACE\}/);
  assert.match(place, /(?:^|\s)fixed(?:\s|$)/, 'the notice wrapper is not fixed — it would push the page down');
  assert.match(place, /top-\[calc\(\d+px\+env\(safe-area-inset-top\)\)\]/, 'it does not stand under the safe area');
  assert.match(place, /pl-\[max\(1rem,var\(--sn-safe-l\)\)\] pr-\[max\(1rem,var\(--sn-safe-r\)\)\]/, 'lost the 16 px gutters that clear the side insets');
  assert.match(place, /pointer-events-none/, 'it blocks taps on the page');
  assert.match(NOTICE, /FLOATING_NOTICE_CARD =\s*`[^`]*pointer-events-auto/, 'Reload and Hide would take no tap');
});

test('above the header, below the modal', () => {
  const z = (n: string) => Number(new RegExp(`--sn-z-${n}:\\s*(\\d+);`).exec(CSS)?.[1]);
  assert.match(place, /(?:^|\s)z-sn-pop(?:\s|$)/);
  assert.ok(z('pop') > z('nav') && z('pop') < z('modal'));
});

test('no element of the notice is drawn without the fixed wrapper', () => {
  assert.equal((NOTICE.match(/data-stale-tab-notice=""/g) ?? []).length, 1);
  assert.doesNotMatch(NOTICE, /data-stale-tab-notice="" className="px-4"/, 'the in-flow wrapper is back');
});
