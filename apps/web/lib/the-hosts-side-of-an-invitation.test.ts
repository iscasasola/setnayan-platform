/**
 * THE HOSTS' SIDE OF AN INVITATION (walk 2 Jan 2027: hosts on a Setnayan without shops bring their own florist).
 *   1 · the last step of the walk has Send invite in the foot, once;
 *   2 · somebody who joined and waits for a yes leads Today, and My list says so and opens the answer;
 *   3 · Approve says that it books;
 *   4 · booked with no price written: no payment is asked for.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { LIST_WORDS, buildMyList, linkOf } from './my-list';
import { JOINED_NOT_LET_IN_LINE, JOINED_WAITING_LINE, joinedLine, supplierInviteStatus } from './supplier-invite-status';
import { CLAIM_ASK_SHORT_LINE, claimAskLine, claimStandingsOf } from './claim-access-asks';
import { BOOK_STATUS_NO_PRICE, teamRowOf, type TeamRowFacts } from './your-team-rows';
import type { ShortlistFolder } from './shortlist-taxonomy';

const WEB = join(import.meta.dirname, '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const joined = supplierInviteStatus({ status: 'claimed', sentAt: null, expiresAt: null }, 0)!;

const listOf = (v: Record<string, unknown>, over: Record<string, unknown> = {}) =>
  buildMyList({
    eventId: 'E1',
    folders: [
      { tiles: [{ tile: 'florist', label: 'Florist', vendors: [{ vendorId: 'v1', name: 'Ate Luz Blooms', photoUrl: null, planGroupId: null, status: 'considering', threadId: null, href: '/x', marketplaceVendorId: null, ...v }] }] },
    ] as unknown as ShortlistFolder[],
    standings: {},
    payHrefByVendorId: {},
    starredVendorIds: new Set(),
    inviteStatusByVendorId: { v1: joined },
    ...over,
  });

test('1 · Send invite stands in the foot of the last step, and only there', () => {
  const walk = src('app/dashboard/[eventId]/_components/add-your-own-walk.tsx');
  const foot = walk.slice(walk.indexOf('sticky bottom-0'));
  assert.match(foot, /\{step === 4 \? \([\s\S]*<SupplierShareButton[^>]*prepareOnMount main \/>/);
  assert.match(walk, /initial=\{created\.invite\}\s*sendInFoot/);
  assert.match(src('app/dashboard/[eventId]/_components/supplier-connect-panel.tsx'), /\{sendInFoot \? null : <SupplierShareButton/);
});

test('2 · joined and not answered: My list says it waits for the hosts, and a press opens the answer', () => {
  const row = listOf({}, { claimStandings: claimStandingsOf([{ event_vendor_id: 'v1', status: 'pending', decisions: {} }]) }).groups[0]!.rows[0]!;
  assert.equal(row.line, LIST_WORDS.waitsForYou);
  assert.equal(row.href, '/dashboard/E1/access-requests');
  assert.equal(row.waitsForYou, true);
  assert.match(src('app/dashboard/[eventId]/vendors/_components/my-list.tsx'), /const opensRecord = \(r: ListRow\) => !r\.waitsForYou && /, 'a press opens the record sheet instead of the answer');
  assert.equal(row.ownRecord, null, '"your record, not a booking" beside somebody waiting at the door');
  assert.deepEqual(row.link, { key: 'joined', line: JOINED_WAITING_LINE, tone: 'ok' });
  // Once they said yes the record has its shop, and nothing waits.
  assert.deepEqual(linkOf({ vendorId: 'v1', marketplaceVendorId: 'shop' }, { v1: joined }, false), { key: 'joined', line: joinedLine(false), tone: 'ok' });
});

test('2 · only an ask that waits says so: a coordinator, a failed read and a no keep the row they had', () => {
  // A coordinator is given none of the asks, and a failed read claims nothing: the record opens, in the link's own words.
  for (const claimStandings of [undefined, new Map()]) {
    const row = listOf({}, { claimStandings }).groups[0]!.rows[0]!;
    assert.equal(row.waitsForYou, undefined);
    assert.notEqual(row.line, LIST_WORDS.waitsForYou);
    assert.notEqual(row.href, '/dashboard/E1/access-requests');
    assert.deepEqual(row.link, { key: 'joined', line: joinedLine(false), tone: 'ok' });
    assert.ok(row.ownRecord);
  }
  // Answered no: the link is still "joined" and the record still without a shop, and nothing waits.
  const no = claimStandingsOf([{ event_vendor_id: 'v1', status: 'answered', decisions: { access: 'declined' } }]);
  const row = listOf({}, { claimStandings: no }).groups[0]!.rows[0]!;
  assert.equal(row.waitsForYou, undefined);
  assert.equal((row.link as { line: string }).line, JOINED_NOT_LET_IN_LINE);
  assert.notEqual(row.href, '/dashboard/E1/access-requests');
  // They ask again: the new ask waits, whichever row comes first. A yes and a withdrawn ask say nothing.
  const declined = { event_vendor_id: 'v1', status: 'answered', decisions: { access: 'declined' } };
  const again = { event_vendor_id: 'v1', status: 'pending', decisions: {} };
  assert.equal(claimStandingsOf([declined, again]).get('v1'), 'waiting');
  assert.equal(claimStandingsOf([again, declined]).get('v1'), 'waiting');
  assert.equal(claimStandingsOf([{ event_vendor_id: 'v1', status: 'answered', decisions: { access: 'granted' } }, { event_vendor_id: 'v1', status: 'withdrawn', decisions: {} }]).size, 0);
  // The page asks for the hosts alone, and the reader says "not read" instead of "nobody".
  assert.match(src('app/dashboard/[eventId]/vendors/page.tsx'), /viewer\.isCouple && inviteStatusRead \? startRead\(readClaimStandings\(supabase, eventId\)\) : null/);
  const reader = src('lib/claim-access-asks.server.ts');
  assert.match(reader.slice(reader.indexOf('export async function readClaimStandings(')), /if \(error\) \{[\s\S]{0,160}return undefined;/);
});

test('2 · Today: the one marked as a person, and only it, comes before the red rows', () => {
  const asks = src('app/dashboard/[eventId]/_components/event-today-asks.tsx');
  assert.equal(asks.match(/person: true/g)?.length, 1);
  const today = src('lib/event-today.ts');
  const people = today.indexOf('for (const raw of rows) if (people.has(raw.key)) place(raw);');
  assert.ok(people > 0 && people < today.indexOf('if (isRed(raw)) place(raw);'), 'the red rows stand above a person who waits');
});

test('3 · Approve says it books — on the card, on Today, in the notice', () => {
  for (const line of [CLAIM_ASK_SHORT_LINE, claimAskLine({ coordinator: false }), claimAskLine({ coordinator: true })]) assert.match(line, /^Approve books them/);
  assert.match(src('lib/vendor-claim-link.server.ts'), /body: 'Approve books them and lets them into your event\.'/);
});

test('4 · booked and nobody wrote a price: "no price yet", never "Pay the reservation fee"', () => {
  const facts = { vendorId: 'v1', name: 'Ate Luz Blooms', service: 'Florist', logoUrl: null, status: 'contracted', lockRequestState: null, lockRequestExpiresAt: null, inBuild: false, lockGroupId: null, lockBlocked: null, inquiryStatus: null, threadId: null, pricePhp: null, depositStep: 'due', reviewStatus: null, quoteWaitingOnCouple: false } as TeamRowFacts;
  const ctx = { eventId: 'E1', lockHandshakeEnabled: true };
  const none = teamRowOf({ ...facts, noPrice: true }, ctx)!;
  assert.equal(none.pill.text, BOOK_STATUS_NO_PRICE);
  assert.equal(none.action, null);
  assert.equal(none.group, 'booked');
  const priced = teamRowOf({ ...facts, pricePhp: 45_000 }, ctx)!;
  assert.equal(priced.action?.kind, 'pay');
  const booked = listOf({ status: 'locked', marketplaceVendorId: 'shop' }, { noPriceVendorIds: new Set(['v1']) });
  assert.equal(booked.booked[0]?.line, 'Booked · no price yet');
  // Only somebody who may see prices is told there is none.
  assert.match(src('app/dashboard/[eventId]/vendors/page.tsx'), /noPrice: viewer\.isCouple && \(where\?\.pricePhp \?\? card\?\.v\.totalCostPhp \?\? null\) === null,/);
});
