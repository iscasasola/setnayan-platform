/**
 * 🔒 THE GOWN MAKER HAS A WAY IN, AND THE GOWN SHARE QR LANDS IN THE CHAT (drawing
 * `prototypes/gown_maker_way_in_2026-12-03/`, owner "Approve all four", 3 Dec 2026; DECISION_LOG 2026-12-03).
 *
 * Before this build `GownDesigner` mounted only in the admin preview and the dev lab and `op:'open'` had no caller, so a
 * bride could not reach the maker. This holds every door and both ends of the share:
 *
 *   1 · the words: the invite and the shared look are recognised by the SAME words the server writes; a look id is a
 *       uuid or nothing; the look ref round-trips; the share rides `?look=` on the shipped QR address.
 *   2 · A · her doors: the chat maker calls `op:'open'`; the ＋ tray draws her tile and the shop's ask from `op:'status'`;
 *       the stream draws the invite and the shared look as cards; her sent card reopens in the maker.
 *   3 · B · the share sheet lives in Attire Maker › Looks and makes its code on the server from THIS shop's look.
 *   4 · C · both landings carry the look to their claim, and each claim posts it with the one poster and lands in chat.
 *   5 · never a price: no estimate on the gown card or its message, nothing priced on the share or the landing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  GOWN_INVITE_BODY,
  GOWN_LOOK_HEAD,
  GOWN_LOOK_PARAM,
  formatGownDesignBlock,
  formatGownLookBlock,
  gownLookIdOf,
  gownLookRefOf,
  withGownLook,
} from '@/lib/gown-maker';
import { GOWN_INVITE_WORDS, GOWN_LOOK_HEAD_WORDS, isGownDesign, isGownInvite, isGownLook } from '@/lib/chat-card-lines';
import { startingGownConfig } from '@/lib/gown-config';

const WEB = join(__dirname, '..', '..', '..');
const src = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const LOOK = '3f2b8c1e-9a4d-4e6b-8c2a-1d2e3f4a5b6c';

test('1 · the words: invite and shared look are read by the words the server writes; the look rides ?look=', () => {
  assert.ok(GOWN_INVITE_BODY.startsWith(GOWN_INVITE_WORDS), 'the invite card would not draw for the shipped invite');
  assert.ok(isGownInvite(GOWN_INVITE_BODY));
  assert.equal(GOWN_LOOK_HEAD, GOWN_LOOK_HEAD_WORDS);
  const posted = formatGownLookBlock('Maria · A-line satin', LOOK);
  assert.ok(isGownLook(posted) && !isGownDesign(posted) && !isGownInvite(posted));
  assert.equal(gownLookRefOf(posted), LOOK);
  assert.equal(gownLookRefOf(`hi\n${posted}`), null, 'only a message that IS a shared look names one');
  assert.equal(gownLookIdOf(LOOK.toUpperCase()), LOOK);
  for (const junk of ['', 'x', `${LOOK}x`, null, 42, `'; drop`]) assert.equal(gownLookIdOf(junk), null);
  const url = withGownLook('https://www.setnayan.com/casa/invite?et=wedding&cat=attire', LOOK);
  assert.equal(new URL(url).searchParams.get(GOWN_LOOK_PARAM), LOOK);
  assert.equal(new URL(url).searchParams.get('et'), 'wedding', 'the shipped scope was lost');
});

test('2 · A · her doors reach the maker and the maker reads the shop', () => {
  const maker = src('app/_components/gown-maker/gown-chat-maker.tsx');
  assert.match(maker, /gownAction\(\{ op: 'open', threadId \}\)/, "op:'open' has no caller: a bride cannot reach the maker");
  assert.match(maker, /<RiseScreen[^>]*kind="zoom"/, 'the maker does not rise full screen');
  assert.match(maker, /<ErrorState[\s\S]{0,80}title="Couldn’t open the Gown Maker"/, 'a refused open is not said (A6)');
  assert.match(maker, /send=\{\{/, 'the maker opened from the chat cannot send');
  const plus = src('app/_components/gown-maker/gown-plus.tsx');
  assert.match(plus, /gownAction\(\{ op: 'status', threadId \}\)/);
  assert.match(plus, /gownAction\(\{ op: 'invite', threadId \}\)/);
  const tray = src('app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet.tsx');
  assert.match(tray, /const gownOn = useGownTile\(/);
  assert.match(tray, /gownOn && threadId && cake === 'couple'/, 'her ＋ has no Design a gown tile (A2)');
  assert.match(tray, /await askForGownDesign\(threadId\)/, 'the shop cannot ask for a gown design (A3)');
  assert.match(tray, /<GownMakerFromChat threadId=\{threadId\}/);
  const stream = src('app/_components/chat-message-stream.tsx');
  assert.match(stream, /const gownInvite = m\.sender_role === 'vendor' && isGownInvite\(m\.body\);/);
  assert.match(stream, /const gownLook = m\.sender_role === 'vendor' && isGownLook\(m\.body\);/);
  assert.match(stream, /<GownInviteCard/);
  assert.match(stream, /<GownLookCard/);
  const card = src('app/_components/chat/cards/gown-design-card.tsx');
  assert.match(card, /start=\{\{ kind: 'design', config, body \}\}/, 'her sent design cannot be reopened (A9)');
  assert.match(card, /start=\{\{ kind: 'look', lookId \}\}/, 'the shop’s look cannot be opened (C6)');
  assert.match(src('app/_components/chat/cards/gown-invite-card.tsx'), /<GownMakerFromChat/);
});

test('3 · B · Share a design lives in Looks and its code is made from THIS shop’s look on the server', () => {
  const looks = src('app/vendor-dashboard/shop/_components/gown-stock-panel.tsx');
  assert.match(looks, /label="Share a design"/);
  assert.match(looks, /<GownShareSheet/);
  const sheet = src('app/vendor-dashboard/shop/_components/gown-share-sheet.tsx');
  assert.match(sheet, /gownAction\(\{ op: 'share' \}\)/);
  assert.match(sheet, /gownAction\(\{ op: 'share_qr', lookId: look/);
  assert.match(sheet, /gownBookedShareHref\(look, /, 'Booked does not open the shipped Booked QR form');
  for (const state of ['loading', 'failed', 'empty', 'making', 'done', 'ready']) assert.match(sheet, new RegExp(`data-gown-share="${state}"`), `the ${state} state is not drawn`);
  const actions = src('app/_components/gown-maker/gown-actions.ts');
  const share = actions.slice(actions.indexOf("if (op === 'share_qr')"), actions.indexOf("if (op === 'fabric_save')"));
  assert.match(share, /readShopGownLook\(admin, \{ vendorProfileId: shop, lookId \}\)/, 'the code is made for a look that is not this shop’s');
  assert.match(share, /withGownLook\(buildVendorInviteUrl\(/, 'the Shortlist code is not the shipped Shortlist address');
  const issue = src('app/vendor-dashboard/invite/actions.ts');
  assert.match(issue, /gownLookIdOf\(formData\.get\('gown_look'\)\)/);
  assert.ok(issue.includes("issued=${inserted.token}${blockId ? `&block=${blockId}` : ''}${lookId ? `&look=${lookId}` : ''}"), 'the issued Booked code drops its look');
  assert.match(src('app/vendor-dashboard/invite/page.tsx'), /withGownLook\(buildVendorLockUrl\(tok\.token\), gownLook\.id\)/);
});

test('4 · C · both landings carry the look to the claim, which posts it once and lands in the chat', () => {
  for (const [page, action] of [
    ['app/vendor-invite/[slug]/page.tsx', 'app/vendor-invite/[slug]/actions.ts'],
    ['app/vendor/lock/[token]/page.tsx', 'app/vendor/lock/[token]/actions.ts'],
  ] as const) {
    const p = src(page);
    assert.match(p, /readShopGownLook\(admin, \{ vendorProfileId: /, `${page} shows a look without checking it is the shop’s`);
    assert.match(p, /<GownShareLanding/);
    const a = src(action);
    assert.match(a, /await postGownLookCard\(admin, \{ vendorProfileId: /, `${action} never posts the look`);
    assert.match(a, /redirect\(routes\.dashboard\.messages\.detail\(eventId, threadId\)\)/, `${action} does not land her in the chat`);
  }
  const server = src('lib/gown-maker.server.ts');
  const post = server.slice(server.indexOf('export async function postGownLookCard'));
  assert.match(post, /\.like\('body', `%\$\{GOWN_LOOK_REF\}\$\{look\.data\.id\}`\)/, 'a second scan posts the look again');
  assert.match(post, /sender_role: 'vendor'/);
  const look = server.slice(server.indexOf('export async function readShopGownLook'), server.indexOf('export async function postGownLookCard'));
  assert.match(look, /\.eq\('vendor_profile_id', args\.vendorProfileId\)\s*\.eq\('active', true\)/, 'a hidden or another shop’s look is shown');
});

test('5 · never a price: the gown card, its message, the share and the landings carry none', () => {
  const block = formatGownDesignBlock(startingGownConfig(), { estimateCentavos: 1234500, withinBase: true, addOns: [] }, LOOK);
  assert.doesNotMatch(block, /₱|Estimate/);
  for (const f of [
    'app/_components/chat/cards/gown-design-card.tsx',
    'app/_components/chat/cards/gown-invite-card.tsx',
    'app/vendor-dashboard/shop/_components/gown-share-sheet.tsx',
    'app/_components/gown-maker/gown-share-landing.tsx',
    'app/_components/gown-maker/gown-chat-maker.tsx',
  ]) assert.doesNotMatch(src(f), /formatPhp|formatCentavosPhp|estimateCentavos|priceShown/, `${f} shows a price`);
});
