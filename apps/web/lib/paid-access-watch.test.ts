import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  factsExplainSetnayanAi,
  furthestEnd,
  judgePaidAccess,
  paidAccessCount,
  PAID_ACCESS_PARTS,
  type PaidAccessRows,
  type WatchApplePurchase,
  type WatchOrder,
  type WatchPayment,
  type WatchShop,
} from './paid-access-watch';
import { branchServiceKey } from './vendor-branches';
import { seatServiceKey } from './vendor-seats';
import { countAddOnServiceKey } from './vendor-ultra-addons';
import { vendorSubscriptionServiceKey } from './vendor-subscription-service-key';

/**
 * Every legitimate way to hold a paid feature stays QUIET, every way to hold one without a source is FLAGGED, and a
 * read that failed is said, never counted as clean.
 */

const NOW = Date.parse('2026-12-27T04:00:00Z');
const day = (n: number) => new Date(NOW + n * 86_400_000).toISOString();

const none: PaidAccessRows = {
  orders: [], payments: [], maya: [], apple: [], redemptions: [], ledger: [], comps: [], internalUsers: [],
  aiEvents: [], aiAnswers: new Map(), aiBundles: ['GUIDED_PACK'], shops: [], subscriptions: [], applePlans: [],
  planGifts: [], planAudits: [], invitedShops: [], badgeUpgrades: [], tools: [], branches: [], photoGrants: [], giftGrantIds: [],
  teamUsers: ['admin'], cameraOrders: [], packCredits: [], planCredits: [], walletEntries: [], shopEventCredits: [], feeCharges: [],
};
const judge = (r: Partial<PaidAccessRows>) => judgePaidAccess({ ...none, ...r }, NOW);

const order = (o: Partial<WatchOrder> = {}): WatchOrder => ({
  order_id: 'o1', public_id: 'S89O-1', reference_code: 'SNTEST1', description: 'Event Pro', event_id: 'e1', user_id: 'u1',
  vendor_profile_id: null, service_key: 'COUPLE_WEBSITE_PRO', requested_total_php: '1000', confirmed_total_php: null,
  voucher_code_applied: null, voucher_discount_centavos: null, comp_grant_id: null, trial: false, payment_method_key: null,
  created_at: day(-2), ...o,
});
const pay = (p: Partial<WatchPayment> = {}): WatchPayment => ({
  payment_id: 'p1', order_id: 'o1', amount_php: '1000', channel: 'bdo', reference_number: 'R1', reviewed_by_user_id: 'admin',
  reviewed_at: day(-1), ...p,
});
const free = (o: Partial<WatchOrder> = {}) => order({ requested_total_php: 0, confirmed_total_php: 0, ...o });
const shop = (s: Partial<WatchShop> = {}): WatchShop => ({
  vendor_profile_id: 's1', business_name: 'Sample Studio', user_id: 'owner', tier_state: 'verified', tier_expires_at: null,
  ai_addon_expires_at: null, ai_addon_trial_used_at: null, booth_addon_expires_at: null, booth_addon_trial_used_at: null,
  papic_challenge_expires_at: null, extra_agent_seats: 0, extra_parent_categories: 0, extra_services_per_leaf: 0,
  extra_waitlist_acceptances: 0, extra_bookings_per_date: 0, ...s,
});
const pro = (s: Partial<WatchShop> = {}) => shop({ tier_state: 'pro', tier_expires_at: day(10), ...s });

const quiet = (name: string, r: Partial<PaidAccessRows>) =>
  test(`quiet: ${name}`, () => assert.deepEqual(judge(r), { findings: [], unchecked: [] }));
const flags = (name: string, r: Partial<PaidAccessRows>, kinds: string[]) =>
  test(`flagged: ${name}`, () => {
    const got = judge(r);
    assert.deepEqual(got.findings.map((f) => `${f.part}/${f.kind}`), kinds);
    assert.deepEqual(got.unchecked, []);
  });

