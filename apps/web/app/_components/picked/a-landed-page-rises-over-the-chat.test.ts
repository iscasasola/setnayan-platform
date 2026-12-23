/**
 * 🥞 A LANDED PAGE RISES OVER THE CHAT (23 Dec 2026). On a phone a link straight to `?tab=details` or `?tab=schedule` showed
 * the chat: the client's screen and the risen page both draw on <body> at the same level, the page was put there first, and
 * so it sat UNDER the client's screen. Seen in `/dev/clients-lab?v=pick&page=schedule` at 360.
 *   1 · the shell lets a page rise only after its own screen is on <body>, never in the same commit;
 *   2 · the client's name may take two lines on a small phone (it read "Reyes…").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const shell = stripComments(readFileSync(join(__dirname, 'picked-shell.tsx'), 'utf8'));

test('1 · a page rises only once the screen under it is on <body>', () => {
  assert.match(shell, /useEffect\(\(\) => \{\s*if \(host\) setAwake\(true\);\s*\}, \[host\]\);/);
  assert.equal((shell.match(/setAwake\(true\)/g) ?? []).length, 1, 'something else wakes the page early');
  assert.match(shell, /const rises = homePage !== null && awake && !split;/);
});

test('2 · the name on a small phone is not one cut line', () => {
  assert.match(shell, /<span className="[^"]*max-\[419px\]:line-clamp-2[^"]*" data-picked-title="">\{title\}<\/span>/);
});

test('3 · a floating row inside this full screen stands at its foot, not a hidden menu\'s height above it', () => {
  assert.match(shell, /const AT_THE_FOOT = \{ '--sn-bottomdock-h': 'env\(safe-area-inset-bottom, 0px\)' \}/);
  assert.match(shell, /data-picked-risen="" style=\{AT_THE_FOOT\}>/);
  assert.match(shell, /data-picked-more-page=\{extra\.id\} style=\{AT_THE_FOOT\}>/);
  const row = stripComments(readFileSync(join(__dirname, '../../vendor-dashboard/_components/supplier-thumb-row.tsx'), 'utf8'));
  assert.match(row, /useThumbRoom\(fitRef\);/, 'the page keeps no room, so its last lines sit under the row');
});
