/**
 * THE APP'S OWN POLICIES: the policy catalog, minus the two-step lock (#8900).
 *
 * Migration 20271381995053 puts ONE restrictive policy, `two_step_required`, on every public table with RLS on.
 * It is FOR ALL TO authenticated, and restrictive policies only AND with the permissive ones: it can shut a door,
 * never open one. A test that asserts the shape of a table's OWN policies ("RLS on with zero policies", "no
 * UPDATE or DELETE policy", "the four host policies") would otherwise count it, and read "a FOR ALL policy appeared".
 *
 * So those tests read the catalog through this helper. It drops exactly one thing: a RESTRICTIVE policy named
 * `two_step_required`. A PERMISSIVE policy with that name still counts, and every other policy is kept, so each
 * test keeps asserting what it asserted before. `app-policies.db.test.ts` proves the lock alone grants nothing.
 *
 * Use it in place of the catalog name, inside the query's template literal:
 *   `SELECT cmd FROM ${appPolicies()} WHERE schemaname = 'public' AND tablename = 'x'`
 *   `SELECT count(*) FROM ${appPolicy('p')} WHERE p.polrelid = c.oid`
 */

/** The one policy this helper leaves out, and only when it is restrictive. */
export const TWO_STEP_POLICY = 'two_step_required';

/** `pg_policies` without the restrictive two-step lock, under `alias` (default: the view's own name). */
export function appPolicies(alias = 'pg_policies'): string {
  return `(SELECT * FROM pg_catalog.pg_policies
            WHERE NOT (policyname = '${TWO_STEP_POLICY}' AND permissive = 'RESTRICTIVE')) AS ${alias}`;
}

/** `pg_policy` without the restrictive two-step lock, under `alias` (default: the catalog's own name). */
export function appPolicy(alias = 'pg_policy'): string {
  return `(SELECT * FROM pg_catalog.pg_policy
            WHERE NOT (polname = '${TWO_STEP_POLICY}' AND NOT polpermissive)) AS ${alias}`;
}