describe('paid orders', () => {
  quiet('a payment an admin confirmed', { orders: [order()], payments: [pay()] });
  quiet('two part-payments that add up', { orders: [order()], payments: [pay({ amount_php: 400 }), pay({ payment_id: 'p2', amount_php: 600 })] });
  quiet('a centavo of rounding', { orders: [order()], payments: [pay({ amount_php: '999.50' })] });
  quiet('more than it owed', { orders: [order()], payments: [pay({ amount_php: 1200 })] });
  quiet('an admin whose account is gone (the ledger still says who)', {
    orders: [order()], payments: [pay({ reviewed_by_user_id: null })],
    ledger: [{ order_id: 'o1', payment_id: 'p1', event_type: 'payment_approved', actor_role: 'admin', actor_user_id: null, metadata: null }],
  });
  quiet('an admin who has since left: the ledger holds this approval', {
    orders: [order()], payments: [pay({ reviewed_by_user_id: 'left' })],
    ledger: [{ order_id: 'o1', payment_id: 'p1', event_type: 'payment_approved', actor_role: 'admin', actor_user_id: 'left', metadata: null }],
  });
  quiet('a payment Maya confirmed', {
    orders: [order()], payments: [pay({ channel: 'maya', reviewed_by_user_id: null })],
    maya: [{ payment_id: 'p1', maya_payment_id: 'm1', verified_at: day(-1) }],
  });
  quiet('an App Store purchase Apple verified', {
    orders: [order()], payments: [pay({ channel: 'app_store', reviewed_by_user_id: null, reference_number: 'tx1' })],
    apple: [{ transaction_id: 'tx1', verified_at: day(-1), revoked_at: null, environment: 'Production' }],
  });
  quiet('a discount code and the rest paid', {
    orders: [order({ voucher_code_applied: 'SAVE', voucher_discount_centavos: 30000 })], payments: [pay({ amount_php: 700 })],
    redemptions: [{ order_id: 'o1', discount_centavos_applied: 30000 }],
  });
  quiet('a code covering the whole price, confirmed by an admin', {
    orders: [order({ voucher_code_applied: 'ALL', voucher_discount_centavos: 100000 })], payments: [pay({ amount_php: 0, channel: 'voucher' })],
    redemptions: [{ order_id: 'o1', discount_centavos_applied: 100000 }],
  });
  quiet('an admin comp', { orders: [free({ comp_grant_id: 'g1' })], comps: [{ grant_id: 'g1', vendor_profile_id: null, scope: 'specific_skus', scoped_skus: ['X'], expiry: null, revoked_at: null }] });
  quiet('a free trial', { orders: [free({ trial: true })] });
  quiet('an order kept from before', { orders: [free({ payment_method_key: 'grandfathered' })] });
  for (const kind of ['ai_addon_free_first_cycle', 'booth_addon_free_first_cycle', 'booth_addon_free_first5_bookings', 'papic_challenge_free_first5_bookings']) {
    quiet(`a free first cycle (${kind})`, {
      orders: [free()], ledger: [{ order_id: 'o1', payment_id: null, event_type: 'service_activated', actor_role: 'vendor', actor_user_id: 'owner', metadata: { kind } }],
    });
  }
  quiet('an internal account', { orders: [order()], internalUsers: ['u1'] });

  flags('no payment at all', { orders: [order()] }, ['orders/no_source']);
  flags('free, with nothing behind it', { orders: [free()] }, ['orders/no_source']);
  flags('an admin-set total of zero is not a source by itself', { orders: [order({ confirmed_total_php: 0 })] }, ['orders/no_source']);
  flags('a comp that was taken back', {
    orders: [free({ comp_grant_id: 'g1' })], comps: [{ grant_id: 'g1', vendor_profile_id: null, scope: 'specific_skus', scoped_skus: ['X'], expiry: null, revoked_at: day(-1) }],
  }, ['orders/no_source']);
  flags('confirmed payments that come up short', { orders: [order()], payments: [pay({ amount_php: 400 })] }, ['orders/short_paid']);
  flags('a confirmed payment nobody confirmed', { orders: [order()], payments: [pay({ reviewed_by_user_id: null })] }, ['orders/unconfirmed_payment']);
  flags('the buyer’s own name as the reviewer', { orders: [order()], payments: [pay({ reviewed_by_user_id: 'u1' })] }, ['orders/unconfirmed_payment']);
  flags('a reviewer not on the team, approved on another payment only', {
    orders: [order()], payments: [pay({ reviewed_by_user_id: 'left' })],
    ledger: [{ order_id: 'o9', payment_id: 'p9', event_type: 'payment_approved', actor_role: 'admin', actor_user_id: 'left', metadata: null }],
  }, ['orders/unconfirmed_payment']);
  flags('a ledger line the system wrote is not a person’s approval', {
    orders: [order()], payments: [pay({ reviewed_by_user_id: null })],
    ledger: [{ order_id: 'o1', payment_id: 'p1', event_type: 'payment_approved', actor_role: 'system', actor_user_id: 'u1', metadata: null }],
  }, ['orders/unconfirmed_payment']);
  flags('a Maya payment Maya did not confirm', {
    orders: [order()], payments: [pay({ channel: 'maya', reviewed_by_user_id: null })], maya: [{ payment_id: 'p1', maya_payment_id: null, verified_at: null }],
  }, ['orders/unconfirmed_payment']);
  for (const [name, bad] of [['refunded', { revoked_at: day(-1) }], ['unverified', { verified_at: null }], ['test', { environment: 'Sandbox' }]] as [string, Partial<WatchApplePurchase>][]) {
    flags(`a ${name} App Store purchase`, {
      orders: [order()], payments: [pay({ channel: 'app_store', reviewed_by_user_id: null, reference_number: 'tx1' })],
      apple: [{ transaction_id: 'tx1', verified_at: day(-1), revoked_at: null, environment: 'Production', ...bad }],
    }, ['orders/unconfirmed_payment']);
  }
  flags('a discount with no code used', { orders: [order({ voucher_discount_centavos: 30000 })], payments: [pay({ amount_php: 700 })] }, ['orders/discount_no_record']);
  flags('a discount bigger than its code gave', {
    orders: [order({ voucher_discount_centavos: 50000 })], payments: [pay({ amount_php: 500 })], redemptions: [{ order_id: 'o1', discount_centavos_applied: 10000 }],
  }, ['orders/discount_no_record']);
  test('the money question says both sums', () => {
    const [f] = judge({ orders: [order()], payments: [pay({ amount_php: 400 })] }).findings;
    assert.deepEqual(f?.money, { owedPhp: 1000, confirmedPhp: 400 });
  });
});

