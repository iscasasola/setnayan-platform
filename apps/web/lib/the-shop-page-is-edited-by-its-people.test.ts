/**
 * THE SHOP'S PAGE IS EDITED BY THE PEOPLE WHOSE ROLE IT IS (six roles, owner 19 Nov 2026: Marketing "Can: edit the shop
 * page, cards, photos, promos, ads"). The real saves, with the database answered by a stand-in that writes down every
 * update: who may, which shop it lands on, and that nothing but the page's own columns is ever written.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { VendorDuty } from './vendor-duties';

const SHOP = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ME = '33333333-3333-4333-8333-333333333333';

type Seat = { vendor_profile_id: string; role: string; duty: VendorDuty | null; deactivated_at?: string | null };
type Write = { by: 'session' | 'server'; table: string; kind: 'update' | 'insert'; row: Record<string, unknown>; where: Record<string, unknown> };
let owned: string[] = [];
let seats: Seat[] = [];
let roleUnread = false;
let writes: Write[] = [];
type Call = { fn: string; args: Record<string, unknown> };
let calls: Call[] = [];
/** What `shop_portfolio_commit` answers, call by call. */
let commits: { data: unknown; error: unknown }[] = [];
const ROW: Record<string, unknown> = {
  business_name: 'Sample Studio', business_slug: 'sample-studio', tagline: 'Old line', website: 'https://old.example/', services: ['photo_video'],
  public_visibility: 'verified', verification_state: 'verified', tier_state: 'pro', tier_expires_at: '2099-01-01T00:00:00Z', portfolio_r2_keys: [], contact_phone: '+639170000000',
};

function client(by: 'session' | 'server') {
  const from = (table: string) => {
    const where: Record<string, unknown> = {};
    let columns = '';
    let write: Write | null = null;
    const answer = () => {
      if (write) return { data: columns ? [{ vendor_profile_id: where.vendor_profile_id }] : null, error: null };
      if (table === 'vendor_team_members') {
        if (roleUnread && columns.includes('duty')) return { data: null, error: { message: 'no answer' } };
        return { data: seats.filter((s) => !s.deactivated_at && (!where.vendor_profile_id || s.vendor_profile_id === where.vendor_profile_id)), error: null };
      }
      if (table === 'vendor_profiles' && where.user_id) return { data: owned.map((vendor_profile_id) => ({ vendor_profile_id })), error: null };
      if (table === 'vendor_profiles' || table === 'vendor_profiles_self') return { data: [{ ...ROW, vendor_profile_id: where.vendor_profile_id ?? SHOP }], error: null };
      return { data: [], error: null };
    };
    const one = () => {
      const a = answer();
      return { data: Array.isArray(a.data) ? (a.data[0] ?? null) : a.data, error: a.error };
    };
    const q: Record<string, unknown> = {
      select: (c?: string) => ((columns = c ?? ''), q),
      eq: (k: string, v: unknown) => ((where[k] = v), q),
      update: (row: Record<string, unknown>) => (writes.push((write = { by, table, kind: 'update', row, where })), q),
      insert: (row: Record<string, unknown>) => (writes.push((write = { by, table, kind: 'insert', row, where })), q),
      maybeSingle: async () => one(),
      single: async () => one(),
      then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve(answer()).then(ok, no),
    };
    for (const pass of ['is', 'in', 'or', 'order', 'limit', 'neq', 'not', 'gte', 'lte', 'gt', 'lt', 'ilike', 'contains', 'range', 'filter']) q[pass] = () => q;
    return q;
  };
  return { from, rpc: async (fn: string, args: Record<string, unknown>) => (fn === 'shop_portfolio_commit' ? (calls.push({ fn, args }), commits.shift() ?? { data: { status: 'ok' }, error: null }) : { data: null, error: null }), auth: { getUser: async () => ({ data: { user: { id: ME } } }) } };
}

