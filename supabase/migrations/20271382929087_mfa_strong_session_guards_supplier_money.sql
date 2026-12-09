-- ============================================================================
-- M1 · mfa_strong_session_guards_supplier_money
-- Changing a supplier's payment options needs two-step sign-in
-- (plan #8879 § 7 M1, build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md @ 3e34aa1c18;
--  owner Q1 8 Dec "money settings only", owner 9 Dec "B")
-- ============================================================================
--
-- WHAT: three RESTRICTIVE write policies on public.vendor_payment_methods (the
-- payment options couples pay into: Getting paid › How clients pay you). An
-- INSERT, UPDATE or DELETE by a signed-in person now needs a session that
-- entered its code (`aal = 'aal2'`) or signed in with Face ID / a passkey
-- (`amr` holds {"method":"passkey"}, owner Q4: Face ID counts as the second step).
--
-- WHY IN THE DATABASE: the four server actions in
-- app/vendor-dashboard/payment-options/actions.ts write through the person's own
-- session client, and that access token also reaches PostgREST directly. A
-- stolen password used straight against the API must not be able to repoint
-- where couples send money. The actions check the same rule (`isStrongSession`,
-- PR 3 of the plan), so the app and the database agree.
--
-- THE CHECK IS INLINE, NO HELPER (controller 8 Dec: the RLS canon is 8 patterns
-- + 4 helpers). Precedent for the shape: 20270823141500_events_anon_cannot_publish
-- (a restrictive policy reading an auth.jwt() claim inline).
--
-- A PERSON WITH NO AUTHENTICATOR IS REFUSED TOO. Their token can only be aal1,
-- and Q1 means "set up two-step first": a supplier sets it up before saving a
-- payment option. In the app they get the set-up sheet (drawing P2).
--
-- UNTOUCHED (a restrictive policy is ANDed with the permissive ones):
--   · SELECT: the two permissive FOR ALL policies vendor_payment_methods_owner and
--     vendor_payment_methods_team_admin stay as they are, and no restrictive
--     policy here covers SELECT, so couples' pay screens and proposals read as before;
--   · the moderation trigger vendor_payment_methods_pin_moderation and the column grants;
--   · service_role (it bypasses RLS), so addPaymentMethod's auto-approve flip and the
--     admin review desk still land;
--   · vendor_payouts (authenticated holds only SELECT policies there; every write is
--     service-role) and every other table.
-- ============================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS vendor_payment_methods_insert_needs_two_step ON public.vendor_payment_methods;
CREATE POLICY vendor_payment_methods_insert_needs_two_step ON public.vendor_payment_methods
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    ((SELECT auth.jwt()) ->> 'aal') = 'aal2'
    OR coalesce((SELECT auth.jwt()) -> 'amr', '[]'::jsonb) @> '[{"method":"passkey"}]'::jsonb
  );

DROP POLICY IF EXISTS vendor_payment_methods_update_needs_two_step ON public.vendor_payment_methods;
CREATE POLICY vendor_payment_methods_update_needs_two_step ON public.vendor_payment_methods
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    ((SELECT auth.jwt()) ->> 'aal') = 'aal2'
    OR coalesce((SELECT auth.jwt()) -> 'amr', '[]'::jsonb) @> '[{"method":"passkey"}]'::jsonb
  )
  WITH CHECK (
    ((SELECT auth.jwt()) ->> 'aal') = 'aal2'
    OR coalesce((SELECT auth.jwt()) -> 'amr', '[]'::jsonb) @> '[{"method":"passkey"}]'::jsonb
  );

DROP POLICY IF EXISTS vendor_payment_methods_delete_needs_two_step ON public.vendor_payment_methods;
CREATE POLICY vendor_payment_methods_delete_needs_two_step ON public.vendor_payment_methods
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    ((SELECT auth.jwt()) ->> 'aal') = 'aal2'
    OR coalesce((SELECT auth.jwt()) -> 'amr', '[]'::jsonb) @> '[{"method":"passkey"}]'::jsonb
  );

COMMIT;