describe('Setnayan AI on an event', () => {
  const aiEvents = [{ event_id: 'e1', public_id: 'S89E-1', display_name: 'Ana and Ben' }];
  const paid = (o: Partial<WatchOrder>) => ({ aiEvents, orders: [order(o)], payments: [pay()] });
  quiet('bought by itself', paid({ service_key: 'SETNAYAN_AI' }));
  quiet('inside Event Pro', paid({}));
  quiet('inside Event Ultra', paid({ service_key: 'EVENT_ULTRA' }));
  quiet('inside an Event Plus from before the plans changed', paid({ service_key: 'EVENT_PLUS', created_at: '2026-11-10T00:00:00Z' }));
  quiet('inside a bundle', paid({ service_key: 'GUIDED_PACK' }));
  quiet('a comp, gift or internal host (the entitlement answer)', { aiEvents, aiAnswers: new Map([['e1', true]]) });
  flags('on with nothing behind it', { aiEvents, aiAnswers: new Map([['e1', false]]) }, ['ai/no_source']);
  flags('a newer Event Plus does not carry it', { ...paid({ service_key: 'EVENT_PLUS', created_at: day(-2) }), aiAnswers: new Map([['e1', false]]) }, ['ai/no_source']);
  test('an event that did not answer is unchecked, not clean and not flagged', () => {
    for (const aiAnswers of [new Map(), new Map([['e1', null]])]) {
      assert.deepEqual(judge({ aiEvents, aiAnswers }), { findings: [], unchecked: ['ai'] });
    }
  });
  test('what counts as an explanation', () => {
    const no = { compSkus: [], hostInternal: false, founderSeat: false, basket: [] };
    assert.equal(factsExplainSetnayanAi(no), false);
    assert.equal(factsExplainSetnayanAi({ ...no, hostInternal: true }), true);
    assert.equal(factsExplainSetnayanAi({ ...no, founderSeat: true }), true);
    for (const s of ['SETNAYAN_AI', 'EVENT_PLUS', 'COUPLE_WEBSITE_PRO', 'EVENT_ULTRA']) assert.equal(factsExplainSetnayanAi({ ...no, compSkus: [s] }), true, s);
    assert.equal(factsExplainSetnayanAi({ ...no, compSkus: ['LIVE_WALL'] }), false);
    assert.equal(factsExplainSetnayanAi({ ...no, basket: [{ serviceCode: 'SETNAYAN_AI', status: 'paid' }] }), true);
    assert.equal(factsExplainSetnayanAi({ ...no, basket: [{ serviceCode: 'SETNAYAN_AI', status: 'submitted' }] }), false);
  });
});