{
  const Module = require('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const real = Module._load;
  Module._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request === 'next/headers') return { cookies: async () => ({ get: () => undefined, getAll: () => [] }), headers: async () => new Headers() };
    if (request === 'next/cache') return { revalidatePath: () => undefined, revalidateTag: () => undefined, unstable_cache: (fn: unknown) => fn };
    if (request === 'next/server') return { after: () => undefined };
    if (request === '@/lib/supabase/server') return { createClient: async () => client('session') };
    if (request === '@/lib/supabase/admin') return { createAdminClient: () => client('server') };
    return real.call(this, request, ...rest);
  };
}
const A = require('../app/vendor-dashboard/actions') as typeof import('../app/vendor-dashboard/actions');
const L = require('../app/vendor-dashboard/shop/public-line-actions') as typeof import('../app/vendor-dashboard/shop/public-line-actions');
const R = require('../app/vendor-dashboard/shop/radius-actions') as typeof import('../app/vendor-dashboard/shop/radius-actions');
const M = require('../app/vendor-dashboard/shop/venue-match-actions') as typeof import('../app/vendor-dashboard/shop/venue-match-actions');
const T = require('../app/vendor-dashboard/shop/venue-type-actions') as typeof import('../app/vendor-dashboard/shop/venue-type-actions');
const V = require('../app/vendor-dashboard/shop/visibility-actions') as typeof import('../app/vendor-dashboard/shop/visibility-actions');
const G = require('./shop-page-edit.server') as typeof import('./shop-page-edit.server');

const seat = (duty: VendorDuty, at = SHOP): Seat => ({ vendor_profile_id: at, duty, role: duty === 'shop_manager' ? 'admin' : duty === 'account_manager' || duty === 'branch_manager' ? 'agent' : 'viewer' });
function as(who: { owns?: string[]; seats?: Seat[]; unread?: boolean }) {
  owned = who.owns ?? [];
  seats = who.seats ?? [];
  roleUnread = who.unread ?? false;
  writes = [];
  calls = [];
  commits = [];
}

/** Fields nobody's page save may ever write — the shop's own and Setnayan's. */
const EXTRA: Record<string, string> = {
  business_name: 'Another', business_slug: 'another', contact_phone: '+639990000000', contact_email: 'x@y.ph', hq_address: 'Elsewhere', custom_domain: 'x.ph',
  tier_state: 'enterprise', verification_state: 'verified', public_visibility: 'verified', payment_methods: '[]', user_id: OTHER, vendor_profile_id: OTHER, is_findable: 'true',
};
const form = (fields: Record<string, string | string[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...EXTRA, ...fields })) for (const one of [v].flat()) fd.append(k, one);
  return fd;
};
const SAVES: [string, () => Promise<{ ok: boolean; error?: string }>, string[]][] = [
  ['About, by itself', () => A.updateVendorWebsiteField(null, form({ field: 'microsite_about', microsite_about: 'We film weddings.' })), ['microsite_about']],
  ['the page, in one Apply', () => A.applyVendorPageDraft(null, form({ field: ['microsite_about', 'business_slug', 'tier_state'], microsite_about: 'We film weddings.' })), ['microsite_about']],
  ['About, in one Apply', () => A.applyVendorPageDraft(null, form({ field: 'microsite_about', microsite_about: 'We film weddings.' })), ['microsite_about']],
  ['the video links', () => A.updateVendorProfileField(null, form({ field: 'gallery_videos', gallery_video_links: 'https://youtu.be/dQw4w9WgXcQ' })), ['gallery_video_links', 'gallery_video_titles']],
  ['the Portfolio’s order', () => A.updateVendorProfileField(null, form({ field: 'portfolio_order', portfolio_section_order: '["page","cards"]' })), ['portfolio_section_order']],
  ['the one line', () => L.updatePublicLine(null, form({ tagline: 'Films from Luzon' })), ['tagline']],
];

test('Marketing and a Shop Manager save the page: on the shop the gate found, and only the page’s own columns', async () => {
  for (const duty of ['marketing', 'shop_manager'] as const) {
    for (const [what, press, may] of SAVES) {
      as({ seats: [seat(duty)] });
      const r = await press();
      const on = writes.filter((w) => w.table === 'vendor_profiles');
      if (what.startsWith('the page, in')) {
        assert.equal(r.ok, false, `${duty}: a field that isn’t the page’s was taken`);
        assert.equal(on.length, 0);
        continue;
      }
      assert.equal(r.ok, true, `${duty} · ${what}: ${r.error}`);
      assert.equal(on.length, 1, `${duty} · ${what}`);
      assert.equal(on[0]!.by, 'server');
      assert.equal(on[0]!.where.vendor_profile_id, SHOP, 'the shop came from the form');
      for (const column of Object.keys(on[0]!.row)) assert.ok([...may, 'updated_at'].includes(column), `${duty} · ${what} wrote ${column}`);
    }
  }
});

