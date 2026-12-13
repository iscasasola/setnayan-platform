/**
 * 🚪 THE THREE DOORS MEMORIES' ⚙ CARRIES ARE ONE LIST WITH GALLERIES (Phase 8 · Host 2, owner question 27, 8 Dec:
 * "Add them as rows in the Memories ⚙ sheet, each shown only when it has something to open. No door is lost").
 *
 *   1. The rules: the recording only with Live Watch held and never in the iPhone app; Photo delivery and Guest Stories
 *      always; each to its real page.
 *   2. Both places read the one list: Galleries (doorways + the recording's words) and the ⚙ (`memoriesMoreDoors`), and
 *      the ⚙ draws it for hosts only, a row per door that opens its page.
 *   3. Life-Flash's "Show more" (question 31): one button under the cards, paging through the address, clamped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { memoriesMoreDoors, LIVE_RECORDING_WORDS } from '@/lib/memories-more-doors';
import { liveStudioControllerHref } from '@/lib/live-studio-control';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · each door shows only when it has something to open, and opens its own page', () => {
  const keys = (o: { ownsLiveWatch: boolean; storeShell: boolean }) => memoriesMoreDoors('ev1', o).map((d) => d.key);
  assert.deepEqual(keys({ ownsLiveWatch: true, storeShell: false }), ['live-recording', 'photo-delivery', 'memories']);
  assert.deepEqual(keys({ ownsLiveWatch: false, storeShell: false }), ['photo-delivery', 'memories'], 'no Live Watch, no recording row');
  assert.deepEqual(keys({ ownsLiveWatch: true, storeShell: true }), ['photo-delivery', 'memories'], 'the iPhone app opens no paid web extra');
  const doors = memoriesMoreDoors('ev1', { ownsLiveWatch: true, storeShell: false });
  assert.equal(doors.find((d) => d.key === 'live-recording')!.href, liveStudioControllerHref('ev1'));
  assert.equal(doors.find((d) => d.key === 'live-recording')!.name, LIVE_RECORDING_WORDS.open);
  assert.equal(doors.find((d) => d.key === 'photo-delivery')!.href, '/dashboard/ev1/studio/photo-delivery');
  assert.equal(doors.find((d) => d.key === 'memories')!.href, '/dashboard/ev1/alaala');
  for (const d of doors) assert.ok(d.name.trim() && d.line.trim(), `${d.key} has no words`);
});

test('2 · Galleries and the Memories ⚙ read the one list; the ⚙ draws it for hosts, a row per door', () => {
  const galleries = read('app/dashboard/[eventId]/galleries/page.tsx');
  assert.match(galleries, /galleriesDoorways\(base\)\.map/);
  assert.match(galleries, /name: LIVE_RECORDING_WORDS\.name,/);
  assert.doesNotMatch(galleries, /function DOORWAYS|addOnHeroCopy\('photo-delivery'\)|'Guest Stories'/, 'a second copy of the doors on Galleries');
  const sheet = read('app/dashboard/[eventId]/memories/_components/memories-settings.tsx');
  assert.match(sheet, /resolveAddOnState\(ent, eventId, 'live-studio-roam', 'couple'\)/, 'the recording rule reads the Galleries page’s own SKU');
  assert.match(sheet, /const doors = memoriesMoreDoors\(eventId, \{ ownsLiveWatch: liveWatch\?\.state === 'launch', storeShell \}\);/);
  assert.match(sheet, /doors\.map\(\(d\) => \(\s*<Link key=\{d\.key\} href=\{d\.href\}/, 'each door is a row that opens its page');
  // A coordinator gets the rules only — the doors are the hosts'.
  const coord = sheet.indexOf("if (role === 'coordinator') return");
  assert.ok(coord > -1 && coord < sheet.indexOf('memoriesMoreDoors(eventId'), 'a coordinator reached the hosts’ doors');
});

test('3 · Life-Flash: one “Show more” under the cards, paging by the address, clamped to what exists', () => {
  const page = read('app/dashboard/(account)/life-flash/page.tsx');
  assert.match(page, /const morePages = Math\.min\(Math\.max\(0, Math\.floor\(Number\(sp\.more\) \|\| 0\)\), pagesTotal - 1\);/);
  assert.match(page, /const surfaced = scoped\.moments\.slice\(0, REEL_PAGE_SIZE \* \(morePages \+ 1\)\);/, 'only the surfaced moments are signed');
  assert.match(page, /const hasMore = scoped\.moments\.length > surfaced\.length;/);
  assert.match(page, /<ScrollReel moments=\{reelMoments\} \/>\s*\{hasMore \? \(/, 'the button sits under the cards');
  assert.match(page, /label="Show more" href=\{scopeHref\(activeScopeKey, morePages \+ 1\)\}/);
  // A scope pill starts its scope from the first page.
  assert.match(page, /href=\{scopeHref\(o\.key\)\}/);
});
