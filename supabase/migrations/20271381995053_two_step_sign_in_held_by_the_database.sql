-- ============================================================================
-- TWO-STEP SIGN-IN IS HELD BY THE DATABASE TOO (PR 1b of the two-step plan,
-- iscasasola/setnayan-platform#8879 PLAN.md § 6; the app half is #8896).
--
-- ── WHAT WAS OPEN ───────────────────────────────────────────────────────────
-- #8896 holds a session that still owes its code (`aal1`, the account has a
-- verified authenticator) at the middleware. But the session's own access
-- token reaches PostgREST, Realtime and Storage directly, and the database
-- accepted an `aal1` token like any other: someone with the password alone
-- could read and write everything the person can by calling the REST API
-- instead of opening a page. So #8896 keeps enrolment switched off
-- (TWO_STEP_SIGN_IN_ENABLED) until THIS is live.
--
-- ── WHAT CHANGES ────────────────────────────────────────────────────────────
-- 1 · public.two_step_satisfied(): STABLE, SECURITY DEFINER (it reads
--     auth.mfa_factors, which `authenticated` cannot), search_path pinned.
--     TRUE when the token already carries the second step (`aal2`, or a
--     passkey sign-in in `amr`) OR the account has no verified TOTP
--     authenticator. It is the SQL twin of lib/auth/assurance-token.ts
--     (tokenIsStrong / hasVerifiedAuthenticator): the same three facts.
-- 2 · Supabase's documented MFA pattern: ONE RESTRICTIVE policy,
--     `two_step_required`, FOR ALL TO authenticated,
--     USING / WITH CHECK ((SELECT public.two_step_satisfied())), on
--       · EVERY table in `public` with RLS on (no privilege filter: a table
--         reached only through COLUMN grants, like events or
--         vendor_payment_cards, has no table privilege at all, and a policy on
--         a table nobody can reach does no harm; review 1 of #8900), and
--       · storage.objects, when this role may (2b; a refusal is a WARNING,
--         never an abort).
--     Restrictive policies AND with the permissive ones, so this never lets
--     anyone in; it only shuts out an `aal1` session of an account that has an
--     authenticator. The `(SELECT …)` wrap makes it an InitPlan: asked once
--     per statement, not once per row (policies-ask-once-per-query guard).
-- 3 · A self-check that refuses to commit unless every public RLS table carries it,
--     and one call of the helper as the migrating role: if it cannot read
--     auth.mfa_factors the DEPLOY fails, not every signed-in read.
-- lock_timeout: the policy loop locks every public table in one transaction;
-- under traffic it fails fast (and is re-run) rather than queueing the site.
--
-- NOT changed, on purpose:
--   · anon (a guest, a signed-out visitor) and service_role (the server's own
--     client, which bypasses RLS) are untouched.
--   · A person with no authenticator: two_step_satisfied() is TRUE, so every
--     read and write is exactly as before.
--   · SECURITY DEFINER functions (RPCs) run as their owner and skip RLS; this
--     migration does not reach inside them. Said plainly in the PR.
--   · Tables with RLS switched off are out of any policy's reach; the exposure
--     baseline lists them (`rls` lines).
--   · Views owned by postgres without security_invoker read past RLS; listed
--     in the PR as a follow-up that must land before enrolment is turned on.
--
-- A table created AFTER this migration must carry the same policy:
-- tests/db/two-step-sign-in-is-held-by-the-database.db.test.ts fails a new
-- table without it and prints the line to add.
--
-- Idempotent: CREATE OR REPLACE, DROP POLICY IF EXISTS + CREATE POLICY.
-- ============================================================================

SET LOCAL lock_timeout = '5s';

-- ── 1 · the one predicate ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.two_step_satisfied()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    -- the code was entered on this session
    coalesce((SELECT auth.jwt()) ->> 'aal', '') = 'aal2'
    -- or the sign-in was a passkey (Face ID / fingerprint), as a word or as {method} in an amr ARRAY
    -- (exactly lib/auth/assurance-token.ts › methodsOfToken: anything that is not an array has no methods)
    OR coalesce(
         jsonb_typeof((SELECT auth.jwt()) -> 'amr') = 'array'
         AND jsonb_path_exists(
           (SELECT auth.jwt()) -> 'amr',
           '$[*] ? (@ == "passkey" || @.method == "passkey")'
         ),
         false)
    -- or the account has no verified authenticator, so it owes no second step
    OR NOT EXISTS (
      SELECT 1
        FROM auth.mfa_factors f
       WHERE f.user_id = (SELECT auth.uid())
         AND f.status::text = 'verified'
         AND f.factor_type::text = 'totp'
    );
$$;
REVOKE ALL ON FUNCTION public.two_step_satisfied() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.two_step_satisfied() TO authenticated, service_role;

COMMENT ON FUNCTION public.two_step_satisfied() IS
  'Has this session done its second step, or does it owe none: aal2, a passkey sign-in, or no verified TOTP '
  'authenticator on the account. The predicate of every RESTRICTIVE two_step_required policy. SQL twin of '
  'lib/auth/assurance-token.ts (tokenIsStrong / hasVerifiedAuthenticator).';

-- ── 2 · one restrictive policy on every public table with RLS on ────────────
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT n.nspname::text AS s, c.relname::text AS t
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind IN ('r', 'p')
       AND NOT c.relispartition
       AND c.relrowsecurity
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS two_step_required ON %I.%I', r.s, r.t);
    EXECUTE format(
      'CREATE POLICY two_step_required ON %I.%I AS RESTRICTIVE FOR ALL TO authenticated '
      'USING ((SELECT public.two_step_satisfied())) WITH CHECK ((SELECT public.two_step_satisfied()))',
      r.s, r.t);
  END LOOP;

END;
$$;

-- ── 2b · storage.objects: placed when this role may, never fatal ───────────
-- In prod storage.objects belongs to supabase_storage_admin, and the migrating
-- role is not a member of it (review 2 of #8900), so CREATE POLICY may be
-- refused. A refusal here must not abort the deploy (every later merge would
-- stop deploying): it becomes a WARNING, and stored files stay a follow-up
-- that must land before enrolment is turned on. Public tables stay fatal.
DO $$
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN
    RETURN;
  END IF;
  BEGIN
    DROP POLICY IF EXISTS two_step_required ON storage.objects;
    CREATE POLICY two_step_required ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
      USING ((SELECT public.two_step_satisfied())) WITH CHECK ((SELECT public.two_step_satisfied()));
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE WARNING 'two_step_required NOT placed on storage.objects (owner %, and % may not alter it): stored files are not held at aal1 until it is',
      (SELECT pg_get_userbyid(c.relowner) FROM pg_class c WHERE c.oid = 'storage.objects'::regclass), current_user;
  END;
END;
$$;
-- ── end 2b

-- ── 3 · self-check ──────────────────────────────────────────────────────────
DO $$
DECLARE
  missing text;
BEGIN
  SELECT string_agg(n.nspname || '.' || c.relname, ', ' ORDER BY c.relname)
    INTO missing
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE (   (n.nspname = 'public'
              AND c.relkind IN ('r', 'p')
              AND NOT c.relispartition
              AND c.relrowsecurity)
              -- storage.objects only when 2b placed a policy there: then it must be the right one
          OR (n.nspname = 'storage' AND c.relname = 'objects'
              AND EXISTS (SELECT 1 FROM pg_policies q
                           WHERE q.schemaname = 'storage' AND q.tablename = 'objects'
                             AND q.policyname = 'two_step_required')))
     AND NOT EXISTS (
       SELECT 1 FROM pg_policies p
        WHERE p.schemaname = n.nspname AND p.tablename = c.relname
          AND p.policyname = 'two_step_required'
          AND p.permissive = 'RESTRICTIVE' AND p.cmd = 'ALL'
          AND p.qual ILIKE '%two_step_satisfied%'
          AND p.with_check ILIKE '%two_step_satisfied%'
     );
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'two_step_required missing on: %', missing;
  END IF;
  -- The migrating role runs the helper once: it must be able to read auth.mfa_factors, or nothing ships.
  PERFORM public.two_step_satisfied();
END;
$$;