test('the owner’s own saves name the owner, as before', async () => {
  for (const [what, press] of SAVES.filter(([w]) => !w.startsWith('the page, in'))) {
    as({ owns: [SHOP] });
    const r = await press();
    assert.equal(r.ok, true, `${what}: ${r.error}`);
    const on = writes.filter((w) => w.table === 'vendor_profiles');
    assert.equal(on.length, 1, what);
    assert.equal(on[0]!.where.vendor_profile_id, SHOP);
    assert.equal(on[0]!.where.user_id, ME, `${what}: the write no longer names the owner`);
  }
});

test('everybody else is refused and told who can; nothing is written', async () => {
  const no: [string, Parameters<typeof as>[0]][] = [
    ['Helper', { seats: [seat('helper')] }],
    ['Event Crew', { seats: [seat('event_crew')] }],
    ['Account Manager', { seats: [seat('account_manager')] }],
    ['Branch Manager', { seats: [seat('branch_manager')] }],
    ['a paused seat', { seats: [{ ...seat('marketing'), deactivated_at: '2026-12-01' }] }],
    ['Marketing of another shop, standing here as a Helper', { seats: [seat('helper'), seat('marketing', OTHER)] }],
    ['nobody here', {}],
  ];
  for (const [who, standing] of no) {
    for (const [what, press] of SAVES) {
      as(standing);
      const r = await press();
      assert.equal(r.ok, false, `${who} · ${what} was saved`);
      assert.equal(writes.length, 0, `${who} · ${what} wrote`);
      if (/Helper$|Crew|Manager/.test(who)) assert.match(r.error!, /A Shop Manager or Marketing does this/);
    }
  }
});

test('a role that couldn’t be read saves nothing and says so, and never names a role', async () => {
  for (const [what, press] of SAVES) {
    as({ seats: [seat('marketing')], unread: true });
    const r = await press();
    assert.equal(r.ok, false, what);
    assert.match(r.error!, /couldn’t check your role just now/);
    assert.equal(writes.length, 0);
  }
});

test('a page drawn for another shop saves nothing', async () => {
  for (const mine of [{ owns: [SHOP] }, { seats: [seat('marketing')] }]) {
    as(mine);
    const r = await A.applyVendorPageDraft(null, form({ field: 'microsite_about', microsite_about: 'x', drawn_for_shop: OTHER }));
    assert.equal(r.ok, false);
    assert.match((r as { error: string }).error, /another shop/);
    assert.equal(writes.length, 0);
  }
});

test('the website is the owner’s: the line is saved, the link stays, and the answer says so', async () => {
  as({ seats: [seat('marketing')] });
  const r = await L.updatePublicLine(null, form({ tagline: 'Films from Luzon', website: 'new.example' }));
  assert.ok(r.ok);
  assert.match(r.note ?? '', /The website link is the owner’s/);
  assert.deepEqual(Object.keys(writes[0]!.row).sort(), ['tagline', 'updated_at']);
  as({ seats: [seat('marketing')] });
  const same = await L.updatePublicLine(null, form({ tagline: 'Films from Luzon', website: 'https://old.example' }));
  assert.ok(same.ok && !same.note, 'an unchanged link was called refused');
});

test('the owner’s own fields stay the owner’s', async () => {
  for (const field of ['business_name', 'contact_phone', 'business_owner_name', 'maps_pin']) {
    as({ seats: [seat('marketing')] });
    const r = await A.updateVendorProfileField(null, form({ field, value: 'x' }));
    assert.equal(r.ok, false, field);
    assert.equal(writes.length, 0, field);
  }
});

