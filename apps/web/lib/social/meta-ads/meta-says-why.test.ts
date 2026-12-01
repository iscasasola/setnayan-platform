/**
 * META SAYS WHY — prod 2026-12-01: six ads failed with last_error = "Invalid parameter" and no campaign id.
 *
 *   1. Every campaign states is_adset_budget_sharing_enabled = false. Our budget is a LIFETIME budget on each ad
 *      set, and Meta refuses an ad-set-budget campaign that does not say whether ad sets share budget.
 *   2. A refusal keeps Meta's real reason (error_user_title / error_user_msg / code / subcode), not just the
 *      generic message, so last_error tells the owner what to fix.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphCall } from '@/lib/social/facebook-multi-photo';
import { describeGraphError } from '@/lib/social/graph-error';
import { createCampaign } from './graph';

test('a campaign says outright that its ad sets do not share budget', async () => {
  const seen: Array<{ path: string; params: Record<string, string> }> = [];
  const call: GraphCall = async (_m, p, params) => {
    seen.push({ path: p, params });
    return { ok: true, body: { id: 'c1' } };
  };
  for (const goal of ['traffic', 'engagement', 'awareness'] as const) {
    const r = await createCampaign(call, 'act_1', { name: 'x', goal });
    assert.ok(r.ok);
  }
  assert.equal(seen.length, 3);
  for (const c of seen) {
    assert.ok(c.path.endsWith('/campaigns'));
    assert.equal(c.params.is_adset_budget_sharing_enabled, 'false');
    assert.equal(c.params.status, 'PAUSED');
    assert.equal(c.params.daily_budget, undefined, 'no campaign budget — the budget lives on each ad set');
    assert.equal(c.params.lifetime_budget, undefined, 'no campaign budget — the budget lives on each ad set');
  }
});

test('the stored error carries Meta’s own explanation, not just "Invalid parameter"', () => {
  const line = describeGraphError(
    {
      message: 'Invalid parameter',
      error_user_title: 'Missing budget sharing setting',
      error_user_msg: 'Must specify True or False in is_adset_budget_sharing_enabled field.',
      code: 100,
      error_subcode: 4834011,
    },
    400,
  );
  assert.match(line, /^Invalid parameter — Missing budget sharing setting — Must specify True or False/);
  assert.match(line, /\(code 100, subcode 4834011\)$/);
});

test('the error line stays short and never empty', () => {
  assert.equal(describeGraphError(undefined, 502), 'Graph API HTTP 502');
  assert.equal(describeGraphError({ message: 'Same', error_user_title: 'Same' }, 400), 'Same', 'no repeated text');
  assert.ok(describeGraphError({ message: 'x', error_user_msg: 'y'.repeat(2000) }, 400).length <= 500);
});
