/**
 * 🏆 + 📷 THE SEAT CAMERA SHOWS ITS EVENT'S CHALLENGES, AND SAYS "CLOSED" BEFORE THE FIRST SHOT — live fault 1 Dec 2026.
 *
 * The owner opened his own seat camera for `cale-ice`: no challenge showed, though the event held 26 live, approved
 * challenges with a materialised board (board_slot 1–10, re-ranked 03:27:30 that morning). The cause was code, not a
 * setting: the one camera drew the challenge pill only for a guest (`off: !!seat` in `useGuestChallenges`, and
 * `!seat` on the pill), because the board is read from the guest session. Now:
 *   1. `fetchSeatChallenges` reads a seat's board — the guest reader when the seat was handed to a guest; otherwise the
 *      event's live general challenges, board-only once a board exists, tokens in the event's words, never "completed";
 *   2. the seat page hands that board to the camera, which draws the same pill (as prompts, nothing completed);
 *   3. a seat camera outside its window, or on a put-away event, draws a closed door — never a shutter that would take
 *      a shot it cannot send.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { fetchSeatChallenges } from '@/lib/papic-games';
import { seatGateWords } from '@/lib/papic-guest-gate-words';
import type { GuestMissionRow } from '@/lib/papic-missions';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only' || request.endsWith('.css')) return {};
    return load.call(this, request, ...rest);
  };
}

const WEB = join(__dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

process.env.NEXT_PUBLIC_PAPIC_GAMES_V1 = 'true';

/** A Supabase stand-in: the missions table query and the guest RPC. */
function fakeDb(opts: { rows?: unknown[]; rpcRows?: unknown[]; error?: boolean }) {
  const seen: { filters: Array<[string, string, unknown]>; rpc: string | null } = { filters: [], rpc: null };
  const q = {
    select: () => q,
    eq: (c: string, v: unknown) => (seen.filters.push(['eq', c, v]), q),
    is: (c: string, v: unknown) => (seen.filters.push(['is', c, v]), q),
    order: () => q,
    then: (res: (v: unknown) => unknown) =>
      Promise.resolve(opts.error ? { data: null, error: { message: 'boom' } } : { data: opts.rows ?? [], error: null }).then(res),
  };
  return {
    seen,
    client: {
      from: () => q,
      rpc: async (name: string) => {
        seen.rpc = name;
        return opts.error ? { data: null, error: { message: 'boom' } } : { data: opts.rpcRows ?? [], error: null };
      },
    } as never,
  };
}

const row = (over: Partial<GuestMissionRow> & { created_at?: string }) => ({
  mission_id: 'm',
  mission_type: 'prompt',
  prompt: 'p',
  vendor_id: null,
  target_guest_id: null,
  target_role: null,
  source: 'setnayan',
  capture_kind: 'photo',
  library_id: 1,
  board_slot: null,
  ...over,
});

test('1 · a seat with no guest reads the live board, board-only, in the event’s words, never completed', async () => {
  const db = fakeDb({
    rows: [
      row({ mission_id: 'a', board_slot: 1, prompt: 'Ten seconds to camera: your message for {host}.' }),
      row({ mission_id: 'b', board_slot: 2, prompt: 'Catch the newlyweds mid-kiss.' }),
      row({ mission_id: 'off', board_slot: null, prompt: 'Off the board.' }),
    ],
  });
  const got = await fetchSeatChallenges(db.client, { eventId: 'ev', guestId: null, words: { organizer: 'couple', eventWord: 'wedding' } });
  assert.equal(got.measured, true);
  assert.deepEqual(got.missions.map((m) => m.mission_id), ['a', 'b'], 'an off-board challenge showed while a board exists');
  assert.equal(got.missions[0]!.prompt, 'Ten seconds to camera: your message for the couple.');
  assert.ok(got.missions.every((m) => m.completed === false && m.consent_shared === false));
  // The same filters the guest reader applies for a guest with no side and no role.
  for (const f of [['eq', 'event_id', 'ev'], ['eq', 'is_active', true], ['eq', 'approved', true], ['is', 'target_guest_id', null], ['is', 'target_role', null]]) {
    assert.ok(db.seen.filters.some((x) => JSON.stringify(x) === JSON.stringify(f)), `missing filter ${f.join(' ')}`);
  }
});

