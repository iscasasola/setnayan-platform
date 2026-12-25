/**
 * One seat per person per event, and a removed seat keeps its row. A person invited again takes that row back; the
 * hosts' latest word wins over an older invitation; and a spent or declined link says so.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { acceptInviteIntoSeat } from './accept-host-invite';
import type { HostInviteRow } from './event-moderators';

type Row = Record<string, unknown>;
const EVENT = 'event-1';
const PERSON = 'person-1';

/** `event_moderators` in memory, with the table's own rule: one row per person per event. */
function tables(seats: Row[], consents: Row[] = []) {
  const all: Record<string, Row[]> = { event_moderators: seats, coordinator_access_consents: consents };
  const from = (name: string) => {
    const filters: Array<(r: Row) => boolean> = [];
    let patch: Row | null = null;
    const run = () => {
      const hit = all[name]!.filter((r) => filters.every((f) => f(r)));
      if (!patch) return { data: hit, error: null };
      for (const r of hit) {
        const next = { ...r, ...patch };
        if (name === 'event_moderators' && next.user_id && all[name]!.some((o) => o !== r && o.event_id === next.event_id && o.user_id === next.user_id)) {
          return { data: null, error: { code: '23505', message: 'duplicate key' } };
        }
        Object.assign(r, patch);
      }
      return { data: hit, error: null };
    };
    const q = {
      select: () => q,
      update: (p: Row) => ((patch = p), q),
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      neq: (k: string, v: unknown) => (filters.push((r) => r[k] !== v), q),
      is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
      maybeSingle: async () => ({ ...run(), data: run().data?.[0] ?? null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
    };
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

const at = (day: number) => `2027-01-${String(day).padStart(2, '0')}T00:00:00.000Z`;
const invited = (day: number, more: Row = {}): Row => ({
  moderator_id: 'invite', event_id: EVENT, user_id: null, role_subtype: 'wedding_planner_external', display_label: 'Lab Planner',
  permissions_json: { areas: { guest_list: 'edit' } }, invitation_email: 'planner@lab.test', invitation_phone: null,
  invitation_sent_at: at(day), invitation_expires_at: at(day + 7), invitation_token: 'x'.repeat(40), accepted_at: null,
  removed_at: null, removal_reason: null, invited_by_user_id: 'host-1', ...more,
});
const earlier = (more: Row = {}): Row => ({
  ...invited(1), moderator_id: 'earlier', user_id: PERSON, invitation_token: null, accepted_at: at(2),
  permissions_json: { areas: { guest_list: null } }, ...more,
});
const go = (seats: Row[], consents?: Row[]) =>
  acceptInviteIntoSeat(tables(seats, consents), seats[0] as unknown as HostInviteRow, PERSON);

test('a first invitation seats the person on its own row', async () => {
  const seats = [invited(10)];
  assert.equal(await go(seats), 'accepted');
  assert.equal(seats[0]!.user_id, PERSON);
  assert.ok(seats[0]!.accepted_at);
  assert.equal(seats[0]!.invitation_token, null);
});

test('a person removed earlier is seated again, with what the new invitation gives', async () => {
  const seats = [invited(10), earlier({ removed_at: at(5), removal_reason: 'other', opened_by_event_vendor_id: 'booking-1' })];
  const consents: Row[] = [{ event_id: EVENT, moderator_id: 'invite' }];
  assert.equal(await go(seats, consents), 'accepted');
  const [invite, seat] = seats as [Row, Row];
  assert.equal(seat.removed_at, null);
  assert.equal(seat.removal_reason, null);
  assert.equal(seat.opened_by_event_vendor_id, null, 'the hosts opened it this time, not a booking');
  assert.deepEqual(seat.permissions_json, { areas: { guest_list: 'edit' } });
  assert.equal(invite.invitation_token, null, 'the link is spent');
  assert.ok(invite.removed_at, 'and its row is closed, so nobody is listed twice');
  assert.equal(consents[0]!.moderator_id, 'earlier', 'the consent follows the seat');
});

test('an invitation sent before the hosts removed the person opens nothing', async () => {
  const seats = [invited(3), earlier({ removed_at: at(5) })];
  assert.equal(await go(seats), 'withdrawn');
  assert.equal(seats[1]!.removed_at, at(5));
});

test('a limited helper invited as the coordinator is raised, by a newer invitation only', async () => {
  const newer = [invited(10), earlier({ role_subtype: 'viewer' })];
  assert.equal(await go(newer), 'accepted');
  assert.equal(newer[1]!.role_subtype, 'wedding_planner_external');
  const older = [invited(1), earlier({ role_subtype: 'viewer' })];
  assert.equal(await go(older), 'already');
  assert.equal(older[1]!.role_subtype, 'viewer');
});

test('a coordinator or a co-host who holds a seat keeps it exactly as the hosts set it', async () => {
  for (const role_subtype of ['wedding_planner_external', 'co_host']) {
    const seats = [invited(10), earlier({ role_subtype })];
    const before = structuredClone(seats[1]);
    assert.equal(await go(seats), 'already');
    assert.deepEqual(seats[1], before, 'a part switched off stays off');
  }
});

test('a declined, used or withdrawn link says so in plain words', () => {
  const page = readFileSync(join(process.cwd(), 'app/host/accept/[token]/page.tsx'), 'utf8');
  const missing = page.slice(page.indexOf('if (!inviteRaw) {'), page.indexOf('const invite = inviteRaw'));
  assert.match(missing, /search\.declined === '1'/, 'declining clears the token, so this is answered before the row is needed');
  assert.match(missing, /This link has been used, or it was withdrawn\./);
  assert.match(page, /invite\.removed_at \|\| search\.error === 'revoked'/);
});
