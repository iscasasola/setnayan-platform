/**
 * planner-seats.test.ts — the hired planner's seat shows on THEIR supplier
 * workspace, and a seat no booking claims is never left with no screen (the
 * Hosts fold, 2026-09-30; see planner-seats.ts for the prod measurement).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { plannerMayBeInvited, plannerSeatsForVendor, PLANNER_SEAT_ROLE } from '@/lib/planner-seats';

const seat = (id: string, email: string | null, role = PLANNER_SEAT_ROLE) => ({
  id,
  role_subtype: role,
  invitation_email: email,
});

test('a seat invited at this booking’s email is this booking’s — case and spaces aside', () => {
  const seats = [seat('a', ' Plan@Acme.ph '), seat('b', 'other@x.ph')];
  const mine = plannerSeatsForVendor(seats, 'plan@acme.ph', ['plan@acme.ph', 'other@x.ph']);
  assert.deepEqual(mine.map((s) => s.id), ['a']);
});

test('a seat another planner booking claims is not shown here', () => {
  const seats = [seat('b', 'other@x.ph')];
  assert.deepEqual(plannerSeatsForVendor(seats, 'plan@acme.ph', ['plan@acme.ph', 'other@x.ph']), []);
});

test('a seat NO booking claims (no email, or an unknown one) shows on every planner workspace', () => {
  const seats = [seat('noemail', null), seat('stray', 'old@gone.ph')];
  assert.deepEqual(
    plannerSeatsForVendor(seats, 'plan@acme.ph', ['plan@acme.ph']).map((s) => s.id),
    ['noemail', 'stray'],
  );
  assert.deepEqual(
    plannerSeatsForVendor(seats, null, [null]).map((s) => s.id),
    ['noemail', 'stray'],
    'a booking with no email still shows the unclaimed seats',
  );
});

test('only the hired planner’s seats — never a co-host’s or a helper’s', () => {
  const seats = [seat('bride', 'plan@acme.ph', 'bride'), seat('helper', null, 'viewer'), seat('p', 'plan@acme.ph')];
  assert.deepEqual(plannerSeatsForVendor(seats, 'plan@acme.ph', ['plan@acme.ph']).map((s) => s.id), ['p']);
});

test('a booked planner added by hand can be invited without an email on the booking — once', () => {
  const now = Date.parse('2027-01-01T00:00:00Z');
  const gina = { booked: true, name: 'Gina Plans', email: null, offPlatform: true };
  const seat = (over: object) => ({ user_id: null, display_label: 'Gina Plans', invitation_email: 'gina@example.com', invitation_expires_at: '2027-01-08T00:00:00Z', ...over });
  assert.equal(plannerMayBeInvited(gina, [], now), true);
  assert.equal(plannerMayBeInvited({ ...gina, booked: false }, [], now), false, 'not booked: nothing to invite yet');
  assert.equal(plannerMayBeInvited({ ...gina, offPlatform: false }, [], now), false, 'a shop is reached in the app');
  assert.equal(plannerMayBeInvited(gina, [seat({})], now), false, 'an invitation is already waiting');
  assert.equal(plannerMayBeInvited(gina, [seat({ user_id: 'u', invitation_expires_at: '2026-12-01T00:00:00Z' })], now), false, 'they already plan along');
  assert.equal(plannerMayBeInvited(gina, [seat({ invitation_expires_at: '2026-12-31T00:00:00Z' })], now), true, 'one that ran out can be sent again');
  assert.equal(plannerMayBeInvited(gina, [seat({ display_label: 'Another Planner' })], now), true, 'somebody else’s invitation is not theirs');
  assert.equal(plannerMayBeInvited(gina, [seat({ display_label: null, invitation_email: null })], now), false, 'a seat nobody can place may be theirs');
  const shared = { ...gina, email: 'Gina@example.com ' };
  assert.equal(plannerMayBeInvited(shared, [seat({ display_label: 'x' })], now), false);
  assert.equal(plannerMayBeInvited(shared, [], now), true);
});
