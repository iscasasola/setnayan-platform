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
--       · every table in `public` with RLS on that `authenticated` holds any of
--         SELECT / INSERT / UPDATE / DELETE on, and
--       · storage.objects.
--     Restrictive policies AND with the permissive ones, so this never lets
--     anyone in; it only shuts out an `aal1` session of an account that has an
--     authenticator. The `(SELECT …)` wrap makes it an InitPlan: asked once
--     per statement, not once per row (policies-ask-once-per-query guard).
-- 3 · A self-check that refuses to commit unless every such table carries it.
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
--
-- A table created AFTER this migration must carry the same policy:
-- tests/db/two-step-sign-in-is-held-by-the-database.db.test.ts fails a new
-- table without it and prints the line to add.
--
-- Idempotent: CREATE OR REPLACE, DROP POLICY IF EXISTS + CREATE POLICY.
-- ============================================================================

-- ── 1 · the one predicate ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.two_step_satisfied()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    -- the code was entered on this session
    coalesce((SELECT auth.jwt()) ->> 'aal', '') = 'aal2'
    -- or the sign-in was a passkey (Face ID / fingerprint), as a word or as {method}
    OR coalesce(
         jsonb_path_exists(
           coalesce((SELECT auth.jwt()) -> 'amr', '[]'::jsonb),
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

-- ── 2 · one restrictive policy on every table authenticated can touch ───────
DO $$
DECLARE
  r record;
  skipped text;
BEGIN
  FOR r IN
    SELECT n.nspname::text AS s, c.relname::text AS t
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind IN ('r', 'p')
       AND NOT c.relispartition
       AND c.relrowsecurity
       AND pg_has_role(current_user, c.relowner, 'MEMBER')
       AND (   has_table_privilege('authenticated', c.oid, 'SELECT')
            OR has_table_privilege('authenticated', c.oid, 'INSERT')
            OR has_table_privilege('authenticated', c.oid, 'UPDATE')
            OR has_table_privilege('authenticated', c.oid, 'DELETE'))
    UNION ALL
    SELECT 'storage', 'objects' WHERE to_regclass('storage.objects') IS NOT NULL
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS two_step_required ON %I.%I', r.s, r.t);
    EXECUTE format(
      'CREATE POLICY two_step_required ON %I.%I AS RESTRICTIVE FOR ALL TO authenticated '
      'USING ((SELECT public.two_step_satisfied())) WITH CHECK ((SELECT public.two_step_satisfied()))',
      r.s, r.t);
  END LOOP;

  -- A table this role does not own cannot take a policy. Say so loudly rather
  -- than stop every deploy behind it; the PR lists the prod check to run first.
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
    INTO skipped
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind IN ('r', 'p')
     AND NOT c.relispartition
     AND c.relrowsecurity
     AND NOT pg_has_role(current_user, c.relowner, 'MEMBER')
     AND (   has_table_privilege('authenticated', c.oid, 'SELECT')
          OR has_table_privilege('authenticated', c.oid, 'INSERT')
          OR has_table_privilege('authenticated', c.oid, 'UPDATE')
          OR has_table_privilege('authenticated', c.oid, 'DELETE'));
  IF skipped IS NOT NULL THEN
    RAISE WARNING 'two_step_required not placed (table owned by another role): %', skipped;
  END IF;
END;
$$;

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
              AND c.relrowsecurity
              AND pg_has_role(current_user, c.relowner, 'MEMBER')
              AND (   has_table_privilege('authenticated', c.oid, 'SELECT')
                   OR has_table_privilege('authenticated', c.oid, 'INSERT')
                   OR has_table_privilege('authenticated', c.oid, 'UPDATE')
                   OR has_table_privilege('authenticated', c.oid, 'DELETE')))
          OR (n.nspname = 'storage' AND c.relname = 'objects'))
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
END;
$$;
