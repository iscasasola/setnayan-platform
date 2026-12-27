import { SAY_UNCHECKED_AFTER_MS, noteRoomChecked, roomUncheckedSince, uncheckedLine } from './live-studio-room-checks';
import { lastKnown } from './use-last-known';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CHANNEL_HEARTBEAT_MS,
  CHANNEL_STALE_MS,
} from '@/lib/live-studio-channel-cameras';
import { stripComments } from '@/lib/strip-comments';
import {
  CHANNEL_REFRESH_MS,
  WORST_CASE_CARD_AGE_MS,
  shouldWatchChannels,
} from '@/lib/live-studio-channel-freshness';

/**
 * WHY THIS FILE EXISTS.
 *
 * The controller's honest status was already correct and already rendered — and a
 * card was still seen reading "Camera connected" over a heartbeat 140 seconds
 * stale, because the server component that computed it never ran again. These
 * hold the second half of that fix: the gate that decides whether to re-ask, the
 * cadence, and the wiring that carries it onto the page.
 */

/* ── THE GATE ──────────────────────────────────────────────────────────────── */

test('a control room with no seats bound watches nothing', () => {
  assert.equal(shouldWatchChannels({ channels: [] }), false);
  assert.equal(
    shouldWatchChannels({ channels: [{ hasSeat: false }, { hasSeat: false }] }),
    false,
  );
});

test('a bound seat is watched BEFORE anyone claims it — the waiting-host case', () => {
  // The direction of the lie a live-only or claimed-only gate would leave in
  // place: the host printed a card, scanned it on the phone, and is standing at
  // the laptop watching "Waiting for a camera" that nothing will ever update.
  assert.equal(shouldWatchChannels({ channels: [{ hasSeat: true }] }), true);
});

test('one bound seat among many unbound is enough', () => {
  assert.equal(
    shouldWatchChannels({
      channels: [{ hasSeat: false }, { hasSeat: true }, { hasSeat: false }],
    }),
    true,
  );
});

/* ── THE CADENCE ───────────────────────────────────────────────────────────── */

test('the refresh cadence is the heartbeat, not a number somebody picked', () => {
  // Derived, and pinned to its derivation rather than to a literal: polling on the
  // beat keeps the render from adding a second delay larger than the staleness
  // window the resolver already sized at 3x the beat.
  assert.equal(CHANNEL_REFRESH_MS, CHANNEL_HEARTBEAT_MS);
  assert.ok(
    CHANNEL_REFRESH_MS <= CHANNEL_STALE_MS,
    'refreshing slower than the staleness window would dominate the delay it exists to bound',
  );
});

test('the worst case a card can lie is stated, bounded, and made of both constants', () => {
  assert.equal(WORST_CASE_CARD_AGE_MS, CHANNEL_STALE_MS + CHANNEL_REFRESH_MS);
  // The whole point: bounded at all. Today it is unbounded.
  assert.ok(Number.isFinite(WORST_CASE_CARD_AGE_MS) && WORST_CASE_CARD_AGE_MS > 0);
  assert.ok(
    WORST_CASE_CARD_AGE_MS < 2 * CHANNEL_STALE_MS,
    'the render must not add more delay than the resolver itself tolerates',
  );
});

/* ── THE WIRING ────────────────────────────────────────────────────────────── */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
/**
 * Comment-stripped, via the repo's ONE stripper. The controller documents itself
 * heavily and names `<SetupSheet>` in prose long before it renders it — a raw
 * indexOf finds the sentence, not the element, and the ordering assertion below
 * then fails on correct code.
 */
const code = (p: string) => stripComments(read(p));

test('the controller actually mounts it, and outside the setup sheet', () => {
  const src = code('app/panood/control/[eventId]/page.tsx');
  assert.match(src, /<ChannelFreshness/, 'the controller does not mount ChannelFreshness');

  const mount = src.indexOf('<ChannelFreshness');
  const sheetOpen = src.indexOf('<SetupSheet>');
  assert.ok(mount > -1 && sheetOpen > -1);
  // Same rule ProgramBridgeHost is held to: the sheet unmounts what it contains,
  // and a refresher that dies when the host closes the sheet is the frozen card
  // back again.
  assert.ok(
    mount < sheetOpen,
    'ChannelFreshness moved inside SetupSheet — closing the sheet would freeze the cards again',
  );
});

test('it is fed hasSeat, so an unbound control room installs no timer', () => {
  const src = code('app/panood/control/[eventId]/page.tsx');
  assert.match(
    src,
    /<ChannelFreshness eventId=\{eventId\} channels=\{zones\.map\(\(z\) => \(\{ hasSeat: Boolean\(z\.camera\) \}\)\)\}/,
    'ChannelFreshness must be fed the real per-channel seat binding',
  );
});

test('the refresher reuses the shipped tick machinery rather than a second copy', () => {
  const src = code('app/panood/control/[eventId]/_components/channel-freshness.tsx');
  assert.match(src, /useVisibleTick/, 'must reuse useVisibleTick');
  assert.match(src, /router\.refresh\(\)/, 'must actually re-run the server render');
  assert.doesNotMatch(
    src,
    /visibilitychange|addEventListener/,
    'listener bookkeeping belongs in useVisibleTick, not re-implemented here',
  );
});

