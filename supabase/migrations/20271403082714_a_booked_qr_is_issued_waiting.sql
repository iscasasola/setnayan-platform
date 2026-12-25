-- A BOOKED QR IS ISSUED WAITING, AND THE SCAN COMPLETES IT.
--
-- `vendor_locked_qr_tokens` is one code a shop makes for one customer. Its life has three steps, each with one writer:
--
--   · issued    the shop's own session (`app/vendor-dashboard/invite/actions.ts`). It says who, what, when and how much.
--               The database fills in the code, the time and `status = 'pending'`.
--   · claimed   `vendor_claim_locked_qr` (SECURITY DEFINER), when the customer scans it: the status, who claimed it, the
--               event, the booking and the time. Who brought a booking is read from these.
--   · void      `vendor_void_locked_qr`, which runs AS THE SHOP: a waiting code becomes `void`, with its time.
--
-- The grants now say the same:
--   · INSERT   the columns the form fills, for a signed-in shop. The contract and the
--               service cards it names are its own.
--   · UPDATE   `status` and `voided_at`, and the row must end as `void`.
--   · DELETE   nobody signed in: a code is voided, never removed.
--   · SELECT   as it was. The service role is as it was.
--
-- No row changes, no fee rule and no amount changes. Idempotent.

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.vendor_locked_qr_tokens FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  cols text;
BEGIN
  SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) INTO cols
    FROM pg_attribute a
   WHERE a.attrelid = 'public.vendor_locked_qr_tokens'::regclass AND a.attnum > 0 AND NOT a.attisdropped;
  EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON TABLE public.vendor_locked_qr_tokens FROM PUBLIC, anon, authenticated', cols, cols);
END $$;

GRANT INSERT (
  vendor_profile_id, created_by_user_id, client_name, event_type, category, vendor_service_id, vendor_service_ids,
  service_description, event_date, total_php, initial_paid_php, schedule_json, proof_r2_key, remembrance_r2_key,
  source_contract_id, block_id, quote_line_items
) ON TABLE public.vendor_locked_qr_tokens TO authenticated;
GRANT UPDATE (status, voided_at) ON TABLE public.vendor_locked_qr_tokens TO authenticated;

-- The one FOR ALL policy becomes one per verb. Whose rows is unchanged: the shops the caller belongs to.
DROP POLICY IF EXISTS vendor_locked_qr_vendor_all ON public.vendor_locked_qr_tokens;
DROP POLICY IF EXISTS vendor_locked_qr_vendor_read ON public.vendor_locked_qr_tokens;
CREATE POLICY vendor_locked_qr_vendor_read ON public.vendor_locked_qr_tokens
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));
DROP POLICY IF EXISTS vendor_locked_qr_vendor_issue ON public.vendor_locked_qr_tokens;
CREATE POLICY vendor_locked_qr_vendor_issue ON public.vendor_locked_qr_tokens
  FOR INSERT TO authenticated
  WITH CHECK (
    vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    AND status = 'pending'
    AND (source_contract_id IS NULL OR EXISTS (
      SELECT 1 FROM public.vendor_contracts c
       WHERE c.contract_id = vendor_locked_qr_tokens.source_contract_id
         AND c.vendor_profile_id = vendor_locked_qr_tokens.vendor_profile_id))
    AND (vendor_service_id IS NULL OR EXISTS (
      SELECT 1 FROM public.vendor_services vs
       WHERE vs.vendor_service_id = vendor_locked_qr_tokens.vendor_service_id
         AND vs.vendor_profile_id = vendor_locked_qr_tokens.vendor_profile_id))
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(vendor_service_ids) AS named(id)
       WHERE NOT EXISTS (
         SELECT 1 FROM public.vendor_services vs
          WHERE vs.vendor_service_id::text = named.id
            AND vs.vendor_profile_id = vendor_locked_qr_tokens.vendor_profile_id))
  );
DROP POLICY IF EXISTS vendor_locked_qr_vendor_void ON public.vendor_locked_qr_tokens;
CREATE POLICY vendor_locked_qr_vendor_void ON public.vendor_locked_qr_tokens
  FOR UPDATE TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()))
  WITH CHECK (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) AND status = 'void');

DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND table_name = 'vendor_locked_qr_tokens'
     AND ((grantee IN ('PUBLIC', 'anon') AND privilege_type IN ('INSERT', 'UPDATE'))
       OR (grantee = 'authenticated' AND privilege_type = 'UPDATE' AND column_name NOT IN ('status', 'voided_at'))
       OR (grantee = 'authenticated' AND privilege_type = 'INSERT'
           AND (column_name LIKE 'claimed%' OR column_name IN ('id', 'public_id', 'token', 'status', 'created_at', 'voided_at'))));
  IF n <> 0 THEN
    RAISE EXCEPTION 'vendor_locked_qr_tokens: % column grant(s) wider than issue and void', n;
  END IF;
  SELECT count(*) INTO n FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND table_name = 'vendor_locked_qr_tokens' AND grantee = 'authenticated'
     AND privilege_type IN ('INSERT', 'UPDATE');
  IF n <> 19 THEN
    RAISE EXCEPTION 'vendor_locked_qr_tokens: a shop holds % write column(s), the form and the void need 19', n;
  END IF;
  SELECT count(*) INTO n FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'vendor_locked_qr_tokens' AND cmd IN ('ALL', 'DELETE');
  IF n <> 0 THEN
    RAISE EXCEPTION 'vendor_locked_qr_tokens: % policy(ies) still cover every verb', n;
  END IF;
END $$;
