import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { askForAWayToBePaid, clientFeeLine, SHOP_MONEY_PEOPLE, whoPaysTheFee } from './shop-money-people';
import { DATE_ANSWER_NOTICE } from './date-change';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('the fee line says where the fee stands and who pays it, and never an amount', () => {
  assert.equal(clientFeeLine({ state: 'open', dueOn: '2027-01-05' }, 'Mila or Ana'), 'The booking fee is not paid yet, due January 5, 2027. Mila or Ana can pay it.');
  assert.equal(clientFeeLine({ state: 'open', dueOn: null }, SHOP_MONEY_PEOPLE), 'The booking fee is not paid yet. The shop’s owner or a Shop Manager can pay it.');
  assert.equal(clientFeeLine({ state: 'sent', dueOn: '2027-01-05' }, 'Mila'), 'The booking fee is sent and being checked.');
  for (const quiet of [null, { state: 'paid', dueOn: null }, { state: 'waived', dueOn: null }, { state: 'none', dueOn: null }]) assert.equal(clientFeeLine(quiet, 'Mila'), null);
  for (const words of [whoPaysTheFee('Mila'), askForAWayToBePaid('Mila')]) assert.match(words, /Mila/);
});

test('a client’s answers are asked of whoever has the client, not of the owner alone', () => {
  assert.match(read('app/_components/negotiation-actions.ts'), /mayChangeClient\(supabase, userId, thread\.vendor_profile_id, thread\.event_id\)/);
  const inquiry = read('lib/chat-actions.ts');
  const gate = inquiry.slice(inquiry.indexOf('async function loadVendorThreadForActor'), inquiry.indexOf('export async function acceptInquiry'));
  assert.match(gate, /if \(!\(await mayChangeClient\(supabase, user\.id, thread\.vendor_profile_id, thread\.event_id\)\)\) sayAtTheInquiry\(returnTo, threadId, CLIENT_IS_NOT_YOURS\);/);
  const chat = read('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(chat, /'deal-or-meeting': !mayAnswer \? null/);
  assert.equal(chat.match(/canAnswer=\{mayAnswer\}/g)?.length, 2);
  assert.doesNotMatch(chat, /canAnswer=\{canAnswer\}/);
});

test('clearing a plan is the owner’s or a Shop Manager’s, and a no to a new date too', () => {
  assert.match(read('app/vendor-dashboard/messages/[threadId]/page.tsx'), /mayClear=\{canAnswer\}/);
  assert.match(read('app/vendor-dashboard/clients/[eventId]/page.tsx'), /mayClear=\{mayBuy\}/);
  assert.match(DATE_ANSWER_NOTICE.owner_or_manager_only!, /owner or a Shop Manager/);
});
