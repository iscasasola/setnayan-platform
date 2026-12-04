/**
 * S6 · THE SERVICE CARD, ONCE IT IS IN THE LIST — drawing `prototypes/suppliers_simplest_2026-12-02/` (3 Dec 2026):
 * "A small box says where this supplier stands, offers Compare when the category has two or more, and ★ Put in my
 * set." Its one main button, by state: Not in list → ＋ Add to list · Not asked → Ask for a quote · Asked → Open chat ·
 * Quote in → See the quote in chat · Deal locked → Pay the reservation fee · Booked → Open chat.
 *
 * Sabotage (3 Dec 2026, each red once, then restored): a fee due ignored (1 red); Compare offered on a booked
 * supplier (2 red); a failed list read drawn as not in the list (3 red); the read on the admin client (4 red);
 * Take off my list wired to a write of its own (5 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cardInListOf, cardInListViewOf, CARD_LIST_WORDS, type CardInListFacts } from './card-in-list';
import { LIST_WORDS } from './my-list';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const E = 'e-1';

const facts = (over: Partial<CardInListFacts['row'] & object> | null, more: Partial<CardInListFacts> = {}): CardInListFacts => ({
  eventId: E,
  row: over === null ? null : { vendorId: 'ev-1', status: 'considering', lockRequestState: 'none', threadId: null, planGroupId: 'photo_video', ...over },
  standing: null,
  depositStep: null,
  category: { tile: 'photo_video', label: 'Photo & Video', others: 3 },
  starOn: false,
  ...more,
});
const main = (f: CardInListFacts) => cardInListOf(f).main;

test('1 · the one main button, by state — the drawing’s table', () => {
  assert.deepEqual(main(facts(null)), { kind: 'add', label: CARD_LIST_WORDS.add });
  assert.deepEqual(main(facts({})), { kind: 'ask', label: CARD_LIST_WORDS.ask });
  assert.deepEqual(main(facts({ threadId: 't-1' })), { kind: 'chat', label: CARD_LIST_WORDS.openChat, href: `/dashboard/${E}/messages/t-1` });
  const quoted = facts({ threadId: 't-1' }, { standing: { segments: [{ kind: 'stage', stage: 'quoted', amountPhp: 45000 }] } as never });
  assert.equal(main(quoted).kind, 'quote');
  assert.equal(main(quoted).label, CARD_LIST_WORDS.seeQuote);
  const due = facts({ status: 'contracted', threadId: 't-1' }, { depositStep: 'due' });
  assert.deepEqual(main(due), { kind: 'pay', label: CARD_LIST_WORDS.pay, href: `/dashboard/${E}/vendors/ev-1/workspace?tab=payments#deposit` });
  assert.equal(main(facts({ status: 'deposit_paid', threadId: 't-1' })).label, CARD_LIST_WORDS.openChat);
});

test('2 · the box: My list’s own line; Compare, ★ and Take off only while nothing is settled', () => {
  const open = cardInListOf(facts({}));
  assert.ok(open.inList);
  if (!open.inList) return;
  assert.equal(open.line, LIST_WORDS.notAsked);
  assert.deepEqual(open.compare, { words: 'Compare with 3 others in Photo & Video', href: `/dashboard/${E}/vendors?tab=budget&compare=photo_video` });
  assert.deepEqual(open.star, { on: false, planGroupId: 'photo_video', vendorId: 'ev-1' });
  assert.equal(open.canRemove, true);
  const one = cardInListOf(facts({}, { category: { tile: 'florist', label: 'Florist', others: 1 } }));
  assert.equal(one.inList && one.compare?.words, 'Compare with 1 other in Florist');
  const alone = cardInListOf(facts({}, { category: { tile: 'florist', label: 'Florist', others: 0 } }));
  assert.ok(alone.inList && alone.compare === null, 'Compare offered with nobody to compare');
  for (const settled of [facts({ status: 'deposit_paid' }), facts({ status: 'contracted' }, { depositStep: 'refused' })]) {
    const c = cardInListOf(settled);
    assert.ok(c.inList && c.compare === null && c.star === null && c.canRemove === false, 'a settled supplier offered Compare / ★ / Take off');
  }
});

test('3 · a failed list read is said — never a card that offers a second Add', () => {
  assert.equal(cardInListViewOf('unread'), 'unread');
  const box = read('app/v/[slug]/_components/card-in-list.tsx');
  assert.match(box, /if \(view === 'unread'\) \{[\s\S]{0,200}\{CARD_LIST_UNREAD\}/);
  assert.match(box, /if \(view === 'unread'\) return ask\(true\);/, 'an unread list offered Add to list');
  const srv = read('lib/card-in-list.server.ts');
  assert.match(srv, /if \(rowRes\.error\) \{[\s\S]{0,120}return 'unread';/);
});

test('4 · the read is the couple’s own session, for the event the shop page checked as theirs', () => {
  const srv = read('lib/card-in-list.server.ts');
  assert.doesNotMatch(srv, /createAdminClient|service_role/);
  const page = read('app/v/[slug]/page.tsx');
  assert.match(page, /const cardInListEventId = user && coupleEventId && !viewerOwnsShop && !isDemoVendor \? coupleEventId : null;/);
  assert.match(page, /readCardInList\(supabase, \{ eventId: cardInListEventId, vendorProfileId: vendor\.vendor_profile_id/);
  assert.match(page, /const \[supabase, user\] = await Promise\.all\(\[supabaseP, userP\]\);/);
  assert.match(page, /const supabaseP = startRead\(createClient\(\)\);/);
  // Find's door names the event, so a couple with two events lands on the list of the one they were browsing.
  assert.match(read('app/dashboard/[eventId]/vendors/_components/find-grid.tsx'), /href: withQuery\(c\.detailsHref, `event=\$\{encodeURIComponent\(eventId\)\}`\)/);
});

test('5 · every write is a shipped action; Ask is the page’s own Inquire', () => {
  const box = read('app/v/[slug]/_components/card-in-list.tsx');
  assert.match(box, /import \{ saveVendorToPicks \} from '@\/app\/\(shell\)\/explore\/actions';/);
  assert.match(box, /import \{ removeBuildPick, setBuildPick \} from '@\/app\/dashboard\/\[eventId\]\/vendors\/build-pick-actions';/);
  assert.match(box, /import \{ deleteVendor \} from '@\/app\/dashboard\/\[eventId\]\/vendors\/actions';/);
  assert.doesNotMatch(box, /\.from\(|fetch\(|createClient/);
  assert.match(box, /href="#get-in-touch"\s+data-inquire-service=\{serviceId\}/);
  const sheet = read('app/v/[slug]/_components/service-details-sheet.tsx');
  assert.match(sheet, /\{owner \? null : listBox\}/, 'the shop’s own preview must never draw a couple’s list');
  assert.match(sheet, /\) : listMain \? \(/);
});
