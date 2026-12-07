-- offline_stamps_are_written_only_by_the_engine · follow-up to 20271377622517_supplier_offline_engine (#8284)
--
-- The supplier offline engine added nine columns to two SHIPPED tables whose browser roles hold table-level
-- INSERT/UPDATE (vendor_calendar_blocks: anon + authenticated; vendor_calendar_day_states: authenticated), so the
-- new columns inherited browser WRITE access (accepted into the exposure baseline when #8284 merged):
--
--   vendor_calendar_blocks      version · created_by · updated_by · made_offline · phone_time · offline_code_id · offline_item_id
--   vendor_calendar_day_states  version · updated_by
--
-- RLS keeps every shop to its own rows, but a supplier could still hand-set their own entry's "made offline" stamp,
-- its phone time, an offline code or queue id, its author or its version through the REST API. Nothing in the app
-- writes these from a browser session: the engine writes them through its SECURITY DEFINER doors
-- (supplier_offline_*), the version trigger (supplier_schedule_item_versioned) sets version + updated_by on UPDATE,
-- and created_by / version / made_offline fill from their column defaults on INSERT (an INSERT needs no column
-- privilege for a column it leaves out).
--
-- So the browser roles lose INSERT and UPDATE on those nine columns ONLY. Every other column keeps exactly the
-- INSERT/UPDATE it had: Postgres cannot take one column back from a table-level grant, so the table-level INSERT and
-- UPDATE are replaced by the same privileges on the listed columns. SELECT and DELETE are untouched. A NARROWING —
-- the exposure freeze passes it. Owner, 5 Dec 2026: "Tighten it". Held by
-- tests/db/a-browser-cannot-stamp-an-offline-entry.db.test.ts. Idempotent (REVOKE/GRANT re-apply cleanly).
--
-- ⚠ For builders: a column ADDED to either table later no longer gets browser INSERT/UPDATE by itself — grant it
-- the same way (GRANT INSERT (col), UPDATE (col) …) only if a browser session must write it.

REVOKE INSERT, UPDATE ON TABLE public.vendor_calendar_blocks FROM anon, authenticated;
GRANT INSERT (
  block_id, vendor_profile_id, pool_id, service_id, setnayan_booking_id,
  blocked_at, blocked_until, block_label, block_source, is_private,
  repeat_rule, repeat_until, day_part,
  client_name, client_contact, client_note, client_time,
  created_at, updated_at
), UPDATE (
  block_id, vendor_profile_id, pool_id, service_id, setnayan_booking_id,
  blocked_at, blocked_until, block_label, block_source, is_private,
  repeat_rule, repeat_until, day_part,
  client_name, client_contact, client_note, client_time,
  created_at, updated_at
) ON public.vendor_calendar_blocks TO anon, authenticated;

REVOKE INSERT, UPDATE ON TABLE public.vendor_calendar_day_states FROM authenticated;
GRANT INSERT (
  day_state_id, vendor_profile_id, pool_id, state_date, day_state, note, created_at, updated_at
), UPDATE (
  day_state_id, vendor_profile_id, pool_id, state_date, day_state, note, created_at, updated_at
) ON public.vendor_calendar_day_states TO authenticated;
