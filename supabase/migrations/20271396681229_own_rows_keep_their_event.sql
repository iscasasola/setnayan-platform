-- own rows keep their event
--
-- Two kinds of row belong to a person and name an event: their notices and their orders. The event is written once, by
-- the server, when the row is made. This says so in the database.
--
--   · notifications: a session marks its own notice read (`read_at`), which is the one thing the app changes there.
--   · orders: `guard_orders_protected_columns` (last written in 20271008300000, copied whole) also holds `event_id`.
--
-- `service_role`, admins and every read are untouched. Idempotent.

REVOKE UPDATE ON public.notifications FROM PUBLIC, anon, authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;

create or replace function public.guard_orders_protected_columns()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated','anon') and not public.is_admin() then
    if new.status is distinct from old.status and new.status::text <> 'cancelled' then
      raise exception 'orders: only admin/service may change order status (% -> %)', old.status, new.status using errcode = '42501';
    end if;
    if new.confirmed_total_php       is distinct from old.confirmed_total_php
       or new.requested_total_php    is distinct from old.requested_total_php
       or new.comp_grant_id          is distinct from old.comp_grant_id
       or new.voucher_discount_centavos is distinct from old.voucher_discount_centavos
       or new.voucher_code_applied   is distinct from old.voucher_code_applied
       or new.service_key            is distinct from old.service_key
       or new.setnayan_fee_bps       is distinct from old.setnayan_fee_bps
       or new.gateway_fee_centavos   is distinct from old.gateway_fee_centavos
       or new.bir_withholding_centavos is distinct from old.bir_withholding_centavos
       or new.vendor_net_centavos    is distinct from old.vendor_net_centavos
       or new.disbursement_fee_centavos is distinct from old.disbursement_fee_centavos
       or new.vendor_absorbed_fee    is distinct from old.vendor_absorbed_fee
       or new.vendor_profile_id      is distinct from old.vendor_profile_id
       or new.event_id               is distinct from old.event_id
       -- SEC-3 · 20271008300000. The pax an order was PRICED at. Insert-only by
       -- design; a payer rewriting it post-hoc would make the audit record a
       -- fiction and re-open the pax money bug the moment anything trusts it.
       or new.pax_snapshot           is distinct from old.pax_snapshot
    then
      raise exception 'orders: protected money column change not allowed for this caller' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

DO $$
BEGIN
  IF has_column_privilege('authenticated', 'public.notifications', 'event_id', 'UPDATE')
     OR NOT has_column_privilege('authenticated', 'public.notifications', 'read_at', 'UPDATE') THEN
    RAISE EXCEPTION 'notifications: a session must be able to change read_at and nothing else';
  END IF;
  IF position('new.event_id' in pg_get_functiondef('public.guard_orders_protected_columns()'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'orders: the guard does not hold event_id';
  END IF;
END $$;