describe('supplier plans', () => {
  const PURCHASE = '00000000-0000-4000-8000-000000000001';
  const sub = { purchase_id: PURCHASE, vendor_id: 's1', tier: 'pro', amount_php: 500, credit_applied_php: 0, expires_at: day(10), reviewed_by: 'admin', app_store_original_transaction_id: null };
  const gift = { vendor_profile_id: 's1', plan_tier: 'pro', plan_starts_at: day(-5), plan_ends_at: day(10), return_tier: null };
  const audit = (metadata: Record<string, unknown>, target_id = 's1') => ({ action: 'vendor_tier_set', target_id, metadata, created_at: day(-5), actor_user_id: 'admin' as string | null });
  quiet('a free or verified shop', { shops: [shop(), shop({ vendor_profile_id: 's2', tier_state: 'free' })] });
  quiet('a plan that has already ended', { shops: [pro({ tier_expires_at: day(-1) })] });
  quiet('a paid plan an admin confirmed', { shops: [pro()], subscriptions: [sub] });
  quiet('a paid plan with its order', {
    shops: [pro()], subscriptions: [{ ...sub, reviewed_by: null }],
    orders: [order({ service_key: vendorSubscriptionServiceKey(PURCHASE), vendor_profile_id: 's1' })], payments: [pay()],
  });
  quiet('a plan its credit paid for in full', { shops: [pro()], subscriptions: [{ ...sub, reviewed_by: null, amount_php: 0, credit_applied_php: 500 }] });
  quiet('a plan billed by Apple, in its grace days', {
    shops: [pro()], subscriptions: [{ ...sub, reviewed_by: null, app_store_original_transaction_id: 'ot1', expires_at: day(1) }],
    applePlans: [{ vendor_profile_id: 's1', original_transaction_id: 'ot1', tier: 'pro', expires_at: day(1), grace_period_expires_at: day(10) }],
  });
  quiet('a Setnayan plan gift', { shops: [pro()], planGifts: [gift] });
  quiet('the plan a gift paused, given back', { shops: [pro({ tier_expires_at: day(40) })], planGifts: [{ ...gift, plan_tier: 'enterprise', return_tier: 'pro' }] });
  quiet('a plan the team set', { shops: [pro()], planAudits: [audit({ to_tier: 'pro', to_expires_at: day(10) })] });
  quiet('a plan the team set with no end', { shops: [pro({ tier_expires_at: null })], planAudits: [audit({ to_tier: 'pro', to_expires_at: null })] });
  quiet('the verification reward', { shops: [pro({ tier_state: 'enterprise' })], planAudits: [{ ...audit({ to_tier: 'enterprise', to_expires_at: day(10) }), action: 'vendor_verification_plan_reward' }] });
  quiet('a plan held while papers lapsed, resumed later', {
    shops: [pro({ tier_expires_at: day(60) })], subscriptions: [sub],
    planAudits: [{ ...audit({ held_tier: 'pro', held_ms: 1 }), action: 'vendor_papers_lapsed' }],
  });
  quiet('an invited shop that took over its pre-made page', { shops: [pro()], invitedShops: ['s1'], planAudits: [audit({ to_tier: 'pro', to_expires_at: day(10) }, 'gone')] });
  quiet('an internal account', { shops: [pro()], internalUsers: ['owner'] });

  flags('on with nothing behind it', { shops: [pro()] }, ['plans/no_source']);
  flags('a plan name nobody knows', { shops: [pro({ tier_state: 'mystery' })] }, ['plans/no_source']);
  flags('only a lower plan was paid for', { shops: [pro({ tier_state: 'enterprise' })], subscriptions: [sub] }, ['plans/no_source']);
  quiet('a paid plan confirmed by an admin who has since left', {
    shops: [pro()], subscriptions: [{ ...sub, reviewed_by: 'left' }], planAudits: [{ ...audit({}, 'other'), actor_user_id: 'left' }],
  });
  flags('a plan row the supplier confirmed', { shops: [pro()], subscriptions: [{ ...sub, reviewed_by: 'owner' }] }, ['plans/no_source']);
  flags('a supplier’s name on a system record does not make them the team', {
    shops: [pro()], subscriptions: [{ ...sub, reviewed_by: 'owner' }],
    planAudits: [{ ...audit({}, 'other'), action: 'vendor_papers_lapsed', actor_user_id: 'owner' }],
  }, ['plans/no_source']);
  flags('a plan row nobody confirmed', { shops: [pro()], subscriptions: [{ ...sub, reviewed_by: null }] }, ['plans/no_source']);
  flags('a gift that was never claimed', { shops: [pro()], planGifts: [{ ...gift, plan_starts_at: null }] }, ['plans/no_source']);
  flags('another shop’s record is not this shop’s', { shops: [pro()], planAudits: [audit({ to_tier: 'pro', to_expires_at: day(10) }, 'other')] }, ['plans/no_source']);
  flags('it runs past what was paid', { shops: [pro({ tier_expires_at: day(300) })], subscriptions: [sub] }, ['plans/runs_past']);
  flags('no end date, but the payment had one', { shops: [pro({ tier_expires_at: null })], subscriptions: [sub] }, ['plans/runs_past']);
});

