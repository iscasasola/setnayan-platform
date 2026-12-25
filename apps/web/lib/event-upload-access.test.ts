import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { mayActForEvent, mayActForShop } from './event-upload-access';

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const OTHER = '00000000-0000-4000-8000-0000000000e2';
const ME = '00000000-0000-4000-8000-0000000000a1';

type Answer = { data: unknown; error: { message: string; code?: string } | null };
type World = { member?: string; seats?: string[]; profile?: Record<string, unknown>; fails?: ('member' | 'seats' | 'profile')[] };

function client(w: World, asked: string[] = []): SupabaseClient {
  const answer = (name: 'member' | 'seats' | 'profile', data: unknown): Promise<Answer> =>
    Promise.resolve(w.fails?.includes(name) ? { data, error: { message: 'down' } } : { data, error: null });
  return {
    from(table: string) {
      const q = {
        select: () => q,
        eq: (col: string, value: string) => (asked.push(`${table}.${col}=${value}`), q),
        maybeSingle: () =>
          table === 'event_members'
            ? answer('member', w.member ? { member_type: w.member } : null)
            : answer('profile', w.profile ?? null),
      };
      return q;
    },
    rpc: () => answer('seats', w.seats ?? []),
  } as unknown as SupabaseClient;
}
const may = (w: World) => mayActForEvent(client(w), ME, EVENT);

test('the host side and staff may; nobody else', async () => {
  assert.equal(await may({ member: 'couple' }), true, 'a host');
  assert.equal(await may({ member: 'coordinator' }), true, 'a coordinator');
  assert.equal(await may({ seats: [OTHER, EVENT] }), true, 'an accepted seat');
  assert.equal(await may({ member: 'guest', seats: [EVENT] }), true, 'a guest who was also given a seat');
  assert.equal(await may({ profile: { account_type: 'admin' } }), true, 'staff delivering to the event');
  assert.equal(await may({ profile: { is_team_member: true } }), true, 'the staff pool');

  assert.equal(await may({ member: 'guest', profile: { account_type: 'couple' } }), false, 'an invited guest');
  assert.equal(await may({ member: 'vendor' }), false, 'a supplier files under their own shop');
  assert.equal(await may({ seats: [OTHER] }), false, 'a seat on another event');
  assert.equal(await may({}), false, 'somebody with no part in it');
});

test('a read that fails is a no, and never hides a yes from the others', async () => {
  assert.equal(await may({ member: 'couple', fails: ['member'] }), false);
  assert.equal(await may({ seats: [EVENT], fails: ['seats'] }), false);
  assert.equal(await may({ profile: { account_type: 'admin' }, fails: ['profile'] }), false);
  assert.equal(await may({ member: 'couple', fails: ['seats', 'profile'] }), true);
});

test('it asks only about the caller', async () => {
  const asked: string[] = [];
  await mayActForEvent(client({}, asked), ME, EVENT);
  assert.deepEqual(asked.sort(), [`event_members.event_id=${EVENT}`, `event_members.user_id=${ME}`, `users.user_id=${ME}`]);
});

test('both routes ask it with the caller’s own client, and neither reads the event row instead', () => {
  const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  const upload = src('app/api/upload/route.ts');
  const rail = src('app/api/pay-rail/route.ts');
  assert.match(upload, /mayActForEvent\(supabase, user\.id, tenancy\.id\)/);
  assert.match(rail, /if \(!\(await mayActForEvent\(supabase, user\.id, eventId\)\)\) return[^;]*status: 403/);
  for (const s of [upload, rail]) assert.doesNotMatch(s, /from\('events'\)\s*\.select\('event_id'\)/);
});

const SHOP = '00000000-0000-4000-8000-0000000000c1';
const OTHER_SHOP = '00000000-0000-4000-8000-0000000000c2';
type ShopWorld = { owns?: boolean; seats?: string[]; profile?: Record<string, unknown>; fails?: ('own' | 'seats' | 'profile')[] };
function shopClient(w: ShopWorld, asked: string[] = []): SupabaseClient {
  const answer = (name: 'own' | 'seats' | 'profile', data: unknown): Promise<Answer> =>
    Promise.resolve(w.fails?.includes(name) ? { data, error: { message: 'down' } } : { data, error: null });
  return {
    from(table: string) {
      const eqs: string[] = [];
      const q = {
        select: () => q,
        eq: (col: string, value: string) => (eqs.push(col), asked.push(`${table}.${col}=${value}`), q),
        // The shop's row itself is readable by more people than own it: it answers unless the owner is named too.
        maybeSingle: () =>
          table === 'vendor_profiles'
            ? answer('own', w.owns || !eqs.includes('user_id') ? { vendor_profile_id: SHOP } : null)
            : answer('profile', w.profile ?? null),
      };
      return q;
    },
    rpc: () => answer('seats', w.seats ?? []),
  } as unknown as SupabaseClient;
}
const mayShop = (w: ShopWorld) => mayActForShop(shopClient(w), ME, SHOP);

test('a shop’s folder takes files from its owner, its team and staff', async () => {
  assert.equal(await mayShop({ owns: true }), true, 'the owner');
  assert.equal(await mayShop({ seats: [OTHER_SHOP, SHOP] }), true, 'a team seat');
  assert.equal(await mayShop({ profile: { account_type: 'admin' } }), true, 'staff');
  assert.equal(await mayShop({ seats: [OTHER_SHOP], profile: { account_type: 'vendor' } }), false, 'another shop');
  assert.equal(await mayShop({}), false, 'somebody with no part in it');
  assert.equal(await mayShop({ owns: true, fails: ['own'] }), false);
  assert.equal(await mayShop({ seats: [SHOP], fails: ['seats'] }), false);
  assert.equal(await mayShop({ owns: true, fails: ['seats', 'profile'] }), true);
});

test('the shop question names the caller', async () => {
  const asked: string[] = [];
  await mayActForShop(shopClient({}, asked), ME, SHOP);
  assert.deepEqual(asked.sort(), [`users.user_id=${ME}`, `vendor_profiles.user_id=${ME}`, `vendor_profiles.vendor_profile_id=${SHOP}`]);
});