test('the day-of hook still delegates — its six surfaces keep one definition of "visible"', () => {
  const src = code('lib/use-day-of-live-refresh.ts');
  assert.match(src, /export function useVisibleTick/);
  assert.match(
    src,
    // ⏱ The one clock: `theDayIsOpenAt` (lib/event-clock.ts) — The Day's instants from the server's `eventClock`.
    /useVisibleTick\(\(\) => theDayIsOpenAt/,
    'useDayOfLiveTick must delegate to useVisibleTick, not keep its own listeners',
  );
  // A missing date installed no listeners before the extraction and must still.
  assert.match(src, /enabled: Boolean\(eventDate\)/);
  // Exactly one interval in the module: the extracted one.
  assert.equal(
    (src.match(/setInterval\(/g) ?? []).length,
    1,
    'a second setInterval means the extraction left a copy behind',
  );
});

test('a check that did not answer keeps the control room, and only a real answer refreshes or closes it', () => {
  const web = (p: string) => code(p);
  const page = web('app/panood/control/[eventId]/page.tsx');
  // Every "not checked" is drawn by the page, inside the same `KeepRoom` as the room itself.
  assert.match(page, /if \(gate\.refused\) return notChecked\(eventId\);/);
  assert.match(page, /if \(mayRun === 'unread'\) return notChecked\(eventId\);/);
  assert.match(page, /catch \(err\) \{\s*unstable_rethrow\(err\);/);
  assert.match(page, /<KeepRoom read="none">/);
  assert.match(page, /<KeepRoom read=\{partRead \? 'part' : 'all'\}>/);
  // The layout stands above the room: a refused read answered there would take it away.
  assert.doesNotMatch(web('app/panood/control/[eventId]/layout.tsx'), /Unreadable|refused/);
  const gate = web('app/panood/control/[eventId]/gate.tsx');
  assert.match(gate, /if \(seat === 'unread'\) return \{ refused: true as const \};/);
  assert.match(gate, /if \(seat === 'no'\) redirect\(`\/dashboard\/\$\{eventId\}`\);/);
  // A press in the room: a check that did not answer says "not saved" and stays.
  assert.match(web('app/panood/control/[eventId]/actions.ts'), /if \(may === 'unread'\) throw new Error\(PANOOD_REFUSAL\.write\);\s*if \(may === 'no'\) redirect\('\/dashboard'\);/);
  assert.match(web('app/panood/control/[eventId]/screens-actions.ts'), /if \(may === 'unread'\) throw new Error\(PANOOD_REFUSAL\.write\);/);
  // The heartbeat asks before it refreshes.
  const beat = web('app/panood/control/[eventId]/_components/channel-freshness.tsx');
  assert.match(beat, /if \(answer === 'unread'\) noteRoomChecked\(false\);\s*else if \(answer === 'newer' && pageIsKept\(document\)\) window\.dispatchEvent\(new CustomEvent\(NEWER_VERSION_WAITS, \{ detail: 'still' \}\)\);\s*else router\.refresh\(\);/);
  assert.match(beat, /'x-deployment-id': deployment/, 'asked where the refresh itself will be answered');
  assert.match(beat, /build === THIS_BUILD \? 'read' : 'newer'/);
  assert.match(web('app/api/live-studio/room/route.ts'), /\{ room, build: THIS_BUILD \}/);
});

test('the operator reads about a gap that lasts a minute, and it clears once everything was read', () => {
  assert.equal(uncheckedLine({ since: null, now: 1e9, onAir: true }), null);
  assert.equal(uncheckedLine({ since: 0, now: SAY_UNCHECKED_AFTER_MS - 1, onAir: true }), null);
  assert.equal(uncheckedLine({ since: 0, now: SAY_UNCHECKED_AFTER_MS, onAir: true }), 'We can’t check this event right now. The show goes on.');
  assert.equal(uncheckedLine({ since: 0, now: SAY_UNCHECKED_AFTER_MS, onAir: false }), 'We can’t check this event right now.');
  noteRoomChecked(false);
  const first = roomUncheckedSince();
  assert.notEqual(first, null);
  noteRoomChecked(false);
  assert.equal(roomUncheckedSince(), first, 'the first miss counts');
  noteRoomChecked(true);
  assert.equal(roomUncheckedSince(), null);
});

test('one missing answer keeps the last one, a real answer counts at once', () => {
  let known: { value: string } | null = null;
  const next = (value: string, unread: boolean) => {
    const now = lastKnown(known, value, unread);
    known = now.known;
    return now.value;
  };
  assert.equal(next('closed', true), 'closed', 'nothing known yet');
  assert.equal(next('cam1', false), 'cam1');
  assert.equal(next('closed', true), 'cam1');
  assert.equal(next('closed', true), 'cam1');
  assert.equal(next('closed', false), 'closed', 'a real no');
  assert.equal(next('cam1', true), 'closed');
  const page = code('app/panood/control/[eventId]/page.tsx');
  assert.match(page, /const airUnread = zonesUnreadable \|\| camerasUnread \|\| !windowRead\.ok;/);
  assert.equal(page.match(/airUnread=\{airUnread\}/g)?.length, 2, 'the program window and the desktop app');
  assert.match(page, /slotsUnread=\{zonesUnreadable \|\| camerasUnread\}/);
});

test('no press in the control room is a plain form: a failed one would take the room away', () => {
  const page = code('app/panood/control/[eventId]/page.tsx');
  assert.doesNotMatch(page, /<form\b/);
  assert.match(page, /<StayForm door="pubPanood\.cutToMainStage" action=\{cutToMainStage\}>/);
  assert.match(code('app/panood/control/[eventId]/transport-row.tsx'), /\.catch\(\(err: unknown\): GoLiveResult => \{\s*unstable_rethrow\(err\);/);
});

test('somebody taken off the event is led to their own home, by the heartbeat as by a press', () => {
  const gate = code('app/panood/control/[eventId]/gate.tsx');
  assert.match(gate, /if \(!event\) redirect\('\/dashboard'\);/);
  assert.match(gate, /if \(!liveStudioRoamEnabled\(\)\) notFound\(\);/);
});