test('a detail only the owner changes has no pen for anybody else', () => {
  const words = { one: require('./shop-page-editor').OWNER_ONLY_DETAIL, save: require('./active-shop').OWNER_ONLY_SHOP_EDIT };
  assert.equal(words.one, words.save, 'the page and the save say it differently');
  const src = (p: string) => readFileSync(join(__dirname, '../app/vendor-dashboard', p), 'utf8');
  const details = src('profile/_components/details-screen.tsx');
  assert.equal((details.match(/<ProfileChecklistEditor/g) ?? []).length, (details.match(/ownerOnly=\{!seat\.owned\}/g) ?? []).length);
  const face = src('shop/_components/shop-cover.tsx');
  const pens = face.split('\n').filter((l) => /<EditPen .*data="(name|details)"/.test(l));
  assert.equal(pens.length, 2);
  for (const pen of pens) assert.ok(pen.trim().startsWith('{seat.owned ? '), pen);
});

test('the page’s one write refuses a column that isn’t the page’s, whoever asks', async () => {
  for (const column of Object.keys(EXTRA)) {
    as({});
    const r = await G.writeShopPage(client('session') as never, { ok: true, vendorProfileId: SHOP, userId: ME, owned: false, manages: true }, { tagline: 'x', [column]: 'y' });
    assert.ok(r.error, column);
    assert.equal(writes.length, 0, column);
  }
});

const PHOTO = (n: string, at = SHOP) => `r2://${process.env.R2_BUCKET_MEDIA ?? 'setnayan-media'}/vendors/${at}/portfolio/${n}.jpg`;
const photos = (list: string[], seen: string[]) => form({ field: 'portfolio', portfolio_r2_keys: list, portfolio_seen: seen, portfolio_seen_sent: '1' });

test('the page’s photos: what the page showed goes with the list, and the answer is handed on', async () => {
  const was = ROW.portfolio_r2_keys;
  ROW.portfolio_r2_keys = [PHOTO('a'), PHOTO('b')];
  try {
    for (const mine of [{ owns: [SHOP] }, { seats: [seat('shop_manager')] }, { seats: [seat('marketing')] }]) {
      as(mine);
      commits = [{ data: { status: 'ok', kept: 1, gone: 2, others: 3 }, error: null }];
      const r = await A.updateVendorProfileField(null, photos([PHOTO('a')], [PHOTO('a'), PHOTO('b')]));
      assert.ok(r.ok, r.ok ? '' : r.error);
      assert.deepEqual(r.portfolio, { added: 0, kept: 1, gone: 2, others: 3 });
      assert.deepEqual(calls[0]!.args, { p_vendor_profile_id: SHOP, p_refs: [PHOTO('a')], p_spend_ref: calls[0]!.args.p_spend_ref, p_seen: [PHOTO('a'), PHOTO('b')] });
      for (const w of writes) assert.deepEqual(Object.keys(w.row), ['updated_at'], 'the list is written beside its one step');
    }
    // A photo taken away while the page was open isn't counted as one added.
    as({ seats: [seat('marketing')] });
    commits = [{ data: { status: 'ok', kept: 0, gone: 1, others: 0 }, error: null }];
    const one = await A.updateVendorProfileField(null, photos([PHOTO('a'), PHOTO('taken'), PHOTO('new')], [PHOTO('a'), PHOTO('b'), PHOTO('taken')]));
    assert.ok(one.ok);
    assert.deepEqual(one.portfolio, { added: 1, kept: 0, gone: 1, others: 0 });
    // A file of another shop never reaches the save.
    as({ seats: [seat('marketing')] });
    await A.updateVendorProfileField(null, photos([PHOTO('a'), PHOTO('x', OTHER)], [PHOTO('a')]));
    assert.deepEqual(calls[0]?.args.p_refs ?? [PHOTO('a')], [PHOTO('a')]);
    for (const duty of ['helper', 'event_crew', 'account_manager', 'branch_manager'] as const) {
      as({ seats: [seat(duty)] });
      assert.equal((await A.updateVendorProfileField(null, photos([], [PHOTO('a')]))).ok, false, duty);
      assert.equal(calls.length, 0, duty);
    }
  } finally {
    ROW.portfolio_r2_keys = was;
  }
});

