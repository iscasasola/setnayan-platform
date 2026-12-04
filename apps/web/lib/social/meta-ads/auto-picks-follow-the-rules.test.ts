/**
 * AUTO PICKS FOLLOW THE RULES — which post auto boosts, for which bucket, and
 * what each goal asks Meta for. Owner 28 Nov split + 30 Nov goals.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  audienceProblem,
  bucketsMostBehind,
  candidatesByBucket,
  metaGoal,
  parseAudience,
  postBucket,
  targetingSpec,
  ADVANTAGE_MAX_AGE_MIN_CONTROL,
  type PostForPicking,
} from './plan';

const NOW = new Date('2026-12-10T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600_000).toISOString();
const post = (over: Partial<PostForPicking>): PostForPicking => ({
  post_id: Math.random().toString(36).slice(2),
  source_type: 'library',
  slot: 'morning',
  link_url: null,
  facebook_post_id: '1_2',
  scheduled_for: hoursAgo(5),
  title: '',
  body: '',
  ...over,
});
const ALL = { supplier: true, host: true, did_well: true };

test('supplier sources and supplier Doors are supplier posts; any other Door is a host post', () => {
  assert.equal(postBucket({ source_type: 'vendor_feature', link_url: null }), 'supplier');
  assert.equal(postBucket({ source_type: 'supplier_badge', link_url: null }), 'supplier');
  assert.equal(postBucket({ source_type: 'library', link_url: 'https://setnayan.com/open-shop' }), 'supplier');
  assert.equal(postBucket({ source_type: 'library', link_url: 'https://setnayan.com/for-suppliers?x' }), 'supplier');
  assert.equal(postBucket({ source_type: 'library', link_url: 'https://setnayan.com/host' }), 'host');
  assert.equal(postBucket({ source_type: 'library', link_url: null }), null);
});

test('the did-well rule takes the 8 PM post with the most comments + shares in 3 days', () => {
  const a = post({ slot: 'evening', scheduled_for: hoursAgo(30) });
  const b = post({ slot: 'evening', scheduled_for: hoursAgo(20) });
  const old = post({ slot: 'evening', scheduled_for: hoursAgo(24 * 4) });
  const morning = post({ slot: 'morning' });
  const engagement = new Map([
    [a.post_id, { reactions: 1, comments: 9, shares: 3 }],
    [b.post_id, { reactions: 99, comments: 2, shares: 1 }],
    [old.post_id, { reactions: 0, comments: 500, shares: 0 }],
    [morning.post_id, { reactions: 0, comments: 500, shares: 0 }],
  ]);
  const c = candidatesByBucket({ posts: [a, b, old, morning], engagement, boostedThisMonth: new Set(), rules: ALL, now: NOW });
  assert.equal(c.did_well?.post.post_id, a.post_id);
  assert.equal(c.did_well?.goal, 'engagement');
});

test('a post with no comments or shares never counts as "did well"', () => {
  const a = post({ slot: 'evening' });
  const c = candidatesByBucket({ posts: [a], engagement: new Map(), boostedThisMonth: new Set(), rules: ALL, now: NOW });
  assert.equal(c.did_well, undefined);
});

test('supplier and host picks are the newest of the last 7 days, sent to the site', () => {
  const s1 = post({ source_type: 'vendor_feature', scheduled_for: hoursAgo(40) });
  const s2 = post({ source_type: 'vendor_feature', scheduled_for: hoursAgo(10) });
  const h = post({ link_url: 'https://setnayan.com/host', scheduled_for: hoursAgo(24 * 8) });
  const c = candidatesByBucket({ posts: [s1, s2, h], engagement: new Map(), boostedThisMonth: new Set(), rules: ALL, now: NOW });
  assert.equal(c.supplier?.post.post_id, s2.post_id);
  assert.equal(c.supplier?.goal, 'traffic');
  assert.equal(c.host, undefined, 'older than 7 days');
});

test('never the same post twice in a month, never a post not yet on Facebook, never one still in the future', () => {
  const done = post({ source_type: 'vendor_feature' });
  const notOnFb = post({ source_type: 'vendor_feature', facebook_post_id: null });
  const future = post({ source_type: 'vendor_feature', scheduled_for: new Date(NOW.getTime() + 3600_000).toISOString() });
  const c = candidatesByBucket({
    posts: [done, notOnFb, future],
    engagement: new Map(),
    boostedThisMonth: new Set([done.post_id]),
    rules: ALL,
    now: NOW,
  });
  assert.equal(c.supplier, undefined);
});

test('a rule switched off picks nothing', () => {
  const s = post({ source_type: 'vendor_feature' });
  const c = candidatesByBucket({ posts: [s], engagement: new Map(), boostedThisMonth: new Set(), rules: { ...ALL, supplier: false }, now: NOW });
  assert.equal(c.supplier, undefined);
});

test('the bucket furthest below its share goes first; a 0% bucket never goes', () => {
  assert.deepEqual(
    bucketsMostBehind({ supplier: 15000, host: 9000, did_well: 6000 }, { supplier: 12000, host: 1000, did_well: 3000 }),
    ['host', 'did_well', 'supplier'],
  );
  assert.deepEqual(bucketsMostBehind({ supplier: 30000, host: 0, did_well: 0 }, { supplier: 0, host: 0, did_well: 0 }), ['supplier']);
});

test('each goal asks Meta for the matching objective; none needs a pixel', () => {
  assert.equal(metaGoal('traffic').objective, 'OUTCOME_TRAFFIC');
  assert.equal(metaGoal('traffic').optimization_goal, 'LINK_CLICKS');
  assert.equal(metaGoal('engagement').objective, 'OUTCOME_ENGAGEMENT');
  assert.equal(metaGoal('page_followers').optimization_goal, 'PAGE_LIKES');
  assert.equal(metaGoal('awareness').objective, 'OUTCOME_AWARENESS');
  for (const g of ['traffic', 'engagement', 'page_followers', 'awareness'] as const) {
    assert.notEqual(metaGoal(g).optimization_goal, 'OFFSITE_CONVERSIONS');
    assert.notEqual(metaGoal(g).optimization_goal, 'LANDING_PAGE_VIEWS');
  }
});

test('an audience needs a place and a real age range', () => {
  assert.equal(audienceProblem(null), 'Pick at least one place.');
  const ok = { locations: [{ key: '1', name: 'Metro Manila', type: 'region' as const }], age_min: 21, age_max: 55, interests: [] };
  assert.equal(audienceProblem(ok), null);
  assert.match(audienceProblem({ ...ok, age_min: 16 }) ?? '', /18 to 65/);
  assert.match(audienceProblem({ ...ok, age_min: 40, age_max: 30 }) ?? '', /youngest first/);
});

test('targeting keeps location and age fixed and lets Meta widen interests', () => {
  const spec = targetingSpec({
    locations: [
      { key: 'R1', name: 'Metro Manila', type: 'region' },
      { key: 'C1', name: 'Cebu City', type: 'city', radius_km: 25 },
    ],
    age_min: 21,
    age_max: 55,
    interests: [{ id: '6003', name: 'Event planning' }],
  });
  assert.deepEqual(spec.geo_locations, { regions: [{ key: 'R1' }], cities: [{ key: 'C1', radius: 25, distance_unit: 'kilometer' }] });
  assert.equal(spec.age_min, 21);
  // Advantage+ audience refuses an age_max control below 65; the preset's range rides as the suggestion.
  assert.equal(spec.age_max, 65);
  assert.deepEqual(spec.age_range, [21, 55]);
  assert.deepEqual(spec.targeting_automation, { advantage_audience: 1 });
  assert.deepEqual(spec.flexible_spec, [{ interests: [{ id: '6003', name: 'Event planning' }] }]);
});

test('a malformed preset parses to only its valid parts', () => {
  const a = parseAudience({ locations: [{ key: 'R1', name: 'X', type: 'region' }, { key: 2 }], interests: [{ id: '1' }], age_min: 25 });
  assert.equal(a?.locations.length, 1);
  assert.equal(a?.interests.length, 0);
  assert.equal(a?.age_min, 25);
  assert.equal(a?.age_max, 65);
});

test('a minimum age above what Advantage+ accepts as a control is lowered to the limit, kept as the suggestion', () => {
  const spec = targetingSpec({ locations: [{ key: 'R1', name: 'Metro Manila', type: 'region' }], age_min: 38, age_max: 60, interests: [] });
  assert.equal(spec.age_min, ADVANTAGE_MAX_AGE_MIN_CONTROL);
  assert.equal(spec.age_max, 65);
  assert.deepEqual(spec.age_range, [38, 60]);
});
