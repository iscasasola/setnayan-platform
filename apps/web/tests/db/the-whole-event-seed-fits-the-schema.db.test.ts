/**
 * THE WHOLE-EVENT SEED FITS THE SCHEMA — tests/rehearsal/whole-event-seed.sql on the schema as shipped, so a migration
 * that changes a table it writes is caught here, in minutes, and not at the next rehearsal.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { COORDINATOR_AREAS } from '../../lib/delegate-areas';
import { WHOLE_EVENT, wholeEventSettingsSql } from '../rehearsal/fixture';

let replay: ReplayResult;
const one = async <T>(sql: string): Promise<T> => (await replay.db.query(sql)).rows[0] as T;

test.before(async () => {
  replay = await createReplayedDb({ bookingsAsMigrated: true });
  for (const a of Object.values(WHOLE_EVENT.accounts)) await replay.db.query('INSERT INTO auth.users (email) VALUES ($1)', [a.email]);
  await replay.db.exec(wholeEventSettingsSql('test'));
  await replay.db.exec(fs.readFileSync(path.resolve(import.meta.dirname, '../rehearsal/whole-event-seed.sql'), 'utf8'));
});
test.after(async () => {
  await replay?.db.close();
});

test('the cast is in place, and nothing between them has happened yet', async () => {
  const id = WHOLE_EVENT.eventId;
  const r = await one<Record<string, number | boolean>>(`SELECT
    (SELECT count(*)::int FROM public.guests WHERE event_id = '${id}') AS guests,
    (SELECT count(*)::int FROM public.event_vendors WHERE event_id = '${id}') AS booked,
    (SELECT count(*)::int FROM public.chat_threads WHERE event_id = '${id}') AS chats,
    (SELECT count(*)::int FROM public.event_moderators WHERE event_id = '${id}' AND removed_at IS NULL) AS seats,
    (SELECT count(*)::int FROM public.shop_gift_stock_entries WHERE vendor_profile_id IN ('${WHOLE_EVENT.shops.supplier.id}', '${WHOLE_EVENT.shops.coordinator.id}', '${WHOLE_EVENT.shops.caterer.id}')) AS gifts,
    (SELECT bookings_open FROM public.platform_settings WHERE id = 1) AS open,
    (SELECT count(*)::int FROM public.data_privacy_controls WHERE status = 'active' AND control_key IN ('coordinator_requests_inbox','coordinator_day_of_broadcast','coordinator_run_of_show')) AS controls`);
  assert.deepEqual({ ...r, seats: Number(r.seats) >= 1 }, { guests: 9, booked: 1, chats: 0, seats: true, gifts: 3, open: true, controls: 3 });
});

test('one team member holds the payments desk and nothing else, and there is an account to be paid into', async () => {
  const r = await one<{ scopes: string; accounts: number; staff: number; vat: number }>(`SELECT
    (SELECT string_agg(s.area || ':' || s.level, ',') FROM public.admin_scopes s JOIN public.users u USING (user_id) WHERE u.email = '${WHOLE_EVENT.accounts.team.email}') AS scopes,
    (SELECT jsonb_array_length(receiving_accounts) FROM public.platform_settings WHERE id = 1) AS accounts,
    (SELECT count(*)::int FROM public.users WHERE is_team_member AND email LIKE 'whole-%') AS staff,
    (SELECT default_vat_rate_pct::int FROM public.platform_settings WHERE id = 1) AS vat`);
  assert.deepEqual(r, { scopes: 'payments:basic', accounts: 1, staff: 1, vat: 0 });
});

test('the seeded seat opens what a real coordinator’s seat opens', () => {
  assert.deepEqual({ ...WHOLE_EVENT.coordinatorAreas }, { ...COORDINATOR_AREAS });
});