test('the older save is asked only when the database says that the new one isn’t there', async () => {
  const again = async (code: string) => {
    as({ owns: [SHOP] });
    commits = [{ data: null, error: { code, message: 'x' } }];
    return A.updateVendorProfileField(null, photos([PHOTO('a')], []));
  };
  assert.equal((await again('PGRST202')).ok, true);
  assert.equal(calls.length, 2);
  assert.ok(!('p_seen' in calls[1]!.args));
  for (const code of ['57014', '42501', 'PGRST301', '42883', '']) {
    assert.equal((await again(code)).ok, false, code);
    assert.equal(calls.length, 1, `asked again after ${code}`);
  }
});

test('Marketing moves photos and deletes none', async () => {
  const select = (op: string) => form({ field: 'portfolio_select', op, to: 'page', picks: JSON.stringify([{ id: '1', group: 'page', ref: PHOTO('a') }]) });
  as({ seats: [seat('marketing')] });
  const no = await A.updateVendorProfileField(null, select('delete'));
  assert.equal(no.ok, false);
  assert.match((no as { error: string }).error, /owner or a Shop Manager deletes photos/);
  assert.equal(calls.length + writes.length, 0);
  assert.equal((await A.updateVendorProfileField(null, select('move'))).ok, true);
  as({ seats: [seat('shop_manager')] });
  assert.equal((await A.updateVendorProfileField(null, select('delete'))).ok, true);
});

test('a review is answered by the owner or a Shop Manager, once, and the answer says what happened', async () => {
  const list = readFileSync(join(process.cwd(), 'app/vendor-dashboard/website/_components/review-replies.tsx'), 'utf8');
  assert.match(list, /\) : mine \? \(\s*<ReplyForm/);
  assert.match(list, /\) : !mine \? \(/);
  assert.match(list, /\{flags \? <FlagForm/);
  assert.match(list, /mine=\{manages\} flags=\{owned\}/);
  assert.match(readFileSync(join(process.cwd(), 'app/vendor-dashboard/website/page.tsx'), 'utf8'), /owned=\{seat\.owned\} manages=\{seat\.manages\}/);

  const { submitVendorReply } = require('./reviews') as typeof import('./reviews');
  const asked: unknown[] = [];
  const db = (changed: unknown[], stands: unknown) => {
    const q: Record<string, unknown> = {
      update: (row: unknown) => (asked.push(row), q), eq: (k: string, v: unknown) => (asked.push([k, v]), q), is: (k: string, v: unknown) => (asked.push([k, v]), q),
      select: () => q, maybeSingle: async () => ({ data: stands, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: changed, error: null }).then(ok),
    };
    return { from: () => q } as never;
  };
  assert.deepEqual(await submitVendorReply(db([{ couple_user_id: 'c', event_id: 'e' }], null), SHOP, 'r', 'Thank you.'), { posted: true, coupleUserId: 'c', eventId: 'e' });
  assert.deepEqual(asked, [{ vendor_reply: 'Thank you.' }, ['review_id', 'r'], ['vendor_profile_id', SHOP], ['vendor_reply', null]], 'the reply alone, on this shop’s review, only while there is none');
  assert.deepEqual(await submitVendorReply(db([], { vendor_profile_id: SHOP, vendor_reply: 'First.' }), SHOP, 'r', 'Second.'), { posted: false, standing: 'First.', otherShop: false });
  assert.deepEqual(await submitVendorReply(db([], { vendor_profile_id: OTHER, vendor_reply: 'x' }), SHOP, 'r', 'Hi.'), { posted: false, standing: null, otherShop: true });
  assert.deepEqual(await submitVendorReply(db([], null), SHOP, 'r', 'Hi.'), { posted: false, standing: null, otherShop: false });

  const R = require('../app/vendor-dashboard/reviews/actions') as typeof import('../app/vendor-dashboard/reviews/actions');
  const post = () => R.postVendorReply(form({ review_id: '44444444-4444-4444-8444-444444444444', reply: 'Thank you.', vendor_profile_id: OTHER }));
  for (const who of [{ owns: [SHOP] }, { seats: [seat('shop_manager')] }]) {
    as(who);
    await post();
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0]!.row, { vendor_reply: 'Thank you.' });
    assert.equal(writes[0]!.by, 'session');
    assert.equal(writes[0]!.where.vendor_profile_id, SHOP);
  }
  for (const duty of ['marketing', 'helper', 'event_crew', 'account_manager', 'branch_manager'] as const) {
    as({ seats: [seat(duty)] });
    assert.match(String((await post())?.message), /owner or a Shop Manager answers/, duty);
    assert.equal(writes.length, 0, duty);
  }
  const action = readFileSync(join(process.cwd(), 'app/vendor-dashboard/reviews/actions.ts'), 'utf8');
  assert.match(action, /Already answered: “\$\{outcome\.standing\}”/);
  assert.ok(action.indexOf('if (!outcome.posted) {') < action.indexOf('await emitNotification('), 'the client is told only of a reply that was written');
});