test('1b · no board yet → every live challenge (the guest reader’s fail-soft); a failed read is not "no challenges"', async () => {
  const soft = await fetchSeatChallenges(fakeDb({ rows: [row({ mission_id: 'x' }), row({ mission_id: 'y' })] }).client, { eventId: 'ev', guestId: null });
  assert.deepEqual(soft.missions.map((m) => m.mission_id), ['x', 'y']);
  const failed = await fetchSeatChallenges(fakeDb({ error: true }).client, { eventId: 'ev', guestId: null });
  assert.equal(failed.measured, false);
});

test('1c · a seat handed to a guest asks the guest reader for that guest', async () => {
  const db = fakeDb({ rpcRows: [{ ...row({ mission_id: 'g' }), vendor_name: null, completed: true, consent_shared: true }] });
  const got = await fetchSeatChallenges(db.client, { eventId: 'ev', guestId: 'guest-1' });
  assert.equal(db.seen.rpc, 'papic_guest_missions');
  assert.equal(got.missions[0]!.completed, false, 'a seat never shows a challenge as completed — it cannot complete one');
});

test('2 · the camera in seat mode draws the challenge pill from the board its page handed it', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PapicGuestCapture } = await import('./guest/_components/papic-guest-capture');
  const props = {
    guestName: '',
    eventName: 'Indalecio & Claire',
    eventId: 'e-1',
    initialRemaining: 0,
    total: 0,
    termsAccepted: true,
    capApplies: false,
    sponsorShare: false,
    eventStyle: 'orig' as never,
    faceMode: 'mode_a' as never,
    embedded: false,
    exitTo: { slug: 'cale-ice', tab: 'live' },
    dress: null,
    seat: { token: 'seat-token', geoEnabled: false },
  };
  const board = {
    missions: [{ ...row({ mission_id: 'a', board_slot: 1, prompt: 'Catch the newlyweds mid-kiss.' }), vendor_name: null, completed: false, consent_shared: false }],
    paused: false,
  };
  const withBoard = renderToStaticMarkup(React.createElement(PapicGuestCapture, { ...props, seatChallenges: board } as never));
  assert.match(withBoard, /data-camera-challenge/, 'the seat camera drew no challenge pill while its event has one');
  assert.match(withBoard, /Challenges · <b>1 left<\/b>/);
  const none = renderToStaticMarkup(React.createElement(PapicGuestCapture, { ...props, seatChallenges: null } as never));
  assert.doesNotMatch(none, /data-camera-challenge/, 'a board that could not be read drew a pill');
});

test('3 · the seat page reads the board and gates the camera before drawing it', () => {
  const page = read('app/papic/seat/[token]/page.tsx');
  assert.match(page, /fetchSeatChallenges\(admin,/);
  assert.match(page, /seatChallenges=\{seatChallenges\}/);
  const gate = page.indexOf('await seatCameraWindow(');
  const door = page.indexOf('seatGateWords(');
  const camera = page.indexOf('<PapicGuestCapture');
  assert.ok(gate > 0 && door > gate && camera > door, 'the closed door is not decided before the camera draws');
  assert.match(page, /eventAcceptsNewCaptures\(admin,/);
  const panel = read('app/papic/guest/_components/papic-challenge-panel.tsx');
  assert.doesNotMatch(panel, /off = false|off: !!seat/, 'the seat switch-off is back');
  const camera2 = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.doesNotMatch(camera2, /!exhausted && !seat \? <span className="inline-flex" data-tour="camera-challenge">/);
});

test('4 · the closed words name the day, and never show a shutter', () => {
  const early = seatGateWords('not_started', '2026-12-18', 'Indalecio & Claire');
  assert.match(early.title, /isn’t open yet/);
  assert.match(early.sub, /December/);
  assert.match(seatGateWords('closed', null, 'X').title, /has closed/);
  assert.match(seatGateWords('put_away', null, 'X').title, /isn’t taking photos/);
});
