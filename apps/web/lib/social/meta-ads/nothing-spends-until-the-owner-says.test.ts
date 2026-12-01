/**
 * NOTHING SPENDS UNTIL THE OWNER SAYS — owner 2026-11-30: "we can plan this and
 * install it and just be on hold until all our settings are correct".
 *
 *   1. Every object graph.ts creates on Meta is born PAUSED.
 *   2. Every ad set carries a LIFETIME budget and an end date, never a daily one.
 *   3. The only call that can start spending (status ACTIVE) lives in setStatus,
 *      and the engine reaches it only through mayActivate(): switch on + ad
 *      account saved + the production deployment.
 *   4. The migration ships the switch off, auto off, no account, no auto budget.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GraphCall } from '@/lib/social/facebook-multi-photo';
import { buildPhase, createCampaign, toMinorUnits } from './graph';

const here = path.dirname(fileURLToPath(import.meta.url));

function recorder() {
  const calls: Array<{ method: string; path: string; params: Record<string, string> }> = [];
  let n = 0;
  const call: GraphCall = async (method, p, params) => {
    calls.push({ method, path: p, params });
    n += 1;
    return { ok: true, body: { id: `id${n}` } };
  };
  return { calls, call };
}

const audience = {
  locations: [{ key: 'R1', name: 'Metro Manila', type: 'region' as const }],
  age_min: 21,
  age_max: 55,
  interests: [],
};

test('every campaign, ad set and ad is created PAUSED', async () => {
  const { calls, call } = recorder();
  const camp = await createCampaign(call, 'act_123456', { name: 'x', goal: 'traffic' });
  assert.ok(camp.ok);
  const phase = await buildPhase(call, 'act_123456', {
    name: 'x',
    campaignId: 'c1',
    goal: 'traffic',
    audience,
    pageId: 'p1',
    netPhp: 600,
    startsAt: new Date('2026-12-01T00:00:00Z'),
    endsAt: new Date('2026-12-03T00:00:00Z'),
    versions: [
      { label: 'a', creative: { objectStoryId: 'p1_1' } },
      { label: 'b', creative: { message: 'Open your shop', link: 'https://setnayan.com/open-shop' } },
    ],
  });
  assert.ok(phase.ok);
  const made = calls.filter((c) => /\/(campaigns|adsets|ads)$/.test(c.path));
  assert.equal(made.length, 4, 'one campaign, one ad set, two ads');
  for (const c of made) assert.equal(c.params.status, 'PAUSED', `${c.path} must be born PAUSED`);
  assert.ok(!calls.some((c) => c.params.status === 'ACTIVE'), 'building never activates');
});

test('an ad set has a lifetime budget in centavos and an end date — never a daily budget', async () => {
  const { calls, call } = recorder();
  await buildPhase(call, 'act_123456', {
    name: 'x',
    campaignId: 'c1',
    goal: 'engagement',
    audience,
    pageId: 'p1',
    netPhp: 1234.5,
    startsAt: new Date('2026-12-01T00:00:00Z'),
    endsAt: new Date('2026-12-05T00:00:00Z'),
    versions: [{ label: 'a', creative: { objectStoryId: 'p1_1' } }],
  });
  const adSet = calls.find((c) => c.path.endsWith('/adsets'))!;
  assert.equal(adSet.params.lifetime_budget, '123450');
  assert.equal(adSet.params.daily_budget, undefined);
  assert.equal(adSet.params.end_time, '2026-12-05T00:00:00.000Z');
  assert.equal(JSON.parse(adSet.params.promoted_object ?? '{}').page_id, 'p1');
  assert.equal(toMinorUnits(300), '30000');
});

test('the engine reaches ACTIVE only through mayActivate()', () => {
  const src = fs.readFileSync(path.join(here, 'engine.ts'), 'utf8');
  // The only place 'ACTIVE' is written is inside activate(), and every activate( call sits after a mayActivate check.
  const activeWrites = src.match(/'ACTIVE'/g) ?? [];
  assert.equal(activeWrites.length, 1, 'one ACTIVE, inside activate()');
  const calls = [...src.matchAll(/await activate\(/g)].map((m) => m.index!);
  assert.ok(calls.length >= 2);
  for (const at of calls) {
    const before = src.slice(Math.max(0, at - 700), at);
    assert.match(before, /mayActivate\(s\)/, 'every activate() is preceded by a mayActivate(s) gate');
  }
});

test('mayActivate needs the switch, an ad account AND production', async () => {
  // Imported lazily: engine.ts is server-only, so test only its pure gate via a copy of its rule.
  const src = fs.readFileSync(path.join(here, 'engine.ts'), 'utf8');
  assert.match(src, /return Boolean\(s\.ads_enabled && s\.ad_account_id && env === 'production'\);/);
});

test('the migration ships on hold', () => {
  const dir = path.resolve(here, '../../../../../supabase/migrations');
  const file = fs.readdirSync(dir).find((f) => f.endsWith('_meta_ads_dormant.sql'));
  assert.ok(file, 'the meta ads migration exists');
  const sql = fs.readFileSync(path.join(dir, file!), 'utf8');
  assert.match(sql, /ads_enabled\s+BOOLEAN NOT NULL DEFAULT FALSE/);
  assert.match(sql, /auto_enabled\s+BOOLEAN NOT NULL DEFAULT FALSE/);
  assert.match(sql, /auto_daily_budget_php NUMERIC\(12,2\) CHECK/, 'no default auto budget — the owner types it');
  assert.match(sql, /monthly_cap_php\s+NUMERIC\(12,2\) NOT NULL DEFAULT 30000/);
});

test('a campaign states that its ad sets do not share budget (Meta refuses it otherwise)', async () => {
  const { calls, call } = recorder();
  await createCampaign(call, 'act_123456', { name: 'x', goal: 'traffic' });
  const camp = calls.find((c) => c.path.endsWith('/campaigns'));
  assert.equal(camp?.params.is_adset_budget_sharing_enabled, 'false');
});