test('a new card: the page says who makes one before the maker is drawn', () => {
  for (const page of ['new/page.tsx', 'new/[category]/page.tsx']) {
    const s = readFileSync(join(__dirname, '../app/vendor-dashboard/services', page), 'utf8');
    const said = s.indexOf('return <WhoMakesACard');
    assert.ok(said > 0 && said < s.indexOf('loadMakerContext('), `${page}: the maker is read before the role`);
  }
});

test('the plan asks Marketing what it asks the owner', async () => {
  const was = { ...ROW };
  process.env.VENDOR_TIER_FEATURE_GATE = 'true';
  Object.assign(ROW, { tier_state: 'free', verification_state: 'unverified', public_visibility: 'hidden' });
  try {
    const said: string[] = [];
    for (const mine of [{ owns: [SHOP] }, { seats: [seat('marketing')] }]) {
      as(mine);
      const r = await A.applyVendorPageDraft(null, form({ field: 'microsite_accent', microsite_accent: '#123456' }));
      assert.equal(r.ok, false);
      assert.equal(writes.length, 0);
      said.push((r as { error: string }).error);
    }
    assert.equal(said[0], said[1]);
  } finally {
    Object.assign(ROW, was);
    delete process.env.VENDOR_TIER_FEATURE_GATE;
  }
});

/** What the shop takes on (1 Jan 2027): travel distances, venue fit, the kind of venue and same-day jobs. */
const WORK: [string, () => Promise<{ ok: boolean; error?: string }>, string[]][] = [
  ['how far', () => R.updateServiceRadius(null, form({ inner_radius_km: '10', outer_radius_km: '40' })), ['inner_radius_km', 'outer_radius_km']],
  ['venue fit', () => M.updateVenueMatching(null, form({ compatible_venue_settings: 'garden', compatible_ceremony_types: 'catholic' })), ['compatible_ceremony_types', 'compatible_venue_settings']],
  ['the kind of venue', () => T.updateVenueType(null, form({ venue_type: 'garden' })), ['venue_type']],
  // The old form: it posts both boxes, whoever saves.
  ['same-day jobs', () => V.updateVisibilityPreferences(null, form({ visibility_fields_present: '1', same_day_available: 'on', social_feature_opt_out: 'on' })), ['same_day_available', 'updated_at']],
];

test('what the shop takes on is set by the owner or a Shop Manager, and by nobody else', async () => {
  for (const [name, save, columns] of WORK) {
    as({ owns: [SHOP] });
    assert.equal((await save()).ok, true, `${name}: the owner`);
    assert.deepEqual(writes.map((w) => [w.by, w.where.vendor_profile_id, w.where.user_id]), [['session', SHOP, ME]], `${name}: the owner’s own session, on the owner’s own row`);

    as({ seats: [seat('shop_manager')] });
    assert.equal((await save()).ok, true, `${name}: a Shop Manager`);
    assert.deepEqual(writes.map((w) => [w.by, w.where.vendor_profile_id, Object.keys(w.row).sort()]), [['server', SHOP, columns]], `${name}: these columns, this shop`);

    for (const duty of ['marketing', 'account_manager', 'branch_manager', 'event_crew', 'helper'] as const) {
      as({ seats: [seat(duty)] });
      const r = await save();
      assert.deepEqual([r.ok, writes.length], [false, 0], `${name}: ${duty}`);
      assert.match(r.error ?? '', /owner or a Shop Manager/, `${name}: ${duty} reads who sets it`);
    }
    for (const who of [{ seats: [{ ...seat('shop_manager'), deactivated_at: '2026-12-01' }] }, { seats: [seat('shop_manager')], unread: true }, {}]) {
      as(who);
      assert.deepEqual([(await save()).ok, writes.length], [false, 0], `${name}: a paused seat, a role not read, nobody`);
    }
  }
});