describe('supplier add-ons', () => {
  const on = (id: 'ai' | 'booth' | 'challenge', n = 20) =>
    shop({ [{ ai: 'ai_addon_expires_at', booth: 'booth_addon_expires_at', challenge: 'papic_challenge_expires_at' }[id]]: day(n) });
  const bought = (service_key: string, o: Partial<WatchOrder> = {}) => ({ orders: [order({ service_key, vendor_profile_id: 's1', event_id: null, ...o })], payments: [pay()] });
  for (const [id, key] of [['ai', 'vendor_ai_addon'], ['ai', 'vendor_ai_addon_advanced'], ['booth', 'vendor_3d_booth'], ['challenge', 'vendor_photo_challenge']] as const) {
    quiet(`a paid cycle (${key})`, { shops: [on(id)], ...bought(key) });
  }
  quiet('an order made early and confirmed late', { shops: [on('ai', 26)], ...bought('vendor_ai_addon', { created_at: day(-20) }) });
  quiet('the free first cycle', { shops: [{ ...on('ai'), ai_addon_trial_used_at: day(-8) }, { ...on('booth'), vendor_profile_id: 's2', booth_addon_trial_used_at: day(-8) }] });
  quiet('a badge’s free upgrade', { shops: [on('booth')], badgeUpgrades: [{ vendor_profile_id: 's1', started_choice: '3d_booth', started_at: day(-8), started_period_days: 28 }] });
  quiet('a comp', { shops: [on('challenge')], comps: [{ grant_id: 'g', vendor_profile_id: 's1', scope: 'specific_skus', scoped_skus: ['vendor_photo_challenge'], expiry: day(20), revoked_at: null }] });
  quiet('a comp whose own row did not save', { shops: [on('challenge')], planAudits: [{ action: 'vendor_sku_comp_issued', target_id: 's1', metadata: { sku: 'vendor_photo_challenge', to_expires_at: day(20) }, created_at: day(-1), actor_user_id: 'admin' }] });
  quiet('specialized tools, 4 weeks and a year', {
    shops: [shop(), shop({ vendor_profile_id: 's2' })],
    tools: [{ vendor_profile_id: 's1', unlock_expires_at: day(26) }, { vendor_profile_id: 's2', unlock_expires_at: day(360) }],
    orders: [order({ service_key: 'vendor_specialized_tools', vendor_profile_id: 's1' }), order({ order_id: 'o2', service_key: 'vendor_specialized_tools_annual', vendor_profile_id: 's2' })],
    payments: [pay(), pay({ payment_id: 'p2', order_id: 'o2' })],
  });
  quiet('ended', { shops: [on('ai', -1)] });
  quiet('an internal account', { shops: [on('ai')], internalUsers: ['owner'] });

  flags('on with nothing behind it', { shops: [on('ai'), { ...on('booth'), vendor_profile_id: 's2' }, { ...on('challenge'), vendor_profile_id: 's3' }] }, ['addons/no_source', 'addons/no_source', 'addons/no_source']);
  flags('tools on with nothing behind them', { shops: [shop()], tools: [{ vendor_profile_id: 's1', unlock_expires_at: day(20) }] }, ['addons/no_source']);
  flags('a different add-on was paid for', { shops: [on('booth')], ...bought('vendor_ai_addon') }, ['addons/no_source']);
  flags('it runs past the cycles paid for', { shops: [on('ai', 200)], ...bought('vendor_ai_addon') }, ['addons/runs_past']);
  test('cycles stack end to end', () => {
    assert.equal(furthestEnd([]), null);
    assert.equal(furthestEnd([{ startMs: 0, days: 2 }, { startMs: 86_400_000, days: 2 }]), 4 * 86_400_000);
    assert.equal(furthestEnd([{ startMs: 10 * 86_400_000, days: 1 }, { startMs: 0, days: 1 }]), 11 * 86_400_000);
  });
});

describe('extra seats, places and branches', () => {
  const branch = { branch_id: 'br1', parent_vendor_profile_id: 's1', branch_label: 'Makati', review_state: 'draft', reviewed_by: null };
  const paid = (service_key: string) => ({ orders: [order({ service_key })], payments: [pay()] });
  quiet('a paid seat', { shops: [shop({ extra_agent_seats: 1 })], ...paid(seatServiceKey('s1')) });
  quiet('a paid extra', { shops: [shop({ extra_waitlist_acceptances: 1 })], ...paid(countAddOnServiceKey('waitlist', 's1')) });
  quiet('a paid branch', { shops: [shop()], branches: [branch], ...paid(branchServiceKey('br1')) });
  quiet('a branch the team accepted', { shops: [shop()], branches: [{ ...branch, review_state: 'accepted', reviewed_by: 'admin' }] });
  quiet('a branch accepted by an admin who has since left', {
    shops: [shop()], branches: [{ ...branch, review_state: 'accepted', reviewed_by: 'left' }],
    planAudits: [{ action: 'vendor_branch_accepted', target_id: 'br1', metadata: null, created_at: day(-1), actor_user_id: null }],
  });
  flags('a branch the supplier accepted', { shops: [shop()], branches: [{ ...branch, review_state: 'accepted', reviewed_by: 'owner' }] }, ['extras/no_source']);
  quiet('a demo shop’s branch (its shop is left out of the read)', { branches: [branch] });
  flags('more seats on than paid for', { shops: [shop({ extra_agent_seats: 2 })], ...paid(seatServiceKey('s1')) }, ['extras/no_source']);
  flags('each extra, with nothing paid', { shops: [shop({ extra_parent_categories: 1, extra_services_per_leaf: 1, extra_waitlist_acceptances: 1, extra_bookings_per_date: 1 })] }, Array(4).fill('extras/no_source'));
  flags('a branch nobody paid for or accepted', { shops: [shop()], branches: [branch] }, ['extras/no_source']);
});

