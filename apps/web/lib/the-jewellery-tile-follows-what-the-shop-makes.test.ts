/**
 * 💎 THE CHAT'S JEWELLERY TILE AND INVITE FOLLOW WHAT THE SHOP MAKES — Jewellery Maker V2.
 *
 * Owner, 22 Dec 2026, verbatim: *"keep building the next versions of the makers"*. With earrings, necklaces and
 * headpieces under the same tool, a shop that makes more than rings must not keep asking couples to "Design a ring".
 *
 *   1. A rings-only shop (and a library saved before V2) keeps the shipped words: "Design a ring", "Ask for a ring
 *      design", and the ring invite word for word.
 *   2. A shop that makes more than one piece says "Design jewellery" / "Ask for a jewellery design", names its pieces,
 *      and posts the jewellery invite. A shop that makes one other piece names that piece.
 *   3. Both invites draw the invite card (old ring invites in chats read as before); the card's words follow.
 *   4. The maker's own title, the ＋ tiles and the server's status read all come from the same words.
 *
 * SABOTAGE (22 Dec, then reverted):
 *   · `ringTileText` returns `RING_TILE_WORDS` for every shop                          → 2 RED.
 *   · `isRingInvite` checks `RING_INVITE_WORDS` only                                    → 3 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JEWEL_INVITE_BODY, RING_INVITE_BODY, RING_TILE_LINES, RING_TILE_WORDS, piecesOf, ringInviteBodyFor, ringShopTemplate, ringTileText } from './ring-maker';
import { JEWEL_INVITE_WORDS, RING_INVITE_WORDS, isJewelInvite, isRingInvite } from './chat-card-lines';

const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

test('1 · a rings-only shop keeps the shipped words and invite', () => {
  const old = ringShopTemplate() as Record<string, unknown>;
  delete old.pieces;
  const pieces = piecesOf(old as never);
  assert.deepEqual(pieces, ['ring']);
  assert.deepEqual(ringTileText(pieces), { words: { ...RING_TILE_WORDS }, lines: { ...RING_TILE_LINES } });
  assert.equal(ringTileText([]).words.couple, 'Design a ring');
  assert.equal(ringInviteBodyFor(pieces), RING_INVITE_BODY);
  assert.equal(RING_TILE_WORDS.couple, 'Design a ring');
});

test('2 · a shop that makes more says jewellery and names its pieces', () => {
  const t = ringTileText(['ring', 'earrings', 'necklace']);
  assert.equal(t.words.couple, 'Design jewellery');
  assert.equal(t.words.vendor, 'Ask for a jewellery design');
  assert.equal(t.lines.couple, 'Rings, earrings and necklaces · send it to the jeweller');
  assert.match(t.lines.vendor, /Jewellery Maker/);
  assert.equal(ringInviteBodyFor(['ring', 'headpiece']), JEWEL_INVITE_BODY);
  assert.equal(ringTileText(['earrings']).words.couple, 'Design earrings');
  assert.equal(ringTileText(['necklace']).words.couple, 'Design a necklace');
  assert.equal(ringTileText(['headpiece']).words.vendor, 'Ask for a headpiece design');
  assert.equal(ringInviteBodyFor(['earrings']), JEWEL_INVITE_BODY);
  for (const k of [['ring', 'earrings'], ['necklace'], ['ring', 'necklace', 'headpiece', 'earrings']] as const) {
    const w = ringTileText(k);
    assert.ok(!/₱|\d/.test(`${w.words.couple}${w.lines.couple}`), 'no amount in the couple’s words');
  }
});

test('3 · both invites draw the card; the card says which', () => {
  assert.ok(RING_INVITE_BODY.startsWith(RING_INVITE_WORDS) && isRingInvite(RING_INVITE_BODY) && !isJewelInvite(RING_INVITE_BODY));
  assert.ok(JEWEL_INVITE_BODY.startsWith(JEWEL_INVITE_WORDS) && isRingInvite(JEWEL_INVITE_BODY) && isJewelInvite(JEWEL_INVITE_BODY));
  const card = src('app/_components/chat/cards/ring-invite-card.tsx');
  assert.match(card, /jewellery \? JEWEL_INVITE_CARD_WORDS : RING_INVITE_CARD_WORDS/);
  assert.match(card, /title: 'Design your rings with us'/);
  assert.match(card, /title: 'Design your jewellery with us'/);
  assert.match(src('app/_components/chat-message-stream.tsx'), /jewellery=\{isJewelInvite\(m\.body\)\}/);
});

test('4 · the tiles, the title and the server read share the words', () => {
  const sheet = src('app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet.tsx');
  assert.ok(!/RING_TILE_(WORDS|LINES)/.test(sheet), 'the ＋ tiles read the shop’s words, not the fixed ring words');
  assert.match(sheet, /\{ringOn\.words\.couple\}/);
  assert.match(sheet, /\{ringOn\.words\.vendor\}/);
  assert.match(src('app/_components/ring-maker/ring-plus.tsx'), /ringTileText\(r\.pieces \?\? \[\]\)/);
  assert.match(src('app/_components/ring-maker/ring-designer.tsx'), /return ringTileText\(pieces\)\.words\.couple;/);
  const actions = src('app/_components/ring-maker/ring-actions.ts');
  assert.match(actions, /body: ringInviteBodyFor\(piecesOf\(options\.data\)\)/);
  assert.match(actions, /pieces: on\.data \?\? \[\]/);
});
