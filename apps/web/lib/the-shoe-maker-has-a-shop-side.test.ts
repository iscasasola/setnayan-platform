/**
 * 👟 THE SHOE MAKER'S SHOP SIDE — owner, 21 Dec 2026: *"make ring maker and other makers live"* (specs
 * SHOE_MAKER_PLAN_2026-12-12 S3: `shoe_tool` in the Toolkit, the `custom_made_shoes` gate, the Shop tile, the chat's ＋
 * tiles, the invite card, the shared branding). It copies the Cake and Gown Makers' shell and draws nothing new.
 *
 *   1. One list of services (`SHOE_KINDS`), the same as the ruled one; the Toolkit suggests it to, and a card serves it
 *      for, a custom-made-shoes shop only.
 *   2. It is a maker in the Toolkit (paid by the month or the year), and its gate is the one maker door.
 *   3. The server: every op rides the existing dispatcher; the invite asks the plan gate before it posts; a refused read
 *      is a refusal, never "off".
 *   4. The chat: the ＋ tiles are drawn only through the status op; the shop's invite is drawn as its card, both sides.
 *   5. The branding: the designer's drawing carries the shared corner mark.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { SHOE_INVITE_BODY, SHOE_KINDS, isShoeKind } from './shoe-maker';
import { SHOE_INVITE_WORDS, isShoeInvite } from './chat-card-lines';
import { PLANNED_MAKER_SERVICES } from './makers';
import { SPECIALIZED_TOOLS, suggestedFor } from './specialized-tools';
import { MAKER_STORE_TOOLS, PAID_STORE_TOOLS, makerSku, toolServedByCards } from './supplier-store';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const tool = SPECIALIZED_TOOLS.find((t) => t.key === 'shoe_tool')!;

test('1 · one list of services, the ruled one; suggested to and served by a custom-made-shoes card only', () => {
  assert.deepEqual([...SHOE_KINDS], [...PLANNED_MAKER_SERVICES.shoe], 'SHOE_KINDS drifted from the 1 Dec ruling');
  assert.equal(isShoeKind('custom_made_shoes'), true);
  for (const no of ['shoe_rental', 'shoe_repair', 'wedding_cake', 'bridal_gown_custom', '', null, undefined]) assert.equal(isShoeKind(no as string), false, String(no));
  assert.ok(tool, 'the Shoe Maker is not a Toolkit widget');
  assert.equal(tool.door.kind, 'shoe_tool');
  assert.equal(suggestedFor(tool, [], ['custom_made_shoes']), true);
  assert.equal(suggestedFor(tool, [], ['wedding_cake']), false);
  assert.equal(toolServedByCards(tool, [], ['custom_made_shoes']), true);
  assert.equal(toolServedByCards(tool, [], ['wedding_cake', 'bridal_gown_custom']), false, 'a shop with no shoe card is served the Shoe Maker');
});

test('2 · a maker in the Toolkit, its gate the one maker door', () => {
  assert.ok((PAID_STORE_TOOLS as readonly string[]).includes('shoe_tool'));
  assert.ok((MAKER_STORE_TOOLS as readonly string[]).includes('shoe_tool'));
  assert.equal(makerSku('shoe_tool', 'month'), 'vendor_tool_shoe_tool');
  assert.equal(makerSku('shoe_tool', 'year'), 'vendor_tool_shoe_tool_year');
  assert.match(read('lib/shoe-maker.server.ts'), /return readShopMakerOpen\(admin, vendorProfileId, 'shoe', eventId\);/);
  assert.doesNotMatch(read('lib/shoe-maker.server.ts'), /readShopSpecialToolOpen|vendor_store_tool_open/, 'the shoe gate is read around the one maker door');
});

test('3 · the server rides the existing dispatcher; the invite asks the plan gate first; a refused read refuses', () => {
  const dispatch = read('app/_actions/supplier-scan-actions.ts');
  assert.match(dispatch, /case 'shoe_tool':\s*return \{ op: 'shoe_tool', result: await runShoeAction\(req\.input\) \};/);
  const actions = read('app/_components/shoe-maker/shoe-actions.ts');
  assert.match(actions, /^import 'server-only';/);
  assert.doesNotMatch(actions, /['"]use server['"]/, 'the Shoe Maker adds no server action of its own');
  const invite = actions.slice(actions.indexOf("if (op === 'invite')"), actions.indexOf("if (op === 'status')"));
  const gate = invite.indexOf('plusGateRefusal(await shopPlusGate(admin, shop))');
  assert.ok(gate > 0, 'the invite does not ask the ＋ plan gate');
  assert.ok(gate < invite.indexOf('sendChatMessageCore('), 'the invite posts before it asks the plan gate');
  assert.match(invite, /if \(!allowed\.data\) return fail\(/, 'a shop that does not hold the Shoe Maker can post its invite');
  assert.match(invite, /body: SHOE_INVITE_BODY, asSide: 'vendor'/);
  const status = actions.slice(actions.indexOf("if (op === 'status')"));
  assert.match(status, /if \(on\.status !== 'ok'\) return fail\(\);/, 'a refused status read draws "off" instead of nothing');
  const open = actions.slice(actions.lastIndexOf("if (op !== 'open' && op !== 'send') return fail();"));
  assert.match(open, /if \(options\.status !== 'ok' \|\| allowed\.status !== 'ok' \|\| !allowed\.data\) return fail\('This shop’s Shoe Maker isn’t on\.'\);/);
  assert.match(open, /makerShopLogoForOpen\(/, 'the stored logo reaches the browser unsigned (the one maker rule signs it)');
});

test('4 · the chat: the tiles only through the status op; the invite drawn as its card', () => {
  assert.equal(SHOE_INVITE_BODY.startsWith(SHOE_INVITE_WORDS), true, 'the invite and its recogniser drifted apart');
  assert.equal(isShoeInvite(SHOE_INVITE_BODY), true);
  const plus = read('app/_components/shoe-maker/shoe-plus.tsx');
  assert.match(plus, /shoeAction\(\{ op: 'status', threadId \}\)/);
  assert.match(plus, /const v = r\.on \? r\.side : 'off'/, 'a shop with the Shoe Maker off must draw no tile');
  assert.match(plus, /if \(!r\) return;/, 'a failed read must draw no tile');
  const sheet = read('app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet.tsx');
  assert.match(sheet, /const shoeOn = useShoeTile\(cake \? threadId : undefined, cake \?\? 'couple'\);/);
  assert.match(sheet, /if \(shoeOn && threadId && cake === 'couple'\)/);
  assert.match(sheet, /\{shoeOn \? \(\s*<li data-thread-tool-row="shoe-ask"/, 'the shoe ask is offered without the Shoe Maker on');
  assert.match(sheet, /const failed = await askForShoeDesign\(threadId\);/);
  assert.match(sheet, /data-shoe-ask-failed=""/, 'a refused invite must say so, never close as if sent');
  const stream = read('app/_components/chat-message-stream.tsx');
  assert.match(stream, /const shoeInvite = m\.sender_role === 'vendor' && isShoeInvite\(m\.body\);/);
  assert.match(stream, /if \(cakeInvite \|\| gownDesign \|\| gownInvite \|\| gownLook \|\| shoeInvite[^)]*\) return null;/, 'the invite is drawn as a bubble too');
  assert.match(stream, /<ShoeInviteCard\s+threadId=\{threadId\}/);
  assert.match(read('app/_components/chat/cards/lazy-cards.tsx'), /export const ShoeInviteCard = dynamic\(\(\) => import\([^']*'\.\/shoe-invite-card'\)/);
});

test('5 · the Shop tile opens its own panel; the designer carries the shared corner mark', () => {
  const makers = read('app/vendor-dashboard/shop/_components/shop-makers.tsx');
  assert.match(makers, /if \(tool\.door\.kind === 'shoe_tool'\) \{[\s\S]{0,400}<ShoeMakerPanel \/>/);
  const panel = read('app/vendor-dashboard/shop/_components/shoe-maker-panel.tsx');
  assert.match(panel, /routes\.vendorDashboard\.shop\.store\.item\('tools', 'shoe_tool'\)/, 'a locked panel has no way to the Toolkit');
  assert.match(panel, /<ShoeDesigner shopName=\{load\.shopName\} offer=\{shoeOfferOf\(load\.options\)\} houseRules=\{load\.options\.houseRules\} preview /, 'the shop’s own preview can send');
  const designer = read('app/_components/shoe-maker/shoe-designer.tsx');
  assert.match(designer, /<MakerCornerMark logoUrl=\{logoUrl\} shopName=\{shopName\} maker="shoe" \/>/);
  assert.match(designer, /from '@\/app\/_components\/plan3d\/kit\/maker-brand'/, 'the shoe draws its own branding');
});
