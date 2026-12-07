import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { ownerIsTestAccount } from '@/lib/test-shops';

/**
 * The reads behind lib/test-shops.ts. Service role: `users` is not readable across accounts, and these flags are
 * admin-only columns. Only the two booleans are read — never an email or a name.
 *
 * A REFUSED READ IS SAID, AND COUNTS AS "NOT A TEST SHOP": a real shop must not drop out of Google because one read
 * failed. The cost of the other direction is a test shop listed until the next crawl — the state before this rule.
 */
export async function testAccountIds(userIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(userIds.filter((id): id is string => typeof id === 'string' && id.length > 0))];
  if (ids.length === 0) return new Set();
  const { data, error } = await createAdminClient()
    .from('users')
    .select('user_id, is_test_account, is_internal')
    .in('user_id', ids);
  if (error) {
    logQueryError('test-shops.testAccountIds', error, { count: ids.length });
    return new Set();
  }
  return new Set(
    (data ?? [])
      .filter((u) => ownerIsTestAccount(u as { is_test_account?: boolean | null; is_internal?: boolean | null }))
      .map((u) => (u as { user_id: string }).user_id),
  );
}

/** The slugs (of those given) whose shop is owned by a test account. */
export async function testShopSlugs(slugs: readonly string[]): Promise<Set<string>> {
  const list = [...new Set(slugs.filter((s) => s.length > 0))];
  if (list.length === 0) return new Set();
  const { data, error } = await createAdminClient()
    .from('vendor_profiles')
    .select('business_slug, user_id')
    .in('business_slug', list);
  if (error) {
    logQueryError('test-shops.testShopSlugs', error, { count: list.length });
    return new Set();
  }
  const rows = (data ?? []) as { business_slug: string | null; user_id: string | null }[];
  const testers = await testAccountIds(rows.map((r) => r.user_id ?? ''));
  return new Set(rows.filter((r) => r.user_id && testers.has(r.user_id)).map((r) => r.business_slug as string));
}