/** The line a credit hook writes onto the order's ledger. */
const gaveLine = (metadata: Record<string, unknown>, order_id = 'o1') => ({
  order_id, payment_id: null, event_type: 'service_activated', actor_role: 'admin', actor_user_id: 'admin', metadata,
});

describe('photo credits', () => {
  const grant = (g: object = {}) => ({ grant_id: 'g1', event_id: 'e1', points: 100, source: 'topup_order', order_id: 'o1', ...g });
  const pack = { orders: [order({ service_key: 'PAPIC_GUEST_X' })], payments: [pay()], packCredits: [{ service_code: 'PAPIC_GUEST_X', credits: 100 }] };
  const plan = { orders: [order()], payments: [pay()], planCredits: [{ service_code: 'COUPLE_WEBSITE_PRO', credits: 1000 }] };
  const included = (points: number, g: object = {}) => grant({ points, source: 'plan_included', ...g });
  const camera = (g: object = {}) => grant({ source: 'camera_grant', ...g });

  quiet('a pack, by the catalogue', { ...pack, photoGrants: [grant()] });
  quiet('a pack whose catalogue number has since gone down', {
    ...pack, photoGrants: [grant({ points: 500 })], ledger: [gaveLine({ service_key: 'PAPIC_GUEST_X', points_granted: 500 })],
  });
  quiet('a pack that has left the catalogue', {
    ...pack, packCredits: [], photoGrants: [grant({ points: 500 })], ledger: [gaveLine({ service_key: 'PAPIC_GUEST_X', points_granted: 500 })],
  });
  quiet('an event plan’s credits, topped up to its number', { ...plan, photoGrants: [included(900)] });
  quiet('a basket that gave plan credits and a pack', {
    orders: [order({ service_key: 'BASKET' })], payments: [pay()], photoGrants: [grant({ points: 100 }), included(1000, { grant_id: 'g2' })],
    ledger: [gaveLine({ service_key: 'PAPIC_GUEST_X', points_granted: 100 }), gaveLine({ service_key: 'COUPLE_WEBSITE_PRO', points_granted: 1000, setnayan_ai: true })],
  });
  quiet('credits for two cameras', {
    ...pack, photoGrants: [camera({ points: 50 }), camera({ grant_id: 'g2', points: 100 })],
    cameraOrders: [{ order_id: 'o1', points: 50 }, { order_id: 'o1', points: 100 }],
  });
  quiet('an old camera order, which kept no number', { ...pack, photoGrants: [camera({ points: 50 })], ledger: [gaveLine({ kind: 'papic_camera_grant' })] });
  quiet('an order moved to the buyer’s next event, credits and all', { ...pack, orders: [order({ service_key: 'PAPIC_GUEST_X', event_id: 'e2' })], photoGrants: [grant({ event_id: 'e2' })] });
  quiet('an order whose event was cleared; its ledger names the event', {
    ...pack, orders: [order({ service_key: 'PAPIC_GUEST_X', event_id: null })], photoGrants: [grant()],
    ledger: [gaveLine({ service_key: 'PAPIC_GUEST_X', event_id: 'e1', points_granted: 100 })],
  });
  quiet('a supplier’s gift', { photoGrants: [grant({ source: 'shop_gift', order_id: null }), included(100, { grant_id: 'g2', order_id: null })], giftGrantIds: ['g1', 'g2'] });
  quiet('given by the team, or free', { photoGrants: ['admin', 'comp', 'migration', 'free_grant'].map((source, i) => grant({ source, order_id: null, grant_id: `x${i}` })) });

  flags('its order is not paid', { photoGrants: [grant({ order_id: 'gone' })] }, ['credits/no_source']);
  flags('no order and no gift', { photoGrants: [grant({ source: 'shop_gift', order_id: null })] }, ['credits/no_source']);
  flags('far more than the pack gives', { ...pack, photoGrants: [grant({ points: 1_000_000 })] }, ['credits/too_many']);
  flags('more than the record says, too', {
    ...pack, photoGrants: [grant({ points: 1_000_000 })], ledger: [gaveLine({ service_key: 'PAPIC_GUEST_X', points_granted: 500 })],
  }, ['credits/too_many']);
  flags('the same pack’s credits twice', { ...pack, photoGrants: [grant(), grant({ grant_id: 'g2' })] }, ['credits/too_many']);
  flags('a second approval of one order does not double what it gave', {
    ...pack, photoGrants: [grant({ points: 200 })],
    ledger: [gaveLine({ service_key: 'PAPIC_GUEST_X', points_granted: 100 }), gaveLine({ service_key: 'PAPIC_GUEST_X', points_granted: 100 })],
  }, ['credits/too_many']);
  flags('more than the plan includes', { ...plan, photoGrants: [included(5000)] }, ['credits/too_many']);
  flags('more than the camera order bought', { ...pack, photoGrants: [camera({ points: 900 })], cameraOrders: [{ order_id: 'o1', points: 50 }] }, ['credits/too_many']);
  flags('an order that gives no credits at all', { orders: [order({ service_key: 'SETNAYAN_AI' })], payments: [pay()], photoGrants: [grant(), camera({ grant_id: 'g2' })] }, ['credits/too_many', 'credits/too_many']);
  flags('an order for a different event', { ...pack, photoGrants: [grant({ event_id: 'e2' })] }, ['credits/wrong_place']);
  flags('an order with no event, and no record of one', { ...pack, orders: [order({ service_key: 'PAPIC_GUEST_X', event_id: null })], photoGrants: [grant()] }, ['credits/wrong_place']);
  test('it says both numbers', () => {
    const [f] = judge({ ...pack, photoGrants: [grant({ points: 1_000_000 })] }).findings;
    assert.equal(f?.why, '1,000,000 added, but its order gave 100.');
  });
});

