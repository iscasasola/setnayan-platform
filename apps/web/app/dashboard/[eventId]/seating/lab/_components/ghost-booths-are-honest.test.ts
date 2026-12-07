/**
 * ghost-booths-are-honest.test.ts — A GHOST BOOTH IS A CLAIM, AND A FAILED READ MAKES NONE (U13, 7 Dec 2026).
 *
 * The dashed "STILL NEED · Photographer" booths in the couple's 3D room (`NEXT_PUBLIC_PLAN3D_BOOTH_ADS`, measured ON in
 * the production bundle on 7 Dec 2026: the ghost-booths module compiles to `envFlagEnabled("true")`). The room read
 * the couple's bookings, logged a refusal, and then fed `vendorRows ?? []` in — so a refused read drew a booth for every
 * category they had ALREADY BOOKED, telling them to go and book it. A delegate without Suppliers is worse: RLS filters,
 * it does not refuse, so their `[]` arrives with no error at all.
 *
 * And the owner-locked "per-booth dismissible" (DECISION_LOG 2026-07-08, "ON by default, per-booth dismissible + one
 * master toggle") had its two functions written and never called. They are reached now through the switch's own action.
 *
 * The pure rule is unit-tested in lib/ghost-booths.test.ts (`ghostBoothChoice`). This file holds the WIRING: that the
 * room, the settings and the writes go through it. Each claim is anchored per file.
 * SABOTAGES (7 Dec 2026, each run → red → restored): the room fed `choice.suggest ?? []` regardless of a read → RED ·
 * `viewerReadsBookings: true` hard-coded in the reader → RED · the dismiss read's `if (readError) throw` removed → RED ·
 * the `ghost=dismiss` delegation removed from `setGhostBoothsEnabled` → RED · the page counting `gb.dismissed?.length`
 * for "Show the N you hid again" (Cale-Ice's hidden Florist is booked, so the link changed nothing) → RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..', '..', '..');
const read = (...p: string[]) => stripComments(readFileSync(join(...p), 'utf8'));
const ROOM = read(HERE, 'seating-room.tsx');
const PAGE = read(HERE, '..', '..', 'page.tsx');
const ACTIONS = read(HERE, '..', '..', 'actions.ts');
const EDITOR = read(HERE, '..', '..', '_components', 'seating-editor.tsx');
const READER = read(WEB, 'lib', 'ghost-booths.server.ts');

/** The body of `function NAME(` up to the next top-level function. */
function fnBody(src: string, name: string): string {
  const at = src.indexOf(`function ${name}(`);
  assert.ok(at > -1, `${name} moved — this guard is blind`);
  const next = src.slice(at + 10).search(/\n(?:export )?(?:async )?function /);
  return src.slice(at, next === -1 ? undefined : at + 10 + next);
}

test('the room draws ghost booths only from a choice that was read, and only while switched on', () => {
  assert.match(ROOM, /readGhostBoothChoice\(supabase, eventId, viewer, 'SeatingLabPage'\)/, 'the room asks the shared reader');
  assert.match(ROOM, /ghostBoothsEnabled = choice\.enabled === true;/, 'an unread switch is not "on"');
  assert.match(ROOM, /if \(ghostBoothsEnabled && choice\.suggest\) \{\s*ghostBooths = placeGhostBooths\(choice\.suggest,/, 'no suggestion list, no booth');
  assert.doesNotMatch(ROOM, /from\('event_vendors'\)\.select\('category'\)/, 'the room reads the bookings for ghosts on its own again');
  assert.doesNotMatch(ROOM, /choice\.suggest \?\?|vendorRows \?\? \[\]/, 'an unread booking list is read as empty again');
});

test('the reader asks both rows once per render and lets only a viewer who reads every booking be suggested anything', () => {
  assert.match(READER, /askedOnce\(supabase, 'event_vendors\.category', \[eventId\]/);
  assert.match(READER, /askedOnce\(supabase, 'event_floor_plan\.ghost_booths', \[eventId\]/);
  assert.match(READER, /error: bookings\.error/, 'a refused booking read reaches the rule');
  assert.match(READER, /error: prefs\.error/, 'a refused prefs read reaches the rule');
  assert.match(READER, /viewerReadsBookings: viewerAreaLevel\(viewer, 'vendors'\) !== null/, 'the RLS rule\'s twin, not a constant');
});

test('the settings list "Not needed" only from the same read, and the switch only when it was read', () => {
  assert.match(PAGE, /readGhostBoothChoice\(supabase, eventId, viewer, 'SeatingPage'\)/);
  assert.match(PAGE, /ghostBoothsEnabled = gb\.enabled \?\? undefined;/, 'an unread switch draws no switch, never a false Off');
  assert.match(PAGE, /ghostBoothSuggestions = gb\.suggest \?/, 'an unread booking list lists nothing');
  assert.match(PAGE, /ghostBoothsHidden = gb\.restorable\?\.length \?\? 0;/, '"Show the N you hid" counts only the ones that would come back');
  assert.doesNotMatch(PAGE, /gb\.dismissed\?\.length/, 'a hidden category booked since is counted again — the link would change nothing');
  assert.match(EDITOR, /ghostBoothsEnabled === true && \(ghostBoothSuggestions\?\.length \|\| ghostBoothsHidden > 0\)/);
  const at = EDITOR.indexOf('data-ghost-booths-not-needed');
  assert.ok(at > -1, 'the "Not needed" block moved — this guard is blind');
  const block = EDITOR.slice(at, at + 3000);
  assert.match(block, /<form key=\{g\.category\} action=\{setGhostBoothsEnabled\}>/, 'each suggestion posts to the switch\'s route');
  assert.match(block, /name="ghost" value="dismiss"/);
  assert.match(block, /name="category" value=\{g\.category\}/);
  assert.match(block, /name="ghost" value="restore"/, 'the hidden ones can be brought back');
  assert.doesNotMatch(block, /take it out of the room/, 'the room draws only the suggestions that find a free wall — a chip may name one it never drew');
});

test('"Not needed" and "Show again" are reached through the existing export — no new route', () => {
  const setter = fnBody(ACTIONS, 'setGhostBoothsEnabled');
  assert.match(setter, /if \(per === 'dismiss'\) return dismissGhostBooth\(formData\);/);
  assert.match(setter, /if \(per === 'restore'\) return restoreGhostBooths\(formData\);/);
  assert.doesNotMatch(ACTIONS, /export async function (dismissGhostBooth|restoreGhostBooths)\(/, 'each export is a Vercel route');
});

test('a failed read writes nothing, a write lands on an event with no floor row, and only real categories are hidden', () => {
  const dismiss = fnBody(ACTIONS, 'dismissGhostBooth');
  assert.match(dismiss, /if \(!isGhostBoothCategory\(category\)\) return;/);
  const readAt = dismiss.indexOf(".select('ghost_booths_dismissed')");
  const throwAt = dismiss.indexOf('if (readError) throw new Error(readError.message);');
  const writeAt = dismiss.indexOf('.upsert(');
  assert.ok(readAt > -1 && throwAt > readAt && writeAt > throwAt, 'a refused read must stop before the write (it would replace every hidden category)');
  assert.match(fnBody(ACTIONS, 'setGhostBoothsEnabled'), /\.upsert\(\{ event_id: eventId, ghost_booths_enabled: enabled,/, 'an update of no row is no error — and no switch');
  assert.match(fnBody(ACTIONS, 'restoreGhostBooths'), /await refuseLimitedHelper\(formData\.get\('event_id'\), 'seat_plan'\);/);
});