test('the social pages’ consent is the owner’s: a Shop Manager’s save neither gives nor takes it', async () => {
  for (const ticked of [true, false]) {
    const save = () => V.updateVisibilityPreferences(null, form({ visibility_fields_present: '1', ...(ticked ? { social_feature_opt_out: 'on' } : {}) }));
    as({ seats: [seat('shop_manager')] });
    const r = await save();
    assert.equal(r.ok && r.socialFeatureOptOut, null, 'the card keeps what it showed');
    assert.equal(writes.length, 1);
    assert.ok(!('social_feature_opt_out' in writes[0]!.row), 'nothing about the consent in the write');
    as({ owns: [SHOP] });
    await save();
    assert.equal(writes[0]!.row.social_feature_opt_out, ticked, 'the owner’s own word, both ways');
  }
  as({});
  const manager = { ok: true, vendorProfileId: SHOP, userId: ME, owned: false, manages: true } as const;
  for (const column of ['social_feature_opt_out', 'tier_state', 'business_name', 'tagline']) {
    const r = await G.writeShopWork(client('session') as never, manager, { venue_type: 'garden', [column]: 'x' });
    assert.ok(r.error, column);
    assert.equal(writes.length, 0, column);
  }
});

test('a locked detail is asked about by the owner or a Shop Manager, filed for the gate’s shop with the asker’s own name', async () => {
  const ask = () => A.requestProfileCorrection(null, form({ field_key: 'hq_address', requested_value: '1 Sample St', requested_by: OTHER, status: 'applied', resolved_by: OTHER }));
  for (const who of [{ owns: [SHOP] }, { seats: [seat('shop_manager')] }]) {
    as(who);
    const r = await ask();
    assert.equal(r.ok, true);
    const on = writes.filter((w) => w.table === 'vendor_correction_requests');
    assert.equal(on.length, 1);
    assert.equal(on[0]!.by, 'server');
    assert.deepEqual(Object.keys(on[0]!.row).sort(), ['current_value', 'field_key', 'note', 'requested_by', 'requested_value', 'vendor_profile_id']);
    assert.equal(on[0]!.row.requested_by, ME);
    assert.equal(on[0]!.row.vendor_profile_id, SHOP);
  }
  for (const duty of ['marketing', 'helper', 'event_crew', 'account_manager', 'branch_manager'] as const) {
    as({ seats: [seat(duty)] });
    const r = await ask();
    assert.ok(!r.ok && /owner or a Shop Manager/.test(r.error), duty);
    assert.equal(writes.length, 0, duty);
  }
});

test('before the database keeps the asker, the owner’s ask files as before and a Shop Manager’s is not filed without a name', async () => {
  const F = require('./correction-request.server') as typeof import('./correction-request.server');
  const db = (answers: unknown[], rows: unknown[]) => ({ from: () => ({ insert: async (row: unknown) => (rows.push(row), { error: answers.shift() ?? null }) }) }) as never;
  const ask = { fieldKey: 'hq_address', currentValue: null, requestedValue: 'x', note: null };
  const by = (isOwner: boolean) => ({ ok: true as const, vendorProfileId: SHOP, userId: ME, owned: isOwner, manages: true });
  for (const code of ['42703', 'PGRST204']) {
    const session: unknown[] = [];
    assert.equal(await F.fileCorrectionRequest(db([], session), by(true), ask, () => db([{ code, message: 'm' }], [])), true);
    assert.equal(session.length, 1);
    assert.equal(await F.fileCorrectionRequest(db([], session), by(false), ask, () => db([{ code, message: 'm' }], [])), false);
    assert.equal(session.length, 1);
  }
  const session: unknown[] = [];
  assert.equal(await F.fileCorrectionRequest(db([], session), by(true), ask, () => db([{ code: '42501', message: 'm' }], [])), false, 'another refusal is a refusal');
  assert.equal(session.length, 0);
});