describe('photo credits a supplier holds', () => {
  const CHARGE = '00000000-0000-4000-8000-00000000000c';
  const entry = (w: object = {}) => ({ entry_id: 'w1', vendor_profile_id: 's1', delta: 100, kind: 'pack_order', order_id: 'o1', ...w });
  const held = (g: object = {}) => ({ grant_id: 'h1', vendor_profile_id: 's1', event_id: 'e1', credits: 100, source: 'pack_order', order_id: 'o1', booking_fee_charge_id: null, ...g });
  const base = (service_key: string, o: Partial<WatchOrder> = {}) => ({ shops: [shop()], orders: [order({ service_key, vendor_profile_id: 's1', ...o })], payments: [pay()] });
  const own = base('vendor_papic_portfolio_pack');
  const couple = { ...base('vendor_papic_pack__PAPIC_GUEST_X'), packCredits: [{ service_code: 'PAPIC_GUEST_X', credits: 300 }] };
  const bill = { charge_id: CHARGE, vendor_profile_id: 's1', event_id: 'e1', amount_charged_centavos: 200000, status: 'paid' };
  const fee = { ...base(`vendor_booking_fee__${CHARGE}`), feeCharges: [bill] };
  const feeCredits = (credits: number, g: object = {}) => held({ credits, source: 'booking_fee', ...g });
  const launch = (g: object = {}) => held({ source: 'launch_offer', order_id: null, booking_fee_charge_id: CHARGE, ...g });
  const waived = { ...bill, amount_charged_centavos: 0, status: 'waived_launch' };

  quiet('the supplier pack', { ...own, walletEntries: [entry()] });
  quiet('a couple’s pack a shop bought', { ...couple, walletEntries: [entry({ delta: 300 })] });
  quiet('a pack whose number has since gone down', {
    ...couple, walletEntries: [entry({ delta: 900 })], ledger: [gaveLine({ service_key: 'vendor_papic_pack__PAPIC_GUEST_X', shop_papic_wallet_credits_granted: 900 })],
  });
  quiet('a refunded pack, taken back out', { shops: [shop()], walletEntries: [entry(), entry({ entry_id: 'w2', kind: 'reversal', delta: -100 })] });
  quiet('given by the team, or spent', { shops: [shop()], walletEntries: ['admin', 'comp', 'event_spend'].map((kind) => entry({ entry_id: kind, kind, order_id: null })) });
  quiet('a booking fee’s credits', { ...fee, shopEventCredits: [feeCredits(100)] });
  quiet('a booking fee paid under an older rule', {
    ...fee, shopEventCredits: [feeCredits(250)], ledger: [gaveLine({ source: 'booking_fee', vendor_papic_credits_granted: 250 })],
  });
  quiet('an old pack for one event', { ...own, shopEventCredits: [held({ credits: 25 })] });
  quiet('the launch offer', { shops: [shop()], feeCharges: [waived], shopEventCredits: [launch()] });
  quiet('a demo shop (left out of the read)', { walletEntries: [entry({ order_id: null })], shopEventCredits: [held({ order_id: null })] });
  quiet('an internal account', { shops: [shop()], internalUsers: ['owner'], walletEntries: [entry({ order_id: null })] });

  flags('a wallet pack with no order', { shops: [shop()], walletEntries: [entry({ order_id: null })] }, ['wallets/no_source']);
  flags('a wallet pack whose order is not paid', { shops: [shop()], walletEntries: [entry()] }, ['wallets/no_source']);
  flags('another shop’s order', { ...own, orders: [order({ service_key: 'vendor_papic_portfolio_pack', vendor_profile_id: 's2' })], walletEntries: [entry()], shopEventCredits: [held()] }, ['wallets/wrong_place', 'wallets/wrong_place']);
  flags('more than the pack gives', { ...own, walletEntries: [entry({ delta: 1_000_000 })] }, ['wallets/too_many']);
  flags('an order that gives no credits', { ...base('vendor_ai_addon'), walletEntries: [entry()], shopEventCredits: [held()] }, ['wallets/too_many', 'wallets/too_many']);
  flags('event credits with no order', { shops: [shop()], shopEventCredits: [held({ order_id: null })] }, ['wallets/no_source']);
  flags('event credits whose order is not paid', { shops: [shop()], shopEventCredits: [held()] }, ['wallets/no_source']);
  flags('more than the booking fee gives', { ...fee, shopEventCredits: [feeCredits(5000)] }, ['wallets/too_many']);
  flags('a booking fee that was waived gives none', { ...fee, feeCharges: [waived], shopEventCredits: [feeCredits(100)] }, ['wallets/too_many']);
  flags('a booking fee for a different event', { ...fee, shopEventCredits: [feeCredits(100, { event_id: 'e2' })] }, ['wallets/wrong_place']);
  flags('the launch offer with no booking', { shops: [shop()], shopEventCredits: [launch({ booking_fee_charge_id: null })] }, ['wallets/no_source']);
  flags('the launch offer on another supplier’s booking', { shops: [shop()], feeCharges: [{ ...waived, vendor_profile_id: 's2' }], shopEventCredits: [launch()] }, ['wallets/wrong_place']);
});

