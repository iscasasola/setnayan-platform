/**
 * A SAVED CARD IS CHARGED ONLY WHILE THE PERSON WHO ADDED IT LOOKS AFTER THE SHOP'S PAYMENTS.
 *
 *   1 · The owner of today and an unpaused Shop Manager: yes. Everybody else, an earlier owner too: no.
 *   2 · A read that fails is never "somebody left": nothing is charged and nobody is told.
 *   3 · The words name the person where they may, and never say "declined": no bank was asked.
 *   4 · The wiring: asked before every charge, one notice per renewal, the bill in the owner's name, the card may go.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cardAddedByWords, cardIsLeftAlone, cardNotChargedWords, savedCardStanding, type SavedCardSeat } from './saved-card-holder';
import { buildMakerRenewalEmail } from './maker-renewal-emails';

{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    return load.call(this, request, ...rest);
  };
}
const { readSavedCardHolder } = require('./saved-card-holder.server') as typeof import('./saved-card-holder.server');

const read = (p: string) => readFileSync(path.resolve(__dirname, '..', p), 'utf8');
const seat = (over: Partial<SavedCardSeat> = {}): SavedCardSeat => ({ user_id: 'ana', role: 'admin', duty: 'shop_manager', deactivated_at: null, paused_by_plan_at: null, ...over });
const standing = (seats: SavedCardSeat[], addedBy: string | null = 'ana') => savedCardStanding({ addedBy, ownerId: 'owner', seats });

test('1 · whose card may be charged', () => {
  assert.equal(standing([], 'owner'), 'ok');
  assert.equal(standing([seat()]), 'ok');
  assert.equal(standing([seat({ duty: null })]), 'ok', 'a manager from before the roles');
  assert.equal(standing([]), 'gone', 'left');
  assert.equal(standing([seat({ deactivated_at: '2026-12-01' })]), 'gone');
  assert.equal(standing([seat({ paused_by_plan_at: '2026-12-01' })]), 'gone');
  for (const [role, duty] of [['agent', 'branch_manager'], ['agent', 'account_manager'], ['viewer', 'helper'], ['viewer', 'marketing'], ['admin', 'account_manager']]) {
    assert.equal(standing([seat({ role: role!, duty: duty! })]), 'gone', `${role}/${duty}`);
  }
  assert.equal(standing([seat({ role: 'owner', duty: null })]), 'gone', 'an earlier owner whose seat row was left behind');
  assert.equal(standing([seat({ user_id: 'ben' })]), 'gone', 'somebody else’s seat');
  assert.equal(standing([seat()], null), 'unknown');
});

type Answer = { data: unknown; error: { message: string } | null };
function client(tables: Record<string, Answer>) {
  return {
    from: (t: string) => {
      const q: Record<string, unknown> = { then: (ok: (a: Answer) => unknown) => Promise.resolve(tables[t]!).then(ok) };
      for (const m of ['select', 'eq', 'maybeSingle']) q[m] = () => q;
      return q;
    },
  } as never;
}
const fine = { vendor_profiles: { data: { user_id: 'owner' }, error: null }, vendor_team_members: { data: [seat()], error: null }, users: { data: { display_name: ' Ana ' }, error: null } };
const broken = { data: null, error: { message: 'timeout' } };

test('2 · read from the shop as it is now; a failed read is not an answer', async () => {
  assert.deepEqual(await readSavedCardHolder(client(fine), 'shop', 'ana'), { standing: 'ok', name: 'Ana' });
  assert.deepEqual(await readSavedCardHolder(client({ ...fine, vendor_team_members: { data: [], error: null } }), 'shop', 'ana'), { standing: 'gone', name: 'Ana' });
  assert.deepEqual(await readSavedCardHolder(client({ ...fine, users: broken }), 'shop', 'ana'), { standing: 'ok', name: null });
  for (const t of ['vendor_profiles', 'vendor_team_members']) {
    const h = await readSavedCardHolder(client({ ...fine, [t]: broken }), 'shop', 'ana');
    assert.equal(h.standing, 'unread', t);
    assert.equal(cardIsLeftAlone(h), false);
  }
});

test('3 · the words', () => {
  assert.equal(cardAddedByWords({ standing: 'ok', name: 'Ana' }), 'Card added by Ana');
  assert.equal(cardAddedByWords({ standing: 'ok', name: null }), null);
  assert.equal(cardNotChargedWords({ standing: 'gone', name: 'Ana' }, 'Visa ·· 4242'), 'Visa ·· 4242 was added by Ana, who no longer looks after your shop’s payments, so we don’t charge it.');
  assert.match(cardNotChargedWords({ standing: 'gone', name: null }, 'Visa'), /added by somebody who no longer/);
  const e = buildMakerRenewalEmail({ kind: 'declined', name: 'Lia', maker: 'Cake Maker', card: 'Visa ·· 4242', termEnd: '2027-01-09T16:00:00Z', attempts: [], pageUrl: 'https://setnayan.com/x', price: '₱1', notCharged: cardNotChargedWords({ standing: 'gone', name: 'Ana' }, 'Visa ·· 4242') });
  assert.match(e.text, /added by Ana, who no longer/);
  assert.match(e.text, /open to 13 Jan/);
  assert.doesNotMatch(`${e.subject} ${e.text}`, /declin|bank said|Try again/i);
});

test('4 · the wiring', () => {
  const run = read('lib/maker-renewals.server.ts');
  assert.ok(run.indexOf('await readSavedCardHolder(') > 0 && run.indexOf('await readSavedCardHolder(') < run.indexOf('chargeMayaVaultCard(config'), 'before the charge');
  assert.equal(run.split('chargeMayaVaultCard(config').length, 2, 'one place charges');
  assert.match(run, /holder\.standing === 'unread'\) return/);
  assert.match(run, /if \(holder\.standing !== 'ok'\) \{[\s\S]{0,400}why: 'not_their_card'/);
  assert.match(run, /inAppOnly: true/);
  assert.match(run, /if \(\(data \?\? \[\]\)\.length\) return;/, 'told once per renewal');
  assert.match(run, /\{ userId: ownerId, eventId: null/);
  assert.doesNotMatch(run, /latest\.user_id/);
  assert.match(read('lib/maya-vault.server.ts'), /renewing && !cardIsLeftAlone\(/);
  assert.match(read('app/vendor-dashboard/shop/store/_components/store-data.ts'), /!canManageVendor\(role\)\)[\s\S]{0,140}name: null/);
});
