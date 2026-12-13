/**
 * ⏹ ENDING A LIVE ASKS ONCE, AND GUESTS ARE TOLD IT ENDED (Phase 8, board `layout-lock-card.html`, owner questions 41 and
 * 42, 8 Dec 2026: "Should “End broadcast” ask first? … Yes, ask once" · "Tell guests when the live has ended? … Yes").
 *
 *   1. One confirm, in the board's words; never "cannot be undone" (a new live can start).
 *   2. Every End control a host can press asks it before the action runs: the control room (`/panood/control`), the
 *      setup page's Go live card, and the broadcast control room's toggle.
 *   3. The guest's watch block says the live ended, and only for 'ended' (never in place of "reconnecting").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { END_BROADCAST_CONFIRM } from '@/lib/live-studio-go-live-confirm';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · the confirm says what happens, in the board’s words, and promises no "undo" either way', () => {
  assert.equal(END_BROADCAST_CONFIRM.title, 'End the broadcast?');
  assert.equal(END_BROADCAST_CONFIRM.body, 'Guests stop watching now. You can go live again later; it starts a new video.');
  assert.doesNotMatch(`${END_BROADCAST_CONFIRM.title} ${END_BROADCAST_CONFIRM.body}`, /cannot be undone/i);
});

test('2 · every End control asks before its action runs', () => {
  const transport = read('app/panood/control/[eventId]/transport-row.tsx');
  const ask = transport.indexOf('await confirm(END_BROADCAST_CONFIRM)');
  assert.ok(ask > -1 && ask < transport.indexOf('endPanoodBroadcast(eventId)', ask), 'the control room ends before it asks');

  const card = read('app/dashboard/[eventId]/studio/panood/setup/go-live-card.tsx');
  const end = card.slice(card.indexOf('async function handleEnd()'));
  assert.ok(end.indexOf('await confirm(END_BROADCAST_CONFIRM)') > -1, 'the setup card’s End no longer asks');
  assert.ok(end.indexOf('await confirm(END_BROADCAST_CONFIRM)') < end.indexOf('endPanoodBroadcast(eventId)'));

  const room = read('app/dashboard/[eventId]/studio/panood/broadcast/control-room.tsx');
  assert.match(room, /if \(next \? !\(await confirm\(GO_LIVE_CONFIRM\)\) : !\(await confirm\(END_BROADCAST_CONFIRM\)\)\) return;/, 'the console’s toggle ends without asking');
});

test('3 · the guest is told the live ended — only when it did', () => {
  const embed = read('app/[slug]/_components/watch-live-embed.tsx');
  assert.match(embed, /state === 'ended' \? \([\s\S]*?The live has ended\. Thank you for watching\./);
  // Order: unreadable → ended → reconnecting → the default line. 'ended' never borrows the reconnecting words.
  const ended = embed.indexOf("state === 'ended'");
  const reconnecting = embed.indexOf("state === 'reconnecting'");
  assert.ok(ended > -1 && ended < reconnecting);
});