describe('a failed read is said, never clean', () => {
  const needs: Record<string, string[]> = {
    orders: PAID_ACCESS_PARTS, payments: ['orders', 'addons'], maya: ['orders'], apple: ['orders'], redemptions: ['orders'], ledger: ['orders', 'plans', 'extras', 'credits', 'wallets'], teamUsers: ['orders', 'plans', 'extras'],
    comps: ['orders', 'addons'], internalUsers: ['orders', 'plans', 'addons', 'extras', 'wallets'], aiEvents: ['ai'],
    shops: ['plans', 'addons', 'extras', 'wallets'], subscriptions: ['plans'], applePlans: ['plans'], planGifts: ['plans'], planAudits: ['plans', 'addons', 'extras'],
    invitedShops: ['plans'], badgeUpgrades: ['addons'], tools: ['addons'], branches: ['extras'], photoGrants: ['credits'], giftGrantIds: ['credits'],
    cameraOrders: ['credits'], packCredits: ['credits', 'wallets'], planCredits: ['credits'], walletEntries: ['wallets'], shopEventCredits: ['wallets'], feeCharges: ['wallets'],
  };
  test('every source is covered here', () => {
    const readable = Object.keys(none).filter((k) => k !== 'aiAnswers' && k !== 'aiBundles');
    assert.deepEqual(Object.keys(needs).sort(), readable.sort());
  });
  for (const [source, parts] of Object.entries(needs)) {
    test(`${source} not read`, () => {
      const got = judge({ [source]: null });
      assert.deepEqual(got, { findings: [], unchecked: parts });
      assert.equal(paidAccessCount(got), null);
    });
  }
  test('one failed part does not hide what another part found', () => {
    const got = judge({ shops: null, orders: [order()] });
    assert.deepEqual(got.findings.map((f) => f.key), ['orders:o1']);
    assert.deepEqual(got.unchecked, ['plans', 'addons', 'extras', 'wallets']);
  });
  test('the badge number', () => {
    assert.equal(paidAccessCount(null), null);
    assert.equal(paidAccessCount({ findings: [], unchecked: [] }), 0);
    assert.equal(paidAccessCount(judge({ orders: [order()] })), 1);
  });
});
